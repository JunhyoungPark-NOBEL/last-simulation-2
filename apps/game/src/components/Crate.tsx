import { useId } from 'react';
import type { ReactElement } from 'react';

/**
 * 보급 상자 — 보급 화면의 주인공. 상자마다 겉모습과 여는 동작이 다르다 (기획서/12_디자인_아트.md 4장).
 *
 *   std   장비 보급: 각진 현장 장비함. 걸쇠가 풀리고 뚜껑이 뒤로 젖혀진다
 *   sci   인재 영입: 둥근 인사 기록 캡슐. 고정쇠가 물러나고 유리 덮개가 떠오른다
 *   elite 특별 보급: 금테 금고. 빗장이 들어가고 다이얼이 돈 뒤 두 문이 갈라진다
 *   lead  (지휘 보급, 예비) 금고 모양에 붉은 테
 *
 * state:  idle   가만히 떠 있음 (틈새로 아주 옅은 빛)
 *         charge 흔들리며 틈새 빛이 등급 색으로 차오름 (jolt 가 바뀔 때마다 한 번 덜컥)
 *         open   열리며 등급 색 빛기둥 · 빛살 · 불티가 터진다
 * tier:   틈새 빛의 등급 (0 일반 … 5 신화). 여는 쪽이 한 칸씩 올려 '색이 오르는' 연출을 만든다.
 * 움직임은 CSS(art.css)가 맡는다. 움직임 줄이기에서는 흔들림 · 빛살 · 불티를 끄고 열린 모습만 보인다.
 */
export type CrateState = 'idle' | 'charge' | 'open';
export type CrateTint = 'std' | 'elite' | 'sci' | 'lead';

/** 열릴 때 흩어지는 불티 열둘: 방향(도) · 거리 · 늦춤(ms) */
const SPARKS: Array<[number, number, number]> = [
  [-90, 150, 0],
  [-60, 130, 40],
  [-120, 135, 60],
  [-30, 110, 90],
  [-150, 115, 30],
  [-75, 175, 120],
  [-105, 165, 150],
  [-45, 150, 180],
  [-135, 150, 70],
  [-10, 95, 110],
  [-170, 95, 140],
  [-90, 200, 200],
];

/** 빛살 열여섯 갈래 (상자 뒤에서 돈다) */
const RAYS = (() => {
  const out: string[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const w = 0.07;
    const r = 210;
    const x1 = 130 + Math.cos(a - w) * r;
    const y1 = 118 + Math.sin(a - w) * r;
    const x2 = 130 + Math.cos(a + w) * r;
    const y2 = 118 + Math.sin(a + w) * r;
    out.push(`M130 118 L${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)} Z`);
  }
  return out.join(' ');
})();

interface Ids {
  u: (k: string) => string;
  label: string;
  code: string;
}

/** 장비 보급: 각진 현장 장비함 */
function FieldCase({ u, label, code }: Ids): ReactElement {
  const stripes: string[] = [];
  for (let x = 14; x < 240; x += 16) stripes.push(`M${x} 174 L${x + 9} 160 L${x + 16} 160 L${x + 7} 174 Z`);
  return (
    <>
      <g className="crate-body">
        <clipPath id={u('clip')}>
          <rect x="30" y="94" width="200" height="92" rx="12" />
        </clipPath>
        <rect className="c-body" x="30" y="94" width="200" height="92" rx="12" fill={`url(#${u('body')})`} />
        <g clipPath={`url(#${u('clip')})`}>
          <rect className="c-band" x="30" y="160" width="200" height="14" />
          <path className="c-stripe" d={stripes.join(' ')} />
          <path className="c-plank" d="M30 112 H230" />
          <rect className="c-hi-band" x="30" y="94" width="200" height="6" />
        </g>
        <rect className="c-guard" x="24" y="168" width="24" height="22" rx="7" />
        <rect className="c-guard" x="212" y="168" width="24" height="22" rx="7" />
        <rect className="c-guard" x="24" y="92" width="22" height="18" rx="6" />
        <rect className="c-guard" x="214" y="92" width="22" height="18" rx="6" />
        <rect className="c-plate" x="90" y="116" width="80" height="40" rx="4" />
        <path className="c-rivet" d="M95 121 h0.01 M165 121 h0.01 M95 151 h0.01 M165 151 h0.01" />
        <text className="c-label" x="131" y="139" textAnchor="middle">
          {label}
        </text>
        <text className="c-code" x="130" y="151" textAnchor="middle">
          {code}
        </text>
      </g>
      <rect className="crate-seam" x="34" y="88" width="192" height="8" rx="4" filter={`url(#${u('blur')})`} />
      <rect className="crate-seam-line" x="36" y="91" width="188" height="2" rx="1" />
      <g className="crate-lid">
        <path className="c-handle" d="M104 60 V50 a6 6 0 0 1 6 -6 H150 a6 6 0 0 1 6 6 V60" />
        <rect className="c-lid" x="24" y="58" width="212" height="34" rx="10" fill={`url(#${u('lid')})`} />
        <rect className="c-ridge" x="44" y="54" width="172" height="9" rx="4.5" />
        <path className="c-hi" d="M34 61 H226" />
        <path className="c-plank" d="M34 80 H226" />
      </g>
      <g className="c-latch c-latch-l">
        <rect x="64" y="82" width="20" height="26" rx="4" />
        <circle className="c-latch-dot" cx="74" cy="100" r="3.4" />
      </g>
      <g className="c-latch c-latch-r">
        <rect x="176" y="82" width="20" height="26" rx="4" />
        <circle className="c-latch-dot" cx="186" cy="100" r="3.4" />
      </g>
    </>
  );
}

