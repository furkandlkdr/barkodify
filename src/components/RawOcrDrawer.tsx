import { useState } from 'react';
import { ChevronDown, ChevronUp, Terminal } from 'lucide-react';
import type { RawOcrEntry } from '../types/receipt';

interface RawOcrDrawerProps {
  logs: RawOcrEntry[];
}

export function RawOcrDrawer({ logs }: RawOcrDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);

  if (logs.length === 0) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl px-4 py-3 text-left text-xs font-bold text-slate-700 transition-colors hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:text-slate-300 dark:hover:text-white dark:focus-visible:ring-sky-400"
      >
        <span className="flex items-center gap-2">
          <Terminal className="h-4 w-4 shrink-0" aria-hidden="true" />
          Okunan Ham Metni Gör ({logs.length})
        </span>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
      </button>

      {isOpen && (
        <div className="space-y-3 border-t border-slate-200 p-4 dark:border-slate-800">
          {logs.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <span className="truncate">{entry.fileName}</span>
                <span className="shrink-0 tabular-nums text-sky-700 dark:text-sky-400">
                  {entry.parsedCount} satır okundu
                </span>
              </div>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {entry.rawText.trim() || '(Boş metin)'}
              </pre>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
