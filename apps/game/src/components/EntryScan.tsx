import { useLayoutEffect, useRef } from 'react';
import { ENTRY_SCAN_MS, SCAN_ARRIVAL } from '../entryTiming';
import { Settings } from '../settings';

type Cell = { x: number; y: number; z: number; top: boolean; left: boolean; right: boolean };
const radius = 5.6;
const filled = (x: number, y: number, z: number) => x * x + y * y + z * z <= radius * radius;

// Front-facing outer cells of an isometric sphere. Draw the farthest first.
function surfaceCells() {
  const cells: Cell[] = [];
  const limit = Math.floor(radius);
  for (let x = -limit; x <= limit; x++) {
    for (let y = -limit; y <= limit; y++) {
      for (let z = -limit; z <= limit; z++) {
        if (!filled(x, y, z)) continue;
        const top = !filled(x, y + 1, z);
        const left = !filled(x, y, z + 1);
        const right = !filled(x + 1, y, z);
        if (top || left || right) cells.push({ x, y, z, top, left, right });
      }
    }
  }
  return cells.sort((a, b) => (a.x + a.y + a.z) - (b.x + b.y + b.z));
}

function blockSphere(diameter: number, dpr: number, dark: boolean) {
  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = Math.ceil(diameter * dpr);
  const ctx = sheet.getContext('2d');
  if (!ctx) return sheet;
  ctx.scale(dpr, dpr);
  ctx.translate(diameter / 2, diameter / 2);
  const unit = diameter / 12.7;
  const dx = unit / Math.sqrt(2);
  const dy = unit / Math.sqrt(6);
  const face = (points: number[], color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(0.55, unit * .035);
  ctx.strokeStyle = dark ? '#143744' : '#40616b';
  for (const cell of surfaceCells()) {
    const { x, y, z } = cell;
    const u = (x - z) * dx;
    const v = (x + z - 2 * y) * dy;
    const h = Math.round((dark ? 28 : 45) + 1.8 * y + 1.2 * z);
    const paint = (light: number) => `hsl(194, ${dark ? 30 : 24}%, ${light}%)`;
    if (cell.left) face([u-dx,v-dy, u,v, u,v+2*dy, u-dx,v+dy], paint(h + 2));
    if (cell.right) face([u,v, u+dx,v-dy, u+dx,v+dy, u,v+2*dy], paint(h - 8));
    if (cell.top) face([u,v-2*dy, u+dx,v-dy, u,v, u-dx,v-dy], paint(h + 16));
  }
  return sheet;
}

/** 스캔선 아래는 블록, 스캔선 위는 원래 시뮬레이션 지구본을 그대로 보여 준다. */
export function EntryScan({ started }: { started: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const dark = Settings.theme === 'dark';
    let frame = 0;
    let sheet: HTMLCanvasElement;
    let width = 0, height = 0, r = 0;
    const draw = (time: number) => {
      const t = Math.min(1, Math.max(0, (time - started) / ENTRY_SCAN_MS));
      const cx = width / 2, cy = height * .52;
      const p = Math.min(1, Math.max(0, (t - .1) / (SCAN_ARRIVAL - .1)));
      const sweep = p * p * (3 - 2 * p);
      const edge = cy + (2 * sweep - 1) * r;
      ctx.clearRect(0, 0, width, height);
      if (p < 1) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, t / .09);
        ctx.beginPath();
        ctx.rect(0, edge, width, height - edge);
        ctx.clip();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = dark ? '#102b3b' : '#6c8791';
        ctx.fill();
        ctx.drawImage(sheet, cx - r * 1.06, cy - r * 1.06, r * 2.12, r * 2.12);
        ctx.restore();
      }
      if (p > 0 && p < 1) {
        const span = r * Math.sqrt(1 - (2 * sweep - 1) ** 2);
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, 2 * Math.PI);
        ctx.clip();
        const trail = ctx.createLinearGradient(0, edge - r * .11, 0, edge);
        trail.addColorStop(0, 'rgba(92,215,205,0)');
        trail.addColorStop(1, dark ? 'rgba(92,215,205,.4)' : 'rgba(26,132,137,.35)');
        ctx.fillStyle = trail;
        ctx.fillRect(cx - r, edge - r * .11, r * 2, r * .11);
        ctx.restore();
        ctx.beginPath();
        ctx.ellipse(cx, edge, span, Math.max(.5, span * .035), 0, 0, Math.PI * 2);
        ctx.strokeStyle = dark ? '#acf2e4' : '#237d7d';
        ctx.lineWidth = Math.max(1, r * .009);
        ctx.stroke();
      }
      if (t < SCAN_ARRIVAL) frame = requestAnimationFrame(draw);
    };
    function resize() {
      if (!canvas || !ctx) return;
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height || (box.width === width && box.height === height)) return;
      width = box.width;
      height = box.height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      r = Math.min(width, height) * .43;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sheet = blockSphere(r * 2.12, dpr, dark);
      cancelAnimationFrame(frame);
      draw(performance.now());
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [started]);
  return <canvas ref={ref} className="entry-scan" aria-hidden="true" />;
}
