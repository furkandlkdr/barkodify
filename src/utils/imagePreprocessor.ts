export interface ImageDimensions {
  width: number;
  height: number;
}

const OPTIMAL_WIDTH = 1800;
const MIN_TARGET_WIDTH = 1600;
const MAX_TARGET_WIDTH = 2000;
const MAX_HEIGHT_CAP = 4200;

/**
 * Computes optimal target canvas dimensions (~1600px-2000px width)
 * while capping extreme heights to protect mobile browser RAM.
 */
export function computeTargetDimensions(
  srcWidth: number,
  srcHeight: number,
): ImageDimensions {
  if (srcWidth <= 0 || srcHeight <= 0) {
    return { width: MIN_TARGET_WIDTH, height: MIN_TARGET_WIDTH };
  }

  let targetWidth = srcWidth;
  if (srcWidth > MAX_TARGET_WIDTH) {
    targetWidth = OPTIMAL_WIDTH;
  } else if (srcWidth < MIN_TARGET_WIDTH) {
    targetWidth = Math.min(MIN_TARGET_WIDTH, Math.round(srcWidth * 2.5));
  }

  let targetHeight = Math.max(
    1,
    Math.round((srcHeight * targetWidth) / srcWidth),
  );

  if (targetHeight > MAX_HEIGHT_CAP) {
    const scale = MAX_HEIGHT_CAP / targetHeight;
    targetHeight = MAX_HEIGHT_CAP;
    targetWidth = Math.max(1, Math.round(targetWidth * scale));
  }

  return { width: targetWidth, height: targetHeight };
}

/**
 * Converts RGBA pixel data to single-channel perceptual luminance grayscale.
 */
export function toGrayscale(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8Array {
  const length = width * height;
  const gray = new Uint8Array(length);

  for (let i = 0; i < length; i += 1) {
    const offset = i * 4;
    gray[i] =
      (77 * rgba[offset] + 150 * rgba[offset + 1] + 29 * rgba[offset + 2]) >>
      8;
  }

  return gray;
}

/**
 * Applies a fast 3x3 Gaussian blur [1 2 1; 2 4 2; 1 2 1] / 16
 * to suppress LCD RGB moiré striping before adaptive thresholding.
 */
export function applyGaussianBlur3x3(
  gray: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  if (width < 3 || height < 3) {
    return new Uint8Array(gray);
  }

  const output = new Uint8Array(gray.length);

  // Copy top and bottom border rows
  for (let x = 0; x < width; x += 1) {
    output[x] = gray[x];
    const bottomOffset = (height - 1) * width + x;
    output[bottomOffset] = gray[bottomOffset];
  }

  for (let y = 1; y < height - 1; y += 1) {
    const row = y * width;
    const prevRow = (y - 1) * width;
    const nextRow = (y + 1) * width;

    output[row] = gray[row];
    output[row + width - 1] = gray[row + width - 1];

    for (let x = 1; x < width - 1; x += 1) {
      const sum =
        gray[prevRow + x - 1] +
        (gray[prevRow + x] << 1) +
        gray[prevRow + x + 1] +
        (gray[row + x - 1] << 1) +
        (gray[row + x] << 2) +
        (gray[row + x + 1] << 1) +
        gray[nextRow + x - 1] +
        (gray[nextRow + x] << 1) +
        gray[nextRow + x + 1];

      output[row + x] = sum >> 4;
    }
  }

  return output;
}

/**
 * Applies three 3x3 Gaussian blur passes to suppress high-frequency LCD pixel-grid moiré
 * while keeping row numbers and price text sharp for OCR.
 */
export function applyMoireSmoothing(
  gray: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  let current = gray;
  for (let pass = 0; pass < 3; pass += 1) {
    current = applyGaussianBlur3x3(current, width, height);
  }
  return current;
}

/**
 * Normalizes dark-mode POS screens if needed, then applies O(W*H) integral-image
 * adaptive local thresholding and contrast boost to isolate crisp dark text on white background.
 */
export function applyAdaptiveContrast(
  gray: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const length = width * height;
  if (length === 0) {
    return new Uint8Array(0);
  }

  let totalSum = 0;
  for (let i = 0; i < length; i += 1) {
    totalSum += gray[i];
  }
  const globalMean = totalSum / length;

  // Invert dark-theme POS screens so text is dark on bright background
  const working = new Uint8Array(length);
  if (globalMean < 110) {
    for (let i = 0; i < length; i += 1) {
      working[i] = 255 - gray[i];
    }
  } else {
    working.set(gray);
  }

  // Build 1-padded summed-area table for O(1) local window mean queries
  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));

  for (let y = 1; y <= height; y += 1) {
    let rowSum = 0;
    const srcOffset = (y - 1) * width;
    const dstOffset = y * stride;
    const prevDstOffset = (y - 1) * stride;

    for (let x = 1; x <= width; x += 1) {
      rowSum += working[srcOffset + x - 1];
      integral[dstOffset + x] = integral[prevDstOffset + x] + rowSum;
    }
  }

  const radius = Math.max(15, Math.min(45, Math.round(width / 48)));
  const output = new Uint8Array(length);

  for (let y = 0; y < height; y += 1) {
    const y0 = Math.max(0, y - radius);
    const y1 = Math.min(height - 1, y + radius);
    const intY0 = y0 * stride;
    const intY1 = (y1 + 1) * stride;
    const rowOffset = y * width;

    for (let x = 0; x < width; x += 1) {
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);

      const area = (x1 - x0 + 1) * (y1 - y0 + 1);
      const localSum =
        integral[intY1 + x1 + 1] -
        integral[intY0 + x1 + 1] -
        integral[intY1 + x0] +
        integral[intY0 + x0];

      const localMean = localSum / area;
      const pixel = working[rowOffset + x];
      const diff = pixel - localMean;

      // Push background cleanly to 255 while sharpening dark ink toward 0
      if (diff >= -10) {
        output[rowOffset + x] = 255;
      } else {
        const boosted = Math.max(
          0,
          Math.min(255, Math.round(255 + (diff + 10) * 7)),
        );
        output[rowOffset + x] = boosted;
      }
    }
  }

  return output;
}

