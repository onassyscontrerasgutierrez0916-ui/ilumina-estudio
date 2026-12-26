import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Coffee,
  Gift,
  Heart,
  Layers,
  Plus,
  Search,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import type { ProductId, ProductItem } from '../types';
import { getEffectiveOffer, getProductTint } from '../utils/productTheme';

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

interface ProductCatalogSectionProps {
  products: ProductItem[];
  favorites: string[];
  externalFilter?: { filter: CatalogFilter; nonce: number } | null;
  onActiveFilterChange?: (filter: CatalogFilter) => void;
  onToggleFavorite: (id: ProductId) => void;
  onOpenProduct: (id: ProductId) => void;
  onQuickAdd: (product: ProductItem) => void;
}

const FILTER_ITEMS: Array<{
  id: Exclude<CatalogFilter, 'todos'>;
  label: string;
  icon: typeof Zap;
}> = [
  { id: 'popular', label: 'Popular', icon: Zap },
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
  externalFilter,
  onActiveFilterChange,
  onToggleFavorite,
  onOpenProduct,
  onQuickAdd,
}: ProductCatalogSectionProps) {
  const [activeFilter, setActiveFilter] = useState<CatalogFilter>('popular');
  const [showAll, setShowAll] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showFiltersMobile, setShowFiltersMobile] = useState(true);

  useEffect(() => {
    if (!externalFilter) return;
    setActiveFilter(externalFilter.filter);
    if (externalFilter.filter === 'favoritos') {
      setShowAll(false);
      setSearchQuery('');
      setShowFiltersMobile(true);
    }
    onActiveFilterChange?.(externalFilter.filter);
  }, [externalFilter, onActiveFilterChange]);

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
      return filtered;
    }

    if (activeFilter === 'todos') {
      filtered = products;
    } else if (activeFilter === 'favoritos') {
      filtered = products.filter((p) => favorites.includes(p.id));
    } else if (activeFilter === 'popular') {
      // Las ofertas salen primero, aunque no estén marcadas como destacadas.
      const onSale = (p: ProductItem) => getEffectiveOffer(p).hasOffer;
      const marked = products
        .filter((p) => p.featured || onSale(p))
        .sort((a, b) => Number(onSale(b)) - Number(onSale(a)));
      filtered = marked.length > 0 ? marked : products.slice(0, 6);
      if (showAll) filtered = products;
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
      filtered = products.filter((p) => getEffectiveOffer(p).hasOffer);
    }

    return showAll || activeFilter !== 'popular' ? filtered : filtered.slice(0, 6);
  }, [products, favorites, activeFilter, showAll, searchQuery]);

  const sectionTitle = useMemo(() => {
    if (searchQuery.trim().length > 0) return 'Resultados';
    if (showAll && activeFilter === 'popular') return 'Todo el catálogo';
    switch (activeFilter) {
      case 'popular':
        return 'Favoritos del estudio';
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
  }, [activeFilter, showAll, searchQuery]);

  const handleSelectFilter = (id: Exclude<CatalogFilter, 'todos'>) => {
    setSearchQuery('');
    setActiveFilter(id);
    onActiveFilterChange?.(id);
    if (id !== 'popular') {
      setShowAll(false);
    }
  };

  return (
    <section className="pt-10 pb-20 sm:pt-12 lg:pt-14 lg:pb-28">
      <div className="mx-auto max-w-[1200px] 2xl:max-w-[1640px] min-[2200px]:max-w-[2000px] px-4 sm:px-6 lg:px-10">
        {/* Heading + intro */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"
        >
          <div>
            <p className="flex items-center gap-2 text-[11px] font-extrabold tracking-[0.08em] uppercase theme-text">
              <span className="h-2.5 w-2.5 rounded-full theme-accent-bg" aria-hidden="true" />
              <span>Nuestro catálogo</span>
            </p>
            <h2 className="mt-1.5 font-display text-[30px] sm:text-4xl font-extrabold tracking-[-0.03em] leading-[1.04] theme-text">
              Catálogo <span className="theme-accent-2">destacado.</span>
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              if (activeFilter === 'popular' && showAll) {
                setShowAll(false);
              } else {
                setActiveFilter('popular');
                onActiveFilterChange?.('popular');
                setShowAll(true);
              }
            }}
            className="w-fit text-sm font-bold theme-text underline decoration-[#D1116B]/50 underline-offset-4 transition-colors hover:opacity-75 cursor-pointer"
          >
            {showAll && activeFilter === 'popular'
              ? 'Ver solo destacados'
              : `Ver todos (${products.length})`}
          </button>
        </motion.div>

        {/* Reference-inspired clean Search Bar + Filter Toggle */}
        <div className="mt-5 flex items-center gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar camisetas, tazas, gorras..."
              aria-label="Buscar producto en el catálogo"
              className="h-11 w-full rounded-full border border-gray-200/90 bg-white pl-10 pr-10 text-sm font-medium text-[#0B0D12] placeholder:text-[#667085] shadow-xs focus:border-[#D1116B] focus:outline-none"
            />
            {searchQuery.trim().length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#475467] hover:bg-gray-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowFiltersMobile((prev) => !prev)}
            aria-expanded={showFiltersMobile}
            aria-label="Mostrar u ocultar filtros"
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border shadow-xs transition-colors sm:hidden cursor-pointer ${
              showFiltersMobile
                ? 'border-[#0B0D12] bg-[#0B0D12] text-white'
                : 'border-gray-200 bg-white text-[#0B0D12]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Category Tabs: compact horizontal pill strip on mobile (like reference), icon tiles on sm+ */}
        <AnimatePresence initial={false}>
          {showFiltersMobile && (
            <motion.div
              role="tablist"
              aria-label="Filtrar productos por categoría"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden sm:overflow-visible"
            >
              {/* Mobile compact pills matching reference left screen */}
              <div className="mt-4 flex items-center gap-2 overflow-x-auto pb-1.5 -mx-4 px-4 sm:hidden no-scrollbar">
                {FILTER_ITEMS.map((item) => {
                  const isActive =
                    searchQuery.trim().length === 0 &&
                    activeFilter === item.id &&
                    !(item.id === 'popular' && showAll);
                  const count =
                    item.id === 'ofertas'
                      ? products.filter((p) => getEffectiveOffer(p).hasOffer).length
                      : item.id === 'favoritos'
                        ? favorites.length
                        : null;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleSelectFilter(item.id)}
                      className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer border ${
                        isActive
                          ? 'border-transparent theme-accent-bg text-white shadow-sm'
                          : 'border-gray-200/90 bg-white text-[#344054]'
                      }`}
                    >
                      <span>{item.label}</span>
                      {count !== null && count > 0 && (
                        <span
                          className={`tabular-nums text-[10px] ${
                            isActive ? 'text-white/90' : 'text-[#D1116B]'
                          }`}
                        >
                          ({count})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Tablet/Desktop Icon Tiles */}
              <div className="mt-6 hidden sm:flex items-center gap-3 flex-wrap">
                {FILTER_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    searchQuery.trim().length === 0 &&
                    activeFilter === item.id &&
                    !(item.id === 'popular' && showAll);
                  const count =
                    item.id === 'ofertas'
                      ? products.filter((p) => getEffectiveOffer(p).hasOffer).length
                      : item.id === 'favoritos'
                        ? favorites.length
                        : null;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleSelectFilter(item.id)}
                      className={`group relative flex min-w-[82px] flex-col items-center justify-center gap-1.5 rounded-2xl px-3.5 py-3 text-xs font-bold transition-colors duration-150 shrink-0 cursor-pointer border ${
                        isActive
                          ? 'border-[#0B0D12] text-white'
                          : 'border-gray-200/90 bg-white text-[#344054] hover:border-[#0B0D12]/30 hover:text-[#0B0D12]'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="active-catalog-tab"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 -z-0 rounded-2xl bg-[#0B0D12] shadow-[0_10px_24px_-12px_rgba(11,13,18,0.55)]"
                          aria-hidden="true"
                        />
                      )}
                      <Icon
                        className={`relative z-10 h-5 w-5 transition-transform duration-200 group-hover:scale-110 ${
                          isActive
                            ? item.id === 'ofertas'
                              ? 'text-[#FFD13B]'
                              : 'text-[#EE3B88]'
                            : 'text-[#0B0D12]'
                        } ${item.id === 'favoritos' && isActive ? 'fill-[#EE3B88]' : ''}`}
                        aria-hidden="true"
                      />
                      <span className="relative z-10 whitespace-nowrap">
                        {item.label}
                        {count !== null && count > 0 ? ` (${count})` : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Section subheader */}
        <div className="mt-6 flex items-center justify-between gap-4">
          <h3 className="font-display text-lg sm:text-2xl font-extrabold tracking-tight theme-text">
            {sectionTitle}
          </h3>
          <span className="text-xs font-semibold tabular-nums theme-subtle">
            {visibleProducts.length} {visibleProducts.length === 1 ? 'producto' : 'productos'}
          </span>
        </div>

        {/* Product Cards Grid — 2 crisp columns on mobile like reference, 3 on desktop */}
        {visibleProducts.length === 0 ? (
          <div className="mt-5 rounded-[28px] border border-dashed border-gray-300 bg-white px-6 py-12 text-center">
            <p className="font-display text-lg font-bold text-[#0B0D12]">
              {activeFilter === 'favoritos' && searchQuery.trim().length === 0
                ? 'Aún no tienes favoritos guardados.'
                : 'No encontramos productos con ese filtro.'}
            </p>
            <p className="mt-1 text-sm text-[#475467]">
              {activeFilter === 'favoritos' && searchQuery.trim().length === 0
                ? 'Toca el corazón en cualquier producto para guardarlo aquí.'
                : 'Prueba otra búsqueda o explora todo el catálogo.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveFilter('popular');
                onActiveFilterChange?.('popular');
                setShowAll(true);
              }}
              className="mt-5 inline-flex h-10 items-center justify-center rounded-full bg-[#0B0D12] px-5 text-sm font-semibold text-white hover:bg-[#D1116B] transition-colors cursor-pointer"
            >
              Ver todo el catálogo
            </button>
          </div>
        ) : (
          <motion.div
            layout
            className="mt-4 sm:mt-5 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 2xl:has-[>:nth-child(4)]:grid-cols-4 min-[2200px]:has-[>:nth-child(5)]:grid-cols-5"
          >
            <AnimatePresence mode="popLayout">
              {visibleProducts.map((product, idx) => {
                const tint = getProductTint(product);
                const eff = getEffectiveOffer(product);
                const isFavorite = favorites.includes(product.id);
                const discountPct =
                  eff.hasOffer && product.priceFrom > eff.price
                    ? Math.round(((product.priceFrom - eff.price) / product.priceFrom) * 100)
                    : null;

                return (
                  <motion.article
                    key={product.id}
                    layout
                    initial={{ opacity: 0, y: 20, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.94, y: 10 }}
                    whileHover={{ y: -6 }}
                    transition={{
                      type: 'spring',
                      stiffness: 260,
                      damping: 24,
                      delay: Math.min(idx % 3, 2) * 0.04,
                    }}
                    className="group relative flex flex-col overflow-hidden rounded-[22px] sm:rounded-[28px] p-2 sm:p-2.5 shadow-[0_12px_30px_-22px_rgba(11,13,18,0.28)] transition-shadow duration-200 hover:shadow-[0_26px_46px_-22px_rgba(11,13,18,0.38)] border"
                    style={{
                      backgroundColor: tint.softBg,
                      borderColor: tint.borderTint,
                    }}
                  >
                    {/* Image stage */}
                    <div className="relative overflow-hidden rounded-[17px] sm:rounded-[22px] aspect-square sm:aspect-[4/3]">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(product.id)}
                        aria-label={`Ver detalles de ${product.title}`}
                        className="block h-full w-full cursor-pointer text-left"
                      >
                        <img
                          src={product.image}
                          alt={product.imageAlt}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.08]"
                        />
                      </button>

                      {/* Floating favorite heart button on sm+ (on mobile heart sits cleanly bottom-right like reference!) */}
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
                        className="hidden sm:inline-flex absolute top-3 left-3 h-9 w-9 items-center justify-center rounded-full bg-white/92 backdrop-blur-xs shadow-xs transition-colors hover:bg-white cursor-pointer"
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
                                ? 'fill-[#D1116B] text-[#D1116B]'
                                : 'text-[#0B0D12]/75 group-hover:text-[#0B0D12]'
                            }`}
                          />
                        </motion.span>
                      </motion.button>

                      {/* Offer discount pill (-10% / Oferta) or technique badge */}
                      {eff.hasOffer ? (
                        <span className="pointer-events-none absolute top-2 right-2 sm:top-3 sm:right-3 rounded-full bg-[#D1116B] px-2.5 py-1 sm:px-3 sm:py-1.5 text-sm sm:text-base font-extrabold tracking-[0.03em] tabular-nums text-white shadow-xs">
                          {discountPct !== null && discountPct > 0
                            ? `-${discountPct}%`
                            : 'Oferta'}
                        </span>
                      ) : (
                        <span className="pointer-events-none absolute top-2 right-2 sm:top-3 sm:right-3 rounded-full bg-white/92 px-2 py-0.5 sm:px-2.5 sm:py-1 text-[9px] sm:text-[10px] font-bold tracking-[0.02em] text-[#0B0D12] backdrop-blur-xs">
                          {tint.badgeText}
                        </span>
                      )}
                    </div>

                    {/* Bottom Card Info Dock — reference compact style on mobile, full dock on sm+ */}
                    <div className="mt-2 sm:mt-2.5 flex flex-1 flex-col justify-between rounded-[16px] sm:rounded-[20px] bg-white/94 backdrop-blur-xs px-2.5 py-2.5 sm:px-4 sm:py-3.5 sm:flex-row sm:items-end sm:gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenProduct(product.id)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <h4 className="truncate font-display text-[13px] sm:text-[17px] font-extrabold tracking-tight text-[#0B0D12]">
                          {product.title}
                        </h4>
                        <p className="mt-0.5 hidden sm:block truncate text-xs text-[#475467]">
                          {product.description}
                        </p>
                        <div className="mt-1 sm:mt-2 flex flex-wrap items-baseline gap-x-1.5">
                          <span
                            className={`font-display font-extrabold tabular-nums leading-none ${
                              eff.hasOffer ? 'max-[359px]:text-[15px] text-lg sm:text-2xl' : 'text-[14px] sm:text-lg'
                            }`}
                            style={{ color: eff.hasOffer ? '#D1116B' : tint.accentText }}
                          >
                            {eff.label}
                          </span>
                          {eff.hasOffer && (
                            <span className="text-[11px] sm:text-xs font-medium tabular-nums text-gray-500 line-through">
                              {product.priceLabel}
                            </span>
                          )}
                        </div>
                        {eff.hasOffer && (
                          <span className="mt-1.5 inline-block rounded-md bg-[#FCE7F1] px-1.5 py-0.5 text-[10px] sm:text-xs font-extrabold tabular-nums text-[#9D0D50]">
                            Ahorras RD${Math.round(product.priceFrom - eff.price).toLocaleString('es-DO')}
                          </span>
                        )}
                      </button>

                      {/* Mobile bottom-right Heart toggle (matching reference left screen!) */}
                      <div className="mt-1.5 flex items-center justify-between gap-2 sm:hidden">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onQuickAdd(product);
                          }}
                          aria-label={`Agregar ${product.title} al carrito`}
                          className="inline-flex h-7 items-center gap-1 rounded-full bg-[#0B0D12] px-2.5 text-[10px] font-bold text-white cursor-pointer"
                        >
                          <Plus className="h-3 w-3" strokeWidth={2.8} aria-hidden="true" />
                          <span>Agregar</span>
                        </button>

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
                          className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                            isFavorite
                              ? 'border-transparent theme-accent-bg text-white shadow-xs'
                              : 'border-gray-200 bg-white text-[#0B0D12]'
                          }`}
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${isFavorite ? 'fill-white' : ''}`}
                            aria-hidden="true"
                          />
                        </motion.button>
                      </div>

                      {/* Desktop circular + quick-add button */}
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.08, rotate: 90 }}
                        whileTap={{ scale: 0.88 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onQuickAdd(product);
                        }}
                        aria-label={`Agregar ${product.title} al carrito`}
                        className="hidden sm:inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0B0D12] text-white shadow-[0_8px_18px_-8px_rgba(11,13,18,0.55)] transition-colors hover:bg-[#D1116B] cursor-pointer"
                      >
                        <Plus className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
                      </motion.button>
                    </div>
                  </motion.article>
                );
              })}
            </AnimatePresence>
          </motion.div>
        )}
      </div>
    </section>
  );
}
