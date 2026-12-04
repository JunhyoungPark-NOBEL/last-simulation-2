import type { LinkKind } from '@lr/sim-core';
import {
  buildBlock,
  callBlock,
  cardBlock,
  earlyBonus,
  guardianRegion,
  leaderBlock,
  regionIndex,
  reliefLack,
  sellValue,
  skillBlock,
  upgradeBlock,
} from './commands';
import type { RegionRef } from './commands';
import { CARDS, ENEMIES, FACILITIES, FACILITY_IDS, GUARDIAN_DEFS, GUARDIAN_FX, NORM_FX, TICK, TRAIT_BIT, TUNE, traitList } from './data';
import { LEADER } from './leaders';
import { availableCheckpoint, checkpointDistance, checkpointForSite, checkpointKey, checkpointSite, facilityKey, regionCheckpoints } from './checkpoint';
import { FACILITY_MODELS, facilityModel, modelLevel } from './facilityModels';
import { CHAPTERS, LEVEL } from './levels';
import { MAP_REGIONS, cosDeg, dot, latLonOf, levelGeo, slerpInto } from './map';
import type { Vec } from './map';
import {
  alphaOf,
  clamp,
  ctxOf,
  enemyVec,
  gBonus,
  guardianVec,
  levelMods,
  levelOf,
  llOf,
  normMods,
  shownTrust,
  starsFor,
  stepCost,
  traitsOf,
} from './sim';
import type { NormMods } from './sim';
import { combatPaused } from './combat';
import {
  CARD_NAME,
  ENEMY_NAME,
  FACILITY_DESC,
  FACILITY_NAME,
  FACILITY_ROLE,
  GUARDIAN_AURA,
  GUARDIAN_NAME,
  MOD_DESC,
  MOD_NAME,
  NORM_GOOD,
  NORM_NAME,
  SKILL_DESC,
  SKILL_NAME,
  TRAIT_DESC,
  TRAIT_NAME,
  cardDesc,
  facilityLevelLine,
  josa,
  leaderBlockText,
  leaderDesc,
  normCost,
} from './text';
import type {
  CardId,
  CardKind,
  DefEnd,
  DefWorld,
  EnemyId,
  FacLevel,
  FacilityId,
  GuardianId,
  LeaderEffectId,
  ModId,
  NormId,
  Reason,
  TraitId,
} from './types';

/**
 * 화면이 읽는 값. 판을 바꾸지 않는다.
 * 매 프레임 불러도 되는 것: defHud · enemyViews · guardianViews (가볍다).
 * 시설이 바뀌거나 수호자가 움직일 때 부르면 되는 것: siteViews (사거리에 수호자 주변 효과가 들어간다) · siteOptions.
 * 웨이브가 바뀔 때: forecast (길 · 발원별로 나눈 것도 준다). 판이 끝나면: lostWave.
 * 레벨마다 한 번: levelMapView · levelInfo.
 * 위도·경도는 도 단위다. 어떤 투영(d3-geo 등)으로 그려도 된다. 위협·수호자의 위치는 반올림하지 않는다 (보간이 계단지지 않게).
 * 설명 글의 수치는 이 판의 강화·규범을 반영한다 (아래 '강화를 반영한 글').
 */

// ───────── 강화를 반영한 글 ─────────
// text.ts 의 글은 강화가 없을 때의 수치로 만든다. 판 화면은 지금 판의 수치를 보여 줘야 강화의 보람이 보인다.
// 보이는 수치가 강화 없을 때와 같으면 text.ts 의 글을 그대로 쓰고, 달라질 때만 같은 꼴의 글에 지금 판의 수치를 넣는다.

const pct = (x: number): string => `${Math.round(x * 100)}%`;
/** 0.1 단위 (끝의 .0 은 붙지 않는다) */
const num1 = (x: number): string => String(Math.round(x * 10) / 10);
/** 0.01 단위 (공격 속도: 1.25 · 1.3 · 1.4 가 그대로 보인다) */
const num2 = (x: number): string => String(Math.round(x * 100) / 100);

/** make(지금 판) 이 make(강화 없음) 과 같으면 기본 글(base), 아니면 make(지금 판) */
function withBonus<K>(base: string, make: (k: K) => string, now: K, none: K): string {
  const s = make(now);
  return s === make(none) ? base : s;
}

interface GuardianK {
  /** 수호자 세기 (강화) */
  p: number;
  /** 신뢰를 되찾는 배율 (강화) */
  trust: number;
}

