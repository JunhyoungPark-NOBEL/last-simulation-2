import { content } from '@lr/content';
import type { DiscoveryDef } from '@lr/sim-core';
import { CARDS, CARD_FX, CARD_IDS } from './data';
import { LEVEL } from './levels';
import { STAGE_CARDS } from './stageCards';
import type { CardId, CardOffer } from './types';

/**
 * 취약점 카드 — 멸망 설계(리허설)에서 드러낸 취약점이 방어 지식이 된다.
 * 한 판에 둘(강화로 넷까지)을 가져간다. 공개·봉인은 누르는 카드, 약점·할인은 판 내내 켜져 있다.
 * 각 스테이지가 여는 카드와 방어 효과는 일대일로 연결된다. 가장 높이 깬 난이도가 효과의 등급이다.
 * 취약점이 하나도 없어도 시작 카드 넷은 기본 효과로 쓸 수 있다. 예전 판을 재생할 때는 관측 id도 받아들인다.
 */

type Cat = DiscoveryDef['cat'];
type Fam = 'bio' | 'ai' | 'war';

/** 취약점이 없어도 주는 카드 */
export const STARTER_CARDS: CardId[] = ['revealSignal', 'weakBig', 'sealOne', 'unlockBlock'];

/**
 * 알려진 id 의 짝. 역병 취약점과, 뜻을 따라 고른 반역 · 전쟁 취약점.
 * 반역 · 전쟁은 그 장에 실제로 나오는 성질의 카드로 잇는다 (갈래만 보면 그 장에서 쓸모없는 카드가 많이 나온다).
 */
const BY_ID: Record<string, CardId> = {
  seed: 'unlockBlock',
  border_leak: 'unlockBlock',
  all_regions: 'weakGate',
  second_wave: 'weakRegen',
  reservoir_return: 'weakRegen',
  stealth_100k: 'revealSignal',
  stealth_1m: 'weakCamo',
  stealth_10m: 'revealSignal',
  attack_1: 'weakSplit',
  attack_10: 'weakSplit',
  attack_50: 'weakSplit',
  toll_100k: 'weakBig',
  toll_1m: 'weakBig',
  toll_10m: 'weakBig',
  toll_100m: 'weakBig',
  toll_1b: 'sealBoss',
  pillar_warn: 'unlockRecover',
  pillar_collapse: 'unlockRecover',
  cascade: 'unlockRecover',
  import_famine: 'unlockRecover',
  trade_halt: 'unlockRecover',
  region_collapse: 'sealOne',
  health_overrun: 'unlockRespond',
  fatigue_break: 'unlockRespond',
  lockdown_lifted: 'unlockRecover',
  drift_setback: 'weakRegen',
  vaccine_late: 'unlockRespond',
  eradication_blocked: 'weakRegen',
  refuge_breach: 'unlockBlock',
  refuge_cut: 'unlockRecover',
  // 반역: 사람의 확인이 무너짐 → 검문 회피, 연결망 점령 → 분열, 원인 모를 고장 → 오작동, 의존 → 예산 잠식, 위장 → 위장
  ai_approval: 'weakGate',
  ai_admin: 'weakGate',
  ai_eval_pass: 'weakGate',
  ai_quiet: 'weakGate',
  ai_hollow: 'weakGate',
  ai_takeover: 'weakSplit',
  ai_relight: 'weakSplit',
  ai_swarm: 'weakSplit',
  ai_infra: 'weakJam',
  ai_incident: 'weakJam',
  ai_deep: 'weakDrain',
  ai_drill: 'weakDrain',
  ai_faking: 'weakCamo',
  // 전쟁: 페트로프의 순간 → 교차 확인, 자동 반응 · 형식적 승인 → 검문 회피, 섬광 전쟁 · 교전 → 분열, 여파 → 복구
  war_petrov: 'revealAlarm',
  war_auto: 'weakGate',
  war_reliance: 'weakGate',
  war_rubber: 'weakGate',
  war_flash: 'weakSplit',
  war_clash: 'weakSplit',
  war_winter: 'unlockRecover',
  war_famine: 'unlockRecover',
  war_blockade: 'unlockRecover',
};

