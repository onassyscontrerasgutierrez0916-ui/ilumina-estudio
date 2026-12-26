import type { ProductItem, StoreSettings } from '../types';
import { applyPromo } from '../utils/promo';

const field =
  'h-10 rounded-lg border border-[#2A354A] bg-[#182030] px-2.5 text-xs tabular-nums text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none';

export function PromoSettings({
  settings,
  onChange,
}: {
  settings: StoreSettings;
  onChange: (next: StoreSettings) => void;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-4 rounded-xl border border-[#1E2636] bg-[#141B29] p-3.5">
      <label className="flex min-h-10 items-center gap-2.5 text-sm font-bold text-white cursor-pointer">
        <input
          type="checkbox"
          checked={settings.promoEnabled ?? false}
          onChange={(e) => onChange({ ...settings, promoEnabled: e.target.checked })}
          className="h-5 w-5 accent-[#98FF00]"
        />
        Descuento automático
      </label>
      <label className="flex items-center gap-2 text-xs text-[#94A3B8]">
        Rebaja (%)
        <input
          type="number"
          min="0"
          max="70"
          value={settings.promoPct || ''}
          onChange={(e) =>
            onChange({ ...settings, promoPct: Math.min(70, Math.max(0, Number(e.target.value))) })
          }
          placeholder="Ej. 20"
          className={`${field} w-20`}
        />
      </label>
      <label className="flex min-h-10 w-full items-center gap-2.5 text-sm font-bold text-white cursor-pointer">
        <input
          type="checkbox"
          checked={settings.ruletaEnabled !== false}
          onChange={(e) => onChange({ ...settings, ruletaEnabled: e.target.checked })}
          className="h-5 w-5 accent-[#98FF00]"
        />
        Ruleta de ofertas (5, 10 o 15% por 1 hora en los 10 más caros)
      </label>
      <p className="w-full text-[11px] text-[#94A3B8]">Solo se aplica a productos con precio mínimo.</p>
    </div>
  );
}

export function MinPriceField({
  product,
  settings,
  onChange,
}: {
  product: ProductItem;
  settings: StoreSettings;
  onChange: (next: ProductItem) => void;
}) {
  const min = product.precioMinimo ?? 0;
  const [shown] = applyPromo([product], settings);

  return (
    <div className="flex items-center gap-2">
      <input
        type="number"
        min="0"
        aria-label={`Precio mínimo de ${product.title}`}
        value={product.precioMinimo ?? ''}
        onChange={(e) => {
          const value = Math.round(Number(e.target.value));
          onChange({ ...product, precioMinimo: value > 0 ? value : null });
        }}
        placeholder="Mínimo RD$"
        className={`${field} w-28`}
      />
      {min >= product.priceFrom ? (
        <span className="text-[11px] text-[#FBBF24]">Debe ser menor que el precio</span>
      ) : (
        min > 0 && (
          <span className="text-[11px] text-[#94A3B8]">Se vende a RD${shown.offerPrice ?? shown.priceFrom}</span>
        )
      )}
    </div>
  );
}
