import { useContext, useEffect, useRef, useState } from 'react';
import { premiumOf, num } from '@lr/meta';
import { OpenShop } from '../shopNavigation';
import { getMeta } from '../metaStore';
import { getLocale } from '../i18n/locale';
import { shopEnabled, testPurchasesEnabled } from '../pay/mode';
import { Glyph } from '../components/Glyphs';
import { BAND_FLOOR, BAND_GATE, BAND_LABEL, BANDS, OUTCOME_RANK } from '@lr/sim-core';
import type { Family, StageDef } from '@lr/sim-core';
import { content, FAMILY_NAME, goalText, PREP_ORDER, regionNameOf } from '@lr/content';
import { bandRank, familyStages, frontierStage, prepUnlocked, stageCleared, stageRecord, stageUnlocked } from '../codex';
import { LobbyCategories, LobbyHome } from '../components/Lobby';
import { Entry } from '../components/Entry';
import { HubPager } from '../components/HubPager';
import { handleBack } from '../backButton';
import { SettingsSheet } from '../components/Hud';
import { Icon } from '../components/Icons';

import { Purse } from '../components/Loot';
import { StageCover } from '../components/ScenarioArt';
import { StageChain } from '../components/StageChain';
import { StageRewards } from '../components/StageRewards';
import type { ChainNode } from '../components/StageChain';
import { metaPort } from '../metaView';
import { S, openHub, selectStage, setConfig, startRun } from '../session';
import type { LobbyPage, Tab } from '../session';

import { Armory } from './Armory';
import { Market } from './Shop';
import { SupplyPage } from './Supply';
import { SurviveTab } from './SurviveTab';

const shortSpanishPrep = { complacent: 'Sin preparar', current: 'Actual', awakened: 'En alerta', fortress: 'Fortificada' };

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

function LobbyHeader({ page, tab, settings }: { page: LobbyPage; tab: Tab; settings: () => void }) {
  const openShop = useContext(OpenShop);
  const balance = premiumOf(getMeta());
  const purses = page === 'home' ? [] : metaPort().purses(tab);
  const trade = tab === 'supply' || tab === 'shop';
  const display = (amount: number) => ((trade && amount >= 100000) || (tab === 'armory' && amount >= 10000))
    ? new Intl.NumberFormat(getLocale(), { notation: 'compact', maximumFractionDigits: 1 }).format(amount)
    : num(amount);
  const walletChars = purses.reduce((sum, p) => sum + display(p.amount).length, display(balance.total).length);
  const wideAmounts = tab === 'armory' || (trade && walletChars >= 9);
  const wrapArmory = tab === 'armory' && walletChars >= 13;
  return <header className="home-top">
    {page === 'home' ? <div className="lobby-brand"><Icon name="globe" size={19}/><b>라스트 시뮬레이션</b></div> :
      <button className="lobby-back" onClick={handleBack} aria-label="뒤로 가기" data-sfx="back"><Icon name="chevron" size={18}/><span>뒤로</span></button>}
    {page !== 'home' && <div className={'home-wallet' + (wideAmounts ? ' wide-balances' : '') + (wrapArmory ? ' wrap-armory' : '')}>
      <div className="home-purses">{purses.map(p =>
        <Purse key={p.id} id={p.id} glyph={p.icon} name={p.name} amount={p.amount} display={display(p.amount)} hint={p.desc} />)}</div>
      {shopEnabled ? <button className={`purse premium-chip${balance.test ? ' test' : ''}`} aria-label="상점 열기"
        aria-description={`기금 ${num(balance.total)}`} title={`기금 ${num(balance.total)} · 상점 열기`} onClick={() => openShop()}>
        <Glyph name="token" size={17}/><b>{display(balance.total)}</b>
        {testPurchasesEnabled && getMeta().shop.fresh.length > 0 && <i aria-label="새 패키지"/>}
      </button> : <Purse id="premium" glyph="token" name="기금" amount={balance.total} display={display(balance.total)}
        hint="첫 클리어와 고난도 클리어로 기금을 모으세요."/>}
    </div>}
    <button className="icon-btn" onClick={settings} aria-label="설정" title="설정" data-sfx="open"><Icon name="settings"/></button>
  </header>;
}