/** 수호자 기술 설명 (수치는 sim 과 commands 의 계산 그대로) */
function skillLine(id: GuardianId, k: GuardianK): string {
  const F = GUARDIAN_FX;
  switch (id) {
    case 'epi':
      return `주변 위협을 ${F.epiTime}초 동안 드러내고, 피해를 ${pct(F.epiMark * k.p)} 더 받게 합니다.`;
    case 'neg':
      return `가까운 위협을 ${num1(F.negStun * k.p)}초 멈춥니다. 전쟁 위협은 더 오래 멈춥니다.`;
    case 'earth':
      return `${F.earthTime}초 동안 모든 시설의 사거리가 ${pct(F.earthRangeK * k.p)} 늘어납니다.`;
    case 'orbit':
      return `가장 큰 위협 하나에 피해 ${josa(String(Math.round(F.orbitDmg * k.p)), '을/를')} 줍니다.`;
    case 'align':
      return `주변 AI 위협을 ${num1(F.alignStun * k.p)}초 멈춥니다.`;
    case 'comm': {
      const lose = pct(1 - Math.min(0.9, F.commShield * k.p));
      return `${F.commTime}초 동안 위협을 놓쳐도 신뢰를 ${lose === '50%' ? '절반' : lose}만 잃습니다.`;
    }
    case 'sys':
      return `멈춘 시설을 모두 되살립니다. ${F.sysTime}초 동안 시설이 멈추지 않고, 대응팀 공격이 ${pct(F.sysRate * k.p)} 빨라집니다.`;
    case 'rescue':
      return `신뢰를 ${num1(F.rescueTrust * k.p * k.trust)} 되찾습니다.`;
  }
}

/** 수호자 주변에 늘 걸리는 효과 (총동원 같은 잠깐의 효과는 빼고, 상한은 sim 그대로) */
function auraLine(id: GuardianId, p: number): string {
  const F = GUARDIAN_FX;
  switch (id) {
    case 'epi':
      return `가까운 역병 위협이 ${pct(Math.min(0.6, F.epiSlow * p))} 느려집니다.`;
    case 'neg':
      return `주변 전쟁 위협이 ${pct(Math.min(0.6, F.negSlow * p))} 느려집니다.`;
    case 'earth':
      return `주변 시설 사거리 +${pct(F.earthRange * p)}`;
    case 'orbit':
      return `주변 대형 위협이 받는 피해 +${pct(F.orbitBig * p)}`;
    case 'align':
      return `가까운 AI 위협을 드러내고 ${pct(Math.min(0.6, F.alignSlow * p))} 느리게 합니다.`;
    case 'comm':
      return `주변 대응팀의 공격이 ${pct(F.commRate * p)} 빨라집니다.`;
    case 'sys':
      return `주변 시설이 멈추는 시간 −${pct(Math.min(1, F.sysJam * p))}`;
    case 'rescue':
      return `가까운 권역에서 위협을 놓쳐도 신뢰를 ${pct(Math.min(0.8, F.rescueLeak * p))} 덜 잃습니다.`;
  }
}

interface IncomeK {
  /** 예산 수입 배율 (강화) */
  income: number;
  /** 신뢰를 되찾는 배율 (강화) */
  trust: number;
}

/** 규범의 좋은 점. 강화가 바꾸는 것은 비상 예비비(수입)와 시민 숙의(신뢰)뿐이다 */
function normGoodLine(id: NormId, k: IncomeK): string {
  if (id === 'reserve') return `예산 ${josa(String(Math.round(NORM_FX.reserve * k.income)), '을/를')} 바로 받습니다.`;
  if (id === 'assembly') return `하나도 놓치지 않고 넘긴 웨이브마다 신뢰 ${josa(num1(NORM_FX.assemblyTrust * k.trust), '을/를')} 되찾습니다.`;
  return NORM_GOOD[id];
}

// 지도자 능력 설명은 text.ts 의 leaderDesc 가 세기 · 수입 배율을 받아 만든다 (leaderView)

interface FacilityK extends IncomeK {
  /** 위력 배율 (강화 × 규범: 대응 훈련 · 입국 검역) */
  power: number;
  /** 대응팀 공격 속도 배율 (강화) */
  rate: number;
}

const FAC_NONE: FacilityK = { power: 1, rate: 1, income: 1, trust: 1 };

/** 시설 한 단계의 한 줄 (그 단계에서 무엇이 되는지, 수치는 sim 의 계산 그대로) */
function facilityLine(kind: FacilityId, st: FacLevel, k: FacilityK): string {
  switch (kind) {
    case 'detect': {
      const mark = `위협이 받는 피해 +${pct((st.mark ?? 0) * k.power + (st.extraMark ?? 0))}`;
      return st.guard ? `${mark}, 주변 시설이 멈추지 않습니다.` : mark;
    }
    case 'block': {
      const hold = num1((st.hold ?? 0) * k.power);
      return st.catchAll ? `${hold}초 붙잡기, 검문을 피하는 위협도 붙잡습니다.` : `${hold}초 붙잡기, 한 번에 ${st.cap}개까지`;
    }
    case 'respond': {
      const dmg = num1((st.dmg ?? 0) * k.power);
      return st.splash ? `피해 ${dmg}, 주변 위협까지 함께 맞힙니다.` : `피해 ${dmg}, 초당 ${num2((st.rate ?? 1) * k.rate)}회`;
    }
    case 'recover': {
      const pay = Math.round((st.payout ?? 0) * k.power * k.income);
      return st.mend ? `웨이브마다 예산 ${pay}, 신뢰 ${num1((st.mend ?? 0) * k.power * k.trust)}` : `웨이브마다 예산 ${pay}`;
    }
  }
}

