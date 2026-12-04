import { FACILITY_FAMILIES, GUARDIANS, noBonus, type DefenseBonus } from '@lr/defense';
import { CAP, GEAR_DEF, LEADER, LEADER_IDS, SCIENTIST, SCIENTIST_IDS, SLOT, SLOT_FAM, SLOT_IDS } from './data';
import { activeGearMod, gearMain, guardianBase, leaderBase } from './rules';
import { findGear } from './state';
import { modIsMinus, modLabel, pctNum } from './text';
import type { Fam, Mod, MetaState, ScientistId, Trait } from './types';

/**
 * 성장 → 방어선 강화 (DefenseBonus).
 *
 * 1. 모든 효과를 '더하는 양'으로 모은다 (Acc). 같은 종류는 더하기로 겹친다.
 * 2. 1 에서 더하거나 빼서 배율을 만들고, 상한(CAP)에서 자른다.
 * 새 상태(시작 세 사람 ★1·Lv1, 장비 없음, 지도자 없음)는 정확히 NO_BONUS 가 된다.
 * 모든 효과는 좋아지는 쪽이라, 무엇을 올려도 어떤 값도 나빠지지 않는다.
 */

interface G3 {
  p: number;
  cd: number;
  rc: number;
}
export interface Acc {
  power: Record<Fam, number>;
  powerAll: number;
  range: Record<Fam, number>;
  rangeAll: number;
  rate: number;
  cost: number;
  budget0: number;
  income: number;
  trust0: number;
  trust: number;
  normCost: number;
  leak: number;
  vs: Partial<Record<Trait, number>>;
  dependency: number;
  cardSlots: number;
  leaderPower: number;
  gAll: G3;
  gSelf: Partial<Record<ScientistId, G3>>;
}

const fam0 = (): Record<Fam, number> => ({ detect: 0, block: 0, respond: 0, recover: 0 });
export function emptyAcc(): Acc {
  return {
    power: fam0(),
    powerAll: 0,
    range: fam0(),
    rangeAll: 0,
    rate: 0,
    cost: 0,
    budget0: 0,
    income: 0,
    trust0: 0,
    trust: 0,
    normCost: 0,
    leak: 0,
    vs: {},
    dependency: 0,
    cardSlots: 0,
    leaderPower: 0,
    gAll: { p: 0, cd: 0, rc: 0 },
    gSelf: {},
  };
}

const self = (a: Acc, id: ScientistId): G3 => (a.gSelf[id] ??= { p: 0, cd: 0, rc: 0 });

export function applyMod(a: Acc, m: Mod, owner?: ScientistId): void {
  switch (m.k) {
    case 'power':
      if (m.fam === 'all') a.powerAll += m.v;
      else a.power[m.fam] += m.v;
      return;
    case 'range':
      if (m.fam === 'all') a.rangeAll += m.v;
      else a.range[m.fam] += m.v;
      return;
    case 'vs':
      a.vs[m.trait] = (a.vs[m.trait] ?? 0) + m.v;
      return;
    case 'gPower':
      a.gAll.p += m.v;
      return;
    case 'gCooldown':
      a.gAll.cd += m.v;
      return;
    case 'gRecover':
      a.gAll.rc += m.v;
      return;
    case 'selfPower':
      if (owner) self(a, owner).p += m.v;
      return;
    case 'selfCooldown':
      if (owner) self(a, owner).cd += m.v;
      return;
    case 'selfRecover':
      if (owner) self(a, owner).rc += m.v;
      return;
    default:
      a[m.k] += m.v;
  }
}

/** 지도자 효과의 지금 값 (별에 따라) */
export function leaderPassive(id: keyof typeof LEADER, stars: number): Mod {
  const d = LEADER[id];
  const v = d.passive.byStars[Math.max(1, Math.min(5, stars)) - 1];
  return { ...d.passive.mod, v } as Mod;
}

