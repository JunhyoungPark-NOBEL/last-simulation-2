import { useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './Icons';

/**
 * 스테이지 체인: 마디를 뱀 모양 길로 잇는다 (윗줄은 왼→오, 다음 줄은 오→왼).
 * 줄이 바뀌는 곳은 바깥으로 둥글게 돌아 내려간다 (마디 이름을 가로지르지 않게).
 * 깬 마디까지는 실선, 아직 못 간 길은 점선. 다음에 깰 마디는 숨 쉬듯 빛난다.
 * 멸망 설계의 스테이지와 살아남기의 레벨이 같은 모양을 쓴다.
 */
export interface ChainNode {
  id: string;
  /** 마디에 적는 번호 */
  n: number;
  title: string;
  locked: boolean;
  cleared: boolean;
  /** 마디 오른쪽 위의 작은 표시 (최고 등급 'B' 등) */
  badge?: string;
  badgeClass?: string;
  /** 살아남기 레벨의 별 (0~3). 있으면 마디 아래에 별 세 칸을 단다 */
  stars?: number;
}

const ROW = 92;
const PAD_X = 48;
const PAD_Y = 34;
/** 줄을 바꾸는 곡선의 조절점이 바깥으로 나가는 거리 (곡선은 이것의 3/4 만큼 나간다) */
const BEND = 60;

export function StageChain({
  nodes,
  selected,
  frontier,
  onPick,
  maxCols = 3,
  label,
}: {
  nodes: ChainNode[];
  selected: string | null;
  frontier: string | null;
  onPick: (id: string) => void;
  maxCols?: number;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(200, el.clientWidth)));
    ro.observe(el);
    setW(Math.max(200, el.clientWidth));
    return () => ro.disconnect();
  }, []);

  // 칸 수: 마디 사이가 너무 좁지 않게 (최소 96px)
  const cols = Math.max(2, Math.min(maxCols, Math.floor((w - PAD_X * 2) / 96) + 1, nodes.length));
  const rows = Math.ceil(nodes.length / cols);
  const step = cols > 1 ? (w - PAD_X * 2) / (cols - 1) : 0;
  const pos = nodes.map((_, i) => {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const cc = r % 2 === 0 ? c : cols - 1 - c;
    return { x: PAD_X + cc * step, y: PAD_Y + r * ROW };
  });
  // 별을 단 마디는 이름이 조금 더 아래에 온다
  const starred = nodes.some((n) => n.stars !== undefined);
  const h = PAD_Y + (rows - 1) * ROW + (starred ? 62 : 54);
  const seg = (a: { x: number; y: number }, b: { x: number; y: number }): string => {
    if (Math.abs(a.y - b.y) < 1) return `M${a.x} ${a.y}L${b.x} ${b.y}`;
    const bx = a.x + (a.x > w / 2 ? BEND : -BEND);
    return `M${a.x} ${a.y}C${bx} ${a.y} ${bx} ${b.y} ${b.x} ${b.y}`;
  };

  return (
    <div ref={ref} className="chain" style={{ height: h }} role="list" aria-label={label}>
      <svg className="chain-path" width={w} height={h} aria-hidden="true">
        {pos.slice(1).map((p, i) => {
          const a = pos[i];
          const done = nodes[i].cleared;
          const reach = !nodes[i + 1].locked;
          return <path key={i} d={seg(a, p)} className={done && reach ? 'on' : reach ? 'open' : 'off'} />;
        })}
      </svg>
      {nodes.map((n, i) => {
        const st = `${n.locked ? ' locked' : ''}${n.cleared ? ' cleared' : ''}${n.id === selected ? ' on' : ''}${n.id === frontier && !n.cleared ? ' next' : ''}`;
        return (
          <div key={n.id} role="listitem" className={`chain-slot${n.id === selected ? ' on' : ''}${n.locked ? ' locked' : ''}${n.stars !== undefined && !n.locked ? ' has-stars' : ''}`} style={{ left: pos[i].x, top: pos[i].y }}>
            <button
              className={`chain-node${st}`}
              onClick={() => onPick(n.id)}
              aria-pressed={n.id === selected}
              aria-label={`${n.n}. ${n.title}${n.locked ? ' (잠김)' : n.cleared ? ' (클리어)' : ''}${n.stars ? `, 별 ${n.stars}개` : ''}`}
            >
              <span className="cn-dot">{n.locked ? <Icon name="lock" size={16} /> : n.n}</span>
              {n.badge && <span className={`cn-badge ${n.badgeClass ?? ''}`}>{n.badge}</span>}
              {n.stars !== undefined && !n.locked && (
                <span className="cn-stars" aria-hidden="true">
                  {[0, 1, 2].map((k) => (
                    <i key={k} className={k < (n.stars ?? 0) ? 'on' : ''} />
                  ))}
                </span>
              )}
            </button>
            <span className="cn-title" aria-hidden="true" style={{ width: Math.min(124, step - 6, 2 * Math.min(pos[i].x, w - pos[i].x)) }}>
              {n.title}
            </span>
          </div>
        );
      })}
    </div>
  );
}
