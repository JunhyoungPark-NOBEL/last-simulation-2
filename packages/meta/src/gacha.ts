import { BOX, CURRENCY, PPM } from './data';
import { charFamily, grantChar, grantGear, label } from './grant';
import { hostRand, type Rand } from './rng';
import { clone, fail, pay } from './state';
import { addLog, debitPremium, premiumOf } from './shopState';
import { REASON, gradeName, iGa, num, oddsText, shortText } from './text';
import type { BoxDef, BoxId, BoxState, CharId, Cmd, Cost, GradeIndex, ItemFamily, MetaState, PullResult } from './types';

/**
 * 보급 (뽑기).
 *
 * 한 번 열 때의 순서:
 *  1. 천장을 본다: 전설 천장이 찼으면 전설 이상, 아니면 영웅 천장이 찼으면 영웅 이상,
 *     아니면 10회 묶음의 마지막 칸인데 확정 등급이 아직 안 나왔으면 그 등급 이상.
 *  2. 등급을 뽑는다 (천장이 걸렸으면 그 등급 이상 안에서, 원래 확률의 비율대로).
 *  3. 그 등급의 무리를 뽑고, 무리 안에서 물건 하나를 같은 확률로 뽑는다.
 *  4. 계수기를 고친다: 영웅 이상이면 영웅 계수기 0, 전설 이상이면 전설 계수기 0.
 * 확률은 모두 공개한다 (boxOdds). 숨은 확률 보정(소프트 천장)은 없다.
 */

// ───────── 확률표 ─────────

export interface OddsItem {
  family: ItemFamily;
  defId: string;
  name: string;
  /** 퍼센트 (16 = 16%) */
  pct: number;
  text: string;
  nextPct: number;
}
export interface OddsGrade {
  grade: GradeIndex;
  gradeName: string;
  pct: number;
  text: string;
  nextPct: number;
  /** 천장까지 셈한 실제 확률 (오래 열었을 때 나오는 비율) */
  effPct: number;
  effText: string;
  items: OddsItem[];
}
export interface BoxOdds {
  box: BoxId;
  name: string;
  nextFloor: GradeIndex;
  grades: OddsGrade[];
  pity: { grade: GradeIndex; gradeName: string; every: number; text: string }[];
  guarantee10: { grade: GradeIndex; gradeName: string; text: string };
  spark: { per: number; cost: number; grade: GradeIndex; text: string };
  /** 화면 아래 작은 글씨 */
  notes: string[];
}

const gradePpm = (box: BoxDef, g: number): number =>
  box.rows.filter((r) => r.grade === g).reduce((a, r) => a + r.pools.reduce((b, p) => b + p.ppm, 0), 0);

function pityFloor(box: BoxDef, state: BoxState): 0 | 3 | 4 {
  if (box.pity.some(p => p.grade === 4 && state.legend + 1 >= p.every)) return 4;
  if (box.pity.some(p => p.grade === 3 && state.epic + 1 >= p.every)) return 3;
  return 0;
}

/** 등급·물건마다의 확률 (공개용). 같은 등급 안의 물건은 무리 안에서 모두 같은 확률이다 */
export function boxOdds(boxId: BoxId, state?: BoxState): BoxOdds {
  const box = BOX[boxId];
  const eff = effectiveRates(box);
  const nextFloor = state ? pityFloor(box, state) : 0;
  const eligiblePpm = box.rows.filter(row => row.grade >= nextFloor).reduce((sum, row) => sum + gradePpm(box, row.grade), 0);
  const grades: OddsGrade[] = box.rows.map((row) => {
    const nextScale = row.grade >= nextFloor ? PPM / eligiblePpm : 0;
    const items: OddsItem[] = [];
    for (const pool of row.pools)
      for (const id of pool.ids) {
        const family: ItemFamily = pool.family === 'gear' ? 'gear' : charFamily(id as CharId);
        const pct = (pool.ppm / pool.ids.length / PPM) * 100;
        items.push({ family, defId: id, name: label(family, id).name, pct, text: `${oddsText(pct)}%`, nextPct: pct * nextScale });
      }
    const pct = (gradePpm(box, row.grade) / PPM) * 100;
    const effPct = (eff[row.grade] ?? 0) * 100;
    return {
      grade: row.grade,
      gradeName: gradeName(row.grade),
      pct,
      text: `${oddsText(pct)}%`,
      nextPct: pct * nextScale,
      effPct,
      effText: `${oddsText(effPct)}%`,
      items,
    };
  });
  const g10 = box.guarantee10Grade;
  return {
    box: boxId,
    name: box.name,
    nextFloor,
    grades,
    pity: box.pity.map((p) => ({
      grade: p.grade,
      gradeName: gradeName(p.grade),
      every: p.every,
      text: `${p.every}회 안에 ${gradeName(p.grade)} 이상 1개 확정`,
    })),
    guarantee10: { grade: g10, gradeName: gradeName(g10), text: `10회 보급에 ${gradeName(g10)} 이상 1개 확정` },
    spark: {
      ...box.spark,
      text: `한 번 열 때마다 마일리지가 ${box.spark.per}씩 쌓입니다. ${iGa(String(box.spark.cost))} 모이면 ${gradeName(box.spark.grade)} 하나를 골라 받습니다.`,
    },
    notes: [
      box.rows.some((r) => r.pools.length > 1)
        ? '같은 등급에서 장비는 장비끼리, 인물은 인물끼리 같은 확률로 나옵니다. 물건별 확률은 등급을 누르면 보입니다.'
        : `같은 등급 안의 ${box.rows.every((r) => r.pools.every((p) => p.family === 'gear')) ? '장비는' : '인물은'} 모두 같은 확률로 나옵니다.`,
      '천장 횟수는 그 등급 이상이 나오면 0으로 돌아가고, 보급마다 따로 셉니다.',
      '10회 보급에서 ‘다음 1회’는 첫 번째 뽑기입니다. 그다음 확률은 앞서 나온 등급에 따라 달라집니다.',
      '장기 평균은 확정 보상을 포함해 여러 번 뽑았을 때의 비율입니다. 표시값은 반올림했습니다.',
    ],
  };
}

