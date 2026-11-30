import { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import type { BarcodeFormat } from '../types/receipt';

interface BarcodeSvgProps {
  value: string;
  format: BarcodeFormat;
}

export function BarcodeSvg({ value, format }: BarcodeSvgProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) {
      return;
    }

    const cleanValue = value.trim();
    if (!cleanValue) {
      setRenderError('Barkod değeri boş.');
      return;
    }

    const commonOptions: JsBarcode.Ean13Options = {
      background: '#FFFFFF',
      lineColor: '#000000',
      width: 2.2,
      height: 82,
      margin: 18,
      displayValue: true,
      font: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
      fontSize: 16,
      fontOptions: 'bold',
      textMargin: 6,
      flat: false,
    };

    const drawBarcode = (code: string, targetFormat: BarcodeFormat) => {
      svg.innerHTML = '';
      JsBarcode(svg, code, {
        ...commonOptions,
        format: targetFormat,
      });
      const rects = svg.querySelectorAll('rect');
      rects.forEach((rect) => {
        rect.setAttribute('shape-rendering', 'crispEdges');
      });
      svg.removeAttribute('width');
      svg.removeAttribute('height');
    };

    try {
      drawBarcode(cleanValue, format);
      setRenderError(null);
    } catch {
      try {
        const asciiFallback = cleanValue.replace(/[^\x20-\x7E]/g, '');
        if (!asciiFallback) {
          throw new Error('Geçersiz barkod karakterleri.');
        }
        drawBarcode(asciiFallback, 'CODE128');
        setRenderError(null);
      } catch {
        setRenderError('Barkod çizilemedi. Lütfen numarayı düzenleyin.');
      }
    }
  }, [value, format]);

  return (
    <div
      className="barcode-safe-zone flex min-h-[128px] w-full flex-col items-center justify-center rounded-xl border border-slate-200 px-5 py-3.5 sm:px-7 sm:py-4"
      style={{
        backgroundColor: '#FFFFFF',
        color: '#000000',
        colorScheme: 'light',
      }}
    >
      {renderError ? (
        <div className="py-5 text-center">
          <p className="text-sm font-bold text-red-700">{renderError}</p>
          <p className="mt-1 font-mono text-base font-bold text-black">
            {value}
          </p>
        </div>
      ) : (
        <svg
          ref={svgRef}
          className="mx-auto block h-auto max-w-full select-none"
          role="img"
          aria-label={`Barkod ${value}`}
        />
      )}
    </div>
  );
}
