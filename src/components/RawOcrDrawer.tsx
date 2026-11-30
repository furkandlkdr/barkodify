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
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
      >
        <span className="flex items-center gap-2">
          <Terminal className="h-4 w-4" />
          Ham OCR Çıktılarını Gör ({logs.length} Kayıt)
        </span>
        {isOpen ? (
          <ChevronUp className="h-4 w-4" />
        ) : (
          <ChevronDown className="h-4 w-4" />
        )}
      </button>

      {isOpen && (
        <div className="space-y-3 border-t border-slate-100 p-4 dark:border-slate-800">
          {logs.map((entry) => (
            <div
              key={entry.id}
              className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span className="truncate">{entry.fileName}</span>
                <span className="shrink-0 text-sky-700 dark:text-sky-400">
                  {entry.parsedCount} satır ayrıştırıldı
                </span>
              </div>
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                {entry.rawText.trim() || '(Boş metin)'}
              </pre>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
