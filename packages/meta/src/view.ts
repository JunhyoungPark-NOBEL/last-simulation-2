import { LEADER_EFFECTS, type DefenseBonus } from '@lr/defense';
import { POWER_W, applyMod, bonusLines, computeBonus, econScore, emptyAcc, g3Score, leaderPassive, powerScore, type BonusLine } from './bonus';
import {
  BOX,
  BOX_IDS,
  CURRENCY,
  GEAR_DEF,
  gearKind,
  GEAR_MAX_LEVEL,
  LEADER,
  LEADER_IDS,
  MAX_GRADE,
  MAX_STARS,
  SCIENTIST,
  SCIENTIST_IDS,
  SLOT,
  SLOTS,
  SLOT_IDS,
  WALLET_IDS,
  charGrade,
  isScientist,
} from './data';
import { pityStatus } from './gacha';
import { premiumOf } from './shopState';
import { label } from './grant';
import { mergeCandidates, planDismantle, planLevel, planMerge, sameDefRule, affordableLevels } from './inventory';
import { collectionStatus } from './rewards';
import { activeGearMod, charMaxLevel, gearInvested, gearMain, gearUnlockMod, guardianBase, leaderBase, nextStarCost } from './rules';
import { canPay, charState, charUid, fail, findGear, isEquipped, parseCharUid } from './state';
import { REASON, euRo, gradeName, modIsMinus, modLabel, modText, pctNum } from './text';
import type {
  BoxId,
  CharId,
  CharState,
  Cost,
  CostLine,
  CurrencyIcon,
  CurrencyId,
  EffectView,
  Fail,
  GearItem,
  GradeIndex,
  IconKey,
  ItemFamily,
  ItemView,
  LeaderId,
  MainStat,
  MetaState,
  ScientistId,
  SlotId,
} from './types';

/**
 * 화면용 자료. 화면은 이것만 그리면 된다 (규칙을 다시 셈하지 않는다).
 * 모든 함수는 상태를 바꾸지 않는다.
 */

// ───────── 작은 도움 ─────────

const r1 = (x: number): number => Math.round(x * 10) / 10;
/** '+14.2%' · '−5%' · '0%' */
const pctText = (v: number, minus = false): string => (Math.abs(v) < 0.05 ? '0%' : `${minus ? '−' : '+'}${pctNum(Math.abs(v))}%`);

export function costLines(s: MetaState, cost: Cost[]): CostLine[] {
  return cost.map((c) => ({ currency: c.currency, name: CURRENCY[c.currency].name, icon: CURRENCY[c.currency].icon, need: c.amount, have: s.wallet[c.currency] ?? 0 }));
}

// ───────── 지갑 ─────────

export interface WalletLine {
  id: CurrencyId;
  name: string;
  short: string;
  desc: string;
  icon: CurrencyIcon;
  amount: number;
}

/** 지갑 (연구비 · 설계도 · 연구 노트 · 보급권 · 특별 보급권) */
export function wallet(s: MetaState): WalletLine[] {
  return WALLET_IDS.map((id) => {
    const c = CURRENCY[id];
    return { id, name: c.name, short: c.short, desc: c.desc, icon: c.icon, amount: s.wallet[id] ?? 0 };
  });
}

// ───────── 물건 하나 ─────────

function gearMainStat(def: string, grade: GradeIndex, level: number): MainStat {
  const slot = SLOT[GEAR_DEF[def].slot];
  const v = r1(gearMain(def, grade, level) * 100);
  return { label: slot.main, value: slot.minus ? -v : v, unit: '%', text: pctText(v, slot.minus) };
}

export function gearEffects(def: string, grade: GradeIndex): EffectView[] {
  const active: EffectView[] = [];
  const pending: EffectView[] = [];
  for (const effect of GEAR_DEF[def].effects) {
    const mod = activeGearMod(effect, grade);
    if (mod) active.push({
      text: modText(mod), unlockGrade: grade >= effect.unlock ? effect.unlock : null,
      unlockStars: null, unlockLabel: '', scope: 'equipped', active: true,
    });
    if (grade < effect.unlock) pending.push({
      text: modText(gearUnlockMod(effect)), unlockGrade: effect.unlock,
      unlockStars: null, unlockLabel: `${gradeName(effect.unlock)} 등급부터`, scope: 'equipped', active: false,
    });
  }
  return [...active, ...pending];
}

