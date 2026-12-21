import React, { useEffect, useState } from 'react';
import { Delete, Lock, ShieldCheck, Store } from 'lucide-react';
import { ConfiguracionNegocio, UsuarioInterno } from '../../types/pos';
import {
  getRemainingLockoutSeconds,
  hashPin,
  PinLockoutState,
  registerFailedPinAttempt,
  verifyPinAgainstHash,
} from '../../utils/pinSecurity';

interface LoginPinScreenProps {
  config: ConfiguracionNegocio;
  operadores: UsuarioInterno[];
  onLoginSuccess: (operador: UsuarioInterno) => void;
  onCreateInitialPin: (operadorId: string, pinHash: string) => void;
}

export function LoginPinScreen({
  config,
  operadores,
  onLoginSuccess,
  onCreateInitialPin,
}: LoginPinScreenProps) {
  const activeOps = operadores.filter((o) => o.activo);
  const [selectedId, setSelectedId] = useState<string>(activeOps[0]?.id || '');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState('');
  const [lockout, setLockout] = useState<PinLockoutState>({ failedAttempts: 0, lockedUntil: 0 });
  const [remainingSecs, setRemainingSecs] = useState(0);

  const selectedOp = activeOps.find((o) => o.id === selectedId) || activeOps[0] || null;
  const needsInitialPin = Boolean(selectedOp && !selectedOp.pinHash);

  useEffect(() => {
    const tick = () => setRemainingSecs(getRemainingLockoutSeconds(lockout));
    tick();
    if (lockout.lockedUntil <= Date.now()) return;
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [lockout]);

  const isLockedOut = remainingSecs > 0;

  const verifyPin = async (candidate: string) => {
    if (!selectedOp || isLockedOut) return;

    if (needsInitialPin) {
      if (candidate.length !== 4) {
        setError('Crea un PIN de exactamente 4 dígitos.');
        return;
      }
      if (confirmPin.length === 0) {
        setConfirmPin(candidate);
        setPin('');
        setError('');
        return;
      }
      if (candidate !== confirmPin) {
        setError('Los PIN no coinciden. Vuelve a escribir tu nuevo PIN.');
        setConfirmPin('');
        setPin('');
        return;
      }
      const hashed = await hashPin(candidate);
      onCreateInitialPin(selectedOp.id, hashed);
      setPin('');
      setConfirmPin('');
      setError('');
      onLoginSuccess({ ...selectedOp, pinHash: hashed });
      return;
    }

    const ok = await verifyPinAgainstHash(candidate, selectedOp.pinHash);
    if (ok) {
      setError('');
      setPin('');
      setLockout({ failedAttempts: 0, lockedUntil: 0 });
      onLoginSuccess(selectedOp);
    } else {
      const next = registerFailedPinAttempt(lockout);
      setLockout(next);
      setPin('');
      const secs = getRemainingLockoutSeconds(next);
      if (secs > 0) {
        setError(`Demasiados intentos fallidos. Espera ${secs} segundos.`);
      } else {
        setError('PIN incorrecto. Verifica los 4 dígitos e intenta de nuevo.');
      }
    }
  };

  const handleDigit = (digit: string) => {
    if (pin.length >= 4 || isLockedOut) return;
    setError('');
    const next = pin + digit;
    setPin(next);
    if (next.length === 4) {
      setTimeout(() => {
        verifyPin(next);
      }, 100);
    }
  };

  const handleBackspace = () => {
    setError('');
    setPin((prev) => prev.slice(0, -1));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin.length !== 4) {
      setError('Ingresa los 4 dígitos de tu PIN.');
      return;
    }
    verifyPin(pin);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EAF1FF] via-[#F7F9FC] to-[#DCE6FA] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
        {/* Header */}
        <div className="bg-[#0A2540] px-6 py-5 text-white flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#1E5EFF] flex items-center justify-center shrink-0 shadow-sm">
            <Store size={22} className="text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-extrabold leading-tight tracking-tight uppercase">
              {config.nombreComercial}
            </h1>
            <p className="text-xs text-blue-200/90 mt-0.5">
              Acceso a caja · Código 49 (No responsable de IVA)
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Operator Selector */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wide text-[#5B6770]">
              ¿Quién atiende la caja?
            </label>
            <div className="grid grid-cols-1 gap-2 max-h-44 overflow-y-auto pr-0.5">
              {activeOps.map((op) => {
                const isSelected = selectedOp?.id === op.id;
                const initial = (op.nombre.trim()[0] || 'C').toUpperCase();
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(op.id);
                      setPin('');
                      setConfirmPin('');
                      setError('');
                    }}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${
                      isSelected
                        ? 'bg-[#EAF1FF] border-[#1E5EFF] ring-1 ring-[#1E5EFF]/20'
                        : 'bg-[#F7F9FC] border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-white border border-[#DCE6FA] text-[#1E5EFF] font-extrabold text-sm flex items-center justify-center shrink-0 overflow-hidden">
                      {op.avatar ? (
                        <img
                          src={op.avatar}
                          alt={op.nombre}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        initial
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-[#0A2540] truncate">{op.nombre}</p>
                      <p className="text-xs font-semibold text-[#5B6770]">{op.rol}</p>
                    </div>
                    {op.rol === 'Propietaria' && (
                      <ShieldCheck size={16} className="text-[#1E5EFF] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4-digit PIN Input + Dots */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="login-pin-input"
                className="text-xs font-bold uppercase tracking-wide text-[#5B6770] flex items-center gap-1.5"
              >
                <Lock size={13} />
                <span>
                  {needsInitialPin
                    ? confirmPin
                      ? 'Confirma tu PIN inicial'
                      : 'Crea tu PIN inicial (4 dígitos)'
                    : 'PIN numérico (4 dígitos)'}
                </span>
              </label>
              {needsInitialPin && (
                <span className="text-[11px] font-semibold text-[#1E5EFF]">Primer uso</span>
              )}
            </div>

            <div className="flex items-center justify-center gap-3 py-1">
              {[0, 1, 2, 3].map((idx) => (
                <span
                  key={idx}
                  className={`w-4 h-4 rounded-full border-2 transition-colors ${
                    idx < pin.length
                      ? 'bg-[#1E5EFF] border-[#1E5EFF]'
                      : 'bg-white border-slate-300'
                  }`}
                />
              ))}
            </div>

            <input
              id="login-pin-input"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              disabled={isLockedOut}
              value={pin}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                setError('');
                setPin(digits);
              }}
              placeholder="••••"
              className="w-full h-11 px-4 rounded-xl border border-slate-300 bg-[#F7F9FC] text-center text-lg font-mono font-bold tracking-[0.5em] text-[#0A2540] focus:bg-white focus:border-[#1E5EFF] focus:outline-none disabled:opacity-60"
            />

            {isLockedOut && (
              <p role="alert" className="text-xs font-bold text-[#B54708] text-center tabular-nums">
                Espera {remainingSecs} segundos para volver a intentar.
              </p>
            )}

            {error && !isLockedOut && (
              <p role="alert" className="text-xs font-bold text-[#B42318] text-center">
                {error}
              </p>
            )}
          </div>

          {/* Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                disabled={isLockedOut}
                onClick={() => handleDigit(d)}
                className="h-12 rounded-xl border border-slate-200 bg-[#F7F9FC] hover:bg-[#EAF1FF] hover:border-[#1E5EFF]/50 text-lg font-extrabold text-[#0A2540] tabular-nums transition-colors disabled:opacity-50"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPin('');
                setConfirmPin('');
                setError('');
              }}
              className="h-12 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-[#5B6770]"
            >
              Limpiar
            </button>
            <button
              type="button"
              disabled={isLockedOut}
              onClick={() => handleDigit('0')}
              className="h-12 rounded-xl border border-slate-200 bg-[#F7F9FC] hover:bg-[#EAF1FF] hover:border-[#1E5EFF]/50 text-lg font-extrabold text-[#0A2540] tabular-nums transition-colors disabled:opacity-50"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="Borrar último dígito"
              className="h-12 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-[#0A2540] flex items-center justify-center"
            >
              <Delete size={18} />
            </button>
          </div>

          <button
            type="submit"
            disabled={isLockedOut || pin.length !== 4 || !selectedOp}
            className="w-full min-h-[48px] rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 text-white text-sm font-extrabold transition-colors shadow-sm"
          >
            {needsInitialPin
              ? confirmPin
                ? 'Confirmar PIN e ingresar'
                : 'Continuar'
              : 'Ingresar a caja'}
          </button>
        </form>
      </div>
    </div>
  );
}
