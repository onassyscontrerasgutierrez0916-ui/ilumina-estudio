import { supabase } from '../lib/supabase';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Boxes,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileDown,
  Image as ImageIcon,
  LayoutTemplate,
  Link2,
  Lock,
  LogOut,
  Minus,
  MoreHorizontal,
  Package,
  Pencil,
  Percent,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Smartphone,
  Star,
  Tag,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import {
  createAbandonedRecoveryLink,
  fetchAdminUserDiscounts,
} from '../lib/promoApi';
import type {
  DailyVisitsMap,
  HeroImagesConfig,
  OrderStatus,
  ProductItem,
  PromoConfig,
  StoreOrder,
  StoreSettings,
  SublimationGroup,
  UserDiscountSession,
} from '../types';
import {
  DEFAULT_PROMO_CONFIG,
  formatCountdown,
  sanitizePromoConfig,
} from '../utils/pricing';
import {
  downloadDataUrlAsFile,
  exportOrderDesignerPdf,
  matchCatalogProduct,
  resolveOrderProductsForLegacy,
} from '../utils/designerPdf';
import { compressLogoFile, sanitizeLogoUrl } from '../utils/imageCompress';
import { uploadPhoto } from '../lib/photos';
import { withDesignFiles } from '../lib/designs';
import { OrderDesigns } from './OrderDesigns';
import { PushSetting } from './PushSetting';
import { getProductTint } from '../utils/productTheme';
import { IluminaLogo } from './IluminaLogo';

type AdminTab =
  | 'productos'
  | 'portada'
  | 'logo'
  | 'inventario'
  | 'ofertas'
  | 'pedidos'
  | 'vendidos'
  | 'estadisticas'
  | 'ajustes';

type CategoryChoice = 'Prendas' | 'Tazas y hogar' | 'Accesorios' | 'Bordado' | 'DTF';

interface AdminPanelProps {
  open: boolean;
  products: ProductItem[];
  orders: StoreOrder[];
  visits: DailyVisitsMap;
  settings: StoreSettings;
  heroImages: HeroImagesConfig;
  promoConfig?: PromoConfig;
  onUpdatePromoConfig?: (next: PromoConfig) => void;
  adminToken?: string | null;
  adminAuthMode?: 'env' | 'claimed' | 'setup' | null;
  onPasswordChanged?: (newToken: string) => void;
  onClose: () => void;
  onLogout: () => void;
  onAddProduct: (product: ProductItem) => void;
  onUpdateProduct: (product: ProductItem) => void;
  onDeleteProduct: (id: string) => void;
  onReorderProduct?: (id: string, direction: 'up' | 'down') => void;
  onOpenMobilePreview?: () => void;
  onResetCatalog: () => void;
  onUpdateOrderStatus: (id: string, status: OrderStatus) => void;
  onAddManualOrder: (customerName: string, itemsSummary: string, totalEstimate: number) => void;
  onDeleteOrder: (id: string) => void;
  onUpdateSettings: (next: StoreSettings) => void;
  onUpdateHeroImages: (next: HeroImagesConfig) => void;
}

const CATEGORY_COLORS: Record<CategoryChoice, string> = {
  Prendas: '#00A8C8',
  'Tazas y hogar': '#00A8C8',
  Accesorios: '#00A8C8',
  Bordado: '#EE3B88',
  DTF: '#FFD13B',
};

const CATEGORY_BADGES: Record<CategoryChoice, string> = {
  Prendas: 'SUBLIMACIÓN',
  'Tazas y hogar': 'SUBLIMACIÓN',
  Accesorios: 'SUBLIMACIÓN',
  Bordado: 'BORDADO',
  DTF: 'DTF',
};

function getCategoryFromProduct(product: ProductItem): CategoryChoice {
  if (product.sublimationGroup) return product.sublimationGroup;
  if (product.badge.toUpperCase().includes('DTF')) return 'DTF';
  return 'Bordado';
}

