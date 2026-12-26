import { motion } from 'motion/react';
import { Heart, ShoppingBag, Store, User } from 'lucide-react';
import type { SiteThemeId } from '../utils/siteThemes';

export type MobileNavTab = 'tienda' | 'favoritos' | 'carrito' | 'admin';

interface MobileBottomNavProps {
  activeTab: MobileNavTab;
  favoriteCount: number;
  cartCount: number;
  siteTheme: SiteThemeId;
  onSelectTienda: () => void;
  onSelectFavoritos: () => void;
  onSelectCarrito: () => void;
  onSelectAdmin: () => void;
}

export function MobileBottomNav({
  activeTab,
  favoriteCount,
  cartCount,
  siteTheme,
  onSelectTienda,
  onSelectFavoritos,
  onSelectCarrito,
  onSelectAdmin,
}: MobileBottomNavProps) {
  const isDark = siteTheme === 'oscuro';

  const items: Array<{
    id: MobileNavTab;
    label: string;
    icon: typeof Store;
    badge?: number;
    onClick: () => void;
  }> = [
    { id: 'tienda', label: 'Catálogo', icon: Store, onClick: onSelectTienda },
    {
      id: 'favoritos',
      label: 'Favoritos',
      icon: Heart,
      badge: favoriteCount > 0 ? favoriteCount : undefined,
      onClick: onSelectFavoritos,
    },
    {
      id: 'carrito',
      label: 'Carrito',
      icon: ShoppingBag,
      badge: cartCount > 0 ? cartCount : undefined,
      onClick: onSelectCarrito,
    },
    { id: 'admin', label: 'Cuenta', icon: User, onClick: onSelectAdmin },
  ];

  return (
    <nav
      aria-label="Navegación rápida móvil"
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-1/2 z-40 w-[min(92vw,360px)] -translate-x-1/2 md:hidden"
    >
      <div
        className={`flex items-center justify-between rounded-full border p-1.5 backdrop-blur-lg shadow-[0_18px_40px_-14px_rgba(11,13,18,0.42)] ${
          isDark
            ? 'border-white/15 bg-[#121826]/92 text-white'
            : 'border-black/8 bg-white/95 text-[#0B0D12]'
        }`}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              aria-label={item.label}
              data-cart-target={item.id === 'carrito' ? '' : undefined}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex h-12 flex-1 items-center justify-center rounded-full transition-colors cursor-pointer ${
                isActive
                  ? 'text-white'
                  : isDark
                    ? 'text-white/70 hover:text-white'
                    : 'text-[#0B0D12]/70 hover:text-[#0B0D12]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="mobile-bottom-nav-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 32 }}
                  className="absolute inset-0 rounded-full theme-accent-bg shadow-[0_8px_18px_-8px_rgba(209,17,107,0.65)]"
                  aria-hidden="true"
                />
              )}

              <span className="relative z-10 inline-flex items-center justify-center">
                <Icon
                  className={`h-5 w-5 ${
                    item.id === 'favoritos' && isActive ? 'fill-white' : ''
                  }`}
                  strokeWidth={isActive ? 2.4 : 2}
                  aria-hidden="true"
                />
                {item.badge !== undefined && (
                  <span
                    className={`absolute -right-2.5 -top-2 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-extrabold tabular-nums ring-2 ${
                      isDark ? 'ring-[#121826]' : 'ring-white'
                    } ${
                      isActive
                        ? 'bg-[#FFD13B] text-[#0B0D12]'
                        : 'bg-[#D1116B] text-white'
                    }`}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
