import React, { useEffect, useRef, useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { isValidPin4 } from '../../utils/posLogic';
import {
  getRemainingLockoutSeconds,
  hashPin,
  PinLockoutState,
  registerFailedPinAttempt,
  verifyPinAgainstHash,
} from '../../utils/pinSecurity';

interface PinUnlockModalProps {
  mode: 'unlock' | 'setup';
  expectedHash?: string;
  targetLabel?: string;
  lockoutState: PinLockoutState;
  onUpdateLockout: (next: PinLockoutState) => void;
  onUnlocked: (createdPinHash?: string) => void;
  onCancel: () => void;
}

export function PinUnlockModal({
  mode,
  expectedHash,
  targetLabel,
  lockoutState,
  onUpdateLockout,
  onUnlocked,
  onCancel,
}: PinUnlockModalProps) {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [remainingSecs, setRemainingSecs] = useState(() =>
    getRemainingLockoutSeconds(lockoutState)
  );
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, [mode]);

  useEffect(() => {
    const tick = () => setRemainingSecs(getRemainingLockoutSeconds(lockoutState));
    tick();
    if (lockoutState.lockedUntil <= Date.now()) return;
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [lockoutState]);

  const isLockedOut = remainingSecs > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedOut || submitting) return;

    if (!isValidPin4(pin)) {
      setError('Ingresa un PIN numérico de exactamente 4 dígitos.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      if (mode === 'setup') {
        if (pin !== confirmPin) {
          setError('Los dos PIN no coinciden. Verifica e intenta de nuevo.');
          setConfirmPin('');
          return;
        }
        const hashed = await hashPin(pin);
        onUpdateLockout({ failedAttempts: 0, lockedUntil: 0 });
        onUnlocked(hashed);
        return;
      }

      const ok = await verifyPinAgainstHash(pin, expectedHash);
      if (ok) {
        onUpdateLockout({ failedAttempts: 0, lockedUntil: 0 });
        onUnlocked();
      } else {
        const nextState = registerFailedPinAttempt(lockoutState);
        onUpdateLockout(nextState);
        setPin('');
        const secs = getRemainingLockoutSeconds(nextState);
        if (secs > 0) {
          setError(`Demasiados intentos fallidos. Espera ${secs} segundos para volver a intentar.`);
        } else {
          const left = 5 - nextState.failedAttempts;
          setError(`PIN incorrecto. Te quedan ${left} intento(s) antes de una pausa de 30 s.`);
        }
        inputRef.current?.focus();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0A2540]/55 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-unlock-title"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-[95vw] max-w-sm max-h-[90vh] overflow-y-auto p-5 space-y-4 text-sm"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#EAF1FF] text-[#1E5EFF] flex items-center justify-center shrink-0">
              {mode === 'setup' ? <ShieldCheck size={20} /> : <Lock size={20} />}
            </div>
            <div>
              <h3 id="pin-unlock-title" className="text-base font-bold text-[#0A2540] leading-tight">
                {mode === 'setup' ? 'Crear PIN del menú' : 'Acceso protegido'}
              </h3>
              <p className="text-xs text-[#5B6770] mt-0.5">
                {mode === 'setup'
                  ? 'Configura un PIN de 4 dígitos para proteger las secciones administrativas.'
                  : targetLabel
                    ? `Ingresa el PIN de Propietaria para abrir "${targetLabel}".`
                    : 'Ingresa el PIN de Propietaria para desbloquear el menú.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cerrar ventana de PIN"
            className="p-1.5 rounded-lg hover:bg-slate-100 text-[#5B6770]"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-3">
          <div>
            <label htmlFor="menu-pin-input" className="block text-xs font-bold text-[#0A2540] mb-1">
              {mode === 'setup' ? 'Nuevo PIN (4 dígitos)' : 'PIN de 4 dígitos'}
            </label>
            <input
              ref={inputRef}
              id="menu-pin-input"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              disabled={isLockedOut}
              value={pin}
              onChange={(e) => {
                setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                setError('');
              }}
              placeholder="••••"
              className="w-full h-11 px-4 rounded-xl border border-slate-300 bg-[#F7F9FC] text-center font-mono text-lg font-bold tracking-[0.45em] text-[#0A2540] focus:bg-white focus:border-[#1E5EFF] focus:outline-none disabled:opacity-60"
            />
          </div>

          {mode === 'setup' && (
            <div>
              <label htmlFor="menu-pin-confirm" className="block text-xs font-bold text-[#0A2540] mb-1">
                Confirmar PIN (4 dígitos)
              </label>
              <input
                id="menu-pin-confirm"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={confirmPin}
                onChange={(e) => {
                  setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                  setError('');
                }}
                placeholder="••••"
                className="w-full h-11 px-4 rounded-xl border border-slate-300 bg-[#F7F9FC] text-center font-mono text-lg font-bold tracking-[0.45em] text-[#0A2540] focus:bg-white focus:border-[#1E5EFF] focus:outline-none"
              />
            </div>
          )}

          {isLockedOut && (
            <p
              role="alert"
              className="text-xs font-bold text-[#B54708] bg-[#FFFAEB] border border-[#FEC84B] rounded-xl px-3 py-2 text-center tabular-nums"
            >
              Bloqueado temporalmente. Espera {remainingSecs} s para volver a intentar.
            </p>
          )}

          {error && !isLockedOut && (
            <p
              role="alert"
              className="text-xs font-bold text-[#B42318] bg-[#FEF3F2] border border-[#FDA29B] rounded-xl px-3 py-2"
            >
              {error}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#1B1F24] hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isLockedOut || submitting || pin.length !== 4}
            className="px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 text-white text-xs font-bold transition-colors"
          >
            {mode === 'setup' ? 'Guardar y desbloquear' : 'Desbloquear'}
          </button>
        </div>
      </form>
    </div>
  );
}
