import { describe, expect, it } from 'vitest';
import type { ReceiptItem } from '../../types/receipt';
import {
  detectMissingRows,
  evaluateReceiptSummary,
  mergeReceiptItems,
} from '../receiptMerger';

function makeItem(overrides: Partial<ReceiptItem> = {}): ReceiptItem {
  const rowIndex = overrides.rowIndex ?? 1;
  const barcode = overrides.barcode ?? '4030000042515';
  return {
    id: overrides.id ?? `${rowIndex}_${barcode}`,
    rowIndex,
    barcode,
    productName: 'C.K K27 106 MNT A.MA',
    quantity: 1,
    unitPrice: 799.99,
    lineTotal: 799.99,
    isValidBarcode: true,
    barcodeFormat: 'EAN13',
    isScanned: false,
    isManual: false,
    ...overrides,
  };
}

describe('receiptMerger', () => {
  it('deduplicates strictly by composite rowIndex_barcode key while keeping duplicate barcodes on different rows', () => {
    const photo1 = [
      makeItem({ rowIndex: 1, barcode: '4030000042515', isScanned: true }),
      makeItem({
        rowIndex: 2,
        barcode: '4030000042461',
        unitPrice: 0,
        lineTotal: 0,
      }),
    ];

    const photo2 = [
      // Duplicate row 2 with richer price info
      makeItem({
        rowIndex: 2,
        barcode: '4030000042461',
        unitPrice: 799.99,
        lineTotal: 799.99,
      }),
      // Same barcode as row 1, but on row 4 -> MUST remain distinct
      makeItem({ rowIndex: 4, barcode: '4030000042515' }),
    ];

    const merged = mergeReceiptItems(photo1, photo2);
    expect(merged).toHaveLength(3);
    expect(merged.map((i) => i.rowIndex)).toEqual([1, 2, 4]);
    expect(merged[0].isScanned).toBe(true);
    expect(merged[1].lineTotal).toBe(799.99);
  });

  it('preserves manually edited fields when overlapping photo rescans the same row', () => {
    const existing = [
      makeItem({
        rowIndex: 1,
        barcode: '4030000042515',
        quantity: 3,
        lineTotal: 2399.97,
        isManuallyEdited: true,
      }),
    ];
    const incoming = [
      makeItem({
        rowIndex: 1,
        barcode: '4030000042515',
        quantity: 1,
        lineTotal: 799.99,
      }),
    ];

    const merged = mergeReceiptItems(existing, incoming);
    expect(merged).toHaveLength(1);
    expect(merged[0].quantity).toBe(3);
    expect(merged[0].lineTotal).toBe(2399.97);
  });

  it('detects missing sequential row indices', () => {
    const items = [
      makeItem({ rowIndex: 1 }),
      makeItem({ rowIndex: 2, barcode: '4030000042461' }),
      makeItem({ rowIndex: 5, barcode: '4050000514379' }),
    ];
    expect(detectMissingRows(items)).toEqual([3, 4]);

    // Adding a manual item for row 3 resolves row 3 gap
    const withManual3 = [
      ...items,
      makeItem({ id: 'manual_3', rowIndex: 3, isManual: true }),
    ];
    expect(detectMissingRows(withManual3)).toEqual([4]);
  });

  it('verifies receipt totals against footer summary', () => {
    const items = [
      makeItem({ rowIndex: 1, quantity: 2, lineTotal: 1599.98 }),
      makeItem({
        rowIndex: 2,
        barcode: '4030000042461',
        quantity: 1,
        lineTotal: 799.99,
      }),
    ];

    expect(
      evaluateReceiptSummary(items, {
        expectedCount: 3,
        expectedTotal: 2399.97,
      }),
    ).toMatchObject({
      status: 'verified',
      totalQuantity: 3,
      totalAmount: 2399.97,
      countDiff: 0,
      amountDiff: 0,
    });

    expect(
      evaluateReceiptSummary(items, {
        expectedCount: 4,
        expectedTotal: 3199.96,
      }),
    ).toMatchObject({
      status: 'mismatch',
      countDiff: -1,
    });

    expect(evaluateReceiptSummary(items, null).status).toBe('no_footer');
  });
});
