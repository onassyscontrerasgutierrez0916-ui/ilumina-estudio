import { useEffect, useState } from 'react';
import { designUrl } from '../lib/designs';
import type { OrderDesign } from '../types';

function DesignCard({ design }: { design: OrderDesign }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (design.preview) designUrl(design.preview).then(setPreview);
  }, [design.preview]);

  const download = async (path: string) => {
    setError('');
    const url = await designUrl(path, true);
    if (!url) return setError('No se pudo descargar. Intenta de nuevo.');
    window.location.assign(url);
  };

  const files = [
    { label: 'Arte para imprimir', path: design.art },
    { label: 'Foto original', path: design.photo },
    { label: 'Vista 3D', path: design.preview },
  ];

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#2A354A] bg-[#0F141F] p-2.5">
      {preview && <img src={preview} alt={`Personalización: ${design.title}`} className="h-28 w-28 rounded-md bg-white object-contain" />}
      <div className="min-w-0 space-y-1.5">
        <p className="text-xs font-bold text-white">{design.title}</p>
        <div className="flex flex-wrap gap-1.5">
          {files.map(
            (file) =>
              file.path && (
                <button
                  key={file.label}
                  type="button"
                  onClick={() => download(file.path!)}
                  className="rounded-md bg-[#182030] px-2.5 py-1.5 text-[11px] font-bold text-[#98FF00] hover:bg-[#232E44] cursor-pointer"
                >
                  {file.label}
                </button>
              )
          )}
        </div>
        {error && <p role="alert" className="text-[11px] text-red-400">{error}</p>}
      </div>
    </div>
  );
}

export function OrderDesigns({ designs }: { designs?: OrderDesign[] }) {
  if (!designs?.length) return null;
  return (
    <div className="mt-2 space-y-2">
      {designs.map((design, i) => (
        <DesignCard key={i} design={design} />
      ))}
    </div>
  );
}
