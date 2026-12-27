import { compressImageFile } from '../utils/imageCompress';
import { supabase } from './supabase';

async function put(file: File, name: string, maxSide: number, quality: number): Promise<string> {
  const blob = await (await fetch(await compressImageFile(file, maxSide, quality))).blob();
  const path = `${name}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
  const bucket = supabase.storage.from('productos');
  const { error } = await bucket.upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
  if (error) throw new Error('No se pudo subir la foto. Revisa tu conexión y vuelve a entrar al panel.');
  return bucket.getPublicUrl(path).data.publicUrl;
}

/** Guarda una versión nítida para la tienda y otra grande para el zoom. */
export async function uploadPhoto(file: File): Promise<string> {
  const id = `${crypto.randomUUID()}-v2`;
  await put(file, `${id}-hd`, 2400, 0.9);
  return put(file, id, 1200, 0.88);
}

/** Dirección de la versión grande; las fotos antiguas no la tienen. */
export const hdPhoto = (url: string) => url.replace(/-v2\.(webp|jpg)$/, '-v2-hd.$1');
