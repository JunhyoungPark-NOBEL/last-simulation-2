import type { ReactElement } from 'react';
import { Glyph } from './Glyphs';

/**
 * 아이템 그림 (장비 24 · 과학자 8 · 지도자 8). 64×64 판에 3/4 정면, 재질마다 밝음·기본·그늘 세 톤.
 * 어두운 외곽선을 둘러 등급 색 바탕 위에서도 모양이 읽힌다. 같은 슬롯 안에서는 실루엣이 겹치지 않게 그렸다
 * (세로형 · 가로형 · 원형 · 군집형). 설계는 기획서/12_디자인_아트.md 2장.
 *
 * 의료 표식은 적십자를 쓰지 않는다 (보호 표장): 초록 바탕의 흰 십자 또는 맥박선.
 * 인물은 실존 인물이 아니다: 얼굴 대신 직업 장비(모자 · 헤드셋 · 안전모 …)로 구별한다.
 * 지도자는 가상의 직함: 나라 · 기관의 실제 문장을 닮지 않게 상징만 그린다.
 */

const OL = '#101826';
const C = {
  steelL: '#EEF2F6',
  steel: '#BCC6D1',
  steelD: '#7D8A99',
  darkL: '#5A6577',
  dark: '#394252',
  darkD: '#252C38',
  yel: '#F6C445',
  yelL: '#FFE58A',
  yelD: '#C48D12',
  teal: '#3FD9C6',
  tealL: '#9AF7EA',
  tealD: '#1E9C8E',
  scr: '#0E2B33',
  org: '#FF8A3D',
  orgL: '#FFC07A',
  orgD: '#C8571B',
  red: '#E5534B',
  redL: '#FF8B7E',
  redD: '#A6312B',
  grn: '#41B873',
  grnL: '#7FE0A2',
  grnD: '#24804B',
  blu: '#3C8DE0',
  bluL: '#8CC4FF',
  bluD: '#235FA6',
  vio: '#8E6CF0',
  vioL: '#C3AEFF',
  vioD: '#5A3EB8',
  olv: '#7F8F52',
  olvL: '#A9B97A',
  olvD: '#56623A',
  cnv: '#EADFC2',
  cnvD: '#C2B08A',
  glass: '#D8EEF6',
  wht: '#F7F9FB',
  skin: '#F1D3B3',
  skinD: '#D9B08C',
  hair: '#3A2E2A',
  ivory: '#F3E9D2',
  gold: '#E9B949',
  goldD: '#9A6B12',
  navy: '#1C2A44',
};

const N = { stroke: 'none' } as const;

const shadow = (rx = 18, cy = 57): ReactElement => <ellipse cx={32} cy={cy} rx={rx} ry={3.2} fill="#000" opacity={0.28} {...N} />;

const pt = (a: number, r: number, cx = 32, cy = 31): [number, number] => [cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180)];

// ───────── 장비 부품 ─────────

function can(x: number, y: number, w: number, h: number, band: string): ReactElement {
  return (
    <g>
      <rect x={x} y={y + 2.5} width={w} height={h - 2.5} rx={2} fill={C.steel} />
      <rect x={x + 0.8} y={y + h * 0.38} width={w - 1.6} height={h * 0.34} fill={band} {...N} />
      <path d={`M${x} ${y + h * 0.38} H${x + w} M${x} ${y + h * 0.72} H${x + w}`} strokeWidth={1} />
      <rect x={x + 2.2} y={y + 5} width={2.4} height={h - 8} rx={1.2} fill={C.steelL} {...N} opacity={0.9} />
      <ellipse cx={x + w / 2} cy={y + 2.5} rx={w / 2} ry={2.5} fill={C.steelL} />
      <ellipse cx={x + w / 2} cy={y + 2.5} rx={w / 2 - 2.5} ry={1.2} fill="none" strokeWidth={0.8} opacity={0.6} />
    </g>
  );
}

function wheel(cx: number, cy: number, r = 6.2): ReactElement {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={C.darkD} />
      <circle cx={cx} cy={cy} r={r * 0.4} fill={C.steel} />
    </g>
  );
}

// ───────── 인물 부품 ─────────

function body(coat: string, coatD: string): ReactElement {
  return (
    <g>
      <path d="M9 62 C10 49 18 42 32 42 C46 42 54 49 55 62 Z" fill={coat} />
      <path d="M41 43.6 C48.5 46.2 53.4 52.4 54.6 61.4 L45 61.4 Z" fill={coatD} opacity={0.55} {...N} />
    </g>
  );
}

function head(eyeY = 25): ReactElement {
  return (
    <g>
      <rect x={28} y={32} width={8} height={11} rx={3} fill={C.skinD} />
      <ellipse cx={32} cy={24} rx={10.5} ry={11.5} fill={C.skin} />
      <circle cx={28} cy={eyeY} r={1.3} fill={OL} {...N} />
      <circle cx={36} cy={eyeY} r={1.3} fill={OL} {...N} />
    </g>
  );
}

// ───────── 지도자 부품 ─────────

/** 꼭짓점 n 개의 정다각형 (시작 각도 a0, 반지름 r) */
function ngon(n: number, r: number, a0: number, cx = 32, cy = 31): string {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const [x, y] = pt(a0 + (360 / n) * i, r, cx, cy);
    out.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return out.join(' ');
}

/** 톱니 테 (재난대책 본부장) */
const COG = (() => {
  const out: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = i * 36;
    for (const [da, r] of [
      [-7, 29.5],
      [7, 29.5],
      [11, 25.5],
      [25, 25.5],
    ] as const) {
      const [x, y] = pt(a + da, r);
      out.push(`${x.toFixed(2)},${y.toFixed(2)}`);
    }
  }
  return out.join(' ');
})();

/** 지도자 메달의 바깥 모양: 직함마다 달라 실루엣으로도 구별된다 */
type Plate = 'circle' | 'square' | 'bubble' | 'oct' | 'hex' | 'shield' | 'diamond' | 'cog';

function plateShape(shape: Plate, fill: string): ReactElement {
  switch (shape) {
    case 'square':
      return <rect x={6} y={5} width={52} height={52} rx={11} fill={fill} />;
    case 'bubble':
      return <path d="M32 5 A25 25 0 1 1 22.6 53.2 L9.5 59.5 L14.3 47.7 A25 25 0 0 1 32 5 Z" fill={fill} />;
    case 'oct':
      return <polygon points={ngon(8, 28, 22.5)} fill={fill} />;
    case 'hex':
      return <polygon points={ngon(6, 29, 0)} fill={fill} />;
    case 'shield':
      return <path d="M32 2 L59 10 V30 C59 47 47 56 32 62 C17 56 5 47 5 30 V10 Z" fill={fill} />;
    case 'diamond':
      return <polygon points="32,0.5 63,31 32,61.5 1,31" fill={fill} />;
    case 'cog':
      return <polygon points={COG} fill={fill} />;
    default:
      return <circle cx={32} cy={31} r={26} fill={fill} />;
  }
}

