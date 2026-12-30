import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { Check, Clock, Copy, Download, FileText, Minus, Plus, Tag, Trash2, X } from 'lucide-react';
import { WHATSAPP_NUMBER } from '../data/iluminaData';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { validateCartCheckout } from '../lib/promoApi';
import type { CartItem, ProductItem, PromoConfig, UserDiscountSession } from '../types';
import {
  computeCartPricingBreakdown,
  computeProductPrice,
  DEFAULT_PROMO_CONFIG,
  formatCountdown,
  formatDiscountSummaryText,
  formatRdPrice,
} from '../utils/pricing';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  products?: ProductItem[];
  promoConfig?: PromoConfig;
  activeDiscountSession?: UserDiscountSession | null;
  promoSessionId?: string;
  nowMs?: number;
  whatsappNumber?: string;
  /** Foto de catálogo de cada producto, por id. */
  productImages?: Record<string, string | null | undefined>;
  onClose: () => void;
  onUpdateQty: (id: string, delta: number) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onAddNew: () => void;
  onRecordOrder?: (
    customerName: string,
    items: CartItem[],
    total: number,
    discountSummary?: string | null
  ) => void;
}

export function CartDrawer({
  open,
  items,
  products = [],
  promoConfig = DEFAULT_PROMO_CONFIG,
  activeDiscountSession = null,
  promoSessionId = '',
  nowMs = Date.now(),
  whatsappNumber,
  productImages,
  onClose,
  onUpdateQty,
  onRemove,
  onClear,
  onAddNew,
  onRecordOrder,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const [confirmClear, setConfirmClear] = useState(false);
  const drawerRef = useRef<HTMLElement | null>(null);
  const previewRef = useRef<HTMLTextAreaElement | null>(null);
  const dragControls = useDragControls();
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useFocusTrap(open, drawerRef, onClose);

  useEffect(() => {
    if (!open || items.length === 0) {
      setConfirmClear(false);
    }
  }, [open, items.length]);

  const breakdown = useMemo(
    () =>
      computeCartPricingBreakdown(
        items,
        products,
        promoConfig,
        activeDiscountSession,
        nowMs,
        false
      ),
    [items, products, promoConfig, activeDiscountSession, nowMs]
  );

  const estimatedTotal = breakdown.total;
  const remainingPromoMs =
    breakdown.expiresAt && breakdown.expiresAt > nowMs ? breakdown.expiresAt - nowMs : 0;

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
      const matchedProduct = products.find((p) => p.id === item.productId);
      const baseLineTotal = item.priceFrom * item.quantity;
      let priceFragment = `Precio base ${formatRdPrice(baseLineTotal)}`;
      if (matchedProduct) {
        const pInfo = computeProductPrice(matchedProduct, promoConfig, activeDiscountSession, nowMs);
        if (pInfo.hasDiscount) {
          const discountedLineTotal = pInfo.finalPrice * item.quantity;
          priceFragment = `Base ${formatRdPrice(baseLineTotal)} → Con -${pInfo.discountPct}%: ${formatRdPrice(discountedLineTotal)}`;
        }
      }
      const parts = [
        `${idx + 1}. ${item.productTitle} — ${item.quantity} ${item.unitLabel} (${specs}) · ${priceFragment}`,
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

    const pricingLines: string[] = [
      `Subtotal (precio base): ${formatRdPrice(breakdown.baseSubtotal)}`,
    ];
    if (breakdown.manualOfferSavings > 0) {
      pricingLines.push(`Descuento de catálogo: -${formatRdPrice(breakdown.manualOfferSavings)}`);
    }
    if (breakdown.personalDiscountAmount > 0 && breakdown.personalDiscountLabel) {
      const codeTxt = breakdown.promoCode ? ` (${breakdown.promoCode})` : '';
      pricingLines.push(
        `Descuento personalizado (${breakdown.personalDiscountLabel})${codeTxt}: -${formatRdPrice(breakdown.personalDiscountAmount)}`
      );
    }
    if (breakdown.volumeDiscountAmount > 0) {
      pricingLines.push(
        `Descuento por volumen (${breakdown.totalUnits}+ u. -${breakdown.volumeDiscountPct}%): -${formatRdPrice(breakdown.volumeDiscountAmount)}`
      );
    }
    pricingLines.push(`Total a pagar: ${formatRdPrice(estimatedTotal)}`);

    const attachmentNote = hasDownloadableDesigns
      ? '\n\n(Adjunto los archivos PNG descargados del diseño para producción.)'
      : '';

    return `${header}\n\n${lines.join('\n\n')}\n\n${pricingLines.join('\n')}${attachmentNote}\nQuedo atento a confirmación de precio final y entrega.`;
  }, [
    items,
    products,
    promoConfig,
    activeDiscountSession,
    nowMs,
    customerName,
    estimatedTotal,
    hasDownloadableDesigns,
    breakdown,
  ]);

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
    <AnimatePresence>
      {open && (
        <motion.div
          key="cart-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
          className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-center sm:justify-end bg-[#0F1623]/48 backdrop-blur-[3px]"
          onClick={onClose}
        >
          <motion.aside
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cart-drawer-title"
            drag={isMobileViewport ? 'y' : false}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.55 }}
            onDragEnd={(_, info) => {
              if (isMobileViewport && (info.offset.y > 100 || info.velocity.y > 520)) {
                onClose();
              }
            }}
            initial={isMobileViewport ? { y: '100%' } : { x: '100%' }}
            animate={isMobileViewport ? { y: 0 } : { x: 0 }}
            exit={isMobileViewport ? { y: '100%' } : { x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="b-shadow-lg flex max-h-[92dvh] sm:max-h-none sm:h-full w-full max-w-md flex-col rounded-t-[32px] sm:rounded-none bg-white border-t sm:border-t-0 sm:border-l border-gray-200 focus:outline-none overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile drag handle to swipe sheet closed */}
            <div
              onPointerDown={(e) => {
                if (isMobileViewport) dragControls.start(e);
              }}
              className="flex flex-col cursor-grab active:cursor-grabbing sm:cursor-default touch-none select-none"
            >
              <span
                aria-hidden="true"
                className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-gray-300 sm:hidden"
              />
              <div className="flex items-center justify-between border-b border-gray-200 px-5 sm:px-6 py-3.5 sm:py-4">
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
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full text-gray-500 hover:bg-gray-100 hover:text-[#0F1623] transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5">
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
                          <img
                            src={(item.previewDataUrl ?? productImages?.[item.productId])!}
                            alt={item.fileName || item.productTitle}
                            className="img-edge h-14 w-14 rounded-lg bg-white object-contain shrink-0"
                          />
                        ) : (
                          <div
                            className="flex h-14 w-14 items-center justify-center rounded-lg shrink-0 text-[#0F1623]"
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
                              className="inline-flex h-11 w-11 sm:h-8 sm:w-8 -mr-2 -mt-2 sm:m-0 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-200/70 hover:text-gray-800 cursor-pointer"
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
                              <summary className="min-h-[40px] sm:min-h-0 cursor-pointer font-bold text-[#0F1623] select-none flex items-center justify-between gap-2 py-1 sm:py-0">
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
                                          className="img-edge h-24 w-full rounded bg-white object-contain"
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
                                            className="inline-flex h-10 w-10 sm:h-7 sm:w-7 items-center justify-center rounded-md text-[#D1116B] hover:bg-[#FCE7F1] hover:text-[#A91657] cursor-pointer shrink-0"
                                          >
                                            <Download className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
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
                                          className="img-edge h-24 w-full rounded bg-white object-contain"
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
                                        className="img-edge h-24 w-full rounded bg-white object-cover"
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
                                        className="img-edge h-24 w-full rounded bg-white object-contain"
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
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              {item.printFileDataUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    triggerDownloadPng(
                                      item.printFileDataUrl!,
                                      `arte-impresion-${item.id}.png`
                                    )
                                  }
                                  className="inline-flex h-11 sm:h-8 items-center gap-1.5 rounded-md bg-[#D1116B] px-3 text-xs sm:text-[11px] font-bold text-white hover:bg-[#B80F5E] transition-colors cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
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
                                  className="inline-flex h-11 sm:h-8 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 text-xs sm:text-[11px] font-bold text-[#0F1623] hover:bg-gray-50 transition-colors cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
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
                                  className="inline-flex h-11 sm:h-8 items-center gap-1.5 rounded-md border border-gray-300 bg-white px-3 text-xs sm:text-[11px] font-bold text-[#0F1623] hover:bg-gray-50 transition-colors cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5 sm:h-3 sm:w-3" aria-hidden="true" />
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
                                className="inline-flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center text-gray-600 hover:text-[#0F1623] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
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
                                className="inline-flex h-11 w-11 sm:h-8 sm:w-8 items-center justify-center text-gray-600 hover:text-[#0F1623] cursor-pointer"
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
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-base sm:text-sm text-[#0F1623] placeholder:text-gray-400 focus:border-[#007A94] focus:outline-none"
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
                      className="w-full resize-none rounded-lg border border-gray-200 bg-gray-50 p-3 font-sans text-base sm:text-xs leading-relaxed text-[#344054] focus:border-[#007A94] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>

            {items.length > 0 && (
              <div className="safe-pb border-t border-gray-200 bg-[#FAFAFB] px-5 sm:px-6 pt-4 space-y-2.5">
                {remainingPromoMs > 0 && breakdown.personalDiscountAmount > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[#FCE7F1]/75 px-3 py-1.5 text-[11px] font-bold text-[#960D50]">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{breakdown.promoCode ?? 'Promo activa'}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>{formatCountdown(remainingPromoMs)}</span>
                    </span>
                  </div>
                )}

                <div className="space-y-1 text-xs">
                  <div className="flex items-center justify-between text-[#475467]">
                    <span>Subtotal (precio base)</span>
                    <span className="tabular-nums font-medium">
                      {formatRdPrice(breakdown.baseSubtotal)}
                    </span>
                  </div>
                  {breakdown.manualOfferSavings > 0 && (
                    <div className="flex items-center justify-between text-[#007A94]">
                      <span>Descuento de catálogo</span>
                      <span className="tabular-nums font-bold">
                        -{formatRdPrice(breakdown.manualOfferSavings)}
                      </span>
                    </div>
                  )}
                  {breakdown.personalDiscountAmount > 0 && breakdown.personalDiscountLabel && (
                    <div className="flex items-center justify-between text-[#D1116B]">
                      <span>Descuento personalizado ({breakdown.personalDiscountLabel})</span>
                      <span className="tabular-nums font-bold">
                        -{formatRdPrice(breakdown.personalDiscountAmount)}
                      </span>
                    </div>
                  )}
                  {breakdown.volumeDiscountAmount > 0 && (
                    <div className="flex items-center justify-between text-emerald-700">
                      <span>
                        Descuento por volumen ({breakdown.totalUnits}+ u. -{breakdown.volumeDiscountPct}%)
                      </span>
                      <span className="tabular-nums font-bold">
                        -{formatRdPrice(breakdown.volumeDiscountAmount)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between border-t border-gray-200 pt-2 text-sm">
                    <span className="font-bold text-[#0B0D12]">Total a pagar</span>
                    <span className="font-display text-lg font-extrabold tabular-nums text-[#0B0D12]">
                      {formatRdPrice(estimatedTotal)}
                    </span>
                  </div>
                </div>

                {hasDownloadableDesigns && (
                  <p className="rounded-lg border border-[#D1116B]/20 bg-[#FCE7F1]/55 px-3 py-2 text-[11px] font-medium leading-snug text-[#7A0E42]">
                    Descarga tu <strong>Arte PNG</strong> y <strong>Vista 3D PNG</strong> arriba y adjúntalos al enviar por WhatsApp para que el diseñador lo imprima exacto.
                  </p>
                )}

                <motion.a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => {
                    if (onRecordOrder && items.length > 0) {
                      const immediateSummary = formatDiscountSummaryText(breakdown);
                      onRecordOrder(
                        customerName.trim() || 'Cliente web',
                        items,
                        estimatedTotal,
                        immediateSummary
                      );
                      // Fire authoritative server checkout validation when Express backend is active
                      void validateCartCheckout({
                        items,
                        catalog: products,
                        promoConfig,
                        activeSession: activeDiscountSession,
                        sessionId: promoSessionId,
                        nowMs,
                        redeem: false,
                      });
                    }
                  }}
                  className="flex h-12 w-full items-center justify-center rounded-full bg-[#15803D] px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#166534] whitespace-nowrap"
                >
                  Enviar por WhatsApp
                </motion.a>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="flex h-11 sm:h-9 min-w-[140px] flex-1 items-center justify-center gap-2 rounded-md border border-gray-300 bg-white px-3 text-xs font-medium text-[#0F1623] hover:bg-gray-50 whitespace-nowrap cursor-pointer"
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

                  {confirmClear ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClear();
                          setConfirmClear(false);
                        }}
                        className="h-11 sm:h-9 rounded-md bg-[#B91C1C] px-3 text-xs font-bold text-white hover:bg-[#991B1B] whitespace-nowrap cursor-pointer"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="h-11 sm:h-9 rounded-md border border-gray-200 bg-white px-3 text-xs font-medium text-[#344054] hover:bg-gray-50 whitespace-nowrap cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="h-11 sm:h-9 rounded-md border border-gray-200 bg-white px-3 text-xs font-medium text-[#475467] hover:bg-gray-50 hover:text-[#0F1623] whitespace-nowrap cursor-pointer"
                    >
                      Vaciar
                    </button>
                  )}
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
  );
}
