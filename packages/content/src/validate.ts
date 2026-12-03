import { AI_BASE, BASE_TRAITS, WAR_BASE } from '@lr/sim-core';
import type { Content, Family, FamilyContent, NodeDef } from '@lr/sim-core';

/** 티어별 비용 범위 (기획서 03의 비용 규칙) */
export const TIER_COST: Record<number, [number, number]> = {
  1: [2, 4],
  2: [6, 9],
  3: [10, 14],
  4: [16, 24],
};

/**
 * 콘텐츠 스키마 검증. 문제를 문장으로 모아 돌려준다 (빈 배열 = 통과).
 * 노드·권역·스테이지를 추가할 때 테스트가 이 함수를 돌린다.
 */
export function validateContent(c: Content): string[] {
  const err: string[] = [];
  const dup = (ids: string[], what: string): void => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) err.push(`${what} id 중복: ${id}`);
      seen.add(id);
    }
  };

  // 권역
  dup(
    c.regions.map((r) => r.id),
    '권역',
  );
  const regionIds = new Set(c.regions.map((r) => r.id));
  for (const r of c.regions) {
    if (!(r.pop > 0)) err.push(`권역 ${r.id}: 인구가 0 이하`);
    if (r.lat < -90 || r.lat > 90 || r.lon < -180 || r.lon > 180) err.push(`권역 ${r.id}: 좌표 범위 밖`);
    for (const k of ['urban', 'hub', 'science', 'importDep'] as const) {
      if (r[k] < 0 || r[k] > 1) err.push(`권역 ${r.id}: ${k} 가 0..1 밖`);
    }
  }

  // 연결
  const pairSeen = new Set<string>();
  const degree = new Map<string, number>();
  for (const l of c.links) {
    if (!regionIds.has(l.a) || !regionIds.has(l.b)) err.push(`연결 ${l.a}-${l.b}: 없는 권역`);
    if (l.a === l.b) err.push(`연결 ${l.a}: 자기 자신`);
    if (l.w <= 0 || l.w > 1) err.push(`연결 ${l.a}-${l.b}: 강도가 0..1 밖`);
    const key = [l.a, l.b].sort().join('|') + '|' + l.kind;
    if (pairSeen.has(key)) err.push(`연결 중복: ${key}`);
    pairSeen.add(key);
    degree.set(l.a, (degree.get(l.a) ?? 0) + 1);
    degree.set(l.b, (degree.get(l.b) ?? 0) + 1);
  }
  for (const r of c.regions) if (!degree.get(r.id)) err.push(`권역 ${r.id}: 연결이 없다`);
  // 모든 권역이 한 덩어리로 이어져 있어야 한다
  if (c.regions.length > 0) {
    const adj = new Map<string, string[]>();
    for (const l of c.links) {
      adj.set(l.a, [...(adj.get(l.a) ?? []), l.b]);
      adj.set(l.b, [...(adj.get(l.b) ?? []), l.a]);
    }
    const seen = new Set<string>([c.regions[0].id]);
    const queue = [c.regions[0].id];
    while (queue.length > 0) {
      const cur = queue.pop() as string;
      for (const nb of adj.get(cur) ?? []) {
        if (!seen.has(nb)) {
          seen.add(nb);
          queue.push(nb);
        }
      }
    }
    if (seen.size !== c.regions.length) err.push(`연결망이 끊겨 있다 (${seen.size}/${c.regions.length})`);
  }

  // 피난처
  dup(
    c.refuges.map((r) => r.id),
    '피난처',
  );
  for (const f of c.refuges) {
    if (!regionIds.has(f.near)) err.push(`피난처 ${f.id}: 없는 권역 ${f.near}`);
    if (f.selfSufficiency < 0 || f.selfSufficiency > 1) err.push(`피난처 ${f.id}: 자급률이 0..1 밖`);
    if (!(f.pop > 0)) err.push(`피난처 ${f.id}: 인구가 0 이하`);
  }

  // 세 계열의 발원 · 노드 · 프로젝트
  const fams: [Family, FamilyContent, Set<string>][] = [
    ['bio', c.bio, new Set(Object.keys(BASE_TRAITS))],
    ['ai', c.ai, new Set(Object.keys(AI_BASE))],
    ['war', c.war, new Set(Object.keys(WAR_BASE))],
  ];
  dup(
    fams.flatMap(([, f]) => f.nodes.map((n) => n.id)),
    '노드',
  );
  dup(
    fams.flatMap(([, f]) => f.projects.map((p) => p.id)),
    '프로젝트',
  );
  for (const [fam, fc, traitKeys] of fams) {
    const nodes = fc.nodes;
    const byId = new Map<string, NodeDef>(nodes.map((n) => [n.id, n]));
    const posSeen = new Set<string>();
    if (fc.origins.length === 0) err.push(`${fam}: 발원이 없다`);
    for (const o of fc.origins) {
      const n = byId.get(o.id);
      if (!n || !n.isOrigin) err.push(`발원 ${o.id}: 대응하는 발원 노드가 없다`);
      if ((o.family ?? 'bio') !== fam) err.push(`발원 ${o.id}: 계열 표기가 ${fam} 가 아니다`);
      for (const k of Object.keys(o.traits)) if (!traitKeys.has(k)) err.push(`발원 ${o.id}: 모르는 특성 ${k}`);
      if (o.plausBase <= 0 || o.plausBase > 100) err.push(`발원 ${o.id}: 시작 개연성 범위 밖`);
      if (!c.regions.some((r) => r.science >= o.minScience)) err.push(`발원 ${o.id}: 시작할 수 있는 권역이 없다`);
    }
    for (const n of nodes) {
      if ((n.family ?? 'bio') !== fam) err.push(`노드 ${n.id}: 계열 표기가 ${fam} 가 아니다`);
      const refs = [...(n.requires ?? []), ...(n.requiresAny ?? []), ...(n.excludes ?? [])];
      for (const r of refs) if (!byId.has(r)) err.push(`노드 ${n.id}: 없는 노드 ${r} 참조`);
      for (const o of n.origins ?? []) if (!fc.origins.some((x) => x.id === o)) err.push(`노드 ${n.id}: 없는 발원 ${o}`);
      for (const e of n.effects) if (!traitKeys.has(e.trait)) err.push(`노드 ${n.id}: 모르는 특성 ${e.trait}`);
      if (!n.isOrigin) {
        const range = TIER_COST[n.tier];
        if (!range || n.cost < range[0] || n.cost > range[1]) {
          err.push(`노드 ${n.id}: 비용 ${n.cost} 이 T${n.tier} 범위 밖`);
        }
        const unlocksVariant = n.researchStep === 'piece' && fc.nodes.some(card => card.researchStep === 'variant' && card.requires?.includes(n.id));
        if (n.effects.length === 0 && !n.trigger && !unlocksVariant) err.push(`노드 ${n.id}: 효과가 없다`);
      }
      for (const x of n.excludes ?? []) {
        const other = byId.get(x);
        if (other && !(other.excludes ?? []).includes(n.id)) err.push(`노드 ${n.id}: 배타 관계가 한쪽뿐 (${x})`);
      }
      const key = n.pos.join(',');
      if (posSeen.has(key)) err.push(`노드 ${n.id}: 격자 좌표 중복 ${key}`);
      posSeen.add(key);
      if (!n.desc || !n.causal || !n.counter) err.push(`노드 ${n.id}: 설명·인과 문장·대비 중 빈 것이 있다`);
    }
    // 선행 관계에 순환이 없어야 한다
    const state = new Map<string, number>();
    const visit = (id: string): boolean => {
      const st = state.get(id);
      if (st === 1) return true;
      if (st === 2) return false;
      state.set(id, 1);
      const n = byId.get(id);
      for (const r of [...(n?.requires ?? []), ...(n?.requiresAny ?? [])]) {
        if (byId.has(r) && visit(r)) return true;
      }
      state.set(id, 2);
      return false;
    };
    for (const n of nodes) if (visit(n.id)) err.push(`노드 ${n.id}: 선행 관계가 순환한다`);

    for (const p of fc.projects) {
      if (!(p.work > 0)) err.push(`프로젝트 ${p.id}: 작업량이 0 이하`);
      for (const r of p.requires ?? []) {
        if (!fc.projects.some((x) => x.id === r)) err.push(`프로젝트 ${p.id}: 없는 선행 ${r}`);
      }
    }
  }

  // 전쟁 진영
  dup(
    c.war.blocs.map((b) => b.id),
    '진영',
  );
  const inBloc = new Set<string>();
  for (const b of c.war.blocs) {
    for (const r of b.regions) {
      if (!regionIds.has(r)) err.push(`진영 ${b.id}: 없는 권역 ${r}`);
      if (inBloc.has(r)) err.push(`진영 ${b.id}: 권역 ${r} 이 두 진영에 속한다`);
      inBloc.add(r);
    }
    if (!(b.arsenal >= 0)) err.push(`진영 ${b.id}: 탄두 수가 음수`);
  }

  // 전쟁 화약고: 두 진영이 실제로 있고, 서로 다르며, 권역이 있어야 한다
  const blocIds = new Set(c.war.blocs.map((b) => b.id));
  const fpSeen = new Set<string>();
  for (const f of c.war.flashpoints) {
    const tag = `화약고 ${f.a}·${f.b}`;
    if (!blocIds.has(f.a)) err.push(`${tag}: 없는 진영 ${f.a}`);
    if (!blocIds.has(f.b)) err.push(`${tag}: 없는 진영 ${f.b}`);
    if (f.a === f.b) err.push(`${tag}: 같은 진영끼리 묶였다`);
    if (!regionIds.has(f.region)) err.push(`${tag}: 없는 권역 ${f.region}`);
    const key = [f.a, f.b].sort().join('|');
    if (fpSeen.has(key)) err.push(`${tag}: 같은 진영 쌍이 두 번 나온다`);
    fpSeen.add(key);
  }

  // 스테이지
  dup(
    c.stages.map((s) => s.id),
    '스테이지',
  );
  for (const s of c.stages) {
    const fc = s.family === 'ai' ? c.ai : s.family === 'war' ? c.war : c.bio;
    const o = fc.origins.find((x) => x.id === s.origin);
    const reg = c.regions.find((r) => r.id === s.region);
    if (!o) err.push(`스테이지 ${s.id}: 계열에 없는 발원 ${s.origin}`);
    if (!reg) err.push(`스테이지 ${s.id}: 없는 권역 ${s.region}`);
    if (o && reg && reg.science < o.minScience) err.push(`스테이지 ${s.id}: ${s.region} 에서는 ${s.origin} 을 시작할 수 없다`);
    if (s.stars < 1 || s.stars > 5) err.push(`스테이지 ${s.id}: 난이도 별이 1..5 밖`);
    if (!s.title || !s.concept) err.push(`스테이지 ${s.id}: 빈 문구`);
  }
  for (const f of ['bio', 'ai', 'war'] as Family[]) {
    const orders = c.stages
      .filter((s) => s.family === f)
      .map((s) => s.order)
      .sort((a, b) => a - b);
    orders.forEach((o, i) => {
      if (o !== i + 1) err.push(`${f} 스테이지 순서가 1부터 이어지지 않는다`);
    });
  }

  // 발견
  dup(
    c.discoveries.map((d) => d.id),
    '발견',
  );
  for (const d of c.discoveries) {
    if (!(d.reward > 0)) err.push(`발견 ${d.id}: 보상이 0 이하`);
    if (!d.title || !d.text || !d.defense) err.push(`발견 ${d.id}: 빈 문구`);
  }

  return err;
}