/**
 * 천장을 셈한 실제 확률 (마르코프 사슬의 정상 분포).
 * 상태 = (영웅 계수기, 전설 계수기). 한 번씩 열 때를 본다 (10회 확정은 넣지 않는다).
 */
const effCache = new Map<BoxId, Record<number, number>>();
export function effectiveRates(box: BoxDef): Record<number, number> {
  const hit = effCache.get(box.id);
  if (hit) return hit;
  const grades = box.rows.map((r) => r.grade);
  const base = grades.map((g) => gradePpm(box, g) / PPM);
  const epic = box.pity.find((p) => p.grade === 3);
  const legend = box.pity.find((p) => p.grade === 4);
  const E = epic ? epic.every : 1;
  const L = legend ? legend.every : 1;
  const dist = (minGrade: number): number[] => {
    const w = grades.map((g, i) => (g >= minGrade ? base[i] : 0));
    const sum = w.reduce((a, b) => a + b, 0);
    return w.map((x) => x / sum);
  };
  const free = dist(0);
  const fEpic = dist(3);
  const fLegend = dist(4);
  let pi = new Float64Array(E * L).fill(1 / (E * L));
  const out: Record<number, number> = {};
  for (let iter = 0; iter < 20000; iter++) {
    const next = new Float64Array(E * L);
    for (let e = 0; e < E; e++)
      for (let l = 0; l < L; l++) {
        const p = pi[e * L + l];
        if (p === 0) continue;
        const d = legend && l + 1 >= L ? fLegend : epic && e + 1 >= E ? fEpic : free;
        for (let i = 0; i < grades.length; i++) {
          if (d[i] === 0) continue;
          const g = grades[i];
          const e2 = !epic || g >= 3 ? 0 : e + 1;
          const l2 = !legend || g >= 4 ? 0 : l + 1;
          next[e2 * L + l2] += p * d[i];
        }
      }
    let diff = 0;
    for (let k = 0; k < next.length; k++) diff += Math.abs(next[k] - pi[k]);
    pi = next;
    if (diff < 1e-14) break;
  }
  for (const g of grades) out[g] = 0;
  for (let e = 0; e < E; e++)
    for (let l = 0; l < L; l++) {
      const p = pi[e * L + l];
      const d = legend && l + 1 >= L ? fLegend : epic && e + 1 >= E ? fEpic : free;
      for (let i = 0; i < grades.length; i++) out[grades[i]] += p * d[i];
    }
  effCache.set(box.id, out);
  return out;
}

// ───────── 천장 계수기 ─────────

export interface PityLine {
  grade: GradeIndex;
  gradeName: string;
  every: number;
  /** 마지막으로 이 등급 이상이 나온 뒤 연 횟수 */
  count: number;
  /** 이만큼 더 열면 확정 (1 이면 다음 번이 확정) */
  left: number;
}
export interface PityStatus {
  box: BoxId;
  pity: PityLine[];
  mileage: { have: number; cost: number; per: number; ready: boolean };
  pulls: number;
}

