import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="Instalar CandyFe POS como aplicación"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#EAF1FF] hover:bg-[#DCE6FA] border border-[#DCE6FA] text-[#1E5EFF] text-xs font-bold transition-colors whitespace-nowrap no-print"
      >
        <Download size={14} />
        <span className="hidden sm:inline">Instalar app</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Instalar en iPhone o iPad"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-[#0A2540] text-xs font-bold transition-colors whitespace-nowrap no-print"
        >
          <Download size={14} />
          <span className="hidden sm:inline">Instalar</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A2540]/50 p-4 no-print">
            <div className="w-[95vw] max-w-sm rounded-2xl bg-white p-5 shadow-xl border border-slate-200">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-sm font-bold text-[#0A2540]">
                  Instalar CandyFe POS en iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar instrucciones"
                  className="p-1 rounded-lg text-[#5B6770] hover:bg-slate-100"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="text-xs text-[#5B6770] leading-relaxed">
                1. Toca el botón <strong className="text-[#0A2540]">Compartir</strong> en la barra de Safari.
                <br />
                2. Desliza y selecciona{' '}
                <strong className="text-[#0A2540]">Agregar a pantalla de inicio</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full rounded-xl bg-[#0A2540] hover:bg-[#163A5F] text-white py-2 text-xs font-bold transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
