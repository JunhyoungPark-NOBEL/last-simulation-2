import {
  GEAR_DEF,
  GEAR_MAX_LEVEL,
  GUARD,
  LDR_MAX_LEVEL,
  LEAD,
  MAIN_BASE,
  MAIN_PER,
  MAX_STARS,
  RECRUIT_COST,
  SCI_MAX_LEVEL,
  SLOT,
  STAR_COST,
  charGrade,
  gearFundsAt,
  gearPlansAt,
  isScientist,
  ldrFundsAt,
  sciFundsAt,
  sciNotesAt,
} from './data';
import type { CharId, CharState, Cost, GearEffect, GearItem, GradeIndex, Mod } from './types';

/**
 * 순수한 셈: 주 능력치, 최고 레벨, 레벨 비용, 들인 비용, 별 비용.
 */

// ───────── 장비 ─────────

export const gearMaxLevel = (g: GradeIndex): number => GEAR_MAX_LEVEL[g];

export function activeGearMod(effect: GearEffect, grade: GradeIndex): Mod | null {
  if (grade >= effect.unlock) return effect.mod;
  return effect.starting ? { ...effect.mod, v: effect.starting } : null;
}

/** Only the increase is gained at the unlock grade. */
export function gearUnlockMod(effect: GearEffect): Mod {
  if (!effect.starting) return effect.mod;
  return { ...effect.mod, v: Math.round((effect.mod.v - effect.starting) * 10000) / 10000 };
}

/** 장비의 주 능력치 (비율, 0.155 = 15.5%). 통신은 신뢰 손실을 줄이는 양 */
export function gearMain(def: string, grade: GradeIndex, level: number): number {
  const slot = SLOT[GEAR_DEF[def].slot];
  const pct = (MAIN_BASE[grade] + MAIN_PER[grade] * (Math.max(1, level) - 1)) * slot.k;
  return Math.round(pct * 100) / 10000;
}

/** 장비 레벨 L → L+1 비용 */
export function gearStepCost(level: number): Cost[] {
  return [
    { currency: 'funds', amount: gearFundsAt(level) },
    { currency: 'plans', amount: gearPlansAt(level) },
  ];
}

/** 레벨 1 에서 지금 레벨까지 들인 연구비·설계도 */
export function gearInvested(level: number): { funds: number; plans: number } {
  let funds = 0;
  let plans = 0;
  for (let L = 1; L < level; L++) {
    funds += gearFundsAt(L);
    plans += gearPlansAt(L);
  }
  return { funds, plans };
}

export function gearOf(item: GearItem) {
  return GEAR_DEF[item.def];
}

// ───────── 인물 ─────────

export function charMaxLevel(id: CharId, stars: number): number {
  const s = Math.max(1, Math.min(MAX_STARS, stars));
  return isScientist(id) ? SCI_MAX_LEVEL[s] : LDR_MAX_LEVEL[s];
}

/** 인물 레벨 L → L+1 비용 */
export function charStepCost(id: CharId, level: number): Cost[] {
  return isScientist(id)
    ? [
        { currency: 'funds', amount: sciFundsAt(level) },
        { currency: 'notes', amount: sciNotesAt(level) },
      ]
    : [{ currency: 'funds', amount: ldrFundsAt(level) }];
}

/** 다음 별(또는 영입)에 드는 조각. 다 찼으면 0 */
export function nextStarCost(id: CharId, c: CharState): number {
  if (!c.owned) return RECRUIT_COST[charGrade(id)];
  return c.stars >= MAX_STARS ? 0 : STAR_COST[c.stars];
}

/** 별을 끝까지 올리는 데 아직 더 필요한 조각 (가진 조각을 뺀 값) */
export function shardsToMax(id: CharId, c: CharState): number {
  let need = 0;
  if (!c.owned) need += RECRUIT_COST[charGrade(id)];
  for (let s = Math.max(1, c.stars); s < MAX_STARS; s++) need += STAR_COST[s];
  return Math.max(0, need - c.shards);
}

/** 수호자 세기의 바탕 (레벨·별·등급). 효과는 bonus.ts 가 더한다 */
export function guardianBase(id: CharId, c: CharState): { power: number; cooldown: number; recover: number } {
  if (!c.owned) return { power: 0, cooldown: 0, recover: 0 };
  const g = charGrade(id);
  return {
    power: GUARD.grade[g] + GUARD.powerLv * (c.level - 1) + GUARD.powerStar * (c.stars - 1),
    cooldown: GUARD.cooldownLv * (c.level - 1),
    recover: GUARD.recoverLv * (c.level - 1),
  };
}

/** 지도자 고유 능력 세기의 바탕 (1 을 뺀 더하는 양) */
export function leaderBase(id: CharId, c: CharState): number {
  if (!c.owned) return 0;
  return LEAD.grade[charGrade(id)] + LEAD.lv * (c.level - 1) + LEAD.star * (c.stars - 1);
}
