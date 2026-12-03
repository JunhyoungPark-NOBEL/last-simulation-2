import { useContext, useState } from 'react';
import { PREP_RESEARCH, premiumOf, num } from '@lr/meta';
import { OpenShop } from '../shopNavigation';
import { getMeta } from '../metaStore';
import { shopEnabled } from '../pay';
import { Glyph } from '../components/Glyphs';
import { BAND_FLOOR, BAND_GATE, BAND_LABEL, BANDS, OUTCOME_RANK } from '@lr/sim-core';
import type { Family, StageDef } from '@lr/sim-core';
import { content, FAMILY_BLURB, FAMILY_NAME, goalText, PREP_ORDER, regionNameOf } from '@lr/content';
import { bandRank, familyStages, frontierStage, prepUnlocked, retryInsight, stageCleared, stageRecord, stageUnlocked } from '../codex';
import { Deck } from '../components/Deck';
import { SettingsSheet } from '../components/Hud';
import { Icon } from '../components/Icons';
import type { IconName } from '../components/Icons';
import { Purse } from '../components/Loot';
import { ModeGuideButton } from '../components/ModeGuide';
import { ScenarioArt } from '../components/ScenarioArt';
import { StageChain } from '../components/StageChain';
import type { ChainNode } from '../components/StageChain';
import { metaPort } from '../metaView';
import { S, selectStage, setConfig, setTab, startRun } from '../session';
import type { Tab } from '../session';
import { Armory } from './Armory';
import { Supply } from './Supply';
import { SurviveTab } from './SurviveTab';

const FAMILIES: Family[] = ['bio', 'ai', 'war'];

const TABS: Array<{ id: Tab; name: string; icon: IconName }> = [
  { id: 'destroy', name: '멸망 설계', icon: 'graph' },
  { id: 'survive', name: '살아남기', icon: 'shield' },
  { id: 'supply', name: '보급', icon: 'crate' },
  { id: 'armory', name: '강화', icon: 'upgrade' },
];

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
function recordLine(stage: string): string {
  const rec = stageRecord(stage, S.cfg.prep);
  if (!rec) return '아직 기록이 없습니다.';
  const i = bandRank(rec.band);
  const head = `최고 ${rec.score.toLocaleString('ko-KR')}점 · ${BAND_LABEL[rec.band]}등급`;
  if (i >= BANDS.length - 1) return `${head} · 가장 높은 등급`;
  const next = BANDS[i + 1];
  const gate = BAND_GATE[next];
  if (gate && OUTCOME_RANK[rec.outcome] < OUTCOME_RANK[gate]) return `${head} · ${BAND_LABEL[next]}등급 조건: ${goalText(gate)}`;
  return `${head} · ${BAND_LABEL[next]}등급까지 ${Math.max(0, BAND_FLOOR[next] - rec.score).toLocaleString('ko-KR')}점`;
}

/**
 * 시작 화면. 아래 탭(넓은 화면·가로 화면에서는 왼쪽 막대)으로 멸망 설계 · 살아남기 · 보급 · 강화를 오간다.
 * 위 막대에는 재화가 늘 보인다.
 */
export function Setup() {
  const [settings, setSettings] = useState(false);
  const tab = S.tab;
  const meta = metaPort();
  const alerts = meta.alerts();
  const openShop = useContext(OpenShop);
  const balance = premiumOf(getMeta());

  return (
    <div className={`home tab-${tab}`}>
      <header className="home-top">
        <span className="home-brand">라스트시뮬레이션</span>
        <div className="home-purses">
          {meta.purses(tab).map((p) => (
            <Purse key={p.id} id={p.id} glyph={p.icon} name={p.name} amount={p.amount} hint={p.desc} />
          ))}
        </div>
        {shopEnabled && <button className={`purse premium-chip${balance.test ? ' test' : ''}`} aria-label="상점 열기" onClick={() => openShop()}>
          <Glyph name="token" size={17} /><b>{num(balance.total)}</b><small>기금</small><strong aria-hidden="true">+</strong>
          {getMeta().shop.fresh.length > 0 && <i aria-label="새 패키지" />}
        </button>}
        {tab === 'destroy' && <ModeGuideButton mode="destroy" family={S.cfg.family ?? 'bio'} />}
        {tab === 'survive' && <ModeGuideButton mode="survive" />}
        <button className="icon-btn" onClick={() => setSettings(true)} aria-label="설정" title="설정" data-sfx="open">
          <Icon name="settings" />
        </button>
      </header>

      <nav className="home-nav" aria-label="메뉴">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`home-tab t-${t.id}${t.id === tab ? ' on' : ''}`}
            aria-current={t.id === tab ? 'page' : undefined}
            onClick={() => t.id !== tab && setTab(t.id)}
          >
            <span className="home-tab-ic">
              <Icon name={t.icon} size={22} />
              {(t.id === 'supply' ? alerts.supply : t.id === 'armory' ? alerts.armory : false) && <i className="tab-dot" aria-hidden="true" />}
            </span>
            <span className="home-tab-t">{t.name}</span>
          </button>
        ))}
      </nav>

      <main className="home-main">
        {tab === 'destroy' ? <DestroyTab /> : tab === 'survive' ? <SurviveTab /> : tab === 'supply' ? <Supply /> : <Armory />}
      </main>

      {settings && <SettingsSheet onClose={() => setSettings(false)} />}

    </div>
  );
}

