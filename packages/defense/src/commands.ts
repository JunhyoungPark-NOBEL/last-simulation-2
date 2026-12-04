import { CARDS, CARD_FX, ENEMIES, FACILITIES, GUARDIAN_DEFS, GUARDIAN_FX, NORM_FX, TRAIT_BIT, TUNE } from './data';
import { cardFacilityLevel, combatPaused, COMBAT_XP } from './combat';
import { availableCheckpoint, checkpointForSite, checkpointSite, facilityKey } from './checkpoint';
import { LEADER, LEADER_FX } from './leaders';
import { angleDeg, cosDeg, dot } from './map';
import type { Vec } from './map';
import {
  ctxOf,
  eligibleNorms,
  emit,
  enemyVec,
  gainBudget,
  gainTrust,
  gBonus,
  geoOf,
  guardianVec,
  hurt,
  levelOf,
  markEnemy,
  normMods,
  openPick,
  remaining,
  startWave,
  stepCost,
  traitsOf,
} from './sim';
import type { CardId, CmdResult, CombatUpgradeId, DefWorld, Enemy, Facility, FacilityId, GuardianId, GuardianState, NormId, Reason } from './types';

/**
 * 플레이어의 명령. 판을 바로 바꾸고 { ok: true } 또는 { ok: false, reason } 을 돌려준다.
 * 실패한 명령은 판을 바꾸지 않는다. 이유의 문장은 text.ts 의 REASON_TEXT.
 * 권역은 id('af_w')나 번호로, 수호자는 id('epi')나 출전 순번으로 가리킨다.
 * 선택 중에는 해당 선택 명령만 받는다.
 * 버튼을 미리 흐리게 할 수 있도록 같은 검사를 …Block 함수로도 내놓는다 (null = 할 수 있음).
 */

export type RegionRef = string | number;
export type GuardianRef = GuardianId | number;

const OK = (): CmdResult => ({ ok: true });
const no = (reason: Reason): CmdResult => ({ ok: false, reason });

/** 끝났거나 고르는 중이면 그 이유 */
function busy(w: DefWorld): Reason | null {
  if (w.ended) return 'ended';
  if (combatPaused(w)) return 'picking';
  return null;
}

/** 권역 id 또는 번호 → 권역 번호 (없으면 -1) */
export function regionIndex(w: DefWorld, ref: RegionRef): number {
  if (typeof ref === 'number') return Number.isInteger(ref) && ref >= 0 && ref < w.regions.length ? ref : -1;
  return w.regions.findIndex((r) => r.id === ref);
}

/** 수호자 id 또는 순번 → 순번 (없으면 -1) */
export function guardianIndex(w: DefWorld, ref: GuardianRef): number {
  if (typeof ref === 'number') return Number.isInteger(ref) && ref >= 0 && ref < w.guardians.length ? ref : -1;
  return w.guardians.findIndex((g) => g.id === ref);
}

function siteAt(w: DefWorld, region: RegionRef, site: number): { ri: number; f: Facility | null } | Reason {
  const b = busy(w);
  if (b) return b;
  const ri = regionIndex(w, region);
  if (ri < 0) return 'region';
  const reg = w.regions[ri];
  if (!Number.isInteger(site) || site < 0 || (site >= reg.sites.length && !checkpointForSite(w, ri, site))) return 'site';
  return { ri, f: reg.sites[site] ?? null };
}

function pay(w: DefWorld, cost: number): void {
  w.budget -= cost;
  w.stats.spent += cost;
}

// ───────── 시설 ─────────

/** 짓기를 막는 이유 */
export function buildBlock(w: DefWorld, region: RegionRef, site: number, kind: FacilityId): Reason | null {
  const at = siteAt(w, region, site);
  if (typeof at === 'string') return at;
  if (at.f) return 'occupied';
  if (!Object.prototype.hasOwnProperty.call(FACILITIES, kind)) return 'kind';
  const line = checkpointForSite(w, at.ri, site);
  if (line) {
    if (kind !== 'block') return 'kind';
    if (checkpointSite(w, at.ri, line.key) !== site) return 'occupied';
  } else if (kind === 'block' && !availableCheckpoint(w, at.ri)) return 'occupied';
  if (w.budget < stepCost(w, kind, 1)) return 'budget';
  return null;
}

