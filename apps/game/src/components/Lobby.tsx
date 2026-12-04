import { useLayoutEffect, useRef, useState } from 'react';
import { geoOrthographic, geoPath } from 'd3-geo';
import { CHAPTERS, LEVEL } from '@lr/defense';
import { FAMILY_NAME } from '@lr/content';
import { num, playerProgress } from '@lr/meta';
import type { Family } from '@lr/sim-core';
import { familyStages, frontierStage, stageCleared, stageUnlocked } from '../codex';
import { chapterOpen, chapterStars, frontierLevel, isOpen, selectedLevel, selectLevel } from '../defenseStore';
import { getMeta } from '../metaStore';
import { metaPort } from '../metaView';
import { S, openCategories, openStages, selectStage } from '../session';
import { vulnerabilityCollection } from '../vulnerabilityCollection';
import { Icon } from './Icons';
import { atlasLand } from './atlasLand';
import { ScenarioArt } from './ScenarioArt';
import { ModeGuideButton } from './ModeGuide';
import './lobby.css';

const families: Family[] = ['bio', 'ai', 'war'];
const scenarioCaptions = {
  bio: 'AI의 도움으로 만든 병원체가 퍼집니다.',
  ai: '인류가 의지하던 AI가 통제를 벗어납니다.',
  war: 'AI의 오경보가 두 진영을 핵 위기로 몰아갑니다.',
};
const defenseCaptions = {
  bio: '도시로 번지는 감염을 막으세요.',
  ai: '통제를 벗어난 AI로부터 도시를 지키세요.',
  war: '전쟁에 휘말린 도시의 방어선을 지키세요.',
  mixed: '감염과 AI 반란, 전쟁이 함께 닥쳐옵니다.',
};
const rankLand = geoPath(geoOrthographic().rotate([-60, -25]).translate([20, 20]).scale(12))(atlasLand) ?? '';

function RankInsignia({ level, max }: { level: number; max: number }) {
  return <svg className="rank-insignia" viewBox="0 0 40 40" aria-hidden="true">
    <circle className="rank-dial" cx="20" cy="20" r="17.5" />
    <circle className="rank-arc" cx="20" cy="20" r="17.5" pathLength={max}
      strokeDasharray={`${level} ${max - level}`} transform="rotate(-90 20 20)" />
    <circle className="rank-ocean" cx="20" cy="20" r="12" />
    <path className="rank-continents" d={rankLand} />
  </svg>;
}

export function LobbyHome({ equipment, still = false }: { equipment: (collection: boolean) => void; still?: boolean }) {
  const rank = playerProgress(getMeta());
  const collection = vulnerabilityCollection();
  const stages = families.flatMap(familyStages);
  const stars = CHAPTERS.map(ch => chapterStars(ch.n));
  const survivalFamily = CHAPTERS.find(ch => ch.n === selectedLevel().chapter)?.family ?? 'bio';
  const modes = [
    { mode: 'destroy', family: S.cfg.family ?? 'bio', title: '멸망 시뮬레이션', progress: '클리어', got: stages.filter(s => stageCleared(s.id)).length, max: stages.length },
    { mode: 'survive', family: survivalFamily, title: '살아남기', progress: '획득한 별', got: stars.reduce((n,s) => n + s.got, 0), max: stars.reduce((n,s) => n + s.max, 0) },
  ] as const;
  return <div className="lobby-hub">
    <section className="player-record" aria-label="플레이어 기록">
      <div className="rank-record">
        <RankInsignia level={rank.level} max={rank.maxLevel} />
        <div className="rank-lines"><div className="rank-numbers"><b>Lv. {rank.level}</b>
          <small>{rank.level === rank.maxLevel ? 'MAX' : <>{num(rank.xp)} / {num(rank.needed)} XP</>}</small></div>
          <progress aria-label="플레이어 경험치" max={rank.needed || 1} value={rank.needed ? rank.xp : 1} /></div>
      </div>
      <button className="record-stat" onClick={() => equipment(false)}><span><Icon name="bolt" size={14} /> 전력</span><b>{num(metaPort().loadout().power)}</b></button>
      <button className="record-stat" onClick={() => equipment(true)}><span><Icon name="graph" size={14} /> 취약점</span><b>{collection.collected}<small> / {collection.total}</small></b></button>
    </section>
    <div className="lobby-modes" aria-label="모드 선택">
      {modes.map(m => <button key={m.mode} className={'mode-poster ' + m.mode} onClick={() => openCategories(m.mode)}>
        <ScenarioArt family={m.family} guard={m.mode === 'survive'} still={still} />
        <span className="poster-copy"><b>{m.title}</b><span>{m.progress} <strong>{m.got} / {m.max}</strong></span></span>
        <span className="poster-go" aria-hidden="true"><Icon name="chevron" size={22} /></span>
      </button>)}
    </div>
  </div>;
}

