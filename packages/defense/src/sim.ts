import { nextFloat, seedState } from '@lr/sim-core';
import { NO_BONUS } from './bonus';
import { DEFAULT_FACILITY_MODELS, MOBILE_SUPPORT_SHARE, RADAR_RANGE_PER_CARD, TRACKED_DAMAGE_BONUS, facilityModel, modelLevel } from './facilityModels';
import type { ModelRole } from './facilityModels';
import type { DefenseBonus } from './bonus';
import { cardOffers, cardSlots, resolveLoadout } from './cards';
import { combatPaused, drawCombatOffer, newCombat } from './combat';
import {
  CARDS,
  CARD_FX,
  ENEMIES,
  ENEMY_MASK,
  ESCORT,
  FACILITIES,
  GUARDIAN_DEFS,
  GUARDIAN_FX,
  MOD_FX,
  NORMS,
  NORM_FX,
  NORM_IDS,
  OFFER,
  TICK,
  TRAIT_BIT,
  TUNE,
} from './data';
import { LEADER } from './leaders';
import { checkpointDistance, checkpointForSite, checkpointKey, facilityKey, regionCheckpoints } from './checkpoint';
import { CHAPTERS, LEVEL } from './levels';
import { MAP_REGIONS, angleDeg, cosDeg, dot, levelGeo, slerpInto } from './map';
import type { LevelGeo, Vec } from './map';
import type {
  DefConfig,
  DefEventBody,
  DefWorld,
  Enemy,
  EnemyId,
  FacLevel,
  Facility,
  FacilityId,
  GuardianId,
  GuardianState,
  LeaderEffectId,
  LevelDef,
  NormId,
  TraitId,
} from './types';

/**
 * 「방어선」 시뮬레이션: 판 만들기와 고정 틱 (0.1초).
 *
 * 한 틱의 순서: ① 시간 효과 → ② 물결(카운트다운·생성) → ③ 시설 표·오라·탐지·둔화 계산
 *  → ④ 예산 → ⑤ 수호자 → ⑥ 위협 이동(검문·누출·재생·오작동·흡수) → ⑦ 대응 시설 공격
 *  → ⑧ 물결 보너스·회복 → ⑨ 승패 → ⑩ 전투 레벨 선택.
 * 전투 강화나 지도자 규범을 고르는 동안에는 시간이 흐르지 않는다.
 */

const EV_CAP = 256;

// ───────── 작은 도우미 ─────────

export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
const round1 = (x: number): number => Math.round(x * 10) / 10;

export function geoOf(w: DefWorld): LevelGeo {
  return levelGeo(w.cfg.level);
}

export function levelOf(w: DefWorld): LevelDef {
  return LEVEL[w.cfg.level];
}

export function hasNorm(w: DefWorld, id: NormId): boolean {
  return w.norms.picked.includes(id);
}

/** 위협의 지금 성질 (정의 + 덧붙은 것) */
export function traitsOf(e: Enemy): number {
  return ENEMY_MASK[e.kind] | e.extra;
}

export function hasTrait(e: Enemy, t: TraitId): boolean {
  return (traitsOf(e) & TRAIT_BIT[t]) !== 0;
}

export function emit(w: DefWorld, body: DefEventBody): void {
  w.evSeq++;
  w.events.push({ ...body, seq: w.evSeq, t: w.time } as DefWorld['events'][number]);
  if (w.events.length > EV_CAP + 64) w.events.splice(0, w.events.length - EV_CAP);
}

/** 예산 수입 (강화의 수입 배율이 모든 수입에 걸린다) */
export function gainBudget(w: DefWorld, amount: number, src: keyof DefWorld['stats']['earned']): number {
  const v = amount * w.cfg.bonus.income;
  w.budget += v;
  w.stats.earned[src] += v;
  return v;
}

/**
 * 신뢰를 되찾는다 (강화의 trust 배율, 상한은 시작 신뢰).
 * 0 에 닿은 신뢰는 되찾지 못한다: 마지막 누출로 비운 웨이브의 보상(복구 센터·시민 숙의)이 같은 틱에 진 판을 되살리지 않게.
 */
export function gainTrust(w: DefWorld, amount: number): void {
  if (w.ended || amount <= 0 || w.trust <= 1e-9) return;
  w.trust = Math.min(w.trustMax, w.trust + amount * w.cfg.bonus.trust);
}

/** 남은 신뢰로 정해지는 별 (이겼을 때). 화면과 맞추려면 shownTrust 를 거친 값을 넘긴다 */
export function starsFor(trust: number): 1 | 2 | 3 {
  return trust >= TUNE.star3 ? 3 : trust >= TUNE.star2 ? 2 : 1;
}

/**
 * 화면에 보이는 신뢰: 반올림한 정수, 살아 있으면 1 이상.
 * 별 · 다음 별까지 · 머리 표시 · 결과는 모두 이 값을 쓴다 (79.6 을 80 으로 보여 주고 별 둘을 주는 일이 없게).
 */
export function shownTrust(trust: number): number {
  return trust > 1e-9 ? Math.max(1, Math.round(trust)) : 0;
}

export function gBonus(w: DefWorld, id: GuardianId): { power: number; cooldown: number; recover: number } {
  const b = w.cfg.bonus.guardian[id];
  return { power: b?.power ?? 1, cooldown: b?.cooldown ?? 1, recover: b?.recover ?? 1 };
}

// ───────── 레벨의 변화 요소 · 규범의 효과 ─────────

export interface LevelMods {
  speed: number;
  count: number;
  hp: number;
  budget: number;
  income: number;
  gap: number;
  camo: number;
}

const modCache = new Map<string, LevelMods>();

/** 레벨의 변화 요소와 어려움을 합친 배율 */
export function levelMods(level: LevelDef, hard: boolean): LevelMods {
  const hardHp = level.hardHp ?? (level.chapter >= CHAPTERS.length ? TUNE.hardHpLast : TUNE.hardHp);
  const key = `${level.id}|${hard ? hardHp : 0}|${level.hp}|${level.mods.join()}`;
  const hit = modCache.get(key);
  if (hit) return hit;
  const m: LevelMods = { speed: 1, count: 1, hp: level.hp, budget: 1, income: 1, gap: 1, camo: 0 };
  for (const id of level.mods) {
    const f = MOD_FX[id];
    if (f.speed) m.speed *= f.speed;
    if (f.count) m.count *= f.count;
    if (f.hp) m.hp *= f.hp;
    if (f.budget) m.budget *= f.budget;
    if (f.income) m.income *= f.income;
    if (f.gap) m.gap *= f.gap;
    if (f.camo) m.camo = Math.max(m.camo, f.camo);
  }
  if (hard) {
    m.hp *= hardHp;
    m.count *= TUNE.hardCount;
    m.budget *= TUNE.hardBudget;
  }
  modCache.set(key, m);
  return m;
}

export function modsOf(w: DefWorld): LevelMods {
  return levelMods(levelOf(w), w.cfg.hard);
}

/** 고른 규범을 합친 효과. 대가(수입·건설비·기술 대기)에는 강화의 normCost 가 곱해진다 */
export interface NormMods {
  modelRanks: Record<ModelRole, number>;
  income: number;
  cost: number;
  respond: number;
  hold: number;
  detectRange: number;
  bioHp: number;
  aiDmg: number;
  aiReveal: boolean;
  jam: number;
  drain: number;
  split: number;
  gateWait: number;
  skillCd: number;
  warSlow: number;
  cleanTrust: number;
  report: boolean;
  recoverPay: number;
  domeCharge: number;
  splitDamage: number;
  bigDamage: number;
}

