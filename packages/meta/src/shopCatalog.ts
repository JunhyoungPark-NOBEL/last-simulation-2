import { BOX } from './data';
import type { CurrencyId } from './types';

export type ProductKind = 'consumable' | 'once';
export type GrantId = CurrencyId | 'premium';
export interface Grant { id: GrantId; amount: number; bonus?: boolean }
export interface CashProduct {
  id: string;
  name: string;
  kind: ProductKind;
  priceKrw: number;
  grants: Grant[];
  claim?: 10 | 7 | 5;
}
export interface PremiumItem {
  id: 'plans_20' | 'notes_20' | 'funds_4000';
  name: string;
  price: number;
  grants: Grant[];
  perDay: number;
}

function topUp(priceKrw: number, amount: number, bonus = 0): CashProduct {
  const grants: Grant[] = [{ id: 'premium', amount }];
  if (bonus) grants.push({ id: 'premium', amount: bonus, bonus: true });
  return { id: `premium_${amount + bonus}`, name: `${(amount + bonus).toLocaleString('ko-KR')} 기금`, kind: 'consumable', priceKrw, grants };
}

export const CASH_PRODUCTS: CashProduct[] = [
  topUp(1200, 120), topUp(5900, 590, 30), topUp(12000, 1200, 120),
  topUp(33000, 3300, 500), topUp(59000, 5900, 1200), topUp(119000, 11900, 3000),
  { id: 'pack_starter', name: '스타터팩', kind: 'once', priceKrw: 1200, claim: 10, grants: [
    { id: 'ticket', amount: 10 }, { id: 'plans', amount: 20 }, { id: 'notes', amount: 20 }, { id: 'funds', amount: 4000 },
  ] },
  { id: 'pack_mid', name: '중급자팩', kind: 'once', priceKrw: 12000, claim: 7, grants: [
    { id: 'special', amount: 15 }, { id: 'plans', amount: 505 }, { id: 'notes', amount: 505 }, { id: 'funds', amount: 6000 },
  ] },
  { id: 'pack_adv', name: '고급자팩', kind: 'once', priceKrw: 33000, claim: 5, grants: [
    { id: 'special', amount: 20 }, { id: 'plans', amount: 1330 }, { id: 'notes', amount: 1330 }, { id: 'funds', amount: 12000 },
  ] },
];

export const PREMIUM_ITEMS: PremiumItem[] = [
  { id: 'plans_20', name: '설계도 20', price: 100, perDay: 3, grants: [{ id: 'plans', amount: 20 }] },
  { id: 'notes_20', name: '연구 노트 20', price: 100, perDay: 3, grants: [{ id: 'notes', amount: 20 }] },
  { id: 'funds_4000', name: '연구비 4,000', price: 100, perDay: 3, grants: [{ id: 'funds', amount: 4000 }] },
];

export const PACK_UNLOCK = {
  pack_starter: '살아남기나 멸망 설계에서 처음 이기면 열립니다.',
  pack_mid: '살아남기 2장 보스를 깨거나, 멸망 설계 스테이지 6곳을 깨면 열립니다.',
  pack_adv: '살아남기 3장 보스를 깨거나, 멸망 설계 스테이지 12곳을 깨면 열립니다.',
};
export type PackId = keyof typeof PACK_UNLOCK;
export const PACK_IDS = Object.keys(PACK_UNLOCK) as PackId[];

// 패키지의 보급권은 같은 상자를 기금으로 10회 열 때의 회당 가격으로 평가한다.
export const UNIT_PRICE: Partial<Record<GrantId, number>> = {
  ticket: Math.min(BOX.gear.alt10.amount, BOX.people.alt10.amount) / 10,
  special: BOX.special.alt10.amount / 10,
};
for (const item of PREMIUM_ITEMS) {
  const [{ id, amount }] = item.grants;
  UNIT_PRICE[id] = Math.min(UNIT_PRICE[id] ?? Infinity, item.price / amount);
}

export function packValue(id: string) {
  const pack = CASH_PRODUCTS.find(p => p.id === id && p.kind === 'once');
  const equivalent = pack && CASH_PRODUCTS.find(p => p.kind === 'consumable' && p.priceKrw === pack.priceKrw);
  const base = equivalent?.grants.reduce((sum, g) => sum + g.amount, 0) ?? 0;
  const lines = (pack?.grants ?? []).map(({ id, amount }) => ({ id, amount, value: amount * (UNIT_PRICE[id] ?? 0) }));
  const value = lines.reduce((sum, g) => sum + g.value, 0);
  return { value, base, ratio: base ? value / base : 0, lines };
}
