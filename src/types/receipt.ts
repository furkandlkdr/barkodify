export type BarcodeFormat = 'EAN13' | 'CODE128';

export interface ReceiptItem {
  id: string;
  rowIndex: number;
  barcode: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  isValidBarcode: boolean;
  barcodeFormat: BarcodeFormat;
  barcodeError?: string;
  quantityAutoCorrected?: boolean;
  isScanned: boolean;
  isManual: boolean;
  isManuallyEdited?: boolean;
}

export interface ReceiptFooterSummary {
  expectedCount: number | null;
  expectedTotal: number;
}

export interface ParsedReceiptResult {
  items: ReceiptItem[];
  footer: ReceiptFooterSummary | null;
  rawText: string;
}

export interface ReceiptVerificationStatus {
  totalQuantity: number;
  totalAmount: number;
  footer: ReceiptFooterSummary | null;
  status: 'verified' | 'mismatch' | 'no_footer';
  countDiff: number;
  amountDiff: number;
}

export interface OcrEngineState {
  phase: 'initializing_core' | 'loading_model' | 'ready' | 'error';
  statusMessage: string;
  progress: number;
  errorMessage?: string;
}

export interface QueueProgressState {
  isProcessing: boolean;
  currentIndex: number;
  totalFiles: number;
  stage: 'waiting_engine' | 'preprocessing' | 'recognizing';
  fileProgress: number;
  statusMessage: string;
}

export interface RawOcrEntry {
  id: string;
  fileName: string;
  rawText: string;
  parsedCount: number;
  timestamp: number;
}
