import { ProductDesktopGrid } from './ProductDesktopGrid';
import { isDesktop } from '../lib/touch';
import {
  useEffect,
  useMemo,
  useState,
  type KeyboardEvent,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpDown,
  ChevronDown,
  Coffee,
  Film,
  Gift,
  Heart,
  Layers,
  LayoutGrid,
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
import { ProductShowcaseStage } from './ProductShowcaseStage';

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
  onOpenProduct: (id: ProductId, initialOption?: string | null) => void;
  onQuickAdd: (
    product: ProductItem,
    sourceRect?: DOMRect | null,
    selectedOption?: string | null
  ) => void;
  onOpenWelcomePromo?: () => void;
  onOpenPromoFilm?: () => void;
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
  onOpenPromoFilm,
}: ProductCatalogSectionProps) {
  const [activeFilter, setActiveFilter] = useState<CatalogFilter>('popular');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortMode>('destacados');
  const [showFiltersMobile, setShowFiltersMobile] = useState(true);

  const hasLivePromoSession = isDiscountSessionActive(activeDiscountSession, nowMs);

  useEffect(() => {
    if (!externalFilter) return;
    setActiveFilter(externalFilter.filter);
    setSearchQuery('');
    if (externalFilter.filter === 'favoritos') {
      setShowFiltersMobile(true);
    }
    onActiveFilterChange?.(externalFilter.filter);
  }, [externalFilter, onActiveFilterChange]);

  const filterCounts = useMemo(() => {
    const counts: Record<CatalogFilter, number> = {
      popular: products.length,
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

  const visibleProducts = useMemo(() => {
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
      const featured = products.filter((p) => p.featured);
      const rest = products.filter((p) => !p.featured);
      filtered = [...featured, ...rest];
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

    return sorted;
  }, [
    products,
    favorites,
    activeFilter,
    searchQuery,
    sortBy,
    promoConfig,
    activeDiscountSession,
    nowMs,
  ]);

  const sectionTitle = useMemo(() => {
    if (searchQuery.trim().length > 0) return `Resultados para "${searchQuery.trim()}"`;
    if (activeFilter === 'popular') return null;
    switch (activeFilter) {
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
  }, [activeFilter, searchQuery]);

  const handleSelectFilter = (id: CatalogFilter) => {
    setSearchQuery('');
    setActiveFilter(id);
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
      <div className="mx-auto max-w-[1200px] xl:max-w-[1520px] px-4 sm:px-6 lg:px-10">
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
                {visibleProducts.length === 1 ? 'pieza' : 'piezas'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {onOpenPromoFilm && (
                <button
                  type="button"
                  onClick={onOpenPromoFilm}
                  className="inline-flex h-10 sm:h-9 items-center gap-1.5 rounded-full border border-[var(--site-border)] bg-white/80 px-3.5 text-xs font-semibold text-[#11151D] transition-colors hover:bg-white cursor-pointer whitespace-nowrap"
                >
                  <Film className="h-3.5 w-3.5 text-[#00829B]" aria-hidden="true" />
                  <span>Ver promo</span>
                </button>
              )}
              {activeFilter !== 'popular' && (
                <button
                  type="button"
                  onClick={() => handleSelectFilter('popular')}
                  className="w-fit text-xs sm:text-sm font-bold theme-text underline underline-offset-4 transition-opacity hover:opacity-70 cursor-pointer"
                >
                  Ver todo destacado
                </button>
              )}
            </div>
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
                    searchQuery.trim().length === 0 && activeFilter === item.id;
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
                          transition={{ type: 'spring', stiffness: 440, damping: 36 }}
                          className="absolute inset-0 rounded-full theme-accent-bg shadow-[0_4px_12px_-6px_rgba(191,38,104,0.38)]"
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
                    searchQuery.trim().length === 0 && activeFilter === item.id;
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
                className="inline-flex h-11 sm:h-9 items-center gap-1.5 rounded-full theme-accent-bg border border-white/20 ps-4 pe-4 text-xs font-semibold text-white shadow-[0_6px_16px_-8px_rgba(191,38,104,0.42)] transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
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

        {/* Single unified interactive product showcase (no duplicate grid below) */}
        <div
          id="catalog-panel"
          role="tabpanel"
          className={sectionTitle ? 'mt-4 sm:mt-5' : 'mt-6 sm:mt-8'}
        >
          {visibleProducts.length === 0 ? (
            <div className="glass-product-card rounded-[28px] px-6 py-12 text-center">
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
          ) : isDesktop ? (
            <ProductDesktopGrid
              products={visibleProducts}
              favorites={favorites}
              promoConfig={promoConfig}
              activeDiscountSession={activeDiscountSession}
              nowMs={nowMs}
              resetKey={`${activeFilter}-${sortBy}-${searchQuery.trim().toLowerCase()}`}
              onToggleFavorite={onToggleFavorite}
              onOpenProduct={onOpenProduct}
              onQuickAdd={onQuickAdd}
            />
          ) : (
            <ProductShowcaseStage
              products={visibleProducts}
              favorites={favorites}
              promoConfig={promoConfig}
              activeDiscountSession={activeDiscountSession}
              nowMs={nowMs}
              resetKey={`${activeFilter}-${sortBy}-${searchQuery.trim().toLowerCase()}`}
              onToggleFavorite={onToggleFavorite}
              onOpenProduct={onOpenProduct}
              onQuickAdd={onQuickAdd}
            />
          )}
        </div>
      </div>
    </section>
  );
}
