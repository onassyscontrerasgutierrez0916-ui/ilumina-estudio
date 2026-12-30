import type {
  CartItem,
  CartPricingBreakdown,
  ProductItem,
  PromoConfig,
  PromoTrigger,
  RecoveryLinkRecord,
  UserDiscountSession,
} from '../types';
import {
  computeCartPricingBreakdown,
  DEFAULT_PROMO_CONFIG,
  getPromoDurationMs,
  getTriggerLabel,
  isDiscountSessionActive,
  sanitizePromoConfig,
} from '../utils/pricing';

const SESSION_ID_STORAGE_KEY = 'ilumina_promo_session_id_v1';
const USER_DISCOUNTS_STORAGE_KEY = 'ilumina_user_discounts_v1';
const RECOVERY_TOKENS_STORAGE_KEY = 'ilumina_promo_recovery_tokens_v1';
const PROMO_CONFIG_STORAGE_KEY = 'ilumina_promo_config_v1';

function generateOpaqueId(prefix: string, byteLength = 8): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `${prefix}-${hex}`;
}

export function getOrCreatePromoSessionId(): string {
  try {
    const existing = window.localStorage.getItem(SESSION_ID_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const created = generateOpaqueId('SES', 8);
    window.localStorage.setItem(SESSION_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return generateOpaqueId('SES', 8);
  }
}

export function loadLocalPromoConfig(): PromoConfig {
  try {
    const raw = window.localStorage.getItem(PROMO_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROMO_CONFIG };
    return sanitizePromoConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_PROMO_CONFIG };
  }
}

export function saveLocalPromoConfig(config: PromoConfig): void {
  try {
    window.localStorage.setItem(PROMO_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

function loadLocalDiscounts(): UserDiscountSession[] {
  try {
    const raw = window.localStorage.getItem(USER_DISCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is UserDiscountSession =>
        Boolean(s) &&
        typeof s.sessionId === 'string' &&
        typeof s.discountPct === 'number' &&
        typeof s.promoCode === 'string' &&
        typeof s.expiresAt === 'number'
    );
  } catch {
    return [];
  }
}

function saveLocalDiscounts(list: UserDiscountSession[]): void {
  try {
    window.localStorage.setItem(USER_DISCOUNTS_STORAGE_KEY, JSON.stringify(list.slice(0, 60)));
  } catch {
    // Ignore storage quota errors
  }
}

function loadLocalRecoveryTokens(): RecoveryLinkRecord[] {
  try {
    const raw = window.localStorage.getItem(RECOVERY_TOKENS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as RecoveryLinkRecord[];
  } catch {
    return [];
  }
}

function saveLocalRecoveryTokens(list: RecoveryLinkRecord[]): void {
  try {
    window.localStorage.setItem(RECOVERY_TOKENS_STORAGE_KEY, JSON.stringify(list.slice(0, 40)));
  } catch {
    // Ignore storage quota errors
  }
}

async function fetchJsonWithTimeout(url: string, init?: RequestInit): Promise<Response | null> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3000);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const contentType = res.headers.get('content-type') || '';
    // Vite dev server returns text/html for unknown SPA routes; treat that as backend-offline.
    if (!contentType.includes('application/json')) {
      return null;
    }
    return res;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeout);
  }
}

export interface PricingBootstrapResult {
  config: PromoConfig;
  activeSession: UserDiscountSession | null;
  serverTime: number;
  serverAvailable: boolean;
}

export async function fetchPricingState(
  sessionId: string,
  fallbackConfig: PromoConfig
): Promise<PricingBootstrapResult> {
  const res = await fetchJsonWithTimeout('/api/pricing/config', {
    headers: { 'X-Promo-Session': sessionId },
  });

  if (res && res.ok) {
    try {
      const data = await res.json();
      const serverTime = typeof data.serverTime === 'number' ? data.serverTime : Date.now();
      const config = sanitizePromoConfig(data.config);
      const session = (data.session as UserDiscountSession | null) ?? null;
      saveLocalPromoConfig(config);
      if (session) {
        const list = loadLocalDiscounts().filter((s) => s.sessionId !== session.sessionId);
        saveLocalDiscounts([session, ...list]);
      }
      return {
        config,
        activeSession: isDiscountSessionActive(session, serverTime) ? session : null,
        serverTime,
        serverAvailable: true,
      };
    } catch {
      // Fallback below
    }
  }

  const now = Date.now();
  const local = loadLocalDiscounts().find((s) => s.sessionId === sessionId) ?? null;
  return {
    config: fallbackConfig,
    activeSession: isDiscountSessionActive(local, now) ? local : null,
    serverTime: now,
    serverAvailable: false,
  };
}

export interface ActivatePromoResult {
  session: UserDiscountSession | null;
  serverTime: number;
  error?: string;
  verifiedByServer: boolean;
}

export async function activatePromoSession(params: {
  sessionId: string;
  trigger: PromoTrigger;
  promoToken?: string;
  requestedPct?: number;
  config: PromoConfig;
}): Promise<ActivatePromoResult> {
  const res = await fetchJsonWithTimeout('/api/pricing/activate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sessionId: params.sessionId,
      trigger: params.trigger,
      promoToken: params.promoToken,
      requestedPct: params.requestedPct,
    }),
  });

  if (res) {
    try {
      const data = await res.json();
      const serverTime = typeof data.serverTime === 'number' ? data.serverTime : Date.now();
      if (res.ok && data.session) {
        const session = data.session as UserDiscountSession;
        const list = loadLocalDiscounts().filter((s) => s.sessionId !== session.sessionId);
        saveLocalDiscounts([session, ...list]);
        return { session, serverTime, verifiedByServer: true };
      }
      return {
        session: null,
        serverTime,
        error: typeof data.error === 'string' ? data.error : 'No se pudo activar la promoción.',
        verifiedByServer: true,
      };
    } catch {
      // Fallback below
    }
  }

  // Fallback when running without Express server (still enforces real UTC expiration & no reset on reload)
  const now = Date.now();
  if (!params.config.enabled) {
    return {
      session: null,
      serverTime: now,
      error: 'Las promociones dinámicas están desactivadas.',
      verifiedByServer: false,
    };
  }

  const existing = loadLocalDiscounts().find((s) => s.sessionId === params.sessionId);
  if (existing && isDiscountSessionActive(existing, now) && params.trigger !== 'carrito_abandonado') {
    return { session: existing, serverTime: now, verifiedByServer: false };
  }

  let discountPct = params.config.defaultDiscountPct;
  let label = getTriggerLabel(params.trigger);

  if (params.trigger === 'carrito_abandonado') {
    const cleanToken = (params.promoToken ?? '').trim().toUpperCase();
    if (!cleanToken) {
      return { session: null, serverTime: now, error: 'Token de recuperación inválido.', verifiedByServer: false };
    }
    const tokens = loadLocalRecoveryTokens();
    const matched = tokens.find((t) => t.token.toUpperCase() === cleanToken);
    if (matched) {
      if (matched.used || matched.expiresAt <= now) {
        return {
          session: null,
          serverTime: now,
          error: 'Este enlace promocional ya expiró o fue usado.',
          verifiedByServer: false,
        };
      }
      discountPct = matched.discountPct;
      label = matched.label || label;
      matched.used = true;
      saveLocalRecoveryTokens(tokens);
    } else if (/^REC-[A-F0-9]{6,16}$/.test(cleanToken)) {
      // Allow cross-device demo recovery link formatted by admin panel when Express DB is offline
      discountPct = params.config.defaultDiscountPct;
    } else {
      return {
        session: null,
        serverTime: now,
        error: 'Enlace promocional no reconocido.',
        verifiedByServer: false,
      };
    }
  } else if (params.trigger === 'ruleta' && params.config.wheelOptions.length > 0) {
    const allowed = params.config.wheelOptions;
    if (typeof params.requestedPct === 'number' && allowed.includes(params.requestedPct)) {
      discountPct = params.requestedPct;
    } else {
      discountPct = allowed[Math.floor(Math.random() * allowed.length)] ?? params.config.defaultDiscountPct;
    }
  }

  const durationMs = getPromoDurationMs(params.config);
  const newSession: UserDiscountSession = {
    sessionId: params.sessionId,
    discountPct: Math.max(1, Math.min(70, Math.round(discountPct))),
    promoCode: generateOpaqueId(params.trigger === 'carrito_abandonado' ? 'REC' : 'BIENV', 3),
    trigger: params.trigger,
    label,
    startedAt: now,
    expiresAt: now + durationMs,
    used: false,
  };

  const list = loadLocalDiscounts().filter((s) => s.sessionId !== params.sessionId);
  saveLocalDiscounts([newSession, ...list]);
  return { session: newSession, serverTime: now, verifiedByServer: false };
}

