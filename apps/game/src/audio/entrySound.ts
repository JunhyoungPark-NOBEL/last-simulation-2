import scanUrl from './entry-transfer.mp3';
import { ENTRY_SCAN_MS } from '../entryTiming';
import { onReady, Volume } from './engine';

let bytes: Promise<ArrayBuffer> | undefined;
let decoded: AudioBuffer | undefined;
let decoding: Promise<AudioBuffer> | undefined;

function loadBytes(): Promise<ArrayBuffer> {
  return bytes ??= fetch(scanUrl).then(response => {
    if (!response.ok) throw new Error('Entry audio unavailable');
    return response.arrayBuffer();
  }).catch(error => {
    bytes = undefined;
    throw error;
  });
}

function loadCue(ctx: BaseAudioContext): Promise<AudioBuffer> {
  return decoding ??= loadBytes().then(data => ctx.decodeAudioData(data.slice(0))).then(buffer => {
    decoded = buffer;
    return buffer;
  }).catch(error => {
    decoding = undefined;
    throw error;
  });
}

export function prepareEntrySound(): void {
  if (!Volume.sfx) return;
  if (!decoding && typeof OfflineAudioContext !== 'undefined') {
    void loadCue(new OfflineAudioContext(2, 1, 32000)).catch(() => {});
  }
}

export function playEntrySound(started: number, animated: boolean): void {
  if (!Volume.sfx) return;
  onReady(({ ctx, sfx }) => {
    const start = (buffer: AudioBuffer) => {
      const duration = animated ? ENTRY_SCAN_MS / 1000 : .08;
      const elapsed = Math.max(0, (performance.now() - started) / 1000);
      const remaining = duration - elapsed;
      if (!Volume.sfx || document.hidden || remaining <= 0) return;

      // Keep the contacts and final release on the same clock as the cube animation.
      const speed = buffer.duration / (ENTRY_SCAN_MS / 1000);
      const now = ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = speed;
      const edge = ctx.createGain();
      const fade = Math.min(.004, remaining / 4);
      edge.gain.setValueAtTime(0, now);
      edge.gain.linearRampToValueAtTime(1, now + fade);
      // Reduced motion keeps just the first contact, with a soft cut before home.
      if (!animated) {
        edge.gain.setValueAtTime(1, now + remaining - Math.min(.021, remaining / 2));
        edge.gain.linearRampToValueAtTime(0, now + remaining);
      }
      source.connect(edge).connect(sfx.dry);
      const stopInBackground = () => { if (document.hidden) source.stop(); };
      document.addEventListener('visibilitychange', stopInBackground);
      source.onended = () => {
        document.removeEventListener('visibilitychange', stopInBackground);
        source.disconnect();
        edge.disconnect();
      };
      source.start(now, elapsed * speed);
      source.stop(now + remaining);
    };
    if (decoded) start(decoded);
    else void loadCue(ctx).then(start).catch(() => { /* Keep the visual transition playable. */ });
  });
}
