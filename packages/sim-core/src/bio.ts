/**
 * 생물 계열 플러그인.
 * 권역별 구획 모형(S·E·I·L·R·V)에 이 계열의 고유 규칙 하나 — '숙주 소진' — 을 얹는다.
 * 모든 내용은 공개 문헌의 개념 수준이며, 수치는 게임 밸런스용이다.
 */
import type { BioTraits, Climate, Content, HumanityState, LinkDef, RegionDef, RegionState, TraitKey, World } from './types';
import { T } from './tuning';
import { alive, clamp, ix, prepOf, pushLog } from './util';
import { nextFloat, poisson } from './rng';
import { award } from './discovery';

export const BASE_TRAITS: BioTraits = {
  studyBonus: 0,
  beta: 0.22,
  ifr: 0.004,
  ifrMult: 1,
  latentDays: 4,
  infectiousDays: 7,
  asym: 0.15,
  incubHide: 0,
  aerosol: 0,
  envPersist: 0,
  coldAdapt: 0,
  tropicAdapt: 0,
  drift: 0,
  waning: T.bio.baseWaning,
  delayed: 0,
  chronic: 0,
  healthLoad: 1,
  hcwAttrition: 0,
  crop: 0,
  reach: 1,
  mimic: 0,
  diagEvasion: 0,
  fatigueBoost: 0,
  misinfo: 0,
  govCascade: 0,
  supplyCascade: 0,
  costMult: 1,
  reservoir: 0,
};

/**
 * 반역 계열의 '설계된 역병' 이 쓰는 병원체. AI 가 설계를 도왔다는 설정의 개념 수준 값이다.
 * (역병 계열이 아닌 판에서도 w.traits 는 이 값으로 둔다. 씨앗이 없으면 아무 일도 없다)
 */
export const DESIGNED_TRAITS: Partial<BioTraits> = {
  beta: 0.3,
  ifr: 0.03,
  latentDays: 6,
  asym: 0.35,
  incubHide: 0.3,
  aerosol: 0.3,
  diagEvasion: 0.4,
  mimic: 0.3,
};

function isBioTrait(k: string): k is TraitKey {
  return k in BASE_TRAITS;
}

/** 발원과 획득한 노드에서 병원체 특성을 다시 계산한다. (역병 계열 노드만 본다) */
export function computeTraits(c: Content, originId: string, owned: string[]): BioTraits {
  const x = ix(c);
  const origin = x.origin.get(originId);
  const t: BioTraits = { ...BASE_TRAITS };
  if (origin && (origin.family ?? 'bio') === 'bio') {
    for (const [k, v] of Object.entries(origin.traits)) if (isBioTrait(k)) t[k] = v;
  }
  for (const id of owned) {
    const n = x.node.get(id);
    if (!n || (n.family ?? 'bio') !== 'bio') continue;
    for (const e of n.effects) {
      if (!isBioTrait(e.trait)) continue;
      if (e.op === 'add') t[e.trait] += e.value;
      else if (e.op === 'mul') t[e.trait] *= e.value;
      else t[e.trait] = e.value;
    }
  }
  return t;
}

/** 권역 ri 에 감염자 n 명을 놓는다 (반역 계열의 설계된 역병 등). */
export function seedPathogen(w: World, ri: number, n: number): void {
  const r = w.regions[ri];
  if (!r) return;
  const k = Math.min(n, r.S);
  if (k <= 0) return;
  r.S -= k;
  r.E += k;
  r.cumInf += k;
  if (r.seededAt < 0) r.seededAt = w.tick;
}

export function climateFactor(cl: Climate, t: BioTraits): number {
  switch (cl) {
    case 'cold':
      return t.coldAdapt > 0 ? 1.1 : 0.82;
    case 'tropical':
      return t.tropicAdapt > 0 ? 1.1 : 0.8;
    case 'arid':
      return t.tropicAdapt > 0 ? 1.05 : 0.86;
    default:
      return 1;
  }
}

/** 권역의 실효 치명률: 연령 구조, 의료 상태, 치료제 */
export function regionIfr(t: BioTraits, d: RegionDef, r: RegionState, hum: HumanityState): number {
  const age = d.income === 'high' ? 1.3 : d.income === 'mid' ? 1 : 0.8;
  const care = 1 + 2 * (1 - r.pillars.health / 100);
  return clamp(t.ifr * t.ifrMult * age * care * (hum.therapy ? 0.6 : 1), 0, 0.95);
}

/**
 * 숙주 소진 (생물 계열의 고유 규칙).
 * 숙주를 빨리, 눈에 띄게 쓰러뜨리는 병원체는 스스로 길을 끊는다.
 * 무증상·지연 치명·긴 잠복기는 이 벌점을 줄인다.
 */
