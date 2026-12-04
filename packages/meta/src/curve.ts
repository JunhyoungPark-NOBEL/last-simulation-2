import { FACILITY_FAMILIES, FULL_BONUS, H15_BONUS, H25_BONUS, H40_BONUS, H5_BONUS, type DefenseBonus } from '@lr/defense';
import { computeBonus, powerScore } from './bonus';
import {
  BOX,
  BOX_IDS,
  GEAR_DEF,
  GEAR_MAX_LEVEL,
  LDR_MAX_LEVEL,
  LEADER_IDS,
  SCIENTIST_IDS,
  SCI_MAX_LEVEL,
  SLOT_IDS,
  chapterChars,
  isScientist,
} from './data';
import { pull, sparkOptions, spark } from './gacha';
import { grantGear } from './grant';
import { levelUp, merge, mergeAll, mergeCandidates, planLevel, starUp } from './inventory';
import { autoEquip, setGuardians, setLeader } from './loadout';
import { claimCollection, collectionStatus, defenseWinSpecs, grantDefenseResult, grantDestroyResult } from './rewards';
import { charUid, createMeta, findGear } from './state';
import { premiumOf } from './shopState';
import { gradeName } from './text';
import { charView } from './view';
import type { BoxId, CharId, Cmd, CurrencyId, LeaderId, MetaState, RewardLine, ScientistId } from './types';

/**
 * 성장 곡선 모의 실험. 가상의 사람이 방어선과 멸망 설계를 번갈아 하며 보상을 받고,
 * 정해 둔 방식(봇)대로 보급을 열고 합성하고 레벨을 올린다. 정해 둔 시간마다 강화를 적어 둔다.
 *
 * 가정 (설계 문서 11 의 '성장 곡선' 절):
 *  - 두 모드 모두 1배속(기본 속도)으로 한다고 본다: 방어선 한 판 5분, 멸망 설계 한 판 30분. 시간의 70%를 방어선에 쓴다.
 *    (처음 설계는 방어선 11분 · 멸망 설계 25분이었다. 봇으로 잰 방어선 한 판은 1배속 3~5분이고, 준비 · 규범 고르기 · 결과를
 *    더해도 5분 남짓이다. 멸망 설계의 1배속은 하루 1초라 다섯 해(1,825일)를 다 가면 30분이다. AI 가 목표에 닿아 일찍 끝나는 판과
 *    멈춰 두고 고민하는 시간을 엇비슷하게 보아 30분으로 둔다.
 *    한 모드만 빠르게 보면 두 모드의 시간 몫이 어긋나므로 속도는 하나로 맞춘다. 둘 다 3배속이면 방어선 2분 30초 남짓 · 멸망 설계
 *    10분 남짓이고 (defenseMin 2.5 · destroyMin 10), 장이 두 배쯤 빨리 끝난다: 문서 11 의 12.4)
 *  - 판의 승패는 둘 중 하나로 정한다.
 *    · 모형 (기본, 빠르다): 레벨마다 '맞춘 시각'의 성장(방어선의 기준점 H5 · H15 · H25 · H40 · 다 키움)과 지금의 여유를 견준다.
 *      여유가 모자라면 거의 지고, 넉넉하면 거의 이긴다. 맞춘 시각은 방어선 balance.ts 의 AIM 과 같다.
 *    · 실제 방어선 (opts.fight): 방어선 봇이 그 강화로 실제 레벨을 돈다 (scripts/curve.ts --sim). 느리지만 이쪽이 기준이다.
 *  - 봇: 보급권은 10회로만, 첫 승리 기금은 900이 모이면 10회, 특별 보급권은 바로 연다.
 *    합성할 수 있으면 하고, 별을 올릴 수 있으면 올리고, 전력이 가장 많이 오르는 쪽부터 레벨을 올린다.
 *    수호자는 그 장의 기본 수호자를 가졌으면 그들을, 아니면 자기 몫이 큰 과학자를 내보낸다.
 *    두 번 잇달아 지면 두 판에 한 판은 어려움 · 별 채우기 · 보상이 큰 레벨로 돌리고, 전력이 4% 오르면 막혔던 레벨로 돌아간다.
 */

