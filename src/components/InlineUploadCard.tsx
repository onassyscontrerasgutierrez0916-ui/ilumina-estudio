import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ArrowRight, FileText, UploadCloud } from 'lucide-react';
import { ACCEPTED_FILE_TYPES, ALLOWED_EXTENSIONS } from '../data/iluminaData';
import type { PreloadedDesign } from '../types';

interface InlineUploadCardProps {
  onContinueWithDesign: (design: PreloadedDesign) => void;
}

export function InlineUploadCard({ onContinueWithDesign }: InlineUploadCardProps) {
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState<PreloadedDesign | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const processFile = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setError('El archivo debe ser PNG, JPG, WEBP, SVG o PDF.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('El archivo debe pesar menos de 10 MB.');
      return;
    }

    setError(null);
    const sizeLabel = formatFileSize(file.size);

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setSelected({
            fileName: file.name,
            fileType: file.type,
            fileSizeLabel: sizeLabel,
            previewDataUrl: reader.result,
          });
        }
      };
      reader.readAsDataURL(file);
    } else {
      setSelected({
        fileName: file.name,
        fileType: file.type || 'application/pdf',
        fileSizeLabel: sizeLabel,
        previewDataUrl: null,
      });
    }
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  return (
    <div className="relative flex flex-col justify-between gap-6 rounded-3xl bg-[#FFD13B] p-7 sm:p-9 lg:grid lg:grid-cols-12 lg:items-center lg:gap-8 overflow-hidden">
      <div className="relative z-10 lg:col-span-6">
        <p className="flex items-center gap-2 text-[11px] font-extrabold tracking-[0.08em] uppercase text-[#0B0D12]">
          <span className="h-2.5 w-2.5 rounded-full bg-[#D1116B]" aria-hidden="true" />
          <span>Hazlo a tu manera</span>
        </p>

        <h2 className="mt-3 font-display text-3xl sm:text-[38px] font-extrabold tracking-[-0.03em] leading-[1.03] text-[#0B0D12]">
          Tu diseño.
          <br />
          Nuestras manos.
        </h2>

        <p className="mt-3 text-sm leading-relaxed text-[#0B0D12]/80 max-w-[34ch]">
          ¿Ya tienes una idea? Sube tu archivo y cuéntanos qué quieres personalizar. Nosotros te
          ayudamos.
        </p>

        {/* Playful scribble accent pointing toward the dropzone */}
        <svg
          aria-hidden="true"
          viewBox="0 0 80 44"
          fill="none"
          className="hidden lg:block absolute -top-2 -right-4 h-10 w-16 text-[#0B0D12]"
        >
          <path
            d="M8 22C18 4 28 32 36 16C44 4 48 34 62 28C68 25 70 22 72 20"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>

      <div className="lg:col-span-6">
        <input
          ref={inputRef}
          id="inline-design-input"
          type="file"
          accept={ACCEPTED_FILE_TYPES}
          onChange={handleChange}
          className="sr-only"
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
          }}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-5 py-6 text-center transition-colors ${
            dragging
              ? 'border-[#0B0D12] bg-white/55'
              : 'border-[#0B0D12]/40 bg-[#FFE478]/65'
          }`}
        >
          {selected ? (
            <>
              <div className="flex items-center gap-3 max-w-full mb-3">
                {selected.previewDataUrl ? (
                  <img
                    src={selected.previewDataUrl}
                    alt={selected.fileName}
                    className="h-11 w-11 rounded-lg border border-black/10 bg-white object-contain shrink-0"
                  />
                ) : (
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-white text-[#0B0D12] shrink-0">
                    <FileText className="h-5 w-5" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0 text-left">
                  <p className="truncate text-sm font-bold text-[#0B0D12] max-w-[180px]">
                    {selected.fileName}
                  </p>
                  <p className="text-xs text-[#0B0D12]/70">{selected.fileSizeLabel}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onContinueWithDesign(selected)}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-[#0B0D12] px-5 text-sm font-semibold text-white hover:bg-[#1E2430] transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Cotizar este diseño</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelected(null);
                  if (inputRef.current) inputRef.current.value = '';
                }}
                className="mt-2 text-xs font-medium text-[#0B0D12]/75 underline underline-offset-2 hover:text-[#0B0D12] cursor-pointer"
              >
                Cambiar archivo
              </button>
            </>
          ) : (
            <>
              <UploadCloud className="h-9 w-9 text-[#0B0D12] mb-2 stroke-[1.75]" aria-hidden="true" />
              <p className="font-display text-base font-bold text-[#0B0D12]">Sube tu diseño aquí</p>
              <p className="text-xs text-[#0B0D12]/75 mt-0.5">PNG, JPG o PDF</p>

              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="mt-4 inline-flex h-10 items-center justify-center rounded-full bg-[#0B0D12] px-6 text-sm font-semibold text-white hover:bg-[#1E2430] transition-colors whitespace-nowrap cursor-pointer"
              >
                Seleccionar archivo
              </button>

              <p className="mt-2.5 text-[11px] font-medium text-[#0B0D12]/70">
                {error || 'Ningún archivo seleccionado'}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