export function exhaustionFactor(t: BioTraits, ifr: number): number {
  const sev = clamp(ifr * 10, 0, 1);
  return 1 - 0.55 * sev * (1 - t.asym) * (t.delayed > 0 ? 0.3 : 1) * (t.incubHide > 0 ? 0.6 : 1);
}

function seedLink(w: World, c: Content, t: BioTraits, si: number, di: number, l: LinkDef): void {
  const src = w.regions[si];
  const dst = w.regions[di];
  if (src.E + src.I < 1 || dst.S < 1) return;
  const Ns = alive(src);
  const Nd = alive(dst);
  const mobile = src.E + src.I * (t.asym + (1 - t.asym) * 0.35);
  const prev = Math.min(1, mobile / Math.min(Ns, T.bio.localPool));
  const size = Math.min(1, Math.min(Ns, Nd) / 1e8);
  const flow = (src.pillars.logi + dst.pillars.logi) / 200;
  const eff = l.kind === 'air' ? 1 : l.kind === 'land' ? 0.7 : 0.6;
  const open = (1 - src.border * eff) * (1 - dst.border * eff);
  const screen = w.hum.diagnostics
    ? 1 - 0.5 * (1 - t.asym) * (1 - t.incubHide) * (1 - t.diagEvasion)
    : 1;
  const cargo = l.kind === 'sea' ? 1 + 1.5 * t.envPersist : 1;
  const lambda = prev * T.bio.travelers * l.w * size * flow * open * screen * cargo;
  if (lambda < 1e-6) return;
  const n = poisson(w, lambda);
  if (n <= 0) return;
  const k = Math.min(n, dst.S);
  dst.S -= k;
  dst.E += k;
  dst.cumInf += k;
  if (dst.seededAt < 0) {
    dst.seededAt = w.tick;
    pushLog(w, 'info', 'seed', { region: dst.id, from: src.id });
    award(w, c, 'seed', dst.id);
    if (Math.max(src.border, dst.border) * eff >= 0.5) award(w, c, 'border_leak');
  }
}

/** 항원 표류 사건: 면역 일부가 무효가 되고 백신이 뒤처진다. */
function driftEvent(w: World, c: Content): void {
  const hum = w.hum;
  hum.driftCount++;
  pushLog(w, 'info', 'drift', { n: hum.driftCount });
  for (const r of w.regions) {
    const br = r.R * 0.12;
    const bv = r.V * 0.25;
    r.R -= br;
    r.V -= bv;
    r.S += br + bv;
  }
  if (hum.vaccine) {
    hum.vaccineEff *= 0.6;
    hum.variantPending = true;
    const ps = w.projects.find((p) => p.id === 'variant');
    if (ps && ps.status !== 'active') {
      ps.progress = 0;
      ps.status = 'locked';
      ps.startedAt = -1;
      ps.doneAt = -1;
    }
  } else {
    const ps = w.projects.find((p) => p.id === 'vaccine');
    if (ps && ps.status === 'active' && ps.progress > 0) {
      ps.progress *= 0.7;
      award(w, c, 'drift_setback');
    }
  }
}

/** 다지점 발원: 아직 닿지 않은 허브 권역 셋에 동시에 씨앗을 놓는다. */
export function multiSeed(w: World, c: Content): void {
  const order = c.regions
    .map((d, i) => ({ i, hub: d.hub }))
    .filter((o) => w.regions[o.i].seededAt < 0)
    .sort((a, b) => b.hub - a.hub || a.i - b.i)
    .slice(0, 3);
  for (const o of order) {
    const r = w.regions[o.i];
    const k = Math.min(8, r.S);
    r.S -= k;
    r.E += k;
    r.cumInf += k;
    r.seededAt = w.tick;
    pushLog(w, 'info', 'seed', { region: r.id, from: w.cfg.startRegion });
    award(w, c, 'seed', r.id);
  }
}

