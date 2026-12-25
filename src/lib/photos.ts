import { compressImageFile } from '../utils/imageCompress';
import { supabase } from './supabase';

/** Comprime la foto, la guarda en Supabase y devuelve solo su dirección. */
export async function uploadPhoto(file: File): Promise<string> {
  const blob = await (await fetch(await compressImageFile(file))).blob();
  const path = `${crypto.randomUUID()}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
  const bucket = supabase.storage.from('productos');
  const { error } = await bucket.upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
  if (error) throw new Error('No se pudo subir la foto. Revisa tu conexión y vuelve a entrar al panel.');
  return bucket.getPublicUrl(path).data.publicUrl;
}
