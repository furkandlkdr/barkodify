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
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-3 backdrop-blur-xs sm:items-center"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-barcode-modal-title"
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ScanBarcode className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            <h2
              id="manual-barcode-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Manuel Barkod Ekle
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="manual-barcode-input"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Barkod Numarası <span className="text-red-500">*</span>
            </label>
            <input
              ref={barcodeInputRef}
              id="manual-barcode-input"
              type="text"
              inputMode="numeric"
              required
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              placeholder="Örn: 4030000042515"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-base font-bold tracking-wider text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            {validation && (
              <p
                className={`mt-1 text-xs font-semibold ${
                  validation.isValid
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {validation.isValid
                  ? 'Geçerli 13 haneli EAN-13 barkod'
                  : `${validation.reason ?? 'Standart dışı'} — CODE128 formatında üretilecek`}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="manual-qty-input"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Adet
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Adet azalt"
                  className="rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  id="manual-qty-input"
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(
                      Math.max(1, Number.parseInt(e.target.value || '1', 10)),
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-2 py-2.5 text-center text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setQuantity((q) => q + 1)}
                  aria-label="Adet artır"
                  className="rounded-xl border border-slate-300 bg-slate-50 p-2.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="manual-row-input"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Sıra No (Opsiyonel)
              </label>
              <input
                id="manual-row-input"
                type="number"
                min={1}
                inputMode="numeric"
                value={rowIndexText}
                onChange={(e) => setRowIndexText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="manual-name-input"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Ürün Adı (Opsiyonel)
              </label>
              <input
                id="manual-name-input"
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder="Örn: C.K K27 MNT SIYAH"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="manual-price-input"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                Birim Fiyat TL (Opsiyonel)
              </label>
              <input
                id="manual-price-input"
                type="text"
                inputMode="decimal"
                value={unitPriceText}
                onChange={(e) => setUnitPriceText(e.target.value)}
                placeholder="0,00"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              İptal
            </button>
            <button
              type="submit"
              disabled={!cleanBarcode}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-slate-800 disabled:opacity-40 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              <Plus className="h-4 w-4" />
              Barkod Kartı Ekle
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
