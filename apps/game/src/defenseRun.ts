import { useSyncExternalStore } from 'react';
import {
  ENEMY_NAME,
  LEVEL,
  cardViews,
  combatPaused,
  createDefense,
  defHud,
  defStep,
  enemyViews,
  facilityModel,
  forecast,
  guardianViews,
  judgeDefense,
  leaderView,
  nextLevel,
} from '@lr/defense';
import type {
  CardView,
  DefEvent,
  DefHud,
  DefVerdict,
  DefWorld,
  EnemyId,
  GuardianView,
  LeaderView,
  WaveForecast,
} from '@lr/defense';
import type { RewardLine } from '@lr/meta';
import { resetIntensity, setIntensity, sfx, stinger } from './audio';
import { knowledge } from './codex';
import { backToSurvive, isHardOpen, isOpen, recordDefense, selectLevel } from './defenseStore';
import type { DefRecordResult } from './defenseStore';
import { defenseRewards, metaBonus } from './metaStore';
import { S, touch } from './session';

/**
 * 살아남기 한 판의 세션. 판의 상태(DefWorld)는 코어가 제자리에서 바꾼다.
 *
 * 고리는 하나다: 판 화면이 떠 있는 동안 requestAnimationFrame 이 판을 돌리고(defStep),
 * 새 사건을 소리·효과로 바꾸고, 지도를 그린다(setDefDraw 로 맡긴 함수).
 * React 머리 표시는 1초에 8번까지만, 또는 사건이 있을 때만 다시 그린다 (useDefense).
 */
export interface DefRun {
  world: DefWorld | null;
  speed: 1 | 2 | 3;
  /** 플레이어가 멈춤 (멈춤 창이 열려 있다) */
  paused: boolean;
  /** 화면이 잠시 붙잡음 (길잡이 등). 비트 묶음, 0 이면 흐른다 */
  hold: number;
  level: string;
  hard: boolean;
  /** 판이 끝나면 한 번 채운다 */
  verdict: DefVerdict | null;
  record: DefRecordResult | null;
  /** 판이 끝나며 받은 보상 (한 판에 한 번) */
  rewards: RewardLine[] | null;
  /** 판 번호 (새 판마다 오른다) */
  run: number;
  /** 머리 표시가 읽는 값 (고리가 채운다) */
  view: DefView | null;
}

export interface DefBoss {
  kind: EnemyId;
  name: string;
  /** 남은 체력 0..1 */
  hp: number;
  /** 0..2 */
  phase: number;
  /** 다음 국면의 능력을 보스 봉쇄로 막아 두었다 */
  sealed: boolean;
}

export interface DefView {
  hud: DefHud;
  cards: CardView[];
  guardians: GuardianView[];
  leader: LeaderView | null;
  fc: WaveForecast | null;
  boss: DefBoss | null;
}

export const D: DefRun = {
  world: null,
  speed: 1,
  paused: false,
  hold: 0,
  level: '',
  hard: false,
  verdict: null,
  record: null,
  rewards: null,
  run: 0,
  view: null,
};

/** 붙잡는 까닭 (비트) */
export const HOLD_COACH = 1;

// ───────── 머리 표시 구독 ─────────

let hudVer = 0;
const hudFns = new Set<() => void>();
const subHud = (fn: () => void): (() => void) => {
  hudFns.add(fn);
  return () => {
    hudFns.delete(fn);
  };
};

function emitHud(): void {
  hudVer++;
  for (const fn of hudFns) fn();
}

/** 머리 표시를 구독한다. 돌려주는 숫자는 바뀔 때마다 오른다 */
export function useDefense(): number {
  return useSyncExternalStore(subHud, () => hudVer);
}

let dirty = false;
/** 다음 프레임에 머리 표시를 새로 잰다 (명령을 내린 뒤 등) */
export function bumpDefense(): void {
  dirty = true;
  if (!raf) flush();
}

/** 머리 표시의 보스 띠: 살아 있는 첫 보스 (숨어 있어도). 국면은 조회(enemyViews)가 준다 */
function bossOf(w: DefWorld, alive: boolean): DefBoss | null {
  if (!alive) return null;
  for (const e of enemyViews(w, 0, true)) {
    if (!e.boss) continue;
    return { kind: e.kind, name: ENEMY_NAME[e.kind], hp: e.hp, phase: e.phase, sealed: e.phaseSealed };
  }
  return null;
}

function measure(w: DefWorld): DefView {
  const hud = defHud(w);
  return {
    hud,
    cards: cardViews(w),
    guardians: guardianViews(w, 0),
    leader: leaderView(w),
    fc: forecast(w),
    boss: bossOf(w, hud.bossAlive),
  };
}

function flush(): void {
  const w = D.world;
  dirty = false;
  if (!w) return;
  D.view = measure(w);
  hudAt = performance.now();
  // 긴장도: 보이는 위협 · 보스 · 낮은 신뢰
  const h = D.view.hud;
  if (!h.ended) setIntensity(0.14 + Math.min(1, h.visible / 45) * 0.46 + (h.bossAlive ? 0.24 : 0) + (h.trust < 40 ? 0.12 : 0));
  emitHud();
}

