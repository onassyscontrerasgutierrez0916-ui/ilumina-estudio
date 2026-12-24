import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, EyeOff, Lock, ShieldCheck, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';

export type AdminAuthMode = 'env' | 'claimed' | 'setup';

interface AdminLoginModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, mode: AdminAuthMode) => void;
}

export function AdminLoginModal({ open, onClose, onAuthenticated }: AdminLoginModalProps) {
  const [mode, setMode] = useState<AdminAuthMode | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const passwordInputRef = useRef<HTMLInputElement | null>(null);

  useFocusTrap(open, dialogRef, onClose);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError(null);
    setLoadingStatus(true);

    fetch('/api/admin/status')
      .then(async (res) => {
        if (!res.ok) throw new Error('No se pudo verificar el estado de acceso.');
        return res.json() as Promise<{ mode: AdminAuthMode }>;
      })
      .then((data) => {
        if (cancelled) return;
        setMode(data.mode);
        window.requestAnimationFrame(() => passwordInputRef.current?.focus());
      })
      .catch(() => {
        if (cancelled) return;
        setError('No se pudo conectar con el servidor de acceso.');
        setMode('env');
      })
      .finally(() => {
        if (!cancelled) setLoadingStatus(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!mode || submitting) return;

    setError(null);

    if (mode === 'setup') {
      if (password.length < 6) {
        setError('La contraseña debe tener al menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.');
        return;
      }
    } else if (!password) {
      setError('Escribe la contraseña para entrar.');
      return;
    }

    setSubmitting(true);
    const endpoint = mode === 'setup' ? '/api/admin/setup' : '/api/admin/login';

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        token?: string;
        mode?: AdminAuthMode;
        error?: string;
      };

      if (!response.ok || !data.token) {
        setError(data.error || 'No se pudo iniciar sesión.');
        return;
      }

      setPassword('');
      setConfirmPassword('');
      onAuthenticated(data.token, data.mode ?? (mode === 'setup' ? 'claimed' : mode));
    } catch {
      setError('No se pudo conectar con el servidor. Intenta de nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  const isSetup = mode === 'setup';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="admin-login-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#070A11]/88 p-4 backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-login-title"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[400px] overflow-hidden rounded-2xl border border-[#1E2636] bg-[#0F141F] shadow-2xl focus:outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-[#1E2636] px-6 py-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#98FF00]/15 text-[#98FF00]">
                  {isSetup ? (
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Lock className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
                <div>
                  <h2
                    id="admin-login-title"
                    className="font-display text-lg font-extrabold tracking-tight text-white"
                  >
                    {isSetup ? 'Crear contraseña' : 'Panel de Admin'}
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    {isSetup
                      ? 'Protege tu panel en el primer acceso'
                      : 'Ingresa tu contraseña para continuar'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar acceso de administrador"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-[#182030] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {loadingStatus ? (
              <div className="px-6 py-10 text-center text-sm text-[#94A3B8]">
                Verificando acceso...
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="p-6 space-y-4">
                {isSetup && (
                  <p className="rounded-xl border border-[#2A354A] bg-[#141B29] px-3.5 py-2.5 text-xs leading-relaxed text-[#CBD5E1]">
                    Todavía no hay una contraseña configurada. Elige una clave de al menos 6
                    caracteres para bloquear el panel de administración.
                  </p>
                )}

                <div>
                  <label
                    htmlFor="admin-password-input"
                    className="block text-xs font-semibold text-[#CBD5E1]"
                  >
                    {isSetup ? 'Nueva contraseña' : 'Contraseña'}
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      ref={passwordInputRef}
                      id="admin-password-input"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={isSetup ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isSetup ? 'Mínimo 6 caracteres' : 'Escribe tu contraseña'}
                      className="w-full rounded-xl border border-[#2A354A] bg-[#182030] py-2.5 pl-3.5 pr-11 text-sm text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#94A3B8] hover:text-white cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {isSetup && (
                  <div>
                    <label
                      htmlFor="admin-password-confirm"
                      className="block text-xs font-semibold text-[#CBD5E1]"
                    >
                      Confirmar contraseña
                    </label>
                    <input
                      id="admin-password-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repite la contraseña"
                      className="mt-1.5 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3.5 py-2.5 text-sm text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                    />
                  </div>
                )}

                {error && (
                  <p
                    role="alert"
                    className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-300"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#98FF00] px-5 text-sm font-extrabold text-[#070A11] transition-colors hover:bg-[#A8FF29] disabled:opacity-60 cursor-pointer"
                >
                  {submitting
                    ? 'Verificando...'
                    : isSetup
                      ? 'Guardar contraseña y entrar'
                      : 'Entrar al panel'}
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
