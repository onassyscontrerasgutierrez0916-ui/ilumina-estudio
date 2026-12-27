import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { hdPhoto } from '../lib/photos';

/** Foto a pantalla completa. Un toque amplía y se recorre deslizando. */
export function PhotoZoom({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [big, setBig] = useState(false);

  // Mientras se ve la foto, Safari no necesita dibujar la tienda (ahorra memoria).
  useEffect(() => {
    const root = document.getElementById('root');
    if (root) root.style.visibility = 'hidden';
    return () => {
      if (root) root.style.visibility = '';
    };
  }, []);

  useEffect(() => {
    // Antes que la ficha del producto, para que Escape cierre solo el zoom.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  // Fuera de la ficha animada para ocupar toda la pantalla.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={`Foto ampliada de ${alt}`} className="fixed inset-0 z-[95] bg-black">
      <div className="flex h-full w-full overflow-auto">
        <img
          src={hdPhoto(src)}
          alt={alt}
          onClick={() => setBig((v) => !v)}
          className={`m-auto ${big ? 'w-[200%] max-w-none shrink-0 cursor-zoom-out' : 'max-h-full max-w-full cursor-zoom-in object-contain'}`}
        />
      </div>
      <button
        type="button"
        onClick={onClose}
        autoFocus
        aria-label="Cerrar foto"
        className="fixed right-3 top-[calc(0.75rem+env(safe-area-inset-top,0px))] inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-black shadow-lg cursor-pointer"
      >
        <X className="h-5 w-5" />
      </button>
      <p className="pointer-events-none fixed inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] text-center text-xs font-semibold text-white drop-shadow">
        Toca la foto para {big ? 'alejar' : 'ver el detalle'}
      </p>
    </div>,
    document.body
  );
}

export function ZoomButton({ src, alt }: { src: string | null | undefined; alt: string }) {
  const [open, setOpen] = useState(false);
  if (!src) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Ampliar foto"
        className="absolute inset-0 z-10 flex items-end justify-end p-3 pb-10 cursor-zoom-in"
      >
        <span className="rounded-full bg-black/65 px-3 py-1.5 text-xs font-bold text-white">🔍 Ver detalle</span>
      </button>
      {open && <PhotoZoom src={src} alt={alt} onClose={() => setOpen(false)} />}
    </>
  );
}
