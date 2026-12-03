import { DISMANTLE_PLANS, GEAR_DEF, MAX_GRADE, MAX_STARS, MERGE_N, SAME_DEF_BELOW, SLOT } from './data';
import { charName } from './grant';
import { charMaxLevel, charStepCost, gearInvested, gearMaxLevel, gearStepCost, nextStarCost } from './rules';
import { add, canPay, charState, clone, fail, findGear, isEquipped, parseCharUid, pay } from './state';
import { REASON, mergeNeedText, shortText } from './text';
import type { CharId, Cmd, Cost, CurrencyId, Fail, GearItem, GradeIndex, MetaState } from './types';

/**
 * 보관함: 합성 · 레벨 올리기 · 별 올리기(영입) · 분해 · 잠금.
 *
 * 합성 규칙
 *  - 일반·고급·희귀: 같은 장비 같은 등급 셋 → 한 등급 위 하나.
 *  - 영웅·전설: 주인 장비 하나 + 같은 칸의 같은 등급 장비 둘 → 한 등급 위.
 *  - 주인 장비의 레벨은 그대로 남는다. 재료로 들어간 장비에 들인 연구비·설계도는 모두 돌려받는다.
 *  - 장착한 장비는 주인은 될 수 있지만 재료는 될 수 없다. 잠근 장비도 재료가 되지 않는다.
 *  - 신화는 보급에서 나오지 않는다. 합성으로만 만든다.
 */

// ───────── 합성 ─────────

export const sameDefRule = (grade: number): boolean => grade < SAME_DEF_BELOW;

/** 재료가 될 수 있는 장비 (좋은 재료 순: 낮은 레벨, 같은 장비 먼저, 오래된 것) */
export function fodderFor(s: MetaState, main: GearItem): GearItem[] {
  const slot = GEAR_DEF[main.def].slot;
  const same = sameDefRule(main.grade);
  return s.gear
    .filter(
      (g) =>
        g.uid !== main.uid &&
        g.grade === main.grade &&
        !g.locked &&
        !isEquipped(s, g.uid) &&
        (same ? g.def === main.def : GEAR_DEF[g.def].slot === slot),
    )
    .sort((a, b) => a.level - b.level || Number(b.def === main.def) - Number(a.def === main.def) || uidNum(a.uid) - uidNum(b.uid));
}

const uidNum = (u: string): number => Number(u.slice(1)) || 0;

export interface MergePlan {
  main: GearItem;
  fodder: GearItem[];
  /** 고른 재료 (모자라면 짧다) */
  lack: number;
  block: string | null;
}

/** 합성 계획을 세운다. fodderUids 를 주지 않으면 알맞은 재료를 고른다 */
export function planMerge(s: MetaState, mainUid: string, fodderUids?: string[]): MergePlan | Fail {
  const main = findGear(s, mainUid);
  if (!main) return fail('NOT_FOUND', REASON.noItem);
  const def = GEAR_DEF[main.def];
  if (main.grade >= MAX_GRADE) return { main, fodder: [], lack: 0, block: REASON.maxGrade };
  const need = MERGE_N - 1;
  const same = sameDefRule(main.grade);
  let fodder: GearItem[];
  if (fodderUids && fodderUids.length) {
    fodder = [];
    for (const u of [...new Set(fodderUids)]) {
      const g = findGear(s, u);
      if (!g || g.uid === main.uid) return fail('NOT_FOUND', REASON.noItem);
      if (isEquipped(s, u)) return fail('EQUIPPED', REASON.fodderEquipped);
      if (g.locked) return fail('LOCKED', REASON.fodderLocked);
      if (g.grade !== main.grade) return fail('RULE', '재료는 합성할 장비와 등급이 같아야 합니다.');
      if (same && g.def !== main.def) return fail('RULE', `희귀까지는 같은 장비끼리만 합성할 수 있습니다.`);
      if (!same && GEAR_DEF[g.def].slot !== def.slot) return fail('RULE', `영웅부터는 같은 칸의 장비끼리 합성합니다.`);
      fodder.push(g);
    }
    if (fodder.length > need) fodder = fodder.slice(0, need);
  } else {
    fodder = fodderFor(s, main).slice(0, need);
  }
  const lack = need - fodder.length;
  return {
    main,
    fodder,
    lack,
    block: lack > 0 ? mergeNeedText(def.name, main.grade, same, SLOT[def.slot].name, lack) : null,
  };
}

