import { NO_BONUS } from './bonus';
import { combatPaused } from './combat';
import { checkpointKey, regionCheckpoints } from './checkpoint';
import type { DefenseBonus, GuardianBonus } from './bonus';
import {
  build,
  callBlock,
  callWaveEarly,
  cardBlock,
  chooseCombatUpgrade,
  chooseNorm,
  leaderBlock,
  moveGuardian,
  playCard,
  skillBlock,
  upgrade,
  useLeader,
  useSkill,
} from './commands';
import { CARDS, ENEMIES, FACILITIES, TRAIT_BIT, TUNE } from './data';
import { cosDeg, dot, slerpInto } from './map';
import type { Vec } from './map';
import { judgeDefense } from './score';
import type { DefVerdict } from './score';
import { createDefense, ctxOf, defTick, geoOf, guardianVec, HP_GROWTH, levelMods, levelOf, normMods, remaining, stepCost, traitsOf } from './sim';
import type { Ctx, NormMods } from './sim';
import type { CombatUpgradeId, DefConfig, DefWorld, FacilityId, GuardianId, NormId } from './types';

/**
 * 길잡이 봇 (밸런스 표와 시험용). 화면에서는 쓰지 않는다.
 *  - 유능한 봇: 길을 따라 '받을 수 있는 피해'를 어림해, 값 대비 가장 많이 늘리는 시설을 짓고 올린다.
 *    수호자는 위협이 몰린 곳으로 보내고, 기술·카드·지도자는 단순한 조건에서 쓴다.
 *  - 가만히 있는 봇(idle): 아무것도 짓지 않는다 (규범만 고른다). 늘 져야 한다.
 *  - 느긋한 봇(casual): 짓는 법은 같지만 3초에 한 번 살피고, 수호자 · 누르는 카드 · 웨이브 앞당기기를 쓰지 않는다.
 * 봇은 명령(commands.ts)만 쓰고 판을 직접 고치지 않는다.
 */

// ───────── 강화 예시 (밸런스 표) ─────────

const fam = (v: number): Record<FacilityId, number> => ({ detect: v, block: v, respond: v, recover: v });
const allG = (g: GuardianBonus): Partial<Record<GuardianId, GuardianBonus>> => ({
  epi: { ...g },
  neg: { ...g },
  earth: { ...g },
  orbit: { ...g },
  align: { ...g },
  comm: { ...g },
  sys: { ...g },
  rescue: { ...g },
});

/**
 * 중간 성장: 시설 위력 +25%, 수입 +10%. 덤으로 시작 예산 +20, 시작 신뢰 +5, 수호자 세기 +15%,
 * 지도자(인력 증원)와 취약점 몇 개. 성장 곡선의 15시간 남짓과 비슷하다 (아래 H15_BONUS 가 실제 값).
 */
export const MID_BONUS: DefenseBonus = {
  ...NO_BONUS,
  power: fam(1.25),
  range: fam(1),
  budget0: 20,
  income: 1.1,
  trust0: 5,
  vsTrait: {},
  guardian: allG({ power: 1.15, cooldown: 1, recover: 1 }),
  guardians: [],
  leader: 'relief',
  leaderPower: 1.1,
};

/**
 * 성장 체계의 상한 (packages/meta CAP) 전부. 장비는 칸마다 하나라 실제 계정은 여기에 닿지 못한다.
 * 레벨을 맞추는 데는 쓰지 않고, 천장 확인에만 쓴다 (모든 레벨 ★3). 실제 끝은 FULL_BONUS.
 */
export const MAX_BONUS: DefenseBonus = {
  ...NO_BONUS,
  power: fam(2),
  range: fam(1.5),
  rate: 1.3,
  cost: 0.75,
  budget0: 150,
  income: 1.5,
  trust0: 30,
  trust: 1.6,
  normCost: 0.7,
  leak: 0.55,
  vsTrait: { big: 1.5, split: 1.5, gate: 1.3, regen: 1.3, camo: 1.3, jam: 1.3, drain: 1.3 },
  guardian: allG({ power: 2, cooldown: 0.6, recover: 0.6 }),
  guardians: [],
  leader: 'emergencyOrder',
  leaderPower: 1.6,
  dependency: 0.5,
  cardSlots: 1,
};

/** 세 갈래를 번갈아 클리어하는 계정. 첫 스테이지 셋에서 시작해 총 18장을 모은다. */
export const MAX_FOUND = [1, 2, 3, 4, 5, 6].flatMap(n => ['bio', 'ai', 'war'].map(f => `${f}-${n}`));
export const MID_FOUND = MAX_FOUND.slice(0, 3);

// ───────── 성장 곡선의 기준점 (실제 계정이 닿는 강화) ─────────

