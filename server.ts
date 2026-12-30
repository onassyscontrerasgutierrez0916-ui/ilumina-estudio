import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS_PER_WINDOW = 8;
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 128;

interface StoredPasswordHash {
  salt: string;
  hash: string;
}

interface SessionEntry {
  expiresAt: number;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

// In-memory claimed admin password hash (used only when process.env.ADMIN_PASSWORD is unset).
// Always overridden if ADMIN_PASSWORD is configured in environment secrets.
let claimedAdminHash: StoredPasswordHash | null = null;
const activeSessions = new Map<string, SessionEntry>();
const loginAttempts = new Map<string, RateLimitEntry>();

function getEnvAdminPassword(): string | null {
  const value = process.env.ADMIN_PASSWORD;
  if (typeof value === 'string' && value.trim().length > 0) {
    return value;
  }
  return null;
}

function getAuthMode(): 'env' | 'claimed' | 'setup' {
  if (getEnvAdminPassword() !== null) return 'env';
  if (claimedAdminHash !== null) return 'claimed';
  return 'setup';
}

function hashPassword(password: string): Promise<StoredPasswordHash> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve({
        salt,
        hash: derivedKey.toString('hex'),
      });
    });
  });
}

function verifyPasswordHash(password: string, stored: StoredPasswordHash): Promise<boolean> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, stored.salt, 64, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      const expected = Buffer.from(stored.hash, 'hex');
      if (expected.length !== derivedKey.length) {
        resolve(false);
        return;
      }
      resolve(crypto.timingSafeEqual(expected, derivedKey));
    });
  });
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

async function verifyCurrentPassword(candidate: string): Promise<boolean> {
  const envPass = getEnvAdminPassword();
  if (envPass !== null) {
    return timingSafeStringEqual(candidate, envPass);
  }
  if (claimedAdminHash !== null) {
    return verifyPasswordHash(candidate, claimedAdminHash);
  }
  return false;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function pruneExpiredSessions() {
  const now = Date.now();
  for (const [token, session] of activeSessions.entries()) {
    if (session.expiresAt <= now) {
      activeSessions.delete(token);
    }
  }
}

function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  pruneExpiredSessions();
  const session = activeSessions.get(token);
  if (!session) return false;
  if (session.expiresAt <= Date.now()) {
    activeSessions.delete(token);
    return false;
  }
  return true;
}