/** 감염 한 틱 (= 하루) */
export function bioTick(w: World, c: Content): void {
  const t = w.traits;
  const hum = w.hum;
  const prep = prepOf(w, c);
  const x = ix(c);
  const doy = w.tick % 365;
  const lateRate = 1 / (t.delayed > 0 ? T.bio.lateDaysDelayed : T.bio.lateDays);
  const startIdx = x.region.get(w.cfg.startRegion) ?? 0;
  let exSum = 0;
  let exW = 0;
  let activeAll = 0;

  for (let i = 0; i < w.regions.length; i++) {
    const r = w.regions[i];
    const d = c.regions[i];
    r.dToday = 0;
    const N = alive(r);
    if (N < 1) {
      r.exhaust = 1;
      continue;
    }

    if (r.E + r.I > 0) {
      const amp = d.climate === 'tropical' ? T.bio.seasonAmp / 3 : T.bio.seasonAmp;
      const peak = d.hemisphere === 'N' ? 15 : 197;
      const season = 1 + amp * Math.cos((2 * Math.PI * (doy - peak)) / 365);
      const ifr = regionIfr(t, d, r, hum);
      const ex = exhaustionFactor(t, ifr);
      r.exhaust = ex;
      const mitEff = r.mitigation * (1 - t.aerosol) * (1 - 0.3 * t.envPersist);
      const iso = hum.diagnostics ? 0.15 * prep.respond[d.income] * (1 - t.asym) * (1 - 0.5 * t.diagEvasion) : 0;
      const erad = hum.eradication && t.reservoir === 0 ? 0.75 : 1;
      const noise = 1 + T.bio.noise * (nextFloat(w) - 0.5);
      const dens = 0.85 + 0.3 * d.urban;
      const hyg = d.income === 'high' ? 0.95 : d.income === 'mid' ? 1 : 1.08;
      const beta =
        t.beta * season * climateFactor(d.climate, t) * dens * hyg * ex * (1 - mitEff) * (1 - iso) * erad * noise;

      let newE = (beta * r.S * r.I) / N;
      if (newE > r.S) newE = r.S;
      const newI = r.E / t.latentDays;
      const rem = r.I / t.infectiousDays;
      const toLate = rem * ifr;
      const rec = rem - toLate;
      r.S -= newE;
      r.E += newE - newI;
      r.I += newI - rem;
      r.L += toLate;
      r.R += rec;
      r.C += rec * t.chronic;
      r.cumInf += newE;
      exSum += ex * r.I;
      exW += r.I;

      // 우연한 소멸. 발원지는 초기에 보호한다.
      if (i === startIdx && w.tick < T.bio.protectDays) {
        const cur = r.E + r.I;
        if (cur < 3 && r.S > 3) {
          const add = 3 - cur;
          r.S -= add;
          r.E += add;
          r.cumInf += add;
        }
      } else if (r.E + r.I < T.bio.fadeOut) {
        r.R += r.E + r.I;
        r.E = 0;
        r.I = 0;
      }
    } else {
      r.exhaust = 1;
    }

    // 말기 → 사망
    if (r.L > 0) {
      let die = r.L * lateRate;
      if (r.L - die < 0.01) die = r.L;
      r.L -= die;
      r.deadDisease += die;
      r.dToday += die;
    }

    // 면역 소실
    if (t.waning > 0) {
      const br = r.R * t.waning;
      const bv = r.V * t.waning * 0.5;
      r.R -= br;
      r.V -= bv;
      r.S += br + bv;
    }
    if (r.C > 0) r.C *= 1 - 1 / 600;

    // 파동 감지
    if (r.I > r.peakI) r.peakI = r.I;
    if (r.wave === 0 && r.peakI > r.pop0 * 1e-4 && r.I < 0.2 * r.peakI) {
      r.wave = 1;
      r.wavePeak = r.peakI;
      r.peakI = r.I;
    } else if (r.wave === 1 && r.I > 0.5 * r.wavePeak) {
      r.wave = 2;
      award(w, c, 'second_wave');
    }
    activeAll += r.I;
  }

  // 권역 간 이동
  for (const l of c.links) {
    const ia = x.region.get(l.a);
    const ib = x.region.get(l.b);
    if (ia === undefined || ib === undefined) continue;
    seedLink(w, c, t, ia, ib, l);
    seedLink(w, c, t, ib, ia, l);
  }

  // 동물 저장소: 사라진 곳에 되돌아온다
  if (t.reservoir > 0) {
    for (const r of w.regions) {
      if (r.seededAt < 0 || r.E + r.I > 0 || r.S < 1000) continue;
      if (nextFloat(w) < T.bio.reservoirProb) {
        r.S -= 3;
        r.E += 3;
        r.cumInf += 3;
        award(w, c, 'reservoir_return');
      }
    }
  }

  // 항원 표류
  if (t.drift > 0 && activeAll > 1000) {
    const p = T.bio.driftProb * t.drift * clamp(activeAll / 2e6, 0.1, 1.5);
    if (nextFloat(w) < p) driftEvent(w, c);
  }

  w.stats.exhaustion = exW > 0 ? exSum / exW : 1;
}

