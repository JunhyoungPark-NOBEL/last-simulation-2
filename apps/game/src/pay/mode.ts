// A Play candidate must stay earn-only even on a runner configured for the public demo.
const mode = import.meta.env.MODE === 'play-guest' ? 'guest' : import.meta.env.VITE_PAYMENTS ?? 'guest';
export const testPurchasesEnabled = mode === 'test';
export const shopEnabled = testPurchasesEnabled || mode === 'guest';
