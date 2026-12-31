import { useEffect, useState } from 'react';
import { Heart, Plus } from 'lucide-react';
import type { ProductItem, PromoConfig, ProductId, UserDiscountSession } from '../types';
import { computeProductPrice } from '../utils/pricing';

const PAGE = 15;

interface Props {
  products: ProductItem[];
  favorites: string[];
  promoConfig: PromoConfig;
  activeDiscountSession: UserDiscountSession | null | undefined;
  nowMs: number;
  resetKey: string;
  onToggleFavorite: (id: ProductId) => void;
  onOpenProduct: (id: ProductId) => void;
  onQuickAdd: (product: ProductItem, sourceRect?: DOMRect | null) => void;
}

/** Catálogo en cuadrícula para computadora: muchos productos a la vista y sin animaciones pesadas. */
export function ProductDesktopGrid(props: Props) {
  const { products, favorites, promoConfig, activeDiscountSession, nowMs } = props;
  const [shown, setShown] = useState(PAGE);
  useEffect(() => setShown(PAGE), [props.resetKey]);

  return (
    <>
      <ul className="grid grid-cols-3 gap-5 xl:grid-cols-4 2xl:grid-cols-5">
        {products.slice(0, shown).map((product) => {
          const price = computeProductPrice(product, promoConfig, activeDiscountSession, nowMs);
          const favorite = favorites.includes(product.id);
          return (
            <li
              key={product.id}
              className="group relative flex flex-col overflow-hidden rounded-2xl border theme-card"
            >
              <button type="button" onClick={() => props.onOpenProduct(product.id)} className="text-left cursor-pointer">
                <span className="block aspect-[4/5] overflow-hidden bg-gray-100">
                  {product.image && (
                    <img
                      src={product.image}
                      alt={product.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  )}
                </span>
                <span className="block px-4 pt-3">
                  <span className="line-clamp-2 min-h-[2.5rem] text-sm font-bold theme-text">{product.title}</span>
                  <span className="mt-1 flex items-baseline gap-2">
                    <span className="font-display text-xl font-extrabold tabular-nums theme-text">
                      {price.hasDiscount ? price.finalLabel : price.baseLabel}
                    </span>
                    {price.hasDiscount && (
                      <>
                        <span className="text-xs tabular-nums text-gray-500 line-through">{price.baseLabel}</span>
                        <span className="rounded-md bg-[#FCE7F1] px-1.5 py-0.5 text-[11px] font-extrabold text-[#9D0D50]">
                          -{price.discountPct}%
                        </span>
                      </>
                    )}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={(e) =>
                  props.onQuickAdd(product, e.currentTarget.closest('li')?.querySelector('img')?.getBoundingClientRect())
                }
                className="m-4 mt-3 inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--site-btn-bg)] text-sm font-bold text-[var(--site-btn-text)] hover:bg-[var(--site-btn-hover)] cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Agregar
              </button>
              <button
                type="button"
                onClick={() => props.onToggleFavorite(product.id)}
                aria-pressed={favorite}
                aria-label={`Favorito: ${product.title}`}
                className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#0B0D12] shadow cursor-pointer"
              >
                <Heart className={`h-4 w-4 ${favorite ? 'fill-[#D1116B] text-[#D1116B]' : ''}`} />
              </button>
            </li>
          );
        })}
      </ul>
      {shown < products.length && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE)}
          className="mx-auto mt-6 flex h-11 items-center rounded-full border theme-card px-6 text-sm font-bold theme-text cursor-pointer"
        >
          Ver más ({products.length - shown})
        </button>
      )}
    </>
  );
}
