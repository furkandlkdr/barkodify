import JsBarcode from 'jsbarcode';
import type {
  BarcodeFormat,
  ReceiptItem,
  ReceiptVerificationStatus,
} from '../types/receipt';
import { formatTurkishPrice } from '../utils/numberFormat';
import {
  buildPdfFilename,
  paginateReceiptItems,
} from '../utils/pdfFilename';

const PAGE_WIDTH = 1654; // A4 portrait at ~200 DPI
const PAGE_HEIGHT = 2339;
const PAGE_PAD_X = 84;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_PAD_X * 2;
const CARD_HEIGHT = 328;
const CARD_GAP = 22;

const SANS_FONT =
  'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
const MONO_FONT =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

export interface ExportReceiptPdfOptions {
  title: string;
  items: ReceiptItem[];
  summary: ReceiptVerificationStatus;
  missingRows: number[];
  mode: 'download' | 'share';
}

export interface ExportReceiptPdfResult {
  filename: string;
  method: 'download' | 'share';
  cancelled?: boolean;
}

/**
 * Warms the lazy jsPDF chunk when opening the export dialog so button taps stay
 * within mobile browsers' transient user-activation window.
 */
export function preloadPdfEngine(): Promise<void> {
  return import('jspdf').then(() => undefined);
}

/**
 * Checks whether the current browser supports sharing generated PDF files via Web Share API.
 */
export function canSharePdfFiles(): boolean {
  try {
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.share !== 'function' ||
      typeof navigator.canShare !== 'function' ||
      typeof File !== 'function'
    ) {
      return false;
    }
    const probe = new File([''], 'barkodify.pdf', { type: 'application/pdf' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

function isIosStandalonePwa(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') {
    return false;
  }
  const navWithStandalone = navigator as Navigator & { standalone?: boolean };
  const isIos = /iPad|iPhone|iPod/i.test(navigator.userAgent);
  const isStandalone =
    navWithStandalone.standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true;
  return isIos && isStandalone;
}

function formatReceiptDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return ['Barkodify Fişi'];
  }

  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      if (lines.length === maxLines) {
        return ellipsizeLastLine(ctx, lines, word, maxWidth);
      }
      current = word;
    } else {
      lines.push(ellipsizeSingleLine(ctx, word, maxWidth));
      if (lines.length === maxLines) {
        return lines;
      }
      current = '';
    }
  }

  if (current) {
    if (lines.length < maxLines) {
      lines.push(current);
    } else {
      return ellipsizeLastLine(ctx, lines, current, maxWidth);
    }
  }

  return lines;
}

function ellipsizeSingleLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (maxWidth <= 20) {
    return '…';
  }
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  let end = text.length;
  while (end > 0 && ctx.measureText(`${text.slice(0, end)}…`).width > maxWidth) {
    end -= 1;
  }
  return `${text.slice(0, end).trimEnd()}…`;
}

function ellipsizeLastLine(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  overflowToken: string,
  maxWidth: number,
): string[] {
  const updated = [...lines];
  const lastIdx = updated.length - 1;
  const combined = `${updated[lastIdx]} ${overflowToken}`;
  updated[lastIdx] = ellipsizeSingleLine(ctx, combined, maxWidth);
  return updated;
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  bg: string,
  fg: string,
  font: string,
  height: number,
  padX: number,
  radius = 8,
): number {
  ctx.font = font;
  const textWidth = ctx.measureText(label).width;
  const width = Math.ceil(textWidth + padX * 2);

  ctx.fillStyle = bg;
  drawRoundedRect(ctx, x, y, width, height, radius);
  ctx.fill();

  ctx.fillStyle = fg;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + padX, y + height / 2 + 1);

  return width;
}

