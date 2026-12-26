import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Check, ChevronDown, Menu, Palette, ShoppingCart, Smartphone, X } from 'lucide-react';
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
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [productsMenuOpen, setProductsMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [mobileSublimationOpen, setMobileSublimationOpen] = useState(true);
  const [scrolled, setScrolled] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const themeMenuRef = useRef<HTMLDivElement | null>(null);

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

  const chooseProduct = (id: ProductId) => {
    setProductsMenuOpen(false);
    setMenuOpen(false);
    onSelectProduct(id);
  };

  const activeThemeOption =
    SITE_THEMES.find((item) => item.id === siteTheme) ?? SITE_THEMES[0];

  return (
    <header
      className={`sticky top-0 z-40 border-b pt-[env(safe-area-inset-top,0px)] theme-header ${
        scrolled ? 'backdrop-blur-md shadow-[0_6px_24px_-18px_rgba(11,13,18,0.22)]' : ''
      }`}
    >
      <div className="mx-auto flex h-[72px] max-w-[1200px] 2xl:max-w-[1640px] min-[2200px]:max-w-[2000px] items-center justify-between gap-2 sm:gap-8 px-4 sm:px-6 lg:px-10">
        <a href="#inicio" className="shrink-0" aria-label={`${storeName} — Inicio`}>
          <IluminaLogo
            inverted={siteTheme === 'oscuro'}
            logoUrl={logoUrl}
            logoHeight={logoHeight}
            alt={storeName}
          />
        </a>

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
                  className="fixed left-1/2 top-[76px] z-50 w-[min(92vw,760px)] -translate-x-1/2 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-[0_24px_56px_-18px_rgba(11,13,18,0.22)]"
                >
                  <div className="flex items-center justify-between border-b border-gray-100 bg-[#FAFAFB] px-6 py-3.5">
                    <div>
                      <p className="font-display text-sm font-extrabold tracking-tight text-[#0B0D12]">
                        Productos de sublimación
                      </p>
                      <p className="text-xs text-[#475467]">
                        Elige cualquiera para subir tu diseño y cotizar al instante
                      </p>
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-[#007A94]">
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
                          <h3 className="mb-2.5 text-[11px] font-extrabold tracking-[0.06em] uppercase text-[#475467]">
                            {group}
                          </h3>
                          <ul className="space-y-1">
                            {items.map((item) => (
                              <li key={item.id}>
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => chooseProduct(item.id)}
                                  className="group flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[#00A8C8]/10 cursor-pointer"
                                >
                                  <span className="text-sm font-medium text-[#0B0D12] group-hover:text-[#00647A] truncate">
                                    {item.title}
                                  </span>
                                  <span className="text-xs font-bold tabular-nums text-[#D1116B] shrink-0">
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

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 bg-[#FAFAFB] px-6 py-3">
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <span className="font-medium text-[#475467]">Otras técnicas:</span>
                      {otherServices.map((svc) => (
                        <button
                          key={svc.id}
                          type="button"
                          role="menuitem"
                          onClick={() => chooseProduct(svc.id)}
                          className="inline-flex items-center gap-1.5 font-semibold text-[#0B0D12] hover:text-[#D1116B] transition-colors cursor-pointer"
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

                    <button
                      type="button"
                      onClick={() => {
                        setProductsMenuOpen(false);
                        onOpenAdmin();
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#0B0D12] hover:text-[#D1116B] whitespace-nowrap cursor-pointer"
                    >
                      <span>Administrar catálogo</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <a
            href="#estudio-3d"
            className="whitespace-nowrap shrink-0 font-bold text-[#D1116B] transition-opacity hover:opacity-75 hover:underline underline-offset-4"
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
          <button
            type="button"
            onClick={onOpenAdmin}
            className="whitespace-nowrap shrink-0 theme-subtle transition-opacity hover:opacity-100 hover:underline underline-offset-4 cursor-pointer"
          >
            Admin
          </button>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Interactive Mobile Phone Preview Button */}
          {!hideMobilePreviewButton && onOpenMobilePreview && (
            <button
              type="button"
              onClick={() => {
                setProductsMenuOpen(false);
                setThemeMenuOpen(false);
                onOpenMobilePreview();
              }}
              aria-label="Ver cómo se ve en teléfono"
              title="Vista móvil"
              className="hidden sm:inline-flex h-10 items-center gap-1.5 rounded-full border theme-card px-3 text-xs font-bold theme-text shadow-xs transition-transform duration-150 hover:scale-[1.03] cursor-pointer"
            >
              <Smartphone className="h-4 w-4 text-[#00A8C8]" aria-hidden="true" />
              <span className="hidden lg:inline whitespace-nowrap">Móvil</span>
            </button>
          )}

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
              className="inline-flex h-10 items-center gap-2 rounded-full border theme-card px-3 text-xs font-bold shadow-xs transition-transform duration-150 hover:scale-[1.03] cursor-pointer"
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
                          className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-bold transition-colors cursor-pointer hover:opacity-85"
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

          <button
            type="button"
            onClick={onOpenCart}
            data-cart-target
            className="hidden md:inline-flex h-10 items-center gap-2 rounded-full bg-[#0B0D12] pl-3.5 sm:pl-4 pr-1.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#1E2430] whitespace-nowrap shrink-0 cursor-pointer border border-white/10"
          >
            <span className="hidden sm:inline">Ver carrito</span>
            <ShoppingCart className="h-4 w-4 text-white/90" aria-hidden="true" />
            <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-[#FFD13B] px-1.5 text-xs font-extrabold tabular-nums text-[#0B0D12]">
              {cartCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full theme-text hover:bg-black/5 md:hidden transition-colors"
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          aria-label="Navegación móvil"
          className="max-h-[80dvh] overflow-y-auto border-t border-gray-200 bg-white px-6 py-3 md:hidden"
        >
          <button
            type="button"
            onClick={() => setMobileSublimationOpen((prev) => !prev)}
            aria-expanded={mobileSublimationOpen}
            className="flex h-12 w-full items-center justify-between text-sm font-bold text-[#0B0D12] border-b border-gray-100"
          >
            <span>Productos de sublimación ({sublimationProducts.length})</span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${
                mobileSublimationOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {mobileSublimationOpen && (
            <div className="py-3 space-y-4 border-b border-gray-100">
              {SUBLIMATION_GROUPS.map((group) => {
                const items = sublimationProducts.filter(
                  (product) => product.sublimationGroup === group
                );
                return (
                  <div key={group}>
                    <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#475467]">
                      {group}
                    </p>
                    <div className="space-y-1">
                      {items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => chooseProduct(item.id)}
                          className="flex w-full items-center justify-between rounded-lg py-2 px-2 text-left text-sm text-[#0B0D12] hover:bg-gray-50"
                        >
                          <span>{item.title}</span>
                          <span className="text-xs font-bold tabular-nums text-[#D1116B]">
                            {item.priceLabel}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}

              <div className="pt-2 border-t border-gray-100 space-y-1">
                {otherServices.map((svc) => (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => chooseProduct(svc.id)}
                    className="flex w-full items-center justify-between rounded-lg py-2 px-2 text-left text-sm font-medium text-[#0B0D12] hover:bg-gray-50"
                  >
                    <span>{svc.title}</span>
                    <span className="text-xs font-bold tabular-nums text-[#D1116B]">
                      {svc.priceLabel}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <a
            href="#estudio-3d"
            onClick={() => setMenuOpen(false)}
            className="flex h-12 items-center text-sm font-bold text-[#D1116B] border-b border-gray-100"
          >
            Estudio 3D (Tazas y termos)
          </a>
          <a
            href="#personaliza"
            onClick={() => setMenuOpen(false)}
            className="flex h-12 items-center text-sm font-medium text-[#0B0D12] border-b border-gray-100"
          >
            Personaliza
          </a>
          <a
            href="#como-pedir"
            onClick={() => setMenuOpen(false)}
            className="flex h-12 items-center text-sm font-medium text-[#0B0D12] border-b border-gray-100"
          >
            Cómo pedir
          </a>
          <a
            href="#contacto"
            onClick={() => setMenuOpen(false)}
            className="flex h-12 items-center text-sm font-medium text-[#0B0D12] border-b border-gray-100"
          >
            Contacto
          </a>
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onOpenAdmin();
            }}
            className="flex h-12 w-full items-center text-sm font-bold text-[#D1116B]"
          >
            Panel de administrador
          </button>
        </nav>
      )}
    </header>
  );
}
