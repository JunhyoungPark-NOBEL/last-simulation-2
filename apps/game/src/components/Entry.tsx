import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { enterLobby } from '../session';
import { Icon } from './Icons';
import { ScenarioArt } from './ScenarioArt';
import './entry.css';

export function Entry({ settings }: { settings: () => void }) {
  const [entering, setEntering] = useState(false);
  const timer = useRef<number>();
  const scanMs = 460;
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function launch() {
    if (timer.current !== undefined) return;
    setEntering(true);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    timer.current = window.setTimeout(enterLobby, reduce ? 80 : scanMs);
  }

  return <main className={'entry-screen simulation-entry' + (entering ? ' entering' : '')}
    style={{ '--scan-time': scanMs + 'ms' } as CSSProperties}>
    <div className="entry-window" aria-hidden="true">
      <div className="observatory-globe">
        <ScenarioArt family="mixed" />
        <div className="entry-scan"><i /></div>
      </div>
    </div>
    <button className="icon-btn entry-settings" onClick={settings} aria-label="설정"><Icon name="settings" /></button>
    <div className="entry-copy">
      <h1>라스트 시뮬레이션</h1>
      <button className="entry-launch" onClick={launch} disabled={entering} data-sfx="scan">
        <Icon name="play" size={15} /> 시뮬레이션 시작
      </button>
    </div>
  </main>;
}