export function normMods(w: DefWorld): NormMods {
  const k = Math.max(0, w.cfg.bonus.normCost);
  const m: NormMods = {
    modelRanks: { respond: 0, detect: 0, block: 0 },
    income: 1,
    cost: 1,
    respond: 1,
    hold: 1,
    detectRange: 1,
    bioHp: 1,
    aiDmg: 1,
    aiReveal: false,
    jam: 1,
    drain: 1,
    split: 0,
    gateWait: 0,
    skillCd: 1,
    warSlow: 0,
    cleanTrust: 0,
    report: false,
    recoverPay: 1,
    domeCharge: 1,
    splitDamage: 1,
    bigDamage: 1,
  };
  for (const id of w.norms.picked) {
    switch (id) {
      case 'assembly':
        m.cleanTrust += NORM_FX.assemblyTrust;
        break;
      case 'training':
        m.respond *= 1 + NORM_FX.trainingDmg;
        m.income *= 1 - NORM_FX.trainingIncome * k;
        break;
      case 'report':
        m.report = true;
        break;
      case 'quarantine':
        m.hold *= 1 + NORM_FX.quarantineHold;
        m.income *= 1 - NORM_FX.quarantineIncome * k;
        break;
      case 'testing':
        m.detectRange *= 1 + NORM_FX.testingRange;
        m.cost *= 1 + NORM_FX.testingCost * k;
        break;
      case 'vaccine':
        m.bioHp *= 1 - NORM_FX.vaccineHp;
        m.cost *= 1 + NORM_FX.vaccineCost * k;
        break;
      case 'registry':
        m.aiDmg *= 1 + NORM_FX.registryDmg;
        m.income *= 1 - NORM_FX.registryIncome * k;
        break;
      case 'audit':
        m.aiReveal = true;
        m.income *= 1 - NORM_FX.auditIncome * k;
        break;
      case 'airgap':
        m.jam *= 1 - NORM_FX.airgapJam;
        m.income *= 1 - NORM_FX.airgapIncome * k;
        break;
      case 'weights':
        m.drain *= 1 - NORM_FX.weightsDrain;
        m.split += 1;
        break;
      case 'human':
        m.gateWait = NORM_FX.humanHold;
        m.skillCd *= 1 + NORM_FX.humanSkill * k;
        break;
      case 'hotline':
        m.warSlow = NORM_FX.hotlineSlow;
        break;
      case 'reserve':
        break;
    }
  }
  for (const id of w.combat.picked) {
    switch (id) {
      case 'firepower':
        m.modelRanks.respond++;
        if (facilityModel(w.cfg.bonus, 'respond') === 'firstAid') m.respond *= 1.10;
        break;
      case 'checkpoint':
        m.modelRanks.block++;
        if (facilityModel(w.cfg.bonus, 'block') === 'suit') m.hold *= 1.20;
        break;
      case 'radar':
        m.modelRanks.detect++;
        if (facilityModel(w.cfg.bonus, 'detect') === 'diagKit') m.detectRange *= RADAR_RANGE_PER_CARD;
        break;
      case 'relief': m.recoverPay *= 1.25; break;
      case 'procurement': m.cost *= 0.93; break;
      case 'recharge': m.domeCharge *= 1.30; break;
      case 'coordination': m.skillCd *= 0.85; break;
      case 'insulation': m.jam *= 0.70; break;
      case 'interceptor': m.splitDamage *= 1.18; break;
      case 'heavy': m.bigDamage *= 1.18; break;
    }
  }
  m.income = Math.max(0.3, m.income);
  return m;
}

// ───────── 시설 ─────────

export function facStats(f: Facility): FacLevel {
  return FACILITIES[f.kind].levels[f.level - 1];
}

/** 할인 카드의 비용 감소 (0..1) */
export function discountOf(w: DefWorld, kind: FacilityId): number {
  for (const c of w.cards) if (CARDS[c.id].kind === 'unlock' && CARDS[c.id].fac === kind) return CARD_FX.unlockDiscount(c.level);
  return 0;
}

/** 시설 한 단계의 값 (강화의 비용 배율 · 규범의 대가 · 할인 카드) */
export function stepCost(w: DefWorld, kind: FacilityId, level: 1 | 2 | 3, nm: NormMods = normMods(w)): number {
  const base = FACILITIES[kind].levels[level - 1].cost;
  return Math.max(1, Math.round(base * w.cfg.bonus.cost * nm.cost * (1 - discountOf(w, kind))));
}

// ───────── 위치 ─────────

/** 위협의 위치 (ahead 초만큼 내다본 위치, 화면 보간용) */
export function enemyVec(w: DefWorld, e: Enemy, out: Vec, ahead = 0): Vec {
  const r = geoOf(w).routes[e.route];
  const leg = r.legs[Math.min(e.leg, r.legs.length - 1)];
  const d = clamp(e.d + e.v * ahead, 0, leg.len);
  return slerpInto(leg.A, leg.B, leg.om, leg.so, leg.len > 0 ? d / leg.len : 0, out);
}

/** 수호자의 위치 (권역 사이를 곧장 날아간다) */
export function guardianVec(w: DefWorld, g: GuardianState, out: Vec, ahead = 0): Vec {
  const geo = geoOf(w);
  const A = geo.wv[g.a];
  if (g.b < 0) {
    out[0] = A[0];
    out[1] = A[1];
    out[2] = A[2];
    return out;
  }
  const B = geo.wv[g.b];
  const om = Math.acos(clamp(dot(A, B), -1, 1));
  const len = om / (Math.PI / 180);
  const moving = g.away > 0 ? 0 : TUNE.gSpeed;
  const t = len > 0 ? clamp((g.d + moving * ahead) / len, 0, 1) : 1;
  return slerpInto(A, B, om, Math.sin(om), t, out);
}

/** 길에서 남은 거리 (목표까지, 도) */
export function remaining(w: DefWorld, e: Enemy): number {
  const r = geoOf(w).routes[e.route];
  return r.total - (r.cum[Math.min(e.leg, r.cum.length - 1)] + e.d);
}

/** 위협에 표시를 단다 (지난 표시가 끝났으면 세기를 새로 잰다) */
export function markEnemy(e: Enemy, t: number, k: number): void {
  if (e.markT <= 0) e.markK = 0;
  e.markT = Math.max(e.markT, t);
  e.markK = Math.max(e.markK, k);
}

export function llOf(p: Vec): { lat: number; lon: number } {
  const lat = Math.asin(clamp(p[2], -1, 1)) / (Math.PI / 180);
  const lon = Math.atan2(p[1], p[0]) / (Math.PI / 180);
  return { lat: round1(lat), lon: round1(lon) };
}

// ───────── 판 만들기 ─────────

/** 빈 칸이 있는 강화를 NO_BONUS 로 채운다 (성장 체계가 일부만 넘겨도 안전하게) */
export function mergeBonus(b: Partial<DefenseBonus> | undefined): DefenseBonus {
  const base = JSON.parse(JSON.stringify(NO_BONUS)) as DefenseBonus;
  if (!b) return base;
  const num = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const out: DefenseBonus = {
    power: { ...base.power },
    range: { ...base.range },
    rate: num(b.rate, 1),
    cost: num(b.cost, 1),
    budget0: num(b.budget0, 0),
    income: num(b.income, 1),
    trust0: num(b.trust0, 0),
    trust: num(b.trust, 1),
    normCost: num(b.normCost, 1),
    leak: num(b.leak, 1),
    vsTrait: {},
    guardian: {},
    guardians: Array.isArray(b.guardians) ? b.guardians.filter((g) => typeof g === 'string') : [],
    leader: typeof b.leader === 'string' ? b.leader : null,
    leaderPower: num(b.leaderPower, 1),
    dependency: num(b.dependency, 1),
    cardSlots: num(b.cardSlots, 0),
  };
  if (b.models) {
    for (const role of Object.keys(DEFAULT_FACILITY_MODELS) as ModelRole[]) {
      const model = facilityModel(b, role);
      if (b.models[role] === model) (out.models ??= {})[role] = model;
    }
  }
  for (const k of Object.keys(base.power) as Array<keyof DefenseBonus['power']>) {
    out.power[k] = num(b.power?.[k], 1);
    out.range[k] = num(b.range?.[k], 1);
  }
  if (b.vsTrait)
    for (const [k, v] of Object.entries(b.vsTrait)) if (k in TRAIT_BIT && typeof v === 'number' && Number.isFinite(v)) out.vsTrait[k as TraitId] = v;
  if (b.guardian)
    for (const [k, v] of Object.entries(b.guardian)) {
      if (!v || !(k in GUARDIAN_DEFS)) continue;
      out.guardian[k as GuardianId] = { power: num(v.power, 1), cooldown: num(v.cooldown, 1), recover: num(v.recover, 1) };
    }
  return out;
}

