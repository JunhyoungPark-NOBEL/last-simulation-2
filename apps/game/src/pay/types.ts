import type { ProductKind } from '@lr/meta';

export type PayMode = 'test' | 'play' | 'off';
export type TestOutcome = 'approve' | 'decline' | 'pendingApprove' | 'pendingDecline' | 'error' | 'interrupt';
export interface StoreListing {
  id: string;
  priceText: string;
  priceMicros: number | null;
  currency: string;
  available: boolean;
}
export interface PurchaseRecord {
  mode: 'test' | 'play';
  productId: string;
  token: string;
  orderId?: string;
  state: 'purchased' | 'pending';
  time: number;
  finished: boolean;
}
export type PurchaseOutcome =
  | { kind: 'done'; record: PurchaseRecord; interrupted?: boolean }
  | { kind: 'pending'; record: PurchaseRecord }
  | { kind: 'cancelled' | 'owned' }
  | { kind: 'error'; code: 'declined' | 'unavailable' | 'unknown' };

export interface PaymentAdapter {
  readonly mode: PayMode;
  readonly realMoney: boolean;
  init(): Promise<void>;
  listProducts(ids: readonly string[]): Promise<StoreListing[]>;
  purchase(productId: string, accountId: string): Promise<PurchaseOutcome>;
  unfinished(): Promise<PurchaseRecord[]>;
  restore(): Promise<PurchaseRecord[]>;
  finish(rec: PurchaseRecord, kind: ProductKind): Promise<void>;
  onUpdate(cb: (rec: PurchaseRecord) => void): () => void;
}
export interface PurchaseVerifier {
  verify(rec: PurchaseRecord): Promise<{ ok: true } | { ok: false; reason: string }>;
}
