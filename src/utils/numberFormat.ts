const OCR_DIGIT_MAP: Record<string, string> = {
  O: '0',
  o: '0',
  Q: '0',
  D: '0',
  I: '1',
  i: '1',
  İ: '1',
  ı: '1',
  l: '1',
  '|': '1',
  '!': '1',
  Z: '2',
  z: '2',
  S: '5',
  s: '5',
  G: '6',
  B: '8',
  g: '9',
  q: '9',
};

/**
 * Corrects common OCR character-digit confusions strictly for numeric fields
 * such as barcodes, row numbers, quantities, and prices.
 */
export function normalizeOcrDigits(raw: string): string {
  return raw.replace(
    /[OoQDIiİıl|!ZzSsGBgq]/g,
    (ch) => OCR_DIGIT_MAP[ch] ?? ch,
  );
}

/**
 * Rounds a monetary amount to 2 decimal places to prevent floating-point drift.
 */
export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Parses Turkish-formatted prices (e.g. "799,99", "3.999,99 TL", "14.199, 93")
 * and handles OCR mistakes where commas are read as dots (e.g. "799.99", "3.999.99").
 */
export function parseTurkishPrice(raw: string): number | null {
  if (!raw) {
    return null;
  }

  let cleaned = normalizeOcrDigits(raw)
    .replace(/\b(?:TL|T1|TU|IL|TRY)\b/gi, '')
    .replace(/[₺€:;]/g, '')
    .replace(/\s+/g, '');

  // Keep only digits, dots, and commas
  cleaned = cleaned.replace(/[^0-9.,]/g, '');
  if (!cleaned || !/\d/.test(cleaned)) {
    return null;
  }

  let normalizedNumberStr: string;

  if (cleaned.includes(',')) {
    // Standard Turkish format: thousands '.' and decimal ','
    const parts = cleaned.split(',');
    const decimalPart = parts.pop() ?? '';
    const integerPart = parts.join('').replace(/\./g, '');
    normalizedNumberStr = `${integerPart || '0'}.${decimalPart}`;
  } else if (cleaned.includes('.')) {
    const parts = cleaned.split('.');
    const lastPart = parts[parts.length - 1] ?? '';
    // If final dot segment has 1 or 2 digits, treat it as decimal (OCR comma->dot)
    if (lastPart.length === 1 || lastPart.length === 2) {
      const decimalPart = parts.pop() ?? '';
      const integerPart = parts.join('');
      normalizedNumberStr = `${integerPart || '0'}.${decimalPart}`;
    } else {
      // Otherwise dots are thousands separators (e.g. "1.200")
      normalizedNumberStr = parts.join('');
    }
  } else {
    normalizedNumberStr = cleaned;
  }

  const parsed = Number.parseFloat(normalizedNumberStr);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return null;
  }

  return roundCurrency(parsed);
}

/**
 * Formats a numeric currency value deterministically in Turkish style (e.g. "14.199,93").
 */
export function formatTurkishPrice(value: number): string {
  const rounded = roundCurrency(Number.isFinite(value) ? value : 0);
  const sign = rounded < 0 ? '-' : '';
  const abs = Math.abs(rounded);
  const fixed = abs.toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${formattedInt},${decPart}`;
}
