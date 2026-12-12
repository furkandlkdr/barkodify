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

  it('repairs row outliers like 10->19, 10->111, 11->21, 8B/9g/VT/1N without masking missing rows', () => {
    const raw = `VT "4090000430330 TROY K27 26848 SIYAH o, 10
1lADx 999,99 TL 999,99 TU
2 4810140310152 MARETEKS K27 4412-C6 0010
1ÂAÂADx 1.399,99 TL 1.399,99 TL
3 4060000677202 C.K K27 3035 MNT KAP 0410
DADx 599,99 TL 599,99 TL
4 4090000287675 C.K K27 27030 MNT LA 0510
LDADXx 999,99 TL 999,99 TL
5 4060000755436 C.K K27 978 MNT ERK 0410
1ADXx 799,99 TL 799,99 TL
6 4090000459263 GMEN 1300 HAKIKI DER 6410
1ADx 399,99 TL 399,99 TL
7 4020000846794 C.K K27 2427 CTK GOM 0410
1ADXx 599,99 TL 599,99 TL
8B 3950000258284 C.K K27 295 D GOMLEK 0410
1ADx 699,99 TL 699,99 TL
9g 3950000166817 C.K K27 288 GOMLEK K 0010
1ADx 699,99 TL 699,99 TL
111 4085000246661 GUL K27 DUZ RENK KAL 05 10
1ADx 399,99 TL 399,99 TL
21 4085000246876 GUL K27 DUZ RENK KAL 0010
1ADx 399,99 TL 399,99 TL`;

    const result = parseReceiptText(raw);
    expect(result.items).toHaveLength(11);
    expect(result.items.map((item) => item.rowIndex)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
    expect(result.items[0].productName).toBe('TROY K27 26848 SIYAH');
    expect(result.items[0].quantity).toBe(1);
    expect(result.items[0].lineTotal).toBe(999.99);
    expect(result.items[1].productName).toBe('MARETEKS K27 4412-C6');
    expect(result.items[2].productName).toBe('C.K K27 3035 MNT KAP');
    expect(result.items[9].productName).toBe('GUL K27 DUZ RENK KAL');
    expect(result.items.every((item) => item.isValidBarcode)).toBe(true);
    expect(detectMissingRows(result.items)).toEqual([]);
  });

  it('parses Iade Kasasi layout, split barcodes, count-optional Toplam footer, and ignores customer panel stickers', () => {
    const raw = `1 4010000090259 C.K K27 3118 MNT TAK 0010 8679
'ı/ı 2.999,99 TL;
0,00 TL 2.999,99 TL;
2 4090000459263 GMEN 1300 HAKIKI DER 04410 8679
1/1 399,99 TL
0,00 TL 399,99 TL
3 40200009472 17 C.K K27 2433 MNT GOM 044910 8679
|
1/1
0,00 TL 1.009,99 TL!
Toplam : 4.409,97 TL
İade Toplamı: 0,00 TL
Kart No: ********
Merkez OK&Magaza OK (KS: 0)
1 6840973302067 STICKER NOT ITEM 0410`;

    const result = parseReceiptText(raw);
    expect(result.items).toHaveLength(3);
    expect(result.items.map((i) => i.barcode)).toEqual([
      '4010000090259',
      '4090000459263',
      '4020000947217',
    ]);
    expect(result.items.every((i) => i.isValidBarcode)).toBe(true);
    expect(result.items.map((i) => i.lineTotal)).toEqual([
      2999.99, 399.99, 1009.99,
    ]);
    expect(result.footer).toEqual({
      expectedCount: null,
      expectedTotal: 4409.97,
    });
    expect(evaluateReceiptSummary(result.items, result.footer)).toMatchObject({
      status: 'verified',
      totalQuantity: 3,
      totalAmount: 4409.97,
    });
  });

  it('parses noisy and split-column POS footers cleanly', () => {
    const noisyInline = `1 4030000042515 C.K K27 106 MNT A.MA %10
1 AD x 799,99 TL 799,99
1xBERR 799,99 TL — L`;
    const r1 = parseReceiptText(noisyInline);
    expect(r1.footer).toEqual({ expectedCount: 1, expectedTotal: 799.99 });

    const splitFooter = `1 4090000147456j CRASH K27 42 19LACI 0.010 | a
1ADx 2.499,99 TL 2.499,99 11) —
1x
Kart No: ********
2.499,99 TL`;
    const r2 = parseReceiptText(splitFooter);
    expect(r2.items[0]).toMatchObject({
      rowIndex: 1,
      barcode: '4090000147456',
      productName: 'CRASH K27 42 19LACI',
      lineTotal: 2499.99,
    });
    expect(r2.footer).toEqual({ expectedCount: 1, expectedTotal: 2499.99 });
  });

  it('ignores header 1x tokens above items, handles split Iade 1/1 prices, and cleans Unicode/digit VAT tails', () => {
    const raw = `KULLANICI : BERFİN E.
İx
TAKSITLI FIYAT
9 4060000705899 C.K K27 6220 MNTNAV 0010 8679
1/1
|
1.199,99 TL
10 4090000459270 GMEN 1300 HAKIKI DER 0410 Ş
1 AD x 399,99 TL
11 4090000459263 GMEN 1300 HAKIKI DER 0410 —
1 AD x 399,99 TL
12 4060000802017 C.K K27 269 MNT U.K 0010 4
1 AD x 699,99 TL
Kart No: ********
699,99 TL`;

    const result = parseReceiptText(raw);
    expect(result.items).toHaveLength(4);
    expect(result.items[0]).toMatchObject({
      rowIndex: 9,
      quantity: 1,
      unitPrice: 1199.99,
      lineTotal: 1199.99,
    });
    expect(result.items.slice(1).map((i) => i.productName)).toEqual([
      'GMEN 1300 HAKIKI DER',
      'GMEN 1300 HAKIKI DER',
      'C.K K27 269 MNT U.K',
    ]);
    expect(result.footer).toBeNull();
  });
});