function isLeader(id: string): id is LeaderEffectId {
  return Object.prototype.hasOwnProperty.call(LEADER, id);
}

/** 판을 새로 만든다. 알 수 없는 레벨은 오류. 나머지 잘못된 설정은 조용히 바로잡는다. */
export function createDefense(cfg: DefConfig): DefWorld {
  const geo = levelGeo(cfg.level);
  const level = geo.level;
  const hard = !!cfg.hard;
  const bonus = mergeBonus(cfg.bonus);
  const mods = levelMods(level, hard);
  const chapter = CHAPTERS[level.chapter - 1];

  // 수호자: 설정 → 강화의 출전 목록 → 장의 기본값. 레벨이 허락하는 수까지
  const pick = (list: readonly string[] | undefined): GuardianId[] =>
    [...new Set((list ?? []).filter((g): g is GuardianId => g in GUARDIAN_DEFS))].slice(0, level.guardians);
  let guardians = pick(cfg.guardians);
  if (!guardians.length) guardians = pick(bonus.guardians);
  if (!guardians.length) guardians = pick(chapter.guardians);

  const offers = cardOffers(cfg.found, cfg.evidence);
  const loadout = resolveLoadout(cfg.loadout, offers, cardSlots(bonus.cardSlots), level.id);

  // 수호자는 길이 가장 많이 지나는 권역에서 시작한다
  const order = geo.wr.map((_, i) => i).sort((a, b) => geo.through[b].length - geo.through[a].length || a - b);
  const trustMax = Math.max(1, Math.round(TUNE.trust + bonus.trust0));

  return {
    v: 2,
    cfg: { level: level.id, hard, guardians, loadout, seed: cfg.seed | 0, bonus, noWaves: !!cfg.noWaves },
    rng: seedState(cfg.seed | 0),
    tick: 0,
    time: 0,
    acc: 0,
    budget: Math.max(0, Math.round(level.budget0 * mods.budget + bonus.budget0)),
    trust: trustMax,
    trustMax,
    regions: geo.wr.map((m, i) => ({ id: MAP_REGIONS[m].id, sites: Array(geo.sites[i].length + regionCheckpoints(geo, 0, i).length).fill(null) })),
    enemies: [],
    uid: 0,
    waves: {
      started: 0,
      nextIn: cfg.noWaves ? -1 : TUNE.prep,
      countFrom: TUNE.prep,
      queue: [],
      live: level.waves.map(() => 0),
      leaks: level.waves.map(() => 0),
      done: level.waves.map(() => false),
    },
    norms: { picked: [], offer: null, queued: 0 },
    combat: newCombat(cfg.seed),
    cards: loadout.map((id) => ({ id, level: offers.find((o) => o.id === id)?.level ?? 1, cd: 0, usedWave: -1, used: 0 })),
    guardians: guardians.map((id, k) => ({ id, a: order[Math.min(k, order.length - 1)], b: -1, d: 0, next: -1, cd: 0, away: 0 })),
    leader: { id: bonus.leader && isLeader(bonus.leader) ? bonus.leader : null, cd: 0, used: 0, waveLoss: 0 },
    fx: {
      reveal: 0,
      slow: { t: 0, k: 0 },
      rate: { t: 0, k: 0 },
      range: { t: 0, k: 0 },
      aura: { t: 0, k: 0 },
      shield: { t: 0, k: 0 },
      jamImmune: 0,
    },
    dome: geo.wr.map((_, i) => (geo.isTarget[i] ? domeCap(bonus) : 0)),
    reported: [],
    stats: {
      earned: { time: 0, kill: 0, clear: 0, early: 0, facility: 0, leader: 0, norm: 0, combat: 0 },
      spent: 0,
      kills: 0,
      leaks: 0,
      leaksByRoute: geo.routes.map(() => ({})),
      trustLost: 0,
      clean: 0,
      earlySec: 0,
      earlyCalls: 0,
      drained: 0,
    },
    events: [],
    evSeq: 0,
    ended: null,
  };
}

// ───────── 규범 고르기 ─────────

/** 지금 고를 수 있는 규범 (아직 안 고른 것, 이 레벨의 계열·성질에 맞는 것) */
export function eligibleNorms(w: DefWorld): NormId[] {
  const level = levelOf(w);
  return NORM_IDS.filter((id) => {
    if (hasNorm(w, id)) return false;
    const d = NORMS[id];
    if (d.family && !level.families.includes(d.family)) return false;
    if (d.needs && !d.needs.some((t) => level.traits.includes(t))) return false;
    return true;
  });
}

/** 셋 중 하나를 고르게 한다 (판이 멈춘다). 이미 고르는 중이면 다음으로 미룬다 */
export function queuePick(w: DefWorld): void {
  if (combatPaused(w)) {
    w.norms.queued++;
    return;
  }
  openPick(w);
}

export function openPick(w: DefWorld): boolean {
  if (combatPaused(w) || w.ended) return false;
  const rest = eligibleNorms(w);
  if (!rest.length) return false;
  const offer: NormId[] = [];
  while (offer.length < OFFER && rest.length) offer.push(rest.splice(Math.floor(nextFloat(w) * rest.length), 1)[0]);
  w.norms.offer = offer;
  emit(w, { type: 'pick', offer: [...offer] });
  return true;
}

// ───────── 위협 생성 ─────────

export interface SpawnOpts {
  wave?: number;
  /** 체력 배율 (레벨·어려움·물결 반영) */
  hp?: number;
  leg?: number;
  d?: number;
  /** 위장을 정해 준다 (없으면 레벨의 위장 비율로 굴린다). 분열 조각은 부모를 그대로 따른다 */
  camo?: boolean;
}

/** 위협 하나를 길 위에 놓는다 (물결과 시험·길잡이가 쓴다) */
export function spawnEnemy(w: DefWorld, kind: EnemyId, route: number, opts: SpawnOpts = {}): Enemy {
  const def = ENEMIES[kind];
  const r = geoOf(w).routes[route];
  if (!r) throw new Error(`방어선: 없는 길 ${route}`);
  const mods = modsOf(w);
  const nm = normMods(w);
  const mult = opts.hp ?? 1;
  const hp = Math.max(1, def.hp * mult * (def.family === 'bio' ? nm.bioHp : 1));
  let extra = 0;
  if (opts.camo !== undefined) {
    if (opts.camo) extra |= TRAIT_BIT.camo;
  } else if (!def.boss && mods.camo > 0 && nextFloat(w) < mods.camo) extra |= TRAIT_BIT.camo;
  const e: Enemy = {
    uid: ++w.uid,
    kind,
    hp,
    maxHp: hp,
    mult,
    route,
    leg: clamp(opts.leg ?? 0, 0, r.legs.length - 1),
    d: Math.max(0, opts.d ?? 0),
    wave: opts.wave ?? -1,
    extra,
    spd: def.speed * mods.speed,
    v: 0,
    stun: 0,
    hold: 0,
    holdBy: -1,
    nodeDone: false,
    seal: 0,
    reveal: 0,
    markT: 0,
    markK: 0,
    quiet: 0,
    jamCd: TUNE.jamEvery * (0.4 + 0.6 * nextFloat(w)),
    phase: 0,
    phaseSealed: false,
    boostT: 0,
    boostK: 1,
    dead: false,
  };
  w.enemies.push(e);
  return e;
}

/** 물결마다 체력이 조금씩 는다 */
export const HP_GROWTH = 0.04;

