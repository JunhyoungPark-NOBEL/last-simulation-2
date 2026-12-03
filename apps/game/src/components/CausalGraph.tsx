import { useLayoutEffect, useRef, useState } from 'react';
import { canPurchase, famContent, nodeCost, plausibilityCost } from '@lr/sim-core';
import type { Content, NodeDef, PurchaseBlock, World } from '@lr/sim-core';
import { BRANCH_NAME, REALITY_DESC, REALITY_LABEL, TIER_NAME, effectLines, exposureName, lockText } from '@lr/content';
import { Icon } from './Icons';
import { ScenarioSignals } from './ScenarioSignals';
import { scenarioSignals } from '../scenarioSignals';
import { useLocale } from '../i18n/locale';
import { ResearchDetails, researchReceipt } from './ResearchDetails';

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

function size(nodes: NodeDef[]): [number, number] {
  let cols = 0;
  let rows = 0;
  for (const n of nodes) {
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

function edgesOf(nodes: NodeDef[]): Edge[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out: Edge[] = [];
  for (const to of nodes) {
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

/** 화면 읽기 프로그램이 읽는 노드 상태 (그래프의 범례와 같은 말로) */
const STATE_LABEL: Record<NodeState, string> = {
  owned: '획득함',
  open: '얻을 수 있음',
  short: '통찰 부족',
  locked: '먼저 필요한 것 있음',
  off: '지금은 얻을 수 없음',
};

const REASON: Record<PurchaseBlock, string> = {
  ended: '이 판은 끝났습니다.',
  owned: '이미 획득했습니다.',
  origin: '발원은 시작할 때 고릅니다.',
  originLocked: '이 발원에서는 열리지 않습니다.',
  excluded: '이미 고른 것과 함께 가질 수 없습니다.',
  requires: '먼저 얻어야 할 것이 있습니다.',
  insight: '통찰이 모자랍니다.',
  locked: '아직 조건이 갖춰지지 않았습니다.',
  event: '먼저 사건에 답해야 합니다.',
};

interface Props {
  world: World;
  content: Content;
  focus: string | null;
  onFocus: (id: string | null) => void;
  onBuy: (id: string) => boolean;
  onClose: () => void;
}

/**
 * 인과 그래프 (전체 화면).
 * 왼쪽에서 오른쪽으로 원인이 결과로 이어진다. 다섯 갈래 — 발원·확대·종결·은폐·연쇄 — 는
 * 인류의 방어층(예방·대응·회복력)과 맞물린다. 티어는 현실의 증거 수준이다.
 */
export function CausalGraph({ world, content, focus, onFocus, onBuy, onClose }: Props) {
  const locale = useLocale();
  const fam = world.cfg.family;
  const all = famContent(content, fam).nodes;
  const byId = new Map(all.map(n => [n.id, n]));
  const sel = focus ? byId.get(focus) ?? null : null;
  const [research, setResearch] = useState(sel?.branch === 'research');
  const visible = all.filter(n => (n.branch === 'research') === research);
  const nodes = research ? visible.map(n => ({ ...n, pos: [n.pos[0] - 1, n.pos[1] - 15] as [number, number] })) : visible;
  const states = new Map(nodes.map(n => [n.id, nodeState(world, content, n)]));
  const available = nodes.filter(n => states.get(n.id)?.state === 'open');
  const canvasRef = useRef<HTMLDivElement>(null);
  function previewAvailable(): void {
    if (!available.length) return;
    const index = available.findIndex(n => n.id === focus);
    const next = available[(index + 1) % available.length];
    onFocus(next.id);
    requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      const card = canvas?.querySelector(`[data-node="${CSS.escape(next.id)}"]`);
      if (!canvas || !card) return;
      const area = canvas.getBoundingClientRect();
      const bounds = card.getBoundingClientRect();
      canvas.scrollBy(bounds.left + bounds.width / 2 - area.left - area.width / 2,
        bounds.top + bounds.height / 2 - area.top - area.height / 2);
    });
  }
  const [W, H] = size(nodes);
  function switchTree(next: boolean): void {
    if (research === next) return;
    setResearch(next);
    onFocus(null);
  }
  const selState = sel ? states.get(sel.id) ?? nodeState(world, content, sel) : null;
  const need = sel ? [...(sel.requires ?? [])] : [];
  const needAny = sel ? [...(sel.requiresAny ?? [])] : [];
  const plaus = sel ? plausibilityCost(world, sel) : 0;
  // 반역: 정체를 숨긴 채 사 둔 결행(네트워크 점령 · 자율 무기)은 배신의 순간까지 '준비됨'
  const armed = world.ai?.armed ?? [];
  const isArmed = (n: NodeDef): boolean => !!n.trigger && armed.includes(n.trigger);
  // 휴대폰에서는 설명을 접어 두고 트리를 넓게 보여 준다
  const [more, setMore] = useState(false);
  const [receipt, setReceipt] = useState<{ id: string; changes: string[] } | null>(null);
  const branchCount = sel ? nodes.filter(n => !n.isOrigin && n.branch === sel.branch && world.owned.includes(n.id)).length : 0;
  function take(node: NodeDef): void {
    const before = scenarioSignals(world, content);
    const researchPrices = node.researchStep ? visible.map(n => nodeCost(world, n)) : [];
    if (!onBuy(node.id)) return;
    const changes = node.researchStep ? researchReceipt(world, node, visible, researchPrices) : scenarioSignals(world, content).flatMap((s, i) =>
      s.value === before[i].value ? [] : [`${s.label} ${before[i].value} → ${s.value}`],
    );
    setReceipt({ id: node.id, changes });
  }
  // 다른 노드를 고르면 설명 창을 맨 위로 되돌린다 (앞 노드에서 내려 둔 자리에 새 이름과 꼬리표가 가려지지 않게)
  const detailRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (detailRef.current) detailRef.current.scrollTop = 0;
  }, [focus]);

  return (
    <div className="overlay" role="dialog" aria-label="인과 그래프">
      <header className="graph-head">
        <nav className="graph-folders" aria-label="설계 분야">
          <button aria-pressed={!research} onClick={() => switchTree(false)}>설계</button>
          <button aria-pressed={research} onClick={() => switchTree(true)}>AI 연구</button>
        </nav>
        <div className="graph-wallet">
          <span className="wallet-insight" title="새로운 현상을 관측하면 통찰이 쌓입니다">
            <small>통찰</small>
            <i className="gem" />
            <b>{world.insight}</b>
          </span>
          <span className={`wallet-plaus${world.plausibility < 25 ? ' low' : ''}`} title="개연성: 현실에서 일어날 법한 정도입니다. 높을수록 달성 점수가 오릅니다.">
            개연성 <b>{Math.round(world.plausibility)}</b>
          </span>
          <button className="icon-btn" onClick={onClose} aria-label="닫기">
            <Icon name="close" />
          </button>
        </div>
      </header>
      <div className="graph-signals">
        <ScenarioSignals world={world} content={content} design />
        {sel && !sel.isOrigin && <p className="graph-choice" aria-live="polite">
          <b>{sel.researchStep ? 'AI 연구' : BRANCH_NAME[sel.branch] + ' 설계'}</b>{' '}
          {receipt?.id === sel.id && selState?.state === 'owned'
            ? <>{'획득'} · {receipt.changes.length ? receipt.changes.map((change, i) => <span key={change}>{i > 0 && ' · '}{change}</span>)
              : '지금 수치는 같아요. 재생한 뒤 변화를 보세요.'}</>
            : selState?.state === 'open' ? `${branchCount} → ${branchCount + 1}개` : `${branchCount}개 보유`}
        </p>}
      </div>
      <div className="graph-body">
        <div className="graph-map">
          <div className="graph-canvas" ref={canvasRef} key={research ? 'research' : 'scenario'}>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMin meet" style={{ minWidth: W * 0.72, minHeight: H * 0.72 }}>
              {edgesOf(nodes).map((e) => {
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
                const { state, cost } = states.get(n.id)!;
                const x = PADX + n.pos[0] * CW;
                const y = PADY + n.pos[1] * CH;
                const said =
                  state === 'owned' ? (isArmed(n) ? '준비됨' : '획득함') : n.isOrigin ? '다른 발원' : `${STATE_LABEL[state]} · 통찰 ${cost}`;
                return (
                  <g
                    key={n.id}
                    data-node={n.id}
                    className={`g-node b-${n.branch} s-${state}${sel && sel.id === n.id ? ' sel' : ''}`}
                    transform={`translate(${x},${y})`}
                    onClick={() => onFocus(n.id)}
                    role="button"
                    aria-label={`${n.name} — ${said}`}
                  >
                    <rect width={NW} height={NH} rx={10} className="g-box" />
                    <rect width={5} height={NH - 20} x={0} y={10} rx={2.5} className="g-stripe" />
                    {locale === 'ko'
                      ? <text x={16} y={27} className="g-name">{n.name}</text>
                      : <foreignObject x={15} y={3} width={NW - 24} height={35} pointerEvents="none">
                          <div className="g-local-name">{n.name}</div>
                        </foreignObject>}
                    <text x={16} y={49} className="g-cost">
                      {state === 'owned' ? (isArmed(n) ? '준비됨' : '획득함') : n.isOrigin ? '다른 발원' : `◆ ${cost}`}
                    </text>
                    <text x={NW - 12} y={49} className="g-tier" textAnchor="end">
                      {BRANCH_NAME[n.branch]}
                      {n.reality === 'hypo' || n.tier === 4 ? ' · 가설' : ''}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <button type="button" className="graph-browse" disabled={!available.length} onClick={previewAvailable}>
            <span>{available.length ? '살 수 있는 카드 찾기' : '이 트리에 살 수 있는 카드 없음'}</span>
            {available.length > 0 && <><b>{available.length}</b><Icon name="chevron" size={14} /></>}
          </button>
        </div>

        <aside ref={detailRef} className={`graph-detail${more ? ' more' : ''}`}>
          {!sel && (
            <div className="detail-empty">
              <p className="graph-pan-hint">트리를 상하좌우로 움직이고 카드를 눌러 보세요.</p>
              <details className="graph-legend"><summary>카드 테두리 읽기</summary>
                <ul className="keys">
                  <li>
                    <i className="key k-open" /> 지금 얻을 수 있음
                  </li>
                  <li>
                    <i className="key k-owned" /> 획득함
                  </li>
                  <li>
                    <i className="key k-short" /> 통찰이 모자람
                  </li>
                  <li>
                    <i className="key k-locked" /> 먼저 필요한 {fam === 'bio' ? '특성' : '노드'} 있음
                  </li>
                </ul>
                <p className="dim">
                  통찰 <i className="gem" />은 새로운 현상을 관측할 때 쌓입니다. 「가설」 {fam === 'bio' ? '특성은' : '노드는'} 개연성을 깎습니다.
                </p>
              </details>
            </div>
          )}
          {sel && selState && (
            <div className={`detail b-${sel.branch}`}>
              <div className="detail-tags">
                <span className="tag branch">{BRANCH_NAME[sel.branch]}</span>
                {sel.reality ? (
                  <span className={`reality r-${sel.reality}`} title={REALITY_DESC[sel.reality]}>
                    {REALITY_LABEL[sel.reality]}
                  </span>
                ) : (
                  <span className="tag">{TIER_NAME[sel.tier]}</span>
                )}
              </div>
              <div className="detail-head">
                <h3>{sel.name}</h3>
                <button className="detail-more" onClick={() => setMore(!more)} aria-expanded={more}>
                  {more ? '접기' : '자세히'}
                </button>
              </div>
              <p className="detail-causal">{sel.causal}</p>
              {sel.researchStep && <ResearchDetails node={sel} nodes={visible} owned={world.owned} select={onFocus} />}
              <p className="detail-desc">{sel.desc}</p>
              <ul className="detail-fx">
                {effectLines(content, sel.id).map((line) => (
                  <li key={line}>{line}</li>
                ))}
                {(sel.exposure ?? 0) > 0 && (
                  <li>
                    얻는 즉시: {exposureName(fam)} +{sel.exposure}
                  </li>
                )}
                {plaus > 0 && (
                  <li className="minus">
                    개연성 −{plaus}
                    {sel.tier === 4 && world.t4Count > 0 ? ' (가설을 겹쳐 더 깎임)' : ''}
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
              {sel.basis && <p className="basis">근거 · {sel.basis}</p>}
              <div className="detail-buy">
                {selState.state === 'owned' ? (
                  <div className="detail-owned">
                    <Icon name="check" size={18} /> {isArmed(sel) ? '준비됨 · 「배신의 순간」에 시작합니다' : '획득함'}
                  </div>
                ) : (
                  <>
                    <button className="btn primary big" disabled={selState.state !== 'open'} onClick={() => take(sel)}>
                      {sel.researchStep === 'variant' ? '한 판에 하나만 완성' : '획득'} · 통찰 <i className="gem" /> {selState.cost}
                    </button>
                    {selState.reason && (
                      <div className="detail-why">{selState.reason === 'locked' ? lockText(content, world, sel) : REASON[selState.reason]}</div>
                    )}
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