/* ───────── 멸망 설계: 시나리오 카드(좌우로 넘김) · 스테이지 체인 · 고른 스테이지 ───────── */

function DestroyTab() {
  const cfg = S.cfg;
  const family: Family = cfg.family ?? 'bio';
  const list = familyStages(family);
  const stage: StageDef | undefined = list.find((s) => s.id === cfg.stage) ?? list[0];
  const [dir, setDir] = useState<1 | -1>(1);

  const pickFamily = (f: Family, d: 1 | -1): void => {
    if (f === family) return;
    setDir(d);
    const target = frontierStage(f) ?? familyStages(f)[0];
    if (target) selectStage(target.id);
  };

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
        <ScenarioCarousel family={family} dir={dir} onPick={pickFamily} />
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

/** 시나리오 카드: 손가락으로 좌우로 밀거나 화살표·점을 눌러 넘긴다 */
function ScenarioCarousel({ family, dir, onPick }: { family: Family; dir: 1 | -1; onPick: (f: Family, d: 1 | -1) => void }) {
  const i = FAMILIES.indexOf(family);
  const list = familyStages(family);
  const cleared = list.filter((s) => stageCleared(s.id)).length;
  return (
    <Deck
      items={FAMILIES.map((f) => ({ key: f, cls: `f-${f}`, label: FAMILY_NAME[f] }))}
      index={i}
      dir={dir}
      onGo={(k, d) => onPick(FAMILIES[k], d)}
      label="시나리오"
      noun="시나리오"
    >
      <ScenarioArt family={family} />
      <div className="scn-cap">
        <div className="scn-name">
          <small>시나리오 {i + 1}</small>
          <h2>{FAMILY_NAME[family]}</h2>
        </div>
        <p className="scn-hook">{FAMILY_BLURB[family]}</p>
        <span className="scn-prog" aria-label={`${list.length}개 가운데 ${cleared}개 클리어`}>
          클리어 <b>{cleared}</b>/{list.length}
        </span>
      </div>
    </Deck>
  );
}

/** 고른 스테이지: 이름 · 출발지 · 목표 · 공략 한 줄 · 난이도 */
function StageInfo({ stage }: { stage: StageDef }) {
  const [more, setMore] = useState(false);
  const cfg = S.cfg;
  const prep = content.preps[cfg.prep];
  const retryBonus = retryInsight(stage.id, cfg.prep);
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
      {retryBonus > 0 && <p className="sbar-retry"><Icon name="replay" size={14} /> 재도전 지원 · 시작 통찰 +{retryBonus}</p>}
      <details className="prep-rewards">
        <summary>난이도 해금과 연구 보상</summary>
        <p>이 스테이지의 목표를 달성하면 다음 난이도가 열립니다. 이긴 판에서 발견한 취약점은 증거로 남아 살아남기 대응 카드를 강화합니다. 같은 취약점은 가장 높은 증거만 셉니다.</p>
        <table>
          <thead><tr><th scope="col">난이도</th><th scope="col">판 노트</th><th scope="col">첫 승리</th><th scope="col">증거</th></tr></thead>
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
      <p className="dock-rec">{open ? recordLine(stage.id) : '앞 스테이지를 깨면 열립니다.'}</p>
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
