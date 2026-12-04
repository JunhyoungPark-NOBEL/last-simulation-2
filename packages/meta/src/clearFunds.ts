import { DEF_STAR } from './data';
import type { MetaState } from './types';

export const defenseFundKey = (id: string, hard: boolean): string => `def:${hard ? 'h' : 'n'}:${id}:fund`;
export const advancedFundKey = (id: string): string => `des:${id}:advancedFund`;
export const advancedPrep = (prep: string): boolean => prep === 'awakened' || prep === 'fortress';

export function defenseStageFund(id: string): number {
  const match = /^c([1-4])-(0[1-9]|10)$/.exec(id);
  if (!match) return 0;
  const chapter = Number(match[1]);
  return DEF_STAR.first.premium + chapter * (DEF_STAR.first.perChapter + (match[2] === '10' ? DEF_STAR.bossPremium : 0));
}

export function designStageFund(id: string): number {
  const match = /^(?:bio|ai|war)-([1-6])$/.exec(id);
  return match ? 20 + 10 * Number(match[1]) : 0;
}

/** Funds the selected stage and difficulty will award on victory. */
export function pendingDesignFund(s: MetaState, id: string, prep: string): number {
  const amount = designStageFund(id);
  const base = s.claimed[`des:${id}:first`] ? 0 : amount;
  const advanced = advancedPrep(prep) && !s.claimed[advancedFundKey(id)] ? amount : 0;
  return base + advanced;
}

/** A legacy stage had one first-clear entitlement. Associate it with one actual win and settle additional earned funds. */
export function settleLegacyClearFunds(s: MetaState, advancedRecords: readonly string[] = []): void {
  const credit = (key: string, amount: number) => {
    if (!amount || s.claimed[key]) return;
    s.claimed[key] = 1;
    s.shop.premium.bonus = Math.min(Number.MAX_SAFE_INTEGER, s.shop.premium.bonus + amount);
  };
  for (let chapter = 1; chapter <= 4; chapter++) {
    for (let level = 1; level <= 10; level++) {
      const id = `c${chapter}-${String(level).padStart(2, '0')}`;
      const won = [false, true].filter(hard => {
        const record = `${hard ? 'h' : 'n'}:${id}`;
        return s.stars[record]?.s > 0 || s.claimed[`def:${record}:s1`];
      });
      if (!won.length) continue;
      if (!won.some(hard => s.claimed[defenseFundKey(id, hard)])) s.claimed[defenseFundKey(id, won[0])] = 1;
      for (const hard of won) credit(defenseFundKey(id, hard), defenseStageFund(id));
    }
  }
  const advanced = new Set(advancedRecords);
  for (const key of Object.keys(s.claimed)) {
    const clear = /^des:((?:bio|ai|war)-[1-6]):(complacent|current|awakened|fortress):clear$/.exec(key);
    if (!clear) continue;
    s.claimed[`des:${clear[1]}:first`] = 1;
    if (advancedPrep(clear[2])) advanced.add(clear[1]);
  }
  for (const id of advanced) credit(advancedFundKey(id), designStageFund(id));
}
