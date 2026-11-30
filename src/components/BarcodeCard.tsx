import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertOctagon,
  Check,
  CheckCircle2,
  Minus,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { ItemUpdatePatch } from '../hooks/useReceiptScanner';
import type { ReceiptItem } from '../types/receipt';
import { sanitizeBarcodeInput, validateEan13 } from '../utils/ean13';
import {
  formatTurkishPrice,
  parseTurkishPrice,
  roundCurrency,
} from '../utils/numberFormat';
import { BarcodeSvg } from './BarcodeSvg';

interface BarcodeCardProps {
  item: ReceiptItem;
  shakeNonce: number;
  onToggleScanned: (id: string) => void;
  onUpdate: (id: string, patch: ItemUpdatePatch) => void;
  onDelete: (id: string) => void;
}

export function BarcodeCard({
  item,
  shakeNonce,
  onToggleScanned,
  onUpdate,
  onDelete,
}: BarcodeCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isShaking, setIsShaking] = useState(false);

  const [draftBarcode, setDraftBarcode] = useState(item.barcode);
  const [draftQuantity, setDraftQuantity] = useState(item.quantity);
  const [draftName, setDraftName] = useState(item.productName);
  const [draftUnitPrice, setDraftUnitPrice] = useState(
    formatTurkishPrice(item.unitPrice),
  );

  useEffect(() => {
    if (shakeNonce === 0) {
      return;
    }
    setIsShaking(true);
    const timer = window.setTimeout(() => setIsShaking(false), 280);
    return () => window.clearTimeout(timer);
  }, [shakeNonce]);

  const openEditor = () => {
    setDraftBarcode(item.barcode);
    setDraftQuantity(item.quantity);
    setDraftName(item.productName);
    setDraftUnitPrice(formatTurkishPrice(item.unitPrice));
    setIsEditing(true);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const cleanBarcode = sanitizeBarcodeInput(draftBarcode, false);
    if (!cleanBarcode) {
      return;
    }

    const parsedPrice = parseTurkishPrice(draftUnitPrice);
    onUpdate(item.id, {
      barcode: cleanBarcode,
      quantity: Math.max(1, draftQuantity),
      productName: draftName.trim() || 'Bilinmeyen Ürün',
      unitPrice: parsedPrice !== null ? parsedPrice : item.unitPrice,
    });
    setIsEditing(false);
  };

  const draftCleanBarcode = sanitizeBarcodeInput(draftBarcode, false);
  const draftValidation = validateEan13(draftCleanBarcode);
  const parsedDraftPrice = parseTurkishPrice(draftUnitPrice) ?? 0;
  const previewLineTotal = roundCurrency(
    parsedDraftPrice * Math.max(1, draftQuantity),
  );

  const cardBorderClass = !item.isValidBarcode
    ? 'border-2 border-red-500 ring-2 ring-red-500/20 dark:border-red-500'
    : item.isScanned
      ? 'border-2 border-emerald-500/70 dark:border-emerald-600/70'
      : 'border border-slate-200 dark:border-slate-800';

  return (
    <article
      id={`barcode-card-${item.id}`}
      onClick={() => {
        if (!isEditing) {
          onToggleScanned(item.id);
        }
      }}
      onAnimationEnd={() => setIsShaking(false)}
      className={`group relative overflow-hidden rounded-2xl bg-white p-3.5 shadow-sm transition-all sm:p-4 dark:bg-slate-900 ${cardBorderClass} ${
        !isEditing ? 'cursor-pointer active:scale-[0.995]' : ''
      } ${item.isScanned && !isEditing ? 'opacity-55' : 'opacity-100'} ${
        isShaking ? 'animate-subtle-shake' : ''
      }`}
    >
      {/* Top metadata & actions row */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {item.isManual ? `Manuel · #${item.rowIndex}` : `#${item.rowIndex}`}
            </span>

            {item.isScanned && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white shadow-xs">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Okutuldu
              </span>
            )}

            {!item.isValidBarcode && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-bold text-white shadow-xs">
                <AlertOctagon className="h-3.5 w-3.5" />
                Hatalı / Kontrol Gerekli
              </span>
            )}
          </div>

          <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100 sm:text-base">
            {item.productName}
          </h3>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600 dark:text-slate-400">
            {item.lineTotal > 0 || item.unitPrice > 0 ? (
              item.quantity >= 2 ? (
                <span>
                  {formatTurkishPrice(item.unitPrice)} TL × {item.quantity} ={' '}
                  <strong className="text-slate-900 dark:text-slate-100">
                    {formatTurkishPrice(item.lineTotal)} TL
                  </strong>
                </span>
              ) : (
                <strong className="text-slate-900 dark:text-slate-100">
                  {formatTurkishPrice(item.lineTotal || item.unitPrice)} TL
                </strong>
              )
            ) : (
              <span>Fiyat bilgisi yok</span>
            )}

            {!item.isValidBarcode && (
              <span className="font-semibold text-red-600 dark:text-red-400">
                {item.barcodeError} · CODE128 ile çizildi
              </span>
            )}
          </div>
        </div>

        {!isEditing && (
          <div
            className="flex shrink-0 items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={openEditor}
              aria-label="Barkodu düzenle"
              title="Düzenle"
              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(item.id)}
              aria-label="Kartı sil"
              title="Sil"
              className="rounded-lg p-2 text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/60 dark:hover:text-red-400"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Inline Edit Form OR Barcode Display */}
      {isEditing ? (
        <form
          onSubmit={handleSave}
          onClick={(e) => e.stopPropagation()}
          className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/70"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Barkod Numarası
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={draftBarcode}
                onChange={(e) => setDraftBarcode(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
              />
              <p
                className={`mt-1 text-[11px] font-semibold ${
                  draftValidation.isValid
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {draftValidation.isValid
                  ? 'Geçerli EAN-13'
                  : `${draftValidation.reason ?? 'Standart dışı'} (CODE128 çizilecek)`}
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Adet
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setDraftQuantity((q) => Math.max(1, q - 1))
                  }
                  aria-label="Adet azalt"
                  className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={draftQuantity}
                  onChange={(e) =>
                    setDraftQuantity(
                      Math.max(1, Number.parseInt(e.target.value || '1', 10)),
                    )
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-center text-sm font-bold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setDraftQuantity((q) => q + 1)}
                  aria-label="Adet artır"
                  className="rounded-lg border border-slate-300 bg-white p-2 text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Ürün Adı
              </label>
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Birim Fiyat (TL)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={draftUnitPrice}
                onChange={(e) => setDraftUnitPrice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
              />
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Satır Toplamı: {formatTurkishPrice(previewLineTotal)} TL
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
              İptal
            </button>
            <button
              type="submit"
              disabled={!draftCleanBarcode}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              <Check className="h-3.5 w-3.5" />
              Kaydet
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-2.5">
          {/* Strict quantity rule: NOTHING when quantity === 1; bold red warning ONLY when quantity >= 2 */}
          {item.quantity >= 2 && (
            <div className="flex items-center justify-center rounded-xl border-2 border-red-600 bg-red-600 px-3 py-1.5 text-center shadow-xs">
              <span className="text-lg font-black tracking-wider text-white">
                {item.quantity} ADET
              </span>
            </div>
          )}

          <BarcodeSvg value={item.barcode} format={item.barcodeFormat} />

          <p className="text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
            {item.isScanned
              ? 'Geri almak için karta tekrar dokunun'
              : 'Okuttuktan sonra işaretlemek için karta dokunun'}
          </p>
        </div>
      )}
    </article>
  );
}
