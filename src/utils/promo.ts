import type { ProductItem, StoreSettings } from '../types';

const MAX_PCT = 70;

/**
 * Precios que ve el cliente. Ninguna rebaja baja del precio mínimo del producto.
 * El descuento automático solo se aplica a productos que tienen mínimo.
 */
export function applyPromo(
  products: ProductItem[],
  settings: StoreSettings,
  /** Premio de la ruleta: solo para los 10 productos de mayor precio. */
  wheelPct = 0
): ProductItem[] {
  const top = new Set(
    wheelPct > 0
      ? [...products].sort((a, b) => b.priceFrom - a.priceFrom).slice(0, 10).map((p) => p.id)
      : []
  );
  const pct = settings.promoEnabled ? Math.min(MAX_PCT, Math.max(0, settings.promoPct ?? 0)) : 0;
  return products.map((product) => {
    const min = product.precioMinimo ?? 0;
    const hasMin = min > 0 && min < product.priceFrom;
    const wheel = top.has(product.id) ? wheelPct : 0;
    if (!hasMin && !wheel) return product;

    const prices = [product.priceFrom];
    if (product.offerPrice && product.offerPrice < product.priceFrom) prices.push(product.offerPrice);
    // La ruleta no se suma a otras rebajas: se aplica la mayor.
    const off = Math.max(hasMin ? pct : 0, wheel);
    if (off > 0) prices.push(Math.round(product.priceFrom * (1 - off / 100)));

    const price = Math.max(hasMin ? min : 1, Math.min(...prices));
    return { ...product, offerPrice: price < product.priceFrom ? price : null };
  });
}