/** 과학자 자신의 위력 · 재사용 대기시간 · 소진 회복 시간 (더하는 양, 비율) */
function sciSelf(id: ScientistId, c: CharState): { p: number; cd: number; rc: number } {
  const b = guardianBase(id, c);
  let p = b.power;
  let cd = b.cooldown;
  let rc = b.recover;
  if (c.owned)
    for (const e of SCIENTIST[id].effects) {
      if (c.stars < e.stars) continue;
      if (e.mod.k === 'selfPower') p += e.mod.v;
      else if (e.mod.k === 'selfCooldown') cd += e.mod.v;
      else if (e.mod.k === 'selfRecover') rc += e.mod.v;
    }
  return { p, cd, rc };
}

function sciMain(id: ScientistId, c: CharState): MainStat {
  const v = r1(sciSelf(id, c).p * 100);
  return { label: '위력', value: v, unit: '%', text: pctText(v) };
}

function sciEffects(id: ScientistId, c: CharState): EffectView[] {
  return SCIENTIST[id].effects.map((e) => ({
    text: modText(e.mod),
    unlockGrade: null,
    unlockStars: e.stars,
    unlockLabel: `★${e.stars}부터`,
    scope: e.scope,
    active: c.owned && c.stars >= e.stars,
  }));
}

function leaderMain(id: LeaderId, c: CharState): MainStat {
  const v = r1(leaderBase(id, c) * 100);
  return { label: '고유 능력 효과', value: v, unit: '%', text: pctText(v) };
}

function leaderEffects(id: LeaderId, c: CharState): EffectView[] {
  const d = LEADER[id];
  return [
    { text: modText(leaderPassive(id, Math.max(1, c.stars))), unlockGrade: null, unlockStars: null, unlockLabel: '', scope: 'leader', active: c.owned },
    { text: modText(d.extra), unlockGrade: null, unlockStars: 3, unlockLabel: '★3부터', scope: 'leader', active: c.owned && c.stars >= 3 },
  ];
}

/** 장비를 그 칸에 꼈을 때와 비웠을 때의 전력 차이 */
function gearPower(s: MetaState, item: GearItem): number {
  const slot = GEAR_DEF[item.def].slot;
  return powerScore({ ...s, equip: { ...s.equip, [slot]: item.uid } }) - powerScore({ ...s, equip: { ...s.equip, [slot]: null } });
}

/** 과학자가 출전했을 때 자기 몫의 전력 (다른 사람이 주는 수호자 강화는 빼고) */
function sciPower(id: ScientistId, c: CharState): number {
  if (!c.owned) return 0;
  const self = sciSelf(id, c);
  const a = emptyAcc();
  for (const e of SCIENTIST[id].effects) if (e.scope === 'owned' && c.stars >= e.stars) applyMod(a, e.mod);
  return Math.round(g3Score(self.p, self.cd, self.rc) + econScore(a) + POWER_W.star * (c.stars - 1) + POWER_W.level * (c.level - 1));
}

/** 지도자로 세웠을 때와 비웠을 때의 전력 차이 */
function leaderPower(s: MetaState, id: LeaderId): number {
  if (!s.ldr[id].owned) return 0;
  return powerScore({ ...s, leader: id }) - powerScore({ ...s, leader: null });
}

const canLevel = (s: MetaState, uid: string): boolean => {
  const p = planLevel(s, uid, 1);
  return !('ok' in p) && !p.maxed && !p.block;
};

