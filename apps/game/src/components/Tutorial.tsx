import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { STEPS, Tut, currentStep, endTutorial, nextStep } from '../tutorial';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const PAD = 6;
/** 말풍선과 가리키는 자리 사이 */
const GAP = 14;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** 화면에 보이는 요소의 자리 (없거나 크기가 없으면 null) */
function boxOf(el: Element | null): Box | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
}

const boxKey = (b: Box | null): string => (b ? `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.w)},${Math.round(b.h)}` : 'none');

const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * 튜토리얼 말풍선. 가리키는 요소 둘레만 밝게 남기고 나머지를 어둡게 덮는다.
 * 행동 단계에서는 밝은 자리만 누를 수 있고, 설명 단계에서는 '다음'만 누를 수 있다.
 */
export function Tutorial() {
  const st = Tut.shown ? currentStep() : null;
  const id = st ? st.id : '';
  const target = st && st.target ? st.target : '';
  const scroll = !!(st && st.scroll);
  const clear = st && st.clear ? st.clear : '';
  const [box, setBox] = useState<Box | null>(null);
  // 말풍선이 덮지 말아야 할 자리와 말풍선의 높이 (그 자리 위로 비켜 설 틈이 있는지 본다)
  const [keep, setKeep] = useState<Box | null>(null);
  const [cardH, setCardH] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });

  // 가리키는 요소의 자리를 따라간다 (서랍이 미끄러져 들어오는 동안에도 맞도록 매 프레임 확인)
  useEffect(() => {
    if (!id) return undefined;
    let raf = 0;
    let prev = '';
    let scrolled = false;
    const follow = (): void => {
      const el = target ? document.querySelector(target) : null;
      if (el && scroll && !scrolled) {
        scrolled = true;
        el.scrollIntoView({ block: 'center', inline: 'center' });
      }
      const next = boxOf(el);
      const k = clear ? boxOf(document.querySelector(clear)) : null;
      const h = cardRef.current ? cardRef.current.offsetHeight : 0;
      const key = `${boxKey(next)}|${boxKey(k)}|${h}|${window.innerWidth}x${window.innerHeight}`;
      if (key !== prev) {
        prev = key;
        setBox(next);
        setKeep(k);
        setCardH(h);
        setVp({ w: window.innerWidth, h: window.innerHeight });
      }
      raf = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(raf);
  }, [id, target, scroll, clear]);

  if (!st) return null;
  const action = !!st.done;
  const total = STEPS.length - 1;
  const n = Math.min(total, STEPS.indexOf(st) + 1);
  const hole = box && target ? { x: Math.max(0, box.x - PAD), y: Math.max(0, box.y - PAD), w: box.w + PAD * 2, h: box.h + PAD * 2 } : null;

  const W = Math.min(340, vp.w - 24);
  let cardStyle: CSSProperties = { width: W };
  let arrow: { side: 'up' | 'down' | 'right'; style: CSSProperties } | null = null;
  if (hole) {
    const cx = hole.x + hole.w / 2;
    const left = clamp(cx - W / 2, 12, vp.w - W - 12);
    const below = hole.y + hole.h / 2 < vp.h / 2;
    const top = below ? hole.y + hole.h + GAP : hole.y - GAP - cardH;
    cardStyle = below ? { width: W, left, top } : { width: W, left, bottom: vp.h - hole.y + GAP };
    arrow = { side: below ? 'up' : 'down', style: { left: clamp(cx - left, 24, W - 24) } };
    // 덮지 말아야 할 자리에 걸리면 비켜 선다: 아래 판(휴대폰 세로의 설명 창)이면 그 위로,
    // 오른쪽 기둥(넓은 화면 · 휴대폰 가로의 설명 창)이면 그 왼쪽에 가리키는 자리와 높이를 맞춰 선다
    const sideW = keep ? Math.min(W, keep.x - GAP - 12) : 0;
    if (keep && overlaps({ x: left, y: top, w: W, h: cardH }, keep)) {
      if (keep.x <= 1 && keep.x + keep.w >= vp.w - 1 && keep.y - GAP - cardH >= 8) {
        cardStyle = { width: W, left, bottom: vp.h - keep.y + GAP };
        arrow = { side: 'down', style: { left: clamp(cx - left, 24, W - 24) } };
      } else if (sideW >= 240) {
        const x = keep.x - GAP - sideW;
        cardStyle = below ? { width: sideW, left: x, top: hole.y } : { width: sideW, left: x, bottom: vp.h - hole.y - hole.h };
        arrow = { side: 'right', style: below ? { top: hole.h / 2 } : { bottom: hole.h / 2 } };
      }
    }
  }

  return (
    <div className="tut" role="dialog" aria-label={`튜토리얼 ${n}/${total}: ${st.title}`}>
      {/* 누를 수 없는 자리를 막는다 */}
      {hole && action && (
        <>
          <div className="tut-block" style={{ left: 0, top: 0, right: 0, height: hole.y }} />
          <div className="tut-block" style={{ left: 0, top: hole.y + hole.h, right: 0, bottom: 0 }} />
          <div className="tut-block" style={{ left: 0, top: hole.y, width: hole.x, height: hole.h }} />
          <div className="tut-block" style={{ left: hole.x + hole.w, top: hole.y, right: 0, height: hole.h }} />
        </>
      )}
      {hole && !action && <div className="tut-block" style={{ inset: 0 }} />}
      {!hole && !action && <div className="tut-dim" />}
      {hole && <div className={`tut-ring${action ? ' act' : ''}`} style={{ left: hole.x, top: hole.y, width: hole.w, height: hole.h }} />}

      <div ref={cardRef} className={`tut-card${hole ? '' : ' center'}`} style={cardStyle}>
        {arrow && <i className={`tut-arrow ${arrow.side}`} style={arrow.style} />}
        <div className="tut-top">
          <span className="tut-step">
            {n} / {total}
          </span>
          <button className="tut-skip" onClick={endTutorial}>
            건너뛰기
          </button>
        </div>
        <h3>{st.title}</h3>
        <p>{st.body}</p>
        {action ? (
          <div className="tut-do">직접 눌러 보세요</div>
        ) : (
          <div className="tut-actions">
            <button key={st.id} className="btn primary small" onClick={nextStep} autoFocus>
              {st.button ?? '다음'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
