import { ZoomButton } from './PhotoZoom';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  Heart,
  Minus,
  Plus,
  Share2,
  ShoppingBag,
  Upload,
} from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import type { CartItem, ProductId, ProductItem } from '../types';
import {
  getColorBaseHex,
  getEffectiveOffer,
  getProductTint,
} from '../utils/productTheme';

interface ProductDetailModalProps {
  open: boolean;
  product: ProductItem | null;
  isFavorite: boolean;
  onToggleFavorite: (id: ProductId) => void;
  onClose: () => void;
  onAddToCart: (item: CartItem) => void;
  onCustomizeWithDesign: (productId: ProductId) => void;
}

export function ProductDetailModal({
  open,
  product,
  isFavorite,
  onToggleFavorite,
  onClose,
  onAddToCart,
  onCustomizeWithDesign,
}: ProductDetailModalProps) {
  const [selectedOption, setSelectedOption] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [copiedShare, setCopiedShare] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);

  useFocusTrap(open, dialogRef, onClose);

  useEffect(() => {
    if (!open || !product) return;
    setSelectedOption(product.options[0] ?? '');
    setSelectedColor(product.colorBaseOptions?.[0] ?? '');
    setQuantity(Math.max(product.minQty, 1));
    setCopiedShare(false);
  }, [open, product]);

  const handleShare = async () => {
    if (!product) return;
    const eff = getEffectiveOffer(product);
    const text = `${product.title} — Desde ${eff.label} en Ilumina Estudio.`;

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(`${text} ${window.location.href}`);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 2000);
        return;
      }
    } catch {
      // Fallback below
    }

    try {
      const temp = document.createElement('textarea');
      temp.value = `${text} ${window.location.href}`;
      document.body.appendChild(temp);
      temp.select();
      document.execCommand('copy');
      document.body.removeChild(temp);
      setCopiedShare(true);
      window.setTimeout(() => setCopiedShare(false), 2000);
    } catch {
      // Ignore copy failure
    }
  };

  const handleAdd = () => {
    if (!product) return;
    const eff = getEffectiveOffer(product);
    const safeQty = Math.max(product.minQty, Number.isFinite(quantity) ? quantity : 1);

    const newItem: CartItem = {
      id: `${product.id}-${Date.now()}`,
      productId: product.id,
      productTitle: product.title,
      priceFrom: eff.price,
      option: selectedOption || product.options[0] || 'Estándar',
      colorBase: product.colorBaseOptions
        ? selectedColor || product.colorBaseOptions[0] || null
        : null,
      quantity: safeQty,
      unitLabel: product.unitLabel,
      colorHex: product.colorHex,
      fileName: null,
      fileType: null,
      previewDataUrl: null,
      notes: '',
    };

    onAddToCart(newItem);
  };

  return (
    <AnimatePresence>
      {open && product && (() => {
        const tint = getProductTint(product);
        const eff = getEffectiveOffer(product);
        const safeQty = Math.max(product.minQty, quantity);
        const unitTotal = eff.price * safeQty;
        const discountPct =
          eff.hasOffer && product.priceFrom > eff.price
            ? Math.round(((product.priceFrom - eff.price) / product.priceFrom) * 100)
            : null;

        return (
          <motion.div
            key="detail-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0B0D12]/65 sm:p-5 backdrop-blur-[2px]"
            onClick={onClose}
          >
            <motion.div
              ref={dialogRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-labelledby="product-detail-title"
              initial={{ opacity: 0, y: 36, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 24, scale: 0.98 }}
              transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
              className="relative flex max-h-[95dvh] pb-[env(safe-area-inset-bottom,0px)] w-full max-w-[440px] flex-col overflow-hidden rounded-t-[34px] sm:rounded-[34px] bg-white shadow-2xl focus:outline-none"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Scrollable content area */}
              <div className="flex-1 overflow-y-auto">
                {/* Full-bleed soft-tinted product hero stage (matches reference right screen) */}
                <div
                  className="relative overflow-hidden pb-8"
                  style={{ background: tint.canvasBg }}
                >
                  {/* Floating top navigation: Back (left) + Share & Heart (right) */}
                  <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 pt-4">
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Volver al catálogo"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#0B0D12] shadow-sm backdrop-blur-xs transition-transform active:scale-95 hover:bg-white cursor-pointer"
                    >
                      <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                    </button>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleShare}
                        aria-label="Copiar enlace del producto"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[#0B0D12] shadow-sm backdrop-blur-xs transition-transform active:scale-95 hover:bg-white cursor-pointer"
                      >
                        {copiedShare ? (
                          <Check className="h-4 w-4 text-[#007A94]" aria-hidden="true" />
                        ) : (
                          <Share2 className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.82 }}
                        onClick={() => onToggleFavorite(product.id)}
                        aria-label={
                          isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'
                        }
                        aria-pressed={isFavorite}
                        className={`inline-flex h-10 w-10 items-center justify-center rounded-full shadow-sm transition-colors cursor-pointer ${
                          isFavorite
                            ? 'theme-accent-bg text-white'
                            : 'bg-[#0B0D12] text-white hover:bg-[#D1116B]'
                        }`}
                      >
                        <Heart
                          className={`h-4.5 w-4.5 ${isFavorite ? 'fill-white' : ''}`}
                          aria-hidden="true"
                        />
                      </motion.button>
                    </div>
                  </div>

                  {/* Hero Product Photo */}
                  <div className="relative aspect-[4/3.6] w-full overflow-hidden">
                    <img
                      src={product.image}
                      alt={product.imageAlt}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <ZoomButton src={product.image} alt={product.title} />
                    {/* Soft fade into bottom rounded sheet */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/18 to-transparent"
                    />
                  </div>
                </div>

                {/* Overlapping Rounded White Product Sheet (matches right screen of reference) */}
                <div className="relative -mt-7 rounded-t-[30px] bg-white px-6 pt-5 pb-6 space-y-5 shadow-[0_-12px_28px_-18px_rgba(11,13,18,0.22)]">
                  {/* Small drag indicator pill */}
                  <span
                    aria-hidden="true"
                    className="mx-auto block h-1 w-10 rounded-full bg-gray-200 -mt-1 mb-2"
                  />

                  {/* Title + quick-add circular ShoppingBag button */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="mb-1 flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-[#F4F5F7] px-2.5 py-0.5 text-[10px] font-extrabold tracking-[0.04em] uppercase text-[#0B0D12]">
                          {tint.badgeText}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#475467]">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              product.stock > 5 ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                            aria-hidden="true"
                          />
                          {product.stock > 0
                            ? `${product.stock} disp.`
                            : 'Bajo pedido'}
                        </span>
                      </div>
                      <h2
                        id="product-detail-title"
                        className="font-display text-[24px] font-extrabold tracking-[-0.03em] leading-[1.1] text-[#0B0D12]"
                      >
                        {product.title}
                      </h2>
                    </div>

                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.88 }}
                      onClick={handleAdd}
                      aria-label={`Agregar rápido ${product.title}`}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full theme-accent-bg text-white shadow-[0_10px_22px_-10px_rgba(209,17,107,0.7)] cursor-pointer"
                    >
                      <ShoppingBag className="h-5 w-5" aria-hidden="true" />
                    </motion.button>
                  </div>

                  {/* Description */}
                  <p className="text-sm leading-relaxed text-[#475467]">
                    {product.description} {product.helperNote}
                  </p>

                  {/* Single-row Price + Discount Pill + Inline Quantity Stepper (matches reference!) */}
                  <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#FAFAFB] border border-gray-100 px-3.5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="font-display text-2xl font-extrabold tabular-nums leading-none"
                        style={{ color: eff.hasOffer ? '#D1116B' : '#0B0D12' }}
                      >
                        {eff.label}
                      </span>
                      {eff.hasOffer && (
                        <>
                          <span className="rounded-full bg-[#D1116B] px-2 py-0.5 text-[10px] font-extrabold tabular-nums text-white">
                            {discountPct !== null && discountPct > 0
                              ? `-${discountPct}%`
                              : 'Oferta'}
                          </span>
                          <span className="text-xs font-semibold tabular-nums text-gray-400 line-through">
                            {product.priceLabel}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="inline-flex items-center rounded-full bg-white border border-gray-200 shadow-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setQuantity((q) => Math.max(product.minQty, q - 1))
                        }
                        aria-label="Reducir cantidad"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-l-full text-[#0B0D12] hover:bg-gray-100 cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span
                        aria-label="Cantidad seleccionada"
                        className="min-w-7 text-center text-sm font-extrabold tabular-nums text-[#0B0D12]"
                      >
                        {safeQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(5000, q + 1))}
                        aria-label="Aumentar cantidad"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-r-full text-[#0B0D12] hover:bg-gray-100 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Quick quantity presets */}
                  <div className="flex flex-wrap gap-1.5">
                    {product.quickQuantities.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setQuantity(preset)}
                        className={`rounded-full border px-3 py-1 text-[11px] font-bold tabular-nums transition-colors cursor-pointer ${
                          safeQty === preset
                            ? 'border-[#D1116B] bg-[#D1116B]/10 text-[#D1116B]'
                            : 'border-gray-200 bg-white text-[#475467] hover:border-gray-400'
                        }`}
                      >
                        {preset} {product.shortUnit}
                      </button>
                    ))}
                  </div>

                  {/* Color Base Swatches */}
                  {product.colorBaseOptions && product.colorBaseOptions.length > 0 && (
                    <div>
                      <span className="block text-xs font-extrabold uppercase tracking-[0.05em] text-[#475467] mb-2">
                        Color base
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {product.colorBaseOptions.map((colorLabel) => {
                          const isSelected = selectedColor === colorLabel;
                          const swatchBg = getColorBaseHex(colorLabel);
                          return (
                            <button
                              key={colorLabel}
                              type="button"
                              onClick={() => setSelectedColor(colorLabel)}
                              aria-pressed={isSelected}
                              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                                isSelected
                                  ? 'border-[#0B0D12] bg-[#0B0D12] text-white'
                                  : 'border-gray-200 bg-white text-[#344054] hover:border-gray-400'
                              }`}
                            >
                              <span
                                className="h-4 w-4 rounded-full border border-black/15"
                                style={{ background: swatchBg }}
                                aria-hidden="true"
                              />
                              <span>{colorLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Option Pills */}
                  <div>
                    <span className="block text-xs font-extrabold uppercase tracking-[0.05em] text-[#475467] mb-2">
                      {product.optionLabel}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {product.options.map((opt) => {
                        const isSelected = selectedOption === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setSelectedOption(opt)}
                            aria-pressed={isSelected}
                            className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-[#0B0D12] bg-[#0B0D12] text-white'
                                : 'border-gray-200 bg-white text-[#344054] hover:border-[#0B0D12]/40'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Direct upload artwork shortcut */}
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onCustomizeWithDesign(product.id);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-gray-300 bg-[#FAFAFB] px-4 py-2.5 text-xs font-bold text-[#0B0D12] transition-colors hover:border-[#D1116B] hover:text-[#D1116B] cursor-pointer"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>Subir mi diseño (PNG, SVG o PDF)</span>
                  </button>
                </div>
              </div>

              {/* Sticky full-width primary pill button (matches "Buy for $85" in reference!) */}
              <div className="border-t border-gray-100 bg-white px-6 py-4">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={handleAdd}
                  className="inline-flex h-12.5 w-full items-center justify-center gap-2 rounded-full theme-accent-bg px-6 text-sm font-extrabold text-white shadow-[0_14px_28px_-12px_rgba(209,17,107,0.72)] transition-opacity hover:opacity-92 cursor-pointer"
                >
                  <span>
                    Agregar por RD${Math.round(unitTotal).toLocaleString('es-DO')}
                  </span>
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        );
      })()}
    </AnimatePresence>
  );
}