function medal(rim: string, shape: Plate = 'circle', face = C.navy): ReactElement {
  const fr = shape === 'diamond' ? 19.5 : 21;
  return (
    <g>
      {shadow(18, 60)}
      {plateShape(shape, rim)}
      <circle cx={32} cy={31} r={fr + 2.6} fill="none" stroke="#fff" strokeOpacity={0.3} strokeWidth={1.1} strokeDasharray="1.5 3" />
      <circle cx={32} cy={31} r={fr} fill={face} />
      <path d="M15 22 A19 19 0 0 1 32 12" fill="none" stroke="#fff" strokeOpacity={0.18} strokeWidth={3} />
    </g>
  );
}

function star(cx: number, cy: number, r: number, fill: string): ReactElement {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = -90 + i * 36;
    const [x, y] = pt(a, rr, cx, cy);
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return <polygon points={pts.join(' ')} fill={fill} strokeWidth={0.8} />;
}

function arrowIn(a: number): ReactElement {
  const [x0, y0] = pt(a, 17);
  const [x1, y1] = pt(a, 9);
  const [hx, hy] = pt(a - 20, 12.5);
  const [jx, jy] = pt(a + 20, 12.5);
  return (
    <g>
      <path d={`M${x0} ${y0} L${x1} ${y1}`} stroke={C.ivory} strokeWidth={2.6} />
      <path d={`M${hx} ${hy} L${x1} ${y1} L${jx} ${jy}`} stroke={C.ivory} strokeWidth={2.2} fill="none" />
    </g>
  );
}

// ───────── 그림 40 ─────────

/** A lit electronics cabin below the three fixed observation heads. */
function lookoutBase(accent: string): ReactElement {
  return <g>
    {shadow(24)}
    <path d="M10 42 23 34 50 39 54 47 40 54 10 49Z" fill={C.steel} />
    <path d="M10 42 40 47 54 40 54 49 41 56 10 51Z" fill={C.darkL} />
    <path d="M40 47 54 40 54 49 40 56Z" fill={C.dark} />
    <path d="m14 46 8 1.4m3 .5 5 .9" stroke={accent} strokeWidth="2.6" />
    <path d="M24 38 27 28 35 26 39 39 33 43Z" fill={C.steelD} />
    <path d="m28 30 4-2 2 11-4 1Z" fill={C.steelL} {...N} />
  </g>;
}

function responseRover(livery: string, stripe: string): ReactElement {
  return <g>
    {shadow(24)}
    <path d="m6 38 7-8 21-3 8 4 9 1 7 12-3 4-30 5-19-5Z" fill={livery} />
    <path d="m7 39 19 5 31-5 1 7-32 7-20-5Z" fill={C.darkL} />
    <path d="m36 28 9 1 9 10-18 3-10-3 3-9Z" fill={C.steelL} />
    <path d="m36 30 7-.4 6 7-13 2Z" fill={C.scr} />
    <path d="m29 31 4-1v9l-6-2Z" fill={C.bluL} />
    <path d="m10 40 14 3.5m19-.7 10-2" stroke={stripe} strokeWidth="2.5" />
    {wheel(15,48,5.6)}{wheel(45,47,6.3)}
    <path d="m52 40 4-.6 1.4 2.4-5 .8Z" fill={C.yelL} {...N} />
  </g>;
}

function checkpointDeck(): ReactElement {
  return <g>
    {shadow(26)}
    <path d="m5 45 17-10 37 8-16 13-38-6Z" fill={C.steelD} />
    <path d="m5 47 37 6 17-11v5L43 59 5 53Z" fill={C.dark} />
    <path d="m16 47 11 2m6 1 7 1" stroke={C.steelL} strokeWidth="1.4" />
  </g>;
}

