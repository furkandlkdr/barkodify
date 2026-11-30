import type {
  ParsedReceiptResult,
  ReceiptFooterSummary,
  ReceiptItem,
} from '../types/receipt';
import { sanitizeBarcodeInput, validateEan13 } from './ean13';
import {
  normalizeOcrDigits,
  parseTurkishPrice,
  roundCurrency,
} from './numberFormat';

export const SAMPLE_RECEIPT_TEXT = `1 4030000042515 C.K K27 106 MNT A.MA %10 10820
1 AD x 799,99 TL 799,99
2 4030000042461 C.K K27 106 MNT BEYA %10 10820
1 AD x 799,99 TL 799,99
3 4030000042522 C.K K27 106 MNT SYH %10 10820
2 AD x 1.499,99 TL 2.999,98
4 4050000514386 KAGI Y25 LACIVERT ERKEK %10 10820
2 AD x 2.799,99 TL 5.599,98
5 4050000514379 KAGI Y25 SIYAH ERKEK %10 10820
1 AD x 3.999,99 TL 3.999,99
7 x 14.199,93`;

const DIGIT_CHARS = '0-9OIl|!ZzSsGBgq';

const LINE_A_REGEX = new RegExp(
  `^[^\\w\\d]*([${DIGIT_CHARS}]{1,3})[.)\\]:-]?\\s+([${DIGIT_CHARS}]{11,15}|[${DIGIT_CHARS}]{6,8}\\s+[${DIGIT_CHARS}]{5,8})(?:\\s+(.*))?$`,
);

const LINE_B_TWO_PRICES_REGEX = new RegExp(
  `^(?:([${DIGIT_CHARS}]{1,4})\\s*)?(?:(?:AD\\.?|ADET|AO|A0|A\\.D\\.?)\\s*[xX×*]?|[xX×*])\\s*([${DIGIT_CHARS}.,]+(?:\\s*[.,]\\s*[${DIGIT_CHARS}]{1,2})?)\\s*(?:TL|T1|IL|TRY|₺)?\\s+([${DIGIT_CHARS}.,]+(?:\\s*[.,]\\s*[${DIGIT_CHARS}]{1,2})?)\\s*(?:TL|T1|IL|TRY|₺)?$`,
  'i',
);

const LINE_B_SINGLE_PRICE_REGEX = new RegExp(
  `^(?:([${DIGIT_CHARS}]{1,4})\\s*)?(?:AD\\.?|ADET|AO|A0|A\\.D\\.?)\\s*[xX×*]?\\s*([${DIGIT_CHARS}.,]+(?:\\s*[.,]\\s*[${DIGIT_CHARS}]{1,2})?)\\s*(?:TL|T1|IL|TRY|₺)?$`,
  'i',
);

const INLINE_LINE_B_REGEX = new RegExp(
  `((?:[${DIGIT_CHARS}]{1,4}\\s+)?(?:AD\\.?|ADET|AO|A0|A\\.D\\.?)\\s*[xX×*]?\\s*[${DIGIT_CHARS}.,]+\\s*(?:TL|T1|IL|TRY|₺)?(?:\\s+[${DIGIT_CHARS}.,]+\\s*(?:TL|T1|IL|TRY|₺)?)?)$`,
  'i',
);

const FOOTER_REGEX = new RegExp(
  `^(?:(?:GENEL\\s+)?TOPLAM\\s*:?\\s*)?([${DIGIT_CHARS}]{1,4})\\s*[xX×*]\\s*([${DIGIT_CHARS}.,]+(?:\\s*[.,]\\s*[${DIGIT_CHARS}]{1,2})?)\\s*(?:TL|T1|IL|TRY|₺)?$`,
  'i',
);

interface ParsedLineB {
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  quantityAutoCorrected: boolean;
}