export function Setup() {
  const [settings, setSettings] = useState(false);
  const [showHomeUnderEntry, setShowHomeUnderEntry] = useState(false);
  const [equipment, setEquipment] = useState({ key: 0, collection: false });
  const { lobbyPage: page, tab } = S;
  const hub = page === 'home' || page === 'utility' || page === 'entry';
  const active = tab === 'armory' || tab === 'supply' || tab === 'shop' ? tab : 'home';
  useEffect(() => {
    if (page !== 'entry') return;
    // Prepare the visible home pane while the title idles. The shop and bag
    // mount after the transition, so they cannot stall the first broken row.
    const timer = window.setTimeout(() => setShowHomeUnderEntry(true), 250);
    return () => window.clearTimeout(timer);
  }, [page]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[role="dialog"], .scrim')) return;
      if (S.lobbyPage !== 'home' && S.lobbyPage !== 'entry') { event.preventDefault(); handleBack(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const showSettings = () => setSettings(true);
  const sheet = settings && <SettingsSheet onClose={() => setSettings(false)}/>;
  function openEquipment(collection: boolean) {
    setEquipment(prev => ({ key: prev.key + 1, collection }));
    openHub('armory');
  }
  return <>
    {page === 'entry' && <Entry settings={showSettings} prepareHome={() => setShowHomeUnderEntry(true)} />}
    {(page !== 'entry' || showHomeUnderEntry) && <div ref={el => { if (el) el.inert = page === 'entry'; }}
      className={'home lobby-shell' + (hub ? ' with-hub-nav' : ' tab-' + tab + ' page-' + page)}>
    {hub ? <HubPager active={active} navigate={openHub}>{place => page === 'entry' && place !== 'home' ? null : <>
      <LobbyHeader page={place === 'home' ? 'home' : 'utility'} tab={place === 'home' ? S.mode : place} settings={showSettings}/>
      <main className="home-main">
        {place === 'home' ? <LobbyHome equipment={openEquipment} still={page === 'entry'}/> : place === 'armory' ? <Armory key={equipment.key} showCollection={equipment.collection}/> :
          place === 'supply' ? <SupplyPage/> : <Market/>}
      </main>
    </>}</HubPager> : <>
      <LobbyHeader page={page} tab={tab} settings={showSettings}/>
      <main className="home-main" key={page + '-' + tab}>
        {page === 'categories' ? <LobbyCategories/> : tab === 'destroy' ? <DestroyTab/> : <SurviveTab/>}
      </main>
    </>}
    </div>}
    {sheet}
  </>;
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

  // 지구본과 시작 단추는 화면에 남기고, 스테이지 사슬과 설명만 스크롤한다.
  return (
    <div className={`dtab f-${family}`}>
      <div className="dtab-body">
        {stage && <StageCover stage={stage} />}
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
  const [notice, setNotice] = useState('');
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const pickDifficulty = (index: number) => {
    const id = PREP_ORDER[index];
    clearTimeout(timer.current);
    if (prepUnlocked(stage.id, id)) {
      setNotice('');
      setConfig({ prep: id });
      return;
    }
    const previous = familyStages(stage.family)[stage.order - 2];
    setNotice(!stageUnlocked(stage.id) && previous
      ? `‘${previous.title}’ 스테이지를 클리어하면 열립니다.`
      : `‘${content.preps[PREP_ORDER[index - 1]].name}’ 난이도를 깨면 열립니다.`);
    timer.current = window.setTimeout(() => setNotice(''), 3400);
  };
  return (
    <section className={`sbar f-${stage.family}`}>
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
      <div className="prep-picker">
        <div className="seg prep-seg" role="group" aria-label="난이도">
          {PREP_ORDER.map((id, k) => {
            const locked = !prepUnlocked(stage.id, id);
            const selected = !locked && id === cfg.prep;
            return <button key={id} className={selected ? 'on' : ''} aria-pressed={selected} aria-label={content.preps[id].name}
              aria-disabled={locked || undefined} onClick={() => pickDifficulty(k)}>
              <span className="prep-marks" aria-hidden="true">
                <span className="pips">{PREP_ORDER.map((p, j) => <i key={p} className={j <= k ? 'on' : ''} />)}</span>
                {locked && <Icon name="lock" size={11} />}
              </span>
              <span className="prep-name">{content.preps[id].name}</span>
              {getLocale() === 'es' && <span className="prep-short">{shortSpanishPrep[id]}</span>}
            </button>;
          })}
        </div>
        <div role="status" aria-live="polite" aria-atomic="true" className="prep-feedback">
          {notice && <div className="prep-notice"><Icon name="lock" size={17}/><span>{notice}</span></div>}
        </div>
      </div>
      <StageRewards stage={stage} prep={cfg.prep} />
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