export function gearView(s: MetaState, item: GearItem): ItemView {
  const d = GEAR_DEF[item.def];
  const mp = planMerge(s, item.uid);
  return {
    uid: item.uid,
    defId: item.def,
    family: 'gear',
    slot: d.slot,
    kind: gearKind(d.slot),
    name: d.name,
    title: null,
    icon: d.icon,
    grade: item.grade,
    gradeName: gradeName(item.grade),
    level: item.level,
    maxLevel: GEAR_MAX_LEVEL[item.grade],
    stars: null,
    maxStars: null,
    shards: null,
    owned: true,
    main: gearMainStat(item.def, item.grade, item.level),
    effects: gearEffects(item.def, item.grade),
    ability: null,
    equipped: isEquipped(s, item.uid),
    locked: !!item.locked,
    canUp: canLevel(s, item.uid),
    canMerge: !('ok' in mp) && !mp.block,
    canStar: false,
    power: gearPower(s, item),
    blurb: d.blurb,
  };
}

export function charView(s: MetaState, id: CharId): ItemView {
  const c = charState(s, id);
  const sci = isScientist(id);
  const uid = charUid(id);
  const family: ItemFamily = sci ? 'scientist' : 'leader';
  const lb = label(family, id);
  const g = charGrade(id);
  const need = c.owned && c.stars >= MAX_STARS ? 0 : nextStarCost(id, c);
  const ldr = sci ? null : LEADER[id as LeaderId];
  // 고유 능력의 이름·설명은 방어선이 정한 것을 먼저 쓴다
  const fx = ldr ? LEADER_EFFECTS.find((x) => x.id === ldr.ability) : undefined;
  return {
    uid,
    defId: id,
    family,
    slot: null,
    kind: lb.kind,
    name: lb.name,
    title: sci ? SCIENTIST[id].role : null,
    icon: lb.icon,
    grade: g,
    gradeName: gradeName(g),
    level: c.level,
    maxLevel: charMaxLevel(id, c.owned ? c.stars : 1),
    stars: c.stars,
    maxStars: MAX_STARS,
    shards: need ? { have: c.shards, need } : null,
    owned: c.owned,
    main: sci ? sciMain(id, c) : leaderMain(id as LeaderId, c),
    effects: sci ? sciEffects(id, c) : leaderEffects(id as LeaderId, c),
    ability: ldr ? { id: ldr.ability, name: fx?.name ?? ldr.abilityName, desc: fx?.desc ?? ldr.abilityDesc } : null,
    equipped: sci ? s.guardians.includes(id) : s.leader === id,
    locked: false,
    canUp: c.owned && canLevel(s, uid),
    canMerge: false,
    canStar: need > 0 && c.shards >= need,
    power: sci ? sciPower(id, c) : leaderPower(s, id as LeaderId),
    blurb: sci ? SCIENTIST[id].blurb : (ldr as NonNullable<typeof ldr>).blurb,
  };
}

/** uid 하나의 모습 (장비 'g12' · 과학자 'sci:epi' · 지도자 'ldr:premier'). 없으면 null */
export function itemView(s: MetaState, uid: string): ItemView | null {
  const item = findGear(s, uid);
  if (item) return gearView(s, item);
  const id = parseCharUid(uid);
  return id ? charView(s, id) : null;
}

const uidNum = (u: string): number => Number(u.slice(1)) || 0;

/**
 * 보관함 목록. 장비: 장착한 것 → 등급 → 레벨 순.
 * 과학자·지도자: 아직 영입하지 않은 인물도 (조각 진행과 함께) 뒤에 보인다.
 */
export function inventory(s: MetaState, family: ItemFamily): ItemView[] {
  if (family === 'gear') {
    const order = (g: GearItem): number => SLOT_IDS.indexOf(GEAR_DEF[g.def].slot);
    return [...s.gear]
      .sort(
        (a, b) =>
          Number(isEquipped(s, b.uid)) - Number(isEquipped(s, a.uid)) ||
          b.grade - a.grade ||
          b.level - a.level ||
          order(a) - order(b) ||
          uidNum(a.uid) - uidNum(b.uid),
      )
      .map((g) => gearView(s, g));
  }
  const ids: CharId[] = family === 'scientist' ? SCIENTIST_IDS : LEADER_IDS;
  return ids
    .map((id) => charView(s, id))
    .sort(
      (a, b) =>
        Number(b.owned) - Number(a.owned) ||
        Number(b.equipped) - Number(a.equipped) ||
        b.grade - a.grade ||
        (b.stars ?? 0) - (a.stars ?? 0) ||
        b.level - a.level ||
        (b.shards?.have ?? 0) - (a.shards?.have ?? 0),
    );
}

