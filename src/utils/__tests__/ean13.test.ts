import { describe, expect, it } from 'vitest';
import {
  computeEan13CheckDigit,
  sanitizeBarcodeInput,
  validateEan13,
} from '../ean13';
import { normalizeOcrDigits } from '../numberFormat';

describe('ean13 and OCR digit normalization', () => {
  it('validates all prompt sample EAN-13 barcodes', () => {
    expect(validateEan13('4030000042515')).toEqual({
      isValid: true,
      format: 'EAN13',
    });
    expect(validateEan13('4030000042461')).toEqual({
      isValid: true,
      format: 'EAN13',
    });
    expect(validateEan13('4050000514379')).toEqual({
      isValid: true,
      format: 'EAN13',
    });
  });

  it('computes expected EAN-13 check digits', () => {
    expect(computeEan13CheckDigit('403000004251')).toBe(5);
    expect(computeEan13CheckDigit('403000004246')).toBe(1);
    expect(computeEan13CheckDigit('405000051437')).toBe(9);
    expect(computeEan13CheckDigit('12345')).toBeNull();
  });

  it('flags checksum mismatches and falls back to CODE128', () => {
    const res = validateEan13('4030000042510');
    expect(res.isValid).toBe(false);
    expect(res.format).toBe('CODE128');
    expect(res.reason).toContain('checksum');
  });

  it('flags 12-digit and 14-digit barcodes and falls back to CODE128', () => {
    const shortRes = validateEan13('403000004251');
    expect(shortRes.isValid).toBe(false);
    expect(shortRes.format).toBe('CODE128');

    const longRes = validateEan13('40300000425150');
    expect(longRes.isValid).toBe(false);
    expect(longRes.format).toBe('CODE128');
  });

  it('normalizes OCR character confusions strictly for numeric strings', () => {
    expect(normalizeOcrDigits('4O3OOOOO425l5')).toBe('4030000042515');
    expect(normalizeOcrDigits('BSI|O')).toBe('85110');
    expect(normalizeOcrDigits('iİı')).toBe('111');
    expect(sanitizeBarcodeInput('4O30000-0425l5', true)).toBe(
      '4030000042515',
    );
    expect(sanitizeBarcodeInput('4030000 042515', false)).toBe(
      '4030000042515',
    );
  });
});
