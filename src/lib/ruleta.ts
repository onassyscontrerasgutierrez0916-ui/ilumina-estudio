export interface Spin {
  pct: number;
  spunAt: number;
  expiresAt: number;
}

export const OFFER_MS = 60 * 60 * 1000; // el premio dura 1 hora
export const RESPIN_MS = 24 * 60 * 60 * 1000; // un giro al día
export const PRIZES = [5, 10, 15, 5, 10, 15];
const KEY = 'ilumina_ruleta';

export function readSpin(now = Date.now()): Spin | null {
  try {
    const spin = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Spin | null;
    return spin && now - spin.spunAt < RESPIN_MS ? spin : null;
  } catch {
    return null;
  }
}

export function saveSpin(pct: number): Spin {
  const spunAt = Date.now();
  const spin = { pct, spunAt, expiresAt: spunAt + OFFER_MS };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(spin));
  } catch {
    // Sin almacenamiento el premio dura mientras la página siga abierta.
  }
  return spin;
}
