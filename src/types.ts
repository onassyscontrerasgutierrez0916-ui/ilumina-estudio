export type SublimationGroup = 'Prendas' | 'Tazas y hogar' | 'Accesorios';

export type ProductId = string;

export interface ProductItem {
  id: ProductId;
  badge: string;
  title: string;
  description: string;
  priceFrom: number;
  priceLabel: string;
  offerPrice?: number | null;
  stock: number;
  colorHex: string;
  image: string;
  imageAlt: string;
  optionLabel: string;
  options: string[];
  colorBaseOptions?: string[];
  quickQuantities: number[];
  unitLabel: string;
  shortUnit: string;
  minQty: number;
  helperNote: string;
  sublimationGroup?: SublimationGroup;
  featured?: boolean;
  visible?: boolean;
  gallery?: string[];
  aplicaPromoDinamica?: boolean;
  descuentoMaxPct?: number | null;
  precioMinimo?: number | null;
}

export type PromoTrigger = 'primera_visita' | 'ruleta' | 'carrito_abandonado';

export interface PromoConfig {
  enabled: boolean;
  defaultDiscountPct: number;
  durationHours: number;
  durationMinutes: number;
  message: string;
  wheelEnabled: boolean;
  wheelOptions: number[];
  volumeDiscountEnabled: boolean;
  volumeMinUnits: number;
  volumeDiscountPct: number;
  abandonedCartMinutes: number;
}

export interface UserDiscountSession {
  sessionId: string;
  discountPct: number;
  promoCode: string;
  trigger: PromoTrigger;
  label: string;
  startedAt: number;
  expiresAt: number;
  used: boolean;
}

export interface DynamicPriceResult {
  basePrice: number;
  finalPrice: number;
  baseLabel: string;
  finalLabel: string;
  hasDiscount: boolean;
  discountPct: number;
  isDynamic: boolean;
  source: 'none' | 'manual_offer' | 'dynamic';
  badgeText: string | null;
}

export interface CartItemPricingBreakdown {
  cartItemId: string;
  productId: ProductId;
  title: string;
  quantity: number;
  unitBasePrice: number;
  unitEffectivePrice: number;
  baseLineTotal: number;
  manualOfferLineSavings: number;
  personalDiscountLineSavings: number;
  personalDiscountPct: number;
  eligibleForDynamic: boolean;
}

export interface CartPricingBreakdown {
  items: CartItemPricingBreakdown[];
  totalUnits: number;
  baseSubtotal: number;
  manualOfferSavings: number;
  personalDiscountPct: number;
  personalDiscountLabel: string | null;
  personalDiscountAmount: number;
  volumeDiscountPct: number;
  volumeDiscountAmount: number;
  total: number;
  promoCode: string | null;
  expiresAt: number | null;
  verifiedByServer: boolean;
}

export interface RecoveryLinkRecord {
  token: string;
  discountPct: number;
  label: string;
  createdAt: number;
  expiresAt: number;
  used: boolean;
}

export interface OrderStep {
  number: string;
  title: string;
  description: string;
}

export interface PreloadedDesign {
  fileName: string;
  fileType: string;
  fileSizeLabel: string;
  previewDataUrl: string | null;
}

export interface OrderDesign {
  title: string;
  art: string | null;
  preview: string | null;
  photo: string | null;
}

export interface DesignAngleView {
  label: string;
  dataUrl: string;
}

export interface CartItem {
  design?: OrderDesign;
  id: string;
  productId: ProductId;
  productTitle: string;
  priceFrom: number;
  option: string;
  colorBase: string | null;
  quantity: number;
  unitLabel: string;
  colorHex: string;
  fileName: string | null;
  fileType: string | null;
  previewDataUrl: string | null;
  previewAngles?: DesignAngleView[];
  printFileDataUrl?: string | null;
  originalImageDataUrl?: string | null;
  designSpecs?: string | null;
  notes: string;
}

export type OrderStatus = 'pendiente' | 'en_proceso' | 'completado';

export interface OrderDesignItem {
  /** Archivos en alta calidad guardados en el almacenamiento privado. */
  design?: OrderDesign;
  productId?: ProductId;
  productTitle: string;
  option: string;
  colorBase: string | null;
  quantity: number;
  unitLabel: string;
  fileName: string | null;
  productImage?: string | null;
  previewDataUrl: string | null;
  previewAngles?: DesignAngleView[];
  printFileDataUrl: string | null;
  originalImageDataUrl?: string | null;
  designSpecs: string | null;
  notes: string;
}

export interface StoreOrder {
  designs?: OrderDesign[];
  id: string;
  createdAt: string;
  customerName: string;
  itemsSummary: string;
  itemCount: number;
  totalEstimate: number;
  status: OrderStatus;
  designSpecs?: string | null;
  designItems?: OrderDesignItem[];
  discountSummary?: string | null;
}

export interface StoreSettings {
  whatsappNumber: string;
  storeName: string;
  deliveryNote: string;
  logoUrl?: string | null;
  logoHeight?: number;
  logoSize?: number; // valor guardado por el editor anterior
}

export type DailyVisitsMap = Record<string, number>;

export interface HeroImagesConfig {
  main: string | null;
  left: string | null;
  right: string | null;
}
