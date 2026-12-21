import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Camera,
  Check,
  Copy,
  Download,
  FolderOpen,
  History,
  KeyRound,
  Lock,
  Printer,
  RotateCcw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AuditEvent,
  BloqueoModo,
  ConfiguracionNegocio,
  FormatoRecibo,
  RedondeoCop,
  TamanoTexto,
  TemaVisual,
  UsuarioInterno,
} from '../../types/pos';
import { APP_VERSION } from '../../data/candyfeSeed';
import schemaSql from '../../../database/schema.sql?raw';
import { formatDateTimeCO } from '../../utils/formatters';
import { compressAvatarSquare } from '../../utils/imageUtils';
import { deleteOperadorAvatar, saveOperadorAvatar } from '../../utils/indexedDb';
import { hashPin, verifyPinAgainstHash } from '../../utils/pinSecurity';
import {
  buildAuditCsv,
  calculateLocalStorageUsage,
  CandyfeFullBackup,
  getDaysSinceBackup,
  isValidPin4,
  validateFullBackupJson,
} from '../../utils/posLogic';
import { PrintTicketPortal } from './PrintTicketPortal';

type ConfigTab = 'datos' | 'seguridad' | 'auditoria' | 'sql' | 'reinicio';

interface ConfigNegocioViewProps {
  config: ConfiguracionNegocio;
  currentUser: UsuarioInterno;
  operadores: UsuarioInterno[];
  auditoria?: AuditEvent[];
  initialTab?: ConfigTab;
  onSaveConfig: (next: ConfiguracionNegocio) => void;
  onUpdateUserAvatar: (userId: string, dataUrl: string | null) => void;
  onExportCsv: () => void;
  onExportFullJson: (includeMedia: boolean) => Promise<void> | void;
  onRestoreBackup: (backup: CandyfeFullBackup) => Promise<boolean> | boolean;
  onArchiveYear?: (year: number) => Promise<boolean> | boolean;
  onOpenAutoBackupFolder?: () => void;
  onResetData: (mode: 'ventas' | 'todo') => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
}