/** 물결 하나를 시작한다 (카운트다운 끝 또는 앞당겨 부르기) */
export function startWave(w: DefWorld, early = 0): void {
  const level = levelOf(w);
  const i = w.waves.started;
  if (i >= level.waves.length) return;
  const def = level.waves[i];
  const mods = modsOf(w);
  w.waves.started++;
  w.waves.nextIn = -1;
  w.waves.live[i] = 0;
  w.waves.leaks[i] = 0;
  for (const [kind, n, route, delay, gap] of def.g) {
    const ed = ENEMIES[kind];
    const count = n >= 2 ? Math.max(1, Math.round(n * mods.count)) : n;
    const hp = mods.hp * (ed.boss ? 1 : 1 + HP_GROWTH * i);
    const g = (gap ?? ed.gap) / Math.sqrt(Math.max(1, mods.count));
    w.waves.queue.push({ wave: i, kind, route, left: count, gap: g, next: delay ?? 0, hp });
    w.waves.live[i] += count;
  }
  w.leader.waveLoss = 0;
  emit(w, { type: 'waveStart', wave: i + 1, boss: !!def.boss, early });
}

// ───────── 틱 ─────────

/** 실제 시간 dt(초)를 받아 고정 틱을 돌린다. 1·2·3배속은 dt 에 배속을 곱해 넘긴다. 돌린 틱 수를 돌려준다 */
export function defStep(w: DefWorld, dt: number, maxTicks = 12): number {
  if (w.ended || combatPaused(w) || !(dt > 0)) return 0;
  w.acc += dt;
  let n = 0;
  while (w.acc >= TICK - 1e-9 && n < maxTicks && !w.ended && !combatPaused(w)) {
    w.acc -= TICK;
    defTick(w);
    n++;
  }
  // 느린 기기에서 밀린 시간은 버린다 (따라잡느라 멈추지 않게)
  if (n >= maxTicks) w.acc = Math.min(w.acc, TICK);
  if (w.ended || combatPaused(w)) w.acc = 0;
  return n;
}

/** 화면 보간 비율 0..1 (지난 틱에서 다음 틱까지) */
export function alphaOf(w: DefWorld): number {
  return clamp(w.acc / TICK, 0, 1);
}

/** 고정 틱 하나 (규범을 고르는 중이면 아무것도 하지 않는다) */
export function defTick(w: DefWorld): void {
  if (w.ended || combatPaused(w)) return;
  const geo = geoOf(w);
  w.tick++;
  w.time = Math.round(w.tick * TICK * 1000) / 1000;
  const dt = TICK;
  timers(w, dt);
  director(w, dt);
  const ctx = prepare(w, geo, true);
  domeRegen(w, geo, dt * ctx.nm.domeCharge);
  gainBudget(w, TUNE.income * modsOf(w).income * ctx.nm.income * dt, 'time');
  moveGuardians(w, geo, dt);
  moveEnemies(w, geo, ctx, dt);
  actFacilities(w, ctx, dt);
  cleanup(w, ctx);
  checkEnd(w);
  const c = w.combat;
  if (!w.ended && c.next > 0 && c.xp >= c.next && w.time >= c.readyAt && !combatPaused(w)) {
    c.offer = drawCombatOffer(w);
    w.acc = 0;
    emit(w, { type: 'combatOffer', level: c.level + 1, offer: [...c.offer] });
  }
}

function timers(w: DefWorld, dt: number): void {
  const fx = w.fx;
  fx.reveal = Math.max(0, fx.reveal - dt);
  fx.jamImmune = Math.max(0, fx.jamImmune - dt);
  for (const t of [fx.slow, fx.rate, fx.range, fx.aura, fx.shield]) t.t = Math.max(0, t.t - dt);
  w.leader.cd = Math.max(0, w.leader.cd - dt);
  for (const c of w.cards) c.cd = Math.max(0, c.cd - dt);
  for (const r of w.regions) for (const f of r.sites) if (f && f.stun > 0) f.stun = Math.max(0, f.stun - dt);
  for (const g of w.guardians) g.cd = Math.max(0, g.cd - dt);
  for (const e of w.enemies) {
    if (e.stun > 0) e.stun = Math.max(0, e.stun - dt);
    if (e.seal > 0) e.seal = Math.max(0, e.seal - dt);
    if (e.reveal > 0) e.reveal = Math.max(0, e.reveal - dt);
    if (e.tracked) e.tracked = Math.max(0, e.tracked - dt);
    if (e.markT > 0) e.markT = Math.max(0, e.markT - dt);
    if (e.boostT > 0) e.boostT = Math.max(0, e.boostT - dt);
  }
}

function director(w: DefWorld, dt: number): void {
  if (w.cfg.noWaves) return;
  const level = levelOf(w);
  const ws = w.waves;
  if (ws.nextIn > 0) {
    ws.nextIn -= dt;
    if (ws.nextIn <= 1e-9) startWave(w, 0);
  }
  if (ws.queue.length) {
    for (const q of ws.queue) {
      q.next -= dt;
      while (q.next <= 1e-9 && q.left > 0) {
        spawnEnemy(w, q.kind, q.route, { wave: q.wave, hp: q.hp });
        q.left--;
        q.next += q.gap;
      }
    }
    ws.queue = ws.queue.filter((q) => q.left > 0);
  }
  // 지금 물결이 다 나왔으면 다음 물결의 카운트다운
  if (!ws.queue.length && ws.nextIn < 0 && ws.started < level.waves.length) {
    const gap = ws.started === 0 ? TUNE.prep : TUNE.gap * modsOf(w).gap;
    ws.nextIn = gap;
    ws.countFrom = gap;
  }
}

// ───────── 틱마다의 계산 (상태에 넣지 않는다) ─────────

export interface FacRef {
  ri: number;
  si: number;
  f: Facility;
  st: FacLevel;
  v: Vec;
  road?: number;
  range: number;
  cosR: number;
  power: number;
  rate: number;
  ok: boolean;
  /** 탐지 3단계가 지켜 준다 (오작동 없음) */
  guarded: boolean;
  /** 오작동 시간 배율 (시스템 공학자 곁) */
  jamK: number;
}

export interface Ctx {
  w: DefWorld;
  nm: NormMods;
  fac: FacRef[];
  byKey: Map<number, FacRef>;
  held: Map<number, number>;
  /** 수호자 위치 (밀려났으면 null) */
  gpos: Array<Vec | null>;
  /** 권역별 누출 신뢰 배율 (구조대장 곁) */
  leakK: number[];
  n: number;
  pos: Vec[];
  vis: boolean[];
  /** 탐지가 더하는 피해 증가 */
  mark: number[];
  /** Site supplying the strongest active mark (region * 4 + site), or -1. */
  watchSource: number[];
  slow: number[];
  /** Speed reduction from working checkpoints alone, before guardian effects. */
  checkpointSlow: number[];
  /** 대형에게 더하는 피해 배율 (행성방위관 곁) */
  bigK: number[];
}

const POS_POOL: Vec[] = [];
const vec = (): Vec => [0, 0, 0];

function auraPower(w: DefWorld, id: GuardianId): number {
  return gBonus(w, id).power * (w.fx.aura.t > 0 ? 1 + w.fx.aura.k : 1);
}