/** 인재 영입: 둥근 인사 기록 캡슐 (아래 몸통 + 유리 덮개, 안에 빛나는 명패) */
function Capsule({ u, label, code }: Ids): ReactElement {
  return (
    <>
      <path className="c-stand" d="M68 190 L84 166 H176 L192 190 Z" />
      <path className="c-stand-hi" d="M86 168 H174" />
      <g className="crate-core">
        <circle className="c-holo" cx="130" cy="112" r="34" />
        <g className="c-badge">
          <rect x="106" y="86" width="48" height="56" rx="8" />
          <circle cx="130" cy="105" r="10" />
          <path d="M112 136 C114 124 121 119 130 119 C139 119 146 124 148 136 Z" />
          <path className="c-badge-clip" d="M122 86 V80 H138 V86" />
        </g>
      </g>
      <g className="crate-body">
        <path className="c-body" d="M30 124 H230 A48 48 0 0 1 182 172 H78 A48 48 0 0 1 30 124 Z" fill={`url(#${u('body')})`} />
        <path className="c-plank" d="M44 150 H216" />
        {[104, 117, 130, 143, 156].map((x, i) => (
          <circle key={x} className={`c-led l${i}`} cx={x} cy="140" r="3.2" />
        ))}
        <text className="c-code" x="130" y="162" textAnchor="middle">
          {code}
        </text>
        <text className="c-label sm" x="130" y="185" textAnchor="middle">
          {label}
        </text>
      </g>
      <rect className="crate-seam" x="36" y="119" width="188" height="9" rx="4.5" filter={`url(#${u('blur')})`} />
      <rect className="crate-seam-line" x="38" y="123" width="184" height="2" rx="1" />
      <g className="crate-lid">
        <path className="c-glass" d="M30 124 A48 48 0 0 1 78 76 H182 A48 48 0 0 1 230 124 Z" fill={`url(#${u('lid')})`} />
        <path className="c-glare" d="M52 112 A34 34 0 0 1 82 86 H118" />
        <path className="c-glare thin" d="M196 90 A30 30 0 0 1 212 104" />
      </g>
      <g className="c-clamp c-clamp-l">
        <rect x="58" y="108" width="14" height="32" rx="4" />
      </g>
      <g className="c-clamp c-clamp-r">
        <rect x="188" y="108" width="14" height="32" rx="4" />
      </g>
    </>
  );
}

