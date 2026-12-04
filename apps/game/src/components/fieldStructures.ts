import type { FacilityModelId } from '@lr/defense';

// Measured in screen pixels. The origin is the patch of ground under the wheels or foundation.
// A shared origin also keeps the flash and the first point of a shot on the same moving head.
type Context = CanvasRenderingContext2D;
type Model = Extract<FacilityModelId, 'firstAid' | 'vaccine' | 'sequencer' | 'ambulance' | 'diagKit' | 'sewageKit' | 'thermalCam' | 'drone'>;
const ink = '#172832', steel = '#a8bbc0', shade = '#526a72', mint = '#7ce1d5';
const bodyAtlas = new Map<Model, HTMLCanvasElement>();
const paths = new Map<string, Path2D>();
const width = 50, height = 50, anchorX = 25, anchorY = 29;
const TAU = Math.PI * 2;

function paint(c: Context, d: string, fill: string, stroke = ink, weight = 1.2): void {
  let path = paths.get(d);
  if (!path) { path = new Path2D(d); paths.set(d, path); }
  if (fill) { c.fillStyle = fill; c.fill(path); }
  if (stroke) { c.lineWidth = weight; c.strokeStyle = stroke; c.stroke(path); }
}

function oval(c: Context, x: number, y: number, rx: number, ry: number, color: string, line = '', angle = 0): void {
  c.beginPath(); c.ellipse(x, y, rx, ry, angle, 0, TAU);
  c.fillStyle = color; c.fill();
  if (line) { c.strokeStyle = line; c.lineWidth = 1; c.stroke(); }
}

function tire(c: Context, x: number, y: number): void {
  oval(c, x, y, 3, 3.6, '#1e2c32', '#111f26', -.17);
  oval(c, x, y, 1.4, 1.9, '#90a9aa', '', -.17);
}

function wheels(c: Context): void {
  tire(c, -12, 7); tire(c, .5, 9.3); tire(c, 11, 7.1);
}

function hut(c: Context, roof: string): void {
  // Concrete skirt, siding, access door and vent sit under each station's specific apparatus.
  paint(c, 'M-16 5 -4 0 14 3 18 9 5 14 -15 10Z', '#667c7d');
  paint(c, 'M-13 -1 -1 -6 14 -2 14 8 3 12 -13 8Z', '#667c83');
  paint(c, 'M3 2 14 -2 14 8 3 12Z', '#40555f');
  paint(c, 'M-15 -2 -2 -7 16 -3 3 3Z', roof);
  paint(c, 'M-9 1 -4 2 -4 8 -9 7Z', '#334a53', '#c0c9bf', .7);
  paint(c, 'M6 3 11 1 11 5 6 7Z', '#253b43', '#82979c', .7);
  paint(c, 'M-1 3 1 3.5', '', '#fbc278', 1.5);
}