export function LobbyCategories() {
  const survival = S.mode === 'survive';
  const cards = survival ? CHAPTERS.map(ch => {
    const stars = chapterStars(ch.n);
    const current = selectedLevel();
    const level = current.chapter === ch.n && isOpen(current.id) ? current : frontierLevel(ch.n) ?? LEVEL[ch.levels[0]];
    return { id: ch.id, family: ch.family, name: ch.name, n: ch.n, count: stars.got, max: stars.max, locked: !chapterOpen(ch.n),
      caption: defenseCaptions[ch.family], guide: { mode: 'survive' as const, level },
      choose: () => { selectLevel(level.id); openStages('survive'); } };
  }) : families.map(f => {
    const stages = familyStages(f);
    const stage = stages.find(s => s.id === S.cfg.stage && stageUnlocked(s.id)) ?? frontierStage(f) ?? stages[0];
    return { id: f, family: f, name: FAMILY_NAME[f], n: 0, count: stages.filter(s => stageCleared(s.id)).length, max: stages.length, locked: false,
      caption: scenarioCaptions[f], guide: { mode: 'destroy' as const, stage },
      choose: () => { if (S.cfg.stage !== stage.id) selectStage(stage.id); openStages('destroy'); } };
  });
  const track = useRef<HTMLDivElement>(null);
  const mouseDrag = useRef<{ x: number; left: number; index: number; moved: boolean } | null>(null);
  const afterDrag = useRef(false);
  const [index, setIndex] = useState(() => Math.max(0, cards.findIndex(c => survival ? c.n === selectedLevel().chapter : c.family === S.cfg.family)));
  const active = useRef(index);
  const scrollingTo = useRef<number | null>(null);
  function moveTo(i: number, smooth: boolean) {
    const el = track.current;
    const card = el?.children[i] as HTMLElement | undefined;
    if (!el || !card) return;
    const animate = smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    scrollingTo.current = animate ? i : null;
    active.current = i;
    setIndex(i);
    el.scrollTo({ left: card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2, behavior: animate ? 'smooth' : 'instant' });
  }
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    moveTo(active.current, false);
    const observer = new ResizeObserver(() => moveTo(active.current, false));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  function onScroll() {
    const el = track.current;
    if (!el) return;
    const mid = el.scrollLeft + el.clientWidth / 2;
    const i = Array.from(el.children).findIndex(child => {
      const card = child as HTMLElement;
      return mid < card.offsetLeft + card.offsetWidth + 7;
    });
    if (i < 0 || (scrollingTo.current !== null && i !== scrollingTo.current)) return;
    scrollingTo.current = null;
    active.current = i;
    setIndex(i);
  }
  return <section className="lobby-categories">
    <header className="category-heading">
      <h1>{survival ? '장 선택' : '시나리오 선택'}</h1>
      <ModeGuideButton target={cards[index].guide} />
    </header>
    <div className="category-track" ref={track} onScroll={onScroll} aria-label={survival ? '장 선택' : '시나리오 선택'}
      onWheel={() => { scrollingTo.current = null; }}
      onPointerDown={e => {
        scrollingTo.current = null;
        afterDrag.current = false;
        if (e.pointerType === 'mouse' && e.button === 0) {
          mouseDrag.current = { x: e.clientX, left: e.currentTarget.scrollLeft, index, moved: false };
        }
      }}
      onPointerMove={e => {
        const drag = mouseDrag.current;
        if (!drag || !(e.buttons & 1)) return;
        const dx = e.clientX - drag.x;
        if (!drag.moved && Math.abs(dx) < 7) return;
        if (!drag.moved) { e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.classList.add('dragging'); }
        drag.moved = true;
        e.currentTarget.scrollLeft = drag.left - dx;
      }}
      onPointerUp={e => {
        const drag = mouseDrag.current;
        mouseDrag.current = null;
        if (!drag?.moved) return;
        afterDrag.current = true;
        e.currentTarget.classList.remove('dragging');
        const dx = e.clientX - drag.x;
        const next = Math.abs(dx) > 55 ? drag.index + (dx < 0 ? 1 : -1) : drag.index;
        moveTo(Math.max(0, Math.min(cards.length - 1, next)), true);
      }}
      onPointerCancel={e => { mouseDrag.current = null; e.currentTarget.classList.remove('dragging'); }}
      onClickCapture={e => { if (afterDrag.current && e.detail) { e.preventDefault(); e.stopPropagation(); } afterDrag.current = false; }}
      onKeyDown={e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const next = Math.max(0, Math.min(cards.length - 1, index + (e.key === 'ArrowRight' ? 1 : -1)));
        (track.current?.children[next] as HTMLElement)?.focus({ preventScroll: true }); moveTo(next, true);
      }}>
      {cards.map((card,i) => <button key={card.id} className={'category-card f-' + card.family}
        onClick={card.choose} onFocus={e => { if (e.currentTarget.matches(':focus-visible')) moveTo(i, false); }}>
        <ScenarioArt family={card.family} guard={survival} />
        <span className="category-foot"><span className="category-info">
          {survival && <small>{card.n}장</small>}<strong>{card.name}</strong>
          <span className="category-caption">{card.caption}</span>
        </span><span className="category-actions">
          <span className="category-progress">{card.locked ? <><Icon name="lock" size={14} /> 잠김</> :
            <><Icon name={survival ? 'star' : 'flag'} size={14} /> {card.count} / {card.max}</>}</span>
          <span className="category-enter">{survival ? '레벨 선택' : '스테이지 선택'} <Icon name="chevron" size={16} /></span>
        </span></span>
      </button>)}
    </div>
    <nav className="category-nav" aria-label={survival ? '장 고르기' : '시나리오 고르기'}>
      <button className="prev" aria-label={survival ? '이전 장' : '이전 시나리오'} disabled={!index} onClick={() => moveTo(index - 1, true)}><Icon name="chevron" size={18}/></button>
      {cards.map((c,i) => <button key={c.id} className={'category-dot f-' + c.family} aria-label={c.name} aria-current={i === index ? 'true' : undefined} onClick={() => moveTo(i,true)}><i /></button>)}
      <button aria-label={survival ? '다음 장' : '다음 시나리오'} disabled={index === cards.length - 1} onClick={() => moveTo(index + 1,true)}><Icon name="chevron" size={18}/></button>
    </nav>
  </section>;
}
