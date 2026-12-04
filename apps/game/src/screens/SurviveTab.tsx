
import { useEffect, useRef, useState } from 'react';
import { CHAPTERS, LEVEL } from '@lr/defense';
import type { ChapterDef, LevelDef } from '@lr/defense';
import { num } from '@lr/meta';
import type { RewardLine } from '@lr/meta';
import { displayNumber } from '../i18n/locale';

import { Glyph } from '../components/Glyphs';
import { Icon } from '../components/Icons';
import { RewardTile } from '../components/StageRewards';
import { CurrencyIcon } from '../components/ShopGoodsArt';
import { Art } from '../components/ItemArt';
import { StageCover } from '../components/ScenarioArt';
import { StageChain } from '../components/StageChain';
import type { ChainNode } from '../components/StageChain';
import {
  chapterLevels,
  frontierLevel,
  hardOn,
  isHardOpen,
  isOpen,
  levelRec,
  selectLevel,
  selectedLevel,
  setHardOn,
} from '../defenseStore';
import { startDefense } from '../defenseRun';
import { fieldTeam, metaPort } from '../metaView';
import { setTab } from '../session';

/*
 * 살아남기: 선택한 장의 레벨 사슬 · 고른 레벨 · 시작.
 * 멸망 설계 탭과 같은 틀(dtab)을 써서, 두 모드가 같은 손놀림으로 움직인다.
 */

const fam = (f: ChapterDef['family'] | LevelDef['family']): string => `f-${f}`;

export function SurviveTab() {
  const level = selectedLevel();
  const ch = CHAPTERS[level.chapter - 1] ?? CHAPTERS[0];

  const hard = hardOn();
  const levels = chapterLevels(ch.n);
  const frontier = frontierLevel(ch.n);
  const nodes: ChainNode[] = levels.map((l) => {
    const r = levelRec(l.id);
    return {
      id: l.id,
      n: l.index,
      title: l.name,
      locked: !isOpen(l.id),
      cleared: (r?.stars ?? 0) > 0,
      stars: hard ? (r?.hard ?? 0) : (r?.stars ?? 0),
    };
  });

  return (
    <div className={`dtab stab2 ${fam(ch.family)}${hard ? ' hard' : ''}`}>
      <div className="dtab-body">
        <StageCover level={level} />
        <div className="dtab-side">
          <StageChain nodes={nodes} selected={level.id} frontier={frontier?.id ?? null} onPick={selectLevel} maxCols={4} label={`${ch.n}장 레벨`} />
          <LevelInfo key={level.id} level={level} hard={hard} />
        </div>
      </div>
      <LevelDock level={level} hard={hard} />
    </div>
  );
}

/** 별 세 칸 */
function StarRow({ n, label }: { n: number; label?: string }) {
  return (
    <span className="star-row" aria-label={label ?? `별 ${n}개`}>
      {[0, 1, 2].map((k) => (
        <i key={k} className={k < n ? 'on' : ''} />
      ))}
    </span>
  );
}

function PrizeArt({ reward }: { reward: RewardLine }) {
  if (reward.kind === 'currency') return <CurrencyIcon id={reward.id} glyph={reward.icon} size={28} />;
  if (reward.kind === 'experience') return <Icon name="star" size={27} />;
  return <span className={`survival-prize-art gr-${reward.grade ?? 0}`}>
    <Art id={reward.id} icon={reward.icon} size={28} />
    {reward.kind === 'shard' && <i><Glyph name="shard" size={12}/></i>}
  </span>;
}

