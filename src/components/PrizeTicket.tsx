import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { claimSticker, stickerDate, type Sticker } from '../lib/sticker';
import type { Spin } from '../lib/ruleta';
import type { ProductItem } from '../types';
import { getEffectiveOffer } from '../utils/productTheme';

const CONFETTI = ['#FFC53D', '#D1116B', '#007A94', '#98FF00'];

export function PrizeTicket({
  spin,
  products,
  onAdd,
  onClose,
}: {
  spin: Spin;
  products: ProductItem[];
  onAdd: (product: ProductItem) => void;
  onClose: () => void;
}) {
  const [sticker, setSticker] = useState<Sticker | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    claimSticker().then(setSticker);
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const left = Math.max(0, Math.round((spin.expiresAt - now) / 1000));
  const clock = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  const reyes = now < new Date(2027, 0, 7).getTime();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Tu premio"
      className="fixed inset-0 z-[80] flex overflow-y-auto bg-black/75 p-3 transition-opacity duration-200 starting:opacity-0"
    >
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden motion-reduce:hidden">
        {Array.from({ length: 24 }, (_, i) => (
          <span
            key={i}
            ref={(el) => {
              el?.animate(
                [
                  { transform: 'translateY(-10vh) rotate(0deg)' },
                  { transform: `translateY(105vh) rotate(${360 + i * 40}deg)` },
                ],
                { duration: 1800 + (i % 5) * 300, delay: (i % 7) * 90, easing: 'ease-in', fill: 'both' }
              );
            }}
            className="absolute top-0 h-3 w-2 rounded-sm"
            style={{ left: `${(i * 41) % 100}%`, background: CONFETTI[i % CONFETTI.length] }}
          />
        ))}
      </div>

      <div className="relative m-auto w-full max-w-sm rounded-3xl bg-[#FFF4D6] p-5 text-center text-[#0B0D12] transition-[scale] duration-200 ease-[cubic-bezier(.23,1,.32,1)] starting:scale-95 motion-reduce:transition-none">
        <button
          type="button"
          onClick={onClose}
          autoFocus
          aria-label="Cerrar"
          className="absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/5 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
        {reyes && <p className="text-xs font-bold text-[#9D0D50]">👑 Los Reyes llegaron temprano</p>}
        <h2 className="mt-1 px-8 font-display text-2xl font-extrabold leading-tight">¡Te ganaste un {spin.pct}%!</h2>
        <p className="mt-1 text-sm font-bold tabular-nums text-[#D1116B]">Se autodestruye en {clock} ⏳</p>
        <p className="mt-1 text-xs italic text-[#475467]">Tu yo del futuro quiere ese antojo. No lo decepciones.</p>

        <ul className="mt-3 space-y-2 text-left">
          {products.map((product) => (
            <li key={product.id} className="flex items-center gap-3 rounded-2xl bg-white p-2">
              {product.image && <img src={product.image} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold">{product.title}</p>
                <p className="flex flex-wrap items-baseline gap-x-1.5">
                  <span className="text-base font-extrabold tabular-nums text-[#D1116B]">{getEffectiveOffer(product).label}</span>
                  <span className="text-[11px] text-gray-500 line-through">{product.priceLabel}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onAdd(product)}
                aria-label={`Agregar ${product.title}`}
                className="h-10 shrink-0 rounded-full bg-[#0B0D12] px-3 text-xs font-bold text-white active:scale-95 cursor-pointer"
              >
                Agregar
              </button>
            </li>
          ))}
        </ul>

        {sticker && (
          <div className="mt-3 rounded-2xl border-2 border-dashed border-[#B7791F] bg-white p-3">
            <p className="text-xs font-bold">🎁 Tu sticker de regalo</p>
            <p className="my-0.5 select-all font-mono text-xl font-extrabold tracking-wider">{sticker.code}</p>
            <p className="text-[11px] text-[#475467]">
              Canjéalo con tu pedido hasta el {stickerDate(sticker.expiresAt)}. Uno por dispositivo.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
