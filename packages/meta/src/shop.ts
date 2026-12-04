import { CURRENCY } from './data';
import { pull, pullCost } from './gacha';
import type { PullOk } from './gacha';
import type { Rand } from './rng';
import { CASH_PRODUCTS, PREMIUM_ITEMS } from './shopCatalog';
import type { Grant, PremiumItem } from './shopCatalog';
import { addLog, debitPremium, isShopDay, premiumOf } from './shopState';
import { add, clone, fail } from './state';
import { num, REASON } from './text';
import type { BoxId, Cmd, MetaState, RewardLine } from './types';

export * from './shopCatalog';
export { markUnlocks, seenShop, premiumOf } from './shopState';

export interface PaidRecord {
  token: string;
  productId: string;
  mode: 'test' | 'play';
  time: number;
  orderId?: string;
}

function rewardsFrom(grants: Grant[], reason: string): RewardLine[] {
  return grants.map(({ id, amount }) => ({
    kind: 'currency', id, amount, name: CURRENCY[id].name, icon: CURRENCY[id].icon, reason,
  }));
}

/** 검증이 끝난 영수증을 정산한다. 새 기기에 패키지를 복원할 때도 같은 길을 쓴다. */
export function grantPurchase(state: MetaState, rec: PaidRecord): Cmd<{ rewards: RewardLine[]; duplicate: boolean }> {
  const product = CASH_PRODUCTS.find(p => p.id === rec.productId);
  if (!product) return fail('NOT_FOUND', REASON.noProduct);
  if (!rec.token?.trim() || !Number.isSafeInteger(rec.time) || rec.time < 0 || (rec.mode !== 'test' && rec.mode !== 'play'))
    return fail('BAD_INPUT', '지급 기록을 확인할 수 없습니다.');
  const key = `pay:${rec.token}`;
  if (state.claimed[key]) return { ok: true, state, rewards: [], duplicate: true };

  const s = clone(state);
  s.claimed[key] = 1;
  if (product.kind === 'once') {
    const owner = s.shop.owned[product.id];
    if (owner && (owner.mode === rec.mode || owner.mode === 'play')) {
      return { ok: true, state: s, rewards: [], duplicate: true };
    }
    s.shop.owned[product.id] = { mode: rec.mode, time: rec.time };
    if (!s.shop.unlocked.includes(product.id)) s.shop.unlocked.push(product.id);
  }
  let premium = 0;
  for (const grant of product.grants) {
    if (grant.id === 'premium') {
      const bucket = rec.mode === 'test' ? 'test' : grant.bonus ? 'bonus' : 'paid';
      s.shop.premium[bucket] += grant.amount;
      premium += grant.amount;
    } else {
      add(s, grant.id, grant.amount);
    }
  }
  addLog(s, {
    kind: 'buy', mode: rec.mode, time: rec.time, product: product.id, priceKrw: product.priceKrw, premium,
    grants: product.grants.map(({ id, amount }) => ({ id, amount })),
  }, rec.orderId);
  return { ok: true, state: s, rewards: rewardsFrom(product.grants, product.name), duplicate: false };
}

function remainingToday(s: MetaState, item: PremiumItem, day: string) {
  if (!item.perDay) return Infinity;
  return Math.max(0, item.perDay - (day === s.shop.day ? s.shop.today[item.id] ?? 0 : 0));
}

export function buyWithPremium(state: MetaState, id: PremiumItem['id'], day: string, now: number): Cmd<{ rewards: RewardLine[]; spent: number }> {
  const item = PREMIUM_ITEMS.find(p => p.id === id);
  if (!item) return fail('NOT_FOUND', REASON.noProduct);
  if (!isShopDay(day) || !Number.isSafeInteger(now) || now < 0) return fail('BAD_INPUT', '기기 날짜를 확인해 주세요.');
  if (remainingToday(state, item, day) < 1) return fail('MAXED', REASON.dailyLimit);
  const spent = item.price;
  const lack = spent - premiumOf(state).total;
  if (lack > 0) return fail('NO_FUNDS', `기금이 ${num(lack)} 모자랍니다.`);
  const s = clone(state);
  const mode = s.shop.premium.test > 0 ? 'test' : 'play';
  debitPremium(s, spent);
  if (s.shop.day !== day) {
    s.shop.day = day;
    s.shop.today = {};
  }
  if (item.perDay) s.shop.today[item.id] = (s.shop.today[item.id] ?? 0) + 1;
  const grants = item.grants.map(({ id, amount }) => ({ id, amount }));
  for (const grant of grants) {
    if (grant.id !== 'premium') add(s, grant.id, grant.amount);
  }
  addLog(s, { kind: 'spend', mode, product: item.id, time: now, grants, premium: -spent });
  return { ok: true, state: s, rewards: rewardsFrom(grants, '기금 사용'), spent };
}

/** 소지한 보급권은 기금 결제 금액에 영향을 주지 않는다. */
export function premiumPullQuote(s: MetaState, box: BoxId, n: 1 | 10) {
  const spent = pullCost(s, box, n, 'premium').cost.amount;
  return { currency: 'premium' as const, spent, shortage: Math.max(0, spent - premiumOf(s).total) };
}

export function pullWithPremium(s: MetaState, box: BoxId, n: 1 | 10, day: string, now: number, rand?: Rand): Cmd<PullOk & { spent: number }> {
  if (!isShopDay(day) || !Number.isSafeInteger(now) || now < 0) return fail('BAD_INPUT', '기기 날짜를 확인해 주세요.');
  const opened = pull(s, box, n, 'premium', rand, now);
  return opened.ok ? { ...opened, spent: opened.paid.amount } : opened;
}

export function shopView(s: MetaState, day: string) {
  const remaining: Record<string, number> = {};
  for (const item of PREMIUM_ITEMS) remaining[item.id] = remainingToday(s, item, day);
  const { unlocked, fresh, owned, log } = s.shop;
  return { premium: premiumOf(s), cash: CASH_PRODUCTS, items: PREMIUM_ITEMS, remaining, unlocked, fresh, owned, log };
}
export type ShopView = ReturnType<typeof shopView>;

/** 이미 쓴 기금으로 받은 물건과 정산 토큰은 남겨 이전 영수증의 재지급을 막는다. */
export function clearTestPurchases(state: MetaState): MetaState {
  const s = clone(state);
  s.shop.premium.test = 0;
  for (const [id, owner] of Object.entries(s.shop.owned)) {
    if (owner.mode === 'test') delete s.shop.owned[id];
  }
  s.shop.log = s.shop.log.filter(entry => entry.mode !== 'test');
  return s;
}