function parsePositiveInt(raw: string | undefined): number | null {
  if (!raw) {
    return null;
  }
  const normalized = normalizeOcrDigits(raw).replace(/\D/g, '');
  if (!normalized) {
    return null;
  }
  const value = Number.parseInt(normalized, 10);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function extractProductName(restOfLine: string): string {
  const trimmed = restOfLine.trim();
  if (!trimmed) {
    return 'Bilinmeyen Ürün';
  }

  const pctIndex = trimmed.indexOf('%');
  let namePart = pctIndex >= 0 ? trimmed.slice(0, pctIndex) : trimmed;

  if (pctIndex < 0) {
    // Strip trailing pure 4-6 digit POS PLU/category code or trailing price if % was lost
    namePart = namePart
      .replace(/\s+\d+[.,]\d{2}(?:\s*(?:TL|₺))?$/i, '')
      .replace(/\s+\d{4,6}$/, '');
  }

  const normalizedSpaces = namePart.replace(/\s+/g, ' ').trim();
  return normalizedSpaces || 'Bilinmeyen Ürün';
}

function resolveQuantityAndPrices(
  rawQty: number | null,
  rawUnitPrice: number | null,
  rawLineTotal: number | null,
): ParsedLineB {
  let unitPrice = rawUnitPrice ?? 0;
  let lineTotal = rawLineTotal ?? 0;
  let quantity = rawQty ?? 1;
  let quantityAutoCorrected = false;

  if (unitPrice > 0 && lineTotal > 0) {
    const ratio = lineTotal / unitPrice;
    const computedQty = Math.round(ratio);
    const tolerance = 0.05 * Math.max(1, computedQty);
    const isConsistent =
      computedQty >= 1 &&
      Math.abs(computedQty * unitPrice - lineTotal) <= tolerance;

    if (rawQty === null || rawQty <= 0) {
      if (isConsistent) {
        quantity = computedQty;
        quantityAutoCorrected = true;
      } else {
        quantity = 1;
      }
    } else if (
      isConsistent &&
      Math.abs(rawQty * unitPrice - lineTotal) >
        0.05 * Math.max(1, rawQty)
    ) {
      quantity = computedQty;
      quantityAutoCorrected = true;
    } else {
      quantity = rawQty;
    }
  } else if (unitPrice > 0 && lineTotal <= 0) {
    quantity = rawQty && rawQty > 0 ? rawQty : 1;
    lineTotal = roundCurrency(unitPrice * quantity);
  } else if (unitPrice <= 0 && lineTotal > 0) {
    quantity = rawQty && rawQty > 0 ? rawQty : 1;
    unitPrice = roundCurrency(lineTotal / quantity);
  } else {
    quantity = rawQty && rawQty > 0 ? rawQty : 1;
  }

  return {
    quantity: Math.max(1, quantity),
    unitPrice: roundCurrency(unitPrice),
    lineTotal: roundCurrency(lineTotal),
    quantityAutoCorrected,
  };
}

function parseLineB(line: string): ParsedLineB | null {
  const trimmed = line.trim();
  if (!trimmed) {
    return null;
  }

  const twoPriceMatch = trimmed.match(LINE_B_TWO_PRICES_REGEX);
  if (twoPriceMatch) {
    const rawQty = parsePositiveInt(twoPriceMatch[1]);
    const unitPrice = parseTurkishPrice(twoPriceMatch[2]);
    const lineTotal = parseTurkishPrice(twoPriceMatch[3]);
    if (unitPrice !== null && lineTotal !== null) {
      return resolveQuantityAndPrices(rawQty, unitPrice, lineTotal);
    }
  }

  const singlePriceMatch = trimmed.match(LINE_B_SINGLE_PRICE_REGEX);
  if (singlePriceMatch) {
    const rawQty = parsePositiveInt(singlePriceMatch[1]);
    const unitPrice = parseTurkishPrice(singlePriceMatch[2]);
    if (unitPrice !== null) {
      return resolveQuantityAndPrices(rawQty, unitPrice, null);
    }
  }

  return null;
}

function parseFooterLine(line: string): ReceiptFooterSummary | null {
  const trimmed = line.trim();
  if (!trimmed || /\b(?:AD|ADET)\b/i.test(trimmed)) {
    return null;
  }

  const match = trimmed.match(FOOTER_REGEX);
  if (!match) {
    return null;
  }

  const expectedCount = parsePositiveInt(match[1]);
  const expectedTotal = parseTurkishPrice(match[2]);
  if (expectedCount === null || expectedTotal === null || expectedTotal <= 0) {
    return null;
  }

  return {
    expectedCount,
    expectedTotal,
  };
}

/**
 * Parses raw OCR receipt text into structured ReceiptItem rows and an optional footer summary.
 */
export function parseReceiptText(rawText: string): ParsedReceiptResult {
  const lines = rawText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const items: ReceiptItem[] = [];
  const consumedIndices = new Set<number>();

  for (let i = 0; i < lines.length; i += 1) {
    const lineA = lines[i];
    const matchA = lineA.match(LINE_A_REGEX);
    if (!matchA) {
      continue;
    }

    const rowIndex = parsePositiveInt(matchA[1]);
    if (rowIndex === null || rowIndex < 1 || rowIndex > 999) {
      continue;
    }

    const barcode = sanitizeBarcodeInput(matchA[2], true);
    if (!/^\d{8,15}$/.test(barcode)) {
      continue;
    }

    consumedIndices.add(i);
    let restOfLine = matchA[3] ?? '';
    let parsedB: ParsedLineB | null = null;

    // Handle case where OCR concatenated Line A and Line B onto a single line
    const inlineB = restOfLine.match(INLINE_LINE_B_REGEX);
    if (inlineB) {
      const candidateB = parseLineB(inlineB[1]);
      if (candidateB) {
        parsedB = candidateB;
        restOfLine = restOfLine.slice(0, inlineB.index).trim();
      }
    }

    // Otherwise check the next 1-2 lines for Line B (stopping at next Line A or footer)
    if (!parsedB) {
      for (let lookahead = i + 1; lookahead <= Math.min(i + 2, lines.length - 1); lookahead += 1) {
        const nextLine = lines[lookahead];
        if (LINE_A_REGEX.test(nextLine)) {
          break;
        }
        const candidateB = parseLineB(nextLine);
        if (candidateB) {
          parsedB = candidateB;
          consumedIndices.add(lookahead);
          i = lookahead;
          break;
        }
        if (parseFooterLine(nextLine)) {
          break;
        }
      }
    }

    const productName = extractProductName(restOfLine);
    const validation = validateEan13(barcode);
    const qtyAndPrices = parsedB ?? {
      quantity: 1,
      unitPrice: 0,
      lineTotal: 0,
      quantityAutoCorrected: false,
    };

    items.push({
      id: `${rowIndex}_${barcode}`,
      rowIndex,
      barcode,
      productName,
      quantity: qtyAndPrices.quantity,
      unitPrice: qtyAndPrices.unitPrice,
      lineTotal: qtyAndPrices.lineTotal,
      isValidBarcode: validation.isValid,
      barcodeFormat: validation.format,
      barcodeError: validation.reason,
      quantityAutoCorrected: qtyAndPrices.quantityAutoCorrected || undefined,
      isScanned: false,
      isManual: false,
    });
  }

  let footer: ReceiptFooterSummary | null = null;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (consumedIndices.has(i)) {
      continue;
    }
    const parsedFooter = parseFooterLine(lines[i]);
    if (parsedFooter) {
      footer = parsedFooter;
      break;
    }
  }

  return {
    items,
    footer,
    rawText,
  };
}
