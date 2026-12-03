import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { enterLobby } from '../session';
import { Icon } from './Icons';
import { ScenarioArt } from './ScenarioArt';
import './entry.css';

// An interrupted orbit and the two halves of an hourglass share one silhouette.
function Seal() {
  return <svg className="entry-mark" viewBox="0 0 88 74" aria-hidden="true" focusable="false">
    <path d="M14 48A33 33 0 0 1 57 6M73 23A33 33 0 0 1 30 66" fill="none" stroke="#d8b67e" strokeWidth="2"/>
    <path d="M19 51A28 28 0 0 1 59 13M68 20A28 28 0 0 1 28 59" fill="none" stroke="#8a9791" strokeWidth=".8"/>
    <path d="M19 19C2 32 3 47 23 46c16-1 32-10 46-20 10-8 14-14 9-16" fill="none" stroke="#eedab0" strokeWidth="2" strokeLinecap="round"/>
    <path d="M23 18h42L48 35l-4 2-6-4zm9 4 12 11 12-11z" fill="#e5c68f" fillRule="evenodd"/>
    <path d="m26 54 14-15 5-2 5 2 14 15zm9-4h20L45 40z" fill="#e5c68f" fillRule="evenodd"/>
    <path d="m44 23 4 4-4 4-4-4zM37 50l8-7 8 7z" fill="#ffeed1"/>
    <circle cx="76" cy="12" r="2.7" fill="#ffcd83"/>
  </svg>;
}

function ObservatoryRim() {
  return <svg className="observatory-rim" viewBox="0 0 400 400" aria-hidden="true">
    <g fill="none" stroke="#b2bfd0" strokeWidth=".5">
      <circle cx="200" cy="200" r="183" opacity=".33"/>
      <circle cx="200" cy="200" r="192" opacity=".18" strokeDasharray="57 8 8 8 1 16"/>
    </g>
    {Array.from({ length: 90 }, (_, n) => <path key={n} d={n % 5 ? 'M200 15v2.5' : 'M200 9v8.5'}
      transform={`rotate(${n * 4} 200 200)`} stroke={n % 5 ? '#839ca0' : '#d3bd91'} strokeWidth={n % 5 ? .6 : .95} opacity={n % 5 ? .5 : .8}/>)}
    <g transform="rotate(-24 200 200)" fill="none">
      <path d="M-5 199c0 32 92 57 205 57s205-25 205-57" stroke="#111e24" strokeWidth="3"/>
      <path d="M-5 199c0 32 92 57 205 57s205-25 205-57" stroke="#aa9780" strokeWidth="1.4"/>
      <path d="M-5 197q0 24 100 45m209 7q91-12 101-49" stroke="#f7ddb0" strokeWidth="1.6"/>
      <path d="M38 231l9 2-6 2-9-2z" fill="#efd5a3"/>
      <path d="m368 226 8-3 3 2-8 3z" fill="#dceddb"/>
    </g>
    <path d="M194 3h12l-6 8zM196 395h8l-4-5z" fill="#d6b37a"/>
  </svg>;
}

export function Entry({ settings }: { settings: () => void }) {
  const [entering, setEntering] = useState(false);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function launch() {
    if (timer.current !== undefined) return;
    setEntering(true);
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    timer.current = window.setTimeout(enterLobby, reduce ? 90 : 840);
  }

  return <main className={'entry-screen simulation-entry' + (entering ? ' entering' : '')}>
    <div className="entry-window" aria-hidden="true">
      <svg className="observatory-sky" viewBox="0 0 430 720" preserveAspectRatio="xMidYMid slice">
        <g fill="none" stroke="#4a6a76" strokeWidth=".55" opacity=".5">
          <path d="m-18 76 75-11 21-31 42 7 38-32m189 19 19 35 33 10 34 51M-13 399l44-14 21 16 29-8m250 204 21 28 34 3 13 23 39 11"/>
        </g>
        {Array.from({ length: 103 }, (_, i) => <circle key={i} cx={(i * 139 + i * i * 7) % 437} cy={(i * 101 + i * i * 3) % 723}
          r={i % 13 ? .65 : 1.2} fill={i % 3 ? '#b7c9cc' : '#edc18d'} opacity={.26 + (i % 6) * .085}/>)}
        <path d="m76 33 2-5 1 5 5 1-5 1-1 5-1-5-5-1zm289 29 1-3 1 3 3 1-3 1-1 3-1-3-3-1z" fill="#e4d3aa"/>
      </svg>
      <div className="observatory-globe">
        <ScenarioArt family="mixed" observatory/>
        <ObservatoryRim/>
      </div>
      <div className="entry-streaks">{Array.from({ length: 19 }, (_, i) =>
        <i key={i} style={{ '--ray': i } as CSSProperties}/>)}</div>
    </div>
    <button className="icon-btn entry-settings" onClick={settings} aria-label="설정"><Icon name="settings"/></button>
    <div className="entry-copy">
      <Seal/>
      <h1>라스트 시뮬레이션</h1>
      <button className="entry-launch" onClick={launch} disabled={entering} data-sfx="dive">
        <Icon name="play" size={16}/> 시뮬레이션 시작
      </button>
    </div>
  </main>;
}
