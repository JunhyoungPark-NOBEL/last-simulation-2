import { useLayoutEffect, useRef } from 'react';
import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import type { HubPage } from '../session';
import { shopEnabled } from '../pay';
import { Icon } from './Icons';
import type { IconName } from './Icons';
import './hubPager.css';

const places: { id: HubPage; label: string; icon: IconName }[] = [
  { id: 'armory', label: '장착', icon: 'upgrade' },
  { id: 'home', label: '홈', icon: 'home' },
  { id: 'supply', label: '보급', icon: 'crate' },
  ...(shopEnabled ? [{ id: 'shop', label: '상점', icon: 'shop' } as const] : []),
];

function occupied() {
  return !!document.querySelector('.scrim, [role="dialog"], .hub-pane:not([inert]) .sup:not([data-phase="idle"])');
}
function nestedControl(target: EventTarget | null) {
  return target instanceof Element && !!target.closest('input,select,textarea,[role="slider"],[role="tablist"],.scrim,.home-purses');
}
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export function HubPager({ active, navigate, children }: {
  active: HubPage; navigate: (page: HubPage) => void; children: (page: HubPage) => ReactNode;
}) {
  const index = places.findIndex(p => p.id === active);
  const view = useRef<HTMLDivElement>(null), rail = useRef<HTMLDivElement>(null);
  const latest = useRef({ index, navigate });
  latest.current = { index, navigate };
  const drag = useRef<{ id: number; x: number; y: number; left: number; time: number; horizontal: boolean } | null>(null);
  const skipClick = useRef(false);
  const wheelTimer = useRef(0);
  function align(i: number, animate = true) {
    const el = view.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: animate && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
  }
  function settle(i: number) {
    const dest = clamp(i, 0, places.length - 1);
    if (dest === latest.current.index) align(dest);
    else latest.current.navigate(places[dest].id);
  }
  useLayoutEffect(() => {
    const el = view.current!;
    let width = el.clientWidth;
    align(latest.current.index, false);
    const observer = new ResizeObserver(() => {
      if (el.clientWidth === width) return;
      width = el.clientWidth; drag.current = null; align(latest.current.index, false);
    });
    observer.observe(el);
    // Cancel only horizontal dragging. This prevents a touch from coasting into the
    // next page and swallowing its first tap. Vertical catalog scrolling stays native.
    const touchMove = (e: TouchEvent) => {
      if (drag.current?.horizontal && e.cancelable) e.preventDefault();
    };
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey || drag.current || occupied() || nestedControl(e.target)) return;
      const delta = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      if (!delta || (!e.shiftKey && Math.abs(delta) < Math.abs(e.deltaY))) return;
      e.preventDefault();
      const i = latest.current.index;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientWidth : 1;
      el.scrollLeft = clamp(el.scrollLeft + delta * unit, (i - 1) * el.clientWidth, (i + 1) * el.clientWidth);
      window.clearTimeout(wheelTimer.current);
      wheelTimer.current = window.setTimeout(() => {
        const d = el.scrollLeft - latest.current.index * el.clientWidth;
        if (!drag.current) settle(latest.current.index + (Math.abs(d) > el.clientWidth * .18 ? Math.sign(d) : 0));
      }, 130);
    };
    el.addEventListener('touchmove', touchMove, { passive: false });
    el.addEventListener('wheel', wheel, { passive: false });
    return () => {
      observer.disconnect(); window.clearTimeout(wheelTimer.current);
      el.removeEventListener('touchmove', touchMove); el.removeEventListener('wheel', wheel);
    };
  }, []);
  useLayoutEffect(() => { window.clearTimeout(wheelTimer.current); drag.current = null; align(index); }, [index]);

  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary) { if (drag.current?.horizontal) align(index); drag.current = null; return; }
    skipClick.current = false;
    if (e.button !== 0 || occupied() || nestedControl(e.target)) return;
    window.clearTimeout(wheelTimer.current);
    const el = e.currentTarget, left = el.scrollLeft;
    if (Math.abs(left - index * el.clientWidth) > 1) el.scrollTo({left, behavior:'instant'});
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, left, time: e.timeStamp, horizontal: false };
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current, el = e.currentTarget;
    if (!d || d.id !== e.pointerId || (e.pointerType === 'mouse' && !e.buttons)) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.horizontal) {
      if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) { drag.current = null; align(index); return; }
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
      d.horizontal = true;
      el.setPointerCapture(e.pointerId);
    }
    e.preventDefault();
    el.scrollLeft = clamp(d.left - dx, (index - 1) * el.clientWidth, (index + 1) * el.clientWidth);
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (!d.horizontal) { align(index); return; }
    skipClick.current = true;
    const dx = e.clientX - d.x, elapsed = Math.max(1, e.timeStamp - d.time);
    const w = e.currentTarget.clientWidth;
    const travel = e.currentTarget.scrollLeft - index * w;
    const flick = Math.abs(dx) >= 24 && Math.abs(dx) / elapsed > .42 && Math.sign(travel) === -Math.sign(dx);
    settle(index + (Math.abs(travel) >= Math.min(110, w * .22) || flick ? Math.sign(travel) : 0));
  }
  return <>
    <div className="hub-viewport" ref={view} onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onPointerCancel={() => { if (drag.current) align(index); drag.current = null; }}
      onClickCapture={e => { if (skipClick.current && e.detail) { e.preventDefault(); e.stopPropagation(); } skipClick.current = false; }}
      onScroll={e => { const el = e.currentTarget; if (el.clientWidth) rail.current?.style.setProperty('--hub-offset', String(el.scrollLeft / el.clientWidth)); }}>
      {places.map(p => <section key={p.id} data-hub-page={p.id} aria-label={p.label} aria-hidden={active !== p.id}
        ref={el => { if (el) el.inert = active !== p.id; }}
        className={'hub-pane ' + (p.id === 'home' ? 'page-home' : 'page-utility tab-' + p.id)}>
        {children(p.id)}
      </section>)}
    </div>
    <nav className="hub-nav" aria-label="홈 메뉴"><div className="hub-nav-rail" ref={rail}
      style={{ '--hub-count': places.length } as CSSProperties}>
      <span className="hub-marker" aria-hidden="true" />
      {places.map((p,i) => <button key={p.id} aria-current={active === p.id ? 'page' : undefined}
        onClick={() => { if (!occupied()) settle(i); }}><Icon name={p.icon} size={22}/><strong>{p.label}</strong></button>)}
    </div></nav>
  </>;
}