/** 병이 일곱 기둥에 주는 스트레스 */
export function bioStress(w: World, c: Content): void {
  const t = w.traits;
  const hum = w.hum;
  const misinfo = t.misinfo > 0 && w.alert >= 2 ? 1 : 0;

  for (let i = 0; i < w.regions.length; i++) {
    const r = w.regions[i];
    const d = c.regions[i];
    const s = r.stress;
    const N = alive(r);
    if (N < 1) {
      s.food = s.energy = s.health = s.gov = s.info = s.logi = 0.95;
      s.eco = 0;
      r.overload = 0;
      continue;
    }
    const sympt = r.I * (1 - t.asym) + r.L;
    const a0 = (sympt + r.C * 0.6) / N;
    // 결근은 비선형으로 번진다: 몇 사람이 빠지면 조가 멈춘다
    const absent = Math.min(0.9, a0 + 5 * a0 * a0);
    const lost = clamp(1 - N / r.pop0, 0, 1);

    const hospFrac = clamp(t.ifr * t.ifrMult * 5 + 0.01, 0.01, 0.6);
    const need = (r.I * (1 - t.asym) * hospFrac + r.L) * t.healthLoad * (hum.therapy ? 0.75 : 1);
    const overload = need / (r.pop0 * T.bio.beds[d.income]);
    r.overload = overload;
    if (t.hcwAttrition > 0) {
      r.hcwBurn = clamp(r.hcwBurn + (overload > 1 ? 0.002 * Math.min(overload, 5) : -0.0006), 0, 0.45);
    }
    if (overload > 3 && d.income === 'high') award(w, c, 'health_overrun');

    const panic = clamp((r.dToday / N) * 150, 0, 0.5);
    const K = T.stress;
    const lockdown =
      (r.distancing * K.distancing + r.border * K.border) *
      (t.supplyCascade > 0 ? K.supplyCascade : 1) *
      (hum.supplyPlan ? 0.5 : 1);
    const healthToGov = t.govCascade > 0 && r.pillars.health < 40 ? (0.35 * (40 - r.pillars.health)) / 40 : 0;
    const attack = Math.min(1, r.cumInf / r.pop0);
    const A = K.absent;
    const L = K.lost;

    s.health = clamp(0.55 * (1 - Math.exp(-overload / 2)) + absent * A.health + r.hcwBurn + lost * L.health, 0, 0.95);
    s.logi = clamp(absent * A.logi + lost * L.logi + lockdown, 0, 0.95);
    s.energy = clamp(absent * A.energy + lost * L.energy, 0, 0.95);
    s.food = clamp(absent * A.food + lost * L.food + t.crop * Math.min(1, attack * 1.5), 0, 0.95);
    s.gov = clamp(absent * A.gov + lost * L.gov + panic + r.fatigue * 0.15 + healthToGov + misinfo * 0.08, 0, 0.95);
    s.info = clamp(absent * A.info + lost * L.info + misinfo * 0.18, 0, 0.95);
    s.eco = clamp(t.crop * 0.25 * attack, 0, 0.95);
  }
}

/** 피난처: 유입, 보급 단절, 고립 속의 쇠퇴 */
export function refugeTick(w: World, c: Content): void {
  const t = w.traits;
  const x = ix(c);
  for (let i = 0; i < w.refuges.length; i++) {
    const f = w.refuges[i];
    const d = c.refuges[i];
    if (f.pop <= 0) continue;
    const ni = x.region.get(d.near);
    const src = ni === undefined ? null : w.regions[ni];
    if (!src) continue;

    if (d.supplied) {
      const down = src.collapsed || src.pillars.logi < 15;
      if (down && !f.cut) {
        f.cut = true;
        pushLog(w, 'refuge', 'refugeCut', { refuge: d.id });
        award(w, c, 'refuge_cut');
      } else if (!down && f.cut && src.pillars.logi > 30) {
        f.cut = false;
      }
      if (f.cut) {
        const floor = d.pop * d.selfSufficiency;
        if (f.pop > floor) f.pop = Math.max(floor, f.pop * (1 - 0.004));
      }
    }

    if (!f.infected) {
      const iso = d.isolation + (w.hum.refugeSealed ? 1 : 0) + (f.cut ? 1 : 0);
      if (t.reach >= iso) {
        const N = alive(src);
        const prev = N > 0 ? (src.E + src.I) / N : 0;
        const p = 0.004 * clamp(prev * 200, 0, 1) * (1 + t.reach - iso);
        if (p > 0 && nextFloat(w) < p) {
          f.infected = true;
          f.infectedAt = w.tick;
          pushLog(w, 'refuge', 'refugeInfected', { refuge: d.id });
          award(w, c, 'refuge_breach');
        }
      }
    } else if (w.tick - f.infectedAt < 120) {
      // 닫힌 공동체: 거의 모두 노출되고, 치료받을 곳이 없다
      const lethal = clamp(t.ifr * t.ifrMult * 3, 0, 0.97) * 0.9;
      f.pop *= Math.pow(1 - lethal, 1 / 120);
    }
    if (f.pop < 1) f.pop = 0;
  }
}