// ───────── 사건 · 그리기 구독 ─────────

type EvFn = (e: DefEvent) => void;
const evFns = new Set<EvFn>();

/** 판의 사건을 받는다 (효과·알림). 돌려주는 함수로 끊는다 */
export function onDefEvent(fn: EvFn): () => void {
  evFns.add(fn);
  return () => {
    evFns.delete(fn);
  };
}

/** 지도 그리기. now = 프레임 시각(ms), ticks = 이번 프레임에 돈 틱 수 */
export type DrawFn = (now: number, ticks: number) => void;
let drawFn: DrawFn | null = null;
export function setDefDraw(fn: DrawFn | null): void {
  drawFn = fn;
}

// ───────── 판 열기 · 닫기 ─────────

/** 레벨을 열고 판 화면으로 간다. 멸망 설계에서 찾은 취약점이 카드를 열고, 강화한 장비 · 인물이 판에 들어간다 */
export function startDefense(level: string, hard: boolean): void {
  const { found, evidence } = knowledge();
  D.world = createDefense({
    level,
    hard,
    seed: (Math.random() * 2 ** 31) >>> 0,
    found,
    evidence,
    bonus: metaBonus(),
  });
  D.level = level;
  D.hard = hard;
  D.speed = 1;
  D.paused = false;
  D.hold = 0;
  D.verdict = null;
  D.record = null;
  D.rewards = null;
  D.run++;
  seq = 0;
  D.view = measure(D.world);
  resetIntensity(0.14);
  S.screen = 'defense';
  touch();
  emitHud();
}

/** 같은 레벨을 처음부터 */
export function restartDefense(): void {
  if (D.level) startDefense(D.level, D.hard);
}

/** 다음 레벨 (없거나 닫혀 있으면 null) */
export function nextDefenseLevel(): string | null {
  const id = D.level ? nextLevel(D.level) : null;
  return id && LEVEL[id] && isOpen(id) ? id : null;
}

/** 다음 레벨로 바로 간다. 어려움으로 하던 판이면 열려 있을 때 어려움으로 */
export function nextDefense(): void {
  const id = nextDefenseLevel();
  if (!id) return;
  const hard = D.hard && isHardOpen(id);
  selectLevel(id);
  startDefense(id, hard);
}

/** 판을 버리고 레벨 목록으로 (끝나지 않은 판은 기록하지 않는다) */
export function quitDefense(): void {
  D.world = null;
  D.view = null;
  D.rewards = null;
  D.paused = false;
  D.hold = 0;
  resetIntensity(0);
  backToSurvive();
}

// ───────── 멈춤 · 배속 ─────────

export function setPaused(on: boolean): void {
  if (D.paused === on) return;
  D.paused = on;
  bumpDefense();
}

export function togglePause(): void {
  setPaused(!D.paused);
}

export function setSpeed(v: 1 | 2 | 3): void {
  if (D.speed === v) return;
  D.speed = v;
  bumpDefense();
}

/** 1× → 2× → 3× → 1× */
export function cycleSpeed(): void {
  setSpeed(D.speed === 1 ? 2 : D.speed === 2 ? 3 : 1);
}

export function setHold(bit: number, on: boolean): void {
  const next = on ? D.hold | bit : D.hold & ~bit;
  if (next === D.hold) return;
  D.hold = next;
  bumpDefense();
}

/** 판이 지금 흐르는가 */
export function running(): boolean {
  const w = D.world;
  return !!w && !w.ended && !combatPaused(w) && !D.paused && D.hold === 0 && S.screen === 'defense';
}

// ───────── 사건 → 소리 ─────────

let seq = 0;

/** 머리 표시를 바로 새로 재야 하는 사건 */
const DISCRETE: Partial<Record<DefEvent['type'], true>> = {
  build: true,
  upgrade: true,
  sell: true,
  leak: true,
  waveStart: true,
  waveClear: true,
  bossPhase: true,
  pick: true,
  combatOffer: true,
  combatUpgrade: true,
  norm: true,
  card: true,
  skill: true,
  away: true,
  back: true,
  leader: true,
  end: true,
};