function renderBarcodeToCanvas(
  value: string,
  format: BarcodeFormat,
): HTMLCanvasElement | null {
  const cleanValue = value.trim();
  if (!cleanValue) {
    return null;
  }

  const canvas = document.createElement('canvas');
  const commonOptions: JsBarcode.Ean13Options = {
    background: '#FFFFFF',
    lineColor: '#000000',
    width: 4,
    height: 132,
    margin: 24,
    displayValue: true,
    font: MONO_FONT,
    fontSize: 28,
    fontOptions: 'bold',
    textMargin: 6,
    flat: false,
  };

  try {
    JsBarcode(canvas, cleanValue, {
      ...commonOptions,
      format,
    });
    return canvas;
  } catch {
    try {
      const asciiFallback = cleanValue.replace(/[^\x20-\x7E]/g, '');
      if (!asciiFallback) {
        canvas.width = 0;
        canvas.height = 0;
        return null;
      }
      JsBarcode(canvas, asciiFallback, {
        ...commonOptions,
        format: 'CODE128',
      });
      return canvas;
    } catch {
      canvas.width = 0;
      canvas.height = 0;
      return null;
    }
  }
}

function drawReceiptCard(
  ctx: CanvasRenderingContext2D,
  item: ReceiptItem,
  x: number,
  y: number,
): void {
  // Always pure white card background for barcode scan contrast
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, x, y, CONTENT_WIDTH, CARD_HEIGHT, 16);
  ctx.fill();

  ctx.lineWidth = item.isValidBarcode ? 2 : 3;
  ctx.strokeStyle = item.isValidBarcode ? '#CBD5E1' : '#DC2626';
  drawRoundedRect(ctx, x, y, CONTENT_WIDTH, CARD_HEIGHT, 16);
  ctx.stroke();

  const innerPadX = 24;
  const headerTopY = y + 22;

  // Left badges (#rowIndex + optional invalid warning)
  let leftCursorX = x + innerPadX;
  const rowLabel = item.isManual
    ? `Manuel · #${item.rowIndex}`
    : `#${item.rowIndex}`;
  const rowPillW = drawPill(
    ctx,
    leftCursorX,
    headerTopY,
    rowLabel,
    '#F1F5F9',
    '#0F172A',
    `700 22px ${SANS_FONT}`,
    38,
    12,
    8,
  );
  leftCursorX += rowPillW + 12;

  if (!item.isValidBarcode) {
    const warnPillW = drawPill(
      ctx,
      leftCursorX,
      headerTopY,
      'Kontrol Gerekli',
      '#DC2626',
      '#FFFFFF',
      `700 20px ${SANS_FONT}`,
      38,
      12,
      8,
    );
    leftCursorX += warnPillW + 12;
  }

  // Right side: optional 2+ ADET pill + price label
  let rightCursorX = x + CONTENT_WIDTH - innerPadX;

  if (item.quantity >= 2) {
    const qtyLabel = `${item.quantity} ADET`;
    ctx.font = `800 22px ${SANS_FONT}`;
    const qtyWidth = Math.ceil(ctx.measureText(qtyLabel).width + 28);
    rightCursorX -= qtyWidth;
    drawPill(
      ctx,
      rightCursorX,
      headerTopY,
      qtyLabel,
      '#DC2626',
      '#FFFFFF',
      `800 22px ${SANS_FONT}`,
      38,
      14,
      10,
    );
    rightCursorX -= 14;
  }

  const priceText =
    item.lineTotal > 0 || item.unitPrice > 0
      ? item.quantity >= 2
        ? `${formatTurkishPrice(item.unitPrice)} TL × ${item.quantity} = ${formatTurkishPrice(item.lineTotal)} TL`
        : `${formatTurkishPrice(item.lineTotal || item.unitPrice)} TL`
      : 'Fiyat yok';

  ctx.font = `700 24px ${SANS_FONT}`;
  ctx.fillStyle =
    item.lineTotal > 0 || item.unitPrice > 0 ? '#0F172A' : '#475569';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  const priceWidth = ctx.measureText(priceText).width;
  ctx.fillText(priceText, rightCursorX, headerTopY + 19);
  rightCursorX -= priceWidth + 18;

  // Product name fills available space between left badges and right price/qty
  const nameAvailableWidth = Math.max(80, rightCursorX - leftCursorX);
  ctx.font = `700 26px ${SANS_FONT}`;
  ctx.fillStyle = '#0F172A';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const safeName = ellipsizeSingleLine(ctx, item.productName, nameAvailableWidth);
  ctx.fillText(safeName, leftCursorX, headerTopY + 19);

  // Subtle horizontal divider below header
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + innerPadX, y + 78);
  ctx.lineTo(x + CONTENT_WIDTH - innerPadX, y + 78);
  ctx.stroke();

  // Render barcode inside pure white safe zone
  const barcodeCanvas = renderBarcodeToCanvas(
    item.barcode,
    item.barcodeFormat,
  );

  const barcodeAreaTop = y + 88;
  const barcodeAreaHeight = CARD_HEIGHT - 102;
  const maxBarcodeWidth = CONTENT_WIDTH - innerPadX * 2;

  if (barcodeCanvas && barcodeCanvas.width > 0 && barcodeCanvas.height > 0) {
    try {
      const scale = Math.min(
        1,
        maxBarcodeWidth / barcodeCanvas.width,
        barcodeAreaHeight / barcodeCanvas.height,
      );
      const drawW = Math.round(barcodeCanvas.width * scale);
      const drawH = Math.round(barcodeCanvas.height * scale);
      const drawX = Math.round(x + (CONTENT_WIDTH - drawW) / 2);
      const drawY = Math.round(
        barcodeAreaTop + (barcodeAreaHeight - drawH) / 2,
      );

      ctx.imageSmoothingEnabled = scale < 1;
      ctx.drawImage(barcodeCanvas, drawX, drawY, drawW, drawH);
      ctx.imageSmoothingEnabled = true;
    } finally {
      barcodeCanvas.width = 0;
      barcodeCanvas.height = 0;
    }
  } else {
    ctx.font = `700 26px ${MONO_FONT}`;
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      item.barcode,
      x + CONTENT_WIDTH / 2,
      barcodeAreaTop + barcodeAreaHeight / 2,
    );
  }
}