/** 위협과 무관한 계산 (시설 표 · 오라). 판의 상태만 읽고 아무것도 바꾸지 않는다 */
function baseCtx(w: DefWorld, geo: LevelGeo): Ctx {
  const nR = w.regions.length;
  const b = w.cfg.bonus;
  const nm = normMods(w);
  const cosAura = cosDeg(TUNE.aura);
  const gpos = w.guardians.map((g) => (g.away > 0 ? null : guardianVec(w, g, vec())));
  const leakK = new Array<number>(nR).fill(1);
  w.guardians.forEach((g, gi) => {
    const p = gpos[gi];
    if (!p || g.id !== 'rescue') return;
    const k = 1 - Math.min(0.8, GUARDIAN_FX.rescueLeak * auraPower(w, 'rescue'));
    for (let ri = 0; ri < nR; ri++) if (dot(p, geo.wv[ri]) >= cosAura) leakK[ri] = Math.min(leakK[ri], k);
  });
  const ctx: Ctx = {
    w,
    nm,
    fac: [],
    byKey: new Map(),
    held: new Map(),
    gpos,
    leakK,
    n: 0,
    pos: [],
    vis: [],
    mark: [],
    watchSource: [],
    slow: [],
    checkpointSlow: [],
    bigK: [],
  };
  const fxRange = w.fx.range.t > 0 ? 1 + w.fx.range.k : 1;
  const fxRate = w.fx.rate.t > 0 ? 1 + w.fx.rate.k : 1;
  for (let ri = 0; ri < nR; ri++) {
    const reg = w.regions[ri];
    for (let si = 0; si < reg.sites.length; si++) {
      const f = reg.sites[si];
      if (!f) continue;
      const st = modelLevel(b, f.kind, f.level, f.kind === 'recover' ? 0 : nm.modelRanks[f.kind]);
      const checkpoint = f.kind === 'block' ? checkpointForSite(w, ri, si, nm.modelRanks.block) : undefined;
      const v = checkpoint?.v ?? geo.sites[ri][si].v;
      let rangeK = fxRange;
      let rateK = fxRate;
      let jamK = 1;
      w.guardians.forEach((g, gi) => {
        const p = gpos[gi];
        if (!p || dot(p, v) < cosAura) return;
        const k = auraPower(w, g.id);
        if (g.id === 'comm') rateK *= 1 + GUARDIAN_FX.commRate * k;
        else if (g.id === 'earth') rangeK *= 1 + GUARDIAN_FX.earthRange * k;
        else if (g.id === 'sys') jamK *= Math.max(0, 1 - GUARDIAN_FX.sysJam * k);
      });
      let power = b.power[f.kind];
      if (f.kind === 'respond') power *= nm.respond;
      if (f.kind === 'block') power *= nm.hold;
      let range = st.range * b.range[f.kind] * rangeK;
      if (f.kind === 'detect') range *= nm.detectRange;
      const ref: FacRef = { ri, si, f, st, v, road: checkpoint?.key, range, cosR: cosDeg(range), power, rate: b.rate * rateK, ok: f.stun <= 0, guarded: false, jamK };
      ctx.fac.push(ref);
      ctx.byKey.set(facilityKey(ri, si), ref);
    }
  }
  // 탐지 3단계: 범위 안 시설을 오작동에서 지킨다
  for (const d of ctx.fac) {
    if (d.f.kind !== 'detect' || !d.st.guard || !d.ok) continue;
    for (const ref of ctx.fac) if (dot(d.v, ref.v) >= d.cosR) ref.guarded = true;
  }
  return ctx;
}

/** 틱의 계산: baseCtx + 위협별 위치·탐지·둔화. pooled 면 위치 배열을 다시 쓴다 (틱 전용) */
function prepare(w: DefWorld, geo: LevelGeo, pooled: boolean): Ctx {
  const ctx = baseCtx(w, geo);
  const n = w.enemies.length;
  let pos: Vec[];
  if (pooled) {
    while (POS_POOL.length < n) POS_POOL.push(vec());
    pos = POS_POOL;
  } else pos = w.enemies.map(() => vec());
  for (let i = 0; i < n; i++) enemyVec(w, w.enemies[i], pos[i]);
  ctx.n = n;
  ctx.pos = pos;
  ctx.vis = new Array<boolean>(n).fill(false);
  ctx.mark = new Array<number>(n).fill(0);
  ctx.watchSource = new Array<number>(n).fill(-1);
  ctx.slow = new Array<number>(n).fill(0);
  ctx.checkpointSlow = new Array<number>(n).fill(0);
  ctx.bigK = new Array<number>(n).fill(1);
  const cosAura = cosDeg(TUNE.aura);
  const nm = ctx.nm;

  for (const e of w.enemies) if (e.hold > 0 && e.holdBy >= 0) ctx.held.set(e.holdBy, (ctx.held.get(e.holdBy) ?? 0) + 1);

  const slowAll = w.fx.slow.t > 0 ? w.fx.slow.k : 0;
  for (let i = 0; i < n; i++) {
    const e = w.enemies[i];
    const p = pos[i];
    const tr = traitsOf(e);
    const fam = ENEMIES[e.kind].family;
    const nodes = geo.routes[e.route].nodes;
    const road = checkpointKey(nodes[e.leg], nodes[e.leg + 1]);
    let vis =
      !(tr & TRAIT_BIT.camo) || w.fx.reveal > 0 || e.reveal > 0 || (e.tracked ?? 0) > 0 || (nm.report && w.reported.includes(e.kind)) || (nm.aiReveal && fam === 'ai');
    let mark = 0;
    let keep = 1;
    let slowLimit = .75;
    for (const ref of ctx.fac) {
      if (!ref.ok || dot(p, ref.v) < ref.cosR) continue;
      if (ref.f.kind === 'detect') {
        vis = true;
        const modelMark = (ref.st.extraMark ?? 0) + (tr & TRAIT_BIT.camo ? ref.st.camoMark ?? 0 : 0);
        const strength = (ref.st.mark ?? 0) * ref.power + modelMark;
        if (strength > mark) {
          mark = strength;
          ctx.watchSource[i] = ref.ri * 4 + ref.si;
        }
        if (pooled && ref.st.trace) e.tracked = Math.max(e.tracked ?? 0, ref.st.trace);
      } else if (ref.road === road && ref.st.slow) {
        if (!(tr & TRAIT_BIT.gate) || ref.st.catchAll) {
          keep *= 1 - ref.st.slow;
          // A high-rank slowing field can earn more than the usual stacking cap.
          slowLimit = Math.max(slowLimit, ref.st.slow);
        }
      }
    }
    ctx.checkpointSlow[i] = Math.min(1 - keep, slowLimit);
    w.guardians.forEach((g, gi) => {
      const gp = ctx.gpos[gi];
      if (!gp || dot(gp, p) < cosAura) return;
      const k = auraPower(w, g.id);
      if (g.id === 'epi' && fam === 'bio') keep *= 1 - Math.min(0.6, GUARDIAN_FX.epiSlow * k);
      else if (g.id === 'neg' && fam === 'war') keep *= 1 - Math.min(0.6, GUARDIAN_FX.negSlow * k);
      else if (g.id === 'align' && fam === 'ai') {
        vis = true;
        keep *= 1 - Math.min(0.6, GUARDIAN_FX.alignSlow * k);
      } else if (g.id === 'orbit' && tr & TRAIT_BIT.big) ctx.bigK[i] = 1 + GUARDIAN_FX.orbitBig * k;
    });
    if (slowAll) keep *= 1 - slowAll;
    if (nm.warSlow && fam === 'war') keep *= 1 - nm.warSlow;
    ctx.vis[i] = vis;
    ctx.mark[i] = ctx.watchSource[i] < 0 && (e.tracked ?? 0) > 0 ? TRACKED_DAMAGE_BONUS : mark;
    ctx.slow[i] = clamp(1 - keep, 0, slowLimit);
  }
  return ctx;
}

function moveGuardians(w: DefWorld, geo: LevelGeo, dt: number): void {
  for (const g of w.guardians) {
    if (g.away > 0) {
      g.away = Math.max(0, g.away - dt);
      if (g.away <= 0) emit(w, { type: 'back', guardian: g.id });
      continue;
    }
    if (g.b < 0) continue;
    g.d += TUNE.gSpeed * dt;
    if (g.d >= angleDeg(geo.wv[g.a], geo.wv[g.b])) {
      g.a = g.b;
      g.b = g.next >= 0 && g.next !== g.a ? g.next : -1;
      g.next = -1;
      g.d = 0;
    }
  }
}

function laneK(kind: EnemyId, kinds: readonly string[]): number {
  const lanes = ENEMIES[kind].lanes;
  if (!lanes) return 1;
  let k = 0;
  for (const kd of kinds) k = Math.max(k, lanes[kd as keyof typeof lanes] ?? 1);
  return k || 1;
}