/** 시설 갈래의 지금 배율 (sim 의 baseCtx 와 같은 계산. 수호자 주변 효과 · 잠깐의 효과는 빼고) */
function facilityK(w: DefWorld, kind: FacilityId, nm: NormMods): FacilityK {
  const b = w.cfg.bonus;
  const norm = kind === 'respond' ? nm.respond : kind === 'block' ? nm.hold : 1;
  return { power: b.power[kind] * norm, rate: b.rate, income: b.income * (kind === 'recover' ? nm.recoverPay : 1), trust: b.trust };
}

function facilityText(w: DefWorld, kind: FacilityId, level: 1 | 2 | 3, nm: NormMods): string {
  const st = modelLevel(w.cfg.bonus, kind, level, kind === 'recover' ? 0 : nm.modelRanks[kind]);
  if (st !== FACILITIES[kind].levels[level - 1]) return facilityLine(kind, st, facilityK(w, kind, nm));
  return withBonus(facilityLevelLine(kind, level), (k: FacilityK) => facilityLine(kind, st, k), facilityK(w, kind, nm), FAC_NONE);
}

function facilityCopy(w: DefWorld, kind: FacilityId) {
  const id = facilityModel(w.cfg.bonus, kind);
  return id ? FACILITY_MODELS[id] : { name: FACILITY_NAME[kind], detail: FACILITY_DESC[kind] };
}

// ───────── 머리 표시 (HUD) ─────────

export interface DefHud {
  budget: number;
  /** 신뢰 (화면에 보이는 정수: 반올림, 살아 있으면 1 이상). 별도 이 값으로 매긴다 */
  trust: number;
  trustMax: number;
  /** 지금 끝나면 받을 별 (이겼을 때 기준) */
  stars: 0 | 1 | 2 | 3;
  /** 시작한 웨이브 수 (화면: '웨이브 3/10') */
  wave: number;
  waves: number;
  /** 다음 웨이브까지 남은 초 (-1 = 오는 중이거나 남은 웨이브 없음) */
  nextIn: number;
  countFrom: number;
  /** 지금 앞당기면 받는 예산 */
  early: number;
  canCall: boolean;
  /** 규범을 고르는 중 (판이 멈춰 있다) */
  picking: boolean;
  ended: DefEnd | null;
  hard: boolean;
  time: number;
  /** 보이는 위협 수 */
  visible: number;
  bossAlive: boolean;
}

export function defHud(w: DefWorld): DefHud {
  let bossAlive = false;
  for (const e of w.enemies) if (!e.dead && ENEMIES[e.kind].boss) bossAlive = true;
  const ctx = ctxOf(w);
  let visible = 0;
  for (let i = 0; i < ctx.n; i++) if (ctx.vis[i] && !w.enemies[i].dead) visible++;
  const trust = shownTrust(w.trust);
  return {
    budget: Math.floor(w.budget),
    trust,
    trustMax: w.trustMax,
    stars: w.ended && !w.ended.win ? 0 : starsFor(trust),
    wave: w.waves.started,
    waves: levelOf(w).waves.length,
    nextIn: w.waves.nextIn > 0 ? Math.round(w.waves.nextIn * 10) / 10 : -1,
    countFrom: w.waves.countFrom,
    early: Math.floor(earlyBonus(w)),
    canCall: callBlock(w) === null,
    picking: combatPaused(w),
    ended: w.ended,
    hard: w.cfg.hard,
    time: w.time,
    visible,
    bossAlive,
  };
}

// ───────── 지도 (레벨마다 한 번) ─────────

