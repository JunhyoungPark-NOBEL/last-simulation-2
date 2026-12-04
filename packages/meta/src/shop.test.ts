import { describe, expect, it } from 'vitest';
import {
  BOX, buyWithPremium, CASH_PRODUCTS, clearTestPurchases, createMeta, grantPurchase, loadMeta, markUnlocks, META_VERSION,
  packValue, PREMIUM_ITEMS, premiumOf, premiumPullQuote, pull, pullWithPremium, seenShop, shopView, UNIT_PRICE,
} from './index';
import type { Cmd, MetaState, PaidRecord } from './index';

const day = '2026-12-03';
function success<T>(out: Cmd<T>) {
  if (!out.ok) throw new Error(out.reason);
  return out;
}
function grant(s: MetaState, productId: string, token: string, mode: PaidRecord['mode'] = 'test') {
  return success(grantPurchase(s, { productId, token, mode, time: 10 }));
}

describe('상점 상품과 패키지', () => {
  it('큰 기금 단계일수록 단가가 내려가고 기본량과 덤이 안내한 합계와 일치한다', () => {
    let previous = Infinity;
    const funds = CASH_PRODUCTS.filter(p => p.kind === 'consumable');
    expect(funds.map(p => p.priceKrw)).toEqual([1200, 5900, 12000, 33000, 59000, 119000]);
    for (const p of funds) {
      const [base, bonus] = p.grants;
      const total = base.amount + (bonus?.amount ?? 0);
      expect(p.id).toBe(`premium_${total}`);
      expect(Math.round(100 * (bonus?.amount ?? 0) / base.amount)).toBeLessThanOrEqual(25);
      expect(p.priceKrw / total).toBeLessThan(previous);
      previous = p.priceKrw / total;
    }
  });
  it('내용물을 실제 최저 교환가로 계산하면 약속한 10 · 7 · 5배가 된다', () => {
    expect(UNIT_PRICE).toEqual({ ticket: 90, special: 270, plans: 5, notes: 5, funds: 0.025 });
    const packs = CASH_PRODUCTS.filter(p => p.kind === 'once');
    expect(packs.map(p => p.claim)).toEqual([10, 7, 5]);
    expect(packs.map(p => packValue(p.id).value)).toEqual([1200, 9250, 19000]);
    for (const p of packs) {
      const { ratio, lines } = packValue(p.id);
      expect(ratio).toBeGreaterThanOrEqual(p.claim!);
      expect(ratio).toBeLessThan(p.claim! + 0.05);
      for (const line of lines) {
        const costs = line.id === 'ticket' ? [BOX.gear.alt10.amount / 10, BOX.people.alt10.amount / 10]
          : line.id === 'special' ? [BOX.special.alt10.amount / 10]
          : PREMIUM_ITEMS.filter(i => i.grants[0].id === line.id).map(i => i.price / i.grants[0].amount);
        expect(line.value).toBe(line.amount * Math.min(...costs));
      }
    }
  });
  it('같은 토큰은 한 번만 처리하며 시험은 전액 시험 칸에 넣는다', () => {
    const before = createMeta(9);
    const first = grant(before, 'premium_620', 'test-a');
    const again = grant(first.state, 'premium_620', 'test-a');
    expect(again.state).toBe(first.state);
    expect(again.duplicate).toBe(true);
    expect(again.rewards).toEqual([]);
    expect(premiumOf(before).total).toBe(0);
    expect(premiumOf(first.state)).toEqual({ test: 620, paid: 0, bonus: 0, total: 620 });
    expect(first.state.shop.log[0]).toMatchObject({ no: 'TEST-000001', premium: 620, product: 'premium_620' });
  });
  it('패키지를 복원하며 같은 방식의 다른 토큰으로는 다시 지급하지 않는다', () => {
    const s = createMeta(2);
    const first = grant(s, 'pack_starter', 'test-1').state;
    expect(first.shop.unlocked).toContain('pack_starter');
    expect(first.wallet.ticket).toBe(s.wallet.ticket + 10);
    const again = grant(first, 'pack_starter', 'test-2');
    expect(again.duplicate).toBe(true);
    expect(again.state.claimed['pay:test-2']).toBe(1);
    expect(again.state.wallet).toEqual(first.wallet);
    const real = grant(again.state, 'pack_starter', 'play-1', 'play');
    expect(real.state.wallet.ticket).toBe(s.wallet.ticket + 20);
    expect(real.state.shop.owned.pack_starter.mode).toBe('play');
    expect(grant(real.state, 'pack_starter', 'test-3').duplicate).toBe(true);
  });
  it('기금은 시험 → 무상 → 유상 순서로 쓰고 확인 없이 보급에 빠지지 않는다', () => {
    let s = grant(createMeta(1), 'premium_620', 'real1', 'play').state;
    expect(s.shop.premium).toEqual({ test: 0, bonus: 30, paid: 590 });
    s.shop.premium.test = 60;
    const before = structuredClone(s);
    const bought = success(buyWithPremium(s, 'plans_20', day, 12));
    expect(bought.state.shop.premium).toEqual({ test: 0, bonus: 0, paid: 580 });
    expect(bought.state.wallet.plans).toBe(s.wallet.plans + 20);
    expect(s).toEqual(before);
    s.wallet.ticket = 0;
    expect(pull(s, 'gear', 1)).toMatchObject({ ok: false, code: 'NO_FUNDS' });
  });
  it('판매가 끝난 보급권 네 상품은 장부에만 남고 재접속 후에도 실제 보유권을 쓸 수 있다', () => {
    const s = createMeta(18);
    s.wallet.ticket = 3;
    s.wallet.special = 10;
    s.shop.premium.bonus = 900;
    const history = [
      ['ticket_1', 'ticket', 3, 300], ['ticket_10', 'ticket', 10, 900],
      ['special_1', 'special', 1, 300], ['special_10', 'special', 10, 2700],
    ] as const;
    for (const [product, id, amount, cost] of history) {
      s.shop.log.push({ product, kind: 'spend', mode: 'play', time: 1, no: '—', grants: [{ id, amount }], premium: -cost });
    }
    const saved = loadMeta(JSON.parse(JSON.stringify(s)));
    expect(saved.shop.log).toEqual(s.shop.log);
    expect(shopView(saved, day).items.map(i => i.id)).toEqual(['plans_20', 'notes_20', 'funds_4000']);
    for (const [id] of history) expect(buyWithPremium(saved, id, day, 12)).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    const gear = success(pull(saved, 'gear', 1, 'ticket')).state;
    const special = success(pull(gear, 'special', 10, 'ticket')).state;
    expect(special.wallet).toEqual({ ...gear.wallet, special: 0 });
    expect(gear.wallet.ticket).toBe(2);
    expect(premiumOf(special).total).toBe(900);
    expect(special.shop.log).toEqual(s.shop.log);
  });
  it('세 재료의 일일 한도는 독립이며 자정 뒤 새 몫을 준다', () => {
    let s = grant(createMeta(1), 'premium_1320', 'test-day').state;
    for (let i = 0; i < 3; i++) s = success(buyWithPremium(s, 'notes_20', day, i)).state;
    expect(s.shop.today).toEqual({ notes_20: 3 });
    expect(shopView(s, day).remaining.plans_20).toBe(3);
    expect(shopView(s, day).remaining.notes_20).toBe(0);
    const before = structuredClone(s);
    expect(buyWithPremium(s, 'notes_20', day, 5)).toMatchObject({ ok: false, code: 'MAXED' });
    expect(s).toEqual(before);
    expect(shopView(s, '2026-12-04').remaining.notes_20).toBe(3);
    s = success(buyWithPremium(s, 'plans_20', '2026-12-04', 7)).state;
    expect(s.shop.today).toEqual({ plans_20: 1 });
  });
});

