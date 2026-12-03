import { useContext, useEffect, useRef, useState } from 'react';
import type { TouchEvent } from 'react';
import { PREP_RESEARCH, premiumOf, num } from '@lr/meta';
import { OpenShop } from '../shopNavigation';
import { getMeta } from '../metaStore';
import { shopEnabled } from '../pay';
import { Glyph } from '../components/Glyphs';
import { BAND_FLOOR, BAND_GATE, BAND_LABEL, BANDS, OUTCOME_RANK } from '@lr/sim-core';
import { STAGE_CARDS } from '@lr/defense';
import type { Family, StageDef } from '@lr/sim-core';
import { content, FAMILY_BLURB, FAMILY_NAME, goalText, PREP_ORDER, regionNameOf } from '@lr/content';
import { bandRank, familyStages, frontierStage, prepUnlocked, stageCleared, stageRecord, stageUnlocked } from '../codex';
import { LobbyCategories, LobbyHome } from '../components/Lobby';
import { Entry } from '../components/Entry';
import { handleBack } from '../backButton';
import { SettingsSheet } from '../components/Hud';
import { Icon } from '../components/Icons';

import { Purse } from '../components/Loot';
import { ModeGuideButton } from '../components/ModeGuide';
import { ScenarioArt } from '../components/ScenarioArt';
import { StageChain } from '../components/StageChain';
import type { ChainNode } from '../components/StageChain';
import { metaPort } from '../metaView';
import { S, enterLobby, selectStage, setConfig, setTab, startRun } from '../session';

import { Armory } from './Armory';
import { Market } from './Shop';
import { SurviveTab } from './SurviveTab';

/** 별 다섯 칸: 같은 준비도에서의 상대 난이도 */
function Stars({ n }: { n: number }) {
  return (
    <span className="stars" aria-label={`스테이지 난이도 별 ${n}개 (5개 중)`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} className={i <= n ? 'on' : ''} />
      ))}
    </span>
  );
}

/** 이 준비도에서의 최고 기록과 다음 등급까지 */
function recordLine(stage: string): string | null {
  const rec = stageRecord(stage, S.cfg.prep);
  if (!rec) return null;
  const i = bandRank(rec.band);
  const head = `최고 ${rec.score.toLocaleString('ko-KR')}점 · ${BAND_LABEL[rec.band]}등급`;
  if (i >= BANDS.length - 1) return `${head} · 가장 높은 등급`;
  const next = BANDS[i + 1];
  const gate = BAND_GATE[next];
  if (gate && OUTCOME_RANK[rec.outcome] < OUTCOME_RANK[gate]) return `${head} · ${BAND_LABEL[next]}등급 조건: ${goalText(gate)}`;
  return `${head} · ${BAND_LABEL[next]}등급까지 ${Math.max(0, BAND_FLOOR[next] - rec.score).toLocaleString('ko-KR')}점`;
}

