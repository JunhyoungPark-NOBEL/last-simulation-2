import type { Content, EndReason, Family, LogEntry, NodeDef, Phase, Pillars, RegionState, RunConfig, World } from './types';
import { T } from './tuning';
import { alive, civIndex, famContent, ix, mkPillars, pushLog, stageOf } from './util';
import { seedState } from './rng';
import { BASE_TRAITS, DESIGNED_TRAITS, bioStress, bioTick, computeTraits, multiSeed, refugeTick } from './bio';
import { bioChoose, humanityTick, localResponse, workNeeded } from './humanity';
import { collapseMortality, pillarTick, tradeHealth } from './pillars';
import { discoveryTick } from './discovery';
import { nukeStress } from './nuke';
import { stampReached } from './grade';
import {
  aiChoose,
  aiCostMult,
  aiEnd,
  aiHistory,
  aiInit,
  aiLocked,
  aiRecompute,
  aiStress,
  aiTick,
  aiTrigger,
} from './ai';
import {
  warChoose,
  warCostMult,
  warEnd,
  warHistory,
  warInit,
  warLocked,
  warRecompute,
  warStress,
  trackWarAdoption,
  warTick,
  warTrigger,
} from './war';

function basePillars(income: 'high' | 'mid' | 'low', importDep: number): Pillars {
  const b = T.pillar.base[income];
  return { food: b - 8 * importDep, energy: b, health: b, gov: b, info: b, logi: b, eco: T.pillar.eco };
}

/** 세계 지표를 다시 집계한다. */
export function refreshStats(w: World, c: Content): void {
  const s = w.stats;
  let aliveSum = 0;
  let dead = 0;
  let cum = 0;
  let active = 0;
  let civ = 0;
  let collapsed = 0;
  let seeded = 0;
  let deathsToday = 0;
  let sw = 0;
  let ss = 0;
  for (let i = 0; i < w.regions.length; i++) {
    const r = w.regions[i];
    const d = c.regions[i];
    const a = alive(r);
    aliveSum += a;
    dead += r.deadDisease + r.deadCollapse + r.deadStrike;
    cum += r.cumInf;
    active += r.E + r.I;
    civ += r.civ * r.pop0;
    if (r.collapsed) collapsed++;
    if (r.seededAt >= 0) seeded++;
    deathsToday += r.dToday + r.cToday;
    const wgt = d.science * d.pop;
    sw += wgt;
    ss += wgt * ((r.pillars.info + r.pillars.health + r.pillars.gov) / 300) * (a / r.pop0);
  }
  let refugeAlive = 0;
  for (const f of w.refuges) refugeAlive += f.pop;
  s.alive = aliveSum;
  s.dead = dead;
  s.cumInf = cum;
  s.active = active;
  s.civ = s.pop0 > 0 ? civ / s.pop0 : 0;
  s.collapsedRegions = collapsed;
  s.seededRegions = seeded;
  s.deathsToday = deathsToday;
  s.science = sw > 0 ? ss / sw : 0;
  s.refugeAlive = refugeAlive;
}

/** 판의 계열: 설정 → 발원 → 역병 순으로 정한다 */
function familyOf(c: Content, cfg: RunConfig): Family {
  if (cfg.family) return cfg.family;
  const o = ix(c).origin.get(cfg.originId);
  return o?.family ?? 'bio';
}

