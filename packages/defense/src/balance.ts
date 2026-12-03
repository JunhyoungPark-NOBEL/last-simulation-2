import { FULL_BONUS, H15_BONUS, H15_FOUND, H25_BONUS, H40_BONUS, H5_BONUS, MAX_BONUS, MAX_FOUND, MID_FOUND, runBot } from './bot';
import { NO_BONUS } from './bonus';
import type { DefenseBonus, GuardianBonus } from './bonus';
import { LEVEL, LEVELS } from './levels';
import type { LevelDef } from './types';

/**
 * 밸런스 표: 레벨 마흔 × 성장 단계 × 시드 몇 개를 봇으로 돈다.
 *   npx tsx packages/defense/src/balance.ts [--seeds 3] [--only c2] [--hard] [--casual]
 *   npx tsx packages/defense/src/balance.ts --calibrate [--only c4-05] [--seeds 6]
 * 칸: 이긴 판/판 수 · 평균 별 · 평균 남은 신뢰 (진 판만이면 버틴 웨이브 수). '가만히'는 아무것도 짓지 않는 봇 (상한 강화로도 져야 한다).
 * --casual: 느긋한 봇으로 돈다 (3초에 한 번 살피고, 수호자를 옮기지 않고, 누르는 카드를 쓰지 않고, 웨이브를 앞당기지 않는다).
 *
 * 성장 단계는 실제 계정이 닿는 성장 곡선의 기준점이다 (bot.ts 의 H5 · H15 · H25 · H40 · FULL).
 * '상한'(MAX_BONUS)은 성장 체계의 상한 전부라 아무 계정도 닿지 못한다. 천장 확인에만 쓴다 (모든 레벨 ★3).
 * 시간은 기준점을 뽑은 곡선(방어선 한 판 11분)의 시계다. 실제 한 판은 1배속으로 5분 남짓이라, 성장 체계(packages/meta)가 판 보상과
 * ★3 보급권을 줄여 장이 끝나는 시각이 아래 목표 근처에 오게 했다. 두 모드 모두 1배속(방어선 5분 · 멸망 설계 30분)으로 본 실제 봇 곡선
 * (meta scripts/curve.ts --sim, 시드 48개)의 가운데값은 3장 끝 17.3시간 · 4장 끝 38시간이고, 4장 어려움은 시드 셋에 둘이 80시간 안에
 * 끝내지 못한다. 시설 효과로는 15시간 기준점에 8시간, 25시간 기준점에 22시간에 닿고, 40시간 기준점에는 절반 넘게 80시간 안에 닿지 못한다.
 * 봇은 기준점보다 약한 강화로도 별을 덜 받으며 이기므로 장이 먼저 끝난다. 둘 다 3배속이면 모든 시각이 절반쯤이다 (설계 문서 11 의 12.4).
 *
 * 목표 (--calibrate 가 이것으로 체력을 정한다, 아래 AIM):
 *   1장 = 강화 없음. 유능한 봇은 앞 레벨을 다치지 않고, 뒤 레벨은 신뢰를 조금 잃는다. 느긋한 봇도 깬다.
 *         앞 세 판은 규칙을 배우는 판이라 체력을 더 낮춘다 (TEACH).
 *   2장 = 5 → 10시간. 느긋한 봇도 그 시각의 강화로 깬다.
 *   3장 = 15 → 25시간 · 4장 보통 = 25 → 40시간. 유능한 봇 기준.
 *   어려움은 체력 · 수 · 예산 배율(data.ts TUNE.hard*)로 보통에서 정해진다. 4장 어려움은 40시간 → 다 키운 상태.
 */

export interface Profile {
  id: string;
  label: string;
  bonus?: DefenseBonus;
  found: string[];
  evidence?: Record<string, number>;
}

const tierGrades = (upgraded: number, tier: number): Record<string, number> =>
  Object.fromEntries(MAX_FOUND.slice(0, upgraded).map(id => [id, tier]));

export const PROFILES: Profile[] = [
  { id: 'none', label: '없음', found: [] },
  { id: 'h5', label: '5시간', bonus: H5_BONUS, found: MID_FOUND },
  { id: 'h15', label: '15시간', bonus: H15_BONUS, found: H15_FOUND },
  { id: 'h25', label: '25시간', bonus: H25_BONUS, found: MAX_FOUND.slice(0, 12), evidence: tierGrades(3, 2) },
  { id: 'h40', label: '40시간', bonus: H40_BONUS, found: MAX_FOUND, evidence: tierGrades(6, 2) },
  { id: 'full', label: '다 키움', bonus: FULL_BONUS, found: MAX_FOUND, evidence: tierGrades(18, 4) },
  { id: 'max', label: '상한', bonus: MAX_BONUS, found: MAX_FOUND, evidence: tierGrades(18, 4) },
];

