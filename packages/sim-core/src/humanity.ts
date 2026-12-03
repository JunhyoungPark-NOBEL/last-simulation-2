/**
 * 인류의 대응. 상대는 '치료제 하나'가 아니라 세 겹의 방어층이다.
 *  - 예방층: 감시망. 드러난 환자·사망이 노출(0~100)을 올리고, 노출이 경보 단계를 정한다.
 *  - 대응층: 경보 단계에 따른 거리두기·국경 통제, 그리고 눈에 보이는 프로젝트(간트).
 *  - 회복력층: 기둥 연쇄의 완충 (pillars.ts) 과 공급망·피난처 계획.
 */
import type { AlertLevel, Content, HumanityState, PrepDef, ProjectDef, ProjectState, RegionDef, RegionState, World } from './types';
import { T } from './tuning';
import { alive, clamp, ix, prepOf, pushLog, stageOf } from './util';
import { award } from './discovery';

/** 이 판의 사회적 신뢰 배율 (스테이지가 정한다. 1 = 기본) */
function publicTrust(w: World, c: Content): number {
  return stageOf(w, c)?.mods?.publicTrust ?? 1;
}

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
  const trust = publicTrust(w, c);
  for (let i = 0; i < w.regions.length; i++) {
    const r = w.regions[i];
    const d = c.regions[i];
    const N = alive(r);
    if (N < 1 || r.S < 1) continue;
    const uptake = (0.5 + 0.5 * (r.pillars.info / 100)) * (1 - 0.4 * t.misinfo) * trust;
    if (r.V / N > 0.9 * uptake) continue;
    const share = d.income === 'high' ? 1 : 0.4 + 1.2 * prep.coordination;
    const rate =
      T.bio.vaccRate[d.income] * share * (r.pillars.logi / 100) * (0.5 + 0.5 * (r.pillars.health / 100)) * uptake;
    const dose = Math.min(r.S, N * rate) * hum.vaccineEff;
    r.S -= dose;
    r.V += dose;
  }
}

/**
 * 노출에 맞춰 경보를 올린다. 비상·총력으로 오를 때는 살아 있는 모든 권역이 함께 조치를 올린다
 * (첫 물결의 봉쇄는 세계가 서로 따라 한다). 경계에 처음 닿으면 국경이 닫히기 시작한다.
 */
function raiseAlert(w: World): void {
  const th = T.alert.thresholds;
  while (w.alert < 4 && w.exposure >= th[w.alert]) {
    w.alert = (w.alert + 1) as AlertLevel;
    const first = w.alertAt[w.alert] < 0;
    if (first) w.alertAt[w.alert] = w.tick;
    pushLog(w, 'alert', 'alert', { level: w.alert });
    if (first && w.alert === 2) pushLog(w, 'alert', 'bioBorders');
    if (w.alert < 3) continue;
    // 이미 그 단계 이상인 권역도 푸는 날짜를 처음부터 다시 센다 (격상 당일에 혼자 풀지 않게)
    for (const r of w.regions) {
      if (alive(r) < 1) continue;
      if ((r.measureLevel ?? 0) < w.alert) r.measureLevel = w.alert;
      r.calmDays = 0;
    }
  }
}

/**
 * 첫 보고: 아무도 모르던 병이 처음 윗선에 보고되는 순간. 한 판에 한 번, 경보가 한 번도 오르지 않았을 때만 열린다.
 * 보고는 드러난 환자가 가장 많은 권역에서 올라온다 (발원지가 아니라 감시가 촘촘한 곳일 때가 많다).
 */
function openReport(w: World): void {
  const R = T.report;
  if (w.event || (w.hum.reportAt ?? -1) >= 0 || w.alertAt[1] >= 0 || w.exposure < R.exposure) return;
  let best = -1;
  for (let i = 0; i < w.regions.length; i++) if (best < 0 || w.regions[i].visI > w.regions[best].visI) best = i;
  const region = best >= 0 && w.regions[best].visI > 0 ? w.regions[best].id : w.cfg.startRegion;
  w.hum.reportAt = w.tick;
  w.event = {
    kind: 'report',
    at: w.tick,
    args: { region, exposure: Math.round(w.exposure) },
    choices: [
      { id: 'leave', label: '그대로 두기', hint: '보고가 위로 올라갑니다. 경보가 주의로 오르고 원인 규명이 시작됩니다.' },
      {
        id: 'bury',
        label: '덮어 두기',
        hint: `윗선에서 보고가 멈춥니다. 노출이 ${R.bury} 내려가고, ${R.hold}일 동안 경보가 오르지 않습니다.`,
        cost: R.cost,
      },
    ],
  };
}

