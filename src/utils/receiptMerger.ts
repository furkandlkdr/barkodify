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

/**
 * Merges newly scanned OCR items into existing receipt items.
 * - Deduplicates OCR items strictly by composite `${rowIndex}_${barcode}` key
 *   so identical barcodes on different receipt rows stay separate.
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
    if (!prev) {
      ocrMap.set(key, nextItem);
      continue;
    }

    if (prev.isManuallyEdited) {
      continue;
    }

    const prevScore = scoreReceiptItemCompleteness(prev);
    const nextScore = scoreReceiptItemCompleteness(nextItem);

    if (nextScore > prevScore) {
      ocrMap.set(key, {
        ...nextItem,
        id: prev.id,
        isScanned: prev.isScanned,
      });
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

  const countDiff = totalQuantity - footer.expectedCount;
  const amountDiff = roundCurrency(totalAmount - footer.expectedTotal);
  const isVerified = countDiff === 0 && Math.abs(amountDiff) <= 0.05;

  return {
    totalQuantity,
    totalAmount,
    footer,
    status: isVerified ? 'verified' : 'mismatch',
    countDiff,
    amountDiff,
  };
}
