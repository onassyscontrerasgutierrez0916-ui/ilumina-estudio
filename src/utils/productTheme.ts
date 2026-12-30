import type { ProductItem } from '../types';

export interface ProductTint {
  softBg: string;
  canvasBg: string;
  accentText: string;
  accentTextDark: string;
  dotColor: string;
  borderTint: string;
  glowBg: string;
  badgeText: string;
}

export function getProductTint(product: ProductItem): ProductTint {
  const hex = product.colorHex.toUpperCase();
  const badgeUpper = product.badge.toUpperCase();

  if (hex === '#EE3B88' || hex === '#D1116B' || badgeUpper.includes('BORDADO')) {
    return {
      softBg: '#FCEBF3',
      canvasBg: 'linear-gradient(155deg, #FFF5F9 0%, #FBD6E7 55%, #F6B9D5 100%)',
      accentText: '#B8145E',
      accentTextDark: '#F9A8D4',
      dotColor: '#D1116B',
      borderTint: '#F4C6DB',
      glowBg: 'rgba(238, 59, 136, 0.16)',
      badgeText: 'Bordado',
    };
  }

  if (hex === '#FFD13B' || badgeUpper.includes('DTF')) {
    return {
      softBg: '#FFF7DA',
      canvasBg: 'linear-gradient(155deg, #FFFDF0 0%, #FFEFA8 58%, #FFE066 100%)',
      accentText: '#8A5A00',
      accentTextDark: '#FDE68A',
      dotColor: '#D99B00',
      borderTint: '#F5E096',
      glowBg: 'rgba(255, 209, 59, 0.2)',
      badgeText: 'Impresión DTF',
    };
  }

  return {
    softBg: '#E6F7FB',
    canvasBg: 'linear-gradient(155deg, #F2FBFE 0%, #CCEEF6 58%, #9CE0EF 100%)',
    accentText: '#006E87',
    accentTextDark: '#67E8F9',
    dotColor: '#00A8C8',
    borderTint: '#BAE6F0',
    glowBg: 'rgba(0, 168, 200, 0.16)',
    badgeText: product.sublimationGroup ? `Sublimación · ${product.sublimationGroup}` : 'Sublimación',
  };
}

export function getColorBaseHex(label: string): string {
  const lower = label.toLowerCase();
  if (lower.includes('blanc')) return '#FFFFFF';
  if (lower.includes('negr')) return '#181B22';
  if (lower.includes('gris')) return '#CBD2DA';
  if (lower.includes('azul') || lower.includes('marino')) return '#1E3A5F';
  if (lower.includes('pastel')) return '#F6C2D9';
  if (lower.includes('full')) return 'linear-gradient(135deg, #00A8C8 0%, #EE3B88 52%, #FFD13B 100%)';
  return '#E5E7EB';
}

export function getEffectiveOffer(product: ProductItem): {
  hasOffer: boolean;
  price: number;
  label: string;
} {
  const hasOffer =
    typeof product.offerPrice === 'number' &&
    Number.isFinite(product.offerPrice) &&
    product.offerPrice > 0 &&
    product.offerPrice < product.priceFrom;

  if (hasOffer && typeof product.offerPrice === 'number') {
    return {
      hasOffer: true,
      price: product.offerPrice,
      label: `RD$${Math.round(product.offerPrice).toLocaleString('es-DO')}`,
    };
  }

  return {
    hasOffer: false,
    price: product.priceFrom,
    label: product.priceLabel,
  };
}
