import { useState } from 'react';
import { Image as ImageIcon, Upload } from 'lucide-react';
import type { StoreSettings } from '../types';
import { IluminaLogo, LogoContext } from './IluminaLogo';

interface Props {
  settings: StoreSettings;
  onChange: (next: StoreSettings) => void;
}

const SIZES = [
  { label: 'Pequeño', px: 32 },
  { label: 'Mediano', px: 42 },
  { label: 'Grande', px: 56 },
];

export function LogoTab({ settings, onChange }: Props) {
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const size = settings.logoSize ?? 40;
  const setLogo = (logoUrl?: string) => {
    setError('');
    onChange({ ...settings, logoUrl });
  };

  // Reduce la imagen antes de guardarla y conserva la transparencia.
  const readFile = async (file?: File) => {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return setError('Usa una imagen PNG, JPG o WebP.');
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 480 / bitmap.width, 240 / bitmap.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      setLogo(canvas.toDataURL('image/png'));
    } catch {
      setError('No se pudo leer la imagen.');
    }
  };

  const applyLink = () => {
    const url = link.trim();
    if (!url.startsWith('https://')) return setError('El enlace debe empezar con https://');
    const probe = new window.Image();
    probe.onload = () => setLogo(url);
    probe.onerror = () => setError('Ese enlace no abre una imagen.');
    probe.src = url;
  };

  const card = 'flex min-h-28 flex-col items-center justify-center gap-3 rounded-xl border border-[#2A354A] p-4';
  const caption = 'text-[11px] font-bold tracking-wider text-[#8290A8]';

  return (
    <section className="space-y-5 rounded-2xl border border-[#2A354A] bg-[#111623] p-4 sm:p-6">
      <div>
        <h3 className="flex items-center gap-2 text-lg font-bold text-white">
          <ImageIcon className="h-5 w-5 text-[#98FF00]" aria-hidden="true" />
          Logo de la web
        </h3>
        <p className="text-xs text-[#8290A8]">
          Se actualiza en la barra superior, el pie de página y la pestaña del navegador.
          Recomendado: PNG con fondo transparente.
        </p>
      </div>

      <LogoContext.Provider value={{ url: settings.logoUrl, size: 40 }}>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className={`${card} bg-white`}>
            <IluminaLogo />
            <span className={caption}>ENCABEZADO CLARO</span>
          </div>
          <div className={`${card} bg-[#0B0D12]`}>
            <IluminaLogo inverted />
            <span className={caption}>ENCABEZADO OSCURO / PIE</span>
          </div>
          <div className={card}>
            <span className="flex items-center gap-2 rounded-md border border-[#2A354A] px-3 py-2 text-xs text-white">
              {settings.logoUrl ? (
                <img src={settings.logoUrl} alt="" className="h-4 w-4 object-contain" />
              ) : (
                <span className="h-3.5 w-3.5 rounded-full bg-[#00A8C8]" />
              )}
              {settings.storeName}
            </span>
            <span className={caption}>PESTAÑA DEL NAVEGADOR</span>
          </div>
        </div>
      </LogoContext.Provider>

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          readFile(e.dataTransfer.files[0]);
        }}
        className="space-y-2 rounded-xl border border-dashed border-[#2A354A] p-5 text-center"
      >
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#98FF00] px-5 py-3 text-xs font-bold text-[#0B0D12] focus-within:outline-2 focus-within:outline-white">
          <Upload className="h-4 w-4" aria-hidden="true" />
          SUBIR LOGO DESDE TU DISPOSITIVO
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(e) => {
              readFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        <p className="text-xs text-[#8290A8]">O arrastra tu archivo aquí · PNG, JPG o WebP</p>
        {settings.logoUrl && (
          <button type="button" onClick={() => setLogo(undefined)} className="text-xs text-red-400 underline">
            Quitar logo y volver al original
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="url"
          aria-label="Enlace directo de tu logo"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://ejemplo.com/mi-logo.png"
          className="min-w-0 flex-1 rounded-xl border border-[#2A354A] bg-[#182030] px-3.5 py-3 text-sm text-white"
        />
        <button type="button" onClick={applyLink} className="rounded-xl bg-[#182030] px-8 py-3 text-xs font-bold text-white">
          Aplicar enlace
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-red-400">{error}</p>}

      <div className="space-y-3 rounded-xl border border-[#2A354A] p-4">
        <div className="flex justify-between text-xs font-bold text-white">
          <span>Tamaño del logo en la barra superior</span>
          <span className="text-[#98FF00]">{size} px</span>
        </div>
        <input
          type="range"
          min={28}
          max={56}
          value={size}
          aria-label="Tamaño del logo"
          onChange={(e) => onChange({ ...settings, logoSize: Number(e.target.value) })}
          className="w-full accent-[#98FF00]"
        />
        <div className="flex flex-wrap gap-2">
          {SIZES.map((option) => (
            <button
              key={option.px}
              type="button"
              aria-pressed={size === option.px}
              onClick={() => onChange({ ...settings, logoSize: option.px })}
              className={`rounded-lg border px-3 py-2 text-xs font-bold ${
                size === option.px ? 'border-[#98FF00] text-[#98FF00]' : 'border-[#2A354A] text-white'
              }`}
            >
              {option.label} ({option.px}px)
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