/**
 * 역병의 선택 사건에 답한다 (지금은 첫 보고뿐). 처리되면 true.
 * 고른 답을 일지에 먼저 적고 그 결과(경보 격상 · 발견)를 뒤에 적는다. 엔진은 역병의 답을 따로 적지 않는다.
 */
export function bioChoose(w: World, c: Content, choice: string): boolean {
  const ev = w.event;
  if (!ev || ev.kind !== 'report' || (choice !== 'leave' && choice !== 'bury')) return false;
  w.event = null;
  pushLog(w, 'event', 'choice', { kind: ev.kind, choice });
  const R = T.report;
  if (choice === 'leave') {
    // 보고가 그대로 올라가 그날로 경보가 주의로 오른다
    w.exposure = Math.max(w.exposure, T.alert.thresholds[0]);
    raiseAlert(w);
  } else {
    w.exposure = Math.max(0, w.exposure - R.bury);
    w.hum.alertHold = w.tick + R.hold;
    award(w, c, 'report_buried');
  }
  return true;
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

  // 2. 노출: 드러난 상황을 좇는다. 오를 때는 빠르고, 한참 가라앉아야 천천히 내려간다
  const E = T.exposure;
  const A = T.alert;
  const target = Math.min(
    100,
    E.caseWeight * Math.log10(1 + vis / E.caseScale) + E.deathWeight * Math.log10(1 + w.stats.visDeaths / E.deathScale),
  );
  if (target > w.exposure) w.exposure += (target - w.exposure) * A.rise;
  else if (target < w.exposure - A.decayGap) w.exposure = Math.max(0, w.exposure + (target - w.exposure) * A.decay);

  // 3. 경보 단계. 첫 보고가 올라온 날은 답을 듣기 전이라 오르지 않고, 보고를 덮었다면 정한 날까지 오르지 않는다.
  //    스테이지가 처음부터 건 경보(보스 스테이지)는 바닥이다: 노출이 가라앉아도 그 아래로는 내려가지 않는다
  openReport(w);
  if (!w.event && w.tick >= (hum.alertHold ?? -1)) raiseAlert(w);
  const floor = stageOf(w, c)?.mods?.alert ?? 0;
  if (w.alert > floor && w.exposure < A.thresholds[w.alert - 1] - A.hysteresis) {
    w.alert = (w.alert - 1) as AlertLevel;
    pushLog(w, 'alert', 'alertDown', { level: w.alert });
  }

  // 4. 권역 정책. 조치를 올릴 때는 함께 올리고, 푸는 때는 권역마다 다르다
  const trust = publicTrust(w, c);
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
    // 경계까지는 세계 경보를 따르고, 그 위는 눈앞에 쌓인 환자를 보고 정한다
    let want = Math.min(w.alert, 2);
    if (w.alert >= 1) {
      const vp = r.visI / N;
      if (vp > A.localPrev[2]) want = Math.max(want, w.alert >= 4 ? 4 : 3);
      else if (vp > A.localPrev[1]) want = Math.max(want, 3);
      else if (vp > A.localPrev[0]) want = Math.max(want, 2);
    }
    // 상황이 조치보다 가벼운 날이 이어져야 한 단계 푼다
    const was = r.measureLevel ?? 0;
    let lv = was;
    if (want >= was) {
      lv = want;
      r.calmDays = 0;
    } else {
      r.calmDays = (r.calmDays ?? 0) + 1;
      if (r.calmDays >= A.calmDays) {
        lv = was - 1;
        r.calmDays = 0;
      }
    }
    r.measureLevel = lv;
    if (was >= 3 && lv < 3 && (hum.liftAt ?? -1) < 0) {
      hum.liftAt = w.tick;
      pushLog(w, 'alert', 'bioLift', { region: r.id });
    }
    // 조치의 대가: 물류나 식량이 위태로우면 봉쇄를 풀 수밖에 없다 (생계가 방역을 이긴다)
    const strain = clamp((Math.min(r.pillars.logi, r.pillars.food) - A.strainFloor) / A.strainSpan, 0.25, 1);
    r.distancing = A.distancing[lv] * strain;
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
      (1 - 0.3 * t.misinfo) *
      trust;
    const fear = clamp((r.dToday / N) * 5000, 0, 0.4);
    r.compliance = clamp(baseComp + fear * (1 - baseComp), 0, 1);
    r.mitigation = (r.distancing / 0.9) * prep.respond[d.income] * r.compliance;
    // 국경과 프로젝트 자금은 세계 경보를 따른다
    r.border = A.border[w.alert] * Math.sqrt(r.pillars.gov / 100) * (0.5 + 0.5 * strain);
    if (w.alert >= 3 && lv >= 3 && r.compliance < 0.35) award(w, c, 'fatigue_break');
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
