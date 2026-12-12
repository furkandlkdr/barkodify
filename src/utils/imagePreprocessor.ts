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

const BORDER_DARK_THRESHOLD = 210;

interface DashedLineCandidate {
  y0: number;
  dy: number;
  dashes: number;
  xMin: number;
  xMax: number;
}

function eraseHorizontalDividerBars(
  out: Uint8Array,
  width: number,
  height: number,
): void {
  const minSolidRun = Math.max(200, Math.round(width * 0.18));
  const barMask = new Uint8Array(width * height);

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    let runStart = -1;
    let gap = 0;

    for (let x = 0; x <= width; x += 1) {
      const isDark = x < width && out[rowOffset + x] < BORDER_DARK_THRESHOLD;
      if (isDark) {
        if (runStart < 0) {
          runStart = x;
        }
        gap = 0;
      } else {
        gap += 1;
        if (runStart >= 0 && (gap > 3 || x === width)) {
          const runEnd = x - gap;
          if (runEnd - runStart + 1 >= minSolidRun) {
            for (let rx = runStart; rx <= runEnd; rx += 1) {
              barMask[rowOffset + rx] = 1;
            }
          }
          runStart = -1;
          gap = 0;
        }
      }
    }
  }

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x += 1) {
      if (barMask[rowOffset + x] === 0) {
        continue;
      }
      out[rowOffset + x] = 255;
      // Clear soft antialias fringe adjacent to the divider bar without eating text
      for (let dy = -2; dy <= 2; dy += 1) {
        const ny = y + dy;
        if (ny >= 0 && ny < height) {
          const val = out[ny * width + x];
          if (val >= 80 && val < 255) {
            out[ny * width + x] = 255;
          }
        }
      }
    }
  }
}

function buildThinVerticalStrokeMask(
  img: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  const thinMask = new Uint8Array(width * height);
  for (let x = 0; x < width; x += 1) {
    let y = 0;
    while (y < height) {
      if (img[y * width + x] < BORDER_DARK_THRESHOLD) {
        const start = y;
        while (y < height && img[y * width + x] < BORDER_DARK_THRESHOLD) {
          y += 1;
        }
        if (y - start <= 9) {
          for (let k = start; k < y; k += 1) {
            thinMask[k * width + x] = 1;
          }
        }
      } else {
        y += 1;
      }
    }
  }
  return thinMask;
}

function detectDashedFocusLines(
  thinMask: Uint8Array,
  width: number,
  height: number,
): DashedLineCandidate[] {
  const maxSlopeDy = Math.round(width * 0.05);
  const candidates: DashedLineCandidate[] = [];

  for (let y0 = 20; y0 < height - 20; y0 += 3) {
    let bestDashes = 0;
    let bestDy = 0;
    let bestXMin = width;
    let bestXMax = 0;

    for (let dy = -maxSlopeDy; dy <= maxSlopeDy; dy += 6) {
      const slope = dy / width;
      let prevDark = false;
      let xMin = width;
      let xMax = 0;
      let dashRuns = 0;
      let curRun = 0;

      for (let x = 10; x < width - 10; x += 3) {
        const yc = Math.round(y0 + slope * (x - width / 2));
        if (yc < 2 || yc >= height - 2) {
          continue;
        }
        const isThin =
          thinMask[(yc - 2) * width + x] !== 0 ||
          thinMask[(yc - 1) * width + x] !== 0 ||
          thinMask[yc * width + x] !== 0 ||
          thinMask[(yc + 1) * width + x] !== 0 ||
          thinMask[(yc + 2) * width + x] !== 0;

        if (isThin) {
          curRun = prevDark ? curRun + 1 : 1;
          if (x < xMin) xMin = x;
          if (x > xMax) xMax = x;
        } else {
          if (prevDark && curRun >= 1 && curRun <= 10) {
            dashRuns += 1;
          }
          curRun = 0;
        }
        prevDark = isThin;
      }

      if (
        xMax - xMin >= width * 0.55 &&
        dashRuns >= 58 &&
        dashRuns > bestDashes
      ) {
        bestDashes = dashRuns;
        bestDy = dy;
        bestXMin = xMin;
        bestXMax = xMax;
      }
    }

    if (bestDashes >= 58) {
      candidates.push({
        y0,
        dy: bestDy,
        dashes: bestDashes,
        xMin: bestXMin,
        xMax: bestXMax,
      });
    }
  }

  candidates.sort((a, b) => b.dashes - a.dashes);
  const refinedLines: DashedLineCandidate[] = [];

  for (const cand of candidates) {
    if (refinedLines.some((line) => Math.abs(line.y0 - cand.y0) < 35)) {
      continue;
    }

    let bestScore = -1;
    let bestY0 = cand.y0;
    let bestDy = cand.dy;
    let bestDashes = 0;

    for (let oy = -3; oy <= 3; oy += 1) {
      for (let ody = -6; ody <= 6; ody += 1) {
        const y0 = cand.y0 + oy;
        const dy = cand.dy + ody;
        const slope = dy / width;
        let hits = 0;
        let dashes = 0;
        let prevDark = false;
        let curRun = 0;

        for (let x = cand.xMin; x <= cand.xMax; x += 2) {
          const yc = Math.round(y0 + slope * (x - width / 2));
          if (yc < 1 || yc >= height - 1) {
            continue;
          }
          const isThin =
            thinMask[yc * width + x] !== 0 ||
            thinMask[(yc - 1) * width + x] !== 0 ||
            thinMask[(yc + 1) * width + x] !== 0;

          if (isThin) {
            hits += 1;
            curRun = prevDark ? curRun + 1 : 1;
          } else {
            if (prevDark && curRun >= 1 && curRun <= 14) {
              dashes += 1;
            }
            curRun = 0;
          }
          prevDark = isThin;
        }

        const score = dashes * 3 + hits;
        if (score > bestScore) {
          bestScore = score;
          bestY0 = y0;
          bestDy = dy;
          bestDashes = dashes;
        }
      }
    }

    if (bestDashes >= 62) {
      refinedLines.push({
        ...cand,
        y0: bestY0,
        dy: bestDy,
        dashes: bestDashes,
      });
    }
    if (refinedLines.length >= 6) {
      break;
    }
  }

  return refinedLines;
}