export async function validateCartCheckout(params: {
  items: CartItem[];
  catalog: ProductItem[];
  promoConfig: PromoConfig;
  activeSession: UserDiscountSession | null;
  sessionId: string;
  nowMs: number;
  redeem?: boolean;
}): Promise<CartPricingBreakdown> {
  // Never send prices from frontend — only productId & quantity + opaque sessionId.
  const payload = {
    sessionId: params.sessionId,
    redeem: Boolean(params.redeem),
    items: params.items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
    })),
  };

  const res = await fetchJsonWithTimeout('/api/pricing/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (res && res.ok) {
    try {
      const data = await res.json();
      if (data && typeof data.total === 'number' && typeof data.baseSubtotal === 'number') {
        if (params.redeem) {
          const list = loadLocalDiscounts().map((s) =>
            s.sessionId === params.sessionId ? { ...s, used: true } : s
          );
          saveLocalDiscounts(list);
        }
        return {
          items: Array.isArray(data.items) ? data.items : [],
          totalUnits: Number(data.totalUnits) || 0,
          baseSubtotal: Number(data.baseSubtotal) || 0,
          manualOfferSavings: Number(data.manualOfferSavings) || 0,
          personalDiscountPct: Number(data.personalDiscountPct) || 0,
          personalDiscountLabel: data.personalDiscountLabel ?? null,
          personalDiscountAmount: Number(data.personalDiscountAmount) || 0,
          volumeDiscountPct: Number(data.volumeDiscountPct) || 0,
          volumeDiscountAmount: Number(data.volumeDiscountAmount) || 0,
          total: Number(data.total) || 0,
          promoCode: data.promoCode ?? null,
          expiresAt: typeof data.expiresAt === 'number' ? data.expiresAt : null,
          verifiedByServer: true,
        };
      }
    } catch {
      // Fallback below
    }
  }

  const localBreakdown = computeCartPricingBreakdown(
    params.items,
    params.catalog,
    params.promoConfig,
    params.activeSession,
    params.nowMs,
    false
  );

  if (params.redeem && localBreakdown.personalDiscountAmount > 0 && params.activeSession) {
    const list = loadLocalDiscounts().map((s) =>
      s.sessionId === params.sessionId ? { ...s, used: true } : s
    );
    saveLocalDiscounts(list);
  }

  return localBreakdown;
}

