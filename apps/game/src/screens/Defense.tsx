import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';
import {
  ENEMIES,
  ENEMY_DESC,
  ENEMY_NAME,
  FACILITY_MODELS,
  FACILITY_ROLE,
  HUD_TEXT,
  LEVEL,
  LEVEL_TEXT,
  MAP_REGIONS,
  REASON_TEXT,
  STAR_RULE,
  TUNE,
  build,
  callWaveEarly,
  checkpointForSite,
  checkpointSite,
  checkpointTraffic,
  chooseCombatUpgrade,
  chooseNorm,
  combatPaused,
  eventText,
  facilityModel,
  josa,
  leaderBlockText,
  levelMapView,
  lostWave,
  moveGuardian,
  normView,
  playCard,
  reliefLack,
  resultLine,
  resultTitle,
  sell,
  siteOptions,
  upgrade,
  useLeader as callLeader,
  useSkill as castSkill,
  waveLabel,
} from '@lr/defense';
import type { CardKind, CmdResult, CombatUpgradeId, DefEvent, DefVerdict, EnemyId, FacilityId, FacilityModelId, Reason, ThreatFamily } from '@lr/defense';
import { sfx } from '../audio';
import { DefenseMap } from '../components/DefenseMap';
import { drawEnemy } from '../components/battleFx';
import type { DefenseMapHandle, MapBox, MapSel } from '../components/DefenseMap';
import { FAC_ICON, GUARD_ICON } from '../components/defenseIcons';
import { SettingsSheet } from '../components/Hud';
import { Icon } from '../components/Icons';
import { ItemArt } from '../components/ItemArt';
import { t } from '../i18n/locale';
import { RewardList } from '../components/RewardList';
import { PackUnlockLine } from './Shop';
import { fieldEffect, fieldTactic, FieldPick, FieldPicks, FieldXP } from './DefenseGrowth';
import { setTab } from '../session';
import type { IconName } from '../components/Icons';
import { backToSurvive } from '../defenseStore';
import { isDefenseTutorial } from '../tutorial';
import { defenseLesson, forecastCue } from '../defenseGuide';
import type { DefRecordResult } from '../defenseStore';
import type { RewardLine } from '@lr/meta';
import {
  D,
  HOLD_COACH,
  bumpDefense,
  cycleSpeed,
  nextDefense,
  nextDefenseLevel,
  onDefEvent,
  quitDefense,
  restartDefense,
  running,
  setHold,
  setPaused,
  setSpeed,
  startLoop,
  stopLoop,
  useDefense,
} from '../defenseRun';

/*
 * 살아남기 한 판. 지도가 화면 전체를 쓰고, 그 위에 얇은 머리 표시 · 손패 · 다음 웨이브 단추만 얹는다.
 * 자리를 누르면 그 곁에 작은 메뉴가 뜬다 (전체 화면 창은 쓰지 않는다).
 */

const CARD_ICON: Record<CardKind, IconName> = { reveal: 'eye', seal: 'lock', weak: 'target', unlock: 'coin' };
const TOAST_MS = 2600;

const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Toast {
  id: number;
  text: string;
  tone: 'good' | 'bad' | 'info';
  t: number;
  /** 놓침을 묶을 때: 수와 잃은 신뢰 */
  leaks?: number;
  loss?: number;
}

interface Menu {
  ri: number;
  si: number;
  road?: number;
  x: number;
  y: number;
}

/** 자리 메뉴에서 미리 보는 것: 지을 시설 또는 강화 */
type Look = FacilityId | 'up';

/** 터치로 한 번 누른 선택지의 안내 (화면 읽기용, 보이는 글은 확인 표시) */
const AGAIN_TEXT = { build: '한 번 더 누르면 짓습니다.', up: '한 번 더 누르면 강화합니다.' } as const;
const BOSS_SEALED_TEXT = '다음 국면의 능력을 막아 두었습니다.';

/** 판 화면. 판이 바뀌면(다시 · 다음 레벨) 안쪽을 새로 만든다 */
export function DefenseScreen() {
  useDefense();
  useEffect(() => {
    startLoop();
    return () => stopLoop();
  }, []);
  if (!D.world || !D.view) {
    return (
      <div className="def def-empty">
        <button className="btn" onClick={backToSurvive}>
          <Icon name="home" /> 레벨 목록
        </button>
      </div>
    );
  }
  return <DefenseRun key={D.run} />;
}

const clamp = (x: number, a: number, b: number): number => (b < a ? (a + b) / 2 : x < a ? a : x > b ? b : x);

