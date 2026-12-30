import * as THREE from 'three';
import { MUG_HANDLE_GAP_HALF } from './models';
import type { PhotoTransform, TextOverlayState, VesselId } from './types';

// Exact UV horizontal centers for +Z (front) and -Z (back) on LatheGeometry mug wrap sleeves
const MUG_WRAP_SPAN = Math.PI * 2 - MUG_HANDLE_GAP_HALF * 2;
const MUG_U_FRONT = (Math.PI * 1.5 - MUG_HANDLE_GAP_HALF) / MUG_WRAP_SPAN;
const MUG_U_BACK = (Math.PI * 0.5 - MUG_HANDLE_GAP_HALF) / MUG_WRAP_SPAN;

export interface SublimationDrawOptions {
  vesselId: VesselId;
  baseColor: string;
  image: HTMLImageElement | null;
  photoTransform: PhotoTransform;
  textOverlay: TextOverlayState;
}

export const WRAP_CANVAS_WIDTH = 2048;
export const WRAP_CANVAS_HEIGHT = 1024;
export const CASE_CANVAS_WIDTH = 1024;
// Matches the iPhone 18 Pro Max printable insert aspect (1.192 / 1.989 ≈ 0.5993) within <0.2%
export const CASE_CANVAS_HEIGHT = 1712;

// Shared tiling transforms so paired roughness + bump maps on the same material never drift
export const CERAMIC_MAP_REPEAT: readonly [number, number] = [3, 2];
export const BRUSHED_MAP_REPEAT: readonly [number, number] = [2, 3];
export const TPU_MAP_REPEAT: readonly [number, number] = [6, 6];

export function configureTextureSampling(
  tex: THREE.Texture,
  options: {
    colorSpace: THREE.ColorSpace;
    wrap?: THREE.Wrapping;
    anisotropy?: number;
    repeat?: readonly [number, number];
  }
): THREE.Texture {
  tex.colorSpace = options.colorSpace;
  const wrap = options.wrap ?? THREE.ClampToEdgeWrapping;
  tex.wrapS = wrap;
  tex.wrapT = wrap;
  if (options.repeat) {
    tex.repeat.set(options.repeat[0], options.repeat[1]);
  }
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  if (options.anisotropy !== undefined) {
    tex.anisotropy = options.anisotropy;
  }
  tex.needsUpdate = true;
  return tex;
}

function isDarkColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.48;
}

/**
 * Draws the high-resolution sublimation artwork wrap texture onto a 2048×1024 canvas
 * (or 1024×2048 vertical portrait canvas for the iPhone case).
 */
