import { content } from '@lr/content';
import type { LinkKind } from '@lr/sim-core';
import { LEVEL } from './levels';
import { MAP } from './maps';
import type { LevelDef, MapDef } from './types';

/**
 * 지도의 기하. 권역은 구 위의 점, 연결은 대원(great circle) 위의 호다.
 * 거리·사거리 단위는 '도'이고, 위치는 단위 벡터로 계산한다 (투영과 무관).
 * 화면은 d3-geo 의 어떤 투영을 써도 된다: 위협의 위도·경도는 두 권역 사이를 대원으로 보간한 값이다
 * (d3 의 geoInterpolate 와 같다). 건설 자리는 권역 둘레에 조금 떨어져 있다 (siteLatLon).
 */

export type Vec = [number, number, number];
const RAD = Math.PI / 180;

export function vecOf(lat: number, lon: number): Vec {
  const p = lat * RAD;
  const l = lon * RAD;
  return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)];
}

export function latLonOf(v: Vec): { lat: number; lon: number } {
  const z = Math.max(-1, Math.min(1, v[2]));
  return { lat: Math.asin(z) / RAD, lon: Math.atan2(v[1], v[0]) / RAD };
}

export function dot(a: Vec, b: Vec): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

/** 두 점 사이의 대원 거리 (도) */
export function angleDeg(a: Vec, b: Vec): number {
  return Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) / RAD;
}

export function cosDeg(r: number): number {
  return Math.cos(Math.min(180, Math.max(0, r)) * RAD);
}

/** 대원 보간: a 에서 b 로 t (0..1). om = 두 점 사이 각(라디안), so = sin(om) */
export function slerpInto(a: Vec, b: Vec, om: number, so: number, t: number, out: Vec): Vec {
  if (so < 1e-9) {
    out[0] = a[0];
    out[1] = a[1];
    out[2] = a[2];
    return out;
  }
  const ka = Math.sin((1 - t) * om) / so;
  const kb = Math.sin(t * om) / so;
  out[0] = ka * a[0] + kb * b[0];
  out[1] = ka * a[1] + kb * b[1];
  out[2] = ka * a[2] + kb * b[2];
  return out;
}

/** (lat, lon) 에서 방위 brg 로 dist 도 떨어진 점 */
export function offsetLatLon(lat: number, lon: number, brg: number, dist: number): { lat: number; lon: number } {
  const p1 = lat * RAD;
  const l1 = lon * RAD;
  const th = brg * RAD;
  const d = dist * RAD;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(th));
  const l2 = l1 + Math.atan2(Math.sin(th) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  let lo = l2 / RAD;
  if (lo > 180) lo -= 360;
  if (lo < -180) lo += 360;
  return { lat: p2 / RAD, lon: lo };
}

// ───────── 세계 지도 (스물네 권역) ─────────

export interface MapRegion {
  id: string;
  name: string;
  lat: number;
  lon: number;
  pop: number;
  v: Vec;
}

export interface MapLink {
  a: number;
  b: number;
  kind: LinkKind;
  /** 대원 거리 (도) */
  len: number;
}

export const MAP_REGIONS: MapRegion[] = content.regions.map((r) => ({
  id: r.id,
  name: r.name,
  lat: r.lat,
  lon: r.lon,
  pop: r.pop,
  v: vecOf(r.lat, r.lon),
}));

export const REGION_INDEX: Record<string, number> = Object.fromEntries(MAP_REGIONS.map((r, i) => [r.id, i]));

export const MAP_LINKS: MapLink[] = content.links.map((l) => {
  const a = REGION_INDEX[l.a];
  const b = REGION_INDEX[l.b];
  return { a, b, kind: l.kind, len: angleDeg(MAP_REGIONS[a].v, MAP_REGIONS[b].v) };
});

/** 두 권역 사이의 연결 (같은 두 권역을 잇는 연결이 종류별로 여럿일 수 있다) */
export function linksBetween(a: number, b: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < MAP_LINKS.length; i++) {
    const l = MAP_LINKS[i];
    if ((l.a === a && l.b === b) || (l.a === b && l.b === a)) out.push(i);
  }
  return out;
}

// ───────── 레벨 기하 (레벨마다 한 번 만들어 둔다) ─────────

export interface GeoLeg {
  /** 그릴 연결 (MAP_LINKS 번호) */
  link: number;
  /** 이 구간에서 쓸 수 있는 길 종류 */
  kinds: LinkKind[];
  len: number;
  om: number;
  so: number;
  A: Vec;
  B: Vec;
}

export interface GeoRoute {
  /** 지도 권역 번호 (발원 → 목표) */
  nodes: number[];
  /** 방어 권역 번호 (발원은 -1) */
  wr: number[];
  legs: GeoLeg[];
  /** 구간 시작까지의 누적 길이 */
  cum: number[];
  total: number;
  /** 목표 (방어 권역 번호) */
  target: number;
}

export interface GeoSite {
  lat: number;
  lon: number;
  v: Vec;
}