// ───────── 장착 화면 ─────────

export interface SlotView {
  id: SlotId;
  name: string;
  icon: IconKey;
  /** 주 능력치 이름 ('감시소 효과') */
  label: string;
  role: string;
  item: ItemView | null;
  /** 이 칸에 낄 수 있는 장비 수 */
  count: number;
  /** 지금 낀 것보다 전력이 높은 장비가 있다 */
  better: boolean;
}

export interface LoadoutView {
  power: number;
  slots: SlotView[];
  /** 출전 과학자 두 자리 (빈자리는 null) */
  guardians: (ItemView | null)[];
  leader: ItemView | null;
  /** 지금 방어선에 들어가는 강화 (강화 없음과 다른 값만) */
  lines: BonusLine[];
  bonus: DefenseBonus;
}

export function loadoutView(s: MetaState): LoadoutView {
  const base = powerScore(s);
  const slots: SlotView[] = SLOTS.map((d) => {
    const uid = s.equip[d.id];
    const item = uid ? findGear(s, uid) : undefined;
    const cands = s.gear.filter((g) => GEAR_DEF[g.def].slot === d.id);
    const better = cands.some((g) => g.uid !== uid && powerScore({ ...s, equip: { ...s.equip, [d.id]: g.uid } }) > base);
    return { id: d.id, name: d.name, icon: d.icon, label: d.main, role: d.role, item: item ? gearView(s, item) : null, count: cands.length, better };
  });
  const gs = s.guardians.filter((id) => s.sci[id]?.owned).slice(0, 2);
  return {
    power: base,
    slots,
    guardians: [0, 1].map((i) => (gs[i] ? charView(s, gs[i]) : null)),
    leader: s.leader && s.ldr[s.leader].owned ? charView(s, s.leader) : null,
    lines: bonusLines(s),
    bonus: computeBonus(s),
  };
}

// ───────── 보급 화면 ─────────

export interface BoxView {
  id: BoxId;
  name: string;
  blurb: string;
  /** 보급권으로 낼 때 */
  cost1: CostLine;
  cost10: CostLine;
  /** 기금으로 열 때의 잔액과 가격 */
  alt1: CostLine<'premium'>;
  alt10: CostLine<'premium'>;
  pay1: CostLine<'premium'>;
  pay10: CostLine<'premium'>;
  can1: boolean;
  can10: boolean;
  guarantee10: { grade: GradeIndex; gradeName: string; text: string };
  /** 천장 계수기: '영웅 이상 확정까지 7회' */
  pity: { grade: GradeIndex; gradeName: string; every: number; count: number; left: number; text: string }[];
  spark: { have: number; need: number; per: number; grade: GradeIndex; gradeName: string; ready: boolean; text: string };
  pulls: number;
}

export function boxView(s: MetaState, id: BoxId): BoxView {
  const b = BOX[id];
  const one = (c: Cost): CostLine => costLines(s, [c])[0];
  const have = premiumOf(s).total;
  const premiumPrice = (need: number): CostLine<'premium'> => ({ currency: 'premium', name: CURRENCY.premium.name, icon: CURRENCY.premium.icon, need, have });
  const p1 = premiumPrice(b.alt1.amount);
  const p10 = premiumPrice(b.alt10.amount);
  const st = pityStatus(s, id);
  const sg = gradeName(b.spark.grade);
  return {
    id,
    name: b.name,
    blurb: b.blurb,
    cost1: one(b.cost1),
    cost10: one(b.cost10),
    alt1: p1,
    alt10: p10,
    pay1: p1,
    pay10: p10,
    can1: have >= p1.need,
    can10: have >= p10.need,
    guarantee10: { grade: b.guarantee10Grade, gradeName: gradeName(b.guarantee10Grade), text: `10회 보급에 ${gradeName(b.guarantee10Grade)} 이상 1개 확정` },
    pity: st.pity.map((p) => ({
      ...p,
      text: p.left <= 1 ? `다음 보급에 ${p.gradeName} 이상 확정` : `${p.gradeName} 이상 확정까지 ${p.left}회`,
    })),
    spark: {
      have: st.mileage.have,
      need: st.mileage.cost,
      per: st.mileage.per,
      grade: b.spark.grade,
      gradeName: sg,
      ready: st.mileage.ready,
      text: st.mileage.ready ? `마일리지로 ${sg} 하나를 고를 수 있습니다.` : `마일리지 ${st.mileage.have}/${st.mileage.cost}`,
    },
    pulls: st.pulls,
  };
}