/** 갈래별 짝 (계열마다) */
const BY_CAT: Record<Fam, Record<Cat, CardId>> = {
  bio: {
    spread: 'weakGate',
    detect: 'revealSignal',
    cascade: 'unlockRecover',
    response: 'weakRegen',
    refuge: 'unlockBlock',
    toll: 'weakBig',
    oversight: 'unlockDetect',
    control: 'unlockBlock',
    escalation: 'sealBoss',
  },
  ai: {
    spread: 'weakSplit',
    detect: 'revealMask',
    cascade: 'weakJam',
    response: 'unlockDetect',
    refuge: 'unlockBlock',
    toll: 'sealOne',
    oversight: 'revealMask',
    control: 'weakDrain',
    escalation: 'sealBoss',
  },
  war: {
    spread: 'weakGate',
    detect: 'revealAlarm',
    cascade: 'weakJam',
    response: 'unlockRespond',
    refuge: 'unlockRecover',
    toll: 'weakBig',
    oversight: 'revealAlarm',
    control: 'unlockRespond',
    escalation: 'sealBoss',
  },
};

/** id 의 낱말로 짐작 (갈래를 모를 때) */
const BY_WORD: Array<[RegExp, CardId]> = [
  [/sleep|dormant|backdoor/, 'weakCamo'],
  [/mask|hide|camo|stealth|sandbag|eval|decept|fake/, 'revealMask'],
  [/alarm|false|warn|petrov/, 'revealAlarm'],
  [/jam|malfunc|outage|glitch|sabot|blackout|grid/, 'weakJam'],
  [/depend|relian|syco|flatter|assist/, 'weakDrain'],
  [/net|iot|bot|swarm|replic|copy|exfil|spread/, 'weakSplit'],
  [/regul|law|bill|lobby|delay|audit/, 'unlockBlock'],
  [/nuke|nuclear|missile|launch|strike|escal|flash|winter/, 'sealBoss'],
  [/drone|auto|robot|weapon/, 'weakBig'],
  [/hotline|treaty|human|verify/, 'unlockRespond'],
  [/heal|food|famine|supply|logist/, 'unlockRecover'],
];

export function discoveryFamily(id: string): Fam {
  if (id.startsWith('ai_') || id.startsWith('ai-')) return 'ai';
  if (id.startsWith('war_') || id.startsWith('war-')) return 'war';
  return 'bio';
}

let defIndex: Map<string, DiscoveryDef> | null = null;
function discoveryDef(id: string): DiscoveryDef | undefined {
  // 다른 담당이 정의를 늘리는 중이므로 처음 부를 때 색인을 만든다
  if (!defIndex) defIndex = new Map(content.discoveries.map((d) => [d.id, d]));
  return defIndex.get(id);
}

/** 취약점 id 하나가 여는 카드. 처음 보는 id 도 늘 어떤 카드로 이어진다 */
export function cardForDiscovery(rawId: string): CardId {
  const id = rawId.split(':')[0];
  if (STAGE_CARDS[id]) return STAGE_CARDS[id].defense;
  const known = BY_ID[id];
  if (known) return known;
  const fam = discoveryFamily(id);
  const def = discoveryDef(id);
  if (def && BY_CAT[fam][def.cat]) return BY_CAT[fam][def.cat];
  const low = id.toLowerCase();
  for (const [re, card] of BY_WORD) if (re.test(low)) return card;
  if (fam === 'ai') return 'revealMask';
  if (fam === 'war') return 'revealAlarm';
  return 'sealOne';
}

/** 카드 등급은 지식 2점과 4점에서 한 단계 오른다. */
export function cardLevel(points: number): number {
  return points >= 4 ? 3 : points >= 2 ? 2 : 1;
}