export function pityStatus(state: MetaState, boxId: BoxId): PityStatus {
  const box = BOX[boxId];
  const st = state.boxes[boxId];
  return {
    box: boxId,
    pity: box.pity.map((p) => {
      const count = p.grade >= 4 ? st.legend : st.epic;
      return { grade: p.grade, gradeName: gradeName(p.grade), every: p.every, count, left: Math.max(1, p.every - count) };
    }),
    mileage: { have: st.mileage, cost: box.spark.cost, per: box.spark.per, ready: st.mileage >= box.spark.cost },
    pulls: st.pulls,
  };
}

// ───────── 뽑기 ─────────

interface Roll {
  grade: GradeIndex;
  family: 'gear' | 'char';
  id: string;
  pityKind: 'legend' | 'epic' | 'ten' | null;
}

/** 등급 하나를 뽑는다 (minGrade 이상 안에서, 원래 확률의 비율대로). r 이 1 에 가까우면 낮은 등급 */
function rollGrade(box: BoxDef, minGrade: number, r: number): GradeIndex {
  const rows = box.rows.filter((x) => x.grade >= minGrade).sort((a, b) => b.grade - a.grade);
  const total = rows.reduce((a, x) => a + gradePpm(box, x.grade), 0);
  let acc = 0;
  for (const x of rows) {
    acc += gradePpm(box, x.grade) / total;
    if (r < acc) return x.grade;
  }
  return rows[rows.length - 1].grade;
}

function rollItem(box: BoxDef, grade: GradeIndex, rand: Rand): { family: 'gear' | 'char'; id: string } {
  const pools = box.rows.find((x) => x.grade === grade)!.pools;
  const total = pools.reduce((a, p) => a + p.ppm, 0);
  let r = rand() * total;
  let pool = pools[pools.length - 1];
  for (const p of pools) {
    if (r < p.ppm) {
      pool = p;
      break;
    }
    r -= p.ppm;
  }
  const k = Math.min(pool.ids.length - 1, Math.floor(rand() * pool.ids.length));
  return { family: pool.family, id: pool.ids[k] };
}

/**
 * n 번 연다 (상자 상태 st 를 고친다). 시험에서는 rand 를 바꿔 끼워 천장을 확인한다.
 * 결과의 등급·물건만 정한다 (주는 일은 pull 이 한다).
 */
export function rollBatch(box: BoxDef, st: BoxState, n: number, rand: Rand): Roll[] {
  const out: Roll[] = [];
  let best = -1;
  for (let k = 0; k < n; k++) {
    let min: GradeIndex = pityFloor(box, st);
    let pityKind: Roll['pityKind'] = min === 4 ? 'legend' : min === 3 ? 'epic' : null;
    if (min === 0 && n >= 10 && k === n - 1 && best < box.guarantee10Grade) {
      min = box.guarantee10Grade;
      pityKind = 'ten';
    }
    const grade = rollGrade(box, min, rand());
    const item = rollItem(box, grade, rand);
    st.epic = grade >= 3 ? 0 : st.epic + 1;
    st.legend = grade >= 4 ? 0 : st.legend + 1;
    st.pulls += 1;
    st.mileage += box.spark.per;
    if (grade > best) best = grade;
    out.push({ grade, family: item.family, id: item.id, pityKind });
  }
  return out;
}

type DrawCost = Cost | Cost<'premium'>;

export function pullCost(_state: MetaState, box: BoxId, n: 1 | 10, source: 'ticket' | 'premium' = 'ticket'): { cost: DrawCost; alt: boolean } {
  if (source === 'premium') return { cost: n === 1 ? BOX[box].alt1 : BOX[box].alt10, alt: true };
  return { cost: n === 1 ? BOX[box].cost1 : BOX[box].cost10, alt: false };
}

export interface PullOk {
  results: PullResult[];
  /** 이번 묶음에서 가장 높은 등급 */
  bestGrade: GradeIndex;
  paid: DrawCost;
  pity: PityStatus;
}

