import { CHAPTERS, SKILL_DESC, SKILL_NAME } from '@lr/defense';
import type { LevelDef } from '@lr/defense';
import {
  BOX,
  GEAR_DEF,
  LEADER,
  SCIENTIST,
  SLOT,
  alerts as metaAlerts,
  autoEquip,
  boxOdds,
  boxesView,
  charUid,
  charView,
  claimCollection,
  collectionStatus,
  costLines,
  defenseRewardPreview,
  dismantle,
  equip,
  gearMain,
  inventory,
  isScientist,
  itemView,
  levelUp,
  loadoutView,
  merge,
  mergeAll,
  modText,
  previewDismantle,
  previewLevelUp,
  previewMerge,
  previewStarUp,
  pull,
  setGuardians,
  setLeader,
  setLock,
  spark,
  sparkOptions,
  starUp,
  unequip,
  wallet,
} from '@lr/meta';
import type {
  Alerts,
  BoxId,
  BoxOdds,
  BoxView,
  Cmd,
  CollectionStatus,
  CostLine,
  CurrencyId,
  GradeIndex,
  ItemFamily,
  ItemView,
  LeaderId,
  LevelPreview,
  LoadoutView,
  MergePreview,
  MetaState,
  PullOk,
  PullResult,
  RewardLine,
  ScientistId,
  SlotId,
  SparkOption,
  StarPreview,
  WalletLine,
} from '@lr/meta';
import type { CrateTint } from './components/Crate';
import { applyMeta, getMeta } from './metaStore';
import { touch } from './session';
import type { Tab } from './session';

/**
 * 보급 · 강화 화면이 보는 성장 체계 (화면용 자료와 명령).
 * 규칙과 문장은 @lr/meta 가 정하고, 상태는 metaStore 하나에 있다. 여기서는 둘을 잇기만 한다.
 * 보기(view)는 상태 하나마다 한 번만 셈한다 (상태가 바뀌면 새로 센다).
 */

/** 명령의 결과: 성공이면 그 명령의 결과 값, 실패면 화면에 띄울 한 문장 */
export type Done<T extends object = object> = ({ ok: true } & T) | { ok: false; reason: string };

const run = <T extends object>(cmd: (s: MetaState) => Cmd<T>): Done<T> => applyMeta(cmd);

const memo = new WeakMap<MetaState, Map<string, unknown>>();
/** 지금 상태에서 한 번만 셈한다 */
function cached<T>(key: string, f: (s: MetaState) => T): T {
  const s = getMeta();
  let m = memo.get(s);
  if (!m) {
    m = new Map();
    memo.set(s, m);
  }
  if (m.has(key)) return m.get(key) as T;
  const v = f(s);
  m.set(key, v);
  return v;
}

// ───────── 보급 ─────────

export interface BoxCard extends BoxView {
  tint: CrateTint;
  /** 상자 겉면의 작은 글씨 */
  code: string;
}

const TINT: Record<BoxId, CrateTint> = { gear: 'std', people: 'sci', special: 'elite' };

export interface SparkPick extends SparkOption {
  icon: string;
  kind: string;
  blurb: string;
  /** 고를 때 볼 한 줄: 장비는 이 등급의 주 능력치와 켜지는 효과, 지도자는 고유 능력, 과학자는 수호자 기술 */
  info: string;
  /** 이미 영입한 인물이면 조각으로 받는다 */
  owned: boolean;
}

/** 마일리지로 받을 것이 하는 일 (그 등급 · 레벨 1) */
function pickInfo(s: MetaState, o: SparkOption): string {
  if (o.family === 'gear') {
    const d = GEAR_DEF[o.defId];
    const slot = SLOT[d.slot];
    const v = Math.round(gearMain(o.defId, o.grade, 1) * 1000) / 10;
    const main = `${slot.main} ${slot.minus ? '−' : '+'}${Number.isInteger(v) ? v : v.toFixed(1)}%`;
    return [main, ...d.effects.filter((e) => e.unlock <= o.grade).map((e) => modText(e.mod))].join(' · ');
  }
  const ab = o.family === 'leader' ? charView(s, o.defId as LeaderId).ability : null;
  if (ab) return `${ab.name} · ${ab.desc}`;
  const skill = (SKILL_NAME as Record<string, string | undefined>)[o.defId];
  const desc = (SKILL_DESC as Record<string, string | undefined>)[o.defId];
  return o.family === 'scientist' && skill && desc ? `${skill} · ${desc}` : defLabel(o.family, o.defId).blurb;
}

