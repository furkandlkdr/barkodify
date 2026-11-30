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
  totalCards: number;
  scannedCards: number;
  invalidCardsCount: number;
  alertShakeNonce: number;
  onAddMissingRow: (rowIndex: number) => void;
}

export function ReceiptSummaryBar({
  summary,
  missingRows,
  totalCards,
  scannedCards,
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
    <section className="space-y-2.5" aria-label="Fiş Doğrulama Özeti">
      <div
        onAnimationEnd={() => setIsShaking(false)}
        className={`rounded-2xl border p-3.5 shadow-sm transition-colors ${
          summary.status === 'verified'
            ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100'
            : summary.status === 'mismatch'
              ? `border-amber-400 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100 ${
                  isShaking ? 'animate-subtle-shake' : ''
                }`
              : 'border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5">
            {summary.status === 'verified' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : summary.status === 'mismatch' ? (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            ) : (
              <FileCheck2 className="mt-0.5 h-5 w-5 shrink-0 text-slate-600 dark:text-slate-400" />
            )}

            <div>
              {summary.status === 'verified' ? (
                <p className="text-sm font-bold sm:text-base">
                  Fiş Doğrulandı ({summary.totalQuantity} Ürün -{' '}
                  {formatTurkishPrice(summary.totalAmount)} TL)
                </p>
              ) : summary.status === 'mismatch' ? (
                <>
                  <p className="text-sm font-bold text-amber-900 dark:text-amber-200 sm:text-base">
                    Dikkat: Okunan toplam ile fiş toplamı uyuşmuyor
                  </p>
                  {summary.footer && (
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium">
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
                          {summary.footer.expectedCount} Ürün ·{' '}
                          {formatTurkishPrice(summary.footer.expectedTotal)} TL
                        </strong>
                      </span>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <p className="text-sm font-bold sm:text-base">
                    Okunan Toplam: {summary.totalQuantity} Ürün ·{' '}
                    {formatTurkishPrice(summary.totalAmount)} TL
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Fiş alt toplamı henüz algılanmadı
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {invalidCardsCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-1 text-xs font-bold text-red-700 dark:bg-red-950 dark:text-red-300">
                {invalidCardsCount} Hatalı Barkod
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/10 px-2.5 py-1 text-xs font-bold tabular-nums dark:bg-white/10">
              <ScanBarcode className="h-3.5 w-3.5" />
              Okutulan: {scannedCards} / {totalCards}
            </span>
          </div>
        </div>
      </div>

      {missingRows.length > 0 && (
        <div
          onAnimationEnd={() => setIsShaking(false)}
          className={`flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-red-400 bg-red-50 px-3.5 py-3 text-red-950 shadow-sm dark:border-red-700 dark:bg-red-950/60 dark:text-red-100 ${
            isShaking ? 'animate-subtle-shake' : ''
          }`}
          role="alert"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
            <p className="text-sm font-bold">{missingBannerText}</p>
          </div>

          <button
            type="button"
            onClick={() => onAddMissingRow(missingRows[0])}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-red-700 active:scale-[0.98]"
          >
            <Plus className="h-3.5 w-3.5" />
            Eksik Satırı Manuel Ekle (#{missingRows[0]})
          </button>
        </div>
      )}
    </section>
  );
}
