import { ENTRY_SCAN_MS, SCAN_ARRIVAL, SCAN_START } from '../entryTiming';

export interface GlobeCapture {
  image: HTMLCanvasElement;
  started: number;
}

export interface ScanViewport {
  width: number;
  height: number;
  cx: number;
  cy: number;
  diameter: number;
}
interface Fragment {
  x: number;
  y: number;
  size: number;
  release: number;
  duration: number;
  direction: number;
  twist: number;
  yaw: number;
  pitch: number;
  color: string;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (n: number) => n * n * (3 - 2 * n);

function blank(w: number, h = w) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

// The chip coordinates are fractions of the visible globe diameter. Both the
// stationary earth and the flying faces read the very same frame of the atlas.
function cutSurface(surface: HTMLCanvasElement): Fragment[] {
  const divisions = 12;
  const used = new Uint8Array(divisions * divisions);
  const pixels = surface.getContext('2d')!.getImageData(0, 0, surface.width, surface.height).data;
  const fragments: Fragment[] = [];
  let seed = 6273;
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let row = 0; row < divisions; row++) {
    for (let col = 0; col < divisions; col++) {
      const index = row * divisions + col;
      if (used[index]) continue;
      const canJoin = row + 1 < divisions && col + 1 < divisions &&
        !used[index + 1] && !used[index + divisions] && !used[index + divisions + 1];
      const cells = canJoin && random() < .24 ? 2 : 1;
      if (cells === 2) {
        used[index + 1] = used[index + divisions] = used[index + divisions + 1] = 1;
      }
      const size = cells / divisions;
      const x = (col + cells * .5) / divisions;
      const y = (row + cells * .5) / divisions;
      if (Math.hypot(Math.max(0, Math.abs(x - .5) - size / 2), Math.max(0, Math.abs(y - .5) - size / 2)) >= .5) continue;
      // Clamp the chip's material sample inside the limb, including slivers
      // whose centres lie outside the disk.
      const color = [0, 0, 0];
      for (let sy = -2; sy <= 2; sy++) {
        for (let sx = -2; sx <= 2; sx++) {
          const u = x - .5 + sx * .17 * size, v = y - .5 + sy * .17 * size;
          const radial = Math.max(1, Math.hypot(u, v) / .478);
          const column = Math.floor((.5 + u / radial) * surface.width);
          const line = Math.floor((.5 + v / radial) * surface.height);
          const sample = (line * surface.width + column) * 4;
          for (let ch = 0; ch < 3; ch++) color[ch] += pixels[sample + ch];
        }
      }
      const release = SCAN_START + y * (SCAN_ARRIVAL - SCAN_START);
      const duration = Math.min(1 - release, .43 + random() * .16);
      fragments.push({
        x, y, size, release, duration,
        direction: Math.atan2(y - .5, x - .5) + (random() - .5) * .58,
        twist: (random() - .5) * 1.7,
        yaw: (x < .5 ? -1 : 1) * (.47 + random() * .62),
        pitch: (y < .5 ? 1 : -1) * (.47 + random() * .52),
        color: `rgb(${color.map(v => Math.round(v / 25)).join(' ')})`,
      });
    }
  }
  return fragments.sort((a, b) => a.release - b.release);
}

type Axes = [number, number];

