import { jsPDF } from 'jspdf';
import type { OrderDesignItem, OrderStatus, ProductItem, StoreOrder, StoreSettings } from '../types';

const STATUS_LABELS: Record<OrderStatus, string> = {
  pendiente: 'Pendiente',
  en_proceso: 'En proceso',
  completado: 'Completado (Vendido)',
};

export function downloadDataUrlAsFile(dataUrl: string, fileName: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Matches an order item or legacy order summary string to a catalog product image.
 */
export function matchCatalogProduct(
  query: string,
  products: ProductItem[],
  productId?: string
): ProductItem | null {
  if (productId) {
    const byId = products.find((p) => p.id === productId);
    if (byId) return byId;
  }
  const q = normalizeText(query);
  if (!q) return null;

  const exact = products.find((p) => normalizeText(p.title) === q);
  if (exact) return exact;

  const contained = products.find((p) => {
    const title = normalizeText(p.title);
    return title.length > 2 && (q.includes(title) || title.includes(q));
  });
  if (contained) return contained;

  // Common Studio 3D keyword matching (cover/iphone/funda, termo/botella, taza)
  if (/iphone|cover|funda/.test(q)) {
    const found = products.find((p) => /llavero|cover|funda|accesorio/i.test(`${p.id} ${p.title}`));
    if (found) return found;
  }
  if (/taza|termo|botella|latte/.test(q)) {
    const found = products.find((p) => /taza|termo|botella/i.test(`${p.id} ${p.title}`));
    if (found) return found;
  }
  if (/gorra|cap/.test(q)) {
    const found = products.find((p) => /gorra/i.test(`${p.id} ${p.title}`));
    if (found) return found;
  }
  if (/camiseta|t-shirt|tshirt|polo|hoodie|sueter|uniforme/.test(q)) {
    const found = products.find((p) => /camiseta|polo|hoodie|uniforme/i.test(`${p.id} ${p.title}`));
    if (found) return found;
  }
  if (/dtf/.test(q)) {
    const found = products.find((p) => /dtf/i.test(`${p.id} ${p.title}`));
    if (found) return found;
  }
  if (/bordado/.test(q)) {
    const found = products.find((p) => /bordado/i.test(`${p.id} ${p.title}`));
    if (found) return found;
  }
  return null;
}

export function resolveOrderProductsForLegacy(
  order: StoreOrder,
  products: ProductItem[]
): ProductItem[] {
  const source = `${order.itemsSummary ?? ''}\n${order.designSpecs ?? ''}`;
  const matched: ProductItem[] = [];
  const seen = new Set<string>();

  const parts = source
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  for (const part of parts) {
    const prod = matchCatalogProduct(part, products);
    if (prod && !seen.has(prod.id)) {
      seen.add(prod.id);
      matched.push(prod);
    }
  }

  // Fallback full-text match against catalog titles
  if (matched.length === 0) {
    const normSource = normalizeText(source);
    for (const prod of products) {
      if (normSource.includes(normalizeText(prod.title)) && !seen.has(prod.id)) {
        seen.add(prod.id);
        matched.push(prod);
      }
    }
  }
  return matched;
}

/**
 * Compresses an artwork or mockup image slightly so it embeds reliably in orders
 * (Supabase JSONB + PDF) while keeping crisp printable detail.
 */
export function optimizeArtworkForOrder(
  dataUrl: string | null | undefined,
  maxDim = 1280,
  preserveTransparency = false
): Promise<string | null> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        if (!iw || !ih) {
          resolve(dataUrl);
          return;
        }
        const scale = Math.min(1, maxDim / Math.max(iw, ih));
        const cw = Math.max(1, Math.round(iw * scale));
        const ch = Math.max(1, Math.round(ih * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        if (!preserveTransparency) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, cw, ch);
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        if (preserveTransparency) {
          const png = canvas.toDataURL('image/png');
          if (png.length <= 420000) {
            resolve(png);
            return;
          }
          const jpgCanvas = document.createElement('canvas');
          jpgCanvas.width = cw;
          jpgCanvas.height = ch;
          const jCtx = jpgCanvas.getContext('2d');
          if (jCtx) {
            jCtx.fillStyle = '#FFFFFF';
            jCtx.fillRect(0, 0, cw, ch);
            jCtx.drawImage(img, 0, 0, cw, ch);
            resolve(jpgCanvas.toDataURL('image/jpeg', 0.86));
            return;
          }
          resolve(png);
        } else {
          resolve(canvas.toDataURL('image/jpeg', 0.86));
        }
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

function toAbsoluteUrl(src: string): string {
  if (src.startsWith('data:') || src.startsWith('blob:') || /^https?:\/\//i.test(src)) {
    return src;
  }
  if (typeof window === 'undefined') return src;
  try {
    return new URL(src, window.location.origin).href;
  } catch {
    return src;
  }
}

async function fetchAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

async function loadImageForPdf(
  rawSrc: string | null | undefined
): Promise<{ src: string; width: number; height: number; format: 'PNG' | 'JPEG' } | null> {
  if (!rawSrc) return null;
  const resolvedSrc = rawSrc.startsWith('data:')
    ? rawSrc
    : (await fetchAsDataUrl(toAbsoluteUrl(rawSrc))) ?? toAbsoluteUrl(rawSrc);

  return new Promise((resolve) => {
    const img = new Image();
    if (!resolvedSrc.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      if (!iw || !ih) {
        resolve(null);
        return;
      }
      // Composite transparent PNGs onto crisp white & scale gently so jsPDF always succeeds cleanly
      try {
        const maxSide = 1400;
        const scale = Math.min(1, maxSide / Math.max(iw, ih));
        const cw = Math.max(1, Math.round(iw * scale));
        const ch = Math.max(1, Math.round(ih * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          resolve({
            src: canvas.toDataURL('image/jpeg', 0.9),
            width: cw,
            height: ch,
            format: 'JPEG',
          });
          return;
        }
      } catch {
        // Canvas tainted or unavailable; fall through
      }
      if (resolvedSrc.startsWith('data:image/')) {
        const format = resolvedSrc.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
        resolve({ src: resolvedSrc, width: iw, height: ih, format });
        return;
      }
      resolve(null);
    };
    img.onerror = () => resolve(null);
    img.src = resolvedSrc;
  });
}

function slugifyFileName(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 42) || 'pedido'
  );
}

/**
 * Generates and downloads a print-ready A4 PDF ("Ficha Técnica para Diseñador")
 * containing order details, customization specs, product photos, 3D mockups, and artwork images.
 */
export async function exportOrderDesignerPdf(
  order: StoreOrder,
  settings: StoreSettings,
  catalogProducts: ProductItem[] = []
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth(); // 210
  const pageH = doc.internal.pageSize.getHeight(); // 297
  const margin = 14;
  const contentW = pageW - margin * 2; // 182
  const brandName = settings.storeName || 'Ilumina Estudio';

  const drawPageHeader = (subtitle: string) => {
    doc.setFillColor(11, 13, 18);
    doc.rect(0, 0, pageW, 28, 'F');

    doc.setFillColor(0, 168, 200);
    doc.rect(0, 28, pageW / 3, 2.2, 'F');
    doc.setFillColor(209, 17, 107);
    doc.rect(pageW / 3, 28, pageW / 3, 2.2, 'F');
    doc.setFillColor(255, 209, 59);
    doc.rect((pageW / 3) * 2, 28, pageW / 3, 2.2, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(brandName.toUpperCase(), margin, 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(203, 213, 225);
    doc.text(subtitle, margin, 19.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(152, 255, 0);
    doc.text(`#${order.id}`, pageW - margin, 12.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(203, 213, 225);
    doc.text(order.createdAt || '', pageW - margin, 19.5, { align: 'right' });
  };

  drawPageHeader('FICHA TÉCNICA PARA DISEÑADOR · PRODUCCIÓN');

  let y = 38;

  // Customer & Order Summary Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentW, 30, 3, 3, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('CLIENTE', margin + 5, y + 7);
  doc.text('ESTADO', margin + 82, y + 7);
  doc.text('ARTÍCULOS', margin + 125, y + 7);
  doc.text('TOTAL ESTIMADO', pageW - margin - 5, y + 7, { align: 'right' });

  doc.setTextColor(11, 13, 18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(order.customerName || 'Cliente', margin + 5, y + 13.5);
  doc.setFontSize(9.5);
  doc.text(STATUS_LABELS[order.status] ?? order.status, margin + 82, y + 13.5);
  doc.text(String(order.itemCount || 1), margin + 125, y + 13.5);
  doc.setTextColor(209, 17, 107);
  doc.text(
    `RD$${(order.totalEstimate || 0).toLocaleString('es-DO')}`,
    pageW - margin - 5,
    y + 13.5,
    { align: 'right' }
  );

  doc.setDrawColor(226, 232, 240);
  doc.line(margin + 5, y + 17.5, pageW - margin - 5, y + 17.5);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('RESUMEN:', margin + 5, y + 23.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const summaryLines = doc.splitTextToSize(order.itemsSummary || '—', contentW - 28);
  doc.text(summaryLines.slice(0, 2), margin + 22, y + 23.5);

  y += 38;

  const drawImageCard = (
    x: number,
    cardY: number,
    cardW: number,
    cardH: number,
    title: string,
    caption: string,
    dashed: boolean,
    imgData: { src: string; width: number; height: number; format: 'PNG' | 'JPEG' }
  ) => {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(dashed ? 209 : 203, dashed ? 17 : 213, dashed ? 107 : 225);
    if (dashed) doc.setLineDashPattern([2, 1.5], 0);
    else doc.setLineDashPattern([], 0);
    doc.roundedRect(x, cardY, cardW, cardH, 3, 3, 'FD');
    doc.setLineDashPattern([], 0);

    doc.setTextColor(11, 13, 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.text(title, x + 3.5, cardY + 6.2);

    const padX = 3.5;
    const topPad = 9.5;
    const bottomPad = 8.5;
    const boxW = cardW - padX * 2;
    const boxH = cardH - topPad - bottomPad;
    const ratio = imgData.width / imgData.height;

    let drawW = boxW;
    let drawH = boxW / ratio;
    if (drawH > boxH) {
      drawH = boxH;
      drawW = boxH * ratio;
    }
    const ix = x + padX + (boxW - drawW) / 2;
    const iy = cardY + topPad + (boxH - drawH) / 2;

    doc.setFillColor(255, 255, 255);
    doc.rect(ix, iy, drawW, drawH, 'F');
    try {
      doc.addImage(imgData.src, imgData.format, ix, iy, drawW, drawH, undefined, 'FAST');
    } catch {
      doc.setTextColor(148, 163, 184);
      doc.setFontSize(7.5);
      doc.text('Imagen no disponible', x + cardW / 2, cardY + cardH / 2, { align: 'center' });
    }

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text(caption, x + cardW / 2, cardY + cardH - 3.2, { align: 'center' });
  };

  // Build effective items list (including legacy orders matched from catalog products)
  let items: OrderDesignItem[] = order.designItems ? [...order.designItems] : [];

  if (items.length === 0) {
    const matchedProducts = resolveOrderProductsForLegacy(order, catalogProducts);
    if (matchedProducts.length > 0) {
      items = matchedProducts.map((prod) => ({
        productId: prod.id,
        productTitle: prod.title,
        option: prod.options[0] ?? 'Estándar',
        colorBase: prod.colorBaseOptions?.[0] ?? null,
        quantity: 1,
        unitLabel: prod.unitLabel,
        fileName: null,
        productImage: prod.image,
        previewDataUrl: null,
        printFileDataUrl: null,
        designSpecs: order.designSpecs ?? null,
        notes: prod.description,
      }));
    }
  }

  if (items.length > 0) {
    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];

      if (idx > 0) {
        doc.addPage();
        drawPageHeader(`FICHA TÉCNICA · ARTÍCULO ${idx + 1} DE ${items.length}`);
        y = 38;
      }

      // Item Header Banner
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(margin, y, contentW, 14, 2.5, 2.5, 'FD');

      doc.setTextColor(11, 13, 18);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text(`${idx + 1}. ${item.productTitle}`, margin + 5, y + 6.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105);
      const subParts = [
        `${item.quantity} ${item.unitLabel}`,
        item.option,
        item.colorBase ? `Base: ${item.colorBase}` : null,
        item.fileName ? `Archivo: ${item.fileName}` : null,
      ].filter(Boolean);
      doc.text(subParts.join('  ·  '), margin + 5, y + 11.5);
      y += 19;

      // Specs Card
      const specText = item.designSpecs || item.notes || '';
      if (specText) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(11, 13, 18);
        doc.text('ESPECIFICACIONES DE IMPRESIÓN', margin, y);
        y += 3;

        const specLines = specText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean);
        const wrapped: string[] = [];
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        for (const line of specLines) {
          wrapped.push(...doc.splitTextToSize(line, contentW - 10));
        }

        const boxH = Math.max(14, Math.min(82, wrapped.length * 4.6 + 7));
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(margin, y, contentW, boxH, 2.5, 2.5, 'FD');

        doc.setTextColor(30, 41, 59);
        let sy = y + 5.8;
        for (const line of wrapped) {
          if (sy > y + boxH - 3) break;
          doc.text(line, margin + 5, sy);
          sy += 4.6;
        }
        y += boxH + 7;
      }

      // Resolve product photo (explicit OR matched from catalog)
      const fallbackProd = matchCatalogProduct(
        item.productTitle,
        catalogProducts,
        item.productId
      );
      const rawProductImg = item.productImage || fallbackProd?.image || null;

      // Load all available images in parallel (including multi-angle 3D renders)
      const rawAngles = item.previewAngles ?? [];
      const [productInfo, previewInfo, originalInfo, printInfo, loadedAngles] =
        await Promise.all([
          loadImageForPdf(rawProductImg),
          loadImageForPdf(item.previewDataUrl),
          loadImageForPdf(item.originalImageDataUrl),
          loadImageForPdf(item.printFileDataUrl),
          Promise.all(
            rawAngles.map(async (v) => {
              const info = await loadImageForPdf(v.dataUrl);
              return info ? { label: v.label, info } : null;
            })
          ),
        ]);

      const validAngles = loadedAngles.filter(
        (
          a
        ): a is {
          label: string;
          info: { src: string; width: number; height: number; format: 'PNG' | 'JPEG' };
        } => Boolean(a)
      );

      const hasCustomImages = Boolean(
        validAngles.length > 0 || previewInfo || originalInfo || printInfo
      );

      // 1. Dedicated 2×2 multi-angle 3D grid when Studio 3D angles exist
      if (validAngles.length > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(11, 13, 18);
        doc.text('VISTAS 3D DESDE DISTINTOS ÁNGULOS', margin, y);
        y += 4;

        const gap = 5;
        const halfW = (contentW - gap) / 2;
        const rows = Math.ceil(validAngles.length / 2);
        const availForAngles = Math.max(88, pageH - y - 22);
        const rowH = Math.min(
          rows === 1 ? 66 : 52,
          (availForAngles - gap * (rows - 1)) / rows
        );

        for (let aIdx = 0; aIdx < validAngles.length; aIdx++) {
          const col = aIdx % 2;
          const row = Math.floor(aIdx / 2);
          const ax = margin + col * (halfW + gap);
          const ay = y + row * (rowH + gap);
          const angle = validAngles[aIdx];
          drawImageCard(
            ax,
            ay,
            halfW,
            rowH,
            `VISTA 3D · ${angle.label.toUpperCase()}`,
            `${angle.info.width}×${angle.info.height} px · Mockup`,
            false,
            angle.info
          );
        }
        y += rows * rowH + Math.max(0, rows - 1) * gap + 7;
      }

      // 2. Production artwork cards (original uploaded photo + flat sublimation print PNG)
      const cards: Array<{
        title: string;
        caption: string;
        dashed: boolean;
        data: { src: string; width: number; height: number; format: 'PNG' | 'JPEG' };
      }> = [];

      if (hasCustomImages) {
        if (validAngles.length === 0 && previewInfo) {
          cards.push({
            title: 'VISTA PREVIA 3D',
            caption: `${previewInfo.width}×${previewInfo.height} px · Mockup`,
            dashed: false,
            data: previewInfo,
          });
        }
        if (originalInfo) {
          cards.push({
            title: 'IMAGEN ORIGINAL DEL CLIENTE',
            caption: `${originalInfo.width}×${originalInfo.height} px · Foto subida`,
            dashed: false,
            data: originalInfo,
          });
        }
        if (printInfo) {
          cards.push({
            title: 'ARTE PLANO · SUBLIMACIÓN',
            caption: `${printInfo.width}×${printInfo.height} px · Área de impresión`,
            dashed: true,
            data: printInfo,
          });
        }
      } else if (productInfo) {
        cards.push({
          title: 'FOTO DEL PRODUCTO',
          caption: `${productInfo.width}×${productInfo.height} px · Catálogo`,
          dashed: false,
          data: productInfo,
        });
      }

      if (cards.length > 0) {
        // Start a fresh page if remaining height is too tight for readable print artwork
        if (pageH - y - 20 < 48) {
          doc.addPage();
          drawPageHeader(`ARCHIVOS DE PRODUCCIÓN · ARTÍCULO ${idx + 1}`);
          y = 38;
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(11, 13, 18);
        doc.text(
          validAngles.length > 0
            ? 'ARCHIVOS DE PRODUCCIÓN'
            : hasCustomImages
              ? 'IMÁGENES DE LA PERSONALIZACIÓN'
              : 'IMÁGENES DEL PRODUCTO',
          margin,
          y
        );
        y += 4;

        const availH = Math.max(46, pageH - y - 20);
        const gap = 5;

        if (cards.length === 1) {
          const cardH = Math.min(availH, validAngles.length > 0 ? 64 : 112);
          drawImageCard(
            margin,
            y,
            contentW,
            cardH,
            cards[0].title,
            cards[0].caption,
            cards[0].dashed,
            cards[0].data
          );
          y += cardH + 6;
        } else if (cards.length === 2) {
          const halfW = (contentW - gap) / 2;
          const cardH = Math.min(availH, validAngles.length > 0 ? 64 : 112);
          drawImageCard(
            margin,
            y,
            halfW,
            cardH,
            cards[0].title,
            cards[0].caption,
            cards[0].dashed,
            cards[0].data
          );
          drawImageCard(
            margin + halfW + gap,
            y,
            halfW,
            cardH,
            cards[1].title,
            cards[1].caption,
            cards[1].dashed,
            cards[1].data
          );
          y += cardH + 6;
        } else {
          const topH = Math.min(Math.max(54, availH * 0.48), 72);
          const halfW = (contentW - gap) / 2;
          drawImageCard(
            margin,
            y,
            halfW,
            topH,
            cards[0].title,
            cards[0].caption,
            cards[0].dashed,
            cards[0].data
          );
          drawImageCard(
            margin + halfW + gap,
            y,
            halfW,
            topH,
            cards[1].title,
            cards[1].caption,
            cards[1].dashed,
            cards[1].data
          );
          y += topH + gap;

          const bottomH = Math.min(Math.max(52, pageH - y - 20), 92);
          drawImageCard(
            margin,
            y,
            contentW,
            bottomH,
            cards[2].title,
            cards[2].caption,
            cards[2].dashed,
            cards[2].data
          );
          y += bottomH + 6;
        }
      } else if (validAngles.length === 0) {
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(margin, y, contentW, 20, 2.5, 2.5, 'FD');
        doc.setTextColor(100, 116, 139);
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(8.5);
        doc.text(
          'Este artículo no incluye imágenes adjuntas ni foto coincidente en el catálogo.',
          margin + 6,
          y + 11.5
        );
        y += 26;
      }
    }
  } else if (order.designSpecs) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(11, 13, 18);
    doc.text('ESPECIFICACIONES DEL DISEÑADOR', margin, y);
    y += 5;

    const lines = doc.splitTextToSize(order.designSpecs, contentW - 10);
    const boxH = Math.max(24, lines.length * 5.2 + 10);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentW, boxH, 3, 3, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(lines, margin + 5, y + 8);
  } else {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentW, 24, 3, 3, 'FD');
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      'Pedido estándar sin imágenes asociadas en el catálogo.',
      margin + 6,
      y + 13.5
    );
  }

  // Footer with page numbering across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageH - 13, pageW - margin, pageH - 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    const waText = settings.whatsappNumber ? ` · WhatsApp: ${settings.whatsappNumber}` : '';
    doc.text(`${brandName}${waText}`, margin, pageH - 8);
    doc.text(`Página ${p} de ${totalPages}`, pageW - margin, pageH - 8, { align: 'right' });
  }

  const fileName = `ficha-disenador-${slugifyFileName(order.customerName)}-${order.id.toLowerCase()}.pdf`;
  doc.save(fileName);
}
