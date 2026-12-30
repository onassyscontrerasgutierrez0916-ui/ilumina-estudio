import type {
  CartItem,
  CartItemPricingBreakdown,
  CartPricingBreakdown,
  DynamicPriceResult,
  ProductItem,
  PromoConfig,
  PromoTrigger,
  UserDiscountSession,
} from '../types';

export const DEFAULT_PROMO_CONFIG: PromoConfig = {
  enabled: false,
  defaultDiscountPct: 15,
  durationHours: 24,
  durationMinutes: 0,
  message: 'Oferta exclusiva de bienvenida para ti',
  wheelEnabled: true,
  wheelOptions: [5, 10, 15, 20],
  volumeDiscountEnabled: false,
  volumeMinUnits: 2,
  volumeDiscountPct: 5,
  abandonedCartMinutes: 30,
};

export function formatRdPrice(amount: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  return `RD$${safe.toLocaleString('es-DO')}`;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function sanitizePromoConfig(raw: unknown): PromoConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PROMO_CONFIG };
  const input = raw as Partial<PromoConfig>;

  const rawWheel = Array.isArray(input.wheelOptions) ? input.wheelOptions : DEFAULT_PROMO_CONFIG.wheelOptions;
  const wheelOptions = rawWheel
    .map((v) => clampInt(v, 1, 60, 10))
    .slice(0, 6);

  const safeMessage =
    typeof input.message === 'string' && input.message.trim().length > 0
      ? input.message.trim().slice(0, 120)
      : DEFAULT_PROMO_CONFIG.message;

  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : DEFAULT_PROMO_CONFIG.enabled,
    defaultDiscountPct: clampInt(input.defaultDiscountPct, 1, 70, DEFAULT_PROMO_CONFIG.defaultDiscountPct),
    durationHours: clampInt(input.durationHours, 0, 720, DEFAULT_PROMO_CONFIG.durationHours),
    durationMinutes: clampInt(input.durationMinutes, 0, 59, DEFAULT_PROMO_CONFIG.durationMinutes),
    message: safeMessage,
    wheelEnabled: typeof input.wheelEnabled === 'boolean' ? input.wheelEnabled : DEFAULT_PROMO_CONFIG.wheelEnabled,
    wheelOptions: wheelOptions.length >= 2 ? wheelOptions : [...DEFAULT_PROMO_CONFIG.wheelOptions],
    volumeDiscountEnabled:
      typeof input.volumeDiscountEnabled === 'boolean'
        ? input.volumeDiscountEnabled
        : DEFAULT_PROMO_CONFIG.volumeDiscountEnabled,
    volumeMinUnits: clampInt(input.volumeMinUnits, 2, 100, DEFAULT_PROMO_CONFIG.volumeMinUnits),
    volumeDiscountPct: clampInt(input.volumeDiscountPct, 1, 50, DEFAULT_PROMO_CONFIG.volumeDiscountPct),
    abandonedCartMinutes: clampInt(
      input.abandonedCartMinutes,
      1,
      10080,
      DEFAULT_PROMO_CONFIG.abandonedCartMinutes
    ),
  };
}

export function getPromoDurationMs(config: PromoConfig): number {
  const mins = config.durationHours * 60 + config.durationMinutes;
  return Math.max(60 * 1000, mins * 60 * 1000);
}

export function getTriggerLabel(trigger: PromoTrigger): string {
  switch (trigger) {
    case 'ruleta':
      return 'Ruleta de bienvenida';
    case 'carrito_abandonado':
      return 'Recuperación de carrito';
    case 'primera_visita':
    default:
      return 'Bienvenida';
  }
}

export function isDiscountSessionActive(
  session: UserDiscountSession | null | undefined,
  nowMs: number
): session is UserDiscountSession {
  if (!session) return false;
  if (session.used) return false;
  if (!Number.isFinite(session.expiresAt) || session.expiresAt <= nowMs) return false;
  if (!Number.isFinite(session.discountPct) || session.discountPct <= 0) return false;
  return true;
}