/** 빈 자리에 시설을 짓는다 */
export function build(w: DefWorld, region: RegionRef, site: number, kind: FacilityId): CmdResult {
  const why = buildBlock(w, region, site, kind);
  if (why) return no(why);
  const ri = regionIndex(w, region);
  const cost = stepCost(w, kind, 1);
  const line = kind === 'block' ? checkpointForSite(w, ri, site) ?? availableCheckpoint(w, ri) : undefined;
  const location = line ? { road: line.key } : {};
  pay(w, cost);
  const sites = w.regions[ri].sites;
  while (sites.length < site) sites.push(null);
  sites[site] = { kind, level: 1, spent: cost, cd: 0, stun: 0, kills: 0, ...location };
  emit(w, { type: 'build', region: w.regions[ri].id, site, kind, level: 1, ...location });
  return OK();
}

/** 올리기를 막는 이유 */
export function upgradeBlock(w: DefWorld, region: RegionRef, site: number): Reason | null {
  const at = siteAt(w, region, site);
  if (typeof at === 'string') return at;
  if (!at.f) return 'empty';
  if (at.f.level >= 3) return 'maxLevel';
  if (w.budget < stepCost(w, at.f.kind, (at.f.level + 1) as 2 | 3)) return 'budget';
  return null;
}

/** 시설을 한 단계 올린다 (1 → 2 → 3) */
export function upgrade(w: DefWorld, region: RegionRef, site: number): CmdResult {
  const why = upgradeBlock(w, region, site);
  if (why) return no(why);
  const ri = regionIndex(w, region);
  const f = w.regions[ri].sites[site]!;
  const next = (f.level + 1) as 2 | 3;
  const cost = stepCost(w, f.kind, next);
  pay(w, cost);
  f.level = next;
  f.spent += cost;
  emit(w, { type: 'upgrade', region: w.regions[ri].id, site, kind: f.kind, level: next, road: checkpointForSite(w, ri, site)?.key });
  return OK();
}

/** 팔면 돌려받는 예산 */
export function sellValue(f: Facility): number {
  return Math.floor(f.spent * TUNE.sellBack);
}

/** 시설을 허물고 들인 예산의 일부를 돌려받는다. 붙잡혀 있던 위협은 풀려난다 */
export function sell(w: DefWorld, region: RegionRef, site: number): CmdResult {
  const at = siteAt(w, region, site);
  if (typeof at === 'string') return no(at);
  if (!at.f) return no('empty');
  const { ri, f } = at;
  const road = checkpointForSite(w, ri, site)?.key;
  w.budget += sellValue(f);
  w.regions[ri].sites[site] = null;
  const key = facilityKey(ri, site);
  for (const e of w.enemies)
    if (e.holdBy === key) {
      e.hold = 0;
      e.holdBy = -1;
    }
  emit(w, { type: 'sell', region: w.regions[ri].id, site, kind: f.kind, level: f.level, road });
  return OK();
}

// ───────── 규범 ─────────

/** 보여 준 셋 가운데 하나를 고른다. 고르면 판이 다시 흐른다 */
export function chooseNorm(w: DefWorld, id: NormId): CmdResult {
  if (w.ended) return no('ended');
  const offer = w.norms.offer;
  if (!offer) return no('noOffer');
  if (!offer.includes(id)) return no('norm');
  w.norms.picked.push(id);
  w.norms.offer = null;
  w.combat.readyAt = Math.max(w.combat.readyAt, w.time + 6);
  if (id === 'reserve') gainBudget(w, NORM_FX.reserve, 'norm');
  emit(w, { type: 'norm', norm: id });
  while (w.norms.queued > 0 && !w.norms.offer) {
    w.norms.queued--;
    openPick(w);
  }
  return OK();
}

