import { useEffect, useState } from 'react';
import { sanitizeLogoUrl } from '../utils/imageCompress';

interface IluminaLogoProps {
  inverted?: boolean;
  logoUrl?: string | null;
  logoHeight?: number;
  alt?: string;
}

export function IluminaLogo({
  inverted = false,
  logoUrl = null,
  logoHeight = 40,
  alt = 'Ilumina Estudio',
}: IluminaLogoProps) {
  const safeUrl = sanitizeLogoUrl(logoUrl);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  useEffect(() => {
    setFailedUrl(null);
  }, [safeUrl]);

  const clampedHeight = Math.min(60, Math.max(28, Math.round(logoHeight || 40)));

  if (safeUrl && failedUrl !== safeUrl) {
    return (
      <span
        className="inline-flex max-w-[132px] min-[380px]:max-w-[164px] sm:max-w-[200px] items-center shrink-0"
        style={{ height: `${clampedHeight}px` }}
      >
        <img
          src={safeUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailedUrl(safeUrl)}
          className="h-full w-auto max-w-full object-contain select-none"
        />
      </span>
    );
  }

  return (
    <span className="inline-flex flex-col leading-none select-none shrink-0 whitespace-nowrap">
      <span
        className={`font-display text-[22px] font-extrabold tracking-[-0.04em] ${
          inverted ? 'text-white' : 'text-[#0B0D12]'
        }`}
      >
        ILUMINA<span className="text-[#00A8C8]">.</span>
      </span>
      <span
        className={`text-[9px] font-bold tracking-[0.42em] pl-[1px] -mt-[1px] ${
          inverted ? 'text-gray-300' : 'text-[#0B0D12]'
        }`}
      >
        ESTUDIO
      </span>
    </span>
  );
}