/*
 * 성장 체계의 곡선(packages/meta 의 simulate, 모형 · 시드 7 · 설계 문서 11 의 12.3 표)에서 그 시간의 강화를 옮겨 왔다.
 * 레벨 체력은 이 기준점으로 맞춘다 (balance.ts --calibrate):
 *   1장 = 강화 없음 · 2장 = 5→10시간 · 3장 = 15→25시간 · 4장 보통 = 25→40시간 · 4장 어려움은 40시간 → 다 키운 상태.
 * 수호자는 출전한 둘의 세기를 모두에게 같게 준다 (출전은 장의 기본 수호자). 지도자는 곡선에서 가장 흔한 총동원.
 * 이름의 시간은 기준점을 뽑은 곡선의 시계(방어선 한 판 11분)다. 지금 곡선은 한 판을 5분으로 보고, 시계가 빨라진 만큼 판 보상을 줄여
 * 장이 끝나는 시각을 위 목표 근처에 맞췄다. 시설 효과만 보면 앞 기준점에는 더 일찍, 40시간 기준점에는 더 늦게 닿는다 (balance.ts 머리말).
 */

/** 5시간: 1장을 막 끝낸 계정 */
export const H5_BONUS: DefenseBonus = {
  ...NO_BONUS,
  power: { detect: 1.08, block: 1.2, respond: 1.25, recover: 1.14 },
  range: { detect: 1, block: 1.08, respond: 1, recover: 1 },
  income: 1.03,
  trust: 1.05,
  leak: 0.95,
  vsTrait: { regen: 1.12 },
  guardian: allG({ power: 1.2, cooldown: 0.9, recover: 0.96 }),
  guardians: [],
  leader: 'rally',
  leaderPower: 1.18,
};

/** 15시간 (설계 문서 11 의 12.3) */
export const H15_BONUS: DefenseBonus = {
  ...NO_BONUS,
  power: { detect: 1.29, block: 1.26, respond: 1.4, recover: 1.17 },
  range: { detect: 1.08, block: 1.08, respond: 1, recover: 1 },
  budget0: 25,
  income: 1.06,
  trust: 1.05,
  leak: 0.9,
  vsTrait: { regen: 1.22 },
  guardian: allG({ power: 1.3, cooldown: 0.88, recover: 0.87 }),
  guardians: [],
  leader: 'rally',
  leaderPower: 1.19,
};

/** 25시간 */
export const H25_BONUS: DefenseBonus = {
  ...NO_BONUS,
  power: { detect: 1.34, block: 1.43, respond: 1.47, recover: 1.23 },
  range: { detect: 1.11, block: 1.11, respond: 1.03, recover: 1 },
  budget0: 45,
  income: 1.12,
  trust0: 5,
  trust: 1.13,
  leak: 0.8,
  vsTrait: { gate: 1.12, regen: 1.22, big: 1.06 },
  guardian: allG({ power: 1.42, cooldown: 0.86, recover: 0.86 }),
  guardians: [],
  leader: 'rally',
  leaderPower: 1.19,
};

/** 40시간 (설계 문서 11 의 12.3) */
export const H40_BONUS: DefenseBonus = {
  ...NO_BONUS,
  power: { detect: 1.68, block: 1.51, respond: 1.8, recover: 1.67 },
  range: { detect: 1.16, block: 1.11, respond: 1.03, recover: 1 },
  rate: 1.05,
  cost: 0.97,
  budget0: 45,
  income: 1.22,
  trust0: 5,
  trust: 1.13,
  leak: 0.79,
  dependency: 0.95,
  vsTrait: { camo: 1.12, gate: 1.12, regen: 1.22, jam: 1.12, big: 1.06 },
  guardian: allG({ power: 1.6, cooldown: 0.8, recover: 0.83 }),
  guardians: [],
  leader: 'rally',
  leaderPower: 1.19,
};

/** 다 키운 상태: 장비 모두 신화 Lv60 · 인물 모두 ★5 (packages/meta maxedState). 실제 계정이 닿는 끝 */
export const FULL_BONUS: DefenseBonus = {
  ...NO_BONUS,
  power: fam(1.9),
  range: { detect: 1.16, block: 1.13, respond: 1.11, recover: 1 },
  cost: 0.94,
  budget0: 80,
  income: 1.42,
  trust0: 5,
  trust: 1.13,
  normCost: 0.95,
  leak: 0.57,
  dependency: 0.95,
  vsTrait: { camo: 1.12, split: 1.1, regen: 1.1, big: 1.06, drain: 1.1 },
  guardian: allG({ power: 1.9, cooldown: 0.7, recover: 0.69 }),
  guardians: [],
  leader: 'rally',
  leaderPower: 1.55,
  cardSlots: 1,
};