/** 한 번의 선택이 끝나면 초과 XP를 다음 레벨에 넘긴다. 한꺼번에 여러 창을 열지 않는다. */
export function chooseCombatUpgrade(w: DefWorld, id: CombatUpgradeId): CmdResult {
  if (w.ended) return no('ended');
  const c = w.combat;
  if (!c.offer?.includes(id)) return no('combatUpgrade');
  c.offer = null;
  (c.pickedLevels ??= c.picked.map(() => 1 as const)).push(cardFacilityLevel(w, id));
  c.picked.push(id);
  c.xp -= c.next;
  c.level++;
  c.next = COMBAT_XP[c.level - 1] ?? 0;
  if (!c.next) c.xp = 0;
  c.readyAt = w.time + 6;
  if (id === 'supplies') {
    // 카드에 표시한 수량은 영구 장비의 수입 배율과 관계없이 같다.
    w.budget += 35;
    w.stats.earned.combat += 35;
  } else if (id === 'repair') {
    w.trustMax += 6;
    w.trust += 6;
  } else if (id === 'coordination') {
    for (const g of w.guardians) g.cd *= 0.85;
  } else if (id === 'insulation') {
    for (const r of w.regions) for (const f of r.sites) if (f) f.stun *= 0.70;
  }
  emit(w, { type: 'combatUpgrade', level: c.level, upgrade: id });
  if (w.norms.queued > 0) {
    w.norms.queued--;
    openPick(w);
  }
  return OK();
}

// ───────── 취약점 카드 ─────────

function visibleSet(w: DefWorld): Set<number> {
  const ctx = ctxOf(w);
  const out = new Set<number>();
  for (let i = 0; i < ctx.n; i++) if (ctx.vis[i] && !w.enemies[i].dead) out.add(w.enemies[i].uid);
  return out;
}

/** 봉인할 대상: uid 가 있으면 그것 (보여야 한다), 없으면 신뢰를 많이 깎고 목표에 가까운 것 */
function sealTarget(w: DefWorld, boss: boolean, uid?: number): Enemy | null {
  const vis = visibleSet(w);
  if (uid !== undefined) {
    const e = w.enemies.find((x) => x.uid === uid && !x.dead);
    return e && vis.has(e.uid) && !!ENEMIES[e.kind].boss === boss ? e : null;
  }
  let best: Enemy | null = null;
  let bestKey = -1e9;
  for (const e of w.enemies) {
    const def = ENEMIES[e.kind];
    if (e.dead || !vis.has(e.uid) || !!def.boss !== boss || e.seal > 0) continue;
    const key = def.leak * 4 - remaining(w, e);
    if (key > bestKey) {
      bestKey = key;
      best = e;
    }
  }
  return best;
}

/** 카드를 막는 이유 (uid: 봉인 대상, 없으면 알아서 고른다) */
export function cardBlock(w: DefWorld, id: CardId, uid?: number): Reason | null {
  const b = busy(w);
  if (b) return b;
  const c = w.cards.find((x) => x.id === id);
  if (!c) return 'card';
  const def = CARDS[id];
  if (!def.active) return 'passive';
  if (c.cd > 0) return 'cardCd';
  if (def.kind === 'seal') {
    const wave = w.waves.started - 1;
    if (wave >= 0 && c.usedWave === wave) return 'usedThisWave';
    if (!sealTarget(w, !!def.boss, uid)) return 'noTarget';
  }
  return null;
}

/** 누르는 카드를 쓴다 (공개 · 봉인) */
export function playCard(w: DefWorld, id: CardId, uid?: number): CmdResult {
  const why = cardBlock(w, id, uid);
  if (why) return no(why);
  const c = w.cards.find((x) => x.id === id)!;
  const def = CARDS[id];
  let target = 0;
  if (def.kind === 'reveal') {
    const t = CARD_FX.revealTime(c.level);
    w.fx.reveal = Math.max(w.fx.reveal, t);
    for (const e of w.enemies) if (!e.dead && ENEMIES[e.kind].family === def.family) markEnemy(e, t, CARD_FX.revealMark);
    // 교차 확인: 경보를 한 번 더 확인하는 동안 오작동으로 시설이 멈추지 않는다 (시스템 복구와 같은 효과)
    if (id === 'revealAlarm') w.fx.jamImmune = Math.max(w.fx.jamImmune, t);
  } else {
    const e = sealTarget(w, !!def.boss, uid)!;
    if (def.boss) e.phaseSealed = true;
    e.seal = Math.max(e.seal, def.boss ? CARD_FX.sealBossTime(c.level) : CARD_FX.sealTime(c.level));
    e.v = 0;
    c.usedWave = w.waves.started - 1;
    target = e.uid;
  }
  c.cd = def.cd;
  c.used++;
  emit(w, { type: 'card', card: id, uid: target });
  return OK();
}