/** 지금 상태의 모든 효과를 모은다 (상한 전) */
export function collect(s: MetaState): Acc {
  const a = emptyAcc();
  // 장착한 장비
  for (const slotId of SLOT_IDS) {
    const uid = s.equip[slotId];
    const item = uid ? findGear(s, uid) : undefined;
    if (!item) continue;
    const def = GEAR_DEF[item.def];
    const v = gearMain(item.def, item.grade, item.level);
    const fam = SLOT_FAM[def.slot];
    if (fam) a.power[fam] += v;
    else if (def.slot === 'comm') a.leak += v;
    else a.income += v;
    for (const effect of def.effects) {
      const mod = activeGearMod(effect, item.grade);
      if (mod) applyMod(a, mod);
    }
  }
  // 과학자: 보유 효과는 늘, 출전 효과와 레벨·별은 그 수호자에게
  for (const id of SCIENTIST_IDS) {
    const c = s.sci[id];
    if (!c.owned) continue;
    const b = guardianBase(id, c);
    if (b.power || b.cooldown || b.recover) {
      const g = self(a, id);
      g.p += b.power;
      g.cd += b.cooldown;
      g.rc += b.recover;
    }
    for (const e of SCIENTIST[id].effects) if (c.stars >= e.stars) applyMod(a, e.mod, id);
  }
  // 지도자
  if (s.leader && s.ldr[s.leader].owned) {
    const c = s.ldr[s.leader];
    applyMod(a, leaderPassive(s.leader, c.stars));
    if (c.stars >= 3) applyMod(a, LEADER[s.leader].extra);
    a.leaderPower += leaderBase(s.leader, c);
  }
  return a;
}

const r4 = (x: number): number => Math.round(x * 10000) / 10000;
const up = (x: number, cap: number): number => r4(Math.min(cap, 1 + Math.max(0, x)));
const down = (x: number, min: number): number => r4(Math.max(min, 1 - Math.max(0, x)));

/** 방어선에 넘길 강화. 빈 칸 없이 모든 값을 채운다 */
export function computeBonus(s: MetaState): DefenseBonus {
  const a = collect(s);
  const b = noBonus();
  // 저장에는 계속 인스턴스 UID를 쓰고, 전투에는 장착한 시설의 종류만 넘긴다.
  for (const role of ['respond', 'detect', 'block'] as const) {
    const uid = s.equip[role];
    const item = uid ? findGear(s, uid) : undefined;
    if (item && GEAR_DEF[item.def].slot === role) (b.models ??= {})[role] = item.def;
  }
  for (const f of FACILITY_FAMILIES) {
    b.power[f] = up(a.power[f] + a.powerAll, CAP.power);
    // 복구 센터는 사거리가 없다
    if (f !== 'recover') b.range[f] = up(a.range[f] + a.rangeAll, CAP.range);
  }
  b.rate = up(a.rate, CAP.rate);
  b.cost = down(a.cost, CAP.costMin);
  b.budget0 = Math.round(Math.min(CAP.budget0, Math.max(0, a.budget0)));
  b.income = up(a.income, CAP.income);
  b.trust0 = Math.round(Math.min(CAP.trust0, Math.max(0, a.trust0)));
  b.trust = up(a.trust, CAP.trust);
  b.normCost = down(a.normCost, CAP.normCostMin);
  b.leak = down(a.leak, CAP.leakMin);
  for (const [t, v] of Object.entries(a.vs) as [Trait, number][]) if (v > 0) b.vsTrait[t] = up(v, CAP.vs);
  b.dependency = down(a.dependency, CAP.dependencyMin);
  b.cardSlots = Math.round(Math.min(CAP.cardSlots, Math.max(0, a.cardSlots)));
  for (const id of GUARDIANS) {
    const g = a.gSelf[id] ?? { p: 0, cd: 0, rc: 0 };
    const p = g.p + a.gAll.p;
    const cd = g.cd + a.gAll.cd;
    const rc = g.rc + a.gAll.rc;
    if (p > 0 || cd > 0 || rc > 0)
      b.guardian[id] = { power: up(p, CAP.gPower), cooldown: down(cd, CAP.gCooldownMin), recover: down(rc, CAP.gRecoverMin) };
  }
  b.guardians = s.guardians.filter((id) => s.sci[id]?.owned).slice(0, 2);
  if (s.leader && s.ldr[s.leader].owned) {
    b.leader = LEADER[s.leader].ability;
    b.leaderPower = up(a.leaderPower, CAP.leaderPower);
  }
  return b;
}

// ───────── 전력 ─────────

