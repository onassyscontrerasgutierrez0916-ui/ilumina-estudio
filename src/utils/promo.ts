import type { ProductItem, StoreSettings } from '../types';

const MAX_PCT = 70;

/**
 * Precios que ve el cliente. Ninguna rebaja baja del precio mínimo del producto.
 * El descuento automático solo se aplica a productos que tienen mínimo.
 */
export function applyPromo(products: ProductItem[], settings: StoreSettings): ProductItem[] {
  const pct = settings.promoEnabled ? Math.min(MAX_PCT, Math.max(0, settings.promoPct ?? 0)) : 0;
  return products.map((product) => {
    const min = product.precioMinimo ?? 0;
    if (min <= 0 || min >= product.priceFrom) return product;

    const prices = [product.priceFrom];
    if (product.offerPrice && product.offerPrice < product.priceFrom) prices.push(product.offerPrice);
    if (pct > 0) prices.push(Math.round(product.priceFrom * (1 - pct / 100)));

    const price = Math.max(min, Math.min(...prices));
    return { ...product, offerPrice: price < product.priceFrom ? price : null };
  });
}
