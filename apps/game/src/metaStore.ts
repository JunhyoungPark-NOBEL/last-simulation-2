import { CHAPTERS, LEVEL, STAGE_CARDS } from '@lr/defense';
import { PREP_ORDER } from '@lr/content';
import { loadCodex } from './codex';
import type { DefenseBonus, DefVerdict, DefWorld } from '@lr/defense';
import {
  GEAR_IDS,
  META_VERSION,
  WALLET_IDS,
  boxesView,
  charUid,
  computeBonus,
  createMeta,
  grantCodex,
  grantDefenseResult,
  grantDestroyResult,
  inventory,
  isLeader,
  isScientist,
  loadMeta,
  advancedPrep,
  settleLegacyClearFunds,
  buyWithPremium as buyItem,
  clearTestPurchases as clearTestState,
  grantPurchase as grantReceipt,
  markUnlocks,
  premiumPullQuote,
  pull,
  pullWithPremium as pullWithFunds,
  seenShop as markShopSeen,
} from '@lr/meta';
import type { BoxId, Cmd, CurrencyId, DefenseResult, DestroyResult, GradeIndex, MetaState, PaidRecord, PremiumItem, RewardLine, SlotId } from '@lr/meta';
import { touch } from './session';
import { withPaymentLock } from './pay/lock';
import { testPurchasesEnabled } from './pay/mode';

/**
 * 성장 상태(보급 · 장비 · 과학자 · 지도자)의 하나뿐인 보관소. 기기에 남는다 ('ls2.meta').
 * 규칙은 @lr/meta 가 정한다. 여기서는 읽고 · 명령을 적용하고 · 저장만 한다.
 *  - 처음 쓸 때 한 번 읽는다. 저장값이 없거나 깨졌으면 새 상태로 시작한다 (던지지 않는다).
 *  - 명령이 성공했을 때만 저장하고 화면을 다시 그린다 (touch). 실패한 명령은 아무것도 바꾸지 않는다.
 *  - 다른 탭이 저장값을 바꾸면 다음에 쓸 때 다시 읽는다.
 *
 * 살아남기(방어선)에 잇는 곳 — defenseRun.ts 에 두 줄을 더한다:
 *
 *   // startDefense: 강화를 판에 넣는다
 *   D.world = createDefense({ level, hard, seed, found: knowledge().found, bonus: metaBonus() });
 *
 *   // finish(w): 판마다 한 번 보상을 주고 결과 화면에 넘긴다 (같은 판을 두 번 불러도 한 번만 준다)
 *   D.rewards = defenseRewards(w, D.verdict);   // RewardLine[] | null → <RewardList lines={D.rewards} />
 *
 * defenseRewards 는 grantDefense({ levelId, chapter, index, stars, hard, win, progress, chapterLevels, runId }) 를
 * 레벨 자료로 채워 부른다. runId 는 판(DefWorld) 하나에 하나씩 붙는다.
 */

const KEY = 'ls2.meta';

let state: MetaState | null = null;
let lastRaw: string | null = null;
const storageError = { ok: false, code: 'RULE', reason: '기기에 저장하지 못했습니다. 저장 공간을 확인한 뒤 다시 시도하세요.' } as const;

const randomSeed = (): number => Math.floor(Math.random() * 2 ** 31);