/** 새 판을 만든다. */
export function createWorld(c: Content, cfg: RunConfig): World {
  const x = ix(c);
  const family = familyOf(c, cfg);
  const origin = x.origin.get(cfg.originId);
  if (!origin) throw new Error(`unknown origin: ${cfg.originId}`);
  if ((origin.family ?? 'bio') !== family) throw new Error(`origin ${cfg.originId} is not in family ${family}`);
  const si = x.region.get(cfg.startRegion);
  if (si === undefined) throw new Error(`unknown region: ${cfg.startRegion}`);
  if (c.regions[si].science < origin.minScience) {
    throw new Error(`region ${cfg.startRegion} cannot host origin ${cfg.originId}`);
  }
  if (!c.preps[cfg.prep]) throw new Error(`unknown preparedness: ${cfg.prep}`);
  const stage = cfg.stage ? x.stage.get(cfg.stage) : undefined;
  if (cfg.stage && !stage) throw new Error(`unknown stage: ${cfg.stage}`);
  const mods = stage?.mods ?? {};

  const regions: RegionState[] = c.regions.map((d) => {
    const base = basePillars(d.income, d.importDep);
    return {
      id: d.id,
      pop0: d.pop,
      S: d.pop,
      E: 0,
      I: 0,
      L: 0,
      R: 0,
      V: 0,
      C: 0,
      deadDisease: 0,
      deadCollapse: 0,
      deadStrike: 0,
      cumInf: 0,
      seededAt: -1,
      dToday: 0,
      cToday: 0,
      pillars: { ...base },
      base,
      stress: mkPillars(0),
      warn: mkPillars(0),
      civ: civIndex(base),
      collapsed: false,
      fatigue: 0,
      compliance: 1,
      distancing: 0,
      mitigation: 0,
      border: 0,
      visI: 0,
      hcwBurn: 0,
      overload: 0,
      exhaust: 1,
      peakI: 0,
      wave: 0,
      wavePeak: 0,
      measureLevel: 0,
      calmDays: 0,
    };
  });

  // 역병만 첫 감염자를 놓는다
  let seed = 0;
  if (family === 'bio') {
    seed = Math.max(1, Math.round(origin.seed * (mods.seed ?? 1)));
    const start = regions[si];
    start.S -= seed;
    start.E += seed;
    start.cumInf = seed;
    start.seededAt = 0;
  }

  const owned = [origin.id];
  const pop0 = c.regions.reduce((a, d) => a + d.pop, 0);
  const refugePop0 = c.refuges.reduce((a, d) => a + d.pop, 0);
  const insight0 = T.insight.start + (mods.insight ?? 0);
  const fc = famContent(c, family);

  const w: World = {
    v: 2,
    cfg: { ...cfg, family, horizon: cfg.horizon ?? mods.horizon ?? T.horizon },
    tick: 0,
    rng: seedState(cfg.seed),
    insight: insight0,
    insightEarned: insight0,
    insightCarry: 0,
    insightSpent: 0,
    ...(family === 'bio' ? { researchInsight: { saved: 0, income: 0 } } : {}),
    exposure: 0,
    alert: 0,
    alertAt: [0, -1, -1, -1, -1],
    plausibility: mods.plaus ?? origin.plausBase,
    t4Count: 0,
    phase: 1,
    owned,
    traits: family === 'bio' ? computeTraits(c, origin.id, owned) : { ...BASE_TRAITS, ...DESIGNED_TRAITS },
    regions,
    refuges: c.refuges.map((d) => ({ id: d.id, pop: d.pop, infected: false, infectedAt: -1, cut: false })),
    projects: fc.projects.map((p) => ({
      id: p.id,
      progress: 0,
      need: p.work,
      status: p.id === 'variant' ? 'hidden' : 'locked',
      startedAt: -1,
      doneAt: -1,
      rate: 0,
    })),
    hum: {
      identified: false,
      diagnostics: false,
      therapy: false,
      vaccine: false,
      vaccineEff: 0,
      supplyPlan: false,
      refugeSealed: false,
      eradication: false,
      driftCount: 0,
      variantPending: false,
      alertHold: -1,
      reportAt: -1,
      liftAt: -1,
    },
    found: {},
    log: [],
    history: [],
    stats: {
      pop0,
      refugePop0,
      alive: pop0,
      dead: 0,
      cumInf: seed,
      active: seed,
      visCases: 0,
      visDeaths: 0,
      deathsToday: 0,
      tradeHealth: 0,
      civ: 0,
      collapsedRegions: 0,
      seededRegions: seed > 0 ? 1 : 0,
      exhaustion: 1,
      science: 0,
      refugeAlive: refugePop0,
    },
    quiet: 0,
    ended: null,
    rewinds: 0,
    reached: [-1, -1, -1, -1],
    nuke: { detonations: 0, soot: 0, winter: 0, firstAt: -1 },
    event: null,
  };

  // 보스 스테이지: 처음부터 경보가 걸려 있다
  if (mods.alert && mods.alert > 0) {
    const lv = mods.alert;
    w.alert = lv;
    w.exposure = T.alert.thresholds[lv - 1];
    for (let k = 1; k <= lv; k++) w.alertAt[k] = 0;
    // 국면도 Ⅱ(발현)에서 시작한다. 그러지 않으면 첫날 '국면 전환'으로 판이 멈춘다 (국면은 화면에만 쓰인다)
    w.phase = 2;
  }

  for (const ps of w.projects) {
    const def = x.project.get(ps.id);
    if (def) ps.need = workNeeded(w, def);
  }
  if (family === 'ai') aiInit(w, c);
  else if (family === 'war') warInit(w, c);
  w.stats.tradeHealth = tradeHealth(w, c);
  refreshStats(w, c);
  pushLog(w, 'info', 'start', { origin: origin.id, region: cfg.startRegion });
  pushHistory(w);
  return w;
}

