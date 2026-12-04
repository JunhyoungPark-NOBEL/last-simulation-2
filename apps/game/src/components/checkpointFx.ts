import type { FxStyle } from './battleFx';

function barrierTier(level: number, cards: number): number {
  return Math.min(2, level - 1 + cards);
}

function checkpointShoulder(level: number, rank: number, model: string): number {
  return (model === 'gate' ? 14 : 12) + 1.7 * barrierTier(level, rank);
}

function uprightAngle(angle: number): number {
  return .84 * Math.sin(angle) + .46 * Math.cos(angle) >= 0 ? angle : angle + Math.PI;
}

/** Both jambs and the end of the raised boom are tappable. */
export function checkpointHitDistance(dx: number, dy: number, angle: number, level: number,
  rank: number, model: string, closed: boolean): number {
  const rotation = uprightAngle(angle);
  const along = dx * Math.cos(rotation) + dy * Math.sin(rotation);
  const across = dy * Math.cos(rotation) - dx * Math.sin(rotation);
  const span = checkpointShoulder(level, rank, model);
  const gate = Math.hypot(along, Math.max(0, Math.abs(across) - span));
  if (closed || barrierTier(level, rank) > 0) return gate;
  const armX = Math.cos(.30), armY = Math.sin(.30);
  const onArm = Math.max(0, Math.min(2 * span - 1, along * armX + (across + span) * armY));
  return Math.min(gate, Math.hypot(along - onArm * armX, across + span - onArm * armY));
}

// Cross-section of the concrete, drawn in road coordinates. The top and two
// exposed faces keep their bevel even where the road runs straight up the screen.
function slab(c: CanvasRenderingContext2D, x: number, y: number, width: number, span: number,
  height: number, top: string, face: string, end: string): void {
  const right = x + width, bottom = y + span, dx = -.84 * height, dy = -.46 * height;
  c.fillStyle = face;
  c.beginPath(); c.moveTo(right + dx, y + dy); c.lineTo(right, y);
  c.lineTo(right, bottom); c.lineTo(right + dx, bottom + dy); c.closePath(); c.fill();
  c.fillStyle = end;
  c.beginPath(); c.moveTo(x + dx, bottom + dy); c.lineTo(right + dx, bottom + dy);
  c.lineTo(right, bottom); c.lineTo(x, bottom); c.closePath(); c.fill();
  c.fillStyle = top; c.fillRect(x + dx, y + dy, width, span);
  c.strokeStyle = '#303d45'; c.lineWidth = .85;
  c.strokeRect(x + dx, y + dy, width, span);
}

const steel = '#293941', pale = '#e1dec9';

function drawBoom(c: CanvasRenderingContext2D, span: number, closure: number, active: boolean): void {
  // A single light arm folds along the road, leaving the whole centre open.
  const angle = .30 + closure * (Math.PI / 2 - .30);
  const length = span * 2 - 1;
  c.save(); c.translate(0, -span); c.rotate(angle);
  c.lineJoin = 'round'; c.strokeStyle = steel; c.lineWidth = 1.25;
  c.fillStyle = active ? pale : '#9caaa8';
  c.fillRect(0, -1.75, length, 3.5); c.strokeRect(0, -1.75, length, 3.5);
  c.fillStyle = active ? '#bf4b35' : '#637278';
  for (let k = 3; k < length - 3; k += 6.5) c.fillRect(k, -1.65, 3.3, 3.3);
  c.restore();
  slab(c, -2.3, -span - 2.5, 5, 5, 2.8, pale, '#76858b', steel);
  c.fillStyle = steel; c.fillRect(-1, -span - 1.6, 2.3, 2.3);
}

