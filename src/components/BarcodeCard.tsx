import {
  useEffect,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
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
  const [confirmDelete, setConfirmDelete] = useState(false);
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

  useEffect(() => {
    if (!confirmDelete) {
      return;
    }
    const timer = window.setTimeout(() => setConfirmDelete(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmDelete]);

  const openEditor = () => {
    setConfirmDelete(false);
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

  const handleCardKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (isEditing || e.target !== e.currentTarget) {
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onToggleScanned(item.id);
    }
  };

  const draftCleanBarcode = sanitizeBarcodeInput(draftBarcode, false);
  const draftValidation = validateEan13(draftCleanBarcode);
  const parsedDraftPrice = parseTurkishPrice(draftUnitPrice) ?? 0;
  const previewLineTotal = roundCurrency(
    parsedDraftPrice * Math.max(1, draftQuantity),
  );

  const cardBorderClass = !item.isValidBarcode
    ? 'border-2 border-red-600 dark:border-red-500'
    : item.isScanned
      ? 'border-2 border-emerald-600/70 dark:border-emerald-500/70'
      : 'border border-slate-200 dark:border-slate-800';

  const barcodeInputId = `edit-barcode-${item.id}`;
  const qtyInputId = `edit-qty-${item.id}`;
  const nameInputId = `edit-name-${item.id}`;
  const priceInputId = `edit-price-${item.id}`;

  return (
    <article
      id={`barcode-card-${item.id}`}
      role={isEditing ? undefined : 'button'}
      tabIndex={isEditing ? undefined : 0}
      aria-pressed={isEditing ? undefined : item.isScanned}
      onClick={() => {
        if (!isEditing) {
          onToggleScanned(item.id);
        }
      }}
      onKeyDown={handleCardKeyDown}
      onAnimationEnd={() => setIsShaking(false)}
      className={`group relative overflow-hidden rounded-2xl bg-white p-3.5 transition-[opacity,border-color] sm:p-4 dark:bg-slate-900 ${cardBorderClass} ${
        !isEditing
          ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-950'
          : ''
      } ${item.isScanned && !isEditing ? 'opacity-45' : 'opacity-100'} ${
        isShaking ? 'animate-subtle-shake' : ''
      }`}
    >
      {/* Top metadata & actions row */}
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-bold tabular-nums text-slate-800 dark:bg-slate-800 dark:text-slate-100">
              {item.isManual ? `Manuel · #${item.rowIndex}` : `#${item.rowIndex}`}
            </span>

            {item.isScanned && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-bold text-white dark:bg-emerald-600">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Okutuldu
              </span>
            )}

            {!item.isValidBarcode && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-xs font-bold text-white">
                <AlertOctagon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Hatalı / Kontrol Gerekli
              </span>
            )}
          </div>

          <h3 className="line-clamp-2 text-[15px] font-semibold leading-snug text-slate-950 dark:text-slate-50">
            {item.productName}
          </h3>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs tabular-nums text-slate-700 dark:text-slate-200">
            {item.lineTotal > 0 || item.unitPrice > 0 ? (
              item.quantity >= 2 ? (
                <span>
                  {formatTurkishPrice(item.unitPrice)} TL × {item.quantity} ={' '}
                  <strong className="text-slate-950 dark:text-white">
                    {formatTurkishPrice(item.lineTotal)} TL
                  </strong>
                </span>
              ) : (
                <strong className="text-slate-950 dark:text-white">
                  {formatTurkishPrice(item.lineTotal || item.unitPrice)} TL
                </strong>
              )
            ) : (
              <span className="text-slate-600 dark:text-slate-300">
                Fiyat bilgisi yok
              </span>
            )}

            {!item.isValidBarcode && (
              <span className="font-semibold text-red-700 dark:text-red-300">
                Barkod numarasını kontrol edin
              </span>
            )}
          </div>
        </div>

        {!isEditing && (
          <div
            className="flex shrink-0 items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            {confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  className="min-h-10 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 active:scale-[0.98]"
                >
                  Emin misiniz?
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  aria-label="Silmeyi iptal et"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={openEditor}
                  aria-label="Barkodu düzenle"
                  title="Düzenle"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white dark:focus-visible:ring-sky-400"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Kartı sil"
                  title="Sil"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:text-slate-300 dark:hover:bg-red-950/60 dark:hover:text-red-300"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </>
            )}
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
              <label
                htmlFor={barcodeInputId}
                className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Barkod Numarası
              </label>
              <input
                id={barcodeInputId}
                name="barcode"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                spellCheck={false}
                value={draftBarcode}
                onChange={(e) => setDraftBarcode(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-base font-bold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:focus-visible:ring-sky-400"
              />
              <p
                className={`mt-1 text-xs font-semibold ${
                  draftValidation.isValid
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-amber-800 dark:text-amber-300'
                }`}
              >
                {draftValidation.isValid
                  ? 'Geçerli barkod'
                  : 'Standart dışı barkod (yine de okutulabilir)'}
              </p>
            </div>

            <div>
              <label
                htmlFor={qtyInputId}
                className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Adet
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDraftQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Adet azalt"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <input
                  id={qtyInputId}
                  name="quantity"
                  type="number"
                  min={1}
                  inputMode="numeric"
                  autoComplete="off"
                  value={draftQuantity}
                  onChange={(e) =>
                    setDraftQuantity(
                      Math.max(1, Number.parseInt(e.target.value || '1', 10)),
                    )
                  }
                  className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-center text-base font-bold tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:focus-visible:ring-sky-400"
                />
                <button
                  type="button"
                  onClick={() => setDraftQuantity((q) => q + 1)}
                  aria-label="Adet artır"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={nameInputId}
                className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Ürün Adı
              </label>
              <input
                id={nameInputId}
                name="productName"
                type="text"
                autoComplete="off"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:focus-visible:ring-sky-400"
              />
            </div>

            <div>
              <label
                htmlFor={priceInputId}
                className="mb-1 block text-xs font-semibold text-slate-800 dark:text-slate-200"
              >
                Birim Fiyat (TL)
              </label>
              <input
                id={priceInputId}
                name="unitPrice"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                spellCheck={false}
                value={draftUnitPrice}
                onChange={(e) => setDraftUnitPrice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base font-semibold tabular-nums text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:focus-visible:ring-sky-400"
              />
              <p className="mt-1 text-xs tabular-nums text-slate-600 dark:text-slate-300">
                Satır Toplamı: {formatTurkishPrice(previewLineTotal)} TL
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              İptal
            </button>
            <button
              type="submit"
              disabled={!draftCleanBarcode}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 disabled:opacity-40 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Kaydet
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-2.5">
          {/* Strict quantity rule: NOTHING when quantity === 1; bold red warning ONLY when quantity >= 2 */}
          {item.quantity >= 2 && (
            <div className="flex items-center justify-center rounded-xl border-2 border-red-600 bg-red-600 px-3 py-1.5 text-center">
              <span className="text-lg font-black tracking-wider tabular-nums text-white">
                {item.quantity} ADET
              </span>
            </div>
          )}

          <BarcodeSvg value={item.barcode} format={item.barcodeFormat} />
        </div>
      )}
    </article>
  );
}