function pushHistory(w: World): void {
  const s = w.stats;
  const fam = w.cfg.family === 'ai' ? aiHistory(w) : w.cfg.family === 'war' ? warHistory(w) : undefined;
  w.history.push({
    t: w.tick,
    active: s.active,
    cum: s.cumInf,
    dead: s.dead,
    alive: s.alive,
    civ: s.civ,
    exposure: w.exposure,
    ...(fam ? { fam } : {}),
  });
}

function end(w: World, reason: EndReason): void {
  if (w.ended) return;
  w.ended = { reason, tick: w.tick };
  w.event = null;
  pushLog(w, 'end', 'end', { reason });
  pushHistory(w);
}

/** 플레이어가 판정을 요청해 판을 끝낸다. */
export function callVerdict(w: World): void {
  end(w, 'called');
}

function phaseTick(w: World): void {
  let phase: Phase = w.phase;
  if (phase < 2 && w.alert >= 1) phase = 2;
  if (phase < 3) {
    let strained = 0;
    for (const r of w.regions) {
      const p = r.warn;
      if (p.food + p.energy + p.health + p.gov + p.info + p.logi > 0) strained++;
    }
    if (strained >= 3) phase = 3;
  }
  if (phase < 4) {
    const aliveFrac = w.stats.alive / w.stats.pop0;
    if (aliveFrac < 0.15 || w.stats.collapsedRegions >= w.regions.length * 0.6) phase = 4;
  }
  if (phase !== w.phase) {
    w.phase = phase;
    pushLog(w, 'alert', 'phase', { phase });
  }
}

/** 한 틱(= 하루) 진행. World 를 제자리에서 바꾼다. 선택 사건이 걸려 있으면 멈춰 있다. */
export function step(w: World, c: Content): void {
  if (w.ended || w.event) return;
  w.tick++;
  const fam = w.cfg.family;

  bioTick(w, c);
  if (fam === 'bio') {
    humanityTick(w, c);
  } else {
    localResponse(w, c);
    if (fam === 'ai') aiTick(w, c);
    else warTick(w, c);
  }
  bioStress(w, c);
  if (fam === 'ai') aiStress(w, c);
  else if (fam === 'war') warStress(w, c);
  nukeStress(w, c);
  pillarTick(w, c);
  collapseMortality(w, c);
  refugeTick(w, c);
  refreshStats(w, c);
  discoveryTick(w, c);

  if (w.tick % T.insight.trickleEvery === 0) {
    const points = 1 + (w.traits.studyBonus ?? 0);
    w.insight += points;
    w.insightEarned += points;
    if (w.researchInsight && w.traits.studyBonus > 0) {
      w.researchInsight.income += w.traits.studyBonus - withoutResearch(w, c).studyBonus;
    }
  }

  stampReached(w, c);
  phaseTick(w);
  if (w.tick % 10 === 0) pushHistory(w);

  // 종료 조건
  const s = w.stats;
  if (s.alive + s.refugeAlive < 1) return end(w, 'extinct');
  if (w.tick >= w.cfg.horizon) return end(w, 'horizon');
  if (fam === 'bio') {
    if (s.active < 1 && w.traits.reservoir === 0) {
      w.quiet++;
      let collapseDeaths = 0;
      for (const r of w.regions) collapseDeaths += r.cToday;
      if ((w.quiet >= 45 && collapseDeaths < 1) || w.quiet >= 365) return end(w, 'burnout');
    } else {
      w.quiet = 0;
    }
  } else {
    const why = fam === 'ai' ? aiEnd(w, c) : warEnd(w, c);
    if (why) return end(w, why);
  }
}