const profile = (id: string): Profile => PROFILES.find((p) => p.id === id)!;

export interface Cell {
  wins: number;
  runs: number;
  stars: number;
  trust: number;
  /** 진 판이 넘긴 웨이브 (평균) */
  reached: number;
  time: number;
}

export function cellOf(level: string, p: Profile, seeds: number, hard = false, idle = false, casual = false): Cell {
  const c: Cell = { wins: 0, runs: 0, stars: 0, trust: 0, reached: 0, time: 0 };
  let lost = 0;
  for (let s = 1; s <= seeds; s++) {
    const { verdict: v } = runBot({ level, seed: s * 7919, hard, bonus: p.bonus, found: p.found, evidence: p.evidence }, { idle, casual });
    c.runs++;
    if (v.win) {
      c.wins++;
      c.stars += v.stars;
      c.trust += v.trust;
    } else {
      lost++;
      c.reached += v.cleared;
    }
    c.time += v.time;
  }
  if (c.wins) {
    c.stars /= c.wins;
    c.trust /= c.wins;
  }
  if (lost) c.reached /= lost;
  c.time /= c.runs;
  return c;
}

export function cellText(c: Cell): string {
  if (!c.wins) return `0/${c.runs} (웨이브 ${c.reached.toFixed(1)})`;
  return `${c.wins}/${c.runs} ★${c.stars.toFixed(1)} ${Math.round(c.trust)}`;
}

// ───────── 성장 곡선 위의 한 시각 ─────────

/** 기준점 (시간 → 강화). 다 키운 상태는 곡선이 80시간쯤에 거의 닿는다 */
const ANCHORS: Array<{ h: number; p: Profile }> = [
  { h: 0, p: profile('none') },
  { h: 5, p: profile('h5') },
  { h: 15, p: profile('h15') },
  { h: 25, p: profile('h25') },
  { h: 40, p: profile('h40') },
  { h: 80, p: profile('full') },
];

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** 두 강화 사이 (t = 0 → a, 1 → b). 칸마다 곧게 잇는다 */
function mixBonus(a: DefenseBonus, b: DefenseBonus, t: number): DefenseBonus {
  const fam = <K extends string>(x: Record<K, number>, y: Record<K, number>): Record<K, number> => {
    const out = { ...x };
    for (const k of Object.keys(x) as K[]) out[k] = lerp(x[k], y[k], t);
    return out;
  };
  const vsTrait: DefenseBonus['vsTrait'] = {};
  for (const k of new Set([...Object.keys(a.vsTrait), ...Object.keys(b.vsTrait)]) as Set<keyof DefenseBonus['vsTrait']>)
    vsTrait[k] = lerp(a.vsTrait[k] ?? 1, b.vsTrait[k] ?? 1, t);
  const one: GuardianBonus = { power: 1, cooldown: 1, recover: 1 };
  const guardian: DefenseBonus['guardian'] = {};
  for (const k of new Set([...Object.keys(a.guardian), ...Object.keys(b.guardian)]) as Set<keyof DefenseBonus['guardian']>) {
    const x = a.guardian[k] ?? one;
    const y = b.guardian[k] ?? one;
    guardian[k] = { power: lerp(x.power, y.power, t), cooldown: lerp(x.cooldown, y.cooldown, t), recover: lerp(x.recover, y.recover, t) };
  }
  return {
    power: fam(a.power, b.power),
    range: fam(a.range, b.range),
    rate: lerp(a.rate, b.rate, t),
    cost: lerp(a.cost, b.cost, t),
    budget0: Math.round(lerp(a.budget0, b.budget0, t)),
    income: lerp(a.income, b.income, t),
    trust0: Math.round(lerp(a.trust0, b.trust0, t)),
    trust: lerp(a.trust, b.trust, t),
    normCost: lerp(a.normCost, b.normCost, t),
    leak: lerp(a.leak, b.leak, t),
    vsTrait,
    guardian,
    guardians: [],
    leader: t < 0.5 ? a.leader : b.leader,
    leaderPower: lerp(a.leaderPower, b.leaderPower, t),
    dependency: lerp(a.dependency, b.dependency, t),
    cardSlots: Math.round(lerp(a.cardSlots, b.cardSlots, t)),
  };
}

/** 도감이 붙는 순서. 기준점의 도감은 이 순서의 앞부분이다 (MID_FOUND ⊂ H15_FOUND ⊂ MAX_FOUND) */
const FOUND_ORDER = [...H15_FOUND, ...MAX_FOUND.filter((id) => !H15_FOUND.includes(id))];

