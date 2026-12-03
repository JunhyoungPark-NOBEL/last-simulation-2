import { collect, scoreOf } from './bonus';
import { GEAR_DEF, SLOT_IDS, isLeader, isScientist } from './data';
import { clone, fail, findGear, parseCharUid } from './state';
import { REASON } from './text';
import type { Cmd, LeaderId, MetaState, ScientistId, SlotId } from './types';

/**
 * 장착: 장비는 칸마다 하나, 과학자는 둘까지 출전, 지도자는 하나.
 * equip/unequip 은 uid 하나로 세 가지를 모두 다룬다 (장비 'g12' · 과학자 'sci:epi' · 지도자 'ldr:premier').
 */

export function equip(state: MetaState, uid: string): Cmd<{ slot: SlotId | null }> {
  const item = findGear(state, uid);
  if (item) {
    const slot = GEAR_DEF[item.def].slot;
    const s = clone(state);
    s.equip[slot] = uid;
    return { ok: true, state: s, slot };
  }
  const id = parseCharUid(uid);
  if (!id) return fail('NOT_FOUND', REASON.noItem);
  if (isScientist(id)) {
    if (!state.sci[id].owned) return fail('NOT_OWNED', REASON.notOwned);
    if (state.guardians.includes(id)) return { ok: true, state, slot: null };
    // 새로 고른 사람이 맨 앞에 선다 (한 명만 나가는 레벨에서도 나간다). 둘이 넘으면 가장 오래된 사람이 빠진다
    const r = setGuardians(state, [id, ...state.guardians].slice(0, 2));
    return r.ok ? { ...r, slot: null } : r;
  }
  const r = setLeader(state, id as LeaderId);
  return r.ok ? { ...r, slot: null } : r;
}

export function unequip(state: MetaState, uidOrSlot: string): Cmd {
  const s = clone(state);
  if ((SLOT_IDS as string[]).includes(uidOrSlot)) {
    s.equip[uidOrSlot as SlotId] = null;
    return { ok: true, state: s };
  }
  for (const slot of SLOT_IDS) if (s.equip[slot] === uidOrSlot) s.equip[slot] = null;
  const id = parseCharUid(uidOrSlot);
  if (id && isScientist(id)) s.guardians = s.guardians.filter((g) => g !== id);
  if (id && isLeader(id) && s.leader === id) s.leader = null;
  return { ok: true, state: s };
}

/** 출전시킬 과학자 (0~2명, 영입한 사람만). 비우면 방어선이 장의 기본 수호자를 쓴다 */
export function setGuardians(state: MetaState, ids: string[]): Cmd {
  const list = [...new Set(ids)];
  if (list.length > 2) return fail('BAD_INPUT', REASON.twoGuardians);
  for (const id of list) {
    if (!isScientist(id)) return fail('NOT_FOUND', REASON.noChar);
    if (!state.sci[id].owned) return fail('NOT_OWNED', REASON.notOwned);
  }
  const s = clone(state);
  s.guardians = list as ScientistId[];
  return { ok: true, state: s };
}

/** 지도자 (null 이면 비운다) */
export function setLeader(state: MetaState, id: LeaderId | null): Cmd {
  if (id !== null) {
    if (!isLeader(id)) return fail('NOT_FOUND', REASON.noChar);
    if (!state.ldr[id].owned) return fail('NOT_OWNED', REASON.notOwned);
  }
  const s = clone(state);
  s.leader = id;
  return { ok: true, state: s };
}

/**
 * 칸마다 전력이 가장 높아지는 장비를 낀다 (과학자·지도자는 건드리지 않는다).
 * 칸끼리 상한을 나눠 쓰므로 (예: 신뢰 손실) 한 바퀴로는 모자랄 수 있어, 바뀌는 것이 없을 때까지 몇 바퀴 돈다.
 */
export function autoEquip(state: MetaState): Cmd<{ changed: SlotId[] }> {
  const s = clone(state);
  for (let round = 0; round < 6; round++) {
    let moved = false;
    for (const slot of SLOT_IDS) {
      const cands = s.gear.filter((g) => GEAR_DEF[g.def].slot === slot);
      if (!cands.length) continue;
      const before = s.equip[slot];
      let best = before;
      let bestScore = -Infinity;
      for (const g of cands) {
        s.equip[slot] = g.uid;
        const sc = scoreOf(s, collect(s));
        if (sc > bestScore || (sc === bestScore && g.uid === before)) {
          bestScore = sc;
          best = g.uid;
        }
      }
      s.equip[slot] = best;
      if (best !== before) moved = true;
    }
    if (!moved) break;
  }
  const changed = SLOT_IDS.filter((slot) => s.equip[slot] !== state.equip[slot]);
  return { ok: true, state: s, changed };
}
