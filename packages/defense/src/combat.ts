import { nextFloat, seedState } from '@lr/sim-core';
import { ENEMY_MASK, TRAIT_BIT } from './data';
import { LEVEL } from './levels';
import { FACILITY_MODELS, facilityModel, modelLevel } from './facilityModels';
import type { FacilityModels } from './facilityModels';
import type { CombatState, CombatUpgradeId, DefWorld, FacilityId, TraitId } from './types';

// 한 판에서 3, 20, 52, 105, 185번째 위협을 막았을 때 선택한다.
export const COMBAT_XP = [3, 17, 32, 53, 80] as const;

interface CombatUpgrade {
  name: string;
  detail: string;
  facility: FacilityId | null;
  needs?: TraitId;
}

export const COMBAT_UPGRADES: Record<CombatUpgradeId, CombatUpgrade> = {
  firepower: { name: '대응팀 집중 훈련', detail: '모든 대응팀의 공격 피해가 10% 늘어납니다.', facility: 'respond' },
  checkpoint: { name: '검문 인력 증원', detail: '모든 검문소가 위협을 20% 더 오래 붙잡습니다.', facility: 'block' },
  radar: { name: '감시망 확장', detail: '모든 감시소의 탐지 반경이 18% 넓어집니다.', facility: 'detect' },
  relief: { name: '복구 물자 지원', detail: '웨이브마다 복구 센터에서 받는 예산이 25% 늘어납니다.', facility: 'recover' },
  supplies: { name: '현장 보급', detail: '지금 예산을 35 받습니다.', facility: null },
  procurement: { name: '공동 조달', detail: '시설을 짓거나 올리는 비용이 7% 줄어듭니다.', facility: null },
  recharge: { name: '방어막 충전', detail: '도시 방어막이 30% 더 빠르게 충전됩니다.', facility: null },
  coordination: { name: '수호자 교대', detail: '수호자 기술의 남은 대기 시간과 다음 대기 시간이 15% 줄어듭니다.', facility: null },
  repair: { name: '예비 대피소', detail: '지금 신뢰와 최대 신뢰가 각각 6 오릅니다.', facility: null },
  insulation: { name: '예비 회선', detail: '오작동으로 시설이 멈추는 시간이 30% 줄어듭니다.', facility: null, needs: 'jam' },
  interceptor: { name: '분산 대응', detail: '분열형 위협과 소형 봇·드론에게 주는 피해가 18% 늘어납니다.', facility: null, needs: 'split' },
  heavy: { name: '대형 위협 추적', detail: '보스를 포함한 대형 위협에게 주는 피해가 18% 늘어납니다.', facility: null, needs: 'big' },
};

export function combatModel(id: CombatUpgradeId, models?: FacilityModels) {
  const role = COMBAT_UPGRADES[id].facility;
  return role ? facilityModel({ models }, role) : null;
}

export function combatCard(id: CombatUpgradeId, models?: FacilityModels): CombatUpgrade {
  const base = COMBAT_UPGRADES[id];
  const modelId = combatModel(id, models);
  if (!modelId) return base;
  const model = FACILITY_MODELS[modelId];
  return { ...base, name: model.cardName, detail: model.cardDetail };
}

/** Show the lowest-level installed facility when different levels are present. */
export function cardFacilityLevel(w: DefWorld, id: CombatUpgradeId): 1 | 2 | 3 {
  const role = COMBAT_UPGRADES[id].facility;
  let level: 1 | 2 | 3 | null = null;
  for (const region of w.regions) for (const site of region.sites) {
    if (site && site.kind === role && (!level || site.level < level)) level = site.level;
  }
  return level ?? 1;
}

/** A forecast and its receipt use exactly the same battle stats. index points to a past pick. */
export function modelCardChange(w: DefWorld, id: CombatUpgradeId, index = w.combat.picked.length) {
  const role = COMBAT_UPGRADES[id].facility;
  if (!role || role === 'recover') return null;
  const model = facilityModel(w.cfg.bonus, role);
  if (!['sequencer', 'thermalCam', 'drone', 'airFilter'].includes(model)) return null;
  const level = index < w.combat.picked.length ? w.combat.pickedLevels?.[index] ?? 1 : cardFacilityLevel(w, id);
  const rank = w.combat.picked.slice(0, index).filter(pick => pick === id).length;
  const value = (n: number) => {
    const st = modelLevel(w.cfg.bonus, role, level, n);
    if (model === 'sequencer') return st.chain!;
    if (model === 'airFilter') return st.slow!;
    return st.mark! * w.cfg.bonus.power.detect + (st.camoMark ?? 0) + (st.extraMark ?? 0);
  };
  return { level: model === 'sequencer' ? null : level, before: Math.round(value(rank) * 100), after: Math.round(value(rank + 1) * 100) };
}

export function newCombat(seed: number): CombatState {
  return { level: 1, xp: 0, next: COMBAT_XP[0], offer: null, picked: [], rng: seedState(seed ^ 0x3e16b757), readyAt: 0 };
}

export function combatPaused(w: DefWorld): boolean {
  return !!(w.combat.offer || w.norms.offer);
}

/** 설치한 시설 하나와 현재 판에 맞는 특수 효과를 우선 제시한 뒤 나머지를 채운다. */
export function drawCombatOffer(w: DefWorld): CombatUpgradeId[] {
  const sites = w.regions.flatMap(r => r.sites);
  const built = new Set(sites.map(f => f?.kind));
  const canBuild = sites.some(f => !f || f.level < 3);
  // 이미 지나간 위협을 상대하는 카드는 뽑지 않는다.
  let threats = 0;
  for (const e of w.enemies) if (!e.dead) threats |= ENEMY_MASK[e.kind] | e.extra;
  for (const e of w.waves.queue) threats |= ENEMY_MASK[e.kind];
  if (!w.cfg.noWaves) {
    for (const wave of LEVEL[w.cfg.level].waves.slice(w.waves.started)) {
      for (const [kind] of wave.g) threats |= ENEMY_MASK[kind];
    }
  }
  const pool = (Object.keys(COMBAT_UPGRADES) as CombatUpgradeId[]).filter(id => {
    const card = COMBAT_UPGRADES[id];
    if (card.facility) return built.has(card.facility);
    if (card.needs) return !!(threats & TRAIT_BIT[card.needs]);
    return canBuild || (id !== 'procurement' && id !== 'supplies');
  });
  // 먼저 한 번 섞는다. 같은 시드의 같은 배치에서는 카드 순서도 같다.
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(nextFloat(w.combat) * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const selected = new Set<CombatUpgradeId>();
  const facilities = pool.filter(id => COMBAT_UPGRADES[id].facility && COMBAT_UPGRADES[id].facility !== 'recover');
  const special = pool.find(id => COMBAT_UPGRADES[id].needs) ?? pool.find(id => !COMBAT_UPGRADES[id].facility);
  for (const id of facilities.slice(0, 2)) selected.add(id);
  if (!facilities.length && pool.includes('relief')) selected.add('relief');
  if (special) selected.add(special);
  for (const id of pool) {
    if (selected.size === 4) break;
    selected.add(id);
  }
  return pool.filter(id => selected.has(id));
}