export async function createAbandonedRecoveryLink(params: {
  config: PromoConfig;
  discountPct?: number;
  adminToken?: string | null;
}): Promise<{ token: string; url: string; expiresAt: number; discountPct: number }> {
  const pct = Math.max(
    1,
    Math.min(70, Math.round(params.discountPct ?? params.config.defaultDiscountPct))
  );

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.adminToken) headers.Authorization = `Bearer ${params.adminToken}`;

  const endpoint = params.adminToken ? '/api/admin/recovery-link' : '/api/pricing/abandoned-token';
  const res = await fetchJsonWithTimeout(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ discountPct: pct, label: 'Recuperación de carrito' }),
  });

  if (res && res.ok) {
    try {
      const data = await res.json();
      if (typeof data.token === 'string') {
        const originUrl = new URL(window.location.href);
        originUrl.search = '';
        originUrl.hash = '';
        originUrl.searchParams.set('promo', data.token);
        return {
          token: data.token,
          url: originUrl.toString(),
          expiresAt: Number(data.expiresAt) || Date.now() + getPromoDurationMs(params.config),
          discountPct: Number(data.discountPct) || pct,
        };
      }
    } catch {
      // Fallback below
    }
  }

  const token = generateOpaqueId('REC', 4);
  const now = Date.now();
  const expiresAt = now + getPromoDurationMs(params.config);
  const record: RecoveryLinkRecord = {
    token,
    discountPct: pct,
    label: 'Recuperación de carrito',
    createdAt: now,
    expiresAt,
    used: false,
  };
  saveLocalRecoveryTokens([record, ...loadLocalRecoveryTokens()]);

  const originUrl = new URL(window.location.href);
  originUrl.search = '';
  originUrl.hash = '';
  originUrl.searchParams.set('promo', token);
  return { token, url: originUrl.toString(), expiresAt, discountPct: pct };
}

export async function syncAdminCatalogToServer(
  products: ProductItem[],
  adminToken?: string | null
): Promise<void> {
  if (!adminToken) return;
  await fetchJsonWithTimeout('/api/admin/catalog-pricing', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      products: products.map((p) => ({
        id: p.id,
        title: p.title,
        priceFrom: p.priceFrom,
        offerPrice: p.offerPrice ?? null,
        aplicaPromoDinamica: p.aplicaPromoDinamica !== false,
        descuentoMaxPct: p.descuentoMaxPct ?? null,
        precioMinimo: p.precioMinimo ?? null,
      })),
    }),
  });
}

export async function syncAdminPromoConfigToServer(
  config: PromoConfig,
  adminToken?: string | null
): Promise<void> {
  saveLocalPromoConfig(config);
  if (!adminToken) return;
  await fetchJsonWithTimeout('/api/admin/promo-config', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ config }),
  });
}

export async function fetchAdminUserDiscounts(
  adminToken?: string | null
): Promise<UserDiscountSession[]> {
  if (adminToken) {
    const res = await fetchJsonWithTimeout('/api/admin/user-discounts', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res && res.ok) {
      try {
        const data = await res.json();
        if (Array.isArray(data.sessions)) {
          return data.sessions as UserDiscountSession[];
        }
      } catch {
        // Fallback below
      }
    }
  }
  return loadLocalDiscounts();
}
