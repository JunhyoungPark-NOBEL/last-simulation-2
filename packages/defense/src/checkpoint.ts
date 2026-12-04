import { MAP_REGIONS, latLonOf, levelGeo, slerpInto } from './map';
import type { LevelGeo, Vec } from './map';
import type { DefWorld } from './types';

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
  from: number;
  to: number;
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
    const line = { key, ri, from: route.nodes[i], to: route.nodes[i + 1], v, at: latLonOf(v), toward: latLonOf(leg.B) };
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

/** Preserve old roadside keys. Extra road pads use another block of keys at site 4 and up. */
export function facilityKey(ri: number, si: number): number {
  return (Math.floor(si / 4) * MAP_REGIONS.length + ri) * 4 + si % 4;
}

/** The road pads follow the region's ordinary building sites, in stable map order. */
export function checkpointForSite(w: DefWorld, ri: number, si: number, rank = 0): CheckpointLine | undefined {
  const geo = levelGeo(w.cfg.level);
  const n = geo.sites[ri]?.length;
  if (n === undefined || si < 0) return undefined;
  const lines = regionCheckpoints(geo, rank, ri);
  if (si >= n) return lines[si - n];
  const legacy = w.regions[ri].sites[si];
  if (legacy?.kind !== 'block') return undefined;
  // Older simulations kept a checkpoint in a roadside slot without recording a road.
  return legacy.road === undefined ? lines[si % lines.length] : lines.find(line => line.key === legacy.road);
}

export function checkpointSite(w: DefWorld, ri: number, road: number): number {
  const geo = levelGeo(w.cfg.level);
  if (!geo.sites[ri]) return -1;
  const lines = regionCheckpoints(geo, 0, ri);
  const index = lines.findIndex(line => line.key === road);
  if (index < 0) return -1;
  const n = geo.sites[ri].length;
  for (let si = 0; si < n; si++) {
    if (w.regions[ri].sites[si]?.kind === 'block' && checkpointForSite(w, ri, si)?.key === road) return si;
  }
  return n + index;
}

/** Compatibility for older command callers that build by a roadside storage slot. */
export function availableCheckpoint(w: DefWorld, ri: number, rank = 0): CheckpointLine | undefined {
  return regionCheckpoints(levelGeo(w.cfg.level), rank, ri).find(line => !w.regions[ri].sites[checkpointSite(w, ri, line.key)]);
}
