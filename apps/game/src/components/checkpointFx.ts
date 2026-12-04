import type { FxStyle } from './battleFx';

/** View from above. The two striped booms swing across the road only when
 * this exact line has a visible detainee. The center stays clear for enemies. */
export function drawCheckpointLine(c: CanvasRenderingContext2D, x: number, y: number, angle: number,
  rank: number, closure: number, held: number, model: string, fx: FxStyle) {
  const tint = model === 'airFilter' ? 'purple' : model === 'netSwitch' ? 'teal' : 'amber';
  const shoulder = 16 + Math.min(rank, 3);
  const ink = fx.theme === 'dark' ? '#251e21' : '#f4ecde';
  const edge = fx.a(tint, .98);
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  const length = shoulder - 2;
  // A clear passage when idle, paired stop arms when occupied.
  const a = .17 + 1.27 * closure;
  const dx = Math.cos(a) * length, dy = Math.sin(a) * length;
  for (const side of [-1, 1]) {
    const py = side * shoulder;
    c.fillStyle = ink;
    c.strokeStyle = edge;
    c.lineWidth = 1.1;
    c.fillRect(-4.2, py - 3, 8.4, 6);
    c.strokeRect(-4.2, py - 3, 8.4, 6);
    // The bars face out from the road, so a packed group cannot cover both stop lamps.
    if (held) {
      c.fillStyle = fx.theme === 'dark' ? '#fff6c9' : '#502413';
      c.fillRect(-2.8, py + side * 1.2 - 1, 5.6, 2);
    }
    c.beginPath();
    c.moveTo(0, py);
    c.lineTo(dx, py - side * dy);
    c.strokeStyle = ink; c.lineWidth = 4.3; c.stroke();
    c.strokeStyle = edge; c.lineWidth = 2.5; c.stroke();
    // More slats show how far the line has advanced at a glance.
    c.strokeStyle = ink; c.lineWidth = 1.7;
    c.beginPath();
    const slats = Math.min(3, rank);
    for (let i = 1; i <= slats; i++) {
      const t = i / (slats + 1);
      c.moveTo(dx * t, py - side * dy * t);
      c.lineTo(dx * (t + .065), py - side * dy * (t + .065));
    }
    c.stroke();
  }
  c.restore();
  // Captives share a route coordinate. A short row of lamps makes a queue
  // legible even when all of its enemy silhouettes are on top of one another.
  if (held > 1) {
    const lamps = Math.min(held, 5);
    c.save();
    const ox = x + Math.sin(angle) * (shoulder + 6), oy = y - Math.cos(angle) * (shoulder + 6);
    c.fillStyle = ink; c.fillRect(ox - lamps * 2 - 1, oy - 2.5, lamps * 4 + 1, 5);
    c.fillStyle = edge;
    for (let i = 0; i < lamps; i++) c.fillRect(ox - lamps * 2 + i * 4, oy - 1.4, 2.5, 2.8);
    c.restore();
  }
}

/** Rear-facing drag marks appear only on enemies inside a working slow field. */
export function drawCheckpointDrag(c: CanvasRenderingContext2D, x: number, y: number, heading: number,
  r: number, slow: number, fx: FxStyle) {
  c.save();
  c.translate(x, y); c.rotate(heading);
  c.strokeStyle = fx.a('purple', .8); c.lineWidth = 1.6; c.lineCap = 'round';
  c.beginPath();
  const bars = slow < .40 ? 1 : slow < .55 ? 2 : 3;
  for (let i = 0; i < bars; i++) {
    const rear = -r - i * 3.6;
    c.moveTo(rear - 2.6, -3.5); c.lineTo(rear, 0); c.lineTo(rear - 2.6, 3.5);
  }
  c.stroke(); c.restore();
}
