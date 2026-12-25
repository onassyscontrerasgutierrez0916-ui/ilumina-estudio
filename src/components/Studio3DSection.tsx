import { uploadDesign } from '../lib/designs';
import {
  type ChangeEvent,
  type DragEvent,
  useCallback,
  useRef,
  useState,
} from 'react';
import {
  Download,
  ImagePlus,
  RotateCcw,
  RotateCw,
  ShoppingBag,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Studio3DViewer, type Studio3DHandle } from '../studio3d/Studio3DViewer';
import {
  type CameraPreset,
  DEFAULT_PHOTO_TRANSFORM,
  DEFAULT_TEXT_OVERLAY,
  type FinishMode,
  type PhotoTransform,
  type TextOverlayState,
  VESSEL_COLOR_SWATCHES,
  VESSEL_OPTIONS,
  type VesselId,
} from '../studio3d/types';
import type { CartItem } from '../types';

interface Studio3DSectionProps {
  isDarkPage?: boolean;
  onOrder3DDesign: (item: CartItem) => void;
  onNotify?: (message: string) => void;
}

const FINISH_OPTIONS: { id: FinishMode; label: string }[] = [
  { id: 'brillante', label: 'Brillante' },
  { id: 'mate', label: 'Mate' },
  { id: 'metalico', label: 'Metálico' },
];

const CAMERA_PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'frente', label: 'Frente' },
  { id: 'angulo', label: 'Lado' },
  { id: 'atras', label: 'Atrás' },
  { id: 'arriba', label: 'Arriba' },
];

const TEXT_COLOR_SWATCHES = [
  '#0B0D12',
  '#FFFFFF',
  '#D1116B',
  '#00A8C8',
  '#FFD13B',
  '#16A34A',
  '#1E3A5F',
];

