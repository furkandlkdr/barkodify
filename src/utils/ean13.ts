import type { BarcodeFormat } from '../types/receipt';
import { normalizeOcrDigits } from './numberFormat';

export interface Ean13ValidationResult {
  isValid: boolean;
  format: BarcodeFormat;
  reason?: string;
}

/**
 * Normalizes raw barcode strings by optionally mapping OCR digit confusions
 * and removing whitespace/hyphens.
 */
export function sanitizeBarcodeInput(raw: string, fixOcr = true): string {
  const source = fixOcr ? normalizeOcrDigits(raw) : raw;
  return source.replace(/[\s-]+/g, '').trim();
}

/**
 * Computes the EAN-13 check digit from the first 12 numeric digits.
 * Returns null if the input does not contain exactly 12 digits.
 */
export function computeEan13CheckDigit(first12Digits: string): number | null {
  if (!/^\d{12}$/.test(first12Digits)) {
    return null;
  }

  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const digit = Number(first12Digits[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }

  return (10 - (sum % 10)) % 10;
}

/**
 * Validates whether a barcode string is a valid 13-digit EAN-13 code.
 * Non-13-digit or checksum-mismatched codes fall back to CODE128 rendering.
 */
export function validateEan13(code: string): Ean13ValidationResult {
  const clean = code.trim();
  if (!/^\d{13}$/.test(clean)) {
    return {
      isValid: false,
      format: 'CODE128',
      reason: 'Barkod 13 haneli değil',
    };
  }

  const expectedDigit = computeEan13CheckDigit(clean.slice(0, 12));
  const actualDigit = Number(clean[12]);

  if (expectedDigit === null || expectedDigit !== actualDigit) {
    return {
      isValid: false,
      format: 'CODE128',
      reason: 'EAN-13 doğrulama hanesi (checksum) hatalı',
    };
  }

  return {
    isValid: true,
    format: 'EAN13',
  };
}
