import { FACILITY_NAME, TRAIT_NAME } from '@lr/defense';
import { CURRENCY, GRADE_NAME, SLOT } from './data';
import type { CurrencyId, Fam, Mod } from './types';

/**
 * 화면 문장. 수치 옆에는 늘 이름을 적는다 ("1,200 연구비").
 * 짧은 능력치 줄은 게임에서 흔히 쓰는 꼴 ("감시소 사거리 +8%")을 따른다.
 * 시설·위협 성질의 이름은 방어선(@lr/defense)의 것을 그대로 쓴다.
 */

/** 천 단위 쉼표 (환경에 따라 달라지지 않게 직접 넣는다) */
export function num(n: number): string {
  const r = Math.round(n);
  const s = String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return r < 0 ? `−${s}` : s;
}

/** 퍼센트 수: 소수 한 자리까지, 끝의 0 은 지운다 (12.50 → '12.5', 8 → '8') */
export function pctNum(p: number): string {
  const v = Math.round(p * 10) / 10;
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

/** 확률 표기: 유효 숫자 넷 (2.129166 → '2.129', 0.0125 → '0.0125', 16 → '16') */
export function oddsText(pct: number): string {
  if (pct <= 0) return '0';
  const s = pct.toPrecision(4);
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s;
}

/** 받침이 있는가 (조사 고르기) */
export function hasBatchim(word: string): boolean {
  const ch = word.trim().slice(-1);
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  // 숫자·영문: 읽는 소리로 대강 고른다
  return /[013678lmnLMN]$/.test(ch);
}
export const iGa = (w: string): string => `${w}${hasBatchim(w) ? '이' : '가'}`;
export const eulReul = (w: string): string => `${w}${hasBatchim(w) ? '을' : '를'}`;
export const eunNeun = (w: string): string => `${w}${hasBatchim(w) ? '은' : '는'}`;
/** '영웅으로' · '전설로' · '신화로' (ㄹ 받침은 '로') */
export function euRo(w: string): string {
  const code = w.trim().slice(-1).charCodeAt(0);
  const rieul = code >= 0xac00 && code <= 0xd7a3 && (code - 0xac00) % 28 === 8;
  return `${w}${hasBatchim(w) && !rieul ? '으로' : '로'}`;
}

export function currencyName(id: CurrencyId | 'shard' | 'mileage'): string {
  return CURRENCY[id]?.name ?? id;
}

/** '1,200 연구비' */
export function amountText(id: CurrencyId | 'shard' | 'mileage', n: number): string {
  return `${num(n)} ${currencyName(id)}`;
}

/** '연구비가 300 모자랍니다.' */
export function shortText(id: CurrencyId, lack: number): string {
  return `${iGa(currencyName(id))} ${num(lack)} 모자랍니다.`;
}

export const gradeName = (g: number): string => GRADE_NAME[g] ?? '';

/** 방어선의 시설 이름 (감시소 · 검문소 · 대응팀 · 복구 센터) */
export const FAC_NAME: Record<Fam, string> = FACILITY_NAME;

const plus = (v: number): string => `+${pctNum(v * 100)}%`;
const minus = (v: number): string => `−${pctNum(v * 100)}%`;

/**
 * 효과의 이름. 방어선 화면의 낱말을 따른다 (감시소 · 검문소 · 대응팀 · 복구 센터 · 놓친 위협 · 기술 · 규범의 대가).
 * self 효과는 과학자 자신의 것 ('기술 대기시간').
 */
export function modLabel(m: Mod): string {
  switch (m.k) {
    case 'power':
      return m.fam === 'all' ? '모든 시설 효과' : `${FAC_NAME[m.fam]} 효과`;
    case 'range':
      return m.fam === 'all' ? '모든 시설 사거리' : `${FAC_NAME[m.fam]} 사거리`;
    case 'rate':
      return '대응팀 공격 속도';
    case 'cost':
      return '건설비';
    case 'budget0':
      return '시작 예산';
    case 'income':
      return '예산 수입';
    case 'trust0':
      return '최대 신뢰';
    case 'trust':
      return '신뢰 회복';
    case 'normCost':
      return '규범의 대가';
    case 'leak':
      return '신뢰 손실';
    case 'vs':
      return `${TRAIT_NAME[m.trait]} 위협이 받는 피해`;
    case 'dependency':
      return '빼앗기는 예산';
    case 'cardSlots':
      return '취약점 카드 칸';
    case 'gPower':
      return '수호자 위력';
    case 'gCooldown':
      return '수호자 기술 대기시간';
    case 'gRecover':
      return '수호자가 묶이는 시간';
    case 'leaderPower':
      return '지도자 고유 능력 효과';
    case 'selfPower':
      return '위력';
    case 'selfCooldown':
      return '기술 대기시간';
    case 'selfRecover':
      return '묶이는 시간';
  }
}

/** 줄이는 효과인가 (값 앞에 − 를 붙인다) */
export const modIsMinus = (m: Mod): boolean =>
  ['cost', 'normCost', 'leak', 'dependency', 'gCooldown', 'gRecover', 'selfCooldown', 'selfRecover'].includes(m.k);

/** 효과의 값 ('+8%' · '−5%' · '+30') */
export function modValue(m: Mod): string {
  if (m.k === 'budget0' || m.k === 'trust0' || m.k === 'cardSlots') return `+${num(m.v)}`;
  return modIsMinus(m) ? minus(m.v) : plus(m.v);
}

/** 효과 한 줄 ('탐지 시설 사거리 +8%') */
export function modText(m: Mod): string {
  return `${modLabel(m)} ${modValue(m)}`;
}

export const slotName = (id: string): string => SLOT[id as keyof typeof SLOT]?.name ?? '';

/** 실패 문장 */
export const REASON = {
  noProduct: '없는 상품입니다.',
  dailyLimit: '오늘 몫을 다 샀습니다. 자정에 다시 채워집니다.',
  noTicketShortage: '모자란 보급권이 없습니다.',
  noItem: '찾을 수 없는 장비입니다.',
  noChar: '찾을 수 없는 인물입니다.',
  notOwned: '아직 영입하지 않은 인물입니다.',
  maxLevel: '이 등급의 최고 레벨입니다. 합성으로 등급을 올리면 더 올릴 수 있습니다.',
  maxLevelChar: '지금 별의 최고 레벨입니다. 별을 올리면 더 올릴 수 있습니다.',
  maxGrade: '신화는 가장 높은 등급입니다.',
  maxStars: '별을 모두 모았습니다.',
  fodderEquipped: '장착 중인 장비는 재료로 쓸 수 없습니다.',
  fodderLocked: '잠근 장비는 재료로 쓸 수 없습니다.',
  equippedCantGo: '장착 중인 장비는 분해할 수 없습니다.',
  lockedCantGo: '잠근 장비는 분해할 수 없습니다.',
  twoGuardians: '살아남기에는 두 명까지 출전할 수 있습니다.',
  badBox: '없는 보급입니다.',
  badCount: '1회나 10회만 열 수 있습니다.',
  noSpark: '이 보급의 마일리지로는 고를 수 없습니다.',
};

/** 합성 재료가 모자랄 때 ('같은 희귀 「무전기」가 2개 더 있어야 합니다.') */
export function mergeNeedText(name: string, grade: number, sameDef: boolean, slot: string, lack: number): string {
  return sameDef
    ? `같은 ${gradeName(grade)} 「${name}」${hasBatchim(name) ? '이' : '가'} ${lack}개 더 있어야 합니다.`
    : `${slot} 칸의 ${gradeName(grade)} 장비가 ${lack}개 더 있어야 합니다.`;
}