function refundOf(items: GearItem[]): Cost[] {
  let funds = 0;
  let plans = 0;
  for (const g of items) {
    const inv = gearInvested(g.level);
    funds += inv.funds;
    plans += inv.plans;
  }
  const out: Cost[] = [];
  if (funds) out.push({ currency: 'funds', amount: funds });
  if (plans) out.push({ currency: 'plans', amount: plans });
  return out;
}

function doMerge(s: MetaState, main: GearItem, fodder: GearItem[]): Cost[] {
  const refund = refundOf(fodder);
  const drop = new Set(fodder.map((g) => g.uid));
  s.gear = s.gear.filter((g) => !drop.has(g.uid));
  for (const r of refund) add(s, r.currency, r.amount);
  main.grade = (main.grade + 1) as GradeIndex;
  if ((s.seen[main.def] ?? -1) < main.grade) s.seen[main.def] = main.grade;
  s.stats.merges += 1;
  return refund;
}

/** 합성한다. 결과: 오른 장비의 uid, 새 등급, 돌려받은 재화 */
export function merge(state: MetaState, mainUid: string, fodderUids?: string[]): Cmd<{ uid: string; grade: GradeIndex; refund: Cost[] }> {
  const plan = planMerge(state, mainUid, fodderUids);
  if ('ok' in plan) return plan;
  if (plan.block) return fail(plan.main.grade >= MAX_GRADE ? 'MAXED' : 'NO_MATERIAL', plan.block);
  const s = clone(state);
  const main = findGear(s, mainUid)!;
  const fodder = plan.fodder.map((g) => findGear(s, g.uid)!);
  const refund = doMerge(s, main, fodder);
  return { ok: true, state: s, uid: main.uid, grade: main.grade, refund };
}

export interface MergeGroup {
  rule: 'same' | 'slot';
  grade: GradeIndex;
  /** 같은 장비 규칙일 때 장비 id */
  defId: string | null;
  slot: string;
  /** 주인이 될 장비 (장착한 것, 없으면 레벨이 높은 것) */
  mainUid: string;
  /** 이 무리에서 할 수 있는 합성 횟수 */
  times: number;
  uids: string[];
}

/** 지금 할 수 있는 합성 (보관함의 '합성 가능' 표시) */
export function mergeCandidates(s: MetaState): MergeGroup[] {
  const groups = new Map<string, GearItem[]>();
  for (const g of s.gear) {
    if (g.grade >= MAX_GRADE) continue;
    const key = sameDefRule(g.grade) ? `d:${g.def}:${g.grade}` : `s:${GEAR_DEF[g.def].slot}:${g.grade}`;
    const arr = groups.get(key) ?? [];
    arr.push(g);
    groups.set(key, arr);
  }
  const out: MergeGroup[] = [];
  for (const [key, arr] of groups) {
    const nFree = arr.filter((g) => !g.locked && !isEquipped(s, g.uid)).length;
    const nFixed = arr.length - nFree;
    // 합성 한 번 = 주인 하나(묶인 장비도 된다) + 풀린 재료 둘
    let times = 0;
    for (let k = 1; k * MERGE_N <= arr.length; k++) {
      const freeNeed = (MERGE_N - 1) * k + Math.max(0, k - nFixed);
      if (freeNeed <= nFree) times = k;
    }
    if (!times) continue;
    const main = pickMain(s, arr);
    const same = key.startsWith('d:');
    out.push({
      rule: same ? 'same' : 'slot',
      grade: main.grade,
      defId: same ? main.def : null,
      slot: GEAR_DEF[main.def].slot,
      mainUid: main.uid,
      times,
      uids: arr.map((g) => g.uid),
    });
  }
  return out.sort((a, b) => b.grade - a.grade || a.slot.localeCompare(b.slot));
}

function pickMain(s: MetaState, arr: GearItem[]): GearItem {
  const eq = arr.find((g) => isEquipped(s, g.uid));
  if (eq) return eq;
  return [...arr].sort((a, b) => b.level - a.level || Number(!!b.locked) - Number(!!a.locked) || uidNum(a.uid) - uidNum(b.uid))[0];
}

