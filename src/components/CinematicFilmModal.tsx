import { useEffect } from 'react';
import { Download, Film, X } from 'lucide-react';
import type { ProductItem, StoreSettings } from '../types';

interface CinematicFilmModalProps {
  open: boolean;
  products?: ProductItem[];
  settings?: StoreSettings;
  onClose: () => void;
}

const VIDEO_SRC = './promo-bordado-movil.mp4?v=2';

export function CinematicFilmModal({
  open,
  onClose,
}: CinematicFilmModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Video promocional de bordados, taza y pedido en móvil"
      className="fixed inset-0 z-[120] flex flex-col bg-[#EAE7E2] text-[#1B1B18] overflow-hidden"
    >
      {/* Top quiet bar */}
      <div className="flex items-center justify-between gap-3 border-b border-black/[0.08] bg-[#E3E0DB]/95 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2 min-w-0">
          <Film className="h-4 w-4 text-[#BF2668] shrink-0" aria-hidden="true" />
          <span className="truncate text-sm font-semibold text-[#1B1B18]">
            Bordados subidos · Taza · Pedido (MP4 HD)
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <a
            href={VIDEO_SRC}
            download="ilumina-estudio-bordados-taza-pedido.mp4"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#1B1B18] px-4 text-xs sm:text-sm font-semibold text-white transition-opacity hover:opacity-90 whitespace-nowrap"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Descargar MP4</span>
          </a>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar video promocional"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-black/12 bg-white/80 text-[#1B1B18] transition-colors hover:bg-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Native MP4 playback centered on the same high-key light stage */}
      <div className="flex flex-1 items-center justify-center p-4 sm:p-8 overflow-hidden">
        <video
          src={VIDEO_SRC}
          controls
          autoPlay
          playsInline
          loop
          preload="auto"
          className="max-h-full w-full max-w-[1040px] rounded-[20px] bg-[#EAE7E2] shadow-[0_28px_56px_-18px_rgba(0,0,0,0.22)] ring-1 ring-black/[0.06]"
        >
          Tu navegador no puede reproducir este video. Usa el botón Descargar MP4.
        </video>
      </div>
    </div>
  );
}
