import { CASH_PRODUCTS } from '@lr/meta';
import { grantPurchase } from '../metaStore';
import { withPaymentLock } from './lock';
import type { PaymentAdapter, PurchaseRecord, PurchaseVerifier } from './types';

/** The ledger and the wallet are independent. A crash between these writes
 * leaves an unfinished token whose next attempt only needs to call finish(). */
export async function settle(adapter: PaymentAdapter, verifier: PurchaseVerifier, rec: PurchaseRecord) {
  if (rec.state === 'pending') return 'pending' as const;
  const product = CASH_PRODUCTS.find((p) => p.id === rec.productId);
  if (!product || rec.mode !== adapter.mode) return 'rejected' as const;
  return withPaymentLock('wallet', async () => {
    if (!(await verifier.verify(rec)).ok) return 'rejected' as const;
    const result = grantPurchase(rec);
    if (!result.ok) throw new Error(result.reason);
    if (!rec.finished) await adapter.finish(rec, product.kind);
    return result.duplicate ? 'duplicate' as const : 'granted' as const;
  });
}