function compressSnapshotForCart(dataUrl: string | null): Promise<string | null> {
  if (!dataUrl) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 760;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/png');
        if (compressed.length < 320000) {
          resolve(compressed);
          return;
        }
        const jpgCanvas = document.createElement('canvas');
        jpgCanvas.width = canvas.width;
        jpgCanvas.height = canvas.height;
        const jCtx = jpgCanvas.getContext('2d');
        if (jCtx) {
          jCtx.fillStyle = '#FFFFFF';
          jCtx.fillRect(0, 0, jpgCanvas.width, jpgCanvas.height);
          jCtx.drawImage(img, 0, 0, jpgCanvas.width, jpgCanvas.height);
          resolve(jpgCanvas.toDataURL('image/jpeg', 0.85));
          return;
        }
        resolve(compressed);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export function Studio3DSection({
  isDarkPage = false,
  onOrder3DDesign,
  onNotify,
}: Studio3DSectionProps) {
  const viewerRef = useRef<Studio3DHandle | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [vesselId, setVesselId] = useState<VesselId>('taza');
  const [baseColor, setBaseColor] = useState<string>(VESSEL_OPTIONS[0].defaultBaseColor);
  const [accentColor, setAccentColor] = useState<string>(VESSEL_OPTIONS[0].defaultAccentColor);
  const [finish, setFinish] = useState<FinishMode>(VESSEL_OPTIONS[0].defaultFinish);

  const [photoImage, setPhotoImage] = useState<HTMLImageElement | null>(null);
  const [photoThumb, setPhotoThumb] = useState<string | null>(null);
  const [photoFileName, setPhotoFileName] = useState<string | null>(null);
  const [photoTransform, setPhotoTransform] = useState<PhotoTransform>(DEFAULT_PHOTO_TRANSFORM);
  const [textOverlay, setTextOverlay] = useState<TextOverlayState>(DEFAULT_TEXT_OVERLAY);

  const [cameraPreset, setCameraPreset] = useState<{ preset: CameraPreset; nonce: number }>({
    preset: 'frente',
    nonce: 0,
  });
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(68);
  // En el celular el visor deja pasar el dedo hasta que el cliente pida moverlo.
  const [touchMove, setTouchMove] = useState<boolean>(false);
  const touchOff = touchMove ? '' : 'pointer-coarse:pointer-events-none';
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [isOrdering, setIsOrdering] = useState<boolean>(false);

  const handleZoomSliderChange = (nextPct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextPct)));
    setZoomLevel(clamped);
    viewerRef.current?.setZoomLevel(clamped / 100);
  };

  const currentVessel =
    VESSEL_OPTIONS.find((item) => item.id === vesselId) ?? VESSEL_OPTIONS[0];
  const isPhoneCase = vesselId === 'funda_iphone';
  const artResolutionLabel = isPhoneCase ? '2048×3240' : '4096×2048';

  const handleSelectVessel = (nextId: VesselId) => {
    const meta = VESSEL_OPTIONS.find((item) => item.id === nextId);
    if (!meta) return;
    setVesselId(nextId);
    setBaseColor(meta.defaultBaseColor);
    setAccentColor(meta.defaultAccentColor);
    setFinish(meta.defaultFinish);
    setCameraPreset((prev) => ({ preset: 'frente', nonce: prev.nonce + 1 }));
  };

  const loadPhotoFile = useCallback(
    (file: File | null | undefined) => {
      if (!file) return;
      if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
        onNotify?.('Sube una imagen JPG, PNG o WebP válida.');
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        onNotify?.('La imagen es muy pesada. Máximo 15 MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : null;
        if (!result) return;
        const img = new Image();
        img.onload = () => {
          setPhotoImage(img);
          setPhotoThumb(result);
          setPhotoFileName(file.name);
          setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
          setAutoRotate(false);
          setCameraPreset((prev) => ({ preset: 'frente', nonce: prev.nonce + 1 }));
          onNotify?.(`Foto aplicada: ${file.name}`);
        };
        img.onerror = () => {
          onNotify?.('No se pudo leer esa imagen. Prueba con otro archivo.');
        };
        img.src = result;
      };
      reader.onerror = () => {
        onNotify?.('No se pudo cargar la foto.');
      };
      reader.readAsDataURL(file);
    },
    [onNotify]
  );

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    loadPhotoFile(file);
    event.target.value = '';
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsDragOver(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragOver(false);
    const file = event.dataTransfer.files?.[0];
    loadPhotoFile(file);
  };

  const handleClearPhoto = () => {
    setPhotoImage(null);
    setPhotoThumb(null);
    setPhotoFileName(null);
    setPhotoTransform(DEFAULT_PHOTO_TRANSFORM);
  };

  const handleDownloadSnapshot = () => {
    const dataUrl = viewerRef.current?.captureSnapshot();
    if (!dataUrl) {
      onNotify?.('No se pudo generar la vista previa.');
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `vista-3d-${vesselId}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    onNotify?.('Vista 3D descargada en PNG');
  };

  const handleDownloadPrintArtwork = () => {
    const dataUrl = viewerRef.current?.capturePrintTexture();
    if (!dataUrl) {
      onNotify?.('No se pudo generar el archivo de impresión.');
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `arte-impresion-${vesselId}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    onNotify?.(`Arte plano PNG descargado (${artResolutionLabel} listo para impresión)`);
  };

  const handleOrderDesign = async () => {
    if (isOrdering) return;
    setIsOrdering(true);
    try {
      const previewAngles = viewerRef.current?.captureMultiAngleSnapshots() ?? [];
      const rawSnapshot =
        previewAngles.length > 0 ? null : viewerRef.current?.captureSnapshot() ?? null;
      const previewDataUrl =
        previewAngles[0]?.dataUrl ?? (await compressSnapshotForCart(rawSnapshot));
      const printFileDataUrl = viewerRef.current?.capturePrintTexture() ?? null;
      const originalImageDataUrl = photoThumb
        ? await compressSnapshotForCart(photoThumb)
        : null;

      const baseLabel =
        VESSEL_COLOR_SWATCHES.find((s) => s.hex.toLowerCase() === baseColor.toLowerCase())
          ?.label ?? baseColor;
      const accentLabel =
        VESSEL_COLOR_SWATCHES.find((s) => s.hex.toLowerCase() === accentColor.toLowerCase())
          ?.label ?? accentColor;
      const finishLabel =
        FINISH_OPTIONS.find((f) => f.id === finish)?.label ?? 'Brillante';

      const fitLabel = photoTransform.fit === 'cover' ? 'Llenar área' : 'Mostrar completa';
      const accentRoleLabel = isPhoneCase ? 'Borde TPU' : 'Asa / Interior / Tapa';
      const specLines = [
        `Producto: ${currentVessel.label} (${currentVessel.capacity})`,
        `Área de impresión: ${currentVessel.printAreaLabel} (${artResolutionLabel} px PNG)`,
        `Color base: ${baseLabel} (${baseColor})`,
        `${accentRoleLabel}: ${accentLabel} (${accentColor})`,
        `Acabado: ${finishLabel}`,
      ];
      if (photoFileName) {
        specLines.push(
          `Foto: ${photoFileName} | Encaje: ${fitLabel} | Zoom: ${Math.round(photoTransform.zoom * 100)}% | Posición X:${Math.round(photoTransform.offsetX * 100)}% Y:${Math.round(photoTransform.offsetY * 100)}% | Giro: ${photoTransform.rotation}°`
        );
      }
      if (textOverlay.text.trim()) {
        specLines.push(
          `Texto: "${textOverlay.text.trim()}" | Color: ${textOverlay.color} | Tamaño: ${Math.round(textOverlay.size * 100)}% | Altura: ${Math.round(textOverlay.offsetY * 100)}%`
        );
      }

      const designSpecs = specLines.join('\n');
      const noteParts = [
        `Área: ${currentVessel.printAreaLabel}`,
        `${isPhoneCase ? 'Borde TPU' : 'Asa/Tapa'}: ${accentLabel}`,
        `Acabado: ${finishLabel}`,
      ];
      if (photoFileName) noteParts.push(`Foto: ${photoFileName}`);
      if (textOverlay.text.trim()) noteParts.push(`Texto: "${textOverlay.text.trim()}"`);

      let design;
      try {
        design = await uploadDesign(`${currentVessel.label} · ${finishLabel}`, {
          art: printFileDataUrl,
          preview: viewerRef.current?.captureSnapshot() ?? null,
          photo: photoThumb,
        });
      } catch {
        onNotify?.('No se pudo subir tu diseño en alta calidad. Envía también la foto por WhatsApp.');
      }

      const item: CartItem = {
        design,
        id: `studio3d-${vesselId}-${Date.now()}`,
        productId: currentVessel.productId,
        productTitle: `${currentVessel.label} (Estudio 3D)`,
        priceFrom: currentVessel.priceFrom,
        option: `${currentVessel.shortLabel} · ${finishLabel}`,
        colorBase: baseLabel,
        quantity: 1,
        unitLabel: 'unidad',
        colorHex: '#D1116B',
        fileName: photoFileName ?? `diseno-3d-${vesselId}.png`,
        fileType: 'image/png',
        previewDataUrl,
        previewAngles: previewAngles.length > 0 ? previewAngles : undefined,
        printFileDataUrl,
        originalImageDataUrl,
        designSpecs,
        notes: noteParts.join(' · '),
      };
      onOrder3DDesign(item);
    } finally {
      setIsOrdering(false);
    }
  };

  const softSurface = isDarkPage
    ? 'bg-white/8 hover:bg-white/14 text-white border-white/12'
    : 'bg-[#F2F4F7] hover:bg-[#E4E7EC] text-[#0B0D12] border-gray-200/80';

  const inputClass = isDarkPage
    ? 'border-white/15 bg-white/8 text-white placeholder:text-gray-400'
    : 'border-gray-200 bg-[#F8FAFC] text-[#0B0D12] placeholder:text-gray-400';

  return (
    <section
      className="pt-12 pb-20 lg:pt-14 lg:pb-24"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="mx-auto max-w-[1200px] 2xl:max-w-[1640px] min-[2200px]:max-w-[2000px] px-4 sm:px-6 lg:px-10">
        {/* Heading */}
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="flex items-center gap-2 text-[11px] font-extrabold tracking-[0.08em] uppercase theme-text">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full theme-accent-bg"
                aria-hidden="true"
              />
              <span>Personalizador 3D</span>
            </p>
            <h2 className="mt-2 font-display text-3xl sm:text-[38px] font-extrabold tracking-[-0.03em] leading-[1.04] theme-text">
              Diseña tu taza, termo o cover{' '}
              <span className="theme-accent">en vivo.</span>
            </h2>
          </div>

          <p className="max-w-[38ch] text-xs sm:text-sm leading-relaxed theme-muted">
            Sube cualquier foto, ajústala fácilmente y mírala girar en 3D antes de pedirla.
          </p>
        </div>

        {/* Hidden file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Seleccionar foto para personalizar"
        />

        {/* Spacious, frameless side-by-side layout */}
        <div className="grid gap-8 lg:grid-cols-12 items-start">
          {/* LEFT: Transparent 3D product floating directly on page surface */}
          <div className="min-w-0 lg:col-span-7 lg:sticky lg:top-24">
            <div
              className={`relative h-[380px] sm:h-[500px] 2xl:h-[min(720px,74vh)] w-full rounded-[28px] transition-colors ${
                isDragOver ? 'border-2 border-dashed border-[#D1116B] bg-[#D1116B]/8' : ''
              }`}
            >
              <div className={`h-full w-full ${touchOff}`}>
              <Studio3DViewer
                ref={viewerRef}
                vesselId={vesselId}
                baseColor={baseColor}
                accentColor={accentColor}
                finish={finish}
                isDarkPage={isDarkPage}
                photoImage={photoImage}
                photoTransform={photoTransform}
                textOverlay={textOverlay}
                cameraPreset={cameraPreset}
                autoRotate={autoRotate}
                onUserInteract={() => setAutoRotate(false)}
                onZoomChange={(norm) => setZoomLevel(Math.round(norm * 100))}
              />
              </div>

              <button
                type="button"
                aria-pressed={touchMove}
                onClick={() => setTouchMove((on) => !on)}
                className="hidden pointer-coarse:block absolute left-2 bottom-2 z-10 rounded-full bg-[#0B0D12] px-3.5 py-2 text-xs font-bold text-white shadow-md"
              >
                {touchMove ? 'Listo' : 'Mover con el dedo'}
              </button>

              {/* Vertical zoom slider rail (+ closer / − farther) */}
              <div
                aria-label="Control vertical de acercamiento"
                className={`${touchMove ? '' : 'pointer-coarse:hidden'} absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 z-10 flex flex-col items-center gap-2 rounded-full border py-2 px-1.5 shadow-sm ${
                  isDarkPage
                    ? 'border-white/15 bg-[#121723]/88 text-white'
                    : 'border-gray-200/90 bg-white/92 text-[#0B0D12]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleZoomSliderChange(zoomLevel + 12)}
                  aria-label="Acercar"
                  title="Acercar"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:bg-[#D1116B]/15 cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={zoomLevel}
                  onChange={(e) => handleZoomSliderChange(Number(e.target.value))}
                  aria-label="Nivel de zoom"
                  title={`Zoom ${zoomLevel}%`}
                  className="h-28 sm:h-36 w-4 cursor-pointer accent-[#D1116B]"
                  style={{
                    writingMode: 'vertical-lr',
                    direction: 'rtl',
                  }}
                />

                <button
                  type="button"
                  onClick={() => handleZoomSliderChange(zoomLevel - 12)}
                  aria-label="Alejar"
                  title="Alejar"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full transition-colors hover:bg-[#D1116B]/15 cursor-pointer"
                >
                  <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {isDragOver && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center rounded-[28px] text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#D1116B] text-white shadow-lg">
                    <ImagePlus className="h-7 w-7" aria-hidden="true" />
                  </div>
                  <p className="mt-3 font-display text-lg font-extrabold text-[#D1116B]">
                    Suelta tu foto aquí
                  </p>
                </div>
              )}
            </div>

            {/* Clean camera & export controls cleanly BELOW the 3D mug (zero overlap!) */}
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
              <div
                role="group"
                aria-label="Ángulos de vista"
                className={`inline-flex items-center rounded-full border p-1 ${
                  isDarkPage ? 'border-white/12 bg-white/5' : 'border-gray-200/80 bg-[#F2F4F7]'
                }`}
              >
                {CAMERA_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setAutoRotate(false);
                      setCameraPreset((prev) => ({
                        preset: preset.id,
                        nonce: prev.nonce + 1,
                      }));
                    }}
                    className={`h-8 rounded-full px-3 text-xs font-bold transition-colors cursor-pointer ${
                      cameraPreset.preset === preset.id
                        ? 'theme-accent-bg text-white shadow-xs'
                        : 'theme-muted hover:opacity-80'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setAutoRotate((prev) => !prev)}
                className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition-colors cursor-pointer ${
                  autoRotate ? 'theme-accent-bg text-white border-transparent' : softSurface
                }`}
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Girar</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadSnapshot}
                title="Descargar vista previa 3D en PNG transparente"
                className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition-colors cursor-pointer ${softSurface}`}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Vista 3D PNG</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPrintArtwork}
                title={`Descargar arte plano ${artResolutionLabel} px listo para sublimación`}
                className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold transition-colors cursor-pointer ${softSurface}`}
              >
                <Download className="h-3.5 w-3.5 text-[#D1116B]" aria-hidden="true" />
                <span>Arte PNG</span>
              </button>
            </div>

            <p className="mt-2.5 text-center text-[11px] font-medium theme-subtle">
              Arrastra sobre el producto para girarlo · Rueda o pellizca para acercar · Área de
              impresión: {currentVessel.printAreaLabel}
            </p>
          </div>

          {/* RIGHT: Guided, ultra-intuitive 1-2-3 Customizer Card */}
          <div className="min-w-0 lg:col-span-5 rounded-3xl border theme-card p-5 sm:p-6 shadow-[0_12px_36px_-22px_rgba(11,13,18,0.18)] space-y-6">
            {/* Step 1: Choose vessel */}
            <div>
              <p className="mb-2.5 flex items-center gap-2 text-xs font-extrabold theme-text">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full theme-accent-bg text-[11px] font-extrabold text-white">
                  1
                </span>
                <span>Elige tu producto</span>
              </p>

              <div className="grid grid-cols-2 gap-2">
                {VESSEL_OPTIONS.map((item, idx) => {
                  const selected = item.id === vesselId;
                  const isLastOdd =
                    VESSEL_OPTIONS.length % 2 === 1 && idx === VESSEL_OPTIONS.length - 1;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectVessel(item.id)}
                      className={`flex flex-col items-start rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                        isLastOdd ? 'col-span-2' : ''
                      } ${
                        selected
                          ? 'border-[#D1116B] bg-[#D1116B]/10 ring-1 ring-[#D1116B]/30'
                          : isDarkPage
                            ? 'border-white/10 bg-white/5 hover:bg-white/10'
                            : 'border-gray-200 bg-[#F8FAFC] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <span className="text-xs font-extrabold leading-tight theme-text">
                        {item.shortLabel}
                      </span>
                      <div className="mt-1 flex w-full items-center justify-between gap-1">
                        <span className="text-[10px] font-medium theme-subtle">
                          {item.capacity.split(' · ')[0]}
                        </span>
                        <span className="text-xs font-extrabold tabular-nums text-[#D1116B]">
                          {item.priceLabel}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Upload & adjust photo */}
            <div className={`border-t pt-5 ${isDarkPage ? 'border-white/10' : 'border-gray-200/80'}`}>
              <p className="mb-2.5 flex items-center gap-2 text-xs font-extrabold theme-text">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full theme-accent-bg text-[11px] font-extrabold text-white">
                  2
                </span>
                <span>Sube tu foto</span>
              </p>

              {!photoImage ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`flex w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed py-5 px-4 text-center transition-colors cursor-pointer ${
                    isDarkPage
                      ? 'border-white/25 bg-white/5 hover:border-[#D1116B] hover:bg-[#D1116B]/10'
                      : 'border-gray-300 bg-[#F8FAFC] hover:border-[#D1116B] hover:bg-[#D1116B]/5'
                  }`}
                >
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full theme-accent-bg text-white shadow-xs">
                    <Upload className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-extrabold theme-text">
                    Elige una foto de tu galería
                  </span>
                  <span className="text-[11px] theme-subtle">
                    O arrástrala directamente sobre el producto (JPG, PNG, WebP)
                  </span>
                </button>
              ) : (
                <div className="space-y-3.5">
                  <div
                    className={`flex items-center gap-3 rounded-2xl border p-2.5 ${
                      isDarkPage ? 'border-white/12 bg-white/5' : 'border-gray-200 bg-[#F8FAFC]'
                    }`}
                  >
                    {photoThumb && (
                      <img
                        src={photoThumb}
                        alt="Tu foto"
                        className="h-12 w-12 rounded-xl object-cover shrink-0 border border-black/10"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold theme-text">
                        {photoFileName ?? 'Foto cargada'}
                      </p>
                      <div className="mt-1 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="text-[11px] font-bold text-[#D1116B] hover:underline cursor-pointer"
                        >
                          Cambiar foto
                        </button>
                        <span className="text-gray-300">·</span>
                        <button
                          type="button"
                          onClick={handleClearPhoto}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-red-500 hover:underline cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Quitar</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Fit mode + Center */}
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`inline-flex rounded-xl border p-0.5 ${
                        isDarkPage ? 'border-white/12 bg-white/5' : 'border-gray-200 bg-[#F2F4F7]'
                      }`}
                    >
                      {(
                        [
                          { id: 'cover', label: isPhoneCase ? 'Llenar cover' : 'Llenar área' },
                          { id: 'contain', label: 'Mostrar completa' },
                        ] as const
                      ).map((fit) => (
                        <button
                          key={fit.id}
                          type="button"
                          onClick={() =>
                            setPhotoTransform((prev) => ({ ...prev, fit: fit.id }))
                          }
                          className={`h-7 rounded-lg px-2.5 text-[11px] font-bold transition-colors cursor-pointer ${
                            photoTransform.fit === fit.id
                              ? isDarkPage
                                ? 'bg-white text-[#0B0D12]'
                                : 'bg-white text-[#0B0D12] shadow-xs'
                              : 'theme-muted'
                          }`}
                        >
                          {fit.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setPhotoTransform(DEFAULT_PHOTO_TRANSFORM)}
                      className={`inline-flex h-8 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold cursor-pointer ${softSurface}`}
                    >
                      <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      <span>Centrar</span>
                    </button>
                  </div>

                  {/* Simple labeled adjustment sliders */}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-2.5">
                    <label className="flex flex-col gap-1">
                      <span className="flex justify-between text-[11px] font-semibold theme-muted">
                        <span>Tamaño</span>
                        <span className="tabular-nums">{Math.round(photoTransform.zoom * 100)}%</span>
                      </span>
                      <input
                        type="range"
                        min={0.35}
                        max={3}
                        step={0.05}
                        value={photoTransform.zoom}
                        onChange={(e) =>
                          setPhotoTransform((prev) => ({ ...prev, zoom: Number(e.target.value) }))
                        }
                        className="h-1.5 w-full accent-[#D1116B] cursor-pointer"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="flex justify-between text-[11px] font-semibold theme-muted">
                        <span>Girar foto</span>
                        <span className="tabular-nums">{photoTransform.rotation}°</span>
                      </span>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={photoTransform.rotation}
                        onChange={(e) =>
                          setPhotoTransform((prev) => ({
                            ...prev,
                            rotation: Number(e.target.value),
                          }))
                        }
                        className="h-1.5 w-full accent-[#D1116B] cursor-pointer"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="flex justify-between text-[11px] font-semibold theme-muted">
                        <span>Mover izq / der</span>
                        <span className="tabular-nums">
                          {Math.round(photoTransform.offsetX * 100)}%
                        </span>
                      </span>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.02}
                        value={photoTransform.offsetX}
                        onChange={(e) =>
                          setPhotoTransform((prev) => ({
                            ...prev,
                            offsetX: Number(e.target.value),
                          }))
                        }
                        className="h-1.5 w-full accent-[#D1116B] cursor-pointer"
                      />
                    </label>

                    <label className="flex flex-col gap-1">
                      <span className="flex justify-between text-[11px] font-semibold theme-muted">
                        <span>Subir / bajar</span>
                        <span className="tabular-nums">
                          {Math.round(photoTransform.offsetY * 100)}%
                        </span>
                      </span>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.02}
                        value={photoTransform.offsetY}
                        onChange={(e) =>
                          setPhotoTransform((prev) => ({
                            ...prev,
                            offsetY: Number(e.target.value),
                          }))
                        }
                        className="h-1.5 w-full accent-[#D1116B] cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Step 3: Optional text, colors & finish */}
            <div
              className={`border-t pt-5 space-y-4 ${
                isDarkPage ? 'border-white/10' : 'border-gray-200/80'
              }`}
            >
              <p className="flex items-center gap-2 text-xs font-extrabold theme-text">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full theme-accent-bg text-[11px] font-extrabold text-white">
                  3
                </span>
                <span>Texto, colores y acabado</span>
                <span className="ml-auto text-[10px] font-medium theme-subtle">Opcional</span>
              </p>

              {/* Optional Text input */}
              <div className="space-y-2.5">
                <input
                  type="text"
                  maxLength={40}
                  value={textOverlay.text}
                  onChange={(e) => setTextOverlay((prev) => ({ ...prev, text: e.target.value }))}
                  placeholder="Añade un nombre o frase (ej. Feliz Día)"
                  className={`h-10 w-full rounded-xl border px-3.5 text-xs font-semibold outline-none focus:border-[#D1116B] ${inputClass}`}
                />

                {textOverlay.text.trim().length > 0 && (
                  <div className="space-y-2 rounded-xl border border-dashed border-gray-300/70 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {TEXT_COLOR_SWATCHES.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            aria-label={`Color de texto ${hex}`}
                            onClick={() => setTextOverlay((prev) => ({ ...prev, color: hex }))}
                            className={`h-5 w-5 rounded-full border cursor-pointer ${
                              textOverlay.color.toLowerCase() === hex.toLowerCase()
                                ? 'scale-115 ring-2 ring-[#D1116B] ring-offset-1'
                                : 'border-black/20'
                            }`}
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setTextOverlay((prev) => ({ ...prev, text: '' }))}
                        className="text-[10px] font-bold text-red-500 hover:underline cursor-pointer"
                      >
                        Borrar
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col gap-0.5">
                        <span className="text-[10px] font-semibold theme-muted">Tamaño texto</span>
                        <input
                          type="range"
                          min={0.5}
                          max={1.8}
                          step={0.05}
                          value={textOverlay.size}
                          onChange={(e) =>
                            setTextOverlay((prev) => ({ ...prev, size: Number(e.target.value) }))
                          }
                          className="h-1.5 w-full accent-[#D1116B] cursor-pointer"
                        />
                      </label>
                      <label className="flex flex-col gap-0.5">
                        <span className="text-[10px] font-semibold theme-muted">Altura texto</span>
                        <input
                          type="range"
                          min={-0.45}
                          max={0.45}
                          step={0.02}
                          value={textOverlay.offsetY}
                          onChange={(e) =>
                            setTextOverlay((prev) => ({
                              ...prev,
                              offsetY: Number(e.target.value),
                            }))
                          }
                          className="h-1.5 w-full accent-[#D1116B] cursor-pointer"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>

              {/* Colors */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold theme-muted">Color base</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {VESSEL_COLOR_SWATCHES.map((swatch) => (
                      <button
                        key={`base-${swatch.id}`}
                        type="button"
                        title={swatch.label}
                        aria-label={`Color base ${swatch.label}`}
                        onClick={() => setBaseColor(swatch.hex)}
                        className={`h-6 w-6 rounded-full border transition-transform cursor-pointer ${
                          baseColor.toLowerCase() === swatch.hex.toLowerCase()
                            ? 'scale-110 ring-2 ring-[#D1116B] ring-offset-1'
                            : 'border-black/20 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-[11px] font-semibold theme-muted">
                    {isPhoneCase ? 'Borde TPU' : 'Asa / Interior / Tapa'}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {VESSEL_COLOR_SWATCHES.map((swatch) => (
                      <button
                        key={`accent-${swatch.id}`}
                        type="button"
                        title={swatch.label}
                        aria-label={`Detalle ${swatch.label}`}
                        onClick={() => setAccentColor(swatch.hex)}
                        className={`h-6 w-6 rounded-full border transition-transform cursor-pointer ${
                          accentColor.toLowerCase() === swatch.hex.toLowerCase()
                            ? 'scale-110 ring-2 ring-[#00A8C8] ring-offset-1'
                            : 'border-black/20 hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Finish */}
              <div>
                <p className="mb-1.5 text-[11px] font-semibold theme-muted">Acabado</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {FINISH_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFinish(opt.id)}
                      className={`h-9 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        finish === opt.id ? 'theme-accent-bg text-white border-transparent' : softSurface
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Primary Order CTA */}
            <button
              type="button"
              disabled={isOrdering}
              onClick={handleOrderDesign}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-full theme-accent-bg px-6 text-sm font-extrabold text-white shadow-md transition-transform hover:scale-[1.01] active:scale-[0.98] disabled:opacity-60 cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>
                {isOrdering
                  ? 'Preparando diseño...'
                  : `Pedir este diseño · ${currentVessel.priceLabel}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