// ───────── 수호자 ─────────

/** 수호자가 지금 가장 가까이 있는 권역 번호 */
export function guardianRegion(w: DefWorld, g: GuardianState): number {
  if (g.b < 0) return g.a;
  const wv = geoOf(w).wv;
  const p = guardianVec(w, g, [0, 0, 0]);
  return dot(p, wv[g.b]) > dot(p, wv[g.a]) ? g.b : g.a;
}

/** 수호자를 권역으로 보낸다. 곧장 날아가고, 날아가는 중이면 지금 목적지를 거쳐 간다 */
export function moveGuardian(w: DefWorld, ref: GuardianRef, region: RegionRef): CmdResult {
  const b = busy(w);
  if (b) return no(b);
  const gi = guardianIndex(w, ref);
  if (gi < 0) return no('guardian');
  const g = w.guardians[gi];
  if (g.away > 0) return no('away');
  const ri = regionIndex(w, region);
  if (ri < 0) return no('region');
  if (g.b < 0) {
    if (ri !== g.a) {
      g.b = ri;
      g.d = 0;
    }
    g.next = -1;
    return OK();
  }
  if (ri === g.b) g.next = -1;
  else if (ri === g.a) {
    // 되돌아간다
    const wv = geoOf(w).wv;
    const len = angleDeg(wv[g.a], wv[g.b]);
    g.a = g.b;
    g.b = ri;
    g.d = Math.max(0, len - g.d);
    g.next = -1;
  } else g.next = ri;
  return OK();
}

function near(w: DefWorld, at: Vec, range: number): Enemy[] {
  const cosR = cosDeg(range);
  const p: Vec = [0, 0, 0];
  return w.enemies.filter((e) => !e.dead && dot(enemyVec(w, e, p), at) >= cosR);
}

/** 수호자 곁에만 걸리는 기술의 반경 (판 전체에 걸리는 기술은 0) */
function skillRange(id: GuardianId): number {
  return id === 'epi' ? TUNE.aura : id === 'neg' ? GUARDIAN_FX.negRange : id === 'align' ? GUARDIAN_FX.alignRange : 0;
}

/** 대응팀 공격 속도 효과를 건다 (시스템 복구 · 인력 증원이 함께 쓴다). 시간도 세기도 긴 쪽 · 센 쪽을 남겨, 먼저 건 효과가 짧아지지 않게 한다 */
function addRate(w: DefWorld, t: number, k: number): void {
  const cur = w.fx.rate;
  w.fx.rate = { t: Math.max(cur.t, t), k: Math.max(cur.t > 0 ? cur.k : 0, k) };
}

/** 궤도 타격의 대상: 보이는 것 가운데 보스 → 대형 → 체력 순 */
function orbitTarget(w: DefWorld): Enemy | null {
  const vis = visibleSet(w);
  let best: Enemy | null = null;
  let bestKey = -1;
  for (const e of w.enemies) {
    if (e.dead || !vis.has(e.uid)) continue;
    const key = (ENEMIES[e.kind].boss ? 2e6 : 0) + (traitsOf(e) & TRAIT_BIT.big ? 1e6 : 0) + e.hp;
    if (key > bestKey) {
      bestKey = key;
      best = e;
    }
  }
  return best;
}