/** 티켓 또는 기금으로 한 묶음을 연다. 잔액·추첨·거래 기록이 같은 사본에 함께 반영된다. */
export function pull(state: MetaState, boxId: BoxId, n: 1 | 10, source: 'ticket' | 'premium' = 'ticket', rand?: Rand, now = Date.now()): Cmd<PullOk> {
  if (!Object.hasOwn(BOX, boxId)) return fail('BAD_INPUT', REASON.badBox);
  if (n !== 1 && n !== 10) return fail('BAD_INPUT', REASON.badCount);
  const box = BOX[boxId];
  const { cost } = pullCost(state, boxId, n, source);
  const have = cost.currency === 'premium' ? premiumOf(state).total : state.wallet[cost.currency];
  const lack = cost.amount - have;
  if (lack > 0) return fail('NO_FUNDS', cost.currency === 'premium' ? `기금이 ${num(lack)} 모자랍니다.` : shortText(cost.currency, lack));
  const s = clone(state);
  if (cost.currency === 'premium') {
    const mode = s.shop.premium.test > 0 ? 'test' : 'play';
    debitPremium(s, cost.amount);
    addLog(s, { kind: 'spend', mode, product: `draw_${boxId}_${n}`, time: now, grants: [], premium: -cost.amount });
  } else {
    pay(s, [{ currency: cost.currency, amount: cost.amount }]);
  }
  const rolls = rollBatch(box, s.boxes[boxId], n, rand ?? hostRand(s));
  const results: PullResult[] = rolls.map((r, i) => {
    s.stats.pulls += 1;
    if (r.family === 'gear') {
      const { item, isNew } = grantGear(s, r.id, r.grade);
      const lb = label('gear', r.id);
      s.history.push({ n: s.stats.pulls, box: boxId, grade: r.grade, family: 'gear', def: r.id, pity: !!r.pityKind });
      return {
        i,
        grade: r.grade,
        gradeName: gradeName(r.grade),
        family: 'gear',
        defId: r.id,
        name: lb.name,
        icon: lb.icon,
        kind: lb.kind,
        uid: item.uid,
        isNew,
        pityHit: !!r.pityKind,
        pityKind: r.pityKind,
        converted: null,
      };
    }
    const id = r.id as CharId;
    const family = charFamily(id);
    const got = grantChar(s, id);
    const lb = label(family, id);
    s.history.push({ n: s.stats.pulls, box: boxId, grade: r.grade, family, def: id, pity: !!r.pityKind });
    return {
      i,
      grade: r.grade,
      gradeName: gradeName(r.grade),
      family,
      defId: id,
      name: lb.name,
      icon: lb.icon,
      kind: lb.kind,
      uid: lb.uid,
      isNew: got.isNew,
      pityHit: !!r.pityKind,
      pityKind: r.pityKind,
      converted: got.converted,
    };
  });
  if (s.history.length > 100) s.history.splice(0, s.history.length - 100);
  const bestGrade = results.reduce((a, r) => (r.grade > a ? r.grade : a), 0 as GradeIndex);
  return { ok: true, state: s, results, bestGrade, paid: cost, pity: pityStatus(s, boxId) };
}

// ───────── 마일리지 (골라 받기) ─────────

export interface SparkOption {
  family: ItemFamily;
  defId: string;
  name: string;
  grade: GradeIndex;
}

/** 마일리지로 고를 수 있는 것 */
export function sparkOptions(boxId: BoxId): SparkOption[] {
  const box = BOX[boxId];
  const g = box.spark.grade;
  const row = box.rows.find((r) => r.grade === g);
  if (!row) return [];
  const out: SparkOption[] = [];
  for (const pool of row.pools)
    for (const id of pool.ids) {
      const family: ItemFamily = pool.family === 'gear' ? 'gear' : charFamily(id as CharId);
      out.push({ family, defId: id, name: label(family, id).name, grade: g });
    }
  return out;
}

/** 마일리지를 써서 하나를 골라 받는다 (천장 계수기는 그대로 둔다) */
export function spark(state: MetaState, boxId: BoxId, defId: string): Cmd<{ result: PullResult }> {
  const box = BOX[boxId];
  if (!box) return fail('BAD_INPUT', REASON.badBox);
  const opt = sparkOptions(boxId).find((o) => o.defId === defId);
  if (!opt) return fail('BAD_INPUT', REASON.noSpark);
  const st = state.boxes[boxId];
  if (st.mileage < box.spark.cost)
    return fail('NO_FUNDS', `${iGa(CURRENCY.mileage.name)} ${box.spark.cost - st.mileage} 모자랍니다.`);
  const s = clone(state);
  s.boxes[boxId].mileage -= box.spark.cost;
  const lb = label(opt.family, defId);
  let result: PullResult;
  if (opt.family === 'gear') {
    const { item, isNew } = grantGear(s, defId, opt.grade);
    result = { i: 0, grade: opt.grade, gradeName: gradeName(opt.grade), family: 'gear', defId, name: lb.name, icon: lb.icon, kind: lb.kind, uid: item.uid, isNew, pityHit: false, pityKind: null, converted: null };
  } else {
    const got = grantChar(s, defId as CharId);
    result = { i: 0, grade: opt.grade, gradeName: gradeName(opt.grade), family: opt.family, defId, name: lb.name, icon: lb.icon, kind: lb.kind, uid: lb.uid, isNew: got.isNew, pityHit: false, pityKind: null, converted: got.converted };
  }
  return { ok: true, state: s, result };
}