export const H15_FOUND = MAX_FOUND.slice(0, 9);

// ───────── 길의 표본 (레벨마다 한 번) ─────────

/** 표본 간격 (도) · 붙잡힘의 쓸모 · 한 구역에 함께 머무는 시간 (초) · 포화 뒤에도 남는 몫 */
const STEP = 1;
const HOLD_K = 0.5;
const CROWD = 6;
const LINEAR = 0.03;
/**
 * 감시소가 아직 없는 위장 길에서도 대응팀이 이만큼은 친다고 보고 짓는다 (감시소가 뒤따른다).
 * 0 이면 위장뿐인 길은 대응팀도 감시소도 혼자서는 값이 없어, 어느 쪽도 첫 자리를 얻지 못한다.
 * 대응팀 자리의 값을 셀 때만 쓴다. 판 전체의 값에는 넣지 않으므로 감시소의 값은 줄지 않는다.
 */
const CAMO_HOPE = 0.35;

interface Plan {
  R: number;
  S: number;
  sRoute: Int16Array;
  sRoad: Int16Array;
  sDs: Float32Array;
  K: number;
  site: Array<{ ri: number; si: number; road?: number }>;
  /** 자리 k ↔ 표본 p 의 거리 (도): ang[k * S + p] */
  ang: Float32Array;
  N: number;
  nRoute: Int16Array;
  nRoad: Int16Array;
  nAng: Float32Array;
  traffic: Float64Array;
  spd: Float64Array;
  camo: Float64Array;
  gate: Float64Array;
  need: Float64Array;
  /** 목표 권역별 들어오는 무게 */
  inflow: Float64Array;
}

const plans = new Map<string, Plan>();

function angle(a: Vec, b: Vec): number {
  return (Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * 180) / Math.PI;
}

function planOf(w: DefWorld): Plan {
  const key = `${w.cfg.level}|${w.cfg.hard ? 1 : 0}|${levelOf(w).hp}`;
  const hit = plans.get(key);
  if (hit) return hit;
  const geo = geoOf(w);
  const level = levelOf(w);
  const mods = levelMods(level, w.cfg.hard);
  const R = geo.routes.length;
  const sR: number[] = [];
  const sRoad: number[] = [];
  const sD: number[] = [];
  const sV: Vec[] = [];
  const nR: number[] = [];
  const nRoad: number[] = [];
  const nV: Vec[] = [];
  geo.routes.forEach((r, ri) => {
    r.legs.forEach((leg, j) => {
      const road = checkpointKey(r.nodes[j], r.nodes[j + 1]);
      const n = Math.max(1, Math.ceil(leg.len / STEP));
      for (let q = 0; q < n; q++) {
        sR.push(ri);
        sRoad.push(road);
        sD.push(leg.len / n);
        sV.push(slerpInto(leg.A, leg.B, leg.om, leg.so, (q + 0.5) / n, [0, 0, 0]));
      }
      const reg = r.wr[j + 1];
      if (reg >= 0) {
        nR.push(ri);
        nRoad.push(road);
        nV.push(regionCheckpoints(geo, 0, reg).find(line => line.key === road)!.v);
      }
    });
  });
  const site: Plan['site'] = [];
  const siteV: Vec[] = [];
  geo.sites.forEach((list, ri) => {
    list.forEach((s, si) => {
      site.push({ ri, si });
      siteV.push(s.v);
    });
    regionCheckpoints(geo, 0, ri).forEach((line, index) => {
      site.push({ ri, si: list.length + index, road: line.key });
      siteV.push(line.v);
    });
  });
  const S = sR.length;
  const N = nR.length;
  const K = site.length;
  const ang = new Float32Array(K * S);
  const nAng = new Float32Array(K * N);
  for (let k = 0; k < K; k++) {
    for (let p = 0; p < S; p++) ang[k * S + p] = angle(siteV[k], sV[p]);
    for (let n = 0; n < N; n++) nAng[k * N + n] = angle(siteV[k], nV[n]);
  }
  // 길별 무게: 체력의 흐름
  const traffic = new Float64Array(R);
  const cnt = new Float64Array(R);
  const spdW = new Float64Array(R);
  const camoW = new Float64Array(R);
  const gateW = new Float64Array(R);
  // 몰려오는 정도: 물결마다 길별 초당 도착 수
  const rate = new Float64Array(R);
  const rateN = new Float64Array(R);
  level.waves.forEach((wave, i) => {
    const per = new Float64Array(R);
    for (const [kind, n0, route, , gap] of wave.g) {
      const d = ENEMIES[kind];
      const n = n0 >= 2 ? Math.max(1, Math.round(n0 * mods.count)) : n0;
      const mult = mods.hp * (d.boss ? 1 : 1 + HP_GROWTH * i);
      let hp = d.hp * mult;
      if (d.splitInto && d.splitN) hp += d.splitN * ENEMIES[d.splitInto].hp * mult;
      const r = route % R;
      traffic[r] += n * hp;
      cnt[r] += n;
      spdW[r] += n * hp * d.speed * mods.speed;
      camoW[r] += n * hp * (d.traits.includes('camo') ? 1 : mods.camo);
      if (d.traits.includes('gate')) gateW[r] += n * hp;
      if (n >= 2) per[r] += Math.sqrt(Math.max(1, mods.count)) / Math.max(0.2, gap ?? d.gap);
    }
    for (let r = 0; r < R; r++)
      if (per[r] > 0) {
        rate[r] += per[r];
        rateN[r]++;
      }
  });
  const spd = new Float64Array(R);
  const camo = new Float64Array(R);
  const gate = new Float64Array(R);
  const need = new Float64Array(R);
  const inflow = new Float64Array(geo.wr.length);
  for (let r = 0; r < R; r++) {
    const t = traffic[r] || 1;
    spd[r] = traffic[r] ? spdW[r] / t : 1.5;
    camo[r] = camoW[r] / t;
    gate[r] = gateW[r] / t;
    const crowd = Math.max(1.5, Math.min(10, (rateN[r] ? rate[r] / rateN[r] : 0.5) * CROWD));
    need[r] = (cnt[r] ? traffic[r] / cnt[r] : 50) * crowd;
    if (!traffic[r]) traffic[r] = 1;
    inflow[geo.routes[r].target] += traffic[r];
  }
  const plan: Plan = {
    R,
    S,
    sRoute: Int16Array.from(sR),
    sRoad: Int16Array.from(sRoad),
    sDs: Float32Array.from(sD),
    K,
    site,
    ang,
    N,
    nRoute: Int16Array.from(nR),
    nRoad: Int16Array.from(nRoad),
    nAng,
    traffic,
    spd,
    camo,
    gate,
    need,
    inflow,
  };
  plans.set(key, plan);
  return plan;
}

