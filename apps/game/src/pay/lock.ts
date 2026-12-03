/** Serialize test store and wallet transactions across windows of the same origin. */
export async function withPaymentLock<T>(name: 'ledger' | 'wallet', action: () => Promise<T> | T): Promise<T> {
  const key = 'ls2.pay.' + name;
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(key, async () => action());
  }
  // Older WebViews may have IndexedDB without Web Locks. Separate databases
  // allow a wallet operation to consult the mock store while holding its lock.
  if (typeof indexedDB !== 'undefined') {
    return new Promise<T>((resolve, reject) => {
      const open = indexedDB.open(key, 1);
      open.onupgradeneeded = () => open.result.createObjectStore('mutex');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('mutex', 'readwrite');
        const store = tx.objectStore('mutex');
        let ended = false;
        let result: T;
        let error: unknown;
        let failed = false;
        const keepAlive = (): void => {
          // IndexedDB releases an idle transaction even when a JS promise is pending.
          if (!ended) store.get(0).onsuccess = keepAlive;
        };
        store.get(0).onsuccess = () => {
          Promise.resolve().then(action).then((value) => { result = value; }, (e) => { failed = true; error = e; })
            .finally(() => { ended = true; });
          keepAlive();
        };
        tx.oncomplete = () => { db.close(); if (failed) reject(error); else resolve(result); };
        tx.onabort = () => { db.close(); reject(tx.error ?? new Error('저장소를 열지 못했습니다.')); };
      };
    });
  }
  // No persistent locking service in the browser means the shop can't safely
  // acknowledge a purchase. The game itself still works in memory.
  if (typeof window !== 'undefined') throw new Error('이 브라우저에서 구매 기록을 저장할 수 없습니다.');
  const prior = queues.get(name) ?? Promise.resolve();
  const next = prior.then(action);
  queues.set(name, next.then(() => undefined, () => undefined));
  return next;
}
const queues = new Map<string, Promise<void>>();
