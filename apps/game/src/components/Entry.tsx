import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { enterLobby } from '../session';
import { ENTRY_SCAN_MS } from '../entryTiming';
import { Icon } from './Icons';
import { EntryScan } from './EntryScan';
import { ScenarioArt } from './ScenarioArt';
import './entry.css';

export function Entry({ settings }: { settings: () => void }) {
  const [started, setStarted] = useState<number | null>(null);
  const entering = started !== null;
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function launch() {
    if (timer.current !== undefined) return;
    setStarted(performance.now());
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    timer.current = window.setTimeout(enterLobby, reduce ? 80 : ENTRY_SCAN_MS);
  }

  return <main className={'entry-screen simulation-entry' + (entering ? ' entering' : '')}
    style={{ '--scan-time': ENTRY_SCAN_MS + 'ms' } as CSSProperties}>
    <div className="entry-window" aria-hidden="true">
      <div className="observatory-globe">
        <ScenarioArt family="mixed" />
        {entering && <EntryScan started={started} />}
      </div>
    </div>
    <button className="icon-btn entry-settings" onClick={settings} disabled={entering} aria-label="설정"><Icon name="settings" /></button>
    <div className="entry-copy">
      <h1>라스트 시뮬레이션</h1>
      <button className="entry-launch" onClick={launch} disabled={entering} data-sfx="scan">
        <Icon name="play" size={15} /> 시뮬레이션 시작
      </button>
    </div>
  </main>;
}
