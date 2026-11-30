import { useState, type DragEvent } from 'react';
import { Camera, FileText, ImagePlus } from 'lucide-react';

interface UploadZoneProps {
  isProcessing: boolean;
  onCaptureCamera: () => void;
  onPickGallery: () => void;
  onDropFiles: (files: FileList) => void;
  onLoadSample: () => void;
}

export function UploadZone({
  isProcessing,
  onCaptureCamera,
  onPickGallery,
  onDropFiles,
  onLoadSample,
}: UploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onDropFiles(e.dataTransfer.files);
    }
  };

  return (
    <section
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`rounded-2xl border p-5 text-center transition-colors sm:p-6 ${
        isDragging
          ? 'border-sky-600 bg-sky-50/70 dark:border-sky-400 dark:bg-sky-950/40'
          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
      }`}
    >
      <h2 className="text-balance text-base font-bold text-slate-950 dark:text-slate-50 sm:text-lg">
        Fiş Fotoğrafı Yükle
      </h2>
      <p className="mx-auto mt-1.5 max-w-sm text-pretty text-xs leading-relaxed text-slate-600 dark:text-slate-300">
        Kasa ekranından fiş fotoğraflarını çekin veya galeriden seçin; okutulacak
        barkodları tek listede toplayalım.
      </p>

      <div className="mx-auto mt-5 grid max-w-sm grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onCaptureCamera}
          disabled={isProcessing}
          className="inline-flex min-h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-900 px-3 py-3 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 active:scale-[0.98] disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400 dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-900"
        >
          <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Kamera ile Çek</span>
        </button>

        <button
          type="button"
          onClick={onPickGallery}
          disabled={isProcessing}
          className="inline-flex min-h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3 py-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 focus-visible:ring-offset-2 active:scale-[0.98] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700 dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-900"
        >
          <ImagePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Galeriden Seç</span>
        </button>
      </div>

      <div className="mt-3">
        <button
          type="button"
          onClick={onLoadSample}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-700 underline-offset-4 transition-colors hover:text-slate-950 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 dark:text-slate-300 dark:hover:text-white dark:focus-visible:ring-sky-400"
        >
          <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Örnek fişle dene</span>
        </button>
      </div>

      <div className="mt-4 grid gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50 p-3.5 text-left text-xs text-slate-700 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-200">
        <div>
          <p className="font-bold text-slate-900 dark:text-slate-100">
            Dik ve net çekim
          </p>
          <p className="mt-0.5 leading-relaxed text-slate-600 dark:text-slate-300">
            Fiş ekranını dik açıyla, tüm satırlar görünecek şekilde çekin.
          </p>
        </div>
        <div>
          <p className="font-bold text-slate-900 dark:text-slate-100">
            Çoklu fiş birleştirme
          </p>
          <p className="mt-0.5 leading-relaxed text-slate-600 dark:text-slate-300">
            Birden fazla fiş görselini otomatik birleştirir, eksik satır varsa
            uyarır.
          </p>
        </div>
      </div>
    </section>
  );
}