export function boxesView(s: MetaState): BoxView[] {
  return BOX_IDS.map((id) => boxView(s, id));
}

// ───────── 강화 미리 보기 ─────────

export interface StatChange {
  label: string;
  from: number;
  to: number;
  fromText: string;
  toText: string;
}

const change = (label: string, from: MainStat | number, to: MainStat | number, minus = false): StatChange => {
  const f = typeof from === 'number' ? from : from.value;
  const t = typeof to === 'number' ? to : to.value;
  return {
    label,
    from: f,
    to: t,
    fromText: typeof from === 'number' ? pctText(Math.abs(f), minus) : from.text,
    toText: typeof to === 'number' ? pctText(Math.abs(t), minus) : to.text,
  };
};

/** 레벨·별을 바꾼 가짜 상태 (미리 보기용, 원래 상태는 그대로) */
function withChar(s: MetaState, id: CharId, c: CharState): MetaState {
  return isScientist(id) ? { ...s, sci: { ...s.sci, [id]: c } } : { ...s, ldr: { ...s.ldr, [id]: c } };
}
function withGear(s: MetaState, uid: string, patch: Partial<GearItem>, drop: string[] = []): MetaState {
  const gone = new Set(drop);
  return { ...s, gear: s.gear.filter((g) => !gone.has(g.uid)).map((g) => (g.uid === uid ? { ...g, ...patch } : g)) };
}

/** 물건 하나가 바뀔 때의 능력치 줄 */
function statLines(before: ItemView, after: ItemView, sb?: { p: number; cd: number; rc: number }, sa?: { p: number; cd: number; rc: number }): StatChange[] {
  const out: StatChange[] = [change(before.main.label, before.main, after.main)];
  if (sb && sa) {
    out.push(change(modLabel({ k: 'selfCooldown', v: 0 }), r1(sb.cd * 100), r1(sa.cd * 100), true));
    out.push(change(modLabel({ k: 'selfRecover', v: 0 }), r1(sb.rc * 100), r1(sa.rc * 100), true));
  }
  return out;
}

export interface LevelPreview {
  uid: string;
  kind: 'gear' | 'char';
  maxed: boolean;
  /** 실제로 오를 레벨 수 */
  steps: number;
  level: { from: number; to: number };
  maxLevel: number;
  stats: StatChange[];
  /** 전체 전력 (장착하지 않은 장비는 전체 전력에 들어가지 않는다) */
  power: { from: number; to: number };
  /** 이 물건의 전력 */
  itemPower: { from: number; to: number };
  cost: CostLine[];
  /** 올릴 수 없는 까닭 (없으면 null) */
  block: string | null;
  /** 지금 재화로 오를 수 있는 레벨 수 */
  affordable: number;
}

/** 레벨 올리기 미리 보기 (times 레벨, 최고 레벨에서 멈춘다) */
export function previewLevelUp(s: MetaState, uid: string, times = 1): LevelPreview | Fail {
  const p = planLevel(s, uid, times);
  if ('ok' in p) return p;
  const to = p.level + p.steps;
  let after: MetaState;
  let sb: { p: number; cd: number; rc: number } | undefined;
  let sa: { p: number; cd: number; rc: number } | undefined;
  const id = findGear(s, uid) ? null : parseCharUid(uid);
  if (!id) after = withGear(s, uid, { level: to });
  else {
    const c = charState(s, id);
    const c2 = { ...c, level: to };
    after = withChar(s, id, c2);
    if (isScientist(id)) {
      sb = sciSelf(id, c);
      sa = sciSelf(id, c2);
    }
  }
  const before = itemView(s, uid)!;
  const aft = itemView(after, uid)!;
  return {
    uid,
    kind: p.kind,
    maxed: p.maxed,
    steps: p.steps,
    level: { from: p.level, to },
    maxLevel: p.maxLevel,
    stats: statLines(before, aft, sb, sa),
    power: { from: powerScore(s), to: powerScore(after) },
    itemPower: { from: before.power, to: aft.power },
    cost: costLines(s, p.cost),
    block: p.block,
    affordable: affordableLevels(s, uid),
  };
}

