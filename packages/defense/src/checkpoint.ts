import { MAP_REGIONS, latLonOf, slerpInto } from './map';
import type { LevelGeo } from './map';

/** A second card pushes the stop farther up the incoming road. Even the shortest
 * road keeps its entry clear. The branch is tested at the same point we draw. */
export function checkpointDistance(length: number, rank: number): number {
  if (rank <= 0) return length;
  const reach = 1 - .68 ** rank;
  return length - reach * Math.min(length * .62, 17);
}

export const checkpointKey = (from: number, to: number) => from * MAP_REGIONS.length + to;

export interface CheckpointLine {
  key: number;
  ri: number;
  at: { lat: number; lon: number };
  toward: { lat: number; lon: number };
}

export function checkpointLines(geo: LevelGeo, rank: number): CheckpointLine[] {
  if (!rank) return [];
  const lines = new Map<number, CheckpointLine>();
  for (const route of geo.routes) for (let i = 0; i < route.legs.length; i++) {
    const key = checkpointKey(route.nodes[i], route.nodes[i + 1]);
    if (lines.has(key)) continue;
    const leg = route.legs[i];
    const t = checkpointDistance(leg.len, rank) / leg.len;
    const at = latLonOf(slerpInto(leg.A, leg.B, leg.om, leg.so, t, [0, 0, 0]));
    const toward = latLonOf(leg.B);
    lines.set(key, { key, ri: route.wr[i + 1], at, toward });
  }
  return [...lines.values()];
}
