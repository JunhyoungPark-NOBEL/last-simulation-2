import { useId } from 'react';

/**
 * 보급 상자. 정면에서 본 강판 상자 하나 — 보급 화면의 주인공이다.
 *
 * state:  idle   가만히 있음 (틈새로 아주 옅은 빛)
 *         charge 흔들리며 틈새 빛이 등급 색으로 차오름 (jolt 가 바뀔 때마다 한 번 덜컥)
 *         open   뚜껑이 날아가고 등급 색 빛이 위로 솟음
 * tier:   틈새 빛의 등급 (0 일반 … 5 신화). 상자를 여는 쪽이 한 칸씩 올려 '색이 오르는' 연출을 만든다.
 * tint:   상자 종류별 겉모습 (std 일반 보급 · elite 정예 보급 · sci 연구 보급 · lead 지휘 보급)
 */
export type CrateState = 'idle' | 'charge' | 'open';
export type CrateTint = 'std' | 'elite' | 'sci' | 'lead';

export function Crate({
  state,
  tier,
  jolt = 0,
  tint = 'std',
  label,
  code,
}: {
  state: CrateState;
  tier: number;
  jolt?: number;
  tint?: CrateTint;
  label: string;
  code: string;
}) {
  const id = useId().replace(/:/g, '');
  const u = (k: string): string => `${k}-${id}`;
  return (
    <div className={`crate t-${tint} gr-${Math.max(0, Math.min(5, tier))} s-${state} j-${jolt % 2}`} aria-hidden="true">
      <svg viewBox="0 0 260 214" className="crate-svg">
        <defs>
          <radialGradient id={u('beam')} cx="50%" cy="100%" r="100%">
            <stop offset="0" className="beam-0" />
            <stop offset="0.55" className="beam-1" />
            <stop offset="1" className="beam-2" />
          </radialGradient>
          <radialGradient id={u('floor')} cx="50%" cy="50%" r="50%">
            <stop offset="0" className="floor-0" />
            <stop offset="1" className="floor-1" />
          </radialGradient>
          <linearGradient id={u('body')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="body-0" />
            <stop offset="1" className="body-1" />
          </linearGradient>
          <linearGradient id={u('lid')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="lid-0" />
            <stop offset="1" className="lid-1" />
          </linearGradient>
          <filter id={u('blur')} x="-20%" y="-200%" width="140%" height="500%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        <ellipse className="crate-floor" cx="130" cy="194" rx="128" ry="20" fill={`url(#${u('floor')})`} />
        <ellipse className="crate-shadow" cx="130" cy="192" rx="100" ry="8" />
        <path className="crate-beam" d="M34 84 L226 84 L262 -34 L-2 -34 Z" fill={`url(#${u('beam')})`} />
        <g className="crate-body">
          <rect className="c-body" x="28" y="86" width="204" height="102" rx="7" fill={`url(#${u('body')})`} />
          <path className="c-plank" d="M30 120h200M30 154h200" />
          <rect className="c-strap" x="64" y="86" width="16" height="102" />
          <rect className="c-strap" x="180" y="86" width="16" height="102" />
          <path className="c-corner" d="M36 104v-10h10M224 104v-10h-10M36 170v10h10M224 170v10h-10" />
          <rect className="c-plate" x="92" y="110" width="76" height="40" rx="4" />
          <text className="c-label" x="131" y="138" textAnchor="middle">
            {label}
          </text>
          <text className="c-code" x="130" y="168" textAnchor="middle">
            {code}
          </text>
        </g>
        <rect className="crate-seam" x="32" y="80" width="196" height="8" rx="4" filter={`url(#${u('blur')})`} />
        <rect className="crate-seam-line" x="34" y="83" width="192" height="2" rx="1" />
        <g className="crate-lid">
          <rect className="c-lid" x="20" y="52" width="220" height="33" rx="6" fill={`url(#${u('lid')})`} />
          <rect className="c-strap" x="62" y="52" width="20" height="33" />
          <rect className="c-strap" x="178" y="52" width="20" height="33" />
          <path className="c-hi" d="M27 53.6h206" />
          <rect className="c-latch" x="115" y="70" width="30" height="22" rx="4" />
          <circle className="c-latch-dot" cx="130" cy="81" r="3.4" />
        </g>
      </svg>
    </div>
  );
}
