import { useId } from 'react';
import type { ReactNode } from 'react';

const outline = '#29323d';
const shade = '#52606f';
const shine = '#edf2f5';

function FundDie({ id }: { id: string }) {
  return <>
    <linearGradient id={`${id}-silver`} x1="0%" y1="0%" x2="90%" y2="95%">
      <stop stopColor="#fbfcfd" /><stop offset=".28" stopColor="#cad2d9" />
      <stop offset=".52" stopColor="#f1f4f6" /><stop offset="1" stopColor="#8e9ba8" />
    </linearGradient>
    <g id={`${id}-edge`}>
      <path d="M-23 0 L-14 -8 H13 L23 0 V4 L14 13 H-13 L-23 4 Z" fill={shade} stroke={outline} strokeWidth="1.3" />
      <path d="M-22 1 L-13 9 H14 L22 1 M-13 12 H14" fill="none" stroke="#a7b2bc" strokeWidth=".8" />
      <path d="M-10 9 V12 M-7 9 V12 M6 9 V12 M9 9 V12" stroke={outline} strokeWidth=".9" />
    </g>
    <g id={`${id}-face`}>
      <path d="M-23 0 L-14 -10 H13 L23 -1 L14 9 H-13 Z" fill={`url(#${id}-silver)`} stroke={outline} strokeWidth="1.4" />
      <path d="M-19 0 L-12 -7.1 H12 L19 -.5 L12 6.2 H-11 Z" fill="none" stroke="#7f8d9a" strokeWidth=".75" />
      <path d="M-20 -.7 L-13 -8.2 H11 M-10 7 H9" fill="none" stroke={shine} strokeWidth="1" />
      <path d="M-10 -.8 L-8.6 -2.2 H10 L8.2 1.9 H-10 Z" fill={outline} />
      <path d="M-10 2 H8.3 L10 0" fill="none" stroke="#f8fafb" strokeWidth="1.15" />
      <path d="M-15 -1.5 L-13 -3.6 M13 2.7 L15 .6" stroke="#778490" strokeWidth="1" />
    </g>
  </>;
}

/** 지갑, 가격, 보상에서 상품 그림과 같은 은색 패를 쓴다. */
export function FundGlyph() {
  const id = 'token' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return <g className="fund-token" stroke="none" strokeLinejoin="round">
    <defs><FundDie id={id} /></defs>
    <g transform="translate(12 11.5) scale(.48 .64)">
      <use href={`#${id}-edge`} /><use href={`#${id}-face`} />
    </g>
  </g>;
}

