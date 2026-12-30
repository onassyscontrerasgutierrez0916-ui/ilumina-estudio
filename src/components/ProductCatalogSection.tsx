import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpDown,
  ChevronDown,
  Coffee,
  Eye,
  Gift,
  Heart,
  Layers,
  LayoutGrid,
  Plus,
  Search,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import type { ProductId, ProductItem, PromoConfig, UserDiscountSession } from '../types';
import {
  computeProductPrice,
  DEFAULT_PROMO_CONFIG,
  isDiscountSessionActive,
} from '../utils/pricing';
import { getProductTint } from '../utils/productTheme';

export type CatalogFilter =
  | 'popular'
  | 'prendas'
  | 'tazas'
  | 'accesorios'
  | 'bordado'
  | 'dtf'
  | 'ofertas'
  | 'favoritos'
  | 'todos';

type SortMode = 'destacados' | 'precio_asc' | 'precio_desc' | 'nombre';

interface ProductCatalogSectionProps {
  products: ProductItem[];
  favorites: string[];
  promoConfig?: PromoConfig;
  activeDiscountSession?: UserDiscountSession | null;
  nowMs?: number;
  externalFilter?: { filter: CatalogFilter; nonce: number } | null;
  onActiveFilterChange?: (filter: CatalogFilter) => void;
  onToggleFavorite: (id: ProductId) => void;
  onOpenProduct: (id: ProductId) => void;
  onQuickAdd: (product: ProductItem, sourceRect?: DOMRect | null) => void;
  onOpenWelcomePromo?: () => void;
}

const FILTER_ITEMS: Array<{
  id: CatalogFilter;
  label: string;
  icon: typeof Zap;
}> = [
  { id: 'popular', label: 'Popular', icon: Zap },
  { id: 'todos', label: 'Todos', icon: LayoutGrid },
  { id: 'prendas', label: 'Prendas', icon: Shirt },
  { id: 'tazas', label: 'Tazas', icon: Coffee },
  { id: 'accesorios', label: 'Accesorios', icon: Gift },
  { id: 'bordado', label: 'Bordado', icon: Sparkles },
  { id: 'dtf', label: 'DTF', icon: Layers },
  { id: 'ofertas', label: 'Ofertas', icon: Tag },
  { id: 'favoritos', label: 'Favoritos', icon: Heart },
];

