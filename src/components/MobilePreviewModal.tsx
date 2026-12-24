import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { RotateCw, RotateCcw, Smartphone, X } from 'lucide-react';
import type { SiteThemeId } from '../utils/siteThemes';

interface MobilePreviewModalProps {
  open: boolean;
  siteTheme: SiteThemeId;
  onClose: () => void;
}

interface PhonePreset {
  id: 'compacto' | 'estandar' | 'grande';
  label: string;
  width: number;
  height: number;
}

const PHONE_PRESETS: PhonePreset[] = [
  { id: 'compacto', label: '375 px', width: 375, height: 760 },
  { id: 'estandar', label: '390 px', width: 390, height: 844 },
  { id: 'grande', label: '430 px', width: 430, height: 880 },
];

const BEZEL_PADDING = 14;

export function MobilePreviewModal({ open, siteTheme, onClose }: MobilePreviewModalProps) {
  const [presetId, setPresetId] = useState<PhonePreset['id']>('estandar');
  const [landscape, setLandscape] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 820,
  });

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  const activePreset =
    PHONE_PRESETS.find((item) => item.id === presetId) ?? PHONE_PRESETS[1];

  const screenWidth = landscape ? activePreset.height : activePreset.width;
  const screenHeight = landscape ? activePreset.width : activePreset.height;

  const frameWidth = screenWidth + BEZEL_PADDING * 2;
  const frameHeight = screenHeight + BEZEL_PADDING * 2;

  const scale = useMemo(() => {
    const availW = Math.max(260, viewport.w - 48);
    const availH = Math.max(320, viewport.h - 128);
    return Math.min(1, availW / frameWidth, availH / frameHeight);
  }, [viewport.w, viewport.h, frameWidth, frameHeight]);

  const previewUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/?mobilePreview=1';
    const url = new URL(window.location.href);
    url.searchParams.set('mobilePreview', '1');
    url.searchParams.set('theme', siteTheme);
    return `${url.pathname}${url.search}${url.hash}`;
  }, [siteTheme]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa en teléfono"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[70] flex flex-col items-center justify-between bg-[#07090D]/92 backdrop-blur-md px-4 py-4 sm:py-5"
          onClick={onClose}
        >
          {/* Top toolbar */}
          <motion.div
            initial={{ y: -14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -10, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(event) => event.stopPropagation()}
            className="flex flex-wrap items-center justify-center gap-2 rounded-full border border-white/12 bg-[#121620]/95 px-3 py-2 text-white shadow-[0_18px_40px_-14px_rgba(0,0,0,0.65)]"
          >
            <div className="flex items-center gap-2 pl-2 pr-2.5 text-xs font-extrabold tracking-[0.04em] uppercase text-white/90 border-r border-white/12">
              <Smartphone className="h-4 w-4 text-[#00A8C8]" aria-hidden="true" />
              <span className="hidden sm:inline">Vista móvil</span>
            </div>

            <div className="flex items-center gap-1" role="group" aria-label="Tamaño de pantalla">
              {PHONE_PRESETS.map((preset) => {
                const isActive = preset.id === presetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setPresetId(preset.id)}
                    aria-pressed={isActive}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-bold tabular-nums transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#FFD13B] text-[#0B0D12]'
                        : 'text-white/75 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 pl-2 border-l border-white/12">
              <button
                type="button"
                onClick={() => setLandscape((prev) => !prev)}
                aria-pressed={landscape}
                title={landscape ? 'Cambiar a vertical' : 'Cambiar a horizontal'}
                aria-label={landscape ? 'Cambiar a vertical' : 'Cambiar a horizontal'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setReloadKey((prev) => prev + 1)}
                title="Recargar vista móvil"
                aria-label="Recargar vista móvil"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onClose}
                title="Cerrar vista móvil"
                aria-label="Cerrar vista móvil"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/12 text-white hover:bg-[#D1116B] transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </motion.div>

          {/* Centered scaled live phone device frame */}
          <div className="flex flex-1 w-full items-center justify-center overflow-hidden">
            <motion.div
              initial={{ scale: 0.92 * scale, opacity: 0, y: 20 }}
              animate={{ scale, opacity: 1, y: 0 }}
              exit={{ scale: 0.92 * scale, opacity: 0, y: 16 }}
              transition={{ type: 'spring', stiffness: 280, damping: 26 }}
              onClick={(event) => event.stopPropagation()}
              style={{
                width: `${frameWidth}px`,
                height: `${frameHeight}px`,
                padding: `${BEZEL_PADDING}px`,
                transformOrigin: 'center center',
              }}
              className="relative shrink-0 rounded-[52px] bg-[#161922] ring-1 ring-white/20 shadow-[0_40px_110px_-20px_rgba(0,0,0,0.85),inset_0_0_0_2px_rgba(255,255,255,0.08)]"
            >
              {/* Side metallic buttons (visual realism) */}
              {!landscape ? (
                <>
                  <span
                    aria-hidden="true"
                    className="absolute -left-[3px] top-28 h-9 w-[3px] rounded-l-sm bg-white/20"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -left-[3px] top-42 h-14 w-[3px] rounded-l-sm bg-white/20"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -left-[3px] top-60 h-14 w-[3px] rounded-l-sm bg-white/20"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -right-[3px] top-44 h-20 w-[3px] rounded-r-sm bg-white/20"
                  />
                </>
              ) : null}

              {/* Screen cutout */}
              <div className="relative h-full w-full overflow-hidden rounded-[40px] bg-white">
                {/* Dynamic Island notch */}
                {!landscape && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute left-1/2 top-2.5 z-20 flex h-7 w-[108px] -translate-x-1/2 items-center justify-end rounded-full bg-[#0B0D12] px-3 shadow-sm"
                  >
                    <span className="h-2.5 w-2.5 rounded-full bg-[#1C2333] ring-1 ring-white/10" />
                  </div>
                )}

                <iframe
                  key={`${siteTheme}-${reloadKey}`}
                  src={previewUrl}
                  title="Vista previa interactiva en teléfono de Ilumina Estudio"
                  className="h-full w-full border-0 bg-white"
                />

                {/* Bottom home indicator */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-2 left-1/2 z-20 h-1 w-32 -translate-x-1/2 rounded-full bg-[#0B0D12]/35"
                />
              </div>
            </motion.div>
          </div>

          <p className="text-[11px] font-medium text-white/55 tabular-nums">
            {screenWidth} × {screenHeight} px · Desliza y prueba la página real dentro del teléfono
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