/** 실제 방어선으로 한 판을 돈다 (모의 실험 밖에서 끼워 넣는다) */
export type Fight = (q: {
  levelId: string;
  chapter: number;
  index: number;
  hard: boolean;
  bonus: DefenseBonus;
  /** 이긴 스테이지마다 한 장, 가장 높이 깬 난이도가 카드 등급이다. */
  found: number;
  cardGrades: Record<string, number>;
  /** 이 레벨을 몇 번째 하는가 (0 부터) */
  attempt: number;
  seed: number;
}) => { win: boolean; stars: number; progress: number };

export interface CurveRow {
  hours: number;
  /** 방어선 판 수 · 이긴 판 · 멸망 설계 판 수 */
  attempts: number;
  wins: number;
  destroyRuns: number;
  cardGrades: Record<string, number>;
  /** 깬 레벨 수 (보통 · 어려움), 모은 별 */
  cleared: number;
  hardCleared: number;
  stars: number;
  pulls: number;
  /** 네 시설 갈래 위력의 평균 배율 */
  power: number;
  range: number;
  income: number;
  cost: number;
  leak: number;
  trust: number;
  /** 출전 수호자 둘의 평균 */
  gPower: number;
  gCooldown: number;
  gRecover: number;
  leaderPower: number;
  score: number;
  /** 장착 장비 요약 ('전설 Lv44 · 영웅 Lv40 …') */
  gear: string;
  gearLevel: number;
  guardians: string;
  /** 가진 과학자 (= 내보낼 수 있는 수호자) */
  owned: ScientistId[];
  leader: string;
  wallet: Record<CurrencyId | 'premium', number>;
  /** 그때까지 보상으로 받은 재화 (보급·합성으로 돌려받은 것은 빼고) */
  earned: Record<CurrencyId | 'premium', number>;
  /** 보급마다 연 횟수 */
  boxPulls: Record<BoxId, number>;
  /** 장마다 깬 레벨 수 (보통 · 어려움) */
  byChapter: number[];
  hardByChapter: number[];
  /** 레벨마다 얻은 별 (보통 · 어려움, c1-01 부터 마흔) */
  levelStars: number[];
  hardLevelStars: number[];
  /** 그 시각의 강화 (방어선에 넘기는 값 그대로) */
  bonus: DefenseBonus;
}

export interface CurveOptions {
  /** 적어 둘 시각 (시간) */
  hours?: number[];
  seed?: number;
  /** 방어선에 쓰는 시간의 비율 */
  defenseShare?: number;
  /** 방어선 한 판 (분, 기본 5 = 1배속) */
  defenseMin?: number;
  /** 멸망 설계 한 판 (분, 기본 30 = 1배속) */
  destroyMin?: number;
  /** 주면 승패를 모형 대신 이것으로 정한다 */
  fight?: Fight;
  /** 판이 끝난 시점에 진행도를 기록하고, 상점 계정이면 열린 패키지를 지급한다. */
  afterRun?: (state: MetaState, elapsedMinutes: number) => MetaState;
  /** 보상을 받을 때마다 부른다 (어디서 얼마나 들어오는지 나눠 볼 때) */
  onReward?: (lines: RewardLine[], hours: number, from: 'defense' | 'destroy' | 'collection') => void;
}

// ───────── 바깥 운 (판의 결과) ─────────

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** 강화가 주는 여유 (0 = 성장 없음). 수호자는 출전한 둘, 정하지 않았으면 (방어선 기준점처럼) 모두의 평균 */
export function bonusEdge(b: DefenseBonus): number {
  const p = mean(FACILITY_FAMILIES.map((f) => b.power[f])) - 1;
  const ids = b.guardians.length ? b.guardians : Object.keys(b.guardian);
  const g = ids.length ? mean(ids.map((id) => b.guardian[id as ScientistId]?.power ?? 1)) - 1 : 0;
  return 0.45 * p + 0.6 * (1 - b.leak) + 0.2 * g + 0.5 * (b.income - 1) + 0.2 * (1 - b.cost);
}

/** 성장이 주는 여유. 방어선 승률 모형에만 쓴다 */
export function metaEdge(s: MetaState): number {
  return bonusEdge(computeBonus(s));
}

/** 방어선 기준점의 시각과 여유 (방어선 bot.ts · balance.ts 의 ANCHORS 와 같은 시각) */
const ANCHOR_EDGE: Array<[number, number]> = [
  [0, 0],
  [5, bonusEdge(H5_BONUS)],
  [15, bonusEdge(H15_BONUS)],
  [25, bonusEdge(H25_BONUS)],
  [40, bonusEdge(H40_BONUS)],
  [80, bonusEdge(FULL_BONUS)],
];

