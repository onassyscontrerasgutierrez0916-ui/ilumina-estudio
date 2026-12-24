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

const BRAND_COLORS = ['#00A8C8', '#EE3B88', '#FFD13B'];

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

    const spawnMotionSparks = (x: number, y: number, vx: number, vy: number, isTouch: boolean) => {
      const speed = Math.hypot(vx, vy);
      const count = speed > 16 ? (isTouch ? 3 : 2) : Math.random() < (isTouch ? 0.8 : 0.45) ? 1 : 0;

      for (let i = 0; i < count; i++) {
        const spread = (Math.random() - 0.5) * 1.4;
        const baseAngle = Math.atan2(-vy, -vx) + spread;
        const mag = 0.6 + Math.random() * Math.min(2.6, speed * 0.08 + 1.0);
        const kind: 'star' | 'dot' = Math.random() < 0.42 ? 'star' : 'dot';

        sparks.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 10,
          vx: Math.cos(baseAngle) * mag,
          vy: Math.sin(baseAngle) * mag - 0.25,
          size: kind === 'star' ? 5 + Math.random() * 5.5 : 2.5 + Math.random() * 4.5,
          alpha: 0.92,
          decay: kind === 'star' ? 0.026 + Math.random() * 0.014 : 0.022 + Math.random() * 0.012,
          color: BRAND_COLORS[Math.floor(Math.random() * BRAND_COLORS.length)],
          rotation: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 0.14,
          kind,
        });
      }

      if (sparks.length > 95) {
        sparks.splice(0, sparks.length - 95);
      }
    };

    const spawnBurst = (x: number, y: number) => {
      const c1 = BRAND_COLORS[Math.floor(colorFloat) % BRAND_COLORS.length];
      const c2 = BRAND_COLORS[(Math.floor(colorFloat) + 1) % BRAND_COLORS.length];
      colorFloat += 1;

      // Double concentric shockwave rings
      ripples.push(
        {
          x,
          y,
          radius: 5,
          maxRadius: 48,
          alpha: 0.78,
          color: c1,
          lineWidth: 2.6,
        },
        {
          x,
          y,
          radius: 2,
          maxRadius: 72,
          alpha: 0.42,
          color: c2,
          lineWidth: 1.6,
        }
      );

      // Radial mix of 4-point sparkles and soft droplets
      const burstCount = 12;
      for (let i = 0; i < burstCount; i++) {
        const angle = (Math.PI * 2 * i) / burstCount + (Math.random() - 0.5) * 0.24;
        const speed = 1.9 + Math.random() * 2.8;
        const kind: 'star' | 'dot' = i % 2 === 0 ? 'star' : 'dot';

        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: kind === 'star' ? 5.5 + Math.random() * 5 : 2.8 + Math.random() * 3.8,
          alpha: 0.95,
          decay: 0.025 + Math.random() * 0.015,
          color: BRAND_COLORS[i % BRAND_COLORS.length],
          rotation: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 0.18,
          kind,
        });
      }

      if (ripples.length > 14) {
        ripples.splice(0, ripples.length - 14);
      }
      if (sparks.length > 110) {
        sparks.splice(0, sparks.length - 110);
      }
    };

    const drawRibbon = (dark: boolean) => {
      if (ribbon.length < 2) return;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';

      // Soft outer glow + crisp glowing silk core along true C1 quadratic spline
      for (let i = 1; i < ribbon.length - 1; i++) {
        const p0 = ribbon[i - 1];
        const p1 = ribbon[i];
        const p2 = ribbon[i + 1];
        const life = Math.min(p0.life, p1.life, p2.life);
        if (life <= 0.02) continue;

        if (
          Math.hypot(p1.x - p0.x, p1.y - p0.y) > 130 ||
          Math.hypot(p2.x - p1.x, p2.y - p1.y) > 130
        ) {
          continue;
        }

        const startX = (p0.x + p1.x) * 0.5;
        const startY = (p0.y + p1.y) * 0.5;
        const endX = (p1.x + p2.x) * 0.5;
        const endY = (p1.y + p2.y) * 0.5;

        ctx.globalAlpha = life * (dark ? 0.28 : 0.2);
        ctx.strokeStyle = p1.color;
        ctx.lineWidth = life * 19;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(p1.x, p1.y, endX, endY);
        ctx.stroke();

        ctx.globalAlpha = life * (dark ? 0.88 : 0.7);
        ctx.lineWidth = life * 6.5;
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.quadraticCurveTo(p1.x, p1.y, endX, endY);
        ctx.stroke();
      }

      ctx.restore();
    };

    const drawAura = (dark: boolean) => {
      if (auraAlpha <= 0.02 || pointerX < -100) return;

      const radius = auraPressed ? 54 : 38;
      const color = BRAND_COLORS[Math.floor(colorFloat) % BRAND_COLORS.length];

      ctx.save();
      ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      const grad = ctx.createRadialGradient(pointerX, pointerY, 0, pointerX, pointerY, radius);
      grad.addColorStop(0, `${color}${dark ? '66' : '44'}`);
      grad.addColorStop(0.5, `${color}${dark ? '24' : '18'}`);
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

      // Decay and render silk ribbon
      for (let i = ribbon.length - 1; i >= 0; i--) {
        ribbon[i].life -= 0.036;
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