function getRdDateKey(date: Date): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Santo_Domingo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function AdminPanel({
  open,
  products,
  orders,
  visits,
  settings,
  heroImages,
  promoConfig = DEFAULT_PROMO_CONFIG,
  onUpdatePromoConfig,
  adminToken = null,
  adminAuthMode = null,
  onPasswordChanged,
  onClose,
  onLogout,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onReorderProduct,
  onOpenMobilePreview,
  onResetCatalog,
  onUpdateOrderStatus,
  onAddManualOrder,
  onDeleteOrder,
  onUpdateSettings,
  onUpdateHeroImages,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('productos');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [showProductFormMobile, setShowProductFormMobile] = useState(false);
  const [showManualOrderMobile, setShowManualOrderMobile] = useState(false);
  const [uploadingHeroSlot, setUploadingHeroSlot] = useState<keyof HeroImagesConfig | null>(null);
  const [heroError, setHeroError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('15');
  const [aplicaPromoDinamica, setAplicaPromoDinamica] = useState(true);
  const [descuentoMaxPct, setDescuentoMaxPct] = useState('');
  const [precioMinimo, setPrecioMinimo] = useState('');
  const [category, setCategory] = useState<CategoryChoice>('Prendas');
  const [badge, setBadge] = useState('');
  const [featured, setFeatured] = useState(true);
  const [visible, setVisible] = useState(true);
  const [optionsText, setOptionsText] = useState('');
  const [gallery, setGallery] = useState<string[]>([]);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [draftPromo, setDraftPromo] = useState<PromoConfig>(promoConfig);
  const [promoSaved, setPromoSaved] = useState(false);
  const [wheelInput, setWheelInput] = useState(promoConfig.wheelOptions.join(', '));
  const [userDiscountsList, setUserDiscountsList] = useState<UserDiscountSession[]>([]);
  const [recoveryUrl, setRecoveryUrl] = useState<string | null>(null);
  const [recoveryCopied, setRecoveryCopied] = useState(false);
  const [generatingRecovery, setGeneratingRecovery] = useState(false);
  const [filterText, setFilterText] = useState('');
  const [hoveredDay, setHoveredDay] = useState<{ key: string; count: number; label: string } | null>(
    null
  );

  // Manual order state
  const [orderCustomer, setOrderCustomer] = useState('');
  const [orderSummary, setOrderSummary] = useState('');
  const [orderTotal, setOrderTotal] = useState('');
  const [exportingPdfOrderId, setExportingPdfOrderId] = useState<string | null>(null);

  const handleDownloadOrderPdf = async (order: StoreOrder) => {
    if (exportingPdfOrderId) return;
    setExportingPdfOrderId(order.id);
    try {
      await exportOrderDesignerPdf(await withDesignFiles(order), settings, products);
    } finally {
      setExportingPdfOrderId(null);
    }
  };

  // Settings draft state
  const [draftSettings, setDraftSettings] = useState<StoreSettings>(settings);
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Security / change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  // Logo customization state
  const [logoUrlDraft, setLogoUrlDraft] = useState(settings.logoUrl ?? '');
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoSaved, setLogoSaved] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const handleCloseOrDismissSheet = () => {
    if (moreMenuOpen) {
      setMoreMenuOpen(false);
      return;
    }
    onClose();
  };

  useFocusTrap(open, containerRef, handleCloseOrDismissSheet);

  const switchTab = (next: AdminTab) => {
    setActiveTab(next);
    setMoreMenuOpen(false);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    if (open) {
      setDraftSettings(settings);
      setDraftPromo(promoConfig);
      setWheelInput(promoConfig.wheelOptions.join(', '));
      setPromoSaved(false);
      setLogoUrlDraft(settings.logoUrl ?? '');
      setLogoError(null);
      setLogoSaved(false);
      setSettingsSaved(false);
      setPendingDeleteId(null);
      setConfirmReset(false);
      setFormError(null);
      setMoreMenuOpen(false);
      void fetchAdminUserDiscounts(adminToken).then(setUserDiscountsList);
    }
  }, [open, settings, promoConfig, adminToken]);

  const handleSavePromoConfig = () => {
    const parsedWheel = wheelInput
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 1 && n <= 60)
      .slice(0, 6);
    const sanitized = sanitizePromoConfig({
      ...draftPromo,
      wheelOptions: parsedWheel.length >= 2 ? parsedWheel : draftPromo.wheelOptions,
    });
    setDraftPromo(sanitized);
    setWheelInput(sanitized.wheelOptions.join(', '));
    onUpdatePromoConfig?.(sanitized);
    setPromoSaved(true);
    window.setTimeout(() => setPromoSaved(false), 2400);
  };

  const handleGenerateRecoveryLink = async () => {
    if (generatingRecovery) return;
    setGeneratingRecovery(true);
    setRecoveryCopied(false);
    try {
      const created = await createAbandonedRecoveryLink({
        config: draftPromo,
        discountPct: draftPromo.defaultDiscountPct,
        adminToken,
      });
      setRecoveryUrl(created.url);
    } finally {
      setGeneratingRecovery(false);
    }
  };

  const handleCopyRecoveryLink = async () => {
    if (!recoveryUrl) return;
    try {
      await navigator.clipboard.writeText(recoveryUrl);
      setRecoveryCopied(true);
      window.setTimeout(() => setRecoveryCopied(false), 2200);
    } catch {
      setRecoveryCopied(false);
    }
  };

  const handleLogoFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLogoError('Selecciona un archivo de imagen válido (PNG, JPG o WebP).');
      return;
    }
    if (file.type === 'image/svg+xml') {
      setLogoError('Usa PNG, JPG o WebP para garantizar la seguridad del sitio.');
      return;
    }
    setLogoError(null);
    try {
      const compressed = await compressLogoFile(file);
      const safe = sanitizeLogoUrl(compressed);
      if (!safe) {
        setLogoError('No se pudo procesar ese formato de imagen.');
        return;
      }
      setLogoUrlDraft('');
      onUpdateSettings({ ...settings, logoUrl: safe });
      setLogoSaved(true);
      window.setTimeout(() => setLogoSaved(false), 2400);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : 'No se pudo cargar el logo.');
    }
  };

  const handleApplyLogoUrl = () => {
    const trimmed = logoUrlDraft.trim();
    if (!trimmed) {
      setLogoError('Pega un enlace de imagen o sube un archivo.');
      return;
    }
    const safe = sanitizeLogoUrl(trimmed);
    if (!safe) {
      setLogoError('Usa un enlace válido que empiece con https://, http:// o /.');
      return;
    }
    setLogoError(null);
    onUpdateSettings({ ...settings, logoUrl: safe });
    setLogoSaved(true);
    window.setTimeout(() => setLogoSaved(false), 2400);
  };

  // 14-day visits chart data (RD timezone)
  const visitSeries = useMemo(() => {
    const days: { key: string; label: string; count: number; isToday: boolean }[] = [];
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      const key = getRdDateKey(d);
      const label = d.toLocaleDateString('es-DO', {
        timeZone: 'America/Santo_Domingo',
        day: 'numeric',
        month: 'short',
      });
      days.push({
        key,
        label,
        count: visits[key] ?? 0,
        isToday: i === 0,
      });
    }
    return days;
  }, [visits]);

  const maxVisit = Math.max(1, ...visitSeries.map((d) => d.count));
  const visitsToday = visitSeries[visitSeries.length - 1]?.count ?? 0;
  const visitsYesterday = visitSeries[visitSeries.length - 2]?.count ?? 0;
  const visitsLast7 = visitSeries.slice(-7).reduce((sum, d) => sum + d.count, 0);

  const offersCount = products.filter(
    (p) => typeof p.offerPrice === 'number' && p.offerPrice > 0 && p.offerPrice < p.priceFrom
  ).length;
  const activeOrders = orders.filter((o) => o.status !== 'completado');
  const soldOrders = orders.filter((o) => o.status === 'completado');
  const totalRevenue = soldOrders.reduce((sum, o) => sum + o.totalEstimate, 0);
  const totalStock = products.reduce((sum, p) => sum + (p.stock ?? 0), 0);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => {
      const label = p.sublimationGroup ?? p.badge;
      map.set(label, (map.get(label) ?? 0) + 1);
    });
    const max = Math.max(1, ...Array.from(map.values()));
    return Array.from(map.entries()).map(([label, count]) => ({ label, count, max }));
  }, [products]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setPrice('');
    setStock('15');
    setAplicaPromoDinamica(true);
    setDescuentoMaxPct('');
    setPrecioMinimo('');
    setCategory('Prendas');
    setBadge('');
    setFeatured(true);
    setVisible(true);
    setOptionsText('');
    setGallery([]);
    setImageDataUrl(null);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (galleryInputRef.current) galleryInputRef.current.value = '';
  };

  const handleEdit = (product: ProductItem) => {
    setEditingId(product.id);
    setTitle(product.title);
    setDescription(product.description);
    setPrice(String(product.priceFrom));
    setStock(String(product.stock ?? 0));
    setAplicaPromoDinamica(product.aplicaPromoDinamica !== false);
    setDescuentoMaxPct(
      typeof product.descuentoMaxPct === 'number' && product.descuentoMaxPct > 0
        ? String(product.descuentoMaxPct)
        : ''
    );
    setPrecioMinimo(
      typeof product.precioMinimo === 'number' && product.precioMinimo > 0
        ? String(product.precioMinimo)
        : ''
    );
    setCategory(getCategoryFromProduct(product));
    setBadge(product.badge);
    setFeatured(Boolean(product.featured));
    setVisible(product.visible !== false);
    setOptionsText(product.options.join(', '));
    setGallery(Array.isArray(product.gallery) ? product.gallery.slice(0, 3) : []);
    setImageDataUrl(product.image);
    setFormError(null);
    setPendingDeleteId(null);
    setShowProductFormMobile(true);
    setActiveTab('productos');
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Selecciona un archivo de imagen (PNG, JPG o WEBP).');
      return;
    }

    setUploadingImage(true);
    setFormError(null);
    try {
      const compressed = await uploadPhoto(file);
      setImageDataUrl(compressed);
    } catch {
      setFormError('No se pudo procesar la imagen. Prueba con otra.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleGalleryAdd = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;

    const remaining = Math.max(0, 3 - gallery.length);
    if (remaining === 0) {
      setFormError('Puedes agregar hasta 3 fotos adicionales por producto.');
      return;
    }

    const validFiles = files.filter((f) => f.type.startsWith('image/')).slice(0, remaining);
    if (validFiles.length === 0) {
      setFormError('Selecciona imágenes válidas (PNG, JPG o WEBP).');
      return;
    }

    setUploadingGallery(true);
    setFormError(null);
    try {
      const compressedList = await Promise.all(validFiles.map((f) => uploadPhoto(f)));
      setGallery((prev) => [...prev, ...compressedList].slice(0, 3));
    } catch {
      setFormError('No se pudo procesar una foto adicional.');
    } finally {
      setUploadingGallery(false);
    }
  };

  const handleRemoveGalleryItem = (index: number) => {
    setGallery((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleDuplicateProduct = (product: ProductItem) => {
    const clone: ProductItem = {
      ...product,
      id: `custom-${Date.now()}`,
      title: `${product.title} (Copia)`,
      featured: false,
      visible: false,
      options: [...product.options],
      quickQuantities: [...product.quickQuantities],
      colorBaseOptions: product.colorBaseOptions ? [...product.colorBaseOptions] : undefined,
      gallery: product.gallery ? [...product.gallery] : undefined,
    };
    onAddProduct(clone);
    handleEdit(clone);
  };

  const handleSubmitProduct = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanTitle = title.trim();
    const numericPrice = Number(price);
    const numericStock = Math.max(0, Math.round(Number(stock) || 0));

    if (cleanTitle.length < 2) {
      setFormError('Escribe el nombre del producto.');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setFormError('Introduce un precio válido mayor que 0.');
      return;
    }
    if (!imageDataUrl) {
      setFormError('Sube una imagen para el producto.');
      return;
    }

    const existing = editingId ? products.find((p) => p.id === editingId) : undefined;
    const isSublimation =
      category === 'Prendas' || category === 'Tazas y hogar' || category === 'Accesorios';
    const colorHex = CATEGORY_COLORS[category];
    const cleanBadge = badge.trim() || CATEGORY_BADGES[category];

    const parsedOptions = optionsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload: ProductItem = {
      id: editingId ?? `custom-${Date.now()}`,
      badge: cleanBadge.toUpperCase(),
      title: cleanTitle,
      description: description.trim() || 'Producto personalizado de Ilumina Estudio.',
      priceFrom: Math.round(numericPrice),
      priceLabel: `RD$${Math.round(numericPrice).toLocaleString('es-DO')}`,
      offerPrice: existing?.offerPrice ?? null,
      stock: numericStock,
      colorHex,
      image: imageDataUrl,
      imageAlt: cleanTitle,
      gallery: gallery.length > 0 ? gallery : undefined,
      optionLabel: category === 'DTF' ? 'Formato' : isSublimation ? 'Talla / Modelo' : 'Tipo',
      options:
        parsedOptions.length > 0
          ? parsedOptions
          : existing?.options ??
            (category === 'DTF'
              ? ['Por metro lineal (58 cm)', 'Medio metro', 'Plancha armada']
              : ['Estándar', 'S / M / L / XL', 'Mixto']),
      colorBaseOptions:
        category === 'DTF' ? undefined : ['Blanco', 'Negro', 'Color a elegir', 'A definir'],
      quickQuantities: category === 'DTF' ? [1, 2, 5, 10] : [1, 6, 12, 24],
      unitLabel: category === 'DTF' ? 'metros' : 'unidades',
      shortUnit: category === 'DTF' ? 'm' : 'u.',
      minQty: 1,
      helperNote: 'Revisamos tu diseño antes de imprimir o bordar.',
      sublimationGroup: isSublimation ? (category as SublimationGroup) : undefined,
      featured,
      visible,
      aplicaPromoDinamica,
      descuentoMaxPct:
        descuentoMaxPct.trim() && Number(descuentoMaxPct) > 0
          ? Math.min(70, Math.round(Number(descuentoMaxPct)))
          : null,
      precioMinimo:
        precioMinimo.trim() && Number(precioMinimo) > 0 && Number(precioMinimo) < numericPrice
          ? Math.round(Number(precioMinimo))
          : null,
    };

    if (editingId) {
      onUpdateProduct(payload);
    } else {
      onAddProduct(payload);
    }

    resetForm();
    setShowProductFormMobile(false);
  };

  const handleCreateManualOrder = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const numeric = Number(orderTotal);
    if (!orderCustomer.trim() || !orderSummary.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      return;
    }
    onAddManualOrder(orderCustomer.trim(), orderSummary.trim(), Math.round(numeric));
    setOrderCustomer('');
    setOrderSummary('');
    setOrderTotal('');
    setShowManualOrderMobile(false);
  };

  const handleExportCatalog = () => {
    const blob = new Blob([JSON.stringify(products, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ilumina-catalogo.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const filteredProducts = products.filter((item) => {
    if (!filterText.trim()) return true;
    const q = filterText.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.badge.toLowerCase().includes(q) ||
      (item.sublimationGroup ?? '').toLowerCase().includes(q)
    );
  });

  const handleHeroFileUpload = async (
    slot: keyof HeroImagesConfig,
    event: ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setHeroError(null);
    setUploadingHeroSlot(slot);
    try {
      const compressed = await uploadPhoto(file);
      onUpdateHeroImages({ ...heroImages, [slot]: compressed });
    } catch (error) {
      setHeroError(
        error instanceof Error ? error.message : 'No se pudo procesar la imagen seleccionada.'
      );
    } finally {
      setUploadingHeroSlot(null);
    }
  };

  const tabs: { id: AdminTab; label: string; count?: number }[] = [
    { id: 'pedidos', label: 'Pedidos', count: activeOrders.length },
    { id: 'productos', label: 'Productos', count: products.length },
    { id: 'inventario', label: 'Inventario' },
    { id: 'ofertas', label: 'Ofertas', count: offersCount },
    { id: 'vendidos', label: 'Vendidos', count: soldOrders.length },
    { id: 'estadisticas', label: 'Estadísticas' },
    { id: 'portada', label: 'Portada' },
    { id: 'logo', label: 'Logo' },
    { id: 'ajustes', label: 'Ajustes' },
  ];

  const activeTabMeta: Record<AdminTab, { title: string; subtitle: string }> = {
    pedidos: { title: 'Pedidos', subtitle: `${activeOrders.length} activos` },
    productos: { title: 'Productos', subtitle: `${products.length} en catálogo` },
    inventario: { title: 'Inventario', subtitle: `${totalStock} unidades` },
    ofertas: { title: 'Ofertas', subtitle: `${offersCount} fijas` },
    vendidos: { title: 'Vendidos', subtitle: `RD$${totalRevenue.toLocaleString('es-DO')}` },
    estadisticas: { title: 'Estadísticas', subtitle: `Hoy: ${visitsToday} visitas` },
    portada: { title: 'Portada', subtitle: '3 imágenes principales' },
    logo: { title: 'Logo', subtitle: 'Marca y favicon' },
    ajustes: { title: 'Ajustes', subtitle: 'Tienda y acceso' },
  };

  const secondaryTabs: AdminTab[] = ['estadisticas', 'vendidos', 'portada', 'logo', 'ajustes'];
  const isMoreActive = secondaryTabs.includes(activeTab);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="admin-console-backdrop"
          ref={scrollContainerRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 h-[100dvh] overflow-y-auto overscroll-contain bg-[#070A11] text-[#E2E8F0]"
        >
          <div
            ref={containerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Panel de administrador de Ilumina Estudio"
            className="flex min-h-full flex-col focus:outline-none"
          >
            {/* Compact Sticky Header */}
            <header className="sticky top-0 z-30 border-b border-[#1C2434] bg-[#0B0F18]/95 backdrop-blur-md">
              <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-3 px-4 sm:h-16 sm:px-6 lg:px-8">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-bold tracking-tight text-white sm:text-lg leading-tight">
                      {activeTabMeta[activeTab].title}
                    </h2>
                    <p className="truncate text-[11px] font-medium text-[#94A3B8] tabular-nums leading-tight">
                      {activeTabMeta[activeTab].subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="hidden lg:flex items-center gap-4 pr-3 mr-1 border-r border-[#1E2636] text-xs tabular-nums">
                    <div>
                      <span className="text-[#94A3B8]">Hoy </span>
                      <span className="font-bold text-[#98FF00]">{visitsToday}</span>
                    </div>
                    <div>
                      <span className="text-[#94A3B8]">7d </span>
                      <span className="font-semibold text-white">{visitsLast7}</span>
                    </div>
                  </div>

                  {onOpenMobilePreview && (
                    <button
                      type="button"
                      onClick={onOpenMobilePreview}
                      aria-label="Abrir vista móvil"
                      title="Vista móvil"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#263146] bg-[#151C2B] text-[#E2E8F0] transition-colors hover:bg-[#1E283B] cursor-pointer sm:h-9 sm:w-auto sm:gap-2 sm:px-3"
                    >
                      <Smartphone className="h-4 w-4 text-[#00A8C8]" aria-hidden="true" />
                      <span className="hidden sm:inline text-xs font-semibold whitespace-nowrap">
                        Vista móvil
                      </span>
                    </button>
                  )}

                  <button type="button" onClick={() => window.location.reload()} aria-label="Actualizar" title="Actualizar" className="inline-flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer sm:h-9 sm:px-3.5 border-[#263146] bg-[#151C2B] text-white">
                    ↻
                  </button>
                  <button type="button" onClick={onClose} className="inline-flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer sm:h-9 sm:px-3.5 border-[#263146] bg-[#151C2B] text-white">
                    Ver tienda
                  </button>
                  <button type="button" onClick={onLogout} aria-label="Cerrar sesión" title="Cerrar sesión" className="inline-flex h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer sm:h-9 sm:px-3.5 border-[#4A2027] bg-[#241317] text-[#FCA5A5]">
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Cerrar sesión</span>
                  </button>
                </div>
              </div>

              {/* Desktop Horizontal Tab Bar */}
              <nav
                aria-label="Secciones del panel de administrador"
                className="hidden md:block border-t border-[#151C2B]"
              >
                <div className="mx-auto flex max-w-[1280px] items-center gap-1 overflow-x-auto px-6 lg:px-8 no-scrollbar">
                  {tabs.map((tab) => {
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => switchTab(tab.id)}
                        className={`relative inline-flex h-11 items-center gap-1.5 px-3 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active ? 'text-[#98FF00]' : 'text-[#94A3B8] hover:text-white'
                        }`}
                      >
                        <span>{tab.label}</span>
                        {typeof tab.count === 'number' && tab.count > 0 && (
                          <span
                            className={`text-xs tabular-nums ${
                              active ? 'text-[#98FF00]/80' : 'text-[#64748B]'
                            }`}
                          >
                            {tab.count}
                          </span>
                        )}
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[#98FF00]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </nav>
            </header>

            <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-4 pb-[calc(5.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-6 md:pb-10 lg:px-8 space-y-5">

            {/* TAB: PRODUCTOS */}
            {activeTab === 'productos' && (
              <div className="grid gap-5 lg:grid-cols-12">
                {/* Form column: always visible on lg+, toggled on mobile */}
                <form
                  onSubmit={handleSubmitProduct}
                  className={`${
                    showProductFormMobile ? 'block' : 'hidden'
                  } lg:block lg:col-span-5 h-fit rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-5 space-y-4`}
                >
                  <div className="flex items-center justify-between gap-2 pb-1 border-b border-[#1A2232] lg:border-b-0 lg:pb-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          setShowProductFormMobile(false);
                          if (editingId) resetForm();
                        }}
                        aria-label="Volver al catálogo"
                        className="inline-flex h-10 w-10 -ml-2 shrink-0 items-center justify-center rounded-xl text-[#CBD5E1] hover:bg-[#151C2B] hover:text-white cursor-pointer lg:hidden"
                      >
                        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                      </button>
                      <h3 className="truncate text-base font-bold text-white">
                        {editingId ? 'Editar producto' : 'Nuevo producto'}
                      </h3>
                    </div>
                    {editingId && (
                      <button
                        type="button"
                        onClick={() => {
                          resetForm();
                          setShowProductFormMobile(false);
                        }}
                        className="min-h-[36px] px-2 text-xs font-semibold text-[#98FF00] hover:underline cursor-pointer shrink-0"
                      >
                        Cancelar
                      </button>
                    )}
                  </div>

                  {/* Image Upload */}
                  <div>
                    <span className="block text-xs font-semibold text-[#CBD5E1] mb-2">
                      Imagen del producto
                    </span>
                    <input
                      ref={fileInputRef}
                      id="admin-product-image"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleImageChange}
                      className="sr-only"
                    />
                    <div className="flex items-center gap-3.5">
                      <div
                        className="flex h-22 w-26 sm:h-24 sm:w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#263146]"
                        style={{ backgroundColor: imageDataUrl ? CATEGORY_COLORS[category] : '#151C2B' }}
                      >
                        {imageDataUrl ? (
                          <img
                            src={imageDataUrl}
                            alt="Vista previa"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Upload className="h-5 w-5 text-[#64748B]" aria-hidden="true" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploadingImage}
                          className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#263146] bg-[#151C2B] px-4 text-sm sm:text-xs font-semibold text-white hover:bg-[#1E283B] disabled:opacity-50 cursor-pointer"
                        >
                          <Upload className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                          <span>
                            {uploadingImage
                              ? 'Optimizando...'
                              : imageDataUrl
                                ? 'Cambiar foto'
                                : 'Subir imagen'}
                          </span>
                        </button>
                        <p className="text-[11px] text-[#94A3B8]">
                          Ideal 820 × 615 px (4:3) · PNG, JPG o WEBP
                        </p>
                      </div>
                    </div>

                    {/* Optional extra gallery photos */}
                    <div className="mt-3 pt-3 border-t border-[#1C2434]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#94A3B8]">
                          Fotos extra ({gallery.length}/3)
                        </span>
                        <input
                          ref={galleryInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          multiple
                          onChange={handleGalleryAdd}
                          className="sr-only"
                        />
                        {gallery.length < 3 && (
                          <button
                            type="button"
                            onClick={() => galleryInputRef.current?.click()}
                            disabled={uploadingGallery}
                            className="inline-flex min-h-[40px] sm:min-h-[34px] items-center gap-1.5 rounded-lg border border-[#263146] bg-[#151C2B] px-3 text-xs font-semibold text-[#CBD5E1] hover:bg-[#1E283B] disabled:opacity-50 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{uploadingGallery ? 'Subiendo...' : 'Añadir'}</span>
                          </button>
                        )}
                      </div>
                      {gallery.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
                          {gallery.map((src, idx) => (
                            <div
                              key={`${idx}-${src.slice(0, 24)}`}
                              className="relative h-16 w-20 overflow-hidden rounded-xl border border-[#263146] bg-[#151C2B]"
                            >
                              <img
                                src={src}
                                alt={`Foto adicional ${idx + 1}`}
                                className="h-full w-full object-cover"
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveGalleryItem(idx)}
                                aria-label={`Quitar foto adicional ${idx + 1}`}
                                className="absolute right-1 top-1 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#070A11]/85 text-white hover:bg-[#EF4444] cursor-pointer"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="admin-title" className="block text-xs font-semibold text-[#CBD5E1]">
                      Nombre
                    </label>
                    <input
                      id="admin-title"
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ej: Hoodie negro DTF"
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="admin-price" className="block text-xs font-semibold text-[#CBD5E1]">
                        Precio (RD$)
                      </label>
                      <input
                        id="admin-price"
                        type="number"
                        inputMode="numeric"
                        min="1"
                        step="1"
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        placeholder="350"
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base tabular-nums text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-stock" className="block text-xs font-semibold text-[#CBD5E1]">
                        Stock inicial
                      </label>
                      <input
                        id="admin-stock"
                        type="number"
                        inputMode="numeric"
                        min="0"
                        step="1"
                        value={stock}
                        onChange={(e) => setStock(e.target.value)}
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base tabular-nums text-white focus:border-[#98FF00] focus:outline-none sm:text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="admin-category" className="block text-xs font-semibold text-[#CBD5E1]">
                        Categoría
                      </label>
                      <select
                        id="admin-category"
                        value={category}
                        onChange={(e) => setCategory(e.target.value as CategoryChoice)}
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3 py-2.5 text-base text-white focus:border-[#98FF00] focus:outline-none sm:text-sm"
                      >
                        <option value="Prendas">Sublimación · Prendas</option>
                        <option value="Tazas y hogar">Sublimación · Tazas</option>
                        <option value="Accesorios">Sublimación · Accesorios</option>
                        <option value="Bordado">Bordado</option>
                        <option value="DTF">Impresión DTF</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="admin-badge" className="block text-xs font-semibold text-[#CBD5E1]">
                        Etiqueta
                      </label>
                      <input
                        id="admin-badge"
                        type="text"
                        value={badge}
                        onChange={(e) => setBadge(e.target.value)}
                        placeholder="NUEVO"
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="admin-desc" className="block text-xs font-semibold text-[#CBD5E1]">
                      Descripción corta
                    </label>
                    <input
                      id="admin-desc"
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Ej: Color completo, alta durabilidad."
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="admin-options" className="block text-xs font-semibold text-[#CBD5E1]">
                      Opciones / tallas (separadas por coma)
                    </label>
                    <input
                      id="admin-options"
                      type="text"
                      value={optionsText}
                      onChange={(e) => setOptionsText(e.target.value)}
                      placeholder={
                        category === 'DTF'
                          ? 'Por metro lineal (58 cm), Medio metro, Plancha armada'
                          : 'Ej: S, M, L, XL  o  11 oz, 15 oz'
                      }
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                    />
                  </div>

                  <div className="divide-y divide-[#1A2232] rounded-xl bg-[#131A28] px-3.5">
                    <label className="flex min-h-[48px] items-center justify-between gap-3 text-sm text-[#E2E8F0] cursor-pointer">
                      <span>Visible en la tienda</span>
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={(e) => setVisible(e.target.checked)}
                        className="h-5 w-5 accent-[#98FF00]"
                      />
                    </label>
                    <label className="flex min-h-[48px] items-center justify-between gap-3 text-sm text-[#E2E8F0] cursor-pointer">
                      <span>Mostrar en destacados</span>
                      <input
                        type="checkbox"
                        checked={featured}
                        onChange={(e) => setFeatured(e.target.checked)}
                        className="h-5 w-5 accent-[#98FF00]"
                      />
                    </label>
                  </div>

                  <div className="rounded-xl bg-[#131A28] p-3.5 space-y-2.5">
                    <label className="flex min-h-[40px] items-center justify-between gap-2 text-xs font-semibold text-white cursor-pointer">
                      <span>Aplica promo dinámica</span>
                      <input
                        type="checkbox"
                        checked={aplicaPromoDinamica}
                        onChange={(e) => setAplicaPromoDinamica(e.target.checked)}
                        className="h-5 w-5 accent-[#98FF00]"
                      />
                    </label>
                    <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="admin-min-price" className="block text-xs font-medium text-[#94A3B8]">
                          Precio mínimo (RD$)
                        </label>
                        <input
                          id="admin-min-price"
                          type="number"
                          inputMode="numeric"
                          min="1"
                          step="1"
                          value={precioMinimo}
                          onChange={(e) => setPrecioMinimo(e.target.value)}
                          placeholder="Piso protegido"
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#0F141F] px-3 py-2 text-base tabular-nums text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:min-h-[38px] sm:text-xs"
                        />
                      </div>
                      <div>
                        <label htmlFor="admin-max-disc" className="block text-xs font-medium text-[#94A3B8]">
                          Tope máx. (%)
                        </label>
                        <input
                          id="admin-max-disc"
                          type="number"
                          inputMode="numeric"
                          min="1"
                          max="70"
                          step="1"
                          value={descuentoMaxPct}
                          onChange={(e) => setDescuentoMaxPct(e.target.value)}
                          placeholder={`Defecto (${promoConfig.defaultDiscountPct}%)`}
                          className="mt-1 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#0F141F] px-3 py-2 text-base tabular-nums text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:min-h-[38px] sm:text-xs"
                        />
                      </div>
                    </div>
                    <p className="text-[11px] leading-snug text-[#64748B]">
                      Los descuentos se calculan sobre el precio real y nunca bajan del precio mínimo protegido.
                    </p>
                  </div>

                  {/* Live storefront card preview */}
                  {(() => {
                    const isSublimationPreview =
                      category === 'Prendas' ||
                      category === 'Tazas y hogar' ||
                      category === 'Accesorios';
                    const stockNum = Math.max(0, Math.round(Number(stock) || 0));
                    const previewProduct: ProductItem = {
                      id: 'preview',
                      badge: (badge.trim() || CATEGORY_BADGES[category]).toUpperCase(),
                      title: title.trim() || 'Nombre del producto',
                      description: description.trim(),
                      priceFrom: Number(price) || 0,
                      priceLabel:
                        Number(price) > 0
                          ? `RD$${Math.round(Number(price)).toLocaleString('es-DO')}`
                          : 'RD$0',
                      stock: stockNum,
                      colorHex: CATEGORY_COLORS[category],
                      image: imageDataUrl ?? '',
                      imageAlt: title.trim() || 'Vista previa',
                      optionLabel: 'Opción',
                      options: [],
                      quickQuantities: [1],
                      unitLabel: 'unidades',
                      shortUnit: 'u.',
                      minQty: 1,
                      helperNote: '',
                      sublimationGroup: isSublimationPreview
                        ? (category as SublimationGroup)
                        : undefined,
                    };
                    const previewTint = getProductTint(previewProduct);
                    return (
                      <div className="rounded-xl bg-[#131A28] p-3.5">
                        <div className="flex items-center justify-between mb-2.5 text-xs">
                          <span className="font-medium text-[#94A3B8]">
                            Vista previa en tienda
                          </span>
                          <span
                            className={`font-semibold ${
                              visible ? 'text-[#34D399]' : 'text-[#FBBF24]'
                            }`}
                          >
                            {visible ? 'Publicado' : 'Oculto'}
                          </span>
                        </div>
                        <div className="mx-auto max-w-[230px] overflow-hidden rounded-[20px] border border-white/10 bg-white text-[#0B0D12] shadow-md">
                          <div
                            className="relative aspect-[4/3] w-full overflow-hidden p-2"
                            style={{ background: previewTint.canvasBg }}
                          >
                            {imageDataUrl ? (
                              <img
                                src={imageDataUrl}
                                alt="Vista previa en tienda"
                                className="h-full w-full rounded-[12px] object-cover outline outline-1 -outline-offset-1 outline-black/10"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center rounded-[12px] border border-dashed border-[#0B0D12]/20 bg-white/40 text-[#0B0D12]/40">
                                <ImageIcon className="h-6 w-6" aria-hidden="true" />
                              </div>
                            )}
                          </div>
                          <div className="px-3 py-2.5">
                            <p
                              className="text-[10px] font-bold uppercase tracking-[0.04em] truncate"
                              style={{ color: previewTint.accentText }}
                            >
                              {previewTint.badgeText}
                            </p>
                            <p className="mt-0.5 text-xs font-bold leading-snug line-clamp-1">
                              {previewProduct.title}
                            </p>
                            <div className="mt-1 flex items-center justify-between gap-2">
                              <span className="text-xs font-bold tabular-nums">
                                {previewProduct.priceLabel}
                              </span>
                              <span className="text-[11px] text-[#64748B]">
                                {stockNum === 0
                                  ? 'Bajo pedido'
                                  : stockNum <= 5
                                    ? `Quedan ${stockNum}`
                                    : 'Disponible'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {formError && (
                    <p
                      role="alert"
                      className="rounded-xl bg-red-500/12 px-3.5 py-2.5 text-xs font-medium text-red-300"
                    >
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#98FF00] px-5 text-sm font-bold text-[#070A11] transition-colors hover:bg-[#A8FF29] cursor-pointer sm:min-h-[44px]"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{editingId ? 'Guardar cambios' : 'Subir producto'}</span>
                  </button>
                </form>

                {/* Product list: always visible on lg+, leads on mobile when form is closed */}
                <div
                  className={`${
                    showProductFormMobile ? 'hidden lg:block' : 'block'
                  } lg:col-span-7 rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-5 space-y-4`}
                >
                  {/* Mobile primary CTA bar */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-white">
                        Catálogo <span className="text-[#94A3B8] font-medium tabular-nums">({products.length})</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          resetForm();
                          setShowProductFormMobile(true);
                          scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#98FF00] px-4 text-sm font-bold text-[#070A11] hover:bg-[#A8FF29] cursor-pointer lg:hidden shrink-0"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Nuevo</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <div className="relative flex-1 sm:flex-none">
                        <Search
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#64748B]"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={filterText}
                          onChange={(e) => setFilterText(e.target.value)}
                          placeholder="Buscar producto..."
                          aria-label="Buscar producto"
                          className="min-h-[44px] sm:min-h-[38px] w-full sm:w-48 rounded-xl border border-[#263146] bg-[#151C2B] pl-9 pr-3 text-base sm:text-sm text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                        />
                      </div>

                      {confirmReset ? (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onResetCatalog();
                              resetForm();
                              setConfirmReset(false);
                            }}
                            className="min-h-[44px] sm:min-h-[38px] rounded-xl bg-[#98FF00] px-3 text-xs font-bold text-[#070A11] cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmReset(false)}
                            className="min-h-[44px] sm:min-h-[38px] rounded-xl bg-[#151C2B] px-3 text-xs font-medium text-[#CBD5E1] cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmReset(true)}
                          aria-label="Restablecer catálogo"
                          title="Restablecer"
                          className="inline-flex h-11 w-11 sm:h-[38px] sm:w-auto sm:px-3 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#263146] bg-[#151C2B] text-xs font-medium text-[#CBD5E1] hover:bg-[#1E283B] cursor-pointer"
                        >
                          <RotateCcw className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">Restablecer</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {filteredProducts.length === 0 ? (
                    <p className="rounded-xl bg-[#131A28] px-4 py-8 text-center text-sm text-[#94A3B8]">
                      No hay productos que coincidan con “{filterText}”.
                    </p>
                  ) : (
                    <div className="space-y-2.5 lg:max-h-[640px] lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
                      {filteredProducts.map((product) => {
                        const fullIndex = products.findIndex((p) => p.id === product.id);
                        const canReorder = Boolean(onReorderProduct) && !filterText.trim();
                        const isHidden = product.visible === false;
                        return (
                          <div
                            key={product.id}
                            className={`rounded-xl border p-3 transition-opacity ${
                              isHidden
                                ? 'border-[#263146]/70 bg-[#101622] opacity-80'
                                : 'border-[#1C2434] bg-[#131A28]'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className="h-14 w-16 shrink-0 overflow-hidden rounded-lg outline outline-1 -outline-offset-1 outline-white/10"
                                style={{ backgroundColor: product.colorHex }}
                              >
                                <img
                                  src={product.image}
                                  alt={product.title}
                                  className={`h-full w-full object-cover ${isHidden ? 'grayscale' : ''}`}
                                />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="truncate text-sm font-semibold text-white">
                                    {product.title}
                                  </span>
                                  <span className="shrink-0 text-sm font-bold tabular-nums text-[#98FF00]">
                                    {product.priceLabel}
                                  </span>
                                </div>
                                <p className="mt-0.5 text-xs text-[#94A3B8] truncate tabular-nums">
                                  {product.sublimationGroup
                                    ? `Sublimación · ${product.sublimationGroup}`
                                    : product.badge}
                                  {' · '}Stock {product.stock ?? 0}
                                  {product.gallery && product.gallery.length > 0
                                    ? ` · ${product.gallery.length + 1} fotos`
                                    : ''}
                                  {isHidden ? ' · Oculto' : ''}
                                </p>
                              </div>
                            </div>

                            {/* Dedicated thumb-friendly action strip */}
                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#1C2434] pt-2.5">
                              <div className="flex items-center gap-1.5">
                                {canReorder && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={fullIndex <= 0}
                                      onClick={() => onReorderProduct?.(product.id, 'up')}
                                      aria-label={`Subir ${product.title}`}
                                      title="Subir posición"
                                      className="inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-[#1A2334] text-[#CBD5E1] hover:bg-[#243046] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                    >
                                      <ArrowUp className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={fullIndex < 0 || fullIndex >= products.length - 1}
                                      onClick={() => onReorderProduct?.(product.id, 'down')}
                                      aria-label={`Bajar ${product.title}`}
                                      title="Bajar posición"
                                      className="inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-[#1A2334] text-[#CBD5E1] hover:bg-[#243046] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                                    >
                                      <ArrowDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                    </button>
                                  </>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateProduct({
                                      ...product,
                                      visible: isHidden ? true : false,
                                    })
                                  }
                                  aria-label={
                                    isHidden
                                      ? `Mostrar ${product.title} en tienda`
                                      : `Ocultar ${product.title} de la tienda`
                                  }
                                  title={isHidden ? 'Mostrar en tienda' : 'Ocultar de la tienda'}
                                  className={`inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                                    isHidden
                                      ? 'bg-[#FBBF24]/15 text-[#FBBF24]'
                                      : 'bg-[#1A2334] text-[#CBD5E1] hover:text-white'
                                  }`}
                                >
                                  {isHidden ? (
                                    <EyeOff className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                  ) : (
                                    <Eye className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateProduct({ ...product, featured: !product.featured })
                                  }
                                  aria-label="Destacar producto"
                                  title="Destacar producto"
                                  className={`inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                                    product.featured
                                      ? 'bg-[#98FF00]/15 text-[#98FF00]'
                                      : 'bg-[#1A2334] text-[#64748B] hover:text-white'
                                  }`}
                                >
                                  <Star
                                    className="h-4 w-4 sm:h-3.5 sm:w-3.5"
                                    fill={product.featured ? 'currentColor' : 'none'}
                                  />
                                </button>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleDuplicateProduct(product)}
                                  aria-label={`Duplicar ${product.title}`}
                                  title="Duplicar como borrador"
                                  className="inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-[#1A2334] text-[#CBD5E1] hover:bg-[#243046] cursor-pointer"
                                >
                                  <Copy className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleEdit(product)}
                                  aria-label={`Editar ${product.title}`}
                                  title="Editar"
                                  className="inline-flex h-10 sm:h-8 items-center gap-1.5 rounded-lg bg-[#1A2334] px-3 text-xs font-semibold text-white hover:bg-[#243046] cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                  <span className="hidden min-[380px]:inline">Editar</span>
                                </button>

                                {pendingDeleteId === product.id ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onDeleteProduct(product.id);
                                      if (editingId === product.id) resetForm();
                                      setPendingDeleteId(null);
                                    }}
                                    className="h-10 sm:h-8 rounded-lg bg-[#EF4444] px-3 text-xs font-bold text-white cursor-pointer"
                                  >
                                    Borrar
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteId(product.id)}
                                    aria-label={`Eliminar ${product.title}`}
                                    title="Eliminar"
                                    className="inline-flex h-10 w-10 sm:h-8 sm:w-8 items-center justify-center rounded-lg bg-[#241317] text-[#F87171] hover:bg-[#331920] cursor-pointer"
                                  >
                                    <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB: INVENTARIO */}
            {activeTab === 'inventario' && (() => {
              const outOfStockCount = products.filter((p) => (p.stock ?? 0) === 0).length;
              const lowStockCount = products.filter((p) => {
                const s = p.stock ?? 0;
                return s > 0 && s <= 5;
              }).length;
              return (
                <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-6">
                  <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[#1A2232]">
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-white">Control de stock</h3>
                      <p className="mt-0.5 text-xs text-[#94A3B8] tabular-nums">
                        Total <span className="font-semibold text-[#98FF00]">{totalStock} u.</span>
                        {outOfStockCount > 0 && (
                          <> · <span className="font-semibold text-[#F87171]">{outOfStockCount} agotados</span></>
                        )}
                        {lowStockCount > 0 && (
                          <> · <span className="font-semibold text-[#FBBF24]">{lowStockCount} bajos</span></>
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Mobile Stacked Ledger Cards */}
                  <div className="space-y-2.5 md:hidden">
                    {products.map((product) => {
                      const qty = product.stock ?? 0;
                      const statusText =
                        qty === 0 ? 'Agotado' : qty <= 5 ? 'Stock bajo' : 'Disponible';
                      const statusClass =
                        qty === 0
                          ? 'text-[#F87171]'
                          : qty <= 5
                            ? 'text-[#FBBF24]'
                            : 'text-[#34D399]';
                      return (
                        <div
                          key={product.id}
                          className="flex items-center justify-between gap-3 rounded-xl bg-[#131A28] p-3"
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <img
                              src={product.image}
                              alt={product.title}
                              className="h-12 w-14 shrink-0 rounded-lg object-cover border border-white/10"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-white">
                                {product.title}
                              </p>
                              <p className="mt-0.5 text-xs text-[#94A3B8] tabular-nums">
                                {product.priceLabel}
                                {' · '}
                                <span className={`font-semibold ${statusClass}`}>{statusText}</span>
                              </p>
                            </div>
                          </div>

                          <div className="inline-flex shrink-0 items-center rounded-xl bg-[#0B0F18] p-1 border border-[#263146]">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateProduct({ ...product, stock: Math.max(0, qty - 1) })
                              }
                              aria-label={`Restar stock a ${product.title}`}
                              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#E2E8F0] active:bg-[#1E283B] cursor-pointer"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="min-w-[2.25rem] text-center text-base font-bold tabular-nums text-white">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateProduct({ ...product, stock: qty + 1 })}
                              aria-label={`Sumar stock a ${product.title}`}
                              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#E2E8F0] active:bg-[#1E283B] cursor-pointer"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Structured Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-[#1E2636] text-xs font-medium text-[#94A3B8]">
                        <tr>
                          <th className="py-3 pr-4">Producto</th>
                          <th className="py-3 pr-4">Precio</th>
                          <th className="py-3 pr-4">Estado</th>
                          <th className="py-3 text-right">Stock</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#1A2232]">
                        {products.map((product) => {
                          const qty = product.stock ?? 0;
                          const statusText =
                            qty === 0 ? 'Agotado' : qty <= 5 ? 'Stock bajo' : 'Disponible';
                          const statusClass =
                            qty === 0
                              ? 'text-[#F87171]'
                              : qty <= 5
                                ? 'text-[#FBBF24]'
                                : 'text-[#34D399]';
                          return (
                            <tr key={product.id}>
                              <td className="py-3 pr-4">
                                <div className="flex items-center gap-3">
                                  <img
                                    src={product.image}
                                    alt={product.title}
                                    className="h-10 w-12 rounded-lg object-cover border border-white/10 shrink-0"
                                  />
                                  <span className="font-semibold text-white">{product.title}</span>
                                </div>
                              </td>
                              <td className="py-3 pr-4 tabular-nums text-[#CBD5E1]">
                                {product.priceLabel}
                              </td>
                              <td className={`py-3 pr-4 text-xs font-semibold ${statusClass}`}>
                                {statusText}
                              </td>
                              <td className="py-3 text-right">
                                <div className="inline-flex items-center gap-1 rounded-xl border border-[#263146] bg-[#151C2B] p-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateProduct({ ...product, stock: Math.max(0, qty - 1) })
                                    }
                                    aria-label={`Restar stock a ${product.title}`}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#CBD5E1] hover:bg-[#232E44] cursor-pointer"
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="min-w-8 text-center text-sm font-bold tabular-nums text-white">
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onUpdateProduct({ ...product, stock: qty + 1 })}
                                    aria-label={`Sumar stock a ${product.title}`}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#CBD5E1] hover:bg-[#232E44] cursor-pointer"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {/* TAB: OFERTAS */}
            {activeTab === 'ofertas' && (
              <div className="space-y-5">
                {/* Motor de Reglas de Precios Dinámicos */}
                <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-6 space-y-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="flex items-center gap-2 text-base sm:text-lg font-bold text-white">
                        <Zap className="h-5 w-5 text-[#98FF00] shrink-0" aria-hidden="true" />
                        <span>Motor de precios dinámicos</span>
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">
                        Mantiene intacto el precio base real y aplica descuentos temporales por sesión.
                      </p>
                    </div>
                    <label className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-between sm:justify-center gap-3 rounded-xl border border-[#263146] bg-[#151C2B] px-4 text-sm sm:text-xs font-semibold text-white cursor-pointer shrink-0">
                      <span>{draftPromo.enabled ? 'Motor activo' : 'Motor apagado'}</span>
                      <input
                        type="checkbox"
                        checked={draftPromo.enabled}
                        onChange={(e) => {
                          const next = { ...draftPromo, enabled: e.target.checked };
                          setDraftPromo(next);
                          onUpdatePromoConfig?.(sanitizePromoConfig(next));
                        }}
                        className="h-5 w-5 accent-[#98FF00]"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <div>
                      <label className="block text-xs font-medium text-[#CBD5E1]">
                        Descuento base (%)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="1"
                        max="70"
                        value={draftPromo.defaultDiscountPct}
                        onChange={(e) =>
                          setDraftPromo((prev) => ({
                            ...prev,
                            defaultDiscountPct: Math.min(70, Math.max(1, Number(e.target.value) || 1)),
                          }))
                        }
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3 py-2 text-base tabular-nums text-white focus:border-[#98FF00] focus:outline-none sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#CBD5E1]">
                        Duración (horas)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max="720"
                        value={draftPromo.durationHours}
                        onChange={(e) =>
                          setDraftPromo((prev) => ({
                            ...prev,
                            durationHours: Math.max(0, Number(e.target.value) || 0),
                          }))
                        }
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3 py-2 text-base tabular-nums text-white focus:border-[#98FF00] focus:outline-none sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#CBD5E1]">
                        Duración (min.)
                      </label>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max="59"
                        value={draftPromo.durationMinutes}
                        onChange={(e) =>
                          setDraftPromo((prev) => ({
                            ...prev,
                            durationMinutes: Math.min(59, Math.max(0, Number(e.target.value) || 0)),
                          }))
                        }
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3 py-2 text-base tabular-nums text-white focus:border-[#98FF00] focus:outline-none sm:text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#CBD5E1]">
                        Opciones ruleta (%)
                      </label>
                      <input
                        type="text"
                        value={wheelInput}
                        onChange={(e) => setWheelInput(e.target.value)}
                        placeholder="5, 10, 15, 20"
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3 py-2 text-base tabular-nums text-white focus:border-[#98FF00] focus:outline-none sm:text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#CBD5E1]">
                      Mensaje promocional
                    </label>
                    <input
                      type="text"
                      value={draftPromo.message}
                      onChange={(e) =>
                        setDraftPromo((prev) => ({ ...prev, message: e.target.value }))
                      }
                      placeholder="Oferta exclusiva de bienvenida para ti"
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                    />
                  </div>

                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl bg-[#131A28] px-4 py-2.5 text-sm sm:text-xs text-[#E2E8F0] cursor-pointer">
                      <span>Ruleta / pop-up en primera visita</span>
                      <input
                        type="checkbox"
                        checked={draftPromo.wheelEnabled}
                        onChange={(e) => {
                          const next = { ...draftPromo, wheelEnabled: e.target.checked };
                          setDraftPromo(next);
                          onUpdatePromoConfig?.(sanitizePromoConfig(next));
                        }}
                        className="h-5 w-5 shrink-0 accent-[#98FF00]"
                      />
                    </label>

                    <div className="flex flex-col gap-2.5 rounded-xl bg-[#131A28] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <label className="flex min-h-[36px] items-center gap-2.5 text-sm sm:text-xs text-[#E2E8F0] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftPromo.volumeDiscountEnabled}
                          onChange={(e) => {
                            const next = { ...draftPromo, volumeDiscountEnabled: e.target.checked };
                            setDraftPromo(next);
                            onUpdatePromoConfig?.(sanitizePromoConfig(next));
                          }}
                          className="h-5 w-5 shrink-0 accent-[#98FF00]"
                        />
                        <span>Descuento por volumen</span>
                      </label>
                      <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                        <input
                          type="number"
                          inputMode="numeric"
                          min="2"
                          max="100"
                          aria-label="Unidades mínimas para descuento por volumen"
                          value={draftPromo.volumeMinUnits}
                          onChange={(e) =>
                            setDraftPromo((prev) => ({
                              ...prev,
                              volumeMinUnits: Math.max(2, Number(e.target.value) || 2),
                            }))
                          }
                          className="min-h-[44px] sm:min-h-[36px] w-16 rounded-lg border border-[#263146] bg-[#0F141F] px-2 text-center text-base sm:text-xs tabular-nums text-white"
                        />
                        <span>u. →</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="1"
                          max="50"
                          aria-label="Porcentaje de descuento por volumen"
                          value={draftPromo.volumeDiscountPct}
                          onChange={(e) =>
                            setDraftPromo((prev) => ({
                              ...prev,
                              volumeDiscountPct: Math.min(50, Math.max(1, Number(e.target.value) || 1)),
                            }))
                          }
                          className="min-h-[44px] sm:min-h-[36px] w-16 rounded-lg border border-[#263146] bg-[#0F141F] px-2 text-center text-base sm:text-xs tabular-nums text-white"
                        />
                        <span>%</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                    <button
                      type="button"
                      onClick={handleSavePromoConfig}
                      className="inline-flex min-h-[46px] sm:min-h-[42px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#98FF00] px-5 text-sm sm:text-xs font-bold text-[#070A11] hover:bg-[#A8FF29] cursor-pointer"
                    >
                      {promoSaved ? <Check className="h-4 w-4" /> : <Zap className="h-4 w-4" />}
                      <span>{promoSaved ? 'Configuración guardada' : 'Guardar reglas dinámicas'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleGenerateRecoveryLink}
                      disabled={generatingRecovery}
                      className="inline-flex min-h-[46px] sm:min-h-[42px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#263146] bg-[#151C2B] px-4 text-sm sm:text-xs font-semibold text-white hover:bg-[#1E283B] cursor-pointer disabled:opacity-60"
                    >
                      <Link2 className="h-4 w-4 text-[#98FF00]" aria-hidden="true" />
                      <span>
                        {generatingRecovery
                          ? 'Generando...'
                          : 'Enlace carrito abandonado'}
                      </span>
                    </button>
                  </div>

                  {recoveryUrl && (
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-[#98FF00]/30 bg-[#131A28] p-3.5">
                      <span className="truncate text-xs font-mono text-[#CBD5E1] min-w-0">
                        {recoveryUrl}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyRecoveryLink}
                        className="inline-flex min-h-[42px] sm:min-h-[34px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg bg-[#98FF00] px-3.5 text-xs font-bold text-[#070A11] cursor-pointer shrink-0"
                      >
                        {recoveryCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        <span>{recoveryCopied ? 'Copiado' : 'Copiar enlace'}</span>
                      </button>
                    </div>
                  )}

                  {/* Active / recent user_discounts sessions */}
                  <div className="border-t border-[#1C2434] pt-4">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h4 className="text-sm font-semibold text-white">
                        Sesiones de descuento
                      </h4>
                      <button
                        type="button"
                        onClick={() => void fetchAdminUserDiscounts(adminToken).then(setUserDiscountsList)}
                        className="min-h-[36px] px-2 text-xs font-semibold text-[#98FF00] hover:underline cursor-pointer"
                      >
                        Actualizar
                      </button>
                    </div>
                    {userDiscountsList.length === 0 ? (
                      <p className="text-xs leading-relaxed text-[#64748B]">
                        Aún no hay sesiones activas. Cuando un visitante gire la ruleta o abra un enlace de recuperación aparecerá aquí.
                      </p>
                    ) : (
                      <>
                        {/* Mobile stacked cards */}
                        <div className="space-y-2 md:hidden">
                          {userDiscountsList.slice(0, 8).map((s) => {
                            const rem = s.expiresAt - Date.now();
                            const status = s.used
                              ? 'Usada'
                              : rem > 0
                                ? 'Activa'
                                : 'Expirada';
                            const statusColor =
                              status === 'Activa'
                                ? 'text-[#34D399]'
                                : status === 'Usada'
                                  ? 'text-[#60A5FA]'
                                  : 'text-[#F87171]';
                            return (
                              <div
                                key={`${s.sessionId}-${s.promoCode}-m`}
                                className="rounded-xl bg-[#131A28] p-3"
                              >
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="font-mono text-sm font-bold text-white">
                                    {s.promoCode}
                                  </span>
                                  <span className="text-sm font-bold text-[#98FF00] tabular-nums">
                                    -{s.discountPct}%
                                  </span>
                                </div>
                                <p className="mt-1 text-xs text-[#94A3B8] tabular-nums">
                                  {s.label} · {rem > 0 ? formatCountdown(rem) : '00:00:00'} ·{' '}
                                  <span className={`font-semibold ${statusColor}`}>{status}</span>
                                </p>
                              </div>
                            );
                          })}
                        </div>

                        {/* Desktop table */}
                        <div className="hidden md:block overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-[#1E2636] text-[#94A3B8]">
                              <tr>
                                <th className="py-2 pr-3 font-medium">Código</th>
                                <th className="py-2 pr-3 font-medium">Descuento</th>
                                <th className="py-2 pr-3 font-medium">Origen</th>
                                <th className="py-2 pr-3 font-medium">Expira en</th>
                                <th className="py-2 font-medium">Estado</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#1A2232] text-[#CBD5E1]">
                              {userDiscountsList.slice(0, 8).map((s) => {
                                const rem = s.expiresAt - Date.now();
                                const status = s.used
                                  ? 'Usada'
                                  : rem > 0
                                    ? 'Activa'
                                    : 'Expirada';
                                const statusColor =
                                  status === 'Activa'
                                    ? 'text-[#34D399]'
                                    : status === 'Usada'
                                      ? 'text-[#60A5FA]'
                                      : 'text-[#F87171]';
                                return (
                                  <tr key={`${s.sessionId}-${s.promoCode}`}>
                                    <td className="py-2.5 pr-3 font-mono font-bold text-white">
                                      {s.promoCode}
                                    </td>
                                    <td className="py-2.5 pr-3 font-bold text-[#98FF00] tabular-nums">
                                      -{s.discountPct}%
                                    </td>
                                    <td className="py-2.5 pr-3">{s.label}</td>
                                    <td className="py-2.5 pr-3 tabular-nums">
                                      <span className="inline-flex items-center gap-1">
                                        <Clock className="h-3 w-3 text-[#64748B]" aria-hidden="true" />
                                        {rem > 0 ? formatCountdown(rem) : '00:00:00'}
                                      </span>
                                    </td>
                                    <td className={`py-2.5 font-semibold ${statusColor}`}>
                                      {status}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Manual offers per product */}
                <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-6">
                  <h3 className="text-base sm:text-lg font-bold text-white mb-1">
                    Ofertas fijas por producto
                  </h3>
                  <p className="text-xs text-[#94A3B8] mb-4">
                    El precio base nunca se modifica. Activa o desactiva la promo dinámica o define un piso protegido.
                  </p>

                  <div className="grid gap-3 md:grid-cols-2">
                    {products.map((product) => {
                      const hasOffer =
                        typeof product.offerPrice === 'number' &&
                        product.offerPrice > 0 &&
                        product.offerPrice < product.priceFrom;
                      const eligible = product.aplicaPromoDinamica !== false;
                      return (
                        <div
                          key={product.id}
                          className="rounded-xl bg-[#131A28] p-3.5 space-y-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={product.image}
                              alt={product.title}
                              className="h-12 w-14 rounded-lg object-cover border border-white/10 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-white">{product.title}</p>
                              <p className="text-xs text-[#94A3B8] tabular-nums">
                                Base {product.priceLabel}
                                {hasOffer && (
                                  <span className="ml-2 font-semibold text-[#98FF00]">
                                    Fija RD${product.offerPrice}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="block text-[11px] font-medium text-[#94A3B8]">
                                Fija (RD$)
                              </label>
                              <input
                                type="number"
                                inputMode="numeric"
                                min="0"
                                step="10"
                                placeholder="—"
                                value={product.offerPrice ?? ''}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  onUpdateProduct({
                                    ...product,
                                    offerPrice: val > 0 ? Math.round(val) : null,
                                  });
                                }}
                                className="mt-1 min-h-[44px] sm:min-h-[36px] w-full rounded-lg border border-[#263146] bg-[#0F141F] px-2.5 text-base sm:text-xs tabular-nums text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-[#94A3B8]">
                                Piso (RD$)
                              </label>
                              <input
                                type="number"
                                inputMode="numeric"
                                min="0"
                                step="10"
                                placeholder="Min"
                                value={product.precioMinimo ?? ''}
                                onChange={(e) => {
                                  const raw = e.target.value.trim();
                                  const val = Number(raw);
                                  onUpdateProduct({
                                    ...product,
                                    precioMinimo:
                                      raw &&
                                      Number.isFinite(val) &&
                                      val > 0 &&
                                      val < product.priceFrom
                                        ? Math.round(val)
                                        : null,
                                  });
                                }}
                                className="mt-1 min-h-[44px] sm:min-h-[36px] w-full rounded-lg border border-[#263146] bg-[#0F141F] px-2.5 text-base sm:text-xs tabular-nums text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-[#94A3B8]">
                                Tope (%)
                              </label>
                              <input
                                type="number"
                                inputMode="numeric"
                                min="1"
                                max="70"
                                placeholder={`${promoConfig.defaultDiscountPct}`}
                                value={product.descuentoMaxPct ?? ''}
                                onChange={(e) => {
                                  const raw = e.target.value.trim();
                                  const val = Number(raw);
                                  onUpdateProduct({
                                    ...product,
                                    descuentoMaxPct:
                                      raw && Number.isFinite(val) && val > 0
                                        ? Math.min(70, Math.round(val))
                                        : null,
                                  });
                                }}
                                className="mt-1 min-h-[44px] sm:min-h-[36px] w-full rounded-lg border border-[#263146] bg-[#0F141F] px-2.5 text-base sm:text-xs tabular-nums text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1C2434] pt-2">
                            <label className="inline-flex min-h-[40px] items-center gap-2.5 text-xs font-medium text-[#E2E8F0] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={eligible}
                                onChange={(e) =>
                                  onUpdateProduct({
                                    ...product,
                                    aplicaPromoDinamica: e.target.checked,
                                  })
                                }
                                className="h-4.5 w-4.5 accent-[#98FF00]"
                              />
                              <span>Promo dinámica</span>
                            </label>
                            {hasOffer && (
                              <button
                                type="button"
                                onClick={() => onUpdateProduct({ ...product, offerPrice: null })}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#241317] px-2.5 text-xs font-medium text-[#FCA5A5] cursor-pointer"
                              >
                                <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Quitar fija</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB: PEDIDOS */}
            {activeTab === 'pedidos' && (
              <div className="grid gap-5 lg:grid-cols-12">
                {/* Manual order form: collapsible on mobile, always visible sidebar on lg+ */}
                <form
                  onSubmit={handleCreateManualOrder}
                  className={`${
                    showManualOrderMobile ? 'block' : 'hidden'
                  } lg:block lg:col-span-4 h-fit rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-5 space-y-3.5`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-white">Registrar pedido</h3>
                    <button
                      type="button"
                      onClick={() => setShowManualOrderMobile(false)}
                      aria-label="Cerrar formulario de pedido"
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#94A3B8] hover:text-white cursor-pointer lg:hidden"
                    >
                      <X className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#CBD5E1]">Cliente</label>
                    <input
                      type="text"
                      value={orderCustomer}
                      onChange={(e) => setOrderCustomer(e.target.value)}
                      placeholder="Ej: Ana García"
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#CBD5E1]">
                      Productos / detalle
                    </label>
                    <textarea
                      rows={2}
                      value={orderSummary}
                      onChange={(e) => setOrderSummary(e.target.value)}
                      placeholder="Ej: 12 camisetas sublimadas M/L"
                      className="mt-1.5 w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#CBD5E1]">
                      Total (RD$)
                    </label>
                    <input
                      type="number"
                      inputMode="numeric"
                      min="1"
                      value={orderTotal}
                      onChange={(e) => setOrderTotal(e.target.value)}
                      placeholder="3000"
                      className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base tabular-nums text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="min-h-[46px] sm:min-h-[42px] w-full rounded-xl bg-[#98FF00] text-sm sm:text-xs font-bold text-[#070A11] hover:bg-[#A8FF29] cursor-pointer"
                  >
                    Agregar pedido
                  </button>
                </form>

                {/* Active orders list */}
                <div className="lg:col-span-8 rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-white">
                      Pedidos activos <span className="font-medium text-[#94A3B8] tabular-nums">({activeOrders.length})</span>
                    </h3>
                    {!showManualOrderMobile && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowManualOrderMobile(true);
                          scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#98FF00] px-4 text-sm font-bold text-[#070A11] hover:bg-[#A8FF29] cursor-pointer lg:hidden shrink-0"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Registrar</span>
                      </button>
                    )}
                  </div>

                  {activeOrders.length === 0 ? (
                    <p className="rounded-xl bg-[#131A28] px-4 py-8 text-center text-sm text-[#94A3B8]">
                      Aún no hay pedidos pendientes. Los envíos desde el carrito aparecen aquí.
                    </p>
                  ) : (
                    activeOrders.map((order) => {
                      const hasDesignItems = Boolean(order.designItems && order.designItems.length > 0);
                      const legacyMatches = hasDesignItems
                        ? []
                        : resolveOrderProductsForLegacy(order, products);
                      const hasDesignerSheet = Boolean(
                        order.designSpecs || hasDesignItems || legacyMatches.length > 0
                      );
                      const isExporting = exportingPdfOrderId === order.id;

                      return (
                        <div
                          key={order.id}
                          className="rounded-xl border border-[#1C2434] bg-[#131A28] p-3.5 sm:p-4 space-y-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="truncate font-semibold text-white text-sm">
                                {order.customerName}
                              </span>
                              <span className="shrink-0 text-sm font-bold tabular-nums text-[#98FF00]">
                                RD${order.totalEstimate.toLocaleString('es-DO')}
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-[#CBD5E1]">
                              {order.itemsSummary}
                            </p>
                            <OrderDesigns designs={order.designs} />
                            <p className="mt-1 text-[11px] text-[#64748B] tabular-nums">
                              {order.createdAt}
                            </p>

                            {hasDesignerSheet && (
                              <details
                                open={
                                  hasDesignItems &&
                                  order.designItems!.some((d) =>
                                    Boolean(
                                      (d.previewAngles && d.previewAngles.length > 0) ||
                                        d.previewDataUrl ||
                                        d.printFileDataUrl ||
                                        d.originalImageDataUrl
                                    )
                                  )
                                }
                                className="mt-3 rounded-xl bg-[#0B0F18] p-3 text-xs text-[#CBD5E1]"
                              >
                                <summary className="cursor-pointer min-h-[36px] font-semibold text-[#98FF00] select-none flex items-center justify-between gap-2">
                                  <span>Ficha para diseñador</span>
                                  <span className="text-[11px] font-normal text-[#94A3B8]">
                                    Ver imágenes
                                  </span>
                                </summary>

                                <div className="mt-3 space-y-3">
                                  {hasDesignItems ? (
                                    order.designItems!.map((di, idx) => {
                                      const prodMatch = matchCatalogProduct(
                                        di.productTitle,
                                        products,
                                        di.productId
                                      );
                                      const hasAngles = Boolean(
                                        di.previewAngles && di.previewAngles.length > 0
                                      );
                                      const hasCustomImages = Boolean(
                                        hasAngles ||
                                          di.previewDataUrl ||
                                          di.originalImageDataUrl ||
                                          di.printFileDataUrl
                                      );
                                      const productImg = hasCustomImages
                                        ? null
                                        : di.productImage || prodMatch?.image || null;

                                      return (
                                        <div
                                          key={`${order.id}-di-${idx}`}
                                          className="rounded-lg bg-[#131A28] p-2.5 space-y-2.5"
                                        >
                                          <p className="text-xs font-semibold text-white">
                                            {di.quantity}× {di.productTitle}{' '}
                                            <span className="font-normal text-[#94A3B8]">
                                              · {di.option}
                                            </span>
                                          </p>

                                          {hasAngles && (
                                            <div className="space-y-1.5">
                                              <p className="text-[11px] font-medium text-[#94A3B8]">
                                                Vistas 3D
                                              </p>
                                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                                {di.previewAngles!.map((angle, aIdx) => (
                                                  <div
                                                    key={`${order.id}-di-${idx}-a-${aIdx}`}
                                                    className="flex flex-col items-center gap-1 rounded-lg bg-[#0B0F18] p-1.5"
                                                  >
                                                    <img
                                                      src={angle.dataUrl}
                                                      alt={`${di.productTitle} — ${angle.label}`}
                                                      className="h-24 w-full rounded object-contain bg-white"
                                                    />
                                                    <button
                                                      type="button"
                                                      onClick={() =>
                                                        downloadDataUrlAsFile(
                                                          angle.dataUrl,
                                                          `vista-${order.id}-${idx + 1}-${aIdx + 1}.jpg`
                                                        )
                                                      }
                                                      className="inline-flex min-h-[36px] sm:min-h-[26px] w-full items-center justify-center gap-1 text-[11px] font-semibold text-[#CBD5E1] hover:text-[#98FF00] cursor-pointer"
                                                    >
                                                      <Download
                                                        className="h-3.5 w-3.5 sm:h-3 sm:w-3"
                                                        aria-hidden="true"
                                                      />
                                                      <span>{angle.label}</span>
                                                    </button>
                                                  </div>
                                                ))}
                                              </div>
                                            </div>
                                          )}

                                          {((!hasAngles && di.previewDataUrl) ||
                                            di.originalImageDataUrl ||
                                            di.printFileDataUrl ||
                                            productImg) && (
                                            <div className="flex flex-wrap gap-2.5">
                                              {!hasAngles && di.previewDataUrl && (
                                                <div className="flex flex-col items-center gap-1 rounded-lg bg-[#0B0F18] p-1.5">
                                                  <img
                                                    src={di.previewDataUrl}
                                                    alt={`Vista previa ${di.productTitle}`}
                                                    className="h-24 w-24 rounded object-contain bg-white"
                                                  />
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      downloadDataUrlAsFile(
                                                        di.previewDataUrl!,
                                                        `vista-${order.id}-${idx + 1}.png`
                                                      )
                                                    }
                                                    className="inline-flex min-h-[36px] sm:min-h-[26px] items-center gap-1 px-2 text-[11px] font-semibold text-[#CBD5E1] hover:text-[#98FF00] cursor-pointer"
                                                  >
                                                    <Download className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
                                                    <span>Vista 3D</span>
                                                  </button>
                                                </div>
                                              )}

                                              {di.originalImageDataUrl && (
                                                <div className="flex flex-col items-center gap-1 rounded-lg bg-[#0B0F18] p-1.5">
                                                  <img
                                                    src={di.originalImageDataUrl}
                                                    alt={`Foto original ${di.productTitle}`}
                                                    className="h-24 w-24 rounded object-cover bg-white"
                                                  />
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      downloadDataUrlAsFile(
                                                        di.originalImageDataUrl!,
                                                        `foto-original-${order.id}-${idx + 1}.png`
                                                      )
                                                    }
                                                    className="inline-flex min-h-[36px] sm:min-h-[26px] items-center gap-1 px-2 text-[11px] font-semibold text-[#CBD5E1] hover:text-[#98FF00] cursor-pointer"
                                                  >
                                                    <Download className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
                                                    <span>Original</span>
                                                  </button>
                                                </div>
                                              )}

                                              {di.printFileDataUrl && (
                                                <div className="flex flex-col items-center gap-1 rounded-lg border border-dashed border-[#D1116B]/60 bg-[#0B0F18] p-1.5">
                                                  <img
                                                    src={di.printFileDataUrl}
                                                    alt={`Arte sublimación ${di.productTitle}`}
                                                    className="h-24 w-36 rounded object-contain bg-white"
                                                  />
                                                  <button
                                                    type="button"
                                                    onClick={() =>
                                                      downloadDataUrlAsFile(
                                                        di.printFileDataUrl!,
                                                        `arte-sublimacion-${order.id}-${idx + 1}.png`
                                                      )
                                                    }
                                                    className="inline-flex min-h-[36px] sm:min-h-[26px] items-center gap-1 px-2 text-[11px] font-semibold text-[#FF7AB8] hover:text-white cursor-pointer"
                                                  >
                                                    <Download className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
                                                    <span>Arte PNG</span>
                                                  </button>
                                                </div>
                                              )}

                                              {productImg && (
                                                <div className="flex flex-col items-center gap-1 rounded-lg bg-[#0B0F18] p-1.5">
                                                  <img
                                                    src={productImg}
                                                    alt={`Producto ${di.productTitle}`}
                                                    className="h-24 w-24 rounded object-contain bg-white"
                                                  />
                                                  <span className="text-[11px] text-[#94A3B8]">
                                                    Producto
                                                  </span>
                                                </div>
                                              )}
                                            </div>
                                          )}

                                          {(di.designSpecs || di.notes) && (
                                            <pre className="whitespace-pre-wrap font-sans leading-relaxed text-[#CBD5E1]">
                                              {di.designSpecs || di.notes}
                                            </pre>
                                          )}
                                        </div>
                                      );
                                    })
                                  ) : (
                                    <div className="space-y-2.5">
                                      {legacyMatches.length > 0 && (
                                        <div className="flex flex-wrap gap-2">
                                          {legacyMatches.map((prod) => (
                                            <div
                                              key={`${order.id}-legacy-${prod.id}`}
                                              className="flex flex-col items-center gap-1 rounded-lg bg-[#131A28] p-1.5"
                                            >
                                              <img
                                                src={prod.image}
                                                alt={prod.title}
                                                className="h-20 w-20 rounded object-contain bg-white"
                                              />
                                              <span className="max-w-20 truncate text-[10px] font-medium text-[#94A3B8]">
                                                {prod.title}
                                              </span>
                                            </div>
                                          ))}
                                        </div>
                                      )}
                                      {order.designSpecs && (
                                        <pre className="whitespace-pre-wrap font-sans leading-relaxed text-[#CBD5E1]">
                                          {order.designSpecs}
                                        </pre>
                                      )}
                                    </div>
                                  )}

                                  <button
                                    type="button"
                                    disabled={isExporting}
                                    onClick={() => handleDownloadOrderPdf(order)}
                                    className="inline-flex min-h-[42px] sm:min-h-[34px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg bg-[#98FF00] px-4 text-xs font-bold text-[#070A11] hover:bg-[#A8FF29] disabled:opacity-60 cursor-pointer"
                                  >
                                    <FileDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                                    <span>
                                      {isExporting
                                        ? 'Generando PDF...'
                                        : 'Descargar ficha en PDF'}
                                    </span>
                                  </button>
                                </div>
                              </details>
                            )}
                          </div>

                          {/* Thumb-friendly order actions bar */}
                          <div className="flex items-center gap-2 border-t border-[#1C2434] pt-2.5">
                            <button
                              type="button"
                              disabled={isExporting}
                              onClick={() => handleDownloadOrderPdf(order)}
                              title="Descargar ficha del diseñador en PDF"
                              className="inline-flex h-11 sm:h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 text-xs font-semibold text-[#98FF00] hover:bg-[#1E283B] disabled:opacity-60 cursor-pointer"
                            >
                              <FileDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                              <span>{isExporting ? 'PDF...' : 'PDF'}</span>
                            </button>
                            <select
                              value={order.status}
                              onChange={(e) =>
                                onUpdateOrderStatus(order.id, e.target.value as OrderStatus)
                              }
                              aria-label="Cambiar estado de pedido"
                              className="h-11 sm:h-9 flex-1 sm:flex-none rounded-xl border border-[#263146] bg-[#151C2B] px-3 text-base sm:text-xs font-medium text-white focus:border-[#98FF00] focus:outline-none"
                            >
                              <option value="pendiente">Pendiente</option>
                              <option value="en_proceso">En proceso</option>
                              <option value="completado">Completado (Vendido)</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => onDeleteOrder(order.id)}
                              aria-label="Eliminar pedido"
                              className="inline-flex h-11 w-11 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-[#241317] text-[#F87171] hover:bg-[#331920] cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB: VENDIDOS */}
            {activeTab === 'vendidos' && (
              <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#1A2232] pb-4">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      Vendidos <span className="font-medium text-[#94A3B8] tabular-nums">({soldOrders.length})</span>
                    </h3>
                    <p className="text-xs text-[#94A3B8]">
                      Pedidos marcados como completados.
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <div className="text-2xl font-bold tabular-nums text-[#98FF00]">
                      RD${totalRevenue.toLocaleString('es-DO')}
                    </div>
                    <div className="text-[11px] text-[#94A3B8]">Total facturado</div>
                  </div>
                </div>

                {soldOrders.length === 0 ? (
                  <p className="rounded-xl bg-[#131A28] px-4 py-8 text-center text-sm text-[#94A3B8]">
                    Todavía no hay pedidos completados. Cambia un pedido a “Completado (Vendido)”.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {soldOrders.map((order) => {
                      const isExporting = exportingPdfOrderId === order.id;
                      return (
                        <div
                          key={order.id}
                          className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-[#131A28] p-3.5 sm:p-4"
                        >
                          <div className="min-w-0">
                            <div className="flex items-baseline justify-between gap-2 sm:block">
                              <p className="truncate text-sm font-semibold text-white">{order.customerName}</p>
                              <span className="shrink-0 text-sm font-bold tabular-nums text-[#98FF00] sm:hidden">
                                RD${order.totalEstimate.toLocaleString('es-DO')}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-[#CBD5E1]">{order.itemsSummary}</p>
                            <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">{order.createdAt}</p>
                            <OrderDesigns designs={order.designs} />
                          </div>
                          <div className="flex items-center gap-2 border-t border-[#1C2434] pt-2.5 sm:border-t-0 sm:pt-0 shrink-0">
                            <span className="hidden sm:inline text-base font-bold tabular-nums text-[#98FF00] mr-1">
                              RD${order.totalEstimate.toLocaleString('es-DO')}
                            </span>
                            <button
                              type="button"
                              disabled={isExporting}
                              onClick={() => handleDownloadOrderPdf(order)}
                              title="Descargar ficha del diseñador en PDF"
                              className="inline-flex h-11 sm:h-9 flex-1 sm:flex-none items-center justify-center gap-1.5 rounded-xl border border-[#263146] bg-[#151C2B] px-3 text-xs font-semibold text-[#98FF00] hover:bg-[#1E283B] disabled:opacity-60 cursor-pointer"
                            >
                              <FileDown className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                              <span>{isExporting ? 'PDF...' : 'PDF'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateOrderStatus(order.id, 'pendiente')}
                              className="h-11 sm:h-9 flex-1 sm:flex-none rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 text-xs font-medium text-[#E2E8F0] hover:bg-[#1E283B] cursor-pointer"
                            >
                              Reabrir
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB: ESTADÍSTICAS */}
            {activeTab === 'estadisticas' && (
              <div className="space-y-4 sm:space-y-5">
                {/* 14-day Visits Chart Card (moved here so mobile jumps straight to tasks) */}
                <section className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h3 className="text-base font-bold text-white">
                        Visitas diarias
                      </h3>
                      <p className="mt-0.5 text-xs text-[#94A3B8] tabular-nums">
                        {hoveredDay
                          ? `${hoveredDay.label}: ${hoveredDay.count} ${hoveredDay.count === 1 ? 'visita' : 'visitas'}`
                          : 'Toca una barra para ver el día'}
                      </p>
                    </div>

                    <div className="flex items-start gap-5 sm:gap-7">
                      <div>
                        <div className="text-2xl font-bold tabular-nums text-[#98FF00] leading-none">
                          {visitsToday}
                        </div>
                        <div className="mt-1 text-[11px] font-medium text-[#94A3B8]">Hoy</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold tabular-nums text-white leading-none">
                          {visitsYesterday}
                        </div>
                        <div className="mt-1 text-[11px] font-medium text-[#94A3B8]">Ayer</div>
                      </div>
                      <div>
                        <div className="text-2xl font-bold tabular-nums text-white leading-none">
                          {visitsLast7}
                        </div>
                        <div className="mt-1 text-[11px] font-medium text-[#94A3B8]">7 días</div>
                      </div>
                    </div>
                  </div>

                  <div
                    className="mt-5 grid h-28 items-end gap-1.5"
                    style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}
                  >
                    {visitSeries.map((day) => {
                      const pct = day.count === 0 ? 5 : Math.max(14, Math.round((day.count / maxVisit) * 100));
                      const isSelected = hoveredDay?.key === day.key;
                      return (
                        <button
                          key={day.key}
                          type="button"
                          onClick={() =>
                            setHoveredDay({ key: day.key, count: day.count, label: day.label })
                          }
                          onMouseEnter={() =>
                            setHoveredDay({ key: day.key, count: day.count, label: day.label })
                          }
                          onMouseLeave={() => setHoveredDay(null)}
                          onFocus={() =>
                            setHoveredDay({ key: day.key, count: day.count, label: day.label })
                          }
                          onBlur={() => setHoveredDay(null)}
                          aria-label={`${day.label}: ${day.count} visitas`}
                          className="flex h-full items-end rounded-t-sm focus-visible:outline-[#98FF00] cursor-pointer"
                        >
                          <span
                            className={`w-full rounded-t-[4px] transition-colors duration-150 ${
                              isSelected
                                ? 'bg-[#98FF00]'
                                : day.isToday
                                  ? 'bg-[#2563EB] hover:bg-[#3B82F6]'
                                  : 'bg-[#173AA8] hover:bg-[#1D4ED8]'
                            }`}
                            style={{ height: `${pct}%` }}
                          />
                        </button>
                      );
                    })}
                  </div>

                  <p className="mt-3 text-[11px] text-[#64748B]">
                    Visitantes distintos por día (hora de RD). No cuenta tus entradas como administrador.
                  </p>
                </section>

                <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                  <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-5">
                    <p className="text-xs font-medium text-[#94A3B8]">Ingresos</p>
                    <p className="mt-1.5 text-lg sm:text-2xl font-bold tabular-nums text-[#98FF00] truncate">
                      RD${totalRevenue.toLocaleString('es-DO')}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-5">
                    <p className="text-xs font-medium text-[#94A3B8]">Pedidos activos</p>
                    <p className="mt-1.5 text-lg sm:text-2xl font-bold tabular-nums text-white">
                      {activeOrders.length}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-5">
                    <p className="text-xs font-medium text-[#94A3B8]">En oferta</p>
                    <p className="mt-1.5 text-lg sm:text-2xl font-bold tabular-nums text-white">
                      {offersCount}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-5">
                    <p className="text-xs font-medium text-[#94A3B8]">Stock total</p>
                    <p className="mt-1.5 text-lg sm:text-2xl font-bold tabular-nums text-white">
                      {totalStock}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-6">
                  <h3 className="text-base font-bold text-white mb-4">
                    Distribución por categoría
                  </h3>
                  <div className="space-y-3">
                    {categoryBreakdown.map((row) => (
                      <div key={row.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#CBD5E1]">{row.label}</span>
                          <span className="font-bold tabular-nums text-white">{row.count}</span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#151C2B]">
                          <div
                            className="h-full rounded-full bg-[#2563EB]"
                            style={{ width: `${Math.round((row.count / row.max) * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB: PORTADA (IMÁGENES DE INICIO) */}
            {activeTab === 'portada' && (() => {
              const defaultMain = products.find((p) => p.id === 'camisetas') ?? products[0];
              const defaultLeft = products.find((p) => p.id === 'gorras') ?? products[1] ?? products[0];
              const defaultRight = products.find((p) => p.id === 'dtf') ?? products[2] ?? products[0];

              const slots: Array<{
                key: keyof HeroImagesConfig;
                title: string;
                subtitle: string;
                accent: string;
                fallback: string;
                override: string | null;
              }> = [
                {
                  key: 'main',
                  title: 'Imagen principal (centro)',
                  subtitle: 'Tarjeta grande sobre el círculo cian.',
                  accent: '#00A8C8',
                  fallback: defaultMain?.image ?? '',
                  override: heroImages.main,
                },
                {
                  key: 'left',
                  title: 'Imagen izquierda',
                  subtitle: 'Tarjeta delantera izquierda (círculo magenta).',
                  accent: '#EE3B88',
                  fallback: defaultLeft?.image ?? '',
                  override: heroImages.left,
                },
                {
                  key: 'right',
                  title: 'Imagen derecha',
                  subtitle: 'Tarjeta delantera derecha (círculo amarillo).',
                  accent: '#FFD13B',
                  fallback: defaultRight?.image ?? '',
                  override: heroImages.right,
                },
              ];

              const hasAnyOverride = Boolean(heroImages.main || heroImages.left || heroImages.right);

              return (
                <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-[#1A2232] pb-4">
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-white">
                        Imágenes de portada
                      </h3>
                      <p className="text-xs text-[#94A3B8]">
                        Cambia las 3 fotos grandes que aparecen apenas abren la tienda.
                      </p>
                    </div>

                    {hasAnyOverride && (
                      <button
                        type="button"
                        onClick={() => onUpdateHeroImages({ main: null, left: null, right: null })}
                        className="inline-flex min-h-[44px] sm:min-h-[38px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 text-xs font-semibold text-[#E2E8F0] hover:bg-[#1E283B] cursor-pointer shrink-0"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Restaurar todas</span>
                      </button>
                    )}
                  </div>

                  {heroError && (
                    <p
                      role="alert"
                      className="mt-4 rounded-xl bg-red-500/12 px-4 py-2.5 text-xs font-medium text-red-300"
                    >
                      {heroError}
                    </p>
                  )}

                  <div className="mt-5 grid gap-5 lg:grid-cols-12">
                    {/* 3 Slot Editors */}
                    <div className="lg:col-span-7 space-y-3.5">
                      {slots.map((slot) => {
                        const currentSrc = slot.override || slot.fallback;
                        const isBusy = uploadingHeroSlot === slot.key;

                        return (
                          <div
                            key={slot.key}
                            className="flex flex-col sm:flex-row gap-3.5 rounded-xl bg-[#131A28] p-3.5 sm:p-4"
                          >
                            <div
                              className="relative h-32 w-full sm:h-28 sm:w-36 shrink-0 overflow-hidden rounded-xl border-2"
                              style={{ borderColor: slot.accent, backgroundColor: slot.accent }}
                            >
                              {currentSrc && (
                                <img
                                  src={currentSrc}
                                  alt={slot.title}
                                  className="h-full w-full object-cover"
                                />
                              )}
                              {slot.override && (
                                <span className="absolute top-2 left-2 rounded-full bg-[#98FF00] px-2 py-0.5 text-[10px] font-bold text-[#070A11]">
                                  Personalizada
                                </span>
                              )}
                            </div>

                            <div className="flex flex-1 flex-col justify-between gap-3 min-w-0">
                              <div>
                                <h4 className="text-sm font-semibold text-white">{slot.title}</h4>
                                <p className="text-xs text-[#94A3B8]">{slot.subtitle}</p>
                              </div>

                              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2">
                                <label className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center gap-2 rounded-xl bg-[#98FF00] px-4 text-sm sm:text-xs font-bold text-[#070A11] hover:bg-[#A8FF29] cursor-pointer whitespace-nowrap">
                                  <Upload className="h-4 w-4 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                                  <span>{isBusy ? 'Subiendo...' : 'Subir foto'}</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => handleHeroFileUpload(slot.key, e)}
                                    className="sr-only"
                                  />
                                </label>

                                <select
                                  aria-label={`Usar foto de un producto para ${slot.title}`}
                                  value=""
                                  onChange={(e) => {
                                    const selected = products.find((p) => p.id === e.target.value);
                                    if (selected) {
                                      onUpdateHeroImages({
                                        ...heroImages,
                                        [slot.key]: selected.image,
                                      });
                                    }
                                  }}
                                  className="min-h-[44px] sm:min-h-[38px] w-full sm:w-auto sm:max-w-[200px] rounded-xl border border-[#263146] bg-[#0F141F] px-3 text-base sm:text-xs font-medium text-[#E2E8F0] focus:border-[#98FF00] focus:outline-none"
                                >
                                  <option value="">Usar foto de producto...</option>
                                  {products.map((prod) => (
                                    <option key={prod.id} value={prod.id}>
                                      {prod.title}
                                    </option>
                                  ))}
                                </select>

                                {slot.override && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onUpdateHeroImages({ ...heroImages, [slot.key]: null })
                                    }
                                    className="inline-flex min-h-[44px] sm:min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-[#263146] bg-[#0F141F] px-3 text-xs font-medium text-[#CBD5E1] hover:text-white cursor-pointer"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Original</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Live Mini Preview of the Opening Banner */}
                    <div className="lg:col-span-5 flex flex-col justify-between rounded-xl bg-[#131A28] p-4">
                      <div>
                        <p className="text-xs font-semibold text-white">
                          Vista previa de inicio
                        </p>
                        <p className="mt-0.5 text-xs text-[#94A3B8]">
                          Así se ven las 3 tarjetas al abrir la página.
                        </p>
                      </div>

                      <div className="relative mx-auto mt-4 w-full max-w-[340px] aspect-[540/430] rounded-2xl bg-white p-3 overflow-hidden shadow-inner">
                        <div
                          aria-hidden="true"
                          className="absolute left-[10%] top-[4%] h-[62%] w-[52%] rounded-full bg-[#00A8C8]"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute right-[1%] top-[24%] h-[44%] w-[36%] rounded-full bg-[#EE3B88]"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute right-[11%] bottom-[4%] h-[34%] w-[28%] rounded-full bg-[#FFD13B]"
                        />

                        <div className="absolute left-[22%] top-[7%] z-10 w-[56%] aspect-[4/3] overflow-hidden rounded-2xl border-2 border-white bg-[#00A8C8] shadow-lg">
                          {(heroImages.main || defaultMain?.image) && (
                            <img
                              src={heroImages.main || defaultMain?.image}
                              alt="Vista previa principal"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>

                        <div className="absolute left-[2%] bottom-[8%] z-20 w-[44%] aspect-[4/3] overflow-hidden rounded-xl border-2 border-white bg-[#EE3B88] shadow-lg -rotate-3">
                          {(heroImages.left || defaultLeft?.image) && (
                            <img
                              src={heroImages.left || defaultLeft?.image}
                              alt="Vista previa izquierda"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>

                        <div className="absolute right-[4%] bottom-[6%] z-20 w-[40%] aspect-[4/3] overflow-hidden rounded-xl border-2 border-white bg-[#FFD13B] shadow-lg rotate-3">
                          {(heroImages.right || defaultRight?.image) && (
                            <img
                              src={heroImages.right || defaultRight?.image}
                              alt="Vista previa derecha"
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                      </div>

                      <p className="mt-3 text-[11px] text-[#64748B] text-center">
                        Los cambios se guardan automáticamente y ya están visibles al salir.
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* TAB: LOGO DE LA WEB */}
            {activeTab === 'logo' && (() => {
              const currentHeight = settings.logoHeight ?? 40;
              return (
                <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-white">
                        Logo de la web
                      </h3>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#94A3B8]">
                        Se actualiza al instante en el encabezado, pie de página y favicon. Recomendado: PNG con fondo transparente.
                      </p>
                    </div>

                    {settings.logoUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          setLogoError(null);
                          setLogoUrlDraft('');
                          onUpdateSettings({ ...settings, logoUrl: null, logoHeight: 40 });
                          setLogoSaved(true);
                          window.setTimeout(() => setLogoSaved(false), 2200);
                        }}
                        className="inline-flex min-h-[44px] sm:min-h-[38px] w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 text-xs font-semibold text-[#CBD5E1] hover:border-[#98FF00]/50 hover:text-white cursor-pointer shrink-0"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Restaurar original</span>
                      </button>
                    )}
                  </div>

                  {/* Triple live preview */}
                  <div className="mt-5 grid gap-3 sm:gap-4 md:grid-cols-3">
                    <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl bg-white px-5 py-6">
                      <IluminaLogo
                        logoUrl={settings.logoUrl}
                        logoHeight={currentHeight}
                        alt={settings.storeName}
                        inverted={false}
                      />
                      <span className="text-[11px] font-medium text-[#64748B]">
                        Encabezado claro
                      </span>
                    </div>

                    <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-[#1E2636] bg-[#0B0D12] px-5 py-6">
                      <IluminaLogo
                        logoUrl={settings.logoUrl}
                        logoHeight={currentHeight}
                        alt={settings.storeName}
                        inverted
                      />
                      <span className="text-[11px] font-medium text-[#94A3B8]">
                        Encabezado oscuro / Pie
                      </span>
                    </div>

                    <div className="flex flex-col items-center justify-center gap-3 rounded-xl bg-[#131A28] px-5 py-6">
                      <div className="inline-flex max-w-full items-center gap-2 rounded-t-lg border border-[#263146] bg-[#0B0D12] px-3.5 py-2 shadow-sm">
                        {sanitizeLogoUrl(settings.logoUrl) ? (
                          <img
                            src={sanitizeLogoUrl(settings.logoUrl) ?? ''}
                            alt=""
                            className="h-4 w-4 rounded-xs object-contain shrink-0"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="h-3.5 w-3.5 rounded-full bg-[#00A8C8] shrink-0"
                          />
                        )}
                        <span className="truncate text-[11px] font-semibold text-white/90">
                          {settings.storeName}
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-[#94A3B8]">
                        Pestaña del navegador
                      </span>
                    </div>
                  </div>

                  {/* Upload + drag-and-drop zone */}
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={async (e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (!file) return;
                      if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
                        setLogoError('Usa una imagen PNG, JPG o WebP.');
                        return;
                      }
                      setLogoError(null);
                      try {
                        const compressed = await compressLogoFile(file);
                        const safe = sanitizeLogoUrl(compressed);
                        if (!safe) {
                          setLogoError('No se pudo procesar ese formato de imagen.');
                          return;
                        }
                        setLogoUrlDraft('');
                        onUpdateSettings({ ...settings, logoUrl: safe });
                        setLogoSaved(true);
                        window.setTimeout(() => setLogoSaved(false), 2400);
                      } catch (err) {
                        setLogoError(
                          err instanceof Error ? err.message : 'No se pudo cargar el logo.'
                        );
                      }
                    }}
                    className="mt-5 flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-[#334155] bg-[#131A28] px-4 py-6 text-center"
                  >
                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleLogoFileChange}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="inline-flex min-h-[46px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl bg-[#98FF00] px-6 text-sm sm:text-xs font-bold text-[#070A11] hover:bg-[#A8FF29] cursor-pointer"
                    >
                      <Upload className="h-4 w-4" aria-hidden="true" />
                      <span>Subir logo</span>
                    </button>
                    <p className="text-[11px] text-[#94A3B8]">
                      PNG, JPG o WebP · o arrastra tu archivo aquí
                    </p>
                  </div>

                  {/* URL input */}
                  <div className="mt-4 grid gap-2.5 sm:grid-cols-12 items-end">
                    <div className="sm:col-span-9">
                      <label
                        htmlFor="set-logo-url"
                        className="block text-xs font-medium text-[#94A3B8]"
                      >
                        O pega un enlace directo (https://...)
                      </label>
                      <input
                        id="set-logo-url"
                        type="url"
                        value={logoUrlDraft}
                        onChange={(e) => {
                          setLogoUrlDraft(e.target.value);
                          setLogoError(null);
                        }}
                        placeholder="https://ejemplo.com/mi-logo.png"
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 text-base sm:text-sm text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <button
                        type="button"
                        onClick={handleApplyLogoUrl}
                        className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#263146] bg-[#151C2B] px-4 text-sm sm:text-xs font-semibold text-white hover:border-[#98FF00] hover:text-[#98FF00] cursor-pointer"
                      >
                        Aplicar enlace
                      </button>
                    </div>
                  </div>

                  {/* Size slider & presets */}
                  <div className="mt-5 rounded-xl bg-[#131A28] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="set-logo-height"
                        className="text-xs font-semibold text-white"
                      >
                        Tamaño en la barra superior
                      </label>
                      <span className="text-xs font-bold tabular-nums text-[#98FF00]">
                        {currentHeight} px
                      </span>
                    </div>

                    <div className="flex min-h-[44px] items-center">
                      <input
                        id="set-logo-height"
                        type="range"
                        min={28}
                        max={60}
                        step={2}
                        value={currentHeight}
                        onChange={(e) =>
                          onUpdateSettings({
                            ...settings,
                            logoHeight: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#98FF00] cursor-pointer"
                      />
                    </div>

                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {[
                        { label: 'Pequeño', value: 32 },
                        { label: 'Mediano', value: 42 },
                        { label: 'Grande', value: 56 },
                      ].map((preset) => {
                        const isActive = Math.abs(currentHeight - preset.value) <= 2;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() =>
                              onUpdateSettings({ ...settings, logoHeight: preset.value })
                            }
                            className={`min-h-[44px] sm:min-h-[38px] rounded-xl border px-2 text-xs font-semibold transition-colors cursor-pointer ${
                              isActive
                                ? 'border-[#98FF00] bg-[#98FF00]/15 text-[#98FF00]'
                                : 'border-[#263146] bg-[#0F141F] text-[#CBD5E1] hover:border-[#98FF00]/40'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {logoError && (
                    <p className="mt-3 text-xs font-medium text-[#FCA5A5]" role="alert">
                      {logoError}
                    </p>
                  )}
                  {logoSaved && !logoError && (
                    <p className="mt-3 text-xs font-semibold text-[#98FF00]" role="status">
                      Logo actualizado en toda la web.
                    </p>
                  )}
                </div>
              );
            })()}

            {/* TAB: AJUSTES */}
            {activeTab === 'ajustes' && (
              <div className="space-y-4 sm:space-y-5">
                <PushSetting />

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-[#1E2636] bg-[#0F141F] px-4 py-4 sm:px-6">
                  <div className="flex items-center gap-3 min-w-0">
                    <ImageIcon className="h-5 w-5 text-[#98FF00] shrink-0" aria-hidden="true" />
                    <p className="text-xs leading-relaxed text-[#CBD5E1]">
                      ¿Quieres cambiar o ajustar el tamaño del logo de la página?
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchTab('logo')}
                    className="inline-flex min-h-[44px] sm:min-h-[38px] w-full sm:w-auto items-center justify-center rounded-xl bg-[#98FF00] px-4 text-sm sm:text-xs font-bold text-[#070A11] hover:bg-[#A8FF29] cursor-pointer shrink-0"
                  >
                    Abrir editor de logo
                  </button>
                </div>

                <div className="grid gap-4 sm:gap-5 lg:grid-cols-12">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onUpdateSettings({
                        ...draftSettings,
                        logoUrl: settings.logoUrl ?? null,
                        logoHeight: settings.logoHeight ?? 40,
                      });
                      setSettingsSaved(true);
                      window.setTimeout(() => setSettingsSaved(false), 2400);
                    }}
                    className="lg:col-span-7 h-fit rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-6 space-y-4"
                  >
                    <h3 className="text-base sm:text-lg font-bold text-white">Ajustes de tienda</h3>

                    <div>
                      <label
                        htmlFor="set-whatsapp"
                        className="block text-xs font-medium text-[#CBD5E1]"
                      >
                        Número de WhatsApp (con código de país, ej: 18095551234)
                      </label>
                      <input
                        id="set-whatsapp"
                        type="text"
                        inputMode="tel"
                        value={draftSettings.whatsappNumber}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({ ...prev, whatsappNumber: e.target.value }))
                        }
                        placeholder="18095551234"
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base tabular-nums text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="set-store"
                        className="block text-xs font-medium text-[#CBD5E1]"
                      >
                        Nombre de la tienda
                      </label>
                      <input
                        id="set-store"
                        type="text"
                        value={draftSettings.storeName}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({ ...prev, storeName: e.target.value }))
                        }
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base text-white focus:border-[#98FF00] focus:outline-none sm:text-sm"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="set-delivery"
                        className="block text-xs font-medium text-[#CBD5E1]"
                      >
                        Nota de entrega
                      </label>
                      <input
                        id="set-delivery"
                        type="text"
                        value={draftSettings.deliveryNote}
                        onChange={(e) =>
                          setDraftSettings((prev) => ({ ...prev, deliveryNote: e.target.value }))
                        }
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2.5 text-base text-white focus:border-[#98FF00] focus:outline-none sm:text-sm"
                      />
                    </div>

                    <button
                      type="submit"
                      className="inline-flex min-h-[46px] sm:min-h-[42px] w-full sm:w-auto items-center justify-center rounded-xl bg-[#98FF00] px-6 text-sm font-bold text-[#070A11] hover:bg-[#A8FF29] cursor-pointer"
                    >
                      {settingsSaved ? 'Ajustes guardados' : 'Guardar ajustes'}
                    </button>
                  </form>

                  <div className="lg:col-span-5 space-y-4 sm:space-y-5 h-fit">
                    <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-6 space-y-4">
                      <div className="flex items-center gap-2.5">
                        <Lock className="h-4 w-4 text-[#98FF00]" aria-hidden="true" />
                        <h3 className="text-base font-bold text-white">
                          Contraseña de acceso
                        </h3>
                      </div>

                      {adminAuthMode === 'env' ? (
                        <p className="text-xs leading-relaxed text-[#94A3B8]">
                          El panel está protegido con la variable de servidor{' '}
                          <strong className="text-white">ADMIN_PASSWORD</strong>. Para cambiarla,
                          actualiza ese secreto en la configuración de tu proyecto.
                        </p>
                      ) : (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            setPwError(null);
                            setPwSuccess(null);
                            if (!adminToken) {
                              setPwError('Vuelve a iniciar sesión para cambiar la contraseña.');
                              return;
                            }
                            if (newPassword.length < 6) {
                              setPwError('La nueva contraseña debe tener al menos 6 caracteres.');
                              return;
                            }
                            if (newPassword !== confirmNewPassword) {
                              setPwError('Las contraseñas nuevas no coinciden.');
                              return;
                            }
                            setPwSaving(true);
                            try {
                              const { data: userData } = await supabase.auth.getUser();
                              const email = userData.user?.email;
                              const check = email
                                ? await supabase.auth.signInWithPassword({ email, password: currentPassword })
                                : null;
                              if (!check || check.error) {
                                setPwError('La contraseña actual no coincide.');
                                return;
                              }
                              const { error } = await supabase.auth.updateUser({ password: newPassword });
                              if (error) {
                                setPwError('No se pudo actualizar la contraseña.');
                                return;
                              }
                              onPasswordChanged?.(check.data.session.access_token);
                              setCurrentPassword('');
                              setNewPassword('');
                              setConfirmNewPassword('');
                              setPwSuccess('Contraseña actualizada correctamente.');
                            } catch {
                              setPwError('Error de conexión.');
                            } finally {
                              setPwSaving(false);
                            }
                          }}
                          className="space-y-3"
                        >
                          <div>
                            <label
                              htmlFor="pw-current"
                              className="block text-xs font-medium text-[#CBD5E1]"
                            >
                              Contraseña actual
                            </label>
                            <input
                              id="pw-current"
                              type="password"
                              autoComplete="current-password"
                              value={currentPassword}
                              onChange={(e) => setCurrentPassword(e.target.value)}
                              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2 text-base text-white focus:border-[#98FF00] focus:outline-none sm:text-sm"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="pw-new"
                              className="block text-xs font-medium text-[#CBD5E1]"
                            >
                              Nueva contraseña
                            </label>
                            <input
                              id="pw-new"
                              type="password"
                              autoComplete="new-password"
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              placeholder="Mínimo 6 caracteres"
                              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2 text-base text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none sm:text-sm"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="pw-confirm"
                              className="block text-xs font-medium text-[#CBD5E1]"
                            >
                              Confirmar nueva contraseña
                            </label>
                            <input
                              id="pw-confirm"
                              type="password"
                              autoComplete="new-password"
                              value={confirmNewPassword}
                              onChange={(e) => setConfirmNewPassword(e.target.value)}
                              className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#263146] bg-[#151C2B] px-3.5 py-2 text-base text-white focus:border-[#98FF00] focus:outline-none sm:text-sm"
                            />
                          </div>
                          {pwError && (
                            <p role="alert" className="text-xs font-medium text-red-300">
                              {pwError}
                            </p>
                          )}
                          {pwSuccess && (
                            <p role="status" className="text-xs font-medium text-[#98FF00]">
                              {pwSuccess}
                            </p>
                          )}
                          <button
                            type="submit"
                            disabled={pwSaving}
                            className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-[#263146] bg-[#151C2B] px-4 text-sm sm:text-xs font-semibold text-white hover:bg-[#1E283B] disabled:opacity-60 cursor-pointer"
                          >
                            {pwSaving ? 'Actualizando...' : 'Cambiar contraseña'}
                          </button>
                        </form>
                      )}

                      <p className="text-[11px] text-[#64748B]">
                        Al pulsar “Salir”, el panel se vuelve a bloquear automáticamente.
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-6 space-y-3.5">
                      <h3 className="text-base font-bold text-white">Respaldo local</h3>
                      <p className="text-xs leading-relaxed text-[#94A3B8]">
                        El catálogo, los ajustes y los pedidos se guardan en Supabase. Puedes descargar un
                        respaldo JSON de tu catálogo en cualquier momento.
                      </p>
                      <button
                        type="button"
                        onClick={handleExportCatalog}
                        className="inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-[#263146] bg-[#151C2B] px-4 text-sm sm:text-xs font-semibold text-white hover:bg-[#1E283B] cursor-pointer"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        <span>Descargar catálogo JSON</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
            </main>

            {/* Mobile Fixed Bottom Navigation */}
            <nav
              aria-label="Navegación principal móvil"
              className="fixed inset-x-0 bottom-0 z-40 border-t border-[#1C2434] bg-[#0B0F18]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
            >
              <div className="grid grid-cols-5">
                {[
                  {
                    id: 'pedidos' as AdminTab,
                    label: 'Pedidos',
                    icon: ClipboardList,
                    badge: activeOrders.length,
                  },
                  {
                    id: 'productos' as AdminTab,
                    label: 'Productos',
                    icon: Package,
                    badge: 0,
                  },
                  {
                    id: 'inventario' as AdminTab,
                    label: 'Stock',
                    icon: Boxes,
                    badge: 0,
                  },
                  {
                    id: 'ofertas' as AdminTab,
                    label: 'Ofertas',
                    icon: Percent,
                    badge: 0,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => switchTab(item.id)}
                      className={`relative flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 transition-colors cursor-pointer ${
                        active ? 'text-[#98FF00]' : 'text-[#94A3B8]'
                      }`}
                    >
                      <span className="relative inline-flex">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                        {item.badge > 0 && (
                          <span className="absolute -right-2.5 -top-1.5 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#98FF00] px-1 text-[10px] font-bold leading-none tabular-nums text-[#070A11]">
                            {item.badge > 99 ? '99+' : item.badge}
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] font-medium leading-none">{item.label}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => setMoreMenuOpen(true)}
                  aria-expanded={moreMenuOpen}
                  aria-haspopup="menu"
                  className={`flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 transition-colors cursor-pointer ${
                    isMoreActive || moreMenuOpen ? 'text-[#98FF00]' : 'text-[#94A3B8]'
                  }`}
                >
                  <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                  <span className="text-[11px] font-medium leading-none">Más</span>
                </button>
              </div>
            </nav>

            {/* Mobile "Más" Bottom Sheet */}
            <AnimatePresence>
              {moreMenuOpen && (
                <motion.div
                  key="admin-more-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  onClick={() => setMoreMenuOpen(false)}
                  className="fixed inset-0 z-50 flex items-end justify-center bg-[#04060B]/75 backdrop-blur-xs md:hidden"
                >
                  <motion.div
                    initial={{ y: 36, opacity: 0.8 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 36, opacity: 0 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    onClick={(e) => e.stopPropagation()}
                    role="menu"
                    aria-label="Más secciones del panel"
                    className="w-full max-w-lg rounded-t-3xl border-t border-[#1E2636] bg-[#0F141F] pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl"
                  >
                    <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
                      <span className="h-1 w-10 rounded-full bg-[#334155]" />
                    </div>
                    <div className="flex items-center justify-between px-5 py-2.5 border-b border-[#1C2434]">
                      <h3 className="text-sm font-bold text-white">Más opciones</h3>
                      <button
                        type="button"
                        onClick={() => setMoreMenuOpen(false)}
                        aria-label="Cerrar menú"
                        className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-[#94A3B8] hover:text-white cursor-pointer"
                      >
                        <X className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="divide-y divide-[#1A2232] px-2 py-1">
                      {[
                        {
                          id: 'estadisticas' as AdminTab,
                          label: 'Estadísticas y visitas',
                          hint: `Hoy: ${visitsToday} · 7 días: ${visitsLast7}`,
                          icon: BarChart3,
                        },
                        {
                          id: 'vendidos' as AdminTab,
                          label: 'Vendidos',
                          hint: `${soldOrders.length} completados · RD$${totalRevenue.toLocaleString('es-DO')}`,
                          icon: CheckCircle2,
                        },
                        {
                          id: 'portada' as AdminTab,
                          label: 'Portada',
                          hint: 'Las 3 fotos principales del inicio',
                          icon: LayoutTemplate,
                        },
                        {
                          id: 'logo' as AdminTab,
                          label: 'Logo',
                          hint: 'Imagen, enlace y tamaño',
                          icon: ImageIcon,
                        },
                        {
                          id: 'ajustes' as AdminTab,
                          label: 'Ajustes',
                          hint: 'WhatsApp, tienda, contraseña y respaldo',
                          icon: Settings,
                        },
                      ].map((row) => {
                        const Icon = row.icon;
                        const active = activeTab === row.id;
                        return (
                          <button
                            key={row.id}
                            type="button"
                            role="menuitem"
                            onClick={() => switchTab(row.id)}
                            className="flex min-h-[58px] w-full items-center gap-3.5 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[#151C2B] cursor-pointer"
                          >
                            <span
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                active
                                  ? 'bg-[#98FF00]/15 text-[#98FF00]'
                                  : 'bg-[#151C2B] text-[#CBD5E1]'
                              }`}
                            >
                              <Icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span
                                className={`block text-sm font-semibold ${
                                  active ? 'text-[#98FF00]' : 'text-white'
                                }`}
                              >
                                {row.label}
                              </span>
                              <span className="block truncate text-xs text-[#94A3B8] tabular-nums">
                                {row.hint}
                              </span>
                            </span>
                            <ChevronRight className="h-4 w-4 shrink-0 text-[#64748B]" aria-hidden="true" />
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