/** 기금은 중앙에 가로 홈이 파인 육각 금속 패다. 옆면을 쌓고 맨 위에 한 번만 앞면을 찍는다. */
export function FundArt({ amount }: { amount: number }) {
  const id = 'fund' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const paint = (part: string) => `url(#${id}-${part})`;

  function stack(x: number, y: number, scale: number, count: number, tilt = 0, bound = false) {
    const top = -3.9 * (count - 1);
    return <g transform={`translate(${x} ${y}) rotate(${tilt}) scale(${scale})`}>
      {Array.from({ length: count }, (_, i) =>
        <use key={i} href={`#${id}-edge`} y={-3.9 * i} />)}
      <use href={`#${id}-face`} y={top} />
      {bound && <g transform={`translate(0 ${top})`} strokeWidth="1">
        <path d={`M2 -9 H8 L14 8 V${13 - top} H8 V8 Z`} fill={paint('strap')} stroke={outline} />
        <path d="M4 -8 L9 6 M7 -8 L12 6" fill="none" stroke={shine} opacity=".5" />
        <path d="M8 8 H14" stroke={outline} />
      </g>}
    </g>;
  }

  function rivet(x: number, y: number, radius = 1.6) {
    return <g transform={`translate(${x} ${y})`}>
      <circle r={radius} fill={paint('strap')} stroke={outline} strokeWidth=".7" />
      <path d={`M${-radius * .45} ${radius * .3} l${radius * .85} ${-radius * .6}`} stroke={outline} strokeWidth=".7" />
    </g>;
  }

  let art: ReactNode;
  let shadowWidth = 36;
  if (amount < 620) {
    art = stack(71, 44, 1.61, 1, -14);
  } else if (amount < 1320) {
    art = stack(72, 59, 1.36, 5, -9);
  } else if (amount < 3800) {
    shadowWidth = 49;
    art = <>
      {stack(88, 47, 1.02, 5, 9, true)}
      {stack(52, 58, 1.06, 5, -9, true)}
      {stack(94, 64, .82, 1, -10)}
    </>;
  } else if (amount < 7100) {
    shadowWidth = 54;
    art = <>
      <path d="M14 49 L40 32 L129 38 V53 L105 72 L15 64 Z" fill={paint('case')} stroke={outline} strokeWidth="2" />
      <path d="M15 49 L40 33 L128 38 L104 56 Z" fill="#818d98" stroke={outline} strokeWidth="2" />
      <path d="M23 48 L42 37 L119 41 L101 52 Z" fill={outline} />
      {stack(84, 43, .89, 5, 4, true)}
      {stack(49, 49, .91, 4, -8)}
      {stack(90, 52, .79, 3, -4)}
      <path d="M15 52 L104 60 L129 43 V52 L104 71 L15 62 Z" fill={paint('strap')} stroke={outline} strokeWidth="1.5" />
      <path d="M18 54 L102 62 M108 60 L125 47" stroke={shine} strokeWidth="1.5" fill="none" />
      <path d="M35 57 L54 59 M40 61 L54 62" stroke={shade} />
      <path d="M68 58 L79 59 L82 63 L77 67 L66 66 L63 62 Z" fill={outline} />
      <path d="M68 62 L77 63" stroke={shine} strokeWidth="1.4" />
    </>;
  } else if (amount < 14900) {
    shadowWidth = 53;
    art = <>
      <path d="M55 16 L55 11 Q55 6 61 6 L85 8 Q90 8 91 13 L92 20" fill="none" stroke={outline} strokeWidth="6" />
      <path d="M56 14 V11 Q56 8 61 8 L85 10 Q88 10 89 13" fill="none" stroke="#a3aeb9" strokeWidth="1.6" />
      <path d="M24 21 Q23 15 30 13 L105 18 Q112 19 113 24 L117 49 L31 45 Z" fill={paint('case')} stroke={outline} strokeWidth="2" />
      <path d="M31 21 L105 25 L108 41 L36 37 Z" fill="#39434f" stroke="#8d99a5" strokeWidth="1.4" />
      <path d="M38 23 L101 27 M42 27 L99 31 M46 31 L97 35" fill="none" stroke="#657380" strokeWidth="1.3" />
      <path d="M16 51 L35 38 L119 43 L130 53 L111 68 L23 61 Z" fill={paint('strap')} stroke={outline} strokeWidth="1.8" />
      <path d="M24 51 L40 42 L116 46 L121 52 L106 61 Z" fill={outline} />
      {stack(56, 49, .74, 4, -9)}
      {stack(93, 53, .78, 5, 6, true)}
      <path d="M16 51 L109 59 L130 46 L128 62 L109 75 L19 67 Z" fill={paint('case')} stroke={outline} strokeWidth="2" />
      <path d="M18 53 L108 61 M111 61 L127 50" stroke="#b1bbc4" strokeWidth="1.7" fill="none" />
      <path d="M26 53 L34 54 L35 69 L26 68 Z M90 59 L98 59 L98 73 L89 72 Z" fill={paint('strap')} stroke={outline} strokeWidth="1.2" />
      <path d="M49 60 L69 62 L68 68 L49 66 Z" fill={outline} stroke="#86939e" />
      {rivet(29.5, 61)}{rivet(94, 65)}
    </>;
  } else {
    shadowWidth = 62;
    art = <>
      <path d="M23 16 L32 9 L103 8 L115 15 L121 43 L28 47 Z" fill={paint('strap')} stroke={outline} strokeWidth="2.2" />
      <path d="M29 18 L35 13 L100 12 L109 17 L114 36 L33 40 Z" fill={paint('case')} stroke={outline} strokeWidth="1.6" />
      <path d="M42 17 L48 36 M69 16 L72 35 M94 15 L98 33" stroke="#73818d" strokeWidth="4" />
      <path d="M43 17 L49 35 M70 16 L73 34 M95 15 L99 32" stroke="#c9d1d8" strokeWidth=".9" />
      <path d="M11 44 L31 31 L117 30 L134 41 L129 63 L108 78 L24 78 L11 68 Z" fill={paint('case')} stroke={outline} strokeWidth="2" />
      <path d="M14 44 L34 33 L116 32 L130 41 L110 54 L26 55 Z" fill={outline} stroke="#909ca7" strokeWidth="1.8" />
      {stack(57, 38, .74, 5, -4, true)}
      {stack(94, 38, .76, 5, 3)}
      {stack(39, 49, .73, 4, -7)}
      {stack(73, 48, .73, 4, 0)}
      {stack(106, 47, .71, 4, 2, true)}
      <path d="M11 44 L25 52 H109 L134 38 L131 64 L109 78 H24 L11 68 Z" fill={paint('case')} stroke={outline} strokeWidth="2" />
      <path d="M14 47 L26 54 H108 L130 42" fill="none" stroke="#c2cbd2" strokeWidth="2.4" />
      <path d="M17 49 L29 55 H35 V76 H25 L17 69 Z M98 54 H109 L116 50 L114 72 L107 77 H97 Z" fill={paint('strap')} stroke={outline} strokeWidth="1.5" />
      <path d="M39 56 H92 V72 H39 Z" fill="#343e49" stroke="#717e8b" />
      <path d="M58 59 H72 L77 64 L72 69 H58 L53 64 Z" fill={paint('silver')} stroke={outline} strokeWidth="1.2" />
      <path d="M59 64 H71" stroke={outline} strokeWidth="2" />
      {rivet(28, 60, 2)}{rivet(105, 59, 2)}{rivet(28, 71)}{rivet(105, 71)}
    </>;
  }

  return <svg className="shop-fund-art" viewBox="0 0 144 88" aria-hidden="true" focusable="false" strokeLinejoin="round">
    <defs>
      <FundDie id={id} />
      <linearGradient id={`${id}-strap`} x2="80%" y2="100%">
        <stop stopColor="#dae0e4" /><stop offset=".38" stopColor="#8d9ba7" />
        <stop offset=".66" stopColor="#c3ccd3" /><stop offset="1" stopColor="#647280" />
      </linearGradient>
      <linearGradient id={`${id}-case`} x1="0%" y1="0%" x2="38%" y2="100%">
        <stop stopColor="#8b98a3" /><stop offset=".35" stopColor="#55616e" /><stop offset="1" stopColor="#343e4a" />
      </linearGradient>
      <radialGradient id={`${id}-shadow`}>
        <stop stopColor="#101824" stopOpacity=".5" /><stop offset="1" stopColor="#101824" stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse cx="72" cy={amount < 620 ? 61 : amount < 7100 ? 70 : 78} rx={shadowWidth} ry="6.4" fill={paint('shadow')} />
    {art}
  </svg>;
}