/**
 * Removes solid horizontal POS list dividers and WinForms dashed selection focus boxes
 * without touching vertical scrollbars or eroding tall character strokes.
 */
export function removePosUiBorders(
  enhanced: Uint8Array,
  width: number,
  height: number,
): Uint8Array {
  if (width < 400 || height < 200 || enhanced.length < width * height) {
    return new Uint8Array(enhanced);
  }

  const out = new Uint8Array(enhanced);
  eraseHorizontalDividerBars(out, width, height);

  const thinMask = buildThinVerticalStrokeMask(out, width, height);
  const lines = detectDashedFocusLines(thinMask, width, height);

  let bestPair: {
    top: DashedLineCandidate;
    bot: DashedLineCandidate;
    score: number;
  } | null = null;

  for (let i = 0; i < lines.length; i += 1) {
    for (let j = i + 1; j < lines.length; j += 1) {
      const top = lines[i].y0 < lines[j].y0 ? lines[i] : lines[j];
      const bot = lines[i].y0 < lines[j].y0 ? lines[j] : lines[i];
      const boxHeight = bot.y0 - top.y0;
      if (
        boxHeight >= 45 &&
        boxHeight <= 280 &&
        Math.abs(top.dy - bot.dy) <= 12 &&
        Math.abs(top.xMin - bot.xMin) <= 60 &&
        Math.abs(top.xMax - bot.xMax) <= 60
      ) {
        const pairScore = top.dashes + bot.dashes;
        if (!bestPair || pairScore > bestPair.score) {
          bestPair = { top, bot, score: pairScore };
        }
      }
    }
  }

  const linesToErase = bestPair
    ? [bestPair.top, bestPair.bot]
    : lines.filter((line) => line.dashes >= 80).slice(0, 2);

  for (const line of linesToErase) {
    const slope = line.dy / width;
    const xStart = Math.max(0, line.xMin - 8);
    const xEnd = Math.min(width - 1, line.xMax + 8);
    for (let x = xStart; x <= xEnd; x += 1) {
      const yc = Math.round(line.y0 + slope * (x - width / 2));
      for (let off = -4; off <= 4; off += 1) {
        const y = yc + off;
        if (y >= 0 && y < height && thinMask[y * width + x] !== 0) {
          out[y * width + x] = 255;
        }
      }
    }
  }

  if (bestPair) {
    const { top, bot } = bestPair;
    const xLeft = Math.round((top.xMin + bot.xMin) / 2);
    const xRight = Math.round((top.xMax + bot.xMax) / 2);
    const slope = (top.dy + bot.dy) / (2 * width);
    const yStart = Math.max(0, top.y0 - 6);
    const yEnd = Math.min(height - 1, bot.y0 + 6);

    for (const xEdge of [xLeft, xRight]) {
      for (let y = yStart; y <= yEnd; y += 1) {
        const xCenter = Math.round(xEdge - slope * (y - top.y0));
        const xMin = Math.max(0, xCenter - 10);
        const xMax = Math.min(width - 1, xCenter + 10);
        for (let x = xMin; x <= xMax; x += 1) {
          if (out[y * width + x] < BORDER_DARK_THRESHOLD) {
            let l = x;
            let r = x;
            while (l > 0 && out[y * width + l - 1] < BORDER_DARK_THRESHOLD) {
              l -= 1;
            }
            while (
              r < width - 1 &&
              out[y * width + r + 1] < BORDER_DARK_THRESHOLD
            ) {
              r += 1;
            }
            if (r - l + 1 <= 6) {
              out[y * width + x] = 255;
            }
          }
        }
      }
    }
  }

  return out;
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
    const cleaned = removePosUiBorders(enhanced, width, height);

    const outRgba = imageData.data;
    for (let i = 0; i < cleaned.length; i += 1) {
      const v = cleaned[i];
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