function moveEnemies(w: DefWorld, geo: LevelGeo, ctx: Ctx, dt: number): void {
  const drainRate = TUNE.drain * w.cfg.bonus.dependency * ctx.nm.drain;
  for (let i = 0; i < w.enemies.length; i++) {
    const e = w.enemies[i];
    if (e.dead) continue;
    const tr = traitsOf(e);
    e.quiet += dt;

    // 재생
    if (tr & TRAIT_BIT.regen && e.hp < e.maxHp && e.quiet >= TUNE.regenDelay) e.hp = Math.min(e.maxHp, e.hp + TUNE.regenRate * e.maxHp * dt);

    // 의존 흡수: 살아 있는 동안 예산을 빼 간다 (봉인되면 멈춘다)
    if (tr & TRAIT_BIT.drain && e.seal <= 0 && drainRate > 0) {
      const take = Math.min(w.budget, drainRate * dt);
      w.budget -= take;
      w.stats.drained += take;
      if ((w.tick + e.uid) % 20 === 0) emit(w, { type: 'drain', uid: e.uid, amount: round1(drainRate * 2) });
    }

    // 오작동 유발 (틱 사이에 남은 몫은 다음 간격으로 넘긴다: 6초가 6.1초로 늘지 않게)
    if (tr & TRAIT_BIT.jam && e.seal <= 0 && e.stun <= 0 && i < ctx.n) {
      e.jamCd -= dt;
      if (e.jamCd <= 1e-9) {
        e.jamCd += TUNE.jamEvery;
        jamPulse(w, ctx, ctx.pos[i], TUNE.jamRange, TUNE.jamStun, TUNE.jamMax, e.uid);
      }
    }

    // 움직임
    if (e.seal > 0 || e.stun > 0 || e.hold > 0) {
      e.v = 0;
      if (e.hold > 0) {
        e.hold = Math.max(0, e.hold - dt);
        if (e.hold <= 0) e.holdBy = -1;
      }
      continue;
    }
    const route = geo.routes[e.route];
    const leg = route.legs[e.leg];
    const slow = i < ctx.n ? ctx.slow[i] : 0;
    const spd = e.spd * laneK(e.kind, leg.kinds) * (1 - slow) * (e.boostT > 0 ? e.boostK : 1);
    e.v = spd;
    const d0 = e.d;
    e.d += spd * dt;
    const dest = route.wr[e.leg + 1];
    if (!e.nodeDone && dest >= 0) {
      const line = checkpointDistance(leg.len, ctx.nm.modelRanks.block);
      // Once past these gates there is no second, invisible stop at the city.
      if (d0 <= line && e.d >= line) {
        if (e.leg === route.legs.length - 1 && leg.len - TUNE.domeR < line && domeBlock(w, ctx, e, dest, leg.len, d0)) continue;
        e.nodeDone = true;
        if (tryHold(w, ctx, e, dest, checkpointKey(route.nodes[e.leg], route.nodes[e.leg + 1]), ctx.nm.modelRanks.block > 0)) {
          e.d = line;
          continue;
        }
      }
    }
    if (e.leg === route.legs.length - 1 && domeBlock(w, ctx, e, route.target, leg.len, d0)) continue;
    if (e.d < leg.len) continue;

    // 구간 끝: 검문 → 지나가거나 닿는다
    const over = e.d - leg.len;
    e.d = leg.len;
    const k = e.leg + 1;
    if (k >= route.nodes.length - 1) {
      leak(w, ctx, e);
      continue;
    }
    e.leg = k;
    e.d = Math.min(over, route.legs[k].len);
    e.nodeDone = false;
  }
}

/** 검문: 붙잡으면 true */
function tryHold(w: DefWorld, ctx: Ctx, e: Enemy, ri: number, road: number, forward: boolean): boolean {
  const tr = traitsOf(e);
  const def = ENEMIES[e.kind];
  const reg = w.regions[ri];
  for (let si = 0; si < reg.sites.length; si++) {
    const f = reg.sites[si];
    if (!f || f.kind !== 'block') continue;
    const key = facilityKey(ri, si);
    const ref = ctx.byKey.get(key);
    if (!ref?.ok || ref.road !== road) continue;
    const held = ctx.held.get(key) ?? 0;
    if (held >= (ref.st.cap ?? 0)) continue;
    let hold: number;
    if (tr & TRAIT_BIT.gate && !ref.st.catchAll) {
      if (ctx.nm.gateWait <= 0) continue;
      hold = ctx.nm.gateWait;
    } else hold = (ref.st.hold ?? 0) * ref.power * (def.boss ? TUNE.holdBoss : tr & TRAIT_BIT.big ? TUNE.holdBig : 1);
    if (hold <= 0) continue;
    e.hold = hold * (tr & TRAIT_BIT.gate ? ref.st.gateHold ?? 1 : 1);
    e.holdBy = key;
    e.v = 0;
    ctx.held.set(key, held + 1);
    emit(w, { type: 'held', uid: e.uid, region: reg.id, site: si, forward, line: road });
    return true;
  }
  return false;
}

/** 오작동 파동: 반경 안 가까운 시설부터 max 개를 멈춘다 (회복 시설·지켜진 시설은 빼고) */
export function jamPulse(w: DefWorld, ctx: Ctx | null, at: Vec, range: number, stun: number, max: number, uid: number): number {
  if (w.fx.jamImmune > 0) return 0;
  const c = ctx ?? baseCtx(w, geoOf(w));
  const cosR = cosDeg(range);
  const list = c.fac
    .filter((ref) => ref.ok && ref.f.kind !== 'recover' && !ref.guarded && dot(at, ref.v) >= cosR)
    .sort((a, b) => dot(at, b.v) - dot(at, a.v) || a.ri - b.ri || a.si - b.si)
    .slice(0, max);
  let n = 0;
  for (const ref of list) {
    const t = stun * c.nm.jam * ref.jamK;
    if (t <= 0.05) continue;
    ref.f.stun = Math.max(ref.f.stun, t);
    ref.ok = false;
    n++;
    emit(w, { type: 'jam', uid, region: w.regions[ref.ri].id, site: ref.si });
  }
  return n;
}

// ───────── 도시 방어막 ─────────

/** 지킬 권역 하나의 막기 횟수 (차단 위력이 늘린다) */
export function domeCap(bonus: DefenseBonus): number {
  return Math.max(1, Math.round(TUNE.domeMax + (bonus.power.block - 1) * TUNE.domePer));
}

/** 이 판의 막기 횟수 상한 */
export function domeMaxOf(w: DefWorld): number {
  return domeCap(w.cfg.bonus);
}

/** 막기가 domeRegen 초마다 하나씩 다시 찬다 (지킬 권역만) */
function domeRegen(w: DefWorld, geo: LevelGeo, dt: number): void {
  const cap = domeMaxOf(w);
  const d = w.dome;
  for (let i = 0; i < d.length; i++) if (geo.isTarget[i] && d[i] < cap) d[i] = Math.min(cap, d[i] + dt / TUNE.domeRegen);
}

/**
 * 도시 방어막: 마지막 구간에서 막의 경계(목표에서 domeR 도)를 이번 틱에 넘어섰고 막기가 남았으면,
 * 막기 1 (보스 2) 을 쓰고 체력 비율 피해를 준 뒤 밀어내 잠깐 멈춰 세운다. 그 피해로 쓰러지면 처치로 친다. 막았으면 true.
 */
function domeBlock(w: DefWorld, ctx: Ctx, e: Enemy, ri: number, len: number, d0: number): boolean {
  const edge = len - TUNE.domeR;
  if (d0 >= edge || e.d < edge) return false;
  const n = w.dome[ri] ?? 0;
  if (n < 1 - 1e-9) return false;
  const def = ENEMIES[e.kind];
  const big = !def.boss && (traitsOf(e) & TRAIT_BIT.big) !== 0;
  w.dome[ri] = Math.max(0, n - (def.boss ? 2 : 1));
  e.d = edge;
  e.v = 0;
  const { lat, lon } = llOf(enemyVec(w, e, vec()));
  const hp0 = e.hp;
  const frac = def.boss ? TUNE.domeHit.boss : big ? TUNE.domeHit.big : TUNE.domeHit.normal;
  hurt(w, e, e.maxHp * frac, 1, 0, null, ctx.nm);
  if (!e.dead) {
    e.d = Math.max(0, edge - TUNE.domePush);
    e.stun = Math.max(e.stun, TUNE.domeStun);
  }
  const dmg = Math.round(((hp0 - Math.max(0, e.hp)) / e.maxHp) * 100) / 100;
  emit(w, { type: 'dome', uid: e.uid, enemy: e.kind, region: w.regions[ri].id, lat, lon, left: Math.floor(w.dome[ri] + 1e-9), dmg, killed: e.dead });
  return true;
}

