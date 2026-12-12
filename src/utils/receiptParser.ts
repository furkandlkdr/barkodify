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

const DIGIT_CHARS = '0-9OoQDIiİıl|!ZzSsGBgq';

const END_OF_LIST_REGEX =
  /^(?:[^A-Za-z0-9]*)(?:Ka\s*rt\s*No|M[uü?][sş?]teri\s*Ad|Cep\s*Tel|Merkez\s*OK|erkez\s*OK)/i;

const LINE_A_REGEX = new RegExp(
  `^[^\\w\\d]*([${DIGIT_CHARS}]{1,3}|[A-Za-z0-9]{1,3}|©)[.)\\]:-]?\\s+["'‘’“”(\\[]?([${DIGIT_CHARS}]{11,15}|[${DIGIT_CHARS}]{6,11}\\s+[${DIGIT_CHARS}]{2,8})[.,;:jJ'"]?(?:\\s+(.*))?$`,
);

const LINE_A_NO_ROW_REGEX = new RegExp(
  `^[^\\w\\dA-Za-z0-9]*["'‘’“”(\\[]?([${DIGIT_CHARS}]{11,15}|[${DIGIT_CHARS}]{6,11}\\s+[${DIGIT_CHARS}]{2,8})[.,;:jJ'"]?(?:\\s+(.*))?$`,
);

const PRICE_TOKEN = `(?:[${DIGIT_CHARS}]{1,3}(?:\\.[${DIGIT_CHARS}]{3})*\\s*[.,]\\s*[${DIGIT_CHARS}]{1,2}|[${DIGIT_CHARS}]+[.,][${DIGIT_CHARS}]{1,2})`;
const CURRENCY_TOKEN = `(?:TL|T1|TU|IL|1L|11|7L|1\\.|TRY|₺)`;

const LINE_B_STANDARD_REGEX = new RegExp(
  `^(?:[^A-Za-z0-9\\s]{0,3}\\s*)?(?:([${DIGIT_CHARS}A-Za-zÂ]{1,5})\\s*)?(?:AD\\.?|ADET|AO|A0|A\\.D\\.?|AP)\\s*[»"'.,°*kK]?\\s*[xX×*]{0,3}\\s*(?:[^0-9\\s]{1,2}\\s+)?(${PRICE_TOKEN})\\s*${CURRENCY_TOKEN}?(?:\\s+[^0-9]{0,4}\\s*(${PRICE_TOKEN})\\s*${CURRENCY_TOKEN}?)?`,
  'i',
);

const LINE_B_TIMES_PREFIX_REGEX = new RegExp(
  `^[|:\\s]*(?:([${DIGIT_CHARS}]{1,3})\\s+)?[xX×*]\\s*(${PRICE_TOKEN})\\s*${CURRENCY_TOKEN}?(?:\\s+(${PRICE_TOKEN})\\s*${CURRENCY_TOKEN}?)?`,
  'i',
);

const LINE_B_IADE_QTY_REGEX = new RegExp(
  `^[^\\w\\d]*([${DIGIT_CHARS}]{1,2})\\s*/\\s*([${DIGIT_CHARS}]{1,2})\\s+(${PRICE_TOKEN})\\s*${CURRENCY_TOKEN}?`,
  'i',
);

const LINE_B_IADE_QTY_ONLY_REGEX = new RegExp(
  `^[^\\w\\d]*([${DIGIT_CHARS}]{1,2})\\s*/\\s*([${DIGIT_CHARS}]{1,2})[^\\w\\d]*$`,
  'i',
);

const LINE_B_IADE_REFUND_LINE_REGEX = new RegExp(
  `^[^\\w\\d]*0[.,]00\\s*${CURRENCY_TOKEN}?\\s+(${PRICE_TOKEN})\\s*${CURRENCY_TOKEN}?`,
  'i',
);

const INLINE_LINE_B_REGEX = new RegExp(
  `((?:(?:[${DIGIT_CHARS}]{1,3}|[A-Za-z])\\s*)?(?:AD\\.?|ADET|AO|A0|A\\.D\\.?)\\s*[»"'.,°*kK]?\\s*[xX×*]{0,3}\\s*${PRICE_TOKEN}\\s*${CURRENCY_TOKEN}?(?:\\s+${PRICE_TOKEN}\\s*${CURRENCY_TOKEN}?)?)$`,
  'i',
);

const FOOTER_TOTAL_ONLY_REGEX = new RegExp(
  `^(?:GENEL\\s+)?TOPLAM\\s*:?\\s*(${PRICE_TOKEN})\\s*${CURRENCY_TOKEN}?`,
  'i',
);

