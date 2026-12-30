import { type PointerEvent } from 'react';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react';
import { PRODUCTS } from '../data/iluminaData';
import type { HeroImagesConfig, ProductId, ProductItem } from '../types';

interface HeroShowcaseProps {
  products?: ProductItem[];
  heroImages?: HeroImagesConfig;
  scrollProgress?: MotionValue<number>;
  onSelectProduct: (id: ProductId) => void;
}

const SPRING_CONFIG = {
  stiffness: 110,
  damping: 12,
};

export function HeroShowcase({
  products = PRODUCTS,
  heroImages,
  scrollProgress,
  onSelectProduct,
}: HeroShowcaseProps) {
  const prefersReducedMotion = useReducedMotion();
  const fallbackScroll = useMotionValue(0);
  const progress = scrollProgress ?? fallbackScroll;

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  // Pointer-reactive spring offsets
  const cyanX = useSpring(useTransform(mouseX, (x) => x * -0.14), SPRING_CONFIG);
  const cyanY = useSpring(useTransform(mouseY, (y) => y * -0.1), SPRING_CONFIG);

  const magentaX = useSpring(useTransform(mouseX, (x) => x * 0.14), SPRING_CONFIG);
  const magentaY = useSpring(useTransform(mouseY, (y) => y * -0.08), SPRING_CONFIG);

  const yellowX = useSpring(useTransform(mouseX, (x) => x * 0.1), SPRING_CONFIG);
  const yellowY = useSpring(useTransform(mouseY, (y) => y * 0.12), SPRING_CONFIG);

  const shirtX = useSpring(useTransform(mouseX, (x) => x * 0.06), SPRING_CONFIG);
  const shirtY = useSpring(useTransform(mouseY, (y) => y * 0.05), SPRING_CONFIG);
  const shirtRotate = useSpring(useTransform(mouseX, (x) => x * 0.018), SPRING_CONFIG);

  const capX = useSpring(useTransform(mouseX, (x) => x * -0.09), SPRING_CONFIG);
  const capY = useSpring(useTransform(mouseY, (y) => y * 0.06), SPRING_CONFIG);
  const capRotate = useSpring(useTransform(mouseX, (x) => x * -0.025), SPRING_CONFIG);

  const dtfX = useSpring(useTransform(mouseX, (x) => x * 0.085), SPRING_CONFIG);
  const dtfY = useSpring(useTransform(mouseY, (y) => y * -0.06), SPRING_CONFIG);
  const dtfRotate = useSpring(useTransform(mouseX, (x) => x * 0.022), SPRING_CONFIG);

  // Multi-layer scroll parallax separation
  const scrollMainY = useTransform(progress, [0, 1], [0, -24]);
  const scrollLeftY = useTransform(progress, [0, 1], [0, 38]);
  const scrollLeftX = useTransform(progress, [0, 1], [0, -20]);
  const scrollRightY = useTransform(progress, [0, 1], [0, 54]);
  const scrollRightX = useTransform(progress, [0, 1], [0, 22]);
  const scrollSparksRotate = useTransform(progress, [0, 1], [0, 28]);

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const offsetX = event.clientX - (rect.left + rect.width / 2);
    const offsetY = event.clientY - (rect.top + rect.height / 2);
    mouseX.set(Math.max(-140, Math.min(140, offsetX)));
    mouseY.set(Math.max(-120, Math.min(120, offsetY)));
  };

  const handlePointerLeave = () => {
    mouseX.set(0);
    mouseY.set(0);
  };

  const shirt = products.find((p) => p.id === 'camisetas') ?? products[0] ?? PRODUCTS[0];
  const cap = products.find((p) => p.id === 'gorras') ?? products[1] ?? products[0] ?? PRODUCTS[1];
  const dtf = products.find((p) => p.id === 'dtf') ?? products[2] ?? products[0] ?? PRODUCTS[2];

  const mainSrc = heroImages?.main || shirt.image;
  const leftSrc = heroImages?.left || cap.image;
  const rightSrc = heroImages?.right || dtf.image;

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="relative mx-auto w-full max-w-[540px] aspect-[540/430] select-none"
    >
      {/* Background CMY vibrant ink circles — staged entrance, pointer/scroll reactive (no idle loop) */}
      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { x: cyanX, y: cyanY }}
        initial={prefersReducedMotion ? undefined : { scale: 0.9, opacity: 0 }}
        animate={prefersReducedMotion ? undefined : { scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 130, damping: 20, delay: 0.04 }}
        className="pointer-events-none absolute left-[10%] top-[4%] h-[62%] w-[52%] rounded-full bg-[#00A8C8]"
      />
      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { x: magentaX, y: magentaY }}
        initial={prefersReducedMotion ? undefined : { scale: 0.88, opacity: 0 }}
        animate={prefersReducedMotion ? undefined : { scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 130, damping: 20, delay: 0.12 }}
        className="pointer-events-none absolute right-[1%] top-[24%] h-[44%] w-[36%] rounded-full bg-[#EE3B88]"
      />
      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { x: yellowX, y: yellowY }}
        initial={prefersReducedMotion ? undefined : { scale: 0.88, opacity: 0 }}
        animate={prefersReducedMotion ? undefined : { scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 130, damping: 20, delay: 0.2 }}
        className="pointer-events-none absolute right-[11%] bottom-[4%] h-[34%] w-[28%] rounded-full bg-[#FFD13B]"
      />

      {/* Playful hand-drawn ink spark rays top-right */}
      <motion.svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        fill="none"
        initial={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.6 }}
        animate={prefersReducedMotion ? undefined : { opacity: 1, scale: 1 }}
        transition={{ duration: 0.55, delay: 0.45, type: 'spring', stiffness: 220, damping: 16 }}
        style={prefersReducedMotion ? undefined : { rotate: scrollSparksRotate }}
        className="pointer-events-none absolute right-[6%] top-[4%] h-12 w-12 theme-text"
      >
        <path
          d="M14 48L28 16M26 52L46 28M34 56L56 44"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </motion.svg>

      {/* Main focal product card */}
      <motion.div
        style={prefersReducedMotion ? undefined : { y: scrollMainY }}
        initial={prefersReducedMotion ? undefined : { opacity: 0, y: 28, scale: 0.9 }}
        animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 150, damping: 18, delay: 0.12 }}
        className="absolute left-[22%] top-[7%] z-10 w-[56%] aspect-[4/3]"
      >
        <motion.button
          type="button"
          onClick={() => onSelectProduct(shirt.id)}
          aria-label={`Ver ${shirt.title} desde ${shirt.priceLabel}`}
          style={
            prefersReducedMotion ? undefined : { x: shirtX, y: shirtY, rotate: shirtRotate }
          }
          whileHover={prefersReducedMotion ? undefined : { scale: 1.045, y: -4 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.97 }}
          className="glass-hero-frame relative h-full w-full overflow-hidden rounded-[26px] p-2 cursor-pointer"
        >
          <div className="glass-product-stage relative h-full w-full overflow-hidden rounded-[17px] bg-[#00A8C8]">
            <img
              src={mainSrc}
              alt={shirt.imageAlt}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <span aria-hidden="true" className="glass-photo-sheen pointer-events-none absolute inset-0" />
          </div>
        </motion.button>
      </motion.div>

      {/* Foreground left */}
      <motion.div
        style={prefersReducedMotion ? undefined : { x: scrollLeftX, y: scrollLeftY }}
        initial={prefersReducedMotion ? undefined : { opacity: 0, x: -32, y: 24, scale: 0.88 }}
        animate={prefersReducedMotion ? undefined : { opacity: 1, x: 0, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 145, damping: 17, delay: 0.24 }}
        className="absolute left-[2%] bottom-[8%] z-20 w-[44%] aspect-[4/3]"
      >
        <motion.button
          type="button"
          onClick={() => onSelectProduct(cap.id)}
          aria-label={`Ver ${cap.title} desde ${cap.priceLabel}`}
          style={prefersReducedMotion ? undefined : { x: capX, y: capY, rotate: capRotate }}
          whileHover={prefersReducedMotion ? undefined : { scale: 1.06, rotate: -1 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
          className="glass-hero-frame relative h-full w-full overflow-hidden rounded-[20px] p-1.5 -rotate-3 cursor-pointer"
        >
          <div className="glass-product-stage relative h-full w-full overflow-hidden rounded-[13px] bg-[#EE3B88]">
            <img
              src={leftSrc}
              alt={cap.imageAlt}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <span aria-hidden="true" className="glass-photo-sheen pointer-events-none absolute inset-0" />
          </div>
        </motion.button>
      </motion.div>

      {/* Foreground right */}
      <motion.div
        style={prefersReducedMotion ? undefined : { x: scrollRightX, y: scrollRightY }}
        initial={prefersReducedMotion ? undefined : { opacity: 0, x: 32, y: 28, scale: 0.88 }}
        animate={prefersReducedMotion ? undefined : { opacity: 1, x: 0, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 145, damping: 17, delay: 0.34 }}
        className="absolute right-[4%] bottom-[6%] z-20 w-[40%] aspect-[4/3]"
      >
        <motion.button
          type="button"
          onClick={() => onSelectProduct(dtf.id)}
          aria-label={`Ver ${dtf.title} desde ${dtf.priceLabel}`}
          style={prefersReducedMotion ? undefined : { x: dtfX, y: dtfY, rotate: dtfRotate }}
          whileHover={prefersReducedMotion ? undefined : { scale: 1.06, rotate: 1 }}
          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
          className="glass-hero-frame relative h-full w-full overflow-hidden rounded-[20px] p-1.5 rotate-3 cursor-pointer"
        >
          <div className="glass-product-stage relative h-full w-full overflow-hidden rounded-[13px] bg-[#FFD13B]">
            <img
              src={rightSrc}
              alt={dtf.imageAlt}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
            <span aria-hidden="true" className="glass-photo-sheen pointer-events-none absolute inset-0" />
          </div>
        </motion.button>
      </motion.div>
    </div>
  );
}