export interface MergePreview {
  target: ItemView;
  /** 재료 두 자리 (모자라면 null) */
  fodder: (ItemView | null)[];
  rule: 'same' | 'slot';
  /** '같은 장비 셋을 합쳐 영웅 하나로 만듭니다.' */
  ruleText: string;
  result: {
    grade: GradeIndex;
    gradeName: string;
    maxLevel: { from: number; to: number };
    main: StatChange;
    /** 새 등급에서 켜지는 효과 */
    unlock: EffectView | null;
  };
  power: { from: number; to: number };
  itemPower: { from: number; to: number };
  /** 재료에 들인 연구비·설계도를 돌려받는다 */
  refund: CostLine[];
  block: string | null;
}

/** 합성 미리 보기. fodderUids 를 주지 않으면 알맞은 재료를 고른다 */
export function previewMerge(s: MetaState, uid: string, fodderUids?: string[]): MergePreview | Fail {
  const plan = planMerge(s, uid, fodderUids);
  if ('ok' in plan) return plan;
  const main = plan.main;
  const def = GEAR_DEF[main.def];
  const top = main.grade >= MAX_GRADE;
  const next = (top ? main.grade : main.grade + 1) as GradeIndex;
  const after = withGear(s, uid, { grade: next }, plan.fodder.map((g) => g.uid));
  const target = gearView(s, main);
  const aft = gearView(after, findGear(after, uid)!);
  const same = sameDefRule(main.grade);
  const unlockDef = top ? undefined : def.effects.find((e) => e.unlock === next);
  let funds = 0;
  let plans = 0;
  for (const g of plan.fodder) {
    const inv = gearInvested(g.level);
    funds += inv.funds;
    plans += inv.plans;
  }
  const refund: Cost[] = [];
  if (funds) refund.push({ currency: 'funds', amount: funds });
  if (plans) refund.push({ currency: 'plans', amount: plans });
  return {
    target,
    fodder: [0, 1].map((i) => (plan.fodder[i] ? gearView(s, plan.fodder[i]) : null)),
    rule: same ? 'same' : 'slot',
    ruleText: top
      ? REASON.maxGrade
      : same
        ? `같은 장비 셋을 합쳐 ${gradeName(next)} 하나로 만듭니다.`
        : `같은 칸의 ${gradeName(main.grade)} 장비 둘을 재료로 써서 ${euRo(gradeName(next))} 올립니다.`,
    result: {
      grade: next,
      gradeName: gradeName(next),
      maxLevel: { from: GEAR_MAX_LEVEL[main.grade], to: GEAR_MAX_LEVEL[next] },
      main: change(target.main.label, target.main, aft.main),
      unlock: unlockDef
        ? { text: modText(gearUnlockMod(unlockDef)), unlockGrade: unlockDef.unlock, unlockStars: null, unlockLabel: `${gradeName(unlockDef.unlock)} 등급부터`, scope: 'equipped', active: true }
        : null,
    },
    power: { from: powerScore(s), to: powerScore(after) },
    itemPower: { from: target.power, to: aft.power },
    refund: costLines(s, refund),
    block: plan.block,
  };
}

export interface StarPreview {
  uid: string;
  id: CharId;
  /** 아직 없는 인물이면 조각으로 영입한다 */
  recruit: boolean;
  stars: { from: number; to: number };
  maxLevel: { from: number; to: number };
  shards: { have: number; need: number };
  stats: StatChange[];
  /** 이 별에서 켜지는 효과 */
  unlock: EffectView | null;
  power: { from: number; to: number };
  itemPower: { from: number; to: number };
  block: string | null;
}