/** 성장 곡선 h 시간의 여유 (기준점 사이는 곧게 잇는다) */
export function anchorEdge(h: number): number {
  const x = Math.max(0, h);
  for (let k = 1; k < ANCHOR_EDGE.length; k++) {
    const [h0, e0] = ANCHOR_EDGE[k - 1];
    const [h1, e1] = ANCHOR_EDGE[k];
    if (x <= h1) return e0 + ((e1 - e0) * (x - h0)) / (h1 - h0);
  }
  return ANCHOR_EDGE[ANCHOR_EDGE.length - 1][1];
}

/**
 * 모형의 승률: base + slope × (지금 여유 − 맞춘 시각의 여유) + 다시 한 횟수 × retry (retryMax 까지).
 * 여유 0.01 이 성장 곡선의 한 시간쯤이다. 실제 방어선으로 돈 곡선(--sim)의 장 끝나는 시각에 맞춘 값.
 */
export const MODEL = { base: 0.45, slope: 8, retry: 0.03, retryMax: 0.1 };

/** 레벨을 맞춘 시각 (방어선 balance.ts 의 AIM: 1장 0 · 2장 5→10 · 3장 15→25 · 4장 25→40). 어려움은 실제 방어선으로 잰 값에 맞춰 1.5배 + 5시간 */
const AIM_HOURS: Record<number, [number, number]> = { 1: [0, 0], 2: [5, 10], 3: [15, 25], 4: [25, 40] };
export function aimHour(chapter: number, index: number, hard: boolean): number {
  const [a, b] = AIM_HOURS[chapter] ?? [40, 40];
  const h = a + ((b - a) * (index - 1)) / 9;
  return hard ? 1.5 * h + 5 : h;
}

// ───────── 봇: 재화 쓰기 ─────────

function apply<T>(cur: MetaState, r: Cmd<T>): MetaState {
  return r.ok ? r.state : cur;
}

const SPARK_CHAR_ORDER: CharId[] = ['chair', 'orbit', 'align', 'president', 'secretaryGeneral'];

function sparkPick(s: MetaState, box: BoxId): string | null {
  const opts = sparkOptions(box);
  if (!opts.length) return null;
  const gearOpts = opts.filter((o) => o.family === 'gear');
  if (gearOpts.length) {
    // 가장 약한 칸의 장비
    const best = (slot: string): number => Math.max(-1, ...s.gear.filter((g) => GEAR_DEF[g.def].slot === slot).map((g) => g.grade));
    const weakest = [...SLOT_IDS].sort((a, b) => best(a) - best(b))[0];
    const o = gearOpts.find((x) => GEAR_DEF[x.defId].slot === weakest) ?? gearOpts[0];
    return o.defId;
  }
  const unowned = SPARK_CHAR_ORDER.find((id) => opts.some((o) => o.defId === id) && !(isScientist(id) ? s.sci[id].owned : s.ldr[id as LeaderId].owned));
  return unowned ?? opts[0].defId;
}

/** 그 장에 내보낼 수호자 둘: 장의 기본 수호자 중 가진 사람, 남는 자리는 자기 몫이 큰 과학자 */
export function guardiansFor(s: MetaState, chapter: number): ScientistId[] {
  const who = chapterChars(chapter);
  const want = [who.A, who.B].filter((id): id is ScientistId => isScientist(id) && s.sci[id].owned);
  const rest = SCIENTIST_IDS.filter((id) => s.sci[id].owned && !want.includes(id)).sort((a, b) => charView(s, b).power - charView(s, a).power);
  return [...want, ...rest].slice(0, 2);
}

/**
 * 다 키운 상태 (기준용): 장비 24종 모두 신화 Lv60 중 칸마다 전력이 가장 큰 것을 장착,
 * 인물 열여섯 모두 ★5 최고 레벨, 지도자는 전력이 가장 오르는 사람, 수호자는 그 장의 기본 수호자.
 * 장비는 칸마다 하나만 끼므로 상한(CAP)에 모두 닿지는 않는다. 이것이 실제로 닿을 수 있는 끝이다.
 */
