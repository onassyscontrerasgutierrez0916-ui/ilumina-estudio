import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, ChevronDown, Menu, Palette, ShoppingCart, X } from 'lucide-react';
import { SUBLIMATION_GROUPS } from '../data/iluminaData';
import type { ProductId, ProductItem } from '../types';
import { SITE_THEMES, type SiteThemeId } from '../utils/siteThemes';
import { IluminaLogo } from './IluminaLogo';

interface HeaderProps {
  products: ProductItem[];
  cartCount: number;
  siteTheme: SiteThemeId;
  logoUrl?: string | null;
  logoHeight?: number;
  storeName?: string;
  onChangeTheme: (theme: SiteThemeId) => void;
  onOpenCart: () => void;
  onOpenAdmin: () => void;
  onSelectProduct: (id: ProductId) => void;
  onOpenMobilePreview?: () => void;
  hideMobilePreviewButton?: boolean;
  cartPulseNonce?: number;
}

export function Header({
  products,
  cartCount,
  siteTheme,
  logoUrl = null,
  logoHeight = 40,
  storeName = 'Ilumina Estudio',
  onChangeTheme,
  onOpenCart,
  onOpenAdmin,
  onSelectProduct,
  onOpenMobilePreview,
  hideMobilePreviewButton = false,
  cartPulseNonce = 0,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [productsMenuOpen, setProductsMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [mobileSublimationOpen, setMobileSublimationOpen] = useState(true);
  const [scrolled, setScrolled] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuBtnRef = useRef<HTMLButtonElement | null>(null);

  const sublimationProducts = products.filter((p) => Boolean(p.sublimationGroup));
  const otherServices = products.filter((p) => !p.sublimationGroup);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!productsMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProductsMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setProductsMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [productsMenuOpen]);

  useEffect(() => {
    if (!themeMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (themeMenuRef.current && !themeMenuRef.current.contains(event.target as Node)) {
        setThemeMenuOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setThemeMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [themeMenuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        window.requestAnimationFrame(() => {
          mobileMenuBtnRef.current?.focus();
        });
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [menuOpen]);

  const chooseProduct = (id: ProductId) => {
    setProductsMenuOpen(false);
    setMenuOpen(false);
    onSelectProduct(id);
  };

  const activeThemeOption =
    SITE_THEMES.find((item) => item.id === siteTheme) ?? SITE_THEMES[0];

  return (
    <header
      className={`ios-glass sticky top-0 z-40 border-b theme-header ${
        scrolled ? 'shadow-[0_6px_24px_-18px_rgba(11,13,18,0.26)]' : ''
      }`}
    >
      <div className="mx-auto flex h-[58px] md:h-[72px] max-w-[1200px] items-center justify-between gap-2 sm:gap-8 px-4 sm:px-6 lg:px-10">
        <button
          type="button"
          onClick={onOpenAdmin}
          className="inline-flex min-h-[44px] items-center shrink-0 cursor-pointer transition-opacity hover:opacity-85 active:scale-[0.98]"
          aria-label={storeName}
        >
          <IluminaLogo
            inverted={siteTheme === 'oscuro'}
            logoUrl={logoUrl}
            logoHeight={logoHeight}
            alt={storeName}
          />
        </button>

        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-7 text-sm font-medium theme-text"
        >
          <div ref={dropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setProductsMenuOpen((prev) => !prev)}
              aria-expanded={productsMenuOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-opacity hover:opacity-65 cursor-pointer"
            >
              <span>Productos</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-150 ${
                  productsMenuOpen ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>

            <AnimatePresence>
              {productsMenuOpen && (
                <motion.div
                  role="menu"
                  aria-label="Catálogo de productos de sublimación"
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.98 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="fixed left-1/2 top-[76px] z-50 w-[min(92vw,760px)] -translate-x-1/2 overflow-hidden rounded-2xl border theme-card shadow-[0_24px_56px_-18px_rgba(11,13,18,0.28)]"
                >
                  <div className="flex items-center justify-between border-b border-[var(--site-border)] theme-surface px-6 py-3.5">
                    <div>
                      <p className="font-display text-sm font-extrabold tracking-tight theme-text">
                        Productos de sublimación
                      </p>
                      <p className="text-xs theme-subtle">
                        Elige cualquiera para subir tu diseño y cotizar al instante
                      </p>
                    </div>
                    <span className="text-xs font-semibold tabular-nums theme-accent-2">
                      {sublimationProducts.length} productos
                    </span>
                  </div>

                  <div className="grid gap-6 p-6 sm:grid-cols-3">
                    {SUBLIMATION_GROUPS.map((group) => {
                      const items = sublimationProducts.filter(
                        (product) => product.sublimationGroup === group
                      );
                      return (
                        <div key={group}>
                          <h3 className="mb-2.5 text-[11px] font-extrabold tracking-[0.06em] uppercase theme-subtle">
                            {group}
                          </h3>
                          <ul className="space-y-1">
                            {items.map((item) => (
                              <li key={item.id}>
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => chooseProduct(item.id)}
                                  className={`group flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer ${
                                    siteTheme === 'oscuro'
                                      ? 'hover:bg-white/8'
                                      : 'hover:bg-[#00A8C8]/10'
                                  }`}
                                >
                                  <span className="text-sm font-medium theme-text truncate">
                                    {item.title}
                                  </span>
                                  <span className="text-xs font-bold tabular-nums theme-muted shrink-0">
                                    {item.priceLabel}
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--site-border)] theme-surface px-6 py-3">
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <span className="font-medium theme-subtle">Otras técnicas:</span>
                      {otherServices.map((svc) => (
                        <button
                          key={svc.id}
                          type="button"
                          role="menuitem"
                          onClick={() => chooseProduct(svc.id)}
                          className="inline-flex items-center gap-1.5 font-semibold theme-text hover:text-[var(--site-accent)] transition-colors cursor-pointer"
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: svc.colorHex }}
                            aria-hidden="true"
                          />
                          <span>
                            {svc.title} ({svc.priceLabel})
                          </span>
                        </button>
                      ))}
                    </div>

                    <a
                      href="#productos"
                      onClick={() => setProductsMenuOpen(false)}
                      className="inline-flex items-center gap-1 text-xs font-bold theme-text hover:opacity-70 whitespace-nowrap cursor-pointer"
                    >
                      <span>Ver todo el catálogo</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <a
            href="#estudio-3d"
            className="whitespace-nowrap shrink-0 font-bold theme-accent transition-opacity hover:opacity-75 hover:underline underline-offset-4"
          >
            Estudio 3D
          </a>
          <a
            href="#personaliza"
            className="whitespace-nowrap shrink-0 transition-opacity hover:opacity-65 hover:underline underline-offset-4"
          >
            Personaliza
          </a>
          <a
            href="#como-pedir"
            className="whitespace-nowrap shrink-0 transition-opacity hover:opacity-65 hover:underline underline-offset-4"
          >
            Cómo pedir
          </a>
        </nav>

        <div className="flex items-center gap-2 shrink-0">

          {/* Site Color Theme Switcher */}
          <div ref={themeMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setProductsMenuOpen(false);
                setThemeMenuOpen((prev) => !prev);
              }}
              aria-expanded={themeMenuOpen}
              aria-haspopup="menu"
              aria-label={`Cambiar color de la página (actual: ${activeThemeOption.label})`}
              title="Cambiar color de la página"
              className="inline-flex h-11 min-w-[44px] md:h-10 items-center justify-center gap-2 rounded-full border theme-card px-2.5 sm:px-3 text-xs font-bold shadow-xs transition-transform duration-150 hover:scale-[1.03] cursor-pointer"
            >
              <Palette className="h-4 w-4 theme-accent" aria-hidden="true" />
              <span
                className="h-3.5 w-3.5 rounded-full border border-black/20 shrink-0"
                style={{ backgroundColor: activeThemeOption.swatch }}
                aria-hidden="true"
              />
            </button>

            <AnimatePresence>
              {themeMenuOpen && (
                <motion.div
                  role="menu"
                  aria-label="Colores de la página"
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute right-0 top-12 z-50 w-52 overflow-hidden rounded-2xl border theme-card p-2 shadow-[0_20px_48px_-16px_rgba(11,13,18,0.32)]"
                >
                  <p className="px-2.5 pt-1 pb-2 text-[10px] font-extrabold uppercase tracking-[0.08em] theme-subtle">
                    Color de la página
                  </p>
                  <div className="space-y-1">
                    {SITE_THEMES.map((option) => {
                      const isActive = option.id === siteTheme;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isActive}
                          onClick={() => {
                            onChangeTheme(option.id);
                            setThemeMenuOpen(false);
                          }}
                          className="flex min-h-[44px] md:min-h-0 w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-bold transition-colors cursor-pointer hover:opacity-85"
                          style={{
                            backgroundColor: isActive
                              ? siteTheme === 'oscuro'
                                ? 'rgba(255,255,255,0.1)'
                                : 'rgba(11,13,18,0.06)'
                              : 'transparent',
                          }}
                        >
                          <span className="flex items-center gap-2.5">
                            <span
                              className="h-5 w-5 rounded-full border"
                              style={{
                                backgroundColor: option.swatch,
                                borderColor: isActive ? option.ring : 'rgba(0,0,0,0.2)',
                              }}
                              aria-hidden="true"
                            />
                            <span className="theme-text">{option.label}</span>
                          </span>
                          {isActive && (
                            <Check className="h-4 w-4 theme-accent" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <motion.button
            key={`header-cart-${cartPulseNonce}`}
            type="button"
            data-cart-target="desktop"
            onClick={onOpenCart}
            initial={cartPulseNonce > 0 ? { scale: 1 } : false}
            animate={cartPulseNonce > 0 ? { scale: [1, 1.18, 0.94, 1] } : undefined}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
            className="hidden md:inline-flex h-11 md:h-10 items-center gap-2 rounded-full bg-[var(--site-btn-bg)] pl-3 sm:pl-4 pr-1.5 text-sm font-semibold text-[var(--site-btn-text)] transition-colors duration-150 hover:bg-[var(--site-btn-hover)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="hidden sm:inline">Ver carrito</span>
            <ShoppingCart className="h-4 w-4 opacity-90" aria-hidden="true" />
            <motion.span
              key={`header-badge-${cartCount}-${cartPulseNonce}`}
              initial={cartPulseNonce > 0 ? { scale: 0.7 } : false}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 520, damping: 18 }}
              className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-[#FFD13B] px-1.5 text-xs font-extrabold tabular-nums text-[#0B0D12]"
            >
              {cartCount}
            </motion.span>
          </motion.button>

          <button
            ref={mobileMenuBtnRef}
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full theme-text hover:bg-black/5 md:hidden transition-colors cursor-pointer"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.nav
            key="mobile-nav-sheet"
            aria-label="Navegación móvil"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className={`ios-glass safe-pb max-h-[calc(100dvh-58px)] overflow-y-auto overscroll-contain border-t px-4 sm:px-5 py-3 md:hidden shadow-[0_24px_48px_-20px_rgba(11,13,18,0.35)] ${
              siteTheme === 'oscuro'
                ? 'border-white/12 bg-[#0F1625]/95 text-white'
                : 'border-gray-200/80 bg-white/95 text-[#0B0D12]'
            }`}
          >
            <button
              type="button"
              onClick={() => setMobileSublimationOpen((prev) => !prev)}
              aria-expanded={mobileSublimationOpen}
              className={`flex min-h-[48px] w-full items-center justify-between text-sm font-bold border-b ${
                siteTheme === 'oscuro' ? 'border-white/10 text-white' : 'border-gray-100 text-[#0B0D12]'
              }`}
            >
              <span>Productos de sublimación ({sublimationProducts.length})</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  mobileSublimationOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatePresence initial={false}>
              {mobileSublimationOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className="overflow-hidden"
                >
                  <div
                    className={`py-3 space-y-4 border-b ${
                      siteTheme === 'oscuro' ? 'border-white/10' : 'border-gray-100'
                    }`}
                  >
                    {SUBLIMATION_GROUPS.map((group) => {
                      const items = sublimationProducts.filter(
                        (product) => product.sublimationGroup === group
                      );
                      return (
                        <div key={group}>
                          <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-[0.06em] theme-subtle">
                            {group}
                          </p>
                          <div className="space-y-1">
                            {items.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => chooseProduct(item.id)}
                                className={`flex min-h-[44px] w-full items-center justify-between rounded-xl py-2 px-3 text-left text-sm transition-transform active:scale-[0.98] ${
                                  siteTheme === 'oscuro'
                                    ? 'text-white active:bg-white/10'
                                    : 'text-[#0B0D12] active:bg-gray-100'
                                }`}
                              >
                                <span className="font-medium">{item.title}</span>
                                <span className="text-xs font-bold tabular-nums theme-accent">
                                  {item.priceLabel}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}

                    <div
                      className={`pt-2 border-t space-y-1 ${
                        siteTheme === 'oscuro' ? 'border-white/10' : 'border-gray-100'
                      }`}
                    >
                      {otherServices.map((svc) => (
                        <button
                          key={svc.id}
                          type="button"
                          onClick={() => chooseProduct(svc.id)}
                          className={`flex min-h-[44px] w-full items-center justify-between rounded-xl py-2 px-3 text-left text-sm font-medium transition-transform active:scale-[0.98] ${
                            siteTheme === 'oscuro'
                              ? 'text-white active:bg-white/10'
                              : 'text-[#0B0D12] active:bg-gray-100'
                          }`}
                        >
                          <span>{svc.title}</span>
                          <span className="text-xs font-bold tabular-nums theme-accent">
                            {svc.priceLabel}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="divide-y divide-gray-100/20">
              <a
                href="#estudio-3d"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[48px] items-center justify-between text-sm font-bold theme-accent active:opacity-70"
              >
                <span>Estudio 3D (Tazas, termos y covers)</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <a
                href="#personaliza"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[48px] items-center justify-between text-sm font-medium theme-text active:opacity-70"
              >
                <span>Personaliza</span>
                <ArrowRight className="h-4 w-4 theme-subtle" aria-hidden="true" />
              </a>
              <a
                href="#como-pedir"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[48px] items-center justify-between text-sm font-medium theme-text active:opacity-70"
              >
                <span>Cómo pedir</span>
                <ArrowRight className="h-4 w-4 theme-subtle" aria-hidden="true" />
              </a>
              <a
                href="#contacto"
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[48px] items-center justify-between text-sm font-medium theme-text active:opacity-70"
              >
                <span>Contacto</span>
                <ArrowRight className="h-4 w-4 theme-subtle" aria-hidden="true" />
              </a>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
