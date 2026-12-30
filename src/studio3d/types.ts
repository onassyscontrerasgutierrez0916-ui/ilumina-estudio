import type { ProductId } from '../types';

export type VesselId =
  | 'taza'
  | 'termo_skinny'
  | 'termo_botella'
  | 'taza_conica'
  | 'funda_iphone';
export type FinishMode = 'brillante' | 'mate' | 'metalico';
export type FitMode = 'cover' | 'contain';
export type CameraPreset = 'frente' | 'angulo' | 'atras' | 'arriba';

export interface VesselMeta {
  id: VesselId;
  productId: ProductId;
  label: string;
  shortLabel: string;
  capacity: string;
  priceFrom: number;
  priceLabel: string;
  printAreaLabel: string;
  canvasAspect: number; // width / height ratio of physical wrap sleeve
  defaultBaseColor: string;
  defaultAccentColor: string;
  defaultFinish: FinishMode;
}

export const VESSEL_OPTIONS: VesselMeta[] = [
  {
    id: 'taza',
    productId: 'tazas',
    label: 'Taza cerámica 11 oz',
    shortLabel: 'Taza 11 oz',
    capacity: '11 oz · 325 ml',
    priceFrom: 250,
    priceLabel: 'RD$250',
    printAreaLabel: '20 × 9.6 cm · completa',
    canvasAspect: 2.08,
    defaultBaseColor: '#FFFFFF',
    defaultAccentColor: '#FFFFFF',
    defaultFinish: 'brillante',
  },
  {
    id: 'termo_skinny',
    productId: 'tazas',
    label: 'Termo Skinny 20 oz',
    shortLabel: 'Termo 20 oz',
    capacity: '20 oz · 590 ml',
    priceFrom: 550,
    priceLabel: 'RD$550',
    printAreaLabel: '23.6 × 20.8 cm',
    canvasAspect: 1.15,
    defaultBaseColor: '#F5F7FA',
    defaultAccentColor: '#D8DEE6',
    defaultFinish: 'brillante',
  },
  {
    id: 'termo_botella',
    productId: 'tazas',
    label: 'Botella térmica 24 oz',
    shortLabel: 'Botella 24 oz',
    capacity: '24 oz · 710 ml',
    priceFrom: 650,
    priceLabel: 'RD$650',
    printAreaLabel: '22.8 × 16.5 cm',
    canvasAspect: 1.4,
    defaultBaseColor: '#FFFFFF',
    defaultAccentColor: '#1E2430',
    defaultFinish: 'mate',
  },
  {
    id: 'taza_conica',
    productId: 'tazas',
    label: 'Taza cónica Latte 12 oz',
    shortLabel: 'Cónica 12 oz',
    capacity: '12 oz · 355 ml',
    priceFrom: 320,
    priceLabel: 'RD$320',
    printAreaLabel: '21 × 10.6 cm · completa',
    canvasAspect: 1.98,
    defaultBaseColor: '#FFFFFF',
    defaultAccentColor: '#0B0D12',
    defaultFinish: 'brillante',
  },
  {
    id: 'funda_iphone',
    productId: 'llaveros',
    label: 'Cover iPhone 18 Pro Max',
    shortLabel: 'iPhone 18 Pro Max',
    capacity: '6.9" · Pro Max',
    priceFrom: 395,
    priceLabel: 'RD$395',
    printAreaLabel: '7.5 × 11.8 cm',
    canvasAspect: 0.63,
    defaultBaseColor: '#FFFFFF',
    defaultAccentColor: '#14171D',
    defaultFinish: 'brillante',
  },
];

export interface AccentSwatch {
  id: string;
  label: string;
  hex: string;
  metalness?: number;
}

export const VESSEL_COLOR_SWATCHES: AccentSwatch[] = [
  { id: 'blanco', label: 'Blanco', hex: '#FFFFFF' },
  { id: 'negro', label: 'Negro', hex: '#14171F' },
  { id: 'cian', label: 'Cian', hex: '#00A8C8' },
  { id: 'magenta', label: 'Magenta', hex: '#D1116B' },
  { id: 'amarillo', label: 'Solar', hex: '#FFD13B' },
  { id: 'marino', label: 'Marino', hex: '#1E3A5F' },
  { id: 'rosa', label: 'Oro rosa', hex: '#D6A19A', metalness: 0.55 },
  { id: 'acero', label: 'Acero', hex: '#CBD5E1', metalness: 0.85 },
];

export interface PhotoTransform {
  zoom: number; // 0.35 to 3.0
  offsetX: number; // -1 to 1 (wraps around vessel)
  offsetY: number; // -1 to 1
  rotation: number; // -180 to 180 deg
  fit: FitMode;
}

export interface TextOverlayState {
  text: string;
  color: string;
  size: number; // 0.5 to 1.8 multiplier
  offsetY: number; // -0.45 to 0.45
}

export const DEFAULT_PHOTO_TRANSFORM: PhotoTransform = {
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  fit: 'cover',
};

export const DEFAULT_TEXT_OVERLAY: TextOverlayState = {
  text: '',
  color: '#0B0D12',
  size: 1,
  offsetY: 0,
};
