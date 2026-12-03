import { useState } from 'react';
import { CHAPTERS } from '@lr/defense';
import type { ChapterDef, LevelDef } from '@lr/defense';
import { Deck } from '../components/Deck';
import { Glyph } from '../components/Glyphs';
import { Icon } from '../components/Icons';
import { RewardList } from '../components/RewardList';
import { ScenarioArt } from '../components/ScenarioArt';
import { StageChain } from '../components/StageChain';
import type { ChainNode } from '../components/StageChain';
import {
  chapterLevels,
  chapterOpen,
  chapterStars,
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
 * 살아남기: 장 카드(좌우로 넘김) · 레벨 사슬 · 고른 레벨 · 시작.
 * 멸망 설계 탭과 같은 틀(dtab)을 써서, 두 모드가 같은 손놀림으로 움직인다.
 */

const fam = (f: ChapterDef['family'] | LevelDef['family']): string => `f-${f}`;

export function SurviveTab() {
  const level = selectedLevel();
  const ch = CHAPTERS[level.chapter - 1] ?? CHAPTERS[0];
  const [dir, setDir] = useState<1 | -1>(1);
  const hard = hardOn();
  const levels = chapterLevels(ch.n);
  const frontier = frontierLevel(ch.n);
  const stars = chapterStars(ch.n);
  const open = chapterOpen(ch.n);

  const pickChapter = (k: number, d: 1 | -1): void => {
    setDir(d);
    const target = frontierLevel(k + 1);
    if (target) selectLevel(target.id);
  };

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
        <Deck
          items={CHAPTERS.map((c) => ({ key: c.id, cls: fam(c.family), label: `${c.n}장 ${c.name}` }))}
          index={ch.n - 1}
          dir={dir}
          onGo={pickChapter}
          label="살아남기 장"
          noun="장"
        >
          <ScenarioArt family={ch.family} guard />
          <div className="scn-cap">
            <div className="scn-name">
              <small>{ch.n}장</small>
              <h2>{ch.name}</h2>
            </div>
            <p className="scn-hook">{ch.line}</p>
            {open ? (
              <span className="scn-prog" aria-label={`별 ${stars.max}개 가운데 ${stars.got}개`}>
                <i className="scn-star" aria-hidden="true" /> <b>{stars.got}</b>/{stars.max}
              </span>
            ) : (
              <span className="scn-prog locked">
                <Icon name="lock" size={14} /> 잠김
              </span>
            )}
          </div>
        </Deck>
        <div className="dtab-side">
          <StageChain nodes={nodes} selected={level.id} frontier={frontier?.id ?? null} onPick={selectLevel} maxCols={4} label={`${ch.n}장 레벨`} />
          <LevelInfo level={level} hard={hard} />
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

/** 고른 레벨: 이름 · 웨이브 · 한 줄 설명 · 난이도 */
function LevelInfo({ level, hard }: { level: LevelDef; hard: boolean }) {
  const rec = levelRec(level.id);
  const hardOpen = isHardOpen(level.id);
  const got = hard ? (rec?.hard ?? 0) : (rec?.stars ?? 0);
  // 아직 받지 않은 다음 별 보상 (첫 클리어 · ★2 · ★3)
  const reward = metaPort().levelReward(level, hard);
  return (
    <section className={`sbar ${fam(level.family)}`} aria-live="polite">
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
      <div className="seg mode-seg" role="group" aria-label="난이도">
        <button className={!hard ? 'on' : ''} aria-pressed={!hard} onClick={() => setHardOn(false)}>
          보통
        </button>
        <button className={hard ? 'on' : ''} aria-pressed={hard} disabled={!hardOpen} onClick={() => setHardOn(true)}>
          {!hardOpen && <Icon name="lock" size={14} />}
          어려움
        </button>
      </div>
      <p className="sbar-note">
        {!hardOpen
          ? '이 장의 마지막 레벨을 깨면 어려움이 열립니다.'
          : hard
            ? // 1·2장 어려움의 첫 클리어는 보급권이 없다 (DEF_STAR.first.hardTicket). 늘 더 큰 것은 승리 보상의 연구비 (DEF_REWARD.hard)
              '위협이 더 많고 단단하며, 예산은 적습니다. 대신 이기면 연구비를 더 받습니다.'
            : '신뢰를 많이 지킬수록 별을 더 받습니다.'}
      </p>
      {reward && (
        <p className="lv-reward">
          <small>{reward[0].reason}</small>
          <RewardList lines={reward} inline title={`${reward[0].reason} 보상`} />
        </p>
      )}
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
          : '아직 기록이 없습니다.';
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
        <p className="dock-rec">{line}</p>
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
