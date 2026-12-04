import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { ENTRY_SCAN_MS } from '../entryTiming';
import { Settings } from '../settings';
import { globeTransfer } from './globeTransfer';
import type { GlobeCapture, ScanViewport } from './globeTransfer';

export type { GlobeCapture } from './globeTransfer';

export function EntryScan({ capture, globeWindow }: { capture: GlobeCapture; globeWindow: RefObject<HTMLDivElement> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    const box = globeWindow.current;
    const screen = canvas?.parentElement;
    if (!canvas || !ctx || !box || !screen) return;
    const draw = globeTransfer(capture.image);
    let view: ScanViewport;
    let frame = 0;
    const tick = (now: number) => {
      const elapsed = Math.max(0, now - capture.started);
      const { veil, lettering } = draw(ctx, view, elapsed, Settings.theme === 'dark');
      screen.style.setProperty('--entry-veil', String(veil));
      screen.style.setProperty('--entry-lettering', String(lettering));
      if (elapsed < ENTRY_SCAN_MS) frame = requestAnimationFrame(tick);
    };
    const resize = () => {
      const bounds = canvas.getBoundingClientRect(), globe = box.getBoundingClientRect();
      if (!bounds.width || !bounds.height || !globe.width) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(bounds.width * dpr);
      canvas.height = Math.round(bounds.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      view = { width: bounds.width, height: bounds.height,
        cx: globe.left - bounds.left + globe.width / 2, cy: globe.top - bounds.top + globe.height * .52,
        diameter: Math.min(globe.width * .86, globe.height * .92) };
      cancelAnimationFrame(frame);
      tick(performance.now());
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(box);
    observer.observe(canvas);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); };
  }, [capture, globeWindow]);
  return <canvas ref={ref} className="entry-scan" aria-hidden="true" />;
}
