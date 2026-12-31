import { isDesktop, isTouch } from '../lib/touch';
import { useRef, useState, type ReactNode } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';

interface FolderSectionProps {
  id?: string;
  tabLabel: string;
  tabIndex: string;
  accentColor: string;
  sheetAccentColor?: string;
  surfaceClassName?: string;
  tabTextClassName?: string;
  tabOffsetClassName?: string;
  zIndexClass?: string;
  isLast?: boolean;
  children: ReactNode;
}

export function FolderSection({
  id,
  tabLabel,
  tabIndex,
  accentColor,
  sheetAccentColor,
  surfaceClassName = 'theme-canvas',
  tabTextClassName = 'text-white',
  tabOffsetClassName = 'justify-start',
  zIndexClass = 'z-10',
  isLast = false,
  children,
}: FolderSectionProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [isTabHovered, setIsTabHovered] = useState(false);
  const [replayCount, setReplayCount] = useState(0);

  const { scrollYProgress } = useScroll({
    target: wrapperRef,
    offset: isLast ? ['start 98%', 'end 98%'] : ['start 97%', 'start 18%'],
  });

  // Heavy cardstock spring smoothing so opening feels tactile and physical
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 145,
    damping: 22,
    mass: 0.45,
  });

  // Whole folder lifts gently out of stack and settles flat as you scroll
  const folderY = useTransform(smoothProgress, [0, 0.72, 1], [36, 8, 0]);
  const folderScale = useTransform(smoothProgress, [0, 1], [0.97, 1]);
  const folderRotateX = useTransform(smoothProgress, [0, 0.85, 1], [10, 2, 0]);

  // Ear tab rises quietly ahead of the folder body
  const tabY = useTransform(smoothProgress, [0, 0.45, 1], [12, -4, 0]);
  const tabScaleX = useTransform(smoothProgress, [0, 0.85, 1], [0.96, 1.005, 1]);
  const tabProgressScale = useTransform(smoothProgress, [0, 1], [0.08, 1]);

  // 3D hinged front flap inside the ear-tab mini-folder icon
  const iconFlapSkewX = useTransform(smoothProgress, [0, 1], [0, -16]);
  const iconFlapScaleY = useTransform(smoothProgress, [0, 1], [1, 0.72]);

  // Three staggered document sheets fanning softly as the folder opens
  const leftSheetY = useTransform(smoothProgress, [0, 0.48, 1], [18, -22, -8]);
  const leftSheetRotate = useTransform(smoothProgress, [0, 0.48, 1], [-0.4, -2.0, -0.8]);
  const leftSheetX = useTransform(smoothProgress, [0, 0.48, 1], [0, -8, -2]);
  const leftSheetOpacity = useTransform(smoothProgress, [0, 0.2, 0.85, 1], [0.25, 0.88, 0.8, 0.68]);

  const centerSheetY = useTransform(smoothProgress, [0, 0.54, 1], [20, -28, -10]);
  const centerSheetRotate = useTransform(smoothProgress, [0, 0.54, 1], [0.2, -0.3, 0.1]);
  const centerSheetOpacity = useTransform(smoothProgress, [0, 0.22, 0.85, 1], [0.3, 0.92, 0.84, 0.74]);

  const rightSheetY = useTransform(smoothProgress, [0, 0.6, 1], [16, -20, -6]);
  const rightSheetRotate = useTransform(smoothProgress, [0, 0.6, 1], [0.3, 1.8, 0.6]);
  const rightSheetX = useTransform(smoothProgress, [0, 0.6, 1], [0, 8, 2]);
  const rightSheetOpacity = useTransform(smoothProgress, [0, 0.25, 0.85, 1], [0.25, 0.86, 0.78, 0.66]);

  // Folder clasp latch unlocks and swings upward before the lid opens
  const claspRotate = useTransform(smoothProgress, [0, 0.28, 0.52], [0, -14, -42]);
  const claspY = useTransform(smoothProgress, [0, 0.28, 0.58], [0, -6, -30]);
  const claspOpacity = useTransform(smoothProgress, [0, 0.36, 0.6], [1, 0.92, 0]);
  const claspPinScale = useTransform(smoothProgress, [0, 0.24, 0.45], [1, 1.18, 0.6]);

  // Solid beveled cardstock top lid hinged upward across the top spine
  const lidRotateX = useTransform(smoothProgress, [0.06, 0.78, 1], [0, -56, -72]);
  const lidOpacity = useTransform(smoothProgress, [0.06, 0.64, 0.94], [0.68, 0.24, 0]);

  // Inner crease shadow projected down onto folder contents while lid is partially shut
  const creaseShadowOpacity = useTransform(smoothProgress, [0, 0.55, 0.98], [0.36, 0.14, 0]);
  const creaseShadowScaleY = useTransform(smoothProgress, [0, 0.85, 1], [1.05, 0.55, 0.1]);

  // Specular light sweep gliding left-to-right across the folder spine
  const sheenX = useTransform(smoothProgress, [0.12, 0.96], ['-120%', '140%']);
  const sheenOpacity = useTransform(smoothProgress, [0.12, 0.5, 0.96], [0, 0.36, 0]);

  // Inner section contents rise gently out of the folder pocket
  const innerY = useTransform(smoothProgress, [0, 0.92, 1], [20, 2, 0]);
  const innerScale = useTransform(smoothProgress, [0, 1], [0.99, 1]);
  const innerOpacity = useTransform(smoothProgress, [0, 0.38, 1], [0.72, 0.95, 1]);

  // Determine clasp/text accent contrast
  const secondarySheetColor = sheetAccentColor ?? '#FFFFFF';
  const isLightTab = tabTextClassName.includes('0B0D12');

  const handleTabClick = () => {
    setReplayCount((prev) => prev + 1);
    wrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (prefersReducedMotion || isTouch || isDesktop) {
    return (
      <div id={id} className={`relative -mt-6 pt-8 scroll-mt-16 ${zIndexClass}`}>
        <div className="mx-auto max-w-[1200px] xl:max-w-[1520px] px-4 sm:px-6 lg:px-10">
          <div className={`flex ${tabOffsetClassName}`}>
            <div
              className={`relative inline-flex items-center gap-2 rounded-t-2xl px-6 py-2.5 text-[11px] font-extrabold tracking-[0.09em] uppercase ${tabTextClassName}`}
              style={{ backgroundColor: accentColor }}
            >
              <span className="tabular-nums opacity-85">{tabIndex}</span>
              <span>{tabLabel}</span>
            </div>
          </div>
        </div>
        <div
          className={`rounded-t-[32px] lg:rounded-t-[40px] ${surfaceClassName}`}
          style={{ borderTop: `4px solid ${accentColor}` }}
        >
          {children}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      id={id}
      className={`relative -mt-10 sm:-mt-12 pt-14 sm:pt-16 scroll-mt-14 overflow-x-clip ${zIndexClass}`}
      style={{ perspective: '1350px' }}
    >
      {/* Outer scroll-linked cardstock body */}
      <motion.div
        style={{
          y: folderY,
          scale: folderScale,
          rotateX: folderRotateX,
          transformOrigin: 'center top',
          transformStyle: 'preserve-3d',
        }}
        className="will-change-transform"
      >
        {/* Inner replay bounce wrapper (kept strictly separate from scroll transform) */}
        <motion.div
          key={`folder-replay-${replayCount}`}
          animate={replayCount > 0 ? { y: [0, -14, 2, 0] } : undefined}
          transition={{ duration: 0.56, ease: [0.16, 1, 0.3, 1] }}
        >
          {/* Top stack: 3 Fanning Inner Document Sheets + Die-Cut Ear Tab + Unclipping Latch */}
          <div className="relative mx-auto max-w-[1200px] xl:max-w-[1520px] px-4 sm:px-6 lg:px-10">
            {/* Sheet 1 — Left fanning sheet */}
            <motion.div
              aria-hidden="true"
              style={{
                x: leftSheetX,
                y: leftSheetY,
                rotate: leftSheetRotate,
                opacity: leftSheetOpacity,
                transformOrigin: '30% 100%',
              }}
              className="pointer-events-none absolute inset-x-10 sm:inset-x-20 bottom-0 z-0"
            >
              <motion.div
                key={`s1-${replayCount}`}
                animate={
                  replayCount > 0
                    ? { y: [0, -24, 0], rotate: [0, -2.2, 0] }
                    : { y: isTabHovered ? -18 : 0, rotate: isTabHovered ? -1.5 : 0 }
                }
                transition={{
                  type: 'spring',
                  stiffness: 290,
                  damping: 18,
                  delay: replayCount > 0 ? 0.03 : 0,
                }}
                style={{ backgroundColor: '#FFFFFF', transformOrigin: '30% 100%' }}
                className="h-14 rounded-t-[20px] border border-black/12 shadow-[0_-10px_22px_-12px_rgba(11,13,18,0.28)]"
              >
                <div className="flex items-center gap-2 px-5 pt-3 text-[#0B0D12]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: '#00A8C8' }}
                  />
                  <span className="h-1.5 w-14 rounded-full bg-current opacity-15" />
                  <span className="h-1.5 w-7 rounded-full bg-current opacity-10" />
                </div>
              </motion.div>
            </motion.div>

            {/* Sheet 2 — Center main peeking sheet (tinted) */}
            <motion.div
              aria-hidden="true"
              style={{
                y: centerSheetY,
                rotate: centerSheetRotate,
                opacity: centerSheetOpacity,
                transformOrigin: '50% 100%',
              }}
              className="pointer-events-none absolute inset-x-8 sm:inset-x-14 bottom-0 z-[1]"
            >
              <motion.div
                key={`s2-${replayCount}`}
                animate={
                  replayCount > 0
                    ? { y: [0, -30, 0] }
                    : { y: isTabHovered ? -22 : 0 }
                }
                transition={{
                  type: 'spring',
                  stiffness: 310,
                  damping: 17,
                  delay: replayCount > 0 ? 0.06 : 0,
                }}
                style={{
                  backgroundColor: secondarySheetColor,
                  transformOrigin: '50% 100%',
                }}
                className="relative h-16 rounded-t-[22px] border border-black/10 shadow-[0_-12px_26px_-12px_rgba(11,13,18,0.3)]"
              >
                {/* Dog-ear corner fold detail */}
                <span
                  className="pointer-events-none absolute top-0 right-0 h-5 w-5 rounded-tr-[22px] rounded-bl-md bg-black/8 border-l border-b border-black/8"
                />
                <div className="flex items-center gap-2.5 px-6 pt-3 text-[#0B0D12]">
                  <span
                    className="h-2 w-8 rounded-full opacity-80"
                    style={{ backgroundColor: accentColor }}
                  />
                  <span className="h-1.5 w-16 rounded-full bg-current opacity-18" />
                  <span className="h-1.5 w-9 rounded-full bg-current opacity-10" />
                </div>
              </motion.div>
            </motion.div>

            {/* Sheet 3 — Right fanning sheet */}
            <motion.div
              aria-hidden="true"
              style={{
                x: rightSheetX,
                y: rightSheetY,
                rotate: rightSheetRotate,
                opacity: rightSheetOpacity,
                transformOrigin: '70% 100%',
              }}
              className="pointer-events-none absolute inset-x-10 sm:inset-x-20 bottom-0 z-[2]"
            >
              <motion.div
                key={`s3-${replayCount}`}
                animate={
                  replayCount > 0
                    ? { y: [0, -20, 0], rotate: [0, 2.4, 0] }
                    : { y: isTabHovered ? -14 : 0, rotate: isTabHovered ? 1.4 : 0 }
                }
                transition={{
                  type: 'spring',
                  stiffness: 270,
                  damping: 19,
                  delay: replayCount > 0 ? 0.09 : 0,
                }}
                style={{
                  background: `linear-gradient(120deg, #FFFFFF 0%, ${secondarySheetColor} 65%, ${accentColor}28 100%)`,
                  transformOrigin: '70% 100%',
                }}
                className="h-12 rounded-t-[19px] border border-black/10 shadow-[0_-8px_20px_-10px_rgba(11,13,18,0.24)]"
              >
                <div className="flex items-center justify-end gap-2 px-6 pt-2.5 text-[#0B0D12]">
                  <span className="h-1.5 w-10 rounded-full bg-current opacity-15" />
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: '#FFD13B' }}
                  />
                </div>
              </motion.div>
            </motion.div>

            {/* Staggered Die-Cut Folder Ear Tab */}
            <div className={`relative z-20 flex ${tabOffsetClassName}`}>
              <motion.div
                style={{
                  y: tabY,
                  scaleX: tabScaleX,
                  transformOrigin: 'left bottom',
                }}
              >
                <motion.button
                  type="button"
                  onClick={handleTabClick}
                  onHoverStart={() => setIsTabHovered(true)}
                  onHoverEnd={() => setIsTabHovered(false)}
                  whileHover={{ y: -6, scale: 1.03 }}
                  whileTap={{ y: 2, scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 20 }}
                  style={{ backgroundColor: accentColor }}
                  aria-label={`Abrir carpeta ${tabIndex} ${tabLabel}`}
                  className={`group relative inline-flex min-h-[44px] items-center gap-2.5 rounded-t-[20px] px-4 sm:px-6 pt-3 pb-3.5 text-[11px] font-extrabold tracking-[0.09em] uppercase shadow-[0_-14px_30px_-12px_rgba(11,13,18,0.38)] cursor-pointer ${tabTextClassName}`}
                >
                  {/* Seamless sloped left & right folder-shoulder curves */}
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 18 18"
                    className="pointer-events-none hidden sm:block absolute -left-[17px] bottom-0 h-[18px] w-[18px]"
                  >
                    <path d="M18 0V18H0C10 18 18 10 18 0Z" fill={accentColor} />
                  </svg>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 18 18"
                    className="pointer-events-none hidden sm:block absolute -right-[17px] bottom-0 h-[18px] w-[18px]"
                  >
                    <path d="M0 0V18H18C8 18 0 10 0 0Z" fill={accentColor} />
                  </svg>

                  {/* Animated Mini 3D Folder Icon */}
                  <span
                    aria-hidden="true"
                    className="relative inline-flex h-[18px] w-[22px] shrink-0 items-end"
                  >
                    <svg viewBox="0 0 22 18" fill="none" className="h-[18px] w-[22px] overflow-visible">
                      <path
                        d="M1 4.2C1 3.1 1.9 2.2 3 2.2H8.2L10.1 4.5H19C20.1 4.5 21 5.4 21 6.5V15.5C21 16.3 20.3 17 19.5 17H2.5C1.7 17 1 16.3 1 15.5V4.2Z"
                        fill="currentColor"
                        fillOpacity="0.34"
                      />
                      {/* Sheet popping straight up on hover or replay */}
                      <motion.rect
                        key={`mini-sheet-${replayCount}`}
                        x="3.6"
                        y="4.2"
                        width="14.8"
                        height="9.2"
                        rx="1.2"
                        fill="currentColor"
                        fillOpacity="0.92"
                        animate={
                          replayCount > 0
                            ? { y: [0, -4.6, 0] }
                            : { y: isTabHovered ? -3.4 : 0 }
                        }
                        transition={{ type: 'spring', stiffness: 360, damping: 16 }}
                      />
                      <motion.g
                        style={{
                          transformOrigin: '11px 17px',
                          skewX: iconFlapSkewX,
                          scaleY: iconFlapScaleY,
                        }}
                      >
                        <motion.g
                          style={{ transformOrigin: '11px 17px' }}
                          animate={{
                            skewX: isTabHovered ? -18 : 0,
                            scaleY: isTabHovered ? 0.72 : 1,
                          }}
                          transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                        >
                          <path
                            d="M1 7.6C1 6.7 1.7 6 2.6 6H19.4C20.3 6 21 6.7 21 7.6V15.4C21 16.3 20.3 17 19.4 17H2.6C1.7 17 1 16.3 1 15.4V7.6Z"
                            fill="currentColor"
                          />
                        </motion.g>
                      </motion.g>
                    </svg>
                  </span>

                  <span className="tabular-nums opacity-90">{tabIndex}</span>
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full bg-current opacity-75 transition-transform duration-300 group-hover:scale-125"
                  />
                  <span>{tabLabel}</span>

                  {/* Subtle sheen traveling across the tab on hover */}
                  <motion.span
                    aria-hidden="true"
                    initial={false}
                    animate={{
                      x: isTabHovered ? '140%' : '-120%',
                      opacity: isTabHovered ? 0.45 : 0,
                    }}
                    transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                    className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-white/60"
                  />

                  {/* Scroll-linked progress hairline along bottom of ear tab */}
                  <motion.span
                    aria-hidden="true"
                    style={{
                      scaleX: tabProgressScale,
                      transformOrigin: 'left center',
                    }}
                    className={`absolute inset-x-0 bottom-0 h-[3px] ${
                      isLightTab ? 'bg-[#0B0D12]/35' : 'bg-white/55'
                    }`}
                  />
                </motion.button>
              </motion.div>
            </div>
          </div>

          {/* Physical Folder Body */}
          <div
            className={`relative rounded-t-[30px] sm:rounded-t-[38px] shadow-[0_-18px_42px_-22px_rgba(11,13,18,0.2)] ${surfaceClassName}`}
            style={{
              borderTop: `3px solid ${accentColor}`,
              perspective: '1250px',
            }}
          >
            {/* Unclipping Clasp Latch centered along the folder spine */}
            <motion.div
              aria-hidden="true"
              style={{
                y: claspY,
                rotate: claspRotate,
                opacity: claspOpacity,
                transformOrigin: 'center top',
              }}
              className="pointer-events-none absolute left-1/2 -top-3 -translate-x-1/2 z-30 hidden sm:flex flex-col items-center"
            >
              <div
                className="flex h-7 w-12 items-center justify-center rounded-b-xl rounded-t-sm border-2 border-white/80 shadow-[0_8px_20px_-6px_rgba(11,13,18,0.45)]"
                style={{ backgroundColor: accentColor }}
              >
                <motion.span
                  style={{ scale: claspPinScale }}
                  className={`h-2.5 w-2.5 rounded-full shadow-inner ${
                    isLightTab ? 'bg-[#0B0D12]' : 'bg-white'
                  }`}
                />
              </div>
            </motion.div>

            {/* Specular sheen sweep gliding across the top spine */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-32 overflow-hidden rounded-t-[26px] sm:rounded-t-[34px] z-20"
            >
              <motion.div
                style={{
                  x: sheenX,
                  opacity: sheenOpacity,
                  background:
                    'linear-gradient(108deg, transparent 15%, rgba(255,255,255,0.52) 50%, transparent 85%)',
                }}
                className="h-full w-1/2"
              />
              {/* Extra replay glint triggered on tab click */}
              <motion.div
                key={`glint-${replayCount}`}
                initial={{ x: '-110%', opacity: 0 }}
                animate={
                  replayCount > 0
                    ? { x: '240%', opacity: [0, 0.75, 0] }
                    : { x: '-110%', opacity: 0 }
                }
                transition={{ duration: 0.78, ease: [0.16, 1, 0.3, 1] }}
                style={{
                  background:
                    'linear-gradient(108deg, transparent 15%, rgba(255,255,255,0.68) 50%, transparent 85%)',
                }}
                className="absolute inset-y-0 left-0 w-1/2"
              />
            </div>

            {/* Solid-beveled 3D Hinged Cardstock Top Lid flipping up open */}
            <motion.div
              aria-hidden="true"
              style={{
                rotateX: lidRotateX,
                opacity: lidOpacity,
                transformOrigin: 'center top',
                backfaceVisibility: 'hidden',
                background: `linear-gradient(180deg, ${accentColor} 0%, ${accentColor}D8 26%, ${accentColor}3D 72%, rgba(11,13,18,0.12) 100%)`,
              }}
              className="pointer-events-none absolute inset-x-0 top-0 h-36 sm:h-48 rounded-t-[26px] sm:rounded-t-[34px] z-10 border-b-2 border-white/40"
            >
              {/* Embossed cardstock fold ribs along the lid */}
              <div className="flex flex-col items-center gap-1.5 pt-7 opacity-35">
                <span className="h-[2px] w-24 rounded-full bg-white" />
                <span className="h-[2px] w-14 rounded-full bg-white/80" />
              </div>
            </motion.div>

            {/* Dynamic cast shadow dropped under the lifting lid */}
            <motion.div
              aria-hidden="true"
              style={{
                opacity: creaseShadowOpacity,
                scaleY: creaseShadowScaleY,
                transformOrigin: 'center top',
              }}
              className="pointer-events-none absolute inset-x-0 top-0 h-24 rounded-t-[26px] sm:rounded-t-[34px] bg-gradient-to-b from-black/24 via-black/10 to-transparent z-[5]"
            />

            {/* Folder Contents rising out cleanly from inside the pocket */}
            <motion.div
              style={{ y: innerY, scale: innerScale, opacity: innerOpacity }}
              className="relative z-0 will-change-transform"
            >
              {children}
            </motion.div>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