function DefenseRun() {
  const w = D.world!;
  const v = D.view!;
  const h = v.hud;
  const level = LEVEL[w.cfg.level];
  const lesson = useMemo(() => defenseLesson(level), [level]);
  const total = level.waves.length;
  const fam: ThreatFamily = level.family === 'mixed' ? level.families[0] : level.family;

  const root = useRef<HTMLDivElement>(null);
  const map = useRef<DefenseMapHandle>(null);
  const freshEl = useRef<HTMLDivElement>(null);
  const hintEl = useRef<HTMLDivElement>(null);
  const toastEl = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [construction, setConstruction] = useState(false);
  const buildToggle = useRef<HTMLButtonElement>(null);
  /** 사거리를 미리 보는 선택지 (마우스를 올렸거나 초점이 있거나 터치로 한 번 누른 것) */
  const [look, setLook] = useState<Look | null>(null);
  /** 터치로 한 번 누른 선택지: 한 번 더 누르면 짓거나 올린다 */
  const [armed, setArmed] = useState<Look | null>(null);
  /** 방금 누른 것의 종류 (mouse · touch · pen, 글쇠면 빈 글) */
  const tapType = useRef('');
  const [moving, setMoving] = useState<number | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [trustHit, setTrustHit] = useState(0);
  const [gain, setGain] = useState<{ key: number; n: number } | null>(null);
  const [fieldGain, setFieldGain] = useState<{ seq: number; id: CombatUpgradeId; index: number } | null>(null);
  const [camTick, setCamTick] = useState(0);
  const [showEnd, setShowEnd] = useState(false);
  const [freshOff, setFreshOff] = useState<EnemyId[]>([]);
  const [step, setStep] = useState<'build' | 'move' | 'wave' | 'actions' | 'done'>(() => isDefenseTutorial(w) ? 'build' : 'done');
  const [triedSkill, setTriedSkill] = useState(false);
  const toastId = useRef(0);
  const jamAt = useRef(-1e9);
  /** 이 판에서 방어막이 막은 적이 있는가 (처음 한 번만 알린다) */
  const domeSeen = useRef(false);

  const triedCard = w.cards.some(c => c.used > 0);
  const hasHand = v.cards.some(c => c.active);
  const coachingActions = step === 'actions' && w.enemies.some(e => !e.dead);
  const practiceSkill = coachingActions && !triedSkill && v.guardians.find(g => g.ready);
  const practiceCard = coachingActions && !practiceSkill && !triedCard && v.cards.find(c => c.active && c.ready);
  useEffect(() => {
    if (step === 'actions' && triedSkill && (triedCard || !hasHand)) setStep('done');
  }, [step, triedSkill, triedCard, hasHand]);
  // 연습할 버튼을 실제로 쓸 수 있는 순간에만 시간을 멈춘다.
  const holdForPractice = step === 'build' || step === 'move' || step === 'wave' || !!practiceSkill || !!practiceCard;
  useEffect(() => {
    setHold(HOLD_COACH, holdForPractice);
  }, [holdForPractice]);
  useEffect(() => () => setHold(HOLD_COACH, false), []);

  // ───── 알림 ─────
  const toast = (text: string, tone: Toast['tone']): void => {
    const id = ++toastId.current;
    setToasts((list) => [...list.slice(-1), { id, text, tone, t: performance.now() }]);
  };
  const deny = (text: string): void => {
    sfx('deny', { gain: 0.7 });
    toast(text, 'bad');
  };
  const fail = (reason: Reason): void => deny(REASON_TEXT[reason]);
  const act = (r: CmdResult): boolean => {
    if (!r.ok) {
      fail(r.reason);
      return false;
    }
    bumpDefense();
    return true;
  };

  useEffect(() => {
    if (!toasts.length) return;
    const left = toasts[0].t + TOAST_MS - performance.now();
    const id = setTimeout(() => setToasts((list) => list.filter((t) => performance.now() - t.t < TOAST_MS - 30)), Math.max(30, left));
    return () => clearTimeout(id);
  }, [toasts]);
  useEffect(() => {
    if (!gain) return;
    const id = setTimeout(() => setGain(null), 1100);
    return () => clearTimeout(id);
  }, [gain]);
  useEffect(() => {
    if (!fieldGain) return;
    const id = setTimeout(() => setFieldGain(null), 1800);
    return () => clearTimeout(id);
  }, [fieldGain]);

  // 판의 사건 → 알림 · 띠 · 길잡이
  useEffect(
    () =>
      onDefEvent((e: DefEvent) => {
        switch (e.type) {
          case 'waveStart': {
            if (e.wave === 1) {
              setConstruction(false);
              setMenu(null);
            }
            let boss: string | null = null;
            if (e.boss) for (const [kind] of level.waves[e.wave - 1]?.g ?? []) if (ENEMIES[kind].boss) boss = ENEMY_NAME[kind];
            if (boss) toast(`${HUD_TEXT.boss} · ${boss}`, 'bad');
            setStep((s) => s === 'wave' || s === 'move' || s === 'build' ? 'actions' : s);
            return;
          }
          case 'build':
            setStep((s) => s === 'build' ? 'move' : s);
            return;
          case 'skill':
            setTriedSkill(true);
            break;
          case 'leak': {
            setTrustHit((k) => k + 1);
            const now = performance.now();
            setToasts((list) => {
              const last = list[list.length - 1];
              if (last && last.leaks && now - last.t < 1500) {
                const leaks = last.leaks + 1;
                const loss = Math.round(((last.loss ?? 0) + e.loss) * 10) / 10;
                return [...list.slice(0, -1), { ...last, leaks, loss, t: now, text: `위협 ${leaks}개를 놓쳤습니다 (${HUD_TEXT.trust} −${loss})` }];
              }
              const text = eventText(e, total);
              return text ? [...list.slice(-1), { id: ++toastId.current, text, tone: 'bad', t: now, leaks: 1, loss: e.loss }] : list;
            });
            return;
          }
          case 'waveClear':
            if (e.bonus > 0) setGain({ key: e.seq, n: Math.round(e.bonus) });
            break;
          case 'dome':
            if (domeSeen.current) return;
            domeSeen.current = true;
            toast(HUD_TEXT.domeFirst, 'info');
            return;
          case 'jam': {
            // 오작동 알림은 가끔만
            const now = performance.now();
            if (now - jamAt.current < 8000) return;
            jamAt.current = now;
            break;
          }
          case 'combatUpgrade':
            setFieldGain({ seq: e.seq, id: e.upgrade, index: e.level - 2 });
            return;
          case 'combatOffer':
          case 'pick':
          case 'end':
            setMenu(null);
            setMoving(null);
            setConstruction(false);
            return;
          default:
            break;
        }
        const text = eventText(e, total);
        if (!text) return;
        const tone: Toast['tone'] = e.type === 'waveClear' || e.type === 'back' || e.type === 'norm' ? 'good' : e.type === 'away' ? 'bad' : 'info';
        toast(text, tone);
      }),
    [],
  );

  // 판이 끝나면 잠깐 마지막 모습을 보여 주고 결과를 띄운다
  const ended = D.verdict;
  useEffect(() => {
    if (!ended) return;
    const id = setTimeout(() => setShowEnd(true), reduced() ? 200 : 1100);
    return () => clearTimeout(id);
  }, [ended]);

  // 다른 앱으로 가면 멈춘다
  useEffect(() => {
    const onVis = (): void => {
      if (document.hidden && running()) setPaused(true);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  // 글쇠: Space 멈춤 · 1/2/3 배속 · Esc 닫기
  const ui = useRef({ menu, moving, construction });
  ui.current = { menu, moving, construction };
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      const ww = D.world;
      if (!ww) return;
      if (e.key === 'Escape') {
        if (ui.current.menu || ui.current.moving !== null) {
          setMenu(null);
          setMoving(null);
          setLook(null);
          setArmed(null);
        } else if (D.paused) setPaused(false);
        else if (ui.current.construction) setConstruction(false);
        return;
      }
      if (ww.ended || combatPaused(ww)) return;
      if (e.key === ' ' || e.code === 'Space') {
        if (t?.closest('button, summary')) return;
        e.preventDefault();
        setPaused(!D.paused);
      } else if (e.key === '1' || e.key === '2' || e.key === '3') setSpeed(Number(e.key) as 1 | 2 | 3);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ───── 지도에서 누름 ─────
  const closeMenus = (): void => {
    setMenu(null);
    setMoving(null);
    setLook(null);
    setArmed(null);
  };
  const onSite = (ri: number, si: number, at: { x: number; y: number }): void => {
    if (w.regions[ri].sites[si]) setConstruction(false);
    setLook(null);
    setArmed(null);
    if (menu && menu.road === undefined && menu.ri === ri && menu.si === si) {
      setMenu(null);
      return;
    }
    sfx('open', { gain: 0.6 });
    setMoving(null);
    setMenu({ ri, si, x: at.x, y: at.y });
  };
  const onRoad = (ri: number, road: number, at: { x: number; y: number }): void => {
    if (menu?.road === road) { closeMenus(); return; }
    const si = checkpointSite(w, ri, road);
    if (si < 0) return;
    if (w.regions[ri].sites[si]) setConstruction(false);
    setMoving(null);
    setArmed(null);
    setLook(w.regions[ri].sites[si] ? null : 'block');
    setMenu({ ri, si, road, x: at.x, y: at.y });
    sfx('open', { gain: 0.6 });
  };
  /**
   * 터치로 처음 누른 선택지는 고르기만 한다: 사거리를 보여 주고 확인 표시를 띄운다. 한 번 더 누르면 한다.
   * 마우스는 올리기만 해도 사거리가 보이므로 바로 한다 (글쇠도 초점이 가면 보인다). true 면 고르기만 했다.
   */
  const firstTouch = (key: Look): boolean => {
    const touch = tapType.current === 'touch' || tapType.current === 'pen';
    tapType.current = '';
    if (!touch || armed === key) return false;
    sfx('tap', { gain: 0.6 });
    setArmed(key);
    setLook(key);
    return true;
  };
  const leaderTap = (): void => {
    const lv = v.leader;
    if (!lv) return;
    // 흐린 까닭은 능력마다 다르다 (예: 되찾을 신뢰가 없다): 일반 문구 대신 그 능력의 말로
    if (!lv.ready) {
      deny(lv.why ?? REASON_TEXT[lv.reason ?? 'leaderCd']);
      return;
    }
    const r = callLeader(w);
    if (!r.ok) {
      deny(leaderBlockText(lv.id, r.reason, lv.id === 'relief' ? reliefLack(w) : null));
      return;
    }
    bumpDefense();
  };
  const onGuardian = (gi: number): void => {
    const g = v.guardians[gi];
    if (!g) return;
    if (g.away > 0) {
      fail('away');
      return;
    }
    sfx('open', { gain: 0.6 });
    setConstruction(false);
    setMenu(null);
    setLook(null);
    setArmed(null);
    setMoving((m) => (m === gi ? null : gi));
  };
  const onRegion = (ri: number): void => {
    if (moving === null) return;
    if (act(moveGuardian(w, moving, ri))) {
      sfx('confirm', { gain: 0.7 });
      if (step === 'move') setStep('wave');
    }
    setMoving(null);
  };

  // ───── 고른 자리 ─────
  // 사거리: 빈 자리는 미리 보는 시설의 것, 지은 자리는 지금 사거리와 (강화를 미리 보면) 올린 뒤의 사거리
  const opt = menu ? siteOptions(w, menu.ri, menu.si) : null;
  let range = 0;
  let next = 0;
  if (opt?.build && look && look !== 'up') range = opt.build.find((b) => b.kind === look)?.range ?? 0;
  if (opt?.facility) {
    range = opt.facility.range;
    if (look === 'up' && opt.upgrade) next = opt.upgrade.range;
  }
  const sel: MapSel | null = menu ? { ri: menu.ri, si: menu.si, road: menu.road } : null;
  const roadMenu = menu?.road !== undefined;
  const road = roadMenu && menu ? checkpointForSite(w, menu.ri, menu.si) : undefined;
  const roadName = road ? `${t(MAP_REGIONS[road.from].name)} → ${t(MAP_REGIONS[road.to].name)}` : undefined;
  const roadForecast = road && v.fc && !h.ended
    ? t(`웨이브 ${v.fc.wave} · ${checkpointTraffic(w.cfg.level, road.key, v.fc)}기 예정`)
    : undefined;

  const box = root.current;
  const W = box?.clientWidth ?? window.innerWidth;
  const H = box?.clientHeight ?? window.innerHeight;

  const live = !h.ended && !h.picking;
  const pickOpen = h.picking && !D.verdict;
  const pauseOpen = D.paused && !D.verdict && !pickOpen;

  // 다음 웨이브의 새 위협 (길잡이가 떠 있거나, 수호자를 옮기거나, 자리 메뉴가 열려 있으면 미룬다.
  // 메뉴를 닫으면 fresh 가 다시 잡혀 아래 useLayoutEffect 가 자리를 새로 찾는다)
  let fresh: EnemyId | null = null;
  if (live && !construction && h.nextIn > 0 && v.fc && (step === 'done' || (step === 'actions' && !holdForPractice)) && moving === null && menu === null) {
    const earlier = new Set<EnemyId>();
    for (let i = 0; i < h.wave; i++) for (const [kind] of level.waves[i].g) earlier.add(kind);
    fresh = v.fc.groups.map((g) => g.kind).find((k) => level.fresh.includes(k) && !earlier.has(k) && !freshOff.includes(k)) ?? null;
  }
  // 자리를 고르는 순서: 옮기기 안내 → 알림 띠(안내를 피한다) → 새 위협 안내(알림 띠를 피한다)
  const bossShown = !!v.boss && !D.verdict;
  // 수호자 옮기기 안내: 위 가운데가 권역 · 이름표 · 보스 막대를 가리면 아래 줄이나 옆으로 (placeHint)
  const hintOn = moving !== null && !!v.guardians[moving] && !pauseOpen && !pickOpen && !D.verdict;
  useLayoutEffect(() => {
    const el = hintEl.current;
    const box = root.current;
    if (el && box) placeHint(el, box, map.current);
  }, [hintOn, W, H, camTick, bossShown, h.wave]);
  // 알림 띠: 낮은 가로 화면에서만 아래 가운데가 발원 · 이름표를 가리면 옆이나 위로 (placeToasts)
  useLayoutEffect(() => {
    const el = toastEl.current;
    const box = root.current;
    if (el && box) placeToasts(el, box, map.current);
  }, [hintOn, W, H, camTick, bossShown, h.wave]);
  // 새 위협 안내: 건설 자리 · 수호자 · 다음 웨이브 단추 · 손패를 가리지 않는 곳에 둔다 (placeFresh)
  useLayoutEffect(() => {
    const el = freshEl.current;
    const box = root.current;
    if (el && box) placeFresh(el, box, map.current);
  }, [fresh, W, H, camTick, bossShown, h.wave]);
  const freshCard = fresh && (
    <div className={`def-fresh f-${ENEMIES[fresh].family}`} role="note" ref={freshEl}>
      <span className="def-fresh-tag">{LEVEL_TEXT.newThreat}</span>
      <b>{ENEMY_NAME[fresh]}</b>
      <p>{ENEMY_DESC[fresh]}</p>
      <button className="icon-btn small" onClick={() => setFreshOff((l) => [...l, fresh!])} aria-label="닫기">
        <Icon name="close" size={16} />
      </button>
    </div>
  );

  const activeCards = v.cards.filter((c) => c.active).slice(0, 4);
  const trustPct = Math.max(0, Math.min(1, h.trust / h.trustMax));
  const nextFrac = h.nextIn > 0 && h.countFrom > 0 ? Math.max(0, Math.min(1, h.nextIn / h.countFrom)) : 0;
  const ringC = 2 * Math.PI * 29;
  const confirmation = fieldGain && fieldEffect(w, fieldGain.id, fieldGain.index);
  const tactic = fieldGain && fieldGain.id !== 'checkpoint' && fieldTactic(w, fieldGain.id, fieldGain.index);
  const buildCue = construction ? lesson.buildCue : '짓기를 눌러 설치할 자리를 확인해요.';
  let buildAnchors: { x: number; y: number }[] = [];
  if (step === 'build') {
    buildAnchors = construction ? coachSites(w.cfg.level, map.current) : controlAnchor(buildToggle.current, root.current);
  }

  return (
    <div className={`def f-${fam}${level.boss ? ' has-boss' : ''}`} data-field-gain={fieldGain?.id} ref={root}>
      <DefenseMap
        ref={map}
        construction={construction && !pickOpen && !pauseOpen && !D.verdict}
        sel={sel}
        range={range}
        next={next}
        moving={moving}
        onSite={onSite}
        onRoad={onRoad}
        onGuardian={onGuardian}
        onRegion={onRegion}
        onEmpty={() => {
          if (!menu) setConstruction(false);
          closeMenus();
        }}
        onCamera={() => {
          closeMenus();
          setCamTick((k) => k + 1);
        }}
      />

      {/* 머리 표시 */}
      <header className="def-top">
        <button className="icon-btn def-pause" onClick={() => setPaused(true)} aria-label="일시 정지" disabled={!!D.verdict}>
          <Icon name="pause" />
        </button>
        <div className={`def-stat def-trust${h.trust < STAR_RULE.star2 ? ' low' : ''}`} aria-label={`${HUD_TEXT.trust} ${Math.round(h.trust)}`}>
          <span className="def-cap">{HUD_TEXT.trust}</span>
          <span className="def-trust-row">
            <span className={`def-meter${trustHit ? ' hit' : ''}`} key={trustHit}>
              <i style={{ width: `${trustPct * 100}%` }} />
              <em style={{ left: `${(STAR_RULE.star2 / h.trustMax) * 100}%` }} />
              <em style={{ left: `${(STAR_RULE.star3 / h.trustMax) * 100}%` }} />
            </span>
            <b>{Math.round(h.trust)}</b>
          </span>
        </div>
        <div className="def-stat def-budget" data-gain={gain ? '' : undefined} aria-label={`${HUD_TEXT.budget} ${h.budget}`}>
          <span className="def-cap">{HUD_TEXT.budget}</span>
          <b>{h.budget}</b>
          {gain && (
            <span className="def-gain" key={gain.key}>
              +{gain.n}
            </span>
          )}
        </div>
        <div className="def-stat def-wave" aria-live="polite" aria-atomic="true" aria-label={waveLabel(h.wave, h.waves)}>
          <span className="def-cap">
            {HUD_TEXT.wave}
            {h.hard && <em className="def-hard">{HUD_TEXT.hard}</em>}
          </span>
          <b key={h.wave} className={h.wave > 0 ? 'def-wave-start' : undefined}>
            {h.wave}
            <small>/{h.waves}</small>
          </b>
        </div>
        <button className={`def-speed s${D.speed}`} onClick={cycleSpeed} data-sfx="toggle" aria-label={`${HUD_TEXT.speed} ${D.speed}×`} disabled={!!D.verdict}>
          <Icon name="fast" size={16} />
          <b>{D.speed}×</b>
        </button>
        <FieldXP level={w.combat.level} xp={w.combat.xp} next={w.combat.next} />
      </header>

      {/* 보스 */}
      {v.boss && bossShown && <BossBar boss={v.boss} />}

      {/* 알림 */}
      <div className="def-toasts" aria-live="polite" ref={toastEl}>
        {fieldGain && confirmation && <div className="def-field-confirm" key={fieldGain.seq}>
          <Icon name="upgrade" size={14} />{tactic ? <b>{tactic}</b> : <><span>{confirmation[0]}</span><b>{confirmation[1]}</b></>}
        </div>}
        {toasts.map((t) => (
          <div key={t.id} className={`def-toast ${t.tone}`}>
            {t.text}
          </div>
        ))}
      </div>
      {hintOn && (
        <div className="def-hint" ref={hintEl}>
          <Icon name="move" size={16} />
          <span>옮길 권역을 누르세요</span>
          <button className="btn small" onClick={() => setMoving(null)} data-back="close">
            취소
          </button>
        </div>
      )}

      {/* 길목은 검문소, 길가는 지원 시설을 짓는다. */}
      {menu && opt?.build && (
        <div
          className={'def-ring ' + (roadMenu ? 'road' : 'roadside')}
          data-back="ring"
          style={{ left: clamp(menu.x, 98, W - 98), top: clamp(menu.y, 132, H - 118) }}
          role="menu"
          aria-label={HUD_TEXT.build}
          onPointerDown={(e) => (tapType.current = e.pointerType)}
        >
          {opt.build.map((b, k) => {
            if ((b.kind === 'block') !== roadMenu) return null;
            const on = armed === b.kind;
            const model = facilityModel(w.cfg.bonus, b.kind);
            return (
              <button
                key={b.kind}
                role="menuitem"
                data-build={b.kind}
                className={`def-opt o${k}${b.ok ? '' : ' off'}${on ? ' armed' : ''}${step === 'build' && b.kind === lesson.facility ? ' coach-choice' : ''}`}
                aria-disabled={!b.ok}
                aria-label={`${b.name} (${b.role}) ${HUD_TEXT.budget} ${b.cost}${on && b.ok ? `. ${AGAIN_TEXT.build}` : ''}`}
                aria-description={roadName && [roadName, roadForecast].filter(Boolean).join('. ')}
                title={b.desc}
                data-sfx="none"
                onPointerEnter={(e) => e.pointerType === 'mouse' && setLook(b.kind)}
                onPointerLeave={(e) => e.pointerType === 'mouse' && setLook((l) => (l === b.kind && armed !== b.kind ? null : l))}
                onFocus={() => setLook(b.kind)}
                onBlur={() => setLook((l) => (l === b.kind && armed !== b.kind ? null : l))}
                onClick={() => {
                  if (!roadMenu && firstTouch(b.kind)) {
                    if (!b.ok) fail(b.reason ?? 'budget');
                    return;
                  }
                  if (!b.ok) {
                    fail(b.reason ?? 'budget');
                    return;
                  }
                  if (act(build(w, menu.ri, menu.si, b.kind))) {
                    closeMenus();
                    if (w.waves.started > 0 || isDefenseTutorial(w)) setConstruction(false);
                  }
                }}
              >
                <span className={'def-opt-ic' + (on && b.ok ? ' confirm' : '')}>
                  {on && b.ok ? <><Icon name="check" size={16} /><small>눌러 건설</small></> : model ? <ItemArt id={model} size={36} /> : <Icon name={FAC_ICON[b.kind]} size={24} />}
                </span>
                <span className="def-opt-name">{b.name}</span>
                {roadName && <small className="def-route-name">{roadName}</small>}
                {roadForecast && <small className="def-road-forecast">{roadForecast}</small>}
                <span className="def-opt-cost">
                  {roadMenu && <><span>{HUD_TEXT.build}</span> · </>}{HUD_TEXT.budget} {b.cost}
                </span>
              </button>
            );
          })}
        </div>
      )}
      {menu && opt?.facility && (
        <FacilityCard
          x={menu.x}
          y={menu.y}
          W={W}
          H={H}
          ring={map.current?.rangeBox(menu.ri, menu.si, Math.max(opt.facility.range, opt.upgrade?.range ?? 0), menu.road) ?? null}
          kind={opt.facility.kind}
          model={facilityModel(w.cfg.bonus, opt.facility.kind)}
          name={opt.facility.name}
          level={opt.facility.level}
          line={opt.facility.line}
          up={opt.upgrade}
          armed={armed === 'up'}
          sellValue={opt.sell?.value ?? 0}
          roadName={roadName}
          roadForecast={roadForecast}
          onTapType={(t) => (tapType.current = t)}
          onLook={(on) => setLook((l) => (on ? 'up' : l === 'up' && armed !== 'up' ? null : l))}
          onUpgrade={() => {
            if (!opt.upgrade) return;
            if (firstTouch('up')) {
              if (!opt.upgrade.ok) fail(opt.upgrade.reason ?? 'budget');
              return;
            }
            if (!opt.upgrade.ok) {
              fail(opt.upgrade.reason ?? 'budget');
              return;
            }
            if (act(upgrade(w, menu.ri, menu.si))) setArmed(null);
          }}
          onSell={() => {
            if (act(sell(w, menu.ri, menu.si))) closeMenus();
          }}
          onClose={closeMenus}
        />
      )}

      {/* 손패 · 수호자 · 지도자 */}
      <div className="def-dock">
        <div className="def-team">
          {v.guardians.map((g, gi) => {
            const frac = g.cdMax > 0 ? g.cd / g.cdMax : 0;
            return (
              <div key={g.id} className={`def-guard${g.ready ? ' ready' : ''}${g.away > 0 ? ' away' : ''}${moving === gi ? ' moving' : ''}`}>
                <button
                  className={`def-portrait${practiceSkill && practiceSkill.id === g.id ? ' coach-action' : ''}`}
                  style={{ '--cd': g.away > 0 ? 1 : frac } as CSSProperties}
                  aria-disabled={!g.ready}
                  aria-label={`${g.name} · ${g.skill}. ${g.skillDesc}`}
                  title={`${g.skill} — ${g.skillDesc}`}
                  data-sfx="none"
                  onClick={() => {
                    if (!g.ready) {
                      fail(g.reason ?? 'skillCd');
                      return;
                    }
                    act(castSkill(w, gi));
                  }}
                >
                  <Icon name={GUARD_ICON[g.id]} size={24} />
                  {(g.away > 0 || g.cd > 0) && <span className="def-cd">{Math.ceil(g.away > 0 ? g.away : g.cd)}</span>}
                </button>
                <span className="def-under">{g.skill}</span>
                <button className={`def-move${step === 'move' && moving === null ? ' coach-move' : ''}`} onClick={() => onGuardian(gi)} aria-label={`${g.name} 옮기기`} data-sfx="none">
                  <Icon name="move" size={15} />
                </button>
              </div>
            );
          })}
          {v.leader && (
            <div className={`def-guard def-leader${v.leader.ready ? ' ready' : ''}`}>
              <button
                className="def-portrait"
                style={{ '--cd': v.leader.cdMax > 0 ? v.leader.cd / v.leader.cdMax : 0 } as CSSProperties}
                aria-disabled={!v.leader.ready}
                aria-label={`${HUD_TEXT.leader} · ${v.leader.name}. ${v.leader.desc}${v.leader.why ? ` ${v.leader.why}` : ''}`}
                title={v.leader.why ? `${v.leader.desc}\n${v.leader.why}` : v.leader.desc}
                data-sfx="none"
                onClick={leaderTap}
              >
                <Icon name="flag" size={24} />
                {v.leader.cd > 0 && <span className="def-cd">{Math.ceil(v.leader.cd)}</span>}
                {v.leader.left !== null && <span className="def-left">{v.leader.left}</span>}
              </button>
              <span className="def-under">{v.leader.name}</span>
            </div>
          )}
        </div>
        {activeCards.length > 0 && (
          <div className="def-hand">
            {activeCards.map((c) => (
              <button
                key={c.id}
                className={`def-card k-${c.kind}${c.ready ? ' ready' : ''}${practiceCard && practiceCard.id === c.id ? ' coach-action' : ''}`}
                style={{ '--cd': c.cdMax > 0 ? c.cd / c.cdMax : 0 } as CSSProperties}
                aria-disabled={!c.ready}
                aria-label={`${c.name}. ${c.desc}`}
                title={c.desc}
                data-sfx="none"
                onClick={() => {
                  if (!c.ready) {
                    fail(c.reason ?? 'cardCd');
                    return;
                  }
                  act(playCard(w, c.id));
                }}
              >
                <span className="def-card-ic">
                  <Icon name={CARD_ICON[c.kind]} size={22} />
                  {c.cd > 0 && <span className="def-cd">{Math.ceil(c.cd)}</span>}
                </span>
                <span className="def-under">{c.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {live && !D.verdict && <button
        ref={buildToggle}
        type="button"
        className={`def-build-toggle${step === 'build' && !construction ? ' coach-action' : ''}`}
        aria-pressed={construction}
        aria-label={construction ? `${t('짓기')} · ${t('취소')}` : t('짓기')}
        data-back={construction && !menu ? 'close' : undefined}
        onClick={() => {
          closeMenus();
          setConstruction(on => !on);
        }}
      >
        <Icon name={construction ? 'close' : 'hammer'} size={19} />
        <span>{construction ? '취소' : '짓기'}</span>
      </button>}
      {/* 다음 웨이브 */}
      {live && h.canCall && !D.verdict && (
        <div className="def-next-wrap">
          <button
            className={`def-next${h.wave === 0 ? ' first' : ''}`}
            onClick={() => act(callWaveEarly(w))}
            data-sfx="none"
            aria-label={`${h.wave === 0 ? HUD_TEXT.start : HUD_TEXT.nextWave}, ${HUD_TEXT.budget} +${h.early}`}
          >
            <svg className="def-next-ring" viewBox="0 0 64 64" aria-hidden="true">
              <circle className="track" cx="32" cy="32" r="29" />
              <circle className="prog" cx="32" cy="32" r="29" strokeDasharray={ringC} strokeDashoffset={ringC * (1 - nextFrac)} />
            </svg>
            <Icon name={h.wave === 0 ? 'play' : 'fast'} size={26} />
          </button>
          <span className="def-next-cap">
            <b>{h.wave === 0 ? HUD_TEXT.start : HUD_TEXT.nextWave}</b>
            {h.early > 0 && (
              <span>
                +{h.early} {HUD_TEXT.budget}
              </span>
            )}
          </span>
        </div>
      )}

      {/* 새 위협 (자리는 placeFresh 가 정한다) */}
      {freshCard}

      {/* 직접 따라하기를 연 판에서만 해당 레벨의 길잡이를 띄운다. */}
      {step !== 'done' && (step !== 'actions' || practiceSkill || practiceCard) && moving === null && !menu && !D.verdict && !pickOpen && !pauseOpen && (
        <Coach
          key={step}
          step={step === 'build' ? 0 : step === 'wave' ? 1 : 2}
          text={step === 'build' ? buildCue : step === 'wave' && level.family === 'mixed' && v.fc
            ? forecastCue(v.fc) + (lesson.facility === 'detect' ? ' 대응팀도 지은 뒤 시작을 눌러요.' : ' 준비되면 시작을 눌러요.')
            : step === 'wave' ? lesson.waveCue
            : step === 'move' ? (level.family === 'mixed' ? `이번 판은 ${josa(lesson.mix, '이/가')} 겹쳐요. ` : '') + '수호자 밑의 화살표를 누르고, 적이 지나갈 권역을 찍으세요.'
            : practiceSkill ? t(`‘${practiceSkill.skill}’ 아이콘을 눌러 보세요.`) + ' ' + t(practiceSkill.skillDesc)
            : practiceCard ? t(`‘${practiceCard.name}’ 카드를 눌러 보세요.`) + ' ' + t(practiceCard.desc) : ''}
          anchors={buildAnchors}
          box={root}
          map={map}
          W={W}
          H={H}
          onClose={() => setStep('done')}
        />
      )}

      {/* 규범 고르기 */}
      {pickOpen && (w.combat.offer
        ? <FieldPick level={w.combat.level + 1} world={w} offer={w.combat.offer} practice={isDefenseTutorial(w)} onPick={(id) => act(chooseCombatUpgrade(w, id))} />
        : <NormPick onPick={(id) => act(chooseNorm(w, id))} />)}

      {/* 멈춤 */}
      {pauseOpen && <PauseSheet />}

      {/* 결과 */}
      {D.verdict && showEnd && <ResultPanel v={D.verdict} lost={lostWave(w)} rec={D.record} rewards={D.rewards} />}
    </div>
  );
}

// ───────── 보스 ─────────

/** 보스의 이름 · 체력 · 국면 점 (지난 국면은 흐리게, 지금 국면은 밝게, 막아 둔 다음 국면은 금색 점선) */
function BossBar({ boss }: { boss: { kind: EnemyId; name: string; hp: number; phase: number; sealed: boolean } }) {
  const n = TUNE.phases.length + 1;
  const ph = Math.max(0, Math.min(n - 1, boss.phase));
  const label = `국면 ${ph + 1}/${n}${boss.sealed ? `. ${BOSS_SEALED_TEXT}` : ''}`;
  return (
    <div className={`def-boss f-${ENEMIES[boss.kind].family}`} role="status">
      <Icon name="skull" size={18} />
      <b>{boss.name}</b>
      <span className="def-boss-bar">
        <i style={{ width: `${boss.hp * 100}%` }} />
        {TUNE.phases.map((p) => (
          <em key={p} style={{ left: `${p * 100}%` }} />
        ))}
      </span>
      <span className="def-boss-ph" role="img" aria-label={label} title={label}>
        {Array.from({ length: n }, (_, i) => (
          <i key={i} className={i < ph ? 'done' : i === ph ? 'on' : i === ph + 1 && boss.sealed ? 'sealed' : undefined} />
        ))}
      </span>
    </div>
  );
}

// ───────── 새 위협 안내의 자리 ─────────

const overlapArea = (a: MapBox, b: MapBox): number => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
};

/** 낮은 가로 화면 (defense.css 의 가로 화면 배치와 같은 조건) */
const lowLand = (): boolean => typeof matchMedia === 'function' && matchMedia('(orientation: landscape) and (max-height: 560px)').matches;

/**
 * 새 위협 안내를 둘 곳을 찾는다. 누르는 곳(건설 자리 · 수호자 · 다음 웨이브 단추 · 손패 · 보스 띠)은 가리지 않고,
 * 발원 · 예보 · 알림 띠는 되도록 비켜, 원래 자리에 가까운 곳 (세로: 손패 위 가운데, 발원이 아래쪽이면 위 / 가로: 발원 반대쪽 아래).
 * 자리가 없으면 설명을 접고 다시 찾는다. 그래도 없으면 (확대해서 자리가 화면을 덮을 때) 숨긴다.
 */
function placeFresh(el: HTMLElement, box: HTMLElement, m: DefenseMapHandle | null): void {
  const W = box.clientWidth;
  const H = box.clientHeight;
  const br = box.getBoundingClientRect();
  const rectOf = (q: string): MapBox | null => {
    const n = box.querySelector(q);
    if (!n) return null;
    const r = n.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? { x: r.left - br.left, y: r.top - br.top, w: r.width, h: r.height } : null;
  };
  const ob = m?.obstacles() ?? { hard: [], soft: [] };
  const hard = ob.hard.slice();
  const soft = ob.soft.slice();
  for (const q of ['.def-next-wrap', '.def-build-toggle', '.def-team', '.def-hand', '.def-boss', '.def-fit', '.def-hint']) {
    const b = rectOf(q);
    if (b) hard.push({ x: b.x - 6, y: b.y - 6, w: b.w + 12, h: b.h + 12 });
  }
  // 안전 영역 (노치): CSS 가 scroll-margin 에 적어 둔다 (배치에는 쓰이지 않는 속성)
  const cs = getComputedStyle(el);
  const inset = (s: string): number => parseFloat(s) || 0;
  const top = rectOf('.def-top');
  const x0 = 12 + inset(cs.scrollMarginLeft);
  const x1 = W - 12 - inset(cs.scrollMarginRight);
  const y0 = (top ? top.y + top.h : 0) + 6;
  const y1 = H - 8 - inset(cs.scrollMarginBottom);
  // 알림이 뜨는 띠: 보통은 위 가운데, 낮은 가로 화면은 placeToasts 가 고른 곳 (기본은 아래 가운데)
  const tl = lowLand() ? box.querySelector('.def-toasts') : null;
  if (tl) {
    const tr = tl.getBoundingClientRect();
    const cx = tr.width > 0 ? tr.left - br.left + tr.width / 2 : W / 2;
    soft.push(tl.classList.contains('up') ? { x: cx - 220, y: tr.top - br.top, w: 440, h: 60 } : { x: cx - 220, y: y1 - 50, w: 440, h: 50 });
  } else soft.push({ x: W / 2 - 220, y: y0, w: 440, h: 60 });
  const mid = m?.sourceMid() ?? null;
  const dock = rectOf('.def-dock .def-team');
  for (const compact of [false, true]) {
    el.classList.toggle('compact', compact);
    const cw = el.offsetWidth;
    const ch = el.offsetHeight;
    // 원래 자리
    let px = (W - cw) / 2;
    let py = Math.min(y1, dock && W <= H ? dock.y - 10 : y1) - ch;
    if (W > H) px = mid && mid.x > W / 2 ? x0 : x1 - cw;
    else if (mid && mid.y > H / 2) py = y0 + 64;
    const xs: number[] = [];
    for (let x = x0; x <= x1 - cw; x += 8) xs.push(x);
    xs.push(Math.max(x0, x1 - cw), Math.max(x0, Math.min(x1 - cw, px)));
    let best: { x: number; y: number; s: number } | null = null;
    for (let y = y0; y + ch <= y1; y += 6) {
      for (const x of xs) {
        const b = { x, y, w: cw, h: ch };
        if (hard.some((o) => overlapArea(b, o) > 0)) continue;
        let s = Math.hypot(x - px, y - py);
        for (const o of soft) s += overlapArea(b, o);
        if (!best || s < best.s) best = { x, y, s };
      }
    }
    if (best) {
      el.style.left = `${Math.round(best.x)}px`;
      el.style.top = `${Math.round(best.y)}px`;
      el.style.visibility = '';
      return;
    }
  }
  el.style.visibility = 'hidden';
}

/**
 * 수호자 옮기기 안내의 자리: 위 줄(기본)과 아래 줄(.low, 손패 바로 위 · 가로 화면은 맨 아래)에서
 * 권역 · 건설 자리(눌러야 하는 곳) · 보스 막대 · 단추를 덜 가리고, 그다음 이름표 · 발원 · 예보를 덜 가리는 곳.
 * 같으면 가운데에 가깝고 위인 곳. 좁은 세로 화면(c1-01)에서 위 가운데에 두면 맨 위 권역의 이름을 덮었고,
 * 가로 화면의 보스 판(c1-10)에서 아래 가운데에 두면 발원의 이름과 수를 덮었다.
 */
function placeHint(el: HTMLElement, box: HTMLElement, m: DefenseMapHandle | null): void {
  const W = box.clientWidth;
  const br = box.getBoundingClientRect();
  const rectOf = (n: Element | null): MapBox | null => {
    const r = n?.getBoundingClientRect();
    return r && r.width > 0 && r.height > 0 ? { x: r.left - br.left, y: r.top - br.top, w: r.width, h: r.height } : null;
  };
  const ob = m?.obstacles() ?? { hard: [], soft: [] };
  const hard = ob.hard.slice();
  for (const q of ['.def-boss', '.def-next-wrap', '.def-build-toggle', '.def-team', '.def-hand', '.def-fit']) {
    const b = rectOf(box.querySelector(q));
    if (b) hard.push(b);
  }
  // 안전 영역 (노치): placeFresh 처럼 CSS 가 scroll-margin 에 적어 둔다
  const cs = getComputedStyle(el);
  const x0 = 12 + (parseFloat(cs.scrollMarginLeft) || 0);
  const x1 = W - 12 - (parseFloat(cs.scrollMarginRight) || 0);
  el.style.left = '';
  let best: { low: boolean; cx: number; s: number } | null = null;
  for (const low of [false, true]) {
    el.classList.toggle('low', low);
    const r = rectOf(el);
    if (!r) continue;
    const xs = [W / 2];
    for (let d = 24; d < W / 2; d += 24) xs.push(W / 2 - d, W / 2 + d);
    for (const cx of xs) {
      if (cx !== W / 2 && (cx - r.w / 2 < x0 || cx + r.w / 2 > x1)) continue;
      // 4px 여유: 이름표 첫 글자에 살짝 걸치는 자리도 피한다
      const b = { x: cx - r.w / 2 - 4, y: r.y - 4, w: r.w + 8, h: r.h + 8 };
      let s = Math.abs(cx - W / 2) * 2 + (low ? 1 : 0);
      for (const o of hard) s += overlapArea(b, o) * 8;
      for (const o of ob.soft) s += overlapArea(b, o);
      if (!best || s < best.s) best = { low, cx, s };
    }
  }
  el.classList.toggle('low', !!best?.low);
  // left 50% 에 translate -50% 이므로 left 는 가운데의 x
  if (best && best.cx !== W / 2) el.style.left = `${Math.round(best.cx)}px`;
}

/**
 * 알림 띠의 자리 (낮은 가로 화면만, 세로는 CSS 그대로 위 가운데): 아래 줄(기본)과 위 줄(머리 표시 · 보스 막대 아래)에서
 * 발원 · 이름표 · 예보 · 권역 · 건설 자리 · 단추 · 옮기기 안내를 덜 가리는 곳. 같으면 가운데에 가깝고 아래인 곳.
 * 알림은 비어 있을 때도 자리를 잡아 두므로, 흔한 알림 하나의 크기(300×34)로 견준다.
 * 발원이 아래 가운데에 있는 판(c1-10 의 남부 아프리카)에서 아래 가운데 알림이 발원의 이름을 덮었다.
 */
function placeToasts(el: HTMLElement, box: HTMLElement, m: DefenseMapHandle | null): void {
  el.classList.remove('up');
  el.style.left = '';
  if (!lowLand()) return;
  const W = box.clientWidth;
  const br = box.getBoundingClientRect();
  const rectOf = (n: Element | null): MapBox | null => {
    const r = n?.getBoundingClientRect();
    return r && r.width > 0 && r.height > 0 ? { x: r.left - br.left, y: r.top - br.top, w: r.width, h: r.height } : null;
  };
  const ob = m?.obstacles() ?? { hard: [], soft: [] };
  const hard = ob.hard.slice();
  for (const q of ['.def-boss', '.def-next-wrap', '.def-build-toggle', '.def-team', '.def-hand', '.def-fit', '.def-hint']) {
    const b = rectOf(box.querySelector(q));
    if (b) hard.push(b);
  }
  // 안전 영역 (노치): placeHint 처럼 CSS 가 scroll-margin 에 적어 둔다
  const cs = getComputedStyle(el);
  const x0 = 12 + (parseFloat(cs.scrollMarginLeft) || 0);
  const x1 = W - 12 - (parseFloat(cs.scrollMarginRight) || 0);
  let best: { up: boolean; cx: number; s: number } | null = null;
  for (const up of [false, true]) {
    el.classList.toggle('up', up);
    const r = el.getBoundingClientRect();
    const tw = Math.min(300, r.width);
    const th = 34;
    // 비어 있으면 높이가 0: 아래 줄은 아래 끝에서, 위 줄은 위 끝에서 잰다
    const y = up ? r.top - br.top : r.bottom - br.top - th;
    const xs = [W / 2];
    for (let d = 24; d < W / 2; d += 24) xs.push(W / 2 - d, W / 2 + d);
    for (const cx of xs) {
      // 옆으로 옮겨도 가장 긴 알림(띠 너비)까지 화면 안에 든다
      if (cx !== W / 2 && (cx - r.width / 2 < x0 || cx + r.width / 2 > x1)) continue;
      const b = { x: cx - tw / 2 - 4, y: y - 4, w: tw + 8, h: th + 8 };
      let s = Math.abs(cx - W / 2) * 2 + (up ? 1 : 0);
      for (const o of hard) s += overlapArea(b, o) * 8;
      for (const o of ob.soft) s += overlapArea(b, o);
      if (!best || s < best.s) best = { up, cx, s };
    }
  }
  el.classList.toggle('up', !!best?.up);
  if (best && best.cx !== W / 2) el.style.left = `${Math.round(best.cx)}px`;
}

// ───────── 지은 시설 ─────────

function FacilityCard(p: {
  x: number;
  y: number;
  W: number;
  H: number;
  /** 사거리 원을 감싸는 네모 (강화하면 넓어질 원까지). 카드가 이것을 되도록 가리지 않는다 */
  ring: MapBox | null;
  kind: FacilityId;
  model: FacilityModelId | null;
  name: string;
  level: 1 | 2 | 3;
  line: string;
  up: { level: 2 | 3; cost: number; line: string; ok: boolean; reason: Reason | null } | null;
  /** 터치로 강화를 한 번 눌렀다 (한 번 더 누르면 올린다) */
  armed: boolean;
  sellValue: number;
  roadName?: string;
  roadForecast?: string;
  onTapType: (t: string) => void;
  /** 강화를 미리 본다 (사거리) */
  onLook: (on: boolean) => void;
  onUpgrade: () => void;
  onSell: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const maxed = p.up === null;
  const R = p.ring;
  /*
   * 자리를 고른다. 후보는 자리 곁 넷(위 · 아래 · 오른쪽 · 왼쪽, 26px 떨어져)과 사거리 원 바깥 넷.
   * 화면(머리 표시 아래)에 다 들어가는 후보 가운데 사거리 원을 가장 덜 가리는 곳, 같으면 자리에 가깝고 앞 순번인 곳.
   * 가로 화면은 위아래가 좁아 자리 곁에 두면 제 사거리 원(강화 미리 보기의 금색 원까지)을 덮었다.
   */
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const cw = el.offsetWidth;
    const ch = el.offsetHeight;
    const top = (el.parentElement?.querySelector('.def-top')?.getBoundingClientRect().bottom ?? 56) + 6;
    const bottom = p.H - 8;
    const gap = 26;
    const midL = clamp(p.x - cw / 2, 8, p.W - cw - 8);
    const sideT = clamp(p.y - ch / 2, top, bottom - ch);
    const cand = [
      { l: midL, t: p.y - gap - ch },
      { l: midL, t: p.y + gap },
      { l: p.x + gap, t: sideT },
      { l: p.x - gap - cw, t: sideT },
    ];
    if (R) {
      cand.push(
        { l: midL, t: R.y - 8 - ch },
        { l: midL, t: R.y + R.h + 8 },
        { l: R.x + R.w + 8, t: sideT },
        { l: R.x - 8 - cw, t: sideT },
      );
    }
    let best: { l: number; t: number } | null = null;
    let bs = Infinity;
    for (let k = 0; k < cand.length; k++) {
      const c = cand[k];
      if (c.l < 8 || c.l + cw > p.W - 8 || c.t < top || c.t + ch > bottom) continue;
      const box = { x: c.l, y: c.t, w: cw, h: ch };
      const s = (R ? overlapArea(box, R) : 0) + Math.hypot(c.l + cw / 2 - p.x, c.t + ch / 2 - p.y) * 0.25 + k;
      if (s < bs) {
        bs = s;
        best = c;
      }
    }
    // 어디에도 다 들어가지 않으면(아주 좁은 화면) 전처럼 옆에 붙이고 화면 안으로 당긴다
    const at = best ?? { l: clamp(p.x + gap + cw <= p.W - 8 ? p.x + gap : p.x - gap - cw, 8, p.W - cw - 8), t: sideT };
    el.style.left = `${Math.round(at.l)}px`;
    el.style.top = `${Math.round(at.t)}px`;
  }, [p.x, p.y, p.W, p.H, p.level, p.model, maxed, R?.x, R?.y, R?.w, R?.h]);
  return (
    <section className="def-fac" ref={ref} role="dialog" aria-label={p.name} onPointerDown={(e) => p.onTapType(e.pointerType)}>
      <header>
        <span className="def-fac-ic">
            {p.model ? <ItemArt id={p.model} size={34} /> : <Icon name={FAC_ICON[p.kind]} size={20} />}
        </span>
        <span className="def-fac-title">
          <b>{p.name}</b>
          <small>
            {FACILITY_ROLE[p.kind]} · {p.level}
            {HUD_TEXT.level}
          </small>
        </span>
        <button className="icon-btn small" onClick={p.onClose} aria-label="닫기" data-back="close">
          <Icon name="close" size={16} />
        </button>
      </header>
      {p.roadName && <p className="def-route-name">{p.roadName}</p>}
      {p.roadForecast && <p className="def-road-forecast">{p.roadForecast}</p>}
      {p.model && <p className="def-fac-tactic">{FACILITY_MODELS[p.model].detail}</p>}
      <p className="def-fac-line">{p.line}</p>
      {p.up ? (
        <button
          className={`def-fac-btn up${p.up.ok ? '' : ' off'}${p.armed ? ' armed' : ''}`}
          aria-disabled={!p.up.ok}
          aria-description={p.armed ? AGAIN_TEXT.up : undefined}
          onClick={p.onUpgrade}
          onPointerEnter={(e) => e.pointerType === 'mouse' && p.onLook(true)}
          onPointerLeave={(e) => e.pointerType === 'mouse' && p.onLook(false)}
          onFocus={() => p.onLook(true)}
          onBlur={() => p.onLook(false)}
          data-sfx="none"
        >
          <Icon name={p.armed ? 'check' : 'upgrade'} size={18} />
          <span>
            <b>
              {HUD_TEXT.upgrade} · {p.up.level}
              {HUD_TEXT.level}
            </b>
            <small>{p.up.line}</small>
          </span>
          <em>
            {HUD_TEXT.budget} {p.up.cost}
          </em>
        </button>
      ) : (
        <p className="def-fac-max">{REASON_TEXT.maxLevel}</p>
      )}
      <button className="def-fac-btn sell" onClick={p.onSell} data-sfx="none">
        <Icon name="coin" size={18} />
        <span>
          <b>{HUD_TEXT.sell}</b>
        </span>
        <em role="img" aria-label={`${HUD_TEXT.budget} +${p.sellValue}`} title={`${HUD_TEXT.budget} +${p.sellValue}`}>
          +{p.sellValue}
        </em>
      </button>
    </section>
  );
}

// ───────── 규범 ─────────

function NormPick({ onPick }: { onPick: (id: Parameters<typeof chooseNorm>[1]) => void }) {
  const w = D.world;
  const nv = w ? normView(w) : null;
  if (!nv?.offer) return null;
  return (
    <div className="def-modal">
      <section className="def-norms" role="dialog" aria-label={HUD_TEXT.pickNorm}>
        <h2>{HUD_TEXT.pickNorm}</h2>
        <p className="dim">{HUD_TEXT.paused}</p>
        <div className="def-norm-list">
          {nv.offer.map((n) => (
            <button key={n.id} className="def-norm" data-sfx="confirm" onClick={() => onPick(n.id)}>
              <b>{n.name}</b>
              <span>{n.good}</span>
              {n.cost && <small>{n.cost}</small>}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

// ───────── 멈춤 ─────────

function PauseSheet() {
  const [ask, setAsk] = useState<null | 'quit' | 'restart'>(null);
  const [settings, setSettings] = useState(false);
  const w = D.world;
  const v = D.view;
  if (!w || !v) return null;
  if (settings) return <SettingsSheet onClose={() => setSettings(false)} />;
  const passive = v.cards.filter((c) => !c.active);
  const picked = normView(w).picked;
  const lv = LEVEL[w.cfg.level];
  return (
    <div className="scrim def-scrim" onClick={() => setPaused(false)}>
      <section className="sheet sheet-center def-pausesheet" role="dialog" aria-label="일시 정지" onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <h2>일시 정지</h2>
          <button className="icon-btn" onClick={() => setPaused(false)} aria-label="닫기" data-back="close">
            <Icon name="close" />
          </button>
        </header>
        <div className="sheet-body">
          <p className="def-pause-lv">
            {lv.chapter}-{lv.index} {lv.name}
            {w.cfg.hard && <em className="def-hard">{HUD_TEXT.hard}</em>}
          </p>
          {ask ? (
            <div className="def-ask">
              <p>{ask === 'quit' ? '그만두면 이번 판은 기록되지 않습니다.' : '처음부터 다시 시작합니다.'}</p>
              <div className="def-ask-row">
                <button className="btn" onClick={() => setAsk(null)} data-back="step">
                  취소
                </button>
                <button className={`btn ${ask === 'quit' ? 'e-danger' : 'primary hum'}`} onClick={ask === 'quit' ? quitDefense : restartDefense}>
                  {ask === 'quit' ? '그만두기' : '다시 시작'}
                </button>
              </div>
            </div>
          ) : (
            <div className="def-pause-btns">
              <button className="btn primary hum big" onClick={() => setPaused(false)}>
                <Icon name="play" /> 계속
              </button>
              <button className="btn" onClick={() => setAsk('restart')}>
                <Icon name="replay" /> 다시 시작
              </button>
              <button className="btn" onClick={() => setAsk('quit')}>
                <Icon name="home" /> 그만두기
              </button>
            </div>
          )}
            <details className="def-controls-help">
              <summary>하단 버튼 사용법</summary>
              <ul className="def-list">
                <li><Icon name="move" size={19} /><span><b>수호자 이동</b><small>화살표를 누른 뒤 지킬 권역을 찍으세요.</small></span></li>
                {v.guardians.map(g => <li key={g.id}><Icon name={GUARD_ICON[g.id]} size={19}/><span><b>{g.skill}</b><small>{g.skillDesc}</small></span></li>)}
                {v.leader && <li><Icon name="flag" size={19}/><span><b>{v.leader.name}</b><small>{v.leader.desc}</small></span></li>}
                {v.cards.filter(c => c.active).map(c => <li key={c.id}><Icon name={CARD_ICON[c.kind]} size={19}/><span><b>{c.name}</b><small>{c.desc}</small></span></li>)}
              </ul>
            </details>
            <FieldPicks world={w} />
          {passive.length > 0 && (
            <>
              <h3 className="sheet-sub">{HUD_TEXT.cards}</h3>
              <ul className="def-list">
                {passive.map((c) => (
                  <li key={c.id}>
                    <Icon name={CARD_ICON[c.kind]} size={18} />
                    <span>
                      <b>{c.name}</b>
                      <small>{c.desc}</small>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {picked.length > 0 && (
            <>
              <h3 className="sheet-sub">{HUD_TEXT.norms}</h3>
              <ul className="def-list">
                {picked.map((n) => (
                  <li key={n.id}>
                    <Icon name="pillars" size={18} />
                    <span>
                      <b>{n.name}</b>
                      <small>{n.good}</small>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button className="def-settings-link" onClick={() => setSettings(true)}>
            <Icon name="settings" size={18} /> 화면과 소리
          </button>
        </div>
      </section>
    </div>
  );
}

// ───────── 결과 ─────────

function LeakedEnemy({ kind }: { kind: EnemyId }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const c = el?.getContext('2d');
    if (!c || !el) return;
    c.clearRect(0, 0, el.width, el.height);
    drawEnemy(c, kind, 22, 22, 13, 0, 0, getComputedStyle(el).color, '#101b28', '#233247', true);
  }, [kind]);
  return <canvas ref={ref} className={'leaked-enemy f-' + ENEMIES[kind].family} width={44} height={44} aria-hidden="true" />;
}

function ResultPanel({ v, lost, rec, rewards }: { v: DefVerdict; lost: number | null; rec: DefRecordResult | null; rewards: RewardLine[] | null }) {
  const instant = reduced();
  const [k, setK] = useState<number>(instant ? v.stars : 0);
  const next = v.win ? nextDefenseLevel() : null;
  const report = v.leakReport;
  const path = report && levelMapView(v.level).routes[report.route]?.nodes.map(n => n.name).join(' → ');
  useEffect(() => {
    if (!v.win) sfx('lose');
  }, []);
  useEffect(() => {
    if (!v.win) return;
    if (k >= v.stars) {
      const id = setTimeout(() => sfx('win'), 240);
      return () => clearTimeout(id);
    }
    const id = setTimeout(
      () => {
        sfx('star', { pitch: 1 + k * 0.12 });
        setK(k + 1);
      },
      k === 0 ? 600 : 430,
    );
    return () => clearTimeout(id);
  }, [k]);
  return (
    <div className="def-modal def-result-wrap">
      <section className={`def-result${v.win ? ' win' : ' lose'}`} role="dialog" aria-label={resultTitle(v)}>
        <h2>{resultTitle(v)}</h2>
        <div className="def-stars" aria-label={`${HUD_TEXT.stars} ${v.stars}`}>
          {[0, 1, 2].map((i) => (
            <i key={i} className={i < k ? 'on' : ''} />
          ))}
        </div>
        <p className="def-result-line">{resultLine(v, lost)}</p>
        <dl className="def-result-stats">
          <div>
            <dt>남은 {HUD_TEXT.trust}</dt>
            <dd>{Math.round(v.trust)}</dd>
          </div>
          <div>
            <dt>막은 위협</dt>
            <dd>{v.kills}</dd>
          </div>
          <div>
            <dt>놓침</dt>
            <dd>{v.leaks}</dd>
          </div>
        </dl>
        {report && path && <p className="def-leak-report">
          <strong>{report.tiedRoute ? '놓침 공동 1위 경로' : '놓침이 가장 많았던 경로'}</strong>
          <span>{path}</span><b>×{report.count}</b>
          <span className="def-leak-group"><LeakedEnemy kind={report.enemy} />{ENEMY_NAME[report.enemy]} <b>×{report.enemyCount}</b></span>
          {report.tiedEnemy && <small>적 종류 공동 1위</small>}
        </p>}
        {(rec?.unlocked || rec?.hardOpened) && (
          <div className="def-unlocks">
            {rec.unlocked && (
              <p>
                <Icon name="lock" size={16} /> 다음 레벨이 열렸습니다
              </p>
            )}
            {rec.hardOpened && (
              <p>
                <Icon name="star" size={16} /> 어려움 난이도가 열렸습니다
              </p>
            )}
          </div>
        )}
        {rewards && rewards.length > 0 && (
          <div className="def-rewards">
            <RewardList lines={rewards} title="받은 보상" onOpenSupply={() => { quitDefense(); setTab('supply'); }} />
            <PackUnlockLine rewards={rewards} />
          </div>
        )}
        {D.world && D.world.combat.picked.length > 0 && <details className="def-controls-help">
          <summary>이번 전투에서 고른 강화</summary>
          <FieldPicks world={D.world} heading={false} />
        </details>}
        <div className="def-result-btns">
          {next && (
            <button className="btn primary big" onClick={nextDefense}>
              다음 레벨 <Icon name="next" />
            </button>
          )}
          <button className={`btn${next ? '' : ' primary big'}`} onClick={restartDefense}>
            <Icon name="replay" /> 다시
          </button>
          <button className="btn" onClick={quitDefense} data-back="up">
            <Icon name="menu" /> 레벨 목록
          </button>
        </div>
      </section>
    </div>
  );
}

// ───────── 길잡이 ─────────

/** 첫 길잡이가 가리킬 자리 후보: 위협이 처음 지나는 권역의 자리들 (첫 자리부터) */
function controlAnchor(control: HTMLElement | null, root: HTMLElement | null): { x: number; y: number }[] {
  if (!control || !root) return [];
  const b = control.getBoundingClientRect();
  const r = root.getBoundingClientRect();
  return [{ x: b.left - r.left + b.width / 2, y: b.top - r.top + b.height / 2 }];
}

function coachSites(levelId: string, m: DefenseMapHandle | null): { x: number; y: number }[] {
  if (!m) return [];
  const mv = levelMapView(levelId);
  const first = mv.routes[0]?.nodes[1]?.id;
  const ri = Math.max(0, mv.regions.findIndex((r) => r.id === first));
  const out: { x: number; y: number }[] = [];
  (mv.regions[ri]?.sites ?? []).forEach((_, si) => {
    const p = m.siteXY(ri, si);
    if (p) out.push(p);
  });
  return out;
}

type CoachSide = 'above' | 'below' | 'left' | 'right';
const COACH_SIDES: CoachSide[] = ['above', 'below', 'left', 'right'];
/** 같은 값이면 위 → 아래 → 옆 (글이 가로로 길어 위아래가 읽기 쉽다) */
const COACH_SIDE_COST: Record<CoachSide, number> = { above: 0, below: 10, left: 20, right: 20 };
/** 자리 중심에서 말풍선 가장자리까지. 화살표 끝이 자리 아이콘 바로 곁에 온다 */
const COACH_GAP = 30;
/** 화살표는 말풍선 끝(둥근 모서리)에서 이만큼 안쪽에 둔다 */
const COACH_END = 22;
/** 옆이 좁으면 이 폭까지 줄여 두 줄로 접는다 */
const COACH_MIN_W = 160;
/** 말풍선에서 누르기를 받는 곳은 닫기 단추뿐: 단추가 누르는 곳에 걸리면 말풍선 겹침(8) 위에 이만큼 더 센다 */
const COACH_CLOSE_COST = 32;

/**
 * 첫 길잡이(빈 자리를 누르라는 말)의 자리: 가리키는 자리의 위 · 아래 · 왼쪽 · 오른쪽 가운데 건설 자리 · 수호자
 * (누르는 곳)를 덜 가리고, 그다음 이름표 · 발원을 덜 가리는 곳 (placeHint 처럼 점수로 고른다).
 * 화살표는 늘 그 자리를 가리키고 말풍선은 화면 안에 든다. 옆자리가 좁으면 폭을 줄여 두 줄로 접는다.
 * 위아래 30px 로만 두었을 때 c1-01 의 가로 화면(812×375)에서는 수호자와 서아프리카 자리 둘을,
 * 세로 화면(375×812)에서는 북아프리카 자리 하나를 덮고 그 자리를 누른 것을 가져갔다.
 * 후보 자리(anchors)는 앞에서부터 보아, 누르는 곳을 하나도 가리지 않고 둘 수 있는 첫 자리를 가리킨다.
 * 360px 폭 세로 화면에서는 첫 자리 사방에 다른 자리 · 수호자가 붙어 있어 어디에 두어도 하나를 덮거나
 * 닫기 단추가 옆 자리를 누른 것을 가져갔다. 어느 자리도 깨끗하지 않으면 점수가 가장 낮은 곳.
 */
function placeCoach(el: HTMLElement, box: HTMLElement, m: DefenseMapHandle | null, anchors: { x: number; y: number }[]): void {
  const W = box.clientWidth;
  const H = box.clientHeight;
  const br = box.getBoundingClientRect();
  const rectOf = (q: string): MapBox | null => {
    const r = box.querySelector(q)?.getBoundingClientRect();
    return r && r.width > 0 && r.height > 0 ? { x: r.left - br.left, y: r.top - br.top, w: r.width, h: r.height } : null;
  };
  const ob = m?.obstacles() ?? { hard: [], soft: [] };
  const hard = ob.hard.slice();
  for (const q of ['.def-boss', '.def-next-wrap', '.def-build-toggle', '.def-team', '.def-hand', '.def-fit']) {
    const b = rectOf(q);
    if (b) hard.push(b);
  }
  // 안전 영역 (노치): placeFresh 처럼 CSS 가 scroll-margin 에 적어 둔다
  const cs = getComputedStyle(el);
  const x0 = 12 + (parseFloat(cs.scrollMarginLeft) || 0);
  const x1 = W - 12 - (parseFloat(cs.scrollMarginRight) || 0);
  const top = rectOf('.def-top');
  const y0 = (top ? top.y + top.h : 0) + 6;
  const y1 = H - 8 - (parseFloat(cs.scrollMarginBottom) || 0);
  const full = Math.max(0, Math.min(260, x1 - x0));
  const btn = el.querySelector<HTMLElement>('.icon-btn');
  type Spot = { a: { x: number; y: number }; side: CoachSide; x: number; y: number; w: number; h: number; s: number; clean: boolean };
  const found: (Spot | null)[] = anchors.map(() => null);
  for (let w = full; w >= Math.min(full, COACH_MIN_W); w -= 20) {
    el.style.width = `${w}px`;
    const h = el.offsetHeight;
    // 닫기 단추의 자리 (말풍선 안, 폭에 따라 줄 수가 바뀌면 같이 움직인다)
    const cb = btn ? { x: btn.offsetLeft, y: btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight } : null;
    anchors.forEach((a, k) => {
      for (const side of COACH_SIDES) {
        const across = side === 'above' || side === 'below';
        // 가리키는 쪽 가장자리는 자리에서 COACH_GAP 만큼 떨어진 곳에 고정, 다른 축으로는 화살표가 닿는 범위에서 밀어 본다
        const at = side === 'above' ? a.y - COACH_GAP - h : side === 'below' ? a.y + COACH_GAP : side === 'left' ? a.x - COACH_GAP - w : a.x + COACH_GAP;
        if (across ? at < y0 || at + h > y1 : at < x0 || at + w > x1) continue;
        const len = across ? w : h;
        const aim = across ? a.x : a.y;
        const lo = Math.max(across ? x0 : y0, aim - len + COACH_END);
        const hi = Math.min((across ? x1 : y1) - len, aim - COACH_END);
        if (lo > hi) continue;
        const slide = [clamp(aim - len / 2, lo, hi), hi];
        for (let t = lo; t < hi; t += 4) slide.push(t);
        for (const t of slide) {
          const b = across ? { x: t, y: at, w, h } : { x: at, y: t, w, h };
          let s = COACH_SIDE_COST[side] + (full - w) * 2 + Math.abs(t - (aim - len / 2)) * 0.25;
          let covered = 0;
          for (const o of hard) covered += overlapArea(b, o);
          s += covered * 8;
          if (cb) for (const o of hard) s += overlapArea({ x: b.x + cb.x, y: b.y + cb.y, w: cb.w, h: cb.h }, o) * COACH_CLOSE_COST;
          for (const o of ob.soft) s += overlapArea(b, o);
          const prev = found[k];
          if (!prev || s < prev.s) found[k] = { a, side, x: b.x, y: b.y, w, h, s, clean: covered === 0 };
        }
      }
    });
  }
  // 앞 자리부터 보아 누르는 곳을 하나도 가리지 않는 첫 자리, 그런 자리가 없으면 점수가 가장 낮은 자리
  let best: Spot | null = found.find((f) => f?.clean) ?? null;
  if (!best) for (const f of found) if (f && (!best || f.s < best.s)) best = f;
  el.style.visibility = '';
  if (!best) {
    // 확대한 지도를 옮겨 자리가 모두 화면 밖으로 나가면 가리킬 곳이 없다: 숨겼다가 지도가 돌아오면 다시 띄운다
    const a = anchors.find((p) => p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1);
    if (!a) {
      el.style.visibility = 'hidden';
      return;
    }
    // 자리가 화면 끝에 붙어 어느 쪽에도 다 들지 않으면 위나 아래에 두고 화면 안으로 당긴다
    el.style.width = `${full}px`;
    const h = el.offsetHeight;
    const up = a.y - COACH_GAP - h >= y0;
    const y = clamp(up ? a.y - COACH_GAP - h : a.y + COACH_GAP, y0, y1 - h);
    best = { a, side: up ? 'above' : 'below', x: clamp(a.x - full / 2, x0, x1 - full), y, w: full, h, s: 0, clean: false };
  }
  const { a } = best;
  const x = Math.round(best.x);
  const y = Math.round(best.y);
  el.style.width = `${best.w}px`;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.style.setProperty('--ax', `${Math.round(clamp(a.x - x, COACH_END, best.w - COACH_END))}px`);
  el.style.setProperty('--ay', `${Math.round(clamp(a.y - y, COACH_END, best.h - COACH_END))}px`);
  for (const k of COACH_SIDES) el.classList.toggle(k, k === best.side);
}

/**
 * 둘째 · 셋째 길잡이는 CSS 가 자리를 잡는다 (다음 웨이브 단추 · 수호자 곁). 휴대폰 세로에서는 그 자리가 발원 · 이름표에 걸리기도 한다
 * (360×640 의 c1-01: 셋째 말풍선이 남부 아프리카 발원과 이름을 반쯤 덮었다). 걸리면 폭을 20px 씩 줄여 가장 덜 덮는 폭을 쓴다.
 * 말풍선은 화살표 쪽 모서리에 붙어 있어 폭을 줄여도 화살표는 제자리다
 */
function fitCoach(el: HTMLElement, m: DefenseMapHandle | null): void {
  el.style.width = '';
  const ob = m?.obstacles() ?? { hard: [], soft: [] };
  const cost = (): number => {
    const b = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
    let s = 0;
    for (const o of ob.hard) s += overlapArea(b, o) * 8;
    for (const o of ob.soft) s += overlapArea(b, o);
    return s;
  };
  let best = cost();
  let bestW = 0;
  for (let w = el.offsetWidth - 20; best > 0 && w >= COACH_MIN_W; w -= 20) {
    el.style.width = `${w}px`;
    const s = cost();
    if (s < best) {
      best = s;
      bestW = w;
    }
  }
  el.style.width = bestW ? `${bestW}px` : '';
}

/** 길잡이 말풍선. 첫 단계는 placeCoach 가 자리를 잡고, 둘째 · 셋째는 CSS 자리 (다음 웨이브 단추 · 수호자 곁, 걸리면 fitCoach 가 폭을 줄인다) */
function Coach({
  step,
  text,
  anchors,
  box,
  map,
  W,
  H,
  onClose,
}: {
  step: number;
  text: string;
  anchors: { x: number; y: number }[];
  box: RefObject<HTMLElement>;
  map: RefObject<DefenseMapHandle>;
  W: number;
  H: number;
  onClose: () => void;
}) {
  const el = useRef<HTMLDivElement>(null);
  const at = anchors.map((p) => `${p.x},${p.y}`).join(' ');
  useLayoutEffect(() => {
    if (!el.current) return;
    if (step !== 0) fitCoach(el.current, map.current);
    else if (anchors.length && box.current) placeCoach(el.current, box.current, map.current, anchors);
  }, [step, at, W, H]);
  if (step === 0 && !anchors.length) return null;
  // 글에는 누를 것이 없다: 말풍선을 누르면 아래 지도에 닿는다 (닫기 단추만 받는다, defense.css)
  return (
    <div className={`def-coach c${step}`} ref={el} role="note">
      <span>{text}</span>
      <button className="icon-btn small" onClick={onClose} aria-label="길잡이 닫기">
        <Icon name="close" size={16} />
      </button>
    </div>
  );
}
