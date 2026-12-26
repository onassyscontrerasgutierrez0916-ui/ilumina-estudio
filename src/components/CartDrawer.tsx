import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, Download, FileText, Minus, Plus, Trash2, X } from 'lucide-react';
import { WHATSAPP_NUMBER } from '../data/iluminaData';
import { useFocusTrap } from '../hooks/useFocusTrap';
import type { CartItem } from '../types';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  whatsappNumber?: string;
  /** Foto de catálogo de cada producto, por id. */
  productImages?: Record<string, string | null | undefined>;
  onClose: () => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onAddNew: () => void;
  onRecordOrder?: (customerName: string, items: CartItem[], total: number) => void;
}

export function CartDrawer({
  open,
  items,
  whatsappNumber,
  onClose,
  onUpdateQty,
  onRemove,
  onClear,
  onAddNew,
  onRecordOrder,
  productImages,
}: CartDrawerProps) {
  const [zoomed, setZoomed] = useState<{ src: string; title: string } | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const drawerRef = useRef<HTMLElement | null>(null);
  const previewRef = useRef<HTMLTextAreaElement | null>(null);

  useFocusTrap(open, drawerRef, onClose);

  const estimatedTotal = useMemo(
    () => items.reduce((sum, item) => sum + item.priceFrom * item.quantity, 0),
    [items]
  );

  const triggerDownloadPng = (dataUrl: string, fileName: string) => {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const hasDownloadableDesigns = useMemo(
    () =>
      items.some((item) =>
        Boolean(item.printFileDataUrl || item.previewDataUrl || item.originalImageDataUrl)
      ),
    [items]
  );

  const whatsappMessage = useMemo(() => {
    const header = customerName.trim()
      ? `Hola Ilumina Estudio, soy ${customerName.trim()}. Quiero realizar este pedido:`
      : 'Hola Ilumina Estudio, quiero realizar este pedido:';

    const lines = items.map((item, idx) => {
      const specs = [item.option, item.colorBase ? `Color base: ${item.colorBase}` : null]
        .filter(Boolean)
        .join(' · ');
      const parts = [
        `${idx + 1}. ${item.productTitle} — ${item.quantity} ${item.unitLabel} (${specs}) · Ref. RD$${(item.priceFrom * item.quantity).toLocaleString('es-DO')}`,
      ];
      if (item.designSpecs) {
        parts.push(
          ...item.designSpecs
            .split('\n')
            .map((line) => `   • ${line}`)
        );
      } else {
        if (item.fileName) {
          parts.push(`   Diseño: ${item.fileName}`);
        }
        if (item.notes) {
          parts.push(`   Notas: ${item.notes}`);
        }
      }
      return parts.join('\n');
    });

    const attachmentNote = hasDownloadableDesigns
      ? '\n\n(Adjunto los archivos PNG descargados del diseño para producción.)'
      : '';

    return `${header}\n\n${lines.join('\n\n')}\n\nTotal estimado desde: RD$${estimatedTotal.toLocaleString('es-DO')}${attachmentNote}\nQuedo atento a confirmación de precio final y entrega.`;
  }, [items, customerName, estimatedTotal, hasDownloadableDesigns]);

  const whatsappHref = useMemo(() => {
    const encoded = encodeURIComponent(whatsappMessage);
    const digits = (whatsappNumber ?? WHATSAPP_NUMBER).replace(/[^\d]/g, '');
    return digits
      ? `https://wa.me/${digits}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
  }, [whatsappMessage, whatsappNumber]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(whatsappMessage);
      setCopyState('copied');
      window.setTimeout(() => setCopyState('idle'), 2400);
    } catch {
      if (previewRef.current) {
        previewRef.current.select();
      }
      setCopyState('error');
      window.setTimeout(() => setCopyState('idle'), 3000);
    }
  };

  return (
    <>
    {open && zoomed && (
      <button
        type="button"
        onClick={() => setZoomed(null)}
        aria-label="Cerrar imagen"
        className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-3 bg-black/85 p-5 cursor-zoom-out"
      >
        <img src={zoomed.src} alt={zoomed.title} className="max-h-[75dvh] max-w-full rounded-2xl bg-white object-contain" />
        <span className="text-sm font-semibold text-white">{zoomed.title}</span>
        <span className="text-xs text-white/70">Toca para cerrar</span>
      </button>
    )}
    <AnimatePresence>
      {open && (
        <motion.div
          key="cart-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
          className="fixed inset-0 z-50 flex justify-end pt-[env(safe-area-inset-top,0px)] bg-[#0F1623]/45 backdrop-blur-[1px]"
          onClick={onClose}
        >
          <motion.aside
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-drawer-title"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.5, ease: [0.32, 0.72, 0, 1] }}
            className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl border-l border-gray-200 focus:outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h2
                  id="cart-drawer-title"
                  className="font-display text-lg font-bold text-[#0F1623]"
                >
                  Tu pedido
                </h2>
                <p className="text-xs text-[#475467]">
                  {items.length === 0
                    ? 'Aún no has agregado productos'
                    : `${items.length} ${items.length === 1 ? 'producto listo' : 'productos listos'} para cotizar`}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar carrito"
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-[#0F1623] transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center py-12">
                  <div className="mb-5 flex items-center gap-2" aria-hidden="true">
                    <span className="h-5 w-5 rounded-full bg-[#00A8C8]" />
                    <span className="h-5 w-5 rounded-full bg-[#EE3B88]" />
                    <span className="h-5 w-5 rounded-full bg-[#FFD13B]" />
                  </div>
                  <p className="font-display text-lg font-bold text-[#0F1623]">
                    El carrito está vacío
                  </p>
                  <p className="mt-1.5 max-w-[26ch] text-sm text-[#475467]">
                    Elige un producto y sube tu diseño para armar el pedido en segundos.
                  </p>
                  <button
                    type="button"
                    onClick={onAddNew}
                    className="mt-6 inline-flex h-11 items-center justify-center rounded-md bg-[#C91E6A] px-5 text-sm font-semibold text-white hover:bg-[#A91657] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Subir mi diseño
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {items.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-xl border border-gray-200 bg-[#FAFAFB] p-4"
                    >
                      <div className="flex items-start gap-3">
                        {(item.previewDataUrl ?? productImages?.[item.productId]) ? (
                          <button
                            type="button"
                            onClick={() =>
                              setZoomed({
                                src: (item.previewDataUrl ?? productImages?.[item.productId])!,
                                title: item.productTitle,
                              })
                            }
                            aria-label={`Ver imagen de ${item.productTitle}`}
                            className="shrink-0 cursor-zoom-in transition-transform duration-100 active:scale-95"
                          >
                            <img
                              src={(item.previewDataUrl ?? productImages?.[item.productId])!}
                              alt={item.productTitle}
                              className="h-20 w-20 rounded-lg border border-gray-200 bg-white object-cover"
                            />
                          </button>
                        ) : (
                          <div
                            className="flex h-20 w-20 items-center justify-center rounded-lg shrink-0 text-[#0F1623]"
                            style={{ backgroundColor: item.colorHex }}
                          >
                            <FileText className="h-5 w-5" aria-hidden="true" />
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[#0F1623] leading-snug">
                              {item.productTitle}
                            </h3>
                            <button
                              type="button"
                              onClick={() => onRemove(item.id)}
                              aria-label={`Eliminar ${item.productTitle}`}
                              className="rounded p-1.5 text-gray-400 hover:bg-gray-200/70 hover:text-gray-800 cursor-pointer"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="mt-0.5 text-xs text-[#475467]">
                            {item.option}
                            {item.colorBase ? ` · ${item.colorBase}` : ''}
                            {item.fileName ? ` · ${item.fileName}` : ''}
                          </p>
                          {item.notes && !item.designSpecs && (
                            <p className="mt-1.5 text-xs text-[#344054]">{item.notes}</p>
                          )}

                          {/* Designer-ready technical specification sheet with multi-angle 3D views */}
                          {(item.designSpecs ||
                            (item.previewAngles && item.previewAngles.length > 0) ||
                            item.previewDataUrl ||
                            item.printFileDataUrl ||
                            item.originalImageDataUrl) && (
                            <details
                              open={Boolean(
                                (item.previewAngles && item.previewAngles.length > 0) ||
                                  item.previewDataUrl ||
                                  item.printFileDataUrl ||
                                  item.originalImageDataUrl
                              )}
                              className="mt-2 rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-[11px] text-[#344054]"
                            >
                              <summary className="cursor-pointer font-bold text-[#0F1623] select-none flex items-center justify-between gap-2">
                                <span>Ficha técnica para diseñador</span>
                                {((item.previewAngles && item.previewAngles.length > 0) ||
                                  item.previewDataUrl ||
                                  item.printFileDataUrl ||
                                  item.originalImageDataUrl) && (
                                  <span className="text-[10px] font-semibold text-[#D1116B]">
                                    Ver imágenes
                                  </span>
                                )}
                              </summary>

                              {item.previewAngles && item.previewAngles.length > 0 && (
                                <div className="mt-2 space-y-1">
                                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#475467]">
                                    Vistas 3D ({item.previewAngles.length} ángulos)
                                  </p>
                                  <div className="grid grid-cols-2 gap-1.5">
                                    {item.previewAngles.map((angle, aIdx) => (
                                      <figure
                                        key={`${item.id}-angle-${aIdx}`}
                                        className="rounded-md border border-gray-200 bg-[#FAFAFB] p-1"
                                      >
                                        <img
                                          src={angle.dataUrl}
                                          alt={`${item.productTitle} — ${angle.label}`}
                                          className="h-24 w-full rounded bg-white object-contain"
                                        />
                                        <figcaption className="mt-1 flex items-center justify-between gap-1 px-0.5 text-[10px] font-semibold text-[#344054]">
                                          <span className="truncate">{angle.label}</span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              triggerDownloadPng(
                                                angle.dataUrl,
                                                `vista-${item.id}-${aIdx + 1}.jpg`
                                              )
                                            }
                                            aria-label={`Descargar vista ${angle.label}`}
                                            className="text-[#D1116B] hover:text-[#A91657] cursor-pointer shrink-0"
                                          >
                                            <Download className="h-3 w-3" aria-hidden="true" />
                                          </button>
                                        </figcaption>
                                      </figure>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {((!(item.previewAngles && item.previewAngles.length > 0) &&
                                item.previewDataUrl) ||
                                item.originalImageDataUrl ||
                                item.printFileDataUrl) && (
                                <div className="mt-2 grid grid-cols-2 gap-1.5">
                                  {!(item.previewAngles && item.previewAngles.length > 0) &&
                                    item.previewDataUrl && (
                                      <figure className="rounded-md border border-gray-200 bg-[#FAFAFB] p-1">
                                        <img
                                          src={item.previewDataUrl}
                                          alt={`Vista previa 3D de ${item.productTitle}`}
                                          className="h-24 w-full rounded bg-white object-contain"
                                        />
                                        <figcaption className="mt-1 text-center text-[10px] font-semibold text-[#344054]">
                                          Vista previa 3D
                                        </figcaption>
                                      </figure>
                                    )}
                                  {item.originalImageDataUrl && (
                                    <figure className="rounded-md border border-gray-200 bg-[#FAFAFB] p-1">
                                      <img
                                        src={item.originalImageDataUrl}
                                        alt={`Foto subida para ${item.productTitle}`}
                                        className="h-24 w-full rounded bg-white object-cover"
                                      />
                                      <figcaption className="mt-1 text-center text-[10px] font-semibold text-[#344054]">
                                        Foto subida
                                      </figcaption>
                                    </figure>
                                  )}
                                  {item.printFileDataUrl && (
                                    <figure
                                      className={`rounded-md border border-dashed border-[#D1116B]/60 bg-[#FAFAFB] p-1 ${
                                        item.originalImageDataUrl ? '' : 'col-span-2'
                                      }`}
                                    >
                                      <img
                                        src={item.printFileDataUrl}
                                        alt={`Arte plano de sublimación de ${item.productTitle}`}
                                        className="h-24 w-full rounded bg-white object-contain"
                                      />
                                      <figcaption className="mt-1 text-center text-[10px] font-semibold text-[#D1116B]">
                                        Arte plano · Sublimación
                                      </figcaption>
                                    </figure>
                                  )}
                                </div>
                              )}

                              {item.designSpecs && (
                                <pre className="mt-2 whitespace-pre-wrap font-sans leading-relaxed text-[11px] text-[#475467]">
                                  {item.designSpecs}
                                </pre>
                              )}
                            </details>
                          )}

                          {/* Direct PNG downloads so customer & designer have print-ready files */}
                          {(item.printFileDataUrl ||
                            item.previewDataUrl ||
                            item.originalImageDataUrl) && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                              {item.printFileDataUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    triggerDownloadPng(
                                      item.printFileDataUrl!,
                                      `arte-impresion-${item.id}.png`
                                    )
                                  }
                                  className="inline-flex h-7 items-center gap-1 rounded-md bg-[#D1116B] px-2.5 text-[11px] font-bold text-white hover:bg-[#B80F5E] transition-colors cursor-pointer"
                                >
                                  <Download className="h-3 w-3" aria-hidden="true" />
                                  <span>Arte PNG</span>
                                </button>
                              )}
                              {item.previewDataUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    triggerDownloadPng(
                                      item.previewDataUrl!,
                                      `vista-3d-${item.id}.png`
                                    )
                                  }
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-gray-300 bg-white px-2.5 text-[11px] font-bold text-[#0F1623] hover:bg-gray-50 transition-colors cursor-pointer"
                                >
                                  <Download className="h-3 w-3" aria-hidden="true" />
                                  <span>{item.printFileDataUrl ? 'Vista 3D PNG' : 'Descargar PNG'}</span>
                                </button>
                              )}
                              {item.originalImageDataUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    triggerDownloadPng(
                                      item.originalImageDataUrl!,
                                      `foto-original-${item.id}.png`
                                    )
                                  }
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-gray-300 bg-white px-2.5 text-[11px] font-bold text-[#0F1623] hover:bg-gray-50 transition-colors cursor-pointer"
                                >
                                  <Download className="h-3 w-3" aria-hidden="true" />
                                  <span>Foto original</span>
                                </button>
                              )}
                            </div>
                          )}

                          <div className="mt-3 flex items-center justify-between gap-3">
                            <div className="inline-flex items-center rounded-lg border border-gray-300 bg-white">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, -1)}
                                disabled={item.quantity <= 1}
                                aria-label="Reducir cantidad"
                                className="inline-flex h-8 w-8 items-center justify-center text-gray-600 hover:text-[#0F1623] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="px-2.5 text-xs font-semibold tabular-nums text-[#0F1623]">
                                {item.quantity} {item.unitLabel}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, 1)}
                                aria-label="Aumentar cantidad"
                                className="inline-flex h-8 w-8 items-center justify-center text-gray-600 hover:text-[#0F1623] cursor-pointer"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}

                  <div className="pt-2">
                    <label
                      htmlFor="cart-customer-name"
                      className="block text-xs font-medium text-[#344054]"
                    >
                      Tu nombre (opcional para el mensaje)
                    </label>
                    <input
                      id="cart-customer-name"
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Ej. Carlos Pérez"
                      className="mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-[#0F1623] placeholder:text-gray-400 focus:border-[#007A94] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="whatsapp-preview"
                      className="block text-xs font-medium text-[#344054] mb-1.5"
                    >
                      Resumen listo para WhatsApp
                    </label>
                    <textarea
                      ref={previewRef}
                      id="whatsapp-preview"
                      readOnly
                      rows={5}
                      value={whatsappMessage}
                      className="w-full resize-none rounded-lg border border-gray-200 bg-gray-50 p-3 font-sans text-xs leading-relaxed text-[#344054] focus:border-[#007A94] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {items.length > 0 && (
              <div className="border-t border-gray-200 bg-[#FAFAFB] px-6 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] space-y-2.5">
                <div className="flex items-baseline justify-between text-sm pb-1">
                  <span className="text-[#475467]">Estimado desde</span>
                  <span className="font-display text-lg font-extrabold tabular-nums text-[#0B0D12]">
                    RD${estimatedTotal.toLocaleString('es-DO')}
                  </span>
                </div>

                {hasDownloadableDesigns && (
                  <p className="rounded-lg border border-[#D1116B]/20 bg-[#FCE7F1]/55 px-3 py-2 text-[11px] font-medium leading-snug text-[#7A0E42]">
                    Descarga tu <strong>Arte PNG</strong> y <strong>Vista 3D PNG</strong> arriba y adjúntalos al enviar por WhatsApp para que el diseñador lo imprima exacto.
                  </p>
                )}

                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (onRecordOrder && items.length > 0) {
                      onRecordOrder(customerName.trim() || 'Cliente web', items, estimatedTotal);
                    }
                  }}
                  className="flex h-11 w-full items-center justify-center rounded-full bg-[#16A34A] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#15803D] whitespace-nowrap"
                >
                  Enviar por WhatsApp
                </a>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="flex h-9 flex-1 items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-3 text-xs font-medium text-[#0F1623] hover:bg-gray-50 whitespace-nowrap cursor-pointer"
                  >
                    {copyState === 'copied' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#007A94]" aria-hidden="true" />
                        <span>Mensaje copiado</span>
                      </>
                    ) : copyState === 'error' ? (
                      <span>Texto seleccionado para copiar</span>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copiar pedido</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onClear}
                    className="h-9 rounded-md border border-gray-200 bg-white px-3 text-xs font-medium text-gray-600 hover:bg-gray-50 hover:text-[#0F1623] whitespace-nowrap cursor-pointer"
                  >
                    Vaciar
                  </button>
                </div>

                <p className="text-center text-[11px] text-[#475467]">
                  Revisamos tu archivo y te confirmamos prueba digital y precio antes de imprimir.
                </p>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
}