// ───────── 판의 어림 ─────────

interface Params {
  R: number;
  dps: number;
  mark: number;
  slow: number;
  hold: number;
  all: boolean;
}

function params(w: DefWorld, nm: NormMods, kind: FacilityId, level: number): Params {
  const st = FACILITIES[kind].levels[level - 1];
  const b = w.cfg.bonus;
  const p: Params = { R: 0, dps: 0, mark: 0, slow: 0, hold: 0, all: false };
  if (kind === 'respond') {
    p.R = st.range * b.range.respond;
    p.dps = (st.dmg ?? 0) * (st.rate ?? 1) * b.power.respond * nm.respond * b.rate * (st.splash ? 1.25 : 1);
  } else if (kind === 'detect') {
    p.R = st.range * b.range.detect * nm.detectRange;
    p.mark = (st.mark ?? 0) * b.power.detect;
  } else if (kind === 'block') {
    p.R = st.range * b.range.block;
    p.slow = st.slow ?? 0;
    p.hold = (st.hold ?? 0) * b.power.block * nm.hold;
    p.all = !!st.catchAll;
  }
  return p;
}

interface Board {
  dps: Float64Array;
  mark: Float64Array;
  vis: Uint8Array;
  keep: Float64Array;
  nDps: Float64Array;
  nMark: Float64Array;
  nVis: Uint8Array;
  nHold: Float64Array;
  nAll: Uint8Array;
  D: Float64Array;
  V: number;
}

function sampleTerm(pl: Plan, p: number, dps: number, mark: number, vis: number, keep: number): number {
  const r = pl.sRoute[p];
  const t = (pl.sDs[p] / pl.spd[r]) * ((1 - pl.gate[r]) / Math.max(0.25, keep) + pl.gate[r]);
  return t * dps * (1 + mark) * (1 - pl.camo[r] + pl.camo[r] * vis);
}

function nodeTerm(pl: Plan, n: number, dps: number, mark: number, vis: number, hold: number, all: number): number {
  const r = pl.nRoute[n];
  return HOLD_K * hold * (all ? 1 : 1 - pl.gate[r]) * dps * (1 + mark) * (1 - pl.camo[r] + pl.camo[r] * vis);
}

function valueOf(pl: Plan, D: Float64Array): number {
  let v = 0;
  for (let r = 0; r < pl.R; r++) {
    const x = D[r] / pl.need[r];
    v += pl.traffic[r] * (1 - Math.exp(-x) + LINEAR * x);
  }
  return v;
}