/** 특별 보급: 금테 금고 (두 문 · 돌림 다이얼 · 빗장 여섯) */
function Vault({ u, label, code }: Ids): ReactElement {
  const ticks: string[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ticks.push(`M${(130 + Math.cos(a) * 19.5).toFixed(1)} ${(122 + Math.sin(a) * 19.5).toFixed(1)} L${(130 + Math.cos(a) * 23).toFixed(1)} ${(122 + Math.sin(a) * 23).toFixed(1)}`);
  }
  return (
    <>
      <path className="c-crest" d="M106 60 L114 46 L121 54 L130 38 L139 54 L146 46 L154 60 Z" />
      <g className="c-bolts c-bolts-l">
        {[84, 118, 152].map((y) => (
          <rect key={y} x="26" y={y} width="20" height="11" rx="3.5" />
        ))}
      </g>
      <g className="c-bolts c-bolts-r">
        {[84, 118, 152].map((y) => (
          <rect key={y} x="214" y={y} width="20" height="11" rx="3.5" />
        ))}
      </g>
      <g className="crate-body">
        <rect className="c-body" x="38" y="58" width="184" height="132" rx="12" fill={`url(#${u('body')})`} />
        <rect className="c-frame" x="45" y="65" width="170" height="118" rx="8" />
        <rect className="c-inside" x="48" y="68" width="164" height="112" rx="6" />
        <text className="c-code" x="130" y="187.5" textAnchor="middle">
          {code}
        </text>
      </g>
      <rect className="crate-seam v" x="125" y="70" width="10" height="108" rx="5" filter={`url(#${u('blur')})`} />
      <rect className="crate-seam-line" x="129" y="70" width="2" height="108" rx="1" />
      <g className="crate-lid">
        <g className="c-door c-door-l">
          <rect className="c-lid" x="48" y="68" width="81" height="112" rx="6" fill={`url(#${u('lid')})`} />
          <rect className="c-panel" x="58" y="80" width="61" height="88" rx="4" />
          <path className="c-hi" d="M53 72 H124" />
        </g>
        <g className="c-door c-door-r">
          <rect className="c-lid" x="131" y="68" width="81" height="112" rx="6" fill={`url(#${u('lid')})`} />
          <rect className="c-panel" x="141" y="80" width="61" height="88" rx="4" />
          <path className="c-hi" d="M136 72 H207" />
        </g>
        <rect className="c-plate" x="102" y="152" width="56" height="16" rx="3" />
        <text className="c-label sm" x="130" y="164" textAnchor="middle">
          {label}
        </text>
      </g>
      <g className="c-dial">
        <circle className="c-dial-ring" cx="130" cy="122" r="25" />
        <circle className="c-dial-face" cx="130" cy="122" r="18" />
        <path className="c-dial-tick" d={ticks.join(' ')} />
        <g className="c-dial-spin">
          <path className="c-dial-spoke" d="M130 106 V138 M116.1 114 L143.9 130 M116.1 130 L143.9 114" />
          <circle className="c-dial-hub" cx="130" cy="122" r="5.5" />
        </g>
        <circle className="c-latch-dot" cx="130" cy="99.5" r="2.6" />
      </g>
    </>
  );
}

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
  const look = tint === 'sci' ? 'sci' : tint === 'elite' || tint === 'lead' ? 'vault' : 'case';
  const ids: Ids = { u, label, code };
  return (
    <div className={`crate t-${tint} k-${look} gr-${Math.max(0, Math.min(5, tier))} s-${state} j-${jolt % 2}`} aria-hidden="true">
      <span className="crate-sparks">
        {SPARKS.map(([a, d, delay], i) => (
          <i
            key={i}
            style={{
              ['--dx' as string]: `${(Math.cos((a * Math.PI) / 180) * d).toFixed(0)}px`,
              ['--dy' as string]: `${(Math.sin((a * Math.PI) / 180) * d).toFixed(0)}px`,
              ['--dl' as string]: `${delay}ms`,
            }}
          />
        ))}
      </span>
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
          <radialGradient id={u('ray')} cx="50%" cy="50%" r="50%">
            <stop offset="0.1" className="ray-0" />
            <stop offset="1" className="ray-1" />
          </radialGradient>
          <linearGradient id={u('body')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="body-0" />
            <stop offset="1" className="body-1" />
          </linearGradient>
          <linearGradient id={u('lid')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" className="lid-0" />
            <stop offset="1" className="lid-1" />
          </linearGradient>
          <filter id={u('blur')} x="-30%" y="-200%" width="160%" height="500%">
            <feGaussianBlur stdDeviation="4" />
          </filter>
        </defs>
        <g className="crate-rays">
          <path d={RAYS} fill={`url(#${u('ray')})`} />
        </g>
        <ellipse className="crate-floor" cx="130" cy="194" rx="128" ry="20" fill={`url(#${u('floor')})`} />
        <ellipse className="crate-shadow" cx="130" cy="192" rx="100" ry="8" />
        <path className="crate-beam" d={look === 'vault' ? 'M100 122 L160 122 L250 -40 L10 -40 Z' : 'M34 96 L226 96 L262 -34 L-2 -34 Z'} fill={`url(#${u('beam')})`} />
        {look === 'sci' ? <Capsule {...ids} /> : look === 'vault' ? <Vault {...ids} /> : <FieldCase {...ids} />}
      </svg>
    </div>
  );
}
