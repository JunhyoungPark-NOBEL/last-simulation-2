/**
 * 인류의 대응. 상대는 '치료제 하나'가 아니라 세 겹의 방어층이다.
 *  - 예방층: 감시망. 드러난 환자·사망이 노출(0~100)을 올리고, 노출이 경보 단계를 정한다.
 *  - 대응층: 경보 단계에 따른 거리두기·국경 통제, 그리고 눈에 보이는 프로젝트(간트).
 *  - 회복력층: 기둥 연쇄의 완충 (pillars.ts) 과 공급망·피난처 계획.
 */
import type { AlertLevel, Content, HumanityState, PrepDef, ProjectDef, ProjectState, RegionDef, RegionState, World } from './types';
import { T } from './tuning';
import { alive, clamp, ix, prepOf, pushLog } from './util';
import { award } from './discovery';

/** 권역의 감시 역량: 감염자 가운데 드러나는 비율의 상한 */
export function surveillance(r: RegionState, d: RegionDef, prep: PrepDef, hum: HumanityState): number {
  const v =
    prep.prevent[d.income] *
    prep.detection *
    0.6 *
    (r.pillars.health / 100) *
    Math.sqrt(r.pillars.info / 100) *
    (hum.diagnostics ? 1.8 : 1);
  return clamp(v, 0.01, 0.9);
}

/** 프로젝트에 필요한 작업량 (병원체 특성이 일을 늘린다) */
export function workNeeded(w: World, def: ProjectDef): number {
  const t = w.traits;
  if (def.id === 'identify') return def.work * (1 + t.mimic);
  if (def.id === 'diagnostics') return def.work * (1 + t.diagEvasion);
  return def.work;
}

function completeProject(w: World, c: Content, ps: ProjectState): void {
  const hum = w.hum;
  ps.status = 'done';
  ps.doneAt = w.tick;
  ps.progress = ps.need;
  pushLog(w, 'project', 'projectDone', { project: ps.id });
  switch (ps.id) {
    case 'identify':
      hum.identified = true;
      break;
    case 'diagnostics':
      hum.diagnostics = true;
      break;
    case 'therapy':
      hum.therapy = true;
      break;
    case 'vaccine':
      hum.vaccine = true;
      hum.vaccineEff = T.bio.vaccineEff;
      if (w.stats.cumInf / w.stats.pop0 >= 0.5) award(w, c, 'vaccine_late');
      break;
    case 'supply':
      hum.supplyPlan = true;
      break;
    case 'refugeSeal':
      hum.refugeSealed = true;
      break;
    case 'eradication':
      hum.eradication = true;
      break;
    case 'variant':
      hum.vaccineEff = T.bio.vaccineEff;
      hum.variantPending = false;
      break;
  }
}

function projectTick(w: World, c: Content, prep: PrepDef): void {
  const x = ix(c);
  const done = (id: string): boolean => w.projects.some((p) => p.id === id && p.status === 'done');
  const active: ProjectState[] = [];

  for (const ps of w.projects) {
    const def = x.project.get(ps.id);
    if (!def) continue;
    ps.rate = 0;
    ps.need = workNeeded(w, def);
    if (ps.status === 'done') {
      // 개량 백신은 표류가 올 때마다 다시 열린다
      if (ps.id === 'variant' && w.hum.variantPending) {
        ps.status = 'locked';
        ps.progress = 0;
        ps.startedAt = -1;
        ps.doneAt = -1;
      } else continue;
    }
    if (ps.id === 'variant' && !w.hum.variantPending) {
      ps.status = 'hidden';
      continue;
    }
    const reqOk = (def.requires ?? []).every(done);
    const unlocked = w.alert >= def.minAlert && reqOk;

    if (ps.id === 'eradication' && w.traits.reservoir > 0 && (unlocked || ps.startedAt >= 0)) {
      if (ps.status !== 'blocked') {
        ps.status = 'blocked';
        pushLog(w, 'project', 'projectBlocked', { project: ps.id });
        award(w, c, 'eradication_blocked');
      }
      continue;
    }

    if (ps.startedAt >= 0 || unlocked) {
      if (ps.startedAt < 0) {
        ps.startedAt = w.tick;
        pushLog(w, 'project', 'projectStart', { project: ps.id });
      }
      ps.status = 'active';
      active.push(ps);
    } else {
      ps.status = 'locked';
    }
  }

  if (active.length === 0) return;
  const fund =
    T.alert.funding[w.alert] * prep.projectSpeed * (0.5 + 0.5 * prep.coordination) * w.stats.science;
  const share = fund / Math.sqrt(active.length);
  for (const ps of active) {
    ps.rate = share;
    ps.progress += share;
    if (ps.progress >= ps.need) completeProject(w, c, ps);
  }
}