function renderPdfPageCanvas(
  pageItems: ReceiptItem[],
  pageIndex: number,
  totalPages: number,
  displayTitle: string,
  timestampStr: string,
  summary: ReceiptVerificationStatus,
  missingRows: number[],
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_WIDTH;
  canvas.height = PAGE_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('PDF sayfa çizimi başlatılamadı.');
  }

  // Solid pure white A4 page
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);

  let cursorY = 66;

  if (pageIndex === 0) {
    ctx.font = `800 40px ${SANS_FONT}`;
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const titleLines = wrapTextLines(ctx, displayTitle, CONTENT_WIDTH, 2);
    for (const line of titleLines) {
      ctx.fillText(line, PAGE_PAD_X, cursorY);
      cursorY += 48;
    }

    cursorY += 8;
    const summaryPrefix = `Barkodify · ${timestampStr} · ${summary.totalQuantity} Ürün · ${formatTurkishPrice(
      summary.totalAmount,
    )} TL`;
    ctx.font = `600 23px ${SANS_FONT}`;
    ctx.fillStyle = '#334155';
    ctx.fillText(summaryPrefix, PAGE_PAD_X, cursorY);

    if (summary.status !== 'no_footer') {
      const prefixW = ctx.measureText(summaryPrefix).width;
      const statusText =
        summary.status === 'verified'
          ? '· Fiş Doğrulandı'
          : '· Toplam Uyuşmuyor';
      ctx.fillStyle = summary.status === 'verified' ? '#047857' : '#B45309';
      ctx.font = `700 23px ${SANS_FONT}`;
      ctx.fillText(statusText, PAGE_PAD_X + prefixW + 12, cursorY);
    }
    cursorY += 34;

    if (missingRows.length > 0) {
      ctx.font = `700 21px ${SANS_FONT}`;
      ctx.fillStyle = '#B91C1C';
      const missingNote =
        missingRows.length === 1
          ? `Eksik satır uyarısı: #${missingRows[0]} numaralı ürün listede yok`
          : `Eksik satır uyarısı: #${missingRows.join(', #')} numaralı ürünler listede yok`;
      ctx.fillText(missingNote, PAGE_PAD_X, cursorY);
      cursorY += 30;
    }

    cursorY += 10;
  } else {
    ctx.font = `700 26px ${SANS_FONT}`;
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const shortTitle = ellipsizeSingleLine(
      ctx,
      displayTitle,
      CONTENT_WIDTH - 240,
    );
    ctx.fillText(shortTitle, PAGE_PAD_X, cursorY);

    ctx.font = `600 22px ${SANS_FONT}`;
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'right';
    ctx.fillText(
      `Sayfa ${pageIndex + 1} / ${totalPages}`,
      PAGE_WIDTH - PAGE_PAD_X,
      cursorY + 3,
    );
    cursorY += 42;
  }

  // Header divider
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PAGE_PAD_X, cursorY);
  ctx.lineTo(PAGE_WIDTH - PAGE_PAD_X, cursorY);
  ctx.stroke();

  cursorY += 24;

  // Barcode cards
  for (const item of pageItems) {
    drawReceiptCard(ctx, item, PAGE_PAD_X, cursorY);
    cursorY += CARD_HEIGHT + CARD_GAP;
  }

  // Page footer
  const footerY = PAGE_HEIGHT - 54;
  ctx.font = `600 20px ${SANS_FONT}`;
  ctx.fillStyle = '#475569';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(
    ellipsizeSingleLine(ctx, `Barkodify · ${displayTitle}`, CONTENT_WIDTH - 220),
    PAGE_PAD_X,
    footerY,
  );

  ctx.textAlign = 'right';
  ctx.fillText(
    `Sayfa ${pageIndex + 1} / ${totalPages}`,
    PAGE_WIDTH - PAGE_PAD_X,
    footerY,
  );

  return canvas;
}

