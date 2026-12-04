import { CASH_PRODUCTS, PACK_IDS, PREMIUM_ITEMS } from './shopCatalog';
import type { GrantId } from './shopCatalog';
import type { MetaState, ShopLog, ShopState } from './types';

export function premiumOf(s: MetaState) {
  const { test, bonus, paid } = s.shop.premium;
  return { test, bonus, paid, total: test + bonus + paid };
}

export function addLog(s: MetaState, entry: Omit<ShopLog, 'no'>, orderId?: string): void {
  let no = orderId || '—';
  if (entry.mode === 'test') no = `TEST-${String(s.shop.nextTest++).padStart(6, '0')}`;
  else if (entry.kind === 'spend') no = `USE-${String(s.shop.nextSpend++).padStart(6, '0')}`;
  s.shop.log.push({ ...entry, no });
  if (s.shop.log.length > 100) s.shop.log.shift();
}

/** 합계 확인을 마친 사본에서 시험 → 무료 → 구매 순서로 차감한다. */
export function debitPremium(s: MetaState, amount: number): void {
  for (const bucket of ['test', 'bonus', 'paid'] as const) {
    const used = Math.min(amount, s.shop.premium[bucket]);
    s.shop.premium[bucket] -= used;
    amount -= used;
  }
}

export function emptyShop(): ShopState {
  return {
    premium: { test: 0, bonus: 0, paid: 0 }, owned: {}, day: '', today: {}, log: [],
    nextTest: 1, nextSpend: 1, unlocked: [], fresh: [], account: '',
  };
}

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}
const integer = (x: unknown, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(min, Math.trunc(x))) : min;
export function isShopDay(day: unknown): day is string {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === day;
}

const grantIds = new Set<GrantId>(CASH_PRODUCTS.flatMap(p => p.grants.map(g => g.id)));
function readLog(raw: unknown): ShopLog | undefined {
  if (!isObject(raw) || typeof raw.no !== 'string' || typeof raw.product !== 'string' ||
      (raw.mode !== 'test' && raw.mode !== 'play') || (raw.kind !== 'buy' && raw.kind !== 'spend')) return;
  const product = (raw.kind === 'buy' ? CASH_PRODUCTS : PREMIUM_ITEMS).find(p => p.id === raw.product);
  const isDraw = raw.kind === 'spend' && /^draw_(gear|people|special)_(1|10)$/.test(raw.product);
  const isRetiredTicket = raw.kind === 'spend' && /^(ticket|special)_(1|10)$/.test(raw.product);
  if ((!product && !isDraw && !isRetiredTicket) || !Array.isArray(raw.grants)) return;
  const grants = raw.grants.filter(isObject).flatMap(g => {
    const id = g.id as GrantId;
    return grantIds.has(id) && integer(g.amount) > 0 ? [{ id, amount: integer(g.amount) }] : [];
  });
  return {
    no: raw.no, product: raw.product, kind: raw.kind, mode: raw.mode, grants, time: integer(raw.time),
    premium: raw.kind === 'buy' ? integer(raw.premium) : -integer(typeof raw.premium === 'number' ? -raw.premium : 0),
    ...(raw.kind === 'buy' ? { priceKrw: integer(raw.priceKrw) } : {}),
  };
}

export function readShop(raw: unknown): ShopState {
  const shop = emptyShop();
  if (!isObject(raw)) return shop;
  if (isObject(raw.premium)) {
    for (const bucket of ['test', 'bonus', 'paid'] as const) shop.premium[bucket] = integer(raw.premium[bucket]);
  }
  shop.account = typeof raw.account === 'string' && /^[a-f0-9]{32}$/i.test(raw.account) ? raw.account : '';
  if (isShopDay(raw.day)) {
    shop.day = raw.day;
    if (isObject(raw.today)) {
      for (const item of PREMIUM_ITEMS) {
        const count = integer(raw.today[item.id], 0, item.perDay);
        if (count > 0) shop.today[item.id] = count;
      }
    }
  }
  for (const id of PACK_IDS) {
    const owned = isObject(raw.owned) && raw.owned[id];
    if (isObject(owned) && (owned.mode === 'play' || owned.mode === 'test')) {
      shop.owned[id] = { mode: owned.mode, time: integer(owned.time) };
    }
    if (shop.owned[id] || (Array.isArray(raw.unlocked) && raw.unlocked.includes(id))) shop.unlocked.push(id);
    if (shop.unlocked.includes(id) && Array.isArray(raw.fresh) && raw.fresh.includes(id)) shop.fresh.push(id);
  }
  if (Array.isArray(raw.log)) {
    shop.log = raw.log.map(readLog).filter((log): log is ShopLog => !!log).slice(-100);
  }
  shop.nextTest = integer(raw.nextTest, 1);
  shop.nextSpend = integer(raw.nextSpend, 1);
  for (const log of shop.log) {
    const serial = /^TEST-(\d+)$/.exec(log.no);
    if (serial) shop.nextTest = Math.max(shop.nextTest, integer(Number(serial[1]) + 1, 1));
    const spend = /^USE-(\d+)$/.exec(log.no);
    if (spend) shop.nextSpend = Math.max(shop.nextSpend, integer(Number(spend[1]) + 1, 1));
  }
  return shop;
}

/** 이미 열린 패키지는 유지한다. 처음 열린 패키지만 칩에 표시한다. */
export function markUnlocks(s: MetaState): MetaState {
  if (s.shop.unlocked.length === PACK_IDS.length) return s;
  const clears = Object.keys(s.claimed).filter(k => /^des:(?:bio|ai|war)-[1-6]:first$/.test(k)).length;
  const eligible = {
    pack_starter: clears >= 1 || !!s.claimed['def:n:c1-01:s1'],
    pack_mid: clears >= 6 || !!s.claimed['def:n:c2-10:s1'],
    pack_adv: clears >= 12 || !!s.claimed['def:n:c3-10:s1'],
  };
  const newly = PACK_IDS.filter(id => eligible[id] && !s.shop.unlocked.includes(id));
  if (!newly.length) return s;
  return { ...s, shop: { ...s.shop, unlocked: [...s.shop.unlocked, ...newly], fresh: [...s.shop.fresh, ...newly] } };
}

export const seenShop = (s: MetaState): MetaState =>
  s.shop.fresh.length ? { ...s, shop: { ...s.shop, fresh: [] } } : s;