/** 기술을 막는 이유 */
export function skillBlock(w: DefWorld, ref: GuardianRef): Reason | null {
  const b = busy(w);
  if (b) return b;
  const gi = guardianIndex(w, ref);
  if (gi < 0) return 'guardian';
  const g = w.guardians[gi];
  if (g.away > 0) return 'away';
  if (g.cd > 0) return 'skillCd';
  // 눌러도 아무것도 바뀌지 않으면 막는다 (재사용 대기만 날리지 않게)
  if (g.id === 'orbit' && !orbitTarget(w)) return 'noTarget';
  if (g.id === 'rescue' && w.trust >= w.trustMax) return 'noTarget';
  const r = skillRange(g.id);
  if (r > 0) {
    // 숨은 위협도 센다: 역학 조사와 긴급 정지는 드러내기도 한다
    const list = near(w, guardianVec(w, g, [0, 0, 0]), r);
    if (!list.some((e) => g.id !== 'align' || ENEMIES[e.kind].family === 'ai')) return 'noTarget';
  }
  return null;
}

/** 수호자 기술. 대상은 고르지 않는다: 수호자 곁이나 판 전체에 걸린다 */
export function useSkill(w: DefWorld, ref: GuardianRef): CmdResult {
  const why = skillBlock(w, ref);
  if (why) return no(why);
  const g = w.guardians[guardianIndex(w, ref)];
  const p = gBonus(w, g.id).power;
  const at = guardianVec(w, g, [0, 0, 0]);
  switch (g.id) {
    case 'epi':
      for (const e of near(w, at, skillRange('epi'))) {
        e.reveal = Math.max(e.reveal, GUARDIAN_FX.epiTime);
        markEnemy(e, GUARDIAN_FX.epiTime, GUARDIAN_FX.epiMark * p);
      }
      break;
    case 'comm':
      w.fx.shield = { t: GUARDIAN_FX.commTime, k: Math.min(0.9, GUARDIAN_FX.commShield * p) };
      break;
    case 'rescue':
      gainTrust(w, GUARDIAN_FX.rescueTrust * p);
      break;
    case 'neg':
      for (const e of near(w, at, skillRange('neg'))) {
        const def = ENEMIES[e.kind];
        e.stun = Math.max(e.stun, GUARDIAN_FX.negStun * p * (def.family === 'war' ? 1.5 : 1) * (def.boss ? 0.3 : 1));
        e.v = 0;
      }
      break;
    case 'earth':
      w.fx.range = { t: GUARDIAN_FX.earthTime, k: GUARDIAN_FX.earthRangeK * p };
      break;
    case 'orbit': {
      const t = orbitTarget(w)!;
      hurt(w, t, GUARDIAN_FX.orbitDmg * p, traitsOf(t) & TRAIT_BIT.big ? 1.5 : 1);
      break;
    }
    case 'align':
      for (const e of near(w, at, skillRange('align'))) {
        if (ENEMIES[e.kind].family !== 'ai') continue;
        e.reveal = Math.max(e.reveal, 8);
        e.stun = Math.max(e.stun, GUARDIAN_FX.alignStun * p * (ENEMIES[e.kind].boss ? 0.3 : 1));
        e.v = 0;
      }
      break;
    case 'sys':
      for (const r of w.regions) for (const f of r.sites) if (f) f.stun = 0;
      addRate(w, GUARDIAN_FX.sysTime, GUARDIAN_FX.sysRate * p);
      w.fx.jamImmune = Math.max(w.fx.jamImmune, GUARDIAN_FX.sysTime);
      break;
  }
  g.cd = GUARDIAN_DEFS[g.id].cd * gBonus(w, g.id).cooldown * normMods(w).skillCd;
  emit(w, { type: 'skill', guardian: g.id, region: w.regions[guardianRegion(w, g)].id });
  return OK();
}

// ───────── 지도자 ─────────

/** 지도자 버튼을 막는 이유 */
export function leaderBlock(w: DefWorld): Reason | null {
  const b = busy(w);
  if (b) return b;
  const id = w.leader.id;
  if (!id) return 'leader';
  const def = LEADER[id];
  if (def.charges > 0 && w.leader.used >= def.charges) return 'noCharges';
  if (w.leader.cd > 0) return 'leaderCd';
  if (id === 'emergencyOrder' && w.leader.waveLoss <= 0) return 'noTarget';
  if (id === 'trustSurge' && w.trust >= w.trustMax) return 'noTarget';
  if (id === 'fastTrack' && !eligibleNorms(w).length) return 'noTarget';
  if (id === 'aiAudit' && !w.enemies.some((e) => !e.dead && ENEMIES[e.kind].family === 'ai')) return 'noTarget';
  if (id === 'relief' && reliefLack(w)) return 'noTarget';
  return null;
}