/** 선택 사건에 답한다. 처리되면 true. */
export function choose(w: World, c: Content, choiceId: string): boolean {
  const ev = w.event;
  if (!ev || w.ended) return false;
  const ch = ev.choices.find((x) => x.id === choiceId);
  if (!ch) return false;
  const cost = ch.cost ?? 0;
  if (w.insight < cost) return false;
  const fam = w.cfg.family;
  // 전쟁의 답은 그 자리에서 확전 · 핵폭발까지 이어진다: 고른 답을 결과보다 먼저 일지에 적는다
  // (역병은 bioChoose 가 먼저 적고, 반역은 결과가 다음 틱부터 나온다)
  let mark: LogEntry | undefined;
  if (fam === 'war') {
    pushLog(w, 'event', 'choice', { kind: ev.kind, choice: choiceId });
    mark = w.log[w.log.length - 1];
  }
  const ok = fam === 'ai' ? aiChoose(w, c, choiceId) : fam === 'war' ? warChoose(w, c, choiceId) : bioChoose(w, c, choiceId);
  if (!ok) {
    // 받지 않은 답은 일지에서 다시 뺀다
    const i = mark ? w.log.lastIndexOf(mark) : -1;
    if (i >= 0) w.log.splice(i, 1);
    return false;
  }
  if (cost > 0) {
    w.insight -= cost;
    w.insightSpent += cost;
  }
  if (fam === 'ai') {
    pushLog(w, 'event', 'choice', { kind: ev.kind, choice: choiceId });
  } else if (fam !== 'war') {
    // 역병의 답은 그 자리에서 경보를 올리기도 한다: 국면도 그날로 맞춰, 다음 날 국면 전환으로 따로 멈추지 않게 한다.
    // (고른 답은 bioChoose 가 결과보다 먼저 일지에 적었다)
    phaseTick(w);
  }
  return true;
}

// ───────── 인과 그래프: 노드 획득 ─────────

export type PurchaseBlock =
  | 'ended'
  | 'owned'
  | 'origin'
  | 'originLocked'
  | 'excluded'
  | 'requires'
  | 'insight'
  /** 반역: 역량이 모자라거나 정체를 드러내기 전·후가 맞지 않음 / 전쟁: 사다리가 아직 낮음 */
  | 'locked'
  /** 선택 사건이 먼저다 */
  | 'event';

export interface PurchaseCheck {
  ok: boolean;
  cost: number;
  reason?: PurchaseBlock;
}

export function costMult(w: World): number {
  const f = w.cfg.family;
  return f === 'ai' ? aiCostMult(w) : f === 'war' ? warCostMult(w) : w.traits.costMult;
}

const priceAt = (base: number, factor: number): number => Math.max(1, Math.round(base * factor));

function withoutResearch(w: World, c: Content) {
  const nodes = ix(c).node;
  return computeTraits(c, w.cfg.originId, w.owned.filter(id => !nodes.get(id)?.researchStep));
}

export function nodeCost(w: World, node: NodeDef): number {
  return priceAt(node.cost, costMult(w));
}

