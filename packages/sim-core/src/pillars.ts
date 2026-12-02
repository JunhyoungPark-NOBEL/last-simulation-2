import { PILLAR_IDS } from './types';
import type { Content, PillarId, Pillars, World } from './types';
import { T } from './tuning';
import { alive, civIndex, clamp, deficit, prepOf, pushLog } from './util';
import { award } from './discovery';

/**
 * 기둥 의존망. DEPS[p][q] = w 는 "p 는 q 에 w 만큼 기댄다"는 뜻.
 * q 가 기준선 아래로 내려가면 그 결손이 p 의 목표치를 끌어내린다.
 */
export const DEPS: Record<PillarId, Partial<Record<PillarId, number>>> = {
  food: { energy: 0.25, logi: 0.4, eco: 0.3 },
  energy: { logi: 0.3, gov: 0.2 },
  health: { energy: 0.25, logi: 0.25, gov: 0.2 },
  gov: { food: 0.4, info: 0.2 },
  info: { energy: 0.3, gov: 0.2 },
  logi: { energy: 0.3, gov: 0.25, info: 0.1 },
  eco: {},
};

/** 허브 가중 물류 평균 = 세계 교역망의 건전성 */
export function tradeHealth(w: World, c: Content): number {
  let wsum = 0;
  let vsum = 0;
  for (let i = 0; i < w.regions.length; i++) {
    const d = c.regions[i];
    const wgt = d.hub * d.pop;
    wsum += wgt;
    vsum += wgt * w.regions[i].pillars.logi;
  }
  return wsum > 0 ? vsum / wsum : 0;
}

/** 기둥 한 틱: 스트레스와 의존 결손으로 목표치를 구하고, 그쪽으로 움직인다. */
export function pillarTick(w: World, c: Content): void {
  const prep = prepOf(w, c);
  const trade = tradeHealth(w, c);
  w.stats.tradeHealth = trade;
  const tradeDef = deficit(trade);
  const plan = w.hum.supplyPlan ? 0.6 : 1;

  for (let i = 0; i < w.regions.length; i++) {
    const r = w.regions[i];
    const d = c.regions[i];
    const res = prep.resilience[d.income];
    const damp = 1 - T.stress.resilienceDamp * res;
    const N = alive(r);
    const lost = clamp(1 - N / r.pop0, 0, 1);
    const next: Pillars = { ...r.pillars };

    for (const p of PILLAR_IDS) {
      const v = r.pillars[p];
      const own = r.base[p] * r.stress[p];
      let target = r.base[p] - own;

      let topDep: PillarId | null = null;
      let topLoss = 0;
      const deps = DEPS[p];
      for (const q of PILLAR_IDS) {
        const wgt = deps[q];
        if (!wgt) continue;
        const loss = 100 * T.pillar.depGain * wgt * deficit(r.pillars[q]) * damp;
        target -= loss;
        if (loss > topLoss) {
          topLoss = loss;
          topDep = q;
        }
      }

      let tradeLoss = 0;
      if (p === 'food') tradeLoss = 100 * T.trade.food * d.importDep * tradeDef * damp * plan;
      else if (p === 'logi') tradeLoss = 100 * T.trade.logi * tradeDef * damp * plan;
      target -= tradeLoss;

      // 생존 농업: 인구가 크게 줄면 남은 사람이 먹을 것은 생긴다 (생태가 버텨 준다면)
      if (p === 'food') {
        const floor = (45 * Math.pow(lost, 0.7) * r.pillars.eco) / 100;
        if (target < floor) target = floor;
      }
      target = clamp(target, 0, 100);

      const rate = target < v ? T.pillar.downRate : T.pillar.upBase + T.pillar.upRes * res;
      const nv = v + (target - v) * rate;
      next[p] = nv;

      // 경계 통과 감지 (되돌아갈 때는 여유를 둔다)
      const prev = r.warn[p];
      let lvl = prev;
      if (nv < T.pillar.collapse) lvl = 2;
      else if (nv < T.pillar.warn) {
        if (prev === 0) lvl = 1;
        else if (prev === 2 && nv > T.pillar.collapse + 4) lvl = 1;
      } else if (nv > T.pillar.warn + 6) lvl = 0;
      else if (prev === 2) lvl = 1;

      if (lvl > prev) {
        if (lvl === 1 || prev === 0) {
          pushLog(w, 'pillar', 'pillarWarn', { region: r.id, pillar: p });
          award(w, c, 'pillar_warn', p);
          if (topDep && topLoss > own && topLoss > 4) award(w, c, 'cascade', `${topDep}>${p}`);
          if (p === 'food' && tradeLoss > own && tradeLoss > topLoss && r.cumInf / r.pop0 < 0.05) {
            award(w, c, 'import_famine');
          }
        }
        if (lvl === 2) {
          pushLog(w, 'pillar', 'pillarCollapse', { region: r.id, pillar: p });
          award(w, c, 'pillar_collapse', p);
        }
      }
      r.warn[p] = lvl;
    }

    r.pillars = next;
    r.civ = civIndex(next);
    if (!r.collapsed && r.civ < T.pillar.civCollapse) {
      r.collapsed = true;
      pushLog(w, 'pillar', 'regionCollapse', { region: r.id });
      award(w, c, 'region_collapse');
    } else if (r.collapsed && r.civ > T.pillar.civCollapse + 6) {
      r.collapsed = false;
    }
  }
}

/** 기둥 붕괴에 따른 사망: 기근·의료 공백·무질서·혹한 */
export function collapseMortality(w: World, c: Content): void {
  const M = T.mortality;
  for (let i = 0; i < w.regions.length; i++) {
    const r = w.regions[i];
    r.cToday = 0;
    const N = alive(r);
    if (N < 1) continue;
    const p = r.pillars;
    let famine = 0;
    if (p.food < 30) famine = ((30 - p.food) / 30) * M.famine;
    let other = 0;
    if (p.health < 30) other += ((30 - p.health) / 30) * M.health;
    if (p.gov < 20) other += ((20 - p.gov) / 20) * M.gov;
    if (p.energy < 20) {
      other += ((20 - p.energy) / 20) * (c.regions[i].climate === 'cold' ? M.energyCold : M.energy);
    }
    // 흩어진 소수 생존자는 무질서·의료 공백에 덜 노출된다
    other *= Math.sqrt(clamp(N / r.pop0, 0, 1));
    const m = famine + other;
    if (m <= 0) continue;
    const k = 1 - Math.min(m, 0.5);
    r.S *= k;
    r.E *= k;
    r.I *= k;
    r.L *= k;
    r.R *= k;
    r.V *= k;
    r.C *= k;
    const died = N * (1 - k);
    r.deadCollapse += died;
    r.cToday = died;
  }
}