export function maxedState(chapter = 1, seed = 1): MetaState {
  let s = createMeta(seed);
  for (const def of Object.keys(GEAR_DEF)) grantGear(s, def, 5).item.level = GEAR_MAX_LEVEL[5];
  for (const id of SCIENTIST_IDS) s.sci[id] = { ...s.sci[id], owned: true, stars: 5, level: SCI_MAX_LEVEL[5], shards: 0 };
  for (const id of LEADER_IDS) s.ldr[id] = { ...s.ldr[id], owned: true, stars: 5, level: LDR_MAX_LEVEL[5], shards: 0 };
  s = apply(s, autoEquip(s));
  s = apply(s, setGuardians(s, guardiansFor(s, chapter)));
  const best = [...LEADER_IDS].sort((a, b) => charView(s, b).power - charView(s, a).power)[0];
  return apply(s, setLeader(s, best));
}

/** 레벨 하나 올린 뒤의 전력 (미리 셈, 상태는 그대로) */
function scoreAfterLevel(s: MetaState, uid: string): number {
  const item = findGear(s, uid);
  if (item) return powerScore({ ...s, gear: s.gear.map((g) => (g.uid === uid ? { ...g, level: g.level + 1 } : g)) });
  const id = uid.split(':')[1] as CharId;
  if (isScientist(id)) return powerScore({ ...s, sci: { ...s.sci, [id]: { ...s.sci[id], level: s.sci[id].level + 1 } } });
  const L = id as LeaderId;
  return powerScore({ ...s, ldr: { ...s.ldr, [L]: { ...s.ldr[L], level: s.ldr[L].level + 1 } } });
}

/** 봇 한 번: 보급 → 마일리지 → 별 → 합성 → 장착 → 레벨 */
export function botSpend(s0: MetaState): MetaState {
  let s = s0;
  // 1. 보급
  for (let guard = 0; guard < 200; guard++) {
    if (s.wallet.special >= 1) {
      s = apply(s, pull(s, 'special', s.wallet.special >= 10 ? 10 : 1, 'ticket'));
      continue;
    }
    const nextBox: BoxId = s.boxes.gear.pulls <= 1.4 * s.boxes.people.pulls ? 'gear' : 'people';
    if (s.wallet.ticket >= 10) {
      s = apply(s, pull(s, nextBox, 10, 'ticket'));
      continue;
    }
    if (premiumOf(s).total >= BOX[nextBox].alt10.amount) {
      s = apply(s, pull(s, nextBox, 10, 'premium', undefined, s.stats.runs));
      continue;
    }
    break;
  }
  // 2. 마일리지
  for (const id of BOX_IDS)
    for (let guard = 0; guard < 5 && s.boxes[id].mileage >= BOX[id].spark.cost; guard++) {
      const pick = sparkPick(s, id);
      if (!pick) break;
      s = apply(s, spark(s, id, pick));
    }
  // 3. 별 · 영입
  for (const id of [...SCIENTIST_IDS, ...LEADER_IDS] as CharId[])
    for (let guard = 0; guard < 5; guard++) {
      const r = starUp(s, charUid(id));
      if (!r.ok) break;
      s = r.state;
    }
  // 4. 합성
  s = apply(s, mergeAll(s));
  for (let guard = 0; guard < 50; guard++) {
    const g = mergeCandidates(s).find((x) => x.rule === 'slot');
    if (!g) break;
    const r = merge(s, g.mainUid);
    if (!r.ok) break;
    s = r.state;
  }
  // 5. 장착: 장비는 전력 순, 지도자는 전력이 가장 오르는 사람. 수호자는 판 앞에서 장에 맞춰 고른다 (비었을 때만 여기서)
  s = apply(s, autoEquip(s));
  if (!s.guardians.length) s = apply(s, setGuardians(s, guardiansFor(s, 1)));
  const ldr = LEADER_IDS.filter((id) => s.ldr[id].owned).sort((a, b) => charView(s, b).power - charView(s, a).power);
  if (ldr.length) s = apply(s, setLeader(s, ldr[0]));
  // 6. 레벨: 전력 / 비용이 가장 좋은 것부터
  const value = (uid: string): number => {
    const p = planLevel(s, uid, 1);
    if ('ok' in p || p.maxed || p.block) return -1;
    const price = p.cost.reduce((a, c) => a + c.amount * (c.currency === 'funds' ? 1 : 40), 0);
    return (scoreAfterLevel(s, uid) - powerScore(s)) / Math.max(1, price);
  };
  for (let guard = 0; guard < 2000; guard++) {
    const cands = [
      ...SLOT_IDS.map((id) => s.equip[id]).filter((u): u is string => !!u),
      ...s.guardians.map((id) => charUid(id)),
      ...(s.leader ? [charUid(s.leader)] : []),
    ];
    let best: string | null = null;
    let bestV = 0;
    for (const u of cands) {
      const v = value(u);
      if (v > bestV) {
        bestV = v;
        best = u;
      }
    }
    if (!best) break;
    const r = levelUp(s, best, 1);
    if (!r.ok) break;
    s = r.state;
  }
  return s;
}

