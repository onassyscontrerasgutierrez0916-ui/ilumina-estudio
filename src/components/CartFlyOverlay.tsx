import { motion } from 'motion/react';
import { ShoppingBag } from 'lucide-react';

export interface FlyingCartItem {
  id: string;
  imageUrl: string | null;
  colorHex: string;
  title: string;
  startX: number;
  startY: number;
  startSize: number;
  endX: number;
  endY: number;
}

export function getVisibleCartTargetRect(): DOMRect | null {
  if (typeof window === 'undefined') return null;
  const preferred =
    window.innerWidth < 768
      ? '[data-cart-target="mobile"]'
      : '[data-cart-target="desktop"]';
  const fallback =
    window.innerWidth < 768
      ? '[data-cart-target="desktop"]'
      : '[data-cart-target="mobile"]';

  const candidates = [
    document.querySelector<HTMLElement>(preferred),
    document.querySelector<HTMLElement>(fallback),
  ];

  for (const el of candidates) {
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && rect.bottom > 0) {
      return rect;
    }
  }
  return null;
}

export function buildFlyingCartItem(
  params: {
    imageUrl: string | null;
    colorHex: string;
    title: string;
    sourceRect?: DOMRect | null;
  }
): FlyingCartItem | null {
  const targetRect = getVisibleCartTargetRect();
  if (!targetRect) return null;

  const endX = targetRect.left + targetRect.width * 0.5;
  const endY = targetRect.top + targetRect.height * 0.5;

  const fallbackW = 112;
  const startX = params.sourceRect
    ? params.sourceRect.left + params.sourceRect.width * 0.5
    : window.innerWidth * 0.5;
  const startY = params.sourceRect
    ? params.sourceRect.top + params.sourceRect.height * 0.5
    : window.innerHeight * 0.45;
  const rawSize = params.sourceRect
    ? Math.min(params.sourceRect.width, params.sourceRect.height)
    : fallbackW;
  const startSize = Math.max(88, Math.min(168, Math.round(rawSize)));

  return {
    id: `fly-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    imageUrl: params.imageUrl,
    colorHex: params.colorHex,
    title: params.title,
    startX,
    startY,
    startSize,
    endX,
    endY,
  };
}

interface CartFlyOverlayProps {
  items: FlyingCartItem[];
  onLand: (id: string) => void;
}

export function CartFlyOverlay({ items, onLand }: CartFlyOverlayProps) {
  if (items.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[80] overflow-hidden"
    >
      {items.map((item) => {
        const half = item.startSize * 0.5;
        const goingRight = item.endX >= item.startX;
        const midX = item.startX + (item.endX - item.startX) * 0.46;
        const goingDown = item.endY > item.startY;
        const arcLift = goingDown
          ? 74
          : Math.min(82, Math.max(36, Math.abs(item.endY - item.startY) * 0.22));
        const midY = Math.min(item.startY, item.endY) - arcLift;

        return (
          <motion.div
            key={item.id}
            initial={{
              x: item.startX - half,
              y: item.startY - half,
              scale: 1,
              rotate: 0,
              opacity: 1,
              borderRadius: '24px',
            }}
            animate={{
              x: [item.startX - half, midX - half, item.endX - half],
              y: [item.startY - half, midY - half, item.endY - half],
              scale: [1, 0.72, 0.14],
              rotate: [0, goingRight ? -9 : 9, goingRight ? 18 : -18],
              opacity: [1, 0.98, 0.28],
              borderRadius: ['24px', '36px', '50%'],
            }}
            transition={{
              duration: 0.72,
              times: [0, 0.42, 1],
              ease: [0.22, 0.85, 0.3, 1],
            }}
            onAnimationComplete={() => onLand(item.id)}
            className="fixed left-0 top-0 overflow-hidden bg-white ring-[3px] ring-white shadow-[0_24px_48px_-12px_rgba(11,13,18,0.48)]"
            style={{
              width: item.startSize,
              height: item.startSize,
              transformOrigin: 'center center',
            }}
          >
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                alt={item.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div
                className="flex h-full w-full items-center justify-center text-white"
                style={{ backgroundColor: item.colorHex || '#D1116B' }}
              >
                <ShoppingBag className="h-10 w-10" strokeWidth={2.2} />
              </div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
