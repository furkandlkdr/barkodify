import { describe, expect, it } from 'vitest';
import { detectMissingRows, evaluateReceiptSummary } from '../receiptMerger';
import { parseReceiptText, SAMPLE_RECEIPT_TEXT } from '../receiptParser';

describe('receiptParser', () => {
  it('parses the standard POS receipt lines and footer accurately', () => {
    const raw = `1 4030000042515 C.K K27 106 MNT A.MA %10 10820
1 AD x 799,99 TL 799,99
2 4030000042461 C.K K27 106 MNT BEYA %10 10820
1 AD x 799,99 TL 799,99
5 4050000514379 KAGI Y25 SIYAH ERKEK %10 10820
1 AD x 3.999,99 TL 3.999,99
7 x 14.199,93`;

    const result = parseReceiptText(raw);
    expect(result.items).toHaveLength(3);

    expect(result.items[0]).toMatchObject({
      id: '1_4030000042515',
      rowIndex: 1,
      barcode: '4030000042515',
      productName: 'C.K K27 106 MNT A.MA',
      quantity: 1,
      unitPrice: 799.99,
      lineTotal: 799.99,
      isValidBarcode: true,
      barcodeFormat: 'EAN13',
    });

    expect(result.items[1]).toMatchObject({
      id: '2_4030000042461',
      rowIndex: 2,
      barcode: '4030000042461',
      productName: 'C.K K27 106 MNT BEYA',
      quantity: 1,
      unitPrice: 799.99,
      lineTotal: 799.99,
      isValidBarcode: true,
    });

    expect(result.items[2]).toMatchObject({
      id: '5_4050000514379',
      rowIndex: 5,
      barcode: '4050000514379',
      productName: 'KAGI Y25 SIYAH ERKEK',
      quantity: 1,
      unitPrice: 3999.99,
      lineTotal: 3999.99,
      isValidBarcode: true,
    });

    expect(result.footer).toEqual({
      expectedCount: 7,
      expectedTotal: 14199.93,
    });
  });

  it('fixes OCR digit confusions in barcodes/prices without altering letters in productName', () => {
    const raw = `I 4O3OOOOO425l5 BOSS OSLO BEYAZ %10 10820
l AD x 799,99 TL 799,99
2 4050000514379 KAGI Y25 SIYAH %10 10820
1 AD x 3.999.99 T1 3.999,99`;

    const result = parseReceiptText(raw);
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({
      rowIndex: 1,
      barcode: '4030000042515',
      productName: 'BOSS OSLO BEYAZ',
      quantity: 1,
      unitPrice: 799.99,
      lineTotal: 799.99,
      isValidBarcode: true,
    });
    expect(result.items[1]).toMatchObject({
      rowIndex: 2,
      barcode: '4050000514379',
      productName: 'KAGI Y25 SIYAH',
      unitPrice: 3999.99,
      lineTotal: 3999.99,
    });
  });

  it('recovers or corrects quantity using Math.round(lineTotal / unitPrice)', () => {
    const raw = `1 4030000042515 C.K K27 106 MNT A.MA %10 10820
AD x 799,99 TL 2.399,97
2 4030000042461 C.K K27 106 MNT BEYA %10 10820
1 AD x 799,99 TL 1.599,98`;

    const result = parseReceiptText(raw);
    expect(result.items).toHaveLength(2);

    expect(result.items[0].quantity).toBe(3);
    expect(result.items[0].quantityAutoCorrected).toBe(true);

    expect(result.items[1].quantity).toBe(2);
    expect(result.items[1].quantityAutoCorrected).toBe(true);
  });

  it('keeps invalid checksum barcodes and flags them for CODE128 fallback', () => {
    const raw = `1 4030000042510 C.K K27 HATALI %10 10820
2 AD x 500,00 TL 1.000,00`;

    const result = parseReceiptText(raw);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      barcode: '4030000042510',
      quantity: 2,
      isValidBarcode: false,
      barcodeFormat: 'CODE128',
    });
  });

  it('handles merged Line A + Line B on the same OCR line', () => {
    const raw = `3 4030000042515 C.K K27 106 MNT A.MA %10 10820 2 AD x 799,99 TL 1.599,98`;
    const result = parseReceiptText(raw);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      rowIndex: 3,
      barcode: '4030000042515',
      productName: 'C.K K27 106 MNT A.MA',
      quantity: 2,
      unitPrice: 799.99,
      lineTotal: 1599.98,
    });
  });

  it('parses the built-in SAMPLE_RECEIPT_TEXT consistently', () => {
    const result = parseReceiptText(SAMPLE_RECEIPT_TEXT);
    expect(result.items).toHaveLength(5);
    expect(result.footer).toEqual({
      expectedCount: 7,
      expectedTotal: 14199.93,
    });
  });

  it('recovers i/i1 row numbers and repairs misread row 4 while preserving duplicate barcodes across rows', () => {
    const raw = `i1 4030000042515 C.K K27 106 MNT A.MA 0510 10820
1AD»x 799,99 TL 79
2 4030000042461 C.K K27 106 MNT BEYA 0.410 10820
DADx 799,99 TL 79€
3. 4060000405720 C.K K27 106 MNT LACI 0410 10820
LADx 799,99 TL 799
1 4030000042515 C.K K27 106 MNT A.MA 0410 10820
1ADx 799,99 TL 799,
5 4050000514379 KAGI Y25 SIYAH ERKEK 0410 10820
1ADx 3.999,99 TL 3.999,
6 4060000686921 C.K K27 9248 FITHIT 0410 10820
1ADx 2.999,99 TL 2.999,6
7 4085000071652 DURAK K27 GRİ ERKEK 0410 10820
1ADx 3.999,99 TL 3.999,9
7x 14.199,9:`;

    const result = parseReceiptText(raw);
    expect(result.items).toHaveLength(7);
    expect(result.items.map((i) => i.rowIndex)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(result.items.map((i) => i.id)).toEqual([
      '1_4030000042515',
      '2_4030000042461',
      '3_4060000405720',
      '4_4030000042515',
      '5_4050000514379',
      '6_4060000686921',
      '7_4085000071652',
    ]);
    expect(result.items.every((i) => i.isValidBarcode)).toBe(true);
    expect(result.items[0].productName).toBe('C.K K27 106 MNT A.MA');
    expect(result.items[5].productName).toBe('C.K K27 9248 FITHIT');
    expect(result.items.map((i) => i.lineTotal)).toEqual([
      799.99, 799.99, 799.99, 799.99, 3999.99, 2999.99, 3999.99,
    ]);
    expect(detectMissingRows(result.items)).toEqual([]);
    expect(evaluateReceiptSummary(result.items, result.footer)).toMatchObject({
      status: 'verified',
      totalQuantity: 7,
      totalAmount: 14199.93,
    });
  });

  it('handles lowercase i row prefix before barcode and does not mask genuine missing rows', () => {
    const rawWithI = `i 4030000042515 C.K K27 106 MNT A.MA %10 10820
1 AD x 799,99 TL 799,99
2 4030000042461 C.K K27 106 MNT BEYA %10 10820
1 AD x 799,99 TL 799,99
4 4030000042515 C.K K27 106 MNT A.MA %10 10820
1 AD x 799,99 TL 799,99`;

    const result = parseReceiptText(rawWithI);
    expect(result.items.map((i) => i.rowIndex)).toEqual([1, 2, 4]);
    expect(detectMissingRows(result.items)).toEqual([3]);
  });
});
