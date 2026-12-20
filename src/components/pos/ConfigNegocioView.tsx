import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Lock,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { ConfiguracionNegocio, UsuarioInterno } from '../../types/pos';
import schemaSql from '../../../database/schema.sql?raw';

interface ConfigNegocioViewProps {
  config: ConfiguracionNegocio;
  currentUser: UsuarioInterno;
  operadores: UsuarioInterno[];
  onSaveConfig: (next: ConfiguracionNegocio) => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onResetData: (mode: 'ventas' | 'todo') => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
}

export function ConfigNegocioView({
  config,
  currentUser,
  operadores,
  onSaveConfig,
  onExportCsv,
  onExportJson,
  onResetData,
  onNotify,
}: ConfigNegocioViewProps) {
  const [tab, setTab] = useState<'datos' | 'sql' | 'reinicio'>('datos');
  const [form, setForm] = useState<ConfiguracionNegocio>(config);
  const [copied, setCopied] = useState(false);

  // Danger zone confirmation modal state
  const [resetMode, setResetMode] = useState<'ventas' | 'todo' | null>(null);
  const [ownerPin, setOwnerPin] = useState('');
  const [confirmWord, setConfirmWord] = useState('');
  const [modalError, setModalError] = useState('');

  const ownerPins = operadores
    .filter((o) => o.rol === 'Propietaria' && o.activo)
    .map((o) => o.pin);

  const requiredKeyword = resetMode === 'todo' ? 'REINICIAR' : 'BORRAR';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig({
      ...form,
      responsabilidadCodigo: '49',
      responsabilidadTexto: 'Código 49 - No responsable de IVA',
    });
  };

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(schemaSql);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const openResetModal = (mode: 'ventas' | 'todo') => {
    setResetMode(mode);
    setOwnerPin('');
    setConfirmWord('');
    setModalError('');
  };

  const handleConfirmReset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetMode) return;

    if (!ownerPins.includes(ownerPin.trim())) {
      setModalError('PIN de seguridad de la Propietaria incorrecto.');
      return;
    }

    if (confirmWord.trim().toUpperCase() !== requiredKeyword) {
      setModalError(`Debes escribir exactamente la palabra ${requiredKeyword}.`);
      return;
    }

    const modeToRun = resetMode;
    setResetMode(null);
    setOwnerPin('');
    setConfirmWord('');
    setModalError('');
    onResetData(modeToRun);
  };

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div>
        <h2 className="text-xl font-bold text-[#0A2540]">Configuración del negocio</h2>
        <p className="text-sm text-[#5B6770]">
          Datos legales precargados para el Comprobante de Venta, esquema SQL y zona protegida de reinicio.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('datos')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'datos' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#5B6770]'
          }`}
        >
          Datos del establecimiento
        </button>
        <button
          type="button"
          onClick={() => setTab('sql')}
          className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'sql' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#5B6770]'
          }`}
        >
          Esquema SQL (PostgreSQL)
        </button>
        <button
          type="button"
          onClick={() => setTab('reinicio')}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'reinicio'
              ? 'bg-[#FEF3F2] text-[#B42318] shadow-xs'
              : 'text-[#B42318]/80 hover:text-[#B42318]'
          }`}
        >
          <Lock size={13} />
          <span>Reiniciar / Borrar datos</span>
        </button>
      </div>

      {tab === 'datos' && (
        <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-sm shadow-xs">
          <div className="rounded-xl border border-[#DCE6FA] bg-[#EAF1FF]/60 p-3.5 flex items-start gap-2.5 text-xs text-[#0A2540]">
            <ShieldCheck size={18} className="text-[#1E5EFF] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Régimen fijo: Código 49 - No responsable de IVA</p>
              <p className="text-slate-700 mt-0.5">
                El sistema está bloqueado para control interno: sin IVA en ventas, sin XML UBL 2.1, sin CUFE/CUDE y sin conexión DIAN.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre comercial</label>
              <input
                type="text"
                value={form.nombreComercial}
                onChange={(e) => setForm({ ...form, nombreComercial: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 font-semibold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Propietaria</label>
              <input
                type="text"
                value={form.propietaria}
                onChange={(e) => setForm({ ...form, propietaria: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">NIT</label>
              <input
                type="text"
                value={form.nit}
                onChange={(e) => setForm({ ...form, nit: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Actividad económica</label>
              <input
                type="text"
                value={form.actividadEconomica}
                onChange={(e) => setForm({ ...form, actividadEconomica: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Dirección</label>
              <input
                type="text"
                value={form.direccion}
                onChange={(e) => setForm({ ...form, direccion: e.target.value })}
                className="w-full h-10 px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Próximo número de ticket
              </label>
              <input
                type="number"
                min={1}
                value={form.consecutivoTicket}
                onChange={(e) =>
                  setForm({ ...form, consecutivoTicket: Math.max(1, Number(e.target.value) || 1) })
                }
                className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Base inicial de caja por defecto (COP)
              </label>
              <input
                type="number"
                min={0}
                value={form.baseInicialDefecto}
                onChange={(e) =>
                  setForm({ ...form, baseInicialDefecto: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full h-10 px-3 rounded-xl border border-slate-300 tabular-nums"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Pie de página obligatorio del Comprobante de Venta
              </label>
              <textarea
                rows={3}
                value={form.leyendaPieTicket}
                onChange={(e) => setForm({ ...form, leyendaPieTicket: e.target.value })}
                className="w-full p-3 rounded-xl border border-slate-300 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-sm font-bold inline-flex items-center gap-2"
            >
              <Save size={16} />
              <span>Guardar cambios</span>
            </button>
          </div>
        </form>
      )}

      {tab === 'sql' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <span className="text-xs font-bold text-[#0A2540] font-mono">database/schema.sql</span>
            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0A2540]"
            >
              {copied ? <Check size={14} className="text-[#027A48]" /> : <Copy size={14} />}
              <span>{copied ? 'Copiado' : 'Copiar SQL'}</span>
            </button>
          </div>
          <pre className="p-4 overflow-x-auto text-[11px] leading-relaxed font-mono bg-[#0A2540] text-slate-100 max-h-[65vh]">
            {schemaSql}
          </pre>
        </div>
      )}

      {tab === 'reinicio' && (
        <div className="space-y-4">
          {/* Backup first */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EAF1FF] text-[#1E5EFF] flex items-center justify-center shrink-0">
                <Download size={18} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0A2540]">
                  Paso 1: Descargar respaldo antes de borrar
                </h3>
                <p className="text-xs text-[#5B6770] mt-0.5">
                  Guarda una copia de tus ventas, abonos, gastos y compras (sin IVA en ventas) antes de reiniciar el sistema.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onExportCsv();
                  onNotify('success', 'Respaldo CSV descargado.');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#DCE6FA] bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-xs font-bold"
              >
                <Download size={14} />
                <span>Descargar respaldo CSV</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportJson();
                  onNotify('success', 'Respaldo JSON descargado.');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0A2540] text-xs font-bold"
              >
                <Download size={14} />
                <span>Descargar respaldo JSON</span>
              </button>
            </div>
          </div>

          {/* Danger Zone */}
          <div className="bg-white rounded-xl border border-[#FDA29B] p-5 space-y-4 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FEF3F2] text-[#B42318] flex items-center justify-center shrink-0">
                <AlertTriangle size={18} />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#B42318]">
                  Zona de peligro — Protegida con PIN de Propietaria
                </h3>
                <p className="text-xs text-[#5B6770] mt-0.5">
                  Cualquier borrado exige ingresar el PIN de 4 dígitos de la Propietaria y confirmar escribiendo una palabra clave.
                  {currentUser.rol !== 'Propietaria' && (
                    <span className="block mt-1 font-semibold text-[#B42318]">
                      Sesión actual: {currentUser.nombre} ({currentUser.rol}). Se solicitará el PIN de la Propietaria.
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-[#0A2540]">
                    Borrar solo ventas, historial y cierres
                  </h4>
                  <p className="text-xs text-[#5B6770] mt-1">
                    Conserva tu inventario de productos, clientes, proveedores y operadores. Ideal para empezar un nuevo periodo o limpiar pruebas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openResetModal('ventas')}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl border border-[#F04438] text-[#B42318] hover:bg-[#FEF3F2] text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <Trash2 size={14} />
                  <span>Borrar ventas e historial</span>
                </button>
              </div>

              <div className="rounded-xl border border-[#FDA29B] bg-[#FEF3F2]/40 p-4 flex flex-col justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-[#B42318]">
                    Reiniciar todo al estado inicial
                  </h4>
                  <p className="text-xs text-[#5B6770] mt-1">
                    Restaura todos los datos de fábrica (productos, clientes, ventas, cierres, configuración y operadores con Candelaria PIN 1234).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openResetModal('todo')}
                  className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <RotateCcw size={14} />
                  <span>Reiniciar sistema completo</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {resetMode && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmReset}
            className="bg-white rounded-2xl border border-[#FDA29B] shadow-2xl w-[95vw] max-w-md max-h-[90vh] overflow-y-auto p-4 space-y-3 text-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-[#B42318]">
                <AlertTriangle size={20} className="shrink-0" />
                <h3 className="text-base font-bold">
                  {resetMode === 'todo'
                    ? 'Confirmar reinicio total'
                    : 'Confirmar borrado de ventas'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setResetMode(null)}
                aria-label="Cerrar advertencia"
                className="p-1 rounded-lg hover:bg-slate-100 text-[#5B6770]"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-[#5B6770] leading-relaxed">
              {resetMode === 'todo'
                ? 'Esta acción eliminará todos los registros guardados en este navegador y restaurará los datos iniciales de MISELANEA Y PAPELERIA CANDYFE.'
                : 'Esta acción eliminará las ventas, abonos, gastos menores, cierres de caja y el carrito actual. Los productos, clientes y operadores se conservarán.'}
            </p>

            <div>
              <label htmlFor="reset-owner-pin" className="block text-xs font-bold text-[#0A2540] mb-1">
                1. PIN de seguridad de la Propietaria (4 dígitos) *
              </label>
              <input
                id="reset-owner-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                autoFocus
                value={ownerPin}
                onChange={(e) => {
                  setOwnerPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                  setModalError('');
                }}
                placeholder="••••"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 font-mono text-center text-lg font-bold tracking-[0.4em] focus:border-[#D92D20] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="reset-confirm-word" className="block text-xs font-bold text-[#0A2540] mb-1">
                2. Escribe <span className="font-mono text-[#B42318]">{requiredKeyword}</span> para confirmar *
              </label>
              <input
                id="reset-confirm-word"
                type="text"
                required
                value={confirmWord}
                onChange={(e) => {
                  setConfirmWord(e.target.value);
                  setModalError('');
                }}
                placeholder={requiredKeyword}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono font-bold uppercase focus:border-[#D92D20] focus:outline-none"
              />
            </div>

            {modalError && (
              <p role="alert" className="text-xs font-bold text-[#B42318] bg-[#FEF3F2] border border-[#FDA29B] rounded-xl px-3 py-2">
                {modalError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetMode(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#1B1F24]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-bold"
              >
                {resetMode === 'todo' ? 'Ejecutar reinicio' : 'Ejecutar borrado'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
