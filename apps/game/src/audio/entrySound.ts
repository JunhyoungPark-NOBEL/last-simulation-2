import scanUrl from './entry-scan.wav';
import { ENTRY_SCAN_MS, SCAN_ARRIVAL, SCAN_START } from '../entryTiming';
import { onReady, Volume } from './engine';

const scanStart = SCAN_START * ENTRY_SCAN_MS / 1000;
const scanDuration = (SCAN_ARRIVAL - SCAN_START) * ENTRY_SCAN_MS / 1000 + .08;
let cue: Promise<AudioBuffer> | undefined;
let decoded: AudioBuffer | undefined;

function loadCue(ctx: BaseAudioContext): Promise<AudioBuffer> {
  return cue ??= fetch(scanUrl).then(async response => {
    if (!response.ok) throw new Error('Could not load entry scan');
    decoded = await ctx.decodeAudioData(await response.arrayBuffer());
    return decoded;
  }).catch(error => {
    cue = undefined;
    throw error;
  });
}

export function prepareEntrySound(): void {
  if (!Volume.sfx || cue || typeof OfflineAudioContext === 'undefined') return;
  // Decode before the first tap, including on browsers that suspend live audio until then.
  try {
    void loadCue(new OfflineAudioContext(1, 1, 24000)).catch(() => { /* Retry on launch. */ });
  } catch { /* Playback can still decode through the live context. */ }
}

export function playEntrySound(started: number, animated: boolean): void {
  if (!Volume.sfx) return;
  onReady(({ ctx, sfx }) => {
    const start = (buffer: AudioBuffer) => {
      if (!Volume.sfx || document.hidden || ctx.state !== 'running') return;
      // Join the scan at its current latitude even if audio unlocked late.
      const elapsed = (performance.now() - started) / 1000 - (animated ? scanStart : 0);
      const offset = Math.max(0, elapsed);
      const remaining = (animated ? scanDuration : .08) - offset;
      if (remaining <= 0) return;

      const when = ctx.currentTime + Math.max(0, -elapsed);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const speed = buffer.duration / scanDuration;
      source.playbackRate.value = speed;
      const edge = ctx.createGain();
      const level = animated ? 1 : .4;
      edge.gain.setValueAtTime(0, when);
      edge.gain.linearRampToValueAtTime(level, when + Math.min(.012, remaining / 4));
      edge.gain.setValueAtTime(level, when + remaining - Math.min(.023, remaining / 2));
      edge.gain.linearRampToValueAtTime(0, when + remaining);
      source.connect(edge).connect(sfx.dry);
      const stopInBackground = () => { if (document.hidden) source.stop(); };
      document.addEventListener('visibilitychange', stopInBackground);
      source.onended = () => {
        document.removeEventListener('visibilitychange', stopInBackground);
        source.disconnect();
        edge.disconnect();
      };
      source.start(when, (offset + (animated ? 0 : .16)) * speed);
      source.stop(when + remaining);
    };
    if (decoded) start(decoded);
    else void loadCue(ctx).then(start).catch(() => { /* Keep the visual transition playable. */ });
  });
}