/** 개연성 비용. 연접 규칙: 사변(T4) 노드를 겹칠수록 가정이 곱해져 더 많이 깎인다. */
export function plausibilityCost(w: World, node: NodeDef): number {
  const base = node.plausibility ?? 0;
  if (base <= 0) return 0;
  return node.tier === 4 ? Math.round(base * (1 + 0.5 * w.t4Count)) : base;
}

/** 계열 조건(역량·정체·사다리)을 채웠는가 */
export function nodeUnlocked(w: World, c: Content, node: NodeDef): boolean {
  if (node.minCap !== undefined && (!w.ai || w.ai.cap < node.minCap)) return false;
  if (node.revealed !== undefined && (!w.ai || w.ai.revealed !== node.revealed)) return false;
  if (node.minRung !== undefined && (!w.war || w.war.top < node.minRung)) return false;
  const fam = node.family ?? 'bio';
  if (fam === 'ai' && aiLocked(w, c, node)) return false;
  if (fam === 'war' && warLocked(w, c, node)) return false;
  return true;
}

export function canPurchase(w: World, c: Content, id: string): PurchaseCheck {
  const node = ix(c).node.get(id);
  if (!node) return { ok: false, cost: 0, reason: 'requires' };
  const cost = nodeCost(w, node);
  if (w.ended) return { ok: false, cost, reason: 'ended' };
  if (w.owned.includes(id)) return { ok: false, cost, reason: 'owned' };
  if (node.isOrigin) return { ok: false, cost, reason: 'origin' };
  if ((node.family ?? 'bio') !== w.cfg.family) return { ok: false, cost, reason: 'originLocked' };
  if (node.origins && !node.origins.includes(w.cfg.originId)) return { ok: false, cost, reason: 'originLocked' };
  if (node.excludes && node.excludes.some((e) => w.owned.includes(e))) return { ok: false, cost, reason: 'excluded' };
  if (node.researchStep === 'piece' && w.owned.some(key => ix(c).node.get(key)?.researchStep === 'variant'))
    return { ok: false, cost, reason: 'excluded' };
  if (node.requires && !node.requires.every((r) => w.owned.includes(r))) return { ok: false, cost, reason: 'requires' };
  if (node.requiresAny && node.requiresAny.length > 0 && !node.requiresAny.some((r) => w.owned.includes(r))) {
    return { ok: false, cost, reason: 'requires' };
  }
  if (!nodeUnlocked(w, c, node)) return { ok: false, cost, reason: 'locked' };
  if (w.event) return { ok: false, cost, reason: 'event' };
  if (w.insight < cost) return { ok: false, cost, reason: 'insight' };
  return { ok: true, cost };
}

export function purchase(w: World, c: Content, id: string): boolean {
  const chk = canPurchase(w, c, id);
  if (!chk.ok) return false;
  const node = ix(c).node.get(id);
  if (!node) return false;
  if (w.researchInsight) {
    const baseline = priceAt(node.cost, withoutResearch(w, c).costMult);
    w.researchInsight.saved += baseline - chk.cost;
  }
  w.insight -= chk.cost;
  w.insightSpent += chk.cost;
  w.plausibility = Math.max(0, w.plausibility - plausibilityCost(w, node));
  if (node.tier === 4) w.t4Count++;
  w.owned.push(id);
  if (w.war && node.effects.some(effect => effect.trait === 'auto' || effect.trait === 'race')) trackWarAdoption(w, id);
  const fam = w.cfg.family;
  if (fam === 'bio') w.traits = computeTraits(c, w.cfg.originId, w.owned);
  else if (fam === 'ai') aiRecompute(w, c);
  else warRecompute(w, c);
  if (node.exposure) w.exposure = Math.min(100, w.exposure + node.exposure);
  pushLog(w, 'node', 'node', { node: id, cost: chk.cost });
  if (node.trigger) {
    if (node.trigger === 'multiSeed') multiSeed(w, c);
    else if (fam === 'ai') aiTrigger(w, c, node.trigger);
    else if (fam === 'war') warTrigger(w, c, node.trigger);
  }
  refreshStats(w, c);
  return true;
}

/** 이 판의 스테이지 (편의) */
export { stageOf };
