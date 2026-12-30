import { useEffect, useRef } from 'react';

interface RibbonPoint {
  x: number;
  y: number;
  life: number; // 1 -> 0
  color: string;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  decay: number;
  color: string;
  rotation: number;
  vRot: number;
  kind: 'star' | 'dot';
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
  lineWidth: number;
}

const BRAND_COLORS = ['#148FA8', '#BF2668', '#D8B448'];

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  rotation: number
) {
  const inner = radius * 0.28;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? radius : inner;
    const angle = (Math.PI * i) / 4;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function PointerTrail() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const ribbon: RibbonPoint[] = [];
    const sparks: Spark[] = [];
    const ripples: Ripple[] = [];

    let colorFloat = 0;
    let pointerX = -1000;
    let pointerY = -1000;
    let lastX = -1000;
    let lastY = -1000;
    let auraAlpha = 0;
    let auraPressed = false;
    let lastActiveTime = 0;
    let rafId: number | null = null;

    const sampleColor = () => {
      const idx = Math.floor(colorFloat) % BRAND_COLORS.length;
      colorFloat += 0.22;
      return BRAND_COLORS[idx];
    };

    const isDarkTheme = () => document.documentElement.dataset.theme === 'oscuro';

    const spawnMotionSparks = (_x: number, _y: number, _vx: number, _vy: number, _isTouch: boolean) => {
      // Quiet refinement: motion sparkles removed so the cursor feels calm and unhurried.
    };

    const spawnBurst = (x: number, y: number) => {
      const c1 = BRAND_COLORS[Math.floor(colorFloat) % BRAND_COLORS.length];
      colorFloat += 1;

      ripples.push({
        x,
        y,
        radius: 6,
        maxRadius: 34,
        alpha: 0.26,
        color: c1,
        lineWidth: 1.25,
      });

      if (ripples.length > 6) {
        ripples.splice(0, ripples.length - 6);
      }
    };

    const drawRibbon = (dark: boolean) => {
      if (ribbon.length < 2) return;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalCompositeOperation = 'source-over';

      for (let i = 1; i < ribbon.length - 1; i++) {
        const p0 = ribbon[i - 1];
        const p1 = ribbon[i];
        const p2 = ribbon[i + 1];
        const life = Math.min(p0.life, p1.life, p2.life);
        if (life <= 0.03) continue;

        if (
          Math.hypot(p1.x - p0.x, p1.y - p0.y) > 120 ||
          Math.hypot(p2.x - p1.x, p2.y - p1.y) > 120
        ) {
          continue;
        }

        const startX = (p0.x + p1.x) * 0.5;
        const startY = (p0.y + p1.y) * 0.5;
        const endX = (p1.x + p2.x) * 0.5;
        const endY = (p1.y + p2.y) * 0.5;

        ctx.globalAlpha = life * (dark ? 0.2 : 0.14);
        ctx.strokeStyle = p1.color;
        ctx.lineWidth = life * 3;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(p1.x, p1.y, endX, endY);
        ctx.stroke();
      }

      ctx.restore();
    };

    const drawAura = (dark: boolean) => {
      if (auraAlpha <= 0.02 || pointerX < -100) return;

      const radius = auraPressed ? 28 : 22;
      const color = BRAND_COLORS[Math.floor(colorFloat) % BRAND_COLORS.length];

      ctx.save();
      ctx.globalCompositeOperation = 'source-over';
      const grad = ctx.createRadialGradient(pointerX, pointerY, 0, pointerX, pointerY, radius);
      grad.addColorStop(0, `${color}${dark ? '24' : '16'}`);
      grad.addColorStop(1, `${color}00`);

      ctx.globalAlpha = auraAlpha;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(pointerX, pointerY, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const tick = () => {
      const now = performance.now();
      const dark = isDarkTheme();

      ctx.clearRect(0, 0, width, height);

      // Smoothly decay aura when pointer stops moving
      if (now - lastActiveTime > 120 && !auraPressed) {
        auraAlpha *= 0.9;
      } else {
        auraAlpha = Math.min(1, auraAlpha + 0.14);
      }

      drawAura(dark);

      // Decay and render subtle ink ribbon
      for (let i = ribbon.length - 1; i >= 0; i--) {
        ribbon[i].life -= 0.065;
        if (ribbon[i].life <= 0) {
          ribbon.splice(i, 1);
        }
      }
      drawRibbon(dark);

      // Concentric tap ripples
      ctx.save();
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.radius += (r.maxRadius - r.radius) * 0.13 + 0.7;
        r.alpha -= 0.028;

        if (r.alpha <= 0.01 || r.radius >= r.maxRadius) {
          ripples.splice(i, 1);
          continue;
        }

        ctx.globalAlpha = r.alpha;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.lineWidth;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Sparkles & droplets
      ctx.save();
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.955;
        s.vy *= 0.955;
        s.rotation += s.vRot;
        s.size *= 0.968;
        s.alpha -= s.decay;

        if (s.alpha <= 0.01 || s.size <= 0.5) {
          sparks.splice(i, 1);
          continue;
        }

        ctx.globalAlpha = s.alpha;
        ctx.fillStyle = s.color;
        if (s.kind === 'star') {
          drawFourPointStar(ctx, s.x, s.y, s.size, s.rotation);
        } else {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      if (ribbon.length > 0 || sparks.length > 0 || ripples.length > 0 || auraAlpha > 0.02) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    const ensureAnimating = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const pushPoint = (x: number, y: number, isTouch: boolean) => {
      const now = performance.now();
      const vx = lastX < -100 ? 0 : x - lastX;
      const vy = lastY < -100 ? 0 : y - lastY;
      const dist = Math.hypot(vx, vy);

      if (dist < 4 && now - lastActiveTime < 22) return;

      pointerX = x;
      pointerY = y;
      lastX = x;
      lastY = y;
      lastActiveTime = now;
      auraAlpha = Math.max(auraAlpha, 0.85);

      ribbon.push({ x, y, life: 1, color: sampleColor() });
      if (ribbon.length > 36) {
        ribbon.shift();
      }

      spawnMotionSparks(x, y, vx, vy, isTouch);
      ensureAnimating();
    };

    const handlePointerMove = (event: PointerEvent) => {
      pushPoint(event.clientX, event.clientY, event.pointerType === 'touch');
    };

    const handlePointerDown = (event: PointerEvent) => {
      auraPressed = true;
      pointerX = event.clientX;
      pointerY = event.clientY;
      lastX = event.clientX;
      lastY = event.clientY;
      lastActiveTime = performance.now();
      auraAlpha = 1;
      ribbon.push({ x: event.clientX, y: event.clientY, life: 1, color: sampleColor() });
      spawnBurst(event.clientX, event.clientY);
      ensureAnimating();
    };

    const handlePointerUp = () => {
      auraPressed = false;
      // Break ribbon continuity gently on lift
      lastX = -1000;
      lastY = -1000;
    };

    const handleTouchMove = (event: TouchEvent) => {
      const touch = event.touches[0];
      if (!touch) return;
      pushPoint(touch.clientX, touch.clientY, true);
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', handlePointerUp, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handlePointerUp, { passive: true });

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handlePointerUp);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50"
    />
  );
}
