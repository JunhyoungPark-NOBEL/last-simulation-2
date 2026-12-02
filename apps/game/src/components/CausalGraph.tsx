import { useState } from 'react';
import { canPurchase, plausibilityCost } from '@lr/sim-core';
import type { Content, NodeDef, PurchaseBlock, World } from '@lr/sim-core';
import { BRANCH_NAME, TIER_NAME, effectLines } from '@lr/content';
import { Icon } from './Icons';

const CW = 196;
const CH = 86;
const NW = 168;
const NH = 66;
const PADX = 24;
const PADY = 20;

export type NodeState = 'owned' | 'open' | 'short' | 'locked' | 'off';

/** 노드의 현재 상태: 획득함 / 살 수 있음 / 통찰 부족 / 선행 미충족 / 이번 판에는 닫힘 */
export function nodeState(w: World, c: Content, n: NodeDef): { state: NodeState; cost: number; reason?: PurchaseBlock } {
  if (w.owned.includes(n.id)) return { state: 'owned', cost: 0 };
  const chk = canPurchase(w, c, n.id);
  if (chk.ok) return { state: 'open', cost: chk.cost };
  if (chk.reason === 'insight') return { state: 'short', cost: chk.cost, reason: chk.reason };
  if (chk.reason === 'requires') return { state: 'locked', cost: chk.cost, reason: chk.reason };
  return { state: 'off', cost: chk.cost, reason: chk.reason };
}

function center(n: NodeDef): [number, number] {
  return [PADX + n.pos[0] * CW + NW / 2, PADY + n.pos[1] * CH + NH / 2];
}

function size(c: Content): [number, number] {
  let cols = 0;
  let rows = 0;
  for (const n of c.bio.nodes) {
    cols = Math.max(cols, n.pos[0] + 1);
    rows = Math.max(rows, n.pos[1] + 1);
  }
  return [PADX * 2 + (cols - 1) * CW + NW, PADY * 2 + (rows - 1) * CH + NH];
}

interface Edge {
  from: NodeDef;
  to: NodeDef;
  any: boolean;
}

function edgesOf(c: Content): Edge[] {
  const byId = new Map(c.bio.nodes.map((n) => [n.id, n]));
  const out: Edge[] = [];
  for (const to of c.bio.nodes) {
    for (const id of to.requires ?? []) {
      const from = byId.get(id);
      if (from) out.push({ from, to, any: false });
    }
    for (const id of to.requiresAny ?? []) {
      const from = byId.get(id);
      if (from) out.push({ from, to, any: true });
    }
    for (const id of to.origins ?? []) {
      const from = byId.get(id);
      if (from) out.push({ from, to, any: false });
    }
  }
  return out;
}

function edgePath(e: Edge): string {
  const [x1, y1] = center(e.from);
  const [x2, y2] = center(e.to);
  if (e.from.pos[0] === e.to.pos[0]) {
    // 같은 열: 위아래로 잇는다
    const sy = y2 > y1 ? 1 : -1;
    return `M${x1},${y1 + (sy * NH) / 2} L${x2},${y2 - (sy * NH) / 2}`;
  }
  const sx = x2 > x1 ? 1 : -1;
  const ax = x1 + (sx * NW) / 2;
  const bx = x2 - (sx * NW) / 2;
  const mx = (ax + bx) / 2;
  return `M${ax},${y1} C${mx},${y1} ${mx},${y2} ${bx},${y2}`;
}

const REASON: Record<PurchaseBlock, string> = {
  ended: '이 판은 끝났습니다.',
  owned: '이미 획득했습니다.',
  origin: '발원은 시작할 때 고릅니다.',
  originLocked: '이 발원에서는 열리지 않습니다.',
  excluded: '함께 가질 수 없는 특성을 이미 골랐습니다.',
  requires: '먼저 얻어야 하는 특성이 있습니다.',
  insight: '통찰이 모자랍니다.',
  locked: '아직 조건이 무르익지 않았습니다.',
  event: '먼저 지금 사건에 답해야 합니다.',
};

interface Props {
  world: World;
  content: Content;
  focus: string | null;
  onFocus: (id: string | null) => void;
  onBuy: (id: string) => void;
  onClose: () => void;
}

/**
 * 인과 그래프 (전체 화면).
 * 왼쪽에서 오른쪽으로 원인이 결과로 이어진다. 다섯 갈래 — 발원·확대·종결·은폐·연쇄 — 는
 * 인류의 방어층(예방·대응·회복력)과 맞물린다. 티어는 현실의 증거 수준이다.
 */