const ART: Record<string, () => ReactElement> = {
  // 감시소 — 회전 레이더, 추적 안테나, 열영상 렌즈, 비행 갑판.
  diagKit: () => <>
    {lookoutBase(C.tealL)}
    <path d="M29 35V25l6-3 2 13-5 3Z" fill={C.dark} />
    <path d="M9 10c-2 17 8 25 20 24 11-.9 17-6 20-13Z" fill={C.steelD} />
    <ellipse cx="29" cy="16" rx="22" ry="6.6" transform="rotate(17 29 16)" fill={C.tealD} />
    <path d="M12 11c9 4 22 7 33 8m-26-6 12 10m6-5-7 5" stroke={C.tealL} fill="none" strokeWidth="1.2" />
    <path d="M27 24 34 7" stroke={C.steelL} strokeWidth="2.7" />
    <circle cx="34.5" cy="6.5" r="2.6" fill={C.yel} />
  </>,
  sewageKit: () => <>
    {lookoutBase(C.tealL)}
    <path d="m19 35 3-19 6-2 2 22Zm16-1 3-25 6-2 1 28Z" fill={C.darkL} />
    <path d="m15 16 7-5 10 2-7 6Zm15-7 8-5 11 2-8 6Z" fill={C.steelL} />
    <path d="m16 16 9 2-2 12-9-2Zm15-7 10 2-2 13-10-2Z" fill={C.tealD} />
    <path d="m18 19 5 1m-5 3 4 1m11-10 5 1m-6 4 5 1" stroke={C.tealL} strokeWidth="1.7" />
    <path d="m20 37 12-4 12 3-12 6Z" fill={C.steel} />
    <circle cx="31.5" cy="37" r="1.8" fill={C.org} {...N} />
  </>,
  thermalCam: () => <>
    {lookoutBase(C.orgL)}
    <path d="M14 29V17l13-8 19 3 6 7v12l-13 8-20-4Z" fill={C.darkL} />
    <path d="m14 17 14-9 18 4-12 8Z" fill={C.steel} />
    <path d="m17 20 15 3v12l-14-3Z" fill={C.steelD} />
    <path d="m19 25 8 1.7m-8 2 8 1.7" stroke={C.dark} strokeWidth="2" />
    <ellipse cx="42" cy="25" rx="10" ry="12" transform="rotate(19 42 25)" fill={C.darkD} />
    <ellipse cx="42" cy="25" rx="6.8" ry="8.4" transform="rotate(19 42 25)" fill={C.org} />
    <ellipse cx="43" cy="25" rx="3.3" ry="5" fill={C.yelL} />
    <circle cx="39" cy="21" r="1.5" fill={C.wht} {...N} />
  </>,
  drone: () => <>
    {shadow(21)}
    <path d="m10 45 21-10 23 8-20 14-24-7Z" fill={C.darkL} />
    <path d="m15 44 16-7 17 6-14 9Z" fill={C.bluD} />
    <path d="m20 44 7-3m14 3-6 4" stroke={C.tealL} strokeWidth="2" />
    <path d="m11 14 35 15m-3-17L17 31" stroke={C.darkD} strokeWidth="5.5" />
    {[[11,14],[43,11],[16,31],[48,30]].map(([x,y]) => <g key={x}>
      <ellipse cx={x} cy={y} rx="9" ry="3.7" fill={C.glass} fillOpacity=".8" />
      <path d={`M${x-6} ${y+1}l12-2`} stroke={C.darkL} strokeWidth="1.4" />
    </g>)}
    <path d="m20 19 10-6 10 5-3 8-9 3-8-5Z" fill={C.steelL} />
    <path d="m25 19 5-3 6 3-5 3Z" fill={C.blu} />
    <circle cx="30.5" cy="26.5" r="2.7" fill={C.tealL} />
  </>,
  // 검문소 — 가동식 바, 두 차로, 식별 아치, 감속장 발생기.
  suit: () => <>
    {checkpointDeck()}
    <path d="m10 43 1-25 7-4 7 3v26l-6 4Z" fill={C.steelD} />
    <path d="m11 18 8 2v26l-9-3Z" fill={C.org} />
    <path d="m12 18 7 2 5-3-6-3Z" fill={C.orgL} />
    <circle cx="16" cy="24" r="2.8" fill={C.yelL} />
    <path d="m18 29 36-6 1 6-36 7Z" fill={C.ivory} />
    <path d="m25 29-2 6m13-8-2 6m13-8-2 6" stroke={C.orgD} strokeWidth="3" />
    <path d="m46 42 2-7 4-1 2 9-4 2Z" fill={C.org} />
  </>,
  gate: () => <>
    {checkpointDeck()}
    <path d="M11 45V22l6-4 5 3v23l-6 4Zm20 4V19l6-3 5 2v29l-6 5Zm19-6V19l5-3 4 2v21Z" fill={C.steelD} />
    <path d="m10 20 6-4 7 4-7 4Zm20-2 7-4 6 4-7 4Zm19 0 6-4 5 3-5 4Z" fill={C.yelL} />
    <path d="m16 31 19 2v6l-19-2Zm20-3 18-3v6l-18 3Z" fill={C.yel} />
    <path d="m22 32-2 5m10-4-2 5m16-11-3 6m10-8-2 6" stroke={C.dark} strokeWidth="2.6" />
  </>,
  netSwitch: () => <>
    {checkpointDeck()}
    <path d="M11 46V19l12-8 26 1 6 7v23l-6 4V25l-3-5-19-1-8 5v23Z" fill={C.tealD} />
    <path d="m11 19 12-9 27 1 6 6-9 3-23-4-8 6Z" fill={C.steelL} />
    <path d="M14 25v14m37-15v13" stroke={C.tealL} strokeWidth="2.3" />
    <path d="m33 15 5 .5-1 2-5-.4Z" fill={C.scr} />
    <path d="m29 26 6-3 6 4-1 8-5 4-6-3Z" fill={C.scr} />
    <path d="m31 31 3 2 4-5" fill="none" stroke={C.tealL} strokeWidth="2" />
  </>,
  airFilter: () => <>
    {checkpointDeck()}
    <path d="m11 45 3-19 5-3 6 4 1 17-7 5Zm30 1 2-27 6-3 6 5v22l-8 6Z" fill={C.darkL} />
    <path d="m12 26 3-10 6-2 4 11-6 4Zm31-7 3-11 6-2 4 12-8 4Z" fill={C.vioL} />
    <path d="m26 30 15-3m-15 8 15-3m-15 8 15-3" stroke={C.vioL} strokeWidth="2" strokeDasharray="8 3" />
    <path d="m14 39 8 2m22-5 8 2" stroke={C.vio} strokeWidth="2.7" />
  </>,
  // 대응팀 — 경차량, 중장 궤도차, 연결 송신기, 파동 발생기.
  firstAid: () => <>
    {responseRover(C.yel, C.yelL)}
    <path d="m8 32 3-11 7-3 10 3-2 14-11 2Z" fill={C.org} />
    <path d="m11 21 7-4 11 3-6 4Z" fill={C.orgL} />
    <path d="m12 25 8 2-2 5-7-1Z" fill={C.scr} />
    <path d="m14 17 2-6 3-1 1 8Z" fill={C.yelL} />
    <path d="m6 40 12 3" stroke={C.yelL} strokeWidth="2.2" />
  </>,
  vaccine: () => <>
    {shadow(25)}
    <path d="m5 38 9-11 26-3 17 11v10l-9 7-32 2-11-6Z" fill={C.darkD} />
    <path d="m10 40 28-3 16 4-6 9-30 2-8-4Z" fill={C.darkL} />
    {[15,25,35,45].map((x,i)=><circle key={x} cx={x} cy={45-i*.5} r="3.6" fill={C.steelD} />)}
    <path d="m6 32 10-8 13-2 6-8 10 2 8 10 6 9-9 6-32 3-13-5Z" fill={C.orgD} />
    <path d="m7 32 13-7 11-2 12 4 9 6-25 5Z" fill={C.org} />
    <path d="m34 23 3-6 7 1 5 7Z" fill={C.scr} />
    <path d="m10 32 5-9 12-2 5 6-8 6Z" fill={C.steel} />
    <path d="m14 30 4-5m1 7 4-7" stroke={C.dark} strokeWidth="2.1" />
    <path d="m41 33 9-2" stroke={C.yelL} strokeWidth="2.7" />
  </>,
  sequencer: () => <>
    {responseRover(C.tealD,C.tealL)}
    <path d="m9 33 2-9 19-4 3 8-8 7Z" fill={C.darkL} />
    <path d="M15 26V13m9 11V8" stroke={C.steelL} strokeWidth="3.2" />
    <ellipse cx="15" cy="13" rx="4.4" ry="2.3" fill={C.teal} />
    <ellipse cx="24" cy="8" rx="5.1" ry="2.6" fill={C.tealL} />
    <path d="m30 11 8 1 2-5 7 1" fill="none" stroke={C.tealL} strokeWidth="2" />
  </>,
  ambulance: () => <>
    {responseRover(C.vioD,C.vioL)}
    <path d="m9 32 4-8 10-6 7 4 2 9-10 5Z" fill={C.steelD} />
    <path d="M11 25c-5-3-5-9 0-12l14 5c4 3 3 11-2 14Z" fill={C.vio} />
    <ellipse cx="24" cy="25" rx="7.7" ry="10" transform="rotate(26 24 25)" fill={C.dark} />
    <ellipse cx="24" cy="25" rx="4" ry="6.3" transform="rotate(26 24 25)" fill={C.vioL} />
    <path d="M35 17q4 3 3 6m1-10q7 4 5 11" fill="none" stroke={C.vioL} strokeWidth="2" />
  </>,
  // ── 회복
  generator: () => (
    <>
      {shadow(23)}
      <rect x={44} y={8} width={5} height={10} rx={1.5} fill={C.dark} />
      <circle cx={47} cy={5.5} r={2.8} fill={C.steelL} opacity={0.75} {...N} />
      <circle cx={51.8} cy={3.2} r={2} fill={C.steelL} opacity={0.5} {...N} />
      <rect x={8} y={18} width={44} height={30} rx={4} fill={C.org} />
      <rect x={10.5} y={20.5} width={39} height={4.4} rx={2} fill={C.orgL} {...N} />
      <rect x={14} y={28} width={16} height={14} rx={2} fill={C.darkD} />
      <path d="M23.5 29.6 L18 36.4 H22.2 L20.2 41 L26.6 34 H22.4 Z" fill={C.yelL} {...N} />
      <circle cx={38.5} cy={33} r={4.6} fill={C.dark} />
      <path d="M38.5 33 L41 30.6" stroke={C.yelL} strokeWidth={1.4} />
      <rect x={34.5} y={40} width={12} height={3} rx={1.5} fill={C.orgD} {...N} />
      <path d="M6 50 V16 H54 V50" stroke={OL} strokeWidth={4.6} fill="none" />
      <path d="M6 50 V16 H54 V50" stroke={C.darkL} strokeWidth={2.4} fill="none" />
      {wheel(15, 52, 4.4)}
      {wheel(45, 52, 4.4)}
    </>
  ),
  rations: () => (
    <>
      {shadow(25)}
      <rect x={6} y={30} width={30} height={24} rx={2} fill={C.olv} />
      <rect x={7.2} y={31.2} width={27.6} height={4.4} fill={C.olvL} {...N} />
      <rect x={13} y={40} width={16} height={8} rx={1} fill={C.cnv} />
      <path d="M15.5 44 H26.5" stroke={C.olvD} strokeWidth={1.3} />
      {can(10, 12, 20, 18, C.red)}
      {can(38, 24, 20, 30, C.blu)}
      <path d="M52.5 23 L55 15" stroke={C.cnvD} strokeWidth={1.1} />
      <rect x={51.5} y={7} width={9} height={7} rx={1} fill={C.yel} transform="rotate(18 56 10.5)" />
    </>
  ),
  purifier: () => (
    <>
      {shadow(16)}
      <rect x={29} y={2.5} width={6} height={5} rx={1.5} fill={C.darkL} />
      <rect x={24} y={6} width={16} height={10} rx={3} fill={C.dark} />
      <rect x={21} y={14} width={22} height={42} rx={9} fill={C.blu} />
      <rect x={24.2} y={18} width={4.4} height={33} rx={2.2} fill={C.bluL} opacity={0.85} {...N} />
      <rect x={21.8} y={30} width={20.4} height={6} fill={C.bluD} {...N} />
      <path d="M21 30 H43 M21 36 H43" strokeWidth={1.2} />
      <path d="M51 13 C54 18 56 21 56 25 A5 5 0 0 1 46 25 C46 21 48 18 51 13 Z" fill={C.bluL} />
      <path d="M48.6 24.5 A2.6 2.6 0 0 0 50.8 27.2" stroke="#fff" strokeWidth={1.2} fill="none" />
    </>
  ),
  tent: () => (
    <>
      <ellipse cx={32} cy={55} rx={28} ry={3} fill="#000" opacity={0.26} {...N} />
      <path d="M32 5 V16" stroke={C.darkD} strokeWidth={1.8} />
      <path d="M32.5 5 L45 8.5 L32.5 12 Z" fill={C.teal} />
      <path d="M6 54 L32 15 L58 54 Z" fill={C.cnv} />
      <path d="M32 15 L58 54 H41 Z" fill={C.cnvD} {...N} />
      <path d="M6 54 L32 15 L58 54 Z" fill="none" />
      <path d="M32 27 L23 54 H41 Z" fill="#4C3F2B" />
      <path d="M32 27 L27.5 54" stroke={C.cnvD} strokeWidth={1.3} />
      <path d="M6 54 L2 58 M58 54 L62 58" stroke={C.cnvD} strokeWidth={1.4} />
    </>
  ),
  // ── 통신
  walkie: () => (
    <>
      {shadow(14)}
      <rect x={33} y={3} width={6} height={20} rx={3} fill={C.darkD} />
      <rect x={22} y={11} width={7} height={8} rx={1.5} fill={C.dark} />
      <rect x={16} y={27} width={4} height={10} rx={1.5} fill={C.org} />
      <rect x={19} y={17} width={26} height={40} rx={6} fill={C.dark} />
      <rect x={21.5} y={19.5} width={3.6} height={34} rx={1.8} fill={C.darkL} {...N} />
      {[23.5, 27, 30.5].map((y) => (
        <path key={y} d={`M27 ${y} H40`} stroke={C.darkD} strokeWidth={1.8} />
      ))}
      <rect x={26} y={35} width={14} height={8} rx={1.5} fill="#9FE6B8" />
      <path d="M28.5 39 H33" stroke={C.grnD} strokeWidth={1.4} />
      <circle cx={33} cy={50} r={2.2} fill={C.darkL} />
      <path d="M44 6 A6 6 0 0 1 44 16" fill="none" stroke={C.teal} strokeWidth={2.2} />
      <path d="M48 3 A10 10 0 0 1 48 19" fill="none" stroke={C.teal} strokeWidth={2.2} opacity={0.7} />
    </>
  ),
  satPhone: () => (
    <>
      {shadow(14)}
      <path d="M16 15 L34 22" stroke={C.yel} strokeWidth={1.4} strokeDasharray="2 2" />
      <g transform="rotate(-28 11 11)">
        <rect x={1} y={9.3} width={6} height={3.4} fill={C.blu} strokeWidth={1} />
        <rect x={15} y={9.3} width={6} height={3.4} fill={C.blu} strokeWidth={1} />
        <rect x={7.5} y={7.5} width={7} height={7} rx={1.5} fill={C.steel} strokeWidth={1.2} />
      </g>
      <rect x={36} y={4} width={9} height={22} rx={3.5} fill={C.darkD} />
      <path d="M37.8 9 H43.2 M37.8 13 H43.2 M37.8 17 H43.2" stroke={C.darkL} strokeWidth={1.2} />
      <rect x={18} y={20} width={28} height={37} rx={6} fill={C.darkL} />
      <rect x={20.5} y={22.5} width={3.4} height={31} rx={1.7} fill={C.steelD} opacity={0.6} {...N} />
      <rect x={22} y={24} width={20} height={11} rx={2} fill={C.scr} />
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={25 + i * 4} y={32 - i * 1.6} width={2.4} height={1.6 + i * 1.6} fill={C.tealL} {...N} />
      ))}
      {[41, 46, 51].map((y) =>
        [25, 32, 39].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.7} fill={C.steelL} {...N} />),
      )}
    </>
  ),
  megaphone: () => (
    <>
      {shadow(21)}
      <rect x={20} y={36} width={6} height={15} rx={2} fill={C.dark} transform="rotate(-8 23 43)" />
      <rect x={6} y={25} width={10} height={14} rx={2.5} fill={C.darkL} />
      <path d="M15 26 L44 12 V52 L15 38 Z" fill={C.org} />
      <path d="M15.6 32.4 L43.4 31 V51 L15.6 37.6 Z" fill={C.orgD} opacity={0.42} {...N} />
      <path d="M15 26 L44 12 V52 L15 38 Z" fill="none" />
      <ellipse cx={44} cy={32} rx={4.5} ry={20} fill={C.wht} />
      <ellipse cx={44} cy={32} rx={2.2} ry={15} fill={C.steel} {...N} />
      <path d="M50 25 A8 8 0 0 1 50 39" fill="none" stroke={C.yel} strokeWidth={2.2} />
      <path d="M54 20 A13 13 0 0 1 54 44" fill="none" stroke={C.yel} strokeWidth={2.2} opacity={0.65} />
    </>
  ),
  hotline: () => (
    <>
      {shadow(24)}
      <path d="M10 46 Q6 48 10 50 Q14 52 10 54 Q6 56 10 58" stroke={C.redD} strokeWidth={1.8} fill="none" />
      <path d="M10 54 L15 32 H49 L54 54 Z" fill={C.red} />
      <path d="M15.5 33 H48.5 L49.8 38.4 H14.2 Z" fill={C.redL} opacity={0.5} {...N} />
      <circle cx={32} cy={45} r={6} fill={C.redD} />
      <circle cx={32} cy={45} r={2.5} fill={C.wht} />
      <rect x={8} y={19} width={14} height={10} rx={4} fill={C.redD} />
      <rect x={42} y={19} width={14} height={10} rx={4} fill={C.redD} />
      <rect x={15} y={15.5} width={34} height={7} rx={3.5} fill={C.redD} />
      <path d="M18.5 18 H45.5" stroke={C.redL} strokeWidth={1.4} />
    </>
  ),
  // ── 지휘
  board: () => (
    <>
      {shadow(22, 58)}
      <path d="M18 44 L12 58 M46 44 L52 58 M32 44 V58" stroke={OL} strokeWidth={4.6} />
      <path d="M18 44 L12 58 M46 44 L52 58 M32 44 V58" stroke={C.darkL} strokeWidth={2.4} />
      <rect x={6} y={8} width={52} height={38} rx={3} fill={C.steel} />
      <rect x={9} y={11} width={46} height={32} rx={1.5} fill="#1F3B4D" />
      <path d="M13 20 Q18 15 24 19 Q27 23 22 26 Q16 29 13 20 Z" fill="#3F7468" {...N} />
      <path d="M32 16 Q40 13 46 18 Q49 23 43 27 Q39 29 35 33 Q30 31 31 25 Q28 21 32 16 Z" fill="#3F7468" {...N} />
      <path d="M15 34 Q19 31 23 34 Q25 38 20 40 Q15 40 15 34 Z" fill="#3F7468" {...N} />
      <path d="M19 37 C26 31 33 35 42 24" stroke={C.wht} strokeWidth={1.8} strokeDasharray="3 2.5" fill="none" />
      <path d="M37.5 24.6 L42 24 L41.4 28.4" stroke={C.wht} strokeWidth={1.8} fill="none" />
      <circle cx={20} cy={22} r={2.5} fill={C.red} />
      <circle cx={44.5} cy={20.5} r={2.5} fill={C.yel} />
      <circle cx={19.5} cy={37} r={2.5} fill={C.teal} />
    </>
  ),
  commandCar: () => (
    <>
      <ellipse cx={32} cy={56} rx={28} ry={2.6} fill="#000" opacity={0.26} {...N} />
      <path d="M44 21 V6" stroke={C.darkD} strokeWidth={1.6} />
      <circle cx={44} cy={5} r={1.8} fill={C.red} {...N} />
      <path d="M25 18 V22" stroke={C.darkD} strokeWidth={1.6} />
      <path d="M17.5 17.5 Q25 8.5 33 16.5 Z" fill={C.steelL} />
      <path d="M5 44 V33 A3 3 0 0 1 8 30 H13 L19 21 H45 L51 30 H56 A3 3 0 0 1 59 33 V44 Z" fill="#4B5A6E" />
      <path d="M20.6 23.6 H31 V30 H16.4 Z" fill="#2A4766" />
      <path d="M33 23.6 H43.8 L48.2 30 H33 Z" fill="#2A4766" />
      <rect x={5.8} y={35.5} width={52.4} height={3} fill={C.yel} {...N} />
      <rect x={55} y={32.5} width={3.4} height={2.6} rx={1} fill={C.yelL} {...N} />
      {wheel(16, 45, 6.5)}
      {wheel(48, 45, 6.5)}
    </>
  ),
  tablet: () => (
    <>
      {shadow(19)}
      <rect x={10} y={8} width={38} height={48} rx={6} fill={C.darkD} />
      <rect x={13.5} y={12} width={31} height={38} rx={2} fill={C.scr} />
      <path d="M15 22 C22 18 26 26 33 22 S40 16 43 20" stroke={C.tealD} strokeWidth={1.3} fill="none" />
      <path d="M15 33 C20 30 28 36 43 30" stroke={C.tealD} strokeWidth={1.3} fill="none" />
      <path d="M29 31 C25 27 25 21.5 29 21.5 C33 21.5 33 27 29 31 Z" fill={C.org} />
      <circle cx={29} cy={25} r={1.3} fill={C.scr} {...N} />
      {[
        [17, 4],
        [22, 7],
        [27, 5.5],
        [32, 9],
        [37, 6.5],
      ].map(([x, h]) => (
        <rect key={x} x={x} y={47 - h} width={3} height={h} fill={C.teal} {...N} />
      ))}
      {[
        [8.5, 6.5],
        [43.5, 6.5],
        [8.5, 51.5],
        [43.5, 51.5],
      ].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={6} height={6} rx={2} fill={C.org} />
      ))}
      <path d="M53 14 L57 50" stroke={OL} strokeWidth={4.4} />
      <path d="M53 14 L57 50" stroke={C.steelL} strokeWidth={2.2} />
      <path d="M56.8 51 L57.3 54.5" stroke={C.dark} strokeWidth={1.8} />
    </>
  ),
  manual: () => (
    <>
      {shadow(19)}
      <rect x={17} y={9} width={34} height={47} rx={2} fill={C.wht} />
      <rect x={47} y={14} width={9} height={6} rx={1.5} fill={C.yel} />
      <rect x={47} y={24} width={9} height={6} rx={1.5} fill={C.teal} />
      <rect x={47} y={34} width={9} height={6} rx={1.5} fill="#F27BA0" />
      <rect x={12} y={6} width={36} height={48} rx={3} fill="#2F5BA8" />
      <rect x={13} y={7} width={6} height={46} rx={2} fill="#22457F" {...N} />
      {[14, 30, 46].map((y) => (
        <circle key={y} cx={16} cy={y} r={1.8} fill={C.steelL} />
      ))}
      <rect x={23} y={13} width={20} height={15} rx={1.5} fill={C.wht} />
      <path d="M33 15.5 L38.4 25 H27.6 Z" fill={C.yel} strokeWidth={1.1} />
      <path d="M33 18.8 V21.8" strokeWidth={1.4} />
      <circle cx={33} cy={23.4} r={0.5} />
      <path d="M24 34 H42 M24 38.5 H38" stroke="#8FB0E8" strokeWidth={1.6} />
      <path d="M38 53 V61 L40.5 59 L43 61 V53" fill={C.red} />
    </>
  ),

  // ── 과학자 (수호자)
  epi: () => (
    <>
      {body(C.wht, C.steel)}
      <path d="M27 42.4 L32 50 L37 42.4 Z" fill={C.teal} />
      <path d="M26 43 L29.5 58 M38 43 L34.5 58" stroke={C.steelD} strokeWidth={1.2} />
      {head(25.4)}
      <path d="M20.5 27 C19 13 26 9.5 32 9.5 C39 9.5 45 13 43.5 27 C43.2 31 42.4 33.6 41.2 34.6 L40.4 21.4 C35.4 19.2 28.6 18.8 23.6 21.6 L22.8 34.6 C21.6 33.6 20.8 31 20.5 27 Z" fill={C.hair} />
      <circle cx={28} cy={25.4} r={3.4} fill="#fff" fillOpacity={0.28} strokeWidth={1.3} />
      <circle cx={36} cy={25.4} r={3.4} fill="#fff" fillOpacity={0.28} strokeWidth={1.3} />
      <path d="M31.4 25 H32.6" strokeWidth={1.2} />
      <path d="M51 55 L58 62" stroke={OL} strokeWidth={5} />
      <path d="M51 55 L58 62" stroke={C.dark} strokeWidth={2.8} />
      <circle cx={46} cy={50} r={7.5} fill="#CFEFF7" fillOpacity={0.9} strokeWidth={2.4} />
      <circle cx={44.5} cy={49} r={2.2} fill={C.org} {...N} />
      <circle cx={48.4} cy={51.6} r={1.5} fill={C.org} {...N} />
      <circle cx={46.6} cy={46.2} r={1.1} fill={C.org} {...N} />
    </>
  ),
  comm: () => (
    <>
      {body(C.teal, C.tealD)}
      <path d="M26 42.4 L32 47 L38 42.4" stroke={C.tealD} strokeWidth={1.6} fill="none" />
      {head(25.4)}
      <path d="M21.5 22 C21 13 27 10 32 10 C38 10 43 13 42.5 22 C39 18 33 17 27 18.5 C25 19 23 20.4 21.5 22 Z" fill={C.hair} />
      <path d="M19.8 25 C19.8 9.5 44.2 9.5 44.2 25" stroke={OL} strokeWidth={4.4} fill="none" />
      <path d="M19.8 25 C19.8 9.5 44.2 9.5 44.2 25" stroke={C.dark} strokeWidth={2.4} fill="none" />
      <rect x={17} y={21} width={5.4} height={9.4} rx={2.2} fill={C.dark} />
      <rect x={41.6} y={21} width={5.4} height={9.4} rx={2.2} fill={C.dark} />
      <path d="M20 29.5 C21 34.5 25 35.6 28.4 34.4" stroke={C.dark} strokeWidth={1.8} fill="none" />
      <circle cx={28.8} cy={34.2} r={1.7} fill={C.darkL} />
      <rect x={44} y={5} width={17} height={11.5} rx={4} fill={C.wht} />
      <path d="M47 16.2 L45.2 21 L51 16.2" fill={C.wht} strokeWidth={1.2} />
      {[48.6, 52.5, 56.4].map((x) => (
        <circle key={x} cx={x} cy={10.8} r={1.15} fill={C.tealD} {...N} />
      ))}
    </>
  ),
  rescue: () => (
    <>
      {body(C.org, C.orgD)}
      <rect x={22} y={43.6} width={3.6} height={18} fill={C.steelL} {...N} />
      <rect x={38.4} y={43.6} width={3.6} height={18} fill={C.steelL} {...N} />
      <path d="M11.4 52 H52.6 V55 H11.4 Z" fill={C.steelL} {...N} />
      <path d="M9 62 C10 49 18 42 32 42 C46 42 54 49 55 62 Z" fill="none" />
      {head(28)}
      <path d="M19.5 23 C19.5 12 25 8.5 32 8.5 C39 8.5 44.5 12 44.5 23 Z" fill={C.red} />
      <path d="M32 9 V21" stroke={C.redL} strokeWidth={1.6} />
      <rect x={17} y={21.5} width={30} height={4} rx={2} fill={C.redD} />
      <rect x={28.4} y={11} width={7.2} height={6} rx={2} fill={C.yelL} />
      <path d="M26 12.5 L22.5 10.5 M38 12.5 L41.5 10.5" stroke={C.yelL} strokeWidth={1.4} />
    </>
  ),
  neg: () => (
    <>
      {body('#2E3B57', '#1D263A')}
      <path d="M27 42.4 L32 52 L37 42.4 Z" fill={C.wht} />
      <path d="M30.8 44.4 H33.2 L34.6 51.2 L32 54.4 L29.4 51.2 Z" fill="#9C2F45" strokeWidth={1} />
      <path d="M27 42.6 L30 56 M37 42.6 L34 56" stroke="#4A5A7E" strokeWidth={1.3} />
      {head(25.4)}
      <path d="M21.5 21.5 C21 12 27 9.5 33 9.5 C39 9.5 43 13 42.5 21.5 C40 17.6 36.4 16 33.4 15.6 L31 17.8 C28 17.2 24 18.8 21.5 21.5 Z" fill="#6B6F78" />
      <g transform="rotate(-12 50 52)">
        <rect x={43.5} y={44} width={13} height={16} rx={1.5} fill="#D7B46A" />
        <path d="M45.5 46.5 H54.5" stroke={C.wht} strokeWidth={1.4} />
      </g>
    </>
  ),
  earth: () => (
    <>
      {body('#4E8B5A', '#35633F')}
      <rect x={17} y={50} width={8} height={6} rx={1} fill="#3F7449" />
      <rect x={39} y={50} width={8} height={6} rx={1} fill="#3F7449" />
      {head(26)}
      <path d="M21.6 22 C21.6 26 22 29 23 31 L23.6 21.6 Z M42.4 22 C42.4 26 42 29 41 31 L40.4 21.6 Z" fill={C.hair} />
      <ellipse cx={32} cy={18} rx={17.5} ry={4.3} fill="#C2A26B" />
      <path d="M23 18 C23 9.5 27 6.5 32 6.5 C37 6.5 41 9.5 41 18 Z" fill="#D4B47C" />
      <rect x={23.4} y={14} width={17.2} height={3} fill="#7A5E33" {...N} />
      <circle cx={13} cy={51} r={7.4} fill={C.blu} />
      <path d="M8.6 48.4 Q11.5 45.2 14.5 47.6 Q16.4 50.4 13 52 Q9.8 52.6 8.6 48.4 Z M15.4 54.4 Q18.2 53.4 19.2 55.6 Q17 57.6 15.4 54.4 Z" fill={C.grn} {...N} />
      <ellipse cx={13} cy={51} rx={3.4} ry={7.4} fill="none" strokeWidth={0.8} opacity={0.5} />
    </>
  ),
  sys: () => (
    <>
      {body('#4A5C7A', '#33415A')}
      <path d="M11.6 50.5 H52.4 V53.5 H11.6 Z" fill={C.yel} {...N} />
      <path d="M9 62 C10 49 18 42 32 42 C46 42 54 49 55 62 Z" fill="none" />
      {head(27)}
      <path d="M21 22 L21.6 13.6 L25 15.4 L27 9.6 L30 12.4 L33 8.4 L35.4 12.2 L38.4 9.4 L40.4 14.2 L43 13.2 L43 22 C38 17.6 26 17.6 21 22 Z" fill={C.hair} />
      <rect x={20.6} y={17} width={22.8} height={3.2} fill={C.darkD} />
      <circle cx={27} cy={18.6} r={3.7} fill="#F0A33A" />
      <circle cx={37} cy={18.6} r={3.7} fill="#F0A33A" />
      <circle cx={26} cy={17.6} r={1} fill="#fff" {...N} />
      <circle cx={36} cy={17.6} r={1} fill="#fff" {...N} />
      <path d="M44.5 61 L54.5 45.5" stroke={OL} strokeWidth={6.4} />
      <path d="M44.5 61 L54.5 45.5" stroke={C.steel} strokeWidth={4.2} />
      <circle cx={56} cy={42.6} r={5} fill={C.steel} />
      <rect x={55} y={36.4} width={4} height={5.6} fill={C.darkD} transform="rotate(32 57 39)" {...N} />
    </>
  ),
  orbit: () => (
    <>
      {body(C.wht, C.steel)}
      <ellipse cx={32} cy={43.4} rx={12.5} ry={3.2} fill={C.steelL} />
      <circle cx={42} cy={52} r={3.6} fill={C.blu} />
      <path d="M40.2 52 H43.8" stroke={C.wht} strokeWidth={1} />
      {head(25.4)}
      <path d="M22 21.6 C22 13.5 27 10.6 32 10.6 C37 10.6 42 13.5 42 21.6 C38.5 18.4 26 18.4 22 21.6 Z" fill={C.hair} />
      <circle cx={32} cy={25} r={16.5} fill="#AADCFF" fillOpacity={0.2} stroke={C.steelL} strokeWidth={2} />
      <path d="M20.5 18 A13 13 0 0 1 30 11.4" stroke="#fff" strokeWidth={2} fill="none" opacity={0.8} />
      <ellipse cx={32} cy={25} rx={25} ry={7} fill="none" stroke={C.yel} strokeWidth={1.7} transform="rotate(-18 32 25)" />
      <circle cx={54} cy={16.6} r={2.6} fill={C.yel} />
    </>
  ),
  align: () => (
    <>
      <path d="M8 14 L17 7 L14 22 L8 14 M17 7 L25 11" stroke={C.vio} strokeWidth={1.3} fill="none" />
      {[
        [8, 14],
        [17, 7],
        [14, 22],
        [25, 11],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={2.3} fill={C.vioL} />
      ))}
      {body('#6A4FB8', '#4A3590')}
      <path d="M27 42.4 L32 47.4 L37 42.4" stroke="#4A3590" strokeWidth={1.6} fill="none" />
      <path d="M20 26 C19 13 25 9.5 32 9.5 C39 9.5 45 13 44 26 L46 44 C42 46.4 40 40.6 41 30 C40 22.4 37 19.4 32 19.4 C27 19.4 24 22.4 23 30 C24 40.6 22 46.4 18 44 Z" fill="#2B2240" />
      {head(25.6)}
      <path d="M22.6 24 C23 18 27 15.4 32 15.4 C37 15.4 41 18 41.4 24 C38 20.6 26 20.6 22.6 24 Z" fill="#2B2240" />
      <rect x={24} y={23} width={7.2} height={5.2} rx={1.5} fill={C.vioL} fillOpacity={0.5} strokeWidth={1.2} />
      <rect x={32.8} y={23} width={7.2} height={5.2} rx={1.5} fill={C.vioL} fillOpacity={0.5} strokeWidth={1.2} />
      <path d="M31.2 25 H32.8" strokeWidth={1.2} />
    </>
  ),

  // ── 지도자 (가상의 직함)
  president: () => (
    <>
      {medal(C.gold)}
      <path d="M17.5 41 C14 33 15.4 24.6 21 19" stroke={C.gold} strokeWidth={1.8} fill="none" />
      <path d="M46.5 41 C50 33 48.6 24.6 43 19" stroke={C.gold} strokeWidth={1.8} fill="none" />
      {[0.25, 0.5, 0.75].map((t) => {
        const y = 41 - t * 22;
        const xl = 17.5 - Math.sin(t * Math.PI) * 2.6;
        return (
          <g key={t}>
            <ellipse cx={xl - 1.6} cy={y} rx={2.6} ry={1.3} fill={C.gold} transform={`rotate(-40 ${xl - 1.6} ${y})`} {...N} />
            <ellipse cx={64 - xl + 1.6} cy={y} rx={2.6} ry={1.3} fill={C.gold} transform={`rotate(40 ${64 - xl + 1.6} ${y})`} {...N} />
          </g>
        );
      })}
      <rect x={22} y={28} width={20} height={4} rx={1} fill={C.ivory} />
      <path d="M24.5 32 H39.5 L37.6 45 H26.4 Z" fill={C.ivory} />
      <path d="M28 36 H36" stroke={C.goldD} strokeWidth={1.2} />
      {star(25, 21.5, 3.2, C.gold)}
      {star(32, 18, 3.8, C.gold)}
      {star(39, 21.5, 3.2, C.gold)}
    </>
  ),
  premier: () => (
    <>
      {medal('#AEB8C4', 'square')}
      <path d="M27 30 V26.5 A2 2 0 0 1 29 24.5 H35 A2 2 0 0 1 37 26.5 V30" fill="none" stroke={C.ivory} strokeWidth={2.2} />
      <rect x={19} y={30} width={26} height={17} rx={3} fill={C.ivory} />
      <path d="M19 37 H45" stroke={C.goldD} strokeWidth={1.2} />
      <rect x={30} y={35} width={4} height={4} rx={1} fill={C.gold} />
      <path d="M20 24 L27 17.5 L32 21 L41.5 12.5" stroke={C.grnL} strokeWidth={2.4} fill="none" />
      <path d="M36.6 12.6 L41.8 12.2 L41.6 17.2" stroke={C.grnL} strokeWidth={2.4} fill="none" />
    </>
  ),
  spokesperson: () => (
    <>
      {medal(C.tealD, 'bubble')}
      {[-26, 0, 26].map((a) => (
        <g key={a} transform={`rotate(${a} 32 47)`}>
          <path d="M32 47 V30" stroke={C.steelD} strokeWidth={2.6} />
          <rect x={28.4} y={17} width={7.2} height={13} rx={3.6} fill={a === 0 ? C.ivory : C.steel} />
          <path d="M29.6 21 H34.4 M29.6 24 H34.4" stroke={C.steelD} strokeWidth={0.9} />
        </g>
      ))}
      <rect x={24} y={44} width={16} height={4.6} rx={1.5} fill={C.ivory} />
    </>
  ),
  speaker: () => (
    <>
      {medal('#9C6B3E', 'oct')}
      <ellipse cx={30} cy={44.5} rx={12} ry={3.6} fill={C.ivory} />
      <rect x={18} y={41} width={24} height={4} fill={C.ivory} {...N} />
      <ellipse cx={30} cy={41} rx={12} ry={3.6} fill="#E7D6B0" />
      <path d="M33 33 L45 21" stroke={OL} strokeWidth={5.2} />
      <path d="M33 33 L45 21" stroke="#C99B62" strokeWidth={3} />
      <g transform="rotate(45 27 27)">
        <rect x={18} y={22} width={18} height={10} rx={2.5} fill={C.ivory} />
        <rect x={20.5} y={22} width={2.4} height={10} fill="#C99B62" {...N} />
        <rect x={31.1} y={22} width={2.4} height={10} fill="#C99B62" {...N} />
      </g>
    </>
  ),
  secretaryGeneral: () => (
    <>
      {medal(C.bluD, 'hex')}
      {[0, 60, 120, 180, 240, 300].map((a) => {
        const [x, y] = pt(a - 90, 13.5);
        return <rect key={a} x={x - 3.2} y={y - 2.4} width={6.4} height={4.8} rx={1.6} fill={C.steel} transform={`rotate(${a} ${x} ${y})`} />;
      })}
      <circle cx={32} cy={31} r={9.4} fill={C.ivory} />
      <circle cx={32} cy={31} r={3.4} fill={C.bluL} />
    </>
  ),
  chair: () => (
    <>
      {medal('#5E7C4A', 'shield')}
      {arrowIn(-135)}
      {arrowIn(-45)}
      {arrowIn(45)}
      {arrowIn(135)}
      <circle cx={32} cy={31} r={5.6} fill={C.teal} />
      <circle cx={32} cy={31} r={2} fill={C.ivory} {...N} />
    </>
  ),
  aiOversight: () => (
    <>
      {medal(C.vioD, 'diamond')}
      {[20, 25, 30].map((x) => (
        <path key={x} d={`M${x + 1} 15 V18 M${x + 1} 34 V37`} stroke={C.ivory} strokeWidth={1.5} />
      ))}
      {[20, 25, 30].map((y) => (
        <path key={y} d={`M15 ${y + 1} H18 M34 ${y + 1} H37`} stroke={C.ivory} strokeWidth={1.5} />
      ))}
      <rect x={18} y={18} width={16} height={16} rx={3} fill="#2E2752" stroke={C.ivory} strokeWidth={1.7} />
      <rect x={22.5} y={22.5} width={7} height={7} rx={1.4} fill={C.vioL} {...N} />
      <path d="M42.5 42.5 L47 47" stroke={OL} strokeWidth={5} />
      <path d="M42.5 42.5 L47 47" stroke={C.ivory} strokeWidth={3} />
      <circle cx={38} cy={38} r={6.8} fill={C.navy} fillOpacity={0.8} stroke={C.ivory} strokeWidth={2.1} />
      <path d="M34.8 38.2 L37.3 40.7 L41.4 35.6" stroke={C.grnL} strokeWidth={1.9} fill="none" />
    </>
  ),
  disasterChief: () => (
    <>
      {medal(C.orgD, 'cog')}
      <path d="M24.4 13 L22 10.4 M39.6 13 L42 10.4 M32 10 V7.4" stroke={C.yelL} strokeWidth={1.6} />
      <rect x={28} y={13} width={8} height={8} rx={3} fill={C.red} />
      <rect x={29.6} y={14.4} width={2.2} height={4.6} rx={1} fill={C.redL} {...N} />
      <path d="M18 40 C18 27 24.6 21 32 21 C39.4 21 46 27 46 40 Z" fill={C.yel} />
      <path d="M32 21.4 V39" stroke={C.yelD} strokeWidth={1.6} />
      <rect x={13.5} y={39} width={37} height={5} rx={2.5} fill={C.yelD} />
      <path d="M22 36 A12 12 0 0 1 25 27" stroke={C.yelL} strokeWidth={2} fill="none" />
    </>
  ),
};

const cache = new Map<string, ReactElement>();

/** 고유 그림이 있는 id 인가 (장비 · 과학자 · 지도자) */
export function hasArt(id: string | undefined | null): boolean {
  return !!id && id in ART;
}

/** 아이템 그림. 고유 그림이 없으면 null */
export function ItemArt({ id, size = 48, className }: { id: string; size?: number; className?: string }) {
  const f = ART[id];
  if (!f) return null;
  let g = cache.get(id);
  if (!g) {
    g = (
      <g stroke={OL} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round">
        {f()}
      </g>
    );
    cache.set(id, g);
  }
  return (
    <svg className={`item-art${className ? ` ${className}` : ''}`} viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">
      {g}
    </svg>
  );
}

/**
 * 그림 자리: 고유 그림이 있으면 그것을, 없으면 선 아이콘을 그린다.
 * 아주 작은 자리(22px 미만, 목록의 한 줄 등)에서는 선 아이콘이 더 잘 읽힌다
 */
export function Art({ id, icon, size }: { id?: string | null; icon: string; size: number }) {
  if (id && size >= 22 && id in ART) return <ItemArt id={id} size={size} />;
  return <Glyph name={icon} size={size} />;
}
