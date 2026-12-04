import { ENTRY_SCAN_MS, SCAN_ARRIVAL, SCAN_START } from '../entryTiming';
import { onReady, Volume } from './engine';

const sampleRate = 32000;
const TAU = 2 * Math.PI;
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => { const x = clamp(v); return x * x * (3 - 2 * x); };

/** A damped frame taking a load. The short band of scraping steel gives the
 * contact an edge on a phone speaker without a bright, pitched click. */
function latch(buffer: AudioBuffer, at: number, weight: number, pan: number) {
  const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
  const start = Math.round(at * sampleRate);
  const length = Math.min(left.length - start, Math.round(.22 * sampleRate));
  let seed = 721 + start, grit = 0, rumble = 0;
  const l = Math.sqrt((1 - pan) / 2), r = Math.sqrt((1 + pan) / 2);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    grit += .185 * (seed / 2147483648 - 1 - grit);
    rumble += .032 * (grit - rumble);
    const knock = Math.sin(TAU * (104 * t + .49 * (1 - Math.exp(-t / .012))));
    const frame = .46 * Math.sin(TAU * 236 * t) + .18 * Math.sin(TAU * 381 * t);
    const sample = weight * smooth(t / .006) * smooth((length - i - 1) / (sampleRate * .012)) * (
      .55 * knock * Math.exp(-t / .049) + frame * Math.exp(-t / .024) +
      .95 * (grit - rumble) * Math.exp(-t / .017)
    );
    left[start + i] += sample * l;
    right[start + i] += sample * r;
  }
}

function cubeSound(ctx: AudioContext, animated: boolean): AudioBuffer {
  const seconds = animated ? ENTRY_SCAN_MS / 1000 : .08;
  const buffer = ctx.createBuffer(2, Math.round(sampleRate * seconds), sampleRate);
  if (!animated) {
    latch(buffer, 0, .32, 0);
    return buffer;
  }

  const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
  const scanStart = seconds * SCAN_START, clear = seconds * SCAN_ARRIVAL;
  let phase = 0, filtered = 0, low = 0, side = 0, seed = 1207;
  for (let i = 0; i < left.length; i++) {
    const t = i / sampleRate;
    const scan = smooth((t - scanStart) / (clear - scanStart));
    const coast = smooth((t - clear) / (seconds - clear));
    const load = smooth(t / .14) * (1 - coast);
    // A motor winds up through the scan, then spins down as the blocks pass the camera.
    phase += TAU * (72 + 26 * scan - 39 * coast) / sampleRate;
    const teeth = Math.sin(phase * 3 + .26 * Math.sin(phase * 2));
    const motor = (.064 * Math.sin(phase) + .038 * Math.sin(phase * 2) + .037 * teeth +
      .014 * Math.sin(phase * 6)) * load;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    filtered += (.10 + .08 * scan) * (noise - filtered);
    low += .024 * (filtered - low);
    side += .065 * (noise - side);
    const dispersal = Math.sin(Math.PI * coast) ** 2;
    const air = (filtered - low) * (.045 * load + .17 * dispersal);
    const spread = (side - low) * .07 * dispersal;
    left[i] = motor + air + spread;
    right[i] = motor + air - spread;
  }

  // Adjacent rows disengage together. The middle of the globe puts more weight on the frame.
  for (const [row, weight, pan] of [[.5, .26, -.08], [3, .18, .12], [5.5, .34, -.12], [8, .24, .14], [11, .19, -.08]]) {
    latch(buffer, scanStart + row / 12 * (clear - scanStart), weight, pan);
  }
  latch(buffer, clear + .14 * (seconds - clear), .36, 0);
  return buffer;
}

/** A slow audio unlock starts at the currently visible row of the scan. */
export function playEntrySound(started: number, animated: boolean): void {
  if (!Volume.sfx) return;
  onReady(({ ctx, sfx }) => {
    if (!Volume.sfx || document.hidden || performance.now() - started >= (animated ? ENTRY_SCAN_MS : 80)) return;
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
