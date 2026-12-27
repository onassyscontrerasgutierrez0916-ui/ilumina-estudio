import { supabase } from './supabase';

export interface Sticker {
  code: string;
  expiresAt: string;
  redeemed: boolean;
}

const KEY = 'ilumina_sticker';
const DEVICE = 'ilumina_device';

/** Sticker vigente guardado en este dispositivo, si lo hay. */
export function readSticker(): Sticker | null {
  try {
    const s = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Sticker | null;
    return s && !s.redeemed && Date.parse(s.expiresAt) > Date.now() ? s : null;
  } catch {
    return null;
  }
}

/** El servidor entrega siempre el mismo sticker al mismo dispositivo. */
export async function claimSticker(): Promise<Sticker | null> {
  try {
    let device = window.localStorage.getItem(DEVICE);
    if (!device) {
      device = crypto.randomUUID();
      window.localStorage.setItem(DEVICE, device);
    }
    const { data, error } = await supabase.rpc('claim_sticker', { p_device: device });
    if (error || !data) return readSticker();
    window.localStorage.setItem(KEY, JSON.stringify(data));
    return readSticker();
  } catch {
    return null;
  }
}

export const stickerDate = (iso: string) =>
  new Date(iso).toLocaleDateString('es-DO', { day: 'numeric', month: 'long' });
