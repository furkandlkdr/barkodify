import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Plus,
  ScanBarcode,
} from 'lucide-react';
import type { ReceiptVerificationStatus } from '../types/receipt';
import { formatTurkishPrice } from '../utils/numberFormat';

interface ReceiptSummaryBarProps {
  summary: ReceiptVerificationStatus;
  missingRows: number[];
  invalidCardsCount: number;
  alertShakeNonce: number;
  onAddMissingRow: (rowIndex: number) => void;
}

export function ReceiptSummaryBar({
  summary,
  missingRows,
  invalidCardsCount,
  alertShakeNonce,
  onAddMissingRow,
}: ReceiptSummaryBarProps) {
  const [isShaking, setIsShaking] = useState(false);

  useEffect(() => {
    if (alertShakeNonce === 0) {
      return;
    }
    setIsShaking(true);
    const timer = window.setTimeout(() => setIsShaking(false), 280);
    return () => window.clearTimeout(timer);
  }, [alertShakeNonce]);

  const missingBannerText =
    missingRows.length === 1
      ? `Eksik Satır Tespit Edildi: ${missingRows[0]} numaralı ürün fotoğraflarda bulunamadı!`
      : `Eksik Satır Tespit Edildi: ${missingRows.join(', ')} numaralı ürünler fotoğraflarda bulunamadı!`;

  return (
    <section className="space-y-2" aria-label="Fiş Doğrulama Özeti">
      <div
        onAnimationEnd={() => setIsShaking(false)}
        className={`rounded-2xl border p-3.5 transition-colors ${
          summary.status === 'verified'
            ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100'
            : summary.status === 'mismatch'
              ? `border-amber-400 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100 ${
                  isShaking ? 'animate-subtle-shake' : ''
                }`
              : 'border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            {summary.status === 'verified' ? (
              <CheckCircle2
                className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-700 dark:text-emerald-400"
                aria-hidden="true"
              />
            ) : summary.status === 'mismatch' ? (
              <AlertTriangle
                className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-700 dark:text-amber-400"
                aria-hidden="true"
              />
            ) : (
              <FileCheck2
                className="mt-0.5 h-4.5 w-4.5 shrink-0 text-slate-700 dark:text-slate-300"
                aria-hidden="true"
              />
            )}

            <div className="min-w-0">
              {summary.status === 'verified' ? (
                <p className="text-xs font-bold tabular-nums sm:text-sm">
                  Fiş Doğrulandı ({summary.totalQuantity} Ürün -{' '}
                  {formatTurkishPrice(summary.totalAmount)} TL)
                </p>
              ) : summary.status === 'mismatch' ? (
                <>
                  <p className="text-xs font-bold text-amber-950 dark:text-amber-100 sm:text-sm">
                    Dikkat: Okunan toplam ile fiş toplamı uyuşmuyor
                  </p>
                  {summary.footer && (
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs font-medium tabular-nums">
                      <span>
                        Okunan:{' '}
                        <strong>
                          {summary.totalQuantity} Ürün ·{' '}
                          {formatTurkishPrice(summary.totalAmount)} TL
                        </strong>
                      </span>
                      <span>
                        Fiş Altı:{' '}
                        <strong>
                          {summary.footer.expectedCount !== null
                            ? `${summary.footer.expectedCount} Ürün · `
                            : ''}
                          {formatTurkishPrice(summary.footer.expectedTotal)} TL
                        </strong>
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <p className="text-xs font-bold tabular-nums sm:text-sm">
                    Toplam: {summary.totalQuantity} Ürün ·{' '}
                    {formatTurkishPrice(summary.totalAmount)} TL
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Fiş alt toplamı okunamadı
                  </p>
                </>
              )}
            </div>
          </div>

          {invalidCardsCount > 0 && (
            <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold tabular-nums text-red-800 dark:bg-red-950 dark:text-red-200">
              {invalidCardsCount} Hatalı
            </span>
          )}
        </div>
      </div>

      {missingRows.length > 0 && (
        <div
          onAnimationEnd={() => setIsShaking(false)}
          className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-red-500 bg-red-50 px-3.5 py-3 text-red-950 dark:border-red-700 dark:bg-red-950/60 dark:text-red-100 ${
            isShaking ? 'animate-subtle-shake' : ''
          }`}
          role="alert"
        >
          <div className="flex min-w-0 items-start gap-2">
            <AlertTriangle
              className="mt-0.5 h-4.5 w-4.5 shrink-0 text-red-700 dark:text-red-400"
              aria-hidden="true"
            />
            <p className="text-xs font-bold sm:text-sm">{missingBannerText}</p>
          </div>

          <button
            type="button"
            onClick={() => onAddMissingRow(missingRows[0])}
            className="inline-flex min-h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Eksik Satırı Ekle (#{missingRows[0]})</span>
          </button>
        </div>
      )}
    </section>
  );
}

interface ReceiptBottomSummaryProps {
  summary: ReceiptVerificationStatus;
  totalCards: number;
  scannedCards: number;
}

export function ReceiptBottomSummary({
  summary,
  totalCards,
  scannedCards,
}: ReceiptBottomSummaryProps) {
  const allScanned = totalCards > 0 && scannedCards === totalCards;

  return (
    <section
      aria-label="Fiş Alt Özeti"
      className={`rounded-2xl border p-3.5 transition-colors ${
        summary.status === 'verified'
          ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100'
          : summary.status === 'mismatch'
            ? 'border-amber-400 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100'
            : 'border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {summary.status === 'verified'
              ? 'Fiş Doğrulandı'
              : summary.status === 'mismatch'
                ? 'Toplam Uyuşmuyor'
                : 'Fiş Özeti'}
          </p>
          <p className="text-sm font-bold tabular-nums">
            Toplam {summary.totalQuantity} Ürün ·{' '}
            {formatTurkishPrice(summary.totalAmount)} TL
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
            allScanned
              ? 'bg-emerald-700 text-white dark:bg-emerald-600'
              : 'bg-slate-900/10 text-slate-900 dark:bg-white/15 dark:text-slate-100'
          }`}
        >
          {allScanned ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <ScanBarcode className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          Okutulan: {scannedCards} / {totalCards}
        </span>
      </div>
    </section>
  );
}