/** 물건 정의의 이름표 (그림 · 종류 · 한 줄 설명) */
function defLabel(family: ItemFamily, defId: string): { icon: string; kind: string; blurb: string } {
  if (family === 'gear') {
    const d = GEAR_DEF[defId];
    return { icon: d.icon, kind: `장비 · ${SLOT[d.slot].name}`, blurb: d.blurb };
  }
  if (family === 'scientist' && isScientist(defId)) {
    const d = SCIENTIST[defId];
    return { icon: d.icon, kind: `과학자 · ${d.role}`, blurb: d.blurb };
  }
  const d = LEADER[defId as LeaderId];
  return { icon: d.icon, kind: '지도자', blurb: d.blurb };
}

let boxSel: BoxId = 'gear';
/** 보급 화면에서 고른 상자 (위 막대의 재화 순서도 이것을 따른다) */
export const selectedBox = (): BoxId => boxSel;
export function selectBox(id: BoxId): void {
  if (id === boxSel || !BOX[id]) return;
  boxSel = id;
  touch();
}

// ───────── 출전 ─────────

export interface FieldMember {
  id: ScientistId;
  uid: string;
  /** 이름 (서윤) */
  name: string;
  /** 직업 (역학자) */
  role: string;
  icon: string;
  grade: GradeIndex;
  owned: boolean;
}

export interface FieldTeam {
  /** 이 레벨에 실제로 나가는 수호자 (레벨의 자리 수만큼) */
  guardians: FieldMember[];
  /** 고른 과학자가 없어 장의 기본 수호자가 나간다 */
  byDefault: boolean;
  chapter: number;
  /** 레벨의 수호자 자리 수 */
  seats: number;
  leader: ItemView | null;
}

function member(s: MetaState, id: ScientistId): FieldMember {
  const d = SCIENTIST[id];
  return { id, uid: charUid(id), name: d.person, role: d.role, icon: d.icon, grade: d.grade, owned: !!s.sci[id]?.owned };
}

/**
 * 이 레벨에 누가 나가는가. 방어선(createDefense)과 같은 규칙:
 * 강화에서 고른 과학자(영입한 사람만), 없으면 장의 기본 수호자 — 둘 다 레벨의 자리 수까지.
 */
export function fieldTeam(level: Pick<LevelDef, 'chapter' | 'guardians'>): FieldTeam {
  return cached(`field:${level.chapter}:${level.guardians}`, (s) => {
    const chosen = s.guardians.filter((id) => s.sci[id]?.owned);
    const byDefault = chosen.length === 0;
    const list = byDefault ? (CHAPTERS[level.chapter - 1]?.guardians ?? []) : chosen;
    const ids = [...new Set(list.filter(isScientist))].slice(0, level.guardians);
    const lo = loadoutView(s);
    return { guardians: ids.map((id) => member(s, id)), byDefault, chapter: level.chapter, seats: level.guardians, leader: lo.leader };
  });
}

// ───────── 알림 ─────────

export interface MetaAlerts extends Alerts {
  /** 보급 탭: 마일리지로 고를 수 있거나 보급권으로 열 수 있다 */
  supply: boolean;
  /** 강화 탭: 합성 · 별 · 더 좋은 장비 · 모음 보상 */
  armory: boolean;
  /** 보관함 종류마다 */
  gear: boolean;
  scientist: boolean;
  leader: boolean;
}

// ───────── 한꺼번에 합성 ─────────

export interface MergeAllPlan {
  /** 합성 횟수 */
  count: number;
  /** 오른 장비 (합친 뒤의 모습, 높은 등급부터) */
  results: ItemView[];
  refund: CostLine[];
}