function boardOf(w: DefWorld, pl: Plan, nm: NormMods): Board {
  const { S, N } = pl;
  const bd: Board = {
    dps: new Float64Array(S),
    mark: new Float64Array(S),
    vis: new Uint8Array(S),
    keep: new Float64Array(S).fill(1),
    nDps: new Float64Array(N),
    nMark: new Float64Array(N),
    nVis: new Uint8Array(N),
    nHold: new Float64Array(N),
    nAll: new Uint8Array(N),
    D: new Float64Array(pl.R),
    V: 0,
  };
  for (let k = 0; k < pl.K; k++) {
    const { ri, si } = pl.site[k];
    const f = w.regions[ri].sites[si];
    if (!f || f.kind === 'recover') continue;
    const pr = params(w, nm, f.kind, f.level);
    for (let p = 0; p < S; p++) {
      if (pl.ang[k * S + p] > pr.R) continue;
      if (f.kind === 'respond') bd.dps[p] += pr.dps;
      else if (f.kind === 'detect') {
        bd.mark[p] = Math.max(bd.mark[p], pr.mark);
        bd.vis[p] = 1;
      } else if (pl.site[k].road === pl.sRoad[p]) bd.keep[p] *= 1 - pr.slow;
    }
    for (let n = 0; n < N; n++) {
      if (f.kind === 'block') {
        if (pl.nRoad[n] === pl.site[k].road) {
          bd.nHold[n] = Math.max(bd.nHold[n], pr.hold);
          if (pr.all) bd.nAll[n] = 1;
        }
        continue;
      }
      if (pl.nAng[k * N + n] > pr.R) continue;
      if (f.kind === 'respond') bd.nDps[n] += pr.dps;
      else {
        bd.nMark[n] = Math.max(bd.nMark[n], pr.mark);
        bd.nVis[n] = 1;
      }
    }
  }
  for (let p = 0; p < S; p++) bd.D[pl.sRoute[p]] += sampleTerm(pl, p, bd.dps[p], bd.mark[p], bd.vis[p], bd.keep[p]);
  for (let n = 0; n < N; n++) bd.D[pl.nRoute[n]] += nodeTerm(pl, n, bd.nDps[n], bd.nMark[n], bd.nVis[n], bd.nHold[n], bd.nAll[n]);
  bd.V = valueOf(pl, bd.D);
  return bd;
}

/** 자리 k 에 kind 를 level 로 (from: 지금 단계, 0 = 빈 자리) 두면 늘어나는 값 */
function gainOf(w: DefWorld, pl: Plan, bd: Board, nm: NormMods, k: number, kind: FacilityId, from: number, to: number): number {
  const { S, N } = pl;
  const dD = new Float64Array(pl.R);
  const nw = params(w, nm, kind, to);
  const old = from ? params(w, nm, kind, from) : null;
  const road = pl.site[k].road;
  for (let p = 0; p < S; p++) {
    const a = pl.ang[k * S + p];
    if (a > nw.R || (kind === 'block' && pl.sRoad[p] !== road)) continue;
    const inOld = !!old && a <= old.R;
    const vis = kind === 'respond' ? Math.max(bd.vis[p], CAMO_HOPE) : bd.vis[p];
    const before = sampleTerm(pl, p, bd.dps[p], bd.mark[p], vis, bd.keep[p]);
    let after: number;
    if (kind === 'respond') after = sampleTerm(pl, p, bd.dps[p] + nw.dps - (inOld ? old!.dps : 0), bd.mark[p], vis, bd.keep[p]);
    else if (kind === 'detect') after = sampleTerm(pl, p, bd.dps[p], Math.max(bd.mark[p], nw.mark), 1, bd.keep[p]);
    else {
      const keep = (inOld ? bd.keep[p] / Math.max(0.05, 1 - old!.slow) : bd.keep[p]) * (1 - nw.slow);
      after = sampleTerm(pl, p, bd.dps[p], bd.mark[p], bd.vis[p], keep);
    }
    dD[pl.sRoute[p]] += after - before;
  }
  for (let n = 0; n < N; n++) {
    const before = nodeTerm(pl, n, bd.nDps[n], bd.nMark[n], bd.nVis[n], bd.nHold[n], bd.nAll[n]);
    let after = before;
    if (kind === 'block') {
      if (pl.nRoad[n] !== road) continue;
      after = nodeTerm(pl, n, bd.nDps[n], bd.nMark[n], bd.nVis[n], Math.max(bd.nHold[n], nw.hold), bd.nAll[n] || (nw.all ? 1 : 0));
    } else {
      const a = pl.nAng[k * N + n];
      if (a > nw.R) continue;
      const inOld = !!old && a <= old.R;
      if (kind === 'respond') {
        const vis = Math.max(bd.nVis[n], CAMO_HOPE);
        const was = nodeTerm(pl, n, bd.nDps[n], bd.nMark[n], vis, bd.nHold[n], bd.nAll[n]);
        after = before - was + nodeTerm(pl, n, bd.nDps[n] + nw.dps - (inOld ? old!.dps : 0), bd.nMark[n], vis, bd.nHold[n], bd.nAll[n]);
      }
      else after = nodeTerm(pl, n, bd.nDps[n], Math.max(bd.nMark[n], nw.mark), 1, bd.nHold[n], bd.nAll[n]);
    }
    dD[pl.nRoute[n]] += after - before;
  }
  for (let r = 0; r < pl.R; r++) dD[r] += bd.D[r];
  return valueOf(pl, dD) - bd.V;
}