export function ProductCatalogSection({
  products,
  favorites,
  promoConfig = DEFAULT_PROMO_CONFIG,
  activeDiscountSession = null,
  nowMs = Date.now(),
  externalFilter,
  onActiveFilterChange,
  onToggleFavorite,
  onOpenProduct,
  onQuickAdd,
  onOpenWelcomePromo,
}: ProductCatalogSectionProps) {
  const [activeFilter, setActiveFilter] = useState<CatalogFilter>('popular');
  const [showAll, setShowAll] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortMode>('destacados');
  const [showFiltersMobile, setShowFiltersMobile] = useState(true);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const hasLivePromoSession = isDiscountSessionActive(activeDiscountSession, nowMs);

  useEffect(() => {
    if (!externalFilter) return;
    setActiveFilter(externalFilter.filter);
    setSearchQuery('');
    setShowAll(false);
    if (externalFilter.filter === 'favoritos') {
      setShowFiltersMobile(true);
    }
    onActiveFilterChange?.(externalFilter.filter);
  }, [externalFilter, onActiveFilterChange]);

  const filterCounts = useMemo(() => {
    const featuredTotal = products.filter((p) => p.featured).length;
    const popularPool = featuredTotal > 0 ? featuredTotal : products.length;
    const counts: Record<CatalogFilter, number> = {
      popular: Math.min(6, popularPool),
      todos: products.length,
      prendas: 0,
      tazas: 0,
      accesorios: 0,
      bordado: 0,
      dtf: 0,
      ofertas: 0,
      favoritos: 0,
    };

    for (const p of products) {
      if (p.sublimationGroup === 'Prendas') counts.prendas += 1;
      else if (p.sublimationGroup === 'Tazas y hogar') counts.tazas += 1;
      else if (p.sublimationGroup === 'Accesorios') counts.accesorios += 1;
      else if (p.badge.toUpperCase().includes('BORDADO')) counts.bordado += 1;
      else if (p.badge.toUpperCase().includes('DTF')) counts.dtf += 1;

      if (computeProductPrice(p, promoConfig, activeDiscountSession, nowMs).hasDiscount) {
        counts.ofertas += 1;
      }
      if (favorites.includes(p.id)) {
        counts.favoritos += 1;
      }
    }
    return counts;
  }, [products, favorites, promoConfig, activeDiscountSession, nowMs]);

  const { visibleProducts, totalMatchingCount } = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    let filtered: ProductItem[] = [];

    if (query.length > 0) {
      filtered = products.filter(
        (p) =>
          p.title.toLowerCase().includes(query) ||
          p.description.toLowerCase().includes(query) ||
          p.badge.toLowerCase().includes(query) ||
          (p.sublimationGroup && p.sublimationGroup.toLowerCase().includes(query))
      );
    } else if (activeFilter === 'todos') {
      filtered = products;
    } else if (activeFilter === 'favoritos') {
      filtered = products.filter((p) => favorites.includes(p.id));
    } else if (activeFilter === 'popular') {
      if (showAll) {
        filtered = products;
      } else {
        const marked = products.filter((p) => p.featured);
        filtered = marked.length > 0 ? marked : products;
      }
    } else if (activeFilter === 'prendas') {
      filtered = products.filter((p) => p.sublimationGroup === 'Prendas');
    } else if (activeFilter === 'tazas') {
      filtered = products.filter((p) => p.sublimationGroup === 'Tazas y hogar');
    } else if (activeFilter === 'accesorios') {
      filtered = products.filter((p) => p.sublimationGroup === 'Accesorios');
    } else if (activeFilter === 'bordado') {
      filtered = products.filter(
        (p) => !p.sublimationGroup && p.badge.toUpperCase().includes('BORDADO')
      );
    } else if (activeFilter === 'dtf') {
      filtered = products.filter(
        (p) => !p.sublimationGroup && p.badge.toUpperCase().includes('DTF')
      );
    } else if (activeFilter === 'ofertas') {
      filtered = products.filter(
        (p) => computeProductPrice(p, promoConfig, activeDiscountSession, nowMs).hasDiscount
      );
    }

    const sorted = [...filtered];
    if (sortBy === 'precio_asc') {
      sorted.sort(
        (a, b) =>
          computeProductPrice(a, promoConfig, activeDiscountSession, nowMs).finalPrice -
          computeProductPrice(b, promoConfig, activeDiscountSession, nowMs).finalPrice
      );
    } else if (sortBy === 'precio_desc') {
      sorted.sort(
        (a, b) =>
          computeProductPrice(b, promoConfig, activeDiscountSession, nowMs).finalPrice -
          computeProductPrice(a, promoConfig, activeDiscountSession, nowMs).finalPrice
      );
    } else if (sortBy === 'nombre') {
      sorted.sort((a, b) => a.title.localeCompare(b.title, 'es'));
    }

    const shouldCap = query.length === 0 && !showAll && activeFilter === 'popular';
    return {
      visibleProducts: shouldCap ? sorted.slice(0, 6) : sorted,
      totalMatchingCount: sorted.length,
    };
  }, [
    products,
    favorites,
    activeFilter,
    showAll,
    searchQuery,
    sortBy,
    promoConfig,
    activeDiscountSession,
    nowMs,
  ]);

  const effectiveActiveTab: CatalogFilter =
    showAll && activeFilter === 'popular' ? 'todos' : activeFilter;

  const sectionTitle = useMemo(() => {
    if (searchQuery.trim().length > 0) return `Resultados para "${searchQuery.trim()}"`;
    if (effectiveActiveTab === 'popular') return null;
    switch (effectiveActiveTab) {
      case 'prendas':
        return 'Prendas sublimadas';
      case 'tazas':
        return 'Tazas y hogar';
      case 'accesorios':
        return 'Accesorios';
      case 'bordado':
        return 'Bordado computarizado';
      case 'dtf':
        return 'Impresión DTF';
      case 'ofertas':
        return 'Ofertas activas';
      case 'favoritos':
        return 'Tus favoritos';
      case 'todos':
        return 'Todo el catálogo';
    }
  }, [effectiveActiveTab, searchQuery]);

  const handleSelectFilter = (id: CatalogFilter) => {
    setSearchQuery('');
    setActiveFilter(id);
    setShowAll(false);
    onActiveFilterChange?.(id);
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const nextIndex = (currentIndex + delta + FILTER_ITEMS.length) % FILTER_ITEMS.length;
    const nextItem = FILTER_ITEMS[nextIndex];
    handleSelectFilter(nextItem.id);
    const parent = event.currentTarget.parentElement;
    const tabs = parent?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[nextIndex]?.focus();
  };

  return (
    <section className="pt-10 pb-20 sm:pt-12 lg:pt-14 lg:pb-28">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6 lg:px-10">
        {/* Heading + editorial count peak */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col gap-4 border-b border-[var(--site-border)] pb-6 sm:flex-row sm:items-end sm:justify-between sm:pb-7"
        >
          <div>
            <p className="text-[11px] font-bold tracking-[0.1em] uppercase theme-subtle">
              Nuestro catálogo
            </p>
            <h2 className="mt-2 font-display text-[clamp(1.95rem,8.5vw,3.75rem)] font-extrabold tracking-[-0.038em] leading-[0.96] theme-text text-balance">
              Catálogo <span className="theme-accent-2">destacado.</span>
            </h2>
          </div>

          <div
            aria-live="polite"
            className="flex items-end justify-between gap-4 sm:flex-col sm:items-end sm:gap-1.5"
          >
            <div className="flex items-baseline gap-2">
              <span className="font-display text-[28px] sm:text-[36px] font-extrabold tracking-[-0.04em] leading-none tabular-nums theme-text">
                {String(visibleProducts.length).padStart(2, '0')}
              </span>
              <span className="text-[11px] font-bold tracking-[0.06em] uppercase theme-subtle">
                {totalMatchingCount > visibleProducts.length
                  ? `de ${totalMatchingCount} piezas`
                  : visibleProducts.length === 1
                    ? 'pieza'
                    : 'piezas'}
              </span>
            </div>

            {effectiveActiveTab === 'todos' && (
              <button
                type="button"
                onClick={() => handleSelectFilter('popular')}
                className="w-fit text-xs sm:text-sm font-bold theme-text underline underline-offset-4 transition-opacity hover:opacity-70 cursor-pointer"
              >
                Ver solo destacados
              </button>
            )}
          </div>
        </motion.div>

        {/* Molded Glass Search + Sort + Mobile Filter Toggle */}
        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <div className="relative w-full min-w-0 sm:w-auto sm:flex-1 sm:max-w-md">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 glass-ink-subtle z-10"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar camisetas, tazas, gorras..."
              aria-label="Buscar producto en el catálogo"
              className="glass-capsule h-11 w-full rounded-full pl-10 pr-12 text-base sm:text-sm font-medium glass-ink placeholder:text-[var(--glass-ink-subtle)] focus:border-[var(--site-accent-2)] focus:outline-none [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
            />
            {searchQuery.trim().length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-0 top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full glass-ink-muted transition-opacity hover:opacity-70 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="relative min-w-0 flex-1 sm:flex-none sm:shrink-0">
            <ArrowUpDown
              className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-3.5 w-3.5 -translate-y-1/2 glass-ink-subtle"
              aria-hidden="true"
            />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              aria-label="Ordenar productos"
              className="glass-capsule h-11 w-full sm:w-auto appearance-none rounded-full pl-9 pr-9 text-base sm:text-sm font-semibold glass-ink focus:border-[var(--site-accent-2)] focus:outline-none cursor-pointer"
            >
              <option value="destacados">Destacados</option>
              <option value="precio_asc">Menor precio</option>
              <option value="precio_desc">Mayor precio</option>
              <option value="nombre">Nombre A–Z</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 glass-ink-subtle"
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowFiltersMobile((prev) => !prev)}
            aria-expanded={showFiltersMobile}
            aria-label="Mostrar u ocultar filtros"
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors sm:hidden cursor-pointer ${
              showFiltersMobile ? 'glass-capsule--active' : 'glass-capsule'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Category Tabs */}
        <AnimatePresence initial={false}>
          {showFiltersMobile && (
            <motion.div
              role="tablist"
              aria-label="Filtrar productos por categoría"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.32, 0.72, 0, 1] }}
              className="overflow-visible"
            >
              {/* Mobile horizontal snap-scroll pills (44px thumb target) */}
              <div className="snap-x-row mt-4 flex items-center gap-2 overflow-x-auto pb-1.5 -mx-4 px-4 sm:hidden no-scrollbar">
                {FILTER_ITEMS.map((item, idx) => {
                  const isActive =
                    searchQuery.trim().length === 0 && effectiveActiveTab === item.id;
                  const count = filterCounts[item.id];

                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-controls="catalog-panel"
                      whileTap={{ scale: 0.94 }}
                      transition={{ type: 'spring', stiffness: 460, damping: 26 }}
                      onClick={() => handleSelectFilter(item.id)}
                      onKeyDown={(e) => handleTabKeyDown(e, idx)}
                      className={`relative inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                        isActive ? 'text-white' : 'glass-capsule glass-ink-muted'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="mobile-catalog-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                          className="absolute inset-0 rounded-full theme-accent-bg shadow-[0_10px_22px_-10px_rgba(209,17,107,0.6),inset_0_1px_0_rgba(255,255,255,0.38)]"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10">{item.label}</span>
                      {count > 0 && (
                        <span
                          className={`relative z-10 tabular-nums text-[11px] ${
                            isActive ? 'text-white/90' : 'glass-ink-subtle'
                          }`}
                        >
                          ({count})
                        </span>
                      )}
                    </motion.button>
                  );
                })}
              </div>

              {/* Tablet/Desktop Molded Glass Category Capsules */}
              <div className="mt-5 hidden sm:flex items-center gap-2.5 flex-wrap">
                {FILTER_ITEMS.map((item, idx) => {
                  const Icon = item.icon;
                  const isActive =
                    searchQuery.trim().length === 0 && effectiveActiveTab === item.id;
                  const count = filterCounts[item.id];

                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-controls="catalog-panel"
                      onClick={() => handleSelectFilter(item.id)}
                      onKeyDown={(e) => handleTabKeyDown(e, idx)}
                      className={`group relative flex min-w-[82px] flex-col items-center justify-center gap-1 rounded-[18px] px-3.5 py-2.5 text-xs font-bold transition-all duration-150 shrink-0 cursor-pointer ${
                        isActive
                          ? 'text-[var(--site-btn-text)]'
                          : 'glass-capsule glass-ink-muted hover:text-[var(--glass-ink)]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="active-catalog-tab"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="glass-capsule--active absolute inset-0 -z-0 rounded-[18px]"
                          aria-hidden="true"
                        />
                      )}
                      <Icon
                        className={`relative z-10 h-4.5 w-4.5 transition-transform duration-200 group-hover:scale-110 ${
                          isActive
                            ? item.id === 'ofertas'
                              ? 'text-[#FFD13B]'
                              : 'text-[var(--site-btn-text)]'
                            : 'glass-ink-muted'
                        } ${item.id === 'favoritos' && isActive ? 'fill-current' : ''}`}
                        aria-hidden="true"
                      />
                      <span className="relative z-10 whitespace-nowrap">
                        {item.label}
                        {count > 0 ? ` (${count})` : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Active Promo frosted glass strip */}
        {promoConfig.enabled && (
          <div className="glass-strip mt-5 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold glass-ink">
              <Tag className="h-3.5 w-3.5 theme-accent shrink-0" aria-hidden="true" />
              {hasLivePromoSession && activeDiscountSession ? (
                <span>
                  Oferta activa: <strong>-{activeDiscountSession.discountPct}%</strong> (
                  {activeDiscountSession.promoCode}) en productos elegibles
                </span>
              ) : (
                <span>{promoConfig.message}</span>
              )}
              {promoConfig.volumeDiscountEnabled && (
                <>
                  <span aria-hidden="true" className="glass-ink-subtle">
                    ·
                  </span>
                  <span className="font-bold theme-accent tabular-nums">
                    {promoConfig.volumeMinUnits}+ u. -{promoConfig.volumeDiscountPct}%
                  </span>
                </>
              )}
            </div>
            {!hasLivePromoSession && onOpenWelcomePromo && (
              <button
                type="button"
                onClick={onOpenWelcomePromo}
                className="inline-flex h-11 sm:h-9 items-center gap-1.5 rounded-full theme-accent-bg border border-white/25 ps-4 pe-4 text-xs font-extrabold text-white shadow-[0_10px_22px_-10px_rgba(209,17,107,0.62),inset_0_1px_0_rgba(255,255,255,0.36)] transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                <Sparkles
                  className="h-3.5 w-3.5"
                  strokeWidth={2.2}
                  absoluteStrokeWidth
                  aria-hidden="true"
                />
                <span>
                  {promoConfig.wheelEnabled
                    ? 'Girar ruleta de oferta'
                    : `Activar -${promoConfig.defaultDiscountPct}%`}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Section subheader only when filtering/searching (avoids repeating the main title) */}
        {sectionTitle && (
          <div className="mt-7 flex items-baseline justify-between gap-4">
            <h3 className="font-display text-xl sm:text-[26px] font-extrabold tracking-[-0.028em] theme-text">
              {sectionTitle}
            </h3>
          </div>
        )}

        {/* Product Grid Panel framed inside a soft cool optical refraction stage */}
        <div
          id="catalog-panel"
          role="tabpanel"
          className={`glass-catalog-stage rounded-[28px] sm:rounded-[36px] p-3 sm:p-6 lg:p-8 ${
            sectionTitle ? 'mt-4 sm:mt-5' : 'mt-6 sm:mt-8'
          }`}
        >
          {visibleProducts.length === 0 ? (
            <div className="glass-product-card rounded-[24px] px-6 py-12 text-center">
              <p className="font-display text-lg font-bold glass-ink">
                {activeFilter === 'favoritos' && searchQuery.trim().length === 0
                  ? 'Aún no tienes favoritos guardados.'
                  : activeFilter === 'ofertas' && searchQuery.trim().length === 0
                    ? promoConfig.enabled && !hasLivePromoSession
                      ? 'Tienes una oferta lista para activar.'
                      : 'Ahora mismo no hay ofertas activas.'
                    : 'No encontramos productos con ese filtro.'}
              </p>
              <p className="mt-1.5 text-sm glass-ink-subtle">
                {activeFilter === 'favoritos' && searchQuery.trim().length === 0
                  ? 'Toca el corazón en cualquier producto para guardarlo aquí.'
                  : activeFilter === 'ofertas' && searchQuery.trim().length === 0
                    ? promoConfig.enabled && !hasLivePromoSession
                      ? 'Activa tu descuento de bienvenida para ver qué productos participan.'
                      : 'Explora el catálogo completo o pregúntanos por precios por volumen.'
                    : 'Prueba otra búsqueda o explora todo el catálogo.'}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {activeFilter === 'ofertas' &&
                  promoConfig.enabled &&
                  !hasLivePromoSession &&
                  onOpenWelcomePromo && (
                    <button
                      type="button"
                      onClick={onOpenWelcomePromo}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-full theme-accent-bg px-5 text-sm font-bold text-white transition-opacity hover:opacity-90 cursor-pointer"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {promoConfig.wheelEnabled
                          ? 'Girar ruleta ahora'
                          : `Activar -${promoConfig.defaultDiscountPct}%`}
                      </span>
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => handleSelectFilter('todos')}
                  className="inline-flex h-11 items-center justify-center rounded-full bg-[var(--site-btn-bg)] px-6 text-sm font-semibold text-[var(--site-btn-text)] transition-colors hover:bg-[var(--site-btn-hover)] cursor-pointer"
                >
                  Ver todo el catálogo
                </button>
              </div>
            </div>
          ) : (() => {
            const isDefaultPopular =
              effectiveActiveTab === 'popular' && searchQuery.trim().length === 0;
            const useThreeItemShowcase = isDefaultPopular && visibleProducts.length === 3;
            const useMultiSpotlight = isDefaultPopular && visibleProducts.length >= 4;

            const heroLeadProduct = useThreeItemShowcase ? visibleProducts[0] : null;
            const spotlightProducts = useThreeItemShowcase
              ? visibleProducts.slice(1)
              : useMultiSpotlight
                ? visibleProducts.slice(0, 2)
                : [];
            const gridProducts =
              useThreeItemShowcase
                ? []
                : useMultiSpotlight
                  ? visibleProducts.slice(2)
                  : visibleProducts;

            const supportingColsClass = useMultiSpotlight
              ? gridProducts.length === 4
                ? 'lg:grid-cols-4'
                : gridProducts.length === 2
                  ? 'lg:grid-cols-2'
                  : 'lg:grid-cols-3'
              : 'lg:grid-cols-3';

            const renderProductCard = (
              product: ProductItem,
              idx: number,
              variant: 'hero' | 'spotlight' | 'standard' | 'compact'
            ) => {
              const tint = getProductTint(product);
              const priceInfo = computeProductPrice(
                product,
                promoConfig,
                activeDiscountSession,
                nowMs
              );
              const isFavorite = favorites.includes(product.id);
              const discountPct = priceInfo.hasDiscount ? priceInfo.discountPct : null;
              const isHero = variant === 'hero';
              const isSpotlight = variant === 'spotlight';
              const isCompact = variant === 'compact';

              const glassVars = {
                '--card-tint-glow': tint.glowBg,
                '--card-tint-text': tint.accentText,
                '--card-tint-text-dark': tint.accentTextDark,
              } as CSSProperties;

              const handleCardPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
                if (e.pointerType !== 'mouse') return;
                const rect = e.currentTarget.getBoundingClientRect();
                const x = ((e.clientX - rect.left) / rect.width) * 100;
                const y = ((e.clientY - rect.top) / rect.height) * 100;
                e.currentTarget.style.setProperty('--mx', `${x.toFixed(1)}%`);
                e.currentTarget.style.setProperty('--my', `${y.toFixed(1)}%`);
              };

              const handleCardPointerLeave = (e: ReactPointerEvent<HTMLElement>) => {
                e.currentTarget.style.removeProperty('--mx');
                e.currentTarget.style.removeProperty('--my');
              };

              return (
                <motion.article
                  key={product.id}
                  layout
                  initial={{ opacity: 0, y: 16, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96, y: 6, transition: { duration: 0.16, ease: [0.32, 0.72, 0, 1] } }}
                  whileHover={{ y: -6 }}
                  onPointerMove={handleCardPointerMove}
                  onPointerLeave={handleCardPointerLeave}
                  transition={{
                    type: 'spring',
                    stiffness: 290,
                    damping: 26,
                    delay: Math.min(idx % (isSpotlight ? 2 : isCompact ? 4 : 3), 3) * 0.035,
                  }}
                  className={`glass-product-card group overflow-hidden rounded-[24px] sm:rounded-[30px] p-2 sm:p-2.5 ${
                    isHero ? 'glass-product-card--hero grid grid-cols-1 gap-2 md:grid-cols-12 md:gap-3' : 'flex flex-col'
                  }`}
                  style={glassVars}
                >
                  {/* Image stage — concentric radius: outer (24/30) - pad (8/10) - border (1) = 15/19 */}
                  <div
                    data-product-image-stage={product.id}
                    className={`glass-product-stage relative z-10 overflow-hidden rounded-[15px] sm:rounded-[19px] ${
                      isHero
                        ? 'aspect-[4/3] md:col-span-7 md:aspect-[16/10] lg:aspect-[16/9]'
                        : isSpotlight
                          ? 'aspect-[4/3] sm:aspect-[16/10]'
                          : isCompact
                            ? 'aspect-square'
                            : 'aspect-square sm:aspect-[4/3]'
                    }`}
                    style={{ background: tint.canvasBg }}
                  >
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                      onClick={() => onOpenProduct(product.id)}
                      aria-label={`Ver detalles de ${product.title}`}
                      className="relative block h-full w-full cursor-pointer text-left"
                    >
                      {failedImages[product.id] ? (
                        <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-white/75 to-white/35 p-4 text-center">
                          <Sparkles
                            className="h-6 w-6 text-[#0B0D12]/40"
                            strokeWidth={1.75}
                            absoluteStrokeWidth
                            aria-hidden="true"
                          />
                          <span className="text-xs font-bold text-[#0B0D12]/65 line-clamp-2">
                            {product.title}
                          </span>
                        </div>
                      ) : (
                        <img
                          src={product.image}
                          alt={product.imageAlt}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImages((prev) => ({ ...prev, [product.id]: true }))
                          }
                          className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.06]"
                        />
                      )}

                      {/* Subtle top-left glass reflection over the studio product photo */}
                      <span
                        aria-hidden="true"
                        className="glass-photo-sheen pointer-events-none absolute inset-0"
                      />

                      <span
                        aria-hidden="true"
                        className="glass-overlay-pill pointer-events-none hidden sm:inline-flex absolute bottom-3 left-1/2 -translate-x-1/2 translate-y-2 items-center gap-1.5 rounded-full ps-3 pe-3.5 py-1.5 text-[11px] font-bold opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 whitespace-nowrap"
                      >
                        <Eye
                          className="h-3.5 w-3.5"
                          strokeWidth={2.2}
                          absoluteStrokeWidth
                          aria-hidden="true"
                        />
                        <span>Ver producto</span>
                      </span>
                    </motion.button>

                    {/* Floating molded-glass favorite heart button on sm+ */}
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.8 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(product.id);
                      }}
                      aria-label={
                        isFavorite
                          ? `Quitar ${product.title} de favoritos`
                          : `Guardar ${product.title} en favoritos`
                      }
                      aria-pressed={isFavorite}
                      className="glass-overlay-pill hidden sm:inline-flex absolute top-3 left-3 h-10 w-10 items-center justify-center rounded-full cursor-pointer"
                    >
                      <motion.span
                        key={isFavorite ? 'fav-on' : 'fav-off'}
                        initial={{ scale: 0.7 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 18 }}
                        className="inline-flex"
                      >
                        <Heart
                          className={`h-4 w-4 transition-colors ${
                            isFavorite
                              ? 'fill-[var(--site-accent)] text-[var(--site-accent)]'
                              : 'text-[#0B0D12]/80 group-hover:text-[#0B0D12]'
                          }`}
                        />
                      </motion.span>
                    </motion.button>

                    {/* Single top-right cue only when a discount is active */}
                    {priceInfo.hasDiscount && (
                      <span className="pointer-events-none absolute top-2 right-2 sm:top-3 sm:right-3 rounded-full theme-accent-bg border border-white/30 px-2.5 py-0.5 sm:py-1 text-[11px] font-extrabold tracking-[0.02em] tabular-nums text-white shadow-[0_10px_20px_-8px_rgba(209,17,107,0.7),inset_0_1px_0_rgba(255,255,255,0.35)]">
                        {discountPct !== null && discountPct > 0
                          ? priceInfo.isDynamic
                            ? `-${discountPct}% para ti`
                            : `-${discountPct}%`
                          : 'Oferta'}
                      </span>
                    )}
                  </div>

                  {/* Frosted optical glass inner info dock */}
                  <div
                    className={`glass-product-dock flex flex-1 flex-col justify-between rounded-[15px] sm:rounded-[19px] ${
                      isHero
                        ? 'md:col-span-5 p-4 sm:p-6 md:p-7'
                        : isSpotlight
                          ? 'mt-2 sm:mt-2.5 px-3.5 py-3.5 sm:px-5 sm:py-4.5 sm:flex-row sm:items-end sm:gap-4'
                          : isCompact
                            ? 'mt-2 sm:mt-2.5 px-2.5 py-2.5 sm:px-3.5 sm:py-3 sm:flex-row sm:items-end sm:gap-2'
                            : 'mt-2 sm:mt-2.5 px-2.5 py-2.5 sm:px-4 sm:py-3.5 sm:flex-row sm:items-end sm:gap-3'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProduct(product.id)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p
                        className={`glass-tint-label font-bold tracking-[0.03em] truncate ${
                          isHero || isSpotlight ? 'text-[11px] uppercase' : 'text-[11px]'
                        }`}
                      >
                        {tint.badgeText}
                      </p>
                      <h4
                        className={`mt-1 font-display font-extrabold glass-ink ${
                          isHero
                            ? 'text-[24px] sm:text-[32px] lg:text-[36px] leading-[1.02] tracking-[-0.035em]'
                            : isSpotlight
                              ? 'text-[20px] sm:text-[26px] leading-[1.08] tracking-[-0.03em] line-clamp-2'
                              : isCompact
                                ? 'line-clamp-2 sm:truncate text-[13px] sm:text-[16px] leading-snug tracking-[-0.02em]'
                                : 'line-clamp-2 sm:truncate text-[14px] sm:text-[19px] leading-snug tracking-[-0.025em]'
                        }`}
                      >
                        {product.title}
                      </h4>
                      <p
                        className={
                          isHero
                            ? 'mt-2 text-sm sm:text-[15px] glass-ink-subtle leading-relaxed max-w-[34ch]'
                            : isSpotlight
                              ? 'mt-1.5 line-clamp-2 text-xs sm:text-sm glass-ink-subtle leading-relaxed'
                              : isCompact
                                ? 'mt-0.5 hidden'
                                : 'mt-0.5 hidden sm:block truncate text-xs glass-ink-subtle'
                        }
                      >
                        {product.description}
                      </p>
                      {(isHero || isSpotlight) && (
                        <div className="glass-divider mt-4 mb-3 sm:mt-5 sm:mb-3.5" aria-hidden="true" />
                      )}
                      <div
                        className={`flex flex-col gap-0.5 justify-end ${
                          isHero
                            ? 'mt-1'
                            : isSpotlight
                              ? 'mt-1 min-h-[2.6rem]'
                              : 'mt-1.5 sm:mt-2 min-h-[2.35rem] sm:min-h-[2.5rem]'
                        }`}
                      >
                        <div className="flex flex-wrap items-baseline gap-1.5">
                          <span
                            className={`font-display font-extrabold tabular-nums leading-none tracking-[-0.025em] ${
                              isHero
                                ? 'text-[26px] sm:text-[32px]'
                                : isSpotlight
                                  ? 'text-[22px] sm:text-[26px]'
                                  : isCompact
                                    ? 'text-[16px] sm:text-[19px]'
                                    : 'text-[16px] sm:text-[21px]'
                            } ${
                              priceInfo.source === 'manual_offer'
                                ? 'theme-accent'
                                : 'glass-ink'
                            }`}
                          >
                            {priceInfo.source === 'manual_offer'
                              ? priceInfo.finalLabel
                              : priceInfo.baseLabel}
                          </span>
                          {priceInfo.source === 'manual_offer' && (
                            <span className="text-[11px] font-medium tabular-nums glass-ink-subtle line-through">
                              {priceInfo.baseLabel}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold leading-tight">
                          {priceInfo.isDynamic ? (
                            <span className="font-bold theme-accent tabular-nums">
                              Con -{priceInfo.discountPct}%: {priceInfo.finalLabel}
                            </span>
                          ) : product.stock <= 0 ? (
                            <span className="glass-ink-muted">Bajo pedido</span>
                          ) : product.stock <= 5 ? (
                            <span className="glass-tint-label tabular-nums">
                              Quedan {product.stock}
                            </span>
                          ) : (
                            <span className="glass-ink-subtle">
                              {product.options.length > 1
                                ? `${product.options.length} opciones`
                                : 'Disponible'}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>

                    {/* Hero Desktop CTAs */}
                    {isHero && (
                      <div className="mt-5 hidden sm:flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenProduct(product.id)}
                          className="glass-btn-primary inline-flex h-11 items-center gap-2 rounded-full px-6 text-sm font-bold cursor-pointer whitespace-nowrap"
                        >
                          <span>Elegir opciones</span>
                        </button>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.92 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            const card = e.currentTarget.closest('article');
                            const stage = card?.querySelector<HTMLElement>(
                              '[data-product-image-stage]'
                            );
                            onQuickAdd(product, stage?.getBoundingClientRect() ?? null);
                          }}
                          aria-label={`Agregar ${product.title} al carrito`}
                          className="glass-capsule inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-bold glass-ink cursor-pointer whitespace-nowrap"
                        >
                          <Plus
                            className="h-4 w-4"
                            strokeWidth={2.4}
                            absoluteStrokeWidth
                            aria-hidden="true"
                          />
                          <span>Rápido</span>
                        </motion.button>
                      </div>
                    )}

                    {/* Mobile bottom action row (44px comfortable thumb targets) */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 sm:hidden">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.92 }}
                        transition={{ type: 'spring', stiffness: 480, damping: 24 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          const card = e.currentTarget.closest('article');
                          const stage = card?.querySelector<HTMLElement>(
                            '[data-product-image-stage]'
                          );
                          onQuickAdd(product, stage?.getBoundingClientRect() ?? null);
                        }}
                        aria-label={`Agregar ${product.title} al carrito`}
                        className="glass-btn-primary inline-flex h-11 items-center gap-1.5 rounded-full ps-3.5 pe-4 text-xs font-bold cursor-pointer"
                      >
                        <Plus
                          className="h-3.5 w-3.5"
                          strokeWidth={2.5}
                          absoluteStrokeWidth
                          aria-hidden="true"
                        />
                        <span>Agregar</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.78 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleFavorite(product.id);
                        }}
                        aria-label={
                          isFavorite
                            ? `Quitar ${product.title} de favoritos`
                            : `Guardar ${product.title} en favoritos`
                        }
                        aria-pressed={isFavorite}
                        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                          isFavorite
                            ? 'theme-accent-bg border border-white/25 text-white shadow-xs'
                            : 'glass-capsule glass-ink'
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 ${isFavorite ? 'fill-white' : ''}`}
                          aria-hidden="true"
                        />
                      </motion.button>
                    </div>

                    {/* Desktop circular + quick-add button for non-hero cards */}
                    {!isHero && (
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.07, rotate: 90 }}
                        whileTap={{ scale: 0.92 }}
                        transition={{ type: 'spring', stiffness: 400, damping: 24 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          const card = e.currentTarget.closest('article');
                          const stage = card?.querySelector<HTMLElement>(
                            '[data-product-image-stage]'
                          );
                          onQuickAdd(product, stage?.getBoundingClientRect() ?? null);
                        }}
                        aria-label={`Agregar ${product.title} al carrito`}
                        className={`glass-btn-primary hidden sm:inline-flex shrink-0 items-center justify-center rounded-full cursor-pointer ${
                          isSpotlight ? 'h-12 w-12' : isCompact ? 'h-10 w-10' : 'h-11 w-11'
                        }`}
                      >
                        <Plus
                          className={isCompact ? 'h-4 w-4' : 'h-5 w-5'}
                          strokeWidth={2.5}
                          absoluteStrokeWidth
                          aria-hidden="true"
                        />
                      </motion.button>
                    )}
                  </div>
                </motion.article>
              );
            };

            return (
              <div className="space-y-4 sm:space-y-6">
                {heroLeadProduct && (
                  <motion.div layout>
                    <AnimatePresence mode="popLayout">
                      {renderProductCard(heroLeadProduct, 0, 'hero')}
                    </AnimatePresence>
                  </motion.div>
                )}

                {spotlightProducts.length > 0 && (
                  <motion.div
                    layout
                    className="grid grid-cols-1 gap-4 md:grid-cols-2 sm:gap-6"
                  >
                    <AnimatePresence mode="popLayout">
                      {spotlightProducts.map((product, idx) =>
                        renderProductCard(product, useThreeItemShowcase ? idx + 1 : idx, 'spotlight')
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}

                {gridProducts.length > 0 && (
                  <motion.div
                    layout
                    className={`grid grid-cols-1 min-[400px]:grid-cols-2 gap-3 sm:gap-5 ${supportingColsClass}`}
                  >
                    <AnimatePresence mode="popLayout">
                      {gridProducts.map((product, idx) =>
                        renderProductCard(
                          product,
                          useMultiSpotlight ? idx + 2 : idx,
                          useMultiSpotlight && gridProducts.length === 4 ? 'compact' : 'standard'
                        )
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Clear decisive action to reveal the full catalog when Popular view is capped */}
        {visibleProducts.length > 0 &&
          effectiveActiveTab === 'popular' &&
          searchQuery.trim().length === 0 &&
          products.length > visibleProducts.length && (
            <div className="mt-10 flex justify-center">
              <button
                type="button"
                onClick={() => handleSelectFilter('todos')}
                className="glass-btn-primary inline-flex h-12 items-center gap-2 rounded-full px-8 text-sm font-extrabold tracking-[-0.01em] cursor-pointer"
              >
                <span>Ver todo el catálogo ({products.length})</span>
              </button>
            </div>
          )}
      </div>
    </section>
  );
}
