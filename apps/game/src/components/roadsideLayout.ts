interface Point { x: number; y: number }
export interface RoadEdge { a: Point; b: Point }

/** Keep the touch centre and the full footprint of a roadside building off the traffic lane. */
export function clearRoad(site: Point, edges: RoadEdge[], clearance: number): number {
  let closest = clearance, nx = 0, ny = 0;
  for (const { a, b } of edges) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const length2 = dx * dx + dy * dy;
    if (length2 < .01) continue;
    const t = Math.max(0, Math.min(1, ((site.x - a.x) * dx + (site.y - a.y) * dy) / length2));
    const x = site.x - a.x - t * dx, y = site.y - a.y - t * dy;
    const distance = Math.hypot(x, y);
    if (distance >= closest) continue;
    closest = distance;
    nx = distance > .01 ? x / distance : -dy / Math.sqrt(length2);
    ny = distance > .01 ? y / distance : dx / Math.sqrt(length2);
  }
  const push = clearance - closest;
  site.x += nx * push;
  site.y += ny * push;
  return push;
}