export function drawSublimationCanvas(
  canvas: HTMLCanvasElement,
  options: SublimationDrawOptions,
  /** 1 = vista en pantalla; 2 = archivo de impresión al doble de resolución. */
  scale = 1
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.width / scale;
  const H = canvas.height / scale;
  const isCase = options.vesselId === 'funda_iphone';

  // 1. Clear to transparent so unprinted areas reveal the true PBR porcelain/steel/insert body seamlessly
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const isDark = isDarkColor(options.baseColor);

  // 2. Uploaded Photo OR Tasteful Default Ilumina Estudio Sample Artwork
  if (options.image) {
    const img = options.image;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;

    if (iw > 0 && ih > 0) {
      const { zoom, offsetX, offsetY, rotation, fit } = options.photoTransform;
      const canvasRatio = W / H;
      const imgRatio = iw / ih;

      let drawW = W;
      let drawH = H;

      if (fit === 'cover') {
        if (imgRatio > canvasRatio) {
          drawH = H;
          drawW = H * imgRatio;
        } else {
          drawW = W;
          drawH = W / imgRatio;
        }
      } else {
        if (imgRatio > canvasRatio) {
          drawW = W * 0.9;
          drawH = drawW / imgRatio;
        } else {
          drawH = H * 0.9;
          drawW = drawH * imgRatio;
        }
      }

      const cx = W * 0.5 + offsetX * (W * 0.5);
      const cy = H * 0.5 + offsetY * (H * 0.45);
      const rad = (rotation * Math.PI) / 180;

      // Wrap horizontally on cylindrical mugs/tumblers; draw single crisp portrait on phone case
      const drawOffsets = isCase ? [0] : [-W, 0, W];

      for (const shift of drawOffsets) {
        ctx.save();
        ctx.translate(cx + shift, cy);
        ctx.rotate(rad);
        ctx.scale(zoom, zoom);
        ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
        ctx.restore();
      }
    }
  } else {
    drawDefaultStudioArtwork(ctx, W, H, options.vesselId, isDark);
  }

  // 3. Optional Custom Text Overlay
  // For mugs (handle at +X), front face (+Z) sits near u = 0.75; tumblers & case center at u = 0.5
  const trimmedText = options.textOverlay.text.trim();
  if (trimmedText.length > 0) {
    const isMug = options.vesselId === 'taza' || options.vesselId === 'taza_conica';
    const baseFont = isCase ? 104 : 92;
    const fontSize = Math.round(baseFont * Math.max(0.5, Math.min(1.8, options.textOverlay.size)));
    ctx.save();
    ctx.font = `800 ${fontSize}px "Bricolage Grotesque", "DM Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const baseTx = isMug ? W * MUG_U_FRONT : W * 0.5;
    const baseTy = isCase ? H * 0.52 : H * 0.5;
    const tx = baseTx + options.photoTransform.offsetX * (W * (isCase ? 0.35 : 0.25));
    const ty = baseTy + options.textOverlay.offsetY * H * 0.65;

    ctx.shadowColor = isDarkColor(options.textOverlay.color)
      ? 'rgba(255,255,255,0.45)'
      : 'rgba(11,13,18,0.45)';
    ctx.shadowBlur = (options.image ? 18 : 6) * scale;
    ctx.shadowOffsetY = 2 * scale;

    ctx.fillStyle = options.textOverlay.color;
    ctx.fillText(trimmedText, tx, ty, W * (isCase ? 0.82 : 0.5));
    ctx.restore();
  }

  ctx.restore();
}

function drawDefaultStudioArtwork(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  vesselId: VesselId,
  isDark: boolean
): void {
  if (vesselId === 'funda_iphone') {
    const cx = W * 0.5;
    const cy = H * 0.52; // Centered cleanly in the printable back panel below the camera bar

    // Soft sweeping diagonal CMY sublimation accent behind emblem
    const grad = ctx.createLinearGradient(0, H * 0.14, W, H * 0.9);
    grad.addColorStop(0, '#00A8C8');
    grad.addColorStop(0.5, '#D1116B');
    grad.addColorStop(1, '#FFD13B');

    ctx.save();
    ctx.globalAlpha = isDark ? 0.28 : 0.16;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.36);
    ctx.bezierCurveTo(W * 0.3, H * 0.24, W * 0.72, H * 0.5, W, H * 0.32);
    ctx.lineTo(W, H * 0.7);
    ctx.bezierCurveTo(W * 0.72, H * 0.84, W * 0.28, H * 0.58, 0, H * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    const rings = [
      { x: cx - 220, y: cy - 185, r: 90, color: '#00A8C8', alpha: isDark ? 0.3 : 0.18 },
      { x: cx + 230, y: cy + 210, r: 112, color: '#D1116B', alpha: isDark ? 0.3 : 0.18 },
      { x: cx + 190, y: cy - 220, r: 60, color: '#FFD13B', alpha: isDark ? 0.45 : 0.3 },
    ];
    for (const ring of rings) {
      ctx.save();
      ctx.globalAlpha = ring.alpha;
      ctx.fillStyle = ring.color;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const frameW = 720;
    const frameH = 380;
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.28)' : 'rgba(11,13,18,0.14)';
    ctx.lineWidth = 5;
    ctx.strokeRect(cx - frameW / 2, cy - frameH / 2, frameW, frameH);

    ctx.fillStyle = '#00A8C8';
    ctx.fillRect(cx - 84, cy - 118, 54, 14);
    ctx.fillStyle = '#D1116B';
    ctx.fillRect(cx - 27, cy - 118, 54, 14);
    ctx.fillStyle = '#FFD13B';
    ctx.fillRect(cx + 30, cy - 118, 54, 14);

    ctx.fillStyle = isDark ? '#FFFFFF' : '#0B0D12';
    ctx.font = '800 84px "Bricolage Grotesque", "DM Sans", sans-serif';
    ctx.fillText('TU FOTO AQUÍ', cx, cy - 10);

    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.78)' : '#475467';
    ctx.font = '600 34px "DM Sans", sans-serif';
    ctx.fillText('18 PRO MAX · ILUMINA', cx, cy + 92);
    ctx.restore();
    return;
  }

  const cy = H * 0.5;
  const isMug = vesselId === 'taza' || vesselId === 'taza_conica';

  // Flowing CMY sublimation silk ribbon sweeping seamlessly all the way to the handle
  const ribbonGrad = ctx.createLinearGradient(0, cy - H * 0.28, W, cy + H * 0.28);
  ribbonGrad.addColorStop(0, '#00A8C8');
  ribbonGrad.addColorStop(0.35, '#00A8C8');
  ribbonGrad.addColorStop(0.55, '#D1116B');
  ribbonGrad.addColorStop(0.85, '#FFD13B');
  ribbonGrad.addColorStop(1, '#00A8C8');

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, cy + H * 0.14);
  ctx.bezierCurveTo(W * 0.22, cy - H * 0.34, W * 0.42, cy + H * 0.34, W * 0.65, cy - H * 0.16);
  ctx.bezierCurveTo(W * 0.82, cy - H * 0.42, W * 0.92, cy + H * 0.28, W, cy + H * 0.14);
  ctx.lineTo(W, cy + H * 0.26);
  ctx.bezierCurveTo(W * 0.9, cy + H * 0.42, W * 0.8, cy - H * 0.22, W * 0.63, cy - H * 0.02);
  ctx.bezierCurveTo(W * 0.41, cy + H * 0.48, W * 0.2, cy - H * 0.18, 0, cy + H * 0.26);
  ctx.closePath();
  ctx.globalAlpha = isDark ? 0.34 : 0.22;
  ctx.fillStyle = ribbonGrad;
  ctx.fill();
  ctx.restore();

  // For mugs: render crisp brand emblem dead-center on BOTH front (+Z) and back (-Z) faces
  const emblemCenters = isMug ? [W * MUG_U_BACK, W * MUG_U_FRONT] : [W * 0.5];

  for (const cx of emblemCenters) {
    const rings = [
      { x: cx - 220, y: cy - 115, r: 62, color: '#00A8C8', alpha: isDark ? 0.32 : 0.18 },
      { x: cx + 210, y: cy + 100, r: 78, color: '#D1116B', alpha: isDark ? 0.32 : 0.18 },
      { x: cx + 140, y: cy - 135, r: 40, color: '#FFD13B', alpha: isDark ? 0.46 : 0.32 },
    ];
    for (const ring of rings) {
      ctx.save();
      ctx.globalAlpha = ring.alpha;
      ctx.fillStyle = ring.color;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const frameW = isMug ? 560 : 700;
    const frameH = isMug ? 280 : 310;
    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.28)' : 'rgba(11,13,18,0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(cx - frameW / 2, cy - frameH / 2, frameW, frameH);

    // Tiny tri-color ink bar above title
    ctx.fillStyle = '#00A8C8';
    ctx.fillRect(cx - 66, cy - 92, 42, 10);
    ctx.fillStyle = '#D1116B';
    ctx.fillRect(cx - 21, cy - 92, 42, 10);
    ctx.fillStyle = '#FFD13B';
    ctx.fillRect(cx + 24, cy - 92, 42, 10);

    ctx.fillStyle = isDark ? '#FFFFFF' : '#0B0D12';
    ctx.font = `800 ${isMug ? 68 : 92}px "Bricolage Grotesque", "DM Sans", sans-serif`;
    ctx.fillText('TU FOTO AQUÍ', cx, cy - 4);

    ctx.fillStyle = isDark ? 'rgba(255,255,255,0.78)' : '#475467';
    ctx.font = `600 ${isMug ? 28 : 34}px "DM Sans", sans-serif`;
    ctx.fillText('ILUMINA ESTUDIO · 3D', cx, cy + 72);
    ctx.restore();
  }
}

/**
 * Generates a subtle procedural roughness micro-grain map so ceramic glaze
 * and brushed stainless steel catch light realistically up close.
 */
export function createMicroGrainTexture(
  type: 'ceramic' | 'brushed',
  size = 512
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    if (type === 'brushed') {
      // Roughness map multiplies material.roughness; keep mean ~0.84 for crisp anisotropic brushed streaks
      ctx.fillStyle = '#D6D6D6';
      ctx.fillRect(0, 0, size, size);
      let seed = 421;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
      };
      // Fine circumferential brushed stainless steel streaks
      for (let y = 0; y < size; y++) {
        const base = 214 + Math.sin(y * 0.17) * 10 + (rand() - 0.5) * 44;
        const shade = Math.max(170, Math.min(252, Math.floor(base)));
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(0, y, size, 1);
      }
      // Subtle longer bright/dark metallic hairline passes
      for (let i = 0; i < 420; i++) {
        const y = Math.floor(rand() * size);
        const x = Math.floor(rand() * size);
        const len = 60 + Math.floor(rand() * 220);
        const alpha = 0.08 + rand() * 0.16;
        ctx.fillStyle = rand() > 0.45 ? `rgba(255,255,255,${alpha})` : `rgba(110,110,110,${alpha})`;
        ctx.fillRect(x, y, len, 1);
      }
    } else {
      // Subtle micro-variation near 1.0 so mat.roughness accurately separates brillante (0.095) and mate (0.66)
      ctx.fillStyle = '#F3F3F3';
      ctx.fillRect(0, 0, size, size);
      const imageData = ctx.getImageData(0, 0, size, size);
      const d = imageData.data;
      let seed = 919;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
      };
      for (let i = 0; i < d.length; i += 4) {
        const v = Math.floor(243 + (rand() - 0.5) * 16);
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
      ctx.putImageData(imageData, 0, 0);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  configureTextureSampling(tex, {
    colorSpace: THREE.NoColorSpace,
    wrap: THREE.RepeatWrapping,
    repeat: type === 'brushed' ? BRUSHED_MAP_REPEAT : CERAMIC_MAP_REPEAT,
  });
  return tex;
}

/**
 * Generates a delicate ceramic kiln micro-bump map so porcelain glaze catches
 * soft studio light naturally instead of looking mathematically sterile.
 */
export function createCeramicBumpTexture(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const imgData = ctx.createImageData(size, size);
    const d = imgData.data;
    const k1 = (Math.PI * 2) / size;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        // Seamless tileable multi-scale kiln-glaze undulation (wide range avoids 8-bit quantization banding)
        const wave =
          Math.sin(y * k1 * 6) * 8.2 +
          Math.sin(x * k1 * 4 + y * k1 * 3) * 9.5 +
          Math.cos(x * k1 * 2 - y * k1 * 5) * 7.1 +
          Math.sin(x * k1 * 11 - y * k1 * 7) * 4.2 +
          Math.cos(x * k1 * 19 + y * k1 * 13) * 1.8;
        const v = Math.max(0, Math.min(255, Math.round(128 + wave)));
        const idx = (y * size + x) * 4;
        d[idx] = v;
        d[idx + 1] = v;
        d[idx + 2] = v;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  configureTextureSampling(tex, {
    colorSpace: THREE.NoColorSpace,
    wrap: THREE.RepeatWrapping,
    repeat: CERAMIC_MAP_REPEAT,
  });
  return tex;
}

/**
 * Generates a fine stippled elastomer micro-grain bump map for matte rubberized TPU
 * phone case bumpers and silicone bottle boots/grips.
 */
export function createTpuBumpTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const imgData = ctx.createImageData(size, size);
    const d = imgData.data;
    let seed = 733;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.floor(104 + rand() * 48);
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  configureTextureSampling(tex, {
    colorSpace: THREE.NoColorSpace,
    wrap: THREE.RepeatWrapping,
    repeat: TPU_MAP_REPEAT,
  });
  return tex;
}

/**
 * Generates concentric optical Fresnel rings for the iPhone Adaptive True Tone flash lens.
 */
export function createFlashFresnelTexture(size = 256): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = size / 2;
    const cy = size / 2;
    const rMax = size * 0.49;

    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, rMax);
    grad.addColorStop(0, '#FFFDF5');
    grad.addColorStop(0.28, '#F8EDD2');
    grad.addColorStop(0.62, '#EFE2C3');
    grad.addColorStop(0.88, '#D7C8A6');
    grad.addColorStop(1, '#B8AA8B');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle concentric optical diffuser rings
    for (let r = 14; r < rMax; r += 11) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, r + 2.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(130,115,82,0.18)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Center quad-LED emitter warmth glow
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, rMax * 0.3);
    core.addColorStop(0, 'rgba(255,250,225,0.95)');
    core.addColorStop(1, 'rgba(255,244,204,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, rMax * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  configureTextureSampling(tex, { colorSpace: THREE.SRGBColorSpace });
  return tex;
}

/**
 * Generates a subtle kiln-stamped or laser-etched bottom base mark for mugs and tumblers.
 */
export function createBottomStampTexture(
  title: string,
  subtitle: string,
  isDark = false,
  size = 512
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = isDark ? '#CBD3DC' : '#F3F4F6';
    ctx.fillRect(0, 0, size, size);

    // Subtle concentric lathe turning marks
    const cx = size / 2;
    const cy = size / 2;
    for (let r = 20; r < size * 0.49; r += 8) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? 'rgba(0,0,0,0.035)' : 'rgba(15,23,42,0.025)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const ink = isDark ? 'rgba(30,41,59,0.58)' : 'rgba(71,85,105,0.42)';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 38px "DM Sans", sans-serif';
    ctx.fillText(title, cx, cy - 18);

    ctx.font = '600 24px "DM Sans", sans-serif';
    ctx.fillText(subtitle, cx, cy + 24);
  }
  const tex = new THREE.CanvasTexture(canvas);
  configureTextureSampling(tex, { colorSpace: THREE.SRGBColorSpace });
  return tex;
}

/**
 * Generates a realistic dark OLED display glass texture with subtle curved studio
 * reflection sheen and razor-thin edge bezel detail for the front of the iPhone.
 */
export function createOledScreenTexture(sizeW = 512, sizeH = 1024): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = sizeW;
  canvas.height = sizeH;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, sizeW, sizeH);
    bg.addColorStop(0, '#0D131D');
    bg.addColorStop(0.32, '#070A10');
    bg.addColorStop(0.68, '#090D15');
    bg.addColorStop(1, '#101826');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, sizeW, sizeH);

    // Subtle soft diagonal studio window reflection across sleeping OLED glass
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sizeW * 0.08, 0);
    ctx.lineTo(sizeW * 0.56, 0);
    ctx.lineTo(sizeW * 0.14, sizeH);
    ctx.lineTo(-sizeW * 0.18, sizeH);
    ctx.closePath();
    const sheen = ctx.createLinearGradient(0, 0, sizeW * 0.5, sizeH * 0.65);
    sheen.addColorStop(0, 'rgba(210,228,255,0.085)');
    sheen.addColorStop(0.45, 'rgba(210,228,255,0.025)');
    sheen.addColorStop(1, 'rgba(210,228,255,0)');
    ctx.fillStyle = sheen;
    ctx.fill();
    ctx.restore();

    // Very faint edge reflection mimicking 2.5D curved ceramic shield glass
    ctx.strokeStyle = 'rgba(220,234,255,0.16)';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, sizeW - 20, sizeH - 20);
  }
  const tex = new THREE.CanvasTexture(canvas);
  configureTextureSampling(tex, { colorSpace: THREE.SRGBColorSpace });
  return tex;
}

/**
 * Generates paired procedural chiseled-stone / raw-concrete / limestone PBR textures
 * (albedo + linear roughness + bump) for the floating display slab and podium.
 */
export function createPodiumSurfaceTextures(
  mode: 'spotlight' | 'editorial' | 'claro',
  size = 1024
): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const palette =
    mode === 'spotlight'
      ? { base: [132, 130, 126], vein: [72, 70, 68], highlight: [196, 193, 187], rBase: 214 }
      : mode === 'claro'
        ? { base: [212, 218, 226], vein: [176, 184, 198], highlight: [238, 242, 247], rBase: 168 }
        : { base: [206, 196, 182], vein: [164, 150, 134], highlight: [234, 226, 214], rBase: 178 };

  if (cCtx && rCtx && bCtx) {
    cCtx.fillStyle = `rgb(${palette.base[0]},${palette.base[1]},${palette.base[2]})`;
    cCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = `rgb(${palette.rBase},${palette.rBase},${palette.rBase})`;
    rCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = 'rgb(128,128,128)';
    bCtx.fillRect(0, 0, size, size);

    let seed = mode === 'spotlight' ? 137 : mode === 'claro' ? 47 : 19;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    // Broad organic stone density clouds
    for (let i = 0; i < 65; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = size * (0.04 + rand() * 0.14);
      const isDarkPatch = rand() > 0.45;
      const grad = cCtx.createRadialGradient(x, y, 0, x, y, r);
      const col = isDarkPatch ? palette.vein : palette.highlight;
      grad.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${0.1 + rand() * 0.18})`);
      grad.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
      cCtx.fillStyle = grad;
      cCtx.fillRect(x - r, y - r, r * 2, r * 2);

      const bGrad = bCtx.createRadialGradient(x, y, 0, x, y, r);
      const bv = isDarkPatch ? 82 : 172;
      bGrad.addColorStop(0, `rgba(${bv},${bv},${bv},${0.22 + rand() * 0.25})`);
      bGrad.addColorStop(1, 'rgba(128,128,128,0)');
      bCtx.fillStyle = bGrad;
      bCtx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    // Chiseled sedimentary horizontal cracks & rock striations
    const strataCount = mode === 'spotlight' ? 58 : 26;
    for (let i = 0; i < strataCount; i++) {
      const y = rand() * size;
      const thick = mode === 'spotlight' ? 1.5 + rand() * 7 : 2 + rand() * 4;
      const isFissure = mode === 'spotlight' && rand() > 0.52;
      cCtx.strokeStyle = isFissure
        ? `rgba(28,27,26,${0.25 + rand() * 0.35})`
        : `rgba(${palette.vein[0]},${palette.vein[1]},${palette.vein[2]},${0.12 + rand() * 0.2})`;
      cCtx.lineWidth = thick;
      cCtx.beginPath();
      bCtx.beginPath();
      for (let x = 0; x <= size; x += 18) {
        const wave =
          Math.sin(x * 0.018 + i * 2.1) * (6 + rand() * 3) +
          Math.cos(x * 0.065 + i * 0.9) * 3;
        if (x === 0) {
          cCtx.moveTo(x, y + wave);
          bCtx.moveTo(x, y + wave);
        } else {
          cCtx.lineTo(x, y + wave);
          bCtx.lineTo(x, y + wave);
        }
      }
      cCtx.stroke();

      bCtx.strokeStyle = isFissure
        ? `rgba(28,28,28,${0.45 + rand() * 0.4})`
        : `rgba(88,88,88,${0.25 + rand() * 0.25})`;
      bCtx.lineWidth = thick * 1.1;
      bCtx.stroke();
    }

    // Crisp mineral pits, porous grit & tiny stone aggregate flecks
    const gritCount = mode === 'spotlight' ? 6800 : 2800;
    for (let i = 0; i < gritCount; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.5 + rand() * (mode === 'spotlight' ? 2.4 : 1.7);
      const dark = rand() > 0.36;
      const col = dark ? palette.vein : palette.highlight;
      cCtx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${
        (mode === 'spotlight' ? 0.14 : 0.08) + rand() * 0.24
      })`;
      cCtx.beginPath();
      cCtx.arc(x, y, r, 0, Math.PI * 2);
      cCtx.fill();

      const rv = Math.max(120, Math.min(250, Math.floor(palette.rBase + (rand() - 0.5) * 60)));
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x, y, r + 1, r + 1);

      const bv = dark ? Math.floor(45 + rand() * 55) : Math.floor(155 + rand() * 65);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, r + 0.8, r + 0.8);
    }

    // Center overhead spotlight glow baked subtly into spotlight slab top feel
    if (mode === 'spotlight') {
      const centerGlow = cCtx.createRadialGradient(
        size / 2,
        size / 2,
        size * 0.06,
        size / 2,
        size / 2,
        size * 0.48
      );
      centerGlow.addColorStop(0, 'rgba(255,250,240,0.22)');
      centerGlow.addColorStop(0.55, 'rgba(255,250,240,0.04)');
      centerGlow.addColorStop(1, 'rgba(0,0,0,0.24)');
      cCtx.fillStyle = centerGlow;
      cCtx.fillRect(0, 0, size, size);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  configureTextureSampling(map, { colorSpace: THREE.SRGBColorSpace, wrap: THREE.RepeatWrapping });

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  configureTextureSampling(roughnessMap, { colorSpace: THREE.NoColorSpace, wrap: THREE.RepeatWrapping });

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  configureTextureSampling(bumpMap, { colorSpace: THREE.NoColorSpace, wrap: THREE.RepeatWrapping });

  return { map, roughnessMap, bumpMap };
}

/**
 * Generates a bright radial overhead spotlight pool projected on the dark studio floor.
 */
export function createSpotlightPoolTexture(size = 1024): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.04,
      size / 2,
      size / 2,
      size * 0.5
    );
    grad.addColorStop(0, 'rgba(232,228,220,0.88)');
    grad.addColorStop(0.32, 'rgba(182,179,174,0.62)');
    grad.addColorStop(0.58, 'rgba(98,97,96,0.26)');
    grad.addColorStop(0.82, 'rgba(38,39,42,0.06)');
    grad.addColorStop(1, 'rgba(18,19,22,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  configureTextureSampling(tex, { colorSpace: THREE.SRGBColorSpace });
  return tex;
}

/**
 * Generates a soft-edged elliptical floating-slab shadow disc matching the reference photo.
 */
export function createFloatingShadowTexture(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.2,
      size / 2,
      size / 2,
      size * 0.49
    );
    grad.addColorStop(0, 'rgba(10,12,16,0.94)');
    grad.addColorStop(0.76, 'rgba(12,14,18,0.88)');
    grad.addColorStop(0.88, 'rgba(12,14,18,0.42)');
    grad.addColorStop(1, 'rgba(12,14,18,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  configureTextureSampling(tex, { colorSpace: THREE.SRGBColorSpace });
  return tex;
}

/**
 * Generates a soft radial contact shadow plane texture directly beneath the vessel.
 * Dual-falloff curve produces both a crisp ambient occlusion core right at the rim
 * and a wide feathered studio penumbra.
 */
export function createContactShadowTexture(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.04,
      size / 2,
      size / 2,
      size * 0.49
    );
    grad.addColorStop(0, 'rgba(8,9,12,0.82)');
    grad.addColorStop(0.28, 'rgba(8,9,12,0.52)');
    grad.addColorStop(0.54, 'rgba(8,9,12,0.18)');
    grad.addColorStop(0.78, 'rgba(8,9,12,0.04)');
    grad.addColorStop(1, 'rgba(8,9,12,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  configureTextureSampling(tex, { colorSpace: THREE.SRGBColorSpace });
  return tex;
}
