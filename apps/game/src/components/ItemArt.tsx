import type { ReactElement } from 'react';
import { Glyph } from './Glyphs';
import { itemRole, RoleStamp } from './ItemRole';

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

// Facility silhouettes share the same shapes in crates, equipment and combat cards.
function rover(bodyColor: string, trim: string): ReactElement {
  return <g>
    {shadow(25,58)}
    <path d="M4 37l10-9 19-3 10-7 9 2 7 11 2 12-10 6-34 3-12-6Z" fill={bodyColor}/>
    <path d="m30 30 13-10 8 2 5 10-16 2Z" fill={C.scr}/>
    <path d="m34 29 10-7 2 1-4 8Z" fill={C.glass} {...N}/>
    <path d="m4 38 16 5 39-7 .6 7-39 8-15-5Z" fill={trim}/>
    <path d="m50 36 8-2 .6 4-8 2Z" fill={C.yelL} {...N}/>
    {wheel(17,48,7.4)}{wheel(48,45,7.2)}
  </g>;
}

function watchStand(): ReactElement {
  return <g>
    {shadow(20,59)}
    <path d="m12 48 15-7 21 3 7 8-14 6-29-4Z" fill={C.steel}/>
    <path d="m12 49 28 5 15-6v6l-14 6-29-5Z" fill={C.darkL}/>
    <path d="m25 46 1-15 9-3 6 19-8 4Z" fill={C.dark}/>
    <path d="m29 34 4-2 3 14-7 2Z" fill={C.tealL} {...N}/>
  </g>;
}

function roadBase(): ReactElement {
  return <g>
    {shadow(26,59)}
    <path d="m3 46 18-11 40 7-18 15-40-6Z" fill={C.steelD}/>
    <path d="m3 47 39 7 19-12v6L43 61 3 54Z" fill={C.darkL}/>
    <path d="m26 47 8-4m1 6 8-4" stroke={C.steelL} strokeWidth="2.2"/>
  </g>;
}

