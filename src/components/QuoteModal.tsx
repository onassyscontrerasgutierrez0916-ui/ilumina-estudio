import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FileText, Upload, X } from 'lucide-react';
import { ACCEPTED_FILE_TYPES, ALLOWED_EXTENSIONS, PRODUCTS } from '../data/iluminaData';
import { useFocusTrap } from '../hooks/useFocusTrap';
import type { CartItem, PreloadedDesign, ProductId, ProductItem } from '../types';

interface QuoteModalProps {
  open: boolean;
  products: ProductItem[];
  initialProductId: ProductId;
  preloadedDesign?: PreloadedDesign | null;
  onClose: () => void;
  onAddToCart: (item: CartItem, sourceRect?: DOMRect | null) => void;
}

interface ResolutionStatus {
  level: 'good' | 'ok' | 'low';
  message: string;
}

function getEffectivePrice(product: ProductItem): {
  price: number;
  label: string;
  hasOffer: boolean;
} {
  const hasOffer =
    typeof product.offerPrice === 'number' &&
    Number.isFinite(product.offerPrice) &&
    product.offerPrice > 0 &&
    product.offerPrice < product.priceFrom;
  if (hasOffer && product.offerPrice !== null && product.offerPrice !== undefined) {
    return {
      price: product.offerPrice,
      label: `RD$${Math.round(product.offerPrice).toLocaleString('es-DO')}`,
      hasOffer: true,
    };
  }
  return {
    price: product.priceFrom,
    label: product.priceLabel,
    hasOffer: false,
  };
}

