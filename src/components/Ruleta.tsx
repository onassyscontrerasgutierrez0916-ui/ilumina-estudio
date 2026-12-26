import { useEffect, useRef, useState } from 'react';
import { Gift, X } from 'lucide-react';
import { PRIZES, saveSpin, type Spin } from '../lib/ruleta';

const SLICE = 360 / PRIZES.length;
const COLORS = ['#D1116B', '#0B0D12', '#007A94', '#D1116B', '#0B0D12', '#007A94'];
const WHEEL = `conic-gradient(${COLORS.map((c, i) => `${c} ${i * SLICE}deg ${(i + 1) * SLICE}deg`).join(', ')})`;

function Countdown({ until }: { until: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = Math.max(0, Math.round((until - now) / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  return (
    <span className="tabular-nums">
      {left >= 3600 ? '1:00:00' : `${two(Math.floor(left / 60))}:${two(left % 60)}`}
    </span>
  );
}

export function Ruleta({ spin, onWin }: { spin: Spin | null; onWin: (spin: Spin) => void }) {
  const [open, setOpen] = useState(false);
  const [angle, setAngle] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [won, setWon] = useState<number | null>(null);
  const timer = useRef(0);
  const active = spin && spin.expiresAt > Date.now() ? spin : null;

  // Se ofrece sola una vez por visita.
  useEffect(() => {
    if (spin || window.sessionStorage.getItem('ilumina_ruleta_vista')) return;
    const id = window.setTimeout(() => {
      window.sessionStorage.setItem('ilumina_ruleta_vista', '1');
      setOpen(true);
    }, 6000);
    return () => window.clearTimeout(id);
  }, [spin]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const play = () => {
    const index = Math.floor(Math.random() * PRIZES.length);
    // El premio se guarda al girar: cerrar la ventana no permite otro intento.
    const result = saveSpin(PRIZES[index]);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setSpinning(true);
    setAngle(360 * 5 + 360 - (index * SLICE + SLICE / 2));
    timer.current = window.setTimeout(() => {
      setSpinning(false);
      setWon(result.pct);
      onWin(result);
    }, still ? 0 : 4200);
  };

  const pill =
    'fixed left-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:bottom-5 z-40 flex h-12 items-center gap-2 rounded-full bg-[#D1116B] px-4 text-sm font-extrabold text-white shadow-lg';

  return (
    <>
      {active ? (
        <a href="#productos" role="timer" className={pill}>
          -{active.pct}% · quedan <Countdown until={active.expiresAt} />
        </a>
      ) : (
        !spin && (
          <button type="button" onClick={() => setOpen(true)} className={`${pill} cursor-pointer active:scale-95`}>
            <Gift className="h-5 w-5" aria-hidden="true" />
            Gira y gana
          </button>
        )
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ruleta de ofertas"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4"
        >
          <div className="relative w-full max-w-sm rounded-3xl bg-white p-6 text-center text-[#0B0D12]">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar"
              className="absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/5 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <h2 className="font-display text-2xl font-extrabold">¡Gira y gana!</h2>
            <p className="mt-1 text-sm text-[#475467]">
              Descuento en nuestros 10 productos de mayor precio. El premio dura 1 hora.
            </p>

            <div className="relative mx-auto mt-5 h-64 w-64">
              <div className="absolute left-1/2 -top-2 z-10 -translate-x-1/2 border-x-[12px] border-t-[22px] border-x-transparent border-t-[#FFC53D]" />
              <div
                className="h-full w-full rounded-full border-[6px] border-[#FFC53D] motion-reduce:transition-none"
                style={{
                  background: WHEEL,
                  transform: `rotate(${angle}deg)`,
                  transition: 'transform 4s cubic-bezier(.15,.8,.2,1)',
                }}
              >
                {PRIZES.map((prize, i) => (
                  <span
                    key={i}
                    className="absolute inset-0 flex justify-center pt-5 text-lg font-extrabold text-white"
                    style={{ transform: `rotate(${i * SLICE + SLICE / 2}deg)` }}
                  >
                    {prize}%
                  </span>
                ))}
              </div>
            </div>

            <div aria-live="polite">
              {won === null ? (
                <button
                  type="button"
                  onClick={play}
                  disabled={spinning}
                  className="mt-5 h-13 w-full rounded-2xl bg-[#D1116B] text-base font-extrabold text-white active:scale-[0.98] disabled:opacity-60 cursor-pointer"
                >
                  {spinning ? 'Girando…' : 'Girar la ruleta'}
                </button>
              ) : (
                <>
                  <p className="mt-4 text-xl font-extrabold text-[#D1116B]">¡Ganaste {won}% de descuento!</p>
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      document.getElementById('productos')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="mt-3 h-13 w-full rounded-2xl bg-[#0B0D12] text-base font-extrabold text-white cursor-pointer"
                  >
                    Ver ofertas
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