function sound(e: DefEvent): void {
  switch (e.type) {
    case 'fire': {
      const model = D.world ? facilityModel(D.world.cfg.bonus, 'respond') : null;
      const cue = e.support ? 'supportShot' : model === 'vaccine' ? 'heavyShot' : model === 'sequencer' ? (e.from ? 'relayHop' : 'relayShot')
        : model === 'ambulance' ? 'waveShot' : 'zap';
      sfx(cue, { gain: .46, pitch: .97 + Math.random() * .06 });
      break;
    }
    case 'kill':
      sfx('hit', { gain: 0.5, pitch: 0.9 + Math.random() * 0.2 });
      if (e.xp > 0) sfx('fieldXP', { gain: 0.46 });
      break;
    case 'held':
      sfx('gateLatch', { gain: e.forward ? .92 : .52, pitch: e.forward ? .87 : 1.08 });
      break;
    case 'combatOffer':
      sfx('fieldReady');
      break;
    case 'combatUpgrade':
      sfx('fieldPick');
      break;
    case 'leak':
      sfx('leak');
      break;
    case 'dome':
      sfx('shield', { gain: e.killed ? 0.9 : 0.75, pitch: e.left > 0 ? 1 : 0.8 });
      break;
    case 'domeUp':
      sfx('shieldUp');
      break;
    case 'jam':
      sfx('glitch', { gain: 0.7 });
      break;
    case 'build':
      sfx('place');
      break;
    case 'upgrade':
      sfx('upgrade');
      break;
    case 'sell':
      sfx('sell');
      break;
    case 'waveStart':
      sfx(e.boss ? 'boss' : 'wave');
      break;
    case 'waveClear':
      sfx('coin', { gain: 0.9, pitch: 1.2 });
      break;
    case 'bossPhase':
      sfx('boss', { gain: 0.8 });
      break;
    case 'pick':
      sfx('norm');
      break;
    case 'card':
      sfx(e.uid ? 'skill' : 'reveal');
      break;
    case 'skill':
    case 'leader':
      sfx('skill');
      break;
    case 'away':
      sfx('glitch', { gain: 0.5, pitch: 0.7 });
      break;
    case 'end':
      stinger(e.win ? 'good' : 'bad');
      break;
    default:
      break;
  }
}

/** 판이 끝났다: 결과를 재고 기록에 남긴다 (판마다 한 번) */
function finish(w: DefWorld): void {
  if (D.verdict || D.world !== w) return;
  D.verdict = judgeDefense(w);
  D.record = recordDefense(D.verdict);
  // 같은 판(w)은 한 번만 받는다
  D.rewards = defenseRewards(w, D.verdict);
  D.paused = false;
  setIntensity(0.08);
}

/** 쌓인 새 사건을 꺼낸다 (배열을 새로 만들지 않는다) */
function pump(w: DefWorld): void {
  if (w.evSeq === seq) return;
  const ev = w.events;
  let i = ev.length;
  while (i > 0 && ev[i - 1].seq > seq) i--;
  for (; i < ev.length; i++) {
    const e = ev[i];
    sound(e);
    for (const fn of evFns) fn(e);
    if (DISCRETE[e.type]) dirty = true;
    if (e.type === 'end') finish(w);
  }
  seq = w.evSeq;
  if (w.ended && !D.verdict) {
    finish(w);
    dirty = true;
  }
}

// ───────── 고리 ─────────

let raf = 0;
let last = 0;
let hudAt = 0;
const HUD_MS = 125;

function frame(now: number): void {
  raf = requestAnimationFrame(frame);
  tickFrame(now);
}

/** 프레임 하나: 판을 돌리고 · 사건을 꺼내고 · 지도를 그리고 · 머리 표시를 잰다 */
function tickFrame(now: number, fixedDt?: number): void {
  const w = D.world;
  const dt = fixedDt ?? (last ? Math.min(0.1, (now - last) / 1000) : 0);
  last = now;
  let n = 0;
  if (w && running()) n = defStep(w, dt * D.speed, 12);
  if (w) pump(w);
  if (drawFn) drawFn(now, n);
  if (w && (dirty || (n > 0 && now - hudAt >= HUD_MS))) flush();
}

/** 판 화면이 뜨면 고리를 켠다 (두 번 불러도 하나만 돈다) */
export function startLoop(): void {
  if (raf || typeof requestAnimationFrame !== 'function') return;
  last = 0;
  raf = requestAnimationFrame(frame);
}

export function stopLoop(): void {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}

// 개발용 손잡이: 콘솔에서 판을 들여다보고 시간을 건너뛴다
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__def = {
    D,
    /** 아무 레벨이나 바로 연다 (잠긴 레벨 시험용) */
    start: startDefense,
    /**
     * 프레임을 손으로 돌린다 (창이 뒤에 있어 requestAnimationFrame 이 멈췄을 때 시험용).
     * 판은 1/fps 초씩 나아가고, 그리는 시각은 지금 시각을 쓴다 (진짜 프레임과 시계가 어긋나지 않게).
     */
    frames(sec: number, fps = 30): void {
      const n = Math.max(1, Math.round(sec * fps));
      for (let i = 0; i < n; i++) tickFrame(performance.now(), 1 / fps);
    },
    /** sec 초를 한꺼번에 돌린다 (배속 무시) */
    skip(sec: number): void {
      const w = D.world;
      if (!w) return;
      let left = sec;
      while (left > 0 && !w.ended && !combatPaused(w)) {
        defStep(w, Math.min(1, left), 20);
        left -= 1;
      }
      pump(w);
      dirty = true;
    },
  };
}