function vaccinate(w: World, c: Content, prep: PrepDef): void {
  const hum = w.hum;
  if (!hum.vaccine) return;
  const t = w.traits;
  for (let i = 0; i < w.regions.length; i++) {
    const r = w.regions[i];
    const d = c.regions[i];
    const N = alive(r);
    if (N < 1 || r.S < 1) continue;
    const uptake = (0.5 + 0.5 * (r.pillars.info / 100)) * (1 - 0.4 * t.misinfo);
    if (r.V / N > 0.9 * uptake) continue;
    const share = d.income === 'high' ? 1 : 0.4 + 1.2 * prep.coordination;
    const rate =
      T.bio.vaccRate[d.income] * share * (r.pillars.logi / 100) * (0.5 + 0.5 * (r.pillars.health / 100)) * uptake;
    const dose = Math.min(r.S, N * rate) * hum.vaccineEff;
    r.S -= dose;
    r.V += dose;
  }
}

/** 인류 한 틱: 가시성 → 노출 → 경보 → 정책 → 프로젝트 → 접종 */
export function humanityTick(w: World, c: Content): void {
  const prep = prepOf(w, c);
  const t = w.traits;
  const hum = w.hum;

  // 1. 가시성
  let vis = 0;
  let visDeathsToday = 0;
  const obscure =
    (1 - t.mimic * (hum.identified ? 0.2 : 1)) *
    (1 - t.diagEvasion * (hum.diagnostics ? 0.4 : 1)) *
    (1 - t.incubHide);
  const deathHide = 1 - t.mimic * (hum.identified ? 0 : 0.6);
  for (let i = 0; i < w.regions.length; i++) {
    const r = w.regions[i];
    const surv = surveillance(r, c.regions[i], prep, hum);
    r.visI = r.I * (1 - t.asym) * surv * obscure;
    vis += r.visI;
    visDeathsToday += r.dToday * clamp(0.15 + surv * 1.6, 0, 1) * deathHide;
  }
  w.stats.visCases = vis;
  w.stats.visDeaths = w.stats.visDeaths * T.exposure.deathMemory + visDeathsToday;

  // 2. 노출
  const E = T.exposure;
  const target = Math.min(
    100,
    E.caseWeight * Math.log10(1 + vis / E.caseScale) + E.deathWeight * Math.log10(1 + w.stats.visDeaths / E.deathScale),
  );
  if (target > w.exposure) w.exposure += (target - w.exposure) * T.alert.rise;
  else if (target < w.exposure - 15) w.exposure = Math.max(0, w.exposure - T.alert.decay);

  // 3. 경보 단계
  const th = T.alert.thresholds;
  while (w.alert < 4 && w.exposure >= th[w.alert]) {
    w.alert = (w.alert + 1) as AlertLevel;
    if (w.alertAt[w.alert] < 0) w.alertAt[w.alert] = w.tick;
    pushLog(w, 'alert', 'alert', { level: w.alert });
  }
  if (w.alert > 0 && w.exposure < th[w.alert - 1] - T.alert.hysteresis) {
    w.alert = (w.alert - 1) as AlertLevel;
    pushLog(w, 'alert', 'alertDown', { level: w.alert });
  }

  // 4. 권역 정책
  for (let i = 0; i < w.regions.length; i++) {
    const r = w.regions[i];
    const d = c.regions[i];
    const N = alive(r);
    if (N < 1) {
      r.distancing = 0;
      r.mitigation = 0;
      r.border = 0;
      continue;
    }
    // 세계 경보가 낮아도, 눈앞에 환자가 쌓이면 그 권역은 먼저 움직인다
    let local: number = w.alert;
    if (w.alert >= 1) {
      const vp = r.visI / N;
      if (vp > 2e-3) local = Math.max(local, 3);
      else if (vp > 2e-4) local = Math.max(local, 2);
    }
    // 조치의 대가: 물류나 식량이 위태로우면 봉쇄를 풀 수밖에 없다 (생계가 방역을 이긴다)
    const strain = clamp((Math.min(r.pillars.logi, r.pillars.food) - T.alert.strainFloor) / T.alert.strainSpan, 0.25, 1);
    r.distancing = T.alert.distancing[local] * strain;
    if (w.alert >= 3 && strain < 0.5) award(w, c, 'lockdown_lifted');
    if (r.distancing > 0.3) {
      r.fatigue = Math.min(1, r.fatigue + 0.0011 * (1 + t.fatigueBoost) * (r.distancing / 0.9));
    } else {
      r.fatigue = Math.max(0, r.fatigue - 0.002);
    }
    const baseComp =
      (0.45 + 0.55 * (r.pillars.info / 100)) *
      Math.sqrt(r.pillars.gov / 100) *
      (1 - 0.75 * r.fatigue) *
      (1 - 0.3 * t.misinfo);
    const fear = clamp((r.dToday / N) * 5000, 0, 0.4);
    r.compliance = clamp(baseComp + fear * (1 - baseComp), 0, 1);
    r.mitigation = (r.distancing / 0.9) * prep.respond[d.income] * r.compliance;
    r.border = T.alert.border[w.alert] * Math.sqrt(r.pillars.gov / 100) * (0.5 + 0.5 * strain);
    if (w.alert >= 3 && local >= 3 && r.compliance < 0.35) award(w, c, 'fatigue_break');
  }

  // 5. 프로젝트와 접종
  projectTick(w, c, prep);
  vaccinate(w, c, prep);
}

