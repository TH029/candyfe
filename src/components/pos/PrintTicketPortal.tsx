import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { FormatoRecibo } from '../../types/pos';

const DYNAMIC_PAGE_STYLE_ID = 'candyfe-dynamic-page';

interface PrintTicketPortalProps {
  title: string;
  formato: FormatoRecibo;
  availableFormats?: FormatoRecibo[];
  onChangeFormato?: (fmt: FormatoRecibo) => void;
  onClose: () => void;
  tip?: string;
  children: React.ReactNode;
}

export function PrintTicketPortal({
  title,
  formato,
  availableFormats = ['58mm', '80mm'],
  onChangeFormato,
  onClose,
  tip,
  children,
}: PrintTicketPortalProps) {
  useEffect(() => {
    document.body.classList.add('candyfe-printing-portal');
    let styleEl = document.getElementById(DYNAMIC_PAGE_STYLE_ID) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = DYNAMIC_PAGE_STYLE_ID;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent =
      formato === '58mm'
        ? '@page { size: 58mm auto; margin: 0; }'
        : formato === '80mm'
          ? '@page { size: 80mm auto; margin: 0; }'
          : '@page { size: letter portrait; margin: 10mm; }';
    return () => {
      document.body.classList.remove('candyfe-printing-portal');
      const existing = document.getElementById(DYNAMIC_PAGE_STYLE_ID);
      if (existing && existing.parentNode) {
        existing.parentNode.removeChild(existing);
      }
    };
  }, [formato]);

  const widthClass =
    formato === '58mm'
      ? 'max-w-[220px] text-[10px] print-portal-58mm'
      : formato === '80mm'
        ? 'max-w-[330px] text-xs print-portal-80mm'
        : 'max-w-[760px] text-xs print-portal-carta';

  const labelFor = (f: FormatoRecibo) =>
    f === '58mm' ? 'Térmico 58 mm' : f === '80mm' ? 'Térmico 80 mm' : 'Tamaño Carta';

  return createPortal(
    <div
      className="print-portal-root fixed inset-0 z-[70] bg-[#0A2540]/55 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`print-portal-card bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] ${
          formato === 'carta' ? 'max-w-3xl' : 'max-w-md'
        } max-h-[90vh] flex flex-col overflow-hidden`}
      >
        <div className="px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 no-print shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Printer size={16} className="text-[#1E5EFF] shrink-0" />
            <h3 className="text-sm font-bold text-[#0A2540] truncate">{title}</h3>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {onChangeFormato && availableFormats.length > 1 && (
              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]">
                {availableFormats.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => onChangeFormato(f)}
                    className={`px-2 py-1 rounded-md font-semibold whitespace-nowrap ${
                      formato === f ? 'bg-white text-[#1E5EFF] shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {labelFor(f)}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar vista previa"
              className="p-1 rounded-lg hover:bg-slate-100 text-slate-600"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        <div className="print-portal-scroll flex-1 min-h-0 overflow-y-auto p-4 bg-slate-100 flex justify-center">
          <div
            className={`print-portal-sheet w-full ${widthClass} bg-white border border-slate-300 shadow-sm p-3.5 text-[#111827] font-mono leading-snug h-fit`}
          >
            {children}
          </div>
        </div>

        <div className="px-3.5 py-2.5 border-t border-slate-200 bg-white space-y-2 no-print shrink-0">
          <p className="text-[11px] leading-snug text-slate-600 bg-[#F7F9FC] border border-slate-200 rounded-lg px-2.5 py-1.5">
            {tip ||
              (formato === '58mm'
                ? 'POS-58: ancho útil 48 mm · márgenes: Ninguno · sin encabezados ni pies.'
                : formato === '80mm'
                  ? 'Térmico 80 mm: ancho útil 72 mm · márgenes: Ninguno · sin encabezados ni pies.'
                  : 'Tamaño Carta / Letter · desmarca Encabezados y pies de página.')}
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-lg bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Printer size={14} />
              <span>Imprimir</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