const ART: Record<string, () => ReactElement> = {
  // 감시소: 접시, 두 안테나, 큰 렌즈, 공중에 뜬 네 회전날개.
  diagKit: () => <>
    {watchStand()}
    <path d="M5 11c-2 18 9 30 25 30 11 0 21-7 24-16Z" fill={C.steelL}/>
    <path d="M13 24c9 9 24 14 36 5-6 13-28 17-36-5Z" fill={C.steelD} {...N}/>
    <ellipse cx="29" cy="17" rx="26" ry="8" transform="rotate(16 29 17)" fill={C.tealD}/>
    <path d="M10 11q23 14 38 10" stroke={C.tealL} strokeWidth="2.5" fill="none"/>
    <path d="m28 27 9-21" stroke={OL} strokeWidth="5.7"/><path d="m28 26 9-20" stroke={C.wht} strokeWidth="3.2"/>
    <circle cx="37" cy="6" r="3.6" fill={C.yel}/>
  </>,
  sewageKit: () => <>
    {watchStand()}
    <path d="M14 44 17 13l8-5 6 5-8 30Zm17 1 6-37 10-5 6 6-10 33Z" fill={C.steelL}/>
    <path d="m14 19 12 3-4 15-12-3Zm20-6 15 3-5 18-14-3Z" fill={C.teal}/>
    <path d="m19 25 5 1m14-6 7 2" stroke={C.scr} strokeWidth="3"/>
    <path d="M16 45l15-7 13 3-12 8Z" fill={C.darkL}/>
  </>,
  thermalCam: () => <>
    {watchStand()}
    <path d="M5 16 19 6l24 2 13 10-2 15-14 11-29-6Z" fill={C.steelD}/>
    <path d="M6 16 20 6l23 2-13 13Z" fill={C.steelL}/>
    <path d="m8 20 21 5-.6 7-18-4Z" fill={C.dark}/>
    <ellipse cx="44" cy="25" rx="13" ry="16" transform="rotate(24 44 25)" fill={C.darkD}/>
    <ellipse cx="44" cy="25" rx="9" ry="11.5" transform="rotate(24 44 25)" fill={C.org}/>
    <ellipse cx="44" cy="25" rx="4" ry="6.4" transform="rotate(24 44 25)" fill={C.yelL}/>
    <circle cx="46.5" cy="20" r="2.7" fill={C.wht} {...N}/>
  </>,
  drone: () => <>
    {shadow(19,58)}
    <path d="m12 49 18-10 23 7-18 12Z" fill={C.darkL}/>
    <path d="m22 47 9-5 10 3-8 5Z" fill={C.bluL}/>
    <path d="M10 12 51 33M48 9 13 37" fill="none" stroke={OL} strokeWidth="8"/>
    <path d="M10 12 51 33M48 9 13 37" fill="none" stroke={C.steelL} strokeWidth="4"/>
    {[[10,12],[48,9],[12,36],[51,32]].map(([x,y])=><ellipse key={x} cx={x} cy={y} rx="9" ry="4.6" transform={`rotate(-12 ${x} ${y})`} fill={C.bluL}/>)}
    <path d="m18 22 10-10 12 2 6 8-8 10-12 1-8-6Z" fill={C.wht}/>
    <path d="m24 21 7-5 7 2-5 6Z" fill={C.blu}/>
    <circle cx="32" cy="30" r="4.3" fill={C.teal}/>
  </>,
  suit: () => <>
    {roadBase()}
    <path d="m9 47 .5-29 7-5 9 4-2 30-7 4Z" fill={C.org}/>
    <path d="m9 18 7-5 9 4-8 5Z" fill={C.orgL}/>
    <path d="m19 28 32-21 5 7-35 23Z" fill={C.ivory}/>
    <path d="m29 23 3 4m6-11 3 4m6-11 3 4" stroke={C.orgD} strokeWidth="5"/>
    <circle cx="18" cy="33" r="5.1" fill={C.yel}/>
  </>,
  gate: () => <>
    {roadBase()}
    <path d="m5 44 1-23 7-4 5 4-1 25-6 3Zm39-5 2-26 7-4 5 5-2 26-7 3Z" fill={C.steelD}/>
    <path d="m16 23 34-9 2 7-35 11Z" fill={C.yelL}/>
    <path d="m14 38 33-9 2 7-34 12Z" fill={C.yel}/>
    <path d="m25 22 4 5m7-8 4 4m-16 14 4 5m7-8 4 4" stroke={OL} strokeWidth="3.1"/>
    <path d="m4 22 7-4 7 3-6 5Z" fill={C.wht}/>
  </>,
  netSwitch: () => <>
    {roadBase()}
    <path d="M7 48V18L22 6l28 2 8 9v27l-8 5V23l-5-6-19-1-9 7v27Z" fill={C.tealD}/>
    <path d="m7 18 15-12 28 2 7 7-9 4-23-6-12 9Z" fill={C.steelL}/>
    <path d="M12 26v14m41-16v11" stroke={C.tealL} strokeWidth="3.4"/>
    <path d="m22 24 11-5 11 5-1 12-9 7-10-6Z" fill={C.scr}/>
    <path d="m27 30 5 4 8-9" stroke={C.tealL} strokeWidth="3.6" fill="none"/>
  </>,
  airFilter: () => <>
    {roadBase()}
    <path d="m7 47 3-20 8-5 6 7 1 17-8 5Zm34-3 2-25 7-6 7 8-1 22-8 5Z" fill={C.darkL}/>
    <path d="m8 28 4-13 7-4 5 15-7 6Zm34-8 4-13 7-4 5 15-8 7Z" fill={C.vioL}/>
    <path d="M22 29q9-7 20-4m-20 12q10-7 21-4" fill="none" stroke={C.vioL} strokeWidth="4.1"/>
    <path d="m11 41 9 2m24-7 8 2" stroke={C.vio} strokeWidth="3.6"/>
  </>,
  // 대응팀의 지붕 장비는 등급색·바닥 무늬와 무관하게 외곽선부터 다르다.
  firstAid: () => <>
    {rover(C.org, C.orgL)}
    <path d="m6 32 7-15 14-3 7 7-4 13-16 4Z" fill={C.org}/>
    <path d="m13 17 14-4 7 7-13 4Z" fill={C.yelL}/>
    <path d="m12 23 11 1-5 8-8 1Z" fill={C.scr}/>
    <path d="m12 16 5-9 6-1-1 10Z" fill={C.yel}/>
  </>,
  vaccine: () => <>
    {shadow(26,58)}
    <path d="m4 40 12-10 33-4 12 8-4 14-14 7-30 3-9-7Z" fill={C.darkD}/>
    <path d="m9 43 11-6 34-4 3 4-6 9-34 7-7-3Z" fill={C.steelD}/>
    {[16,29,42].map((x,i)=><circle key={x} cx={x} cy={46-i*2} r="4.2" fill={C.dark}/>)}
    <path d="m2 31 12-11 26-4 17 7 5 10-10 6-38 6-12-7Z" fill={C.orgD}/>
    <path d="m3 31 13-11 23-3 16 7-35 10Z" fill={C.org}/>
    <path d="m16 23 5-12 15-4 12 5-2 10-16 6Z" fill={C.steelL}/>
    <path d="m30 17 23-8 6 4-1 6-25 7Z" fill={C.darkL}/>
    <path d="m53 10 6 3-1 6-6 2Z" fill={C.yelL}/>
  </>,
  sequencer: () => <>
    {rover(C.tealD,C.tealL)}
    <path d="m7 33 3-10 22-4 3 11-10 7Z" fill={C.darkL}/>
    <path d="m13 28-4-16m16 12 4-15" stroke={OL} strokeWidth="6"/>
    <path d="m13 27-4-15m16 12 4-15" stroke={C.steelL} strokeWidth="3.2"/>
    <circle cx="9" cy="12" r="5.8" fill={C.teal}/>
    <circle cx="29" cy="8" r="6" fill={C.tealL}/>
    <path d="m13 11 5-4 2 6 5-4" fill="none" stroke={C.tealL} strokeWidth="2.8"/>
  </>,
  ambulance: () => <>
    {rover(C.vioD,C.vioL)}
    <path d="m6 28 7-14 13-5 8 9-6 13-12 5Z" fill={C.vio}/>
    <ellipse cx="24" cy="21" rx="10.7" ry="14" transform="rotate(35 24 21)" fill={C.steelL}/>
    <ellipse cx="24" cy="21" rx="7" ry="10" transform="rotate(35 24 21)" fill={C.dark}/>
    <ellipse cx="24" cy="21" rx="3.5" ry="5.5" transform="rotate(35 24 21)" fill={C.vioL}/>
    <path d="M37 12q4 3 3 9m2-14q7 5 5 15" fill="none" stroke={C.vioL} strokeWidth="3"/>
  </>,
  // 지원 물품은 아이콘 한 칸에서 가장 잘 보이는 면을 정면으로 돌린다.
  generator: () => <>
    {shadow(25)}
    <path d="M7 50V18l5-6h36l7 7v28l-6 6H12Z" fill={C.org}/>
    <path d="m9 18 6-5h32l6 6Z" fill={C.orgL} {...N}/>
    <path d="M8 51V17l5-5h34l7 6v34M37 11V6h10v7" fill="none" stroke={C.steelD} strokeWidth="4"/>
    <rect x="14" y="22" width="24" height="22" rx="4" fill={C.darkD}/>
    <path d="m27 23-9 12h8l-2 8 12-15h-8l3-5Z" fill={C.yelL} {...N}/>
    <circle cx="46" cy="30" r="5" fill={C.steelL}/>
    {wheel(15,52,5)}{wheel(48,52,5)}
  </>,
  rations: () => <>
    {shadow(25)}
    <path d="m3 30 21-8 22 5v22l-18 7-25-5Z" fill={C.olv}/>
    <path d="m3 30 21-8 22 5-19 8Z" fill={C.olvL}/>
    <path d="m9 36 14 3v8L9 44Z" fill={C.cnv} {...N}/>
    <path d="M8 25V13h23v12c0 6-23 6-23 0Z" fill={C.red}/>
    <ellipse cx="19.5" cy="13" rx="11.5" ry="4" fill={C.steelL}/>
    <path d="M33 49V25h25v24c0 9-25 9-25 0Z" fill={C.blu}/>
    <path d="M34 36q11 4 23 0v7q-11 4-23 0Z" fill={C.glass} {...N}/>
    <ellipse cx="45.5" cy="25" rx="12.5" ry="4.5" fill={C.steelL}/>
    <ellipse cx="44" cy="24.6" rx="3.6" ry="1.4" stroke={C.darkL} fill="none"/>
  </>,
  purifier: () => <>
    {shadow(17)}
    <path d="M20 14h17l5 8v28a7 7 0 0 1-7 7H20a7 7 0 0 1-7-7V24Z" fill={C.blu}/>
    <rect x="20" y="4" width="17" height="11" rx="3" fill={C.steelL}/>
    <rect x="17" y="23" width="21" height="23" rx="3" fill={C.glass}/>
    <path d="M22 25v17m5-17v17m5-17v17" fill="none" stroke={C.bluD} strokeWidth="2.3"/>
    <path d="M18 47h20" stroke={C.steelL} strokeWidth="2"/>
    <path d="M50 11c2 6 10 13 10 19a9 9 0 1 1-18 0c0-6 6-13 8-19Z" fill={C.tealL}/>
    <path d="M46 31q0 4 4 5" stroke={C.wht} strokeWidth="2.5" fill="none"/>
  </>,
  tent: () => <>
    {shadow(27)}
    <path d="M28 20V4l18 3-10 7-8-1Z" fill={C.teal}/>
    <path d="m2 52 23-34 9-4 27 35-26 8Z" fill={C.cnvD}/>
    <path d="m2 52 23-34 13 36-15 3Z" fill={C.cnv}/>
    <path d="m13 53 11-22 7 24Z" fill={C.dark}/>
    <path d="m35 22 15 22" stroke={C.ivory} strokeWidth="3.5" fill="none"/>
  </>,
  walkie: () => <>
    {shadow(19)}
    <path d="m15 22 1-11 7-1 2 12m8-2V4l6-1 1 18Z" fill={C.steelD}/>
    <rect x="11" y="18" width="35" height="39" rx="6" fill={C.darkL}/>
    <rect x="15" y="23" width="27" height="13" rx="2.5" fill={C.grnL}/>
    <path d="M18 42h18m-18 6h18" stroke={C.steelL} strokeWidth="3.3"/>
    <rect x="8" y="32" width="5" height="13" rx="1.5" fill={C.org}/>
    <path d="M45 7q7 4 3 12m3-16q9 6 4 18" stroke={C.teal} strokeWidth="3" fill="none"/>
  </>,
  satPhone: () => <>
    {shadow(18)}
    <path d="m40 18 3-14 5 1-2 15Z" fill={C.steelL}/>
    <path d="M19 15h29l3 6v29l-6 7H20l-5-5V21Z" fill={C.steelD}/>
    <path d="M19 19h27v16H19Z" fill={C.scr}/>
    <path d="M23 30h3v-4m4 4h3v-7m4 7h3V20" stroke={C.tealL} strokeWidth="2.2" fill="none"/>
    {[25,35].map(x=><g key={x} fill={C.ivory}><rect x={x-2} y="40" width="6" height="4" rx="1"/><rect x={x-2} y="48" width="6" height="4" rx="1"/></g>)}
    <g transform="rotate(-30 12 9)"><path d="M2 6h20v6H2Z" fill={C.bluL}/><rect x="9" y="3" width="6" height="12" rx="1.5" fill={C.yel}/></g>
  </>,
  megaphone: () => <>
    {shadow(24)}
    <path d="m16 34 11 2-3 18-8-1Z" fill={C.steelD}/>
    <path d="M5 28h10v15H5Z" fill={C.darkL}/>
    <path d="m13 27 31-17 3 40-34-9Z" fill={C.org}/>
    <path d="m14 35 30 3 3 12-34-9Z" fill={C.orgD} {...N}/>
    <ellipse cx="45" cy="30" rx="6.5" ry="21" transform="rotate(-4 45 30)" fill={C.wht}/>
    <ellipse cx="46" cy="30" rx="3" ry="15.5" fill={C.scr} {...N}/>
    <path d="M55 22q6 6 2 14" fill="none" stroke={C.yelL} strokeWidth="3.8"/>
  </>,
  hotline: () => <>
    {shadow(24)}
    <path d="m6 48 6-16 11-7h20l9 7 5 17-6 5H10Z" fill={C.red}/>
    <path d="m14 34 10-7h18l8 8Z" fill={C.redL} {...N}/>
    <circle cx="32" cy="40" r="8" fill={C.ivory}/><circle cx="32" cy="40" r="3.1" fill={C.dark}/>
    <path d="M5 17 11 9l10-3h22l10 3 6 7-2 10-11-1-3-9-21-1-4 11-12 1Z" fill={C.redD}/>
    <path d="M12 13q18-9 39-1" stroke={C.redL} strokeWidth="3.6" fill="none"/>
  </>,
  board: () => <>
    {shadow(23)}
    <path d="m14 54 7-13m28 14-7-13" fill="none" stroke={C.steelD} strokeWidth="4"/>
    <path d="m5 12 52-4 1 36-53 4Z" fill={C.steelL}/>
    <path d="m9 15 44-4 .8 28-45 4Z" fill={C.scr}/>
    <path d="m16 34 11-13 11 7 9-11" stroke={C.tealL} strokeWidth="3.3" fill="none"/>
    <circle cx="17" cy="34" r="4" fill={C.yel}/><circle cx="28" cy="21" r="4.2" fill={C.redL}/><circle cx="46" cy="17" r="3.8" fill={C.org}/>
  </>,
  commandCar: () => <>
    {shadow(26)}
    <path d="m3 35 8-6 8-12 23-1 9 12 9 4v12l-7 4-43 3-7-5Z" fill={C.bluD}/>
    <path d="m14 29 7-9h10v9Zm20-10h7l7 9-14 .7Z" fill={C.glass}/>
    <path d="m4 35 55-2 .5 6-55 3Z" fill={C.yel}/>
    <path d="m24 16 3-7 3 1-.5 6Z" fill={C.steelD}/>
    <path d="M18 4q1 12 12 10 7-1 10-7Z" fill={C.steelL}/>
    <path d="m28 9 5-7" stroke={C.steelD} strokeWidth="2.3"/>
    <circle cx="33" cy="2.7" r="1.9" fill={C.yel}/>
    {wheel(16,48,6.8)}{wheel(49,45,6.8)}
  </>,
  tablet: () => <>
    {shadow(22)}
    <path d="m8 9 34-4 5 5v41l-5 5-35 2-2-5V15Z" fill={C.steelD}/>
    <path d="m12 15 27-3 1 33-29 3Z" fill={C.scr}/>
    <path d="M16 39l7-10 7 3 6-9" stroke={C.tealL} strokeWidth="3.6" fill="none"/>
    <circle cx="23" cy="29" r="3.5" fill={C.orgL}/>
    <path d="m49 15 4-2 7 34-1 7-4-4Z" fill={C.steelL}/>
  </>,
  manual: () => <>
    {shadow(21)}
    <path d="M13 9 46 5l7 4-1 43-37 7-5-5Z" fill={C.ivory}/>
    <path d="m10 10 35-5 1 45-36 7Z" fill={C.bluD}/>
    <path d="m13 11 6-1v43l-6 1Z" fill={C.blu} {...N}/>
    <path d="m23 17 17-2v19l-17 2Z" fill={C.ivory}/>
    <path d="m31 18 6 11-12 1Z" fill={C.yel}/>
    <path d="m23 43 14-2" stroke={C.bluL} strokeWidth="2.6"/>
    <path d="m47 15 10-1v7l-10 2Z" fill={C.yel}/><path d="m47 28 10-1v7l-10 2Z" fill={C.teal}/>
    <path d="m32 52 8-1v10l-5-3-3 3Z" fill={C.red}/>
  </>,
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
      <g transform="translate(-36 -3)">
        <path d="M51 55 L58 62" stroke={OL} strokeWidth={5} />
        <path d="M51 55 L58 62" stroke={C.dark} strokeWidth={2.8} />
        <circle cx={46} cy={50} r={7.5} fill="#CFEFF7" fillOpacity={0.9} strokeWidth={2.4} />
        <circle cx={44.5} cy={49} r={2.2} fill={C.org} {...N} />
        <circle cx={48.4} cy={51.6} r={1.5} fill={C.org} {...N} />
        <circle cx={46.6} cy={46.2} r={1.1} fill={C.org} {...N} />
      </g>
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
      <g transform="translate(-37 -1) rotate(-12 50 52)">
        <rect x={43.5} y={44} width={13} height={16} rx={1.5} fill="#D7B46A" />
        <rect x="47" y="42" width="6" height="4" rx="1.1" fill={C.steelL}/>
        <path d="M46 49h8m-8 3h6m-6 3h5" stroke={C.ivory} strokeWidth={1.4} />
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
      <g transform="translate(65 0) scale(-1 1)">
        <path d="M44.5 61 L54.5 45.5" stroke={OL} strokeWidth={6.4} />
        <path d="M44.5 61 L54.5 45.5" stroke={C.steel} strokeWidth={4.2} />
        <circle cx={56} cy={42.6} r={5} fill={C.steel} />
        <rect x={55} y={36.4} width={4} height={5.6} fill={C.darkD} transform="rotate(32 57 39)" {...N} />
      </g>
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

// Small battle buttons and ten-pulls need a little daylight between parts.
const tinyWheels = <g fill={C.darkD}><circle cx="8" cy="24" r="3.6"/><circle cx="25" cy="23" r="3.6"/><path d="M7 24h2m15-1h2" stroke={C.steelL} strokeWidth="1.6"/></g>;
function tinyRover(body: string, trim: string) {
  return <g><path d="m2 17 8-3 6 1 4-5 5 1 5 5v6l-20 4-8-3Z" fill={body}/>
    <path d="m17 16 4-4h3l3 4-8 1Z" fill={C.glass}/>
    <path d="m3 20 8 2 18-3" fill="none" stroke={trim} strokeWidth="1.9"/>{tinyWheels}</g>;
}
const tinyStand = <g><path d="m7 25 7-3 9 1 4 3-8 4-12-2Z" fill={C.steelL}/><path d="m13 23 1-8h4l2 9-4 2Z" fill={C.steelD}/></g>;
const tinyRoad = <path d="m1 24 9-5 21 3-10 8-20-3Z" fill={C.steelD}/>;

const COMPACT_ART: Record<string, () => ReactElement> = {
  generator: () => <>
    <path d="M20 8V4h6v4" fill="none" stroke={C.steelD} strokeWidth="2"/>
    <rect x="2" y="8" width="28" height="17" rx="3.4" fill={C.org}/>
    <rect x="5" y="10" width="16" height="12.5" rx="2" fill={C.darkD}/>
    <path d="m14 10-6 7h5l-2 5 8-9h-5l2-3Z" fill={C.yelL} {...N}/>
    <circle cx="25" cy="14" r="2" fill={C.steelL}/>{wheel(7,25,2.8)}{wheel(25,25,2.8)}
  </>,
  rations: () => <>
    <path d="m1 10 7-3 13 3v13l-7 4-13-3Z" fill={C.olv}/>
    <path d="m1 10 7-3 13 3-7 4Z" fill={C.olvL}/><path d="m4 15 6 2v4l-6-1Z" fill={C.cnv} {...N}/>
    <path d="M16 13h14v11c0 5-14 5-14 0Z" fill={C.blu}/><path d="M17 19q6 2 12 0" stroke={C.glass} strokeWidth="2.4"/>
    <ellipse cx="23" cy="13" rx="7" ry="3" fill={C.steelL}/><path d="M21 13h3" stroke={C.darkL} strokeWidth="1.6"/>
  </>,
  purifier: () => <>
    <rect x="6" y="3" width="12" height="5" rx="1.5" fill={C.steelL}/>
    <path d="M6 8h12l3 5v14l-3 2H6l-3-3V13Z" fill={C.blu}/>
    <rect x="6" y="13" width="12" height="11" rx="2" fill={C.glass}/><path d="M10 15v7m4-7v7" stroke={C.bluD} strokeWidth="1.6"/>
    <path d="M26 3c-1 5-5.5 8.2-5.5 11a5 5 0 0 0 10 0c0-3-3-6-4.5-11Z" fill={C.tealL}/>
  </>,
  tent: () => <>
    <path d="M14 13V2l10 2-6 4h-4" fill={C.teal}/>
    <path d="m1 25 11-15 6-3 13 16-13 5Z" fill={C.cnvD}/>
    <path d="m1 25 11-15 7 17-7 2Z" fill={C.cnv}/>
    <path d="m6 26 6-11 4 12Z" fill={C.darkD}/>
  </>,
  walkie: () => <>
    <path d="M8 12V7h4v4m5-.5V2h3v9" fill={C.steelD}/>
    <rect x="5" y="10" width="18" height="19" rx="3" fill={C.darkL}/>
    <rect x="8" y="13" width="12" height="6" rx="1.5" fill={C.grnL}/>
    <path d="M9 23h8m-8 3h7" stroke={C.steelL} strokeWidth="1.4"/><path d="M5 16v6" stroke={C.org} strokeWidth="2.8"/>
    <path d="M24 5q3 2 1.5 5m1-8q5 3 3 9" fill="none" stroke={C.teal} strokeWidth="1.6"/>
  </>,
  satPhone: () => <>
    <path d="m20 11 2-9 3 1-2 9Z" fill={C.steelL}/>
    <rect x="9" y="8" width="16" height="22" rx="3" fill={C.steelD}/>
    <rect x="11.5" y="11" width="11" height="8" rx="1" fill={C.scr}/>
    <path d="M14 16h1v-2m3 2h1v-4" fill="none" stroke={C.tealL} strokeWidth="1.5"/>
    <path d="M13 22h2m3 0h2m-7 3.5h2m3 0h2" stroke={C.ivory} strokeWidth="1.8"/>
    <g transform="rotate(-26 7 6)"><path d="M.7 4.5h13v3.5H.7Z" fill={C.bluL}/><path d="M5 3h4v7H5Z" fill={C.yel}/></g>
  </>,
  megaphone: () => <>
    <path d="m8 18 5 1-1 9H8Z" fill={C.steelD}/>
    <path d="M2 13h6v9H2Z" fill={C.darkL}/><path d="m7 13 15-9 2 21-17-5Z" fill={C.org}/>
    <ellipse cx="23" cy="15" rx="3.5" ry="10.5" transform="rotate(-6 23 15)" fill={C.wht}/>
    <path d="m23 9 1 11" stroke={C.scr} strokeWidth="1.9"/><path d="M28 9q4 4 1 9" stroke={C.yelL} strokeWidth="1.9" fill="none"/>
  </>,
  hotline: () => <>
    <path d="m3 24 4-9 4-3h11l5 4 2 9-3 2H5Z" fill={C.red}/>
    <circle cx="16" cy="20" r="4.8" fill={C.ivory}/><circle cx="16" cy="20" r="1.6" fill={C.darkD}/>
    <path d="m2 9 4-5 5-1h11l6 2 2 4-2 5-5-1-2-5H11l-2 5-5 1Z" fill={C.redD}/>
    <path d="M7 6q8-3 17-.3" stroke={C.redL} strokeWidth="1.7" fill="none"/>
  </>,
  board: () => <>
    <path d="m7 28 4-8m14 8-4-8" stroke={C.steelD} strokeWidth="2.3"/>
    <path d="m2 6 27-2 1 18-28 2Z" fill={C.steelL}/><path d="m4.5 8 22-1.5.5 13-22.5 2Z" fill={C.scr}/>
    <path d="m7 17 7-6 5 3 5-5" stroke={C.tealL} strokeWidth="1.6" fill="none"/>
    <circle cx="8" cy="17" r="2" fill={C.yel}/><circle cx="14" cy="11" r="2" fill={C.redL}/>
  </>,
  commandCar: () => <>
    <path d="m2 17 6-3 4-5h10l4 5 4 2v7l-24 3-4-2Z" fill={C.bluD}/>
    <path d="m11 14 3-4h6l4 4Z" fill={C.glass}/><path d="m3 19 26-2v3L3 22Z" fill={C.yel} {...N}/>
    <path d="M14 9V6m-6-4q2 9 11 4l2-2Z" fill={C.steelL}/>{tinyWheels}
  </>,
  tablet: () => <>
    <path d="m4 5 17-2 2 2v21l-19 3-2-2V8Z" fill={C.steelD}/>
    <path d="m6 8 13-2v16L6 24Z" fill={C.scr}/><path d="m8 19 4-6 3 2 2-4" stroke={C.tealL} fill="none" strokeWidth="1.8"/>
    <circle cx="12" cy="13" r="1.7" fill={C.orgL}/><path d="m24 7 3-1 4 18-1 4-2-2Z" fill={C.steelL}/>
  </>,
  manual: () => <>
    <path d="m7 5 16-3 4 2v22l-19 4-3-2Z" fill={C.ivory}/><path d="m5 5 17-3v23L5 28Z" fill={C.bluD}/>
    <path d="M8 7v17" stroke={C.bluL} strokeWidth="1.5"/><path d="m11 10 9-1v9l-9 1Z" fill={C.ivory}/>
    <path d="m15 10 3 5-6 1Z" fill={C.yel}/>
  </>,
  firstAid: () => <>
    {tinyRover(C.org,C.yelL)}
    <path d="m3 17 3-9 7-2 4 4-3 8-7 2Z" fill={C.org}/>
    <path d="m6 11 8-1-3 5-6 1Z" fill={C.scr}/>
    <path d="m6 8 3-5 3-.5-1 5Z" fill={C.yel}/>
  </>,
  vaccine: () => <>
    <path d="m2 20 8-4 16-2 5 4-4 7-19 3-6-3Z" fill={C.steelD}/>
    <path d="m1 16 7-6 18-1 5 7-6 4-19 3-5-3Z" fill={C.org}/>
    <path d="m8 13 3-7 7-2 5 3-3 6-7 3Z" fill={C.steelL}/>
    <path d="m15 9 12-5 4 3-2 4-13 4Z" fill={C.darkL}/>
    <path d="m27 5 4 2-2 4-3 1Z" fill={C.yelL}/>
    <path d="m8 24 14-2" stroke={C.dark} strokeWidth="2.4"/>
  </>,
  sequencer: () => <>
    {tinyRover(C.tealD,C.tealL)}
    <path d="M7 16 4 7m8 8 3-11" stroke={C.steelL} strokeWidth="2.5" fill="none"/>
    <circle cx="4" cy="7" r="3" fill={C.teal}/>
    <circle cx="15" cy="4" r="3.3" fill={C.tealL}/>
    <path d="m6 7 3-2 1 3 3-2" stroke={C.tealL} strokeWidth="1.4" fill="none"/>
  </>,
  ambulance: () => <>
    {tinyRover(C.vioD,C.vioL)}
    <path d="m3 15 4-8 7-3 4 5-4 8-7 2Z" fill={C.vio}/>
    <ellipse cx="12" cy="11" rx="5.5" ry="7.1" transform="rotate(30 12 11)" fill={C.steelL}/>
    <ellipse cx="12" cy="11" rx="2.7" ry="4.5" transform="rotate(30 12 11)" fill={C.vioD}/>
    <path d="M19 5q3 2 2 6m1-9q4 2 3 8" stroke={C.vioL} strokeWidth="1.7" fill="none"/>
  </>,
  diagKit: () => <>
    {tinyStand}<path d="M2 6q0 16 14 15 9 0 12-9Z" fill={C.steelL}/>
    <ellipse cx="15" cy="9" rx="13.2" ry="4" transform="rotate(15 15 9)" fill={C.tealD}/>
    <path d="m14 14 6-11" stroke={C.wht} strokeWidth="1.8"/>
    <circle cx="20" cy="3" r="2" fill={C.yel}/>
  </>,
  sewageKit: () => <>
    {tinyStand}<path d="m6 20 2-12 6 1-2 13Zm10-.5L19 4l7 1-3 17Z" fill={C.steelL}/>
    <path d="m6 9 8 1-1 7-8-1Zm12-5 9 1-2 8-9-1Z" fill={C.teal}/>
  </>,
  thermalCam: () => <>
    {tinyStand}<path d="m2 9 8-6 13 2 5 4v9l-8 5-15-4Z" fill={C.steelD}/>
    <path d="m3 9 7-6 12 2-7 6Z" fill={C.steelL}/>
    <ellipse cx="22" cy="13" rx="7.1" ry="8.6" transform="rotate(22 22 13)" fill={C.darkD}/>
    <ellipse cx="22" cy="13" rx="4.7" ry="6" transform="rotate(22 22 13)" fill={C.org}/>
    <ellipse cx="23" cy="12" rx="1.9" ry="3" fill={C.yelL} {...N}/>
  </>,
  drone: () => <>
    <path d="m7 25 8-4 11 3-9 6Z" fill={C.bluD}/>
    <path d="M5 6 26 18M24 4 6 20" stroke={C.steelL} strokeWidth="2.2"/>{[[5,6],[24,4],[6,20],[26,18]].map(([x,y])=><ellipse key={x} cx={x} cy={y} rx="4.5" ry="2.7" fill={C.bluL}/>)}
    <path d="m9 12 6-6 6 2 2 4-5 6-6-1Z" fill={C.wht}/>
    <circle cx="16" cy="14" r="2" fill={C.teal}/>
  </>,
  suit: () => <>
    {tinyRoad}<path d="m4 24 1-15 5-2 3 2-1 15-4 2Z" fill={C.org}/>
    <path d="m8 15 18-12 3 4-19 13Z" fill={C.ivory}/>
    <path d="m15 12 2 2m4-6 2 2" stroke={C.orgD} strokeWidth="2.8"/>
    <circle cx="9" cy="17" r="2.5" fill={C.yel}/>
  </>,
  gate: () => <>
    {tinyRoad}<path d="m3 24 1-14 4-2 2 2-1 14Zm20-4 1-14 4-2 2 2-1 14Z" fill={C.steelD}/>
    <path d="m7 12 18-5 2 4-19 6Zm-1 8 18-5 2 4-19 6Z" fill={C.yel}/>
    <path d="m13 11 2 3m-3 5 2 3" stroke={OL} strokeWidth="1.9"/>
  </>,
  netSwitch: () => <>
    {tinyRoad}<path d="M3 25V10l8-7 14 1 5 5v13l-5 3V12l-4-4-9 1-4 3v13Z" fill={C.teal}/>
    <path d="m3 10 8-7 14 1 4 4-6 1-11-2-6 5Z" fill={C.steelL}/>
    <path d="m12 13 5-2 5 2v6l-5 3-5-3Z" fill={C.scr}/>
    <path d="m14 16 2 2 4-5" fill="none" stroke={C.tealL} strokeWidth="1.7"/>
  </>,
  airFilter: () => <>
    {tinyRoad}<path d="m3 24 2-13 4-2 3 4 1 12-6 2Zm18-2 1-14 4-3 3 4-1 14-5 2Z" fill={C.darkL}/>
    <path d="m4 13 3-6 3-1 3 7-5 3Zm17-4 2-7 4-1 3 7-5 3Z" fill={C.vioL}/>
    <path d="M12 15q4-4 9-3m-9 8q5-4 10-3" fill="none" stroke={C.vioL} strokeWidth="2.2"/>
  </>,
};

const cache = new Map<string, ReactElement>();

/** 고유 그림이 있는 id 인가 (장비 · 과학자 · 지도자) */
export function hasArt(id: string | undefined | null): boolean {
  return !!id && Object.hasOwn(ART, id);
}

/** 아이템 그림. 고유 그림이 없으면 null */
export function ItemArt({ id, size = 48, className, compact = size <= 36, showRole = true }: { id: string; size?: number; className?: string; compact?: boolean; showRole?: boolean }) {
  if (!hasArt(id)) return null;
  const mark = compact ? COMPACT_ART[id] : undefined;
  const f = mark ?? ART[id];
  const cacheKey = mark ? `compact-${id}` : id;
  const role = showRole ? itemRole(id) : undefined;
  let g = cache.get(cacheKey);
  if (!g) {
    g = (
      <g stroke={OL} strokeWidth={mark ? 1.2 : 1.65} strokeLinejoin="round" strokeLinecap="round">
        {f()}
      </g>
    );
    cache.set(cacheKey, g);
  }
  return (
    <svg className={`item-art${className ? ` ${className}` : ''}`} viewBox={mark ? '0 0 32 32' : '0 0 64 64'} width={size} height={size} aria-hidden="true" focusable="false">
      {role ? <g transform="scale(.91)">{g}</g> : g}
      {role && <RoleStamp role={role} transform={mark ? 'translate(20.5 20.5) scale(.56)' : 'translate(43 43) scale(1.025)'}/>}
    </svg>
  );
}

/**
 * 그림 자리: 고유 그림이 있으면 그것을, 없으면 선 아이콘을 그린다.
 * 아주 작은 자리(22px 미만, 목록의 한 줄 등)에서는 선 아이콘이 더 잘 읽힌다
 */
export function Art({ id, icon, size, compact }: { id?: string | null; icon: string; size: number; compact?: boolean }) {
  if (id && size >= 22 && hasArt(id)) return <ItemArt id={id} size={size} compact={compact}/>;
  return <Glyph name={icon} size={size} />;
}