/** 성장 곡선에서 h 시간의 강화 (기준점 사이는 곧게 잇는다. 도감도 하나씩 붙는다) */
export function growthAt(h: number): Profile {
  const x = Math.max(0, h);
  for (let k = 1; k < ANCHORS.length; k++) {
    const a = ANCHORS[k - 1];
    const b = ANCHORS[k];
    if (x > b.h) continue;
    const t = (x - a.h) / (b.h - a.h);
    if (t <= 0) return a.p;
    if (t >= 1) return b.p;
    const bonus = mixBonus(a.p.bonus ?? NO_BONUS, b.p.bonus ?? NO_BONUS, t);
    const found = FOUND_ORDER.slice(0, Math.round(lerp(a.p.found.length, b.p.found.length, t)));
    const evidence = Object.fromEntries(found.map(id => [id, Math.round(lerp(a.p.evidence?.[id] ?? 1, b.p.evidence?.[id] ?? 1, t))]));
    return { id: `h${x}`, label: `${x}시간`, bonus, found, evidence };
  }
  return ANCHORS[ANCHORS.length - 1].p;
}

// ───────── 체력 맞추기 ─────────

const CAL_SEED = 104729;

/**
 * 장마다 맞추는 목표. 레벨 i(1..10)의 값은 첫 레벨 → 끝 레벨 사이를 곧게 잇는다.
 *  hours: 그 레벨에 닿는 시각 (성장 곡선) · bot: 유능한 봇이 남길 신뢰 · casual: 느긋한 봇이 남길 신뢰 (없으면 보지 않는다).
 *  남길 신뢰는 그 시각 근처 강화 셋(±SPREAD 시간) × 시드의 평균이다. 진 판은 0 으로 센다.
 */
export const AIM: Record<number, { hours: [number, number]; bot: [number, number]; casual?: [number, number] }> = {
  1: { hours: [0, 0], bot: [100, 60], casual: [95, 35] },
  2: { hours: [5, 10], bot: [80, 45], casual: [55, 25] },
  3: { hours: [15, 25], bot: [80, 45] },
  4: { hours: [25, 40], bot: [75, 40] },
};
/** 목표 시각 앞뒤로 보는 폭 (시간). 봇은 강화가 조금만 바뀌어도 짓는 자리가 달라지므로 셋을 평균한다 */
const SPREAD = 2;
/** 목표 시각에 적어도 이만큼은 이겨야 한다 */
const WIN_MIN = 0.8;
/**
 * 규칙을 처음 배우는 판은 위에서 구한 체력에 이 배율을 더 곱한다.
 * 봇은 첫 판부터 자리를 잘 고르지만, 처음 하는 사람은 길과 시설을 익히는 데 몇 판이 든다.
 */
export const TEACH: Record<string, number> = { 'c1-01': 0.55, 'c1-02': 0.7, 'c1-03': 0.7 };

interface Sample {
  wins: number;
  runs: number;
  /** 남은 신뢰의 평균 (진 판은 0) */
  mean: number;
  /** 가운데 강화(목표 시각)에서 이긴 판 */
  midWins: number;
}

function sampleAt(l: LevelDef, ps: Profile[], hp: number, seeds: number, casual: boolean): Sample {
  const keep = l.hp;
  l.hp = hp;
  try {
    let wins = 0;
    let runs = 0;
    let sum = 0;
    let midWins = 0;
    ps.forEach((p, i) => {
      for (let s = 1; s <= seeds; s++) {
        const v = runBot({ level: l.id, seed: s * CAL_SEED, bonus: p.bonus, found: p.found, evidence: p.evidence }, { casual }).verdict;
        runs++;
        if (v.win) {
          wins++;
          sum += v.trust;
          if (i === ps.length >> 1) midWins++;
        }
      }
    });
    return { wins, runs, mean: sum / runs, midWins };
  } finally {
    l.hp = keep;
  }
}

/** 목표를 지키는 가장 큰 체력 (이분 탐색, 로그 눈금). 목표 시각 자체에서도 WIN_MIN 만큼 이겨야 한다 */
function largestHp(l: LevelDef, ps: Profile[], seeds: number, casual: boolean, aim: number): number {
  const ok = (hp: number): boolean => {
    const s = sampleAt(l, ps, hp, seeds, casual);
    return s.wins >= WIN_MIN * s.runs && s.midWins >= WIN_MIN * seeds && s.mean >= aim;
  };
  let lo = 0.1;
  let hi = 40;
  if (!ok(lo)) return lo;
  if (ok(hi)) return hi;
  for (let it = 0; it < 11; it++) {
    const m = Math.sqrt(lo * hi);
    if (ok(m)) lo = m;
    else hi = m;
  }
  return lo;
}

