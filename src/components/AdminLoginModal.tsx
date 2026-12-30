import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Eye, EyeOff, Lock, ShieldCheck, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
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
  const [email, setEmail] = useState('');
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
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setError(null);
    setLoadingStatus(false);
    setMode('claimed');
    window.requestAnimationFrame(() => passwordInputRef.current?.focus());
  }, [open]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!mode || submitting) return;

    setError(null);

    if (!email || !password) {
      setError('Escribe tu correo y contraseña.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError || !data.session) {
        setError('Correo o contraseña incorrectos.');
        return;
      }
      const { data: admin } = await supabase.from('admins').select('user_id').maybeSingle();
      if (!admin) {
        await supabase.auth.signOut();
        setError('Esta cuenta no es administradora.');
        return;
      }
      setPassword('');
      onAuthenticated(data.session.access_token, 'claimed');
    } catch {
      setError('No se pudo conectar. Intenta de nuevo.');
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
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#070A11]/88 p-0 sm:items-center sm:p-4 backdrop-blur-xs"
          onClick={onClose}
        >
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-login-title"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 18 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[420px] overflow-hidden rounded-t-3xl border border-[#1E2636] bg-[#0F141F] pb-[env(safe-area-inset-bottom)] shadow-2xl focus:outline-none sm:rounded-2xl sm:pb-0"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile grab handle */}
            <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-[#334155]" />
            </div>

            <div className="flex items-start justify-between gap-3 border-b border-[#1E2636] px-5 py-4 sm:px-6 sm:py-5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#98FF00]/12 text-[#98FF00]">
                  {isSetup ? (
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Lock className="h-5 w-5" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2
                    id="admin-login-title"
                    className="text-lg font-bold tracking-tight text-white"
                  >
                    {isSetup ? 'Crear contraseña' : 'Acceso Admin'}
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    {isSetup
                      ? 'Protege tu panel en el primer acceso'
                      : 'Ingresa con tu cuenta de administrador'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar acceso de administrador"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#94A3B8] transition-colors hover:bg-[#182030] hover:text-white cursor-pointer sm:h-9 sm:w-9"
              >
                <X className="h-5 w-5 sm:h-4 sm:w-4" aria-hidden="true" />
              </button>
            </div>

            {loadingStatus ? (
              <div className="px-5 py-10 text-center text-sm text-[#94A3B8] sm:px-6">
                Verificando acceso...
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4 p-5 sm:p-6">
                {isSetup && (
                  <p className="rounded-xl bg-[#151C2B] px-3.5 py-3 text-xs leading-relaxed text-[#CBD5E1]">
                    Todavía no hay una contraseña configurada. Elige una clave de al menos 6
                    caracteres para bloquear el panel de administración.
                  </p>
                )}

                <div>
                  <label
                    htmlFor="admin-email-input"
                    className="block text-xs font-semibold text-[#CBD5E1]"
                  >
                    Correo
                  </label>
                  <input
                    id="admin-email-input"
                    type="email"
                    autoComplete="username"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@tu-tienda.com"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                  />
                </div>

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
                      className="min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] py-2.5 pl-3.5 pr-12 text-base text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#94A3B8] hover:text-white cursor-pointer sm:h-9 sm:w-9 sm:right-1.5"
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
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                    />
                  </div>
                )}

                {error && (
                  <p
                    role="alert"
                    className="rounded-xl bg-red-500/12 px-3.5 py-2.5 text-xs font-medium text-red-300"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-xl bg-[#98FF00] px-5 text-sm font-bold text-[#070A11] transition-colors hover:bg-[#A8FF29] active:scale-[0.99] disabled:opacity-60 cursor-pointer sm:min-h-[44px]"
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
