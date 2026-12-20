import React, { useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Lock,
  Plus,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { RolOperador, UsuarioInterno } from '../../types/pos';
import { isValidPin4 } from '../../utils/posLogic';

interface OperadoresViewProps {
  currentUser: UsuarioInterno;
  operadores: UsuarioInterno[];
  onSaveOperador: (operador: UsuarioInterno) => void;
  onToggleOperadorEstado: (id: string) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
}

export function OperadoresView({
  currentUser,
  operadores,
  onSaveOperador,
  onToggleOperadorEstado,
  onNotify,
}: OperadoresViewProps) {
  const [unlockedByOwnerPin, setUnlockedByOwnerPin] = useState(
    currentUser.rol === 'Propietaria'
  );
  const [unlockPin, setUnlockPin] = useState('');
  const [unlockError, setUnlockError] = useState('');

  // Modal create / edit
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<UsuarioInterno | null>(null);
  const [nombre, setNombre] = useState('');
  const [rol, setRol] = useState<RolOperador>('Cajero/Ayudante');
  const [pin, setPin] = useState('');
  const [activo, setActivo] = useState(true);

  const ownerPins = operadores
    .filter((o) => o.rol === 'Propietaria' && o.activo)
    .map((o) => o.pin);

  const hasAccess = currentUser.rol === 'Propietaria' || unlockedByOwnerPin;

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (ownerPins.includes(unlockPin.trim())) {
      setUnlockedByOwnerPin(true);
      setUnlockPin('');
      setUnlockError('');
      onNotify('success', 'Acceso concedido con PIN de Propietaria.');
    } else {
      setUnlockError('PIN de Propietaria incorrecto.');
      setUnlockPin('');
    }
  };

  const openCreate = () => {
    setEditing(null);
    setNombre('');
    setRol('Cajero/Ayudante');
    setPin('');
    setActivo(true);
    setShowModal(true);
  };

  const openEdit = (op: UsuarioInterno) => {
    setEditing(op);
    setNombre(op.nombre);
    setRol(op.rol);
    setPin(op.pin);
    setActivo(op.activo);
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (nombre.trim().length < 3) {
      onNotify('error', 'Ingresa el nombre completo (mínimo 3 caracteres).');
      return;
    }
    if (!isValidPin4(pin)) {
      onNotify('error', 'El PIN debe tener exactamente 4 dígitos numéricos.');
      return;
    }

    const activeOwnersCount = operadores.filter(
      (o) => o.rol === 'Propietaria' && o.activo && o.id !== editing?.id
    ).length;
    if (editing?.rol === 'Propietaria' && (!activo || rol !== 'Propietaria') && activeOwnersCount === 0) {
      onNotify('error', 'Debe existir al menos una Propietaria activa.');
      return;
    }

    onSaveOperador({
      id: editing?.id || `usr-${Date.now()}`,
      nombre: nombre.trim(),
      rol,
      pin: pin.trim(),
      activo,
      avatar: editing?.avatar,
    });
    setShowModal(false);
  };

  if (!hasAccess) {
    return (
      <div className="p-4 lg:p-6 max-w-md mx-auto mt-10">
        <form
          onSubmit={handleUnlock}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4 text-center"
        >
          <div className="w-12 h-12 rounded-xl bg-[#EAF1FF] text-[#1E5EFF] flex items-center justify-center mx-auto">
            <Lock size={22} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#0A2540]">Sección protegida</h2>
            <p className="text-xs text-[#5B6770] mt-1">
              Ingresa el PIN de 4 dígitos de la Propietaria (Candelaria Pérez García) para gestionar operadores de caja.
            </p>
          </div>
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            autoFocus
            value={unlockPin}
            onChange={(e) => {
              setUnlockPin(e.target.value.replace(/\D/g, '').slice(0, 4));
              setUnlockError('');
            }}
            placeholder="PIN (4 dígitos)"
            className="w-full h-11 px-4 rounded-xl border border-slate-300 text-center font-mono text-lg font-bold tracking-[0.4em] focus:border-[#1E5EFF] focus:outline-none"
          />
          {unlockError && (
            <p role="alert" className="text-xs font-bold text-[#B42318]">
              {unlockError}
            </p>
          )}
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-sm font-bold"
          >
            Desbloquear con PIN
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#0A2540]">Operadores de caja</h2>
          <p className="text-sm text-[#5B6770]">
            Gestiona quién puede ingresar a la caja con PIN de 4 dígitos. Cada venta y cierre guarda el nombre activo.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shadow-sm"
        >
          <Plus size={16} />
          <span>Nuevo operador</span>
        </button>
      </div>

      <div className="rounded-xl border border-[#DCE6FA] bg-[#EAF1FF]/60 p-3.5 flex items-start gap-2.5 text-xs text-[#0A2540]">
        <ShieldCheck size={17} className="text-[#1E5EFF] shrink-0 mt-0.5" />
        <p>
          Solo la Propietaria puede crear, activar, desactivar o cambiar PINs de operadores. Puedes actualizar el PIN por defecto (<strong className="font-mono">1234</strong>) editando tu propio registro.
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
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-[#EAF1FF] text-[#1E5EFF] font-extrabold text-xs flex items-center justify-center shrink-0 overflow-hidden">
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
                    <td className="py-2 px-3 font-mono text-xs text-[#5B6770]">••••</td>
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
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-[95vw] max-w-md max-h-[90vh] overflow-y-auto p-4 space-y-3 text-sm"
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
                  PIN numérico (4 dígitos) *
                </label>
                <input
                  id="op-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="Ej: 4580"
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