/**
 * 한꺼번에 합성: 일반·고급·희귀의 '같은 장비 셋'만 (등급이 낮은 것부터, 오른 장비도 다시 합친다).
 * 영웅 이상은 무엇을 재료로 쓸지 고르는 일이라 하나씩 한다.
 */
export function mergeAll(state: MetaState): Cmd<{ merged: { uid: string; defId: string; grade: GradeIndex }[]; refund: Cost[] }> {
  const s = clone(state);
  const merged: { uid: string; defId: string; grade: GradeIndex }[] = [];
  const total: Partial<Record<CurrencyId, number>> = {};
  for (let g = 0; g < SAME_DEF_BELOW; g++) {
    let again = true;
    while (again) {
      again = false;
      const byDef = new Map<string, GearItem[]>();
      for (const it of s.gear) if (it.grade === g) byDef.set(it.def, [...(byDef.get(it.def) ?? []), it]);
      for (const arr of byDef.values()) {
        if (arr.length < MERGE_N) continue;
        const main = pickMain(s, arr);
        const fodder = fodderFor(s, main).slice(0, MERGE_N - 1);
        if (fodder.length < MERGE_N - 1) continue;
        for (const r of doMerge(s, main, fodder)) total[r.currency] = (total[r.currency] ?? 0) + r.amount;
        merged.push({ uid: main.uid, defId: main.def, grade: main.grade });
        again = true;
      }
    }
  }
  if (!merged.length) return fail('NO_MATERIAL', '지금 한꺼번에 합성할 장비가 없습니다.');
  const refund = (Object.entries(total) as [CurrencyId, number][]).map(([currency, amount]) => ({ currency, amount }));
  return { ok: true, state: s, merged, refund };
}

// ───────── 레벨 ─────────

export interface LevelPlan {
  kind: 'gear' | 'char';
  level: number;
  maxLevel: number;
  /** 실제로 오를 레벨 수 (최고 레벨에서 멈춘다) */
  steps: number;
  cost: Cost[];
  maxed: boolean;
  /** 올릴 수 없는 까닭 (없으면 null) */
  block: string | null;
}

function sumCosts(lists: Cost[][]): Cost[] {
  const t: Partial<Record<CurrencyId, number>> = {};
  for (const l of lists) for (const c of l) t[c.currency] = (t[c.currency] ?? 0) + c.amount;
  return (Object.entries(t) as [CurrencyId, number][]).map(([currency, amount]) => ({ currency, amount }));
}

/** 레벨을 times 만큼 올리는 계획 (재화가 모자라면 block 에 까닭) */
export function planLevel(s: MetaState, uid: string, times = 1): LevelPlan | Fail {
  const n = Math.max(1, Math.floor(times));
  const item = findGear(s, uid);
  if (item) {
    const max = gearMaxLevel(item.grade);
    const steps = Math.max(0, Math.min(n, max - item.level));
    const cost = sumCosts(Array.from({ length: steps }, (_, k) => gearStepCost(item.level + k)));
    const maxed = item.level >= max;
    const lack = maxed ? null : canPay(s, cost);
    return {
      kind: 'gear',
      level: item.level,
      maxLevel: max,
      steps,
      cost,
      maxed,
      block: maxed ? (item.grade >= MAX_GRADE ? '최고 레벨입니다.' : REASON.maxLevel) : lack ? shortText(lack, need(cost, lack) - (s.wallet[lack] ?? 0)) : null,
    };
  }
  const id = parseCharUid(uid);
  if (!id) return fail('NOT_FOUND', REASON.noItem);
  const c = charState(s, id);
  if (!c.owned) return fail('NOT_OWNED', REASON.notOwned);
  const max = charMaxLevel(id, c.stars);
  const steps = Math.max(0, Math.min(n, max - c.level));
  const cost = sumCosts(Array.from({ length: steps }, (_, k) => charStepCost(id, c.level + k)));
  const maxed = c.level >= max;
  const lack = maxed ? null : canPay(s, cost);
  return {
    kind: 'char',
    level: c.level,
    maxLevel: max,
    steps,
    cost,
    maxed,
    block: maxed ? (c.stars >= MAX_STARS ? '최고 레벨입니다.' : REASON.maxLevelChar) : lack ? shortText(lack, need(cost, lack) - (s.wallet[lack] ?? 0)) : null,
  };
}

const need = (cost: Cost[], id: CurrencyId): number => cost.filter((c) => c.currency === id).reduce((a, c) => a + c.amount, 0);

