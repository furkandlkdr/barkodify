import { describe, expect, it } from 'vitest';
import {
  buildPdfFilename,
  paginateReceiptItems,
  slugifyTurkishTitle,
} from '../pdfFilename';

describe('pdfFilename utilities', () => {
  it('formats standard uppercase title to <slug>-barkodify.pdf', () => {
    expect(slugifyTurkishTitle('AHMET MEHMET')).toBe('ahmet-mehmet');
    expect(buildPdfFilename('AHMET MEHMET')).toBe('ahmet-mehmet-barkodify.pdf');
  });

  it('maps Turkish characters cleanly without diacritic leftovers', () => {
    expect(buildPdfFilename('ŞÜKRÜ ÇELİK')).toBe('sukru-celik-barkodify.pdf');
    expect(buildPdfFilename('İSMAİL IŞIK')).toBe('ismail-isik-barkodify.pdf');
    expect(buildPdfFilename('ÖMER ĞÜR')).toBe('omer-gur-barkodify.pdf');
  });

  it('normalizes punctuation, slashes, and extra whitespace', () => {
    expect(buildPdfFilename('  Ahmet / Mehmet #2!  ')).toBe(
      'ahmet-mehmet-2-barkodify.pdf',
    );
  });

  it('falls back to fis-barkodify.pdf when title is empty or symbols only', () => {
    expect(buildPdfFilename('')).toBe('fis-barkodify.pdf');
    expect(buildPdfFilename('   ')).toBe('fis-barkodify.pdf');
    expect(buildPdfFilename('---***---')).toBe('fis-barkodify.pdf');
  });

  it('prevents duplicate -barkodify.pdf suffixing', () => {
    expect(buildPdfFilename('ahmet-mehmet-barkodify.pdf')).toBe(
      'ahmet-mehmet-barkodify.pdf',
    );
    expect(buildPdfFilename('AHMET MEHMET.pdf')).toBe(
      'ahmet-mehmet-barkodify.pdf',
    );
  });

  it('truncates long titles to max 60 chars without trailing hyphen', () => {
    const longTitle =
      'uzun musteri adi ve soyadi magazasi kasa iptal fisi numarasi 1234567890';
    const slug = slugifyTurkishTitle(longTitle);
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith('-')).toBe(false);
    expect(buildPdfFilename(longTitle)).toBe(`${slug}-barkodify.pdf`);
  });

  it('paginates receipt items cleanly without splitting cards', () => {
    expect(paginateReceiptItems([])).toEqual([]);
    expect(paginateReceiptItems([1])).toEqual([[1]]);
    expect(paginateReceiptItems([1, 2, 3, 4, 5])).toEqual([[1, 2, 3, 4, 5]]);
    expect(paginateReceiptItems([1, 2, 3, 4, 5, 6, 7])).toEqual([
      [1, 2, 3, 4, 5],
      [6, 7],
    ]);
    expect(
      paginateReceiptItems([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
    ).toEqual([
      [1, 2, 3, 4, 5],
      [6, 7, 8, 9, 10, 11],
      [12],
    ]);
  });
});
