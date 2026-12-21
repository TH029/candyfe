import React from 'react';
import { AlertTriangle, Download, RotateCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  stack: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', stack: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Error inesperado en la aplicación.',
      stack: error?.stack || '',
    };
  }

  componentDidCatch(error: Error) {
    // Mantiene la consola limpia salvo el error capturado para diagnóstico local
    void error;
  }

  handleEmergencyDownload = () => {
    try {
      const snapshot: Record<string, unknown> = {
        formato: 'candyfe-respaldo-emergencia',
        generadoEn: new Date().toISOString(),
        error: this.state.message,
        datos: {} as Record<string, string | null>,
      };
      const datos: Record<string, unknown> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith('candyfe_')) continue;
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        try {
          datos[key] = JSON.parse(raw);
        } catch {
          datos[key] = raw;
        }
      }
      snapshot.datos = datos;
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `respaldo_emergencia_candyfe_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // No bloquear la pantalla de recuperación
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#F7F9FC] flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl shadow-lg p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF3F2] text-[#B42318] flex items-center justify-center shrink-0">
              <AlertTriangle size={20} />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-[#0A2540]">
                Ocurrió un inconveniente en pantalla
              </h1>
              <p className="text-xs text-[#5B6770] mt-1">
                Tus datos siguen guardados en este computador. Puedes descargar un respaldo de emergencia antes de recargar.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={this.handleEmergencyDownload}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0A2540] hover:bg-[#11365c] text-white text-xs font-bold inline-flex items-center gap-2"
            >
              <Download size={15} />
              <span>Descargar respaldo de emergencia (.json)</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-xs font-bold inline-flex items-center gap-2"
            >
              <RotateCw size={15} />
              <span>Recargar aplicación</span>
            </button>
          </div>

          <details className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
            <summary className="cursor-pointer font-semibold text-slate-700">
              Ver detalle técnico
            </summary>
            <p className="mt-2 font-mono text-[11px] text-[#B42318] break-words">
              {this.state.message}
            </p>
            {this.state.stack && (
              <pre className="mt-2 max-h-40 overflow-auto text-[10px] text-slate-600 whitespace-pre-wrap">
                {this.state.stack}
              </pre>
            )}
          </details>
        </div>
      </div>
    );
  }
}
