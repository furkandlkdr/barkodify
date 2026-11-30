import { describe, expect, it } from 'vitest';
import {
  applyAdaptiveContrast,
  applyGaussianBlur3x3,
  computeTargetDimensions,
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
});
