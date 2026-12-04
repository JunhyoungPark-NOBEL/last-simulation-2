import { afterEach, expect, it, vi } from 'vitest';
import { createMeta } from '@lr/meta';
import { buyWithPremium, getMeta, grantPurchase, pullWithPremium, reloadMeta } from '../metaStore';
import { purchaseProduct, restorePurchases } from './index';

vi.mock('../session', () => ({ touch: vi.fn() }));
vi.mock('./mode', () => ({ testPurchasesEnabled: false, shopEnabled: true }));
afterEach(() => vi.unstubAllGlobals());

it('오프라인 게스트판은 플레이 기금만 보급·재료에 쓰고 기존 시험 잔액과 소지품을 보존한다', async () => {
  const save = createMeta(24);
  save.shop.premium = { test: 2000, paid: 400, bonus: 200 };
  const data = new Map([['ls2.meta', JSON.stringify(save)]]);
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
  });
  reloadMeta();
  expect(getMeta().shop.premium).toEqual({ test: 0, paid: 0, bonus: 200 });
  expect((await purchaseProduct('premium_120')).status).toBe('error');
  expect(grantPurchase({ mode: 'play', token: 'unsupported', time: 1, productId: 'premium_120' }).ok).toBe(false);
  expect(await restorePurchases()).toBe(false);
  expect((await buyWithPremium('plans_20')).ok).toBe(true);
  expect((await pullWithPremium('gear', 1)).ok).toBe(true);
  expect((await buyWithPremium('plans_20')).ok).toBe(false);
  expect((await pullWithPremium('gear', 10)).ok).toBe(false);
  expect(JSON.parse(data.get('ls2.meta')!).shop.premium).toEqual({ test: 2000, paid: 400, bonus: 0 });
  reloadMeta();
  expect(getMeta().stats.pulls).toBe(1);
  expect(getMeta().wallet.plans).toBe(save.wallet.plans + 20);
  expect(data.has('ls2.testpay')).toBe(false);
});