/**
 * 전력: 한 줄로 보이는 큰 수. 효과를 가중치로 더하되 상한(CAP)까지만 센다.
 * 상한 아래에서는 레벨을 올릴 때마다 반드시 오르고, 상한에 닿은 효과는 더 올려도 전력이 늘지 않는다
 * (그래서 자동 장착이 상한에서 버려지는 효과를 고르지 않는다).
 *
 *   전력 = 1,000
 *        + 1,000 × (시설 갈래별 효과 더함의 합)      + 400 × (사거리 더함의 합, 복구 센터는 사거리가 없어 뺀다)
 *        + 2,500 × (대응팀 공격 속도 + 건설비 감소 + 예산 수입 + 신뢰 손실 감소)
 *        + 3 × 시작 예산 + 6 × 최대 신뢰 + 800 × (신뢰 회복 + 규범의 대가 감소) + 600 × 예산 잠식 피해 감소
 *        + 300 × (위협 성질별 피해 더함의 합) + 300 × 카드 칸
 *        + 수호자: (1,500 × 위력 + 1,000 × 기술 대기시간 감소 + 500 × 복귀 시간 감소)
 *                  — 출전자는 1배, 나머지 보유자는 0.2배 (출전자를 정하지 않았으면 가장 센 한 명을 0.8배 더 센다)
 *        + 지도자: 300 + 1,500 × 고유 능력 효과 더함
 *        + 모은 인물: 별마다 20, 레벨마다 3 (출전하지 않은 인물도)
 * 장착하지 않은 장비는 전력에 들어가지 않는다.
 */
export const POWER_W = {
  base: 1000,
  power: 1000,
  range: 400,
  big: 2500,
  budget0: 3,
  trust0: 6,
  trust: 800,
  dependency: 600,
  vs: 300,
  cardSlots: 300,
  gPower: 1500,
  gCooldown: 1000,
  gRecover: 500,
  reserve: 0.2,
  leader: 300,
  leaderPower: 1500,
  star: 20,
  level: 3,
};

/** 더하는 양을 0 과 상한 사이로 */
const cl = (x: number, hi: number): number => Math.min(hi, Math.max(0, x));

/** 시설·예산·신뢰 쪽 효과의 점수 (바탕 1,000 · 수호자 · 지도자 · 인물은 뺀다). 상한까지만 센다 */
export function econScore(a: Acc): number {
  const W = POWER_W;
  let p = 0;
  for (const f of FACILITY_FAMILIES) {
    p += W.power * cl(a.power[f] + a.powerAll, CAP.power - 1);
    if (f !== 'recover') p += W.range * cl(a.range[f] + a.rangeAll, CAP.range - 1);
  }
  p += W.big * (cl(a.rate, CAP.rate - 1) + cl(a.cost, 1 - CAP.costMin) + cl(a.income, CAP.income - 1) + cl(a.leak, 1 - CAP.leakMin));
  p += W.budget0 * cl(a.budget0, CAP.budget0) + W.trust0 * cl(a.trust0, CAP.trust0);
  p += W.trust * (cl(a.trust, CAP.trust - 1) + cl(a.normCost, 1 - CAP.normCostMin)) + W.dependency * cl(a.dependency, 1 - CAP.dependencyMin);
  for (const v of Object.values(a.vs)) p += W.vs * cl(v ?? 0, CAP.vs - 1);
  p += W.cardSlots * cl(a.cardSlots, CAP.cardSlots);
  return p;
}

/** 수호자 한 명의 점수 (위력 · 기술 대기시간 · 복귀 시간). 상한까지만 센다 */
export const g3Score = (p: number, cd: number, rc: number): number =>
  POWER_W.gPower * cl(p, CAP.gPower - 1) + POWER_W.gCooldown * cl(cd, 1 - CAP.gCooldownMin) + POWER_W.gRecover * cl(rc, 1 - CAP.gRecoverMin);