/** 봇이 (모든 시드에서) 이기는 가장 큰 체력 (이분 탐색, 로그 눈금) */
export function maxBeatableHp(id: string, p: Profile, seeds = 3): number {
  const l = LEVEL[id];
  const ok = (hp: number): boolean => {
    const s = sampleAt(l, [p], hp, seeds, false);
    return s.wins === s.runs;
  };
  let lo = l.hp / 16;
  let hi = l.hp * 256;
  if (!ok(lo)) return lo / 2;
  if (ok(hi)) return hi;
  for (let it = 0; it < 9; it++) {
    const m = Math.sqrt(lo * hi);
    if (ok(m)) lo = m;
    else hi = m;
  }
  return Math.sqrt(lo * hi);
}

/** 목표에 맞는 체력 제안 */
export function suggestHp(id: string, seeds = 6): { hp: number; note: string } {
  const l = LEVEL[id];
  const a = AIM[l.chapter];
  const t = (l.index - 1) / 9;
  const h = lerp(a.hours[0], a.hours[1], t);
  // 강화 없음은 하나뿐이라 시드를 셋 배로 본다
  const ps = h > 0 ? [growthAt(h - SPREAD), growthAt(h), growthAt(h + SPREAD)] : [profile('none')];
  const n = h > 0 ? seeds : seeds * 3;
  const tb = lerp(a.bot[0], a.bot[1], t);
  const hb = largestHp(l, ps, n, false, tb);
  let note = `${h.toFixed(1)}시간 · 봇 신뢰 ${Math.round(tb)} → ${hb.toFixed(2)}`;
  let hp = hb;
  if (a.casual) {
    const tc = lerp(a.casual[0], a.casual[1], t);
    const hc = largestHp(l, ps, n, true, tc);
    note += ` · 느긋한 봇 신뢰 ${Math.round(tc)} → ${hc.toFixed(2)}`;
    hp = Math.min(hp, hc);
  }
  const teach = TEACH[id];
  if (teach) {
    hp *= teach;
    note += ` · 배우는 판 ×${teach}`;
  }
  return { hp, note };
}

// ───────── 명령줄 ─────────

function arg(name: string, def: string): string {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

const width = (s: string): number => [...s].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
const pad = (s: string, n: number): string => s + ' '.repeat(Math.max(0, n - width(s)));

function table(seeds: number, only: string, hard: boolean, casual: boolean): void {
  const t0 = Date.now();
  let runs = 0;
  const top = profile('max');
  console.log(`방어선 밸런스 — 시드 ${seeds}개${hard ? ' · 어려움' : ''}${casual ? ' · 느긋한 봇' : ''}`);
  console.log(pad('레벨', 8) + pad('이름', 16) + PROFILES.map((p) => pad(p.label, 17)).join('') + '가만히(상한)');
  for (const l of LEVELS) {
    if (only && !l.id.startsWith(only)) continue;
    const cells = PROFILES.map((p) => cellOf(l.id, p, seeds, hard, false, casual));
    const idle = cellOf(l.id, top, 1, hard, true);
    runs += seeds * PROFILES.length + 1;
    console.log(pad(l.id, 8) + pad(l.name, 16) + cells.map((c) => pad(cellText(c), 17)).join('') + (idle.wins ? '이김!' : '짐'));
  }
  const ms = Date.now() - t0;
  console.log(`${runs}판 · ${ms} ms · 한 판 평균 ${(ms / Math.max(1, runs)).toFixed(0)} ms`);
}

function calibrate(seeds: number, only: string): void {
  const out: Record<string, number> = {};
  for (const l of LEVELS) {
    if (only && !l.id.startsWith(only)) continue;
    const s = suggestHp(l.id, seeds);
    out[l.id] = Math.round(s.hp * 100) / 100;
    console.log(`${pad(l.id, 8)}${pad(l.name, 16)}지금 ${l.hp.toFixed(2)} → 제안 ${out[l.id].toFixed(2)}  (${s.note})`);
  }
  console.log(JSON.stringify(out));
}

function main(): void {
  const only = arg('--only', '');
  if (process.argv.includes('--calibrate')) calibrate(Number(arg('--seeds', '6')), only);
  else table(Number(arg('--seeds', '3')), only, process.argv.includes('--hard'), process.argv.includes('--casual'));
}

const entry = typeof process !== 'undefined' ? (process.argv[1] ?? '') : '';
if (/balance\.(ts|mjs|js)$/.test(entry)) main();
