import type { OrderDesign, StoreOrder } from '../types';
import { supabase } from './supabase';

const BUCKET = 'disenos';

/** Sube el arte, la vista 3D y la foto original del cliente. Solo el administrador puede leerlos. */
export async function uploadDesign(
  title: string,
  files: { art: string | null; preview: string | null; photo: string | null }
): Promise<OrderDesign> {
  const folder = crypto.randomUUID();
  const upload = async (name: string, dataUrl: string | null) => {
    if (!dataUrl) return null;
    const blob = await (await fetch(dataUrl)).blob();
    const path = `${folder}/${name}.${blob.type.split('/')[1]?.replace('jpeg', 'jpg') ?? 'png'}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type });
    if (error) throw error;
    return path;
  };
  const [art, preview, photo] = await Promise.all([
    upload('arte-impresion', files.art),
    upload('vista-3d', files.preview),
    upload('foto-original', files.photo),
  ]);
  return { title, art, preview, photo };
}

export async function designUrl(path: string, download = false): Promise<string | null> {
  const { data } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 3600, download ? { download: path.split('/').pop() } : undefined);
  return data?.signedUrl ?? null;
}

export function deleteDesigns(designs: OrderDesign[]) {
  const paths = designs.flatMap((d) => [d.art, d.preview, d.photo]).filter((p): p is string => Boolean(p));
  return paths.length ? supabase.storage.from(BUCKET).remove(paths) : Promise.resolve();
}

async function readDesignFile(path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from(BUCKET).download(path);
  if (!data) return null;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(data);
  });
}

/** Recupera las imágenes en alta calidad antes de crear la ficha PDF. */
export async function withDesignFiles(order: StoreOrder): Promise<StoreOrder> {
  if (!order.designItems) return order;
  const designItems = await Promise.all(
    order.designItems.map(async (item) =>
      item.design
        ? {
            ...item,
            printFileDataUrl: await readDesignFile(item.design.art),
            originalImageDataUrl: await readDesignFile(item.design.photo),
          }
        : item
    )
  );
  return { ...order, designItems };
}