const FOOTER_COUNT_TOTAL_REGEX = new RegExp(
  `^[^\\w\\d]*([${DIGIT_CHARS}]{1,3})\\s*[xX×*]\\s*(?:[A-Za-z\\s.,:;]{0,16})?(${PRICE_TOKEN})\\s*${CURRENCY_TOKEN}?`,
  'i',
);

const FOOTER_COUNT_ONLY_REGEX = new RegExp(
  `^[^\\w\\d]*([${DIGIT_CHARS}]{1,3})\\s*[xX×*][^\\w\\d]*$`,
  'i',
);

const FOOTER_PRICE_ONLY_REGEX = new RegExp(
  `^[^\\w\\d]*(${PRICE_TOKEN})\\s*${CURRENCY_TOKEN}[^\\w\\d]*$`,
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

function parseRowToken(rawRow: string | undefined): number {
  if (!rawRow) {
    return 0;
  }
  if (/^\d{1,3}$/.test(rawRow)) {
    const value = Number.parseInt(rawRow, 10);
    return value >= 1 && value <= 999 ? value : 0;
  }
  if (/^[0-9OoQDIiİıl|!ZzSsGBgq]$/.test(rawRow)) {
    return parsePositiveInt(rawRow) ?? 0;
  }
  // Common 2-char "11" OCR shapes (e.g. "l1", "i1")
  if (/^[lI|!i1]{2}$/.test(rawRow)) {
    return parsePositiveInt(rawRow) ?? 0;
  }
  return 0;
}

function parseSafeLineBQty(rawPrefix: string | undefined): number | null {
  const prefix = rawPrefix?.trim() ?? '';
  if (!prefix) {
    return null;
  }
  if (/^\d{1,2}$/.test(prefix)) {
    const qty = Number.parseInt(prefix, 10);
    return qty >= 1 && qty <= 99 ? qty : null;
  }
  // Only accept unambiguous 1-like single OCR chars so garbled "DAD", "1l", "LD" don't inflate qty
  if (/^[Iilİı|!]$/.test(prefix)) {
    return 1;
  }
  return null;
}

function extractProductName(restOfLine: string): string {
  const trimmed = restOfLine.trim();
  if (!trimmed) {
    return 'Bilinmeyen Ürün';
  }

  const pctIndex = trimmed.indexOf('%');
  let namePart = pctIndex >= 0 ? trimmed.slice(0, pctIndex) : trimmed;

  if (pctIndex < 0) {
    // Strip OCR-garbled VAT + PLU tails (e.g. "0410 10820", "04410 8679", "079 10 8679")
    namePart = namePart
      .replace(
        /\s+(?:%|[09°*“”"'oO]?[0-9.,/\s]{0,3})\s*(?:10|20|18|8|1)\s+\d{4,6}\b.*$/u,
        '',
      )
      .replace(/\s+\d+[.,]\d{2}(?:\s*(?:TL|₺))?$/i, '')
      .replace(/\s+\d{4,6}$/, '')
      // Strip standalone trailing OCR-garbled "%10" when no PLU code follows
      .replace(
        /\s+(?:[|!\\/()[\].,:;©]*\s*)?(?:[096oO][.,/\s]?[0-9]{0,2}[.,\s]?|[4569])[0-9]?(?:10|11|20|18)[01)]*(?:\s+(?:[|!\\/—\-]|[\p{L}0-9]{1,2}))*$/u,
        '',
      );
  }

  const normalizedSpaces = namePart
    .replace(/\s+[o°*“”"'.:;©|]+$/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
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

  if (unitPrice > 0 && rawLineTotal !== null && rawLineTotal > 0) {
    const ratio = rawLineTotal / unitPrice;
    const computedQty = Math.round(ratio);
    const tolerance = 0.05 * Math.max(1, computedQty);
    const isExactMultiple =
      rawLineTotal >= unitPrice - 0.05 &&
      computedQty >= 1 &&
      Math.abs(computedQty * unitPrice - rawLineTotal) <= tolerance;

    if (isExactMultiple) {
      if (rawQty === null || rawQty <= 0) {
        quantity = computedQty;
        quantityAutoCorrected = true;
      } else if (
        Math.abs(rawQty * unitPrice - rawLineTotal) >
        0.05 * Math.max(1, rawQty)
      ) {
        quantity = computedQty;
        quantityAutoCorrected = true;
      } else {
        quantity = rawQty;
      }
      lineTotal = rawLineTotal;
    } else {
      // Right-edge truncated total (e.g. "79", "799,", "2.999,6"); compute from unit price
      quantity = rawQty && rawQty > 0 ? rawQty : 1;
      lineTotal = roundCurrency(unitPrice * quantity);
    }
  } else if (unitPrice > 0 && (rawLineTotal === null || rawLineTotal <= 0)) {
    quantity = rawQty && rawQty > 0 ? rawQty : 1;
    lineTotal = roundCurrency(unitPrice * quantity);
  } else if (unitPrice <= 0 && rawLineTotal !== null && rawLineTotal > 0) {
    quantity = rawQty && rawQty > 0 ? rawQty : 1;
    unitPrice = roundCurrency(rawLineTotal / quantity);
    lineTotal = rawLineTotal;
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

  const stdMatch = trimmed.match(LINE_B_STANDARD_REGEX);
  if (stdMatch) {
    const rawQty = parseSafeLineBQty(stdMatch[1]);
    const unitPrice = parseTurkishPrice(stdMatch[2]);
    const lineTotal = stdMatch[3] ? parseTurkishPrice(stdMatch[3]) : null;
    if (unitPrice !== null && unitPrice > 0) {
      return resolveQuantityAndPrices(rawQty, unitPrice, lineTotal);
    }
  }

  const timesMatch = trimmed.match(LINE_B_TIMES_PREFIX_REGEX);
  if (timesMatch) {
    const rawQty = parsePositiveInt(timesMatch[1]);
    const unitPrice = parseTurkishPrice(timesMatch[2]);
    const lineTotal = timesMatch[3] ? parseTurkishPrice(timesMatch[3]) : null;
    if (unitPrice !== null && unitPrice > 0) {
      return resolveQuantityAndPrices(rawQty, unitPrice, lineTotal);
    }
  }

  // İade Kasası Line B: "1 / 1  2.999,99 TL"
  const iadeQtyMatch = trimmed.match(LINE_B_IADE_QTY_REGEX);
  if (iadeQtyMatch) {
    const rawQty = parsePositiveInt(iadeQtyMatch[1]) ?? 1;
    const unitPrice = parseTurkishPrice(iadeQtyMatch[3]);
    if (unitPrice !== null && unitPrice > 0) {
      return resolveQuantityAndPrices(rawQty, unitPrice, null);
    }
  }

  // İade Kasası Line C fallback when Line B split across columns: "0,00 TL  2.999,99 TL"
  const iadeRefundMatch = trimmed.match(LINE_B_IADE_REFUND_LINE_REGEX);
  if (iadeRefundMatch) {
    const total = parseTurkishPrice(iadeRefundMatch[1]);
    if (total !== null && total > 0) {
      return resolveQuantityAndPrices(1, total, total);
    }
  }

  return null;
}

function parseFooterFromLines(
  lines: string[],
  consumedIndices: Set<number>,
  endIdx: number,
): ReceiptFooterSummary | null {
  let standaloneCount: number | null = null;
  let standaloneTotal: number | null = null;
  const minFooterIdx =
    consumedIndices.size > 0 ? Math.max(...consumedIndices) + 1 : 0;

  for (let i = endIdx - 1; i >= minFooterIdx; i -= 1) {
    if (consumedIndices.has(i)) {
      continue;
    }
    const trimmed = lines[i].trim();
    if (
      !trimmed ||
      /\b(?:AD|ADET)\b/i.test(trimmed) ||
      /^[İI]ade\s+Toplam/i.test(trimmed) ||
      /EUR:|TAKS[İI]T/i.test(trimmed)
    ) {
      continue;
    }

    const totalOnlyMatch = trimmed.match(FOOTER_TOTAL_ONLY_REGEX);
    if (totalOnlyMatch) {
      const expectedTotal = parseTurkishPrice(totalOnlyMatch[1]);
      if (expectedTotal !== null && expectedTotal > 0) {
        return {
          expectedCount: null,
          expectedTotal,
        };
      }
    }

    const countTotalMatch = trimmed.match(FOOTER_COUNT_TOTAL_REGEX);
    if (countTotalMatch) {
      const expectedCount = parsePositiveInt(countTotalMatch[1]);
      const expectedTotal = parseTurkishPrice(countTotalMatch[2]);
      if (
        expectedCount !== null &&
        expectedTotal !== null &&
        expectedTotal > 0
      ) {
        return {
          expectedCount,
          expectedTotal,
        };
      }
    }

    const countOnlyMatch = trimmed.match(FOOTER_COUNT_ONLY_REGEX);
    if (countOnlyMatch && standaloneCount === null) {
      standaloneCount = parsePositiveInt(countOnlyMatch[1]);
    }

    const priceOnlyMatch = trimmed.match(FOOTER_PRICE_ONLY_REGEX);
    if (priceOnlyMatch && standaloneTotal === null) {
      const val = parseTurkishPrice(priceOnlyMatch[1]);
      if (val !== null && val > 0) {
        standaloneTotal = val;
      }
    }
  }

  // Handle split-column layout where right-column total spilled below Kart No:
  if (standaloneCount !== null && standaloneTotal === null) {
    for (let i = lines.length - 1; i >= endIdx; i -= 1) {
      const trimmed = lines[i].trim();
      const priceOnlyMatch = trimmed.match(FOOTER_PRICE_ONLY_REGEX);
      if (priceOnlyMatch) {
        const val = parseTurkishPrice(priceOnlyMatch[1]);
        if (val !== null && val > 0) {
          standaloneTotal = val;
          break;
        }
      }
    }
  }

  if (standaloneCount !== null && standaloneTotal !== null) {
    return {
      expectedCount: standaloneCount,
      expectedTotal: standaloneTotal,
    };
  }

  return null;
}

function matchLineA(line: string): {
  rawRow: string | undefined;
  rawBarcode: string;
  restOfLine: string;
} | null {
  const withRow = line.match(LINE_A_REGEX);
  if (withRow) {
    let rawBarcode = withRow[2];
    let restOfLine = withRow[3] ?? '';
    const clean = sanitizeBarcodeInput(rawBarcode, true);

    // Recover unevenly split barcodes (e.g. "40200009472 17") when completion forms a valid EAN-13
    if (clean.length < 13 && restOfLine) {
      const remaining = 13 - clean.length;
      const tailMatch = restOfLine.match(
        new RegExp(`^([${DIGIT_CHARS}]{${remaining}})(?:\\s+(.*))?$`),
      );
      if (tailMatch) {
        const merged = clean + sanitizeBarcodeInput(tailMatch[1], true);
        if (validateEan13(merged).isValid) {
          rawBarcode = merged;
          restOfLine = tailMatch[2] ?? '';
        }
      }
    }

    return {
      rawRow: withRow[1],
      rawBarcode,
      restOfLine,
    };
  }

  const withoutRow = line.match(LINE_A_NO_ROW_REGEX);
  if (withoutRow) {
    let rawBarcode = withoutRow[1];
    let restOfLine = withoutRow[2] ?? '';
    const clean = sanitizeBarcodeInput(rawBarcode, true);

    if (clean.length < 13 && restOfLine) {
      const remaining = 13 - clean.length;
      const tailMatch = restOfLine.match(
        new RegExp(`^([${DIGIT_CHARS}]{${remaining}})(?:\\s+(.*))?$`),
      );
      if (tailMatch) {
        const merged = clean + sanitizeBarcodeInput(tailMatch[1], true);
        if (validateEan13(merged).isValid) {
          rawBarcode = merged;
          restOfLine = tailMatch[2] ?? '';
        }
      }
    }

    return {
      rawRow: undefined,
      rawBarcode,
      restOfLine,
    };
  }

  return null;
}

/**
 * Repairs single-photo row numbers using contiguous +1 run consensus:
 * marks confirmed consecutive runs as anchors, then snaps isolated corrupted entries
 * (e.g. 10->19, 10->111, 11->21, 1->i1, 8B->0, 9g->0) without masking genuine missing rows.
 */
function repairSequentialRowIndices(items: ReceiptItem[]): void {
  const count = items.length;
  if (count === 0) {
    return;
  }

  const isAnchor = new Array<boolean>(count).fill(false);
  let i = 0;
  while (i < count) {
    let j = i;
    while (
      j + 1 < count &&
      items[j].rowIndex >= 1 &&
      items[j + 1].rowIndex === items[j].rowIndex + 1
    ) {
      j += 1;
    }
    if (j > i) {
      for (let k = i; k <= j; k += 1) {
        isAnchor[k] = true;
      }
    }
    i = j + 1;
  }

  // 1. Sandwiched items where neighbors have difference exactly 2
  for (let k = 1; k < count - 1; k += 1) {
    const prevRow = items[k - 1].rowIndex;
    const nextRow = items[k + 1].rowIndex;
    if (
      prevRow >= 1 &&
      nextRow - prevRow === 2 &&
      items[k].rowIndex !== prevRow + 1
    ) {
      items[k].rowIndex = prevRow + 1;
      isAnchor[k] = true;
    }
  }

  // 2. Forward propagation across isolated corrupted items
  for (let k = 1; k < count; k += 1) {
    if (isAnchor[k]) {
      continue;
    }
    const prevRow = items[k - 1].rowIndex;
    if (prevRow < 1) {
      continue;
    }
    const curRow = items[k].rowIndex;
    const gap = curRow - prevRow;
    const looksCorrupt =
      curRow < 1 ||
      gap <= 0 ||
      gap >= 6 ||
      (gap > 1 && items[k].unitPrice === 0);
    const nextAnchorBlocks =
      k + 1 < count &&
      isAnchor[k + 1] &&
      prevRow + 1 >= items[k + 1].rowIndex;

    if (
      looksCorrupt &&
      !nextAnchorBlocks &&
      (isAnchor[k - 1] || curRow < 1 || gap <= 0 || gap >= 6)
    ) {
      items[k].rowIndex = prevRow + 1;
      isAnchor[k] = true;
    }
  }

  // 3. Backward propagation across isolated leading corrupted items
  for (let k = count - 2; k >= 0; k -= 1) {
    if (isAnchor[k]) {
      continue;
    }
    const nextRow = items[k + 1].rowIndex;
    if (nextRow < 2) {
      continue;
    }
    const curRow = items[k].rowIndex;
    const gap = nextRow - curRow;
    const looksCorrupt = curRow < 1 || curRow >= nextRow || gap >= 6;
    const prevAnchorBlocks =
      k > 0 && isAnchor[k - 1] && nextRow - 1 <= items[k - 1].rowIndex;

    if (
      looksCorrupt &&
      !prevAnchorBlocks &&
      (isAnchor[k + 1] || curRow < 1 || curRow >= nextRow)
    ) {
      items[k].rowIndex = nextRow - 1;
      isAnchor[k] = true;
    }
  }

  // 4. Isolated single item with missing row number
  if (count === 1 && items[0].rowIndex < 1) {
    items[0].rowIndex = 1;
  }

  // 5. Rebuild composite ids after any repair
  for (const item of items) {
    item.id = `${item.rowIndex}_${item.barcode}`;
  }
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

  let endIdx = lines.length;
  for (let i = 0; i < lines.length; i += 1) {
    if (END_OF_LIST_REGEX.test(lines[i])) {
      endIdx = i;
      break;
    }
  }

  const items: ReceiptItem[] = [];
  const consumedIndices = new Set<number>();

  for (let i = 0; i < endIdx; i += 1) {
    const lineA = lines[i];
    const matchedA = matchLineA(lineA);
    if (!matchedA) {
      continue;
    }

    const rowIndex = parseRowToken(matchedA.rawRow);
    const barcode = sanitizeBarcodeInput(matchedA.rawBarcode, true);
    if (!/^\d{11,15}$/.test(barcode)) {
      continue;
    }

    consumedIndices.add(i);
    let restOfLine = matchedA.restOfLine;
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

    // Otherwise check up to 6 lines ahead for Line B (stopping at next Line A or footer)
    if (!parsedB) {
      let pendingIadeQty: number | null = null;
      for (
        let lookahead = i + 1;
        lookahead <= Math.min(i + 6, endIdx - 1);
        lookahead += 1
      ) {
        const nextLine = lines[lookahead];
        if (matchLineA(nextLine)) {
          break;
        }
        const candidateB = parseLineB(nextLine);
        if (candidateB) {
          parsedB = candidateB;
          consumedIndices.add(lookahead);
          i = lookahead;
          break;
        }
        if (pendingIadeQty === null) {
          const iadeQtyOnly = nextLine.match(LINE_B_IADE_QTY_ONLY_REGEX);
          if (iadeQtyOnly) {
            pendingIadeQty = parsePositiveInt(iadeQtyOnly[1]) ?? 1;
            consumedIndices.add(lookahead);
            continue;
          }
        } else {
          const splitPrice = nextLine.match(FOOTER_PRICE_ONLY_REGEX);
          if (splitPrice) {
            const val = parseTurkishPrice(splitPrice[1]);
            if (val !== null && val > 0) {
              parsedB = resolveQuantityAndPrices(pendingIadeQty, val, null);
              consumedIndices.add(lookahead);
              i = lookahead;
              break;
            }
          }
        }
        if (
          FOOTER_TOTAL_ONLY_REGEX.test(nextLine) ||
          FOOTER_COUNT_TOTAL_REGEX.test(nextLine)
        ) {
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

  repairSequentialRowIndices(items);

  const footer = parseFooterFromLines(lines, consumedIndices, endIdx);

  return {
    items,
    footer,
    rawText,
  };
}
