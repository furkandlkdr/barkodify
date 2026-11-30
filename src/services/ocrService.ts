import {
  createWorker,
  OEM,
  PSM,
  type LoggerMessage,
  type Worker,
} from 'tesseract.js';
import type { OcrEngineState } from '../types/receipt';

type OcrStateListener = (state: OcrEngineState) => void;

let workerInstance: Worker | null = null;
let initPromise: Promise<Worker> | null = null;
let activeRecognitionProgressCb: ((progress: number) => void) | null = null;

let currentState: OcrEngineState = {
  phase: 'initializing_core',
  statusMessage: 'Okuyucu motoru hazırlanıyor...',
  progress: 0,
};

const listeners = new Set<OcrStateListener>();

function updateState(next: OcrEngineState): void {
  currentState = next;
  for (const listener of listeners) {
    listener(currentState);
  }
}

export function getOcrState(): OcrEngineState {
  return currentState;
}

export function subscribeOcrState(listener: OcrStateListener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

function handleLoggerMessage(msg: LoggerMessage): void {
  const status = msg.status?.toLowerCase() ?? '';
  const pct = Math.max(0, Math.min(100, Math.round((msg.progress ?? 0) * 100)));

  if (status === 'recognizing text') {
    activeRecognitionProgressCb?.(pct);
    return;
  }

  if (currentState.phase === 'ready') {
    return;
  }

  if (
    status.includes('loading tesseract core') ||
    status.includes('initializing tesseract')
  ) {
    updateState({
      phase: 'initializing_core',
      statusMessage: 'Okuyucu motoru hazırlanıyor...',
      progress: Math.max(5, Math.round(pct * 0.4)),
    });
    return;
  }

  if (
    status.includes('loading language traineddata') ||
    status.includes('initializing api')
  ) {
    updateState({
      phase: 'loading_model',
      statusMessage: 'OCR modeli yükleniyor...',
      progress: 40 + Math.round(pct * 0.55),
    });
  }
}

/**
 * Initializes the singleton Tesseract.js WASM worker with Turkish language support.
 * Safe to invoke concurrently or repeatedly (e.g. React StrictMode double-effects).
 */
export async function initializeOcrEngine(): Promise<Worker> {
  if (workerInstance) {
    return workerInstance;
  }
  if (initPromise) {
    return initPromise;
  }

  updateState({
    phase: 'initializing_core',
    statusMessage: 'Okuyucu motoru hazırlanıyor...',
    progress: 5,
  });

  initPromise = createWorker('tur', OEM.LSTM_ONLY, {
    logger: handleLoggerMessage,
    errorHandler: (err) => {
      console.error('[OCR Worker Error]', err);
    },
  })
    .then(async (worker) => {
      await worker.setParameters({
        preserve_interword_spaces: '1',
        tessedit_pageseg_mode: PSM.AUTO,
      });
      workerInstance = worker;
      updateState({
        phase: 'ready',
        statusMessage: 'Sistem hazır, fiş fotoğrafı yükleyin',
        progress: 100,
      });
      return worker;
    })
    .catch((err: unknown) => {
      initPromise = null;
      workerInstance = null;
      const reason =
        err instanceof Error ? err.message : 'Bilinmeyen başlatma hatası';
      updateState({
        phase: 'error',
        statusMessage: 'OCR motoru başlatılamadı',
        progress: 0,
        errorMessage: reason,
      });
      throw err;
    });

  return initPromise;
}

/**
 * Resets any failed initialization promise and retries loading the OCR worker.
 */
export async function retryOcrEngine(): Promise<Worker> {
  if (workerInstance) {
    return workerInstance;
  }
  initPromise = null;
  return initializeOcrEngine();
}

/**
 * Runs OCR recognition on a preprocessed HTML5 Canvas via the single shared worker.
 */
export async function recognizeCanvas(
  canvas: HTMLCanvasElement,
  onProgress?: (progress: number) => void,
  psm: PSM = PSM.AUTO,
): Promise<string> {
  const worker = await initializeOcrEngine();
  await worker.setParameters({
    preserve_interword_spaces: '1',
    tessedit_pageseg_mode: psm,
  });

  activeRecognitionProgressCb = onProgress ?? null;
  try {
    const result = await worker.recognize(canvas);
    return result.data.text ?? '';
  } finally {
    activeRecognitionProgressCb = null;
  }
}

export { PSM };