function drawBarricade(c: CanvasRenderingContext2D, span: number, closure: number, active: boolean): void {
  const length = span;
  for (const side of [-1, 1]) {
    c.save(); c.scale(1, side); c.translate(0, span);
    c.rotate(1.16 * (1 - closure));
    // Two feet and crossed steel struts remain visible through the open frame.
    for (const y of [-length + 1, 0]) {
      c.fillStyle = steel; c.fillRect(-5, y - 1.3, 11, 2.6);
      c.fillStyle = '#aebbb7'; c.fillRect(-4, y - 1.3, 8, 1);
    }
    c.strokeStyle = '#98a8a7'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-4, -length); c.lineTo(3, 0);
    c.moveTo(3, -length); c.lineTo(-4, 0); c.stroke();
    c.fillStyle = steel; c.fillRect(-5.5, -length, 5.1, length + .5);
    c.fillStyle = active ? '#f3ba60' : '#829089'; c.fillRect(-4.9, -length, 3.8, length);
    c.save(); c.beginPath(); c.rect(-4.9, -length, 3.8, length); c.clip();
    c.lineWidth = 2.6; c.strokeStyle = steel; c.beginPath();
    for (let y = -length - 3; y < 4; y += 6) { c.moveTo(-5.5, y); c.lineTo(-.3, y + 3.3); }
    c.stroke(); c.restore(); c.restore();
  }
}

function drawConcreteGate(c: CanvasRenderingContext2D, span: number, closure: number, active: boolean): void {
  const gap = (1 - closure) * (span - 7);
  const face = active ? '#87938e' : '#74807f';
  const cap = active ? '#d5d2bc' : '#a5aaa2';
  // Sliding leaves meet at a steel seam; the overhead lintel bridges an empty road when open.
  for (const side of [-1, 1]) {
    const y = side < 0 ? -span + 2 : gap;
    const length = span - 2 - gap;
    slab(c, -1, y, 5, length, 4.2, '#a5aea7', '#697a79', steel);
    if (length > 6) {
      c.fillStyle = '#bec4b6'; c.fillRect(2.2, y + 2.4, 1.4, length - 4.8);
    }
  }
  slab(c, -3.6, -span - 3, 8.3, 5.4, 8.4, cap, face, '#536269');
  slab(c, -3.6, span - 2.4, 8.3, 5.4, 8.4, cap, face, '#536269');
  slab(c, -9.1, -span - 5.8, 5.4, 2 * span + 4.7, 2.4, cap, face, steel);
  c.fillStyle = '#ebead4'; c.fillRect(-10.7, -span - 6.2, 1.05, span * 2 + 2.5);
  if (closure > .87) {
    c.fillStyle = steel; c.fillRect(.3, -1.3, 3.5, 2.6);
  }
}

export function drawCheckpointLine(c: CanvasRenderingContext2D, x: number, y: number, angle: number,
  rank: number, closure: number, held: number, model: string, fx: FxStyle, level: number, active: boolean,
  capacity = 0): void {
  const tier = barrierTier(level, rank);
  const span = checkpointShoulder(level, rank, model);
  c.save(); c.translate(x, y);
  // Let the bevel of a freestanding gate face the top of the screen on either road direction.
  c.rotate(uprightAngle(angle));
  c.fillStyle = 'rgba(17,26,31,.35)'; c.fillRect(-2, -span - 1, tier === 2 ? 9 : 5, 2 * span + 2);
  if (tier === 0) drawBoom(c, span, closure, active);
  else if (tier === 1) drawBarricade(c, span, closure, active);
  else drawConcreteGate(c, span, closure, active);

  // Identity and occupancy sit on the threshold itself, clear of the moving parts.
  if (model === 'gate' && capacity > 0) {
    const pitch = Math.min(4.5, 2 * span / capacity);
    const start = -pitch * capacity / 2;
    c.fillStyle = steel; c.fillRect(5, start - 1, 3.9, capacity * pitch + 2);
    for (let i = 0; i < capacity; i++) {
      c.fillStyle = !active ? '#7b8887' : i < held ? '#ffcd76' : '#9abcb6';
      c.fillRect(5.7, start + i * pitch + .45, 2.4, Math.max(.9, pitch - 1));
    }
  } else {
    const tint = model === 'netSwitch' ? 'teal' : model === 'airFilter' ? 'purple' : 'amber';
    c.fillStyle = steel; c.fillRect(-1, span - 1.6, 6.5, 3.7);
    c.fillStyle = active ? fx.a(tint, 1) : '#879190';
    if (model === 'airFilter') {
      for (let i = 0; i < 3; i++) c.fillRect(i * 1.8, span - 1, 1.05, 2.4);
    } else if (model === 'netSwitch') {
      c.fillRect(-.4, span - 1, 1.2, 2.2); c.fillRect(3.7, span - 1, 1.2, 2.2);
      c.fillRect(.8, span + .2, 3, .9);
    } else c.fillRect(0, span - .7, 4.5, 1.7);
  }
  c.restore();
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
