import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getOcrState,
  initializeOcrEngine,
  PSM,
  recognizeCanvas,
  retryOcrEngine,
  subscribeOcrState,
} from '../services/ocrService';
import type {
  OcrEngineState,
  QueueProgressState,
  RawOcrEntry,
  ReceiptFooterSummary,
  ReceiptItem,
} from '../types/receipt';
import { sanitizeBarcodeInput, validateEan13 } from '../utils/ean13';
import { triggerHaptic } from '../utils/feedback';
import { preprocessImageForOcr } from '../utils/imagePreprocessor';
import { roundCurrency } from '../utils/numberFormat';
import {
  detectMissingRows,
  evaluateReceiptSummary,
  mergeReceiptItems,
} from '../utils/receiptMerger';
import { parseReceiptText, SAMPLE_RECEIPT_TEXT } from '../utils/receiptParser';

const INITIAL_QUEUE_STATE: QueueProgressState = {
  isProcessing: false,
  currentIndex: 0,
  totalFiles: 0,
  stage: 'waiting_engine',
  fileProgress: 0,
  statusMessage: '',
};

export interface ManualBarcodeInput {
  barcode: string;
  quantity: number;
  productName?: string;
  unitPrice?: number;
  rowIndex?: number;
}

export interface ItemUpdatePatch {
  barcode?: string;
  quantity?: number;
  productName?: string;
  unitPrice?: number;
}

function pickPreferredFooter(
  primary: ReceiptFooterSummary | null,
  candidate: ReceiptFooterSummary | null,
): ReceiptFooterSummary | null {
  if (!candidate) {
    return primary;
  }
  if (!primary) {
    return candidate;
  }
  if (candidate.expectedCount !== null && primary.expectedCount === null) {
    return candidate;
  }
  return primary;
}

function shouldRunRescuePass(items: ReceiptItem[]): boolean {
  if (items.length === 0) {
    return true;
  }
  if (items[0].rowIndex === 2) {
    return true;
  }
  if (items.some((item) => !item.isValidBarcode)) {
    return true;
  }
  if (items.slice(0, -1).some((item) => item.unitPrice <= 0)) {
    return true;
  }
  return items.some(
    (item, idx) => idx > 0 && item.rowIndex - items[idx - 1].rowIndex > 1,
  );
}

