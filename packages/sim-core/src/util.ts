import type {
  AlertLevel,
  Content,
  DiscoveryDef,
  Family,
  FamilyContent,
  LogKind,
  NodeDef,
  OriginDef,
  PillarId,
  Pillars,
  PrepDef,
  ProjectDef,
  RegionState,
  StageDef,
  World,
} from './types';
import { T } from './tuning';

export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);

/** 권역의 생존 인구 */
export function alive(r: RegionState): number {
  return r.S + r.E + r.I + r.L + r.R + r.V;
}

/** 기둥 결손: 기준선 아래로 내려간 정도 0..1 */
export function deficit(v: number): number {
  const from = T.pillar.deficitFrom;
  return v >= from ? 0 : (from - v) / from;
}

export function mkPillars(v: number): Pillars {
  return { food: v, energy: v, health: v, gov: v, info: v, logi: v, eco: v };
}

const CIV_WEIGHT: Record<PillarId, number> = {
  food: 0.2,
  energy: 0.18,
  health: 0.14,
  gov: 0.18,
  info: 0.1,
  logi: 0.2,
  eco: 0,
};

/** 문명 지수: 사람이 떠받치는 여섯 기둥의 가중 평균 */
export function civIndex(p: Pillars): number {
  return (
    p.food * CIV_WEIGHT.food +
    p.energy * CIV_WEIGHT.energy +
    p.health * CIV_WEIGHT.health +
    p.gov * CIV_WEIGHT.gov +
    p.info * CIV_WEIGHT.info +
    p.logi * CIV_WEIGHT.logi
  );
}

export function pushLog(w: World, kind: LogKind, code: string, args: Record<string, string | number> = {}): void {
  w.log.push({ t: w.tick, kind, code, args });
  if (w.log.length > 400) w.log.splice(0, 100);
}

/**
 * 경보 단계를 노출(w.exposure)에 맞춘다. 역병은 humanityTick 이 같은 일을 한다.
 * 반역은 '의심', 전쟁은 '종말 시계'를 노출 자리에 두고 이것으로 경보를 올린다.
 */
export function syncAlert(w: World): void {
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
}

export interface Ix {
  region: Map<string, number>;
  refuge: Map<string, number>;
  /** 세 계열의 노드 (id 는 계열을 넘어 겹치지 않는다) */
  node: Map<string, NodeDef>;
  origin: Map<string, OriginDef>;
  project: Map<string, ProjectDef>;
  discovery: Map<string, DiscoveryDef>;
  stage: Map<string, StageDef>;
}

const cache = new WeakMap<Content, Ix>();

/** 콘텐츠 색인 (콘텐츠 객체마다 한 번만 만든다) */
export function ix(c: Content): Ix {
  let x = cache.get(c);
  if (!x) {
    const fams = [c.bio, c.ai, c.war];
    x = {
      region: new Map(c.regions.map((r, i) => [r.id, i])),
      refuge: new Map(c.refuges.map((r, i) => [r.id, i])),
      node: new Map(fams.flatMap((f) => f.nodes).map((n) => [n.id, n])),
      origin: new Map(fams.flatMap((f) => f.origins).map((o) => [o.id, o])),
      project: new Map(fams.flatMap((f) => f.projects).map((p) => [p.id, p])),
      discovery: new Map(c.discoveries.map((d) => [d.id, d])),
      stage: new Map(c.stages.map((s) => [s.id, s])),
    };
    cache.set(c, x);
  }
  return x;
}

/** 이 판의 계열 콘텐츠 */
export function famContent(c: Content, f: Family): FamilyContent {
  return f === 'ai' ? c.ai : f === 'war' ? c.war : c.bio;
}

/** 이 판의 스테이지 (없으면 null) */
export function stageOf(w: World, c: Content): StageDef | null {
  return w.cfg.stage ? (ix(c).stage.get(w.cfg.stage) ?? null) : null;
}

const prepCache = new WeakMap<Content, Map<string, PrepDef>>();

/** 이 판의 세계 준비도. 스테이지가 감시·프로젝트 속도를 조정하면 그것까지 얹는다. */
export function prepOf(w: World, c: Content): PrepDef {
  const base = c.preps[w.cfg.prep];
  const st = stageOf(w, c);
  const m = st?.mods;
  if (!m || (m.detection === undefined && m.projectSpeed === undefined)) return base;
  let per = prepCache.get(c);
  if (!per) {
    per = new Map();
    prepCache.set(c, per);
  }
  const key = `${w.cfg.prep}|${st.id}`;
  let p = per.get(key);
  if (!p) {
    p = {
      ...base,
      detection: base.detection * (m.detection ?? 1),
      projectSpeed: base.projectSpeed * (m.projectSpeed ?? 1),
    };
    per.set(key, p);
  }
  return p;
}

export function cloneWorld(w: World): World {
  return typeof structuredClone === 'function' ? structuredClone(w) : (JSON.parse(JSON.stringify(w)) as World);
}
