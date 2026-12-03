import { CASH_PRODUCTS } from '@lr/meta';
import type { PaymentAdapter, PurchaseOutcome, PurchaseRecord, PurchaseVerifier, StoreListing, TestOutcome } from './types';
import { withPaymentLock } from './lock';

export const TEST_STORE_KEY = 'ls2.testpay';
const WAIT_MS = 3000;
interface TestRecord extends PurchaseRecord {
  resolution?: 'approve' | 'decline';
}
interface Ledger { records: TestRecord[]; clearing: boolean }

function readLedger(): Ledger {
  const raw = localStorage.getItem(TEST_STORE_KEY);
  if (!raw) return { records: [], clearing: false };
  const value: Ledger = JSON.parse(raw);
  if (!value || !Array.isArray(value.records) || value.records.some((r) =>
    !r || r.mode !== 'test' || typeof r.token !== 'string' || !r.token.startsWith('test-') ||
    !CASH_PRODUCTS.some((p) => p.id === r.productId) || !Number.isFinite(r.time) ||
    (r.state !== 'purchased' && r.state !== 'pending') ||
    (r.state === 'pending' && r.resolution !== 'approve' && r.resolution !== 'decline')
  )) throw new Error('시험 구매 기록을 읽을 수 없습니다.');
  return value;
}

function writeLedger(ledger: Ledger): void {
  while (ledger.records.length > 200) {
    // Owned packs must survive 200 later purchases. Never evict a pending grant.
    const discard = ledger.records.findIndex((r) => r.finished && CASH_PRODUCTS.some((p) =>
      p.id === r.productId && p.kind === 'consumable'));
    if (discard < 0) throw new Error('기다리는 시험 구매가 너무 많습니다.');
    ledger.records.splice(discard, 1);
  }
  localStorage.setItem(TEST_STORE_KEY, JSON.stringify(ledger));
}

export function randomId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID().replaceAll('-', '');
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export class TestAdapter implements PaymentAdapter, PurchaseVerifier {
  readonly mode = 'test' as const;
  readonly realMoney = false;
  next: TestOutcome = 'approve';
  readonly interrupted = new Set<string>();
  private timer?: ReturnType<typeof setTimeout>;
  private updates = new Set<(record: PurchaseRecord) => void>();
  private declines = new Set<(r: PurchaseRecord) => void>();

  async init(): Promise<void> { await this.unfinished(); }

  async listProducts(ids: readonly string[]): Promise<StoreListing[]> {
    return CASH_PRODUCTS.filter((p) => ids.includes(p.id)).map((p) => ({
      id: p.id, priceText: '예정가 ' + p.priceKrw.toLocaleString('ko-KR') + '원',
      priceMicros: p.priceKrw * 1_000_000, currency: 'KRW', available: true,
    }));
  }

  private schedule(ledger: Ledger): void {
    clearTimeout(this.timer);
    const due = ledger.records.filter((r) => r.state === 'pending').map((r) => r.time + WAIT_MS);
    if (!due.length) return;
    this.timer = setTimeout(() => {
      void this.unfinished().then((records) => {
        for (const rec of records) {
          if (rec.state === 'purchased') for (const cb of this.updates) cb(rec);
        }
      }).catch(() => { /* The original record is retried at startup / resume. */ });
    }, Math.max(0, Math.min(...due) - Date.now()));
  }

  private async refresh(): Promise<Ledger> {
    const { ledger, declined } = await withPaymentLock('ledger', () => {
      const ledger = readLedger();
      const approved: TestRecord[] = [];
      const declined: TestRecord[] = [];
      for (const r of ledger.records) {
        if (r.state !== 'pending' || r.time + WAIT_MS > Date.now()) continue;
        if (r.resolution === 'decline') { declined.push(r); continue; }
        r.state = 'purchased';
        delete r.resolution;
        approved.push(r);
      }
      if (approved.length || declined.length) {
        ledger.records = ledger.records.filter((r) => !(r.resolution === 'decline' && r.time + WAIT_MS <= Date.now()));
        writeLedger(ledger);
      }
      this.schedule(ledger);
      return { ledger, declined };
    });
    for (const rec of declined) for (const cb of this.declines) cb(rec);
    return ledger;
  }

  async purchase(productId: string, accountId: string): Promise<PurchaseOutcome> {
    return withPaymentLock('ledger', () => {
      const product = CASH_PRODUCTS.find((p) => p.id === productId);
      const ledger = readLedger();
      if (ledger.clearing || !product || !/^[a-f0-9]{32}$/i.test(accountId)) return { kind: 'error', code: 'unavailable' };
      if (product.kind === 'once') {
        const prior = ledger.records.find((r) => r.productId === productId);
        if (prior?.state === 'pending') return { kind: 'pending', record: prior };
        if (prior) return { kind: 'owned' };
      }
      const result = this.next;
      this.next = 'approve';
      if (result === 'decline' || result === 'error') return { kind: 'error', code: result === 'decline' ? 'declined' : 'unknown' };
      const pending = result === 'pendingApprove' || result === 'pendingDecline';
      const record: TestRecord = {
        productId, token: 'test-' + randomId(), mode: 'test', time: Date.now(),
        state: pending ? 'pending' : 'purchased', finished: false,
        ...(pending ? { resolution: result === 'pendingApprove' ? 'approve' : 'decline' } as const : {}),
      };
      ledger.records.push(record);
      writeLedger(ledger);
      if (result === 'interrupt') this.interrupted.add(record.token);
      this.schedule(ledger);
      return pending ? { kind: 'pending', record } : { kind: 'done', record, interrupted: result === 'interrupt' };
    });
  }

  async unfinished(): Promise<PurchaseRecord[]> {
    const ledger = await this.refresh();
    return ledger.records.filter((r) => !r.finished && !this.interrupted.has(r.token));
  }
  async restore(): Promise<PurchaseRecord[]> {
    const ledger = await this.refresh();
    return ledger.records.filter((r) => !this.interrupted.has(r.token) && r.state === 'purchased' &&
      CASH_PRODUCTS.some((p) => p.kind === 'once' && p.id === r.productId));
  }
  async verify(rec: PurchaseRecord): Promise<{ ok: true } | { ok: false; reason: string }> {
    return withPaymentLock('ledger', () => {
      const r = readLedger().records.find((r) => r.token === rec.token);
      return rec.mode === 'test' && r?.productId === rec.productId && r.state === 'purchased'
        ? { ok: true } : { ok: false, reason: '승인된 시험 구매를 찾지 못했습니다.' };
    });
  }
  async finish(rec: PurchaseRecord): Promise<void> {
    await withPaymentLock('ledger', () => {
      const ledger = readLedger();
      const entry = ledger.records.find((r) => r.token === rec.token);
      if (!entry || entry.productId !== rec.productId || entry.state !== 'purchased') throw new Error('시험 구매를 찾지 못했습니다.');
      if (!entry.finished) { entry.finished = true; writeLedger(ledger); }
    });
  }
  onUpdate(cb: (r: PurchaseRecord) => void): () => void {
    this.updates.add(cb);
    return () => this.updates.delete(cb);
  }
  onDecline(cb: (r: PurchaseRecord) => void): () => void {
    this.declines.add(cb);
    return () => this.declines.delete(cb);
  }
  async isClearing(): Promise<boolean> {
    return withPaymentLock('ledger', () => readLedger().clearing);
  }
  async reset(clearing: boolean): Promise<void> {
    await withPaymentLock('ledger', () => {
      writeLedger({ records: [], clearing });
      clearTimeout(this.timer);
      this.interrupted.clear();
    });
  }
}