export function useReceiptScanner() {
  const [engineState, setEngineState] = useState<OcrEngineState>(() =>
    getOcrState(),
  );
  const [items, setItems] = useState<ReceiptItem[]>([]);
  const [footerSummary, setFooterSummary] =
    useState<ReceiptFooterSummary | null>(null);
  const [rawLogs, setRawLogs] = useState<RawOcrEntry[]>([]);
  const [queueState, setQueueState] =
    useState<QueueProgressState>(INITIAL_QUEUE_STATE);
  const [shakingCardIds, setShakingCardIds] = useState<Record<string, number>>(
    {},
  );
  const [alertShakeNonce, setAlertShakeNonce] = useState(0);

  const pendingFilesRef = useRef<File[]>([]);
  const isProcessingQueueRef = useRef(false);
  const processedCountRef = useRef(0);
  const totalQueuedCountRef = useRef(0);
  const itemsRef = useRef<ReceiptItem[]>(items);
  const footerRef = useRef<ReceiptFooterSummary | null>(footerSummary);

  itemsRef.current = items;
  footerRef.current = footerSummary;

  useEffect(() => {
    const unsubscribe = subscribeOcrState(setEngineState);
    initializeOcrEngine().catch(() => {
      // Error state is handled through ocrService state listeners
    });
    return unsubscribe;
  }, []);

  const triggerCardShake = useCallback((cardId: string) => {
    setShakingCardIds((prev) => ({
      ...prev,
      [cardId]: (prev[cardId] ?? 0) + 1,
    }));
  }, []);

  const triggerMultipleCardShakes = useCallback((cardIds: string[]) => {
    if (cardIds.length === 0) return;
    setShakingCardIds((prev) => {
      const next = { ...prev };
      for (const id of cardIds) {
        next[id] = (next[id] ?? 0) + 1;
      }
      return next;
    });
  }, []);

  const triggerAlertShake = useCallback(() => {
    setAlertShakeNonce((prev) => prev + 1);
  }, []);

  const processQueue = useCallback(async () => {
    if (isProcessingQueueRef.current) {
      return;
    }

    isProcessingQueueRef.current = true;
    let addedOrUpdatedCount = 0;

    try {
      while (pendingFilesRef.current.length > 0) {
        const file = pendingFilesRef.current.shift()!;
        processedCountRef.current += 1;
        const current = processedCountRef.current;
        const total = totalQueuedCountRef.current;

        setQueueState({
          isProcessing: true,
          currentIndex: current,
          totalFiles: total,
          stage: 'waiting_engine',
          fileProgress: 0,
          statusMessage: `Fotoğraf ${current} / ${total} işleniyor…`,
        });

        await initializeOcrEngine();

        setQueueState({
          isProcessing: true,
          currentIndex: current,
          totalFiles: total,
          stage: 'preprocessing',
          fileProgress: 10,
          statusMessage: `Fotoğraf ${current} / ${total} işleniyor…`,
        });

        let canvas: HTMLCanvasElement | null = null;
        try {
          canvas = await preprocessImageForOcr(file);

          setQueueState({
            isProcessing: true,
            currentIndex: current,
            totalFiles: total,
            stage: 'recognizing',
            fileProgress: 15,
            statusMessage: `Fotoğraf ${current} / ${total} işleniyor…`,
          });

          const primaryText = await recognizeCanvas(
            canvas,
            (pct) => {
              setQueueState((prev) => ({
                ...prev,
                stage: 'recognizing',
                fileProgress: Math.max(15, Math.min(98, pct)),
              }));
            },
            PSM.SINGLE_COLUMN,
          );

          let parsed = parseReceiptText(primaryText);

          // Conditional rescue pass (AUTO, then SINGLE_BLOCK only if still empty)
          if (shouldRunRescuePass(parsed.items)) {
            const fallbackText = await recognizeCanvas(
              canvas,
              undefined,
              PSM.AUTO,
            );
            const fallbackParsed = parseReceiptText(fallbackText);
            const combinedItems = mergeReceiptItems(
              parsed.items,
              fallbackParsed.items,
            );
            const preferredFooter = pickPreferredFooter(
              parsed.footer,
              fallbackParsed.footer,
            );
            const improvedItems =
              combinedItems.length !== parsed.items.length ||
              combinedItems.some((item, idx) => {
                const orig = parsed.items[idx];
                return (
                  !orig ||
                  orig.id !== item.id ||
                  item.unitPrice > orig.unitPrice ||
                  (item.isValidBarcode && !orig.isValidBarcode)
                );
              });

            if (improvedItems || (!parsed.footer && preferredFooter)) {
              parsed = {
                items: combinedItems,
                footer: preferredFooter,
                rawText: improvedItems
                  ? `${parsed.rawText}\n--- [Ek Okuma] ---\n${fallbackText}`
                  : parsed.rawText,
              };
            }

            if (parsed.items.length === 0) {
              const blockText = await recognizeCanvas(
                canvas,
                undefined,
                PSM.SINGLE_BLOCK,
              );
              const blockParsed = parseReceiptText(blockText);
              if (
                blockParsed.items.length > parsed.items.length ||
                blockText.trim().length > parsed.rawText.trim().length
              ) {
                parsed = blockParsed;
              }
            }
          }

          if (parsed.items.length > 0) {
            addedOrUpdatedCount += parsed.items.length;
          }

          const mergedItems = mergeReceiptItems(itemsRef.current, parsed.items);
          itemsRef.current = mergedItems;
          setItems(mergedItems);

          if (
            parsed.footer &&
            (!footerRef.current ||
              parsed.footer.expectedCount !== null ||
              footerRef.current.expectedCount === null)
          ) {
            footerRef.current = parsed.footer;
            setFooterSummary(parsed.footer);
          }

          setRawLogs((prev) => [
            ...prev,
            {
              id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              fileName: file.name,
              rawText: parsed.rawText,
              parsedCount: parsed.items.length,
              timestamp: Date.now(),
            },
          ]);
        } catch (err) {
          console.error('[Queue File Error]', file.name, err);
          setRawLogs((prev) => [
            ...prev,
            {
              id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
              fileName: file.name,
              rawText: `Hata: ${err instanceof Error ? err.message : 'Fotoğraf işlenemedi.'}`,
              parsedCount: 0,
              timestamp: Date.now(),
            },
          ]);
        } finally {
          if (canvas) {
            canvas.width = 0;
            canvas.height = 0;
            canvas = null;
          }
        }
      }

      const finalItems = itemsRef.current;
      const missing = detectMissingRows(finalItems);
      const summary = evaluateReceiptSummary(finalItems, footerRef.current);
      const invalidCards = finalItems
        .filter((item) => !item.isValidBarcode)
        .map((item) => item.id);

      if (
        missing.length > 0 ||
        summary.status === 'mismatch' ||
        invalidCards.length > 0
      ) {
        triggerHaptic('error');
        if (missing.length > 0 || summary.status === 'mismatch') {
          triggerAlertShake();
        }
        triggerMultipleCardShakes(invalidCards);
      } else if (addedOrUpdatedCount > 0) {
        triggerHaptic('success');
      }
    } finally {
      isProcessingQueueRef.current = false;
      processedCountRef.current = 0;
      totalQueuedCountRef.current = 0;
      setQueueState(INITIAL_QUEUE_STATE);
    }
  }, [triggerAlertShake, triggerMultipleCardShakes]);

  const enqueueFiles = useCallback(
    (files: FileList | File[]) => {
      const list = Array.from(files).filter(
        (file) =>
          file.type.startsWith('image/') ||
          /\.(png|jpe?g|webp|bmp|heic|heif)$/i.test(file.name),
      );
      if (list.length === 0) {
        return;
      }

      pendingFilesRef.current.push(...list);
      totalQueuedCountRef.current += list.length;

      if (isProcessingQueueRef.current) {
        setQueueState((prev) => ({
          ...prev,
          totalFiles: totalQueuedCountRef.current,
          statusMessage: `Fotoğraf ${prev.currentIndex} / ${totalQueuedCountRef.current} işleniyor…`,
        }));
      }

      void processQueue();
    },
    [processQueue],
  );

  const toggleScanned = useCallback((id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, isScanned: !item.isScanned } : item,
      ),
    );
  }, []);

  const updateItem = useCallback(
    (id: string, patch: ItemUpdatePatch) => {
      let validationPassed = true;
      setItems((prev) =>
        prev.map((item) => {
          if (item.id !== id) {
            return item;
          }

          const nextBarcode =
            patch.barcode !== undefined
              ? sanitizeBarcodeInput(patch.barcode, false)
              : item.barcode;
          const validation = validateEan13(nextBarcode);
          if (!validation.isValid) {
            validationPassed = false;
          }

          const nextQty =
            patch.quantity !== undefined && patch.quantity >= 1
              ? Math.floor(patch.quantity)
              : item.quantity;

          const nextUnitPrice =
            patch.unitPrice !== undefined && patch.unitPrice >= 0
              ? roundCurrency(patch.unitPrice)
              : item.unitPrice;

          const nextLineTotal = roundCurrency(nextUnitPrice * nextQty);
          const nextName =
            patch.productName !== undefined
              ? patch.productName.trim() || 'Bilinmeyen Ürün'
              : item.productName;

          return {
            ...item,
            barcode: nextBarcode,
            productName: nextName,
            quantity: nextQty,
            unitPrice: nextUnitPrice,
            lineTotal: nextLineTotal,
            isValidBarcode: validation.isValid,
            barcodeFormat: validation.format,
            barcodeError: validation.reason,
            quantityAutoCorrected: false,
            isManuallyEdited: true,
          };
        }),
      );

      triggerHaptic(validationPassed ? 'success' : 'error');
      triggerCardShake(id);
    },
    [triggerCardShake],
  );

  const addManualItem = useCallback(
    (input: ManualBarcodeInput): string => {
      const cleanBarcode = sanitizeBarcodeInput(input.barcode, false);
      const validation = validateEan13(cleanBarcode);
      const quantity = Math.max(1, Math.floor(input.quantity || 1));
      const unitPrice = roundCurrency(Math.max(0, input.unitPrice ?? 0));
      const lineTotal = roundCurrency(unitPrice * quantity);

      const maxExistingRow = itemsRef.current.reduce(
        (max, item) => Math.max(max, item.rowIndex),
        0,
      );
      const rowIndex =
        input.rowIndex && input.rowIndex >= 1
          ? Math.floor(input.rowIndex)
          : maxExistingRow + 1;

      const id = `manual_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      const newItem: ReceiptItem = {
        id,
        rowIndex,
        barcode: cleanBarcode,
        productName: input.productName?.trim() || 'Manuel Ürün',
        quantity,
        unitPrice,
        lineTotal,
        isValidBarcode: validation.isValid,
        barcodeFormat: validation.format,
        barcodeError: validation.reason,
        isScanned: false,
        isManual: true,
      };

      const merged = mergeReceiptItems(itemsRef.current, [newItem]);
      itemsRef.current = merged;
      setItems(merged);

      triggerHaptic(validation.isValid ? 'success' : 'error');
      triggerCardShake(id);

      return id;
    },
    [triggerCardShake],
  );

  const deleteItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    triggerHaptic('success');
  }, []);

  const clearAll = useCallback(() => {
    pendingFilesRef.current = [];
    itemsRef.current = [];
    footerRef.current = null;
    setItems([]);
    setFooterSummary(null);
    setRawLogs([]);
    setShakingCardIds({});
    triggerHaptic('success');
  }, []);

  const loadSampleReceipt = useCallback(() => {
    const parsed = parseReceiptText(SAMPLE_RECEIPT_TEXT);
    itemsRef.current = parsed.items;
    footerRef.current = parsed.footer;
    setItems(parsed.items);
    setFooterSummary(parsed.footer);
    setRawLogs([
      {
        id: `sample_${Date.now()}`,
        fileName: 'ornek-pos-fisi.txt',
        rawText: SAMPLE_RECEIPT_TEXT,
        parsedCount: parsed.items.length,
        timestamp: Date.now(),
      },
    ]);
    triggerHaptic('success');
  }, []);

  const retryEngine = useCallback(() => {
    void retryOcrEngine().catch(() => {
      // Handled via state subscription
    });
  }, []);

  const missingRows = useMemo(() => detectMissingRows(items), [items]);
  const summary = useMemo(
    () => evaluateReceiptSummary(items, footerSummary),
    [items, footerSummary],
  );

  return {
    engineState,
    queueState,
    items,
    footerSummary,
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
  };
}
