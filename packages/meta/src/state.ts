import {
  BOX_IDS,
  GEAR_DEF,
  LEADER_IDS,
  SCIENTIST_IDS,
  SLOT_IDS,
  START_WALLET,
  STARTERS,
  WALLET_IDS,
  isLeader,
  isScientist,
} from './data';
import { seedState } from './rng';
import { legacyPlayerXp, PLAYER_MAX_XP } from './player';
import { emptyShop, markUnlocks, readShop } from './shopState';
import type {
  BoxId,
  BoxState,
  CharId,
  CharState,
  CurrencyId,
  Fail,
  FailCode,
  GearItem,
  GradeIndex,
  ItemFamily,
  LeaderId,
  MetaState,
  ScientistId,
  SlotId,
} from './types';

/** 저장 형식의 판 번호. 모양이 바뀌면 올리고 loadMeta 에서 옮긴다 */
export const META_VERSION = 2;

const emptyChar = (): CharState => ({ owned: false, stars: 0, level: 0, shards: 0 });
const box0 = (): BoxState => ({ epic: 0, legend: 0, mileage: 0, pulls: 0 });

/** 새 성장 상태. 같은 시드는 늘 같은 보급 결과를 낸다 */
export function createMeta(seed: number): MetaState {
  const sci = Object.fromEntries(SCIENTIST_IDS.map((id) => [id, emptyChar()])) as Record<ScientistId, CharState>;
  for (const id of STARTERS) sci[id] = { owned: true, stars: 1, level: 1, shards: 0 };
  return {
    v: META_VERSION,
    playerXp: 0,
    seed: seed | 0,
    rng: seedState(seed | 0),
    nextUid: 1,
    wallet: { ...START_WALLET },
    shop: emptyShop(),
    gear: [],
    sci,
    ldr: Object.fromEntries(LEADER_IDS.map((id) => [id, emptyChar()])) as Record<LeaderId, CharState>,
    equip: Object.fromEntries(SLOT_IDS.map((id) => [id, null])) as Record<SlotId, string | null>,
    guardians: [],
    leader: null,
    boxes: Object.fromEntries(BOX_IDS.map((id) => [id, box0()])) as Record<BoxId, BoxState>,
    seen: {},
    claimed: {},
    stars: {},
    bands: {},
    runs: [],
    history: [],
    stats: { pulls: 0, merges: 0, levelUps: 0, wins: 0, runs: 0, found: 0 },
  };
}

/** 깊은 사본 (상태는 JSON 그대로라 이것으로 충분하다) */
export function clone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const int = (x: unknown, d: number, lo = 0, hi = Number.MAX_SAFE_INTEGER): number =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.floor(x))) : d;

/**
 * 저장된 값(JSON.parse 결과)을 읽는다. 모르는 값은 버리고, 빈 칸은 처음 값으로 채운다.
 * 읽을 수 없으면 새 상태를 만든다 (seed 는 그때 쓴다).
 */
