import { useEffect, useRef, useState } from 'react';
import { enterLobby } from '../session';
import { ENTRY_SCAN_MS } from '../entryTiming';
import { playEntrySound, prepareEntrySound } from '../audio/entrySound';
import { Icon } from './Icons';
import { EntryScan } from './EntryScan';
import type { GlobeCapture } from './EntryScan';
import { ScenarioArt } from './ScenarioArt';
import './entry.css';

export function Entry({ settings, prepareHome }: { settings: () => void; prepareHome: () => void }) {
  const [capture, setCapture] = useState<GlobeCapture | null>(null);
  const [entering, setEntering] = useState(false);
  const windowRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number>();
  useEffect(() => {
    prepareEntrySound();
    return () => window.clearTimeout(timer.current);
  }, []);

  function launch() {
    if (timer.current !== undefined) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const globe = windowRef.current?.querySelector('canvas');
    let duration = 80;
    let started = performance.now();
    if (!reduce && globe && globe.width > 1 && globe.height > 1) {
      const image = document.createElement('canvas');
      image.width = globe.width;
      image.height = globe.height;
      const ctx = image.getContext('2d');
      if (ctx) {
        ctx.drawImage(globe, 0, 0);
        started = performance.now();
        setCapture({ image, started });
        duration = ENTRY_SCAN_MS;
      }
    }
    setEntering(true);
    playEntrySound(started, duration === ENTRY_SCAN_MS);
    prepareHome();
    timer.current = window.setTimeout(enterLobby, duration);
  }

  return <main className={'entry-screen simulation-entry' + (entering ? ' entering' : '')}>
    <div className="entry-window" ref={windowRef} aria-hidden="true">
      <div className="observatory-globe">
        {!capture && <ScenarioArt family="mixed" />}
      </div>
    </div>
    {capture && <EntryScan capture={capture} globeWindow={windowRef} />}
    <button className="icon-btn entry-settings" onClick={settings} disabled={entering} aria-label="설정"><Icon name="settings" /></button>
    <div className="entry-copy">
      <h1>라스트 시뮬레이션</h1>
      <button className="entry-launch" onClick={launch} disabled={entering} data-sfx="none">
        <Icon name="play" size={15} /> 시뮬레이션 시작
      </button>
    </div>
  </main>;
}
