import { describe, expect, it } from 'vitest';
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
});