// ───────── 봇 ─────────

export interface BotOpts {
  /** 밸런스 측정기가 전투 강화 선택 직전의 시각·후보를 기록한다. */
  onCombatPick?: (w: DefWorld) => void;
  /** 아무것도 하지 않는다 (규범만 고른다) */
  idle?: boolean;
  /** 판 시간 상한 (초) */
  maxTime?: number;
  /**
   * 느긋한 사람처럼 둔다: 3초에 한 번 살피고, 수호자를 옮기지 않고, 누르는 카드를 쓰지 않고, 웨이브를 앞당기지 않는다.
   * 짓기 · 올리기 · 규범 · 수호자 기술 · 지도자는 유능한 봇과 같다. 1 · 2장은 이 봇도 제 단계의 강화로 깨야 한다 (balance.ts)
   */
  casual?: boolean;
}

interface Mind {
  pl: Plan;
  casual: boolean;
}

interface Cand {
  k: number;
  kind: FacilityId;
  from: number;
  cost: number;
  ratio: number;
}

function shop(w: DefWorld, m: Mind): void {
  const pl = m.pl;
  const level = levelOf(w);
  for (let guard = 0; guard < 8; guard++) {
    const nm = normMods(w);
    if (w.budget < stepCost(w, 'detect', 1, nm) * 0.9 && w.budget < stepCost(w, 'block', 1, nm) * 0.9) return;
    const bd = boardOf(w, pl, nm);
    // 회복 시설: 남은 물결이 많고 방어가 버틸 때 한두 곳
    const left = level.waves.length - w.waves.started;
    const last = w.waves.started - 1;
    const steady = last >= 0 && w.waves.leaks[last] === 0;
    let recovers = 0;
    let empty = 0;
    for (const { ri, si, road } of pl.site) {
      if (road !== undefined) continue;
      const f = w.regions[ri].sites[si];
      if (!f) empty++;
      else if (f.kind === 'recover') recovers++;
    }
    const recCost = stepCost(w, 'recover', 1, nm);
    const payout = (FACILITIES.recover.levels[0].payout ?? 0) * w.cfg.bonus.power.recover * w.cfg.bonus.income;
    const wantRec = steady && empty >= 3 && recovers < (left >= 8 ? 2 : 1) && left >= 5 && payout * left >= 1.8 * recCost;

    const cands: Cand[] = [];
    let worstK = -1;
    let worstGain = Infinity;
    for (let k = 0; k < pl.K; k++) {
      const { ri, si, road } = pl.site[k];
      const f = w.regions[ri].sites[si];
      if (!f) {
        const kinds: FacilityId[] = road === undefined ? ['respond', 'detect'] : ['block'];
        for (const kind of kinds) {
          const cost = stepCost(w, kind, 1, nm);
          const g = gainOf(w, pl, bd, nm, k, kind, 0, 1);
          if (kind === 'respond' && g < worstGain) {
            worstGain = g;
            worstK = k;
          }
          if (g > 0) cands.push({ k, kind, from: 0, cost, ratio: g / cost });
        }
      } else if (f.kind !== 'recover' && f.level < 3) {
        const cost = stepCost(w, f.kind, (f.level + 1) as 2 | 3, nm);
        const g = gainOf(w, pl, bd, nm, k, f.kind, f.level, f.level + 1);
        if (g > 0) cands.push({ k, kind: f.kind, from: f.level, cost, ratio: g / cost });
      }
    }
    if (wantRec && worstK >= 0 && w.budget >= recCost) {
      const { ri, si } = pl.site[worstK];
      if (build(w, ri, si, 'recover').ok) continue;
    }
    if (!cands.length) return;
    cands.sort((a, b) => b.ratio - a.ratio || a.cost - b.cost || a.k - b.k);
    const best = cands[0];
    let pick: Cand | undefined = best.cost <= w.budget ? best : undefined;
    if (!pick) pick = cands.find((c) => c.cost <= w.budget && c.ratio >= best.ratio * 0.75);
    if (!pick) return;
    const { ri, si } = pl.site[pick.k];
    const res = pick.from ? upgrade(w, ri, si) : build(w, ri, si, pick.kind);
    if (!res.ok) return;
  }
}

