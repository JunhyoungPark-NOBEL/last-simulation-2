import type { FxStyle } from './battleFx';

export function checkpointShoulder(rank: number, model: string): number {
  return (model === 'gate' ? 21 : 17) + 2.5 * Math.min(rank, 3) + .9 * Math.max(0, Math.min(rank, 5) - 3);
}

/** The cabin stays upright while its booms follow the local direction of the road. */
export function drawCheckpointLine(c: CanvasRenderingContext2D, x: number, y: number, angle: number,
  rank: number, closure: number, held: number, model: string, fx: FxStyle, level: number, active: boolean,
  cabinSide = Math.cos(angle) >= 0 ? -1 : 1, capacity = 0) {
  const wide = model === 'gate';
  const tint = model === 'airFilter' ? 'purple' : model === 'netSwitch' ? 'teal' : 'amber';
  const accent = active ? fx.a(tint, 1) : '#868a89';
  const steel = '#273643', light = '#e4e5d9';
  const shoulder = checkpointShoulder(rank, model);
  const kit = Math.min(rank, 3);
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const cabinX = x - dy * cabinSide * (shoulder + 2);
  const cabinY = y + dx * cabinSide * (shoulder + 2);

  c.save();
  c.translate(x, y); c.rotate(angle);
  c.fillStyle = 'rgba(15,23,28,.48)';
  c.fillRect(-7, -shoulder - 2, 13, 2 * shoulder + 4);
  c.fillStyle = active ? '#d9d5b2' : '#86898b';
  c.fillRect(-7, -shoulder + 3, 1.5, 2 * shoulder - 6);
  if (wide) c.fillRect(-4, -1, 10, 2);

  c.lineCap = 'round'; c.lineJoin = 'round';
  const a = .16 + 1.31 * closure;
  for (const side of [-1, 1]) {
    const py = side * shoulder, length = shoulder - 1;
    const tipX = Math.cos(a) * length, tipY = py - side * Math.sin(a) * length;
    if (kit > 0) {
      // Concrete islands stay on their own road shoulder, even when both arms are open.
      c.strokeStyle = steel; c.lineWidth = 1.35; c.fillStyle = active ? '#818f94' : '#707778';
      c.beginPath(); c.moveTo(-9, py - 3.8); c.lineTo(-6, py - 5.8);
      c.lineTo(7, py - 5.8); c.lineTo(9, py - 2.8); c.lineTo(8, py + 4.6);
      c.lineTo(-8, py + 4.6); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = light; c.fillRect(-7, py - 4.2, 13, 1.4);
      if (kit >= 2) {
        c.strokeStyle = steel; c.lineWidth = 3; c.beginPath();
        c.moveTo(-6, py); c.lineTo(-10, py + side * 3); c.lineTo(-10, py + side * 6); c.stroke();
        c.fillStyle = active ? '#ffbe60' : '#9aa4a2'; c.fillRect(-12, py + side * 6 - 1.5, 4, 3);
      }
    }
    c.fillStyle = steel;
    c.fillRect(-5, py - 3.5, 10, 7);
    c.fillStyle = active ? light : '#999e9d';
    c.fillRect(-4, py - 3.5, 8, 2);
    c.beginPath(); c.moveTo(0, py); c.lineTo(tipX, tipY);
    c.strokeStyle = steel; c.lineWidth = 5.6 + kit; c.stroke();
    c.strokeStyle = light; c.lineWidth = 3.5 + kit; c.stroke();
    c.strokeStyle = active ? '#b94731' : '#758189'; c.setLineDash([3.8 + kit * .65, 3.3 + kit * .45]); c.stroke();
    c.setLineDash([]);
    if (kit >= 2) {
      // Hinged truss: the brace rotates with the actual arm, clear of the open lane.
      const perpX = side * Math.sin(a), perpY = Math.cos(a);
      c.strokeStyle = steel; c.lineWidth = kit === 3 ? 2.3 : 1.6;
      c.beginPath(); c.moveTo(0, py);
      c.lineTo(.25 * tipX + 4.3 * perpX, py + .25 * (tipY - py) + 4.3 * perpY);
      c.lineTo(.82 * tipX, py + .82 * (tipY - py)); c.stroke();
    }
    c.fillStyle = !active ? '#606c72' : held ? '#ffe49a' : '#8fcdad';
    c.fillRect(-3, py + side * 2 - .9, 6, 1.8);
  }
  c.restore();

  c.save();
  c.translate(cabinX, cabinY);
  c.scale(1 + .07 * kit, 1 + .07 * kit);
  c.lineJoin = 'round';
  // Cast shadow, an angled roof, a recessed window and a concrete plinth read as a building at phone size.
  c.fillStyle = 'rgba(10,19,27,.48)'; c.beginPath();
  c.ellipse(2, 3, 12, 5, -.12, 0, Math.PI * 2); c.fill();
  c.lineWidth = 1.2; c.strokeStyle = steel;
  c.beginPath(); c.moveTo(-9, -12); c.lineTo(7, -14); c.lineTo(10, -11); c.lineTo(10, 1);
  c.lineTo(6, 4); c.lineTo(-9, 2); c.closePath(); c.fillStyle = '#c4c4b3'; c.fill(); c.stroke();
  c.beginPath(); c.moveTo(6, -9); c.lineTo(10, -11); c.lineTo(10, 1);
  c.lineTo(6, 4); c.closePath(); c.fillStyle = '#607079'; c.fill();
  c.fillStyle = steel; c.fillRect(-7.5, -7.5, 11, 5.5);
  c.fillStyle = active ? '#a8d2d5' : '#77858c'; c.fillRect(-6.4, -6.8, 3, 2.7); c.fillRect(-2.2, -6.8, 4.5, 2.7);
  c.beginPath(); c.moveTo(-11, -11); c.lineTo(-6, -16); c.lineTo(7, -17); c.lineTo(11, -13);
  c.lineTo(6, -9); c.closePath(); c.fillStyle = accent; c.fill(); c.stroke();
  c.beginPath(); c.moveTo(-9, -11); c.lineTo(6, -10); c.lineTo(10, -13);
  c.strokeStyle = light; c.lineWidth = 1; c.stroke();
  if (model === 'netSwitch') {
    c.strokeStyle = steel; c.lineWidth = 2; c.beginPath();
    c.moveTo(-4, -14); c.lineTo(-4, -23); c.lineTo(1, -24); c.stroke();
    c.fillStyle = active ? '#a7ffea' : '#79898f'; c.fillRect(-1, -25, 5, 3);
  } else if (model === 'airFilter') {
    c.fillStyle = steel; c.fillRect(-3, -15, 8, 4);
    c.strokeStyle = light; c.lineWidth = 1; c.beginPath();
    for (let i = 0; i < 3; i++) { c.moveTo(-2 + i * 2.3, -12); c.lineTo(-1 + i * 2.3, -15); }
    c.stroke();
  } else if (wide) {
    c.fillStyle = steel; c.fillRect(-4, -16, 10, 3);
    c.fillStyle = active ? '#ffdf86' : '#8e989d'; c.fillRect(-3, -15.6, 3, 1.5); c.fillRect(2, -15.6, 3, 1.5);
  }
  if (kit > 0 && model === 'suit') {
    // The roof grows from a single warning lamp into a two-aspect signals mast.
    c.fillStyle = steel;
    c.fillRect(-7, -17 - kit * 1.4, 3, kit * 1.4 + 3);
    c.fillRect(-9.2, -20 - kit * 1.4, kit >= 2 ? 10.6 : 6.4, 5);
    c.fillStyle = active ? '#ffe29a' : '#8b9292';
    c.fillRect(-8, -19 - kit * 1.4, 3.4, 2.8);
    if (kit >= 2) {
      c.fillStyle = active ? (held ? '#fa906b' : '#95e4b8') : '#8b9292';
      c.fillRect(-3.4, -19 - kit * 1.4, 3.3, 2.8);
    }
    if (kit === 3) {
      c.strokeStyle = steel; c.lineWidth = 3.8; c.beginPath();
      c.moveTo(-10, -9); c.lineTo(-10, 2); c.moveTo(8, -10); c.lineTo(8, 1); c.stroke();
      c.strokeStyle = accent; c.lineWidth = 1.5; c.stroke();
      for (let i = 0; i < Math.min(2, rank - 3); i++) {
        c.fillStyle = steel; c.fillRect(2 + i * 3.8, -16, 3.4, 4.1);
        c.fillStyle = active ? '#dfd8bb' : '#8b9292'; c.fillRect(2.6 + i * 3.8, -15.4, 2.2, 2.3);
      }
    }
  }
  c.fillStyle = steel; c.fillRect(-8, .3, 12.5, 2.1);
  c.fillStyle = light;
  for (let i = 0; i < level; i++) c.fillRect(-7 + i * 3.7, .6, 2.3, 1.25);
  if (wide && capacity > 0) {
    // One parking bay for every real slot; arrivals illuminate bays even on a packed road.
    const columns = Math.min(capacity, 6), rows = Math.ceil(capacity / columns);
    const left = -columns * 3.9 / 2;
    c.fillStyle = steel; c.fillRect(left - 1, 3.5, columns * 3.9 + 1.5, rows * 3.7 + 2);
    for (let i = 0; i < capacity; i++) {
      c.fillStyle = i < held ? '#ffca69' : '#88979c';
      c.fillRect(left + (i % columns) * 3.9, 5 + Math.floor(i / columns) * 3.7, 2.8, 2.5);
    }
  } else if (kit > 0 && model === 'netSwitch') {
    // The second reader looks down the chosen lane. Its extra bars are part of the upgraded antenna.
    c.strokeStyle = steel; c.lineWidth = 2.6; c.beginPath();
    c.moveTo(5, -15); c.lineTo(8, -21); c.lineTo(10, -21); c.stroke();
    for (let i = 0; i < kit; i++) {
      c.fillStyle = steel; c.fillRect(-6, -22 - i * 3, 6, 2.7);
      c.fillStyle = accent; c.fillRect(-6, -22 - i * 3, 4.8, 1.4);
    }
  } else if (kit > 0 && model === 'airFilter') {
    // Tall louvres on the actual field generator, visible even when no one is in range.
    c.fillStyle = steel; c.fillRect(-5.8, -18 - kit * 2.2, 10, 5 + kit * 2.2);
    c.strokeStyle = accent; c.lineWidth = 1.8; c.beginPath();
    for (let i = 0; i < kit + 1; i++) {
      c.moveTo(-4.7, -15 - i * 2.8); c.lineTo(3, -16.7 - i * 2.8);
    }
    c.stroke();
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
