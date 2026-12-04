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

const PIER_HEIGHT = 17;
const LINTEL_HEIGHT = 4.2;
// In road coordinates, mix screen-up with the oblique view of the gate face.
const gateLiftX = (rotation: number): number => -.62 - .72 * Math.sin(rotation);
const gateLiftY = (rotation: number): number => -.12 - .72 * Math.cos(rotation);

/** Both jambs and the end of the raised boom are tappable. */
export function checkpointHitDistance(dx: number, dy: number, angle: number, level: number,
  rank: number, model: string, closed: boolean): number {
  const rotation = uprightAngle(angle);
  const along = dx * Math.cos(rotation) + dy * Math.sin(rotation);
  const across = dy * Math.cos(rotation) - dx * Math.sin(rotation);
  const span = checkpointShoulder(level, rank, model);
  const gate = Math.hypot(along, Math.max(0, Math.abs(across) - span));
  const tier = barrierTier(level, rank);
  if (tier === 2) {
    const roofX = gateLiftX(rotation) * (PIER_HEIGHT + LINTEL_HEIGHT);
    const roofY = gateLiftY(rotation) * (PIER_HEIGHT + LINTEL_HEIGHT);
    const lintel = Math.hypot(along - roofX, Math.max(0, Math.abs(across - roofY) - span));
    let nearest = Math.min(gate, lintel);
    for (const jamb of [-span, span]) {
      const height = Math.max(0, Math.min(1, (along * roofX + (across - jamb) * roofY) / (roofX * roofX + roofY * roofY)));
      nearest = Math.min(nearest, Math.hypot(along - height * roofX, across - jamb - height * roofY));
    }
    return nearest;
  }
  if (closed || tier === 1) return gate;
  const armX = Math.cos(.30), armY = Math.sin(.30);
  const onArm = Math.max(0, Math.min(2 * span - 1, along * armX + (across + span) * armY));
  return Math.min(gate, Math.hypot(along - onArm * armX, across + span - onArm * armY));
}

// Cross-section of the concrete, drawn in road coordinates. The top and two
// exposed faces keep their bevel even where the road runs straight up the screen.
function slab(c: CanvasRenderingContext2D, x: number, y: number, width: number, span: number,
  height: number, top: string, face: string, end: string, liftX = -.84, liftY = -.46): void {
  const right = x + width, dx = liftX * height, dy = liftY * height;
  const bottom = y + span, endY = dy < 0 ? bottom : y;
  c.fillStyle = face;
  c.beginPath(); c.moveTo(right + dx, y + dy); c.lineTo(right, y);
  c.lineTo(right, bottom); c.lineTo(right + dx, bottom + dy); c.closePath(); c.fill();
  c.fillStyle = end;
  c.beginPath(); c.moveTo(x + dx, endY + dy); c.lineTo(right + dx, endY + dy);
  c.lineTo(right, endY); c.lineTo(x, endY); c.closePath(); c.fill();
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
  const enamel = active ? '#e8b556' : '#969b90';
  const lip = active ? '#ffe1a0' : '#b8bdaf';
  for (const side of [-1, 1]) {
    c.save(); c.scale(1, side); c.translate(0, span);
    slab(c, -3.8, -2.5, 9, 5, 2.4, '#a9aca0', '#606c6f', steel);
    c.rotate(1.16 * (1 - closure));
    // The steel apron, folded edge and skid are part of the same swinging leaf.
    c.fillStyle = '#293943'; c.fillRect(-5.8, -span, 11.3, span + .8);
    c.fillStyle = '#68797c'; c.fillRect(1.6, -span + .8, 2.7, span - 1);
    c.fillStyle = '#9eaaa8'; c.fillRect(3.8, -span + 1.2, 1, span - 2);
    c.fillStyle = enamel; c.fillRect(-5.3, -span + .6, 6.7, span - 1.1);
    c.save(); c.beginPath(); c.rect(-5.3, -span + .6, 6.7, span - 1.1); c.clip();
    c.lineWidth = 3.2; c.strokeStyle = '#384248'; c.beginPath();
    for (let y = -span - 5; y < 2; y += 8) { c.moveTo(-6, y); c.lineTo(2, y + 4.7); }
    c.stroke(); c.restore();
    c.fillStyle = lip; c.fillRect(-5.5, -span + 1, 1.15, span - 2);
    c.fillStyle = steel; c.fillRect(-6.3, -span + .2, 12.7, 2.15);
    c.fillStyle = '#bac0b4'; c.fillRect(-5.6, -span + .35, 4.4, 1.05);
    c.fillStyle = '#46565b'; c.fillRect(-6, -2, 11.8, 3.2);
    c.fillStyle = '#c6cbc0'; c.fillRect(-3.8, -1.4, 2.2, 1.5);
    c.restore();
  }
}