function drawCube(ctx: CanvasRenderingContext2D, texture: HTMLCanvasElement, chip: Fragment,
                  view: ScanViewport, time: number, dark: boolean) {
  const q = clamp((time - chip.release) / chip.duration);
  if (q >= 1) return;
  const { diameter, cx, cy, width, height } = view;
  const ox = cx + (chip.x - .5) * diameter;
  const oy = cy + (chip.y - .5) * diameter;
  const dx = Math.cos(chip.direction), dy = Math.sin(chip.direction);
  const side = chip.size * diameter;
  const toEdge = Math.min(
    (dx > 0 ? width - ox : ox) / Math.max(.001, Math.abs(dx)),
    (dy > 0 ? height - oy : oy) / Math.max(.001, Math.abs(dy)),
  ) + side * 2.1;
  const travel = (.18 * q + .82 * q * q) * toEdge;
  const bank = Math.sin(q * Math.PI) * chip.twist * diameter * .063;
  const px = ox + travel * dx - bank * dy;
  const py = oy + travel * dy + bank * dx;
  const length = side * (1 + .16 * q + .78 * q * q);
  const turn = ease(clamp(q * 1.43));
  const yaw = chip.yaw * turn;
  const pitch = chip.pitch * turn;
  const roll = chip.twist * turn * .36;
  const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  // Project three equal orthogonal axes. At release the front face is still a
  // flat patch at its exact screen position. The side walls rotate into view.
  const X: Axes = [a * cr, a * sr];
  const Y: Axes = [b * d * cr - c * sr, b * d * sr + c * cr];
  const Z: Axes = [b * c * cr + d * sr, b * c * sr - d * cr];
  const sx = (chip.x - chip.size / 2) * texture.width;
  const sy = (chip.y - chip.size / 2) * texture.height;
  const sw = chip.size * texture.width;
  const centerX = px - Z[0] * length * .5, centerY = py - Z[1] * length * .5;

  function face(ix: number, iy: number, iz: number, u: Axes, v: Axes, shade: number, side?: 'left' | 'right' | 'top' | 'bottom') {
    if (u[0] * v[1] - u[1] * v[0] < .003) return;
    const left = centerX + length * (ix * X[0] + iy * Y[0] + iz * Z[0]);
    const top = centerY + length * (ix * X[1] + iy * Y[1] + iz * Z[1]);
    ctx.save();
    ctx.transform(length * u[0], length * u[1], length * v[0], length * v[1], left, top);
    if (!side) {
      // The initially transparent rim acquires a square cut face as it lifts.
      ctx.globalAlpha = clamp(q * 6);
      ctx.fillStyle = chip.color;
      ctx.fillRect(0, 0, 1, 1);
      ctx.globalAlpha = 1;
      ctx.drawImage(texture, sx, sy, sw, sw, 0, 0, 1, 1);
    } else {
      ctx.fillStyle = chip.color;
      ctx.fillRect(0, 0, 1, 1);
      // Carry the original coordinates around the fold. Reversing the edge
      // strip makes coastlines and grid lines meet along the cube's seam.
      ctx.save();
      ctx.globalAlpha = .75;
      const strip = sw * .62;
      if (side === 'left' || side === 'right') {
        ctx.translate(1, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(texture, side === 'left' ? sx : sx + sw - strip, sy, strip, sw, 0, 0, 1, 1);
      } else {
        ctx.translate(0, 1);
        ctx.scale(1, -1);
        ctx.drawImage(texture, sx, side === 'top' ? sy : sy + sw - strip, sw, strip, 0, 0, 1, 1);
      }
      ctx.restore();
      ctx.fillStyle = shade < 0 ? `rgba(1,13,25,${-shade})` : `rgba(180,220,226,${shade})`;
      ctx.fillRect(0, 0, 1, 1);
    }
    const flash = Math.sin(Math.PI * clamp(q * 4));
    ctx.strokeStyle = dark ? `rgba(176,225,226,${turn * .16 + flash * .44})` : `rgba(35,100,114,${turn * .22 + flash * .48})`;
    ctx.lineWidth = .75 / length;
    ctx.strokeRect(0, 0, 1, 1);
    ctx.restore();
  }
  const minusZ: Axes = [-Z[0], -Z[1]];
  face(.5, -.5, .5, minusZ, Y, -.38, 'right');
  face(-.5, -.5, -.5, Z, Y, -.23, 'left');
  face(-.5, -.5, -.5, X, Z, dark ? .23 : .14, 'top');
  face(-.5, .5, .5, X, minusZ, -.5, 'bottom');
  face(-.5, -.5, .5, X, Y, 0);
}

export function globeTransfer(image: HTMLCanvasElement) {
  // ScenarioArt's mixed globe uses this projection. Keeping the original
  // padded frame separately preserves its glow and raised arcs at the limb.
  const diameter = Math.min(image.width * .86, image.height * .92);
  const left = (image.width - diameter) / 2, top = image.height * .52 - diameter / 2;
  const resolution = Math.max(12, Math.ceil(Math.min(diameter, 1200) / 12) * 12);
  const texture = blank(resolution);
  const surface = texture.getContext('2d')!;
  surface.beginPath();
  surface.arc(resolution / 2, resolution / 2, resolution / 2, 0, Math.PI * 2);
  surface.clip();
  surface.drawImage(image, left, top, diameter, diameter, 0, 0, resolution, resolution);
  const atmosphere = blank(image.width, image.height);
  const glow = atmosphere.getContext('2d')!;
  glow.drawImage(image, 0, 0);
  glow.globalCompositeOperation = 'destination-out';
  glow.beginPath();
  glow.arc(left + diameter / 2, top + diameter / 2, diameter / 2 - .2, 0, Math.PI * 2);
  glow.fill();

  const attached = blank(resolution);
  const earth = attached.getContext('2d')!;
  earth.drawImage(texture, 0, 0);
  const fragments = cutSurface(texture);
  let released = 0;

  return function draw(ctx: CanvasRenderingContext2D, view: ScanViewport, elapsed: number, dark: boolean) {
    const t = clamp(elapsed / ENTRY_SCAN_MS);
    const { cx, cy, width, height } = view;
    const r = view.diameter / 2, scale = view.diameter / diameter;
    const sweep = clamp((t - SCAN_START) / (SCAN_ARRIVAL - SCAN_START));
    const y = cy - r + 2 * r * sweep;
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.beginPath();
    // Outside the circle only the lower, still attached atmosphere remains.
    ctx.rect(0, t <= SCAN_START ? 0 : y - r * .15, width, height);
    ctx.clip();
    ctx.globalAlpha = 1 - ease(sweep);
    ctx.drawImage(atmosphere, cx - image.width * scale / 2, cy - image.height * scale * .52,
      image.width * scale, image.height * scale);
    ctx.restore();

    while (released < fragments.length && fragments[released].release <= t) {
      const chip = fragments[released++];
      const n = Math.round(chip.size * resolution);
      earth.clearRect(Math.round(chip.x * resolution - n / 2), Math.round(chip.y * resolution - n / 2), n, n);
    }
    ctx.drawImage(attached, cx - r, cy - r, r * 2, r * 2);
    for (let i = 0; i < released; i++) drawCube(ctx, texture, fragments[i], view, t, dark);
    if (sweep > 0 && sweep < 1) {
      const span = r * Math.sqrt(1 - (2 * sweep - 1) ** 2);
      const trail = Math.min(15, Math.max(7, r * .068));
      const core = Math.min(2.8, Math.max(1.8, r * .011));
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.globalAlpha = ease(clamp(Math.min(sweep, 1 - sweep) / .055));
      // A short phosphor trail follows the reading head down the surface.
      const flare = ctx.createLinearGradient(0, y - trail, 0, y);
      flare.addColorStop(0, 'rgba(69,190,185,0)');
      flare.addColorStop(.74, dark ? 'rgba(86,218,204,.17)' : 'rgba(15,117,121,.15)');
      flare.addColorStop(1, dark ? 'rgba(98,238,217,.50)' : 'rgba(25,142,142,.42)');
      ctx.fillStyle = flare;
      ctx.fillRect(cx - r, y - trail, 2 * r, trail);
      ctx.beginPath();
      ctx.moveTo(cx - span, y);
      ctx.lineTo(cx + span, y);
      ctx.strokeStyle = dark ? 'rgba(13,77,79,.88)' : '#24676c';
      ctx.lineWidth = core + 1.4;
      ctx.stroke();
      ctx.strokeStyle = dark ? '#ccfff1' : '#baf5e9';
      ctx.lineWidth = core;
      ctx.stroke();
      ctx.restore();
    }
    return { veil: 1 - ease(clamp((t - .31) / .59)), lettering: 1 - ease(clamp(t / .30)) };
  };
}
