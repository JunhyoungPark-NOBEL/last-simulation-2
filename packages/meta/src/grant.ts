import {
  CURRENCY,
  DUP_SHARDS,
  GEAR_DEF,
  LEADER,
  OVERFLOW_LDR,
  OVERFLOW_SCI,
  SCIENTIST,
  SLOT,
  charGrade,
  isScientist,
} from './data';
import { shardsToMax } from './rules';
import { add, charState, charUid, newUid } from './state';
import type { CharId, CurrencyId, GearItem, GradeIndex, IconKey, ItemFamily, LeaderId, MetaState } from './types';

/**
 * 물건과 재화를 주는 공통 함수 (보급과 보상이 함께 쓴다).
 * 중복은 버려지지 않는다: 인물은 조각이 되고, 별이 다 찼으면 연구 노트(과학자)·연구비(지도자)가 된다.
 */

export interface Converted {
  currency: CurrencyId | 'shard';
  name: string;
  amount: number;
}

export function grantGear(s: MetaState, def: string, grade: GradeIndex): { item: GearItem; isNew: boolean } {
  const isNew = !(def in s.seen);
  const item: GearItem = { uid: newUid(s), def, grade, level: 1 };
  s.gear.push(item);
  if (isNew || s.seen[def] < grade) s.seen[def] = grade;
  return { item, isNew };
}

/** 조각을 준다. 별이 다 차서 쓸 데가 없는 만큼은 바꿔 준다 */
export function addShards(s: MetaState, id: CharId, n: number): Converted | null {
  const c = charState(s, id);
  const useful = Math.min(n, shardsToMax(id, c));
  c.shards += useful;
  const rest = n - useful;
  if (rest <= 0) return null;
  const g = charGrade(id);
  if (isScientist(id)) {
    const amount = Math.round((OVERFLOW_SCI[g] * rest) / DUP_SHARDS);
    add(s, 'notes', amount);
    return { currency: 'notes', name: CURRENCY.notes.name, amount };
  }
  const amount = Math.round((OVERFLOW_LDR[g] * rest) / DUP_SHARDS);
  add(s, 'funds', amount);
  return { currency: 'funds', name: CURRENCY.funds.name, amount };
}

/** 인물 카드 한 장. 처음이면 영입(★1·Lv1), 있으면 조각 */
export function grantChar(s: MetaState, id: CharId): { isNew: boolean; converted: Converted | null } {
  const c = charState(s, id);
  if (!c.owned) {
    c.owned = true;
    c.stars = 1;
    c.level = 1;
    return { isNew: true, converted: null };
  }
  const before = c.shards;
  const conv = addShards(s, id, DUP_SHARDS);
  const gained = c.shards - before;
  // 조각이 된 몫을 먼저 보이고, 다 찼을 때만 바뀐 재화를 보인다
  if (conv && gained <= 0) return { isNew: false, converted: conv };
  return { isNew: false, converted: { currency: 'shard', name: `${charName(id)} 조각`, amount: gained } };
}

export function charName(id: CharId): string {
  return isScientist(id) ? SCIENTIST[id].person : LEADER[id as LeaderId].name;
}

export function charFamily(id: CharId): ItemFamily {
  return isScientist(id) ? 'scientist' : 'leader';
}

/** 보급·보상 화면의 이름표 */
export function label(family: ItemFamily, defId: string): { name: string; icon: IconKey; kind: string; uid: string | null } {
  if (family === 'gear') {
    const d = GEAR_DEF[defId];
    return { name: d.name, icon: d.icon, kind: `장비 · ${SLOT[d.slot].name}`, uid: null };
  }
  if (family === 'scientist') {
    const d = SCIENTIST[defId as keyof typeof SCIENTIST];
    return { name: d.person, icon: d.icon, kind: `과학자 · ${d.role}`, uid: charUid(d.id) };
  }
  const d = LEADER[defId as LeaderId];
  return { name: d.name, icon: d.icon, kind: '지도자', uid: charUid(d.id) };
}