// ───────── 판 ─────────

const LEVELS = 40;
const levelId = (L: number): string => `c${Math.floor(L / 10) + 1}-${String((L % 10) + 1).padStart(2, '0')}`;
const STAGES = ['bio', 'ai', 'war'].flatMap((f) => [1, 2, 3, 4, 5, 6].map((n) => `${f}-${n}`));
const PREPS = ['complacent', 'current', 'awakened', 'fortress'] as const;

export function simulate(opts: CurveOptions = {}): CurveRow[] {
  const hours = [...(opts.hours ?? [1, 5, 15, 40])].sort((a, b) => a - b);
  const share = opts.defenseShare ?? 0.7;
  const dMin = opts.defenseMin ?? 5;
  const xMin = opts.destroyMin ?? 30;
  const rand = mulberry((opts.seed ?? 7) * 7919 + 1);
  let s = createMeta(opts.seed ?? 7);

  const nStars = new Array<number>(LEVELS).fill(0);
  const hStars = new Array<number>(LEVELS).fill(0);
  const tries = new Map<string, number>();
  const bands = new Map<string, number>();
  const stageClear = new Map<string, number>();
  let t = 0;
  let tDef = 0;
  let attempts = 0;
  let wins = 0;
  let xRuns = 0;
  const rows: CurveRow[] = [];
  let k = 0;
  const earned: Record<CurrencyId | 'premium', number> = { funds: 0, plans: 0, notes: 0, premium: 0, ticket: 0, special: 0 };
  const take = <T extends { rewards: RewardLine[] }>(r: Cmd<T>, from: 'defense' | 'destroy' | 'collection'): void => {
    if (!r.ok) return;
    for (const l of r.rewards) if (l.kind === 'currency') earned[l.id as CurrencyId | 'premium'] += l.amount;
    opts.onReward?.(r.rewards, t / 60, from);
    s = r.state;
  };

  const chapterDone = (c: number): boolean => nStars.slice((c - 1) * 10, c * 10).every((x) => x > 0);

  /** 레벨마다 잇달아 진 횟수 · 잇달아 별을 더 얻지 못한 횟수 */
  const streak = new Map<string, number>();
  const flat = new Map<string, number>();
  /**
   * 두 번 잇달아 진 레벨, 두 번 해도 별이 늘지 않은 레벨은 그때의 전력을 적어 두고 쉰다.
   * 전력이 REST 배를 넘으면 다시 해 본다 (사람도 강해진 뒤에 막혔던 레벨로 돌아간다).
   */
  const REST = 1.04;
  const lostAt = new Map<string, number>();
  const flatAt = new Map<string, number>();
  let score = powerScore(s);
  const resting = (m: Map<string, number>, key: string): boolean => (m.get(key) ?? 0) * REST > score;
  const fillable = (arr: number[], p: 'n' | 'h'): number =>
    arr.findIndex((x, L) => x > 0 && x < 3 && !resting(flatAt, `${p}${L}`) && !resting(lostAt, `${p}${L}`));
  /** 이긴 적 있는 레벨 가운데 판 보상(연구비)이 가장 큰 곳. 쉬는 레벨은 뺀다 */
  const farmLevel = (): { L: number; hard: boolean } | null => {
    let best: { L: number; hard: boolean } | null = null;
    let bestV = 0;
    for (const hard of [false, true]) {
      const arr = hard ? hStars : nStars;
      for (let L = 0; L < LEVELS; L++) {
        if (!arr[L] || resting(lostAt, `${hard ? 'h' : 'n'}${L}`)) continue;
        const sp = defenseWinSpecs(Math.floor(L / 10) + 1, (L % 10) + 1, arr[L], hard)[0];
        const v = sp.t === 'cur' ? sp.n : 0;
        if (v > bestV) {
          bestV = v;
          best = { L, hard };
        }
      }
    }
    return best;
  };
  const pickDefense = (): { L: number; hard: boolean } => {
    const improve = attempts % 4 === 3;
    const firstN = nStars.findIndex((x) => x === 0);
    const firstH = hStars.findIndex((x, L) => x === 0 && chapterDone(Math.floor(L / 10) + 1));
    // 막히면 (두 번 잇달아 지고 아직 그만큼 강해지지 못했으면) 두 판에 한 판은 다른 곳에서 보상을 모은다:
    // 어려움 새 레벨 → 별 채우기 → 이긴 적 있는 레벨 가운데 판 보상이 가장 큰 곳
    const stuck = firstN >= 0 && resting(lostAt, `n${firstN}`) && attempts % 2 === 1;
    if (stuck && firstH >= 0 && !resting(lostAt, `h${firstH}`)) return { L: firstH, hard: true };
    if (improve || stuck || (firstN < 0 && firstH < 0)) {
      const n3 = fillable(nStars, 'n');
      if (n3 >= 0) return { L: n3, hard: false };
      const h3 = fillable(hStars, 'h');
      if (h3 >= 0) return { L: h3, hard: true };
      const farm = stuck ? farmLevel() : null;
      if (farm) return farm;
    }
    if (firstN >= 0) return { L: firstN, hard: false };
    if (firstH >= 0) return { L: firstH, hard: true };
    return { L: LEVELS - 1, hard: true };
  };

  while (k < hours.length) {
    const doDefense = tDef <= share * t;
    if (doDefense) {
      score = powerScore(s);
      const { L, hard } = pickDefense();
      const key = `${hard ? 'h' : 'n'}${L}`;
      const n = tries.get(key) ?? 0;
      tries.set(key, n + 1);
      const c = Math.floor(L / 10) + 1;
      const i = (L % 10) + 1;
      s = apply(s, setGuardians(s, guardiansFor(s, c)));
      let win: boolean;
      let stars = 0;
      let progress: number;
      if (opts.fight) {
        const r = opts.fight({ levelId: levelId(L), chapter: c, index: i, hard, bonus: computeBonus(s), found: stageClear.size, cardGrades: Object.fromEntries(stageClear), attempt: n, seed: 1 + Math.floor(rand() * 1e9) });
        win = r.win;
        stars = win ? clamp(Math.round(r.stars), 1, 3) : 0;
        progress = win ? 1 : clamp(r.progress, 0, 1);
      } else {
        const gap = metaEdge(s) - anchorEdge(aimHour(c, i, hard));
        const p = clamp(MODEL.base + MODEL.slope * gap + Math.min(MODEL.retryMax, MODEL.retry * n), 0.02, 0.97);
        win = rand() < p;
        if (win) {
          const p3 = clamp(0.35 + 3 * gap, 0.1, 0.92);
          const r = rand();
          stars = r < p3 ? 3 : r < p3 + 0.45 * (1 - p3) ? 2 : 1;
        }
        progress = win ? 1 : 0.3 + 0.6 * rand();
      }
      const arr = hard ? hStars : nStars;
      const lost = win ? 0 : (streak.get(key) ?? 0) + 1;
      const same = win && stars > arr[L] ? 0 : (flat.get(key) ?? 0) + 1;
      streak.set(key, lost);
      flat.set(key, same);
      if (lost >= 2) lostAt.set(key, score);
      else lostAt.delete(key);
      if (same >= 2) flatAt.set(key, score);
      else flatAt.delete(key);
      if (win) {
        wins += 1;
        arr[L] = Math.max(arr[L], stars);
      }
      take(grantDefenseResult(s, { levelId: levelId(L), chapter: c, index: i, stars, hard, win, progress, chapterLevels: 10 }), 'defense');
      attempts += 1;
      t += dMin;
      tDef += dMin;
    } else {
      // 멸망 설계: 아직 못 깬 스테이지부터, 다 깼으면 S 를 못 받은 준비도로
      let stage = STAGES.find((x) => !stageClear.has(x));
      let prep: (typeof PREPS)[number] = PREPS[0];
      if (!stage) {
        const combo = PREPS.flatMap((pp) => STAGES.map((st) => [st, pp] as const)).find(([st, pp]) => (bands.get(`${st}:${pp}`) ?? -1) < 4);
        [stage, prep] = combo ?? [STAGES[STAGES.length - 1], 'fortress'];
      }
      const skill = xRuns / 4;
      const prepK = { current: 0, complacent: 0.6, awakened: -0.4, fortress: -0.9 }[prep];
      const bi = clamp(Math.round(1 + 0.25 * skill + prepK + 2 * rand() - 0.5), 0, 5);
      const BANDS = ['D', 'C', 'B', 'A', 'S', 'SP'] as const;
      const cleared = bi >= 2;
      if (cleared) stageClear.set(stage, Math.max(stageClear.get(stage) ?? 0, 1 + PREPS.indexOf(prep)));
      const bk = `${stage}:${prep}`;
      bands.set(bk, Math.max(bands.get(bk) ?? -1, bi));
      take(grantDestroyResult(s, { stageId: stage, prep, band: BANDS[bi], cleared, found: stageClear.size }), 'destroy');
      xRuns += 1;
      t += xMin;
    }
    // 모음 보상 (강화 탭의 알림을 보고 받는다)
    if (collectionStatus(s).claimable) take(claimCollection(s), 'collection');
    if (opts.afterRun) s = opts.afterRun(s, t);
    s = botSpend(s);
    while (k < hours.length && t >= hours[k] * 60) {
      rows.push({ ...row(s, hours[k], { attempts, wins, xRuns, nStars, hStars }), cardGrades: Object.fromEntries(stageClear), earned: { ...earned } });
      k += 1;
    }
  }
  return rows;
}