export interface LevelGeo {
  level: LevelDef;
  map: MapDef;
  /** 방어 권역 → 지도 권역 번호 (쓰는 길이 지나는 권역만) */
  wr: number[];
  /** 권역 id → 방어 권역 번호 */
  wIndex: Record<string, number>;
  wv: Vec[];
  /** 방어 권역마다 건설 자리 */
  sites: GeoSite[][];
  /** 발원 → 지도 권역 번호 */
  src: number[];
  routes: GeoRoute[];
  isTarget: boolean[];
  /** 방어 권역을 지나는 (또는 끝나는) 길 번호 */
  through: number[][];
}

/** 건설 자리가 권역 중심에서 떨어진 거리 (도) */
export const SITE_DIST = 3.5;
const SITE_BRG: Record<number, number[]> = { 1: [135], 2: [60, 240], 3: [30, 150, 270] };

const cache = new Map<string, LevelGeo>();

/** 레벨 기하. 잘못된 길(끊긴 연결 등)은 오류로 알린다. */
export function levelGeo(levelId: string): LevelGeo {
  const hit = cache.get(levelId);
  if (hit) return hit;
  const level = LEVEL[levelId];
  if (!level) throw new Error(`방어선: 없는 레벨 ${levelId}`);
  const map = MAP[level.map];
  if (!map) throw new Error(`방어선 ${levelId}: 없는 지도 ${level.map}`);
  const idsUsed = new Set<string>();
  const chains = level.routes.map((ri) => {
    const ids = map.routes[ri];
    if (!ids) throw new Error(`방어선 ${levelId}: 지도 ${map.id} 에 길 ${ri} 이 없습니다`);
    ids.slice(1).forEach((id) => idsUsed.add(id));
    return ids;
  });
  const regs = map.regions.filter(([id]) => idsUsed.has(id));
  const wr = regs.map(([id]) => {
    const i = REGION_INDEX[id];
    if (i === undefined) throw new Error(`방어선 ${levelId}: 없는 권역 ${id}`);
    return i;
  });
  const wIndex: Record<string, number> = Object.fromEntries(regs.map(([id], i) => [id, i]));
  const few = level.mods.includes('few');
  const sites: GeoSite[][] = regs.map(([id, n]) => {
    const r = MAP_REGIONS[REGION_INDEX[id]];
    const count = Math.max(1, n - (few ? 1 : 0));
    return SITE_BRG[count].map((brg) => {
      const p = offsetLatLon(r.lat, r.lon, brg, SITE_DIST);
      return { lat: p.lat, lon: p.lon, v: vecOf(p.lat, p.lon) };
    });
  });
  const src = map.sources.map((id) => {
    const i = REGION_INDEX[id];
    if (i === undefined) throw new Error(`방어선 ${levelId}: 없는 발원 ${id}`);
    return i;
  });

  const routes: GeoRoute[] = chains.map((ids, k) => {
    if (ids.length < 2) throw new Error(`방어선 ${levelId}: 길 ${k} 이 너무 짧습니다`);
    if (!map.sources.includes(ids[0])) throw new Error(`방어선 ${levelId}: 길 ${k} 이 발원에서 시작하지 않습니다`);
    const nodes = ids.map((id) => REGION_INDEX[id]);
    const wrs = ids.map((id, j) => {
      if (j === 0) return -1;
      const w = wIndex[id];
      if (w === undefined) throw new Error(`방어선 ${levelId}: 길 ${k} 의 ${id} 는 지키는 권역이 아닙니다`);
      return w;
    });
    const legs: GeoLeg[] = [];
    const cum: number[] = [];
    let total = 0;
    for (let j = 0; j + 1 < nodes.length; j++) {
      const ls = linksBetween(nodes[j], nodes[j + 1]);
      if (!ls.length) throw new Error(`방어선 ${levelId}: ${ids[j]}–${ids[j + 1]} 사이에 연결이 없습니다`);
      const A = MAP_REGIONS[nodes[j]].v;
      const B = MAP_REGIONS[nodes[j + 1]].v;
      const om = Math.acos(Math.max(-1, Math.min(1, dot(A, B))));
      const order: LinkKind[] = ['land', 'sea', 'air'];
      const kinds = order.filter((kd) => ls.some((li) => MAP_LINKS[li].kind === kd));
      const link = ls.find((li) => MAP_LINKS[li].kind === kinds[0]) ?? ls[0];
      const len = om / RAD;
      legs.push({ link, kinds, len, om, so: Math.sin(om), A, B });
      cum.push(total);
      total += len;
    }
    return { nodes, wr: wrs, legs, cum, total, target: wrs[wrs.length - 1] };
  });

  const n = wr.length;
  const isTarget = new Array<boolean>(n).fill(false);
  for (const r of routes) isTarget[r.target] = true;
  const through: number[][] = wr.map(() => []);
  routes.forEach((r, k) => {
    for (const w of r.wr) if (w >= 0 && !through[w].includes(k)) through[w].push(k);
  });

  const geo: LevelGeo = { level, map, wr, wIndex, wv: wr.map((m) => MAP_REGIONS[m].v), sites, src, routes, isTarget, through };
  cache.set(levelId, geo);
  return geo;
}
