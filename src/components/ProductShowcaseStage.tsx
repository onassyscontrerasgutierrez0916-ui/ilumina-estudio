import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Plus,
} from 'lucide-react';
import type { ProductId, ProductItem, PromoConfig, UserDiscountSession } from '../types';
import {
  computeProductPrice,
  DEFAULT_PROMO_CONFIG,
} from '../utils/pricing';
import { getProductTint } from '../utils/productTheme';

interface ProductShowcaseStageProps {
  products: ProductItem[];
  favorites: string[];
  promoConfig?: PromoConfig;
  activeDiscountSession?: UserDiscountSession | null;
  nowMs?: number;
  resetKey?: string;
  onToggleFavorite: (id: ProductId) => void;
  onOpenProduct: (id: ProductId, initialOption?: string | null) => void;
  onQuickAdd: (
    product: ProductItem,
    sourceRect?: DOMRect | null,
    selectedOption?: string | null
  ) => void;
}

interface StageTheme {
  key: string;
  background: string;
  orbColor: string;
  shadowColor: string;
  chipText: string;
}

/* Choreographed motion constants — spring response & physical feel
 * Drag tracks 1:1 with pointer after 8px horizontal intent lock.
 * Release projects momentum (dx + vx * 0.18s) and hands off velocity to settle cleanly.
 */
const SLIDE_SPAN_FALLBACK = 340;
const INTENT_LOCK_PX = 8;
const COMMIT_RATIO = 0.22;
const COMMIT_PROJECTED_PX = 76;
const SLIDE_EASE = [0.32, 0.72, 0, 1] as const;
const COMMIT_SPRING = { type: 'spring' as const, stiffness: 310, damping: 32, mass: 0.9 };
const RETURN_SPRING = { type: 'spring' as const, stiffness: 380, damping: 34, mass: 0.85 };

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function getStageTheme(product: ProductItem, index: number): StageTheme {
  const hex = product.colorHex.toUpperCase();
  const badgeUpper = product.badge.toUpperCase();
  const seed = hashString(product.id) + index;

  // Varied mineral/editorial palettes per family so consecutive items always shift mood
  const magentaPalettes = [
    {
      background: 'radial-gradient(64% 74% at 52% 46%, #B13068 0%, #741B43 55%, #340C1F 100%)',
      orbColor: 'rgba(255, 200, 226, 0.22)',
      shadowColor: 'rgba(22, 4, 14, 0.58)',
    },
    {
      background: 'radial-gradient(64% 74% at 52% 46%, #8F326F 0%, #5B1C49 55%, #270B22 100%)',
      orbColor: 'rgba(244, 198, 255, 0.2)',
      shadowColor: 'rgba(20, 4, 20, 0.58)',
    },
    {
      background: 'radial-gradient(64% 74% at 52% 46%, #B54354 0%, #752534 55%, #340E18 100%)',
      orbColor: 'rgba(255, 206, 208, 0.2)',
      shadowColor: 'rgba(26, 6, 10, 0.58)',
    },
  ];

  const amberPalettes = [
    {
      background: 'radial-gradient(64% 74% at 52% 46%, #C57420 0%, #834410 55%, #381805 100%)',
      orbColor: 'rgba(255, 228, 160, 0.24)',
      shadowColor: 'rgba(28, 10, 2, 0.58)',
    },
    {
      background: 'radial-gradient(64% 74% at 52% 46%, #B85B25 0%, #773612 55%, #331305 100%)',
      orbColor: 'rgba(255, 214, 170, 0.22)',
      shadowColor: 'rgba(28, 8, 2, 0.58)',
    },
    {
      background: 'radial-gradient(64% 74% at 52% 46%, #9F7624 0%, #684912 55%, #2D1F05 100%)',
      orbColor: 'rgba(255, 236, 176, 0.2)',
      shadowColor: 'rgba(24, 14, 2, 0.58)',
    },
  ];

  const cyanPalettes = [
    {
      background: 'radial-gradient(64% 74% at 52% 46%, #1C7C92 0%, #104D5E 55%, #07222A 100%)',
      orbColor: 'rgba(182, 240, 252, 0.2)',
      shadowColor: 'rgba(3, 18, 24, 0.58)',
    },
    {
      background: 'radial-gradient(64% 74% at 52% 46%, #246D8A 0%, #154358 55%, #091E29 100%)',
      orbColor: 'rgba(188, 228, 255, 0.2)',
      shadowColor: 'rgba(4, 16, 26, 0.58)',
    },
    {
      background: 'radial-gradient(64% 74% at 52% 46%, #1E7D78 0%, #114D4A 55%, #072322 100%)',
      orbColor: 'rgba(180, 244, 232, 0.2)',
      shadowColor: 'rgba(3, 18, 18, 0.58)',
    },
    {
      background: 'radial-gradient(64% 74% at 52% 46%, #3D5E86 0%, #243955 55%, #0E1929 100%)',
      orbColor: 'rgba(202, 222, 255, 0.19)',
      shadowColor: 'rgba(6, 12, 24, 0.58)',
    },
  ];

  if (hex === '#EE3B88' || hex === '#D1116B' || badgeUpper.includes('BORDADO')) {
    const p = magentaPalettes[seed % magentaPalettes.length];
    return {
      key: `magenta-${seed % magentaPalettes.length}-${product.id}`,
      ...p,
      chipText: 'Bordado de precisión',
    };
  }

  if (hex === '#FFD13B' || badgeUpper.includes('DTF')) {
    const p = amberPalettes[seed % amberPalettes.length];
    return {
      key: `amber-${seed % amberPalettes.length}-${product.id}`,
      ...p,
      chipText: 'Color vibrante DTF',
    };
  }

  const p = cyanPalettes[seed % cyanPalettes.length];
  return {
    key: `cyan-${seed % cyanPalettes.length}-${product.id}`,
    ...p,
    chipText: 'Sublimación nítida',
  };
}

