import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Camera,
  FileDown,
  ImagePlus,
  Plus,
  RotateCcw,
  ScanBarcode,
} from 'lucide-react';
import { BarcodeCard } from './components/BarcodeCard';
import { EngineStatusBar } from './components/EngineStatusBar';
import { ExportPdfModal } from './components/ExportPdfModal';
import { ManualBarcodeModal } from './components/ManualBarcodeModal';
import { RawOcrDrawer } from './components/RawOcrDrawer';
import {
  ReceiptBottomSummary,
  ReceiptSummaryBar,
} from './components/ReceiptSummaryBar';
import { UploadZone } from './components/UploadZone';
import {
  useReceiptScanner,
  type ManualBarcodeInput,
} from './hooks/useReceiptScanner';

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

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [receiptTitle, setReceiptTitle] = useState('');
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
    // Clear input value so selecting or capturing again triggers onChange
    e.target.value = '';
  };

  const openCameraPicker = () => {
    cameraInputRef.current?.click();
  };

  const openGalleryPicker = () => {
    galleryInputRef.current?.click();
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
    setReceiptTitle('');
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

  const hasItems = items.length > 0;

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-100/70 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Kamera ile fiş çek"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileChange}
        className="hidden"
        aria-label="Galeriden fiş seç"
      />

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-3.5 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950">
              <ScanBarcode className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1
                translate="no"
                className="truncate text-sm font-extrabold leading-tight tracking-tight sm:text-base"
              >
                Barkodify
              </h1>
              <p className="truncate text-xs font-medium text-slate-600 dark:text-slate-300">
                POS İptal &amp; Tekrar Okutma
              </p>
            </div>
          </div>

          {hasItems ? (
            <button
              type="button"
              onClick={handleClearClick}
              className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 active:scale-[0.98] dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-950 ${
                confirmClear
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-red-950/60 dark:hover:text-red-300'
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{confirmClear ? 'Emin misin?' : 'Temizle'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openManualModal()}
              className="inline-flex min-h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 active:scale-[0.98] dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-950"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Manuel Ekle</span>
            </button>
          )}
        </div>
      </header>

      <main
        className={`mx-auto max-w-2xl space-y-3 px-3.5 pt-3.5 sm:px-4 ${
          hasItems ? 'pb-24' : 'pb-8'
        }`}
      >
        <EngineStatusBar
          engineState={engineState}
          queueState={queueState}
          hasItems={hasItems}
          onRetryEngine={retryEngine}
        />

        {!hasItems ? (
          <UploadZone
            isProcessing={queueState.isProcessing}
            onCaptureCamera={openCameraPicker}
            onPickGallery={openGalleryPicker}
            onDropFiles={(files) => enqueueFiles(files)}
            onLoadSample={loadSampleReceipt}
          />
        ) : (
          <>
            <ReceiptSummaryBar
              summary={summary}
              missingRows={missingRows}
              invalidCardsCount={invalidCardsCount}
              alertShakeNonce={alertShakeNonce}
              onAddMissingRow={(rowIndex) => openManualModal(rowIndex)}
            />

            <section className="space-y-2.5" aria-label="Barkod Kartları">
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

            <ReceiptBottomSummary
              summary={summary}
              totalCards={items.length}
              scannedCards={scannedCardsCount}
            />

            <RawOcrDrawer logs={rawLogs} />
          </>
        )}

        <footer className="pt-3 text-center text-xs font-medium text-slate-600 dark:text-slate-300">
          Made with ❤️ by{' '}
          <a
            href="https://furkan.software"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-sm font-semibold text-slate-900 underline-offset-4 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 dark:text-white dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-950"
          >
            Nafair
          </a>
        </footer>
      </main>

      {hasItems && (
        <nav
          aria-label="Hızlı İşlem Çubuğu"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95"
        >
          <div className="mx-auto grid max-w-2xl grid-cols-4 gap-1.5 px-3 py-2 sm:gap-2 sm:px-4 sm:py-2.5">
            <button
              type="button"
              onClick={openCameraPicker}
              className="inline-flex min-h-12 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl bg-slate-900 px-2 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 active:scale-[0.98] sm:min-h-11 sm:flex-row sm:gap-1.5 sm:px-3 sm:py-2 sm:text-xs dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-950"
            >
              <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Kamera</span>
            </button>

            <button
              type="button"
              onClick={openGalleryPicker}
              className="inline-flex min-h-12 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 active:scale-[0.98] sm:min-h-11 sm:flex-row sm:gap-1.5 sm:px-3 sm:py-2 sm:text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-950"
            >
              <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Galeri</span>
            </button>

            <button
              type="button"
              onClick={() => openManualModal()}
              className="inline-flex min-h-12 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 active:scale-[0.98] sm:min-h-11 sm:flex-row sm:gap-1.5 sm:px-3 sm:py-2 sm:text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-950"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Manuel</span>
            </button>

            <button
              type="button"
              onClick={() => setIsExportModalOpen(true)}
              className="inline-flex min-h-12 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-xl border border-emerald-300 bg-emerald-50 px-2 py-1.5 text-[11px] font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 active:scale-[0.98] sm:min-h-11 sm:flex-row sm:gap-1.5 sm:px-3 sm:py-2 sm:text-xs dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200 dark:hover:bg-emerald-900/60 dark:focus-visible:ring-emerald-400 dark:focus-visible:ring-offset-slate-950"
            >
              <FileDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>PDF</span>
            </button>
          </div>
        </nav>
      )}

      <ManualBarcodeModal
        isOpen={isManualModalOpen}
        initialRowIndex={manualInitialRow}
        suggestedRowIndex={suggestedNextRow}
        onClose={() => setIsManualModalOpen(false)}
        onAdd={handleManualAdd}
      />

      <ExportPdfModal
        isOpen={isExportModalOpen}
        initialTitle={receiptTitle}
        items={items}
        summary={summary}
        missingRows={missingRows}
        onTitleChange={setReceiptTitle}
        onClose={() => setIsExportModalOpen(false)}
      />
    </div>
  );
}
