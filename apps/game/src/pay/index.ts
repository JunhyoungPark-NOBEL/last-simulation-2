import type { AppPlugin } from '@capacitor/app';
import { CASH_PRODUCTS } from '@lr/meta';
import { clearTestPurchases, ensurePaymentAccount } from '../metaStore';
import { withPaymentLock } from './lock';
import { testPurchasesEnabled } from './mode';
import { settle } from './settle';
import { randomId, TestAdapter, TEST_STORE_KEY } from './testAdapter';
import type { PurchaseRecord, TestOutcome } from './types';
export type { TestOutcome } from './types';

export { shopEnabled, testPurchasesEnabled } from './mode';
const adapter = testPurchasesEnabled ? new TestAdapter() : null;
export const TEST_OUTCOMES: readonly { id: TestOutcome; label: string }[] = [
  { id: 'approve', label: '승인' }, { id: 'decline', label: '거절' },
  { id: 'pendingApprove', label: '기다린 뒤 승인' }, { id: 'pendingDecline', label: '기다린 뒤 거절' },
  { id: 'error', label: '오류' }, { id: 'interrupt', label: '지급 전에 끊김' },
];
export const getTestOutcome = (): TestOutcome => adapter?.next ?? 'approve';
export function setTestOutcome(v: TestOutcome): void {
  if (adapter && TEST_OUTCOMES.some((item) => item.id === v)) adapter.next = v;
}

const messages = {
  granted: '시험 지급을 마쳤습니다.', duplicate: '이미 지급한 시험 구매입니다.',
  pending: '시험 승인을 기다리고 있습니다.', declined: '시험 승인이 거절되었습니다. 지급한 물건은 없습니다.',
  interrupted: '지급 전에 멈췄습니다. 게임을 다시 열면 시험 구매를 이어서 지급합니다.',
  owned: '이미 받은 패키지입니다.', cancelled: '시험 구매를 취소했습니다.',
  error: '시험 구매를 처리하지 못했습니다. 다시 시도하세요.',
};
export interface PaymentResult { status: keyof typeof messages; message: string; productId: string; token?: string }
const response = (productId: string, status: PaymentResult['status'], message = messages[status]): PaymentResult =>
  ({ status, message, productId });
const listeners = new Set<(result: PaymentResult) => void>();
export function subscribePayments(cb: (result: PaymentResult) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
const pendingHere = new Map<string, string>();
function notify(r: PaymentResult): void {
  if (r.token && pendingHere.delete(r.token) && r.status === 'duplicate') {
    // A different tab already credited the wallet for the approval this tab awaited.
    r = { ...r, status: 'granted', message: messages.granted };
  }
  for (const cb of listeners) cb(r);
}
const storageMessage = '기기에 구매 기록을 저장하지 못했습니다. 저장 공간을 확인한 뒤 게임을 다시 열어 주세요.';

async function deliver(rec: PurchaseRecord): Promise<PaymentResult> {
  if (!adapter) return response(rec.productId, 'error');
  try {
    const status = await settle(adapter, adapter, rec);
    return { ...response(rec.productId, status === 'rejected' ? 'error' : status), token: rec.token };
  } catch { return { ...response(rec.productId, 'error', storageMessage), token: rec.token }; }
}

// The marker survives a crash between clearing the independent mock store and the wallet.
async function completeReset(a: TestAdapter): Promise<void> {
  if (!(await a.isClearing())) return;
  const result = clearTestPurchases();
  if (!result.ok) throw new Error(result.reason);
  await a.reset(false);
}

export async function purchaseProduct(productId: string): Promise<PaymentResult> {
  const a = adapter;
  const product = CASH_PRODUCTS.find((p) => p.id === productId);
  if (!a || !product) return response(productId, 'error');
  try {
    const outcome = await withPaymentLock('wallet', async () => {
      await completeReset(a);
      const account = ensurePaymentAccount(randomId);
      if (!account.ok) throw new Error(account.reason);
      const { shop } = account.state;
      if (product.kind === 'once' && !shop.unlocked.includes(productId)) return 'locked';
      if (shop.owned[productId]?.mode === 'test') return { kind: 'owned' } as const;
      return a.purchase(productId, shop.account);
    });
    if (outcome === 'locked') return response(productId, 'error', '아직 열리지 않은 패키지입니다.');
    switch (outcome.kind) {
      case 'done': return outcome.interrupted ? response(productId, 'interrupted') : deliver(outcome.record);
      case 'pending':
        pendingHere.set(outcome.record.token, productId);
        return { ...response(productId, 'pending'), token: outcome.record.token };
      case 'owned': case 'cancelled': return response(productId, outcome.kind);
      case 'error': return response(productId, outcome.code === 'declined' ? 'declined' : 'error');
    }
  } catch { return response(productId, 'error', storageMessage); }
}

export async function clearTestPayments(): Promise<boolean> {
  const a = adapter;
  if (!a) return false;
  try {
    await withPaymentLock('wallet', async () => {
      await a.reset(true);
      await completeReset(a);
      a.next = 'approve';
      for (const [token, id] of pendingHere) notify({ ...response(id, 'cancelled'), token });
    });
    return true;
  } catch { return false; }
}

async function recover(restore = false): Promise<boolean> {
  const a = adapter;
  if (!a) return false;
  try {
    await withPaymentLock('wallet', async () => {
      await completeReset(a);
      const account = ensurePaymentAccount(randomId);
      if (!account.ok) throw new Error(account.reason);
    });
    const records = restore ? await a.restore() : await a.unfinished();
    let ok = true;
    for (const rec of records) {
      if (rec.state === 'pending') continue;
      const result = await deliver(rec);
      if (result.status === 'error') ok = false;
      if (result.status !== 'duplicate' || pendingHere.has(rec.token)) notify(result);
    }
    return ok;
  } catch {
    notify(response('', 'error', storageMessage));
    return false;
  }
}
export const restorePurchases = (): Promise<boolean> => recover(true);

function onStorage(event: StorageEvent): void {
  if (!pendingHere.size || !event.newValue) return;
  try {
    if (event.key === 'ls2.meta') {
      const { claimed } = JSON.parse(event.newValue);
      for (const [token, id] of pendingHere) {
        if (claimed?.['pay:' + token]) notify({ ...response(id, 'granted'), token });
      }
    } else if (event.key === TEST_STORE_KEY && event.oldValue) {
      const ledger = JSON.parse(event.newValue) as { records: PurchaseRecord[]; clearing: boolean };
      const prior = JSON.parse(event.oldValue) as { records: PurchaseRecord[] };
      for (const [token, id] of pendingHere) {
        if (prior.records.some(r => r.token === token && r.state === 'pending') && !ledger.records.some(r => r.token === token)) {
          notify({ ...response(id, ledger.clearing ? 'cancelled' : 'declined'), token });
        }
      }
    }
  } catch { /* A malformed external save is handled by the normal recovery path. */ }
}

let started = false;
export function startPayments(): void {
  const a = adapter;
  if (!a || started || typeof window === 'undefined') return;
  started = true;
  a.onUpdate((rec) => { void deliver(rec).then(notify); });
  a.onDecline((rec) => notify({ ...response(rec.productId, 'declined'), token: rec.token }));
  window.addEventListener('storage', onStorage);
  void recover();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void recover(); });
  const native = (window as Window & { Capacitor?: {
    isNativePlatform?: () => boolean; Plugins?: { App?: Pick<AppPlugin, 'addListener'> };
  } }).Capacitor;
  if (native?.isNativePlatform?.()) void native.Plugins?.App?.addListener('resume', () => { void recover(); }).catch(() => undefined);
}