function getShortOptionLabel(opt: string): string {
  const trimmed = opt.trim().replace(/\s+/g, ' ');
  if (trimmed.length <= 6) return trimmed;
  const firstToken = trimmed.split(/[\s/(,-]/)[0];
  if (firstToken && firstToken.length <= 6) return firstToken;
  return trimmed.slice(0, 5).trim();
}

function rubberBand(offset: number, dimension: number): number {
  const sign = offset < 0 ? -1 : 1;
  const abs = Math.abs(offset);
  return sign * ((abs * dimension * 0.55) / (dimension + 0.55 * abs));
}

export function ProductShowcaseStage({
  products,
  favorites,
  promoConfig = DEFAULT_PROMO_CONFIG,
  activeDiscountSession = null,
  nowMs = Date.now(),
  resetKey,
  onToggleFavorite,
  onOpenProduct,
  onQuickAdd,
}: ProductShowcaseStageProps) {
  const prefersReducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [isDragging, setIsDragging] = useState(false);

  const stageViewportRef = useRef<HTMLDivElement | null>(null);
  const thumbRailRef = useRef<HTMLDivElement | null>(null);
  const dragControlsRef = useRef<{ stop: () => void } | null>(null);
  const wheelCooldownRef = useRef<number>(0);
  const transitioningRef = useRef<boolean>(false);
  const didDragMoveRef = useRef<boolean>(false);
  const stageSpanRef = useRef<number>(SLIDE_SPAN_FALLBACK);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    intent: 'undecided' | 'horizontal' | 'vertical';
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    intent: 'undecided',
  });

  // Live 1:1 horizontal motion values (GPU-composited transform only)
  const dragX = useMotionValue(0);
  const pointerTiltX = useMotionValue(0);
  const pointerTiltY = useMotionValue(0);

  // Derived physical transforms driven continuously by dragX
  const currentRotate = useTransform(dragX, [-340, 0, 340], [-7, 0, 7]);
  const currentScale = useTransform(dragX, [-340, 0, 340], [0.9, 1, 0.9]);
  const currentOpacity = useTransform(dragX, [-380, -240, 0, 240, 380], [0.35, 0.8, 1, 0.8, 0.35]);

  const prevX = useTransform(dragX, (v) => v - stageSpanRef.current);
  const prevScale = useTransform(dragX, [0, 340], [0.84, 1]);
  const prevRotate = useTransform(dragX, [0, 340], [-6, 0]);
  const prevOpacity = useTransform(dragX, [-40, 0, 90, 340], [0, 0.14, 0.72, 1]);

  const nextX = useTransform(dragX, (v) => v + stageSpanRef.current);
  const nextScale = useTransform(dragX, [-340, 0], [1, 0.84]);
  const nextRotate = useTransform(dragX, [-340, 0], [0, 6]);
  const nextOpacity = useTransform(dragX, [-340, -90, 0, 40], [1, 0.72, 0.14, 0]);

  // Background spotlight orb parallax & shadow response
  const orbParallaxX = useTransform(dragX, [-340, 0, 340], [-56, 0, 56]);
  const shadowScaleX = useTransform(dragX, [-340, 0, 340], [0.72, 1, 0.72]);
  const shadowOpacity = useTransform(dragX, [-340, 0, 340], [0.22, 0.52, 0.22]);

  const productCount = products.length;
  const safeIndex = productCount > 0 ? activeIndex % productCount : 0;

  // Keep slide span synced with container width
  useEffect(() => {
    const updateSpan = () => {
      const w = stageViewportRef.current?.clientWidth;
      if (w && w > 120) {
        stageSpanRef.current = Math.min(Math.max(w * 0.92, 260), 420);
      }
    };
    updateSpan();
    window.addEventListener('resize', updateSpan);
    return () => window.removeEventListener('resize', updateSpan);
  }, []);

  useEffect(() => {
    dragControlsRef.current?.stop();
    transitioningRef.current = false;
    dragX.set(0);
    setActiveIndex(0);
    setDirection(1);
    setSelectedOptionIdx(0);
  }, [productCount, resetKey, dragX]);

  useEffect(() => {
    setSelectedOptionIdx(0);
  }, [safeIndex]);

  // Keep active thumbnail centered inside the bounded horizontal rail (> 10 products)
  useEffect(() => {
    if (productCount <= 10) return;
    const rail = thumbRailRef.current;
    if (!rail) return;
    const activeBtn = rail.querySelector<HTMLElement>(`[data-thumb-idx="${safeIndex}"]`);
    if (!activeBtn) return;
    const targetLeft =
      activeBtn.offsetLeft - rail.clientWidth / 2 + activeBtn.clientWidth / 2;
    rail.scrollTo({
      left: Math.max(0, targetLeft),
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, [safeIndex, productCount, prefersReducedMotion]);

  const activeProduct = products[safeIndex] ?? null;
  const prevIndex = productCount > 1 ? (safeIndex - 1 + productCount) % productCount : safeIndex;
  const nextIndex = productCount > 1 ? (safeIndex + 1) % productCount : safeIndex;
  const prevProduct = productCount > 1 ? products[prevIndex] : null;
  const nextProduct = productCount > 1 ? products[nextIndex] : null;

  const commitSlide = useCallback(
    (delta: 1 | -1, velocity = 0) => {
      if (productCount <= 1) return;
      if (transitioningRef.current) {
        dragControlsRef.current?.stop();
      }
      setDirection(delta);

      if (prefersReducedMotion) {
        dragX.set(0);
        setActiveIndex((prev) => (prev + delta + productCount) % productCount);
        return;
      }

      const span = stageSpanRef.current;
      const targetX = delta === 1 ? -span : span;
      transitioningRef.current = true;
      dragControlsRef.current = animate(dragX, targetX, {
        ...COMMIT_SPRING,
        velocity,
        onComplete: () => {
          setActiveIndex((prev) => (prev + delta + productCount) % productCount);
          dragX.set(0);
          transitioningRef.current = false;
        },
      });
    },
    [productCount, prefersReducedMotion, dragX]
  );

  const settleHome = useCallback(
    (velocity = 0) => {
      dragControlsRef.current?.stop();
      transitioningRef.current = false;
      if (prefersReducedMotion) {
        dragX.set(0);
        return;
      }
      dragControlsRef.current = animate(dragX, 0, {
        ...RETURN_SPRING,
        velocity,
      });
    },
    [prefersReducedMotion, dragX]
  );

  const goToIndex = useCallback(
    (targetIdx: number) => {
      if (productCount <= 1 || targetIdx === safeIndex) return;
      const clamped = Math.max(0, Math.min(productCount - 1, targetIdx));
      dragControlsRef.current?.stop();
      transitioningRef.current = false;
      dragX.set(0);
      setDirection(clamped > safeIndex ? 1 : -1);
      setActiveIndex(clamped);
    },
    [productCount, safeIndex, dragX]
  );

  const handleStageKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      commitSlide(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      commitSlide(-1);
    }
  };

  // Horizontal trackpad / mouse-wheel gesture support without hijacking vertical scroll
  const handleStageWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    if (productCount <= 1) return;
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.25) return;
    if (Math.abs(event.deltaX) < 18) return;
    const now = performance.now();
    if (now < wheelCooldownRef.current) return;
    event.preventDefault();
    wheelCooldownRef.current = now + 420;
    commitSlide(event.deltaX > 0 ? 1 : -1);
  };

  // Pointer drag handlers with intent lock & 1:1 tracking
  const handleHeroPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragControlsRef.current?.stop();
    transitioningRef.current = false;
    didDragMoveRef.current = false;

    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      intent: 'undecided',
    };
  };

  const handleHeroPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;

    if (st.intent === 'undecided') {
      if (Math.abs(dx) < INTENT_LOCK_PX && Math.abs(dy) < INTENT_LOCK_PX) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        st.intent = 'horizontal';
        didDragMoveRef.current = true;
        setIsDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore capture failure on synthetic pointers
        }
      } else {
        st.intent = 'vertical';
        return;
      }
    }

    if (st.intent !== 'horizontal') return;

    const now = performance.now();
    const dt = Math.max(now - st.lastTime, 1);
    const instantVx = ((e.clientX - st.lastX) / dt) * 1000;
    st.velocityX = st.velocityX * 0.45 + instantVx * 0.55;
    st.lastX = e.clientX;
    st.lastTime = now;

    if (productCount <= 1) {
      dragX.set(rubberBand(dx, stageSpanRef.current));
    } else {
      dragX.set(dx);
    }
  };

  const finishDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;

    const wasHorizontal = st.intent === 'horizontal';
    const dx = dragX.get();
    const vx = st.velocityX;
    st.active = false;
    st.pointerId = null;
    st.intent = 'undecided';
    setIsDragging(false);

    if (wasHorizontal) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release failure
      }
      if (productCount > 1) {
        const span = stageSpanRef.current;
        const projected = dx + (vx / 1000) * 180;
        if (projected < -COMMIT_PROJECTED_PX || dx < -span * COMMIT_RATIO) {
          commitSlide(1, vx);
          return;
        }
        if (projected > COMMIT_PROJECTED_PX || dx > span * COMMIT_RATIO) {
          commitSlide(-1, vx);
          return;
        }
      }
      settleHome(vx);
    }
  };

  const handleStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || e.pointerType !== 'mouse' || isDragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    pointerTiltX.set(nx * 12);
    pointerTiltY.set(ny * 8);
  };

  const handleStagePointerLeave = () => {
    animate(pointerTiltX, 0, RETURN_SPRING);
    animate(pointerTiltY, 0, RETURN_SPRING);
  };

  const visibleOptions = useMemo(() => {
    if (!activeProduct) return [];
    return activeProduct.options.slice(0, 3);
  }, [activeProduct]);

  if (!activeProduct) return null;

  const tint = getProductTint(activeProduct);
  const stageTheme = getStageTheme(activeProduct, safeIndex);
  const priceInfo = computeProductPrice(
    activeProduct,
    promoConfig,
    activeDiscountSession,
    nowMs
  );
  const isFavorite = favorites.includes(activeProduct.id);
  const activeOptionLabel =
    visibleOptions[selectedOptionIdx] ?? activeProduct.options[0] ?? 'Estándar';
  const hasAnyDiscount = priceInfo.source === 'manual_offer' || priceInfo.isDynamic;
  const discountPct = hasAnyDiscount && priceInfo.discountPct > 0 ? priceInfo.discountPct : null;

  const copySlideVariants = {
    enter: (dir: number) =>
      prefersReducedMotion ? { opacity: 0 } : { y: dir * 12, opacity: 0 },
    center: { y: 0, opacity: 1 },
    exit: (dir: number) =>
      prefersReducedMotion ? { opacity: 0 } : { y: -dir * 10, opacity: 0 },
  };

  return (
    <div
      role="region"
      aria-roledescription="carrusel"
      aria-label="Presentación interactiva de productos"
      data-showcase-stage
      tabIndex={0}
      onKeyDown={handleStageKeyDown}
      onWheel={handleStageWheel}
      onPointerMove={handleStagePointerMove}
      onPointerLeave={handleStagePointerLeave}
      className="relative overflow-hidden rounded-[28px] sm:rounded-[34px] text-white b-shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--site-accent-2)] min-w-0"
    >
      {/* Smoothly crossfading per-product atmospheric backdrop */}
      <AnimatePresence initial={false}>
        <motion.div
          key={`stage-bg-${stageTheme.key}`}
          aria-hidden="true"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.6, ease: 'easeOut' }}
          className="pointer-events-none absolute inset-0"
          style={{ background: stageTheme.background }}
        />
      </AnimatePresence>

      {/* Parallax studio spotlight behind the floating product */}
      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { x: orbParallaxX }}
        className="pointer-events-none absolute left-1/2 top-[43%] h-[320px] w-[320px] sm:h-[460px] sm:w-[460px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-colors duration-700"
      >
        <div
          className="h-full w-full rounded-full transition-colors duration-700"
          style={{ background: stageTheme.orbColor }}
        />
      </motion.div>

      {/* Top micro bar: quiet category label + counter + quick actions */}
      <div className="relative z-20 flex items-center justify-between gap-3 px-4 pt-4 sm:px-7 sm:pt-6">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-semibold tracking-[0.09em] uppercase text-white/80 truncate">
            {tint.badgeText}
          </span>
          <span aria-hidden="true" className="text-white/35">·</span>
          <span className="text-[11px] font-semibold tabular-nums text-white/80 shrink-0">
            {String(safeIndex + 1).padStart(2, '0')} / {String(productCount).padStart(2, '0')}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickAdd(
                activeProduct,
                e.currentTarget
                  .closest('[data-showcase-stage]')
                  ?.querySelector<HTMLElement>('[data-stage-hero-photo]')
                  ?.getBoundingClientRect() ?? null,
                activeOptionLabel
              );
            }}
            aria-label={`Agregar ${activeProduct.title} (${activeOptionLabel}) al carrito`}
            title={`Agregar (${activeOptionLabel})`}
            className="inline-flex h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-white/24 bg-white/12 text-white backdrop-blur-md transition-colors hover:bg-white/22 active:scale-95 cursor-pointer"
          >
            <Plus className="h-4.5 w-4.5" strokeWidth={2.2} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(activeProduct.id);
            }}
            aria-label={
              isFavorite
                ? `Quitar ${activeProduct.title} de favoritos`
                : `Guardar ${activeProduct.title} en favoritos`
            }
            aria-pressed={isFavorite}
            className={`inline-flex h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-full border backdrop-blur-md transition-colors active:scale-95 cursor-pointer ${
              isFavorite
                ? 'border-white/50 bg-white text-[#11151D]'
                : 'border-white/24 bg-white/12 text-white hover:bg-white/22'
            }`}
          >
            <Heart
              className={`h-4 w-4 ${isFavorite ? 'fill-[#BF2668] text-[#BF2668]' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Main 3-column editorial spotlight layout */}
      <div className="relative z-10 grid grid-cols-1 items-center gap-4 px-4 pb-5 pt-2 sm:px-7 sm:pb-6 lg:grid-cols-12 lg:gap-4 lg:min-h-[430px]">
        {/* Left editorial column */}
        <div className="order-2 flex min-w-0 flex-col items-start lg:order-1 lg:col-span-4 lg:pr-4">
          {productCount > 1 && (
            <div className="mb-3.5 hidden items-center gap-2 lg:flex">
              <button
                type="button"
                onClick={() => commitSlide(-1)}
                aria-label="Producto anterior"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/26 bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/22 active:scale-95 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => commitSlide(1)}
                aria-label="Siguiente producto"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/26 bg-white/10 text-white backdrop-blur-sm transition-colors hover:bg-white/22 active:scale-95 cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          <div className="relative w-full min-w-0 overflow-hidden">
            <AnimatePresence mode="wait" custom={direction} initial={false}>
              <motion.div
                key={`copy-${activeProduct.id}`}
                custom={direction}
                variants={copySlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: SLIDE_EASE }}
              >
                <h3 className="font-display text-[clamp(1.65rem,5.2vw,2.55rem)] font-bold tracking-[-0.03em] leading-[1.04] text-white text-balance">
                  {activeProduct.title}
                </h3>

                <p className="mt-2.5 max-w-[34ch] text-xs sm:text-sm leading-relaxed text-white/82 line-clamp-3">
                  {activeProduct.description}
                </p>

                <div className="mt-4 sm:mt-5 flex flex-wrap items-center gap-2.5">
                  <motion.button
                    type="button"
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
                    onClick={() => onOpenProduct(activeProduct.id, activeOptionLabel)}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-white ps-5 pe-4 text-xs sm:text-sm font-semibold text-[#11151D] transition-colors hover:bg-white/92 cursor-pointer whitespace-nowrap"
                  >
                    <span>Ver opciones</span>
                    <ChevronRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                  </motion.button>

                  {productCount > 1 && (
                    <div className="flex items-center gap-2 lg:hidden">
                      <button
                        type="button"
                        onClick={() => commitSlide(-1)}
                        aria-label="Producto anterior"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/26 bg-white/10 text-white active:scale-95 transition-transform cursor-pointer"
                      >
                        <ChevronLeft className="h-4.5 w-4.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => commitSlide(1)}
                        aria-label="Siguiente producto"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/26 bg-white/10 text-white active:scale-95 transition-transform cursor-pointer"
                      >
                        <ChevronRight className="h-4.5 w-4.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Center finger-following floating product carousel track */}
        <div className="order-1 flex min-w-0 flex-col items-center justify-center lg:order-2 lg:col-span-5">
          <div
            ref={stageViewportRef}
            onPointerDown={handleHeroPointerDown}
            onPointerMove={handleHeroPointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            className={`relative flex w-full max-w-[380px] flex-col items-center select-none touch-pan-y ${
              productCount > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : ''
            }`}
          >
            <motion.div
              style={
                prefersReducedMotion
                  ? undefined
                  : { x: pointerTiltX, y: pointerTiltY }
              }
              className="relative flex h-[235px] sm:h-[300px] w-full items-center justify-center overflow-visible"
            >
              {/* Previous neighbor peeking from left when dragging right */}
              {prevProduct && (
                <motion.div
                  aria-hidden="true"
                  style={{
                    x: prevX,
                    scale: prefersReducedMotion ? 1 : prevScale,
                    rotate: prefersReducedMotion ? 0 : prevRotate,
                    opacity: prevOpacity,
                  }}
                  className="pointer-events-none absolute h-[212px] w-[252px] sm:h-[268px] sm:w-[318px] overflow-hidden rounded-[24px] shadow-[0_26px_48px_-20px_rgba(0,0,0,0.48)] ring-1 ring-white/18 will-change-transform"
                >
                  {failedImages[prevProduct.id] ? (
                    <div className="flex h-full w-full items-center justify-center bg-white/15 p-4 text-center text-sm font-semibold text-white">
                      {prevProduct.title}
                    </div>
                  ) : (
                    <img
                      src={prevProduct.image}
                      alt=""
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  )}
                </motion.div>
              )}

              {/* Active centered floating product (cleaner frameless rim) */}
              <motion.button
                key={`hero-${activeProduct.id}`}
                type="button"
                data-stage-hero-photo
                style={{
                  x: dragX,
                  scale: prefersReducedMotion ? 1 : currentScale,
                  rotate: prefersReducedMotion ? 0 : currentRotate,
                  opacity: currentOpacity,
                }}
                onClick={() => {
                  if (didDragMoveRef.current) return;
                  onOpenProduct(activeProduct.id, activeOptionLabel);
                }}
                aria-label={`Ver detalles de ${activeProduct.title}`}
                className="group relative z-10 h-[216px] w-[256px] sm:h-[274px] sm:w-[324px] overflow-hidden rounded-[24px] shadow-[0_30px_54px_-22px_rgba(0,0,0,0.52)] ring-1 ring-white/22 cursor-pointer will-change-transform"
              >
                {failedImages[activeProduct.id] ? (
                  <div className="flex h-full w-full items-center justify-center bg-white/15 p-4 text-center text-sm font-semibold text-white">
                    {activeProduct.title}
                  </div>
                ) : (
                  <img
                    src={activeProduct.image}
                    alt={activeProduct.imageAlt}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onError={() =>
                      setFailedImages((prev) => ({
                        ...prev,
                        [activeProduct.id]: true,
                      }))
                    }
                    className="img-edge h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                  />
                )}
                <span
                  aria-hidden="true"
                  className="glass-photo-sheen pointer-events-none absolute inset-0 opacity-45"
                />
              </motion.button>

              {/* Next neighbor peeking from right when dragging left */}
              {nextProduct && (
                <motion.div
                  aria-hidden="true"
                  style={{
                    x: nextX,
                    scale: prefersReducedMotion ? 1 : nextScale,
                    rotate: prefersReducedMotion ? 0 : nextRotate,
                    opacity: nextOpacity,
                  }}
                  className="pointer-events-none absolute h-[212px] w-[252px] sm:h-[268px] sm:w-[318px] overflow-hidden rounded-[24px] shadow-[0_26px_48px_-20px_rgba(0,0,0,0.48)] ring-1 ring-white/18 will-change-transform"
                >
                  {failedImages[nextProduct.id] ? (
                    <div className="flex h-full w-full items-center justify-center bg-white/15 p-4 text-center text-sm font-semibold text-white">
                      {nextProduct.title}
                    </div>
                  ) : (
                    <img
                      src={nextProduct.image}
                      alt=""
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  )}
                </motion.div>
              )}
            </motion.div>

            {/* Grounded elliptical contact shadow responding physically to drag */}
            <motion.div
              aria-hidden="true"
              style={{
                scaleX: prefersReducedMotion ? 1 : shadowScaleX,
                opacity: prefersReducedMotion ? 0.45 : shadowOpacity,
                background: stageTheme.shadowColor,
              }}
              className="mt-1 h-3.5 w-[56%] rounded-full blur-md"
            />

            <p className="mt-2.5 text-center text-[11px] font-medium tracking-[0.03em] text-white/76">
              {stageTheme.chipText}
              {productCount > 1 && (
                <span className="sm:hidden text-white/58"> · Desliza</span>
              )}
            </p>
          </div>
        </div>

        {/* Right price, clear discount badge, selectable options & peeking next thumbnail */}
        <div className="order-3 flex min-w-0 items-end justify-between gap-4 border-t border-white/14 pt-4 lg:flex-col lg:items-end lg:justify-between lg:self-stretch lg:border-t-0 lg:pt-2 lg:col-span-3">
          <div className="flex min-w-0 flex-col items-start lg:items-end">
            <AnimatePresence mode="wait" custom={direction} initial={false}>
              <motion.div
                key={`price-${activeProduct.id}`}
                custom={direction}
                variants={copySlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: prefersReducedMotion ? 0 : 0.22, ease: SLIDE_EASE }}
                className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 lg:flex-col lg:items-end lg:gap-1"
              >
                <span className="font-display text-2xl sm:text-[34px] font-bold tracking-[-0.03em] leading-none tabular-nums text-white">
                  {hasAnyDiscount ? priceInfo.finalLabel : priceInfo.baseLabel}
                </span>
                {hasAnyDiscount && (
                  <div className="flex items-center gap-2">
                    <span className="text-sm sm:text-base font-medium tabular-nums text-white/62 line-through">
                      {priceInfo.baseLabel}
                    </span>
                    {discountPct !== null && (
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#11151D]">
                        -{discountPct}%
                      </span>
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {visibleOptions.length > 0 && (
              <div className="mt-3 lg:mt-5 flex flex-col items-start lg:items-end gap-2">
                <span className="text-[11px] font-medium text-white/75 truncate max-w-[190px]">
                  {activeProduct.optionLabel}:{' '}
                  <strong className="font-semibold text-white">{activeOptionLabel}</strong>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {visibleOptions.map((opt, idx) => {
                    const isSelected = idx === selectedOptionIdx;
                    return (
                      <button
                        key={`${activeProduct.id}-${opt}`}
                        type="button"
                        onClick={() => setSelectedOptionIdx(idx)}
                        aria-label={`${activeProduct.optionLabel}: ${opt}`}
                        aria-pressed={isSelected}
                        title={opt}
                        className={`inline-flex h-11 min-w-[44px] items-center justify-center rounded-full px-2.5 text-[11px] font-semibold transition-all duration-200 cursor-pointer whitespace-nowrap ${
                          isSelected
                            ? 'bg-white text-[#11151D] shadow-[0_6px_16px_-6px_rgba(0,0,0,0.42)] scale-[1.04]'
                            : 'border border-white/28 bg-white/10 text-white/92 hover:bg-white/20'
                        }`}
                      >
                        {getShortOptionLabel(opt)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Bottom-right peeking thumbnail — click to glide next product onto center stage */}
          {nextProduct && (
            <div className="flex flex-col items-center shrink-0">
              <motion.button
                type="button"
                onClick={() => commitSlide(1)}
                whileHover={prefersReducedMotion ? undefined : { y: -4, scale: 1.05 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
                transition={{ duration: 0.2, ease: SLIDE_EASE }}
                aria-label={`Siguiente: ${nextProduct.title}`}
                className="group relative flex flex-col items-center cursor-pointer"
              >
                <div className="relative h-[62px] w-[76px] sm:h-[74px] sm:w-[92px] overflow-hidden rounded-[15px] shadow-[0_14px_26px_-14px_rgba(0,0,0,0.52)] ring-1 ring-white/28">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={`next-thumb-${nextProduct.id}`}
                      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
                      transition={{ duration: prefersReducedMotion ? 0 : 0.2, ease: SLIDE_EASE }}
                      className="h-full w-full"
                    >
                      {failedImages[nextProduct.id] ? (
                        <div className="flex h-full w-full items-center justify-center bg-white/15 px-1 text-[10px] font-semibold text-white line-clamp-2 text-center">
                          {nextProduct.title}
                        </div>
                      ) : (
                        <img
                          src={nextProduct.image}
                          alt={`Siguiente: ${nextProduct.title}`}
                          referrerPolicy="no-referrer"
                          draggable={false}
                          onError={() =>
                            setFailedImages((prev) => ({
                              ...prev,
                              [nextProduct.id]: true,
                            }))
                          }
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      )}
                    </motion.div>
                  </AnimatePresence>
                </div>
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 w-[70%] rounded-full blur-[3px]"
                  style={{ background: stageTheme.shadowColor }}
                />
                <span className="mt-0.5 max-w-[92px] truncate text-[10px] font-medium text-white/76 group-hover:text-white transition-colors">
                  {nextProduct.title}
                </span>
              </motion.button>
            </div>
          )}
        </div>
      </div>

      {/* Bottom quick-jump navigation: dots (<= 10) or scrollable thumbnail rail (> 10) */}
      {productCount > 1 && (
        <div className="relative z-20 px-4 pb-4 sm:px-7 sm:pb-5">
          {productCount <= 10 ? (
            <div
              role="tablist"
              aria-label="Seleccionar producto"
              className="flex flex-wrap items-center justify-center gap-0.5"
            >
              {products.map((item, idx) => {
                const isCurrent = idx === safeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    aria-label={`Ver ${item.title} (${idx + 1} de ${productCount})`}
                    onClick={() => goToIndex(idx)}
                    className="group inline-flex h-11 min-w-[28px] items-center justify-center px-1 cursor-pointer"
                  >
                    <span
                      className={`block h-1.5 rounded-full transition-all duration-300 ${
                        isCurrent
                          ? 'w-7 bg-white'
                          : 'w-1.5 bg-white/38 group-hover:bg-white/72'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-2 border-t border-white/12 pt-3">
              <div
                ref={thumbRailRef}
                role="tablist"
                aria-label="Miniaturas del catálogo"
                className="flex w-full items-center gap-2 overflow-x-auto pb-1 no-scrollbar snap-x"
              >
                {products.map((item, idx) => {
                  const isCurrent = idx === safeIndex;
                  return (
                    <button
                      key={item.id}
                      data-thumb-idx={idx}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={`Ver ${item.title} (${idx + 1} de ${productCount})`}
                      title={item.title}
                      onClick={() => goToIndex(idx)}
                      className={`relative h-12 w-12 shrink-0 snap-center overflow-hidden rounded-xl transition-all duration-200 cursor-pointer ${
                        isCurrent
                          ? 'ring-2 ring-white scale-105 opacity-100'
                          : 'ring-1 ring-white/20 opacity-58 hover:opacity-90'
                      }`}
                    >
                      {failedImages[item.id] ? (
                        <span className="flex h-full w-full items-center justify-center bg-white/15 text-[10px] font-bold text-white">
                          {idx + 1}
                        </span>
                      ) : (
                        <img
                          src={item.image}
                          alt=""
                          referrerPolicy="no-referrer"
                          draggable={false}
                          onError={() =>
                            setFailedImages((prev) => ({
                              ...prev,
                              [item.id]: true,
                            }))
                          }
                          className="h-full w-full object-cover"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