function drawConcreteGate(c: CanvasRenderingContext2D, span: number, closure: number, active: boolean, rotation: number): void {
  const liftX = gateLiftX(rotation), liftY = gateLiftY(rotation);
  const face = active ? '#969d93' : '#748080', cap = active ? '#dcd9c5' : '#aaafa6';
  const end = active ? '#677574' : '#5d696e';
  const clear = (1 - closure) * (span - 5);
  // Recess the sliding leaves between the two footings so the open lane reads through the arch.
  for (const side of [-1, 1]) {
    const y = side < 0 ? -span + 1.8 : clear;
    const length = span - 1.8 - clear;
    slab(c, -2.6, y, 5.2, length, 13.8, '#c0c4b7', active ? '#74837f' : '#626e70', steel, liftX, liftY);
    if (length > 5) {
      // A recessed course across each leaf describes the height of the wall as it closes.
      const bandX = 2.6 + liftX * 7, bandY = y + liftY * 7;
      c.fillStyle = '#536360'; c.fillRect(bandX, bandY + .6, 1.2, length - 1.2);
      c.fillStyle = '#aab2a4'; c.fillRect(bandX + 1.05, bandY + .6, .85, length - 1.2);
    }
  }
  for (const side of [-1, 1]) {
    const y = side * span;
    slab(c, -4.8, y - 4.2, 10.3, 8.4, 2.7, '#a4aaa1', end, steel, liftX, liftY);
    slab(c, -3.8, y - 3.4, 8.2, 6.8, PIER_HEIGHT, cap, face, end, liftX, liftY);
    // The outer arris catches the light all the way from plinth to lintel.
    const edgeY = y + side * 2.4;
    c.strokeStyle = active ? '#bec3b4' : '#909c97'; c.lineWidth = 1.05; c.beginPath();
    c.moveTo(4.4 + liftX * 2.6, edgeY + liftY * 2.6);
    c.lineTo(4.4 + liftX * 15.7, edgeY + liftY * 15.7); c.stroke();
  }
  const beamX = -4.8 + liftX * PIER_HEIGHT, beamY = -span - 4 + liftY * PIER_HEIGHT;
  slab(c, beamX, beamY, 9.6, span * 2 + 8, LINTEL_HEIGHT, cap, '#89928a', '#45565b', liftX, liftY);
  const topX = beamX + liftX * LINTEL_HEIGHT, topY = beamY + liftY * LINTEL_HEIGHT;
  c.fillStyle = active ? '#f0e9cf' : '#c0c4b9'; c.fillRect(topX + .7, topY + .7, 1.1, span * 2 + 6.6);
  c.fillStyle = '#949b90';
  for (const y of [topY + 6.1, topY + 2 * span + 1.3]) c.fillRect(topX + 1.8, y, 6.9, 1);
  if (closure > .87) {
    const lockX = 2.6 + liftX * 4.1, lockY = liftY * 4.1;
    c.fillStyle = steel; c.fillRect(lockX - 1, lockY - 2, 2.8, 4);
  }
}

export function drawCheckpointLine(c: CanvasRenderingContext2D, x: number, y: number, angle: number,
  rank: number, closure: number, held: number, model: string, fx: FxStyle, level: number, active: boolean,
  capacity = 0): void {
  const tier = barrierTier(level, rank);
  const span = checkpointShoulder(level, rank, model);
  c.save(); c.translate(x, y);
  // Let the bevel of a freestanding gate face the top of the screen on either road direction.
  const rotation = uprightAngle(angle);
  c.rotate(rotation);
  c.fillStyle = 'rgba(17,26,31,.35)'; c.fillRect(-2, -span - 1, tier === 2 ? 9 : 5, 2 * span + 2);
  if (tier === 0) drawBoom(c, span, closure, active);
  else if (tier === 1) drawBarricade(c, span, closure, active);
  else drawConcreteGate(c, span, closure, active, rotation);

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
