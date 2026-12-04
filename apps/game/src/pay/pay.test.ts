import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMeta } from '@lr/meta';
import { buyWithPremium, getMeta, grantDestroy, newPackUnlocks, pullWithPremium, reloadMeta } from '../metaStore';
import { clearTestPayments, purchaseProduct, restorePurchases, setTestOutcome } from './index';
import { settle } from './settle';
import { TestAdapter } from './testAdapter';
import type { PurchaseRecord } from './types';

vi.mock('../session', () => ({ touch: vi.fn() }));
vi.mock('./mode', () => ({ testPurchasesEnabled: true, shopEnabled: true }));

const account = 'f'.repeat(32);
class MemoryStorage {
  values = new Map<string, string>();
  failKey = '';
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) {
    if (key === this.failKey) throw new Error('QuotaExceededError');
    this.values.set(key, value);
  }
}
let storage: MemoryStorage;
let store: TestAdapter;
beforeEach(() => {
  storage = new MemoryStorage();
  store = new TestAdapter();
  vi.stubGlobal('localStorage', storage);
  reloadMeta();
  setTestOutcome('approve');
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

async function purchased(id = 'premium_120'): Promise<PurchaseRecord> {
  const r = await store.purchase(id, account);
  if (r.kind !== 'done') throw new Error('expected done');
  return r.record;
}

describe('시험 스토어의 승인과 재시도', () => {
  it('거절·오류는 지급 기록을 만들지 않고, 다음 승인은 기금을 한 번 준다', async () => {
    for (const outcome of ['decline', 'error'] as const) {
      setTestOutcome(outcome);
      expect((await purchaseProduct('premium_120')).status).toBe(outcome === 'decline' ? 'declined' : 'error');
      expect(await store.unfinished()).toHaveLength(0);
    }
    expect((await purchaseProduct('premium_120')).status).toBe('granted');
    expect(getMeta().shop.premium.test).toBe(120);
    expect(getMeta().shop.account).toMatch(/^[a-f0-9]{32}$/);
    expect(await store.restore()).toHaveLength(0);
  });

  it.each(['pendingApprove', 'pendingDecline'] as const)('%s는 3초까지 대기하며 갱신을 보낸다', async (mode) => {
    vi.useFakeTimers();
    store.next = mode;
    const update = vi.fn(), decline = vi.fn();
    store.onUpdate(update);
    store.onDecline(decline);
    const r = await store.purchase('premium_120', account);
    if (r.kind !== 'pending') throw new Error('expected pending');
    expect(await settle(store, store, r.record)).toBe('pending');
    expect(getMeta().shop.premium.test).toBe(0);
    await vi.advanceTimersByTimeAsync(2999);
    expect(update).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    if (mode === 'pendingApprove') {
      expect(update).toHaveBeenCalledTimes(1);
      expect(await settle(store, store, update.mock.calls[0][0])).toBe('granted');
    } else {
      expect(decline).toHaveBeenCalledWith(expect.objectContaining({ productId: 'premium_120', token: r.record.token }));
      expect(update).not.toHaveBeenCalled();
      expect(await store.unfinished()).toHaveLength(0);
      expect(getMeta().shop.premium.test).toBe(0);
    }
  });

  it('지급 전 중단을 재시작 뒤에 복구하고 두 탭이 같은 토큰을 정산해도 한 번만 준다', async () => {
    store.next = 'interrupt';
    const original = await purchased();
    expect(await store.unfinished()).toHaveLength(0);
    const reopened = new TestAdapter();
    const [record] = await reopened.unfinished();
    expect(record.token).toBe(original.token);
    const outcomes = await Promise.all([settle(reopened, reopened, record), settle(store, store, original)]);
    expect(outcomes.sort()).toEqual(['duplicate', 'granted']);
    expect(getMeta().shop.premium.test).toBe(120);
    expect(getMeta().shop.log).toHaveLength(1);
    expect(await reopened.unfinished()).toHaveLength(0);
  });

  it('지갑 저장이 실패하면 지급·완료하지 않고, 완료 표시만 실패한 경우에는 지갑을 두 번 채우지 않는다', async () => {
    const record = await purchased();
    storage.failKey = 'ls2.meta';
    await expect(settle(store, store, record)).rejects.toThrow();
    expect(getMeta().shop.premium.test).toBe(0);
    expect((await store.unfinished())[0].finished).toBe(false);
    storage.failKey = 'ls2.testpay';
    await expect(settle(store, store, record)).rejects.toThrow();
    expect(getMeta().shop.premium.test).toBe(120);
    storage.failKey = '';
    reloadMeta();
    expect(await settle(store, store, record)).toBe('duplicate');
    expect(await store.unfinished()).toHaveLength(0);
    expect(getMeta().shop.log).toHaveLength(1);
  });

  it('검증되지 않은 구매는 주지 않는다', async () => {
    const record = await purchased();
    expect(await settle(store, store, { ...record, productId: 'pack_adv' })).toBe('rejected');
    expect(await settle(store, store, { ...record, mode: 'play' })).toBe('rejected');
    expect(getMeta().shop.log).toHaveLength(0);
    expect((await store.unfinished())[0].finished).toBe(false);
  });

  it('산 패키지만 복원한다. 지운 시험 구매는 복원되지 않고 지급된 재료는 남는다', async () => {
    expect((await purchaseProduct('pack_starter')).status).toBe('error');
    const run = { stageId: 'bio-1', prep: 'complacent' as const, band: 'A' as const, cleared: true, runId: 'first' };
    expect(newPackUnlocks(grantDestroy(run))).toEqual(['pack_starter']);
    expect(newPackUnlocks(grantDestroy(run))).toEqual([]);
    expect((await purchaseProduct('pack_starter')).status).toBe('granted');
    expect((await purchaseProduct('pack_starter')).status).toBe('owned');
    expect((await purchaseProduct('premium_120')).status).toBe('granted');
    storage.values.delete('ls2.meta');
    reloadMeta();
    expect(await restorePurchases()).toBe(true);
    expect(getMeta().shop.owned.pack_starter?.mode).toBe('test');
    expect(getMeta().shop.premium.test).toBe(0);
    const materials = { ...getMeta().wallet };
    expect(await clearTestPayments()).toBe(true);
    expect(await restorePurchases()).toBe(true);
    expect(getMeta().shop.owned.pack_starter).toBeUndefined();
    expect(getMeta().wallet).toEqual(materials);
  });

  it('중간에 멈춘 초기화는 다음 작업이 이어서 끝낸다', async () => {
    expect((await purchaseProduct('premium_120')).status).toBe('granted');
    storage.failKey = 'ls2.meta';
    expect(await clearTestPayments()).toBe(false);
    storage.failKey = '';
    expect((await purchaseProduct('premium_120')).status).toBe('granted');
    expect(getMeta().shop.premium.test).toBe(120);
    expect(getMeta().shop.log).toHaveLength(1);
  });

  it('같은 잔액을 동시에 두 번 쓰거나 다른 탭이 바꾼 보급 비용을 초과 승인하지 않는다', async () => {
    await purchaseProduct('premium_120');
    const buys = await Promise.all([buyWithPremium('plans_20'), buyWithPremium('plans_20')]);
    expect(buys.filter((r) => r.ok)).toHaveLength(1);
    const newer = createMeta(1);
    newer.shop.premium.test = 1000;
    storage.setItem('ls2.meta', JSON.stringify(newer));
    const draw = await pullWithPremium('gear', 10, 300);
    expect(draw.ok).toBe(false);
    expect(getMeta().shop.premium.test).toBe(1000);
  });
});