export function CausalGraph({ world, content, focus, onFocus, onBuy, onClose }: Props) {
  const [W, H] = size(content);
  const nodes = content.bio.nodes;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const sel = focus ? byId.get(focus) ?? null : null;
  const selState = sel ? nodeState(world, content, sel) : null;
  const need = sel ? [...(sel.requires ?? [])] : [];
  const needAny = sel ? [...(sel.requiresAny ?? [])] : [];
  const plaus = sel ? plausibilityCost(world, sel) : 0;
  // 휴대폰에서는 설명을 접어 두고 트리를 넓게 보여 준다
  const [more, setMore] = useState(false);

  return (
    <div className="overlay" role="dialog" aria-label="인과 그래프">
      <header className="graph-head">
        <div className="graph-title">
          <h2>설계</h2>
          <span>원인은 왼쪽, 결과는 오른쪽</span>
        </div>
        <div className="graph-wallet">
          <span className="wallet-insight" title="통찰: 새 취약점을 발견할 때 쌓입니다">
            <small>통찰</small>
            <i className="gem" />
            <b>{world.insight}</b>
          </span>
          <span className={`wallet-plaus${world.plausibility < 25 ? ' low' : ''}`} title="개연성: 평가 점수에 곱해집니다. 25 아래는 '공상 시나리오'.">
            개연성 <b>{Math.round(world.plausibility)}</b>
          </span>
          <button className="icon-btn" onClick={onClose} aria-label="닫기">
            <Icon name="close" />
          </button>
        </div>
      </header>
      <div className="graph-body">
        <div className="graph-canvas">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMin meet" style={{ minWidth: W * 0.72, minHeight: H * 0.72 }}>
            {edgesOf(content).map((e) => {
              const lit = world.owned.includes(e.from.id);
              const hi = sel && (sel.id === e.from.id || sel.id === e.to.id);
              return (
                <path
                  key={`${e.from.id}-${e.to.id}`}
                  d={edgePath(e)}
                  className={`g-edge${lit ? ' lit' : ''}${e.any ? ' any' : ''}${hi ? ' hi' : ''}`}
                />
              );
            })}
            {nodes.map((n) => {
              const { state, cost } = nodeState(world, content, n);
              const x = PADX + n.pos[0] * CW;
              const y = PADY + n.pos[1] * CH;
              return (
                <g
                  key={n.id}
                  data-node={n.id}
                  className={`g-node b-${n.branch} s-${state}${sel && sel.id === n.id ? ' sel' : ''}`}
                  transform={`translate(${x},${y})`}
                  onClick={() => onFocus(n.id)}
                  role="button"
                  aria-label={`${n.name} — ${state}`}
                >
                  <rect width={NW} height={NH} rx={10} className="g-box" />
                  <rect width={5} height={NH - 20} x={0} y={10} rx={2.5} className="g-stripe" />
                  <text x={16} y={27} className="g-name">
                    {n.name}
                  </text>
                  <text x={16} y={49} className="g-cost">
                    {state === 'owned' ? '획득함' : n.isOrigin ? '다른 발원' : `◆ ${cost}`}
                  </text>
                  <text x={NW - 12} y={49} className="g-tier" textAnchor="end">
                    {BRANCH_NAME[n.branch]}
                    {n.tier === 4 ? ' · 추측' : ''}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <aside className={`graph-detail${more ? ' more' : ''}`}>
          {!sel && (
            <div className="detail-empty">
              <h3>특성을 눌러 보세요</h3>
              <ul className="keys">
                <li>
                  <i className="key k-open" /> 지금 살 수 있음
                </li>
                <li>
                  <i className="key k-owned" /> 획득함
                </li>
                <li>
                  <i className="key k-short" /> 통찰이 모자람
                </li>
                <li>
                  <i className="key k-locked" /> 먼저 필요한 특성 있음
                </li>
              </ul>
              <p className="dim">
                통찰 <i className="gem" /> 은 새 취약점을 발견할 때 쌓입니다. 「추측」 특성은 개연성을 깎습니다.
              </p>
            </div>
          )}
          {sel && selState && (
            <div className={`detail b-${sel.branch}`}>
              <div className="detail-tags">
                <span className="tag branch">{BRANCH_NAME[sel.branch]}</span>
                <span className="tag">{TIER_NAME[sel.tier]}</span>
              </div>
              <div className="detail-head">
                <h3>{sel.name}</h3>
                <button className="detail-more" onClick={() => setMore(!more)} aria-expanded={more}>
                  {more ? '접기' : '자세히'}
                </button>
              </div>
              <p className="detail-causal">{sel.causal}</p>
              <p className="detail-desc">{sel.desc}</p>
              <ul className="detail-fx">
                {effectLines(content, sel.id).map((line) => (
                  <li key={line}>{line}</li>
                ))}
                {(sel.exposure ?? 0) > 0 && <li>획득 즉시 노출 +{sel.exposure}</li>}
                {plaus > 0 && (
                  <li className="minus">
                    개연성 −{plaus}
                    {sel.tier === 4 && world.t4Count > 0 ? ' (추측을 겹쳐 더 깎임)' : ''}
                  </li>
                )}
              </ul>
              {(need.length > 0 || needAny.length > 0) && (
                <div className="detail-req">
                  <small>{need.length > 0 ? '먼저 필요' : '다음 중 하나'}</small>
                  {[...need, ...needAny].map((id) => (
                    <button key={id} className={`chip${world.owned.includes(id) ? ' ok' : ''}`} onClick={() => onFocus(id)}>
                      {world.owned.includes(id) && <Icon name="check" size={12} />}
                      {byId.get(id)?.name ?? id}
                    </button>
                  ))}
                </div>
              )}
              <div className="detail-counter">
                <small>인류의 대비</small>
                {sel.counter}
              </div>
              <div className="detail-buy">
                {selState.state === 'owned' ? (
                  <div className="detail-owned">
                    <Icon name="check" size={18} /> 획득함
                  </div>
                ) : (
                  <>
                    <button className="btn primary big" disabled={selState.state !== 'open'} onClick={() => onBuy(sel.id)}>
                      획득 · 통찰 <i className="gem" /> {selState.cost}
                    </button>
                    {selState.reason && <div className="detail-why">{REASON[selState.reason]}</div>}
                  </>
                )}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
