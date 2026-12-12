import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { FileDown, Loader2, Share2, X } from 'lucide-react';
import {
  canSharePdfFiles,
  exportReceiptToPdf,
  preloadPdfEngine,
} from '../services/pdfExporter';
import type { ReceiptItem, ReceiptVerificationStatus } from '../types/receipt';
import { formatTurkishPrice } from '../utils/numberFormat';
import {
  buildPdfFilename,
  paginateReceiptItems,
} from '../utils/pdfFilename';

interface ExportPdfModalProps {
  isOpen: boolean;
  initialTitle: string;
  items: ReceiptItem[];
  summary: ReceiptVerificationStatus;
  missingRows: number[];
  onTitleChange: (title: string) => void;
  onClose: () => void;
}

export function ExportPdfModal({
  isOpen,
  initialTitle,
  items,
  summary,
  missingRows,
  onTitleChange,
  onClose,
}: ExportPdfModalProps) {
  const [title, setTitle] = useState(initialTitle);
  const [activeMode, setActiveMode] = useState<'download' | 'share' | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const initialTitleRef = useRef(initialTitle);
  const onCloseRef = useRef(onClose);
  const isExportingRef = useRef(false);

  initialTitleRef.current = initialTitle;
  onCloseRef.current = onClose;
  isExportingRef.current = activeMode !== null;

  const shareSupported = useMemo(() => canSharePdfFiles(), []);
  const pageCount = useMemo(
    () => paginateReceiptItems(items, 5, 6).length,
    [items],
  );

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    setTitle(initialTitleRef.current);
    setActiveMode(null);
    setErrorMessage(null);
    void preloadPdfEngine().catch(() => {
      // Dynamic import retry happens on explicit export tap
    });

    const timer = window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 30);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExportingRef.current) {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  const trimmedTitle = title.trim();
  const previewFilename = buildPdfFilename(title);
  const isExporting = activeMode !== null;

  const handleTitleInput = (next: string) => {
    setTitle(next);
    onTitleChange(next);
    if (errorMessage) {
      setErrorMessage(null);
    }
  };

  const runExport = async (mode: 'download' | 'share') => {
    if (!trimmedTitle || isExporting) {
      return;
    }

    setActiveMode(mode);
    setErrorMessage(null);

    try {
      const result = await exportReceiptToPdf({
        title: trimmedTitle,
        items,
        summary,
        missingRows,
        mode,
      });

      if (!result.cancelled) {
        onClose();
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'PDF oluşturulurken bir hata oluştu.',
      );
    } finally {
      setActiveMode(null);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runExport('download');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-slate-950/60 p-3 backdrop-blur-xs sm:items-center"
      onClick={() => {
        if (!isExporting) {
          onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-pdf-modal-title"
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <FileDown
              className="h-5 w-5 text-emerald-700 dark:text-emerald-400"
              aria-hidden="true"
            />
            <h2
              id="export-pdf-modal-title"
              className="text-base font-bold text-slate-950 dark:text-slate-50"
            >
              PDF Olarak Dışa Aktar
            </h2>
          </div>
          <button
            type="button"
            disabled={isExporting}
            onClick={onClose}
            aria-label="Kapat"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800 dark:focus-visible:ring-sky-400"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="pdf-title-input"
              className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Fiş Başlığı{' '}
              <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              ref={titleInputRef}
              id="pdf-title-input"
              name="receiptTitle"
              type="text"
              autoComplete="off"
              maxLength={80}
              required
              value={title}
              onChange={(e) => handleTitleInput(e.target.value)}
              placeholder="Örn: AHMET MEHMET…"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base font-semibold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus-visible:ring-sky-400"
            />
          </div>

          <div className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-wrap items-center justify-between gap-1 text-slate-600 dark:text-slate-300">
              <span>Dosya adı:</span>
              <code
                translate="no"
                className="break-all font-mono font-bold text-slate-900 dark:text-slate-100"
              >
                {previewFilename}
              </code>
            </div>
            <p className="font-medium tabular-nums text-slate-700 dark:text-slate-200">
              {summary.totalQuantity} ürün ·{' '}
              {formatTurkishPrice(summary.totalAmount)} TL · {pageCount} sayfa
              A4
            </p>
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
            >
              {errorMessage}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={isExporting}
              onClick={onClose}
              className="min-h-11 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              İptal
            </button>

            {shareSupported && (
              <button
                type="button"
                disabled={!trimmedTitle || isExporting}
                onClick={() => void runExport('share')}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                {activeMode === 'share' ? (
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span>Paylaş</span>
              </button>
            )}

            <button
              type="submit"
              disabled={!trimmedTitle || isExporting}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 disabled:opacity-40 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              {activeMode === 'download' ? (
                <>
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin"
                    aria-hidden="true"
                  />
                  <span>Hazırlanıyor…</span>
                </>
              ) : (
                <>
                  <FileDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>PDF İndir</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
