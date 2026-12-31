import { useEffect, useRef, useState } from 'react';
import { motion, MotionConfig, useScroll, useSpring, useTransform } from 'motion/react';
import {
  ArrowRight,
  Facebook,
  Gem,
  Headphones,
  Instagram,
  MessageCircle,
  Music2,
  ShieldCheck,
  Truck,
  Youtube,
} from 'lucide-react';
import { supabase } from './lib/supabase';
import { deleteDesigns } from './lib/designs';
import { disablePush, setHomeScreenIcon } from './lib/push';
import { AdminLoginModal, type AdminAuthMode } from './components/AdminLoginModal';
import { AdminPanel } from './components/AdminPanel';
import { CartDrawer } from './components/CartDrawer';
import {
  buildFlyingCartItem,
  CartFlyOverlay,
  type FlyingCartItem,
} from './components/CartFlyOverlay';
import { FolderSection } from './components/FolderSection';
import { Header } from './components/Header';
import { HeroShowcase } from './components/HeroShowcase';
import { IluminaLogo } from './components/IluminaLogo';
import { InlineUploadCard } from './components/InlineUploadCard';
import { MobileBottomNav, type MobileNavTab } from './components/MobileBottomNav';
import { CinematicFilmModal } from './components/CinematicFilmModal';
import { MobilePreviewModal } from './components/MobilePreviewModal';
import { PointerTrail } from './components/PointerTrail';
import { isDesktop, isTouch } from './lib/touch';
import {
  ProductCatalogSection,
  type CatalogFilter,
} from './components/ProductCatalogSection';
import { ProductDetailModal } from './components/ProductDetailModal';
import { PromoTimerBar } from './components/PromoTimerBar';
import { QuoteModal } from './components/QuoteModal';
import { LazyStudio3D } from './components/LazyStudio3D';
import { WelcomePromoModal } from './components/WelcomePromoModal';
import { DEFAULT_SETTINGS, ORDER_STEPS, PRODUCTS, TRUST_ITEMS } from './data/iluminaData';
import {
  activatePromoSession,
  fetchPricingState,
  getOrCreatePromoSessionId,
  loadLocalPromoConfig,
  saveLocalPromoConfig,
  syncAdminCatalogToServer,
  syncAdminPromoConfigToServer,
} from './lib/promoApi';
import { sanitizeLogoUrl } from './utils/imageCompress';
import { isDiscountSessionActive, sanitizePromoConfig } from './utils/pricing';
import { getEffectiveOffer } from './utils/productTheme';
import {
  loadSavedTheme,
  SITE_THEMES,
  SITE_THEME_STORAGE_KEY,
  type SiteThemeId,
} from './utils/siteThemes';
import { optimizeArtworkForOrder } from './utils/designerPdf';
import type {
  CartItem,
  DailyVisitsMap,
  HeroImagesConfig,
  OrderDesignItem,
  OrderStatus,
  PreloadedDesign,
  ProductId,
  ProductItem,
  PromoConfig,
  PromoTrigger,
  StoreOrder,
  StoreSettings,
  UserDiscountSession,
} from './types';

const WELCOME_PROMO_DISMISSED_KEY = 'ilumina_welcome_promo_dismissed_v1';

const CART_STORAGE_KEY = 'ilumina_estudio_cart_v1';
const PRODUCTS_STORAGE_KEY = 'ilumina_estudio_products_v1';
const ORDERS_STORAGE_KEY = 'ilumina_estudio_orders_v1';
const SETTINGS_STORAGE_KEY = 'ilumina_estudio_settings_v1';
const VISITS_STORAGE_KEY = 'ilumina_estudio_visits_v1';
const FAVORITES_STORAGE_KEY = 'ilumina_estudio_favorites_v1';
const HERO_IMAGES_STORAGE_KEY = 'ilumina_estudio_hero_images_v1';
const VISIT_SESSION_KEY = 'ilumina_estudio_visit_counted_session';

function getRdDateKey(date: Date = new Date()): string {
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

function formatRdTimestamp(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('es-DO', {
      timeZone: 'America/Santo_Domingo',
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return date.toLocaleString('es-DO');
  }
}

function loadSavedFavorites(): string[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

function hasActiveOffer(product: ProductItem): product is ProductItem & { offerPrice: number } {
  return getEffectiveOffer(product).hasOffer;
}

function loadSavedProducts(): ProductItem[] {
  try {
    const raw = window.localStorage.getItem(PRODUCTS_STORAGE_KEY);
    if (!raw) return PRODUCTS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return PRODUCTS;
    return parsed.map((item) => ({
      ...item,
      visible: item?.visible !== false,
      gallery: Array.isArray(item?.gallery)
        ? item.gallery.filter((src: unknown): src is string => typeof src === 'string' && src.length > 0)
        : undefined,
      stock: typeof item?.stock === 'number' && Number.isFinite(item.stock) ? item.stock : 15,
      offerPrice:
        typeof item?.offerPrice === 'number' && Number.isFinite(item.offerPrice)
          ? item.offerPrice
          : null,
    })) as ProductItem[];
  } catch {
    return PRODUCTS;
  }
}

function loadSavedCart(catalog: ProductItem[]): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => {
      const matched = catalog.find((p) => p.id === item.productId);
      const fallbackPrice = matched?.priceFrom ?? 250;
      return {
        ...item,
        priceFrom: typeof item.priceFrom === 'number' ? item.priceFrom : fallbackPrice,
        colorBase: typeof item.colorBase === 'string' ? item.colorBase : null,
      };
    });
  } catch {
    return [];
  }
}