function drawBody(c: Context, model: Model): void {
  c.lineJoin = 'round'; c.lineCap = 'round';
  oval(c, 1, 8.5, 19, 5.8, '#121e25a6', '', .11);
  switch (model) {
    case 'firstAid':
      paint(c, 'M-18 -3 -12 -9 6 -8 16 -3 16 5 5 9 -15 5Z', '#d8783d');
      wheels(c);
      paint(c, 'M-18 -7 -12 -12 -2 -10 1 -4 12 -5 17 -2 17 3 5 7 -17 3Z', '#e99651');
      paint(c, 'M-18 -7 -12 -12 -2 -10 -4 -6Z', '#ffd89b');
      paint(c, 'M-15 -7 -5 -6 -4 -2 -16 -3Z', '#284a5b');
      paint(c, 'M-3 -6 0 -8 2 -4 -1 -2Z', '#76a4af');
      paint(c, 'M0 -4 9 -7 17 -3 6 1Z', '#81979c');
      paint(c, 'M-17 0 -13 1 M8 3 14 1', '', '#ffebae', 1.3);
      break;
    case 'vaccine':
      paint(c, 'M-19 -4 -10 -10 12 -7 18 -2 14 6 2 10 -16 6 -20 2Z', '#3c4b52');
      paint(c, 'M-18 0 2 4 17 -1 15 6 2 11 -17 7Z', '#273a42');
      for (const x of [-13, -7, -1, 7, 12]) oval(c, x, x < 4 ? 5 + (x + 13) / 7 : 8 - (x - 7) / 2.4, 2.7, 2.9, '#6c7771', ink, -.1);
      paint(c, 'M-19 -5 -10 -10 13 -7 18 -2 3 5 -17 1Z', '#a16c46');
      paint(c, 'M-12 -7 -8 -12 10 -9 14 -6 3 -1Z', '#d79e67');
      paint(c, 'M-14 -4 -7 -3 M-12 -6 -5 -5 M9 -2 14 -4', '', '#465657', 1.2);
      break;
    case 'sequencer':
      paint(c, 'M-18 -4 -8 -9 11 -6 16 -2 15 6 3 10 -16 6Z', '#547878');
      wheels(c);
      paint(c, 'M-18 -6 -9 -11 11 -8 17 -3 16 2 4 7 -17 2Z', '#549b95');
      paint(c, 'M-17 -6 -9 -11 -3 -10 -2 -4Z', '#c8e4d9');
      paint(c, 'M-16 -4 -6 -3 -5 0 -15 -1Z', '#2b4550');
      paint(c, 'M-2 -7 6 -10 15 -7 14 -2 5 1 -2 -1Z', '#375463');
      paint(c, 'M-2 2 5 4 13 1', '', '#a3f0d2', 1.3);
      break;
    case 'ambulance':
      paint(c, 'M-18 -4 -10 -10 11 -7 17 -2 15 6 3 10 -17 6Z', '#526b78');
      wheels(c);
      paint(c, 'M-18 -7 -11 -12 11 -9 17 -3 16 3 5 7 -17 3Z', '#9889ba');
      paint(c, 'M-18 -7 -11 -12 5 -10 -4 -6Z', '#d9c8ea');
      paint(c, 'M-15 -7 -7 -6 -6 -3 -16 -4Z', '#33556b');
      paint(c, 'M-14 -.5 -4 1 M9 3 14 1', '', '#efe8cd', 1.5);
      paint(c, 'M-10 -12 -6 -14 -2 -13 -4 -11Z', '#9682b2');
      break;
    case 'diagKit':
      hut(c, '#aec4c3');
      paint(c, 'M-6 -3 -2 -14 2 -15 5 0 1 1 0 -10 -3 -2Z', shade);
      break;
    case 'sewageKit':
      hut(c, '#81aaa5');
      paint(c, 'M-11 -3 -5 -19 -2 -19 2 -2 -1 0 -4 -14 -8 -2Z', steel);
      paint(c, 'M1 -3 6 -21 9 -22 13 -4 10 -2 7 -16 4 -2Z', '#8caaaf');
      paint(c, 'M-8 -16 -2 -19 2 -16 0 -9 -7 -8Z', '#548d97');
      paint(c, 'M2 -19 9 -23 13 -20 12 -12 4 -10Z', mint);
      paint(c, 'M-6 -12 -1 -13 M5 -14 10 -16', '', '#315766', 1);
      break;
    case 'thermalCam':
      hut(c, '#c5ae85');
      paint(c, 'M-4 -2 -4 -15 0 -18 5 -15 4 -2 0 0Z', '#7e969e');
      paint(c, 'M-4 -8 1 -6 1 -1 -4 -2Z', '#dbb26c');
      break;
    case 'drone':
      paint(c, 'M-17 1 -5 -5 16 -1 18 8 5 13 -16 9Z', '#546c77');
      paint(c, 'M-18 1 -5 -5 17 -.5 4 6Z', '#8ba7ae');
      paint(c, 'M-10 1 -5 -1 4 1 1 3Z', '#335263', '', 0);
      paint(c, 'M-10 0 -6 -2 M7 2 11 0', '', '#eacc83', 1);
      paint(c, 'M-14 4 -10 5 M7 8 13 6', '', '#c0e3ce', 1.3);
      break;
  }
}

function bodySprite(model: Model): HTMLCanvasElement {
  let sprite = bodyAtlas.get(model);
  if (!sprite) {
    sprite = document.createElement('canvas');
    sprite.width = width * 3; sprite.height = height * 3;
    const c = sprite.getContext('2d')!;
    c.scale(3, 3); c.translate(anchorX, anchorY);
    drawBody(c, model);
    bodyAtlas.set(model, sprite);
  }
  return sprite;
}

export function nozzleLength(id: string | undefined): number {
  return id === 'vaccine' ? 16 : id === 'sequencer' ? 10 : id === 'ambulance' ? 11 : 12;
}
export const vehiclePivot = { x: 3, y: -6 };
export const stationSignalY = -13;