/** 목표에 닿았다: 신뢰가 깎인다 */
function leak(w: DefWorld, ctx: Ctx, e: Enemy): void {
  const route = geoOf(w).routes[e.route];
  const ri = route.target;
  const def = ENEMIES[e.kind];
  const shield = w.fx.shield.t > 0 ? 1 - w.fx.shield.k : 1;
  const loss = def.leak * w.cfg.bonus.leak * ctx.leakK[ri] * shield;
  w.trust = Math.max(0, w.trust - loss);
  w.stats.trustLost += loss;
  w.leader.waveLoss += loss;
  if (e.wave >= 0) w.waves.leaks[e.wave]++;
  w.stats.leaks++;
  const counts = w.stats.leaksByRoute?.[e.route];
  if (counts) counts[e.kind] = (counts[e.kind] ?? 0) + 1;
  if (ctx.nm.report && !w.reported.includes(e.kind)) w.reported.push(e.kind);
  emit(w, { type: 'leak', uid: e.uid, enemy: e.kind, region: w.regions[ri].id, loss: round1(loss) });
  retire(w, e);
}

/** 위협을 판에서 내린다 (쓰러짐·누출 공통) */
function retire(w: DefWorld, e: Enemy): void {
  if (e.dead) return;
  e.dead = true;
  e.hp = Math.min(e.hp, 0);
  if (e.wave >= 0) w.waves.live[e.wave] = Math.max(0, w.waves.live[e.wave] - 1);
}

// ───────── 피해 ─────────

/** 위협이 받는 피해 배율 (약점 카드 · 강화의 성질별 배율 · 규범) */
function takenK(w: DefWorld, e: Enemy, nm: NormMods): number {
  const tr = traitsOf(e);
  let k = 1;
  for (const c of w.cards) {
    const d = CARDS[c.id];
    if (d.kind === 'weak' && d.trait && tr & TRAIT_BIT[d.trait]) k *= 1 + CARD_FX.weakK(c.level);
    if (d.kind === 'weak' && d.family === ENEMIES[e.kind].family) k *= 1 + CARD_FX.familyWeakK(c.level);
  }
  const vs = w.cfg.bonus.vsTrait;
  for (const t in vs) {
    const v = vs[t as TraitId];
    if (v && tr & TRAIT_BIT[t as TraitId]) k *= v;
  }
  if (ENEMIES[e.kind].family === 'ai') k *= nm.aiDmg;
  if (tr & TRAIT_BIT.big) k *= nm.bigDamage;
  if (tr & TRAIT_BIT.split || e.kind === 'bot' || e.kind === 'drone') k *= nm.splitDamage;
  return k;
}

/**
 * 위협에 피해를 준다. k 는 쏜 쪽의 배율, mark 는 탐지가 더하는 몫.
 * 위협 쪽 배율(표시·약점 카드·강화의 성질별 배율·규범)은 여기서 곱한다.
 */
export function hurt(w: DefWorld, e: Enemy, raw: number, k = 1, mark = 0, by: Facility | null = null, nm: NormMods = normMods(w)): void {
  if (e.dead || raw <= 0) return;
  const mult = (1 + mark + (e.markT > 0 ? e.markK : 0)) * k * takenK(w, e, nm);
  e.hp -= raw * mult;
  e.quiet = 0;
  if (ENEMIES[e.kind].boss) bossPhases(w, e);
  if (e.hp <= 0) kill(w, e, by, nm, mark);
}

function kill(w: DefWorld, e: Enemy, by: Facility | null, nm: NormMods, watchMark: number): void {
  if (e.dead) return;
  const def = ENEMIES[e.kind];
  const { lat, lon } = llOf(enemyVec(w, e, vec()));
  const got = gainBudget(w, def.bounty, 'kill');
  w.stats.kills++;
  if (by) by.kills++;
  const xp = w.combat.next > 0 ? 1 : 0;
  w.combat.xp += xp;
  // This shot used a watch station's damage bonus while a checkpoint held its target.
  const teamwork = by?.kind === 'respond' && watchMark > 0 && e.hold > 0 && e.holdBy >= 0;
  emit(w, { type: 'kill', uid: e.uid, enemy: e.kind, lat, lon, bounty: Math.round(got), xp, ...(teamwork && { teamwork: true as const }) });
  retire(w, e);
  // 분열: 조각은 같은 자리에서 이어 걷는다. 위장은 부모를 그대로 따른다 (보이던 것이 숨은 조각을 낳지 않게).
  // 조각은 이 구간 끝의 검문을 새로 받는다: 부모가 검문소에 붙잡힌 채 쓰러져도 조각이 그 검문소를 건너뛰지 않는다
  const n = (def.splitN ?? 0) - nm.split;
  if (def.splitInto && n > 0) {
    const camo = (e.extra & TRAIT_BIT.camo) !== 0;
    for (let j = 0; j < n; j++) {
      const c = spawnEnemy(w, def.splitInto, e.route, { wave: e.wave, hp: e.mult, leg: e.leg, d: Math.max(0, e.d - 0.8 * j), camo });
      c.nodeDone = false;
    }
    if (e.wave >= 0) w.waves.live[e.wave] += n;
    emit(w, { type: 'split', uid: e.uid, enemy: e.kind, n });
  }
}

// ───────── 보스 국면 ─────────

function bossPhases(w: DefWorld, e: Enemy): void {
  while (e.phase < TUNE.phases.length && e.hp > 0 && e.hp / e.maxHp <= TUNE.phases[e.phase]) {
    e.phase++;
    const sealed = e.phaseSealed;
    e.phaseSealed = false;
    emit(w, { type: 'bossPhase', uid: e.uid, enemy: e.kind, phase: e.phase, sealed });
    if (sealed) continue;
    if (e.phase === 1) {
      // 호위를 부른다
      const esc = ESCORT[e.kind];
      if (esc) {
        const [kind, n] = esc;
        const hp = e.mult * (1 + HP_GROWTH * Math.max(0, e.wave));
        for (let j = 0; j < n; j++) {
          const c = spawnEnemy(w, kind, e.route, { wave: e.wave, hp, leg: e.leg, d: Math.max(0, e.d - 1.2 * (j + 1)) });
          c.nodeDone = false;
        }
        if (e.wave >= 0) w.waves.live[e.wave] += n;
      }
    } else {
      // 빨라지고, 곁의 수호자를 밀어낸다: 그 자리에 멈춰 선 채 힘을 잃고, 돌아오면 가던 길을 잇는다
      // (날아가던 수호자를 목적지로 옮기지 않는다: 화면에서 순간 이동하지 않게)
      e.boostT = 15;
      e.boostK = 1.4;
      const at = enemyVec(w, e, vec());
      const cosK = cosDeg(TUNE.knock);
      for (const g of w.guardians) {
        if (g.away > 0 || dot(guardianVec(w, g, vec()), at) < cosK) continue;
        g.away = TUNE.away * gBonus(w, g.id).recover;
        g.next = -1;
        emit(w, { type: 'away', guardian: g.id, time: round1(g.away) });
      }
    }
  }
}

// ───────── 대응 시설 ─────────

function supportTarget(w: DefWorld, ctx: Ctx, ref: FacRef, primary: number): number {
  let best = -1, bestScore = -1, bestDistance = Infinity;
  for (let i = 0; i < ctx.n; i++) {
    const enemy = w.enemies[i];
    if (i === primary || enemy.dead || !ctx.vis[i] || dot(ref.v, ctx.pos[i]) < ref.cosR) continue;
    const score = Number(enemy.hold > 0) + Number(ctx.watchSource[i] >= 0);
    const distance = remaining(w, enemy);
    if (score > bestScore || (score === bestScore && distance < bestDistance)) {
      best = i;
      bestScore = score;
      bestDistance = distance;
    }
  }
  if (best >= 0) return best;
  return w.enemies[primary].dead ? -1 : primary;
}