export function QuoteModal({
  open,
  products,
  initialProductId,
  preloadedDesign = null,
  onClose,
  onAddToCart,
}: QuoteModalProps) {
  const [productId, setProductId] = useState<ProductId>(initialProductId);
  const [option, setOption] = useState<string>('');
  const [colorBase, setColorBase] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(12);
  const [notes, setNotes] = useState<string>('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileType, setFileType] = useState<string | null>(null);
  const [fileSizeLabel, setFileSizeLabel] = useState<string | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [resolutionStatus, setResolutionStatus] = useState<ResolutionStatus | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadButtonRef = useRef<HTMLButtonElement | null>(null);

  const selectedProduct = products.find((item) => item.id === productId) ?? products[0] ?? PRODUCTS[0];

  useFocusTrap(open, dialogRef, onClose);

  useEffect(() => {
    if (!open) return;
    const matched = products.find((item) => item.id === initialProductId) ?? products[0] ?? PRODUCTS[0];
    setProductId(matched.id);
    setOption(matched.options[0]);
    setColorBase(matched.colorBaseOptions?.[0] ?? '');
    setQuantity(matched.id === 'dtf' ? 2 : 12);
    setFileError(null);
    setDragging(false);
    if (preloadedDesign) {
      setFileName(preloadedDesign.fileName);
      setFileType(preloadedDesign.fileType);
      setFileSizeLabel(preloadedDesign.fileSizeLabel);
      setPreviewDataUrl(preloadedDesign.previewDataUrl);
      if (preloadedDesign.previewDataUrl && !preloadedDesign.fileName.toLowerCase().endsWith('.svg')) {
        inspectRasterResolution(preloadedDesign.previewDataUrl);
      } else {
        setResolutionStatus(null);
      }
    }
  }, [open, initialProductId, preloadedDesign, products]);

  const handleProductChange = (nextId: ProductId) => {
    setProductId(nextId);
    const matched = products.find((item) => item.id === nextId) ?? products[0] ?? PRODUCTS[0];
    setOption(matched.options[0]);
    setColorBase(matched.colorBaseOptions?.[0] ?? '');
    setQuantity(nextId === 'dtf' ? 2 : 12);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const inspectRasterResolution = (dataUrl: string) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (w <= 0 || h <= 0) return;

      if (w < 800) {
        setResolutionStatus({
          level: 'low',
          message: `Resolución baja (${w}×${h} px). Recomendamos al menos 1200 px o PDF/SVG.`,
        });
      } else if (w >= 1200) {
        setResolutionStatus({
          level: 'good',
          message: `Resolución adecuada (${w}×${h} px).`,
        });
      } else {
        setResolutionStatus({
          level: 'ok',
          message: `Resolución aceptable (${w}×${h} px). Ideal para logos pequeños.`,
        });
      }
    };
    img.onerror = () => setResolutionStatus(null);
    img.src = dataUrl;
  };

  const processFile = (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      setFileError('El archivo debe ser PNG, JPG, WEBP, SVG o PDF.');
      return;
    }

    const maxBytes = 10 * 1024 * 1024;
    if (file.size > maxBytes) {
      setFileError('El archivo debe pesar menos de 10 MB.');
      return;
    }

    setFileError(null);
    setResolutionStatus(null);
    setFileName(file.name);
    setFileType(file.type || 'application/octet-stream');
    setFileSizeLabel(formatFileSize(file.size));

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPreviewDataUrl(reader.result);
          if (ext !== 'svg') {
            inspectRasterResolution(reader.result);
          } else {
            setResolutionStatus({
              level: 'good',
              message: 'Archivo vectorial SVG: escala sin perder nitidez.',
            });
          }
        }
      };
      reader.readAsDataURL(file);
    } else {
      setPreviewDataUrl(null);
      if (ext === 'pdf') {
        setResolutionStatus({
          level: 'good',
          message: 'PDF recibido: revisamos vectores y tamaño real antes de imprimir.',
        });
      }
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDragging(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const clearFile = (restoreFocus = false) => {
    setFileName(null);
    setFileType(null);
    setFileSizeLabel(null);
    setPreviewDataUrl(null);
    setResolutionStatus(null);
    setFileError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        uploadButtonRef.current?.focus();
      });
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const safeQty = Math.max(selectedProduct.minQty, Number.isFinite(quantity) ? quantity : 1);
    const newItem: CartItem = {
      id: `${selectedProduct.id}-${Date.now()}`,
      productId: selectedProduct.id,
      productTitle: selectedProduct.title,
      priceFrom: selectedProduct.priceFrom,
      option: option || selectedProduct.options[0],
      colorBase: selectedProduct.colorBaseOptions
        ? colorBase || selectedProduct.colorBaseOptions[0]
        : null,
      quantity: safeQty,
      unitLabel: selectedProduct.unitLabel,
      colorHex: selectedProduct.colorHex,
      fileName,
      fileType,
      previewDataUrl,
      notes: notes.trim(),
    };

    onAddToCart(newItem, dialogRef.current?.getBoundingClientRect() ?? null);
    setNotes('');
    clearFile(false);
  };

  const describedByIds = [
    fileError ? 'design-file-error' : null,
    resolutionStatus ? 'design-file-resolution' : null,
    'design-file-hint',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="quote-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1623]/55 p-4 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="quote-modal-title"
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="safe-pb relative max-h-[92dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-2xl bg-white shadow-2xl border border-gray-200 focus:outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-gray-200 bg-white/95 backdrop-blur-sm px-4 sm:px-6 py-3.5 sm:py-4">
              <div className="min-w-0">
                <h2
                  id="quote-modal-title"
                  className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0F1623]"
                >
                  Sube tu diseño y cotiza
                </h2>
                <p className="text-xs text-[#475467]">
                  Configura tu pedido para enviarlo listo por WhatsApp
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar ventana"
                className="inline-flex h-11 w-11 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-[#0F1623] transition-colors cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-5">
              {/* Product selector — full sublimation catalog + embroidery & DTF */}
              <div>
                <label
                  htmlFor="quote-product"
                  className="block text-sm font-medium text-[#0F1623] mb-1.5"
                >
                  Producto
                </label>
                <select
                  id="quote-product"
                  value={productId}
                  onChange={(e) => handleProductChange(e.target.value as ProductId)}
                  className="min-h-[44px] w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-base sm:text-sm font-medium text-[#0F1623] focus:border-[#007A94] focus:outline-none"
                >
                  <optgroup label="Sublimación — Prendas">
                    {products.filter((i) => i.sublimationGroup === 'Prendas').map((item) => {
                      const eff = getEffectivePrice(item);
                      return (
                        <option key={item.id} value={item.id}>
                          {item.title} — Desde {eff.label}
                          {eff.hasOffer ? ' (Oferta)' : ''}
                        </option>
                      );
                    })}
                  </optgroup>
                  <optgroup label="Sublimación — Tazas y hogar">
                    {products.filter((i) => i.sublimationGroup === 'Tazas y hogar').map((item) => {
                      const eff = getEffectivePrice(item);
                      return (
                        <option key={item.id} value={item.id}>
                          {item.title} — Desde {eff.label}
                          {eff.hasOffer ? ' (Oferta)' : ''}
                        </option>
                      );
                    })}
                  </optgroup>
                  <optgroup label="Sublimación — Accesorios">
                    {products.filter((i) => i.sublimationGroup === 'Accesorios').map((item) => {
                      const eff = getEffectivePrice(item);
                      return (
                        <option key={item.id} value={item.id}>
                          {item.title} — Desde {eff.label}
                          {eff.hasOffer ? ' (Oferta)' : ''}
                        </option>
                      );
                    })}
                  </optgroup>
                  <optgroup label="Otras técnicas">
                    {products.filter((i) => !i.sublimationGroup).map((item) => {
                      const eff = getEffectivePrice(item);
                      return (
                        <option key={item.id} value={item.id}>
                          {item.title} — Desde {eff.label}
                          {eff.hasOffer ? ' (Oferta)' : ''}
                        </option>
                      );
                    })}
                  </optgroup>
                </select>
                <p className="mt-1.5 text-xs text-[#475467]">
                  {selectedProduct.description} · Desde{' '}
                  {(() => {
                    const eff = getEffectivePrice(selectedProduct);
                    return (
                      <>
                        <span className="font-semibold text-[#D1116B]">{eff.label}</span>
                        {eff.hasOffer && (
                          <span className="ml-1.5 text-gray-400 line-through">
                            {selectedProduct.priceLabel}
                          </span>
                        )}
                      </>
                    );
                  })()}
                </p>
              </div>

              {/* Option + Garment base */}
              <div
                className={`grid grid-cols-1 gap-4 ${
                  selectedProduct.colorBaseOptions ? 'sm:grid-cols-2' : ''
                }`}
              >
                <div>
                  <label htmlFor="quote-option" className="block text-sm font-medium text-[#0F1623]">
                    {selectedProduct.optionLabel}
                  </label>
                  <select
                    id="quote-option"
                    value={option}
                    onChange={(e) => setOption(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-base sm:text-sm text-[#0F1623] focus:border-[#007A94] focus:outline-none"
                  >
                    {selectedProduct.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedProduct.colorBaseOptions && (
                  <div>
                    <label
                      htmlFor="quote-color"
                      className="block text-sm font-medium text-[#0F1623]"
                    >
                      Color base de prenda
                    </label>
                    <select
                      id="quote-color"
                      value={colorBase}
                      onChange={(e) => setColorBase(e.target.value)}
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-base sm:text-sm text-[#0F1623] focus:border-[#007A94] focus:outline-none"
                    >
                      {selectedProduct.colorBaseOptions.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Quantity with quick presets */}
              <div>
                <label htmlFor="quote-qty" className="block text-sm font-medium text-[#0F1623]">
                  Cantidad ({selectedProduct.unitLabel})
                </label>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <input
                    id="quote-qty"
                    type="number"
                    min={selectedProduct.minQty}
                    max={5000}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                    className="min-h-[44px] w-24 rounded-lg border border-gray-300 bg-white px-3 py-2 text-base sm:text-sm font-semibold tabular-nums text-[#0F1623] focus:border-[#007A94] focus:outline-none"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    {selectedProduct.quickQuantities.map((preset) => {
                      const isSelected = quantity === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setQuantity(preset)}
                          className={`min-h-[44px] sm:min-h-0 rounded-md border px-3 py-1.5 text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-[#0F1623] bg-[#0F1623] text-white'
                              : 'border-gray-200 bg-[#FAFAFB] text-[#344054] hover:border-gray-400'
                          }`}
                        >
                          {preset} {selectedProduct.shortUnit}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Keyboard-first Dropzone + Resolution Check */}
              <div>
                <span className="block text-sm font-medium text-[#0F1623] mb-1.5">
                  Archivo de diseño
                </span>

                <input
                  ref={fileInputRef}
                  id="design-file-input"
                  type="file"
                  accept={ACCEPTED_FILE_TYPES}
                  aria-describedby={describedByIds}
                  onChange={handleFileChange}
                  className="sr-only"
                />

                {fileName ? (
                  <div className="rounded-xl border border-gray-200 bg-[#FAFAFB] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {previewDataUrl ? (
                          <img
                            src={previewDataUrl}
                            alt={fileName}
                            className="h-12 w-12 rounded-lg border border-gray-200 object-contain bg-white shrink-0"
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 shrink-0">
                            <FileText className="h-5 w-5" aria-hidden="true" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#0F1623]">{fileName}</p>
                          <p className="text-xs text-[#475467]">
                            {fileSizeLabel ? `${fileSizeLabel} · ` : ''}Listo para adjuntar al pedido
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => clearFile(true)}
                        className="inline-flex min-h-[44px] sm:min-h-0 items-center rounded-md px-3 py-2 text-xs font-medium text-[#344054] hover:bg-gray-200/70 hover:text-[#0F1623] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Quitar
                      </button>
                    </div>

                    {resolutionStatus && (
                      <p
                        id="design-file-resolution"
                        role="status"
                        aria-live="polite"
                        className={`text-xs font-medium ${
                          resolutionStatus.level === 'low'
                            ? 'text-amber-800'
                            : resolutionStatus.level === 'good'
                              ? 'text-[#00647A]'
                              : 'text-[#475467]'
                        }`}
                      >
                        {resolutionStatus.message}
                      </p>
                    )}
                  </div>
                ) : (
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center transition-colors duration-120 ${
                      dragging
                        ? 'border-[#C91E6A] bg-[#C91E6A]/5'
                        : 'border-gray-300 bg-[#FAFAFB]'
                    }`}
                  >
                    <Upload className="h-5 w-5 text-[#475467] mb-2" aria-hidden="true" />
                    <button
                      ref={uploadButtonRef}
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      aria-describedby={describedByIds}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-gray-300 bg-white px-4 text-sm font-semibold text-[#0F1623] transition-colors hover:border-[#C91E6A] hover:text-[#A91657] cursor-pointer"
                    >
                      Elegir archivo
                    </button>
                    <span id="design-file-hint" className="mt-2 text-xs text-[#475467]">
                      {dragging
                        ? 'Suelta tu archivo aquí'
                        : 'O arrástralo aquí · PNG, JPG, WEBP, SVG o PDF · Máx. 10 MB'}
                    </span>
                  </div>
                )}

                {fileError && (
                  <p
                    id="design-file-error"
                    role="alert"
                    className="mt-2 text-xs font-medium text-red-700"
                  >
                    {fileError}
                  </p>
                )}
              </div>

              {/* Notes */}
              <div>
                <label htmlFor="quote-notes" className="block text-sm font-medium text-[#0F1623]">
                  Notas o ubicación del arte (opcional)
                </label>
                <textarea
                  id="quote-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej: logo en el pecho izquierdo (8 cm), entrega para el viernes."
                  className="mt-1.5 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-base sm:text-sm text-[#0F1623] placeholder:text-gray-400 focus:border-[#007A94] focus:outline-none"
                />
                <p className="mt-1.5 text-xs text-[#475467]">{selectedProduct.helperNote}</p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-11 items-center justify-center rounded-md border border-gray-300 px-4 text-sm font-medium text-[#0F1623] hover:bg-gray-50 whitespace-nowrap cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex h-11 items-center justify-center rounded-md bg-[#C91E6A] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#A91657] whitespace-nowrap cursor-pointer"
                >
                  Agregar al carrito
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
