import { useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent, ReactNode } from 'react';
import { sfx } from '../audio';
import { Icon } from './Icons';

/**
 * 좌우로 넘기는 카드 한 벌 (멸망 설계의 시나리오, 살아남기의 장).
 * 손가락으로 밀거나 화살표·점을 눌러 넘긴다. 세로로 미는 것은 스크롤에 양보한다.
 * 보이는 카드는 하나뿐이고, 카드가 바뀌면 넘긴 방향에서 미끄러져 들어온다.
 */
export interface DeckItem {
  key: string;
  /** 카드와 점에 붙는 클래스 (갈래 색 f-bio 등) */
  cls: string;
  /** 점·카드의 이름 (읽어 주기) */
  label: string;
}

export function Deck({
  items,
  index,
  dir,
  onGo,
  label,
  noun,
  children,
}: {
  items: DeckItem[];
  index: number;
  /** 마지막으로 넘긴 방향 (들어오는 쪽) */
  dir: 1 | -1;
  onGo: (k: number, dir: 1 | -1) => void;
  label: string;
  /** '시나리오' · '장' — 화살표 이름에 쓴다 */
  noun: string;
  children: ReactNode;
}) {
  const i = index;
  const n = items.length;
  const [dx, setDx] = useState(0);
  const drag = useRef<{ x: number; y: number; t: number; lock: '' | 'x' | 'y' } | null>(null);

  const go = (k: number): void => {
    setDx(0);
    if (k < 0 || k >= n || k === i) return;
    sfx('flip', { pitch: 0.78 });
    onGo(k, k > i ? 1 : -1);
  };

  const down = (e: RPointerEvent<HTMLDivElement>): void => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, t: performance.now(), lock: '' };
  };
  const move = (e: RPointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    if (!d) return;
    const mx = e.clientX - d.x;
    const my = e.clientY - d.y;
    if (!d.lock) {
      if (Math.abs(mx) > 8 && Math.abs(mx) > Math.abs(my)) {
        d.lock = 'x';
        e.currentTarget.setPointerCapture(e.pointerId);
      } else if (Math.abs(my) > 8) d.lock = 'y';
    }
    if (d.lock !== 'x') return;
    // 끝에서는 고무줄처럼 덜 끌린다
    const edge = (i === 0 && mx > 0) || (i === n - 1 && mx < 0);
    setDx(edge ? mx * 0.22 : mx);
  };
  const up = (e: RPointerEvent<HTMLDivElement>): void => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.lock !== 'x') return;
    const mx = e.clientX - d.x;
    const fast = Math.abs(mx) / Math.max(1, performance.now() - d.t) > 0.45;
    if (Math.abs(mx) > 56 || (fast && Math.abs(mx) > 22)) go(mx < 0 ? i + 1 : i - 1);
    else setDx(0);
  };
  const cancel = (): void => {
    drag.current = null;
    setDx(0);
  };

  const cur = items[i];
  return (
    <section className="scn" aria-roledescription="carousel" aria-label={label}>
      <div
        className={`scn-track${dx ? ' dragging' : ''}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        style={dx ? { transform: `translateX(${dx}px)` } : undefined}
      >
        <div key={cur.key} className={`scn-card ${cur.cls} in-${dir > 0 ? 'r' : 'l'}`} aria-roledescription="slide" aria-label={`${i + 1}/${n} ${cur.label}`}>
          {children}
        </div>
      </div>
      <button className="scn-arrow prev" onClick={() => go(i - 1)} disabled={i === 0} aria-label={`이전 ${noun}`} data-sfx="none">
        <span className="flip-x">
          <Icon name="chevron" size={22} />
        </span>
      </button>
      <button className="scn-arrow next" onClick={() => go(i + 1)} disabled={i === n - 1} aria-label={`다음 ${noun}`} data-sfx="none">
        <Icon name="chevron" size={22} />
      </button>
      <div className="scn-dots" role="tablist" aria-label={`${noun} 고르기`}>
        {items.map((it, k) => (
          <button key={it.key} role="tab" aria-selected={k === i} className={`${it.cls}${k === i ? ' on' : ''}`} onClick={() => go(k)} aria-label={it.label} data-sfx="none">
            <i />
          </button>
        ))}
      </div>
    </section>
  );
}