/** 다음 한 레벨의 비용 (최고 레벨이면 null) */
export function levelUpCost(s: MetaState, uid: string): Cost[] | null {
  const p = planLevel(s, uid, 1);
  if ('ok' in p || p.maxed) return null;
  return p.cost;
}

/** 지금 재화로 몇 레벨까지 올릴 수 있나 */
export function affordableLevels(s: MetaState, uid: string): number {
  const p = planLevel(s, uid, 999);
  if ('ok' in p) return 0;
  let lo = 0;
  let hi = p.steps;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const q = planLevel(s, uid, mid);
    if (!('ok' in q) && !q.block) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** 레벨을 올린다 (times 레벨, 모두 낼 수 있을 때만) */
export function levelUp(state: MetaState, uid: string, times = 1): Cmd<{ uid: string; level: number; paid: Cost[] }> {
  const p = planLevel(state, uid, times);
  if ('ok' in p) return p;
  if (p.maxed) return fail('MAXED', p.block ?? REASON.maxLevel);
  if (p.block) return fail('NO_FUNDS', p.block);
  const s = clone(state);
  pay(s, p.cost);
  const item = findGear(s, uid);
  let level: number;
  if (item) {
    item.level += p.steps;
    level = item.level;
  } else {
    const c = charState(s, parseCharUid(uid)!);
    c.level += p.steps;
    level = c.level;
  }
  s.stats.levelUps += p.steps;
  return { ok: true, state: s, uid, level, paid: p.cost };
}

// ───────── 별 (영입) ─────────

/** 별을 올린다. 아직 없는 인물이면 조각으로 영입한다 */
export function starUp(state: MetaState, uid: string): Cmd<{ id: CharId; stars: number; recruited: boolean }> {
  const id = parseCharUid(uid);
  if (!id) return fail('NOT_FOUND', REASON.noChar);
  const c0 = charState(state, id);
  if (c0.owned && c0.stars >= MAX_STARS) return fail('MAXED', REASON.maxStars);
  const cost = nextStarCost(id, c0);
  if (c0.shards < cost) return fail('NO_MATERIAL', `${charName(id)} 조각이 ${cost - c0.shards}개 모자랍니다.`);
  const s = clone(state);
  const c = charState(s, id);
  c.shards -= cost;
  const recruited = !c.owned;
  if (recruited) {
    c.owned = true;
    c.stars = 1;
    c.level = 1;
  } else c.stars += 1;
  return { ok: true, state: s, id, stars: c.stars, recruited };
}

// ───────── 분해 · 잠금 ─────────

export function planDismantle(s: MetaState, uids: string[]): { items: GearItem[]; refund: Cost[] } | Fail {
  const items: GearItem[] = [];
  for (const u of [...new Set(uids)]) {
    const g = findGear(s, u);
    if (!g) return fail('NOT_FOUND', REASON.noItem);
    if (isEquipped(s, u)) return fail('EQUIPPED', REASON.equippedCantGo);
    if (g.locked) return fail('LOCKED', REASON.lockedCantGo);
    items.push(g);
  }
  if (!items.length) return fail('BAD_INPUT', '분해할 장비를 고르세요.');
  const refund = sumCosts([refundOf(items), items.map((g) => ({ currency: 'plans' as const, amount: DISMANTLE_PLANS[g.grade] }))]);
  return { items, refund };
}

/** 분해: 들인 연구비·설계도를 모두 돌려받고, 등급만큼 설계도를 더 받는다 */
export function dismantle(state: MetaState, uids: string[]): Cmd<{ refund: Cost[] }> {
  const p = planDismantle(state, uids);
  if ('ok' in p) return p;
  const s = clone(state);
  const drop = new Set(p.items.map((g) => g.uid));
  s.gear = s.gear.filter((g) => !drop.has(g.uid));
  for (const r of p.refund) add(s, r.currency, r.amount);
  return { ok: true, state: s, refund: p.refund };
}

export function setLock(state: MetaState, uid: string, locked: boolean): Cmd {
  if (!findGear(state, uid)) return fail('NOT_FOUND', REASON.noItem);
  const s = clone(state);
  const g = findGear(s, uid)!;
  if (locked) g.locked = true;
  else delete g.locked;
  return { ok: true, state: s };
}
