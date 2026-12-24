import { createContext, useContext } from 'react';

export const LogoContext = createContext<{ url?: string; size?: number }>({});

interface IluminaLogoProps {
  inverted?: boolean;
  /** Alto en px. Sin valor usa el tamaño elegido en el panel. */
  height?: number;
}

export function IluminaLogo({ inverted = false, height }: IluminaLogoProps) {
  const { url, size = 40 } = useContext(LogoContext);
  const h = height ?? size;

  if (url) {
    return (
      <img
        src={url}
        alt="Ilumina Estudio"
        style={{ height: h, maxWidth: `min(${h * 6}px, 45vw)` }}
        className="w-auto shrink-0 object-contain"
      />
    );
  }

  const color = inverted ? 'text-white' : 'text-[#0B0D12]';
  return (
    <span
      style={{ zoom: h / 40 }}
      className="inline-flex flex-col leading-none select-none shrink-0 whitespace-nowrap"
    >
      <span className={`font-display text-[22px] font-extrabold tracking-[-0.04em] ${color}`}>
        ILUMINA<span className="text-[#00A8C8]">.</span>
      </span>
      <span className={`text-[9px] font-bold tracking-[0.42em] pl-[1px] -mt-[1px] ${inverted ? 'text-gray-300' : color}`}>
        ESTUDIO
      </span>
    </span>
  );
}
