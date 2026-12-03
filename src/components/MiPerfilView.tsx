import React, { useEffect, useState } from 'react';
import { Check, KeyRound, Pencil, ShieldCheck, User as UserIcon, X } from 'lucide-react';
import { User } from '../types';
import { formatDisplayName, getUserInitial, validateUserFullName } from '../utils/businessLogic';

interface MiPerfilViewProps {
  currentUser: User;
  onUpdateName: (newName: string) => void;
  onChangePassword: (newPassword: string) => void;
  onToast: (type: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

export function MiPerfilView({
  currentUser,
  onUpdateName,
  onChangePassword,
  onToast,
}: MiPerfilViewProps) {
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(currentUser.name);

  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');

  useEffect(() => {
    setNameInput(currentUser.name);
  }, [currentUser.name]);

  const nameError = isEditingName ? validateUserFullName(nameInput) : '';
  const hasNameChanged = nameInput.trim() !== currentUser.name.trim();
  const canSaveName = isEditingName && !nameError && hasNameChanged;

  const displayedName = formatDisplayName(
    isEditingName ? nameInput : currentUser.name,
    'Sin nombre'
  );
  const avatarInitial = getUserInitial(isEditingName ? nameInput : currentUser.name);

  const handleStartEditName = () => {
    setNameInput(currentUser.name);
    setIsEditingName(true);
  };

  const handleCancelEditName = () => {
    setNameInput(currentUser.name);
    setIsEditingName(false);
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const error = validateUserFullName(nameInput);
    if (error || !hasNameChanged) return;
    onUpdateName(nameInput.trim());
    setIsEditingName(false);
    onToast('success', 'Nombre actualizado correctamente');
  };

  const handleSubmitPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (currentPass !== currentUser.password) {
      onToast('error', 'La contraseña actual no coincide.');
      return;
    }
    if (newPass.length < 6) {
      onToast('error', 'La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (newPass !== confirmPass) {
      onToast('error', 'La confirmación de contraseña no coincide.');
      return;
    }
    onChangePassword(newPass);
    setCurrentPass('');
    setNewPass('');
    setConfirmPass('');
    onToast('success', 'Contraseña actualizada correctamente');
  };

  return (
    <div className="p-4 sm:p-6 max-w-3xl mx-auto space-y-5">
      <div>
        <p className="text-xs font-medium text-[#5B6770]">Inicio / Mi perfil</p>
        <h1 className="text-2xl font-bold tracking-tight text-[#0A2540]">Mi Perfil y Seguridad</h1>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6 flex flex-col sm:flex-row items-center gap-5">
        <div className="relative shrink-0">
          <img
            src={currentUser.avatar}
            alt={displayedName}
            className="w-20 h-20 rounded-2xl object-cover border border-slate-200"
          />
          <span
            data-testid="profile-avatar-initial"
            className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-full bg-[#1E5EFF] text-white text-sm font-extrabold flex items-center justify-center border-2 border-white shadow-sm"
            title={`Inicial: ${avatarInitial}`}
          >
            {avatarInitial}
          </span>
        </div>

        <div className="flex-1 w-full text-center sm:text-left space-y-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EAF1FF] text-[#1E5EFF] text-xs font-semibold">
            <ShieldCheck size={14} />
            Rol: {currentUser.role}
          </div>

          <h2 className="text-lg font-bold text-[#0A2540]">{displayedName}</h2>
          <p className="text-xs font-mono text-[#5B6770]">{currentUser.email}</p>
          <p className="text-xs text-[#5B6770]">
            CC: {currentUser.documentId} · Teléfono: {currentUser.phone}
          </p>
        </div>
      </div>

      {/* Editable Full Name Card */}
      <form
        onSubmit={handleSaveName}
        className="bg-white rounded-xl border border-slate-200 p-6 space-y-3 text-xs"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0A2540] flex items-center gap-2">
            <UserIcon size={16} className="text-[#1E5EFF]" />
            Información personal
          </h3>
        </div>

        <div>
          <label
            htmlFor="profile-full-name"
            className="block font-semibold text-[#1B1F24] mb-1.5"
          >
            Nombre completo
          </label>

          {!isEditingName ? (
            <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-[#F7F9FC]">
              <span
                data-testid="profile-name-value"
                className="text-sm font-semibold text-[#0A2540]"
              >
                {formatDisplayName(currentUser.name, 'Sin nombre')}
              </span>
              <button
                type="button"
                onClick={handleStartEditName}
                title="Haz clic para editar"
                aria-label="Editar nombre completo"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#1E5EFF] text-[#1E5EFF] font-semibold focus-visible:outline-2 focus-visible:outline-[#1E5EFF] transition-colors"
              >
                <Pencil size={13} />
                <span>Editar</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  id="profile-full-name"
                  type="text"
                  autoFocus
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Ingresa tu nombre completo"
                  aria-invalid={Boolean(nameError)}
                  aria-describedby="profile-name-error"
                  className={`flex-1 px-3.5 py-2 text-sm rounded-xl border bg-white text-[#1B1F24] focus:outline-none focus-visible:ring-2 ${
                    nameError
                      ? 'border-[#F04438] focus-visible:ring-[#F04438]/30'
                      : 'border-[#1E5EFF] focus-visible:ring-[#1E5EFF]/25'
                  }`}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={!canSaveName}
                    className="inline-flex items-center justify-center gap-1 px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold transition-colors"
                  >
                    <Check size={14} />
                    <span>Guardar</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelEditName}
                    className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#5B6770] font-semibold transition-colors"
                  >
                    <X size={14} />
                    <span>Cancelar</span>
                  </button>
                </div>
              </div>
              <p
                id="profile-name-error"
                aria-live="polite"
                className={`text-xs min-h-[16px] ${
                  nameError ? 'text-[#F04438] font-medium' : 'text-[#5B6770]'
                }`}
              >
                {nameError || 'Mínimo 3 caracteres. Solo se permiten letras y espacios.'}
              </p>
            </div>
          )}
        </div>
      </form>

      <form
        onSubmit={handleSubmitPassword}
        className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-xs"
      >
        <h3 className="text-sm font-bold text-[#0A2540] flex items-center gap-2">
          <KeyRound size={16} className="text-[#1E5EFF]" />
          Cambiar contraseña
        </h3>
        <div>
          <label htmlFor="profile-current-pass" className="block font-semibold mb-1">
            Contraseña actual
          </label>
          <input
            id="profile-current-pass"
            type="password"
            required
            value={currentPass}
            onChange={(e) => setCurrentPass(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="profile-new-pass" className="block font-semibold mb-1">
              Nueva contraseña
            </label>
            <input
              id="profile-new-pass"
              type="password"
              required
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label htmlFor="profile-confirm-pass" className="block font-semibold mb-1">
              Confirmar nueva contraseña
            </label>
            <input
              id="profile-confirm-pass"
              type="password"
              required
              value={confirmPass}
              onChange={(e) => setConfirmPass(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] text-white font-semibold"
          >
            Actualizar contraseña
          </button>
        </div>
      </form>
    </div>
  );
}
