import { supabase } from '../lib/supabase';
import { OrderDesigns } from './OrderDesigns';
import { PushSetting } from './PushSetting';
import { AdminMobileNav } from './AdminMobileNav';
import { MinPriceField, PromoSettings } from './PromoControls';
import { StickerAdmin } from './StickerAdmin';
import { withDesignFiles } from '../lib/designs';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Download,
  FileDown,
  Image as ImageIcon,
  Lock,
  LogOut,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Star,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import type {
  DailyVisitsMap,
  HeroImagesConfig,
  OrderStatus,
  ProductItem,
  StoreOrder,
  StoreSettings,
  SublimationGroup,
} from '../types';
import {
  downloadDataUrlAsFile,
  exportOrderDesignerPdf,
  matchCatalogProduct,
  resolveOrderProductsForLegacy,
} from '../utils/designerPdf';
import { compressLogoFile, sanitizeLogoUrl } from '../utils/imageCompress';
import { uploadPhoto } from '../lib/photos';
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
  adminToken?: string | null;
  adminAuthMode?: 'env' | 'claimed' | 'setup' | null;
  onPasswordChanged?: (newToken: string) => void;
  onClose: () => void;
  onLogout: () => void;
  onAddProduct: (product: ProductItem) => void;
  onUpdateProduct: (product: ProductItem) => void;
  onDeleteProduct: (id: string) => void;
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
  adminToken = null,
  adminAuthMode = null,
  onPasswordChanged,
  onClose,
  onLogout,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onResetCatalog,
  onUpdateOrderStatus,
  onAddManualOrder,
  onDeleteOrder,
  onUpdateSettings,
  onUpdateHeroImages,
}: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>(
    () => (window.sessionStorage.getItem('ilumina_admin_tab') as AdminTab | null) ?? 'productos'
  );
  useEffect(() => window.sessionStorage.setItem('ilumina_admin_tab', activeTab), [activeTab]);
  const [uploadingHeroSlot, setUploadingHeroSlot] = useState<keyof HeroImagesConfig | null>(null);
  const [heroError, setHeroError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('15');
  const [category, setCategory] = useState<CategoryChoice>('Prendas');
  const [badge, setBadge] = useState('');
  const [featured, setFeatured] = useState(true);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  useFocusTrap(open, containerRef, onClose);

  useEffect(() => {
    if (open) {
      setDraftSettings(settings);
      setLogoUrlDraft(settings.logoUrl ?? '');
      setLogoError(null);
      setLogoSaved(false);
      setSettingsSaved(false);
      setPendingDeleteId(null);
      setConfirmReset(false);
      setFormError(null);
    }
  }, [open, settings]);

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
    setCategory('Prendas');
    setBadge('');
    setFeatured(true);
    setImageDataUrl(null);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleEdit = (product: ProductItem) => {
    setEditingId(product.id);
    setTitle(product.title);
    setDescription(product.description);
    setPrice(String(product.priceFrom));
    setStock(String(product.stock ?? 0));
    setCategory(getCategoryFromProduct(product));
    setBadge(product.badge);
    setFeatured(Boolean(product.featured));
    setImageDataUrl(product.image);
    setFormError(null);
    setPendingDeleteId(null);
    setActiveTab('productos');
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
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'No se pudo procesar la imagen. Prueba con otra.');
    } finally {
      setUploadingImage(false);
    }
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

    const payload: ProductItem = {
      id: editingId ?? `custom-${Date.now()}`,
      badge: cleanBadge.toUpperCase(),
      title: cleanTitle,
      description: description.trim() || 'Producto personalizado de Ilumina Estudio.',
      priceFrom: Math.round(numericPrice),
      priceLabel: `RD$${Math.round(numericPrice).toLocaleString('es-DO')}`,
      offerPrice: existing?.offerPrice ?? null,
      precioMinimo: existing?.precioMinimo ?? null,
      stock: numericStock,
      colorHex,
      image: imageDataUrl,
      imageAlt: cleanTitle,
      optionLabel: category === 'DTF' ? 'Formato' : isSublimation ? 'Talla / Modelo' : 'Tipo',
      options:
        existing?.options ??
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
    };

    if (editingId) {
      onUpdateProduct(payload);
    } else {
      onAddProduct(payload);
    }

    resetForm();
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

  const tabs: { id: AdminTab; label: string }[] = [
    { id: 'productos', label: 'PRODUCTOS' },
    { id: 'portada', label: 'PORTADA' },
    { id: 'logo', label: 'LOGO' },
    { id: 'inventario', label: 'INVENTARIO' },
    { id: 'ofertas', label: `OFERTAS (${offersCount})` },
    { id: 'pedidos', label: `PEDIDOS (${activeOrders.length})` },
    { id: 'vendidos', label: `VENDIDOS (${soldOrders.length})` },
    { id: 'estadisticas', label: 'ESTADÍSTICAS' },
    { id: 'ajustes', label: 'AJUSTES' },
  ];

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="admin-console-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 overflow-y-auto pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] bg-[#070A11] text-[#E2E8F0]"
        >
          <div
            ref={containerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Panel de administrador de Ilumina Estudio"
            className="admin-panel mx-auto max-w-[1280px] 2xl:max-w-[1720px] px-3 pt-3 pb-32 sm:py-6 sm:px-6 lg:px-8 space-y-3 sm:space-y-5 focus:outline-none"
          >
            {/* Navigation Pill Bar Card */}
            <nav
              aria-label="Secciones del panel de administrador"
              className="sticky top-2 z-20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 rounded-2xl border border-[#1E2636] bg-[#0F141F] p-3"
            >
              <div className="hidden sm:flex min-w-0 sm:flex-1 items-center gap-2 sm:flex-wrap">
                {tabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={(event) => {
                        setActiveTab(tab.id);
                        event.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest' });
                      }}
                      aria-current={active ? 'page' : undefined}
                      className={`h-10 rounded-xl px-4 text-xs font-extrabold tracking-[0.04em] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#98FF00] text-[#070A11]'
                          : 'bg-[#182030] text-[#E2E8F0] hover:bg-[#232E44]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#2A354A] bg-[#182030] px-4 text-xs font-bold text-white transition-[background-color,transform] duration-100 ease-out hover:bg-[#232E44] active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Actualizar</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#2A354A] bg-[#182030] px-4 text-xs font-bold text-white transition-colors hover:bg-[#232E44] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Ver tienda</span>
              </button>

              <button
                type="button"
                onClick={onLogout}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#4A2027] bg-[#2C171B] px-4 text-xs font-bold text-[#F87171] transition-colors hover:bg-[#3B1E24] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">Cerrar sesión</span>
              </button>
              </div>
            </nav>

            <AdminMobileNav
              tabs={tabs}
              active={activeTab}
              onSelect={(id) => {
                setActiveTab(id);
                containerRef.current?.parentElement?.scrollTo({ top: 0 });
              }}
            />

            {/* Top Card: VISITAS DIARIAS */}
            <section className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-4 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-sm sm:text-base font-extrabold tracking-[0.06em] uppercase text-white">
                    Visitas diarias
                  </h2>
                  {hoveredDay && (
                    <p className="mt-1 text-xs font-medium text-[#98FF00] tabular-nums">
                      {hoveredDay.label}: {hoveredDay.count}{' '}
                      {hoveredDay.count === 1 ? 'visita' : 'visitas'}
                    </p>
                  )}
                </div>

                <div className="flex items-start gap-6 sm:gap-8 text-center">
                  <div>
                    <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums text-[#98FF00] leading-none">
                      {visitsToday}
                    </div>
                    <div className="mt-1 text-[10px] font-semibold tracking-[0.08em] uppercase text-[#94A3B8]">
                      Hoy
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums text-white leading-none">
                      {visitsYesterday}
                    </div>
                    <div className="mt-1 text-[10px] font-semibold tracking-[0.08em] uppercase text-[#94A3B8]">
                      Ayer
                    </div>
                  </div>
                  <div>
                    <div className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums text-white leading-none">
                      {visitsLast7}
                    </div>
                    <div className="mt-1 text-[10px] font-semibold tracking-[0.08em] uppercase text-[#94A3B8]">
                      7 días
                    </div>
                  </div>
                </div>
              </div>

              {/* 14-day Cobalt bar chart */}
              <div
                className={`mt-6 grid h-24 grid-cols-14 items-end gap-1.5 ${activeTab === 'estadisticas' ? '' : 'max-sm:hidden'}`}
                style={{ gridTemplateColumns: 'repeat(14, minmax(0, 1fr))' }}
              >
                {visitSeries.map((day) => {
                  const pct = day.count === 0 ? 4 : Math.max(12, Math.round((day.count / maxVisit) * 100));
                  return (
                    <button
                      key={day.key}
                      type="button"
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
                          day.isToday
                            ? 'bg-[#2563EB] hover:bg-[#3B82F6]'
                            : 'bg-[#1331A8] hover:bg-[#1D4ED8]'
                        }`}
                        style={{ height: `${pct}%` }}
                      />
                    </button>
                  );
                })}
              </div>

              <p className="max-sm:hidden mt-3 text-xs text-[#64748B]">
                Visitantes distintos por día (hora de RD). No cuenta tus entradas como administrador.
              </p>
            </section>

            {/* TAB: PRODUCTOS */}
            {activeTab === 'productos' && (
              <div className="grid gap-5 lg:grid-cols-12">
                <form
                  onSubmit={handleSubmitProduct}
                  className="lg:col-span-5 h-fit rounded-2xl border border-[#1E2636] bg-[#0F141F] p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-white">
                      {editingId ? 'Editar producto' : 'Subir producto'}
                    </h3>
                    {editingId && (
                      <button
                        type="button"
                        onClick={resetForm}
                        className="text-xs font-semibold text-[#98FF00] hover:underline cursor-pointer"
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
                    <div className="flex items-center gap-4">
                      <div
                        className="flex h-24 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#2A354A]"
                        style={{ backgroundColor: imageDataUrl ? CATEGORY_COLORS[category] : '#182030' }}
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

                      <div className="space-y-1.5">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={uploadingImage}
                          className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#2A354A] bg-[#182030] px-4 text-xs font-semibold text-white hover:bg-[#232E44] disabled:opacity-50 cursor-pointer"
                        >
                          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {uploadingImage
                              ? 'Optimizando...'
                              : imageDataUrl
                                ? 'Cambiar foto'
                                : 'Subir imagen'}
                          </span>
                        </button>
                        <p className="text-[11px] text-[#64748B]">PNG, JPG o WEBP.</p>
                      </div>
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
                      className="mt-1.5 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3.5 py-2.5 text-sm text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="admin-price" className="block text-xs font-semibold text-[#CBD5E1]">
                        Precio (RD$)
                      </label>
                      <input
                        id="admin-price"
                        type="number"
                        min="1"
                        step="1"
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        placeholder="350"
                        className="mt-1.5 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3.5 py-2.5 text-sm tabular-nums text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-stock" className="block text-xs font-semibold text-[#CBD5E1]">
                        Stock inicial
                      </label>
                      <input
                        id="admin-stock"
                        type="number"
                        min="0"
                        step="1"
                        value={stock}
                        onChange={(e) => setStock(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3.5 py-2.5 text-sm tabular-nums text-white focus:border-[#98FF00] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="admin-category" className="block text-xs font-semibold text-[#CBD5E1]">
                        Categoría
                      </label>
                      <select
                        id="admin-category"
                        value={category}
                        onChange={(e) => setCategory(e.target.value as CategoryChoice)}
                        className="mt-1.5 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3 py-2.5 text-sm text-white focus:border-[#98FF00] focus:outline-none"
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
                        className="mt-1.5 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3.5 py-2.5 text-sm text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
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
                      className="mt-1.5 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3.5 py-2.5 text-sm text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                    />
                  </div>

                  <label className="flex items-center gap-2.5 text-sm text-[#CBD5E1] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={featured}
                      onChange={(e) => setFeatured(e.target.checked)}
                      className="h-4 w-4 accent-[#98FF00]"
                    />
                    <span>Mostrar en Productos destacados</span>
                  </label>

                  {formError && (
                    <p role="alert" className="text-xs font-medium text-[#F87171]">
                      {formError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#98FF00] px-5 text-sm font-extrabold text-[#070A11] transition-colors hover:bg-[#A8FF29] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>{editingId ? 'Guardar cambios' : 'Subir producto'}</span>
                  </button>
                </form>

                {/* Product list */}
                <div className="lg:col-span-7 rounded-2xl border border-[#1E2636] bg-[#0F141F] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-display text-base font-bold text-white">
                      Catálogo ({products.length})
                    </h3>
                    <div className="flex items-center gap-2">
                      <input
                        type="search"
                        value={filterText}
                        onChange={(e) => setFilterText(e.target.value)}
                        placeholder="Buscar..."
                        className="h-9 w-40 rounded-xl border border-[#2A354A] bg-[#182030] px-3 text-xs text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                      />
                      {confirmReset ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onResetCatalog();
                              resetForm();
                              setConfirmReset(false);
                            }}
                            className="h-9 rounded-xl bg-[#98FF00] px-3 text-xs font-extrabold text-[#070A11] cursor-pointer"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmReset(false)}
                            className="h-9 rounded-xl bg-[#182030] px-2.5 text-xs text-[#CBD5E1] cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmReset(true)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#2A354A] bg-[#182030] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-[#232E44] cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Restablecer</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
                    {filteredProducts.map((product) => (
                      <div
                        key={product.id}
                        className="flex items-center gap-3.5 rounded-xl border border-[#1E2636] bg-[#141B29] p-3"
                      >
                        <div
                          className="h-14 w-16 shrink-0 overflow-hidden rounded-lg border border-white/10"
                          style={{ backgroundColor: product.colorHex }}
                        >
                          <img
                            src={product.image}
                            alt={product.title}
                            className="h-full w-full object-cover"
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-bold text-white">
                              {product.title}
                            </span>
                            <span className="text-xs font-extrabold tabular-nums text-[#98FF00]">
                              {product.priceLabel}
                            </span>
                          </div>
                          <p className="text-xs text-[#94A3B8] truncate">
                            {product.sublimationGroup
                              ? `Sublimación · ${product.sublimationGroup}`
                              : product.badge}
                            {' · '}Stock: {product.stock ?? 0}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateProduct({ ...product, featured: !product.featured })
                            }
                            aria-label="Destacar producto"
                            className={`inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                              product.featured
                                ? 'border-[#98FF00]/50 bg-[#98FF00]/15 text-[#98FF00]'
                                : 'border-[#2A354A] bg-[#182030] text-[#64748B] hover:text-white'
                            }`}
                          >
                            <Star
                              className="h-4 w-4"
                              fill={product.featured ? 'currentColor' : 'none'}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleEdit(product)}
                            aria-label={`Editar ${product.title}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#2A354A] bg-[#182030] text-[#CBD5E1] hover:bg-[#232E44] cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>

                          {pendingDeleteId === product.id ? (
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteProduct(product.id);
                                if (editingId === product.id) resetForm();
                                setPendingDeleteId(null);
                              }}
                              className="h-9 rounded-lg bg-[#EF4444] px-2.5 text-xs font-bold text-white cursor-pointer"
                            >
                              Borrar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(product.id)}
                              aria-label={`Eliminar ${product.title}`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#4A2027] bg-[#2C171B] text-[#F87171] hover:bg-[#3B1E24] cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB: INVENTARIO */}
            {activeTab === 'inventario' && (
              <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">Inventario</h3>
                    <p className="text-xs text-[#94A3B8]">
                      Total disponible en almacén:{' '}
                      <span className="font-bold text-[#98FF00] tabular-nums">{totalStock}</span>{' '}
                      unidades
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm max-sm:block">
                    <thead className="max-sm:hidden border-b border-[#1E2636] text-[11px] uppercase tracking-[0.06em] text-[#94A3B8]">
                      <tr>
                        <th className="py-3 pr-4">Producto</th>
                        <th className="py-3 pr-4">Precio</th>
                        <th className="py-3 pr-4">Estado</th>
                        <th className="py-3 text-right">Stock</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1E2636] max-sm:block">
                      {products.map((product) => {
                        const qty = product.stock ?? 0;
                        const statusText =
                          qty === 0 ? 'Agotado' : qty <= 5 ? 'Stock bajo' : 'Disponible';
                        const statusClass =
                          qty === 0
                            ? 'text-[#F87171]'
                            : qty <= 5
                              ? 'text-[#FBBF24]'
                              : 'text-[#98FF00]';
                        return (
                          <tr key={product.id} className="max-sm:flex max-sm:flex-wrap max-sm:items-center max-sm:gap-x-3 max-sm:py-3">
                            <td className="py-3 pr-4 max-sm:w-full max-sm:py-1">
                              <div className="flex items-center gap-3">
                                <img
                                  src={product.image}
                                  alt={product.title}
                                  className="h-10 w-12 rounded-lg object-cover border border-white/10 shrink-0"
                                />
                                <span className="font-semibold text-white">{product.title}</span>
                              </div>
                            </td>
                            <td className="py-3 pr-4 max-sm:p-0 tabular-nums text-[#CBD5E1]">
                              {product.priceLabel}
                            </td>
                            <td className={`py-3 pr-4 max-sm:p-0 text-xs font-bold ${statusClass}`}>
                              {statusText}
                            </td>
                            <td className="py-3 text-right max-sm:ml-auto max-sm:py-0">
                              <div className="inline-flex items-center gap-2 rounded-xl border border-[#2A354A] bg-[#182030] p-1">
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
            )}

            {/* TAB: OFERTAS */}
            {activeTab === 'ofertas' && (
              <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-5 sm:p-6">
                <h3 className="font-display text-lg font-bold text-white mb-1">
                  Ofertas y descuentos
                </h3>
                <p className="text-xs text-[#94A3B8] mb-5">
                  Pon el precio mínimo que aceptas en cada producto. Ninguna rebaja bajará de ahí.
                </p>
                <PromoSettings settings={settings} onChange={onUpdateSettings} />
                <StickerAdmin />

                <div className="grid gap-3 md:grid-cols-2">
                  {products.map((product) => {
                    const hasOffer =
                      typeof product.offerPrice === 'number' &&
                      product.offerPrice > 0 &&
                      product.offerPrice < product.priceFrom;
                    return (
                      <div
                        key={product.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E2636] bg-[#141B29] p-3.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={product.image}
                            alt={product.title}
                            className="h-12 w-14 rounded-lg object-cover border border-white/10 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-white">{product.title}</p>
                            <p className="text-xs text-[#94A3B8] tabular-nums">
                              Normal: {product.priceLabel}
                              {hasOffer && (
                                <span className="ml-2 font-bold text-[#98FF00]">
                                  Oferta: RD${product.offerPrice}
                                </span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <MinPriceField product={product} settings={settings} onChange={onUpdateProduct} />
                          <input
                            type="number"
                            min="0"
                            step="10"
                            placeholder="Oferta RD$"
                            value={product.offerPrice ?? ''}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              onUpdateProduct({
                                ...product,
                                offerPrice: val > 0 ? Math.round(val) : null,
                              });
                            }}
                            className="h-9 w-28 rounded-lg border border-[#2A354A] bg-[#182030] px-2.5 text-xs tabular-nums text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                          />
                          {hasOffer && (
                            <button
                              type="button"
                              onClick={() => onUpdateProduct({ ...product, offerPrice: null })}
                              className="inline-flex h-9 items-center gap-1 rounded-lg bg-[#2C171B] px-2.5 text-xs font-semibold text-[#F87171] cursor-pointer"
                            >
                              <Tag className="h-3 w-3" aria-hidden="true" />
                              <span>Quitar</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB: PEDIDOS */}
            {activeTab === 'pedidos' && (
              <div className="grid gap-5 lg:grid-cols-12">
                <form
                  onSubmit={handleCreateManualOrder}
                  className="order-last lg:order-none lg:col-span-4 h-fit rounded-2xl border border-[#1E2636] bg-[#0F141F] p-5 space-y-3.5"
                >
                  <h3 className="font-display text-base font-bold text-white">Registrar pedido</h3>
                  <div>
                    <label className="block text-xs font-semibold text-[#CBD5E1]">Cliente</label>
                    <input
                      type="text"
                      value={orderCustomer}
                      onChange={(e) => setOrderCustomer(e.target.value)}
                      placeholder="Ej: Ana García"
                      className="mt-1 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3 py-2 text-sm text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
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
                      className="mt-1 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3 py-2 text-sm text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#CBD5E1]">
                      Total (RD$)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={orderTotal}
                      onChange={(e) => setOrderTotal(e.target.value)}
                      placeholder="3000"
                      className="mt-1 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3 py-2 text-sm tabular-nums text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="h-10 w-full rounded-xl bg-[#98FF00] text-xs font-extrabold text-[#070A11] hover:bg-[#A8FF29] cursor-pointer"
                  >
                    Agregar pedido
                  </button>
                </form>

                <div className="lg:col-span-8 rounded-2xl border border-[#1E2636] bg-[#0F141F] p-5 space-y-3">
                  <h3 className="font-display text-base font-bold text-white">
                    Pedidos activos ({activeOrders.length})
                  </h3>

                  {activeOrders.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-[#2A354A] p-8 text-center text-sm text-[#94A3B8]">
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
                          className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[#1E2636] bg-[#141B29] p-4"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-white text-sm">
                                {order.customerName}
                              </span>
                              <span className="text-xs font-bold tabular-nums text-[#98FF00]">
                                RD${order.totalEstimate.toLocaleString('es-DO')}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#94A3B8]">{order.itemsSummary}</p>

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
                                className="mt-2.5 rounded-xl border border-[#2A354A] bg-[#0F141F] p-3 text-[11px] text-[#CBD5E1]"
                              >
                                <summary className="cursor-pointer font-bold text-[#98FF00] select-none flex items-center justify-between gap-2">
                                  <span>Ficha para diseñador</span>
                                  <span className="text-[10px] font-medium text-[#94A3B8]">
                                    Ver detalles e imágenes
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
                                          className="rounded-lg border border-[#1E2636] bg-[#141B29] p-2.5 space-y-2.5"
                                        >
                                          <p className="text-xs font-bold text-white">
                                            {di.quantity}× {di.productTitle}{' '}
                                            <span className="font-normal text-[#94A3B8]">
                                              · {di.option}
                                            </span>
                                          </p>

                                          {hasAngles && (
                                            <div className="space-y-1.5">
                                              <p className="text-[10px] font-bold uppercase tracking-wide text-[#94A3B8]">
                                                Vistas 3D desde distintos ángulos
                                              </p>
                                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                                {di.previewAngles!.map((angle, aIdx) => (
                                                  <div
                                                    key={`${order.id}-di-${idx}-a-${aIdx}`}
                                                    className="flex flex-col items-center gap-1 rounded-lg border border-[#2A354A] bg-[#0B0F17] p-1.5"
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
                                                      className="inline-flex items-center gap-1 text-[10px] font-bold text-[#CBD5E1] hover:text-[#98FF00] cursor-pointer"
                                                    >
                                                      <Download
                                                        className="h-3 w-3"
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
                                                <div className="flex flex-col items-center gap-1 rounded-lg border border-[#2A354A] bg-[#0B0F17] p-1.5">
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
                                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-[#CBD5E1] hover:text-[#98FF00] cursor-pointer"
                                                  >
                                                    <Download className="h-3 w-3" aria-hidden="true" />
                                                    <span>Vista 3D</span>
                                                  </button>
                                                </div>
                                              )}

                                              {di.originalImageDataUrl && (
                                                <div className="flex flex-col items-center gap-1 rounded-lg border border-[#2A354A] bg-[#0B0F17] p-1.5">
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
                                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-[#CBD5E1] hover:text-[#98FF00] cursor-pointer"
                                                  >
                                                    <Download className="h-3 w-3" aria-hidden="true" />
                                                    <span>Foto original</span>
                                                  </button>
                                                </div>
                                              )}

                                              {di.printFileDataUrl && (
                                                <div className="flex flex-col items-center gap-1 rounded-lg border border-dashed border-[#D1116B]/60 bg-[#0B0F17] p-1.5">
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
                                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-[#FF7AB8] hover:text-white cursor-pointer"
                                                  >
                                                    <Download className="h-3 w-3" aria-hidden="true" />
                                                    <span>Arte PNG</span>
                                                  </button>
                                                </div>
                                              )}

                                              {productImg && (
                                                <div className="flex flex-col items-center gap-1 rounded-lg border border-[#2A354A] bg-[#0B0F17] p-1.5">
                                                  <img
                                                    src={productImg}
                                                    alt={`Producto ${di.productTitle}`}
                                                    className="h-24 w-24 rounded object-contain bg-white"
                                                  />
                                                  <span className="text-[10px] font-semibold text-[#94A3B8]">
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
                                              className="flex flex-col items-center gap-1 rounded-lg border border-[#2A354A] bg-[#0B0F17] p-1.5"
                                            >
                                              <img
                                                src={prod.image}
                                                alt={prod.title}
                                                className="h-20 w-20 rounded object-contain bg-white"
                                              />
                                              <span className="max-w-20 truncate text-[10px] font-semibold text-[#94A3B8]">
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
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#98FF00] px-3 text-[11px] font-extrabold text-[#070A11] hover:bg-[#A8FF29] disabled:opacity-60 cursor-pointer"
                                  >
                                    <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>
                                      {isExporting
                                        ? 'Generando PDF...'
                                        : 'Descargar ficha en PDF'}
                                    </span>
                                  </button>
                                </div>
                              </details>
                            )}

                            <OrderDesigns designs={order.designs} />
                            <p className="mt-1.5 text-[11px] text-[#64748B]">{order.createdAt}</p>
                          </div>

                          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                            <button
                              type="button"
                              disabled={isExporting}
                              onClick={() => handleDownloadOrderPdf(order)}
                              title="Descargar ficha del diseñador en PDF"
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2A354A] bg-[#182030] px-3 text-xs font-bold text-[#98FF00] hover:bg-[#232E44] disabled:opacity-60 cursor-pointer"
                            >
                              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{isExporting ? 'PDF...' : 'PDF'}</span>
                            </button>
                            <select
                              value={order.status}
                              onChange={(e) =>
                                onUpdateOrderStatus(order.id, e.target.value as OrderStatus)
                              }
                              aria-label="Cambiar estado de pedido"
                              className="h-9 rounded-lg border border-[#2A354A] bg-[#182030] px-2.5 text-xs font-semibold text-white focus:border-[#98FF00] focus:outline-none"
                            >
                              <option value="pendiente">Pendiente</option>
                              <option value="en_proceso">En proceso</option>
                              <option value="completado">Completado (Vendido)</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => onDeleteOrder(order.id)}
                              aria-label="Eliminar pedido"
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#4A2027] bg-[#2C171B] text-[#F87171] cursor-pointer"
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
              <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#1E2636] pb-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      Vendidos ({soldOrders.length})
                    </h3>
                    <p className="text-xs text-[#94A3B8]">
                      Pedidos marcados como completados.
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-2xl font-extrabold tabular-nums text-[#98FF00]">
                      RD${totalRevenue.toLocaleString('es-DO')}
                    </div>
                    <div className="text-[11px] text-[#94A3B8]">Total facturado</div>
                  </div>
                </div>

                {soldOrders.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#2A354A] p-8 text-center text-sm text-[#94A3B8]">
                    Todavía no hay pedidos completados. Cambia un pedido a “Completado (Vendido)”.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {soldOrders.map((order) => {
                      const isExporting = exportingPdfOrderId === order.id;
                      return (
                        <div
                          key={order.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E2636] bg-[#141B29] p-4"
                        >
                          <div>
                            <p className="text-sm font-bold text-white">{order.customerName}</p>
                            <p className="text-xs text-[#94A3B8]">{order.itemsSummary}</p>
                            <p className="text-[11px] text-[#64748B] mt-0.5">{order.createdAt}</p>
                            <OrderDesigns designs={order.designs} />
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span className="font-display text-base font-extrabold tabular-nums text-[#98FF00]">
                              RD${order.totalEstimate.toLocaleString('es-DO')}
                            </span>
                            <button
                              type="button"
                              disabled={isExporting}
                              onClick={() => handleDownloadOrderPdf(order)}
                              title="Descargar ficha del diseñador en PDF"
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#2A354A] bg-[#182030] px-2.5 text-xs font-bold text-[#98FF00] hover:bg-[#232E44] disabled:opacity-60 cursor-pointer"
                            >
                              <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{isExporting ? 'PDF...' : 'PDF'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateOrderStatus(order.id, 'pendiente')}
                              className="h-8 rounded-lg border border-[#2A354A] bg-[#182030] px-2.5 text-xs text-[#CBD5E1] cursor-pointer"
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
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#94A3B8]">
                      Ingresos completados
                    </p>
                    <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-[#98FF00]">
                      RD${totalRevenue.toLocaleString('es-DO')}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#94A3B8]">
                      Pedidos activos
                    </p>
                    <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-white">
                      {activeOrders.length}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#94A3B8]">
                      Productos en oferta
                    </p>
                    <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-white">
                      {offersCount}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-5">
                    <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#94A3B8]">
                      Visitas últimos 7 días
                    </p>
                    <p className="mt-2 font-display text-2xl font-extrabold tabular-nums text-white">
                      {visitsLast7}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-6">
                  <h3 className="font-display text-base font-bold text-white mb-4">
                    Distribución del catálogo por categoría
                  </h3>
                  <div className="space-y-3">
                    {categoryBreakdown.map((row) => (
                      <div key={row.label} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#CBD5E1]">{row.label}</span>
                          <span className="font-bold tabular-nums text-white">{row.count}</span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#182030]">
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
                <div className="space-y-5">
                  <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E2636] pb-4">
                      <div>
                        <h3 className="font-display text-lg font-bold text-white">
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
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#2A354A] bg-[#182030] px-3.5 text-xs font-semibold text-[#E2E8F0] hover:bg-[#232E44] cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Restaurar todas</span>
                        </button>
                      )}
                    </div>

                    {heroError && (
                      <p
                        role="alert"
                        className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-300"
                      >
                        {heroError}
                      </p>
                    )}

                    <div className="mt-5 grid gap-5 lg:grid-cols-12">
                      {/* 3 Slot Editors */}
                      <div className="lg:col-span-7 space-y-4">
                        {slots.map((slot) => {
                          const currentSrc = slot.override || slot.fallback;
                          const isBusy = uploadingHeroSlot === slot.key;

                          return (
                            <div
                              key={slot.key}
                              className="flex flex-col sm:flex-row gap-4 rounded-xl border border-[#1E2636] bg-[#141B29] p-4"
                            >
                              <div
                                className="relative h-28 w-full sm:w-36 shrink-0 overflow-hidden rounded-xl border-2"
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
                                  <span className="absolute top-1.5 left-1.5 rounded-full bg-[#98FF00] px-2 py-0.5 text-[10px] font-extrabold text-[#070A11]">
                                    Personalizada
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-1 flex-col justify-between gap-3 min-w-0">
                                <div>
                                  <h4 className="text-sm font-bold text-white">{slot.title}</h4>
                                  <p className="text-xs text-[#94A3B8]">{slot.subtitle}</p>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <label className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#98FF00] px-3.5 text-xs font-extrabold text-[#070A11] hover:bg-[#A8FF29] cursor-pointer whitespace-nowrap">
                                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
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
                                    className="h-9 rounded-lg border border-[#2A354A] bg-[#182030] px-2.5 text-xs font-medium text-[#E2E8F0] focus:border-[#98FF00] focus:outline-none max-w-[190px]"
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
                                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#2A354A] bg-[#182030] px-2.5 text-xs font-medium text-[#CBD5E1] hover:text-white cursor-pointer"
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
                      <div className="lg:col-span-5 flex flex-col justify-between rounded-xl border border-[#1E2636] bg-[#141B29] p-4">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#94A3B8]">
                            Vista previa de inicio
                          </p>
                          <p className="mt-0.5 text-xs text-[#64748B]">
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
                </div>
              );
            })()}

            {/* TAB: LOGO DE LA WEB */}
            {activeTab === 'logo' && (() => {
              const currentHeight = settings.logoHeight ?? 40;
              return (
                <div className="space-y-5">
                  <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-6">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2.5">
                        <ImageIcon className="h-5 w-5 text-[#98FF00]" aria-hidden="true" />
                        <div>
                          <h3 className="font-display text-xl font-bold text-white">
                            Logo de la web
                          </h3>
                          <p className="text-xs text-[#94A3B8]">
                            Se actualiza al instante en la barra superior, el pie de página y la
                            pestaña del navegador (favicon). Recomendado: PNG con fondo transparente.
                          </p>
                        </div>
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
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#2A354A] bg-[#182030] px-3.5 text-xs font-bold text-[#CBD5E1] hover:border-[#98FF00]/50 hover:text-white cursor-pointer shrink-0 w-fit"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Restaurar original</span>
                        </button>
                      )}
                    </div>

                    {/* Triple live preview: light header, dark header, browser tab favicon */}
                    <div className="mt-5 grid gap-4 md:grid-cols-3">
                      <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-[#2A354A] bg-white px-6 py-6">
                        <IluminaLogo
                          logoUrl={settings.logoUrl}
                          logoHeight={currentHeight}
                          alt={settings.storeName}
                          inverted={false}
                        />
                        <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                          Encabezado claro
                        </span>
                      </div>

                      <div className="flex flex-col items-center justify-center gap-2.5 rounded-xl border border-[#2A354A] bg-[#0B0D12] px-6 py-6">
                        <IluminaLogo
                          logoUrl={settings.logoUrl}
                          logoHeight={currentHeight}
                          alt={settings.storeName}
                          inverted
                        />
                        <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#94A3B8]">
                          Encabezado oscuro / Pie
                        </span>
                      </div>

                      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-[#2A354A] bg-[#141B29] px-5 py-6">
                        <div className="inline-flex max-w-full items-center gap-2 rounded-t-lg border border-[#2A354A] bg-[#0B0D12] px-3.5 py-2 shadow-sm">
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
                        <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#94A3B8]">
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
                      className="mt-5 flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[#334155] bg-[#131927] px-5 py-6 text-center"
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
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#98FF00] px-6 text-xs font-extrabold uppercase tracking-[0.05em] text-[#070A11] hover:bg-[#A8FF29] cursor-pointer"
                      >
                        <Upload className="h-4 w-4" aria-hidden="true" />
                        <span>Subir logo desde tu dispositivo</span>
                      </button>
                      <p className="text-[11px] text-[#94A3B8]">
                        O arrastra tu archivo aquí · PNG, JPG o WebP
                      </p>
                    </div>

                    {/* URL input */}
                    <div className="mt-4 grid gap-3 sm:grid-cols-12 items-end">
                      <div className="sm:col-span-9">
                        <label
                          htmlFor="set-logo-url"
                          className="block text-[11px] font-semibold text-[#94A3B8]"
                        >
                          O pega un enlace directo de tu logo (https://...)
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
                          className="mt-1 h-11 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3.5 text-xs text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <button
                          type="button"
                          onClick={handleApplyLogoUrl}
                          className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-[#2A354A] bg-[#182030] px-4 text-xs font-bold text-white hover:border-[#98FF00] hover:text-[#98FF00] cursor-pointer"
                        >
                          Aplicar enlace
                        </button>
                      </div>
                    </div>

                    {/* Size slider & presets */}
                    <div className="mt-5 rounded-xl border border-[#1E2636] bg-[#131927] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="set-logo-height"
                          className="text-xs font-bold text-white"
                        >
                          Tamaño del logo en la barra superior
                        </label>
                        <span className="text-xs font-extrabold tabular-nums text-[#98FF00]">
                          {currentHeight} px
                        </span>
                      </div>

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
                        className="mt-3 w-full accent-[#98FF00] cursor-pointer"
                      />

                      <div className="mt-3 flex flex-wrap gap-2">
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
                              className={`rounded-lg border px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                                isActive
                                  ? 'border-[#98FF00] bg-[#98FF00]/15 text-[#98FF00]'
                                  : 'border-[#2A354A] bg-[#182030] text-[#CBD5E1] hover:border-[#98FF00]/40'
                              }`}
                            >
                              {preset.label} ({preset.value}px)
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
                </div>
              );
            })()}

            {/* TAB: AJUSTES */}
            {activeTab === 'ajustes' && (
              <div className="space-y-5">
                <PushSetting />

                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl border border-[#1E2636] bg-[#0F141F] px-6 py-4">
                  <div className="flex items-center gap-3">
                    <ImageIcon className="h-4 w-4 text-[#98FF00] shrink-0" aria-hidden="true" />
                    <p className="text-xs text-[#CBD5E1]">
                      ¿Quieres cambiar o ajustar el tamaño del logo de la página?
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('logo')}
                    className="inline-flex h-9 items-center justify-center rounded-xl bg-[#98FF00] px-4 text-xs font-extrabold text-[#070A11] hover:bg-[#A8FF29] cursor-pointer shrink-0 w-fit"
                  >
                    Abrir editor de Logo
                  </button>
                </div>

                <div className="grid gap-5 lg:grid-cols-12">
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
                    className="lg:col-span-7 rounded-2xl border border-[#1E2636] bg-[#0F141F] p-6 space-y-4"
                  >
                  <h3 className="font-display text-lg font-bold text-white">Ajustes de tienda</h3>

                  <div>
                    <label
                      htmlFor="set-whatsapp"
                      className="block text-xs font-semibold text-[#CBD5E1]"
                    >
                      Número de WhatsApp (con código de país, ej: 18095551234)
                    </label>
                    <input
                      id="set-whatsapp"
                      type="text"
                      value={draftSettings.whatsappNumber}
                      onChange={(e) =>
                        setDraftSettings((prev) => ({ ...prev, whatsappNumber: e.target.value }))
                      }
                      placeholder="18095551234"
                      className="mt-1.5 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3.5 py-2.5 text-sm tabular-nums text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="set-store"
                      className="block text-xs font-semibold text-[#CBD5E1]"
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
                      className="mt-1.5 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3.5 py-2.5 text-sm text-white focus:border-[#98FF00] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="set-delivery"
                      className="block text-xs font-semibold text-[#CBD5E1]"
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
                      className="mt-1.5 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3.5 py-2.5 text-sm text-white focus:border-[#98FF00] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="inline-flex h-11 items-center justify-center rounded-xl bg-[#98FF00] px-6 text-sm font-extrabold text-[#070A11] hover:bg-[#A8FF29] cursor-pointer"
                  >
                    {settingsSaved ? 'Ajustes guardados' : 'Guardar ajustes'}
                  </button>
                </form>

                <div className="lg:col-span-5 space-y-5 h-fit">
                  <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-6 space-y-4">
                    <div className="flex items-center gap-2.5">
                      <Lock className="h-4 w-4 text-[#98FF00]" aria-hidden="true" />
                      <h3 className="font-display text-base font-bold text-white">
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
                            className="block text-xs font-semibold text-[#CBD5E1]"
                          >
                            Contraseña actual
                          </label>
                          <input
                            id="pw-current"
                            type="password"
                            autoComplete="current-password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3 py-2 text-sm text-white focus:border-[#98FF00] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="pw-new"
                            className="block text-xs font-semibold text-[#CBD5E1]"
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
                            className="mt-1 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3 py-2 text-sm text-white placeholder:text-[#64748B] focus:border-[#98FF00] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="pw-confirm"
                            className="block text-xs font-semibold text-[#CBD5E1]"
                          >
                            Confirmar nueva contraseña
                          </label>
                          <input
                            id="pw-confirm"
                            type="password"
                            autoComplete="new-password"
                            value={confirmNewPassword}
                            onChange={(e) => setConfirmNewPassword(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-[#2A354A] bg-[#182030] px-3 py-2 text-sm text-white focus:border-[#98FF00] focus:outline-none"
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
                          className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-[#2A354A] bg-[#182030] px-4 text-xs font-bold text-white hover:bg-[#232E44] disabled:opacity-60 cursor-pointer"
                        >
                          {pwSaving ? 'Actualizando...' : 'Cambiar contraseña'}
                        </button>
                      </form>
                    )}

                    <p className="text-[11px] text-[#64748B]">
                      Al pulsar “Salir”, el panel se vuelve a bloquear automáticamente.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#1E2636] bg-[#0F141F] p-6 space-y-4">
                    <h3 className="font-display text-base font-bold text-white">Respaldo local</h3>
                    <p className="text-xs leading-relaxed text-[#94A3B8]">
                      El catálogo, los ajustes y los pedidos se guardan en Supabase. Puedes descargar un
                      respaldo JSON de tu catálogo en cualquier momento.
                    </p>
                    <button
                      type="button"
                      onClick={handleExportCatalog}
                      className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#2A354A] bg-[#182030] px-4 text-xs font-bold text-white hover:bg-[#232E44] cursor-pointer"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Descargar catálogo JSON</span>
                    </button>
                  </div>
                </div>
              </div>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