async function loadImageFallback(file: File): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Görsel yüklenemedi.'));
      img.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Loads an image file onto a hidden HTML5 Canvas, scales it to optimal OCR resolution,
 * removes LCD moiré/glare via grayscale + Gaussian smoothing + adaptive contrast,
 * and returns the prepared canvas.
 */
export async function preprocessImageForOcr(
  file: File,
): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap | null = null;
  let fallbackImg: HTMLImageElement | null = null;

  try {
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(file);
    } else {
      fallbackImg = await loadImageFallback(file);
    }

    const srcWidth = bitmap ? bitmap.width : (fallbackImg?.naturalWidth ?? 0);
    const srcHeight = bitmap
      ? bitmap.height
      : (fallbackImg?.naturalHeight ?? 0);

    const { width, height } = computeTargetDimensions(srcWidth, srcHeight);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('HTML5 Canvas 2D bağlamı oluşturulamadı.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    if (bitmap) {
      ctx.drawImage(bitmap, 0, 0, width, height);
    } else if (fallbackImg) {
      ctx.drawImage(fallbackImg, 0, 0, width, height);
    }

    const imageData = ctx.getImageData(0, 0, width, height);
    const gray = toGrayscale(imageData.data, width, height);
    const smoothed = applyMoireSmoothing(gray, width, height);
    const enhanced = applyAdaptiveContrast(smoothed, width, height);

    const outRgba = imageData.data;
    for (let i = 0; i < enhanced.length; i += 1) {
      const v = enhanced[i];
      const idx = i * 4;
      outRgba[idx] = v;
      outRgba[idx + 1] = v;
      outRgba[idx + 2] = v;
      outRgba[idx + 3] = 255;
    }

    ctx.putImageData(imageData, 0, 0);
    return canvas;
  } finally {
    bitmap?.close();
  }
}