function turret(c: Context, model: Model, aim: number, kick: number): void {
  c.translate(vehiclePivot.x, vehiclePivot.y);
  oval(c, 0, 1.6, 5.5, 3.5, '#364c56', ink);
  c.rotate(aim);
  c.translate(-kick * 1.8, 0);
  switch (model) {
    case 'vaccine':
      paint(c, 'M-5 -3.5 -1 -5 5 -4 8 -2 15 -2 16 -1 16 2 6 2 3 4 -3 4 -6 1Z', '#b7b59b');
      paint(c, 'M-2 -3 4 -3 6 -1 -2 0Z', '#e7d5a7', '');
      paint(c, 'M12 -2 12 2', '', shade, 1);
      break;
    case 'sequencer':
      paint(c, 'M-4 -4 1 -4 9 -7 10 -5 4 -1 3 1 10 4 9 6 1 3 -4 3Z', '#92dbce');
      oval(c, 0, 0, 3.1, 3, '#3b7881', ink);
      oval(c, 9, -6, 2, 2, '#c8fcdf', ink); oval(c, 9, 5, 2, 2, '#c8fcdf', ink);
      break;
    case 'ambulance':
      paint(c, 'M-5 -2 -1 -5 3 -4 7 -6 10 -6 11 5 8 6 3 3 -1 4 -5 2Z', '#ced3d2');
      oval(c, 9, 0, 2.4, 5, '#5b4f79', ink);
      paint(c, 'M9 -3 9 3', '', '#e0c9ff', 1.35);
      break;
    default:
      paint(c, 'M-4 -3 2 -4 6 -2 11 -2 12 -1 12 1.5 5 2 1 3 -4 2Z', '#cad7d3');
      paint(c, 'M-2 -2 2 -2 4 0 -1 0Z', '#737f71', '');
      break;
  }
  if (kick > 0) {
    c.globalAlpha *= kick;
    const tip = nozzleLength(model);
    c.translate(tip, 0);
    const color = model === 'ambulance' ? '#e2d3ff' : model === 'sequencer' ? '#b4fbe8' : '#ffe1a0';
    paint(c, 'M0 -2 3 -1 6.5 0 2 1.4 0 2Z', color, '', 0);
  }
}

function stationHead(c: Context, model: Model, phase: number, contact: boolean): void {
  const light = contact ? '#fff5bb' : '#94ddcd';
  c.translate(0, stationSignalY);
  switch (model) {
    case 'diagKit': {
      const swing = Math.sin(phase) * .45;
      c.translate(0, 1); c.rotate(-.28 + swing);
      paint(c, 'M-11 -3Q-10 5 -1 7Q7 6 11 -3Q1 1 -11 -3Z', '#c1d1cd');
      oval(c, 0, -3, 11, 3.6, '#649a9e', ink);
      paint(c, 'M-6 -3Q0 -1 6 -3 M1 1 5 -8', '', '#d8eadc', 1.2);
      oval(c, 5.5, -8, 1.7, 1.6, light, ink);
      break;
    }
    case 'sewageKit':
      oval(c, 8, -8.1, 1.8, 1.4, light);
      break;
    case 'thermalCam':
      c.rotate(Math.sin(phase * .65) * .13);
      paint(c, 'M-12 -1 -6 -6 5 -6 12 -3 12 3 6 6 -8 5 -12 3Z', '#879ba2');
      paint(c, 'M-13 -2 -7 -7 6 -7 13 -4 7 -1Z', '#e3cf9d');
      oval(c, 8, 1, 4.5, 4.6, '#394d57', ink);
      oval(c, 8.5, .6, 2.8, 3.1, '#efa860'); oval(c, 9, -.3, 1.3, 1.4, light);
      break;
    case 'drone': {
      const lift = Math.sin(phase * 1.2) * 1.2;
      c.translate(2, lift);
      paint(c, 'M-10 -4 9 4 M8 -6 -9 5', '', ink, 3.6);
      paint(c, 'M-10 -4 9 4 M8 -6 -9 5', '', '#c0d6d5', 1.55);
      for (const [x, y] of rotorPosition) oval(c, x, y, 4.5, 1.6, '#819ea9', ink, -.15);
      paint(c, 'M-5 -2 0 -5 5 -3 6 1 2 4 -3 3Z', '#e1e5d7');
      oval(c, 2, 1, 1.8, 1.6, light, ink);
      break;
    }
  }
}
const rotorPosition = [[-10, -4], [9, 4], [8, -6], [-9, 5]] as const;

export function drawFieldStructure(c: Context, id: string | undefined, watch: boolean, x: number, y: number,
  aim: number, sinceShot: number, phase: number, contact: boolean, offline: boolean, still: boolean): void {
  const model = (id ?? (watch ? 'diagKit' : 'firstAid')) as Model;
  c.save(); c.translate(x, y);
  if (offline) c.globalAlpha *= .59;
  c.drawImage(bodySprite(model), -anchorX, -anchorY, width, height);
  c.lineJoin = 'round'; c.lineCap = 'round';
  if (watch) stationHead(c, model, still || offline ? 0 : phase, !offline && contact);
  else turret(c, model, aim, !still && !offline && sinceShot >= 0 && sinceShot < 135 ? 1 - sinceShot / 135 : 0);
  c.restore();
}
