import { MAP_REGIONS, dot, latLonOf, slerpInto } from './map';
import type { LevelGeo, Vec } from './map';

/** Each checkpoint card pushes the stop farther up the incoming road. Even the shortest
 * road keeps its entry clear. The branch is tested at the same point we draw. */
export function checkpointDistance(length: number, rank: number): number {
  const base = Math.min(length * .32, 8);
  const farthest = Math.min(length * .62, 17);
  return length - base - (1 - .68 ** Math.max(0, rank)) * (farthest - base);
}

export const checkpointKey = (from: number, to: number) => from * MAP_REGIONS.length + to;

export interface CheckpointLine {
  key: number;
  ri: number;
  at: { lat: number; lon: number };
  toward: { lat: number; lon: number };
  v: Vec;
}

interface CheckpointLayout { lines: CheckpointLine[]; byRegion: CheckpointLine[][] }
const layouts = new WeakMap<LevelGeo, Map<number, CheckpointLayout>>();

function checkpointLayout(geo: LevelGeo, rank: number): CheckpointLayout {
  let byRank = layouts.get(geo);
  if (!byRank) { byRank = new Map(); layouts.set(geo, byRank); }
  const cached = byRank.get(rank);
  if (cached) return cached;
  const lines = new Map<number, CheckpointLine>();
  const byRegion: CheckpointLine[][] = geo.wr.map(() => []);
  for (const route of geo.routes) for (let i = 0; i < route.legs.length; i++) {
    const key = checkpointKey(route.nodes[i], route.nodes[i + 1]);
    if (lines.has(key)) continue;
    const leg = route.legs[i];
    const t = checkpointDistance(leg.len, rank) / leg.len;
    const v = slerpInto(leg.A, leg.B, leg.om, leg.so, t, [0, 0, 0]);
    const ri = route.wr[i + 1];
    const line = { key, ri, v, at: latLonOf(v), toward: latLonOf(leg.B) };
    lines.set(key, line);
    byRegion[ri].push(line);
  }
  const layout = { lines: [...lines.values()], byRegion };
  byRank.set(rank, layout);
  return layout;
}

export function checkpointLines(geo: LevelGeo, rank: number): CheckpointLine[] {
  return checkpointLayout(geo, rank).lines;
}

export function regionCheckpoints(geo: LevelGeo, rank: number, region: number): CheckpointLine[] {
  return checkpointLayout(geo, rank).byRegion[region];
}

/** Several incoming branches share the same staffed facility. Each field or
 * disruption counts once, using the nearest active road position. */
export function footprintDot(point: Vec, site: Vec, lines?: CheckpointLine[]): number {
  if (!lines?.length) return dot(point, site);
  let nearest = -1;
  for (const line of lines) nearest = Math.max(nearest, dot(point, line.v));
  return nearest;
}
