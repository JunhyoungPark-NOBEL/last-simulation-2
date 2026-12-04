import { colorIndex } from './battleFx';
import type { FxStyle } from './battleFx';

type Point = { x: number; y: number };
const TAU = Math.PI * 2;
export const WATCH_LOCK_MS = 760;

export function watchTint(model: string | undefined, fx: FxStyle): string {
  return fx.solid[colorIndex(model === 'thermalCam' ? 'orange' : model === 'sewageKit' ? 'water' : 'teal')];
}

/** The thin centre marks preserve the family colour on either side of a road.
 * Each former field is subtracted separately so two overlapping stations cannot
 * claim an already-covered section as newly gained. All paths are camera-cached. */
export function drawWatchedRoads(c: CanvasRenderingContext2D, lanes: Path2D, coverage: Path2D,
  outsideFormer: Path2D[], tint: string, upgraded: boolean): void {
  c.save();
  c.clip(coverage);
  c.strokeStyle = tint;
  c.lineCap = 'butt';
  c.lineDashOffset = 0;
  c.setLineDash([3, 7]);
  c.lineWidth = 2.2;
  c.globalAlpha = upgraded ? .83 : .48;
  c.stroke(lanes);
  if (outsideFormer.length) {
    for (const outside of outsideFormer) c.clip(outside, 'evenodd');
    c.setLineDash([]);
    c.lineWidth = 3.2;
    c.globalAlpha = .85;
    c.stroke(lanes);
  }
  c.restore();
}

