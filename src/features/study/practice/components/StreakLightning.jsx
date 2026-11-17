import { useEffect, useRef } from 'react';

const HEIGHT = 40;
const CENTER = HEIGHT / 2;
const BAR_HALF = 3;
const TAIL = 0.65;

// Strela se ovija okoli vrstice kot vijačnica. Perspektiva: spredaj je večja in svetlejša,
// zadaj manjša in temnejša; vmes jo zakrije vrstica.
function makeHelix(width, level, phase, span, x0) {
  const base = level === 3 ? 7 : level === 1 ? 4 : 6;
  const points = [];
  let theta = phase;
  const n = Math.max(2, Math.round(span / 7));
  for (let i = 0; i <= n; i++) {
    theta += 0.4 + Math.random() * 0.3;
    const z = Math.cos(theta);
    const persp = 1 + 0.3 * z;
    const r = (base + (Math.random() - 0.5) * 1.6) * persp;
    points.push({
      x: x0 + (i / n) * span + z * 2.5 + (Math.random() - 0.5) * 2,
      y: CENTER + Math.sin(theta) * r + (Math.random() - 0.5) * 1,
      z,
      taper: Math.sin((i / n) * Math.PI) * 0.7 + 0.3,
      kink: (Math.random() < 0.5 ? -1 : 1) * (1.1 + Math.random() * 0.9) * (level === 1 ? 0.7 : 1),
    });
  }
  return points;
}

function makeBolt(width, level) {
  const span = width * (
    level === 3 ? 0.28 + Math.random() * 0.3
      : level === 1 ? 0.12 + Math.random() * 0.12
        : 0.2 + Math.random() * 0.2
  );
  const x0 = Math.random() * Math.max(1, width - span);
  const phase = Math.random() * Math.PI * 2;
  const helices = [makeHelix(width, level, phase, span, x0)];
  if (level === 3 && Math.random() < 0.6) {
    helices.push(makeHelix(width, level, phase + Math.PI, span, x0));
  }
  return { helices, age: 0, life: 1700 + Math.random() * 600 };
}

function segmentAlpha(i, n, progress) {
  const head = progress * (n + n * TAIL);
  const behind = head - i;
  if (behind < 0) return 0;
  const fade = Math.max(0, 1 - behind / (n * TAIL));
  const flash = behind < 1.5 ? 1.25 : 1;
  return Math.min(1, fade * flash);
}

function drawHelix(ctx, helix, progress, front, color, intensity, level) {
  const n = helix.length - 1;
  const layers = [
    [6.2, 0.18, color],
    [3.4, 0.55, color],
    [1.5, 0.95, '#fff'],
  ];
  for (const [w, a, c] of layers) {
    ctx.strokeStyle = c;
    for (let i = 0; i < n; i++) {
      const p = helix[i];
      const q = helix[i + 1];
      const z = (p.z + q.z) / 2;
      if (front ? z < 0 : z >= 0) continue;
      const alpha = segmentAlpha(i, n, progress) * intensity;
      if (alpha <= 0.01) continue;
      const depth = front ? 0.75 + 0.25 * z : 0.25 + 0.1 * (z + 1);
      const scale = (0.75 + 0.45 * z) * ((p.taper + q.taper) / 2) *
        (level === 3 ? 1.1 : level === 1 ? 0.8 : 1);
      ctx.globalAlpha = Math.min(1, alpha * a * depth);
      ctx.lineWidth = Math.max(0.4, w * scale);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const length = Math.hypot(dx, dy) || 1;
      ctx.lineTo(
        (p.x + q.x) / 2 - (dy / length) * p.kink,
        (p.y + q.y) / 2 + (dx / length) * p.kink
      );
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
  }
}

// Svetloba strele se odbije na površini vrstice.
function drawSurfaceGlow(ctx, helix, progress, color, intensity, width) {
  const n = helix.length - 1;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, CENTER - BAR_HALF, width, BAR_HALF * 2);
  ctx.clip();
  ctx.shadowBlur = 0;
  ctx.fillStyle = color;
  for (let i = 0; i <= n; i++) {
    const p = helix[i];
    if (p.z < 0.2) continue;
    const alpha = segmentAlpha(Math.min(i, n - 1), n, progress) * intensity;
    if (alpha <= 0.01) continue;
    ctx.globalAlpha = alpha * 0.22 * p.z;
    ctx.beginPath();
    ctx.ellipse(p.x, CENTER, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function StreakLightning({ level }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || level < 1) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let width = 0;
    const resize = () => {
      width = canvas.clientWidth;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(HEIGHT * dpr);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const color = getComputedStyle(canvas).color;
    const bolts = [];
    let nextBolt = 0;
    let last = performance.now();
    let raf;

    const frame = (now) => {
      const dt = Math.min(64, now - last);
      last = now;

      if (now >= nextBolt && width > 20) {
        bolts.push(makeBolt(width, level));
        nextBolt = now + (
          level === 3 ? 1100 + Math.random() * 900
            : level === 1 ? 3200 + Math.random() * 1600
              : 2200 + Math.random() * 1400
        );
      }

      for (let i = bolts.length - 1; i >= 0; i--) {
        if ((bolts[i].age += dt) >= bolts[i].life) bolts.splice(i, 1);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, HEIGHT);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'miter';
      ctx.shadowColor = color;
      ctx.shadowBlur = level === 3 ? 9 : level === 1 ? 4 : 6;

      const intensity = level === 3 ? 1 : level === 1 ? 0.5 : 0.75;
      const state = bolts.map((bolt) => ({
        bolt,
        progress: bolt.age / bolt.life,
        fadeIn: Math.min(1, bolt.age / 150),
      }));

      for (const { bolt, progress, fadeIn } of state) {
        for (const h of bolt.helices) {
          drawHelix(ctx, h, progress, false, color, intensity * fadeIn, level);
        }
      }

      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;
      ctx.fillRect(0, CENTER - BAR_HALF, width, BAR_HALF * 2);
      ctx.restore();

      for (const { bolt, progress, fadeIn } of state) {
        for (const h of bolt.helices) {
          drawSurfaceGlow(ctx, h, progress, color, intensity * fadeIn, width);
        }
      }
      for (const { bolt, progress, fadeIn } of state) {
        for (const h of bolt.helices) {
          drawHelix(ctx, h, progress, true, color, intensity * fadeIn, level);
        }
      }

      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [level]);

  return <canvas ref={canvasRef} className="progress-streak__canvas" aria-hidden="true" />;
}
