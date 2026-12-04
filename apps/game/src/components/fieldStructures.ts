import type { FacilityModelId } from '@lr/defense';

// Measured in screen pixels. The origin is the patch of ground under the wheels or foundation.
// A shared origin also keeps the flash and the first point of a shot on the same moving head.
type Context = CanvasRenderingContext2D;
type Model = Extract<FacilityModelId, 'firstAid' | 'vaccine' | 'sequencer' | 'ambulance' | 'diagKit' | 'sewageKit' | 'thermalCam' | 'drone'>;
const ink = '#172832', steel = '#a8bbc0', shade = '#526a72', mint = '#7ce1d5';
const bodyAtlas = new Map<string, HTMLCanvasElement>();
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

function drawBody(c: Context, model: Model, raisedArray: boolean): void {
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
      if (raisedArray) break;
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

type ReliefModel = 'depot' | 'generator' | 'rations' | 'purifier' | 'tent';
const reliefModels = new Set<string>(['depot', 'generator', 'rations', 'purifier', 'tent']);

/** The extra module is fitted when the player picks the field relief card. */
function reliefBuilding(c: Context, id: ReliefModel, extended: boolean): void {
  c.lineJoin = 'round'; c.lineCap = 'round';
  oval(c, 1, 8, 19, 6, '#121e2580');
  switch (id) {
    case 'generator':
      if (extended) {
        paint(c, 'M9 -4 15 -9 20 -6 20 4 15 7 9 4Z', '#708c8d');
        paint(c, 'M13 -5 13 -15 17 -16 17 -7', '#adbabe');
      }
      paint(c, 'M-18 3 -5 -3 14 0 18 5 4 12 -17 8Z', '#66777a');
      paint(c, 'M-16 -6 -5 -12 14 -8 14 3 3 8 -16 4Z', '#c49644');
      paint(c, 'M-16 -6 -5 -12 14 -8 2 -2Z', '#f3cc72');
      paint(c, 'M3 -2 14 -8 14 3 3 8Z', '#716644');
      paint(c, 'M-11 -8 -11 -16 -6 -18 -6 -14 -8 -13 -8 -7Z', '#9da9a3');
      paint(c, 'M-12 -3 -4 -1 M-12 0 -4 2 M-12 3 -4 5', '', '#35454a', 1.55);
      paint(c, 'M9 -4 5 1 8 1 6 5 12 -1 9 -1Z', '#ffe594', '');
      break;
    case 'rations': {
      const crate = (x: number, y: number): void => {
        c.save(); c.translate(x, y);
        paint(c, 'M-8 -3 0 -7 9 -4 9 3 1 7 -8 4Z', '#ac7953');
        paint(c, 'M-8 -3 0 -7 9 -4 1 0Z', '#e5bd80');
        paint(c, 'M1 0 9 -4 9 3 1 7Z', '#795941');
        paint(c, 'M-5 -2 -5 3 M5 -3 -3 -5', '', '#f3d79c', 1.4); c.restore();
      };
      paint(c, 'M-19 4 -2 -3 19 3 19 7 1 14 -19 9Z', '#79766a');
      crate(-8, 0); crate(7, 3); crate(0, -8);
      if (extended) { crate(10, -6); crate(2, -15); }
      break;
    }
    case 'purifier': {
      const tank = (x: number, y: number): void => {
        c.save(); c.translate(x, y);
        paint(c, 'M-5 -8 5 -8 5 5Q0 9 -5 5Z', '#569eb1');
        oval(c, 0, -8, 5.1, 2.6, '#b0dee0', ink);
        paint(c, 'M-3 -5 -3 3 M-4 1Q0 3 4 1', '', '#c8eeeb', 1); c.restore();
      };
      paint(c, 'M-17 3 0 -3 17 2 17 7 1 13 -17 9Z', '#758b8b');
      if (extended) tank(12, -5);
      tank(-8, -5); tank(3, 2);
      paint(c, 'M-8 -14 -8 -18 2 -15 2 -9 M6 4 13 1 14 3 14 6', '', ink, 3.4);
      paint(c, 'M-8 -14 -8 -18 2 -15 2 -9 M6 4 13 1 14 3 14 6', '', '#d7dfc9', 1.5);
      break;
    }
    case 'tent':
      if (extended) paint(c, 'M-20 3 -12 -13 0 -16 7 -1 -4 6Z', '#a3b7af');
      paint(c, 'M-17 5 -7 -12 8 -16 18 2 4 10Z', '#e8dec7');
      paint(c, 'M-7 -12 4 10 -17 5Z', '#b7b9a6');
      paint(c, 'M-7 -8 0 8 -12 5Z', '#354f58');
      paint(c, 'M0 -10 9 7 M6 -13 15 3', '', '#c28f70', 1.25);
      paint(c, 'M-17 4 -19 8 M18 1 20 5', '', '#b9c6bb', 1.2);
      paint(c, 'M4 -8 6 -9 7 -7 10 -8 11 -6 8 -5 9 -2 7 -1 6 -4 3 -3 2 -5 5 -6Z', '#b85145', '');
      break;
    case 'depot':
      hut(c, '#a1bead');
      if (extended) paint(c, 'M8 4 15 1 19 3 19 9 12 12 8 10Z', '#809b88');
      paint(c, 'M-5 -5 -2 -6 0 -4 3 -5 5 -3 1 -2 2 0 -1 1 -2 -1 -5 0 -7 -2 -4 -3Z', '#f0ead0', '');
      break;
  }
}

function bodySprite(model: Model | ReliefModel, raisedArray: boolean): HTMLCanvasElement {
  const key = raisedArray ? model + '-extended' : model;
  let sprite = bodyAtlas.get(key);
  if (!sprite) {
    sprite = document.createElement('canvas');
    sprite.width = width * 3; sprite.height = height * 3;
    const c = sprite.getContext('2d')!;
    c.scale(3, 3); c.translate(anchorX, anchorY);
    if (reliefModels.has(model)) reliefBuilding(c, model as ReliefModel, raisedArray);
    else drawBody(c, model as Model, raisedArray);
    bodyAtlas.set(key, sprite);
  }
  return sprite;
}

export function drawReliefStructure(c: Context, id: string | undefined, x: number, y: number, rank: number,
  offline: boolean, payoutAge: number, still: boolean): void {
  const model = id && reliefModels.has(id) ? id as ReliefModel : 'depot';
  c.save(); c.translate(x, y);
  if (offline) c.globalAlpha *= .6;
  c.drawImage(bodySprite(model, rank > 0), -anchorX, -anchorY, width, height);
  if (!offline && payoutAge >= 0 && payoutAge < 900) {
    const t = still ? .45 : payoutAge / 900;
    c.globalAlpha *= still ? 1 : Math.min(1, (1 - t) * 3);
    if (!still && model !== 'tent') c.translate(0, (model === 'purifier' ? 3 : -3) * t);
    switch (model) {
      case 'generator': paint(c, 'M9 -17 3 -9 8 -10 5 -3 15 -13 10 -12Z', '#ffe382'); break;
      case 'rations': paint(c, 'M-6 -20 1 -23 7 -21 7 -16 0 -13 -6 -15Z', '#eec98c'); paint(c, 'M0 -13 0 -19 7 -21', '', '#815d41', 1.2); break;
      case 'purifier': paint(c, 'M15 5Q9 12 14 13Q20 13 15 5Z', '#83eef4'); break;
      case 'tent':
        // The shelter opens its lit flap on payout. A separate green cross
        // is emitted by the battle only at levels that can restore trust.
        paint(c, 'M-7 -6 -2 6 -11 4Z', '#f8ca83'); break;
      case 'depot': paint(c, 'M-12 -4 -7 -6 -3 -4 -3 2 -8 4 -12 2Z', '#edc989'); break;
    }
  }
  c.restore();
}

export function nozzleLength(id: string | undefined, rank: number): number {
  const base = id === 'vaccine' ? 16 : id === 'sequencer' ? 10 : id === 'ambulance' ? 11 : 12;
  return base + 2.5 * Math.min(rank, 3);
}
export const vehiclePivot = { x: 3, y: -6 };
export const stationSignalY = (rank: number): number => -13 - Math.min(rank, 3) * 2.5;

/** Small physical instruments, kept off the guardian's face and off the entry lane. */
function deviceBody(c: Context, id: string): void {
  c.lineJoin = 'round'; c.lineCap = 'round';
  switch (id) {
    case 'walkie':
      paint(c, 'M-6 -4 -5 -10 -3 -10 -4 -4 4 -5 6 -2 5 7 -4 9 -7 6Z', '#526e72', ink, 1.65);
      paint(c, 'M-4 -2 3 -3 3 0 -4 1Z', '#98eee0', ''); paint(c, 'M-3 4 2 3 M-3 6 1 5', '', '#e4d9af', 1); break;
    case 'satPhone':
      paint(c, 'M-6 4 2 1 7 4 7 7 0 9 -6 7Z', '#9eabb0');
      paint(c, 'M0 5 -1 -2', '', ink, 3);
      paint(c, 'M-8 -8Q-9 0 -1 2Q6 2 8 -3Q-1 -2 -8 -8Z', '#bcd3dd');
      paint(c, 'M-8 -8Q1 -10 8 -3Q1 -3 -8 -8Z', '#6b9bab');
      paint(c, 'M-1 -4 2 -10', '', '#d3ecdf', 1.7); break;
    case 'megaphone':
      paint(c, 'M-4 1 -1 0 2 7 -1 9 -4 5Z', '#7a6658');
      paint(c, 'M-8 -3 -3 -4 6 -10 8 -8 10 2 7 4 -3 1 -7 2Z', '#d99d56', ink, 1.6);
      oval(c, 7.5, -3, 2.2, 6.3, '#524d46', ink, -.23);
      paint(c, 'M-6 -2 -2 -2', '', '#ffe3a7', 1.3); break;
    case 'hotline':
      paint(c, 'M-7 2 -3 -2 5 -2 8 3 8 6 2 8 -7 6Z', '#bd6f60');
      paint(c, 'M-9 -4Q-8 -9 -1 -9L6 -8Q9 -7 8 -3L4 -2 2 -5 -3 -5 -5 -2 -8 -2Z', '#ec9480', ink, 1.5);
      paint(c, 'M-8 -2Q-11 2 -7 3', '', '#3b4d50', 1.7);
      oval(c, 1, 2.5, 2.3, 1.3, '#f8d7a0'); break;
    case 'board':
      paint(c, 'M-8 10 -4 1 M5 9 4 0', '', ink, 2.8);
      paint(c, 'M-10 -6 8 -9 10 3 -8 7Z', '#b6925b', ink, 1.65);
      paint(c, 'M-8 -5 6 -7 8 2 -6 4Z', '#426b69');
      paint(c, 'M-5 1 -1 -3 2 -1 5 -4', '', '#e6deb3', 1.2); oval(c, 5, -4, 1.6, 1.6, '#f6ae67'); break;
    case 'commandCar':
      paint(c, 'M-11 0 -6 -5 2 -5 5 -3 9 -3 12 0 12 5 5 8 -10 5Z', '#b8ab75', ink, 1.6);
      paint(c, 'M-10 0 -6 -4 -3 -4 -4 0Z M5 -2 9 -2 10 0 6 1Z', '#445e66');
      oval(c, -6, 5, 2.3, 2.6, '#344753', ink); oval(c, 6, 7, 2.3, 2.6, '#344753', ink);
      paint(c, 'M-2 -9Q-1 -3 4 -5L6 -8Z', '#a9d2d1'); paint(c, 'M1 -7 3 -11', '', '#e5e5bd', 1.3); break;
    case 'tablet':
      paint(c, 'M-8 -6 4 -10 7 -9 9 5 -4 9 -7 7Z', '#5a727e', ink, 1.7);
      paint(c, 'M-5 -5 4 -8 6 3 -3 6Z', '#71cadb');
      paint(c, 'M-3 1 0 -2 3 0 M-1 3 3 2', '', '#2f626e', 1.15); oval(c, 2, 6, .9, .75, '#f6eaca'); break;
    case 'manual':
      paint(c, 'M-11 -5Q-5 -9 0 -5Q4 -9 10 -8L10 5Q4 5 0 8Q-5 5 -10 8Z', '#a56f53', ink, 1.7);
      paint(c, 'M-9 -6Q-5 -8 -1 -5L0 5Q-5 2 -9 5Z M0 -5Q3 -9 8 -8L8 3Q4 3 0 6Z', '#e2d7b6');
      paint(c, 'M3 -6 5 -7 5 0 4 -1 3 1Z', '#b84e43', ''); break;
  }
}

export function drawFieldDevice(c: Context, id: string, x: number, y: number, pulse: number, still: boolean): void {
  let sprite = bodyAtlas.get(id);
  if (!sprite) {
    sprite = document.createElement('canvas'); sprite.width = 84; sprite.height = 84;
    const sc = sprite.getContext('2d')!;
    sc.scale(3, 3); sc.translate(14, 14); deviceBody(sc, id);
    bodyAtlas.set(id, sprite);
  }
  c.save(); c.translate(x, y);
  c.drawImage(sprite, -14, -14, 28, 28);
  if (pulse >= 0 && pulse < 1) {
    const t = still ? .5 : pulse;
    c.globalAlpha *= still ? .95 : Math.min(1, (1 - t) * 3);
    c.translate(t * 2, -t);
    switch (id) {
      case 'walkie': paint(c, 'M-7 -12Q-4 -15 -1 -13 M-9 -15Q-4 -19 1 -16', '', '#a8f2db', 1.6); break;
      case 'satPhone': paint(c, 'M6 -13 10 -17 M9 -11 14 -16', '', '#b6edff', 1.7); break;
      case 'megaphone': paint(c, 'M11 -9Q14 -7 14 -3 M14 -12Q20 -8 19 -4', '', '#ffcd78', 1.7); break;
      case 'hotline': paint(c, 'M-13 -7 -15 -9 M-11 -10 -12 -13 M8 -11 10 -14', '', '#ffc1a1', 1.7); break;
    }
  }
  c.restore();
}

function upgradedEmitter(c: Context, model: Model, rank: number): void {
  const kit = Math.min(rank, 3), end = nozzleLength(model, rank);
  switch (model) {
    case 'firstAid':
      // The offset tube is used for the mobile team's actual support shot.
      paint(c, 'M-3 -7 -1 -8 9 -7 9 -3 -3 -3Z', '#91724e');
      c.fillStyle = ink; c.fillRect(4, -6.7, end - 4, 4.1); c.fillRect(5, -2.3, end - 5, 4.5);
      c.fillStyle = '#dcd6ac'; c.fillRect(4.5, -6, end - 5, 1.9); c.fillRect(5, -1.6, end - 5.5, 2.4);
      if (kit >= 2) paint(c, 'M-4 -8 0 -10 7 -9 8 -6 2 -5 -4 -6Z', '#e5ae66');
      if (kit >= 3) {
        paint(c, 'M-8 -4 -6 -6 1 -4 3 1 -2 5 -8 2Z', '#a08868');
        paint(c, 'M-6 -3 -3 -3 M-6 -1 -3 -1', '', '#ffe0a3', 1);
      }
      break;
    case 'vaccine':
      c.strokeStyle = ink; c.lineWidth = 6 + kit; c.beginPath(); c.moveTo(6, 0); c.lineTo(end - 1, 0); c.stroke();
      c.strokeStyle = '#c2b393'; c.lineWidth -= 2; c.stroke();
      c.fillStyle = ink; c.fillRect(end - 5.3, -3.4 - kit * .4, 5.3, 6.8 + kit * .8);
      c.fillStyle = '#e9cca0'; c.fillRect(end - 4.6, -2.5 - kit * .4, 3.7, 2.7);
      if (kit >= 2) paint(c, 'M-7 -4 -4 -8 4 -8 8 -5 4 -3 -3 -2Z', '#a69b7c');
      break;
    case 'sequencer': {
      const gap = 4.5 + kit;
      c.beginPath();
      for (const sign of [-1, 1]) {
        c.moveTo(1, sign * 2); c.lineTo(7, sign * gap); c.lineTo(end, sign * gap);
      }
      c.strokeStyle = ink; c.lineWidth = 4.5; c.stroke();
      c.strokeStyle = '#92dccf'; c.lineWidth = 2.1; c.stroke();
      for (const sign of [-1, 1]) oval(c, end - .8, sign * gap, 2.4, 2.2, '#c3ffe4', ink);
      if (kit >= 2) oval(c, -3, 0, 4.2, 4.5, '#76b6c1', ink);
      break;
    }
    case 'ambulance': {
      const aperture = 5 + 1.3 * kit;
      c.beginPath(); c.moveTo(1, -3); c.lineTo(end - 2, -aperture); c.lineTo(end - 2, aperture); c.lineTo(1, 3);
      c.closePath(); c.fillStyle = '#9a8fac'; c.fill(); c.strokeStyle = ink; c.lineWidth = 1.3; c.stroke();
      oval(c, end - 2, 0, 2.8, aperture, '#534e70', ink);
      oval(c, end - 1.6, 0, 1.25, aperture * .65, '#e3d5fa');
      if (kit >= 2) { c.strokeStyle = '#e0c7f1'; c.beginPath(); c.moveTo(3, -2); c.lineTo(end - 6, -4); c.stroke(); }
      break;
    }
  }
  if (kit >= 2) {
    // Visible cooling ribs grow along the breech on successive picks.
    c.lineWidth = 1.6; c.strokeStyle = '#273c46'; c.beginPath();
    for (let i = 0; i < Math.min(rank, 5); i++) { c.moveTo(-4 + i * 2, 1); c.lineTo(-4.6 + i * 2, 3.2); }
    c.stroke();
  }
}

function turret(c: Context, model: Model, aim: number, kick: number, rank: number): void {
  c.translate(vehiclePivot.x, vehiclePivot.y);
  oval(c, 0, 1.6, 5.5, 3.5, '#364c56', ink);
  c.rotate(aim);
  const recoil = model === 'vaccine' && rank > 0 ? 5 + Math.min(rank, 3) : 1.8;
  c.translate(-kick * recoil, 0);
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
  if (rank > 0) upgradedEmitter(c, model, rank);
  if (kick > 0) {
    c.globalAlpha *= kick;
    const tip = nozzleLength(model, rank);
    c.translate(tip, 0);
    const color = model === 'ambulance' ? '#e2d3ff' : model === 'sequencer' ? '#b4fbe8' : '#ffe1a0';
    paint(c, 'M0 -2 3 -1 6.5 0 2 1.4 0 2Z', color, '', 0);
  }
}

function stationHead(c: Context, model: Model, phase: number, contact: boolean, rank: number): void {
  const light = contact ? '#fff5bb' : '#94ddcd';
  const kit = Math.min(rank, 3);
  const origin = stationSignalY(rank);
  if (kit > 0 && model === 'drone') {
    // The aircraft stays airborne. Its ground equipment extends to the sides of the pad.
    paint(c, 'M-19 0 -15 -3 -11 -3 -12 0 -17 3Z M8 6 15 2 20 4 19 6 12 9Z', '#8ca8a8');
    c.strokeStyle = ink; c.lineWidth = 2.8; c.beginPath();
    c.moveTo(-12, -1); c.lineTo(-13, -8 - 1.5 * kit); c.stroke();
    c.fillStyle = light; c.fillRect(-14.4, -9.5 - 1.5 * kit, 2.8, 2.8);
    if (kit >= 2) paint(c, 'M-8 2 1 4 9 1', '', '#e6c879', 1.25);
  } else if (kit > 0) {
    // Extend the physical support up from the roof, then attach the live sensor head.
    c.strokeStyle = ink; c.lineWidth = 4.2; c.beginPath();
    for (const s of [-1, 1]) { c.moveTo(s * 7, -3); c.lineTo(s * 2.5, origin); }
    c.stroke(); c.strokeStyle = '#b7c5c0'; c.lineWidth = 1.9; c.stroke();
    c.strokeStyle = '#7d9fa1'; c.lineWidth = 1.7; c.beginPath();
    c.moveTo(-5.8, -7); c.lineTo(4.8, -11); c.lineTo(-3.5, origin + 2); c.stroke();
    if (kit >= 2) {
      paint(c, 'M-17 1 -11 -5 -7 -4 -11 0 -13 6 -17 7Z M8 5 13 -1 17 0 18 7 14 9Z', '#8caaaa');
      paint(c, 'M-15 4 -12 1 M14 4 16 3', '', '#e5c576', 1.4);
    }
  }
  c.translate(0, origin);
  c.scale(1 + kit * .11, 1 + kit * .065);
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
      if (kit > 0) {
        paint(c, 'M-11 -3 -7 -7 -2 -7 -3 0 -10 3Z M1 -5 8 -10 12 -9 11 -2 4 1Z', '#61aeb2');
        paint(c, 'M-9 -1 -4 -3 M4 -4 9 -7', '', '#c8eee1', 1.3);
      }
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
  aim: number, sinceShot: number, phase: number, contact: boolean, offline: boolean, still: boolean, rank: number): void {
  const model = (id ?? (watch ? 'diagKit' : 'firstAid')) as Model;
  c.save(); c.translate(x, y);
  if (offline) c.globalAlpha *= .59;
  c.drawImage(bodySprite(model, model === 'sewageKit' && rank > 0), -anchorX, -anchorY, width, height);
  c.lineJoin = 'round'; c.lineCap = 'round';
  if (watch) stationHead(c, model, still || offline ? 0 : phase, !offline && contact, rank);
  else turret(c, model, aim, !still && !offline && sinceShot >= 0 && sinceShot < 135 ? 1 - sinceShot / 135 : 0, rank);
  c.restore();
  // Extra field picks fit reinforcement plates to the base once the raised kit is fully extended.
  if (rank <= 3) return;
  c.save(); c.translate(x, y); c.globalAlpha *= offline ? .55 : 1;
  for (let i = 0; i < Math.min(2, rank - 3); i++) {
    c.translate(i * 7, i);
    paint(c, 'M-14 2 -9 3 -9 6 -15 5Z', watch ? '#8dbab4' : '#dbc090');
  }
  c.restore();
}
