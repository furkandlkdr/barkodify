import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ImagePlus,
  Plus,
  RotateCcw,
  ScanBarcode,
  Sun,
} from 'lucide-react';
import { BarcodeCard } from './components/BarcodeCard';
import { EngineStatusBar } from './components/EngineStatusBar';
import { ManualBarcodeModal } from './components/ManualBarcodeModal';
import { RawOcrDrawer } from './components/RawOcrDrawer';
import { ReceiptSummaryBar } from './components/ReceiptSummaryBar';
import { UploadZone } from './components/UploadZone';
import { useReceiptScanner, type ManualBarcodeInput } from './hooks/useReceiptScanner';

export default function App() {
  const {
    engineState,
    queueState,
    items,
    rawLogs,
    missingRows,
    summary,
    shakingCardIds,
    alertShakeNonce,
    enqueueFiles,
    toggleScanned,
    updateItem,
    addManualItem,
    deleteItem,
    clearAll,
    loadSampleReceipt,
    retryEngine,
  } = useReceiptScanner();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualInitialRow, setManualInitialRow] = useState<number | undefined>(
    undefined,
  );
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!confirmClear) {
      return;
    }
    const timer = window.setTimeout(() => setConfirmClear(false), 3000);
    return () => window.clearTimeout(timer);
  }, [confirmClear]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      enqueueFiles(e.target.files);
    }
    // Clear input value so selecting the exact same file again triggers onChange
    e.target.value = '';
  };

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const openManualModal = (rowIndex?: number) => {
    setManualInitialRow(rowIndex);
    setIsManualModalOpen(true);
  };

  const handleManualAdd = (input: ManualBarcodeInput) => {
    const newId = addManualItem(input);
    window.setTimeout(() => {
      document
        .getElementById(`barcode-card-${newId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  };

  const handleClearClick = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    clearAll();
  };

  const scannedCardsCount = useMemo(
    () => items.filter((item) => item.isScanned).length,
    [items],
  );
  const invalidCardsCount = useMemo(
    () => items.filter((item) => !item.isValidBarcode).length,
    [items],
  );
  const suggestedNextRow = useMemo(() => {
    if (missingRows.length > 0) {
      return missingRows[0];
    }
    return items.reduce((max, item) => Math.max(max, item.rowIndex), 0) + 1;
  }, [items, missingRows]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileChange}
        className="hidden"
        aria-label="Fiş fotoğrafı seç"
      />

      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950">
              <ScanBarcode className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold leading-tight tracking-tight">
                Barkodify
              </h1>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                POS İptal &amp; Tekrar Okutma
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openManualModal()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-slate-800 active:scale-[0.98] dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Manuel Barkod Ekle</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 py-4 pb-10">
        <EngineStatusBar
          engineState={engineState}
          queueState={queueState}
          onRetryEngine={retryEngine}
        />

        {items.length === 0 ? (
          <UploadZone
            isProcessing={queueState.isProcessing}
            onPickFiles={openFilePicker}
            onDropFiles={(files) => enqueueFiles(files)}
            onOpenManual={() => openManualModal()}
            onLoadSample={loadSampleReceipt}
          />
        ) : (
          <>
            <ReceiptSummaryBar
              summary={summary}
              missingRows={missingRows}
              totalCards={items.length}
              scannedCards={scannedCardsCount}
              invalidCardsCount={invalidCardsCount}
              alertShakeNonce={alertShakeNonce}
              onAddMissingRow={(rowIndex) => openManualModal(rowIndex)}
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={openFilePicker}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-slate-800 active:scale-[0.98] sm:flex-initial dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
              >
                <ImagePlus className="h-4 w-4" />
                + Fotoğraf Ekle
              </button>

              <button
                type="button"
                onClick={() => openManualModal()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-100 active:scale-[0.98] sm:flex-initial dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                Manuel Barkod Ekle
              </button>

              <button
                type="button"
                onClick={handleClearClick}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold transition-colors active:scale-[0.98] sm:ml-auto ${
                  confirmClear
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-red-950/60 dark:hover:text-red-300'
                }`}
              >
                <RotateCcw className="h-4 w-4" />
                {confirmClear ? 'Emin misiniz?' : 'Yeni Fiş / Temizle'}
              </button>
            </div>

            <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-400">
              <Sun className="h-4 w-4 shrink-0 text-amber-500" />
              <span>
                Datalogic QuickScan QD2430 okuma başarısı için ekran parlaklığını
                yükseltmeniz önerilir.
              </span>
            </div>

            <section className="space-y-3" aria-label="Barkod Kartları">
              {items.map((item) => (
                <BarcodeCard
                  key={item.id}
                  item={item}
                  shakeNonce={shakingCardIds[item.id] ?? 0}
                  onToggleScanned={toggleScanned}
                  onUpdate={updateItem}
                  onDelete={deleteItem}
                />
              ))}
            </section>

            <RawOcrDrawer logs={rawLogs} />
          </>
        )}

        <footer className="pt-2 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
          %100 cihaz içi OCR · Sunucuya veri gönderilmez
        </footer>
      </main>

      <ManualBarcodeModal
        isOpen={isManualModalOpen}
        initialRowIndex={manualInitialRow}
        suggestedRowIndex={suggestedNextRow}
        onClose={() => setIsManualModalOpen(false)}
        onAdd={handleManualAdd}
      />
    </div>
  );
}
