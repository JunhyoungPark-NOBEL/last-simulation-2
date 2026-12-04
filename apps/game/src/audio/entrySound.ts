import { ENTRY_SCAN_MS, SCAN_ARRIVAL, SCAN_START } from '../entryTiming';
import { onReady, Volume } from './engine';

const sampleRate = 32000;

// A short contact with a hard shell. Larger pieces resonate lower and longer.
// The inharmonic modes and the scrape of the edge die out at different rates.
function contact(large: boolean): Float32Array {
  const body = new Float32Array(sampleRate * (large ? .14 : .085));
  const frequency = large ? 310 : 620;
  const decay = large ? .027 : .013;
  let previous = 0;
  let seed = large ? 97 : 83;
  for (let i = 0; i < body.length; i++) {
    const t = i / sampleRate;
    const phase = 2 * Math.PI * frequency * t;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const grain = seed / 2147483648 - 1;
    const edge = grain - previous;
    previous += .45 * edge;
    const attack = Math.min(1, t / .0017);
    body[i] = attack * (
      .48 * Math.sin(phase) * Math.exp(-t / decay) +
      .29 * Math.sin(phase * 2.43) * Math.exp(-t / (decay * .68)) +
      .19 * Math.sin(phase * 4.16) * Math.exp(-t / (decay * .29)) +
      .26 * edge * Math.exp(-t / .004)
    );
  }
  return body;
}

function cubeSound(ctx: AudioContext, animated: boolean): AudioBuffer {
  const seconds = animated ? ENTRY_SCAN_MS / 1000 : .08;
  const buffer = ctx.createBuffer(2, Math.round(sampleRate * seconds), sampleRate);
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
  const small = contact(false);
  function strike(shape: Float32Array, time: number, speed: number, level: number, pan: number) {
    const start = Math.round(time * sampleRate);
    const count = Math.min(left.length - start, Math.ceil((shape.length - 1) / speed));
    const l = level * Math.sqrt((1 - pan) / 2), r = level * Math.sqrt((1 + pan) / 2);
    for (let i = 0; i < count; i++) {
      const position = i * speed, n = Math.floor(position);
      const value = shape[n] + (shape[n + 1] - shape[n]) * (position - n);
      left[start + i] += value * l;
      right[start + i] += value * r;
    }
  }
  if (!animated) {
    strike(small, 0, 1.12, .42, 0);
    return buffer;
  }
  const large = contact(true);
  // The scan crosses twelve rows. The equator releases more blocks than the poles.
  const pans = [-.08, .23, -.33, .42, -.46, .35, .1, -.38, .52, -.32, .24, -.1];
  pans.forEach((pan, row) => {
    const latitude = (row + .5) / pans.length;
    const release = seconds * (SCAN_START + latitude * (SCAN_ARRIVAL - SCAN_START));
    const density = Math.sin(Math.PI * latitude);
    const heavy = row === 2 || row === 5 || row === 8 || row === 10;
    const speed = 1 + pan * .34;
    strike(heavy ? large : small, release, speed, .29 + .19 * density, pan);
    strike(small, release + .012 + .018 * Math.abs(pan), speed * 1.32, .075 + .11 * density, -pan);
  });
  // Scattered pieces turn and pass the camera. Wider, softer contacts open
  // the stereo field while the centre of the home screen becomes visible.
  const cleared = seconds * SCAN_ARRIVAL;
  strike(large, cleared + .035, .83, .33, -.30);
  strike(small, cleared + .126, 1.16, .20, .65);
  strike(large, cleared + .235, 1.22, .15, -.76);
  strike(small, cleared + .36, .91, .12, .81);
  strike(small, cleared + .49, 1.24, .06, -.85);
  // Air follows the pieces out. Two filtered noise bands recede to opposite
  // sides; their softer envelope leaves the hard leading edges audible.
  const from = Math.round((cleared - .14) * sampleRate);
  const length = Math.round(.66 * sampleRate);
  for (const direction of [-1, 1]) {
    let seed = direction + 509, low = 0, high = 0;
    for (let i = 0; i < length; i++) {
      const progress = i / length;
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const wind = seed / 2147483648 - 1;
      high += (.23 - progress * .13) * (wind - high);
      low += .038 * (wind - low);
      const envelope = Math.sin(Math.PI * progress) ** 2;
      const air = (high - low) * envelope * .12;
      const pan = direction * (.16 + .7 * progress);
      left[from + i] += air * (1 - pan);
      right[from + i] += air * (1 + pan);
    }
  }
  return buffer;
}

/** A slow audio unlock starts at the currently visible row of the scan. */
export function playEntrySound(started: number, animated: boolean): void {
  if (!Volume.sfx) return;
  onReady(({ ctx, sfx }) => {
    if (document.hidden || performance.now() - started >= (animated ? ENTRY_SCAN_MS : 80)) return;
    const buffer = cubeSound(ctx, animated);
    const elapsed = Math.max(0, (performance.now() - started) / 1000);
    if (elapsed >= buffer.duration) return;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(sfx.dry);
    // The animation runs on wall time; a backgrounded audio context can resume much later.
    const stopInBackground = () => { if (document.hidden) source.stop(); };
    document.addEventListener('visibilitychange', stopInBackground);
    source.onended = () => {
      document.removeEventListener('visibilitychange', stopInBackground);
      source.disconnect();
    };
    source.start(ctx.currentTime, elapsed);
  });
}