describe('기금 직접 보급과 저장', () => {
  it('v1 훈장은 같은 구매력의 무료 기금으로 한 번만 옮기고 영수증·팩 소유권과 유상/시험 기금을 보존한다', () => {
    let s = grant(createMeta(36), 'pack_starter', 'p', 'play').state;
    s = grant(s, 'premium_620', 'f', 'play').state;
    s = grant(s, 'premium_120', 't').state;
    const old = { ...s, v: 1, wallet: { ...s.wallet, medals: 375 } };
    const migrated = loadMeta(old);
    expect(migrated.v).toBe(META_VERSION);
    expect(migrated.wallet).toEqual(s.wallet);
    expect(migrated.shop.premium).toEqual({ test: 120, bonus: 405, paid: 590 });
    expect(migrated.shop.owned).toEqual(s.shop.owned);
    expect(migrated.shop.log).toEqual(s.shop.log);
    expect(loadMeta(JSON.parse(JSON.stringify(migrated)))).toEqual(migrated);
    expect(clearTestPurchases(migrated).shop.premium).toEqual({ test: 0, bonus: 405, paid: 590 });
    expect(grant(migrated, 'premium_620', 'f', 'play').duplicate).toBe(true);
    const opened = success(pullWithPremium(migrated, 'people', 10, day, 12));
    expect(opened.state.shop.premium).toEqual({ test: 0, bonus: 0, paid: 215 });
    expect(opened.state.wallet).toEqual(migrated.wallet);
  });
  it('기금 10회는 보유권 7장을 보존하고 같은 시드의 같은 10회 보급 결과와 천장을 기록한다', () => {
    const s = grant(createMeta(42), 'premium_1320', 'test-pull').state;
    s.wallet.ticket = 7;
    expect(premiumPullQuote(s, 'gear', 10)).toEqual({ currency: 'premium', spent: 900, shortage: 0 });
    const normal = structuredClone(s);
    normal.wallet.ticket = 10;
    const reference = success(pull(normal, 'gear', 10));
    const bought = success(pullWithPremium(s, 'gear', 10, day, 1));
    expect(bought.results).toEqual(reference.results);
    expect(bought.state.boxes).toEqual(reference.state.boxes);
    expect(bought.state.rng).toBe(reference.state.rng);
    expect(bought.state.shop.log.at(-1)).toMatchObject({ product: 'draw_gear_10', premium: -900, grants: [] });
    expect(bought.paid).toEqual({ currency: 'premium', amount: 900 });
    expect(bought.state.wallet.ticket).toBe(7);
    expect(bought.state.shop.premium.test).toBe(420);
    expect(loadMeta(JSON.parse(JSON.stringify(bought.state))).shop.log).toEqual(bought.state.shop.log);
    expect(s.shop.premium.test).toBe(1320);
  });
  it('특별 보급은 기금 정가와 부족분을 표시하고 부족하면 보유권·기금·천장을 건드리지 않는다', () => {
    const s = createMeta(42);
    s.wallet.special = 20;
    s.shop.premium.test = 2220;
    expect(premiumPullQuote(s, 'special', 10)).toEqual({ currency: 'premium', spent: 2700, shortage: 480 });
    expect(pullWithPremium(s, 'special', 10, day, 1)).toMatchObject({ ok: false, reason: '기금이 480 모자랍니다.' });
    expect(s.boxes.special.pulls).toBe(0);
    expect(s.wallet.special).toBe(20);
    expect(s.shop.log).toEqual([]);
    expect(pull(s, 'special', 10, 'ticket')).toMatchObject({ ok: true, paid: { currency: 'special', amount: 10 } });
  });
  it('기존 저장을 유지하고 모르는 항목, 잘못된 수치와 오래된 기록을 정리한다', () => {
    const current = grant(createMeta(78), 'premium_620', 'tx1').state;
    const { shop: oldShop, ...old } = current;
    const legacy = loadMeta({ ...old, claimed: { ...old.claimed, 'def:n:c1-01:s1': 1 } });
    expect(legacy.v).toBe(old.v);
    expect(legacy.wallet).toEqual(old.wallet);
    expect(legacy.shop.fresh).toEqual(['pack_starter']);
    expect(loadMeta(JSON.parse(JSON.stringify(current)))).toEqual(current);
    const bad = loadMeta({ ...current, shop: {
      ...oldShop, premium: { test: -1, bonus: 1.9, paid: '0' },
      owned: { unknown: { mode: 'test' } }, day, today: { notes_20: 9, plans_20: -1, junk: 500 },
      log: [...Array(120).fill(oldShop.log[0]), { ...oldShop.log[0], product: 'unknown' }],
      unlocked: ['pack_adv', '__proto__'], fresh: ['junk', 'pack_mid', 'pack_adv'], account: 'invalid',
    } });
    expect(bad.shop.premium).toEqual({ test: 0, bonus: 1, paid: 0 });
    expect(bad.shop.owned).toEqual({});
    expect(bad.shop.today).toEqual({ notes_20: 3 });
    expect(bad.shop.unlocked).toEqual(['pack_adv']);
    expect(bad.shop.fresh).toEqual(['pack_adv']);
    expect(bad.shop.log).toHaveLength(100);
    expect(bad.shop.account).toBe('');
    expect(loadMeta({ ...current, shop: { ...bad.shop, day: '2026-02-31' } }).shop.today).toEqual({});
  });
  it('각 모드의 첫 클리어로 패키지를 열고 상점을 보면 새 표시만 비운다', () => {
    let s = createMeta(7);
    let d = createMeta(8);
    for (const [i, pack] of ['pack_starter', 'pack_mid', 'pack_adv'].entries()) {
      s.claimed[`def:n:${['c1-01', 'c2-10', 'c3-10'][i]}:s1`] = 1;
      const required = [1, 6, 12][i];
      for (let n = 0; n < required; n++) d.claimed[`des:${n < 6 ? 'bio' : 'ai'}-${1 + n % 6}:first`] = 1;
      s = markUnlocks(s);
      d = markUnlocks(d);
      expect(s.shop.fresh).toEqual([pack]);
      expect(d.shop.fresh).toEqual([pack]);
      s = seenShop(s);
      d = seenShop(d);
      expect(markUnlocks(d).shop.fresh).toEqual([]);
      expect(d.shop.unlocked).toEqual(s.shop.unlocked);
    }
  });
  it('시험 구매 지우기는 시험 잔액과 소유권만 지우고 지급한 물건을 유지한다', () => {
    let s = grant(createMeta(123), 'pack_starter', 'test-p').state;
    s = grant(s, 'premium_620', 'test-f').state;
    s = grant(s, 'premium_620', 'real-f', 'play').state;
    const cleaned = clearTestPurchases(s);
    expect(cleaned.wallet).toEqual(s.wallet);
    expect(cleaned.shop.owned).toEqual({});
    expect(cleaned.shop.unlocked).toContain('pack_starter');
    expect(cleaned.shop.log.map(e => e.mode)).toEqual(['play']);
    expect(cleaned.shop.premium).toEqual({ test: 0, paid: 590, bonus: 30 });
    expect(grant(cleaned, 'premium_620', 'test-f').duplicate).toBe(true);
  });
});
