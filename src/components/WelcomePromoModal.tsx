import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, Gift, Sparkles, Tag, X } from 'lucide-react';
import type { PromoConfig, PromoTrigger, UserDiscountSession } from '../types';

interface WelcomePromoModalProps {
  open: boolean;
  config: PromoConfig;
  onClose: () => void;
  onActivate: (trigger: PromoTrigger, requestedPct?: number) => Promise<UserDiscountSession | null>;
}

const SLICE_COLORS = ['#0B0D12', '#D1116B', '#007A94', '#E89E00', '#141A24', '#960D50'];

export function WelcomePromoModal({
  open,
  config,
  onClose,
  onActivate,
}: WelcomePromoModalProps) {
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState<UserDiscountSession | null>(null);
  const [error, setError] = useState<string | null>(null);

  const options = useMemo(
    () => (config.wheelOptions.length >= 2 ? config.wheelOptions : [5, 10, 15, 20]),
    [config.wheelOptions]
  );

  useEffect(() => {
    if (!open) {
      setSpinning(false);
      setError(null);
      return;
    }
  }, [open]);

  const handleSpin = async () => {
    if (spinning || result) return;
    setError(null);
    setSpinning(true);

    // Choose a target slice visually while letting server return the authoritative value
    const localIdx = Math.floor(Math.random() * options.length);
    const chosenPct = options[localIdx];
    const sliceAngle = 360 / options.length;
    // Align chosen slice with the top pointer (0 deg)
    const targetAngle = 360 * 5 + (360 - (localIdx * sliceAngle + sliceAngle / 2));
    setRotation((prev) => prev + targetAngle);

    try {
      const [session] = await Promise.all([
        onActivate(config.wheelEnabled ? 'ruleta' : 'primera_visita', chosenPct),
        new Promise((resolve) => window.setTimeout(resolve, 2600)),
      ]);
      if (session) {
        setResult(session);
      } else {
        setError('No se pudo activar tu descuento en este momento.');
      }
    } catch {
      setError('Error al conectar. Intenta de nuevo.');
    } finally {
      setSpinning(false);
    }
  };

  const handleInstantClaim = async () => {
    if (spinning || result) return;
    setError(null);
    setSpinning(true);
    try {
      const session = await onActivate('primera_visita');
      if (session) setResult(session);
      else setError('No se pudo activar tu descuento.');
    } finally {
      setSpinning(false);
    }
  };

  const wheelGradient = useMemo(() => {
    const step = 100 / options.length;
    const stops = options.map((_, i) => {
      const color = SLICE_COLORS[i % SLICE_COLORS.length];
      return `${color} ${i * step}% ${(i + 1) * step}%`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  }, [options]);

  const durationText =
    config.durationHours > 0
      ? `${config.durationHours}h${config.durationMinutes > 0 ? ` ${config.durationMinutes}m` : ''}`
      : `${Math.max(1, config.durationMinutes)} min`;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="welcome-promo-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B0D12]/68 sm:p-4 backdrop-blur-[3px]"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="welcome-promo-title"
            initial={{ opacity: 0, y: 40, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
            className="safe-pb relative max-h-[92dvh] w-full max-w-[400px] overflow-y-auto overscroll-contain rounded-t-[32px] sm:rounded-[32px] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header accent strip */}
            <div className="relative bg-gradient-to-br from-[#0B0D12] via-[#1B1024] to-[#D1116B] px-5 sm:px-6 pt-6 pb-5 text-white">
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar promoción"
                className="absolute right-3 top-3 inline-flex h-11 w-11 sm:h-9 sm:w-9 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs hover:bg-white/25 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>

              <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.06em] text-[#FFD13B]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Primera visita</span>
              </p>
              <h2
                id="welcome-promo-title"
                className="mt-2.5 font-display text-[26px] font-extrabold leading-[1.08] tracking-[-0.03em]"
              >
                {result
                  ? `¡Ganaste -${result.discountPct}%!`
                  : config.wheelEnabled
                    ? 'Gira y desbloquea tu descuento'
                    : `Tienes hasta -${config.defaultDiscountPct}%`}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-white/85">
                {result
                  ? `Ya está aplicado automáticamente en los productos elegibles durante ${durationText}.`
                  : config.message}
              </p>
            </div>

            <div className="px-4 sm:px-6 py-5 text-center space-y-4">
              {result ? (
                <div className="space-y-4 py-2">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#FCE7F1] text-[#D1116B]">
                    <Tag className="h-8 w-8" aria-hidden="true" />
                  </div>
                  <div className="rounded-2xl border border-[#D1116B]/20 bg-[#FAFAFB] px-4 py-3">
                    <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#475467]">
                      Código de sesión
                    </p>
                    <p className="mt-0.5 font-display text-xl font-extrabold tracking-wider text-[#0B0D12] tabular-nums">
                      {result.promoCode}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#D1116B]">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Válido por {durationText}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex h-12 w-full items-center justify-center rounded-full bg-[#0B0D12] px-6 text-sm font-extrabold text-white transition-colors hover:bg-[#D1116B] cursor-pointer"
                  >
                    Ver precios con mi descuento
                  </button>
                </div>
              ) : config.wheelEnabled ? (
                <>
                  {/* Spin Wheel */}
                  <div className="relative mx-auto flex h-56 w-56 items-center justify-center">
                    {/* Top pointer */}
                    <div
                      aria-hidden="true"
                      className="absolute -top-2 left-1/2 z-20 h-0 w-0 -translate-x-1/2 border-l-[11px] border-r-[11px] border-t-[18px] border-l-transparent border-r-transparent border-t-[#FFD13B] drop-shadow"
                    />
                    <motion.div
                      animate={{ rotate: rotation }}
                      transition={{ duration: 2.5, ease: [0.16, 0.96, 0.22, 1] }}
                      className="relative h-full w-full rounded-full border-[6px] border-white shadow-[0_14px_34px_-12px_rgba(11,13,18,0.42)]"
                      style={{ background: wheelGradient }}
                    >
                      {options.map((pct, i) => {
                        const angle = (360 / options.length) * i + 180 / options.length;
                        return (
                          <span
                            key={`${pct}-${i}`}
                            className="pointer-events-none absolute left-1/2 top-1/2 origin-center font-display text-sm font-extrabold text-white tabular-nums"
                            style={{
                              transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-68px)`,
                            }}
                          >
                            -{pct}%
                          </span>
                        );
                      })}
                    </motion.div>
                    <button
                      type="button"
                      onClick={handleSpin}
                      disabled={spinning}
                      className="absolute z-10 flex h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-[#0B0D12] text-[11px] font-extrabold uppercase tracking-wide text-white shadow-lg transition-transform active:scale-95 disabled:opacity-75 cursor-pointer"
                    >
                      {spinning ? '...' : 'Girar'}
                    </button>
                  </div>

                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#475467]">
                    <Clock className="h-3.5 w-3.5 text-[#D1116B]" aria-hidden="true" />
                    <span>Temporizador real de {durationText}</span>
                  </p>

                  {error && (
                    <p role="alert" className="text-xs font-semibold text-red-600">
                      {error}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={handleSpin}
                    disabled={spinning}
                    className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#D1116B] px-6 text-sm font-extrabold text-white shadow-[0_12px_24px_-10px_rgba(209,17,107,0.65)] transition-opacity hover:opacity-92 disabled:opacity-65 cursor-pointer"
                  >
                    <Gift className="h-4 w-4" aria-hidden="true" />
                    <span>{spinning ? 'Girando ruleta...' : 'Girar ruleta ahora'}</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#FCE7F1] text-[#D1116B]">
                    <Gift className="h-8 w-8" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-medium text-[#344054]">
                    Activa tu precio personalizado de <strong>-{config.defaultDiscountPct}%</strong> por{' '}
                    <strong>{durationText}</strong> en productos elegibles.
                  </p>
                  {error && (
                    <p role="alert" className="text-xs font-semibold text-red-600">
                      {error}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={handleInstantClaim}
                    disabled={spinning}
                    className="inline-flex h-12 w-full items-center justify-center rounded-full bg-[#D1116B] px-6 text-sm font-extrabold text-white shadow-[0_12px_24px_-10px_rgba(209,17,107,0.65)] hover:opacity-92 cursor-pointer"
                  >
                    {spinning ? 'Activando...' : `Activar mi -${config.defaultDiscountPct}%`}
                  </button>
                </>
              )}

              {!result && (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[44px] items-center justify-center px-3 text-xs font-semibold text-[#667085] hover:text-[#0B0D12] cursor-pointer"
                >
                  Ahora no, ver precio regular
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