export function getProductDynamicCapPct(
  product: ProductItem,
  promoConfig: PromoConfig,
  session?: UserDiscountSession | null
): number {
  if (
    typeof product.descuentoMaxPct === 'number' &&
    Number.isFinite(product.descuentoMaxPct) &&
    product.descuentoMaxPct > 0
  ) {
    return Math.min(70, Math.round(product.descuentoMaxPct));
  }
  // If no per-product cap is set, fall back to the global default % (or wheel max when user won on wheel).
  const maxWheel =
    session?.trigger === 'ruleta' && promoConfig.wheelOptions.length > 0
      ? Math.max(...promoConfig.wheelOptions)
      : promoConfig.defaultDiscountPct;
  return Math.min(70, Math.max(promoConfig.defaultDiscountPct, maxWheel));
}

export function getProductMinPriceFloor(product: ProductItem): number {
  const basePrice = Math.max(0, Math.round(product.priceFrom));
  if (
    typeof product.precioMinimo === 'number' &&
    Number.isFinite(product.precioMinimo) &&
    product.precioMinimo > 0 &&
    product.precioMinimo < basePrice
  ) {
    return Math.round(product.precioMinimo);
  }
  return 0;
}

/**
 * Pure read-only dynamic price calculator.
 * Never mutates product.priceFrom (precio_base) and respects product.precioMinimo floor.
 */
export function computeProductPrice(
  product: ProductItem,
  promoConfig: PromoConfig,
  activeSession: UserDiscountSession | null | undefined,
  nowMs: number
): DynamicPriceResult {
  const basePrice = Math.max(0, Math.round(product.priceFrom));
  const baseLabel = formatRdPrice(basePrice);

  const hasManualOffer =
    typeof product.offerPrice === 'number' &&
    Number.isFinite(product.offerPrice) &&
    product.offerPrice > 0 &&
    product.offerPrice < basePrice;

  const manualPrice = hasManualOffer ? Math.round(product.offerPrice!) : basePrice;

  const eligibleForDynamic =
    promoConfig.enabled &&
    product.aplicaPromoDinamica !== false &&
    isDiscountSessionActive(activeSession, nowMs);

  let dynamicPrice = basePrice;
  let effectiveDynamicPct = 0;

  if (eligibleForDynamic && activeSession) {
    const cap = getProductDynamicCapPct(product, promoConfig, activeSession);
    const requestedPct = Math.max(0, Math.min(activeSession.discountPct, cap, 70));
    const minFloor = getProductMinPriceFloor(product);
    const rawDynamic = Math.max(1, Math.round(basePrice * (1 - requestedPct / 100)));
    dynamicPrice = minFloor > 0 ? Math.max(minFloor, rawDynamic) : rawDynamic;
    effectiveDynamicPct =
      basePrice > 0 && dynamicPrice < basePrice
        ? Math.round(((basePrice - dynamicPrice) / basePrice) * 100)
        : 0;
  }

  // Pick the best active price for the customer without altering precio_base
  if (eligibleForDynamic && effectiveDynamicPct > 0 && dynamicPrice <= manualPrice && dynamicPrice < basePrice) {
    return {
      basePrice,
      finalPrice: dynamicPrice,
      baseLabel,
      finalLabel: formatRdPrice(dynamicPrice),
      hasDiscount: true,
      discountPct: effectiveDynamicPct,
      isDynamic: true,
      source: 'dynamic',
      badgeText: `-${effectiveDynamicPct}% exclusivo para ti`,
    };
  }

  if (hasManualOffer) {
    const pct = Math.max(1, Math.round(((basePrice - manualPrice) / basePrice) * 100));
    return {
      basePrice,
      finalPrice: manualPrice,
      baseLabel,
      finalLabel: formatRdPrice(manualPrice),
      hasDiscount: true,
      discountPct: pct,
      isDynamic: false,
      source: 'manual_offer',
      badgeText: `-${pct}%`,
    };
  }

  return {
    basePrice,
    finalPrice: basePrice,
    baseLabel,
    finalLabel: baseLabel,
    hasDiscount: false,
    discountPct: 0,
    isDynamic: false,
    source: 'none',
    badgeText: null,
  };
}

