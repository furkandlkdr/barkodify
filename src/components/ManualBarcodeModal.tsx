import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Minus, Plus, ScanBarcode, X } from 'lucide-react';
import type { ManualBarcodeInput } from '../hooks/useReceiptScanner';
import { sanitizeBarcodeInput, validateEan13 } from '../utils/ean13';
import { parseTurkishPrice } from '../utils/numberFormat';

interface ManualBarcodeModalProps {
  isOpen: boolean;
  initialRowIndex?: number;
  suggestedRowIndex: number;
  onClose: () => void;
  onAdd: (input: ManualBarcodeInput) => void;
}

export function ManualBarcodeModal({
  isOpen,
  initialRowIndex,
  suggestedRowIndex,
  onClose,
  onAdd,
}: ManualBarcodeModalProps) {
  const [barcode, setBarcode] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [productName, setProductName] = useState('');
  const [unitPriceText, setUnitPriceText] = useState('');
  const [rowIndexText, setRowIndexText] = useState('');
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    setBarcode('');
    setQuantity(1);
    setProductName('');
    setUnitPriceText('');
    setRowIndexText(
      initialRowIndex !== undefined
        ? String(initialRowIndex)
        : String(suggestedRowIndex),
    );

    const timer = window.setTimeout(() => {
      barcodeInputRef.current?.focus();
    }, 30);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, initialRowIndex, suggestedRowIndex, onClose]);

  if (!isOpen) {
    return null;
  }

  const cleanBarcode = sanitizeBarcodeInput(barcode, false);
  const validation = cleanBarcode ? validateEan13(cleanBarcode) : null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!cleanBarcode) {
      return;
    }

    const parsedPrice = parseTurkishPrice(unitPriceText);
    const parsedRow = Number.parseInt(rowIndexText.trim(), 10);

    onAdd({
      barcode: cleanBarcode,
      quantity: Math.max(1, quantity),
      productName: productName.trim() || undefined,
      unitPrice: parsedPrice !== null ? parsedPrice : 0,
      rowIndex:
        Number.isFinite(parsedRow) && parsedRow >= 1 ? parsedRow : undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overscroll-contain bg-slate-950/60 p-3 backdrop-blur-xs sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-barcode-modal-title"
    >
      <div
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ScanBarcode
              className="h-5 w-5 text-sky-700 dark:text-sky-400"
              aria-hidden="true"
            />
            <h2
              id="manual-barcode-modal-title"
              className="text-base font-bold text-slate-950 dark:text-slate-50"
            >
              Manuel Barkod Ekle
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:focus-visible:ring-sky-400"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="manual-barcode-input"
              className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
            >
              Barkod Numarası <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              ref={barcodeInputRef}
              id="manual-barcode-input"
              name="barcode"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              required
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Örn: 4030000042515…"
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base font-bold tracking-wider text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus-visible:ring-sky-400"
            />
            {validation && (
              <p
                className={`mt-1 text-xs font-semibold ${
                  validation.isValid
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-amber-800 dark:text-amber-300'
                }`}
              >
                {validation.isValid
                  ? 'Geçerli 13 haneli barkod'
                  : 'Standart 13 hane değil — yine de barkod oluşturulacak'}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="manual-qty-input"
                className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Adet
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Adet azalt"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <input
                  id="manual-qty-input"
                  name="quantity"
                  type="number"
                  min={1}
                  inputMode="numeric"
                  autoComplete="off"
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(
                      Math.max(1, Number.parseInt(e.target.value || '1', 10)),
                    )
                  }
                  className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-2 py-2.5 text-center text-base font-bold tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus-visible:ring-sky-400"
                />
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  aria-label="Adet artır"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="manual-row-input"
                className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Sıra No (Opsiyonel)
              </label>
              <input
                id="manual-row-input"
                name="rowIndex"
                type="number"
                min={1}
                inputMode="numeric"
                autoComplete="off"
                value={rowIndexText}
                onChange={(e) => setRowIndexText(e.target.value)}
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base font-semibold tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus-visible:ring-sky-400"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="manual-name-input"
                className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Ürün Adı (Opsiyonel)
              </label>
              <input
                id="manual-name-input"
                name="productName"
                type="text"
                autoComplete="off"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Örn: C.K K27 MNT SIYAH…"
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus-visible:ring-sky-400"
              />
            </div>

            <div>
              <label
                htmlFor="manual-price-input"
                className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Birim Fiyat TL (Opsiyonel)
              </label>
              <input
                id="manual-price-input"
                name="unitPrice"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                value={unitPriceText}
                onChange={(e) => setUnitPriceText(e.target.value)}
                placeholder="0,00"
                className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base font-semibold tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus-visible:ring-sky-400"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={!cleanBarcode}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 disabled:opacity-40 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Barkod Kartı Ekle</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