/** 고른 레벨: 이름 · 웨이브 · 한 줄 설명 · 난이도 */
function LevelInfo({ level, hard }: { level: LevelDef; hard: boolean }) {
  const rec = levelRec(level.id);
  const hardOpen = isHardOpen(level.id);
  const got = hard ? (rec?.hard ?? 0) : (rec?.stars ?? 0);
  const { stars, rewards } = metaPort().levelReward(level, hard);
  const [notice, setNotice] = useState('');
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const pick = (wantHard: boolean) => {
    window.clearTimeout(timer.current);
    if (wantHard && !hardOpen) {
      const last = LEVEL[level.hardUnlock];
      setNotice(`보통 ${last.chapter}장 마지막 스테이지(${last.chapter}-${last.index})를 깨면 열립니다.`);
      timer.current = window.setTimeout(() => setNotice(''), 3400);
      return;
    }
    setNotice('');
    setHardOn(wantHard);
  };
  const rewardLabel = `별 ${stars}개로 클리어할 때 받는 보상`;
  return (
    <section className={`sbar ${fam(level.family)}`}>
      <header className="sbar-head">
        <span className="sbar-no" aria-hidden="true">
          {level.index}
        </span>
        <div className="sbar-t">
          <h3>{level.name}</h3>
          <small>
            웨이브 {level.waves.length}개{level.boss ? ' · 마지막에 보스' : ''} · 수호자 {level.guardians}명
          </small>
        </div>
        <StarRow n={got} label={`${hard ? '어려움' : '보통'} 최고 별 ${got}개`} />
      </header>
      <p className="sbar-concept">{level.line}</p>
      <div className="prep-picker">
        <div className="seg mode-seg" role="group" aria-label="난이도">
          <button className={!hard ? 'on' : ''} aria-pressed={!hard} onClick={() => pick(false)}>보통</button>
          <button className={hard ? 'on' : ''} aria-pressed={hard} aria-disabled={!hardOpen || undefined} onClick={() => pick(true)}>
            {!hardOpen && <Icon name="lock" size={14} />}어려움
          </button>
        </div>
        <div role="status" aria-live="polite" aria-atomic="true" className="prep-feedback">
          {notice && <div className="prep-notice"><Icon name="lock" size={17} /><span>{notice}</span></div>}
        </div>
      </div>
      <section className="stage-loot survival-loot" aria-label={rewardLabel} title={rewardLabel}>
        <ul>{rewards.map(r => <RewardTile key={`${r.kind}-${r.id}`} art={<PrizeArt reward={r}/>} condition={rewardLabel}
          kind={r.kind === 'experience' ? 'xp' : r.id} name={r.name} amount={`×${displayNumber(num(r.amount))}`} />)}</ul>
      </section>
    </section>
  );
}

/** 시작 단추와 이 레벨의 기록 (늘 화면 아래에 보인다) */
function LevelDock({ level, hard }: { level: LevelDef; hard: boolean }) {
  const open = isOpen(level.id);
  const rec = levelRec(level.id);
  const best = hard ? (rec?.hard ?? 0) : (rec?.stars ?? 0);
  const tries = hard ? (rec?.hardPlays ?? 0) : (rec?.plays ?? 0);
  const line = !open
    ? level.index === 1
      ? '앞 장을 깨면 열립니다.'
      : '앞 레벨을 깨면 열립니다.'
    : best === 3
      ? '별 세 개를 모두 받았습니다.'
      : best > 0
        ? `최고 별 ${best}개 · 별 ${best + 1}개에 다시 도전해 보세요.`
        : tries > 0
          ? `아직 깨지 못했습니다 · ${tries}번 도전`
          : null;
  // 누가 나가는가: 강화에서 고른 과학자 (없으면 장의 기본 수호자) · 지도자. 누르면 강화 탭으로
  // 좁으면 수호자 덩이와 지도자 덩이가 두 줄로 나뉜다 (잘라서 감추지 않는다). 지도자가 없으면 그 덩이는 두지 않는다
  const team = fieldTeam(level);
  const names = team.guardians.map((g) => g.name).join(' · ');
  const more = <Icon name="chevron" size={13} />;
  return (
    <div className={`dtab-dock ${fam(level.family)}`}>
      <div className="dock-info">
        <button
          className="dock-team"
          onClick={() => setTab('armory')}
          aria-label={`출전 수호자 ${names || '없음'}${team.byDefault ? ' (장 기본)' : ''}, 지도자 ${team.leader?.name ?? '없음'}. 강화에서 바꿉니다`}
        >
          <span className="dock-team-u">
            <Glyph name="person" size={14} />
            <span className="dock-team-t">{names || '수호자 없음'}</span>
            {team.byDefault && <small className="dock-team-def">기본</small>}
            {!team.leader && more}
          </span>
          {team.leader && (
            <span className="dock-team-u">
              <Glyph name="seal" size={14} />
              <span className="dock-team-t">{team.leader.name}</span>
              {more}
            </span>
          )}
        </button>
        <p className="dock-rec">{line ?? <span className="dock-first">
          <b><span>{level.chapter}-{String(level.index).padStart(2, '0')}</span> <span>{level.name}</span></b>
          <small>{`웨이브 ${level.waves.length}개`}</small>
        </span>}</p>
      </div>
      <button className="btn primary big start" onClick={() => startDefense(level.id, hard)} disabled={!open} data-sfx="confirm">
        {open ? (
          <>
            <Icon name="shield" size={18} /> 시작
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