/** 별 올리기(영입) 미리 보기 */
export function previewStarUp(s: MetaState, uid: string): StarPreview | Fail {
  const id = parseCharUid(uid);
  if (!id) return fail('NOT_FOUND', REASON.noChar);
  const c = charState(s, id);
  const top = c.owned && c.stars >= MAX_STARS;
  const need = top ? 0 : nextStarCost(id, c);
  const c2: CharState = top ? c : c.owned ? { ...c, stars: c.stars + 1, shards: c.shards - need } : { owned: true, stars: 1, level: 1, shards: c.shards - need };
  const after = withChar(s, id, c2);
  const before = charView(s, id);
  const aft = charView(after, id);
  const stats: StatChange[] = [change(before.main.label, before.main, aft.main)];
  let unlock: EffectView | null = null;
  if (isScientist(id)) {
    const e = top ? undefined : SCIENTIST[id].effects.find((x) => x.stars === c2.stars);
    if (e) unlock = { text: modText(e.mod), unlockGrade: null, unlockStars: e.stars, unlockLabel: `★${e.stars}부터`, scope: e.scope, active: true };
  } else {
    const d = LEADER[id as LeaderId];
    const pv = (st: number): number => r1(d.passive.byStars[Math.max(1, st) - 1] * 100);
    if (c.owned) stats.push(change(modLabel(d.passive.mod), pv(c.stars), pv(c2.stars), modIsMinus(d.passive.mod)));
    if (!top && c2.stars === 3)
      unlock = { text: modText(d.extra), unlockGrade: null, unlockStars: 3, unlockLabel: '★3부터', scope: 'leader', active: true };
  }
  const pend = c.shards < need;
  return {
    uid: charUid(id),
    id,
    recruit: !c.owned,
    stars: { from: c.stars, to: c2.stars },
    maxLevel: { from: c.owned ? charMaxLevel(id, c.stars) : 0, to: charMaxLevel(id, c2.stars) },
    shards: { have: c.shards, need },
    stats,
    unlock,
    power: { from: powerScore(s), to: pend ? powerScore(s) : powerScore(after) },
    itemPower: { from: before.power, to: aft.power },
    block: top ? REASON.maxStars : pend ? `${before.name} 조각이 ${need - c.shards}개 모자랍니다.` : null,
  };
}

/** 분해 미리 보기: 돌려받을 것 */
export function previewDismantle(s: MetaState, uids: string[]): { items: ItemView[]; refund: CostLine[]; block: string | null } {
  const p = planDismantle(s, uids);
  if ('ok' in p) return { items: [], refund: [], block: p.reason };
  return { items: p.items.map((g) => gearView(s, g)), refund: costLines(s, p.refund), block: null };
}

// ───────── 알림 점 ─────────

export interface Alerts {
  /** 할 수 있는 합성 묶음 수 */
  merge: number;
  /** 별을 올리거나 영입할 수 있는 인물 수 */
  star: number;
  /** 마일리지로 고를 수 있는 보급 */
  spark: BoxId[];
  /** 받을 수 있는 모음 보상 */
  collection: number;
  /** 지금 열 수 있는 보급 (보급권 또는 기금) */
  open: BoxId[];
}

export function alerts(s: MetaState): Alerts {
  const chars: CharId[] = [...SCIENTIST_IDS, ...LEADER_IDS];
  return {
    merge: mergeCandidates(s).length,
    star: chars.filter((id) => {
      const c = charState(s, id);
      const need = c.owned && c.stars >= MAX_STARS ? 0 : nextStarCost(id, c);
      return need > 0 && c.shards >= need;
    }).length,
    spark: BOX_IDS.filter((id) => s.boxes[id].mileage >= BOX[id].spark.cost),
    collection: collectionStatus(s).claimable,
    open: BOX_IDS.filter((id) => !canPay(s, [BOX[id].cost1]) || premiumOf(s).total >= BOX[id].alt1.amount),
  };
}
