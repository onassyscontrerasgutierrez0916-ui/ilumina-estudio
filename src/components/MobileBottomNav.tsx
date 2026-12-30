import { motion } from 'motion/react';
import { Box, Heart, ShoppingBag, Store } from 'lucide-react';
import type { SiteThemeId } from '../utils/siteThemes';

export type MobileNavTab = 'tienda' | 'estudio3d' | 'favoritos' | 'carrito';

interface MobileBottomNavProps {
  activeTab: MobileNavTab;
  favoriteCount: number;
  cartCount: number;
  siteTheme: SiteThemeId;
  onSelectTienda: () => void;
  onSelectEstudio3D: () => void;
  onSelectFavoritos: () => void;
  onSelectCarrito: () => void;
  cartPulseNonce?: number;
}

export function MobileBottomNav({
  activeTab,
  favoriteCount,
  cartCount,
  siteTheme,
  onSelectTienda,
  onSelectEstudio3D,
  onSelectFavoritos,
  onSelectCarrito,
  cartPulseNonce = 0,
}: MobileBottomNavProps) {
  const isDark = siteTheme === 'oscuro';

  const items: Array<{
    id: MobileNavTab;
    label: string;
    icon: typeof Store;
    badge?: number;
    onClick: () => void;
  }> = [
    { id: 'tienda', label: 'Tienda', icon: Store, onClick: onSelectTienda },
    { id: 'estudio3d', label: '3D', icon: Box, onClick: onSelectEstudio3D },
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
  ];

  return (
    <nav
      aria-label="Navegación rápida móvil"
      className="fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-1/2 z-40 w-[min(94vw,404px)] -translate-x-1/2 md:hidden"
    >
      <div
        className={`ios-glass flex items-center justify-between gap-2 rounded-[28px] border p-1.5 shadow-[0_18px_44px_-16px_rgba(11,13,18,0.45)] ${
          isDark
            ? 'border-white/14 bg-[#111725]/82 text-white'
            : 'border-black/10 bg-white/84 text-[#0B0D12]'
        }`}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <motion.button
              key={item.id === 'carrito' ? `${item.id}-${cartPulseNonce}` : item.id}
              type="button"
              data-cart-target={item.id === 'carrito' ? 'mobile' : undefined}
              whileTap={{ scale: 0.9 }}
              initial={item.id === 'carrito' && cartPulseNonce > 0 ? { scale: 1 } : false}
              animate={
                item.id === 'carrito' && cartPulseNonce > 0
                  ? { scale: [1, 1.24, 0.92, 1] }
                  : undefined
              }
              transition={
                item.id === 'carrito' && cartPulseNonce > 0
                  ? { duration: 0.44, ease: [0.22, 1, 0.36, 1] }
                  : { type: 'spring', stiffness: 520, damping: 28 }
              }
              onClick={item.onClick}
              aria-label={item.label}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-[22px] transition-colors cursor-pointer select-none ${
                isActive
                  ? 'text-white'
                  : isDark
                    ? 'text-white/70 active:text-white'
                    : 'text-[#0B0D12]/65 active:text-[#0B0D12]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="mobile-bottom-nav-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-[22px] theme-accent-bg shadow-[0_8px_18px_-8px_rgba(209,17,107,0.68)]"
                  aria-hidden="true"
                />
              )}

              <span className="relative z-10 inline-flex items-center justify-center">
                <Icon
                  className={`h-[19px] w-[19px] ${
                    item.id === 'favoritos' && isActive ? 'fill-white' : ''
                  }`}
                  strokeWidth={isActive ? 2.4 : 2}
                  aria-hidden="true"
                />
                {item.badge !== undefined && (
                  <motion.span
                    key={`${item.id}-${item.badge}-${item.id === 'carrito' ? cartPulseNonce : 0}`}
                    initial={{ scale: 0.6 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 560, damping: 20 }}
                    className={`absolute -right-2.5 -top-1.5 inline-flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-extrabold tabular-nums ring-[1.5px] ${
                      isDark ? 'ring-[#111725]' : 'ring-white'
                    } ${
                      isActive
                        ? 'bg-[#FFD13B] text-[#0B0D12]'
                        : 'theme-accent-bg text-white'
                    }`}
                  >
                    {item.badge > 99 ? '99+' : item.badge}
                  </motion.span>
                )}
              </span>

              <span className="relative z-10 text-[10px] font-bold leading-none tracking-[-0.01em] whitespace-nowrap">
                {item.label}
              </span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
}