export function ConfigNegocioView({
  config,
  currentUser,
  operadores,
  auditoria = [],
  initialTab = 'datos',
  onSaveConfig,
  onUpdateUserAvatar,
  onExportCsv,
  onExportFullJson,
  onRestoreBackup,
  onArchiveYear,
  onOpenAutoBackupFolder,
  onResetData,
  onNotify,
}: ConfigNegocioViewProps) {
  const [tab, setTab] = useState<ConfigTab>(initialTab);
  const [form, setForm] = useState<ConfiguracionNegocio>(config);
  const [copied, setCopied] = useState(false);

  // Auditoría filtro
  const [auditCat, setAuditCat] = useState('Todas');

  // Full JSON backup / restore controls (fotos desactivadas por defecto)
  const [includeMediaInBackup, setIncludeMediaInBackup] = useState(false);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [restorePreview, setRestorePreview] = useState<CandyfeFullBackup | null>(null);
  const [restorePin, setRestorePin] = useState('');
  const [restoreError, setRestoreError] = useState('');
  const [isRestoring, setIsRestoring] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  // Archivar año cerrado
  const currentYear = new Date().getFullYear();
  const [archiveYearStr, setArchiveYearStr] = useState(String(currentYear - 1));
  const [archiveModalOpen, setArchiveModalOpen] = useState(false);
  const [archivePin, setArchivePin] = useState('');
  const [archiveWord, setArchiveWord] = useState('');
  const [archiveError, setArchiveError] = useState('');

  // Tirilla de calibración POS-58
  const [showCalibTicket, setShowCalibTicket] = useState(false);

  const daysSinceBackup = getDaysSinceBackup(config.ultimoRespaldoJsonEn);
  const backupWarning = daysSinceBackup === null || daysSinceBackup > 7;
  const storageUsage = useMemo(() => calculateLocalStorageUsage(), [tab]);

  // Menu PIN change form
  const [currentMenuPin, setCurrentMenuPin] = useState('');
  const [newMenuPin, setNewMenuPin] = useState('');
  const [confirmMenuPin, setConfirmMenuPin] = useState('');
  const [pinError, setPinError] = useState('');

  // Quick avatar upload
  const [avatarLoading, setAvatarLoading] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  // Danger zone confirmation modal state
  const [resetMode, setResetMode] = useState<'ventas' | 'todo' | null>(null);
  const [ownerPin, setOwnerPin] = useState('');
  const [confirmWord, setConfirmWord] = useState('');
  const [modalError, setModalError] = useState('');

  const ownerHashes = operadores
    .filter((o) => o.rol === 'Propietaria' && o.activo && o.pinHash)
    .map((o) => o.pinHash as string);

  const requiredKeyword = resetMode === 'todo' ? 'REINICIAR' : 'BORRAR';

  const verifyOwnerPin = async (pin: string): Promise<boolean> => {
    const candidateHashes = config.pinMenuHash
      ? [config.pinMenuHash, ...ownerHashes]
      : ownerHashes;
    for (const h of candidateHashes) {
      if (await verifyPinAgainstHash(pin, h)) return true;
    }
    return false;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig({
      ...form,
      responsabilidadCodigo: '49',
      responsabilidadTexto: 'Código 49 - No responsable de IVA',
    });
  };

  const handleChangeMenuPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');

    if (config.pinMenuHash) {
      const okCurrent = await verifyPinAgainstHash(currentMenuPin, config.pinMenuHash);
      if (!okCurrent) {
        setPinError('El PIN actual no coincide.');
        return;
      }
    }

    if (!isValidPin4(newMenuPin)) {
      setPinError('El nuevo PIN debe tener exactamente 4 dígitos numéricos.');
      return;
    }

    if (newMenuPin !== confirmMenuPin) {
      setPinError('La confirmación del nuevo PIN no coincide.');
      return;
    }

    const nextHash = await hashPin(newMenuPin);
    onSaveConfig({
      ...config,
      pinMenuHash: nextHash,
    });
    setCurrentMenuPin('');
    setNewMenuPin('');
    setConfirmMenuPin('');
    onNotify('success', 'PIN del menú administrativo actualizado.');
  };

  const handleQuickAvatar = async (file?: File | null) => {
    if (!file) return;
    setAvatarLoading(true);
    try {
      const compressed = await compressAvatarSquare(file, 256, 0.8);
      await saveOperadorAvatar(currentUser.id, compressed.dataUrl);
      onUpdateUserAvatar(currentUser.id, compressed.dataUrl);
      onNotify('success', `Foto de perfil actualizada (~${compressed.approxKb} KB).`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'No se pudo actualizar la foto.');
    } finally {
      setAvatarLoading(false);
      if (avatarInputRef.current) avatarInputRef.current.value = '';
    }
  };

  const handleRemoveMyAvatar = async () => {
    await deleteOperadorAvatar(currentUser.id);
    onUpdateUserAvatar(currentUser.id, null);
    onNotify('info', 'Se quitó la foto personalizada y se muestran iniciales.');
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

  const handleDownloadAuditCsv = () => {
    const csv = buildAuditCsv(filteredAudit);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `candyfe-auditoria-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('success', 'Bitácora de auditoría exportada a CSV.');
  };

  const openResetModal = (mode: 'ventas' | 'todo') => {
    setResetMode(mode);
    setOwnerPin('');
    setConfirmWord('');
    setModalError('');
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetMode) return;
    if (!(await verifyOwnerPin(ownerPin))) {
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

  const handleConfirmArchive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onArchiveYear) return;
    const yr = Math.floor(Number(archiveYearStr));
    if (!Number.isFinite(yr) || yr >= currentYear || yr < 2020) {
      setArchiveError(`Solo se pueden archivar años anteriores a ${currentYear}.`);
      return;
    }
    if (!(await verifyOwnerPin(archivePin))) {
      setArchiveError('PIN de Propietaria / Administrador incorrecto.');
      return;
    }
    if (archiveWord.trim().toUpperCase() !== 'ARCHIVAR') {
      setArchiveError('Debes escribir exactamente la palabra ARCHIVAR.');
      return;
    }
    const ok = await onArchiveYear(yr);
    if (ok) {
      setArchiveModalOpen(false);
      setArchivePin('');
      setArchiveWord('');
      setArchiveError('');
    }
  };

  const handleExportFullBackupClick = async () => {
    setIsExportingBackup(true);
    try {
      await onExportFullJson(includeMediaInBackup);
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleSelectRestoreFile = async (file?: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const result = validateFullBackupJson(text);
      if (result.ok === false) {
        onNotify('error', result.error);
        return;
      }
      setRestorePreview(result.backup);
      setRestorePin('');
      setRestoreError('');
    } catch {
      onNotify('error', 'No se pudo leer el archivo seleccionado.');
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  const handleConfirmRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restorePreview) return;
    if (!(await verifyOwnerPin(restorePin))) {
      setRestoreError('PIN de seguridad de la Propietaria / Administrador incorrecto.');
      setRestorePin('');
      return;
    }
    setIsRestoring(true);
    try {
      const ok = await onRestoreBackup(restorePreview);
      if (ok) {
        setRestorePreview(null);
        setRestorePin('');
        setRestoreError('');
      }
    } finally {
      setIsRestoring(false);
    }
  };

  const filteredAudit = useMemo(() => {
    if (auditCat === 'Todas') return auditoria;
    return auditoria.filter((e) => e.categoria === auditCat);
  }, [auditoria, auditCat]);

  const userInitial = (currentUser.nombre.trim()[0] || 'C').toUpperCase();

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div>
        <h2 className="text-xl font-bold text-[#0A2540]">Configuración del negocio</h2>
        <p className="text-sm text-[#5B6770]">
          Datos legales, preferencias visuales y de caja, seguridad con PIN, auditoría, calibración térmica y respaldos.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setTab('datos')}
          className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'datos' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#5B6770]'
          }`}
        >
          Datos y preferencias
        </button>
        <button
          type="button"
          onClick={() => setTab('seguridad')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'seguridad' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#5B6770]'
          }`}
        >
          <KeyRound size={13} />
          <span>Seguridad y Perfil</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('auditoria')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'auditoria' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#5B6770]'
          }`}
        >
          <History size={13} />
          <span>Auditoría ({auditoria.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('sql')}
          className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'sql' ? 'bg-white text-[#0A2540] shadow-xs' : 'text-[#5B6770]'
          }`}
        >
          SQL
        </button>
        <button
          type="button"
          onClick={() => setTab('reinicio')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold transition-colors ${
            tab === 'reinicio'
              ? 'bg-[#FEF3F2] text-[#B42318] shadow-xs'
              : 'text-[#B42318]/80 hover:text-[#B42318]'
          }`}
        >
          <Lock size={13} />
          <span>Respaldos y mantenimiento</span>
        </button>
      </div>

      {tab === 'datos' && (
        <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-slate-200 p-4 space-y-4 text-sm shadow-xs">
          <div className="rounded-xl border border-[#DCE6FA] bg-[#EAF1FF]/60 p-3.5 flex items-start gap-2.5 text-xs text-[#0A2540]">
            <ShieldCheck size={18} className="text-[#1E5EFF] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Régimen fijo: Código 49 - No responsable de IVA</p>
              <p className="text-slate-700 mt-0.5">
                El sistema está bloqueado para control interno: sin IVA en ventas, sin XML UBL 2.1, sin CUFE/CUDE y sin conexión DIAN.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Próximo número de ticket</label>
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
                className="w-full h-10 px-3 rounded-lg border border-slate-300 tabular-nums"
              />
            </div>

            {/* Preferencias operativas v2.0 */}
            <div className="md:col-span-2 pt-2 border-t border-slate-200">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-2.5">
                Preferencias de operación y apariencia
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Formato de recibo por defecto</label>
                  <select
                    value={form.formatoReciboDefecto || '58mm'}
                    onChange={(e) =>
                      setForm({ ...form, formatoReciboDefecto: e.target.value as FormatoRecibo })
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="58mm">Térmico 58 mm (POS-58)</option>
                    <option value="80mm">Térmico 80 mm</option>
                    <option value="carta">Tamaño Carta</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Redondeo opcional en caja</label>
                  <select
                    value={form.redondeoCop ?? 0}
                    onChange={(e) =>
                      setForm({ ...form, redondeoCop: Number(e.target.value) as RedondeoCop })
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value={0}>Sin redondeo</option>
                    <option value={50}>Al múltiplo de $ 50</option>
                    <option value={100}>Al múltiplo de $ 100</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Alerta stock dormido</label>
                  <select
                    value={form.diasStockDormido || 60}
                    onChange={(e) =>
                      setForm({ ...form, diasStockDormido: Number(e.target.value) === 90 ? 90 : 60 })
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value={60}>60 días sin venta</option>
                    <option value={90}>90 días sin venta</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tope descuento sin PIN (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.topeDescuentoPct ?? 5}
                    onChange={(e) =>
                      setForm({ ...form, topeDescuentoPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tope descuento sin PIN ($)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.topeDescuentoCop ?? 1000}
                    onChange={(e) =>
                      setForm({ ...form, topeDescuentoCop: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tema visual (no afecta impresión)</label>
                  <select
                    value={form.tema || 'claro'}
                    onChange={(e) => setForm({ ...form, tema: e.target.value as TemaVisual })}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="claro">Claro (estándar)</option>
                    <option value="oscuro">Oscuro (pantalla)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tamaño de texto</label>
                  <select
                    value={form.tamanoTexto || 'normal'}
                    onChange={(e) => setForm({ ...form, tamanoTexto: e.target.value as TamanoTexto })}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="normal">Normal (100%)</option>
                    <option value="grande">Grande (112%)</option>
                  </select>
                </div>
                <div className="sm:col-span-2 flex flex-wrap items-center gap-3 p-2.5 rounded-lg border border-slate-200 bg-[#F7F9FC]">
                  <label className="flex items-center gap-2 font-semibold text-[#0A2540] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(form.habilitarCronometro)}
                      onChange={(e) => setForm({ ...form, habilitarCronometro: e.target.checked })}
                      className="w-4 h-4 accent-[#1E5EFF]"
                    />
                    <span>Cronómetro PC / Internet en Caja</span>
                  </label>
                  {form.habilitarCronometro && (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={100}
                        value={form.tarifaCronometroHora ?? 2000}
                        onChange={(e) =>
                          setForm({ ...form, tarifaCronometroHora: Math.max(0, Number(e.target.value) || 0) })
                        }
                        placeholder="Tarifa/hora"
                        className="w-24 h-8 px-2 rounded border border-slate-300 bg-white tabular-nums"
                      />
                      <span className="text-[11px] text-slate-500">$/hora · mín</span>
                      <input
                        type="number"
                        min={0}
                        value={form.tarifaCronometroMinimo ?? 500}
                        onChange={(e) =>
                          setForm({ ...form, tarifaCronometroMinimo: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-20 h-8 px-2 rounded border border-slate-300 bg-white tabular-nums"
                      />
                    </div>
                  )}
                </div>
              </div>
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

      {tab === 'seguridad' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Avatar quick edit */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs">
            <h3 className="text-sm font-bold text-[#0A2540]">Foto de perfil del usuario activo</h3>
            <div className="flex items-center gap-4">
              <div className="w-20 h-20 rounded-full bg-[#EAF1FF] border-2 border-[#DCE6FA] text-[#1E5EFF] font-extrabold text-2xl flex items-center justify-center shrink-0 overflow-hidden">
                {currentUser.avatar ? (
                  <img
                    src={currentUser.avatar}
                    alt={currentUser.nombre}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  userInitial
                )}
              </div>
              <div className="space-y-1.5 min-w-0">
                <p className="text-sm font-bold text-[#0A2540] truncate">{currentUser.nombre}</p>
                <p className="text-xs text-[#5B6770]">{currentUser.rol}</p>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => handleQuickAvatar(e.target.files?.[0])}
                />
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={avatarLoading}
                    onClick={() => avatarInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-xs font-bold"
                  >
                    <Camera size={13} />
                    <span>{avatarLoading ? 'Optimizando...' : 'Cambiar foto'}</span>
                  </button>
                  {currentUser.avatar && (
                    <button
                      type="button"
                      onClick={handleRemoveMyAvatar}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-[#FEF3F2] hover:text-[#B42318] text-xs font-semibold text-[#5B6770]"
                    >
                      <Trash2 size={13} />
                      <span>Quitar / Usar iniciales</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Menu lock behavior + inactivity minutes */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs text-sm">
            <h3 className="text-sm font-bold text-[#0A2540]">Bloqueo del menú administrativo</h3>
            <div>
              <label htmlFor="bloqueo-modo" className="block text-xs font-semibold text-slate-700 mb-1">
                Comportamiento al desbloquear
              </label>
              <select
                id="bloqueo-modo"
                value={config.bloqueoModo || 'sesion'}
                onChange={(e) =>
                  onSaveConfig({
                    ...config,
                    bloqueoModo: e.target.value as BloqueoModo,
                  })
                }
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
              >
                <option value="sesion">Mantener desbloqueado durante la sesión</option>
                <option value="por_modulo">Pedir PIN cada vez que se cambia de módulo protegido</option>
              </select>
            </div>

            <div>
              <label htmlFor="inactividad-min" className="block text-xs font-semibold text-slate-700 mb-1">
                Tiempo de auto-bloqueo por inactividad
              </label>
              <select
                id="inactividad-min"
                value={config.inactividadMinutos ?? 10}
                onChange={(e) =>
                  onSaveConfig({
                    ...config,
                    inactividadMinutos: Number(e.target.value),
                  })
                }
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold"
              >
                <option value={0}>Desactivado (no bloquear automáticamente)</option>
                <option value={5}>5 minutos</option>
                <option value={10}>10 minutos</option>
                <option value={15}>15 minutos</option>
                <option value={30}>30 minutos</option>
              </select>
            </div>

            <label className="flex items-start gap-2.5 text-xs font-semibold text-[#0A2540] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={Boolean(config.protegerPedidos)}
                onChange={(e) =>
                  onSaveConfig({
                    ...config,
                    protegerPedidos: e.target.checked,
                  })
                }
                className="mt-0.5 w-4 h-4 accent-[#1E5EFF]"
              />
              <span>También pedir PIN para abrir el módulo <strong>Pedidos</strong></span>
            </label>
          </div>

          {/* Change Menu PIN */}
          <form
            onSubmit={handleChangeMenuPin}
            className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-xs text-sm"
          >
            <div className="flex items-center gap-2">
              <Lock size={16} className="text-[#1E5EFF]" />
              <h3 className="text-sm font-bold text-[#0A2540]">
                {config.pinMenuHash ? 'Cambiar PIN del menú administrativo' : 'Crear PIN del menú administrativo'}
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {config.pinMenuHash && (
                <div>
                  <label htmlFor="pin-menu-actual" className="block text-xs font-semibold text-slate-700 mb-1">
                    PIN actual
                  </label>
                  <input
                    id="pin-menu-actual"
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={4}
                    required
                    value={currentMenuPin}
                    onChange={(e) => {
                      setCurrentMenuPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setPinError('');
                    }}
                    placeholder="••••"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono text-center font-bold tracking-[0.35em]"
                  />
                </div>
              )}
              <div>
                <label htmlFor="pin-menu-nuevo" className="block text-xs font-semibold text-slate-700 mb-1">
                  Nuevo PIN (4 dígitos)
                </label>
                <input
                  id="pin-menu-nuevo"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  required
                  value={newMenuPin}
                  onChange={(e) => {
                    setNewMenuPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setPinError('');
                  }}
                  placeholder="••••"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono text-center font-bold tracking-[0.35em]"
                />
              </div>
              <div>
                <label htmlFor="pin-menu-confirm" className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirmar nuevo PIN
                </label>
                <input
                  id="pin-menu-confirm"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  required
                  value={confirmMenuPin}
                  onChange={(e) => {
                    setConfirmMenuPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                    setPinError('');
                  }}
                  placeholder="••••"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono text-center font-bold tracking-[0.35em]"
                />
              </div>
            </div>
            {pinError && <p role="alert" className="text-xs font-bold text-[#B42318]">{pinError}</p>}
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-xs font-bold"
              >
                {config.pinMenuHash ? 'Actualizar PIN del menú' : 'Guardar PIN del menú'}
              </button>
            </div>
          </form>
        </div>
      )}

      {tab === 'auditoria' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['Todas', 'venta', 'caja', 'inventario', 'clientes', 'config', 'seguridad'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setAuditCat(cat)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize ${
                      auditCat === cat
                        ? 'bg-[#EAF1FF] text-[#1E5EFF]'
                        : 'bg-slate-100 text-slate-600 hover:text-[#0A2540]'
                    }`}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>
            <button
              type="button"
              onClick={handleDownloadAuditCsv}
              className="px-3 py-1.5 rounded-lg bg-[#0A2540] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Download size={13} />
              <span>Exportar CSV</span>
            </button>
          </div>
          <div className="overflow-x-auto max-h-[60vh] overflow-y-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
                <tr>
                  <th className="py-2 px-3">Fecha</th>
                  <th className="py-2 px-3">Cat.</th>
                  <th className="py-2 px-3">Acción</th>
                  <th className="py-2 px-3">Usuario</th>
                  <th className="py-2 px-3">Detalle</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredAudit.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      Sin eventos de auditoría registrados aún.
                    </td>
                  </tr>
                ) : (
                  filteredAudit.map((ev) => (
                    <tr key={ev.id}>
                      <td className="py-2 px-3 whitespace-nowrap tabular-nums text-slate-500">
                        {formatDateTimeCO(ev.fecha)}
                      </td>
                      <td className="py-2 px-3 uppercase font-bold text-[10px] text-[#1E5EFF]">
                        {ev.categoria}
                      </td>
                      <td className="py-2 px-3 font-semibold text-[#0A2540] whitespace-nowrap">
                        {ev.accion}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-700">{ev.usuario}</td>
                      <td className="py-2 px-3 text-slate-600 break-words max-w-md">{ev.detalle}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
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
          {/* Medidor de uso de localStorage */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 shadow-xs">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#0A2540]">Uso estimado de almacenamiento local (localStorage)</span>
              <span className={`font-mono font-bold tabular-nums ${storageUsage.warning ? 'text-[#B42318]' : 'text-[#027A48]'}`}>
                {Math.round(storageUsage.usedBytes / 1024)} KB / {Math.round(storageUsage.limitBytes / 1024)} KB ({storageUsage.percent}%)
              </span>
            </div>
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${storageUsage.warning ? 'bg-[#D92D20]' : 'bg-[#1E5EFF]'}`}
                style={{ width: `${Math.max(2, storageUsage.percent)}%` }}
              />
            </div>
            {storageUsage.warning && (
              <p className="text-xs font-semibold text-[#B42318]">
                Atención: uso superior al 75%. Conviene descargar un respaldo y archivar años anteriores cerrados.
              </p>
            )}
          </div>

          {/* Backup & Restore */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3.5 shadow-xs">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EAF1FF] text-[#1E5EFF] flex items-center justify-center shrink-0">
                  <Download size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0A2540]">
                    Respaldo y restauración completa (.json), calibración POS-58 y archivo anual
                  </h3>
                  <p className="text-xs text-[#5B6770] mt-0.5">
                    Compatible con respaldos v1.2 Bloque A y v2.0. Las fotos solo se incluyen si marcas la casilla.
                  </p>
                </div>
              </div>

              <span
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border whitespace-nowrap ${
                  backupWarning
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-[#ECFDF3] border-[#ABEFC6] text-[#027A48]'
                }`}
              >
                {config.ultimoRespaldoJsonEn
                  ? `Último respaldo: ${formatDateTimeCO(config.ultimoRespaldoJsonEn)}${daysSinceBackup && daysSinceBackup > 7 ? ` (${daysSinceBackup} días)` : ''}`
                  : 'Sin respaldo completo registrado'}
              </span>
            </div>

            {config.ultimoRespaldoAutoEn && (
              <div className="rounded-lg bg-[#ECFDF3] border border-[#ABEFC6] px-3 py-2 text-xs text-[#027A48] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Último respaldo automático al cerrar caja:{' '}
                  <strong>{formatDateTimeCO(config.ultimoRespaldoAutoEn)}</strong>
                  {config.ultimoRespaldoAutoRuta ? ` (${config.ultimoRespaldoAutoRuta})` : ''}
                </span>
                {onOpenAutoBackupFolder && (
                  <button
                    type="button"
                    onClick={onOpenAutoBackupFolder}
                    className="inline-flex items-center gap-1 font-bold underline"
                  >
                    <FolderOpen size={13} />
                    <span>Abrir carpeta</span>
                  </button>
                )}
              </div>
            )}

            <label className="flex items-start gap-2.5 text-xs text-[#0A2540] cursor-pointer rounded-lg border border-slate-200 bg-[#F7F9FC] p-3">
              <input
                type="checkbox"
                checked={includeMediaInBackup}
                onChange={(e) => setIncludeMediaInBackup(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#1E5EFF]"
              />
              <span>
                <strong>Incluir fotos y avatares (IndexedDB)</strong>
                <span className="block text-[11px] text-[#5B6770] mt-0.5">
                  Desactivado por defecto para que el archivo sea liviano. Al restaurar sin fotos se conservan las imágenes ya guardadas en este computador.
                </span>
              </span>
            </label>

            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => handleSelectRestoreFile(e.target.files?.[0])}
            />

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={isExportingBackup}
                onClick={handleExportFullBackupClick}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:opacity-60 text-white text-xs font-bold"
              >
                <Download size={14} />
                <span>{isExportingBackup ? 'Generando...' : 'Exportar respaldo (.json)'}</span>
              </button>
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0A2540] text-xs font-bold"
              >
                <Upload size={14} />
                <span>Restaurar (.json)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onExportCsv();
                  onNotify('success', 'Respaldo CSV descargado.');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#DCE6FA] bg-[#EAF1FF] text-[#1E5EFF] text-xs font-bold"
              >
                <Download size={14} />
                <span>CSV / Excel</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCalibTicket(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0A2540] text-xs font-bold"
              >
                <Printer size={14} />
                <span>Calibración POS-58</span>
              </button>
              {onOpenAutoBackupFolder && !config.ultimoRespaldoAutoEn && (
                <button
                  type="button"
                  onClick={onOpenAutoBackupFolder}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0A2540] text-xs font-bold"
                >
                  <FolderOpen size={14} />
                  <span>Abrir carpeta respaldos</span>
                </button>
              )}
            </div>

            {onArchiveYear && (
              <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-bold text-[#0A2540]">Exportar y archivar año cerrado</p>
                  <p className="text-[#5B6770]">
                    Solo permite años anteriores a {currentYear}. Descarga copia verificada antes de limpiar.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={2020}
                    max={currentYear - 1}
                    value={archiveYearStr}
                    onChange={(e) => setArchiveYearStr(e.target.value)}
                    className="w-24 h-9 px-2.5 rounded-lg border border-slate-300 font-mono font-bold text-center"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setArchivePin('');
                      setArchiveWord('');
                      setArchiveError('');
                      setArchiveModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold"
                  >
                    <Archive size={13} />
                    <span>Archivar año</span>
                  </button>
                </div>
              </div>
            )}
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
                  Cualquier borrado exige ingresar el PIN de 4 dígitos y escribir una palabra clave.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-[#0A2540]">Borrar solo ventas, historial y cierres</h4>
                  <p className="text-xs text-[#5B6770] mt-1">
                    Conserva inventario, clientes, proveedores y operadores.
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
                  <h4 className="text-sm font-bold text-[#B42318]">Reiniciar todo al estado inicial</h4>
                  <p className="text-xs text-[#5B6770] mt-1">
                    Restaura todos los datos de fábrica del sistema.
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

      {/* Modal: Tirilla de calibración POS-58 (~3 cm) */}
      {showCalibTicket && (
        <PrintTicketPortal
          title="Tirilla de calibración POS-58"
          formato="58mm"
          availableFormats={['58mm']}
          onClose={() => setShowCalibTicket(false)}
          tip="Verifica en papel que las marcas 48 mm y 50 mm no se recorten."
        >
          <div className="print-calib-58mm space-y-1.5 text-center text-[9.5px] py-1">
            <p className="font-bold">CALIBRACIÓN POS-58</p>
            <div className="box-border border-x-2 border-black py-0.5 mx-auto" style={{ width: '48mm' }}>
              |←── 48 mm útil ──→|
            </div>
            <div className="box-border border-x-2 border-dashed border-black py-0.5 mx-auto" style={{ width: '50mm' }}>
              |←── 50 mm máx ──→|
            </div>
            <p className="text-[8.5px]">Fin de prueba (~3 cm)</p>
          </div>
        </PrintTicketPortal>
      )}

      {/* Modal: Archivar año cerrado */}
      {archiveModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleConfirmArchive} className="bg-white rounded-2xl border border-amber-300 shadow-2xl w-[95vw] max-w-md p-4 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0A2540]">Archivar año cerrado {archiveYearStr}</h3>
              <button type="button" onClick={() => setArchiveModalOpen(false)} className="p-1 text-slate-500">
                <X size={18} />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Se descargará un archivo JSON con las ventas, gastos, abonos, cierres, retiros y aportes del año <strong>{archiveYearStr}</strong>, y luego se liberará ese espacio local.
            </p>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              value={archivePin}
              onChange={(e) => setArchivePin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="PIN Propietaria (4 dígitos)"
              className="w-full h-10 px-3 rounded-xl border border-slate-300 text-center font-mono font-bold tracking-[0.35em]"
            />
            <input
              type="text"
              required
              value={archiveWord}
              onChange={(e) => setArchiveWord(e.target.value)}
              placeholder="Escribe ARCHIVAR"
              className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono font-bold uppercase"
            />
            {archiveError && <p className="text-xs font-bold text-[#B42318]">{archiveError}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setArchiveModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold">
                Descargar y archivar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation Modal Reset */}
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
                  {resetMode === 'todo' ? 'Confirmar reinicio total' : 'Confirmar borrado de ventas'}
                </h3>
              </div>
              <button type="button" onClick={() => setResetMode(null)} className="p-1 rounded-lg hover:bg-slate-100 text-[#5B6770]">
                <X size={18} />
              </button>
            </div>
            <div>
              <label htmlFor="reset-owner-pin" className="block text-xs font-bold text-[#0A2540] mb-1">
                1. PIN de seguridad de la Propietaria (4 dígitos) *
              </label>
              <input
                id="reset-owner-pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                required
                autoFocus
                value={ownerPin}
                onChange={(e) => {
                  setOwnerPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                  setModalError('');
                }}
                placeholder="••••"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 font-mono text-center text-lg font-bold tracking-[0.4em]"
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
                className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono font-bold uppercase"
              />
            </div>
            {modalError && (
              <p role="alert" className="text-xs font-bold text-[#B42318] bg-[#FEF3F2] border border-[#FDA29B] rounded-xl px-3 py-2">
                {modalError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setResetMode(null)} className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#1B1F24]">
                Cancelar
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#D92D20] hover:bg-[#B42318] text-white text-xs font-bold">
                {resetMode === 'todo' ? 'Ejecutar reinicio' : 'Ejecutar borrado'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Restaurar respaldo completo (.json) */}
      {restorePreview && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmRestore}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-[95vw] max-w-md max-h-[90vh] overflow-y-auto p-4 space-y-3 text-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-[#0A2540]">
                <Upload size={18} className="text-[#1E5EFF] shrink-0" />
                <h3 className="text-base font-bold">Restaurar respaldo completo</h3>
              </div>
              <button type="button" onClick={() => setRestorePreview(null)} className="p-1 rounded-lg hover:bg-slate-100 text-[#5B6770]">
                <X size={18} />
              </button>
            </div>
            <div className="rounded-xl bg-[#F7F9FC] border border-slate-200 p-3 space-y-1.5 text-xs">
              <p className="font-bold text-[#0A2540]">{restorePreview.config.nombreComercial}</p>
              <p className="text-[#5B6770]">
                Generado el: <strong>{formatDateTimeCO(restorePreview.generadoEn)}</strong> · Versión:{' '}
                <strong>v{restorePreview.appVersion}</strong>
              </p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1.5 border-t border-slate-200 tabular-nums">
                <span>Ventas: <strong>{restorePreview.ventas.length}</strong></span>
                <span>Artículos: <strong>{restorePreview.productos.length}</strong></span>
                <span>Clientes: <strong>{restorePreview.clientes.length}</strong></span>
                <span>Proveedores: <strong>{restorePreview.proveedores.length}</strong></span>
                <span>Gastos: <strong>{restorePreview.gastos.length}</strong></span>
                <span>Abonos: <strong>{restorePreview.abonos.length}</strong></span>
                <span>Cierres: <strong>{restorePreview.cierres.length}</strong></span>
                <span>Pedidos: <strong>{restorePreview.pedidos.length}</strong></span>
              </div>
              <p className="pt-1.5 border-t border-slate-200 text-[11px] text-[#5B6770]">
                {restorePreview.incluyeFotos
                  ? 'Este respaldo INCLUYE fotos y avatares de IndexedDB; se restaurarán también.'
                  : 'Este respaldo NO incluye fotos; las imágenes ya guardadas en este computador se conservarán.'}
              </p>
            </div>
            <div>
              <label htmlFor="restore-owner-pin" className="block text-xs font-bold text-[#0A2540] mb-1">
                PIN de Propietaria / Administrador (4 dígitos) *
              </label>
              <input
                id="restore-owner-pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                required
                autoFocus
                value={restorePin}
                onChange={(e) => {
                  setRestorePin(e.target.value.replace(/\D/g, '').slice(0, 4));
                  setRestoreError('');
                }}
                placeholder="••••"
                className="w-full h-11 px-3 rounded-xl border border-slate-300 font-mono text-center text-lg font-bold tracking-[0.4em]"
              />
            </div>
            {restoreError && (
              <p role="alert" className="text-xs font-bold text-[#B42318] bg-[#FEF3F2] border border-[#FDA29B] rounded-xl px-3 py-2">
                {restoreError}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setRestorePreview(null)} className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#1B1F24]">
                Cancelar
              </button>
              <button type="submit" disabled={isRestoring} className="px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:opacity-60 text-white text-xs font-bold">
                {isRestoring ? 'Restaurando...' : 'Confirmar restauración'}
              </button>
            </div>
          </form>
        </div>
      )}

      <footer className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px] text-[#5B6770]">
        <span>MISELANEA Y PAPELERIA CANDYFE · Control interno (Código 49)</span>
        <span className="font-mono font-semibold" data-testid="app-version">
          v{APP_VERSION}
        </span>
      </footer>
    </div>
  );
}