/** 규범의 쓸모 (단순한 점수) */
function normScore(w: DefWorld, id: NormId): number {
  const l = levelOf(w);
  const tr = new Set(l.traits);
  const left = l.waves.length - w.waves.started;
  let blocks = 0;
  for (const r of w.regions) for (const f of r.sites) if (f?.kind === 'block') blocks++;
  switch (id) {
    case 'vaccine':
      return 9;
    case 'registry':
      return 8.5;
    case 'hotline':
      return 8;
    case 'training':
      return 8;
    case 'reserve':
      return 6 + Math.min(2, left * 0.2);
    case 'human':
      return tr.has('gate') ? 7.5 : 1;
    case 'audit':
      return 7;
    case 'airgap':
      return 6.5;
    case 'weights':
      return 6.5;
    case 'quarantine':
      return 4 + blocks;
    case 'testing':
      return tr.has('camo') ? 6 : 3;
    case 'assembly':
      return 3 + left * 0.25;
    case 'report':
      return 4.5;
  }
}

function pickNorm(w: DefWorld): void {
  const offer = w.norms.offer;
  if (!offer) return;
  const best = [...offer].sort((a, b) => normScore(w, b) - normScore(w, a))[0];
  chooseNorm(w, best);
}

const cosAura = cosDeg(TUNE.aura);

function guardians(w: DefWorld, ctx: Ctx, m: Mind): void {
  const geo = geoOf(w);
  const nR = geo.wr.length;
  w.guardians.forEach((g, gi) => {
    if (g.away > 0) return;
    const score = new Float64Array(nR);
    for (let ri = 0; ri < nR; ri++) {
      const c = geo.wv[ri];
      if (g.id === 'rescue') {
        score[ri] = geo.isTarget[ri] ? m.pl.inflow[ri] : 0;
        continue;
      }
      let s = 0;
      for (let i = 0; i < ctx.n; i++) {
        const e = w.enemies[i];
        if (e.dead || dot(ctx.pos[i], c) < cosAura) continue;
        const d = ENEMIES[e.kind];
        const fam = d.family;
        const big = (traitsOf(e) & TRAIT_BIT.big) !== 0;
        if (g.id === 'epi') s += fam === 'bio' ? 1 : 0.2;
        else if (g.id === 'neg') s += fam === 'war' ? 1 : 0.2;
        else if (g.id === 'align') s += fam === 'ai' ? 1 : 0.2;
        else if (g.id === 'orbit') s += big ? 4 : 0.3;
        else if (g.id === 'sys') s += traitsOf(e) & TRAIT_BIT.jam ? 1 : 0.2;
        else s += 0.25;
      }
      for (const ref of ctx.fac) if (dot(ref.v, c) >= cosAura) s += g.id === 'comm' || g.id === 'earth' || g.id === 'sys' ? (ref.f.kind === 'respond' ? 1 : 0.3) : 0.1;
      score[ri] = s;
    }
    let best = 0;
    for (let ri = 1; ri < nR; ri++) if (score[ri] > score[best]) best = ri;
    const cur = g.b >= 0 ? (g.next >= 0 ? g.next : g.b) : g.a;
    if (best !== cur && score[best] > score[cur] * 1.25 + 0.5) moveGuardian(w, gi, best);
  });
}

function nearCount(w: DefWorld, ctx: Ctx, at: Vec, range: number, fam?: string): number {
  const cosR = cosDeg(range);
  let n = 0;
  for (let i = 0; i < ctx.n; i++) {
    const e = w.enemies[i];
    if (e.dead || dot(ctx.pos[i], at) < cosR) continue;
    if (fam && ENEMIES[e.kind].family !== fam) continue;
    n++;
  }
  return n;
}

function skills(w: DefWorld, ctx: Ctx): void {
  const alive = w.enemies.filter((e) => !e.dead).length;
  w.guardians.forEach((g, gi) => {
    if (skillBlock(w, gi)) return;
    const at = guardianVec(w, g, [0, 0, 0]);
    let use = false;
    switch (g.id) {
      case 'epi':
        use = nearCount(w, ctx, at, TUNE.aura) >= 3;
        break;
      case 'comm':
        use = alive >= 4 && w.enemies.some((e) => !e.dead && remaining(w, e) < 15);
        break;
      case 'rescue':
        use = w.trust <= w.trustMax - 3;
        break;
      case 'neg':
        use = nearCount(w, ctx, at, 15) >= 3 || w.enemies.some((e) => ENEMIES[e.kind].boss && !e.dead);
        break;
      case 'earth':
        use = alive >= 5;
        break;
      case 'orbit':
        use = w.enemies.some((e) => !e.dead && (e.hp >= 150 || ENEMIES[e.kind].boss)) || alive >= 6;
        break;
      case 'align':
        use = nearCount(w, ctx, at, 15, 'ai') >= 2;
        break;
      case 'sys':
        use = w.regions.some((r) => r.sites.some((f) => f && f.stun > 0)) || alive >= 8;
        break;
    }
    if (use) useSkill(w, gi);
  });
}