/** 판 하나의 번호 (보상을 한 번만 주는 데 쓴다). 기기를 다시 켜도 겹치지 않게 시각과 난수를 섞는다 */
export function newRunId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 36 ** 6).toString(36)}`;
}

/** 읽은 상태를 한 번 더 다듬는다: 모르는 장비 · 끊긴 장착 · 겹칠 수 있는 uid 번호 */
function tidy(s: MetaState): void {
  const known = new Set(GEAR_IDS);
  if (s.gear.some((g) => !known.has(g.def))) {
    s.gear = s.gear.filter((g) => known.has(g.def));
    const uids = new Set(s.gear.map((g) => g.uid));
    for (const slot of Object.keys(s.equip) as SlotId[]) {
      const u = s.equip[slot];
      if (u && !uids.has(u)) s.equip[slot] = null;
    }
  }
  for (const k of Object.keys(s.seen)) if (!known.has(k)) delete s.seen[k];
  const top = s.gear.reduce((m, g) => Math.max(m, Number(g.uid.slice(1)) || 0), 0);
  if (s.nextUid <= top) s.nextUid = top + 1;
}

/**
 * 저장된 글을 성장 상태로 읽는다. 없거나 · JSON 이 아니거나 · 모양이 틀리면 새 상태 (seed 로 만든다).
 * 화면이 쓰는 셈을 한 번 돌려 보고, 그래도 멈추면 새 상태로 시작한다. 절대 던지지 않는다.
 */
export function readSave(raw: string | null | undefined, seed: number, restoreClears = false): MetaState {
  let data: unknown = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
  }
  try {
    const s = loadMeta(data, seed);
    tidy(s);
    if (restoreClears && (!data || typeof data !== 'object' || !('v' in data) || data.v !== META_VERSION)) {
      restoreLegacyClears(s);
    }
    computeBonus(s);
    boxesView(s);
    inventory(s, 'gear');
    return s;
  } catch {
    return createMeta(seed);
  }
}

// Older installations can keep stage records separately from the growth wallet.
function restoreLegacyClears(s: MetaState): void {
  const stages = loadCodex(true).stages;
  const advanced: string[] = [];
  for (const id of Object.keys(STAGE_CARDS)) {
    const victories = PREP_ORDER.filter(prep => stages[`${id}|${prep}`]?.cleared === true);
    if (victories.length) s.claimed[`des:${id}:first`] = 1;
    if (victories.some(advancedPrep)) advanced.push(id);
  }
  try {
    const raw = localStorage.getItem('ls2.defense');
    const levels = raw && JSON.parse(raw)?.levels;
    for (const id of Object.keys(LEVEL)) {
      const record = levels?.[id];
      if (Number.isInteger(record?.stars) && record.stars > 0) s.claimed[`def:n:${id}:s1`] = 1;
      if (Number.isInteger(record?.hard) && record.hard > 0) s.claimed[`def:h:${id}:s1`] = 1;
    }
  } catch { /* A damaged level record does not invalidate a wallet. */ }
  settleLegacyClearFunds(s, advanced);
}

function readRaw(): string | null {
  try {
    return typeof localStorage === 'undefined' ? lastRaw : localStorage.getItem(KEY);
  } catch {
    return lastRaw;
  }
}

function fromRaw(raw: string | null): MetaState {
  if (!state || raw !== lastRaw) {
    state = readSave(raw, randomSeed(), true);
    lastRaw = raw;
  }
  return state;
}

/** 지금의 성장 상태 (처음 부를 때 읽는다). 받은 상태를 고치지 말고 명령(applyMeta)으로 바꾼다 */
function spendableState(s: MetaState): MetaState {
  const balance = s.shop.premium;
  if (testPurchasesEnabled || (!balance.test && !balance.paid)) return s;
  return { ...s, shop: { ...s.shop, premium: { bonus: balance.bonus, test: 0, paid: 0 } } };
}

export function getMeta(): MetaState {
  return spendableState(state ?? fromRaw(readRaw()));
}

function commit(next: MetaState, durable = false): void {
  const raw = JSON.stringify(next);
  try {
    localStorage.setItem(KEY, raw);
    lastRaw = raw;
  } catch (error) {
    if (durable) throw error;
    // Gameplay remains available if the browser has no storage.
  }
  state = next;
  touch();
}

/**
 * 명령 하나를 적용한다: applyMeta((s) => levelUp(s, uid)).
 * 성공하면 새 상태를 저장하고 화면을 다시 그린다. 실패하면 아무것도 바꾸지 않고 까닭만 돌려준다.
 */
export function applyMeta<T extends object>(cmd: (s: MetaState) => Cmd<T>, durable = false): Cmd<T> {
  let cur: MetaState;
  try {
    // A storage event can be queued after a tap in a different window.
    cur = fromRaw(durable ? localStorage.getItem(KEY) : readRaw());
  } catch { return storageError; }
  const playable = spendableState(cur);
  let r: Cmd<T>;
  try {
    r = cmd(playable);
  } catch (e) {
    if (import.meta.env.DEV) console.error(e);
    return { ok: false, code: 'RULE', reason: '처리하지 못했습니다. 다시 해 보세요.' };
  }
  if (r.ok && r.state !== playable) {
    // A demo APK can be updated in place. Keep its private balance on disk while
    // limiting both the guest price previews and actual debits to earned funds.
    const next = playable === cur ? r.state : { ...r.state, shop: { ...r.state.shop,
      premium: { ...cur.shop.premium, bonus: r.state.shop.premium.bonus } } };
    try { commit(next, durable); } catch { return storageError; }
  }
  return r;
}

export function localDay(time = Date.now()): string {
  const d = new Date(time);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

// These three synchronous operations are called inside the payment controller's wallet lock.
export const grantPurchase = (rec: PaidRecord) => applyMeta((s) => testPurchasesEnabled && rec.mode === 'test'
  ? grantReceipt(s, rec) : { ok: false, code: 'RULE', reason: '이 빌드에서는 구매할 수 없습니다.' }, true);
export const clearTestPurchases = () => applyMeta((s) => ({ ok: true, state: clearTestState(s) }), true);
export const ensurePaymentAccount = (newId: () => string) => applyMeta((s) => ({
  ok: true, state: s.shop.account ? s : { ...s, shop: { ...s.shop, account: newId() } },
}), true);

export function seenShop(): void {
  applyMeta((s) => ({ ok: true, state: markShopSeen(s) }));
}

export async function buyWithPremium(id: PremiumItem['id']) {
  try {
    return await withPaymentLock('wallet', () => applyMeta((s) => {
      const now = Date.now();
      return buyItem(s, id, localDay(now), now);
    }, true));
  } catch { return storageError; }
}

export async function pullWithPremium(box: BoxId, n: 1 | 10, maxSpend?: number) {
  try {
    return await withPaymentLock('wallet', () => applyMeta((s) => {
      if (maxSpend !== undefined && premiumPullQuote(s, box, n).spent > maxSpend) {
        return { ok: false, code: 'RULE', reason: '필요한 기금이 달라졌습니다. 수량을 다시 확인하세요.' };
      }
      const now = Date.now();
      return pullWithFunds(s, box, n, localDay(now), now);
    }, true));
  } catch { return storageError; }
}

export async function pullWithTicket(box: BoxId, n: 1 | 10) {
  try {
    return await withPaymentLock('wallet', () => applyMeta((s) => pull(s, box, n, 'ticket'), true));
  } catch { return storageError; }
}

const unlockedByResult = new WeakMap<RewardLine[], string[]>();
export function newPackUnlocks(rewards: RewardLine[] | null): string[] {
  return (rewards && unlockedByResult.get(rewards)) ?? [];
}

function rewardWithUnlocks(cmd: (s: MetaState) => Cmd<{ rewards: RewardLine[] }>): RewardLine[] | null {
  const result = applyMeta((s) => {
    const grant = cmd(s);
    if (!grant.ok || grant.state === s) return grant;
    const next = markUnlocks(grant.state);
    const opened = next.shop.unlocked.filter((id) => !s.shop.unlocked.includes(id));
    if (opened.length) unlockedByResult.set(grant.rewards, opened);
    return { ...grant, state: next };
  });
  return result.ok ? result.rewards : null;
}

/** 방어선에 넘길 강화: createDefense({ …, bonus: metaBonus() }) */
export function metaBonus(): DefenseBonus {
  return computeBonus(getMeta());
}

export { isForfeit } from '@lr/sim-core';

/**
 * 멸망 설계 한 판의 보상을 준다. 받은 보상 줄을 돌려준다.
 * 같은 runId 를 다시 넘기면 아무것도 주지 않고 빈 줄을 돌려준다. 입력이 틀렸으면 null.
 * forfeit(isForfeit) 이면 판 보상 없이 도감 보상(새로 찾은 취약점)만 준다.
 */
export function grantDestroy(r: DestroyResult, forfeit = false): RewardLine[] | null {
  return rewardWithUnlocks((s) => {
    if (!forfeit) return grantDestroyResult(s, r);
    const c = typeof r.found === 'number' ? grantCodex(s, r.found) : null;
    // 받을 것이 없으면 상태를 그대로 돌려준다 (저장하지 않는다)
    return c && (!c.ok || c.rewards.length > 0) ? c : { ok: true as const, state: s, rewards: [] as RewardLine[] };
  });
}

/**
 * 살아남기(방어선) 한 판의 보상을 준다. 받은 보상 줄을 돌려준다.
 * 같은 runId 를 다시 넘기면 아무것도 주지 않고 빈 줄을 돌려준다. 입력이 틀렸으면 null.
 */
export function grantDefense(r: DefenseResult): RewardLine[] | null {
  return rewardWithUnlocks((s) => grantDefenseResult(s, r));
}

const runIds = new WeakMap<object, string>();
/** 물건(판 상태) 하나에 늘 같은 runId 를 붙인다 */
function runIdOf(o: object, prefix: string): string {
  let id = runIds.get(o);
  if (!id) {
    id = newRunId(prefix);
    runIds.set(o, id);
  }
  return id;
}

/**
 * 끝난 방어선 판의 보상 (defenseRun.ts 의 finish 에서 부른다).
 * 장 · 순번 · 장의 레벨 수 · 버틴 비율은 레벨 자료와 판정으로 채운다. 같은 판(w)은 한 번만 받는다.
 */
export function defenseRewards(w: DefWorld, v: DefVerdict): RewardLine[] | null {
  const lv = LEVEL[v.level];
  if (!lv) return null;
  return grantDefense({
    levelId: v.level,
    chapter: lv.chapter,
    index: lv.index,
    stars: v.stars,
    hard: v.hard,
    win: v.win,
    defended: v.spent > 0 || v.kills > 0,
    progress: v.waves > 0 ? v.cleared / v.waves : 0,
    chapterLevels: CHAPTERS[lv.chapter - 1]?.levels.length ?? 10,
    runId: runIdOf(w, 'def'),
  });
}

/** 저장값을 다시 읽게 한다 (다른 탭이 바꾸었을 때 · 시험) */
export function reloadMeta(): void {
  state = null;
  touch();
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === null) reloadMeta();
  });
}

// 개발용 손잡이: 콘솔에서 성장 상태를 들여다보고 시험용 재화·물건을 넣는다
if (import.meta.env.DEV && typeof window !== 'undefined') {
  const edit = (fn: (s: MetaState) => void): void => {
    const s = JSON.parse(JSON.stringify(getMeta())) as MetaState;
    fn(s);
    commit(s);
  };
  (window as unknown as Record<string, unknown>).__meta = {
    get state(): MetaState {
      return getMeta();
    },
    apply: applyMeta,
    bonus: metaBonus,
    grantDestroy,
    grantDefense,
    reload: reloadMeta,
    /** 새 상태로 (저장값 'ls2.meta' 를 덮는다) */
    reset(seed = randomSeed()): void {
      commit(createMeta(seed));
    },
    /** 재화를 더한다: __meta.give({ ticket: 30 }) */
    give(b: Partial<Record<CurrencyId, number>>): void {
      edit((s) => {
        for (const id of WALLET_IDS) s.wallet[id] = Math.max(0, (s.wallet[id] ?? 0) + (b[id] ?? 0));
      });
    },
    /** 장비를 넣는다: __meta.gear('walkie', 0, 3) */
    gear(def: string, grade: GradeIndex = 0, n = 1): void {
      if (!GEAR_IDS.includes(def)) return;
      edit((s) => {
        for (let i = 0; i < n; i++) s.gear.push({ uid: `g${s.nextUid++}`, def, grade, level: 1 });
        if ((s.seen[def] ?? -1) < grade) s.seen[def] = grade;
      });
    },
    /** 인물 조각을 넣는다: __meta.shards('orbit', 30) */
    shards(id: string, n: number): void {
      edit((s) => {
        if (isScientist(id)) s.sci[id].shards += n;
        else if (isLeader(id)) s.ldr[id].shards += n;
      });
    },
    uid: charUid,
    premium(n: number): void {
      if (Number.isSafeInteger(n) && n > 0) edit((s) => { s.shop.premium.test += n; });
    },
  };
}