// ───────── port ─────────

export interface MetaPort {
  wallet(): WalletLine[];
  /** 위 막대에 보일 재화 (탭마다 쓸모 있는 것부터) */
  purses(tab: Tab): WalletLine[];
  boxes(): BoxCard[];
  odds(boxId: BoxId): BoxOdds;
  /** 보급을 연다. 버튼에 보인 재화(보급권, 모자라면 훈장)로 낸다 */
  pull(boxId: BoxId, n: 1 | 10): Done<PullOk>;
  sparkPicks(boxId: BoxId): SparkPick[];
  /** 마일리지로 하나를 골라 받는다 */
  spark(boxId: BoxId, defId: string): Done<{ result: PullResult }>;
  loadout(): LoadoutView;
  items(family: ItemFamily): ItemView[];
  item(uid: string): ItemView | null;
  /** 레벨 올리기 미리 보기 (올릴 수 없는 물건이면 null) */
  previewUp(uid: string): LevelPreview | null;
  levelUp(uid: string): Done<{ level: number }>;
  previewStar(uid: string): StarPreview | null;
  /** 별 올리기 · 조각으로 영입 */
  starUp(uid: string): Done<{ stars: number; recruited: boolean }>;
  equip(uid: string): Done;
  unequip(uid: string): Done;
  autoEquip(): Done<{ changed: SlotId[] }>;
  mergePlan(uid: string): MergePreview | null;
  merge(uid: string): Done<{ grade: GradeIndex }>;
  mergeAllPlan(): MergeAllPlan | null;
  mergeAll(): Done<{ merged: { uid: string; defId: string; grade: GradeIndex }[] }>;
  setLock(uid: string, locked: boolean): Done;
  dismantlePlan(uid: string): { refund: CostLine[]; block: string | null };
  dismantle(uid: string): Done<{ refund: { currency: CurrencyId; amount: number }[] }>;
  setGuardians(ids: ScientistId[]): Done;
  setLeader(id: LeaderId | null): Done;
  /** 모음: 본 장비 종류 · 영입한 인물 수와 그 보상 */
  collection(): CollectionStatus;
  /** 닿은 모음 보상을 모두 받는다 */
  claimCollection(): Done<{ rewards: RewardLine[] }>;
  alerts(): MetaAlerts;
  /** 살아남기 레벨에서 아직 받지 않은 다음 별 보상 (다 받았으면 null) */
  levelReward(level: LevelDef, hard: boolean): RewardLine[] | null;
}

const PURSES: Record<Tab, CurrencyId[]> = {
  destroy: ['notes', 'ticket', 'special'],
  survive: ['medals', 'funds', 'plans'],
  supply: ['ticket', 'medals', 'special'],
  shop: ['ticket', 'special'],
  armory: ['funds', 'plans', 'notes'],
};

