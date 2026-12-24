interface IluminaLogoProps {
  inverted?: boolean;
}

export function IluminaLogo({ inverted = false }: IluminaLogoProps) {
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
