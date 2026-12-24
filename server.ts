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