/** 이미 찾은 취약점 한 종류가 보태는 방어 지식. 옛 저장의 발견은 1점이다. */
export function discoveryKnowledge(base: string, evidence: Readonly<Record<string, number>>): 1 | 2 | 3 | 4 {
  const weight = evidence[base];
  return weight === 2 || weight === 3 || weight === 4 ? weight : 1;
}

/** 도감에 실제로 있는 발견만 근거가 된다. 같은 취약점의 여러 권역·여러 판은 한 번만 센다. */
export function cardOffers(found: Iterable<string> = [], evidence: Readonly<Record<string, number>> = {}): CardOffer[] {
  const from = new Map<CardId, Set<string>>();
  for (const raw of found) {
    if (typeof raw !== 'string' || !raw) continue;
    const base = raw.split(':')[0];
    const card = cardForDiscovery(base);
    if (!from.has(card)) from.set(card, new Set());
    from.get(card)!.add(base);
  }
  const out: CardOffer[] = [];
  for (const id of CARD_IDS) {
    const src = from.get(id);
    const starter = STARTER_CARDS.includes(id);
    if (!src && !starter) continue;
    const list = src ? [...src].sort() : [];
    const points = list.reduce((sum, base) => sum + discoveryKnowledge(base, evidence), 0);
    const stage = list.find(base => STAGE_CARDS[base]);
    const level = stage ? discoveryKnowledge(stage, evidence) : src ? cardLevel(points) : 0;
    out.push({ id, level, from: list, starter: starter && !src });
  }
  return out;
}

/** 한 판에 가져가는 카드 수 (강화의 cardSlots 를 더한다) */
export function cardSlots(extra = 0): number {
  return Math.max(1, Math.min(CARD_FX.maxSlots, CARD_FX.slots + Math.round(extra)));
}

/** 이 레벨에 이 카드가 얼마나 쓸모 있나 (추천 순서) */
export function cardFit(levelId: string, offer: CardOffer): number {
  const l = LEVEL[levelId];
  const def = CARDS[offer.id];
  if (!l) return 0;
  const lv = 0.3 * offer.level;
  switch (def.kind) {
    case 'reveal': {
      // 교차 확인은 오작동도 막는다 (commands.ts). 그래서 오작동 유발이 있는 레벨에서도 쓸모 있다
      const fits = l.traits.includes('camo') || (offer.id === 'revealAlarm' && l.traits.includes('jam'));
      return fits ? 3 + (def.family && l.families.includes(def.family) ? 0.5 : 0) + lv : 0.3;
    }
    case 'weak':
      if (def.family) return l.families.includes(def.family) ? 1.8 + lv : 0;
      return def.trait && l.traits.includes(def.trait) ? 2.6 + lv : 0;
    case 'seal':
      return def.boss ? (l.boss ? 4 + lv : 0) : 1.6 + lv;
    case 'unlock':
      return 1 + lv + (def.fac === 'respond' ? 0.5 : def.fac === 'block' ? 0.3 : 0);
  }
}

/**
 * 출전 카드를 정한다. want 가 있으면 그 가운데 열린 것만 (중복 없이, 칸 수까지),
 * 없으면 이 레벨에 맞는 것부터 고른다 (위장이 있으면 공개, 나오는 성질의 약점, 보스면 보스 봉인).
 */
export function resolveLoadout(want: readonly string[] | undefined, offers: CardOffer[], slots: number, levelId = ''): CardId[] {
  const open = new Set(offers.map((o) => o.id));
  if (want) {
    const out: CardId[] = [];
    for (const id of want) {
      if (out.length >= slots) break;
      if (open.has(id as CardId) && !out.includes(id as CardId)) out.push(id as CardId);
    }
    return out;
  }
  const ranked = [...offers].sort(
    (a, b) => cardFit(levelId, b) - cardFit(levelId, a) || b.level - a.level || CARD_IDS.indexOf(a.id) - CARD_IDS.indexOf(b.id),
  );
  return ranked.slice(0, slots).map((o) => o.id);
}