const port: MetaPort = {
  wallet: () => cached('wallet', wallet),
  purses(tab) {
    const order = tab === 'supply' && BOX[boxSel].cost1.currency === 'special' ? (['special', 'medals', 'ticket'] as CurrencyId[]) : PURSES[tab];
    const all = this.wallet();
    return order.flatMap((id) => all.filter((w) => w.id === id));
  },
  boxes: () =>
    cached('boxes', (s) =>
      boxesView(s).map((b, i) => ({
        ...b,
        // 보급권도 훈장도 모자라면 원래 값(보급권)을 보인다. 훈장 값만 보이면 무엇으로 여는 보급인지 알 수 없다
        pay1: b.can1 ? b.pay1 : b.cost1,
        pay10: b.can10 ? b.pay10 : b.cost10,
        tint: TINT[b.id],
        code: `NO.${String(i + 1).padStart(2, '0')} · ${b.name}`,
      })),
    ),
  odds: (boxId) => boxOdds(boxId),
  pull(boxId, n) {
    const b = this.boxes().find((x) => x.id === boxId);
    if (!b) return { ok: false, reason: '없는 보급입니다.' };
    const payWith = (n === 1 ? b.pay1 : b.pay10).currency === 'medals' ? 'medals' : 'ticket';
    return run((s) => pull(s, boxId, n, payWith));
  },
  sparkPicks: (boxId) =>
    cached(`spark:${boxId}`, (s) =>
      sparkOptions(boxId).map((o) => ({
        ...o,
        ...defLabel(o.family, o.defId),
        info: pickInfo(s, o),
        owned: o.family === 'scientist' ? !!s.sci[o.defId as ScientistId]?.owned : o.family === 'leader' ? !!s.ldr[o.defId as LeaderId]?.owned : false,
      })),
    ),
  spark: (boxId, defId) => run((s) => spark(s, boxId, defId)),
  loadout: () => cached('loadout', loadoutView),
  items: (family) => cached(`items:${family}`, (s) => inventory(s, family)),
  item: (uid) => cached(`item:${uid}`, (s) => itemView(s, uid)),
  previewUp: (uid) =>
    cached(`up:${uid}`, (s) => {
      const p = previewLevelUp(s, uid, 1);
      return 'ok' in p ? null : p;
    }),
  levelUp: (uid) => run((s) => levelUp(s, uid, 1)),
  previewStar: (uid) =>
    cached(`star:${uid}`, (s) => {
      const p = previewStarUp(s, uid);
      return 'ok' in p ? null : p;
    }),
  starUp: (uid) => run((s) => starUp(s, uid)),
  equip: (uid) => run((s) => equip(s, uid)),
  unequip: (uid) => run((s) => unequip(s, uid)),
  autoEquip: () => run(autoEquip),
  mergePlan: (uid) =>
    cached(`merge:${uid}`, (s) => {
      const p = previewMerge(s, uid);
      return 'ok' in p ? null : p;
    }),
  merge: (uid) => run((s) => merge(s, uid)),
  mergeAllPlan: () =>
    cached('mergeAll', (s) => {
      const r = mergeAll(s);
      if (!r.ok) return null;
      const uids = [...new Set(r.merged.map((m) => m.uid))];
      const results = uids
        .map((u) => itemView(r.state, u))
        .filter((v): v is ItemView => !!v)
        .sort((a, b) => b.grade - a.grade || b.level - a.level);
      return { count: r.merged.length, results, refund: costLines(s, r.refund) };
    }),
  mergeAll: () => run(mergeAll),
  setLock: (uid, locked) => run((s) => setLock(s, uid, locked)),
  dismantlePlan: (uid) =>
    cached(`dis:${uid}`, (s) => {
      const p = previewDismantle(s, [uid]);
      return { refund: p.refund, block: p.block };
    }),
  dismantle: (uid) => run((s) => dismantle(s, [uid])),
  setGuardians: (ids) => run((s) => setGuardians(s, ids)),
  setLeader: (id) => run((s) => setLeader(s, id)),
  collection: () => cached('collection', collectionStatus),
  claimCollection: () => run(claimCollection),
  alerts() {
    return cached('alerts', (s) => {
      const a = metaAlerts(s);
      const boxes = this.boxes();
      const sci = this.items('scientist').some((v) => v.canStar);
      const ldr = this.items('leader').some((v) => v.canStar);
      const gear = a.merge > 0 || this.loadout().slots.some((sl) => sl.better);
      return {
        ...a,
        supply: a.spark.length > 0 || boxes.some((b) => b.can1 && b.pay1.currency !== 'medals'),
        armory: gear || sci || ldr || a.collection > 0,
        gear,
        scientist: sci,
        leader: ldr,
      };
    });
  },
  levelReward: (level, hard) =>
    cached(`reward:${level.id}:${hard ? 'h' : 'n'}`, (s) => {
      const p = defenseRewardPreview(s, {
        levelId: level.id,
        chapter: level.chapter,
        index: level.index,
        hard,
        chapterLevels: CHAPTERS[level.chapter - 1]?.levels.length,
      });
      const next = p.stars.find((x) => !x.claimed && x.rewards.length > 0);
      return next ? next.rewards : null;
    }),
};

export function metaPort(): MetaPort {
  return port;
}