export interface MapPoint {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

export interface LevelMapView {
  level: string;
  /** 처음 화면의 중심. 이 경도의 반대편에서 잘라도 길이 끊기지 않는다 */
  view: { lon: number; lat: number };
  sources: MapPoint[];
  regions: Array<MapPoint & { target: boolean; sites: Array<{ lat: number; lon: number }> }>;
  routes: Array<{
    /** 발원 → 목표 */
    nodes: MapPoint[];
    /** 구간마다 쓸 수 있는 길 종류 (land · sea · air) */
    kinds: LinkKind[][];
    /** 대원을 따라 2도 간격으로 찍은 점 [위도, 경도] (d3 없이 그릴 때) */
    points: Array<[number, number]>;
  }>;
}

const mapCache = new Map<string, LevelMapView>();

export function levelMapView(levelId: string): LevelMapView {
  const hit = mapCache.get(levelId);
  if (hit) return hit;
  const geo = levelGeo(levelId);
  const pt = (m: number): MapPoint => ({ id: MAP_REGIONS[m].id, name: MAP_REGIONS[m].name, lat: MAP_REGIONS[m].lat, lon: MAP_REGIONS[m].lon });
  const view: LevelMapView = {
    level: levelId,
    view: geo.map.view,
    sources: geo.src.map(pt),
    regions: geo.wr.map((m, i) => ({
      ...pt(m),
      target: geo.isTarget[i],
      sites: geo.sites[i].map((s) => ({ lat: Math.round(s.lat * 100) / 100, lon: Math.round(s.lon * 100) / 100 })),
    })),
    routes: geo.routes.map((r) => {
      const points: Array<[number, number]> = [];
      r.legs.forEach((leg, j) => {
        const n = Math.max(1, Math.ceil(leg.len / 2));
        for (let q = j === 0 ? 0 : 1; q <= n; q++) {
          const p = llOf(slerpInto(leg.A, leg.B, leg.om, leg.so, q / n, [0, 0, 0]));
          points.push([p.lat, p.lon]);
        }
      });
      return { nodes: r.nodes.map(pt), kinds: r.legs.map((l) => l.kinds), points };
    }),
  };
  mapCache.set(levelId, view);
  return view;
}

// ───────── 건설 자리 ─────────

export interface SiteView {
  region: string;
  ri: number;
  site: number;
  road?: number;
  lat: number;
  lon: number;
  facility: null | {
    kind: FacilityId;
    name: string;
    level: 1 | 2 | 3;
    /** 사거리 (도, 강화·규범·수호자 주변 효과(지구시스템 과학자) 반영. 정밀 관측 같은 잠깐의 효과는 빼고) */
    range: number;
    stunned: boolean;
    kills: number;
  };
}

/**
 * 이 자리에 kind 시설 level 단계가 있다면 쓸 사거리 (도, 0.1 단위). 회복 시설은 0.
 * sim 의 baseCtx 와 같은 계산이다: 강화 · 규범(검사 확대) · 수호자 주변 효과(지구시스템 과학자, 총동원으로 세진 몫 포함)를 넣고,
 * 정밀 관측 같은 잠깐의 효과는 뺀다. 그래서 지은 뒤 siteViews 가 주는 사거리와 같다 (짓기 · 강화 미리 보기).
 */
function rangeAt(w: DefWorld, ri: number, si: number, kind: FacilityId, level: 1 | 2 | 3, nm: NormMods): number {
  const st = modelLevel(w.cfg.bonus, kind, level, kind === 'recover' ? 0 : nm.modelRanks[kind]);
  if (!(st.range > 0)) return 0;
  const geo = levelGeo(w.cfg.level);
  const checkpoint = kind === 'block' ? checkpointForSite(w, ri, si, nm.modelRanks.block) ?? availableCheckpoint(w, ri, nm.modelRanks.block) : undefined;
  const at = checkpoint?.v ?? geo.sites[ri]?.[si]?.v;
  let rangeK = 1;
  if (at) {
    const cosAura = cosDeg(TUNE.aura);
    const p: Vec = [0, 0, 0];
    for (const g of w.guardians) {
      if (g.id !== 'earth' || g.away > 0 || dot(guardianVec(w, g, p), at) < cosAura) continue;
      const k = gBonus(w, g.id).power * (w.fx.aura.t > 0 ? 1 + w.fx.aura.k : 1);
      rangeK *= 1 + GUARDIAN_FX.earthRange * k;
    }
  }
  let r = st.range * w.cfg.bonus.range[kind] * rangeK;
  if (kind === 'detect') r *= nm.detectRange;
  return Math.round(r * 10) / 10;
}

export function siteViews(w: DefWorld): SiteView[] {
  const geo = levelGeo(w.cfg.level);
  // 지은 시설의 사거리는 sim 이 쓰는 값 그대로 (수호자 주변 효과 포함), 정밀 관측의 잠깐 늘어난 몫만 뺀다
  const ctx = ctxOf(w);
  const fxRange = w.fx.range.t > 0 ? 1 + w.fx.range.k : 1;
  const out: SiteView[] = [];
  w.regions.forEach((reg, ri) => {
    const count = geo.sites[ri].length + regionCheckpoints(geo, 0, ri).length;
    for (let si = 0; si < count; si++) {
      const f = reg.sites[si];
      const line = checkpointForSite(w, ri, si, ctx.nm.modelRanks.block);
      if (line && checkpointSite(w, ri, line.key) !== si) continue;
      const s = line?.at ?? geo.sites[ri][si];
      const ref = ctx.byKey.get(facilityKey(ri, si));
      const range = f && ref ? Math.round((ref.range / fxRange) * 10) / 10 : f ? rangeAt(w, ri, si, f.kind, f.level, ctx.nm) : 0;
      out.push({
        region: reg.id,
        ri,
        site: si,
        road: line?.key,
        lat: s.lat,
        lon: s.lon,
        facility: f ? { kind: f.kind, name: facilityCopy(w, f.kind).name, level: f.level, range, stunned: f.stun > 0, kills: f.kills } : null,
      });
    }
  });
  return out;
}

export interface BuildOption {
  kind: FacilityId;
  name: string;
  role: string;
  desc: string;
  cost: number;
  /** 이 자리에 지으면 쓸 사거리 (도, 회복 시설은 0). 지은 뒤 siteViews 의 사거리와 같은 셈이다 (수호자 주변 효과 포함) */
  range: number;
  ok: boolean;
  reason: Reason | null;
}

export interface SiteOptions {
  region: string;
  site: number;
  /** 빈 자리: 지을 수 있는 시설 넷 */
  build: BuildOption[] | null;
  /** 지은 자리: 지금 시설 (line 의 수치는 강화·규범 반영, range 는 siteViews 와 같은 사거리) */
  facility: null | { kind: FacilityId; name: string; level: 1 | 2 | 3; line: string; range: number };
  /** 다음 단계 (range 는 올린 뒤의 사거리, 지금 조건 그대로) */
  upgrade: null | { level: 2 | 3; cost: number; line: string; ok: boolean; reason: Reason | null; range: number };
  sell: null | { value: number };
}

/** 자리를 눌렀을 때 보여 줄 것 (빈 자리면 짓기, 지은 자리면 올리기 · 팔기) */
export function siteOptions(w: DefWorld, region: RegionRef, site: number): SiteOptions | null {
  const ri = regionIndex(w, region);
  if (ri < 0 || !Number.isInteger(site) || site < 0 || (site >= w.regions[ri].sites.length && !checkpointForSite(w, ri, site))) return null;
  const f = w.regions[ri].sites[site];
  const nm = normMods(w);
  const base = { region: w.regions[ri].id, site };
  if (!f)
    return {
      ...base,
      build: (site < levelGeo(w.cfg.level).sites[ri].length ? FACILITY_IDS : ['block'] as FacilityId[]).map((kind) => {
        const reason = buildBlock(w, ri, site, kind);
        return {
          kind,
          name: facilityCopy(w, kind).name,
          role: FACILITY_ROLE[kind],
          desc: facilityCopy(w, kind).detail,
          cost: stepCost(w, kind, 1, nm),
          range: rangeAt(w, ri, site, kind, 1, nm),
          ok: reason === null,
          reason,
        };
      }),
      facility: null,
      upgrade: null,
      sell: null,
    };
  const next = f.level < 3 ? ((f.level + 1) as 2 | 3) : null;
  const reason = next ? upgradeBlock(w, ri, site) : null;
  return {
    ...base,
    build: null,
    facility: { kind: f.kind, name: facilityCopy(w, f.kind).name, level: f.level, line: facilityText(w, f.kind, f.level, nm), range: rangeAt(w, ri, site, f.kind, f.level, nm) },
    upgrade: next
      ? { level: next, cost: stepCost(w, f.kind, next, nm), line: facilityText(w, f.kind, next, nm), ok: reason === null, reason, range: rangeAt(w, ri, site, f.kind, next, nm) }
      : null,
    sell: { value: sellValue(f) },
  };
}

// ───────── 위협 (매 프레임) ─────────

export interface EnemyView {
  uid: number;
  kind: EnemyId;
  lat: number;
  lon: number;
  /** 남은 체력 0..1 */
  hp: number;
  boss: boolean;
  big: boolean;
  /** 숨어 있다가 드러난 것 (위장 성질이 있는데 보인다) */
  revealed: boolean;
  tracked: boolean;
  traceLeft: number;
  thermal: boolean;
  visible: boolean;
  sealed: boolean;
  held: boolean;
  holdLeft: number;
  /** An upstream gate holding this visible enemy, or -1. */
  gateLine: number;
  checkpointSlow: number;
  stunned: boolean;
  marked: boolean;
  /** Within the mark radius of a functioning watch station. */
  detected: boolean;
  watchSource: number;
  /** 보스 국면 0..2 (보스가 아니면 0). 체력이 TUNE.phases 의 문턱을 지날 때마다 하나씩 오른다 */
  phase: number;
  /** 다음 국면의 능력을 보스 봉쇄로 막아 두었다 (보스가 아니면 false) */
  phaseSealed: boolean;
}

/**
 * 위협의 위치. alpha 는 지난 틱부터 흐른 비율 (기본: alphaOf(w)) — 화면을 60fps 로 부드럽게 그린다.
 * 위도·경도는 반올림하지 않는다 (틱 사이를 보간해도 계단지지 않게).
 * 보이지 않는 위협은 빼고 준다 (all 이면 모두).
 */
export function enemyViews(w: DefWorld, alpha = alphaOf(w), all = false): EnemyView[] {
  return enemiesInView(ctxOf(w), alpha, all);
}

/** The map can read the enemies and facility fields from the same tick. */
export function enemiesInView(ctx: ReturnType<typeof ctxOf>, alpha: number, all = false): EnemyView[] {
  const w = ctx.w;
  const out: EnemyView[] = [];
  const p: [number, number, number] = [0, 0, 0];
  const ahead = clamp(alpha, 0, 1) * TICK;
  for (let i = 0; i < ctx.n; i++) {
    const e = w.enemies[i];
    if (e.dead) continue;
    const vis = ctx.vis[i];
    if (!vis && !all) continue;
    const ll = latLonOf(enemyVec(w, e, p, ahead));
    const tr = traitsOf(e);
    const boss = !!ENEMIES[e.kind].boss;
    let gateLine = -1;
    if (e.hold > 0) {
      const route = levelGeo(w.cfg.level).routes[e.route];
      if (Math.abs(e.d - checkpointDistance(route.legs[e.leg].len, ctx.nm.modelRanks.block)) < .001) {
        gateLine = checkpointKey(route.nodes[e.leg], route.nodes[e.leg + 1]);
      }
    }
    out.push({
      uid: e.uid,
      kind: e.kind,
      lat: ll.lat,
      lon: ll.lon,
      hp: clamp(e.hp / e.maxHp, 0, 1),
      boss,
      big: (tr & TRAIT_BIT.big) !== 0,
      revealed: vis && (tr & TRAIT_BIT.camo) !== 0,
      tracked: (e.tracked ?? 0) > 0,
      traceLeft: e.tracked ?? 0,
      thermal: (tr & TRAIT_BIT.camo) !== 0 && ctx.mark[i] > 0 && facilityModel(w.cfg.bonus, 'detect') === 'thermalCam',
      visible: vis,
      sealed: e.seal > 0,
      held: e.hold > 0,
      holdLeft: e.hold,
      gateLine,
      checkpointSlow: ctx.checkpointSlow[i],
      stunned: e.stun > 0,
      marked: e.markT > 0 || ctx.mark[i] > 0,
      detected: ctx.mark[i] > 0,
      watchSource: ctx.watchSource[i],
      phase: boss ? e.phase : 0,
      phaseSealed: boss && e.phaseSealed,
    });
  }
  return out;
}

// ───────── 수호자 (매 프레임) ─────────

/** 수호자가 가는 권역 (권역 중심의 위도 · 경도) */
export interface GuardianStop {
  region: string;
  /** 권역 번호 (siteViews 의 ri 와 같다) */
  ri: number;
  lat: number;
  lon: number;
}

export interface GuardianView {
  id: GuardianId;
  name: string;
  lat: number;
  lon: number;
  /** 가장 가까운 권역 id */
  region: string;
  moving: boolean;
  /**
   * 가는 권역 (서 있으면 null). 날아가는 중에 목적지를 바꿨으면 마지막 목적지다.
   * 손발이 묶인 동안에도 남아 있다: 풀리면 그대로 이어 간다.
   */
  dest: GuardianStop | null;
  /** 마지막 목적지에 앞서 먼저 닿는 권역 (날아가는 중에 목적지를 바꿨을 때만, 아니면 null) */
  via: GuardianStop | null;
  /** 주변 효과가 닿는 반경 (도). 손발이 묶인 동안(away > 0)에는 효과가 꺼진다 */
  auraRange: number;
  /** 보스에게 손발이 묶여 다시 움직이기까지 (초, 0 = 움직일 수 있음). 묶인 동안에도 그 자리에 있다 */
  away: number;
  cd: number;
  cdMax: number;
  ready: boolean;
  reason: Reason | null;
  skill: string;
  /** 기술 설명 (수치는 이 수호자의 강화 반영) */
  skillDesc: string;
  /** 주변 효과 (수치는 이 수호자의 강화 반영) */
  aura: string;
}

const GUARDIAN_NONE: GuardianK = { p: 1, trust: 1 };

function stopOf(w: DefWorld, ri: number): GuardianStop | null {
  const m = ri >= 0 ? levelGeo(w.cfg.level).wr[ri] : undefined;
  if (m === undefined) return null;
  return { region: w.regions[ri].id, ri, lat: MAP_REGIONS[m].lat, lon: MAP_REGIONS[m].lon };
}

export function guardianViews(w: DefWorld, alpha = alphaOf(w)): GuardianView[] {
  const nm = normMods(w);
  return w.guardians.map((g, gi) => {
    const ll = latLonOf(guardianVec(w, g, [0, 0, 0], clamp(alpha, 0, 1) * TICK));
    const reason = skillBlock(w, gi);
    const gk: GuardianK = { p: gBonus(w, g.id).power, trust: w.cfg.bonus.trust };
    // moveGuardian: 날아가는 중에 새 목적지를 받으면 next 에 두고, 지금 가는 b 에 닿은 뒤 곧장 간다
    const hop = g.b >= 0 && g.next >= 0 && g.next !== g.b;
    return {
      id: g.id,
      name: GUARDIAN_NAME[g.id],
      lat: ll.lat,
      lon: ll.lon,
      region: w.regions[guardianRegion(w, g)].id,
      moving: g.b >= 0 && g.away <= 0,
      dest: g.b < 0 ? null : stopOf(w, hop ? g.next : g.b),
      via: hop ? stopOf(w, g.b) : null,
      auraRange: TUNE.aura,
      away: Math.round(g.away * 10) / 10,
      cd: Math.round(g.cd * 10) / 10,
      cdMax: Math.round(GUARDIAN_DEFS[g.id].cd * gBonus(w, g.id).cooldown * nm.skillCd * 10) / 10,
      ready: reason === null,
      reason,
      skill: SKILL_NAME[g.id],
      skillDesc: withBonus(SKILL_DESC[g.id], (k: GuardianK) => skillLine(g.id, k), gk, GUARDIAN_NONE),
      aura: withBonus(GUARDIAN_AURA[g.id], (k: GuardianK) => auraLine(g.id, k.p), gk, GUARDIAN_NONE),
    };
  });
}

// ───────── 카드 · 규범 · 지도자 ─────────

export interface CardView {
  id: CardId;
  name: string;
  kind: CardKind;
  active: boolean;
  level: number;
  desc: string;
  cd: number;
  cdMax: number;
  ready: boolean;
  reason: Reason | null;
}

export function cardViews(w: DefWorld): CardView[] {
  return w.cards.map((c) => {
    const d = CARDS[c.id];
    const reason = d.active ? cardBlock(w, c.id) : 'passive';
    return {
      id: c.id,
      name: CARD_NAME[c.id],
      kind: d.kind,
      active: d.active,
      level: c.level,
      desc: cardDesc(c.id, c.level),
      cd: Math.round(c.cd * 10) / 10,
      cdMax: d.cd,
      ready: reason === null,
      reason,
    };
  });
}

export interface NormCard {
  id: NormId;
  name: string;
  /** 좋은 점 (수치는 강화 반영: 비상 예비비 · 시민 숙의) */
  good: string;
  /** 대가 (없으면 null) */
  cost: string | null;
}

const INCOME_NONE: IncomeK = { income: 1, trust: 1 };

const normCard = (w: DefWorld, id: NormId): NormCard => ({
  id,
  name: NORM_NAME[id],
  good: withBonus(NORM_GOOD[id], (k: IncomeK) => normGoodLine(id, k), { income: w.cfg.bonus.income, trust: w.cfg.bonus.trust }, INCOME_NONE),
  cost: normCost(id, w.cfg.bonus.normCost),
});

export function normView(w: DefWorld): { offer: NormCard[] | null; picked: NormCard[] } {
  return {
    offer: w.norms.offer ? w.norms.offer.map((id) => normCard(w, id)) : null,
    picked: w.norms.picked.map((id) => normCard(w, id)),
  };
}

export interface LeaderView {
  id: LeaderEffectId;
  name: string;
  /** 능력 설명 (수치는 지도자 세기 · 강화 반영) */
  desc: string;
  cd: number;
  cdMax: number;
  /** 남은 횟수 (횟수 제한이 없으면 null) */
  left: number | null;
  ready: boolean;
  reason: Reason | null;
  /** 버튼이 흐린 까닭 (능력마다 무엇이 없는지 말한다: leaderBlockText). 쓸 수 있으면 null */
  why: string | null;
}

export function leaderView(w: DefWorld): LeaderView | null {
  const id = w.leader.id;
  if (!id) return null;
  const d = LEADER[id];
  const reason = leaderBlock(w);
  const b = w.cfg.bonus;
  return {
    id,
    name: d.name,
    // 세기 1 · 수입 배율 1 이면 LEADER 의 desc 와 같은 글이다
    desc: leaderDesc(id, b.leaderPower, { income: b.income, trust: b.trust }),
    cd: Math.round(w.leader.cd * 10) / 10,
    cdMax: d.cooldown,
    left: d.charges > 0 ? Math.max(0, d.charges - w.leader.used) : null,
    ready: reason === null,
    reason,
    why: reason ? leaderBlockText(id, reason, id === 'relief' ? reliefLack(w) : null) : null,
  };
}

// ───────── 다음 웨이브 · 레벨 안내 ─────────

/** 예보의 한 무리 (같은 위협은 합친 수) */
export interface ForecastGroup {
  kind: EnemyId;
  name: string;
  count: number;
  traits: TraitId[];
}

/** 길 하나로 오는 것 */
export interface ForecastRoute {
  /** 레벨의 길 번호 (levelMapView 의 routes 와 같은 순서) */
  route: number;
  /** 발원 권역 id */
  source: string;
  /** 닿으려는 권역 id (지키는 권역) */
  target: string;
  /** 이 길로 보스가 온다 */
  boss: boolean;
  groups: ForecastGroup[];
}

/** 발원 하나에서 나오는 것 (그 발원의 길을 합친다) */
export interface ForecastSource {
  /** 발원 권역 id (levelMapView 의 sources 에 있다) */
  source: string;
  /** 이번 웨이브가 쓰는 이 발원의 길 번호 */
  routes: number[];
  boss: boolean;
  groups: ForecastGroup[];
}

export interface WaveForecast {
  /** 1부터 */
  wave: number;
  waves: number;
  boss: boolean;
  groups: ForecastGroup[];
  /** 길마다 나눈 것 (이번 웨이브가 쓰는 길만, 길 번호 순). 지도가 어느 길로 오는지 보여 줄 때 쓴다 */
  byRoute: ForecastRoute[];
  /** 발원마다 나눈 것 (이번 웨이브가 쓰는 발원만, levelMapView 의 sources 순) */
  bySource: ForecastSource[];
}

/** 전체 이동 경로 중 이 검문소를 실제로 지나는 무리만 센다. */
export function checkpointTraffic(levelId: string, key: number, upcoming: WaveForecast): number {
  const { routes } = levelGeo(levelId);
  let count = 0;
  for (const { route, groups } of upcoming.byRoute) {
    const { nodes } = routes[route];
    if (nodes.some((to, i) => i > 0 && checkpointKey(nodes[i - 1], to) === key)) {
      for (const group of groups) count += group.count;
    }
  }
  return count;
}

const traitsOfKind = (kind: EnemyId): TraitId[] => traitList(ENEMIES[kind].traits.reduce((m, t) => m | TRAIT_BIT[t], 0));

function groupsOf(by: Map<EnemyId, number>): ForecastGroup[] {
  return [...by].map(([kind, count]) => ({ kind, name: ENEMY_NAME[kind], count, traits: traitsOfKind(kind) }));
}

function addTo(by: Map<EnemyId, number>, kind: EnemyId, n: number): void {
  by.set(kind, (by.get(kind) ?? 0) + n);
}

/**
 * 다음 웨이브 (없으면 null). 같은 위협은 합쳐서. 수는 startWave 가 실제로 내보내는 수와 같다 (물량 공세 · 어려움 반영).
 * byRoute · bySource 는 같은 수를 길 · 발원별로 나눈 것이다 (모두 더하면 groups 와 같다).
 */
export function forecast(w: DefWorld): WaveForecast | null {
  const level = levelOf(w);
  const i = w.waves.started;
  if (i >= level.waves.length) return null;
  const mods = levelMods(level, w.cfg.hard);
  const def = level.waves[i];
  const geo = levelGeo(w.cfg.level);
  const all = new Map<EnemyId, number>();
  const perRoute = new Map<number, Map<EnemyId, number>>();
  for (const [kind, n, route] of def.g) {
    const count = n >= 2 ? Math.max(1, Math.round(n * mods.count)) : n;
    addTo(all, kind, count);
    let m = perRoute.get(route);
    if (!m) perRoute.set(route, (m = new Map()));
    addTo(m, kind, count);
  }
  const hasBoss = (by: Map<EnemyId, number>): boolean => [...by.keys()].some((k) => !!ENEMIES[k].boss);
  const byRoute: ForecastRoute[] = [...perRoute.keys()]
    .sort((a, b) => a - b)
    .map((route) => {
      const r = geo.routes[route];
      const by = perRoute.get(route)!;
      return { route, source: MAP_REGIONS[r.nodes[0]].id, target: w.regions[r.target].id, boss: hasBoss(by), groups: groupsOf(by) };
    });
  const bySource: ForecastSource[] = [];
  for (const m of geo.src) {
    const source = MAP_REGIONS[m].id;
    const mine = byRoute.filter((r) => r.source === source);
    if (!mine.length) continue;
    const by = new Map<EnemyId, number>();
    for (const r of mine) for (const g of r.groups) addTo(by, g.kind, g.count);
    bySource.push({ source, routes: mine.map((r) => r.route), boss: hasBoss(by), groups: groupsOf(by) });
  }
  return {
    wave: i + 1,
    waves: level.waves.length,
    boss: !!def.boss,
    groups: groupsOf(all),
    byRoute,
    bySource,
  };
}

/**
 * 신뢰를 모두 잃은 때 돌던 웨이브 (1부터). 지지 않았으면 null. 결과 글(resultLine)의 '웨이브 N에서'에 쓴다.
 * 앞당겨 불러 웨이브가 겹쳤으면 그때 돌던 것 가운데 가장 늦게 시작한 웨이브다.
 * 이미 넘긴 웨이브는 치지 않는다. 마지막 누출로 비워진 웨이브는 돌던 것으로 친다 (그 틱의 사건에서 안다).
 * 넘긴 웨이브 수(cleared)로 짐작하면 웨이브가 겹치거나 마지막 누출이 웨이브를 비운 판에서 틀린다.
 */
export function lostWave(w: DefWorld): number | null {
  if (!w.ended || w.ended.win) return null;
  const ws = w.waves;
  const end = w.ended.time;
  // 판이 끝난 틱에 넘긴 것으로 처리된 웨이브 (사건은 시간 순으로 쌓인다)
  const lastTick = new Set<number>();
  for (let k = w.events.length - 1; k >= 0 && w.events[k].t >= end; k--) {
    const e = w.events[k];
    if (e.type === 'waveClear') lastTick.add(e.wave);
  }
  let n = 0;
  for (let i = 0; i < ws.started; i++) if (!ws.done[i] || lastTick.has(i + 1)) n = i + 1;
  return n || Math.max(1, Math.min(ws.started, levelOf(w).waves.length));
}

export interface LevelInfo {
  id: string;
  chapter: number;
  chapterName: string;
  index: number;
  name: string;
  line: string;
  waves: number;
  guardians: number;
  boss: boolean;
  traits: Array<{ id: TraitId; name: string; desc: string }>;
  mods: Array<{ id: ModId; name: string; desc: string }>;
  fresh: Array<{ id: EnemyId; name: string }>;
}

/** 레벨 사슬 · 출전 화면의 안내 */
export function levelInfo(id: string): LevelInfo | null {
  const l = LEVEL[id];
  if (!l) return null;
  return {
    id: l.id,
    chapter: l.chapter,
    chapterName: CHAPTERS[l.chapter - 1].name,
    index: l.index,
    name: l.name,
    line: l.line,
    waves: l.waves.length,
    guardians: l.guardians,
    boss: l.boss,
    traits: l.traits.map((t) => ({ id: t, name: TRAIT_NAME[t], desc: TRAIT_DESC[t] })),
    mods: l.mods.filter((m) => m !== 'boss').map((m) => ({ id: m, name: MOD_NAME[m], desc: MOD_DESC[m] })),
    fresh: l.fresh.map((k) => ({ id: k, name: ENEMY_NAME[k] })),
  };
}