export function Setup() {
  const [settings, setSettings] = useState(false);
  const [showCollection, setShowCollection] = useState(false);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const main = useRef<HTMLElement>(null);
  const tab = S.tab;
  const meta = metaPort();
  const page = S.lobbyPage;
  const openShop = useContext(OpenShop);
  const balance = premiumOf(getMeta());
  const hub = page === 'home' || page === 'utility';
  const section = page === 'home' ? 'home' : tab;
  const destinations = [
    { id: 'armory', name: '장착', icon: 'upgrade' },
    { id: 'home', name: '홈', icon: 'home' },
    { id: 'supply', name: '보급·상점', icon: 'crate' },
  ] as const;
  function switchHub(dest: 'home' | 'supply' | 'armory', collection = false) {
    if (dest === section || document.querySelector('[role="dialog"], .scrim, .sup:not([data-phase="idle"])')) return;
    setShowCollection(collection);
    // Switching between primary destinations always leaves one back step to home.
    enterLobby();
    if (dest !== 'home') setTab(dest);
  }
  function beginSwipe(e: TouchEvent) {
    swipe.current = null;
    if (!hub || e.touches.length !== 1 || !(e.target instanceof Element) ||
      e.target.closest('input, select, textarea, [role="dialog"], .scrim, .hub-nav, [role="tablist"]')) return;
    const t = e.touches[0];
    swipe.current = { x: t.clientX, y: t.clientY, id: t.identifier };
  }
  function endSwipe(e: TouchEvent) {
    const start = swipe.current;
    swipe.current = null;
    const t = e.changedTouches[0];
    if (!start || !t || t.identifier !== start.id || e.touches.length) return;
    const dx = t.clientX - start.x;
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(t.clientY - start.y) * 1.65) return;
    const dest = destinations[destinations.findIndex(d => d.id === section) + (dx < 0 ? 1 : -1)];
    if (dest) {
      // Cancel only the synthesized click from this swipe. The next tap belongs to the new page.
      if (e.cancelable) e.preventDefault();
      switchHub(dest.id);
    }
  }
  useEffect(() => {
    const pane = main.current;
    if (!hub || !pane) return;
    // Claim horizontal motion before Chrome starts scrolling. Vertical gestures stay native.
    const move = (e: globalThis.TouchEvent) => {
      const t = e.touches[0], start = swipe.current;
      if (!start || !t || t.identifier !== start.id || e.touches.length !== 1) return;
      const x = Math.abs(t.clientX - start.x), y = Math.abs(t.clientY - start.y);
      if (y > 10 && y > x) { swipe.current = null; return; }
      if (x > 10 && x > y * 1.65 && e.cancelable) e.preventDefault();
    };
    pane.addEventListener('touchmove', move, { passive: false });
    return () => pane.removeEventListener('touchmove', move);
  }, [hub, page, tab]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[role="dialog"], .scrim')) return;
      if (S.lobbyPage !== 'home' && S.lobbyPage !== 'entry') {
        event.preventDefault();
        handleBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (page === 'entry') return <>
    <Entry settings={() => setSettings(true)} />
    {settings && <SettingsSheet onClose={() => setSettings(false)} />}
  </>;

  return (
    <div className={`home lobby-shell tab-${tab} page-${page}${hub ? ' with-hub-nav' : ''}`}
      onTouchStart={beginSwipe} onTouchEnd={endSwipe} onTouchCancel={() => { swipe.current = null; }}>
      <header className="home-top">
        {page === 'home' ? <div className="lobby-brand"><Icon name="globe" size={19} /><b>라스트 시뮬레이션</b></div> :
          <button className="lobby-back" onClick={handleBack} aria-label="뒤로 가기" data-sfx="back"><Icon name="chevron" size={18} /><span>뒤로</span></button>}
        {page !== 'home' && <div className="home-purses">
          {meta.purses(tab).map((p) => (
            <Purse key={p.id} id={p.id} glyph={p.icon} name={p.name} amount={p.amount} hint={p.desc} />
          ))}
        </div>}
        {page !== 'home' && shopEnabled && <button className={`purse premium-chip${balance.test ? ' test' : ''}`} aria-label="상점 열기" onClick={() => openShop()}>
          <Glyph name="token" size={17} /><b>{num(balance.total)}</b><small>기금</small><strong aria-hidden="true">+</strong>
          {getMeta().shop.fresh.length > 0 && <i aria-label="새 패키지" />}
        </button>}
        {page === 'stages' && tab === 'destroy' && <ModeGuideButton mode="destroy" family={S.cfg.family ?? 'bio'} />}
        {page === 'stages' && tab === 'survive' && <ModeGuideButton mode="survive" />}
        <button className="icon-btn" onClick={() => setSettings(true)} aria-label="설정" title="설정" data-sfx="open">
          <Icon name="settings" />
        </button>
      </header>

      <main className="home-main" key={page + '-' + tab} ref={main}>
        {page === 'home' ? <LobbyHome equipment={c => switchHub('armory', c)} /> : page === 'categories' ? <LobbyCategories /> :
          tab === 'destroy' ? <DestroyTab /> : tab === 'survive' ? <SurviveTab /> : tab === 'supply' ? <Market /> : <Armory showCollection={showCollection} />}
      </main>
      {hub && <nav className="hub-nav" aria-label="홈 메뉴">{destinations.map(dest => <button key={dest.id}
        aria-current={dest.id === section ? 'page' : undefined} onClick={() => switchHub(dest.id)}>
        <Icon name={dest.icon} size={23} /><strong>{dest.name}</strong>
      </button>)}</nav>}
      {settings && <SettingsSheet onClose={() => setSettings(false)} />}

    </div>
  );
}

/* ───────── 멸망 설계: 고른 시나리오의 스테이지 ───────── */

function DestroyTab() {
  const cfg = S.cfg;
  const family: Family = cfg.family ?? 'bio';
  const list = familyStages(family);
  const stage: StageDef | undefined = list.find((s) => s.id === cfg.stage) ?? list[0];
  const nodes: ChainNode[] = list.map((s) => {
    const rec = stageRecord(s.id, cfg.prep);
    return {
      id: s.id,
      n: s.order,
      title: s.title,
      locked: !stageUnlocked(s.id),
      cleared: stageCleared(s.id),
      badge: rec ? BAND_LABEL[rec.band] : undefined,
      badgeClass: rec ? `b-${rec.band}` : undefined,
    };
  });

  // 휴대폰 세로에서는 카드·체인·설명이 함께 스크롤되고, 시작 단추는 아래에 붙어 있다.
  // 넓은 화면·가로 화면에서는 왼쪽에 카드, 오른쪽에 체인·설명·시작 단추 (dtab-body 는 display: contents)
  return (
    <div className={`dtab f-${family}`}>
      <div className="dtab-body">
        <section className="stage-cover"><ScenarioArt family={family} still /><h2>{FAMILY_NAME[family]}</h2><p>{FAMILY_BLURB[family]}</p></section>
        <div className="dtab-side">
          <StageChain
            nodes={nodes}
            selected={stage?.id ?? null}
            frontier={frontierStage(family)?.id ?? null}
            onPick={selectStage}
            label={`${FAMILY_NAME[family]} 스테이지`}
          />
          {stage && <StageInfo key={stage.id} stage={stage} />}
        </div>
      </div>
      {stage && <StartDock stage={stage} />}
    </div>
  );
}

/** 고른 스테이지: 이름 · 출발지 · 목표 · 공략 한 줄 · 난이도 */
function StageInfo({ stage }: { stage: StageDef }) {
  const [more, setMore] = useState(false);
  const cfg = S.cfg;
  const prep = content.preps[cfg.prep];
  return (
    <section className={`sbar f-${stage.family}`} aria-live="polite">
      <header className="sbar-head">
        <span className="sbar-no" aria-hidden="true">
          {stage.order}
        </span>
        <div className="sbar-t">
          <h3>{stage.title}</h3>
          <small>
            {regionNameOf(content, stage.region)} 출발 · 목표 {goalText(stage.goal)}
          </small>
        </div>
        <Stars n={stage.stars} />
      </header>
      <p className="sbar-concept">
        {stage.concept}
        {stage.detail && (
          <button className="sbar-more" aria-expanded={more} onClick={() => setMore(!more)}>
            {more ? '접기' : '공략 보기'}
          </button>
        )}
      </p>
      {more && stage.detail && (
        <div className="sbar-detail">
          {stage.traits.length > 0 && (
            <ul className="sbar-traits" aria-label="이 스테이지의 특징">
              {stage.traits.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
          <p>{stage.detail}</p>
        </div>
      )}
      <div className="seg prep-seg" role="group" aria-label="난이도 (세계 준비도)">
        {PREP_ORDER.map((id, k) => (
          <button key={id} className={id === cfg.prep ? 'on' : ''} aria-pressed={id === cfg.prep}
            disabled={!prepUnlocked(stage.id, id)} onClick={() => setConfig({ prep: id })}>
            <span className="pips">
              {[0, 1, 2, 3].map((j) => (
                <i key={j} className={j <= k ? 'on' : ''} />
              ))}
            </span>
            <span>{!prepUnlocked(stage.id, id) && <Icon name="lock" size={10} />} {content.preps[id].name}</span>
          </button>
        ))}
      </div>
      <p className="sbar-note">
        {prep.blurb} <span className="dim">되감기 {prep.tokens}회</span>
      </p>
      <p className="sbar-note"><Icon name="shield" size={15} /> 클리어 보상 · {STAGE_CARDS[stage.id].title} {PREP_RESEARCH[cfg.prep].knowledgeLevel}등급</p>
      <details className="prep-rewards">
        <summary>난이도 해금과 연구 보상</summary>
        <p>이 스테이지에서 처음 이기면 카드 한 장을 얻어요. 다음 난이도에서 이기면 같은 카드의 살아남기 효과가 강해져요.</p>
        <table>
          <thead><tr><th scope="col">난이도</th><th scope="col">판 노트</th><th scope="col">첫 승리</th><th scope="col">카드 등급</th></tr></thead>
          <tbody>{PREP_ORDER.map((id) => {
            const reward = PREP_RESEARCH[id];
            return <tr key={id} className={id === cfg.prep ? 'selected' : ''}>
              <th scope="row">{content.preps[id].name}</th><td>×{reward.notesMultiplier}</td><td>+{reward.firstClearNotes} 노트</td><td>{reward.knowledgeLevel}</td>
            </tr>;
          })}</tbody>
        </table>
      </details>
    </section>
  );
}

/** 시작 단추와 이 스테이지의 기록 (늘 화면 아래에 보인다) */
function StartDock({ stage }: { stage: StageDef }) {
  const open = stageUnlocked(stage.id) && prepUnlocked(stage.id, S.cfg.prep);
  // 화면에 보이는 스테이지로 연다 (설정에 스테이지가 비어 있으면 첫 스테이지가 골라진 것처럼 보이므로)
  const start = (): void => {
    if (S.cfg.stage !== stage.id) selectStage(stage.id);
    startRun();
  };
  return (
    <div className={`dtab-dock f-${stage.family}`}>
      <p className="dock-rec">{open ? recordLine(stage.id) ?? <span className="dock-first">
        <b><span>{stage.order}.</span> <span>{stage.title}</span></b>
        <small><span>목표</span> · <span>{goalText(stage.goal)}</span></small>
      </span> : '앞 스테이지를 깨면 열립니다.'}</p>
      {S.error && <span className="error">{S.error}</span>}
      <button className="btn primary big start" onClick={start} disabled={!open} data-sfx="confirm">
        {open ? (
          <>
            <Icon name="play" size={18} /> 시작
          </>
        ) : (
          <>
            <Icon name="lock" size={16} /> 잠김
          </>
        )}
      </button>
    </div>
  );
}