/**
 * 인력 증원을 쓸 데가 없는 까닭: 대응팀이 하나도 없으면 'team', 대응팀은 있어도 지도에 위협이 없으면 'threat'.
 * 쓸 수 있으면 null. leaderBlock 이 막고, 흐린 까닭의 글(leaderBlockText)이 둘을 가른다
 */
export function reliefLack(w: DefWorld): 'team' | 'threat' | null {
  if (!w.regions.some((r) => r.sites.some((f) => f?.kind === 'respond'))) return 'team';
  if (!w.enemies.some((e) => !e.dead)) return 'threat';
  return null;
}

/** 지도자 고유 능력. 버튼 하나, 대상은 알아서 정한다 */
export function useLeader(w: DefWorld): CmdResult {
  const why = leaderBlock(w);
  if (why) return no(why);
  const id = w.leader.id!;
  const p = w.cfg.bonus.leaderPower;
  switch (id) {
    case 'emergencyOrder':
      w.trust = Math.min(w.trustMax, w.trust + w.leader.waveLoss * Math.min(1, LEADER_FX.refund * p));
      w.leader.waveLoss = 0;
      break;
    case 'budgetSurge':
      gainBudget(w, LEADER_FX.budget * p, 'leader');
      break;
    case 'trustSurge':
      gainTrust(w, LEADER_FX.trust * p);
      break;
    case 'fastTrack':
      openPick(w);
      break;
    case 'globalSlow':
      w.fx.slow = { t: LEADER_FX.slowT * p, k: LEADER_FX.slow };
      break;
    case 'rally':
      for (const g of w.guardians) {
        if (g.away > 0) {
          g.away = 0;
          emit(w, { type: 'back', guardian: g.id });
        }
        g.cd = 0;
      }
      w.fx.aura = { t: LEADER_FX.rallyT, k: LEADER_FX.rallyAura * p };
      break;
    case 'aiAudit':
      for (const e of w.enemies) {
        if (e.dead || ENEMIES[e.kind].family !== 'ai') continue;
        e.reveal = Math.max(e.reveal, 8);
        e.stun = Math.max(e.stun, LEADER_FX.auditStun * p * (ENEMIES[e.kind].boss ? 0.3 : 1));
        e.v = 0;
      }
      break;
    case 'relief':
      addRate(w, LEADER_FX.reliefT, LEADER_FX.reliefRate * p);
      break;
  }
  w.leader.used++;
  w.leader.cd = LEADER[id].cooldown;
  emit(w, { type: 'leader', effect: id });
  return OK();
}

// ───────── 물결 ─────────

/** 지금 앞당겨 부르면 받을 예산 */
export function earlyBonus(w: DefWorld): number {
  if (w.waves.nextIn <= 0) return 0;
  return Math.min(TUNE.earlyCap, TUNE.early * w.waves.nextIn) * w.cfg.bonus.income;
}

/** 다음 물결을 앞당기는 것을 막는 이유 */
export function callBlock(w: DefWorld): Reason | null {
  const b = busy(w);
  if (b) return b;
  if (w.cfg.noWaves || w.waves.started >= levelOf(w).waves.length) return 'noWave';
  if (w.waves.nextIn <= 0) return 'spawning';
  return null;
}

/** 다음 물결을 바로 부른다. 남은 카운트다운만큼 예산을 받는다 (첫 물결이면 '시작' 버튼) */
export function callWaveEarly(w: DefWorld): CmdResult {
  const why = callBlock(w);
  if (why) return no(why);
  const sec = w.waves.nextIn;
  gainBudget(w, Math.min(TUNE.earlyCap, TUNE.early * sec), 'early');
  w.stats.earlySec += sec;
  w.stats.earlyCalls++;
  startWave(w, Math.round(sec * 10) / 10);
  return OK();
}
