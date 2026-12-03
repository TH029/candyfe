import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Shield,
  ShieldCheck,
  Store,
  UserCheck,
  X,
} from 'lucide-react';
import { Role, User } from '../types';
import { formatDisplayName } from '../utils/businessLogic';

interface LoginScreenProps {
  users: User[];
  storeName: string;
  onLoginSuccess: (user: User, rememberMe: boolean) => void;
  onFailedAttemptAudit: (email: string, reason: string) => void;
}

export function LoginScreen({
  users,
  storeName,
  onLoginSuccess,
  onFailedAttemptAudit,
}: LoginScreenProps) {
  const displayStoreName = formatDisplayName(storeName, 'Sin nombre');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [touchedEmail, setTouchedEmail] = useState(false);
  const [touchedPass, setTouchedPass] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [captchaVerified, setCaptchaVerified] = useState(false);
  const [showTestUsers, setShowTestUsers] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotSent, setForgotSent] = useState(false);

  const isLocked = failedAttempts >= 5 && !captchaVerified;

  const emailValidationError =
    touchedEmail && email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ? 'Ingresa un correo electrónico válido (ej. usuario@candyfe.co).'
      : touchedEmail && !email.trim()
        ? 'El correo es obligatorio.'
        : '';

  const passwordValidationError =
    touchedPass && !password
      ? 'La contraseña es obligatoria.'
      : touchedPass && password.length < 4
        ? 'La contraseña debe tener al menos 4 caracteres.'
        : '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouchedEmail(true);
    setTouchedPass(true);
    setErrorMsg('');

    if (!email.trim() || !password) {
      setErrorMsg('Completa tu correo y contraseña para ingresar.');
      return;
    }

    if (isLocked) {
      setErrorMsg('Cuenta bloqueada temporalmente. Completa la verificación de seguridad.');
      return;
    }

    setIsLoading(true);
    setTimeout(() => {
      const normalized = email.trim().toLowerCase();
      const found = users.find((u) => u.email.toLowerCase() === normalized);

      if (!found || found.password !== password) {
        const nextAttempts = failedAttempts + 1;
        setFailedAttempts(nextAttempts);
        if (nextAttempts >= 5) {
          setCaptchaVerified(false);
        }
        setErrorMsg('Correo o contraseña incorrectos');
        onFailedAttemptAudit(normalized, 'Correo o contraseña incorrectos');
        setIsLoading(false);
        return;
      }

      if (!found.active) {
        setErrorMsg('Usuario inactivo');
        onFailedAttemptAudit(normalized, 'Intento con usuario inactivo');
        setIsLoading(false);
        return;
      }

      setFailedAttempts(0);
      setIsLoading(false);
      onLoginSuccess(found, rememberMe);
    }, 1000);
  };

  const fillTestUser = (u: User) => {
    setEmail(u.email);
    setPassword(u.password);
    setErrorMsg('');
    setTouchedEmail(false);
    setTouchedPass(false);
  };

  const handleQuickRoleLogin = (role: Extract<Role, 'Cajero' | 'Administrador'>) => {
    if (isLoading) return;
    const defaultCreds =
      role === 'Cajero'
        ? { email: 'cajero@candyfe.co', pass: 'cajero123' }
        : { email: 'admin@candyfe.co', pass: 'admin123' };

    const found =
      users.find((u) => u.email.toLowerCase() === defaultCreds.email) ||
      users.find((u) => u.role === role && u.active);

    const nextEmail = found?.email || defaultCreds.email;
    const nextPassword = found?.password || defaultCreds.pass;

    setEmail(nextEmail);
    setPassword(nextPassword);
    setRememberMe(true);
    setErrorMsg('');
    setTouchedEmail(false);
    setTouchedPass(false);

    if (!found) {
      setErrorMsg('Correo o contraseña incorrectos');
      return;
    }
    if (!found.active) {
      setErrorMsg('Usuario inactivo');
      onFailedAttemptAudit(nextEmail, 'Intento con usuario inactivo');
      return;
    }

    setIsLoading(true);
    setTimeout(() => {
      setFailedAttempts(0);
      setIsLoading(false);
      onLoginSuccess(found, true);
    }, 1000);
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6"
      style={{
        background: 'linear-gradient(155deg, #EAF1FF 0%, #F7F9FC 55%, #DFE9FF 100%)',
      }}
    >
      <div className="w-full max-w-[540px] bg-white rounded-xl border border-[#DCE6FA] shadow-[0_12px_36px_rgba(10,37,64,0.08)] p-6 sm:p-8">
        {/* Brand Logo */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="w-12 h-12 rounded-xl bg-[#1E5EFF] text-white flex items-center justify-center shadow-sm mb-3">
            <Store size={24} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1E5EFF]">
            {displayStoreName}
          </h1>
          <p className="text-sm text-[#5B6770] mt-1 text-balance">
            Control de ventas, inventario y facturación electrónica DIAN
          </p>
        </div>

        {/* 2 Prominent Quick Role Buttons */}
        <div className="mb-5 space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isLoading}
              aria-label="Entrar como Cajero"
              onClick={() => handleQuickRoleLogin('Cajero')}
              className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:opacity-60 text-white border border-[#1E5EFF]/40 hover:border-[#1E5EFF] hover:shadow-[0_8px_20px_rgba(30,94,255,0.28)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E5EFF] transition-all text-left cursor-pointer"
            >
              <span className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="2" y="13" width="20" height="8" rx="2" />
                  <path d="M5 13l2-6h10l2 6" />
                  <path d="M9 4h6v3H9z" />
                  <path d="M12 17h4" />
                  <path d="M6 17h2" />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold leading-tight">
                  Entrar como Cajero
                </span>
                <span className="block text-[11px] text-blue-100 mt-0.5 leading-snug">
                  POS, facturación y caja
                </span>
              </span>
            </button>

            <button
              type="button"
              disabled={isLoading}
              aria-label="Entrar como Administrador"
              onClick={() => handleQuickRoleLogin('Administrador')}
              className="w-full flex items-center gap-3 px-4 py-3.5 rounded-xl bg-[#0A2540] hover:bg-[#103357] disabled:opacity-60 text-white border border-slate-300/40 hover:border-[#1E5EFF] hover:shadow-[0_8px_20px_rgba(10,37,64,0.28)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E5EFF] transition-all text-left cursor-pointer"
            >
              <span className="w-9 h-9 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
                <Shield size={20} aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold leading-tight">
                  Entrar como Administrador
                </span>
                <span className="block text-[11px] text-slate-300 mt-0.5 leading-snug">
                  Control total del sistema
                </span>
              </span>
            </button>
          </div>

          <p className="text-center text-xs text-[#5B6770]">
            También puedes ingresar con tu correo y contraseña
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FEF3F2] border border-[#FECDCA] text-[#B42318] text-sm"
            >
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-medium">{errorMsg}</p>
                {failedAttempts > 0 && failedAttempts < 5 && (
                  <p className="text-xs mt-0.5 opacity-90">
                    Intento fallido {failedAttempts} de 5 antes del bloqueo de seguridad.
                  </p>
                )}
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-semibold text-[#1B1F24] mb-1.5"
            >
              Correo electrónico
            </label>
            <div className="relative">
              <Mail
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B6770]"
              />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrorMsg('');
                }}
                onBlur={() => setTouchedEmail(true)}
                placeholder="ejemplo@candyfe.co"
                className={`w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border bg-white text-[#1B1F24] transition-colors ${
                  emailValidationError
                    ? 'border-[#F04438] focus:border-[#F04438]'
                    : 'border-slate-200 focus:border-[#1E5EFF]'
                }`}
              />
            </div>
            {emailValidationError && (
              <p className="text-xs text-[#F04438] mt-1">{emailValidationError}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-[#1B1F24] mb-1.5"
            >
              Contraseña
            </label>
            <div className="relative">
              <Lock
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B6770]"
              />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setErrorMsg('');
                }}
                onBlur={() => setTouchedPass(true)}
                placeholder="••••••••"
                className={`w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border bg-white text-[#1B1F24] transition-colors ${
                  passwordValidationError
                    ? 'border-[#F04438] focus:border-[#F04438]'
                    : 'border-slate-200 focus:border-[#1E5EFF]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5B6770] hover:text-[#1B1F24] p-1"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {passwordValidationError && (
              <p className="text-xs text-[#F04438] mt-1">{passwordValidationError}</p>
            )}
          </div>

          {/* Lockout visual simulated reCAPTCHA after 5 failed attempts */}
          {failedAttempts >= 5 && (
            <div className="p-3.5 rounded-xl bg-[#F7F9FC] border border-slate-200 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#B54708]">
                <ShieldCheck size={16} className="text-[#F79009]" />
                <span>Bloqueo preventivo tras 5 intentos fallidos</span>
              </div>
              <label className="flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-lg cursor-pointer select-none">
                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={captchaVerified}
                    onChange={(e) => {
                      setCaptchaVerified(e.target.checked);
                      if (e.target.checked) setErrorMsg('');
                    }}
                    className="w-4 h-4 accent-[#1E5EFF] rounded"
                  />
                  <span className="text-xs font-medium text-[#1B1F24]">
                    No soy un robot (reCAPTCHA simulado)
                  </span>
                </div>
                <span className="text-[10px] font-semibold text-[#5B6770]">Seguridad</span>
              </label>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label className="inline-flex items-center gap-2 text-xs text-[#5B6770] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 accent-[#1E5EFF] rounded"
              />
              <span>Recordarme (8 horas)</span>
            </label>
            <button
              type="button"
              onClick={() => {
                setForgotEmail(email);
                setForgotSent(false);
                setShowForgotModal(true);
              }}
              className="text-xs font-medium text-[#1E5EFF] hover:underline whitespace-nowrap"
            >
              ¿Olvidaste tu contraseña?
            </button>
          </div>

          <button
            type="submit"
            disabled={isLoading || isLocked}
            className="w-full py-2.5 px-4 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            {isLoading ? (
              <>
                <Loader2 size={17} className="animate-spin" />
                <span>Verificando acceso...</span>
              </>
            ) : (
              <span>Iniciar sesión</span>
            )}
          </button>
        </form>

        {/* Expandable Test Users Panel */}
        <div className="mt-6 pt-5 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setShowTestUsers((prev) => !prev)}
            aria-expanded={showTestUsers}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-[#F7F9FC] hover:bg-[#EAF1FF] text-xs font-semibold text-[#0A2540] transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <UserCheck size={15} className="text-[#1E5EFF]" />
              Ver usuarios de prueba
            </span>
            {showTestUsers ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>

          {showTestUsers && (
            <div className="mt-2.5 space-y-2">
              {users.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => fillTestUser(u)}
                  className="w-full text-left p-2.5 rounded-xl border border-slate-200 hover:border-[#1E5EFF] hover:bg-[#EAF1FF]/40 transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[#1B1F24] truncate">
                        {u.name}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                          !u.active
                            ? 'bg-slate-100 text-slate-600'
                            : u.role === 'Administrador'
                              ? 'bg-[#EAF1FF] text-[#1E5EFF]'
                              : u.role === 'Cajero'
                                ? 'bg-[#ECFDF3] text-[#027A48]'
                                : 'bg-[#FFFAEB] text-[#B54708]'
                        }`}
                      >
                        {u.active ? u.role : 'Inactivo'}
                      </span>
                    </div>
                    <p className="text-[11px] font-mono text-[#5B6770] mt-0.5 truncate">
                      {u.email} · {u.password}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#1E5EFF] shrink-0">
                    Usar
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/40 backdrop-blur-[1px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-title"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-sm w-full p-6">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <KeyRound size={18} className="text-[#1E5EFF]" />
                <h2 id="forgot-title" className="text-base font-bold text-[#0A2540]">
                  Recuperar contraseña
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                aria-label="Cerrar recuperación"
                className="p-1 rounded-lg hover:bg-slate-100 text-[#5B6770]"
              >
                <X size={16} />
              </button>
            </div>
            {forgotSent ? (
              <div className="space-y-4">
                <div className="p-3 rounded-xl bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] text-xs flex items-start gap-2">
                  <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
                  <span>
                    Hemos enviado instrucciones de recuperación simuladas a{' '}
                    <strong>{forgotEmail || 'tu correo'}</strong>. También puedes consultar las credenciales en &ldquo;Ver usuarios de prueba&rdquo;.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="w-full py-2 rounded-xl bg-[#1E5EFF] text-white text-sm font-semibold"
                >
                  Entendido
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setForgotSent(true);
                }}
                className="space-y-4"
              >
                <p className="text-xs text-[#5B6770]">
                  Ingresa tu correo corporativo registrado en {displayStoreName} para restablecer tu clave de acceso.
                </p>
                <input
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="correo@candyfe.co"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:border-[#1E5EFF]"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-[#5B6770] hover:bg-slate-50"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#1E5EFF] text-white text-xs font-semibold hover:bg-[#164BE0]"
                  >
                    Enviar enlace
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