function loadSavedOrders(): StoreOrder[] {
  try {
    const raw = window.localStorage.getItem(ORDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as StoreOrder[];
  } catch {
    return [];
  }
}

function loadSavedSettings(): StoreSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_SETTINGS;
    return {
      storeName:
        typeof parsed.storeName === 'string' && parsed.storeName.trim()
          ? parsed.storeName
          : DEFAULT_SETTINGS.storeName,
      whatsappNumber:
        typeof parsed.whatsappNumber === 'string'
          ? parsed.whatsappNumber
          : DEFAULT_SETTINGS.whatsappNumber,
      deliveryNote:
        typeof parsed.deliveryNote === 'string' && parsed.deliveryNote.trim()
          ? parsed.deliveryNote
          : DEFAULT_SETTINGS.deliveryNote,
      logoUrl: sanitizeLogoUrl(parsed.logoUrl),
      logoHeight:
        typeof (parsed.logoHeight ?? parsed.logoSize) === 'number'
          ? Math.min(60, Math.max(28, Math.round(parsed.logoHeight ?? parsed.logoSize)))
          : DEFAULT_SETTINGS.logoHeight,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadSavedVisits(): DailyVisitsMap {
  try {
    const raw = window.localStorage.getItem(VISITS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const cleaned: DailyVisitsMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
        cleaned[key] = Math.floor(value);
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function loadSavedHeroImages(): HeroImagesConfig {
  try {
    const raw = window.localStorage.getItem(HERO_IMAGES_STORAGE_KEY);
    if (!raw) return { main: null, left: null, right: null };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { main: null, left: null, right: null };
    return {
      main: typeof parsed.main === 'string' && parsed.main ? parsed.main : null,
      left: typeof parsed.left === 'string' && parsed.left ? parsed.left : null,
      right: typeof parsed.right === 'string' && parsed.right ? parsed.right : null,
    };
  } catch {
    return { main: null, left: null, right: null };
  }
}

const TRUST_ICONS = {
  quality: Gem,
  shipping: Truck,
  secure: ShieldCheck,
  support: Headphones,
};

export default function App() {
  const [products, setProducts] = useState<ProductItem[]>(loadSavedProducts);
  const [cart, setCart] = useState<CartItem[]>(() => loadSavedCart(loadSavedProducts()));
  const [orders, setOrders] = useState<StoreOrder[]>(loadSavedOrders);
  const [settings, setSettings] = useState<StoreSettings>(loadSavedSettings);
  const [visits, setVisits] = useState<DailyVisitsMap>(loadSavedVisits);
  const [favorites, setFavorites] = useState<string[]>(loadSavedFavorites);
  const [heroImages, setHeroImages] = useState<HeroImagesConfig>(loadSavedHeroImages);
  const [detailProductId, setDetailProductId] = useState<ProductId | null>(null);
  const [detailInitialOption, setDetailInitialOption] = useState<string | null>(null);
  const [promoFilmOpen, setPromoFilmOpen] = useState(false);
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [quoteProductId, setQuoteProductId] = useState<ProductId>('camisetas');
  const [preloadedDesign, setPreloadedDesign] = useState<PreloadedDesign | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminLoginOpen, setAdminLoginOpen] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminAuthMode, setAdminAuthMode] = useState<AdminAuthMode | null>(null);
  const [siteTheme, setSiteTheme] = useState<SiteThemeId>(() => {
    try {
      const requested = new URLSearchParams(window.location.search).get('theme');
      if (requested && SITE_THEMES.some((item) => item.id === requested)) {
        return requested as SiteThemeId;
      }
    } catch {
      // Ignore invalid URL query parsing
    }
    return loadSavedTheme();
  });
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);
  const [mobileNavTab, setMobileNavTab] = useState<MobileNavTab>('tienda');
  const [externalCatalogFilter, setExternalCatalogFilter] = useState<{
    filter: CatalogFilter;
    nonce: number;
  } | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [flyingItems, setFlyingItems] = useState<FlyingCartItem[]>([]);
  const [cartPulseNonce, setCartPulseNonce] = useState(0);
  const [promoConfig, setPromoConfig] = useState<PromoConfig>(loadLocalPromoConfig);
  const [promoSessionId] = useState<string>(() => getOrCreatePromoSessionId());
  const [activeDiscountSession, setActiveDiscountSession] =
    useState<UserDiscountSession | null>(null);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [welcomeModalOpen, setWelcomeModalOpen] = useState(false);

  const isInsideMobilePreview =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('mobilePreview') === '1';

  const heroSectionRef = useRef<HTMLElement | null>(null);
  const ctaBannerRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 26,
    restDelta: 0.001,
  });

  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroSectionRef,
    offset: ['start start', 'end start'],
  });
  const heroShowcaseY = useTransform(heroScrollProgress, [0, 1], [0, 46]);
  const heroShowcaseScale = useTransform(heroScrollProgress, [0, 1], [1, 0.96]);

  const { scrollYProgress: ctaScrollProgress } = useScroll({
    target: ctaBannerRef,
    offset: ['start end', 'end start'],
  });
  const chevronY = useTransform(ctaScrollProgress, [0, 1], [34, -26]);
  const chevronRotate = useTransform(ctaScrollProgress, [0, 1], [-8, 8]);

  useEffect(() => {
    document.documentElement.dataset.theme = siteTheme;
    const themeColorMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeColorMeta) {
      const colors: Record<SiteThemeId, string> = {
        original: '#fafafb',
        oscuro: '#090d16',
        cian: '#e6f6fa',
        magenta: '#fcecf3',
        solar: '#fff6d6',
      };
      themeColorMeta.content = colors[siteTheme];
    }
    try {
      window.localStorage.setItem(SITE_THEME_STORAGE_KEY, siteTheme);
    } catch {
      // Ignore storage quota errors
    }
  }, [siteTheme]);

  // Keep the mobile floating dock active pill synced as the user scrolls between Catálogo and Estudio 3D.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;
    const studioEl = document.getElementById('estudio-3d');
    const catalogEl = document.getElementById('productos');
    if (!studioEl && !catalogEl) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          if (entry.target.id === 'estudio-3d') {
            setMobileNavTab('estudio3d');
          } else if (entry.target.id === 'productos') {
            setMobileNavTab((prev) => (prev === 'estudio3d' ? 'tienda' : prev));
          }
        }
      },
      { rootMargin: '-38% 0px -38% 0px', threshold: 0.05 }
    );

    if (studioEl) observer.observe(studioEl);
    if (catalogEl) observer.observe(catalogEl);
    return () => observer.disconnect();
  }, []);

  const [remoteReady, setRemoteReady] = useState(false);

  // Catálogo, ajustes y portada: se leen de Supabase para todos los visitantes.
  useEffect(() => {
    supabase
      .from('site_content')
      .select('key,value')
      .then(({ data, error }) => {
        if (!error) {
          for (const row of data ?? []) {
            if (row.key === 'products' && Array.isArray(row.value) && row.value.length > 0) {
              setProducts(row.value);
            }
            if (row.key === 'settings' && row.value && typeof row.value === 'object') {
              const remote = row.value as Partial<StoreSettings>;
              setSettings({
                storeName:
                  typeof remote.storeName === 'string' && remote.storeName.trim()
                    ? remote.storeName
                    : DEFAULT_SETTINGS.storeName,
                whatsappNumber:
                  typeof remote.whatsappNumber === 'string'
                    ? remote.whatsappNumber
                    : DEFAULT_SETTINGS.whatsappNumber,
                deliveryNote:
                  typeof remote.deliveryNote === 'string' && remote.deliveryNote.trim()
                    ? remote.deliveryNote
                    : DEFAULT_SETTINGS.deliveryNote,
                logoUrl: sanitizeLogoUrl(remote.logoUrl),
                logoHeight:
                  typeof remote.logoHeight === 'number' && Number.isFinite(remote.logoHeight)
                    ? Math.min(60, Math.max(28, Math.round(remote.logoHeight)))
                    : DEFAULT_SETTINGS.logoHeight,
              });
            }
            if (row.key === 'hero' && row.value && typeof row.value === 'object') {
              setHeroImages(row.value);
            }
            if (row.key === 'promo_config' && row.value) {
              const sanitized = sanitizePromoConfig(row.value);
              setPromoConfig(sanitized);
              saveLocalPromoConfig(sanitized);
            }
          }
        }
        setRemoteReady(true);
      });
  }, []);

  // Sincroniza estado de precios dinámicos + reloj del servidor + token ?promo=TOKEN
  useEffect(() => {
    if (isInsideMobilePreview) return;
    let cancelled = false;

    const bootstrapPricing = async () => {
      const localCfg = loadLocalPromoConfig();
      const state = await fetchPricingState(promoSessionId, localCfg);
      if (cancelled) return;
      setServerClockOffsetMs(state.serverTime - Date.now());
      setNowMs(state.serverTime);
      if (state.serverAvailable) {
        setPromoConfig(state.config);
      }

      // Check for abandoned-cart recovery link token (?promo=TOKEN)
      let promoToken: string | null = null;
      try {
        const url = new URL(window.location.href);
        promoToken = url.searchParams.get('promo');
        if (promoToken) {
          url.searchParams.delete('promo');
          window.history.replaceState({}, '', url.toString());
        }
      } catch {
        promoToken = null;
      }

      if (promoToken) {
        const activated = await activatePromoSession({
          sessionId: promoSessionId,
          trigger: 'carrito_abandonado',
          promoToken,
          config: state.config,
        });
        if (cancelled) return;
        setServerClockOffsetMs(activated.serverTime - Date.now());
        setNowMs(activated.serverTime);
        if (activated.session) {
          setActiveDiscountSession(activated.session);
          setToastMessage(`Descuento de -${activated.session.discountPct}% activado`);
        } else if (activated.error) {
          setToastMessage(activated.error);
        }
        return;
      }

      setActiveDiscountSession(state.activeSession);
    };

    void bootstrapPricing();
    return () => {
      cancelled = true;
    };
  }, [promoSessionId, isInsideMobilePreview]);

  // First-visit pop-up / spin wheel trigger (only when no active session exists & not dismissed)
  useEffect(() => {
    if (isInsideMobilePreview || adminOpen || !remoteReady) return;
    if (!promoConfig.enabled || !promoConfig.wheelEnabled) return;
    if (isDiscountSessionActive(activeDiscountSession, nowMs)) return;

    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(WELCOME_PROMO_DISMISSED_KEY) === '1';
    } catch {
      dismissed = false;
    }
    if (dismissed) return;

    const timer = window.setTimeout(() => {
      setWelcomeModalOpen(true);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [promoConfig.enabled, promoConfig.wheelEnabled, activeDiscountSession, nowMs, isInsideMobilePreview, adminOpen, remoteReady]);

  // 1-second real countdown tick only while a discount session is active
  useEffect(() => {
    if (!activeDiscountSession || activeDiscountSession.used) return;
    const tick = window.setInterval(() => {
      const serverNow = Date.now() + serverClockOffsetMs;
      setNowMs(serverNow);
      if (activeDiscountSession.expiresAt <= serverNow) {
        setActiveDiscountSession(null);
      }
    }, 1000);
    return () => window.clearInterval(tick);
  }, [activeDiscountSession, serverClockOffsetMs]);

  const handleActivatePromo = async (
    trigger: PromoTrigger,
    requestedPct?: number
  ): Promise<UserDiscountSession | null> => {
    const res = await activatePromoSession({
      sessionId: promoSessionId,
      trigger,
      requestedPct,
      config: promoConfig,
    });
    setServerClockOffsetMs(res.serverTime - Date.now());
    setNowMs(res.serverTime);
    if (res.session) {
      setActiveDiscountSession(res.session);
      try {
        window.localStorage.setItem(WELCOME_PROMO_DISMISSED_KEY, '1');
      } catch {
        // Ignore storage errors
      }
      return res.session;
    }
    if (res.error) setToastMessage(res.error);
    return null;
  };

  const handleUpdatePromoConfig = (next: PromoConfig) => {
    const sanitized = sanitizePromoConfig(next);
    setPromoConfig(sanitized);
    saveLocalPromoConfig(sanitized);
    void syncAdminPromoConfigToServer(sanitized, adminToken);
    if (adminToken) {
      supabase
        .from('site_content')
        .upsert([{ key: 'promo_config', value: sanitized }])
        .then(({ error }) => {
          if (error) setToastMessage('No se pudieron publicar las reglas dinámicas');
        });
    }
    setToastMessage('Reglas de precios dinámicos actualizadas');
  };

  // El dispositivo que ya entró con la contraseña sigue dentro al volver a abrir la web.
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (!data.session) return;
      const { data: admin } = await supabase.from('admins').select('user_id').maybeSingle();
      if (!admin) return;
      setAdminToken(data.session.access_token);
      setAdminAuthMode('claimed');
      if (window.localStorage.getItem('ilumina_admin_open')) setAdminOpen(true);
    });
  }, []);

  // Solo con sesión de administrador se publican los cambios.
  useEffect(() => {
    if (!adminToken || !remoteReady) return;
    // Espera a que termine de escribir antes de publicar.
    const timer = window.setTimeout(() => {
    void syncAdminCatalogToServer(products, adminToken);
    supabase
      .from('site_content')
      .upsert([
        { key: 'products', value: products },
        { key: 'settings', value: settings },
        { key: 'hero', value: heroImages },
        { key: 'promo_config', value: promoConfig },
      ])
      .then(({ error }) => {
        if (error) setToastMessage('No se pudieron publicar los cambios');
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [adminToken, remoteReady, products, settings, heroImages, promoConfig]);

  useEffect(() => {
    if (!adminToken) return;
    supabase
      .from('orders')
      .select('data')
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setOrders(data.map((row) => row.data as StoreOrder));
      });
  }, [adminToken, adminOpen]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(products));
    } catch {
      setToastMessage('Espacio lleno: usa imágenes más pequeñas o elimina algún producto.');
    }
  }, [products]);

  useEffect(() => {
    try {
      const serializable = cart.map((item) => ({
        ...item,
        previewDataUrl:
          item.previewDataUrl && item.previewDataUrl.length > 450000
            ? null
            : item.previewDataUrl,
        previewAngles: item.previewAngles?.filter((v) => v.dataUrl.length <= 180000),
        printFileDataUrl:
          item.printFileDataUrl && item.printFileDataUrl.length > 450000
            ? null
            : item.printFileDataUrl,
        originalImageDataUrl:
          item.originalImageDataUrl && item.originalImageDataUrl.length > 450000
            ? null
            : item.originalImageDataUrl,
      }));
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      const compactOrders = orders.map((order) => ({
        ...order,
        designItems: order.designItems?.map((di) => ({
          ...di,
          previewDataUrl:
            di.previewDataUrl && di.previewDataUrl.length > 350000 ? null : di.previewDataUrl,
          previewAngles: di.previewAngles?.filter((v) => v.dataUrl.length <= 180000),
          printFileDataUrl:
            di.printFileDataUrl && di.printFileDataUrl.length > 450000
              ? null
              : di.printFileDataUrl,
          originalImageDataUrl:
            di.originalImageDataUrl && di.originalImageDataUrl.length > 350000
              ? null
              : di.originalImageDataUrl,
        })),
      }));
      window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(compactOrders));
    } catch {
      // Ignore storage quota errors
    }
  }, [orders]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    const safe = sanitizeLogoUrl(settings.logoUrl);
    let iconLink = document.querySelector<HTMLLinkElement>('link[data-dynamic-favicon="true"]');
    if (safe) {
      if (!iconLink) {
        iconLink = document.createElement('link');
        iconLink.rel = 'icon';
        iconLink.setAttribute('data-dynamic-favicon', 'true');
        document.head.appendChild(iconLink);
      }
      iconLink.href = safe;
    } else if (iconLink) {
      iconLink.remove();
    }
  }, [settings.logoUrl]);

  useEffect(() => {
    try {
      window.localStorage.setItem(VISITS_STORAGE_KEY, JSON.stringify(visits));
    } catch {
      // Ignore storage quota errors
    }
  }, [visits]);

  useEffect(() => {
    if (adminOpen || isInsideMobilePreview) return;
    try {
      if (window.sessionStorage.getItem(VISIT_SESSION_KEY) === '1') return;
      window.sessionStorage.setItem(VISIT_SESSION_KEY, '1');
    } catch {
      // Proceed without sessionStorage guard if unavailable
    }
    const todayKey = getRdDateKey(new Date());
    setVisits((prev) => ({
      ...prev,
      [todayKey]: (prev[todayKey] ?? 0) + 1,
    }));
  }, [adminOpen, isInsideMobilePreview]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage quota errors
    }
  }, [favorites]);

  useEffect(() => {
    try {
      window.localStorage.setItem(HERO_IMAGES_STORAGE_KEY, JSON.stringify(heroImages));
    } catch {
      setToastMessage('Espacio lleno: usa una imagen de portada más pequeña.');
    }
  }, [heroImages]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const visibleProducts = products.filter((item) => item.visible !== false);
  const heroPrimaryProduct = visibleProducts[0] ?? products[0];

  const activeDetailProduct = detailProductId
    ? products.find((item) => item.id === detailProductId) ?? null
    : null;

  const openProductDetail = (productId: ProductId, initialOption?: string | null) => {
    setDetailInitialOption(initialOption ?? null);
    setDetailProductId(productId);
  };

  const handleToggleFavorite = (productId: ProductId) => {
    setFavorites((prev) => {
      const exists = prev.includes(productId);
      const next = exists ? prev.filter((id) => id !== productId) : [...prev, productId];
      setToastMessage(exists ? 'Quitado de favoritos' : 'Guardado en favoritos');
      return next;
    });
  };

  const launchFlyToCart = (
    imageUrl: string | null,
    colorHex: string,
    title: string,
    sourceRect?: DOMRect | null
  ) => {
    const flying = buildFlyingCartItem({ imageUrl, colorHex, title, sourceRect });
    if (flying) {
      setFlyingItems((prev) => [...prev, flying]);
    } else {
      setCartPulseNonce((prev) => prev + 1);
    }
  };

  const handleFlyingItemLand = (id: string) => {
    setFlyingItems((prev) => prev.filter((item) => item.id !== id));
    setCartPulseNonce((prev) => prev + 1);
  };

  const handleQuickAdd = (
    product: ProductItem,
    sourceRect?: DOMRect | null,
    selectedOption?: string | null
  ) => {
    const resolvedOption =
      selectedOption && product.options.includes(selectedOption)
        ? selectedOption
        : product.options[0] ?? 'Estándar';
    const newItem: CartItem = {
      id: `${product.id}-${Date.now()}`,
      productId: product.id,
      productTitle: product.title,
      // Always store precio_base; dynamic discounts are calculated on the fly
      priceFrom: product.priceFrom,
      option: resolvedOption,
      colorBase: product.colorBaseOptions?.[0] ?? null,
      quantity: Math.max(product.minQty, 1),
      unitLabel: product.unitLabel,
      colorHex: product.colorHex,
      fileName: null,
      fileType: null,
      previewDataUrl: null,
      notes: '',
    };
    setCart((prev) => [newItem, ...prev]);
    launchFlyToCart(product.image ?? null, product.colorHex, product.title, sourceRect);
    setToastMessage(
      product.options.length > 1
        ? `Agregado: ${product.title} (${resolvedOption})`
        : `Agregado: ${product.title}`
    );
  };

  const openQuoteModal = (
    productId: ProductId = products[0]?.id ?? 'camisetas',
    design: PreloadedDesign | null = null
  ) => {
    setQuoteProductId(productId);
    setPreloadedDesign(design);
    setQuoteModalOpen(true);
  };

  const handleAddToCart = (item: CartItem, sourceRect?: DOMRect | null) => {
    setCart((prev) => [item, ...prev]);
    setQuoteModalOpen(false);
    setDetailProductId(null);
    setPreloadedDesign(null);
    const matchedProduct = products.find((p) => p.id === item.productId);
    const flyImage =
      item.previewAngles?.[0]?.dataUrl ??
      item.previewDataUrl ??
      matchedProduct?.image ??
      null;
    launchFlyToCart(flyImage, item.colorHex, item.productTitle, sourceRect);
    setToastMessage(`Agregado: ${item.productTitle}`);
  };

  const handleUpdateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, quantity: Math.max(1, item.quantity + delta) } : item
      )
    );
  };

  const handleRemove = (id: string) => {
    setCart((prev) => prev.filter((item) => item.id !== id));
  };

  const handleAddProduct = (product: ProductItem) => {
    setProducts((prev) => [product, ...prev]);
    setToastMessage(`Producto subido: ${product.title}`);
  };

  const handleUpdateProduct = (updated: ProductItem) => {
    setProducts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setToastMessage(`Actualizado: ${updated.title}`);
  };

  const handleDeleteProduct = (id: string) => {
    setProducts((prev) => {
      if (prev.length <= 1) {
        setToastMessage('Debe quedar al menos un producto en el catálogo.');
        return prev;
      }
      setToastMessage('Producto eliminado');
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleReorderProduct = (id: string, direction: 'up' | 'down') => {
    setProducts((prev) => {
      const idx = prev.findIndex((item) => item.id === id);
      if (idx < 0) return prev;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const handleResetCatalog = () => {
    setProducts(PRODUCTS);
    setToastMessage('Catálogo restablecido');
  };

  const saveOrder = (order: StoreOrder) => {
    supabase.from('orders').insert({ id: order.id, data: order }).then(({ error }) => {
      if (error) console.error('No se guardó el pedido:', error.message);
    });
  };

  const handleUpdateOrderStatus = (id: string, status: OrderStatus) => {
    setOrders((prev) => prev.map((order) => (order.id === id ? { ...order, status } : order)));
    const current = orders.find((order) => order.id === id);
    if (current) {
      supabase.from('orders').update({ data: { ...current, status } }).eq('id', id).then(({ error }) => {
        if (error) setToastMessage('No se pudo guardar el cambio en la nube');
      });
    }
    setToastMessage(status === 'completado' ? 'Pedido marcado como vendido' : 'Estado actualizado');
  };

  const handleAddManualOrder = (
    customerName: string,
    itemsSummary: string,
    totalEstimate: number
  ) => {
    const newOrder: StoreOrder = {
      id: `ORD-${crypto.randomUUID().slice(0, 8)}`,
      customerName: customerName.trim() || 'Cliente en tienda',
      itemsSummary: itemsSummary.trim() || 'Pedido manual',
      itemCount: 1,
      totalEstimate: Math.max(0, Number.isFinite(totalEstimate) ? totalEstimate : 0),
      status: 'pendiente',
      createdAt: formatRdTimestamp(new Date()),
    };
    setOrders((prev) => [newOrder, ...prev]);
    saveOrder(newOrder);
    setToastMessage(`Pedido registrado: ${newOrder.customerName}`);
  };

  const handleDeleteOrder = (id: string) => {
    deleteDesigns(orders.find((order) => order.id === id)?.designs ?? []);
    setOrders((prev) => prev.filter((order) => order.id !== id));
    supabase.from('orders').delete().eq('id', id).then(({ error }) => {
      if (error) setToastMessage('No se pudo eliminar en la nube');
    });
    setToastMessage('Pedido eliminado');
  };

  const handleRecordOrder = (
    customerName: string,
    items: CartItem[],
    total: number,
    discountSummary?: string | null
  ) => {
    const summary = items
      .map((item) => `${item.quantity}× ${item.productTitle}`)
      .join(', ');
    const designSpecs =
      items
        .filter((item) => Boolean(item.designSpecs))
        .map((item) => `[${item.productTitle}]\n${item.designSpecs}`)
        .join('\n\n') || null;
    const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
    const orderId = `WA-${crypto.randomUUID().slice(0, 8)}`;
    const createdAt = formatRdTimestamp(new Date());

    const baseOrder: StoreOrder = {
      id: orderId,
      customerName: customerName.trim() || 'Cliente WhatsApp',
      itemsSummary:
        summary || 'Cotización por WhatsApp',
      itemCount: Math.max(1, itemCount),
      totalEstimate: Math.max(0, Number.isFinite(total) ? total : 0),
      status: 'pendiente',
      createdAt,
      designSpecs,
      discountSummary: discountSummary ?? null,
      designs: items.flatMap((item) => (item.design ? [item.design] : [])),
      designItems: items.map((item) => {
        const catalogMatch = products.find((p) => p.id === item.productId);
        return {
          productId: item.productId,
          productTitle: item.productTitle,
          option: item.option,
          colorBase: item.colorBase,
          quantity: item.quantity,
          unitLabel: item.unitLabel,
          fileName: item.fileName,
          productImage: catalogMatch?.image ?? null,
          previewDataUrl: item.previewDataUrl ?? null,
          previewAngles: item.previewAngles,
          printFileDataUrl: item.printFileDataUrl ?? null,
          originalImageDataUrl: item.originalImageDataUrl ?? null,
          designSpecs: item.designSpecs ?? null,
          notes: item.notes,
        };
      }),
    };

    // Show immediately in the admin panel so customization images are never missed
    setOrders((prev) => [baseOrder, ...prev]);
    setToastMessage('Pedido guardado en el panel');

    // La base de datos admite pedidos pequeños: aquí van miniaturas y los
    // archivos en alta calidad quedan en el almacenamiento privado (design).
    const persistWithImages = async () => {
      const designItems: OrderDesignItem[] = await Promise.all(
        items.map(async (item) => {
          const catalogMatch = products.find((p) => p.id === item.productId);
          const angles = await Promise.all(
            (item.previewAngles ?? []).map(async (v) => ({
              label: v.label,
              dataUrl: await optimizeArtworkForOrder(v.dataUrl, 520, false),
            }))
          );
          const previewAngles = angles.filter((v): v is { label: string; dataUrl: string } =>
            Boolean(v.dataUrl)
          );
          const image = catalogMatch?.image ?? null;
          return {
            design: item.design,
            productId: item.productId,
            productTitle: item.productTitle,
            option: item.option,
            colorBase: item.colorBase,
            quantity: item.quantity,
            unitLabel: item.unitLabel,
            fileName: item.fileName,
            productImage: image && image.length > 60000 ? null : image,
            previewDataUrl: await optimizeArtworkForOrder(item.previewDataUrl, 360, true),
            previewAngles: previewAngles.length > 0 ? previewAngles : undefined,
            printFileDataUrl: item.design
              ? null
              : await optimizeArtworkForOrder(item.printFileDataUrl, 900, false),
            originalImageDataUrl: item.design
              ? null
              : await optimizeArtworkForOrder(item.originalImageDataUrl, 900, false),
            designSpecs: item.designSpecs ?? null,
            notes: item.notes,
          };
        })
      );

      // Límite de la tabla: 600 KB por pedido. Se quitan imágenes antes que perderlo.
      const tooBig = () => new Blob([JSON.stringify({ ...baseOrder, designItems })]).size > 500000;
      for (const key of ['printFileDataUrl', 'originalImageDataUrl', 'previewAngles', 'productImage', 'previewDataUrl'] as const) {
        for (const item of designItems) {
          if (!tooBig()) break;
          if (key === 'previewAngles') item.previewAngles = undefined;
          else item[key] = null;
        }
      }

      const optimizedOrder: StoreOrder = {
        ...baseOrder,
        designItems,
      };
      setOrders((prev) => prev.map((o) => (o.id === orderId ? optimizedOrder : o)));
      saveOrder(optimizedOrder);
    };

    void persistWithImages();
  };

  const handleUpdateSettings = (next: StoreSettings) => {
    setSettings(next);
    setToastMessage('Ajustes guardados');
  };

  const handleUpdateHeroImages = (next: HeroImagesConfig) => {
    setHeroImages(next);
    setToastMessage('Imágenes de portada actualizadas');
  };

  const cleanWhatsappDigits = settings.whatsappNumber.replace(/[^\d]/g, '');
  const directWhatsappHref = cleanWhatsappDigits
    ? `https://wa.me/${cleanWhatsappDigits}?text=${encodeURIComponent(
        `Hola ${settings.storeName}, quiero cotizar productos personalizados.`
      )}`
    : `https://wa.me/?text=${encodeURIComponent(
        `Hola ${settings.storeName}, quiero cotizar productos personalizados.`
      )}`;

  const handleOpenAdmin = () => {
    if (adminToken) {
      window.localStorage.setItem('ilumina_admin_open', '1');
      setAdminOpen(true);
    } else {
      setAdminLoginOpen(true);
    }
  };

  const handleAdminAuthenticated = (token: string, mode: AdminAuthMode) => {
    setAdminToken(token);
    setAdminAuthMode(mode);
    setAdminLoginOpen(false);
    window.localStorage.setItem('ilumina_admin_open', '1');
    setAdminOpen(true);
    setToastMessage(mode === 'claimed' ? 'Acceso autorizado' : 'Bienvenido al panel');
  };

  useEffect(() => setHomeScreenIcon(settings.logoUrl), [settings.logoUrl]);

  // Ver la tienda no cierra la sesión.
  const handleCloseAdmin = () => {
    window.localStorage.removeItem('ilumina_admin_open');
    setAdminOpen(false);
  };

  // Cierra la sesión solo en este dispositivo.
  const handleLogoutAdmin = () => {
    handleCloseAdmin();
    setAdminToken(null);
    // Un dispositivo sin sesión deja de recibir pedidos.
    disablePush().finally(() => supabase.auth.signOut({ scope: 'local' }));
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-[100dvh] flex flex-col theme-canvas">
        {!isDesktop && <PointerTrail />}

        {/* Top scroll progress hairline */}
        <motion.div
          aria-hidden="true"
          style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
          className="fixed top-0 left-0 right-0 z-50 h-[2px] bg-[var(--site-accent)]/65 pointer-events-none"
        />

        <Header
          products={visibleProducts}
          cartCount={cart.length}
          siteTheme={siteTheme}
          logoUrl={settings.logoUrl}
          logoHeight={settings.logoHeight}
          storeName={settings.storeName}
          onChangeTheme={setSiteTheme}
          onOpenCart={() => setCartOpen(true)}
          onOpenAdmin={handleOpenAdmin}
          onSelectProduct={(id) => openProductDetail(id)}
          onOpenMobilePreview={() => setMobilePreviewOpen(true)}
          hideMobilePreviewButton={isInsideMobilePreview}
          cartPulseNonce={cartPulseNonce}
        />

        <PromoTimerBar
          config={promoConfig}
          session={activeDiscountSession}
          nowMs={nowMs}
        />

        <main className="flex-1">
          {/* Mobile-only Hero Card — directly inspired by reference center screen */}
          <section
            aria-label="Inicio Ilumina Estudio"
            className="md:hidden relative overflow-hidden theme-surface px-3 pt-3 pb-10"
          >
            <div
              className="relative overflow-hidden rounded-[32px] px-4 sm:px-5 pt-6 pb-5 text-white shadow-[0_16px_38px_-20px_rgba(11,13,18,0.32)]"
              style={{
                background:
                  siteTheme === 'cian'
                    ? 'linear-gradient(155deg, #1E7E94 0%, #124E5E 62%, #0C1219 100%)'
                    : siteTheme === 'solar'
                      ? 'linear-gradient(155deg, #B57D1E 0%, #7C5112 62%, #110F0B 100%)'
                      : siteTheme === 'oscuro'
                        ? 'linear-gradient(155deg, #162036 0%, #0E1525 58%, #070A12 100%)'
                        : 'linear-gradient(155deg, #A3285D 0%, #6D1B3F 62%, #0E1117 100%)',
              }}
            >
              {/* Soft decorative orb */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 top-10 h-52 w-52 rounded-full bg-white/[0.06] blur-2xl"
              />

              <p className="relative z-10 text-[11px] font-semibold tracking-[0.08em] uppercase text-white/80">
                Tu idea, nuestra creación
              </p>

              <h1 className="relative z-10 mt-3.5 font-display text-[clamp(1.85rem,9vw,2.45rem)] font-bold tracking-[-0.03em] leading-[1.03] text-white">
                Lo que imaginas,
                <br />
                impreso y
                <br />
                <span className="text-[#F0CF68]">bordado.</span>
              </h1>

              <p className="relative z-10 mt-3 max-w-[30ch] text-[13px] leading-relaxed text-white/88">
                Sublimación, bordado e impresión DTF con acabados que destacan.
              </p>

              <div className="relative z-10 mt-4 flex flex-wrap items-center gap-2">
                <motion.a
                  href="#productos"
                  whileTap={{ scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 26 }}
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0B0D12] ps-5 pe-4 text-xs font-extrabold text-white shadow-md whitespace-nowrap"
                >
                  <span>Explorar catálogo</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} absoluteStrokeWidth aria-hidden="true" />
                </motion.a>
                <motion.a
                  href="#estudio-3d"
                  whileTap={{ scale: 0.95 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 26 }}
                  className="inline-flex h-11 items-center rounded-full bg-white/20 border border-white/30 px-4 text-xs font-bold text-white backdrop-blur-xs whitespace-nowrap"
                >
                  Estudio 3D
                </motion.a>
              </div>

              {/* Featured product focal card anchored inside mobile hero */}
              {(heroImages.main || heroPrimaryProduct?.image) && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                  onClick={() => openProductDetail(heroPrimaryProduct?.id ?? 'camisetas')}
                  aria-label={
                    heroPrimaryProduct
                      ? `Ver ${heroPrimaryProduct.title}`
                      : 'Ver producto destacado'
                  }
                  className="relative z-10 mt-5 block w-full overflow-hidden rounded-[24px] border-2 border-white/30 bg-white/10 shadow-[0_20px_38px_-16px_rgba(0,0,0,0.5)] cursor-pointer"
                >
                  <img
                    src={heroImages.main ?? heroPrimaryProduct?.image}
                    alt={heroPrimaryProduct?.imageAlt ?? 'Producto destacado de Ilumina Estudio'}
                    referrerPolicy="no-referrer"
                    className="aspect-[16/10] w-full object-cover"
                  />
                </motion.button>
              )}

              {/* Docked 3-perk soft-white trust strip matching center phone screen of reference */}
              <div className="relative z-10 mt-4 grid grid-cols-3 divide-x divide-gray-200/80 rounded-[20px] bg-white/95 px-2 py-3 text-[#0B0D12] shadow-sm backdrop-blur-xs">
                {[
                  { id: 'quality' as const, label: 'Calidad\npremium' },
                  { id: 'shipping' as const, label: 'Envíos\ntodo RD' },
                  { id: 'secure' as const, label: 'Pago\nseguro' },
                ].map((perk) => {
                  const Icon = TRUST_ICONS[perk.id];
                  return (
                    <div
                      key={perk.id}
                      className="flex flex-col items-center justify-center gap-1 px-1 text-center"
                    >
                      <Icon className="h-4 w-4 theme-accent" aria-hidden="true" />
                      <span className="text-[10px] font-bold leading-tight whitespace-pre-line">
                        {perk.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Desktop Hero section */}
          <section
            ref={heroSectionRef}
            id="inicio"
            className="hidden md:block theme-surface pt-10 pb-14 lg:pt-14 lg:pb-16 overflow-hidden"
          >
            <div className="mx-auto max-w-[1200px] xl:max-w-[1520px] px-4 sm:px-6 lg:px-10">
              <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-8">
                <div className="lg:col-span-5">
                  <motion.p
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className="text-xs font-bold tracking-[0.08em] uppercase theme-subtle"
                  >
                    Tu idea, nuestra creación
                  </motion.p>

                  <h1
                    className="mt-4 font-display font-extrabold tracking-[-0.035em] theme-text leading-[0.98]"
                    style={{ fontSize: 'clamp(2.85rem, 5.2vw, 6.25rem)' }}
                  >
                    <span className="block overflow-hidden">
                      <motion.span
                        className="block"
                        initial={{ y: '105%', opacity: 0 }}
                        animate={{ y: '0%', opacity: 1 }}
                        transition={{ duration: 0.62, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
                      >
                        Lo que imaginas,
                      </motion.span>
                    </span>
                    <span className="block overflow-hidden">
                      <motion.span
                        className="block"
                        initial={{ y: '105%', opacity: 0 }}
                        animate={{ y: '0%', opacity: 1 }}
                        transition={{ duration: 0.62, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
                      >
                        impreso y
                      </motion.span>
                    </span>
                    <span className="block overflow-hidden">
                      <motion.span
                        className="block theme-accent"
                        initial={{ y: '105%', opacity: 0 }}
                        animate={{ y: '0%', opacity: 1 }}
                        transition={{ duration: 0.62, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      >
                        bordado.
                      </motion.span>
                    </span>
                  </h1>

                  <motion.p
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.55, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
                    className="mt-5 max-w-[42ch] text-base leading-relaxed theme-muted"
                  >
                    Sublimación, bordado computarizado e impresión DTF. Dale vida a tus ideas con
                    productos personalizados y acabados que marcan la diferencia.
                  </motion.p>

                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.5, delay: 0.36, ease: [0.16, 1, 0.3, 1] }}
                    className="mt-7 flex flex-wrap items-center gap-3"
                  >
                    <motion.button
                      type="button"
                      whileHover={{ y: -2, scale: 1.02 }}
                      whileTap={{ scale: 0.96 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                      onClick={() => openQuoteModal('camisetas')}
                      className="inline-flex h-11 items-center gap-2 rounded-full theme-accent-bg ps-6 pe-5 text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Subir mi diseño</span>
                      <ArrowRight className="h-4 w-4" strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                    </motion.button>

                    <motion.a
                      href="#estudio-3d"
                      whileHover={{ y: -2, scale: 1.02 }}
                      whileTap={{ scale: 0.96 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                      className="inline-flex h-11 items-center gap-2 rounded-full bg-[var(--site-btn-bg)] ps-6 pe-5 text-sm font-semibold text-[var(--site-btn-text)] hover:bg-[var(--site-btn-hover)] transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>Probar en 3D</span>
                      <ArrowRight className="h-4 w-4" strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                    </motion.a>
                  </motion.div>
                </div>

                <motion.div
                  style={isTouch || isDesktop ? undefined : { y: heroShowcaseY, scale: heroShowcaseScale }}
                  className="lg:col-span-7"
                >
                  <HeroShowcase
                    products={visibleProducts}
                    heroImages={heroImages}
                    scrollProgress={heroScrollProgress}
                    onSelectProduct={(id) => openProductDetail(id)}
                  />
                </motion.div>
              </div>
            </div>
          </section>

          {/* Horizontal trust bar (desktop/tablet; mobile shows compact docked strip inside hero) */}
          <section
            aria-label="Ventajas de Ilumina Estudio"
            className="hidden md:block theme-trust-bar text-white pb-16 sm:pb-20"
          >
            <div className="mx-auto max-w-[1200px] xl:max-w-[1520px] px-4 sm:px-6 pt-5 pb-4 lg:px-10">
              <div className="grid grid-cols-2 gap-y-3 sm:grid-cols-4 sm:divide-x sm:divide-white/20">
                {TRUST_ITEMS.map((item, idx) => {
                  const Icon = TRUST_ICONS[item.id];
                  return (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 12 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.4 }}
                      transition={{ duration: 0.35, delay: idx * 0.06, ease: [0.16, 1, 0.3, 1] }}
                      className="flex items-center justify-center gap-2.5 px-3 text-sm font-medium text-white"
                    >
                      <Icon
                        className={`h-5 w-5 shrink-0 ${
                          item.id === 'quality' ? 'text-[#FFD13B]' : 'text-white'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="whitespace-nowrap">{item.label}</span>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* FOLDER 01 — CATÁLOGO */}
          <FolderSection
            id="productos"
            tabIndex="01"
            tabLabel="Catálogo"
            accentColor="#1C859C"
            sheetAccentColor="#EAF4F7"
            surfaceClassName="theme-canvas"
            tabTextClassName="text-white"
            tabOffsetClassName="justify-start"
            zIndexClass="z-10"
          >
            <ProductCatalogSection
              products={visibleProducts}
              favorites={favorites}
              promoConfig={promoConfig}
              activeDiscountSession={activeDiscountSession}
              nowMs={nowMs}
              externalFilter={externalCatalogFilter}
              onActiveFilterChange={(filter) => {
                setMobileNavTab(filter === 'favoritos' ? 'favoritos' : 'tienda');
              }}
              onToggleFavorite={handleToggleFavorite}
              onOpenProduct={openProductDetail}
              onQuickAdd={handleQuickAdd}
              onOpenWelcomePromo={() => setWelcomeModalOpen(true)}
              onOpenPromoFilm={() => setPromoFilmOpen(true)}
            />
          </FolderSection>

          {/* FOLDER 02 — ESTUDIO 3D */}
          <FolderSection
            id="estudio-3d"
            tabIndex="02"
            tabLabel="Estudio 3D"
            accentColor="#B32D67"
            sheetAccentColor="#F8EDF2"
            surfaceClassName="theme-surface"
            tabTextClassName="text-white"
            tabOffsetClassName="justify-start sm:justify-center"
            zIndexClass="z-20"
          >
            <LazyStudio3D
              isDarkPage={siteTheme === 'oscuro'}
              onOrder3DDesign={handleAddToCart}
              onNotify={(msg) => setToastMessage(msg)}
            />
          </FolderSection>

          {/* FOLDER 03 — PERSONALIZA */}
          <FolderSection
            id="personaliza"
            tabIndex="03"
            tabLabel="Personaliza"
            accentColor="#E8CA68"
            sheetAccentColor="#FBF6E6"
            surfaceClassName="theme-canvas"
            tabTextClassName="text-[#141108]"
            tabOffsetClassName="justify-start sm:justify-center"
            zIndexClass="z-30"
          >
            <section className="pt-12 pb-24 lg:pt-14 lg:pb-28">
              <div className="mx-auto max-w-[1200px] xl:max-w-[1520px] px-4 sm:px-6 lg:px-10">
                <div className="grid gap-6 lg:grid-cols-12 items-stretch">
                  <motion.div
                    initial={{ opacity: 0, x: -20, y: 14 }}
                    whileInView={{ opacity: 1, x: 0, y: 0 }}
                    viewport={{ once: true, amount: 0.18 }}
                    transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
                    className="lg:col-span-7"
                  >
                    <InlineUploadCard
                      onContinueWithDesign={(design) => openQuoteModal('camisetas', design)}
                    />
                  </motion.div>

                  <motion.div
                    id="como-pedir"
                    initial={{ opacity: 0, x: 20, y: 14 }}
                    whileInView={{ opacity: 1, x: 0, y: 0 }}
                    viewport={{ once: true, amount: 0.18 }}
                    transition={{ duration: 0.48, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                    className="lg:col-span-5 flex flex-col justify-between rounded-3xl border theme-card p-5 sm:p-8 shadow-[0_8px_28px_-20px_rgba(11,13,18,0.16)]"
                  >
                    <div>
                      <p className="text-[11px] font-bold tracking-[0.1em] uppercase theme-subtle">
                        Proceso de compra
                      </p>
                      <h2 className="mt-2 font-display text-3xl sm:text-[34px] font-extrabold tracking-[-0.03em] leading-[1.05] theme-text">
                        Así de fácil
                        <br />
                        es <span className="theme-accent">pedir.</span>
                      </h2>
                    </div>

                    <div className="mt-7 grid grid-cols-1 gap-5 sm:grid-cols-3 sm:gap-3">
                      {ORDER_STEPS.map((step, index) => (
                        <motion.div
                          key={step.number}
                          initial={{ opacity: 0, y: 18, scale: 0.94 }}
                          whileInView={{ opacity: 1, y: 0, scale: 1 }}
                          viewport={{ once: true, amount: 0.35 }}
                          transition={{
                            type: 'spring',
                            stiffness: 280,
                            damping: 22,
                            delay: 0.1 + index * 0.1,
                          }}
                          className="relative flex flex-col items-start sm:items-center sm:text-center"
                        >
                          <div className="flex items-center gap-2">
                            <motion.span
                              whileHover={{ scale: 1.04 }}
                              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-full theme-accent-bg font-display text-xs font-semibold tabular-nums text-white"
                            >
                              {step.number}
                            </motion.span>
                            {index < ORDER_STEPS.length - 1 && (
                              <span
                                aria-hidden="true"
                                className="hidden sm:block absolute -right-2.5 top-2.5"
                              >
                                <ArrowRight className="h-4 w-4 theme-subtle" />
                              </span>
                            )}
                          </div>
                          <h3 className="mt-2.5 text-sm font-bold theme-text leading-snug">
                            {step.title}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed theme-subtle">
                            {step.description}
                          </p>
                        </motion.div>
                      ))}
                    </div>
                  </motion.div>
                </div>
              </div>
            </section>
          </FolderSection>

          {/* FOLDER 04 — CONTACTO */}
          <FolderSection
            id="contacto"
            tabIndex="04"
            tabLabel="Contacto"
            accentColor="#14171F"
            sheetAccentColor="#E4E7EC"
            surfaceClassName="bg-[#0B0D12] text-white"
            tabTextClassName="text-white"
            tabOffsetClassName="justify-start sm:justify-end"
            zIndexClass="z-40"
            isLast
          >
            <section
              ref={ctaBannerRef}
              className="relative overflow-hidden bg-[#0B0D12] text-white border-y border-white/10 rounded-t-[30px] sm:rounded-t-[38px]"
            >
              <motion.svg
                aria-hidden="true"
                viewBox="0 0 220 180"
                fill="none"
                style={isTouch || isDesktop ? undefined : { y: chevronY, rotate: chevronRotate }}
                className="pointer-events-none absolute -left-8 -bottom-10 h-56 w-56 text-white/[0.08]"
              >
                <path
                  d="M110 14L20 166H62L110 84L158 166H200L110 14Z"
                  fill="currentColor"
                />
                <path d="M110 108L76 166H144L110 108Z" fill="currentColor" />
              </motion.svg>

              <div className="relative z-10 mx-auto max-w-[1200px] xl:max-w-[1520px] px-4 sm:px-6 py-12 lg:px-10 lg:py-16">
                <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                  <div className="lg:pl-16">
                    <p className="text-[11px] font-semibold tracking-[0.1em] uppercase text-[#E8CA68]">
                      Hagamos algo increíble
                    </p>
                    <h2 className="mt-2.5 font-display text-3xl sm:text-4xl font-bold tracking-[-0.028em] leading-[1.08] text-white">
                      Tu próxima idea
                      <br />
                      empieza <span className="text-[#DF679A]">aquí.</span>
                    </h2>
                  </div>

                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
                    <p className="text-sm text-gray-300 max-w-[24ch] leading-relaxed">
                      Estamos listos para darle vida a tu creatividad.
                    </p>
                    <motion.a
                      href={directWhatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.98 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="inline-flex h-12 w-full sm:w-auto max-w-full items-center justify-center gap-2.5 rounded-full bg-[#1B7A46] ps-5 pe-5 text-sm font-semibold text-white transition-colors hover:bg-[#156439] whitespace-nowrap shrink-0"
                    >
                      <MessageCircle className="h-4.5 w-4.5" strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                      <span>Hablemos por WhatsApp</span>
                      <ArrowRight className="h-4 w-4" strokeWidth={2} absoluteStrokeWidth aria-hidden="true" />
                    </motion.a>
                  </div>
                </div>
              </div>
            </section>
          </FolderSection>
        </main>

        {/* Bottom footer bar (extra safe-area bottom padding on mobile so floating dock never overlaps) */}
        <footer className="bg-[#0B0D12] text-gray-300 pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-0">
          <div className="mx-auto flex max-w-[1200px] xl:max-w-[1520px] flex-col gap-5 px-4 sm:px-6 py-6 md:flex-row md:items-center md:justify-between lg:px-10">
            <button
              type="button"
              onClick={handleOpenAdmin}
              aria-label={settings.storeName}
              className="inline-flex min-h-[44px] w-fit items-center cursor-pointer transition-opacity hover:opacity-85 active:scale-[0.98]"
            >
              <IluminaLogo
                inverted
                logoUrl={settings.logoUrl}
                logoHeight={settings.logoHeight}
                alt={settings.storeName}
              />
            </button>

            <nav
              aria-label="Enlaces del pie de página"
              className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-medium text-gray-300"
            >
              <a href="#productos" className="inline-flex min-h-[44px] md:min-h-0 items-center hover:text-white transition-colors">
                Productos
              </a>
              <a href="#estudio-3d" className="inline-flex min-h-[44px] md:min-h-0 items-center hover:text-white transition-colors">
                Estudio 3D
              </a>
              <a href="#personaliza" className="inline-flex min-h-[44px] md:min-h-0 items-center hover:text-white transition-colors">
                Personaliza
              </a>
              <a href="#como-pedir" className="inline-flex min-h-[44px] md:min-h-0 items-center hover:text-white transition-colors">
                Cómo pedir
              </a>
            </nav>

            <div className="flex flex-wrap items-center gap-5">
              <div className="flex items-center gap-2 text-gray-300">
                <a
                  href="#contacto"
                  aria-label="Instagram"
                  className="inline-flex h-11 w-11 md:h-9 md:w-9 items-center justify-center rounded-full hover:bg-white/10 hover:text-white transition-colors"
                >
                  <Instagram className="h-4 w-4" />
                </a>
                <a
                  href="#contacto"
                  aria-label="TikTok"
                  className="inline-flex h-11 w-11 md:h-9 md:w-9 items-center justify-center rounded-full hover:bg-white/10 hover:text-white transition-colors"
                >
                  <Music2 className="h-4 w-4" />
                </a>
                <a
                  href="#contacto"
                  aria-label="Facebook"
                  className="inline-flex h-11 w-11 md:h-9 md:w-9 items-center justify-center rounded-full hover:bg-white/10 hover:text-white transition-colors"
                >
                  <Facebook className="h-4 w-4" />
                </a>
                <a
                  href="#contacto"
                  aria-label="YouTube"
                  className="inline-flex h-11 w-11 md:h-9 md:w-9 items-center justify-center rounded-full hover:bg-white/10 hover:text-white transition-colors"
                >
                  <Youtube className="h-4 w-4" />
                </a>
              </div>
              <span className="text-xs text-gray-400">
                © {new Date().getFullYear()} Ilumina Estudio.
              </span>
            </div>
          </div>
        </footer>

        <ProductDetailModal
          open={activeDetailProduct !== null}
          product={activeDetailProduct}
          initialOption={detailInitialOption}
          allProducts={visibleProducts}
          isFavorite={activeDetailProduct ? favorites.includes(activeDetailProduct.id) : false}
          promoConfig={promoConfig}
          activeDiscountSession={activeDiscountSession}
          nowMs={nowMs}
          onToggleFavorite={handleToggleFavorite}
          onSelectProduct={(id) => openProductDetail(id)}
          onClose={() => {
            setDetailProductId(null);
            setDetailInitialOption(null);
          }}
          onAddToCart={handleAddToCart}
          onCustomizeWithDesign={(id) => openQuoteModal(id)}
        />

        <CinematicFilmModal
          open={promoFilmOpen}
          products={visibleProducts.length > 0 ? visibleProducts : products}
          settings={settings}
          onClose={() => setPromoFilmOpen(false)}
        />

        <QuoteModal
          open={quoteModalOpen}
          products={visibleProducts.length > 0 ? visibleProducts : products}
          initialProductId={quoteProductId}
          preloadedDesign={preloadedDesign}
          onClose={() => {
            setQuoteModalOpen(false);
            setPreloadedDesign(null);
          }}
          onAddToCart={handleAddToCart}
        />

        <CartDrawer
          open={cartOpen}
          items={cart}
          productImages={Object.fromEntries(products.map((p) => [p.id, p.image]))}
          products={products}
          promoConfig={promoConfig}
          activeDiscountSession={activeDiscountSession}
          promoSessionId={promoSessionId}
          nowMs={nowMs}
          whatsappNumber={settings.whatsappNumber}
          onClose={() => setCartOpen(false)}
          onUpdateQty={handleUpdateQty}
          onRemove={handleRemove}
          onClear={() => setCart([])}
          onAddNew={() => {
            setCartOpen(false);
            openQuoteModal(products[0]?.id ?? 'camisetas');
          }}
          onRecordOrder={handleRecordOrder}
        />

        <WelcomePromoModal
          open={welcomeModalOpen}
          config={promoConfig}
          onClose={() => {
            setWelcomeModalOpen(false);
            try {
              window.localStorage.setItem(WELCOME_PROMO_DISMISSED_KEY, '1');
            } catch {
              // Ignore storage errors
            }
          }}
          onActivate={handleActivatePromo}
        />

        <AdminLoginModal
          open={adminLoginOpen}
          onClose={() => setAdminLoginOpen(false)}
          onAuthenticated={handleAdminAuthenticated}
        />

        <AdminPanel
          open={adminOpen && Boolean(adminToken)}
          products={products}
          orders={orders}
          visits={visits}
          settings={settings}
          heroImages={heroImages}
          promoConfig={promoConfig}
          onUpdatePromoConfig={handleUpdatePromoConfig}
          adminToken={adminToken}
          adminAuthMode={adminAuthMode}
          onPasswordChanged={(nextToken) => {
            setAdminToken(nextToken);
            setToastMessage('Contraseña actualizada');
          }}
          onClose={handleCloseAdmin}
          onLogout={handleLogoutAdmin}
          onAddProduct={handleAddProduct}
          onUpdateProduct={handleUpdateProduct}
          onDeleteProduct={handleDeleteProduct}
          onReorderProduct={handleReorderProduct}
          onOpenMobilePreview={
            isInsideMobilePreview ? undefined : () => setMobilePreviewOpen(true)
          }
          onResetCatalog={handleResetCatalog}
          onUpdateOrderStatus={handleUpdateOrderStatus}
          onAddManualOrder={handleAddManualOrder}
          onDeleteOrder={handleDeleteOrder}
          onUpdateSettings={handleUpdateSettings}
          onUpdateHeroImages={handleUpdateHeroImages}
        />

        <MobilePreviewModal
          open={mobilePreviewOpen && !isInsideMobilePreview}
          siteTheme={siteTheme}
          onClose={() => setMobilePreviewOpen(false)}
        />


        <MobileBottomNav
          activeTab={cartOpen ? 'carrito' : mobileNavTab}
          favoriteCount={favorites.length}
          cartCount={cart.length}
          siteTheme={siteTheme}
          onSelectTienda={() => {
            setMobileNavTab('tienda');
            setExternalCatalogFilter((prev) => ({
              filter: 'popular',
              nonce: (prev?.nonce ?? 0) + 1,
            }));
            document.getElementById('productos')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onSelectEstudio3D={() => {
            setMobileNavTab('estudio3d');
            document.getElementById('estudio-3d')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onSelectFavoritos={() => {
            setMobileNavTab('favoritos');
            setExternalCatalogFilter((prev) => ({
              filter: 'favoritos',
              nonce: (prev?.nonce ?? 0) + 1,
            }));
            document.getElementById('productos')?.scrollIntoView({ behavior: 'smooth' });
          }}
          onSelectCarrito={() => setCartOpen(true)}
          cartPulseNonce={cartPulseNonce}
        />

        <CartFlyOverlay items={flyingItems} onLand={handleFlyingItemLand} />

        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-5 left-1/2 z-50 -translate-x-1/2"
        >
          {toastMessage && !cartOpen && (
            <div className="animate-settle rounded-full bg-[#0B0D12] px-5 py-2.5 text-sm font-medium text-white shadow-lg whitespace-nowrap">
              {toastMessage}
            </div>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}