export function scoreOf(s: MetaState, a: Acc): number {
  const W = POWER_W;
  let p = W.base + econScore(a);
  // 수호자
  const gScore = (id: ScientistId): number => {
    const g = a.gSelf[id] ?? { p: 0, cd: 0, rc: 0 };
    return g3Score(g.p + a.gAll.p, g.cd + a.gAll.cd, g.rc + a.gAll.rc);
  };
  const owned = SCIENTIST_IDS.filter((id) => s.sci[id].owned);
  const deployed = s.guardians.filter((id) => s.sci[id]?.owned);
  if (deployed.length) {
    for (const id of owned) p += gScore(id) * (deployed.includes(id) ? 1 : W.reserve);
  } else if (owned.length) {
    const xs = owned.map(gScore);
    p += Math.max(...xs) * (1 - W.reserve) + xs.reduce((x, y) => x + y, 0) * W.reserve;
  }
  // 지도자
  if (s.leader && s.ldr[s.leader].owned) p += W.leader + W.leaderPower * cl(a.leaderPower, CAP.leaderPower - 1);
  // 모은 인물
  for (const id of SCIENTIST_IDS) {
    const c = s.sci[id];
    if (c.owned) p += W.star * (c.stars - 1) + W.level * (c.level - 1);
  }
  for (const id of LEADER_IDS) {
    const c = s.ldr[id];
    if (c.owned) p += W.star * (c.stars - 1) + W.level * (c.level - 1);
  }
  return Math.round(p);
}

export function powerScore(s: MetaState): number {
  return scoreOf(s, collect(s));
}

// ───────── 강화 합계 (장착 화면의 '효과 합계') ─────────

export interface BonusLine {
  key: string;
  label: string;
  text: string;
  /** 상한에 닿았는가 */
  capped: boolean;
}

/** 강화 없음과 다른 값만, 읽기 좋은 줄로 (이름은 효과 줄과 같다) */
export function bonusLines(s: MetaState): BonusLine[] {
  const b = computeBonus(s);
  const out: BonusLine[] = [];
  const pct = (x: number): string => `${pctNum(Math.abs(x - 1) * 100)}%`;
  for (const f of FACILITY_FAMILIES)
    if (b.power[f] !== 1)
      out.push({ key: `power.${f}`, label: modLabel({ k: 'power', fam: f, v: 0 }), text: `+${pct(b.power[f])}`, capped: b.power[f] >= CAP.power });
  for (const f of FACILITY_FAMILIES)
    if (f !== 'recover' && b.range[f] !== 1)
      out.push({ key: `range.${f}`, label: modLabel({ k: 'range', fam: f, v: 0 }), text: `+${pct(b.range[f])}`, capped: b.range[f] >= CAP.range });
  const mul = (k: 'rate' | 'cost' | 'income' | 'leak' | 'trust' | 'normCost' | 'dependency', v: number, capped: boolean): void => {
    const m = { k, v: 0 } as Mod;
    if (v !== 1) out.push({ key: k, label: modLabel(m), text: `${modIsMinus(m) ? '−' : '+'}${pct(v)}`, capped });
  };
  mul('rate', b.rate, b.rate >= CAP.rate);
  mul('cost', b.cost, b.cost <= CAP.costMin);
  mul('income', b.income, b.income >= CAP.income);
  mul('leak', b.leak, b.leak <= CAP.leakMin);
  mul('trust', b.trust, b.trust >= CAP.trust);
  mul('normCost', b.normCost, b.normCost <= CAP.normCostMin);
  mul('dependency', b.dependency, b.dependency <= CAP.dependencyMin);
  if (b.budget0) out.push({ key: 'budget0', label: modLabel({ k: 'budget0', v: 0 }), text: `+${b.budget0}`, capped: b.budget0 >= CAP.budget0 });
  if (b.trust0) out.push({ key: 'trust0', label: modLabel({ k: 'trust0', v: 0 }), text: `+${b.trust0}`, capped: b.trust0 >= CAP.trust0 });
  if (b.cardSlots) out.push({ key: 'cardSlots', label: modLabel({ k: 'cardSlots', v: 0 }), text: `+${b.cardSlots}`, capped: true });
  for (const [t, v] of Object.entries(b.vsTrait) as [Trait, number][])
    out.push({ key: `vs.${t}`, label: modLabel({ k: 'vs', trait: t, v: 0 }), text: `+${pct(v)}`, capped: v >= CAP.vs });
  // 고유 능력을 더 세게 하는 몫이 있을 때만 적는다 (+0% 는 적지 않는다)
  if (b.leader && b.leaderPower > 1)
    out.push({ key: 'leaderPower', label: modLabel({ k: 'leaderPower', v: 0 }), text: `+${pct(b.leaderPower)}`, capped: b.leaderPower >= CAP.leaderPower });
  return out;
}

/** 칸 이름 (장착 화면) */
export const slotMainLabel = (id: keyof typeof SLOT): string => SLOT[id].main;