function issueSessionToken(): string {
  pruneExpiredSessions();
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, { expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

function getClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim().length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(clientKey: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(clientKey);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_ATTEMPTS_PER_WINDOW) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedAttempt(clientKey: string) {
  const now = Date.now();
  const entry = loginAttempts.get(clientKey);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return;
  }
  entry.count += 1;
}

function clearFailedAttempts(clientKey: string) {
  loginAttempts.delete(clientKey);
}

function validateNewPassword(password: unknown): string | null {
  if (typeof password !== 'string') return 'Escribe una contraseña válida.';
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    return `La contraseña no puede superar los ${MAX_PASSWORD_LENGTH} caracteres.`;
  }
  return null;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/admin/status', (req: Request, res: Response) => {
    const mode = getAuthMode();
    const token = extractBearerToken(req);
    res.json({
      mode,
      configured: mode !== 'setup',
      authenticated: mode !== 'setup' && isTokenValid(token),
    });
  });

  app.post('/api/admin/setup', async (req: Request, res: Response) => {
    if (getAuthMode() !== 'setup') {
      res.status(409).json({
        error: 'El panel ya tiene una contraseña configurada.',
      });
      return;
    }

    const password = req.body?.password;
    const validationError = validateNewPassword(password);
    if (validationError) {
      res.status(400).json({ error: validationError });
      return;
    }

    try {
      const hashed = await hashPassword(password as string);
      // Double-check atomically after async scrypt
      if (getAuthMode() !== 'setup') {
        res.status(409).json({
          error: 'El panel ya tiene una contraseña configurada.',
        });
        return;
      }
      claimedAdminHash = hashed;
      const token = issueSessionToken();
      res.status(201).json({
        token,
        mode: 'claimed',
      });
    } catch {
      res.status(500).json({ error: 'No se pudo configurar la contraseña.' });
    }
  });

  app.post('/api/admin/login', async (req: Request, res: Response) => {
    const mode = getAuthMode();
    if (mode === 'setup') {
      res.status(409).json({
        error: 'Primero crea la contraseña del panel.',
      });
      return;
    }

    const clientKey = getClientKey(req);
    const rateCheck = checkRateLimit(clientKey);
    if (!rateCheck.allowed) {
      res.status(429).json({
        error: `Demasiados intentos. Espera ${Math.ceil(rateCheck.retryAfterSec / 60)} min e intenta de nuevo.`,
      });
      return;
    }

    const password = req.body?.password;
    if (typeof password !== 'string' || password.length === 0 || password.length > MAX_PASSWORD_LENGTH) {
      recordFailedAttempt(clientKey);
      res.status(401).json({ error: 'Contraseña incorrecta.' });
      return;
    }

    try {
      const ok = await verifyCurrentPassword(password);
      if (!ok) {
        recordFailedAttempt(clientKey);
        res.status(401).json({ error: 'Contraseña incorrecta.' });
        return;
      }

      clearFailedAttempts(clientKey);
      const token = issueSessionToken();
      res.json({ token, mode });
    } catch {
      res.status(500).json({ error: 'No se pudo verificar la contraseña.' });
    }
  });

  app.post('/api/admin/change-password', async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!isTokenValid(token)) {
      res.status(401).json({ error: 'Sesión inválida o expirada. Inicia sesión de nuevo.' });
      return;
    }

    if (getEnvAdminPassword() !== null) {
      res.status(403).json({
        error: 'La contraseña viene de ADMIN_PASSWORD en Secrets. Cámbiala desde la configuración del entorno.',
      });
      return;
    }

    const currentPassword = req.body?.currentPassword;
    const newPassword = req.body?.newPassword;

    if (typeof currentPassword !== 'string' || currentPassword.length === 0) {
      res.status(400).json({ error: 'Escribe tu contraseña actual.' });
      return;
    }

    const validationError = validateNewPassword(newPassword);
    if (validationError) {
      res.status(400).json({ error: validationError });
      return;
    }

    try {
      const ok = await verifyCurrentPassword(currentPassword);
      if (!ok) {
        res.status(401).json({ error: 'La contraseña actual no coincide.' });
        return;
      }

      claimedAdminHash = await hashPassword(newPassword as string);
      // Revoke other active sessions while keeping the caller signed in
      const newToken = issueSessionToken();
      activeSessions.clear();
      activeSessions.set(newToken, { expiresAt: Date.now() + SESSION_TTL_MS });

      res.json({ token: newToken, mode: 'claimed' });
    } catch {
      res.status(500).json({ error: 'No se pudo cambiar la contraseña.' });
    }
  });

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      activeSessions.delete(token);
    }
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Motor de Reglas de Precios Dinámicos (Server-Authoritative Anti-Tampering)
  // ---------------------------------------------------------------------------
  type PromoTrigger = 'primera_visita' | 'ruleta' | 'carrito_abandonado';

  interface ServerPromoConfig {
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

  interface ServerCatalogProduct {
    id: string;
    title: string;
    priceFrom: number;
    offerPrice: number | null;
    aplicaPromoDinamica: boolean;
    descuentoMaxPct: number | null;
    precioMinimo: number | null;
  }

  interface ServerDiscountSession {
    sessionId: string;
    discountPct: number;
    promoCode: string;
    trigger: PromoTrigger;
    label: string;
    startedAt: number;
    expiresAt: number;
    used: boolean;
  }

  interface ServerRecoveryToken {
    token: string;
    discountPct: number;
    label: string;
    createdAt: number;
    expiresAt: number;
    used: boolean;
  }

  let promoConfig: ServerPromoConfig = {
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

  const catalogPricing = new Map<string, ServerCatalogProduct>();
  const userDiscounts = new Map<string, ServerDiscountSession>();
  const recoveryTokens = new Map<string, ServerRecoveryToken>();

  const clampIntServer = (val: unknown, min: number, max: number, fallback: number): number => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  };

  const getDurationMs = (cfg: ServerPromoConfig): number => {
    return Math.max(60 * 1000, (cfg.durationHours * 60 + cfg.durationMinutes) * 60 * 1000);
  };

  const sanitizeServerConfig = (raw: unknown): ServerPromoConfig => {
    if (!raw || typeof raw !== 'object') return promoConfig;
    const input = raw as Partial<ServerPromoConfig>;
    const rawWheel = Array.isArray(input.wheelOptions) ? input.wheelOptions : promoConfig.wheelOptions;
    const wheelOptions = rawWheel.map((v) => clampIntServer(v, 1, 60, 10)).slice(0, 6);
    const msg =
      typeof input.message === 'string' && input.message.trim().length > 0
        ? input.message.trim().slice(0, 120)
        : promoConfig.message;
    return {
      enabled: typeof input.enabled === 'boolean' ? input.enabled : promoConfig.enabled,
      defaultDiscountPct: clampIntServer(input.defaultDiscountPct, 1, 70, promoConfig.defaultDiscountPct),
      durationHours: clampIntServer(input.durationHours, 0, 720, promoConfig.durationHours),
      durationMinutes: clampIntServer(input.durationMinutes, 0, 59, promoConfig.durationMinutes),
      message: msg,
      wheelEnabled: typeof input.wheelEnabled === 'boolean' ? input.wheelEnabled : promoConfig.wheelEnabled,
      wheelOptions: wheelOptions.length >= 2 ? wheelOptions : [5, 10, 15, 20],
      volumeDiscountEnabled:
        typeof input.volumeDiscountEnabled === 'boolean'
          ? input.volumeDiscountEnabled
          : promoConfig.volumeDiscountEnabled,
      volumeMinUnits: clampIntServer(input.volumeMinUnits, 2, 100, promoConfig.volumeMinUnits),
      volumeDiscountPct: clampIntServer(input.volumeDiscountPct, 1, 50, promoConfig.volumeDiscountPct),
      abandonedCartMinutes: clampIntServer(
        input.abandonedCartMinutes,
        1,
        10080,
        promoConfig.abandonedCartMinutes
      ),
    };
  };

  const getServerCode = (prefix: string, bytes = 3): string =>
    `${prefix}-${crypto.randomBytes(bytes).toString('hex').toUpperCase()}`;

  const getValidSession = (sessionId: string): ServerDiscountSession | null => {
    const s = userDiscounts.get(sessionId);
    if (!s || s.used) return null;
    if (s.expiresAt <= Date.now()) return null;
    return s;
  };

  const isTriggerLabel = (trigger: PromoTrigger): string => {
    if (trigger === 'ruleta') return 'Ruleta de bienvenida';
    if (trigger === 'carrito_abandonado') return 'Recuperación de carrito';
    return 'Bienvenida';
  };

  app.get('/api/pricing/config', (req: Request, res: Response) => {
    const headerSession = req.headers['x-promo-session'];
    const sessionId = typeof headerSession === 'string' ? headerSession.trim().slice(0, 64) : '';
    const session = sessionId ? getValidSession(sessionId) : null;
    res.json({
      config: promoConfig,
      session,
      serverTime: Date.now(),
    });
  });

  app.post('/api/pricing/activate', (req: Request, res: Response) => {
    const now = Date.now();
    if (!promoConfig.enabled) {
      res.status(409).json({
        error: 'Las promociones dinámicas están desactivadas.',
        serverTime: now,
      });
      return;
    }

    const rawSessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const sessionId =
      rawSessionId.length >= 8 && rawSessionId.length <= 64
        ? rawSessionId
        : getServerCode('SES', 8);

    const rawTrigger = req.body?.trigger;
    const trigger: PromoTrigger =
      rawTrigger === 'ruleta' || rawTrigger === 'carrito_abandonado'
        ? rawTrigger
        : 'primera_visita';

    const existing = getValidSession(sessionId);
    if (existing && trigger !== 'carrito_abandonado') {
      res.json({ session: existing, serverTime: now });
      return;
    }

    let discountPct = promoConfig.defaultDiscountPct;
    let label = isTriggerLabel(trigger);

    if (trigger === 'carrito_abandonado') {
      const rawToken = typeof req.body?.promoToken === 'string' ? req.body.promoToken.trim().toUpperCase() : '';
      const record = rawToken ? recoveryTokens.get(rawToken) : undefined;
      if (!record || record.used || record.expiresAt <= now) {
        res.status(400).json({
          error: 'Este enlace promocional no es válido, ya fue usado o expiró.',
          serverTime: now,
        });
        return;
      }
      discountPct = record.discountPct;
      label = record.label || label;
      record.used = true;
      recoveryTokens.set(rawToken, record);
    } else if (trigger === 'ruleta') {
      if (!promoConfig.wheelEnabled) {
        res.status(409).json({ error: 'La ruleta está desactivada.', serverTime: now });
        return;
      }
      const allowed = promoConfig.wheelOptions;
      // Pick server-authoritatively from configured wheel options
      discountPct = allowed[crypto.randomInt(0, allowed.length)] ?? promoConfig.defaultDiscountPct;
    }

    const newSession: ServerDiscountSession = {
      sessionId,
      discountPct: clampIntServer(discountPct, 1, 70, promoConfig.defaultDiscountPct),
      promoCode: getServerCode(trigger === 'carrito_abandonado' ? 'REC' : 'BIENV', 3),
      trigger,
      label,
      startedAt: now,
      expiresAt: now + getDurationMs(promoConfig),
      used: false,
    };
    userDiscounts.set(sessionId, newSession);

    res.status(201).json({
      session: newSession,
      serverTime: now,
    });
  });

  app.post('/api/pricing/abandoned-token', (req: Request, res: Response) => {
    const now = Date.now();
    if (!promoConfig.enabled) {
      res.status(409).json({ error: 'Promociones desactivadas.' });
      return;
    }
    const token = getServerCode('REC', 5);
    const expiresAt = now + getDurationMs(promoConfig);
    const record: ServerRecoveryToken = {
      token,
      discountPct: promoConfig.defaultDiscountPct,
      label: 'Recuperación de carrito',
      createdAt: now,
      expiresAt,
      used: false,
    };
    recoveryTokens.set(token, record);
    res.status(201).json(record);
  });

  app.post('/api/pricing/checkout', (req: Request, res: Response) => {
    const now = Date.now();
    const rawItems = req.body?.items;
    if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 100) {
      res.status(400).json({ error: 'Carrito inválido.' });
      return;
    }

    // Require authoritative catalog sync; reject if catalog is empty so prices cannot be forged
    if (catalogPricing.size === 0) {
      res.status(503).json({
        error: 'Catálogo de precios pendiente de sincronizar.',
        serverTime: now,
      });
      return;
    }

    const sessionId =
      typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim().slice(0, 64) : '';
    const redeem = Boolean(req.body?.redeem);
    const session = promoConfig.enabled && sessionId ? getValidSession(sessionId) : null;

    let totalUnits = 0;
    let baseSubtotal = 0;
    let manualOfferSavings = 0;
    let personalDiscountAmount = 0;
    let maxPersonalPct = 0;
    let subtotalAfterItems = 0;

    const lineItems: Array<{
      productId: string;
      title: string;
      quantity: number;
      unitBasePrice: number;
      unitEffectivePrice: number;
      minFloor: number;
      baseLineTotal: number;
      manualOfferLineSavings: number;
      personalDiscountLineSavings: number;
      personalDiscountPct: number;
      eligibleForDynamic: boolean;
    }> = [];

    for (const raw of rawItems) {
      const productId = typeof raw?.productId === 'string' ? raw.productId.trim() : '';
      const quantity = clampIntServer(raw?.quantity, 1, 5000, 0);
      if (!productId || quantity < 1) {
        res.status(400).json({ error: 'Producto o cantidad inválida.' });
        return;
      }
      const product = catalogPricing.get(productId);
      if (!product) {
        res.status(400).json({ error: `Producto no encontrado: ${productId}` });
        return;
      }

      const unitBasePrice = Math.max(0, Math.round(product.priceFrom));
      const baseLineTotal = unitBasePrice * quantity;
      totalUnits += quantity;
      baseSubtotal += baseLineTotal;

      const hasManualOffer =
        typeof product.offerPrice === 'number' &&
        Number.isFinite(product.offerPrice) &&
        product.offerPrice > 0 &&
        product.offerPrice < unitBasePrice;
      const manualUnit = hasManualOffer && product.offerPrice ? Math.round(product.offerPrice) : unitBasePrice;
      const minFloor =
        typeof product.precioMinimo === 'number' &&
        Number.isFinite(product.precioMinimo) &&
        product.precioMinimo > 0 &&
        product.precioMinimo < unitBasePrice
          ? Math.round(product.precioMinimo)
          : 0;

      let effectiveDynamicPct = 0;
      if (session && product.aplicaPromoDinamica) {
        const defaultCap =
          session.trigger === 'ruleta' && promoConfig.wheelOptions.length > 0
            ? Math.max(promoConfig.defaultDiscountPct, ...promoConfig.wheelOptions)
            : promoConfig.defaultDiscountPct;
        const cap =
          typeof product.descuentoMaxPct === 'number' && product.descuentoMaxPct > 0
            ? Math.min(70, product.descuentoMaxPct)
            : defaultCap;
        effectiveDynamicPct = Math.max(0, Math.min(session.discountPct, cap, 70));
      }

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

      let unitEffectivePrice = unitBasePrice;
      let manualLineSavings = 0;
      let personalLineSavings = 0;

      if (appliedDynamicPct > 0 && dynamicUnit <= manualUnit && dynamicUnit < unitBasePrice) {
        unitEffectivePrice = dynamicUnit;
        personalLineSavings = (unitBasePrice - dynamicUnit) * quantity;
        maxPersonalPct = Math.max(maxPersonalPct, appliedDynamicPct);
      } else if (hasManualOffer) {
        unitEffectivePrice = manualUnit;
        manualLineSavings = (unitBasePrice - manualUnit) * quantity;
      }

      manualOfferSavings += manualLineSavings;
      personalDiscountAmount += personalLineSavings;
      subtotalAfterItems += unitEffectivePrice * quantity;

      lineItems.push({
        productId: product.id,
        title: product.title,
        quantity,
        unitBasePrice,
        unitEffectivePrice,
        minFloor,
        baseLineTotal,
        manualOfferLineSavings: manualLineSavings,
        personalDiscountLineSavings: personalLineSavings,
        personalDiscountPct: personalLineSavings > 0 ? appliedDynamicPct : 0,
        eligibleForDynamic: product.aplicaPromoDinamica,
      });
    }

    let volumeDiscountPct = 0;
    let volumeDiscountAmount = 0;
    if (
      promoConfig.enabled &&
      promoConfig.volumeDiscountEnabled &&
      totalUnits >= promoConfig.volumeMinUnits &&
      subtotalAfterItems > 0
    ) {
      volumeDiscountPct = clampIntServer(promoConfig.volumeDiscountPct, 1, 50, 5);
      volumeDiscountAmount = lineItems.reduce((sum, line) => {
        const lineTotalAfterItem = line.unitEffectivePrice * line.quantity;
        const minLineTotal = line.minFloor > 0 ? line.minFloor * line.quantity : 0;
        const rawVol = Math.round((lineTotalAfterItem * volumeDiscountPct) / 100);
        const maxAllowed = Math.max(0, lineTotalAfterItem - minLineTotal);
        return sum + Math.min(rawVol, maxAllowed);
      }, 0);
    }

    const total = Math.max(0, subtotalAfterItems - volumeDiscountAmount);

    if (redeem && session && personalDiscountAmount > 0) {
      session.used = true;
      userDiscounts.set(session.sessionId, session);
    }

    res.json({
      items: lineItems,
      totalUnits,
      baseSubtotal,
      manualOfferSavings,
      personalDiscountPct: maxPersonalPct,
      personalDiscountLabel:
        personalDiscountAmount > 0 && session ? `${session.label} -${maxPersonalPct}%` : null,
      personalDiscountAmount,
      volumeDiscountPct,
      volumeDiscountAmount,
      total,
      promoCode: personalDiscountAmount > 0 && session ? session.promoCode : null,
      expiresAt: session && !session.used ? session.expiresAt : null,
      serverTime: now,
    });
  });

  app.put('/api/admin/promo-config', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!isTokenValid(token)) {
      res.status(401).json({ error: 'No autorizado.' });
      return;
    }
    promoConfig = sanitizeServerConfig(req.body?.config);
    res.json({ config: promoConfig, serverTime: Date.now() });
  });

  app.put('/api/admin/catalog-pricing', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!isTokenValid(token)) {
      res.status(401).json({ error: 'No autorizado.' });
      return;
    }
    const list = req.body?.products;
    if (!Array.isArray(list)) {
      res.status(400).json({ error: 'Lista de productos inválida.' });
      return;
    }
    catalogPricing.clear();
    for (const raw of list) {
      const id = typeof raw?.id === 'string' ? raw.id.trim() : '';
      const priceFrom = Number(raw?.priceFrom);
      if (!id || !Number.isFinite(priceFrom) || priceFrom <= 0) continue;
      catalogPricing.set(id, {
        id,
        title: typeof raw?.title === 'string' ? raw.title.slice(0, 140) : id,
        priceFrom: Math.round(priceFrom),
        offerPrice:
          typeof raw?.offerPrice === 'number' && Number.isFinite(raw.offerPrice) && raw.offerPrice > 0
            ? Math.round(raw.offerPrice)
            : null,
        aplicaPromoDinamica: raw?.aplicaPromoDinamica !== false,
        descuentoMaxPct:
          typeof raw?.descuentoMaxPct === 'number' &&
          Number.isFinite(raw.descuentoMaxPct) &&
          raw.descuentoMaxPct > 0
            ? Math.min(70, Math.round(raw.descuentoMaxPct))
            : null,
        precioMinimo:
          typeof raw?.precioMinimo === 'number' &&
          Number.isFinite(raw.precioMinimo) &&
          raw.precioMinimo > 0
            ? Math.round(raw.precioMinimo)
            : null,
      });
    }
    res.json({ count: catalogPricing.size });
  });

  app.get('/api/admin/user-discounts', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!isTokenValid(token)) {
      res.status(401).json({ error: 'No autorizado.' });
      return;
    }
    const sessions = Array.from(userDiscounts.values())
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, 100);
    res.json({ sessions, serverTime: Date.now() });
  });

  app.post('/api/admin/recovery-link', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (!isTokenValid(token)) {
      res.status(401).json({ error: 'No autorizado.' });
      return;
    }
    const now = Date.now();
    const discountPct = clampIntServer(
      req.body?.discountPct,
      1,
      70,
      promoConfig.defaultDiscountPct
    );
    const label =
      typeof req.body?.label === 'string' && req.body.label.trim()
        ? req.body.label.trim().slice(0, 60)
        : 'Recuperación de carrito';
    const recoveryCode = getServerCode('REC', 5);
    const record: ServerRecoveryToken = {
      token: recoveryCode,
      discountPct,
      label,
      createdAt: now,
      expiresAt: now + getDurationMs(promoConfig),
      used: false,
    };
    recoveryTokens.set(recoveryCode, record);
    res.status(201).json(record);
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'Ruta no encontrada.' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
