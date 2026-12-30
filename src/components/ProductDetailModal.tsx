import { ZoomButton } from './PhotoZoom';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import {
  ArrowLeft,
  Check,
  Clock,
  Heart,
  Image as ImageIcon,
  Minus,
  Plus,
  Share2,
  Upload,
  X,
} from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import type { CartItem, ProductId, ProductItem, PromoConfig, UserDiscountSession } from '../types';
import {
  computeProductPrice,
  DEFAULT_PROMO_CONFIG,
  formatCountdown,
} from '../utils/pricing';
import { getColorBaseHex, getProductTint } from '../utils/productTheme';

interface ProductDetailModalProps {
  open: boolean;
  product: ProductItem | null;
  initialOption?: string | null;
  allProducts?: ProductItem[];
  isFavorite: boolean;
  promoConfig?: PromoConfig;
  activeDiscountSession?: UserDiscountSession | null;
  nowMs?: number;
  onToggleFavorite: (id: ProductId) => void;
  onClose: () => void;
  onAddToCart: (item: CartItem, sourceRect?: DOMRect | null) => void;
  onCustomizeWithDesign: (productId: ProductId) => void;
  onSelectProduct?: (id: ProductId) => void;
}

export function ProductDetailModal({
  open,
  product,
  initialOption = null,
  allProducts = [],
  isFavorite,
  promoConfig = DEFAULT_PROMO_CONFIG,
  activeDiscountSession = null,
  nowMs = Date.now(),
  onToggleFavorite,
  onClose,
  onAddToCart,
  onCustomizeWithDesign,
  onSelectProduct,
}: ProductDetailModalProps) {
  const [selectedOption, setSelectedOption] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [failedPhotos, setFailedPhotos] = useState<Record<string, boolean>>({});
  const [copiedShare, setCopiedShare] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const heroImgRef = useRef<HTMLImageElement | null>(null);
  const dragControls = useDragControls();
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 768
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useFocusTrap(open, dialogRef, onClose);

  useEffect(() => {
    if (!open || !product) return;
    const validInitial =
      initialOption && product.options.includes(initialOption)
        ? initialOption
        : product.options[0] ?? '';
    setSelectedOption(validInitial);
    setSelectedColor(product.colorBaseOptions?.[0] ?? '');
    setQuantity(Math.max(product.minQty, 1));
    setActiveImageIdx(0);
    setFailedPhotos({});
    setCopiedShare(false);
  }, [open, product, initialOption]);

  const handleShare = async () => {
    if (!product) return;
    const priceInfo = computeProductPrice(product, promoConfig, activeDiscountSession, nowMs);
    const text = `${product.title} — Desde ${priceInfo.finalLabel} en Ilumina Estudio.`;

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
    const safeQty = Math.max(product.minQty, Number.isFinite(quantity) ? quantity : 1);

    const newItem: CartItem = {
      id: `${product.id}-${Date.now()}`,
      productId: product.id,
      productTitle: product.title,
      // Always store precio_base; dynamic discounts are calculated on the fly
      priceFrom: product.priceFrom,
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

    onAddToCart(newItem, heroImgRef.current?.getBoundingClientRect() ?? null);
  };

  return (
    <AnimatePresence>
      {open && product && (() => {
        const tint = getProductTint(product);
        const priceInfo = computeProductPrice(product, promoConfig, activeDiscountSession, nowMs);
        const safeQty = Math.max(product.minQty, quantity);
        const unitEffective =
          priceInfo.source === 'manual_offer' || priceInfo.isDynamic
            ? priceInfo.finalPrice
            : priceInfo.basePrice;
        const unitTotal = unitEffective * safeQty;
        const baseTotal = priceInfo.basePrice * safeQty;
        const sessionRemaining =
          priceInfo.isDynamic && activeDiscountSession
            ? Math.max(0, activeDiscountSession.expiresAt - nowMs)
            : 0;
        const galleryImages = [
          product.image,
          ...(Array.isArray(product.gallery)
            ? product.gallery.filter((url) => typeof url === 'string' && url && url !== product.image)
            : []),
        ];
        const currentPhoto = galleryImages[activeImageIdx] ?? product.image;
        const relatedProducts = allProducts
          .filter((item) => item.id !== product.id)
          .sort((a, b) => {
            const aSame =
              a.sublimationGroup && a.sublimationGroup === product.sublimationGroup
                ? 0
                : a.badge === product.badge
                  ? 1
                  : 2;
            const bSame =
              b.sublimationGroup && b.sublimationGroup === product.sublimationGroup
                ? 0
                : b.badge === product.badge
                  ? 1
                  : 2;
            return aSame - bSame;
          })
          .slice(0, 3);

        return (
          <motion.div
            key="detail-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-[#0B0D12]/65 md:p-6 backdrop-blur-[2px]"
            onClick={onClose}
          >
            <motion.div
              ref={dialogRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-labelledby="product-detail-title"
              drag={isMobileViewport ? 'y' : false}
              dragControls={dragControls}
              dragListener={false}
              dragConstraints={{ top: 0, bottom: 0 }}
              dragElastic={{ top: 0.04, bottom: 0.55 }}
              onDragEnd={(_, info) => {
                if (isMobileViewport && (info.offset.y > 100 || info.velocity.y > 520)) {
                  onClose();
                }
              }}
              initial={{ opacity: 0, y: 44, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 36, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 360, damping: 32 }}
              className="glass-modal-sheet relative flex max-h-[94dvh] md:max-h-[88dvh] w-full max-w-[440px] md:max-w-[900px] flex-col md:flex-row overflow-hidden rounded-t-[34px] md:rounded-[32px] focus:outline-none"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Left Gallery Column on desktop / Top Hero Stage on mobile */}
              <div
                className="relative shrink-0 overflow-hidden md:flex md:w-[48%] md:flex-col md:justify-between md:border-r md:border-white/55 md:p-6"
                style={{ background: tint.canvasBg }}
              >
                {/* Floating top navigation: Back/Close (left) + Share & Heart (right) */}
                <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 pt-4 md:static md:px-0 md:pt-0">
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label={isMobileViewport ? 'Volver al catálogo' : 'Cerrar detalle'}
                    className="glass-overlay-pill inline-flex h-11 w-11 md:h-10 md:w-10 items-center justify-center rounded-full transition-transform active:scale-92 cursor-pointer"
                  >
                    {isMobileViewport ? (
                      <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                    ) : (
                      <X className="h-5 w-5" aria-hidden="true" />
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleShare}
                      aria-label="Copiar enlace del producto"
                      className="glass-overlay-pill inline-flex h-11 w-11 md:h-10 md:w-10 items-center justify-center rounded-full transition-transform active:scale-95 cursor-pointer"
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
                      aria-label={isFavorite ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                      aria-pressed={isFavorite}
                      className={`inline-flex h-11 w-11 md:h-10 md:w-10 items-center justify-center rounded-full border shadow-[0_10px_22px_-12px_rgba(11,13,18,0.38),inset_1px_1px_1px_rgba(255,255,255,0.35)] transition-colors cursor-pointer ${
                        isFavorite
                          ? 'border-transparent theme-accent-bg text-white'
                          : 'border-white/25 bg-[#0B0D12]/90 text-white hover:bg-[var(--site-accent)] backdrop-blur-xl'
                      }`}
                    >
                      <Heart
                        className={`h-4.5 w-4.5 ${isFavorite ? 'fill-white' : ''}`}
                        aria-hidden="true"
                      />
                    </motion.button>
                  </div>
                </div>

                {/* Main Hero Product Photo framed in subtle optical glass on desktop */}
                <div className="relative aspect-[4/3.4] md:aspect-[4/3.5] md:my-4 w-full overflow-hidden md:rounded-[26px] md:border md:border-white/75 md:bg-white/45 md:p-2 md:shadow-[0_22px_44px_-20px_rgba(15,23,42,0.28),inset_1.5px_1.5px_1px_rgba(255,255,255,0.92),inset_0_-4px_10px_-4px_rgba(15,23,42,0.08)] md:backdrop-blur-xl">
                  <div className="relative h-full w-full overflow-hidden md:rounded-[17px] md:outline md:outline-1 md:-outline-offset-1 md:outline-[var(--image-outline)]">
                    {failedPhotos[currentPhoto] ? (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-white/60 p-6 text-center text-[#344054]">
                        <ImageIcon className="h-8 w-8 opacity-50" aria-hidden="true" />
                        <span className="text-xs font-semibold">{product.title}</span>
                      </div>
                    ) : (
                      <>
                      <img
                        ref={heroImgRef}
                        src={currentPhoto}
                        alt={product.imageAlt}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedPhotos((prev) => ({ ...prev, [currentPhoto]: true }))
                        }
                        className="h-full w-full object-cover"
                      />
                      <ZoomButton src={currentPhoto} alt={product.title} />
                      </>
                    )}
                    <span
                      aria-hidden="true"
                      className="glass-photo-sheen pointer-events-none hidden md:block absolute inset-0"
                    />
                  </div>
                  {/* Soft fade into bottom rounded sheet on mobile */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none md:hidden absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/18 to-transparent"
                  />
                </div>

                {/* Multi-photo thumbnail strip */}
                {galleryImages.length > 1 ? (
                  <div className="absolute bottom-9 left-4 right-4 z-20 flex items-center gap-2 md:static md:px-0">
                    {galleryImages.map((imgUrl, idx) => (
                      <button
                        key={`${imgUrl.slice(0, 32)}-${idx}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveImageIdx(idx);
                        }}
                        aria-label={`Ver imagen ${idx + 1} de ${product.title}`}
                        aria-pressed={activeImageIdx === idx}
                        className={`h-12 w-14 shrink-0 overflow-hidden rounded-xl border-2 outline outline-1 -outline-offset-1 outline-black/10 transition-all cursor-pointer ${
                          activeImageIdx === idx
                            ? 'border-white shadow-[0_8px_18px_-8px_rgba(11,13,18,0.48),0_0_0_1.5px_#0B0D12] scale-[1.04]'
                            : 'border-white/75 opacity-75 hover:opacity-100'
                        }`}
                      >
                        {failedPhotos[imgUrl] ? (
                          <div className="flex h-full w-full items-center justify-center bg-white/75 text-[#475467]">
                            <ImageIcon className="h-4 w-4" aria-hidden="true" />
                          </div>
                        ) : (
                          <img
                            src={imgUrl}
                            alt={`${product.title} vista ${idx + 1}`}
                            onError={() =>
                              setFailedPhotos((prev) => ({ ...prev, [imgUrl]: true }))
                            }
                            className="h-full w-full object-cover"
                          />
                        )}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="hidden md:flex items-center justify-between text-xs font-semibold text-[#344054]">
                    <span>{tint.badgeText}</span>
                    <span>Arte revisado antes de producir</span>
                  </div>
                )}
              </div>

              {/* Right Purchase Column on desktop / Overlapping Sheet on mobile */}
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-transparent">
                <div className="flex-1 overflow-y-auto overscroll-contain">
                  <div className="relative -mt-7 md:mt-0 rounded-t-[30px] md:rounded-none bg-[var(--site-card)] md:bg-transparent px-4 sm:px-6 pt-5 pb-6 md:px-7 md:pt-7 space-y-5 shadow-[0_-12px_28px_-18px_rgba(11,13,18,0.22)] md:shadow-none">
                    {/* Swipe-down drag indicator handle (mobile only) */}
                    <div
                      onPointerDown={(e) => {
                        if (isMobileViewport) dragControls.start(e);
                      }}
                      className="md:hidden -mt-3 pb-2 pt-2 flex justify-center touch-none cursor-grab active:cursor-grabbing"
                    >
                      <span
                        aria-hidden="true"
                        className="block h-1.5 w-11 rounded-full bg-[var(--site-border)]"
                      />
                    </div>

                  {/* Title & metadata (single clear primary CTA stays sticky below) */}
                  <div className="min-w-0">
                    <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold theme-subtle">
                      <span
                        className="glass-tint-label font-bold"
                        style={
                          {
                            '--card-tint-text': tint.accentText,
                            '--card-tint-text-dark': tint.accentTextDark,
                          } as CSSProperties
                        }
                      >
                        {tint.badgeText}
                      </span>
                      <span aria-hidden="true" className="opacity-40">·</span>
                      <span className="inline-flex items-center gap-1">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            product.stock > 5 ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                          aria-hidden="true"
                        />
                        {product.stock > 0
                          ? `${product.stock} disponibles`
                          : 'Bajo pedido'}
                      </span>
                    </div>
                    <h2
                      id="product-detail-title"
                      className="font-display text-[24px] font-extrabold tracking-[-0.03em] leading-[1.1] theme-text"
                    >
                      {product.title}
                    </h2>
                  </div>

                  {/* Description */}
                  <p className="text-sm leading-relaxed theme-subtle">
                    {product.description} {product.helperNote}
                  </p>

                  {/* Single-row Price + Dynamic Discount Badge + Inline Quantity Stepper */}
                  <div className="glass-modal-price-box space-y-2 rounded-2xl px-3.5 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-display text-2xl font-extrabold tabular-nums leading-none ${
                            priceInfo.source === 'manual_offer' ? 'theme-accent' : 'theme-text'
                          }`}
                        >
                          {priceInfo.source === 'manual_offer'
                            ? priceInfo.finalLabel
                            : priceInfo.baseLabel}
                        </span>
                        {priceInfo.source === 'manual_offer' && (
                          <>
                            <span className="text-xs font-semibold tabular-nums theme-subtle line-through">
                              {priceInfo.baseLabel}
                            </span>
                            <span className="rounded-full theme-accent-bg px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-white">
                              -{priceInfo.discountPct}%
                            </span>
                          </>
                        )}
                        {priceInfo.isDynamic && (
                          <span className="text-[11px] font-bold tabular-nums theme-accent">
                            Con -{priceInfo.discountPct}%: {priceInfo.finalLabel}
                          </span>
                        )}
                      </div>

                    <div className="glass-capsule inline-flex items-center rounded-full">
                      <button
                        type="button"
                        onClick={() =>
                          setQuantity((q) => Math.max(product.minQty, q - 1))
                        }
                        aria-label="Reducir cantidad"
                        className="inline-flex h-11 w-11 md:h-9 md:w-9 items-center justify-center rounded-l-full glass-ink transition-opacity hover:opacity-70 cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span
                        aria-label="Cantidad seleccionada"
                        className="min-w-7 text-center text-sm font-extrabold tabular-nums glass-ink"
                      >
                        {safeQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(5000, q + 1))}
                        aria-label="Aumentar cantidad"
                        className="inline-flex h-11 w-11 md:h-9 md:w-9 items-center justify-center rounded-r-full glass-ink transition-opacity hover:opacity-70 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    </div>
                    {priceInfo.isDynamic && sessionRemaining > 0 && (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/60 bg-[#FCE7F1]/82 px-3 py-1.5 text-[11px] font-bold text-[#960D50] shadow-[inset_0_1px_0_rgba(255,255,255,0.78)] backdrop-blur-md">
                        <span>{promoConfig.message}</span>
                        <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          <span>{formatCountdown(sessionRemaining)}</span>
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Quick quantity presets */}
                  <div className="flex flex-wrap gap-2">
                    {product.quickQuantities.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        aria-pressed={safeQty === preset}
                        onClick={() => setQuantity(preset)}
                        className={`min-h-[44px] sm:min-h-0 rounded-full px-3.5 sm:px-3 py-1.5 text-xs font-bold tabular-nums transition-all cursor-pointer ${
                          safeQty === preset
                            ? 'glass-capsule--active'
                            : 'glass-capsule glass-ink-muted hover:text-[var(--glass-ink)]'
                        }`}
                      >
                        {preset} {product.shortUnit}
                      </button>
                    ))}
                  </div>

                  {/* Color Base Swatches */}
                  {product.colorBaseOptions && product.colorBaseOptions.length > 0 && (
                    <div>
                      <span className="block text-xs font-extrabold uppercase tracking-[0.05em] theme-subtle mb-2">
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
                              className={`inline-flex min-h-[44px] sm:min-h-0 items-center gap-2 rounded-full px-3.5 sm:px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                                isSelected
                                  ? 'glass-capsule--active'
                                  : 'glass-capsule glass-ink-muted'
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
                    <span className="block text-xs font-extrabold uppercase tracking-[0.05em] theme-subtle mb-2">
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
                            className={`min-h-[44px] sm:min-h-0 rounded-full px-4 sm:px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                              isSelected
                                ? 'glass-capsule--active'
                                : 'glass-capsule glass-ink-muted'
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
                      className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--site-border)] bg-[var(--site-surface)]/50 px-4 py-2.5 text-xs font-bold theme-text transition-colors hover:border-[var(--site-accent)] hover:text-[var(--site-accent)] cursor-pointer"
                    >
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>Subir mi diseño (PNG, SVG o PDF)</span>
                    </button>

                    {/* Related products strip to keep shopping flow effortless */}
                    {relatedProducts.length > 0 && onSelectProduct && (
                      <div className="border-t border-[var(--site-border)] pt-4">
                        <p className="mb-2.5 text-xs font-extrabold uppercase tracking-[0.05em] theme-subtle">
                          También te puede interesar
                        </p>
                        <div className="-mx-4 px-4 sm:mx-0 sm:px-0 flex overflow-x-auto snap-x snap-mandatory gap-2.5 pb-2 pt-0.5 no-scrollbar sm:grid sm:grid-cols-3 sm:overflow-visible sm:pb-0">
                          {relatedProducts.map((rel) => {
                            const relPrice = computeProductPrice(
                              rel,
                              promoConfig,
                              activeDiscountSession,
                              nowMs
                            );
                            return (
                              <button
                                key={rel.id}
                                type="button"
                                onClick={() => onSelectProduct(rel.id)}
                                className="glass-mini-card group flex w-[42vw] max-w-[162px] shrink-0 snap-start sm:w-auto sm:max-w-none min-w-0 flex-col overflow-hidden rounded-[18px] p-1.5 text-left transition-transform duration-200 hover:-translate-y-0.5 cursor-pointer"
                              >
                                <div className="glass-product-stage relative aspect-[4/3] w-full overflow-hidden rounded-[11px] bg-white">
                                  <img
                                    src={rel.image}
                                    alt={rel.title}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                  />
                                  <span aria-hidden="true" className="glass-photo-sheen pointer-events-none absolute inset-0" />
                                </div>
                                <span className="mt-1.5 truncate px-0.5 text-[11px] font-bold glass-ink">
                                  {rel.title}
                                </span>
                                <span
                                  className={`px-0.5 text-[11px] font-extrabold tabular-nums ${
                                    relPrice.source === 'manual_offer'
                                      ? 'theme-accent'
                                      : 'glass-ink'
                                  }`}
                                >
                                  {relPrice.source === 'manual_offer'
                                    ? relPrice.finalLabel
                                    : relPrice.baseLabel}
                                </span>
                                {relPrice.isDynamic && (
                                  <span className="px-0.5 text-[10px] font-bold tabular-nums theme-accent">
                                    Con -{relPrice.discountPct}%: {relPrice.finalLabel}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Sticky full-width primary pill button with iOS safe-area bottom inset */}
                <div className="glass-modal-footer safe-pb px-4 sm:px-6 pt-3.5 md:pb-5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={handleAdd}
                    className="inline-flex h-12.5 w-full items-center justify-center gap-2 rounded-full theme-accent-bg border border-white/25 px-6 text-sm font-extrabold text-white shadow-[0_14px_28px_-12px_rgba(209,17,107,0.72),inset_0_1px_0_rgba(255,255,255,0.35)] transition-opacity hover:opacity-92 cursor-pointer"
                  >
                    <span>
                      Agregar por RD${Math.round(unitTotal).toLocaleString('es-DO')}
                    </span>
                    {unitTotal < baseTotal && (
                      <span className="text-xs font-medium text-white/80 line-through tabular-nums">
                        RD${Math.round(baseTotal).toLocaleString('es-DO')}
                      </span>
                    )}
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        );
      })()}
    </AnimatePresence>
  );
}
