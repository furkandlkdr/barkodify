import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import type { OcrEngineState, QueueProgressState } from '../types/receipt';

interface EngineStatusBarProps {
  engineState: OcrEngineState;
  queueState: QueueProgressState;
  hasItems: boolean;
  onRetryEngine: () => void;
}

function getStageLabel(stage: QueueProgressState['stage']): string {
  switch (stage) {
    case 'waiting_engine':
      return 'Hazırlanıyor…';
    case 'preprocessing':
      return 'Fotoğraf düzenleniyor…';
    case 'recognizing':
      return 'Ürünler okunuyor…';
  }
}

export function EngineStatusBar({
  engineState,
  queueState,
  hasItems,
  onRetryEngine,
}: EngineStatusBarProps) {
  const [showReadyBanner, setShowReadyBanner] = useState(false);

  useEffect(() => {
    if (hasItems) {
      setShowReadyBanner(false);
      return;
    }

    if (engineState.phase === 'ready') {
      setShowReadyBanner(true);
      const timer = window.setTimeout(() => setShowReadyBanner(false), 2500);
      return () => window.clearTimeout(timer);
    }

    setShowReadyBanner(false);
  }, [engineState.phase, hasItems]);

  const showEngineBanner =
    engineState.phase !== 'ready' || (showReadyBanner && !hasItems);

  if (!showEngineBanner && !queueState.isProcessing) {
    return null;
  }

  return (
    <div className="space-y-2">
      {showEngineBanner && (
        <div
          className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2 text-xs transition-colors ${
            engineState.phase === 'ready'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-100'
              : engineState.phase === 'error'
                ? 'border-red-300 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950/50 dark:text-red-100'
                : 'border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
          }`}
          role="status"
          aria-live="polite"
        >
          <div className="flex min-w-0 items-center gap-2">
            {engineState.phase === 'ready' ? (
              <CheckCircle2
                className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
                aria-hidden="true"
              />
            ) : engineState.phase === 'error' ? (
              <AlertCircle
                className="h-4 w-4 shrink-0 text-red-700 dark:text-red-400"
                aria-hidden="true"
              />
            ) : (
              <Loader2
                className="h-4 w-4 shrink-0 animate-spin text-sky-700 dark:text-sky-400"
                aria-hidden="true"
              />
            )}

            <div className="min-w-0">
              <p className="truncate font-semibold">{engineState.statusMessage}</p>
              {engineState.phase === 'error' && engineState.errorMessage && (
                <p className="truncate text-[11px] text-red-800 dark:text-red-200">
                  {engineState.errorMessage}
                </p>
              )}
            </div>
          </div>

          {engineState.phase === 'error' ? (
            <button
              type="button"
              onClick={onRetryEngine}
              className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 active:scale-[0.98]"
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Tekrar Dene</span>
            </button>
          ) : engineState.phase !== 'ready' ? (
            <div className="flex shrink-0 items-center gap-2">
              <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-sky-600 transition-[width] duration-300 dark:bg-sky-400"
                  style={{ width: `${engineState.progress}%` }}
                />
              </div>
              <span className="w-9 text-right text-xs font-semibold tabular-nums">
                %{engineState.progress}
              </span>
            </div>
          ) : null}
        </div>
      )}

      {queueState.isProcessing && (
        <div
          className="rounded-xl border border-sky-300 bg-sky-50 p-3 text-sky-950 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-100"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center justify-between gap-2 text-xs font-semibold sm:text-sm">
            <span className="flex items-center gap-2">
              <Loader2
                className="h-4 w-4 animate-spin text-sky-700 dark:text-sky-400"
                aria-hidden="true"
              />
              {queueState.statusMessage}
            </span>
            <span className="text-xs font-bold tabular-nums">
              %{queueState.fileProgress}
            </span>
          </div>

          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sky-200 dark:bg-sky-900">
            <div
              className="h-full rounded-full bg-sky-600 transition-[width] duration-200 dark:bg-sky-400"
              style={{ width: `${queueState.fileProgress}%` }}
            />
          </div>

          <p className="mt-1.5 text-xs font-medium text-sky-900 dark:text-sky-200">
            {getStageLabel(queueState.stage)}
          </p>
        </div>
      )}
    </div>
  );
}
