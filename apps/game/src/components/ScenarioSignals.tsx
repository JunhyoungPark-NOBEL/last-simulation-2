import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { Content, World } from '@lr/sim-core';
import { famView } from '../family';
import { scenarioSignals } from '../scenarioSignals';
import { Icon } from './Icons';
import { useDialogKeys } from './ShopDialog';
import './scenarioSignals.css';

function SignalHelp({ world, content, close }: { world: World; content: Content; close: () => void }) {
  const ref = useDialogKeys<HTMLElement>(close);
  const extras = famView(world.cfg.family).chips(world, content);
  return createPortal(<div className="scrim signals-scrim" onClick={close}>
    <section className="sheet sheet-center signals-help" role="dialog" aria-modal="true" aria-label="지표 읽기" ref={ref}
      tabIndex={-1} onClick={e => e.stopPropagation()}>
      <header className="sheet-head"><h2>지표 읽기</h2><button className="icon-btn" aria-label="닫기" data-back="close" onClick={close}><Icon name="close" /></button></header>
      <div className="sheet-body">
        {scenarioSignals(world, content).map(s => <div key={s.label}><h3>{s.label} <b>{s.value}</b></h3><p>{s.help}</p></div>)}
        {extras.map(ch => <details key={ch.key}><summary>{ch.label} · {ch.value}</summary><p>{ch.title}</p></details>)}
      </div>
    </section>
  </div>, document.body);
}

export function ScenarioSignals({ world, content, design = false }: { world: World; content: Content; design?: boolean }) {
  const [open, setOpen] = useState(false);
  const signals = scenarioSignals(world, content);
  return <>
    <button type="button" className={`scenario-signals${design ? ' in-design' : ''}`} data-guide={design ? 'design-signals' : 'signals'}
      aria-haspopup="dialog" aria-label={signals.map(s => s.label + ' ' + s.value).join(' · ') + ' · 지표 읽기'} onClick={() => setOpen(true)}>
      {signals.map(s => <span className="scenario-signal" data-signal={s.id} key={s.label}><small>{s.label}</small><b>{s.value}</b>
        {s.percent !== undefined && <i aria-hidden="true"><i style={{ width: s.percent + '%' }} /></i>}
      </span>)}
    </button>
    {open && <SignalHelp world={world} content={content} close={() => setOpen(false)} />}
  </>;
}