function cards(w: DefWorld, ctx: Ctx): void {
  for (const c of w.cards) {
    const def = CARDS[c.id];
    if (!def.active || cardBlock(w, c.id)) continue;
    if (def.kind === 'reveal') {
      let hidden = 0;
      for (let i = 0; i < ctx.n; i++) if (!ctx.vis[i] && !w.enemies[i].dead && traitsOf(w.enemies[i]) & TRAIT_BIT.camo) hidden++;
      if (hidden >= 2) playCard(w, c.id);
    } else if (def.boss) {
      const boss = w.enemies.find(
        (e) => !e.dead && ENEMIES[e.kind].boss && e.phase < TUNE.phases.length && !e.phaseSealed && e.hp / e.maxHp <= TUNE.phases[e.phase] + 0.06,
      );
      if (boss && !cardBlock(w, c.id, boss.uid)) playCard(w, c.id, boss.uid);
    } else {
      const close = w.enemies.some((e) => !e.dead && !ENEMIES[e.kind].boss && remaining(w, e) < 10 && (ENEMIES[e.kind].leak >= 5 || w.trust < 50));
      if (close) playCard(w, c.id);
    }
  }
}

function leader(w: DefWorld): void {
  const id = w.leader.id;
  if (!id || leaderBlock(w)) return;
  const alive = w.enemies.filter((e) => !e.dead);
  const boss = alive.some((e) => ENEMIES[e.kind].boss);
  let use = false;
  switch (id) {
    case 'emergencyOrder':
      use = w.leader.waveLoss >= 12;
      break;
    case 'budgetSurge':
      use = true;
      break;
    case 'trustSurge':
      use = w.trust <= w.trustMax - 5;
      break;
    case 'fastTrack':
      use = w.waves.started >= 1;
      break;
    case 'globalSlow':
      use = alive.length >= 8 || boss;
      break;
    case 'rally':
      use = boss || alive.length >= 10;
      break;
    case 'aiAudit':
      use = alive.filter((e) => ENEMIES[e.kind].family === 'ai').length >= 5 || boss;
      break;
    case 'relief':
      use = alive.length >= 8;
      break;
  }
  if (use) useLeader(w);
}

function think(w: DefWorld, m: Mind): void {
  shop(w, m);
  const ctx = ctxOf(w);
  if (!m.casual) cards(w, ctx);
  skills(w, ctx);
  leader(w);
  if (combatPaused(w) || m.casual) return;
  if (w.tick % 20 === 0) guardians(w, ctx, m);
  // 판이 비었고 지난 물결을 깨끗이 막았으면 다음 물결을 앞당긴다
  if (!callBlock(w) && !w.enemies.length && !w.waves.queue.length) {
    const last = w.waves.started - 1;
    if ((last < 0 || w.waves.leaks[last] === 0) && w.waves.nextIn > 2) callWaveEarly(w);
  }
}

export interface BotRun {
  verdict: DefVerdict;
  world: DefWorld;
}

const COMBAT_PRIORITY: CombatUpgradeId[] = ['firepower', 'procurement', 'interceptor', 'heavy', 'radar', 'supplies', 'checkpoint', 'relief'];

/** 봇으로 한 판을 끝까지 돈다 */
export function runBot(cfg: DefConfig, opts: BotOpts = {}): BotRun {
  const w = createDefense(cfg);
  const m: Mind = { pl: planOf(w), casual: !!opts.casual };
  const maxTicks = Math.round((opts.maxTime ?? 3600) / 0.1);
  const every = m.casual ? 30 : 5;
  while (!w.ended && w.tick < maxTicks) {
    if (w.combat.offer) {
      opts.onCombatPick?.(w);
      const offer = w.combat.offer;
      // 느긋한 봇은 첫 카드를, 숙련 봇은 현재 방어선에 맞춘 카드를 택한다.
      const best = m.casual ? offer[0] : COMBAT_PRIORITY.find(id => offer.includes(id)) ?? offer[0];
      chooseCombatUpgrade(w, best);
      continue;
    }
    if (w.norms.offer) {
      pickNorm(w);
      continue;
    }
    if (!opts.idle && w.tick % every === 0) {
      think(w, m);
      if (combatPaused(w)) continue;
    }
    defTick(w);
  }
  return { verdict: judgeDefense(w), world: w };
}

