const TURKISH_CHAR_MAP: Record<string, string> = {
  İ: 'i',
  I: 'i',
  ı: 'i',
  Ğ: 'g',
  ğ: 'g',
  Ü: 'u',
  ü: 'u',
  Ş: 's',
  ş: 's',
  Ö: 'o',
  ö: 'o',
  Ç: 'c',
  ç: 'c',
};

const MAX_SLUG_LENGTH = 60;

/**
 * Converts a Turkish receipt title into a clean ASCII URL/filename-safe slug.
 * Example: "AHMET MEHMET" -> "ahmet-mehmet"
 */
export function slugifyTurkishTitle(raw: string): string {
  let cleaned = raw.trim();
  if (!cleaned) {
    return 'fis';
  }

  // Strip user-typed .pdf or -barkodify suffix so we never double-suffix
  cleaned = cleaned.replace(/\.pdf$/i, '').replace(/-barkodify$/i, '');

  const mapped = cleaned.replace(
    /[İIıĞğÜüŞşÖöÇç]/g,
    (ch) => TURKISH_CHAR_MAP[ch] ?? ch,
  );

  let slug = mapped
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (slug.length > MAX_SLUG_LENGTH) {
    slug = slug.slice(0, MAX_SLUG_LENGTH).replace(/-+$/g, '');
  }

  return slug || 'fis';
}

/**
 * Builds the exported PDF filename from a receipt title.
 * Example: "AHMET MEHMET" -> "ahmet-mehmet-barkodify.pdf"
 */
export function buildPdfFilename(title: string): string {
  return `${slugifyTurkishTitle(title)}-barkodify.pdf`;
}

/**
 * Splits receipt items across A4 pages without ever splitting an individual card.
 */
export function paginateReceiptItems<T>(
  items: readonly T[],
  firstPageCapacity = 5,
  nextPageCapacity = 6,
): T[][] {
  if (items.length === 0) {
    return [];
  }

  const firstCap = Math.max(1, firstPageCapacity);
  const nextCap = Math.max(1, nextPageCapacity);
  const pages: T[][] = [];

  pages.push(items.slice(0, firstCap));

  let offset = firstCap;
  while (offset < items.length) {
    pages.push(items.slice(offset, offset + nextCap));
    offset += nextCap;
  }

  return pages;
}
