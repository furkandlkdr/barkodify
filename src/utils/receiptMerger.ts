import type {
  ReceiptFooterSummary,
  ReceiptItem,
  ReceiptVerificationStatus,
} from '../types/receipt';
import { roundCurrency } from './numberFormat';

function scoreReceiptItemCompleteness(item: ReceiptItem): number {
  let score = 0;
  if (item.isValidBarcode) score += 10;
  if (item.lineTotal > 0) score += 5;
  if (item.unitPrice > 0) score += 5;
  if (item.productName && item.productName !== 'Bilinmeyen Ürün') {
    score += Math.min(8, Math.floor(item.productName.length / 4));
  }
  return score;
}

function getCompositeKey(item: ReceiptItem): string {
  return `${item.rowIndex}_${item.barcode}`;
}

export function barcodeHammingDistance(a: string, b: string): number {
  if (a.length !== b.length) {
    return Infinity;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      diff += 1;
    }
  }
  return diff;
}

/**
 * Computes Levenshtein edit distance between two barcode strings with a max-2
 * length-diff fast reject so shifted OCR duplicates (insert + delete) are caught.
 */
export function barcodeEditDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) {
    return Infinity;
  }

  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);

  for (let i = 1; i <= m; i += 1) {
    const curr = new Array<number>(n + 1);
    curr[0] = i;
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }

  return prev[n];
}

function mergeTwoOcrItems(
  base: ReceiptItem,
  richer: ReceiptItem,
  preserveId: boolean,
): ReceiptItem {
  const useRicherName =
    richer.productName !== 'Bilinmeyen Ürün' ||
    base.productName === 'Bilinmeyen Ürün';
  const useRicherPrice = richer.lineTotal > 0 || base.lineTotal <= 0;

  return {
    ...richer,
    id: preserveId ? base.id : richer.id,
    isScanned: base.isScanned,
    productName: useRicherName ? richer.productName : base.productName,
    quantity: useRicherPrice ? richer.quantity : base.quantity,
    unitPrice: useRicherPrice ? richer.unitPrice : base.unitPrice,
    lineTotal: useRicherPrice ? richer.lineTotal : base.lineTotal,
  };
}

/**
 * Merges newly scanned OCR items into existing receipt items.
 * - Deduplicates OCR items strictly by composite `${rowIndex}_${barcode}` key
 *   so identical barcodes on different receipt rows stay separate.
 * - Upgrades same-row Hamming <= 2 invalid barcodes when a valid EAN-13 is available.
 * - Preserves manually edited records and scanned state.
 * - Preserves manually added items and sorts the final list by ascending `rowIndex`.
 */
export function mergeReceiptItems(
  existing: ReceiptItem[],
  incoming: ReceiptItem[],
): ReceiptItem[] {
  const ocrMap = new Map<string, ReceiptItem>();
  const manualItems: ReceiptItem[] = [];

  for (const item of existing) {
    if (item.isManual) {
      manualItems.push(item);
    } else {
      ocrMap.set(getCompositeKey(item), item);
    }
  }

  for (const nextItem of incoming) {
    if (nextItem.isManual) {
      manualItems.push(nextItem);
      continue;
    }

    const key = getCompositeKey(nextItem);
    const prev = ocrMap.get(key);
    if (prev) {
      if (prev.isManuallyEdited) {
        continue;
      }

      const prevScore = scoreReceiptItemCompleteness(prev);
      const nextScore = scoreReceiptItemCompleteness(nextItem);

      if (nextScore > prevScore) {
        ocrMap.set(key, mergeTwoOcrItems(prev, nextItem, true));
      } else if (prev.lineTotal === 0 && nextItem.lineTotal > 0) {
        ocrMap.set(key, {
          ...prev,
          quantity: nextItem.quantity,
          unitPrice: nextItem.unitPrice,
          lineTotal: nextItem.lineTotal,
        });
      }
      continue;
    }

    // Same rowIndex with a near-identical barcode (including 1-char shifted duplicates): prefer valid EAN-13
    let handledFuzzyMatch = false;
    if (nextItem.rowIndex >= 1) {
      for (const [existingKey, existingItem] of ocrMap.entries()) {
        if (
          !existingItem.isManuallyEdited &&
          existingItem.rowIndex === nextItem.rowIndex &&
          barcodeEditDistance(existingItem.barcode, nextItem.barcode) <= 2
        ) {
          if (nextItem.isValidBarcode && !existingItem.isValidBarcode) {
            ocrMap.delete(existingKey);
            ocrMap.set(key, mergeTwoOcrItems(existingItem, nextItem, false));
            handledFuzzyMatch = true;
            break;
          }
          if (!nextItem.isValidBarcode && existingItem.isValidBarcode) {
            if (existingItem.lineTotal === 0 && nextItem.lineTotal > 0) {
              ocrMap.set(existingKey, {
                ...existingItem,
                quantity: nextItem.quantity,
                unitPrice: nextItem.unitPrice,
                lineTotal: nextItem.lineTotal,
              });
            }
            handledFuzzyMatch = true;
            break;
          }
        }
      }
    }

    if (!handledFuzzyMatch) {
      ocrMap.set(key, nextItem);
    }
  }

  const combined = [...ocrMap.values(), ...manualItems];

  return combined.sort((a, b) => {
    if (a.rowIndex !== b.rowIndex) {
      return a.rowIndex - b.rowIndex;
    }
    if (a.isManual !== b.isManual) {
      return a.isManual ? 1 : -1;
    }
    return a.id.localeCompare(b.id);
  });
}

/**
 * Detects gaps in sequential receipt row indices (e.g. 1, 2, 4 -> [3]).
 */
export function detectMissingRows(items: ReceiptItem[]): number[] {
  const ocrRows = items
    .filter((item) => !item.isManual && item.rowIndex >= 1)
    .map((item) => item.rowIndex);

  if (ocrRows.length === 0) {
    return [];
  }

  const maxRow = Math.max(...ocrRows);
  const presentRows = new Set(
    items
      .filter((item) => item.rowIndex >= 1)
      .map((item) => item.rowIndex),
  );

  const missing: number[] = [];
  for (let row = 1; row <= maxRow; row += 1) {
    if (!presentRows.has(row)) {
      missing.push(row);
    }
  }

  return missing;
}

/**
 * Compares summed quantities and amounts from all items against the detected receipt footer.
 */
export function evaluateReceiptSummary(
  items: ReceiptItem[],
  footer: ReceiptFooterSummary | null,
): ReceiptVerificationStatus {
  const totalQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = roundCurrency(
    items.reduce((sum, item) => sum + item.lineTotal, 0),
  );

  if (!footer) {
    return {
      totalQuantity,
      totalAmount,
      footer: null,
      status: 'no_footer',
      countDiff: 0,
      amountDiff: 0,
    };
  }

  const countDiff =
    footer.expectedCount !== null ? totalQuantity - footer.expectedCount : 0;
  const amountDiff = roundCurrency(totalAmount - footer.expectedTotal);
  const isVerified =
    (footer.expectedCount === null || countDiff === 0) &&
    Math.abs(amountDiff) <= 0.05;

  return {
    totalQuantity,
    totalAmount,
    footer,
    status: isVerified ? 'verified' : 'mismatch',
    countDiff,
    amountDiff,
  };
}