function row(
  s: MetaState,
  hours: number,
  p: { attempts: number; wins: number; xRuns: number; nStars: number[]; hStars: number[] },
): Omit<CurveRow, 'earned' | 'cardGrades'> {
  const b = computeBonus(s);
  const gs = b.guardians as ScientistId[];
  const g = (f: 'power' | 'cooldown' | 'recover'): number => (gs.length ? mean(gs.map((id) => b.guardian[id]?.[f] ?? 1)) : 1);
  const eq = SLOT_IDS.map((id) => (s.equip[id] ? findGear(s, s.equip[id]!) : undefined));
  const r3 = (x: number): number => Math.round(x * 1000) / 1000;
  const perChapter = (xs: number[]): number[] => [0, 1, 2, 3].map((c) => xs.slice(c * 10, c * 10 + 10).filter((x) => x > 0).length);
  return {
    byChapter: perChapter(p.nStars),
    hardByChapter: perChapter(p.hStars),
    levelStars: [...p.nStars],
    hardLevelStars: [...p.hStars],
    bonus: b,
    hours,
    attempts: p.attempts,
    wins: p.wins,
    destroyRuns: p.xRuns,
    cleared: p.nStars.filter((x) => x > 0).length,
    hardCleared: p.hStars.filter((x) => x > 0).length,
    stars: p.nStars.reduce((a, x) => a + x, 0) + p.hStars.reduce((a, x) => a + x, 0),
    pulls: s.stats.pulls,
    power: r3(mean(FACILITY_FAMILIES.map((f) => b.power[f]))),
    // 복구 센터는 사거리가 없어 뺀다
    range: r3(mean(FACILITY_FAMILIES.filter((f) => f !== 'recover').map((f) => b.range[f]))),
    income: b.income,
    cost: b.cost,
    leak: b.leak,
    trust: b.trust,
    gPower: r3(g('power')),
    gCooldown: r3(g('cooldown')),
    gRecover: r3(g('recover')),
    leaderPower: b.leaderPower,
    score: powerScore(s),
    gear: eq.map((it) => (it ? `${gradeName(it.grade)} ${it.level}` : '-')).join(' / '),
    gearLevel: r3(mean(eq.filter(Boolean).map((it) => it!.level))),
    guardians: gs.map((id) => `${id}★${s.sci[id].stars} Lv${s.sci[id].level}`).join(', '),
    owned: SCIENTIST_IDS.filter((id) => s.sci[id].owned),
    leader: s.leader ? `${s.leader}★${s.ldr[s.leader].stars} Lv${s.ldr[s.leader].level}` : '-',
    wallet: { ...s.wallet, premium: premiumOf(s).total },
    boxPulls: { gear: s.boxes.gear.pulls, people: s.boxes.people.pulls, special: s.boxes.special.pulls },
  };
}