/** A dotted sensor link reads differently from the responding team's shot. */
export function drawWatchSignal(c: CanvasRenderingContext2D, start: Point, x: number, y: number,
  age: number, tint: string, still: boolean, assisted: boolean, model: string | undefined, rank: number): void {
  const dx = x - start.x, dy = y - start.y, distance = Math.hypot(dx, dy);
  if (distance < 6 && !assisted) return;
  const ux = dx / Math.max(1, distance), uy = dy / Math.max(1, distance);
  const first = Math.min(15, distance * .3), last = Math.max(first, distance - 6);
  // An assist is reported at impact. Acquire the lock immediately on that target.
  const progress = assisted || still || distance < 20 ? 1 : Math.min(1, age / 230);
  const tip = first + (last - first) * progress;
  c.save();
  c.strokeStyle = c.fillStyle = tint;
  c.globalAlpha = (assisted ? .90 : .72) * Math.min(1, (WATCH_LOCK_MS - age) / 270);
  c.lineWidth = assisted ? 1.65 : 1.3;
  c.setLineDash([1, 5]);
  c.lineCap = 'round';
  c.lineDashOffset = 0;
  if (last > first) {
    c.beginPath(); c.moveTo(start.x + first * ux, start.y + first * uy);
    c.lineTo(start.x + tip * ux, start.y + tip * uy); c.stroke();
  }
  c.setLineDash([]);
  if (rank > 0 && distance >= 20) {
    c.save(); c.translate(start.x, start.y); c.rotate(Math.atan2(dy, dx));
    const kit = Math.min(rank, 3);
    const front = Math.min(tip, distance - 10);
    c.lineWidth = 1.5;
    for (let i = 0; i < kit; i++) {
      const offset = front - i * 5;
      if (offset < 3) break;
      const spread = Math.min(3 + .10 * offset, 6 + kit * .8);
      c.beginPath();
      if (model === 'thermalCam') {
        // Exposure bars converge along the camera's optical axis.
        c.moveTo(offset - 3, -spread); c.lineTo(offset + 1, -2.6);
        c.moveTo(offset - 3, spread); c.lineTo(offset + 1, 2.6);
      } else if (model === 'sewageKit') {
        c.moveTo(offset - 2.5, 0); c.lineTo(offset, -2.7); c.lineTo(offset + 2.5, 0);
        c.lineTo(offset, 2.7); c.closePath();
      } else if (model === 'drone') {
        c.moveTo(offset - 2.8, -3); c.lineTo(offset, 0); c.lineTo(offset - 2.8, 3);
      } else {
        c.moveTo(offset - 2.8, -spread);
        c.quadraticCurveTo(offset + 3.5, 0, offset - 2.8, spread);
      }
      c.stroke();
    }
    c.restore();
  }
  if (!still && progress < 1) {
    c.translate(start.x + ux * tip, start.y + uy * tip);
    c.rotate(Math.atan2(dy, dx));
    c.beginPath(); c.moveTo(3, 0); c.lineTo(-2.5, -2.5); c.lineTo(-2.5, 2.5); c.closePath(); c.fill();
  } else {
    const radius = (assisted ? 8 : 6) + Math.min(rank, 3) * 1.4;
    c.beginPath();
    if (assisted && model === 'thermalCam') {
      // The unmodified camera brackets a camouflaged contact. Focusing installs
      // a four-blade iris; it also closes on ordinary enemies when shots are assisted.
      const aperture = rank && !still ? 4 * Math.max(0, 1 - age / 170) : 0;
      for (const side of [-1, 1]) {
        const edge = x + side * (radius + aperture);
        for (const up of [-1, 1]) {
          c.moveTo(edge, y + up * 2);
          c.lineTo(edge, y + up * 5);
          if (rank > 0) {
            c.lineTo(edge - side * 4, y + up * (radius + aperture));
            c.lineTo(edge - side * 7, y + up * (radius + aperture));
          } else c.lineTo(edge - side * 3, y + up * 5);
        }
      }
    } else if (assisted && model === 'drone') {
      // The overhead designator pins a single real target, also in reduced motion.
      c.moveTo(x - 5, y - radius - 3); c.lineTo(x, y - radius + 1); c.lineTo(x + 5, y - radius - 3);
      c.moveTo(x - 4, y - radius - 7); c.lineTo(x + 4, y - radius - 7);
      c.moveTo(x - 4.5, y + radius - 1); c.lineTo(x, y + radius + 1.5); c.lineTo(x + 4.5, y + radius - 1);
    } else if (rank > 0 && model === 'sewageKit') {
      c.moveTo(x - radius, y - 3.5); c.lineTo(x - radius + 6, y - 3.5); c.lineTo(x - radius + 6, y + 3.5);
      c.lineTo(x - radius, y + 3.5); c.lineTo(x - radius - 3.5, y); c.closePath();
      c.moveTo(x + radius - 2, y - 5); c.quadraticCurveTo(x + radius + 2, y, x + radius - 2, y + 5);
    } else if (rank > 0 && model === 'diagKit') {
      const inner = radius - 3.5;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        c.moveTo(x + sx * inner, y + sy * radius);
        c.lineTo(x + sx * radius, y + sy * radius);
        c.lineTo(x + sx * radius, y + sy * inner);
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const angle = i * TAU / 3;
        c.moveTo(x + radius * Math.cos(angle), y + radius * Math.sin(angle));
        c.arc(x, y, radius, angle, angle + .94);
      }
    }
    // A narrow keyline keeps the one confirmed contact readable over other
    // enemies and the responding team's bright hit effects in a late wave.
    const width = c.lineWidth;
    c.strokeStyle = '#263740'; c.lineWidth = width + 2; c.stroke();
    c.strokeStyle = tint; c.lineWidth = width; c.stroke();
  }
  c.restore();
}

/** A tracking station keeps a camouflaged enemy visible after it leaves the field.
 * The disappearing segments show the actual remaining whole and partial seconds. */
export function drawTraceClock(c: CanvasRenderingContext2D, x: number, y: number, radius: number,
  left: number, max: number, tint: string): void {
  c.save();
  c.strokeStyle = tint;
  c.lineWidth = 2;
  c.lineCap = 'butt';
  const seconds = Math.max(1, Math.ceil(max)), step = TAU / seconds;
  const gap = Math.min(.13, step * .2);
  c.beginPath();
  for (let i = 0; i < Math.min(left, seconds); i++) {
    const from = -Math.PI / 2 + i * step, to = from + step * Math.min(1, left - i) - gap;
    if (to <= from) continue;
    c.moveTo(x + radius * Math.cos(from), y + radius * Math.sin(from));
    c.arc(x, y, radius, from, to);
  }
  c.stroke(); c.restore();
}