export function loadMeta(raw: unknown, seed = 1): MetaState {
  const base = createMeta(isObj(raw) ? int(raw.seed, seed | 0, -2147483648, 2147483647) : seed);
  if (!isObj(raw) || (raw.v !== 1 && raw.v !== META_VERSION)) return base;
  const s = base;
  s.shop = readShop(raw.shop);
  s.rng = int(raw.rng, s.rng, -2147483648, 2147483647);
  s.nextUid = int(raw.nextUid, 1, 1);
  if (isObj(raw.wallet)) {
    for (const id of WALLET_IDS) s.wallet[id] = int(raw.wallet[id], s.wallet[id]);
    if (raw.v === 1) s.shop.premium.bonus = Math.min(Number.MAX_SAFE_INTEGER, s.shop.premium.bonus + int(raw.wallet.medals, 0));
  }
  const uids = new Set<string>();
  if (Array.isArray(raw.gear))
    for (const g of raw.gear) {
      if (!isObj(g) || typeof g.uid !== 'string' || typeof g.def !== 'string' || !Object.hasOwn(GEAR_DEF, g.def) || uids.has(g.uid)) continue;
      uids.add(g.uid);
      const grade = int(g.grade, 0, 0, 5) as GradeIndex;
      s.gear.push({ uid: g.uid, def: g.def, grade, level: int(g.level, 1, 1, 60), ...(g.locked ? { locked: true } : {}) });
    }
  const readChar = (c: unknown, d: CharState): CharState =>
    isObj(c)
      ? {
          owned: !!c.owned,
          stars: c.owned ? int(c.stars, 1, 1, 5) : 0,
          level: c.owned ? int(c.level, 1, 1, 60) : 0,
          shards: int(c.shards, 0),
        }
      : d;
  if (isObj(raw.sci)) for (const id of SCIENTIST_IDS) s.sci[id] = readChar(raw.sci[id], s.sci[id]);
  if (isObj(raw.ldr)) for (const id of LEADER_IDS) s.ldr[id] = readChar(raw.ldr[id], s.ldr[id]);
  if (isObj(raw.equip))
    for (const id of SLOT_IDS) {
      const u = raw.equip[id];
      const item = typeof u === 'string' ? s.gear.find((g) => g.uid === u) : undefined;
      s.equip[id] = item && GEAR_DEF[item.def].slot === id ? item.uid : null;
    }
  if (Array.isArray(raw.guardians))
    s.guardians = [...new Set(raw.guardians.filter((g): g is ScientistId => typeof g === 'string' && isScientist(g) && s.sci[g].owned))].slice(0, 2);
  s.leader = typeof raw.leader === 'string' && isLeader(raw.leader) && s.ldr[raw.leader].owned ? raw.leader : null;
  if (isObj(raw.boxes))
    for (const id of BOX_IDS) {
      const b = raw.boxes[id];
      if (isObj(b)) s.boxes[id] = { epic: int(b.epic, 0), legend: int(b.legend, 0), mileage: int(b.mileage, 0), pulls: int(b.pulls, 0) };
    }
  if (isObj(raw.seen)) for (const [k, v] of Object.entries(raw.seen)) if (Object.hasOwn(GEAR_DEF, k)) s.seen[k] = int(v, 0, 0, 5) as GradeIndex;
  if (isObj(raw.claimed)) for (const k of Object.keys(raw.claimed)) s.claimed[k] = 1;
  if (raw.v === 1) {
    for (const key of Object.keys(s.claimed)) {
      const clear = /^des:((?:bio|ai|war)-[1-6]):(?:complacent|current|awakened|fortress):clear$/.exec(key);
      if (clear) s.claimed[`des:${clear[1]}:first`] = 1;
    }
  }
  if (isObj(raw.stars))
    for (const [k, v] of Object.entries(raw.stars)) if (isObj(v)) s.stars[k] = { c: int(v.c, 1, 1), i: int(v.i, 1, 1), s: int(v.s, 0, 0, 3) };
  if (isObj(raw.bands)) for (const [k, v] of Object.entries(raw.bands)) s.bands[k] = int(v, 0, 0, 5);
  if (Array.isArray(raw.runs)) s.runs = [...new Set(raw.runs.filter((x): x is string => typeof x === 'string'))];
  if (Array.isArray(raw.history))
    s.history = raw.history
      .filter(isObj)
      .filter((h) => typeof h.def === 'string' && typeof h.box === 'string' && (BOX_IDS as string[]).includes(h.box))
      .map((h) => ({
        n: int(h.n, 0),
        box: h.box as BoxId,
        grade: int(h.grade, 0, 0, 5) as GradeIndex,
        family: (h.family === 'scientist' || h.family === 'leader' ? h.family : 'gear') as ItemFamily,
        def: h.def as string,
        pity: !!h.pity,
      }))
      .slice(-100);
  if (isObj(raw.stats)) for (const k of Object.keys(s.stats) as (keyof MetaState['stats'])[]) s.stats[k] = int(raw.stats[k], 0);
  s.playerXp = raw.playerXp === undefined ? legacyPlayerXp(s) : int(raw.playerXp, 0, 0, PLAYER_MAX_XP);
  return markUnlocks(s);
}

// ───────── 작은 도움 함수 ─────────

export function fail(code: FailCode, reason: string): Fail {
  return { ok: false, code, reason };
}
export const isFail = (x: unknown): x is Fail => isObj(x) && x.ok === false;

export function newUid(s: MetaState): string {
  return `g${s.nextUid++}`;
}

export function findGear(s: MetaState, uid: string): GearItem | undefined {
  return s.gear.find((g) => g.uid === uid);
}

export function isEquipped(s: MetaState, uid: string): boolean {
  return SLOT_IDS.some((id) => s.equip[id] === uid);
}

export function charState(s: MetaState, id: CharId): CharState {
  return isScientist(id) ? s.sci[id] : s.ldr[id as LeaderId];
}

/** 화면용 인물 uid ('sci:epi' · 'ldr:premier') */
export const charUid = (id: CharId): string => (isScientist(id) ? `sci:${id}` : `ldr:${id}`);
export function parseCharUid(uid: string): CharId | null {
  const [p, id] = uid.split(':');
  if (p === 'sci' && id && isScientist(id)) return id;
  if (p === 'ldr' && id && isLeader(id)) return id;
  if (isScientist(uid) || isLeader(uid)) return uid as CharId;
  return null;
}

export function add(s: MetaState, id: CurrencyId, n: number): void {
  s.wallet[id] = Math.max(0, Math.round((s.wallet[id] ?? 0) + n));
}

export function canPay(s: MetaState, lines: { currency: CurrencyId; amount: number }[]): CurrencyId | null {
  const need: Partial<Record<CurrencyId, number>> = {};
  for (const l of lines) need[l.currency] = (need[l.currency] ?? 0) + l.amount;
  for (const [id, n] of Object.entries(need) as [CurrencyId, number][]) if ((s.wallet[id] ?? 0) < n) return id;
  return null;
}

export function pay(s: MetaState, lines: { currency: CurrencyId; amount: number }[]): void {
  for (const l of lines) add(s, l.currency, -l.amount);
}
