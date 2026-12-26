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
  /** Ningún descuento baja de este precio. */
  precioMinimo?: number | null;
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
  /** Precio de ruleta: vence a esta hora y vuelve a basePrice. */
  promoUntil?: number;
  basePrice?: number;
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
}

export interface StoreSettings {
  promoEnabled?: boolean;
  ruletaEnabled?: boolean;
  promoPct?: number;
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

