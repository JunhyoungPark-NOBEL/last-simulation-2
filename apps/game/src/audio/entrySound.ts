import { ENTRY_SCAN_MS, SCAN_ARRIVAL, SCAN_START } from '../entryTiming';
import { onReady, Volume } from './engine';

const sampleRate = 24000;
const startsAt = SCAN_START * ENTRY_SCAN_MS / 1000;
const traverse = (SCAN_ARRIVAL - SCAN_START) * ENTRY_SCAN_MS / 1000;
const runDown = .15;
let samples: Float32Array<ArrayBuffer> | undefined;
let buffer: AudioBuffer | undefined;

function smooth(progress: number) {
  const x = Math.max(0, Math.min(1, progress));
  return x * x * (3 - 2 * x);
}

/** One continuous motor sweep. The higher winding harmonics carry on phone speakers. */
function renderSweep() {
  const pcm = new Float32Array(Math.ceil((traverse + runDown) * sampleRate));
  let phase = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / sampleRate;
    const travel = Math.min(1, t / traverse);
    const spinUp = smooth(t / .14);
    const brake = smooth((t - traverse) / runDown);
    const aperture = Math.sin(travel * Math.PI);
    const rpmTone = 92 + 24 * spinUp + 8 * aperture - 30 * brake;
    phase += 2 * Math.PI * rpmTone / sampleRate;
    const motor = .043 * Math.sin(phase) + .055 * Math.sin(phase * 2 + .4)
      + .071 * Math.sin(phase * 3) + .038 * Math.sin(phase * 4 + .7);
    // Two adjacent winding harmonics brighten as the beam spans the equator.
    const winding = (.023 + .018 * aperture) * Math.sin(phase * 6 + .6)
      + (.009 + .015 * aperture) * Math.sin(phase * 7);
    pcm[i] = (motor + winding) * spinUp * (1 - brake) * (.70 + .30 * aperture);
  }
  return pcm;
}

export function prepareEntrySound(): void {
  if (Volume.sfx) samples ??= renderSweep();
}

export function playEntrySound(started: number, animated: boolean): void {
  if (!Volume.sfx) return;
  onReady(({ ctx, sfx }) => {
    if (!Volume.sfx || document.hidden) return;
    if (!buffer) {
      samples ??= renderSweep();
      buffer = ctx.createBuffer(1, samples.length, sampleRate);
      buffer.copyToChannel(samples, 0);
    }
    // A late audio unlock joins the on-screen pass at its current latitude.
    const elapsed = Math.max(0, (performance.now() - started) / 1000);
    const delay = animated ? startsAt : 0;
    const offset = Math.max(0, elapsed - delay);
    const remaining = (animated ? buffer.duration : .08) - offset;
    if (remaining <= 0) return;

    const now = ctx.currentTime + Math.max(0, delay - elapsed);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const edge = ctx.createGain();
    const level = animated ? 1 : .4;
    edge.gain.setValueAtTime(0, now);
    edge.gain.linearRampToValueAtTime(level, now + Math.min(.012, remaining / 4));
    edge.gain.setValueAtTime(level, now + remaining - Math.min(.023, remaining / 2));
    edge.gain.linearRampToValueAtTime(0, now + remaining);
    source.connect(edge).connect(sfx.dry);
    const stopInBackground = () => { if (document.hidden) source.stop(); };
    document.addEventListener('visibilitychange', stopInBackground);
    source.onended = () => {
      document.removeEventListener('visibilitychange', stopInBackground);
      source.disconnect();
      edge.disconnect();
    };
    // Reduced motion has a quiet, short acknowledgement with no long sweep.
    source.start(now, offset + (animated ? 0 : .16), remaining);
  });
}