/**
 * 역병 계열이 아닌 판에서의 방역: 세계 경보(w.alert)는 그 계열의 몫이므로 쓰지 않고,
 * 권역마다 눈앞의 환자만 보고 거리두기·국경 통제를 건다. 백신 프로젝트는 없다.
 * 병이 한 번도 돌지 않았다면 아무것도 하지 않는다.
 */
export function localResponse(w: World, c: Content): void {
  const prep = prepOf(w, c);
  const t = w.traits;
  let any = false;
  for (const r of w.regions) if (r.seededAt >= 0) any = true;
  if (!any) return;
  for (let i = 0; i < w.regions.length; i++) {
    const r = w.regions[i];
    const d = c.regions[i];
    const N = alive(r);
    const surv = surveillance(r, d, prep, w.hum);
    r.visI = r.I * (1 - t.asym) * surv * (1 - t.mimic) * (1 - t.diagEvasion) * (1 - t.incubHide);
    if (N < 1) {
      r.distancing = 0;
      r.mitigation = 0;
      r.border = 0;
      continue;
    }
    const vp = r.visI / N;
    const local = vp > 2e-3 ? 3 : vp > 2e-4 ? 2 : vp > 2e-5 ? 1 : 0;
    const strain = clamp((Math.min(r.pillars.logi, r.pillars.food) - T.alert.strainFloor) / T.alert.strainSpan, 0.25, 1);
    r.distancing = T.alert.distancing[local] * strain;
    if (r.distancing > 0.3) r.fatigue = Math.min(1, r.fatigue + 0.0011 * (r.distancing / 0.9));
    else r.fatigue = Math.max(0, r.fatigue - 0.002);
    const comp = (0.45 + 0.55 * (r.pillars.info / 100)) * Math.sqrt(r.pillars.gov / 100) * (1 - 0.75 * r.fatigue);
    r.compliance = clamp(comp, 0, 1);
    r.mitigation = (r.distancing / 0.9) * prep.respond[d.income] * r.compliance;
    r.border = T.alert.border[local] * Math.sqrt(r.pillars.gov / 100) * (0.5 + 0.5 * strain);
  }
}