/**
 * Exports all receipt barcode cards into a printable & mobile-readable A4 PDF document.
 */
export async function exportReceiptToPdf(
  options: ExportReceiptPdfOptions,
): Promise<ExportReceiptPdfResult> {
  const { title, items, summary, missingRows, mode } = options;
  if (items.length === 0) {
    throw new Error('Dışa aktarılacak barkod bulunamadı.');
  }

  const displayTitle = title.trim() || 'Barkodify Fişi';
  const filename = buildPdfFilename(displayTitle);
  const pages = paginateReceiptItems(items, 5, 6);
  const timestampStr = formatReceiptDate(new Date());

  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  for (let pageIdx = 0; pageIdx < pages.length; pageIdx += 1) {
    if (pageIdx > 0) {
      doc.addPage('a4', 'portrait');
    }

    const pageCanvas = renderPdfPageCanvas(
      pages[pageIdx],
      pageIdx,
      pages.length,
      displayTitle,
      timestampStr,
      summary,
      missingRows,
    );

    try {
      const dataUrl = pageCanvas.toDataURL('image/png');
      doc.addImage(dataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
    } finally {
      pageCanvas.width = 0;
      pageCanvas.height = 0;
    }
  }

  const pdfBlob = doc.output('blob');
  const shouldUseWebShare =
    (mode === 'share' && canSharePdfFiles()) ||
    (isIosStandalonePwa() && canSharePdfFiles());

  if (shouldUseWebShare) {
    const file = new File([pdfBlob], filename, { type: 'application/pdf' });
    try {
      await navigator.share({
        files: [file],
        title: displayTitle,
      });
      return { filename, method: 'share' };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { filename, method: 'share', cancelled: true };
      }
      if (mode === 'share') {
        throw err;
      }
      // Fall back to anchor download if automatic iOS share fails unexpectedly
    }
  }

  const url = URL.createObjectURL(pdfBlob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  // Delay revoking blob URL so mobile download managers finish reading it
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);

  return { filename, method: 'download' };
}
