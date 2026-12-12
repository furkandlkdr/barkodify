import { describe, expect, it } from 'vitest';
import {
  applyAdaptiveContrast,
  applyGaussianBlur3x3,
  computeTargetDimensions,
  removePosUiBorders,
  toGrayscale,
} from '../imagePreprocessor';

describe('imagePreprocessor pure helpers', () => {
  it('scales dimensions into the optimal 1600px-2000px target width band', () => {
    expect(computeTargetDimensions(4000, 3000)).toEqual({
      width: 1800,
      height: 1350,
    });

    expect(computeTargetDimensions(1800, 1200)).toEqual({
      width: 1800,
      height: 1200,
    });

    expect(computeTargetDimensions(800, 600)).toEqual({
      width: 1600,
      height: 1200,
    });

    // Caps extreme height to protect mobile memory
    expect(computeTargetDimensions(1800, 9000)).toEqual({
      width: 840,
      height: 4200,
    });
  });

  it('converts RGBA buffers to perceptual grayscale', () => {
    const rgba = new Uint8ClampedArray([
      255, 255, 255, 255,
      0, 0, 0, 255,
      255, 0, 0, 255,
    ]);
    const gray = toGrayscale(rgba, 3, 1);
    expect(gray[0]).toBe(255);
    expect(gray[1]).toBe(0);
    expect(gray[2]).toBe((77 * 255) >> 8);
  });

  it('applies 3x3 Gaussian blur to smooth moiré noise', () => {
    const width = 5;
    const height = 5;
    const gray = new Uint8Array(width * height).fill(120);
    gray[2 * width + 2] = 200; // single spike pixel

    const blurred = applyGaussianBlur3x3(gray, width, height);
    expect(blurred[2 * width + 2]).toBeLessThan(200);
    expect(blurred[2 * width + 2]).toBeGreaterThan(120);
  });

  it('enhances dark text on bright screen and auto-inverts dark-theme POS screens', () => {
    const width = 32;
    const height = 32;

    // Light POS screen with dark text pixel in center
    const light = new Uint8Array(width * height).fill(210);
    light[16 * width + 16] = 40;
    const enhancedLight = applyAdaptiveContrast(light, width, height);
    expect(enhancedLight[0]).toBe(255);
    expect(enhancedLight[16 * width + 16]).toBeLessThan(30);

    // Dark-theme POS screen (bright text pixel on dark background)
    const dark = new Uint8Array(width * height).fill(35);
    dark[16 * width + 16] = 230;
    const enhancedDark = applyAdaptiveContrast(dark, width, height);
    expect(enhancedDark[0]).toBe(255);
    expect(enhancedDark[16 * width + 16]).toBeLessThan(30);
  });

  it('passes small images through removePosUiBorders untouched', () => {
    const img = new Uint8Array(60 * 60).fill(255);
    img[10 * 60 + 10] = 0;
    const cleaned = removePosUiBorders(img, 60, 60);
    expect(cleaned[10 * 60 + 10]).toBe(0);
  });

  it('removes horizontal divider bars and dashed focus rectangles without erasing tall text strokes', () => {
    const width = 600;
    const height = 260;
    const img = new Uint8Array(width * height).fill(255);

    // Solid horizontal divider bar across y=40..42
    for (let y = 40; y <= 42; y += 1) {
      for (let x = 20; x <= 560; x += 1) {
        img[y * width + x] = 0;
      }
    }

    // Parallel dashed focus box top (y=70) & bottom (y=150) spanning x=30..570
    for (let x = 30; x <= 570; x += 6) {
      for (let dx = 0; dx < 3; dx += 1) {
        img[70 * width + x + dx] = 0;
        img[71 * width + x + dx] = 0;
        img[150 * width + x + dx] = 0;
        img[151 * width + x + dx] = 0;
      }
    }

    // Tall vertical digit-like stroke inside the box (x=120, y=90..120 -> height 31px)
    for (let y = 90; y <= 120; y += 1) {
      img[y * width + 120] = 0;
      img[y * width + 121] = 0;
    }

    const cleaned = removePosUiBorders(img, width, height);

    // Solid bar and dashed lines erased to white
    expect(cleaned[41 * width + 200]).toBe(255);
    expect(cleaned[70 * width + 30]).toBe(255);
    expect(cleaned[150 * width + 30]).toBe(255);

    // Tall text stroke preserved
    expect(cleaned[105 * width + 120]).toBe(0);
  });
});