function actFacilities(w: DefWorld, ctx: Ctx, dt: number): void {
  for (const ref of ctx.fac) {
    if (!ref.ok || ref.f.kind !== 'respond') continue;
    const f = ref.f;
    // 쉬던 팀(막 지었거나 지난 틱에 표적이 없던 팀)은 바로 쏘되, 쉰 시간을 사격으로 쌓아 두지 않는다
    const idle = f.cd <= 1e-9;
    f.cd -= dt;
    if (f.cd > 1e-9) continue;
    // 표적: 보이는 것 가운데 목표에 가장 가까운 것
    let best = -1;
    let bestRem = 1e9;
    for (let i = 0; i < ctx.n; i++) {
      const e = w.enemies[i];
      if (e.dead || !ctx.vis[i] || dot(ref.v, ctx.pos[i]) < ref.cosR) continue;
      const rem = remaining(w, e);
      const priority = ref.st.heavyFirst && best >= 0 ? e.maxHp - w.enemies[best].maxHp : 0;
      if (priority > 0 || (priority === 0 && rem < bestRem)) {
        best = i;
        bestRem = rem;
      }
    }
    if (best < 0) {
      f.cd = 0;
      continue;
    }
    const st = ref.st;
    // 틱 사이에 남은 몫을 다음 사격으로 넘긴다: 초당 1.3회가 틱(0.1초) 단위로 깎여 1.25회가 되지 않게
    f.cd = (idle ? 0 : f.cd) + 1 / Math.max(0.05, (st.rate ?? 1) * ref.rate);
    const e = w.enemies[best];
    const at = ctx.pos[best];
    const dmg = (st.dmg ?? 0) * ref.power;
    const { lat, lon } = llOf(at);
    const fireContact = (i: number) => {
      const watch = ctx.byKey.get(ctx.watchSource[i])?.st;
      return { watchSource: ctx.watchSource[i],
        thermalFocus: !!watch?.camoMark && (!!watch.extraMark || !!(traitsOf(w.enemies[i]) & TRAIT_BIT.camo)) };
    };
    const burst = st.splash ? { targets: [] as number[], visible: [] as { uid: number; lat: number; lon: number }[] } : null;
    if (burst && st.splash) {
      const edge = cosDeg(st.splash);
      for (let i = 0; i < ctx.n; i++) {
        const other = w.enemies[i];
        if (i === best || other.dead || dot(at, ctx.pos[i]) < edge) continue;
        burst.targets.push(i);
        if (ctx.vis[i]) burst.visible.push({ uid: other.uid, ...llOf(ctx.pos[i]) });
      }
    }
    emit(w, { type: 'fire', region: w.regions[ref.ri].id, site: ref.si, uid: e.uid, lat, lon, splash: st.splash ?? 0,
      ...(burst && { splashContacts: burst.visible }), ...fireContact(best) });
    const support = st.supportEvery && !f.supportIn ? supportTarget(w, ctx, ref, best) : -1;
    hurt(w, e, support >= 0 ? dmg * (1 - MOBILE_SUPPORT_SHARE) : dmg, ctx.bigK[best], ctx.mark[best], f, ctx.nm);
    if (st.supportEvery) {
      // Splitting this volley changes which enemies are hit without adding a second damage bonus.
      if (support >= 0 && !w.enemies[support].dead) {
        const target = w.enemies[support];
        emit(w, { type: 'fire', region: w.regions[ref.ri].id, site: ref.si, uid: target.uid,
          ...llOf(ctx.pos[support]), splash: 0, support: true, ...fireContact(support) });
        hurt(w, target, dmg * MOBILE_SUPPORT_SHARE, ctx.bigK[support], ctx.mark[support], f, ctx.nm);
        f.supportIn = st.supportEvery - 1;
      } else if (f.supportIn) {
        f.supportIn = Math.min(f.supportIn, st.supportEvery - 1) - 1;
      }
    }
    if (st.chain) {
      let secondary = -1;
      let nearest = cosDeg(6);
      for (let i = 0; i < ctx.n; i++) {
        if (i === best || w.enemies[i].dead || !ctx.vis[i]) continue;
        const proximity = dot(at, ctx.pos[i]);
        if (proximity > nearest) { nearest = proximity; secondary = i; }
      }
      if (secondary >= 0) {
        const next = w.enemies[secondary];
        emit(w, { type: 'fire', region: w.regions[ref.ri].id, site: ref.si, uid: next.uid, ...llOf(ctx.pos[secondary]), from: { lat, lon }, splash: 0, ...fireContact(secondary) });
        hurt(w, next, dmg * st.chain, ctx.bigK[secondary], ctx.mark[secondary], f, ctx.nm);
      }
    }
    // 범위 안의 위장 적도 피해를 받지만 감시로 드러난 적만 적중 표시를 남긴다.
    if (burst) for (const i of burst.targets) hurt(w, w.enemies[i], dmg * 0.6, ctx.bigK[i], ctx.mark[i], f, ctx.nm);
  }
}

// ───────── 정리 · 승패 ─────────

function cleanup(w: DefWorld, ctx: Ctx): void {
  if (w.enemies.some((e) => e.dead)) w.enemies = w.enemies.filter((e) => !e.dead);
  const ws = w.waves;
  for (let i = 0; i < ws.started; i++) {
    if (ws.done[i] || ws.live[i] > 0) continue;
    if (ws.queue.some((q) => q.wave === i)) continue;
    ws.done[i] = true;
    const clean = ws.leaks[i] === 0;
    const got = gainBudget(w, TUNE.clearBase + TUNE.clearPer * (i + 1), 'clear');
    // 회복 시설: 예산을 보태고 신뢰를 되살린다
    const p = w.cfg.bonus.power.recover;
    for (const r of w.regions)
      for (const f of r.sites) {
        if (!f || f.kind !== 'recover') continue;
        const st = facStats(f);
        if (st.payout) gainBudget(w, st.payout * p * ctx.nm.recoverPay, 'facility');
        if (st.mend) gainTrust(w, st.mend * p);
      }
    if (clean) {
      w.stats.clean++;
      if (ctx.nm.cleanTrust) gainTrust(w, ctx.nm.cleanTrust);
    }
    emit(w, { type: 'waveClear', wave: i + 1, clean, bonus: Math.round(got) });
    // 도시 방어막이 다시 가득 찬다
    const cap = domeMaxOf(w);
    const geo = geoOf(w);
    w.dome.forEach((n, ri) => {
      if (!geo.isTarget[ri] || n >= cap) return;
      w.dome[ri] = cap;
      emit(w, { type: 'domeUp', region: w.regions[ri].id, n: cap });
    });
  }
}

function checkEnd(w: DefWorld): void {
  if (w.ended) return;
  if (w.trust <= 1e-9) {
    w.trust = 0;
    finish(w, false, 'trust');
    return;
  }
  if (w.cfg.noWaves) return;
  const ws = w.waves;
  if (ws.started >= levelOf(w).waves.length && !ws.queue.length && ws.done.every((d) => d) && !w.enemies.length) finish(w, true, 'clear');
}

function finish(w: DefWorld, win: boolean, reason: 'clear' | 'trust'): void {
  w.ended = { win, reason, time: w.time };
  w.norms.offer = null;
  w.norms.queued = 0;
  w.combat.offer = null;
  emit(w, { type: 'end', win, reason, stars: win ? starsFor(shownTrust(w.trust)) : 0 });
}

// ───────── 사건 꺼내기 ─────────

/** seq 보다 새 사건 (지우지 않는다: 소리·효과가 따로 읽어도 된다) */
export function eventsSince(w: DefWorld, seq: number): DefWorld['events'] {
  if (!w.events.length || w.events[w.events.length - 1].seq <= seq) return [];
  let i = w.events.length - 1;
  while (i > 0 && w.events[i - 1].seq > seq) i--;
  return w.events.slice(i);
}

/** 쌓인 사건을 모두 꺼내고 비운다 */
export function drainEvents(w: DefWorld): DefWorld['events'] {
  const out = w.events;
  w.events = [];
  return out;
}

/** 지금 상태로 새로 잰 계산 (화면·명령·봇용, 판을 바꾸지 않는다) */
export function ctxOf(w: DefWorld): Ctx {
  return prepare(w, geoOf(w), false);
}
