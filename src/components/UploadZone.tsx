import { useState, type DragEvent } from 'react';
import { Camera, FileText, Plus, ShieldCheck, Upload } from 'lucide-react';

interface UploadZoneProps {
  isProcessing: boolean;
  onPickFiles: () => void;
  onDropFiles: (files: FileList) => void;
  onOpenManual: () => void;
  onLoadSample: () => void;
}

export function UploadZone({
  isProcessing,
  onPickFiles,
  onDropFiles,
  onOpenManual,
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
      className={`rounded-3xl border-2 border-dashed p-6 text-center transition-all sm:p-8 ${
        isDragging
          ? 'border-sky-500 bg-sky-50/70 dark:border-sky-400 dark:bg-sky-950/40'
          : 'border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900'
      }`}
    >
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-md dark:bg-sky-500 dark:text-slate-950">
        <Camera className="h-8 w-8" />
      </div>

      <h2 className="mt-4 text-lg font-extrabold text-slate-900 dark:text-slate-100 sm:text-xl">
        POS Fiş Fotoğraflarını Yükleyin
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
        İptal edilen satış ekranının birden fazla fotoğrafını tek seferde
        seçebilirsiniz. Sistem tüm satırları sırayla okuyup otomatik
        birleştirir.
      </p>

      <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <button
          type="button"
          onClick={onPickFiles}
          disabled={isProcessing}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 py-3.5 text-sm font-bold text-white shadow-md transition-transform hover:bg-slate-800 active:scale-[0.98] disabled:opacity-50 sm:w-auto dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
        >
          <Upload className="h-4.5 w-4.5" />
          Fiş Fotoğraflarını Seç / Çek
        </button>

        <button
          type="button"
          onClick={onOpenManual}
          className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-bold text-slate-800 hover:bg-slate-50 active:scale-[0.98] sm:w-auto dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          <Plus className="h-4.5 w-4.5" />
          Manuel Barkod Ekle
        </button>
      </div>

      <div className="mt-4">
        <button
          type="button"
          onClick={onLoadSample}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 underline-offset-4 hover:underline dark:text-sky-400"
        >
          <FileText className="h-3.5 w-3.5" />
          Örnek Fişle Hızlı Önizle
        </button>
      </div>

      <div className="mt-6 grid gap-2 rounded-2xl bg-slate-50 p-3.5 text-left text-xs text-slate-600 sm:grid-cols-3 dark:bg-slate-800/60 dark:text-slate-300">
        <div>
          <p className="font-bold text-slate-800 dark:text-slate-100">
            1. Dik ve Net Çekim
          </p>
          <p className="mt-0.5 opacity-85">
            POS monitörünü mümkün olduğunca dik açıyla çerçeveleyin.
          </p>
        </div>
        <div>
          <p className="font-bold text-slate-800 dark:text-slate-100">
            2. Kaydırmalı Çoklu Fiş
          </p>
          <p className="mt-0.5 opacity-85">
            Üst üste binen satırlar sıra+barkod anahtarıyla tekilleştirilir.
          </p>
        </div>
        <div className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <div>
            <p className="font-bold text-slate-800 dark:text-slate-100">
              3. %100 Cihaz İçi
            </p>
            <p className="mt-0.5 opacity-85">
              Görseller tarayıcıdan dışarı çıkmaz, sunucuya gönderilmez.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
