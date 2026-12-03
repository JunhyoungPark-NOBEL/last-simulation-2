import { useRef, useState } from 'react';
import { DEPS, PILLAR_IDS, T, alive, deficit } from '@lr/sim-core';
import type { Content, PillarId, Pillars, World } from '@lr/sim-core';
import { PILLAR_NAME } from '@lr/content';
import './pillarOverview.css';

interface Props {
  world: World;
  content: Content;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onMap: () => void;
}

const POS: Record<PillarId, [number, number]> = {
  info: [200, 70],
  gov: [420, 70],
  energy: [90, 215],
  logi: [310, 215],
  food: [530, 215],
  health: [200, 360],
  eco: [420, 360],
};

const R = 38;

function statusOf(v: number): string {
  if (v < T.pillar.collapse) return '무너짐';
  if (v < T.pillar.warn) return '위험';
  if (v < T.pillar.deficitFrom) return '부족';
  return '안정';
}

/**
 * 시스템 보기: 일곱 기둥의 의존망.
 * 화살표는 "기대는 방향"의 반대, 곧 결손이 번지는 방향이다.
 * 기준선(T.pillar.deficitFrom) 아래로 내려간 기둥에서 나가는 간선이 주황으로 켜진다.
 */
export function SystemView({ world, content, selected, onSelect, onMap }: Props) {
  const [page, setPage] = useState<'summary' | 'graph' | 'regions'>('summary');
  const [chosen, setChosen] = useState<PillarId | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const si = selected ? content.regions.findIndex((d) => d.id === selected) : -1;
  let values: Pillars;
  let stress: Pillars | null = null;
  let title: string;
  if (si >= 0) {
    values = world.regions[si].pillars;
    stress = world.regions[si].stress;
    title = content.regions[si].name;
  } else {
    const sum: Pillars = { food: 0, energy: 0, health: 0, gov: 0, info: 0, logi: 0, eco: 0 };
    let wsum = 0;
    world.regions.forEach((r) => {
      wsum += r.pop0;
      for (const p of PILLAR_IDS) sum[p] += r.pillars[p] * r.pop0;
    });
    for (const p of PILLAR_IDS) sum[p] /= wsum;
    values = sum;
    title = '세계 평균';
  }

  const edges: Array<{ from: PillarId; to: PillarId; w: number; def: number }> = [];
  for (const to of PILLAR_IDS) {
    for (const from of PILLAR_IDS) {
      const w = DEPS[to][from];
      if (w) edges.push({ from, to, w, def: deficit(values[from]) });
    }
  }

  const lowest = PILLAR_IDS.reduce((a, b) => values[b] < values[a] ? b : a);
  const focus = chosen ?? lowest;
  const value = values[focus];
  const baseline = si >= 0 ? world.regions[si].base[focus]
    : world.regions.reduce((sum, r) => sum + r.base[focus] * r.pop0, 0) / world.stats.pop0;
  const change = Math.floor(value) - Math.floor(baseline);
  const danger = world.regions.filter(r => PILLAR_IDS.some(p => r.pillars[p] < T.pillar.warn)).length;
  const collapsed = world.stats.collapsedRegions;
  function selectArea(id: string | null): void {
    setChosen(null);
    onSelect(id);
    setPage('summary');
    scroll.current?.scrollTo({ top: 0 });
  }

  return (
    <div className="system pillar-console" ref={scroll}>
      <div className="pillar-inner">
        <header className="pillar-heading">
          <button className="pillar-map" onClick={onMap} aria-label="지도로 돌아가기">‹ 지도</button>
          <h2>생활 상태</h2>
          <label><select aria-label="보는 곳" value={si < 0 ? '' : selected ?? ''} onChange={e => selectArea(e.target.value || null)}>
            <option value="">세계 평균</option>
            {content.regions.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select></label>
        </header>
        <div className="pillar-pages" role="group" aria-label="기둥 화면">
          {([['summary', '요약'], ['graph', '연결 그림'], ['regions', '권역별 점수']] as const).map(([id, label]) =>
            <button key={id} aria-pressed={page === id} onClick={() => setPage(id)}>{label}</button>)}
        </div>
        {page === 'summary' && <section className="pillar-overview" data-guide="pillar-summary" aria-label="기둥 요약">
          <div className="pillar-readout" data-state={value < T.pillar.warn ? 'danger' : value < T.pillar.deficitFrom ? 'low' : 'steady'}>
            <small>{chosen ? '선택한 항목' : '가장 낮은 항목'} · {statusOf(value)}</small>
            <div className="pillar-reading"><h3>{PILLAR_NAME[focus]}</h3><strong>{Math.floor(value)}<small> / 100</small></strong>
              {change !== 0 && <small className="pillar-baseline">평소보다 {Math.abs(change)}점 {change > 0 ? '높음' : '낮음'}</small>}
            </div>
            <progress max={100} value={value} aria-label={`${PILLAR_NAME[focus]} 점수`} />
          </div>
          <div className="pillar-area-status">
            {si < 0 ? <span>위험 권역 {danger}곳 · 무너진 권역 {collapsed}/{world.regions.length}곳</span>
              : <span>문명 {Math.floor(world.regions[si].civ)}점 · {world.regions[si].collapsed ? '권역 붕괴' : '생활 유지 중'}</span>}
          </div>
          <details className="pillar-choose">
            <summary>일곱 항목 보기</summary>
            <div>{PILLAR_IDS.map(p => <button key={p} aria-pressed={p === focus} onClick={() => {
              setChosen(p);
              scroll.current?.querySelector('.pillar-readout')?.scrollIntoView({ block: 'nearest' });
            }}>
              {PILLAR_NAME[p]} <b>{Math.floor(values[p])}</b></button>)}
              {chosen && <button onClick={() => setChosen(null)}>가장 낮은 항목 보기</button>}
            </div>
          </details>
        </section>}
      {page === 'graph' && <div className="system-graph">
        <div className="system-title">
          <b>{title}</b>
          <span className="dim small">일곱 기둥</span>
        </div>
        <svg viewBox="0 0 620 430" role="img" aria-label="일곱 기둥의 의존망">
          <defs>
            <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" style={{ fill: 'var(--ink-50)' }} />
            </marker>
            <marker id="arr-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" style={{ fill: 'var(--sig)' }} />
            </marker>
          </defs>
          {edges.map((e) => {
            const [x1, y1] = POS[e.from];
            const [x2, y2] = POS[e.to];
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy);
            const ux = dx / len;
            const uy = dy / len;
            // 양방향 간선이 겹치지 않도록 살짝 비껴 긋는다
            const ox = -uy * 6;
            const oy = ux * 6;
            const hot = e.def > 0.02;
            return (
              <line
                key={`${e.from}-${e.to}`}
                x1={x1 + ux * (R + 4) + ox}
                y1={y1 + uy * (R + 4) + oy}
                x2={x2 - ux * (R + 10) + ox}
                y2={y2 - uy * (R + 10) + oy}
                className={hot ? 'edge hot' : 'edge'}
                strokeWidth={1 + e.w * 5}
                strokeOpacity={hot ? 0.35 + 0.65 * e.def : 0.3}
                markerEnd={hot ? 'url(#arr-hot)' : 'url(#arr)'}
              />
            );
          })}
          {PILLAR_IDS.map((p) => {
            const [x, y] = POS[p];
            const v = values[p];
            const frac = Math.max(0, Math.min(1, v / 100));
            const circ = 2 * Math.PI * R;
            const st = statusOf(v);
            const level = v < T.pillar.collapse ? ' hot' : v < T.pillar.warn ? ' warn' : v < T.pillar.deficitFrom ? ' low' : '';
            return (
              <g key={p} className={`pillar${level}`}>
                <circle cx={x} cy={y} r={R} className="pillar-bg" />
                <circle
                  cx={x}
                  cy={y}
                  r={R}
                  className="pillar-arc"
                  strokeDasharray={`${circ * frac} ${circ}`}
                  transform={`rotate(-90 ${x} ${y})`}
                />
                <text x={x} y={y - 6} className="pillar-name">
                  {PILLAR_NAME[p]}
                </text>
                <text x={x} y={y + 13} className="pillar-val">
                  {v.toFixed(0)}
                </text>
                {st && (
                  <text x={x} y={y + R + 16} className="pillar-status">
                    {st}
                  </text>
                )}
                {stress && stress[p] > 0.02 && (
                  <text x={x} y={y - R - 8} className="pillar-stress">
                    부담 −{Math.round(stress[p] * 100)}%
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <div className="system-note">
          한 기둥이 약해지면 화살표 끝의 기둥도 영향을 받아요. 색이 켜진 선을 따라 읽어 보세요.
        </div>
      </div>}

      {page === 'regions' && <div className="heat">
        <p className="pillar-region-tip">권역 이름을 누르면 그곳의 생활 상태가 열려요.</p>
        <div className="heat-head">
          <span className="heat-name">권역</span>
          {PILLAR_IDS.map((p) => (
            <span key={p} className="heat-cell">
              {PILLAR_NAME[p].slice(0, 2)}
            </span>
          ))}
          <span className="heat-cell wide">생존</span>
        </div>
        <div className="heat-body">
          {content.regions.map((d, i) => {
            const r = world.regions[i];
            return (
              <button key={d.id} className={`heat-row${selected === d.id ? ' on' : ''}${r.collapsed ? ' down' : ''}`} onClick={() => selectArea(d.id)}>
                <span className="heat-name">
                  {r.collapsed ? '✕ ' : ''}
                  {d.name}
                </span>
                {PILLAR_IDS.map((p) => {
                  const v = r.pillars[p];
                  const cls = v < T.pillar.collapse ? 'c2' : v < T.pillar.warn ? 'c1' : v < T.pillar.deficitFrom ? 'c0' : '';
                  return (
                    <span key={p} className={`heat-cell ${cls}`}>
                      {v.toFixed(0)}
                    </span>
                  );
                })}
                <span className="heat-cell wide">{Math.round((alive(r) / r.pop0) * 100)}%</span>
              </button>
            );
          })}
        </div>
      </div>}
      </div>
    </div>
  );
}
