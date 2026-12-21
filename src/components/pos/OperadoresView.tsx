import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Edit3,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { RolOperador, UsuarioInterno } from '../../types/pos';
import { isValidPin4 } from '../../utils/posLogic';
import { compressAvatarSquare } from '../../utils/imageUtils';
import { deleteOperadorAvatar, saveOperadorAvatar } from '../../utils/indexedDb';
import { hashPin } from '../../utils/pinSecurity';

interface OperadoresViewProps {
  operadores: UsuarioInterno[];
  onSaveOperador: (operador: UsuarioInterno, customAvatar?: string | null) => void;
  onToggleOperadorEstado: (id: string) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
}

export function OperadoresView({
  operadores,
  onSaveOperador,
  onToggleOperadorEstado,
  onNotify,
}: OperadoresViewProps) {
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<UsuarioInterno | null>(null);
  const [nombre, setNombre] = useState('');
  const [rol, setRol] = useState<RolOperador>('Cajero/Ayudante');
  const [pin, setPin] = useState('');
  const [activo, setActivo] = useState(true);

  // Avatar state: undefined = unchanged, null = removed, string = new compressed data URL
  const [avatarPreview, setAvatarPreview] = useState<string | undefined>(undefined);
  const [avatarAction, setAvatarAction] = useState<'keep' | 'set' | 'remove'>('keep');
  const [isProcessingAvatar, setIsProcessingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openCreate = () => {
    setEditing(null);
    setNombre('');
    setRol('Cajero/Ayudante');
    setPin('');
    setActivo(true);
    setAvatarPreview(undefined);
    setAvatarAction('keep');
    setShowModal(true);
  };

  const openEdit = (op: UsuarioInterno) => {
    setEditing(op);
    setNombre(op.nombre);
    setRol(op.rol);
    setPin('');
    setActivo(op.activo);
    setAvatarPreview(op.avatar);
    setAvatarAction('keep');
    setShowModal(true);
  };

  const handleSelectAvatar = async (file?: File | null) => {
    if (!file) return;
    setIsProcessingAvatar(true);
    try {
      const compressed = await compressAvatarSquare(file, 256, 0.8);
      setAvatarPreview(compressed.dataUrl);
      setAvatarAction('set');
      onNotify('info', `Foto optimizada (256×256 px · ~${compressed.approxKb} KB).`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    } finally {
      setIsProcessingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = () => {
    setAvatarPreview(undefined);
    setAvatarAction('remove');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nombre.trim().length < 3) {
      onNotify('error', 'Ingresa el nombre completo (mínimo 3 caracteres).');
      return;
    }

    const pinTrim = pin.trim();
    const isCreating = !editing;
    if (isCreating && !isValidPin4(pinTrim)) {
      onNotify('error', 'El PIN debe tener exactamente 4 dígitos numéricos.');
      return;
    }
    if (!isCreating && pinTrim && !isValidPin4(pinTrim)) {
      onNotify('error', 'Si vas a cambiar el PIN, debe tener exactamente 4 dígitos.');
      return;
    }

    const activeOwnersCount = operadores.filter(
      (o) => o.rol === 'Propietaria' && o.activo && o.id !== editing?.id
    ).length;
    if (editing?.rol === 'Propietaria' && (!activo || rol !== 'Propietaria') && activeOwnersCount === 0) {
      onNotify('error', 'Debe existir al menos una Propietaria activa.');
      return;
    }

    const nextId = editing?.id || `usr-${Date.now()}`;
    const nextPinHash = pinTrim ? await hashPin(pinTrim) : editing?.pinHash || '';

    let customAvatarParam: string | null | undefined = undefined;
    let hasCustomAvatar = editing?.hasCustomAvatar;

    if (avatarAction === 'set' && avatarPreview) {
      try {
        await saveOperadorAvatar(nextId, avatarPreview);
        customAvatarParam = avatarPreview;
        hasCustomAvatar = true;
      } catch {
        onNotify('warning', 'No se pudo persistir la foto en IndexedDB.');
      }
    } else if (avatarAction === 'remove') {
      await deleteOperadorAvatar(nextId);
      customAvatarParam = null;
      hasCustomAvatar = false;
    }

    onSaveOperador(
      {
        id: nextId,
        nombre: nombre.trim(),
        rol,
        pinHash: nextPinHash,
        activo,
        avatar:
          avatarAction === 'remove'
            ? undefined
            : avatarAction === 'set'
              ? avatarPreview
              : editing?.avatar,
        hasCustomAvatar,
      },
      customAvatarParam
    );
    setShowModal(false);
  };

  const previewInitial = (nombre.trim()[0] || editing?.nombre.trim()[0] || 'U').toUpperCase();

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0A2540]">Operadores de caja</h2>
          <p className="text-sm text-[#5B6770]">
            Gestiona quién puede ingresar a la caja con PIN de 4 dígitos y foto de perfil. Cada venta y cierre guarda el operador activo.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shadow-sm"
        >
          <Plus size={16} />
          <span>Nuevo operador</span>
        </button>
      </div>

      <div className="rounded-xl border border-[#DCE6FA] bg-[#EAF1FF]/60 p-3 flex items-start gap-2.5 text-xs text-[#0A2540]">
        <ShieldCheck size={16} className="text-[#1E5EFF] shrink-0 mt-0.5" />
        <p>
          Los PINs se almacenan únicamente como <strong>hash SHA-256</strong> en el dispositivo (nunca en texto plano). Al editar un operador, deja el campo PIN vacío si deseas conservar su código actual.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#5B6770]">
              <tr>
                <th className="py-2 px-3">Nombre completo</th>
                <th className="py-2 px-3">Rol</th>
                <th className="py-2 px-3">PIN</th>
                <th className="py-2 px-3">Estado</th>
                <th className="py-2 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {operadores.map((op) => {
                const initial = (op.nombre.trim()[0] || 'C').toUpperCase();
                return (
                  <tr key={op.id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-full bg-[#EAF1FF] border border-[#DCE6FA] text-[#1E5EFF] font-extrabold text-xs flex items-center justify-center shrink-0 overflow-hidden">
                          {op.avatar ? (
                            <img src={op.avatar} alt={op.nombre} className="w-full h-full object-cover" />
                          ) : (
                            initial
                          )}
                        </div>
                        <span className="font-bold text-[#0A2540]">{op.nombre}</span>
                      </div>
                    </td>
                    <td className="py-2 px-3 font-medium text-[#1B1F24] whitespace-nowrap">{op.rol}</td>
                    <td className="py-2 px-3 font-mono text-xs text-[#5B6770]">
                      {op.pinHash ? '••••' : 'Sin configurar'}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      {op.activo ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] text-xs font-bold">
                          <CheckCircle2 size={12} />
                          Activo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-300 text-[#5B6770] text-xs font-bold">
                          Inactivo
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() => openEdit(op)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-xs font-bold"
                      >
                        <Edit3 size={13} />
                        <span>Editar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleOperadorEstado(op.id)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-bold ${
                          op.activo
                            ? 'border-slate-300 text-[#B42318] hover:bg-[#FEF3F2]'
                            : 'border-[#ABEFC6] text-[#027A48] hover:bg-[#ECFDF3]'
                        }`}
                      >
                        {op.activo ? <UserX size={13} /> : <UserCheck size={13} />}
                        <span>{op.activo ? 'Desactivar' : 'Activar'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Operator Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-md max-h-[90vh] overflow-y-auto p-4 space-y-3.5 text-sm"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0A2540]">
                {editing ? 'Editar operador' : 'Nuevo operador de caja'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Cerrar modal de operador"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-[#5B6770]"
              >
                <X size={18} />
              </button>
            </div>

            {/* Avatar editor */}
            <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F7F9FC] border border-slate-200">
              <div className="w-16 h-16 rounded-full bg-[#EAF1FF] border-2 border-[#DCE6FA] text-[#1E5EFF] font-extrabold text-xl flex items-center justify-center shrink-0 overflow-hidden">
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Vista previa" className="w-full h-full object-cover" />
                ) : (
                  previewInitial
                )}
              </div>
              <div className="flex-1 min-w-0 space-y-1.5">
                <p className="text-xs font-bold text-[#0A2540]">Foto de perfil (PNG, JPG o WEBP)</p>
                <p className="text-[11px] text-[#5B6770]">
                  Se recorta cuadrada y se comprime (256×256 px) en almacenamiento local.
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => handleSelectAvatar(e.target.files?.[0])}
                />
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={isProcessingAvatar}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-[11px] font-bold"
                  >
                    <Camera size={12} />
                    <span>{isProcessingAvatar ? 'Optimizando...' : 'Cambiar foto'}</span>
                  </button>
                  {avatarPreview && (
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-[#FEF3F2] hover:text-[#B42318] text-[11px] font-semibold text-[#5B6770]"
                    >
                      <Trash2 size={12} />
                      <span>Quitar / Usar iniciales</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="op-nombre" className="block text-xs font-bold text-[#1B1F24] mb-1">
                Nombre completo *
              </label>
              <input
                id="op-nombre"
                type="text"
                required
                autoFocus
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej: Mateo Ramírez"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 focus:border-[#1E5EFF] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="op-rol" className="block text-xs font-bold text-[#1B1F24] mb-1">
                  Rol
                </label>
                <select
                  id="op-rol"
                  value={rol}
                  onChange={(e) => setRol(e.target.value as RolOperador)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white focus:border-[#1E5EFF] focus:outline-none"
                >
                  <option value="Cajero/Ayudante">Cajero/Ayudante</option>
                  <option value="Propietaria">Propietaria</option>
                </select>
              </div>
              <div>
                <label htmlFor="op-pin" className="block text-xs font-bold text-[#1B1F24] mb-1">
                  {editing ? 'Nuevo PIN (opcional)' : 'PIN numérico (4 dígitos) *'}
                </label>
                <input
                  id="op-pin"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  required={!editing}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 font-mono text-center font-bold tracking-[0.25em] focus:border-[#1E5EFF] focus:outline-none"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-[#1B1F24] cursor-pointer">
              <input
                type="checkbox"
                checked={activo}
                onChange={(e) => setActivo(e.target.checked)}
                className="w-4 h-4 accent-[#1E5EFF]"
              />
              <span>Operador activo (puede ingresar a caja)</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#1B1F24]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-xs font-bold"
              >
                Guardar operador
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