/**
 * Pure read-only cart breakdown anchored to catalog precio_base.
 * Ignores any client-side mutated item.priceFrom when the product exists in catalog.
 */
export function computeCartPricingBreakdown(
  items: CartItem[],
  catalog: ProductItem[],
  promoConfig: PromoConfig,
  activeSession: UserDiscountSession | null | undefined,
  nowMs: number,
  verifiedByServer = false
): CartPricingBreakdown {
  const sessionValid = promoConfig.enabled && isDiscountSessionActive(activeSession, nowMs);

  let totalUnits = 0;
  let baseSubtotal = 0;
  let manualOfferSavings = 0;
  let personalDiscountAmount = 0;
  let maxAppliedPersonalPct = 0;
  let subtotalAfterItemDiscounts = 0;

  const lineBreakdowns: CartItemPricingBreakdown[] = items.map((item) => {
    const qty = Math.max(1, Math.min(5000, Math.round(Number(item.quantity) || 1)));
    const product = catalog.find((p) => p.id === item.productId);
    const unitBasePrice = product
      ? Math.max(0, Math.round(product.priceFrom))
      : Math.max(0, Math.round(Number(item.priceFrom) || 0));

    const baseLineTotal = unitBasePrice * qty;
    totalUnits += qty;
    baseSubtotal += baseLineTotal;

    const hasManualOffer =
      product &&
      typeof product.offerPrice === 'number' &&
      Number.isFinite(product.offerPrice) &&
      product.offerPrice > 0 &&
      product.offerPrice < unitBasePrice;

    const eligibleForDynamic =
      Boolean(sessionValid) && (product ? product.aplicaPromoDinamica !== false : true);

    let effectiveDynamicPct = 0;
    if (eligibleForDynamic && activeSession) {
      const cap = product ? getProductDynamicCapPct(product, promoConfig, activeSession) : promoConfig.defaultDiscountPct;
      effectiveDynamicPct = Math.max(0, Math.min(activeSession.discountPct, cap, 70));
    }

    const manualUnit = hasManualOffer && product ? Math.round(product.offerPrice!) : unitBasePrice;
    const minFloor = product ? getProductMinPriceFloor(product) : 0;
    const rawDynamicUnit =
      effectiveDynamicPct > 0
        ? Math.max(1, Math.round(unitBasePrice * (1 - effectiveDynamicPct / 100)))
        : unitBasePrice;
    const dynamicUnit =
      effectiveDynamicPct > 0 && minFloor > 0
        ? Math.max(minFloor, rawDynamicUnit)
        : rawDynamicUnit;
    const appliedDynamicPct =
      effectiveDynamicPct > 0 && unitBasePrice > 0 && dynamicUnit < unitBasePrice
        ? Math.round(((unitBasePrice - dynamicUnit) / unitBasePrice) * 100)
        : 0;

    let manualLineSavings = 0;
    let personalLineSavings = 0;
    let unitEffectivePrice = unitBasePrice;

    if (appliedDynamicPct > 0 && dynamicUnit <= manualUnit && dynamicUnit < unitBasePrice) {
      unitEffectivePrice = dynamicUnit;
      personalLineSavings = (unitBasePrice - dynamicUnit) * qty;
      maxAppliedPersonalPct = Math.max(maxAppliedPersonalPct, appliedDynamicPct);
    } else if (hasManualOffer) {
      unitEffectivePrice = manualUnit;
      manualLineSavings = (unitBasePrice - manualUnit) * qty;
    }

    manualOfferSavings += manualLineSavings;
    personalDiscountAmount += personalLineSavings;
    subtotalAfterItemDiscounts += unitEffectivePrice * qty;

    return {
      cartItemId: item.id,
      productId: item.productId,
      title: product?.title ?? item.productTitle,
      quantity: qty,
      unitBasePrice,
      unitEffectivePrice,
      baseLineTotal,
      manualOfferLineSavings: manualLineSavings,
      personalDiscountLineSavings: personalLineSavings,
      personalDiscountPct: personalLineSavings > 0 ? appliedDynamicPct : 0,
      eligibleForDynamic,
    };
  });

  // Automatic volume discount trigger when total cart units >= volumeMinUnits
  // Respects each product's protected minimum price floor (precioMinimo)
  let volumeDiscountPct = 0;
  let volumeDiscountAmount = 0;
  if (
    promoConfig.enabled &&
    promoConfig.volumeDiscountEnabled &&
    totalUnits >= promoConfig.volumeMinUnits &&
    subtotalAfterItemDiscounts > 0
  ) {
    volumeDiscountPct = Math.max(0, Math.min(50, promoConfig.volumeDiscountPct));
    volumeDiscountAmount = lineBreakdowns.reduce((sum, line) => {
      const product = catalog.find((p) => p.id === line.productId);
      const minFloor = product ? getProductMinPriceFloor(product) : 0;
      const lineTotalAfterItem = line.unitEffectivePrice * line.quantity;
      const minLineTotal = minFloor > 0 ? minFloor * line.quantity : 0;
      const rawLineVolumeSavings = Math.round((lineTotalAfterItem * volumeDiscountPct) / 100);
      const maxAllowedSavings = Math.max(0, lineTotalAfterItem - minLineTotal);
      return sum + Math.min(rawLineVolumeSavings, maxAllowedSavings);
    }, 0);
  }

  const total = Math.max(0, subtotalAfterItemDiscounts - volumeDiscountAmount);

  return {
    items: lineBreakdowns,
    totalUnits,
    baseSubtotal,
    manualOfferSavings,
    personalDiscountPct: maxAppliedPersonalPct,
    personalDiscountLabel:
      personalDiscountAmount > 0 && activeSession
        ? `${activeSession.label} -${maxAppliedPersonalPct}%`
        : null,
    personalDiscountAmount,
    volumeDiscountPct,
    volumeDiscountAmount,
    total,
    promoCode: personalDiscountAmount > 0 && activeSession ? activeSession.promoCode : null,
    expiresAt: sessionValid && activeSession ? activeSession.expiresAt : null,
    verifiedByServer,
  };
}

export function formatCountdown(msRemaining: number): string {
  const safe = Math.max(0, Math.floor(msRemaining / 1000));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (days > 0) {
    return `${days}d ${hh}:${mm}:${ss}`;
  }
  return `${hh}:${mm}:${ss}`;
}

export function formatDiscountSummaryText(breakdown: CartPricingBreakdown): string | null {
  const parts: string[] = [];
  if (breakdown.manualOfferSavings > 0) {
    parts.push(`Oferta catálogo -${formatRdPrice(breakdown.manualOfferSavings)}`);
  }
  if (breakdown.personalDiscountAmount > 0 && breakdown.personalDiscountLabel) {
    const codePart = breakdown.promoCode ? ` [${breakdown.promoCode}]` : '';
    parts.push(
      `${breakdown.personalDiscountLabel}${codePart}: -${formatRdPrice(breakdown.personalDiscountAmount)}`
    );
  }
  if (breakdown.volumeDiscountAmount > 0) {
    parts.push(
      `Volumen (${breakdown.totalUnits}+ u. -${breakdown.volumeDiscountPct}%): -${formatRdPrice(breakdown.volumeDiscountAmount)}`
    );
  }
  return parts.length > 0 ? parts.join(' | ') : null;
}
