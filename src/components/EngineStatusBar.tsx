import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import type { OcrEngineState, QueueProgressState } from '../types/receipt';

interface EngineStatusBarProps {
  engineState: OcrEngineState;
  queueState: QueueProgressState;
  onRetryEngine: () => void;
}

function getStageLabel(stage: QueueProgressState['stage']): string {
  switch (stage) {
    case 'waiting_engine':
      return 'OCR motoru bekleniyor...';
    case 'preprocessing':
      return 'Görüntü iyileştiriliyor...';
    case 'recognizing':
      return 'Metin okunuyor...';
  }
}

export function EngineStatusBar({
  engineState,
  queueState,
  onRetryEngine,
}: EngineStatusBarProps) {
  return (
    <div className="space-y-2.5">
      <div
        className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
          engineState.phase === 'ready'
            ? 'border-emerald-200 bg-emerald-50/80 text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200'
            : engineState.phase === 'error'
              ? 'border-red-300 bg-red-50 text-red-900 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200'
              : 'border-slate-200 bg-white text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
        }`}
        role="status"
        aria-live="polite"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {engineState.phase === 'ready' ? (
            <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : engineState.phase === 'error' ? (
            <AlertCircle className="h-4.5 w-4.5 shrink-0 text-red-600 dark:text-red-400" />
          ) : (
            <Loader2 className="h-4.5 w-4.5 shrink-0 animate-spin text-sky-600 dark:text-sky-400" />
          )}

          <div className="min-w-0">
            <p className="truncate font-medium">{engineState.statusMessage}</p>
            {engineState.phase === 'error' && engineState.errorMessage && (
              <p className="truncate text-xs opacity-80">
                {engineState.errorMessage}
              </p>
            )}
          </div>
        </div>

        {engineState.phase === 'error' ? (
          <button
            type="button"
            onClick={onRetryEngine}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 active:scale-[0.98]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Tekrar Dene
          </button>
        ) : engineState.phase !== 'ready' ? (
          <div className="flex shrink-0 items-center gap-2">
            <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-sky-600 transition-all duration-300 dark:bg-sky-400"
                style={{ width: `${engineState.progress}%` }}
              />
            </div>
            <span className="w-9 text-right text-xs font-semibold tabular-nums">
              %{engineState.progress}
            </span>
          </div>
        ) : null}
      </div>

      {queueState.isProcessing && (
        <div
          className="rounded-xl border border-sky-200 bg-sky-50/90 p-3.5 text-sky-950 shadow-sm dark:border-sky-900/70 dark:bg-sky-950/50 dark:text-sky-100"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2 text-sm font-semibold">
            <span className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-sky-600 dark:text-sky-400" />
              {queueState.statusMessage}
            </span>
            <span className="text-xs font-bold tabular-nums">
              %{queueState.fileProgress}
            </span>
          </div>

          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-sky-200/80 dark:bg-sky-900/80">
            <div
              className="h-full rounded-full bg-sky-600 transition-all duration-200 dark:bg-sky-400"
              style={{ width: `${queueState.fileProgress}%` }}
            />
          </div>

          <p className="mt-1.5 text-xs font-medium text-sky-800 dark:text-sky-300">
            {getStageLabel(queueState.stage)}
          </p>
        </div>
      )}
    </div>
  );
}
