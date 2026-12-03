import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { geoCircle, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import landTopo from 'world-atlas/land-110m.json';
import { ENEMIES, FACILITY_IDS, HUD_TEXT, LEVEL, alphaOf, enemyViews, forecast, guardianViews, levelMapView, stepCost } from '@lr/defense';
import type { DefEvent, DefWorld, EnemyId, FacilityId, GuardianId, ThreatFamily } from '@lr/defense';
import { D, onDefEvent, setDefDraw } from '../defenseRun';
import { Settings } from '../settings';
import type { Theme } from '../settings';
import { Icon } from './Icons';

/*
 * 살아남기의 지도. 캔버스 하나에 정사영 지구를 그린다.
 * 움직이지 않는 것(바다·땅·길·권역)은 따로 그려 두고(cache), 매 프레임에는 위협·시설·효과만 얹는다.
 * 고리는 defenseRun 의 것 하나를 쓴다 (setDefDraw). 프레임마다 새 객체를 만들지 않도록 풀을 돌려 쓴다.
 * 이 파일은 컴포넌트만 내보낸다 (아이콘 이름은 defenseIcons.ts): Vite 가 고칠 때 화면을 통째로 새로 읽지 않게.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
const LAND: any = feature(landTopo as any, (landTopo as any).objects.land);
const GRATICULE = geoGraticule10();
const RAD = Math.PI / 180;
const FONT_STACK = '"Pretendard Variable",Pretendard,"Segoe UI","Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
const FONT_LABEL = `600 11.5px ${FONT_STACK}`;
const FONT_NUM = `700 12.5px ${FONT_STACK}`;
const FONT_CHIP = `700 11.5px ${FONT_STACK}`;

/** 건설 자리 · 수호자를 누르는 반경 (px). 지름 44px */
const HIT_SITE = 22;
const HIT_GUARD = 22;
const HIT_REGION = 40;
/**
 * 화면에서 건설 자리끼리 떨어져 있어야 하는 거리 (px). 누르는 곳(지름 44px)이 서로 겹치지 않는다:
 * 좁은 가로 화면에서도 옆 자리를 잘못 누르지 않게.
 */
const SITE_SEP = 2 * HIT_SITE;
/** 건설 자리가 권역 중심(수호자가 서는 곳)에서 떨어져 있어야 하는 거리 (px). 수호자도 지름 40px 를 남긴다 */
const SITE_CLEAR = 40;
/** 건설 자리가 발원(맥박)에서 떨어져 있어야 하는 거리 (px) */
const SRC_CLEAR = 30;
/** 이만큼 움직이면 누름이 아니라 끌기 */
const DRAG_PX = 8;
/** 예보 알약의 높이 (px) */
const CHIP_H = 22;
/** 길의 화살표가 발원 · 갈림목에서 떨어지는 거리, 건설 자리 · 권역 중심을 비켜 가는 거리 (px) */
const MARK_SRC = 36;
const MARK_FORK = 22;
const MARK_CLEAR = 20;
/** 이름표 한 줄의 높이 (px, FONT_LABEL 기준) */
const LABEL_H = 15;

// ───────── 색 ─────────

type Rgb = string;
interface Pal {
  ink: Rgb;
  hum: Rgb;
  gold: Rgb;
  base: Rgb;
  bad: Rgb;
  sea: [string, string, string];
  land: string;
  coast: string;
  grid: number;
  fam: Record<ThreatFamily, Rgb>;
}

const PAL: Record<Theme, Pal> = {
  dark: {
    ink: '238,242,246',
    hum: '79,209,197',
    gold: '255,200,87',
    base: '6,14,26',
    bad: '255,84,84',
    sea: ['#183a5c', '#0f2645', '#071427'],
    land: '#26435a',
    coast: 'rgba(150,196,214,0.32)',
    grid: 0.04,
    fam: { bio: '255,128,72', ai: '176,160,255', war: '255,100,128' },
  },
  light: {
    ink: '27,36,51',
    hum: '10,122,112',
    gold: '154,98,0',
    base: '255,253,248',
    bad: '200,36,36',
    sea: ['#e4f0f7', '#cde2ee', '#b2d0e2'],
    land: '#f7f1e1',
    coast: 'rgba(92,108,118,0.5)',
    grid: 0.07,
    fam: { bio: '214,78,24', ai: '104,80,222', war: '204,40,72' },
  },
};

const rgba = (rgb: Rgb, a: number): string => `rgba(${rgb},${a})`;

/** 둥근 네모 (roundRect 가 없는 오래된 WebView 도 그린다) */
function roundBox(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** 테마가 바뀔 때 한 번 만드는 색 글자 (프레임마다 문자열을 만들지 않는다) */
function stylesOf(p: Pal) {
  const fam = (a: number): Record<ThreatFamily, string> => ({ bio: rgba(p.fam.bio, a), ai: rgba(p.fam.ai, a), war: rgba(p.fam.war, a) });
  return {
    p,
    famBody: fam(0.95),
    famDim: fam(0.45),
    famLane: fam(0.6),
    famGlow: fam(0.12),
    famGlow2: fam(0.2),
    famPulse: fam(1),
    ink: rgba(p.ink, 0.92),
    ink70: rgba(p.ink, 0.7),
    ink45: rgba(p.ink, 0.45),
    ink30: rgba(p.ink, 0.3),
    ink18: rgba(p.ink, 0.18),
    hum: rgba(p.hum, 1),
    hum70: rgba(p.hum, 0.7),
    hum35: rgba(p.hum, 0.35),
    hum12: rgba(p.hum, 0.12),
    hum06: rgba(p.hum, 0.06),
    gold: rgba(p.gold, 1),
    gold60: rgba(p.gold, 0.6),
    base: rgba(p.base, 1),
    base90: rgba(p.base, 0.9),
    base70: rgba(p.base, 0.7),
    bad: rgba(p.bad, 1),
    bad50: rgba(p.bad, 0.5),
  };
}
type Styles = ReturnType<typeof stylesOf>;

// ───────── 아이콘 (Icons.tsx 와 같은 24 격자 경로) ─────────

const circ = (cx: number, cy: number, r: number): string => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

const FAC_PATH: Record<FacilityId, string> = {
  detect: `${circ(12, 12, 8.5)}M12 7.5a4.5 4.5 0 1 0 4.5 4.5M12 12l5.4-5.4${circ(12, 12, 1.3)}`,
  block: 'M5 20.5V9M19 20.5V9M3.5 20.5h3M17.5 20.5h3M3.5 10.5h17v4h-17zM8.5 10.5l-2 4M13 10.5l-2 4M17.5 10.5l-2 4',
  respond: `${circ(12, 12, 7)}M12 2.8v4.4M12 16.8v4.4M2.8 12h4.4M16.8 12h4.4${circ(12, 12, 1.6)}`,
  recover: 'M12 19.5c-4.6-2.9-7.5-5.9-7.5-9.3a4 4 0 0 1 7.5-1.9 4 4 0 0 1 7.5 1.9c0 3.4-2.9 6.4-7.5 9.3zM12 10.3v5M9.5 12.8h5',
};

const GUARD_PATH: Record<GuardianId, string> = {
  epi: 'M9.5 3.5h5M10.5 3.5v5.2L5.6 17.6a1.6 1.6 0 0 0 1.4 2.4h10a1.6 1.6 0 0 0 1.4-2.4L13.5 8.7V3.5M8.2 14.5h7.6',
  neg: 'M12 4v16M8 20h8M5 7.5h14M5 7.5l-2.4 6a2.7 2.7 0 0 0 4.8 0zM19 7.5l-2.4 6a2.7 2.7 0 0 0 4.8 0z',
  earth: `${circ(12, 12, 8.5)}M3.5 12h17M12 3.5c2.5 2.4 3.7 5.2 3.7 8.5s-1.2 6.1-3.7 8.5c-2.5-2.4-3.7-5.2-3.7-8.5s1.2-6.1 3.7-8.5z`,
  orbit: 'M9.2 12L12 9.2 14.8 12 12 14.8zM3.6 8.2l3.6-3.6 2.9 2.9-3.6 3.6zM20.4 15.8l-3.6 3.6-2.9-2.9 3.6-3.6zM15 3.8a5.2 5.2 0 0 1 5.2 5.2M15 6.6a2.4 2.4 0 0 1 2.4 2.4',
  align: 'M8.1 6.5h7.8a1.6 1.6 0 0 1 1.6 1.6v7.8a1.6 1.6 0 0 1-1.6 1.6H8.1a1.6 1.6 0 0 1-1.6-1.6V8.1a1.6 1.6 0 0 1 1.6-1.6zM9.5 3.5v3M14.5 3.5v3M9.5 17.5v3M14.5 17.5v3M3.5 9.5h3M3.5 14.5h3M17.5 9.5h3M17.5 14.5h3',
  comm: 'M5 6.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6l-4 3.5v-3.5H7a2 2 0 0 1-2-2zM9 9.5v1.5M12 8.5v3.5M15 9.5v1.5',
  sys: `M4 7h8.5M17.5 7H20M4 12h2.5M11.5 12H20M4 17h10.5M19.5 17h.5${circ(15, 7, 2.3)}${circ(9, 12, 2.3)}${circ(17, 17, 2.3)}`,
  rescue: `${circ(9, 8.5, 3)}M3.5 19.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5${circ(16.8, 9.3, 2.3)}M16.2 14.6c2.5 0 4.3 1.7 4.3 4.4`,
};

let pathCache: { fac: Record<FacilityId, Path2D>; guard: Record<GuardianId, Path2D> } | null = null;
function paths() {
  if (pathCache) return pathCache;
  const mk = <K extends string>(src: Record<K, string>): Record<K, Path2D> =>
    Object.fromEntries(Object.entries(src).map(([k, d]) => [k, new Path2D(d as string)])) as Record<K, Path2D>;
  pathCache = { fac: mk(FAC_PATH), guard: mk(GUARD_PATH) };
  return pathCache;
}

// ───────── 레벨의 지도 ─────────

interface Pt {
  x: number;
  y: number;
}

/** 지도 상자 기준 네모 (px) */
export interface MapBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 다음 웨이브 예보의 알약 하나 (발원 곁) */
interface FcChip {
  fam: ThreatFamily;
  boss: boolean;
  big: boolean;
  text: string;
  /** 알약의 너비 (px) */
  w: number;
}

/** 다음 웨이브가 쓰는 길의 작은 화살표. 같은 발원의 다른 길과 갈라진 곳을 지난 자리에 둔다 */
interface FcMark {
  route: number;
  fam: ThreatFamily;
  boss: boolean;
  /** 화면 위치와 나아가는 쪽 (카메라가 바뀌면 다시 잰다) */
  x: number;
  y: number;
  dx: number;
  dy: number;
  vis: boolean;
}

interface LevelGeoView {
  level: string;
  lon0: number;
  s0: number;
  c0: number;
  /** cos · sin (lon0) */
  cl: number;
  sl: number;
  regions: Array<{ id: string; name: string; lat: number; lon: number; target: boolean; sites: Array<{ lat: number; lon: number }> }>;
  regionIndex: Record<string, number>;
  sources: Array<{ id: string; name: string; lat: number; lon: number }>;
  sourceIndex: Record<string, number>;
  /** 발원의 색 (그 발원에서 나가는 첫 길의 갈래) */
  srcFam: ThreatFamily[];
  /** fork: 같은 발원의 다른 길과 처음 갈라지는 점의 번호 (그 발원의 길이 하나면 0) */
  routes: Array<{ pts: Array<[number, number]>; fam: ThreatFamily; src: number; fork: number }>;
  /** 위협 종류 → 갈래 */
  famOf: (k: EnemyId) => ThreatFamily;
}

/** 길 k 가 같은 발원의 다른 길들과 처음 달라지는 점의 번호. 끝까지 같으면(앞부분이 겹치는 길) 가운데 */
function forkOf(routes: Array<{ points: Array<[number, number]>; nodes: Array<{ id: string }> }>, k: number): number {
  const r = routes[k];
  const others = routes.filter((o, j) => j !== k && o.nodes[0].id === r.nodes[0].id);
  if (!others.length) return 0;
  for (let i = 0; i < r.points.length; i++) {
    const [la, lo] = r.points[i];
    if (!others.some((o) => o.points[i] !== undefined && Math.abs(o.points[i][0] - la) < 1e-6 && Math.abs(o.points[i][1] - lo) < 1e-6)) return i;
  }
  return Math.floor(r.points.length / 2);
}

function buildGeo(levelId: string): LevelGeoView {
  const mv = levelMapView(levelId);
  const lv = LEVEL[levelId];
  const famOf = (k: EnemyId): ThreatFamily => ENEMIES[k].family;
  const srcIndex: Record<string, number> = {};
  mv.sources.forEach((s, i) => (srcIndex[s.id] = i));
  // 길의 색: 그 길로 오는 위협의 갈래 가운데 가장 많은 것
  const routeFam = mv.routes.map((_, k) => {
    const n: Record<ThreatFamily, number> = { bio: 0, ai: 0, war: 0 };
    for (const wv of lv.waves) for (const [kind, cnt, route] of wv.g) if (route === k) n[famOf(kind)] += cnt;
    const best = (Object.keys(n) as ThreatFamily[]).sort((a, b) => n[b] - n[a])[0];
    return n[best] > 0 ? best : lv.family === 'mixed' ? lv.families[0] : lv.family;
  });
  const regionIndex: Record<string, number> = {};
  mv.regions.forEach((r, i) => (regionIndex[r.id] = i));
  const srcFam = mv.sources.map((_, i) => {
    const k = mv.routes.findIndex((r) => srcIndex[r.nodes[0].id] === i);
    return k >= 0 ? routeFam[k] : lv.family === 'mixed' ? lv.families[0] : lv.family;
  });
  return {
    srcFam,
    level: levelId,
    lon0: mv.view.lon,
    s0: Math.sin(mv.view.lat * RAD),
    c0: Math.cos(mv.view.lat * RAD),
    cl: Math.cos(mv.view.lon * RAD),
    sl: Math.sin(mv.view.lon * RAD),
    regions: mv.regions.map((r) => ({ id: r.id, name: r.name, lat: r.lat, lon: r.lon, target: r.target, sites: r.sites })),
    regionIndex,
    sources: mv.sources.map((s) => ({ id: s.id, name: s.name, lat: s.lat, lon: s.lon })),
    sourceIndex: srcIndex,
    routes: mv.routes.map((r, k) => ({ pts: r.points, fam: routeFam[k], src: srcIndex[r.nodes[0].id] ?? 0, fork: forkOf(mv.routes, k) })),
    famOf,
  };
}

// ───────── 위협 · 수호자 (틱마다 찍고 프레임마다 사이를 잇는다) ─────────

const F_HELD = 1;
const F_STUN = 2;
const F_SEAL = 4;
const F_MARK = 8;
const F_REVEAL = 16;

interface Mob {
  uid: number;
  fam: ThreatFamily;
  boss: boolean;
  big: boolean;
  la0: number;
  lo0: number;
  la1: number;
  lo1: number;
  /** 화면 좌표 (카메라가 바뀌면 다시 잰다) */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  vis: boolean;
  ang: number;
  hp: number;
  flags: number;
  stamp: number;
}

interface Guard {
  id: GuardianId;
  la0: number;
  lo0: number;
  la1: number;
  lo1: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  away: boolean;
  /** 주변 효과가 닿는 반경 (도) */
  aura: number;
  /** 가는 권역 · 그 앞에 먼저 닿는 권역 (권역 번호, 없으면 -1) */
  dest: number;
  via: number;
}

// ───────── 효과 풀 ─────────

interface Beam {
  t0: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
interface Ring {
  t0: number;
  life: number;
  x: number;
  y: number;
  r0: number;
  r1: number;
  kind: 0 | 1 | 2 | 3;
}
interface Floater {
  t0: number;
  x: number;
  y: number;
  text: string;
}

const BEAM_N = 40;
const RING_N = 28;
const FLOAT_N = 22;
const BEAM_LIFE = 140;
const FLOAT_LIFE = 950;

/** '+N' 글자를 한 번만 만든다 */
const plusText: string[] = [];
const plus = (n: number): string => (plusText[n] ??= `+${n}`);

// ───────── 컴포넌트 ─────────

export interface MapSel {
  ri: number;
  si: number;
}

export interface DefenseMapHandle {
  /** 건설 자리의 화면 위치 (지도 상자 기준 px) */
  siteXY(ri: number, si: number): Pt | null;
  regionXY(ri: number): Pt | null;
  /** 발원들의 화면 위치 평균 (없으면 null) */
  sourceMid(): Pt | null;
  /**
   * 지도 위에 띄우는 안내가 피할 곳 (지도 상자 기준).
   * hard: 누르는 곳 (건설 자리 · 수호자가 서는 권역 중심), 가리면 안 된다.
   * soft: 되도록 가리지 않을 것 (발원 · 이름표 · 다음 웨이브 예보 · 길의 화살표).
   */
  obstacles(): { hard: MapBox[]; soft: MapBox[] };
  /**
   * 건설 자리의 사거리 원(반경 deg 도, 참 위치)을 감싸는 네모 (지도 상자 기준). 시설 카드가 제 사거리 원을 가리지 않게 쓴다.
   * 정사영에서 원은 타원이지만 긴 반지름이 R·sin(deg) 이므로 그 정사각형이면 넉넉하다. 자리가 없거나 deg ≤ 0 이면 null.
   */
  rangeBox(ri: number, si: number, deg: number): MapBox | null;
}

interface Props {
  /** 고른 자리 (사거리를 그린다) */
  sel: MapSel | null;
  /** 고른 자리에 그릴 사거리 (도, 0 이면 없음) */
  range: number;
  /** 강화하면 쓸 사거리 (도, 0 이면 그리지 않는다): 지금 사거리 위에 금색 점선으로 */
  next: number;
  /** 옮길 수호자 (출전 순번) */
  moving: number | null;
  onSite: (ri: number, si: number, at: Pt) => void;
  onGuardian: (gi: number) => void;
  onRegion: (ri: number) => void;
  onEmpty: () => void;
  /** 카메라가 움직였다 (떠 있는 메뉴를 닫는다) */
  onCamera: () => void;
}

const reducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const DefenseMap = forwardRef<DefenseMapHandle, Props>(function DefenseMap(props, ref) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const free = useRef<HTMLDivElement>(null);
  const pr = useRef(props);
  pr.current = props;
  const [offFit, setOffFit] = useState(false);
  const api = useRef<({ fit: () => void } & DefenseMapHandle) | null>(null);

  useImperativeHandle(ref, () => ({
    siteXY: (ri, si) => api.current?.siteXY(ri, si) ?? null,
    regionXY: (ri) => api.current?.regionXY(ri) ?? null,
    sourceMid: () => api.current?.sourceMid() ?? null,
    obstacles: () => api.current?.obstacles() ?? { hard: [], soft: [] },
    rangeBox: (ri, si, deg) => api.current?.rangeBox(ri, si, deg) ?? null,
  }));

  useEffect(() => {
    const cv = canvas.current!;
    const box = wrap.current!;
    const probe = free.current!;
    const ctx = cv.getContext('2d')!;
    const cache = document.createElement('canvas');
    const cctx = cache.getContext('2d')!;
    const still = reducedMotion();

    // 크기 · 카메라
    let W = 0;
    let H = 0;
    let dpr = 1;
    const area = { x: 0, y: 0, w: 0, h: 0 };
    const cam = { R: 1, tx: 0, ty: 0 };
    const base = { R: 1, tx: 0, ty: 0 };
    let geo: LevelGeoView | null = null;
    let world: DefWorld | null = null;
    let theme: Theme = Settings.theme;
    let S: Styles = stylesOf(PAL[theme]);
    let needCache = true;
    let off = false;

    // 화면 좌표 (카메라가 바뀔 때 다시 잰다)
    let regXY: Pt[] = [];
    /** 건설 자리를 그리고 누르는 곳: 참 위치에서 서로 · 권역 중심 · 발원과 떨어지게 민 자리 (relaxSites) */
    let siteXY: Pt[][] = [];
    let srcXY: Pt[] = [];
    let srcDir: Pt[] = [];
    /** 이름표 (지킬 권역 · 발원): 글자 가운데 x, 위 y, 반너비 hw. src 는 발원 번호 (권역이면 -1). 자리는 placeLabels 가 잰다 */
    let labels: Array<{ text: string; x: number; y: number; hw: number; src: number }> = [];
    let lanes: Path2D[] = [];
    /** 사거리 원을 다시 만들지 정하는 열쇠 (지금 사거리 · 강화한 뒤의 사거리) */
    const rk = { ri: -1, si: -1, range: 0, cam: -1 };
    const nk = { ri: -1, si: -1, range: 0, cam: -1 };
    let camVer = 0;
    let rangePath: Path2D | null = null;
    let nextPath: Path2D | null = null;

    // 다음 웨이브 예보: 웨이브가 바뀔 때 만들고(refreshForecast), 카메라가 바뀌면 자리만 다시 잰다(placeForecast)
    let fcWave = -1;
    let fcChips: FcChip[][] = [];
    /** 발원마다 알약 묶음의 자리 (없으면 null) */
    let chipAt: Array<{ x: number; y: number; w: number; h: number } | null> = [];
    let fcMarks: FcMark[] = [];
    /** 마우스가 지도 위에 있는 곳 (수호자를 옮길 때 내려놓을 곳을 미리 보여 준다) */
    let hover: Pt | null = null;

    // 투영: d3 geoOrthographic().rotate([-lon0, -lat0]) 와 같은 식. 결과는 P 에 쓴다
    const P: Pt = { x: 0, y: 0 };
    const project = (lat: number, lon: number): boolean => {
      const g = geo!;
      const f = lat * RAD;
      const dl = (lon - g.lon0) * RAD;
      const cf = Math.cos(f);
      const sf = Math.sin(f);
      const cd = Math.cos(dl);
      P.x = cam.tx + cam.R * cf * Math.sin(dl);
      P.y = cam.ty - cam.R * (g.c0 * sf - g.s0 * cf * cd);
      return g.s0 * sf + g.c0 * cf * cd > 0;
    };
    /** 단위 벡터 (x, y, z) 를 같은 식으로 투영한다 (대원을 따라 점을 찍을 때) */
    const projectV = (x: number, y: number, z: number): boolean => {
      const g = geo!;
      const e = y * g.cl - x * g.sl;
      const n = x * g.cl + y * g.sl;
      P.x = cam.tx + cam.R * e;
      P.y = cam.ty - cam.R * (g.c0 * z - g.s0 * n);
      return g.s0 * z + g.c0 * n > 0;
    };
    const d3proj = () =>
      geoOrthographic()
        .scale(cam.R)
        .translate([cam.tx, cam.ty])
        .rotate([-geo!.lon0, -Math.asin(geo!.s0) / RAD])
        .clipAngle(90)
        .precision(0.4);

    // 위협 · 수호자
    const mobs: Mob[] = [];
    const live: Mob[] = [];
    const byUid = new Map<number, Mob>();
    const spare: Mob[] = [];
    let stamp = 0;
    let guards: Guard[] = [];
    let minCost = Infinity;

    // 효과
    const beams: Beam[] = Array.from({ length: BEAM_N }, () => ({ t0: -1e9, x0: 0, y0: 0, x1: 0, y1: 0 }));
    const rings: Ring[] = Array.from({ length: RING_N }, () => ({ t0: -1e9, life: 1, x: 0, y: 0, r0: 0, r1: 0, kind: 0 as const }));
    const floats: Floater[] = Array.from({ length: FLOAT_N }, () => ({ t0: -1e9, x: 0, y: 0, text: '' }));
    let bi = 0;
    let ri = 0;
    let fi = 0;
    let leakT = -1e9;
    let nowMs = performance.now();

    const fit = (): void => {
      if (!geo) return;
      let x0 = Infinity;
      let x1 = -Infinity;
      let y0 = Infinity;
      let y1 = -Infinity;
      const g = geo;
      const add = (lat: number, lon: number): void => {
        const f = lat * RAD;
        const dl = (lon - g.lon0) * RAD;
        const cf = Math.cos(f);
        const ux = cf * Math.sin(dl);
        const uy = g.c0 * Math.sin(f) - g.s0 * cf * Math.cos(dl);
        if (ux < x0) x0 = ux;
        if (ux > x1) x1 = ux;
        if (uy < y0) y0 = uy;
        if (uy > y1) y1 = uy;
      };
      for (const s of g.sources) add(s.lat, s.lon);
      for (const r of g.regions) {
        add(r.lat, r.lon);
        for (const s of r.sites) add(s.lat, s.lon);
      }
      for (const r of g.routes) for (const [la, lo] of r.pts) add(la, lo);
      const padX = Math.min(44, area.w * 0.12);
      const padY = Math.min(40, area.h * 0.12);
      const fw = Math.max(40, area.w - padX * 2);
      const fh = Math.max(40, area.h - padY * 2);
      let R = Math.min(fw / Math.max(1e-3, x1 - x0), fh / Math.max(1e-3, y1 - y0));
      R = Math.min(R, Math.max(W, H) * 2.4);
      base.R = R;
      base.tx = area.x + area.w / 2 - (R * (x0 + x1)) / 2;
      base.ty = area.y + area.h / 2 + (R * (y0 + y1)) / 2;
      cam.R = base.R;
      cam.tx = base.tx;
      cam.ty = base.ty;
      camChanged(false);
    };

    /**
     * 건설 자리를 화면에서 떼어 놓는다: 자리끼리 SITE_SEP, 권역 중심(수호자가 서는 곳)에서 SITE_CLEAR, 발원에서 SRC_CLEAR.
     * 좁은 화면(휴대폰 가로)에서는 자리들이 25px 안팎으로 붙는다. 그대로 두면 누르는 곳이 겹쳐 옆 자리가 눌린다.
     * 참 위치에서 시작해 겹친 만큼만 민다 (넓은 화면에서는 거의 움직이지 않는다).
     * 사거리 원은 참 위치에 그린다: 위협이 실제로 맞는 곳이 그 원이다.
     */
    const relaxSites = (): void => {
      const flat: Pt[] = [];
      for (const list of siteXY) for (const p of list) flat.push(p);
      const fixed: Array<{ x: number; y: number; r: number }> = [];
      for (const p of regXY) fixed.push({ x: p.x, y: p.y, r: SITE_CLEAR });
      for (const p of srcXY) fixed.push({ x: p.x, y: p.y, r: SRC_CLEAR });
      // 빈 곳(손패 · 단추 · 머리 표시를 뺀 곳) 안에 있던 자리는 밀어도 그 안에 남긴다 (확대해서 밖에 있는 자리는 그대로)
      const bx0 = area.x + 10;
      const bx1 = area.x + area.w - 10;
      const by0 = area.y + 16;
      const by1 = area.y + area.h - 10;
      const keep = flat.map((p) => p.x >= bx0 && p.x <= bx1 && p.y >= by0 && p.y <= by1);
      for (let it = 0; it < 120; it++) {
        let worst = 0;
        for (let i = 0; i < flat.length; i++) {
          const a = flat[i];
          for (let j = i + 1; j < flat.length; j++) {
            const b = flat[j];
            let dx = b.x - a.x;
            let dy = b.y - a.y;
            const d = Math.hypot(dx, dy);
            if (d >= SITE_SEP) continue;
            if (d < 1e-3) {
              // 같은 곳: 번호로 정한 쪽으로 가른다 (늘 같은 모양)
              dx = Math.cos(j * 2.4);
              dy = Math.sin(j * 2.4);
            } else {
              dx /= d;
              dy /= d;
            }
            const push = (SITE_SEP - d) / 2;
            a.x -= dx * push;
            a.y -= dy * push;
            b.x += dx * push;
            b.y += dy * push;
            worst = Math.max(worst, SITE_SEP - d);
          }
        }
        for (const a of flat) {
          for (const f of fixed) {
            let dx = a.x - f.x;
            let dy = a.y - f.y;
            const d = Math.hypot(dx, dy);
            if (d >= f.r) continue;
            if (d < 1e-3) {
              dx = 0;
              dy = -1;
            } else {
              dx /= d;
              dy /= d;
            }
            a.x = f.x + dx * f.r;
            a.y = f.y + dy * f.r;
            worst = Math.max(worst, f.r - d);
          }
        }
        flat.forEach((a, i) => {
          if (!keep[i]) return;
          a.x = Math.max(bx0, Math.min(bx1, a.x));
          a.y = Math.max(by0, Math.min(by1, a.y));
        });
        if (worst < 0.1) break;
      }
    };

    /** 카메라가 바뀌었다: 화면 좌표와 배경을 다시 만든다 */
    const camChanged = (byUser: boolean): void => {
      if (!geo) return;
      const g = geo;
      regXY = g.regions.map((r) => (project(r.lat, r.lon), { x: P.x, y: P.y }));
      srcXY = g.sources.map((s) => (project(s.lat, s.lon), { x: P.x, y: P.y }));
      siteXY = g.regions.map((r) => r.sites.map((s) => (project(s.lat, s.lon), { x: P.x, y: P.y })));
      relaxSites();
      // 발원에서 길이 나가는 쪽 (예보를 반대편에 둔다)
      srcDir = g.sources.map((_, si) => {
        let dx = 0;
        let dy = 0;
        for (const r of g.routes) {
          if (r.src !== si || r.pts.length < 3) continue;
          const [la, lo] = r.pts[Math.min(3, r.pts.length - 1)];
          project(la, lo);
          dx += P.x - srcXY[si].x;
          dy += P.y - srcXY[si].y;
        }
        const d = Math.hypot(dx, dy) || 1;
        return { x: dx / d, y: dy / d };
      });
      // 이름표 자리를 먼저 잰다: 길의 화살표가 이름을 비켜 간다 (placeForecast)
      placeLabels();
      lanes = g.routes.map((r) => {
        const p = new Path2D();
        let pen = false;
        for (const [la, lo] of r.pts) {
          const v = project(la, lo);
          if (!v) {
            pen = false;
            continue;
          }
          if (pen) p.lineTo(P.x, P.y);
          else p.moveTo(P.x, P.y);
          pen = true;
        }
        return p;
      });
      placeForecast();
      for (const m of live) reprojectMob(m);
      for (const gd of guards) reprojectGuard(gd);
      camVer++;
      needCache = true;
      const isOff = Math.abs(cam.R / base.R - 1) > 0.01 || Math.abs(cam.tx - base.tx) > 2 || Math.abs(cam.ty - base.ty) > 2;
      if (isOff !== off) {
        off = isOff;
        setOffFit(isOff);
      }
      if (byUser) pr.current.onCamera();
    };

    const reprojectMob = (m: Mob): void => {
      m.vis = project(m.la0, m.lo0);
      m.x0 = P.x;
      m.y0 = P.y;
      m.vis = project(m.la1, m.lo1) && m.vis;
      m.x1 = P.x;
      m.y1 = P.y;
    };
    const reprojectGuard = (gd: Guard): void => {
      project(gd.la0, gd.lo0);
      gd.x0 = P.x;
      gd.y0 = P.y;
      project(gd.la1, gd.lo1);
      gd.x1 = P.x;
      gd.y1 = P.y;
    };

    // ───── 다음 웨이브 예보 ─────
    /** 웨이브가 바뀌었다: 발원마다 알약, 길마다 화살표를 forecast 에서 다시 만든다 */
    const refreshForecast = (w: DefWorld): void => {
      const g = geo!;
      fcWave = w.waves.started;
      fcChips = g.sources.map(() => []);
      fcMarks = [];
      const fc = forecast(w);
      if (fc) {
        for (const s of fc.bySource) {
          const k = g.sourceIndex[s.source];
          if (k === undefined) continue;
          fcChips[k] = s.groups.map((gr) => {
            const d = ENEMIES[gr.kind];
            const text = d.boss ? HUD_TEXT.boss : `×${gr.count}`;
            return { fam: d.family, boss: !!d.boss, big: gr.traits.includes('big'), text, w: 30 + text.length * (d.boss ? 11.5 : 7.5) };
          });
        }
        for (const r of fc.byRoute) {
          const route = g.routes[r.route];
          if (!route) continue;
          // 화살표의 색: 보스가 오면 보스의 갈래, 아니면 가장 많은 갈래
          let fam = route.fam;
          let most = 0;
          for (const gr of r.groups) {
            const d = ENEMIES[gr.kind];
            if (d.boss) {
              fam = d.family;
              most = Infinity;
            } else if (gr.count > most) {
              most = gr.count;
              fam = d.family;
            }
          }
          fcMarks.push({ route: r.route, fam, boss: r.boss, x: 0, y: 0, dx: 1, dy: 0, vis: false });
        }
      }
      placeForecast();
    };

    /** 화면에서 비어 있는 곳인가 (건설 자리 · 권역 중심에서 r 이상) */
    const clearOf = (x: number, y: number, r: number): boolean => {
      for (const p of regXY) if (Math.hypot(p.x - x, p.y - y) < r) return false;
      for (const list of siteXY) for (const p of list) if (Math.hypot(p.x - x, p.y - y) < r) return false;
      return true;
    };

    /** 예보의 화면 자리 (카메라 · 웨이브가 바뀔 때) */
    const placeForecast = (): void => {
      const g = geo;
      if (!g) return;
      // 발원 곁 알약: 길이 나가는 쪽의 반대편 (좌 · 우 · 위 · 아래 가운데 지도 안에 들어가는 곳). 발원 이름 쪽은 쓰지 않는다
      chipAt = g.sources.map((_, k) => {
        const list = fcChips[k];
        const s = srcXY[k];
        if (!list || !list.length || !s) return null;
        let w = 0;
        for (const gr of list) w = Math.max(w, gr.w);
        const h = list.length * (CHIP_H + 4) - 4;
        const up = srcLabelUp(k);
        const dir = srcDir[k] ?? { x: 0, y: 0 };
        const sideY = up ? s.y - CHIP_H / 2 : s.y + CHIP_H / 2 - h;
        const cand = [
          { dx: 1, dy: 0, x: s.x + 18, y: sideY },
          { dx: -1, dy: 0, x: s.x - 18 - w, y: sideY },
          { dx: 0, dy: -1, x: s.x - w / 2, y: s.y - 16 - h },
          { dx: 0, dy: 1, x: s.x - w / 2, y: s.y + 16 },
        ].filter((c) => (up ? c.dy !== -1 : c.dy !== 1));
        let best = cand[0];
        let bs = Infinity;
        for (const c of cand) {
          const inside = c.x >= area.x + 4 && c.x + w <= area.x + area.w - 4 && c.y >= area.y + 4 && c.y + h <= area.y + area.h - 4;
          const sc = c.dx * dir.x + c.dy * dir.y + (inside ? 0 : 10);
          if (sc < bs) {
            bs = sc;
            best = c;
          }
        }
        const x = Math.max(area.x + 4, Math.min(area.x + area.w - w - 4, best.x));
        const y = Math.max(area.y + 4, Math.min(area.y + area.h - h - 4, best.y));
        return { x, y, w, h };
      });
      const offChips = (x: number, y: number): boolean => {
        for (const b of chipAt) if (b && x > b.x - 10 && x < b.x + b.w + 10 && y > b.y - 10 && y < b.y + b.h + 10) return false;
        for (const l of labels) if (x > l.x - l.hw - 8 && x < l.x + l.hw + 8 && y > l.y - 8 && y < l.y + LABEL_H + 8) return false;
        return true;
      };
      // 길의 화살표: 같은 발원의 다른 길과 갈라진 곳(fork)을 지나, 발원 · 갈림목 · 자리 · 알약 · 이름표에서 떨어진 첫 점
      for (const m of fcMarks) {
        const r = g.routes[m.route];
        const s = srcXY[r.src];
        m.vis = false;
        if (!s || r.pts.length < 3) continue;
        const n = r.pts.length;
        const [fla, flo] = r.pts[Math.max(0, r.fork - 1)];
        project(fla, flo);
        const fx = P.x;
        const fy = P.y;
        let i = Math.max(1, r.fork);
        for (; i < n - 2; i++) {
          if (!project(r.pts[i][0], r.pts[i][1])) continue;
          if (Math.hypot(P.x - s.x, P.y - s.y) < MARK_SRC || Math.hypot(P.x - fx, P.y - fy) < MARK_FORK) continue;
          if (clearOf(P.x, P.y, MARK_CLEAR) && offChips(P.x, P.y)) break;
        }
        if (!project(r.pts[i - 1][0], r.pts[i - 1][1])) continue;
        const ax = P.x;
        const ay = P.y;
        if (!project(r.pts[i + 1][0], r.pts[i + 1][1])) continue;
        const dx = P.x - ax;
        const dy = P.y - ay;
        if (!project(r.pts[i][0], r.pts[i][1])) continue;
        const d = Math.hypot(dx, dy) || 1;
        m.x = P.x;
        m.y = P.y;
        m.dx = dx / d;
        m.dy = dy / d;
        m.vis = true;
      }
    };

    const resize = (): void => {
      const r = box.getBoundingClientRect();
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      cache.width = cv.width;
      cache.height = cv.height;
      const f = probe.getBoundingClientRect();
      area.x = f.left - r.left;
      area.y = f.top - r.top;
      area.w = Math.max(60, f.width);
      area.h = Math.max(60, f.height);
      fit();
      pr.current.onCamera();
    };

    // ───── 배경 (움직이지 않는 것) ─────
    const paintCache = (): void => {
      needCache = false;
      const g = geo;
      const c = cctx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, W, H);
      if (!g) return;
      const pal = S.p;
      const proj = d3proj();
      const path = geoPath(proj, c);
      // 바다
      const sea = c.createRadialGradient(cam.tx - cam.R * 0.3, cam.ty - cam.R * 0.35, cam.R * 0.05, cam.tx, cam.ty, cam.R);
      sea.addColorStop(0, pal.sea[0]);
      sea.addColorStop(0.7, pal.sea[1]);
      sea.addColorStop(1, pal.sea[2]);
      c.beginPath();
      c.arc(cam.tx, cam.ty, cam.R, 0, Math.PI * 2);
      c.fillStyle = sea;
      c.fill();
      // 경위선
      c.beginPath();
      path(GRATICULE);
      c.strokeStyle = rgba(pal.ink, pal.grid);
      c.lineWidth = 1;
      c.stroke();
      // 땅
      c.beginPath();
      path(LAND);
      c.fillStyle = pal.land;
      c.fill();
      c.strokeStyle = pal.coast;
      c.lineWidth = 0.8;
      c.stroke();
      // 길: 넓고 옅은 빛 → 가는 심
      c.lineCap = 'round';
      c.lineJoin = 'round';
      g.routes.forEach((r, k) => {
        c.strokeStyle = S.famGlow[r.fam];
        c.lineWidth = 14;
        c.stroke(lanes[k]);
        c.strokeStyle = S.famGlow2[r.fam];
        c.lineWidth = 5;
        c.stroke(lanes[k]);
        c.strokeStyle = S.famLane[r.fam];
        c.lineWidth = 1.6;
        c.stroke(lanes[k]);
      });
      // 권역 → 건설 자리 잇는 가는 선
      c.strokeStyle = S.ink18;
      c.lineWidth = 1;
      c.beginPath();
      g.regions.forEach((_, k) => {
        for (const s of siteXY[k]) {
          c.moveTo(regXY[k].x, regXY[k].y);
          c.lineTo(s.x, s.y);
        }
      });
      c.stroke();
      // 지나는 권역 · 지킬 권역
      g.regions.forEach((r, k) => {
        const { x, y } = regXY[k];
        if (r.target) {
          c.beginPath();
          c.arc(x, y, 15, 0, Math.PI * 2);
          c.fillStyle = S.hum12;
          c.fill();
          c.lineWidth = 1.5;
          c.strokeStyle = S.hum70;
          c.stroke();
          c.beginPath();
          c.arc(x, y, 6.5, 0, Math.PI * 2);
          c.fillStyle = S.hum;
          c.fill();
        } else {
          c.beginPath();
          c.arc(x, y, 4.5, 0, Math.PI * 2);
          c.fillStyle = S.base70;
          c.fill();
          c.lineWidth = 1.4;
          c.strokeStyle = S.ink45;
          c.stroke();
        }
      });
      // 이름: 발원과 지킬 권역만
      c.font = FONT_LABEL;
      c.textAlign = 'center';
      c.textBaseline = 'top';
      c.lineJoin = 'round';
      const label = (text: string, x: number, y: number, fill: string): void => {
        c.lineWidth = 3.5;
        c.strokeStyle = S.base90;
        c.strokeText(text, x, y);
        c.fillStyle = fill;
        c.fillText(text, x, y);
      };
      for (const l of labels) label(l.text, l.x, l.y, l.src < 0 ? S.hum : S.famBody[g.srcFam[l.src]]);
    };
    const srcLabelUp = (k: number): boolean => (srcDir[k]?.y ?? 0) > 0.3;

    /**
     * 이름표 자리 (카메라가 바뀔 때, 글꼴이 늦게 왔을 때).
     * 발원: 길이 아래로 나가면 이름을 위에, 아니면 아래에.
     * 지킬 권역: 곁에서 건설 자리 · 다른 권역 · 발원 · 앞의 이름표와 덜 겹치고 빈 곳(area) 안에 드는 곳 (아래 → 위 → 오른쪽 → 왼쪽 순).
     * 점이 빈 곳 안에 있으면 이름표도 그 안으로 (없으면 화면 안으로) 당긴다: 좁은 화면의 오른쪽 끝에서 '서아시아' 가 잘렸다.
     */
    const placeLabels = (): void => {
      const g = geo;
      labels = [];
      if (!g) return;
      const c = cctx;
      c.font = FONT_LABEL;
      const ax0 = area.x;
      const ax1 = area.x + area.w;
      const ay0 = area.y;
      const ay1 = area.y + area.h;
      const pullIn = (p: Pt, x: number, hw: number): number => {
        const inArea = p.x >= ax0 && p.x <= ax1 && p.y >= ay0 && p.y <= ay1;
        const onScreen = p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H;
        // 화면 밖의 점(확대했을 때)은 그대로 둔다: 이름만 화면 가장자리에 남지 않게
        if (!inArea && !onScreen) return x;
        const lo = (inArea ? ax0 : 0) + hw + 2;
        const hi = (inArea ? ax1 : W) - hw - 2;
        return lo > hi ? x : Math.max(lo, Math.min(hi, x));
      };
      const fitY = (y: number): number => Math.max(2, Math.min(H - LABEL_H - 2, y));
      g.sources.forEach((s, k) => {
        const p = srcXY[k];
        const hw = c.measureText(s.name).width / 2 + 3;
        const ly = srcLabelUp(k) ? p.y - 30 : p.y + 15;
        labels.push({ text: s.name, x: pullIn(p, p.x, hw), y: fitY(ly), hw, src: k });
      });
      g.regions.forEach((r, k) => {
        if (!r.target) return;
        const p = regXY[k];
        const { x: cx, y: cy } = p;
        const hw = c.measureText(r.name).width / 2 + 3;
        const spots = [
          { x: cx, y: cy + 18 },
          { x: cx, y: cy - 33 },
          { x: cx + 20 + hw, y: cy - 7 },
          { x: cx - 20 - hw, y: cy - 7 },
        ];
        const cost = (lx: number, ly: number): number => {
          let n = 0;
          const hit = (q: Pt, rad: number): void => {
            if (q.x + rad > lx - hw && q.x - rad < lx + hw && q.y + rad > ly && q.y - rad < ly + LABEL_H) n++;
          };
          for (const list of siteXY) for (const s of list) hit(s, 13);
          regXY.forEach((q, j) => j !== k && hit(q, 8));
          for (const q of srcXY) hit(q, 8);
          for (const l of labels) if (l.x + l.hw > lx - hw && l.x - l.hw < lx + hw && l.y + LABEL_H > ly && l.y < ly + LABEL_H) n++;
          // 빈 곳 밖(화면 끝 · 머리 표시 · 손패 아래)으로 6px 넘게 나가면 겹침 몇 개보다 나쁘다
          if (lx - hw < ax0 - 6 || lx + hw > ax1 + 6 || ly < ay0 - 6 || ly + LABEL_H > ay1 + 6) n += 4;
          return n;
        };
        let best = spots[0];
        let bc = Infinity;
        for (const s of spots) {
          const n = cost(s.x, s.y);
          if (n < bc) {
            bc = n;
            best = s;
          }
        }
        labels.push({ text: r.name, x: pullIn(p, best.x, hw), y: fitY(best.y), hw, src: -1 });
      });
    };

    // ───── 틱마다: 위협·수호자 찍기 ─────
    const snapshot = (w: DefWorld): void => {
      stamp++;
      const views = enemyViews(w, 0);
      live.length = 0;
      for (const v of views) {
        let m = byUid.get(v.uid);
        if (!m) {
          m = spare.pop() ?? ({} as Mob);
          m.uid = v.uid;
          m.fam = geo!.famOf(v.kind);
          m.boss = v.boss;
          m.big = v.big;
          m.la1 = v.lat;
          m.lo1 = v.lon;
          m.ang = 0;
          byUid.set(v.uid, m);
          mobs.push(m);
        }
        m.la0 = m.la1;
        m.lo0 = m.lo1;
        m.la1 = v.lat;
        // 경도가 ±180 을 넘으면 짧은 쪽으로 잇는다
        let lo = v.lon;
        if (lo - m.lo0 > 180) lo -= 360;
        else if (lo - m.lo0 < -180) lo += 360;
        m.lo1 = lo;
        m.hp = v.hp;
        m.flags = (v.held ? F_HELD : 0) | (v.stunned ? F_STUN : 0) | (v.sealed ? F_SEAL : 0) | (v.marked ? F_MARK : 0) | (v.revealed ? F_REVEAL : 0);
        m.stamp = stamp;
        reprojectMob(m);
        const dx = m.x1 - m.x0;
        const dy = m.y1 - m.y0;
        if (dx * dx + dy * dy > 0.04) m.ang = Math.atan2(dy, dx);
        live.push(m);
      }
      for (let i = mobs.length - 1; i >= 0; i--) {
        const m = mobs[i];
        if (m.stamp === stamp) continue;
        byUid.delete(m.uid);
        mobs[i] = mobs[mobs.length - 1];
        mobs.pop();
        spare.push(m);
      }
      const gv = guardianViews(w, 0);
      if (guards.length !== gv.length)
        guards = gv.map((g) => ({ id: g.id, la0: g.lat, lo0: g.lon, la1: g.lat, lo1: g.lon, x0: 0, y0: 0, x1: 0, y1: 0, away: false, aura: 0, dest: -1, via: -1 }));
      gv.forEach((g, k) => {
        const gd = guards[k];
        gd.la0 = gd.la1;
        gd.lo0 = gd.lo1;
        gd.la1 = g.lat;
        let lo = g.lon;
        if (lo - gd.lo0 > 180) lo -= 360;
        else if (lo - gd.lo0 < -180) lo += 360;
        gd.lo1 = lo;
        gd.away = g.away > 0;
        gd.aura = g.auraRange;
        gd.dest = g.dest ? g.dest.ri : -1;
        gd.via = g.via ? g.via.ri : -1;
        reprojectGuard(gd);
      });
      minCost = Infinity;
      for (const k of FACILITY_IDS) minCost = Math.min(minCost, stepCost(w, k, 1));
    };

    const resetWorld = (w: DefWorld): void => {
      world = w;
      fcWave = -1;
      fcChips = [];
      fcMarks = [];
      chipAt = [];
      if (!geo || geo.level !== w.cfg.level) {
        geo = buildGeo(w.cfg.level);
        fit();
      }
      for (const m of mobs) spare.push(m);
      mobs.length = 0;
      live.length = 0;
      byUid.clear();
      guards = [];
      for (const b of beams) b.t0 = -1e9;
      for (const r of rings) r.t0 = -1e9;
      for (const f of floats) f.t0 = -1e9;
      leakT = -1e9;
      snapshot(w);
      for (const m of live) {
        m.la0 = m.la1;
        m.lo0 = m.lo1;
        reprojectMob(m);
      }
    };

    // ───── 사건 → 효과 ─────
    const ring = (x: number, y: number, r0: number, r1: number, life: number, kind: Ring['kind']): void => {
      const o = rings[ri];
      ri = (ri + 1) % RING_N;
      o.t0 = nowMs;
      o.x = x;
      o.y = y;
      o.r0 = r0;
      o.r1 = r1;
      o.life = life;
      o.kind = kind;
    };
    const sitePt = (region: string, site: number): Pt | null => {
      const k = geo?.regionIndex[region];
      return k === undefined ? null : (siteXY[k]?.[site] ?? null);
    };
    // 사건은 그리기 바로 앞에 꺼내지므로 지난 프레임의 시각을 쓴다
    const onEvent = (e: DefEvent): void => {
      if (!geo) return;
      switch (e.type) {
        case 'fire': {
          const s = sitePt(e.region, e.site);
          if (!s || !project(e.lat, e.lon)) break;
          const b = beams[bi];
          bi = (bi + 1) % BEAM_N;
          b.t0 = nowMs;
          b.x0 = s.x;
          b.y0 = s.y;
          b.x1 = P.x;
          b.y1 = P.y;
          if (e.splash > 0) ring(P.x, P.y, 4, Math.max(14, cam.R * Math.sin(e.splash * RAD)), 420, 0);
          break;
        }
        case 'kill': {
          if (!project(e.lat, e.lon)) break;
          ring(P.x, P.y, 3, 16, 380, 0);
          if (e.bounty > 0) {
            const f = floats[fi];
            fi = (fi + 1) % FLOAT_N;
            f.t0 = nowMs;
            f.x = P.x;
            f.y = P.y - 8;
            f.text = plus(Math.round(e.bounty));
          }
          break;
        }
        case 'leak': {
          leakT = nowMs;
          const k = geo.regionIndex[e.region];
          if (k !== undefined) ring(regXY[k].x, regXY[k].y, 10, 46, 700, 2);
          break;
        }
        case 'jam': {
          const s = sitePt(e.region, e.site);
          if (s) ring(s.x, s.y, 8, 26, 600, 3);
          break;
        }
        case 'build':
        case 'upgrade': {
          const s = sitePt(e.region, e.site);
          if (s) ring(s.x, s.y, 10, 34, 520, 1);
          break;
        }
        case 'sell': {
          const s = sitePt(e.region, e.site);
          if (s) ring(s.x, s.y, 16, 6, 360, 1);
          break;
        }
        case 'skill': {
          const k = geo.regionIndex[e.region];
          if (k !== undefined) ring(regXY[k].x, regXY[k].y, 12, Math.max(60, cam.R * Math.sin(12 * RAD)), 800, 1);
          break;
        }
        case 'bossPhase':
        case 'card': {
          const m = byUid.get(e.uid);
          if (m) ring(m.x1, m.y1, 10, 48, 700, e.type === 'card' ? 1 : 2);
          break;
        }
        default:
          break;
      }
    };
    const offEvents = onDefEvent(onEvent);

    // ───── 매 프레임 ─────
    const drawMob = (m: Mob, x: number, y: number, s: number): void => {
      const c = ctx;
      const r = (m.boss ? 11 : m.big ? 7 : 4.6) * s;
      const dim = (m.flags & (F_STUN | F_SEAL)) !== 0;
      c.fillStyle = dim ? S.famDim[m.fam] : S.famBody[m.fam];
      c.beginPath();
      if (m.fam === 'bio') c.arc(x, y, r, 0, Math.PI * 2);
      else if (m.fam === 'ai') {
        c.moveTo(x, y - r * 1.15);
        c.lineTo(x + r * 1.15, y);
        c.lineTo(x, y + r * 1.15);
        c.lineTo(x - r * 1.15, y);
        c.closePath();
      } else {
        const a = m.ang;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const k = r * 1.25;
        c.moveTo(x + ca * k, y + sa * k);
        c.lineTo(x - ca * k * 0.7 - sa * k * 0.8, y - sa * k * 0.7 + ca * k * 0.8);
        c.lineTo(x - ca * k * 0.7 + sa * k * 0.8, y - sa * k * 0.7 - ca * k * 0.8);
        c.closePath();
      }
      c.fill();
      c.lineWidth = m.boss ? 2 : 1.2;
      c.strokeStyle = S.base90;
      c.stroke();
      if (m.boss) {
        c.beginPath();
        c.arc(x, y, r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * m.hp);
        c.lineWidth = 3;
        c.strokeStyle = S.famPulse[m.fam];
        c.stroke();
      } else if (m.hp < 0.995) {
        const w2 = Math.max(10, r * 2.6);
        c.fillStyle = S.ink18;
        c.fillRect(x - w2 / 2, y - r - 6, w2, 2.4);
        c.fillStyle = S.ink;
        c.fillRect(x - w2 / 2, y - r - 6, w2 * m.hp, 2.4);
      }
    };

    const glyph = (p: Path2D, x: number, y: number, size: number, stroke: string, lw: number): void => {
      const k = size / 24;
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * (x - size / 2), dpr * (y - size / 2));
      ctx.lineWidth = lw / k;
      ctx.strokeStyle = stroke;
      ctx.stroke(p);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    /** 건설 자리의 참 위치를 중심으로 한 사거리 원 (도) */
    const ringPath = (s: MapSel, range: number): Path2D | null => {
      const at = geo?.regions[s.ri]?.sites[s.si];
      const d = at ? geoPath(d3proj())(geoCircle().center([at.lon, at.lat]).radius(range).precision(3)()) : null;
      return d ? new Path2D(d) : null;
    };

    /**
     * 반경 rho 도의 작은 원(수호자 주변 효과)을 지금 경로로 만든다. 정사영에서 작은 원은 타원이 된다:
     * 중심은 원판 가운데 쪽으로 cos(rho) 만큼, 긴 반지름 R·sin(rho), 원판 가운데를 향한 짧은 반지름은 그 × 깊이.
     * 원이 모두 뒷면이면 false.
     */
    const auraPath = (c: CanvasRenderingContext2D, lat: number, lon: number, rho: number): boolean => {
      const g = geo!;
      const f = lat * RAD;
      const dl = (lon - g.lon0) * RAD;
      const cf = Math.cos(f);
      const sf = Math.sin(f);
      const cd = Math.cos(dl);
      const ex = cf * Math.sin(dl);
      const ey = g.s0 * cf * cd - g.c0 * sf;
      const depth = g.s0 * sf + g.c0 * cf * cd;
      const sr = Math.sin(rho * RAD);
      if (rho <= 0 || depth < -sr) return false;
      const cr = Math.cos(rho * RAD);
      c.beginPath();
      c.ellipse(cam.tx + cam.R * cr * ex, cam.ty + cam.R * cr * ey, Math.max(0.5, cam.R * sr * Math.abs(depth)), cam.R * sr, Math.atan2(ey, ex), 0, Math.PI * 2);
      return true;
    };

    const VA = [0, 0, 0];
    const VB = [0, 0, 0];
    const unit = (lat: number, lon: number, o: number[]): void => {
      const f = lat * RAD;
      const l = lon * RAD;
      const cf = Math.cos(f);
      o[0] = cf * Math.cos(l);
      o[1] = cf * Math.sin(l);
      o[2] = Math.sin(f);
    };
    /** 대원을 따라 (la0, lo0) → (la1, lo1) 을 지금 경로에 잇는다 (3도마다 한 점, 첫 점은 이미 찍었다고 본다) */
    const arcTo = (c: CanvasRenderingContext2D, la0: number, lo0: number, la1: number, lo1: number): void => {
      unit(la0, lo0, VA);
      unit(la1, lo1, VB);
      const om = Math.acos(Math.max(-1, Math.min(1, VA[0] * VB[0] + VA[1] * VB[1] + VA[2] * VB[2])));
      const so = Math.sin(om);
      const n = Math.max(1, Math.ceil(om / (3 * RAD)));
      for (let q = 1; q <= n; q++) {
        const u = q / n;
        const k0 = so < 1e-6 ? 1 - u : Math.sin((1 - u) * om) / so;
        const k1 = so < 1e-6 ? u : Math.sin(u * om) / so;
        projectV(k0 * VA[0] + k1 * VB[0], k0 * VA[1] + k1 * VB[1], k0 * VA[2] + k1 * VB[2]);
        c.lineTo(P.x, P.y);
      }
    };

    /** 나아가는 쪽 (dx, dy) 을 가리키는 꺾쇠 하나를 지금 경로에 더한다 */
    const chevron = (c: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, s: number): void => {
      c.moveTo(x - dx * s * 0.55 - dy * s, y - dy * s * 0.55 + dx * s);
      c.lineTo(x + dx * s * 0.6, y + dy * s * 0.6);
      c.lineTo(x - dx * s * 0.55 + dy * s, y - dy * s * 0.55 - dx * s);
    };

    /** (x, y) 에서 가장 가까운 권역 (HIT_REGION 안, 없으면 -1) */
    const nearRegion = (x: number, y: number): number => {
      let best = -1;
      let bd = HIT_REGION;
      regXY.forEach((r, k) => {
        const d = Math.hypot(r.x - x, r.y - y);
        if (d < bd) {
          bd = d;
          best = k;
        }
      });
      return best;
    };

    const draw = (now: number, ticks: number): void => {
      nowMs = now;
      const w = D.world;
      if (!w) return;
      if (w !== world) resetWorld(w);
      if (!geo) return;
      if (Settings.theme !== theme) {
        theme = Settings.theme;
        S = stylesOf(PAL[theme]);
        needCache = true;
      }
      if (ticks > 0) snapshot(w);
      if (w.waves.started !== fcWave) refreshForecast(w);
      if (needCache) paintCache();
      const g = geo;
      const c = ctx;
      const p = paths();
      const t = now / 1000;
      const props = pr.current;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, cv.width, cv.height);
      c.drawImage(cache, 0, 0);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const zoom = Math.min(1.5, Math.max(1, cam.R / base.R));
      const a = alphaOf(w);
      const showFc = w.waves.nextIn > 0 && !w.ended;

      // 길 위를 흐르는 점선 (발원 → 목표)
      c.lineCap = 'round';
      c.setLineDash([2.5, 15]);
      c.lineDashOffset = still ? 0 : -t * 22;
      c.lineWidth = 2.2;
      g.routes.forEach((r, k) => {
        c.strokeStyle = S.famLane[r.fam];
        c.stroke(lanes[k]);
      });
      c.setLineDash([]);

      // 고른 자리의 사거리 (참 위치). 강화하면 쓸 사거리는 그 위에 금색 점선으로
      const sel = props.sel;
      if (sel && props.range > 0) {
        if (rk.ri !== sel.ri || rk.si !== sel.si || rk.range !== props.range || rk.cam !== camVer) {
          rk.ri = sel.ri;
          rk.si = sel.si;
          rk.range = props.range;
          rk.cam = camVer;
          rangePath = ringPath(sel, props.range);
        }
        if (rangePath) {
          c.fillStyle = S.hum06;
          c.fill(rangePath);
          c.setLineDash([5, 5]);
          c.lineWidth = 1.5;
          c.strokeStyle = S.hum70;
          c.stroke(rangePath);
          c.setLineDash([]);
        }
      }
      if (sel && props.next > 0) {
        if (nk.ri !== sel.ri || nk.si !== sel.si || nk.range !== props.next || nk.cam !== camVer) {
          nk.ri = sel.ri;
          nk.si = sel.si;
          nk.range = props.next;
          nk.cam = camVer;
          nextPath = ringPath(sel, props.next);
        }
        if (nextPath) {
          c.setLineDash([1, 5]);
          c.lineWidth = 2.4;
          c.strokeStyle = S.gold;
          c.stroke(nextPath);
          c.setLineDash([]);
        }
      }
      // 사거리 원의 중심 (자리의 참 위치). 좁은 화면에서는 누르기 좋게 자리 표시를 옆으로 밀어 두었으므로 잇는 선을 긋는다
      if (sel && (props.range > 0 || props.next > 0)) {
        const at = g.regions[sel.ri]?.sites[sel.si];
        const icon = siteXY[sel.ri]?.[sel.si];
        if (at && icon && project(at.lat, at.lon)) {
          const ax = P.x;
          const ay = P.y;
          if (Math.hypot(ax - icon.x, ay - icon.y) > 4) {
            c.beginPath();
            c.moveTo(ax, ay);
            c.lineTo(icon.x, icon.y);
            c.lineWidth = 1.5;
            c.strokeStyle = S.hum70;
            c.stroke();
          }
          c.beginPath();
          c.arc(ax, ay, 4.5, 0, Math.PI * 2);
          c.fillStyle = S.base90;
          c.fill();
          c.lineWidth = 2;
          c.strokeStyle = S.hum;
          c.stroke();
        }
      }

      // 수호자 주변 효과 (참 크기, 원판 밖은 자른다). 고른 수호자는 테두리를 긋는다
      const mg = props.moving !== null ? guards[props.moving] : undefined;
      const hk = mg && hover ? nearRegion(hover.x, hover.y) : -1;
      c.save();
      c.beginPath();
      c.arc(cam.tx, cam.ty, cam.R, 0, Math.PI * 2);
      c.clip();
      guards.forEach((gd, k) => {
        const la = gd.la0 + (gd.la1 - gd.la0) * a;
        const lo = gd.lo0 + (gd.lo1 - gd.lo0) * a;
        // 손발이 묶인 동안에는 주변 효과가 꺼진다
        if (gd.away || !auraPath(c, la, lo, gd.aura)) return;
        const picked = props.moving === k;
        c.fillStyle = picked ? S.hum12 : S.hum06;
        c.fill();
        if (picked) {
          c.setLineDash([5, 5]);
          c.lineWidth = 1.5;
          c.strokeStyle = S.hum70;
          c.stroke();
          c.setLineDash([]);
        }
      });
      // 옮길 곳 미리 보기 (마우스가 권역 위에 있을 때): 그곳에 내려놓으면 주변 효과가 닿을 곳
      if (mg && hk >= 0 && auraPath(c, g.regions[hk].lat, g.regions[hk].lon, mg.aura)) {
        c.fillStyle = S.hum06;
        c.fill();
        c.setLineDash([3, 4]);
        c.lineWidth = 1.5;
        c.strokeStyle = S.hum35;
        c.stroke();
        c.setLineDash([]);
      }
      c.restore();

      // 수호자가 가는 곳: 대원을 따라 점선, 가는 권역에 고리 (옮길 곳을 미리 볼 때도 같은 모양)
      c.lineCap = 'round';
      for (const gd of guards) {
        const preview = mg === gd && hk >= 0;
        const to = preview ? hk : gd.dest;
        if (to < 0 || !g.regions[to]) continue;
        const la = gd.la0 + (gd.la1 - gd.la0) * a;
        const lo = gd.lo0 + (gd.lo1 - gd.lo0) * a;
        c.beginPath();
        c.moveTo(gd.x0 + (gd.x1 - gd.x0) * a, gd.y0 + (gd.y1 - gd.y0) * a);
        let fla = la;
        let flo = lo;
        const via = !preview && gd.via >= 0 ? g.regions[gd.via] : undefined;
        if (via) {
          arcTo(c, fla, flo, via.lat, via.lon);
          fla = via.lat;
          flo = via.lon;
        }
        arcTo(c, fla, flo, g.regions[to].lat, g.regions[to].lon);
        c.setLineDash([4, 5]);
        c.lineWidth = 1.8;
        c.strokeStyle = gd.away ? S.ink30 : preview ? S.hum35 : S.hum70;
        c.stroke();
        c.setLineDash([]);
        const q = regXY[to];
        c.beginPath();
        c.arc(q.x, q.y, 10, 0, Math.PI * 2);
        c.lineWidth = 2;
        c.strokeStyle = gd.away ? S.ink45 : preview ? S.hum70 : S.hum;
        c.stroke();
      }

      // 발원: 맥박
      const spawning = w.waves.queue.length > 0;
      srcXY.forEach((s, k) => {
        const fam = g.srcFam[k];
        const period = spawning ? 1.1 : 2.2;
        for (let j = 0; j < 2; j++) {
          const ph = still ? 0.35 : (t / period + j * 0.5) % 1;
          c.globalAlpha = (1 - ph) * (spawning ? 0.75 : 0.45);
          c.beginPath();
          c.arc(s.x, s.y, 7 + ph * 20, 0, Math.PI * 2);
          c.lineWidth = 1.6;
          c.strokeStyle = S.famPulse[fam];
          c.stroke();
        }
        c.globalAlpha = 1;
        c.beginPath();
        c.arc(s.x, s.y, 6, 0, Math.PI * 2);
        c.fillStyle = S.famBody[fam];
        c.fill();
        c.lineWidth = 2;
        c.strokeStyle = S.base90;
        c.stroke();
      });

      // 다음 웨이브가 올 길: 갈림목을 지난 곳에 작은 꺾쇠 (보스가 오는 길은 둘). 천천히 숨 쉬듯 밝아진다
      if (showFc) {
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.globalAlpha = still ? 1 : 0.6 + 0.4 * (0.5 + 0.5 * Math.sin(t * 3.2));
        for (const m of fcMarks) {
          if (!m.vis) continue;
          const n = m.boss ? 2 : 1;
          const s = m.boss ? 6.5 : 6;
          c.beginPath();
          for (let q = 0; q < n; q++) {
            const off = (q - (n - 1) / 2) * 7;
            chevron(c, m.x + m.dx * off, m.y + m.dy * off, m.dx, m.dy, s);
          }
          c.lineWidth = 5.5;
          c.strokeStyle = S.base90;
          c.stroke();
          c.lineWidth = 2.6;
          c.strokeStyle = S.famBody[m.fam];
          c.stroke();
        }
        c.globalAlpha = 1;
      }

      // 수호자를 옮기는 중: 권역마다 누를 곳
      if (props.moving !== null) {
        const ph = still ? 0.5 : (Math.sin(t * 4) + 1) / 2;
        c.lineWidth = 2;
        c.strokeStyle = S.hum;
        c.globalAlpha = 0.45 + ph * 0.45;
        for (const r of regXY) {
          c.beginPath();
          c.arc(r.x, r.y, 19, 0, Math.PI * 2);
          c.stroke();
        }
        c.globalAlpha = 1;
      }

      // 건설 자리
      const budget = w.budget;
      const afford = budget >= minCost;
      for (let k = 0; k < siteXY.length; k++) {
        const sites = siteXY[k];
        const reg = w.regions[k];
        for (let j = 0; j < sites.length; j++) {
          const { x, y } = sites[j];
          const f = reg?.sites[j] ?? null;
          const isSel = !!sel && sel.ri === k && sel.si === j;
          if (!f) {
            c.beginPath();
            c.arc(x, y, 11, 0, Math.PI * 2);
            c.fillStyle = S.base70;
            c.fill();
            c.setLineDash([3.5, 3]);
            c.lineWidth = 1.6;
            c.strokeStyle = afford ? S.hum70 : S.ink30;
            c.stroke();
            c.setLineDash([]);
            c.beginPath();
            c.moveTo(x - 4, y);
            c.lineTo(x + 4, y);
            c.moveTo(x, y - 4);
            c.lineTo(x, y + 4);
            c.lineWidth = 1.8;
            c.strokeStyle = afford ? S.hum : S.ink45;
            c.stroke();
            if (afford && !still) {
              const ph = (t * 0.6 + k * 0.17 + j * 0.31) % 1;
              c.globalAlpha = (1 - ph) * 0.35;
              c.beginPath();
              c.arc(x, y, 11 + ph * 7, 0, Math.PI * 2);
              c.lineWidth = 1.2;
              c.strokeStyle = S.hum;
              c.stroke();
              c.globalAlpha = 1;
            }
          } else {
            const stun = f.stun > 0;
            c.beginPath();
            c.arc(x, y, 13, 0, Math.PI * 2);
            c.fillStyle = S.base90;
            c.fill();
            c.lineWidth = 1.4 + f.level * 0.5;
            c.strokeStyle = stun ? S.ink30 : f.level === 3 ? S.gold : S.hum;
            c.stroke();
            glyph(p.fac[f.kind], x, y, 15, stun ? S.ink45 : S.ink, 2);
            // 단계 점
            c.fillStyle = stun ? S.ink30 : S.hum;
            for (let q = 0; q < f.level; q++) {
              c.beginPath();
              c.arc(x + (q - (f.level - 1) / 2) * 5.5, y + 18, 1.8, 0, Math.PI * 2);
              c.fill();
            }
            if (stun && !still) {
              c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 10);
              c.beginPath();
              c.arc(x, y, 16, 0, Math.PI * 2);
              c.lineWidth = 1.2;
              c.setLineDash([2, 3]);
              c.strokeStyle = S.bad;
              c.stroke();
              c.setLineDash([]);
              c.globalAlpha = 1;
            }
          }
          if (isSel) {
            c.beginPath();
            c.arc(x, y, 18, 0, Math.PI * 2);
            c.lineWidth = 2.2;
            c.strokeStyle = S.gold;
            c.stroke();
          }
        }
      }

      // 위협: 지난 틱 → 이번 틱 사이를 잇는다
      for (const m of live) {
        if (!m.vis) continue;
        const x = m.x0 + (m.x1 - m.x0) * a;
        const y = m.y0 + (m.y1 - m.y0) * a;
        drawMob(m, x, y, zoom);
      }
      // 덧그림 (붙잡힘 · 표시 · 드러남)을 한꺼번에
      c.lineWidth = 1.4;
      for (const m of live) {
        if (!m.vis || !(m.flags & (F_HELD | F_MARK | F_REVEAL | F_SEAL))) continue;
        const x = m.x0 + (m.x1 - m.x0) * a;
        const y = m.y0 + (m.y1 - m.y0) * a;
        const r = (m.boss ? 11 : m.big ? 7 : 4.6) * zoom + 3.5;
        if (m.flags & F_HELD) {
          c.strokeStyle = S.hum;
          c.strokeRect(x - r, y - r, r * 2, r * 2);
        }
        if (m.flags & F_SEAL) {
          c.strokeStyle = S.ink70;
          c.beginPath();
          c.arc(x, y, r + 1.5, 0, Math.PI * 2);
          c.stroke();
        }
        if (m.flags & F_MARK) {
          c.strokeStyle = S.gold60;
          c.beginPath();
          c.arc(x, y, r, 0, Math.PI * 2);
          c.stroke();
        }
        if (m.flags & F_REVEAL) {
          c.setLineDash([2, 2.5]);
          c.strokeStyle = S.ink70;
          c.beginPath();
          c.arc(x, y, r + 3, 0, Math.PI * 2);
          c.stroke();
          c.setLineDash([]);
        }
      }

      // 수호자 (주변 효과는 위협 아래에 먼저 그렸다)
      guards.forEach((gd, k) => {
        const x = gd.x0 + (gd.x1 - gd.x0) * a;
        const y = gd.y0 + (gd.y1 - gd.y0) * a;
        const picked = props.moving === k;
        c.beginPath();
        c.arc(x, y, 14, 0, Math.PI * 2);
        c.fillStyle = S.base90;
        c.fill();
        if (gd.away) c.setLineDash([3, 3]);
        c.lineWidth = picked ? 3 : 2;
        c.strokeStyle = gd.away ? S.ink45 : picked ? S.gold : S.hum;
        c.stroke();
        c.setLineDash([]);
        glyph(p.guard[gd.id], x, y, 16, gd.away ? S.ink45 : S.hum, 2);
      });

      // 효과: 사격선
      c.lineWidth = 1.6;
      c.strokeStyle = S.hum;
      for (const b of beams) {
        const k = (now - b.t0) / BEAM_LIFE;
        if (k < 0 || k >= 1) continue;
        c.globalAlpha = 1 - k;
        c.beginPath();
        c.moveTo(b.x0, b.y0);
        c.lineTo(b.x1, b.y1);
        c.stroke();
        c.beginPath();
        c.arc(b.x1, b.y1, 2 + k * 5, 0, Math.PI * 2);
        c.stroke();
      }
      c.globalAlpha = 1;
      // 고리 (처치 · 짓기 · 놓침 · 멈춤)
      for (const o of rings) {
        const k = (now - o.t0) / o.life;
        if (k < 0 || k >= 1) continue;
        const e = 1 - (1 - k) * (1 - k);
        c.globalAlpha = (1 - k) * (o.kind === 0 ? 0.7 : 0.9);
        c.beginPath();
        c.arc(o.x, o.y, o.r0 + (o.r1 - o.r0) * e, 0, Math.PI * 2);
        c.lineWidth = o.kind === 2 ? 3 : 1.8;
        c.strokeStyle = o.kind === 0 ? S.gold : o.kind === 1 ? S.hum : o.kind === 2 ? S.bad : S.ink70;
        c.stroke();
      }
      c.globalAlpha = 1;
      // 떠오르는 '+N'
      c.font = FONT_NUM;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      for (const f of floats) {
        const k = (now - f.t0) / FLOAT_LIFE;
        if (k < 0 || k >= 1) continue;
        const y = f.y - 22 * (1 - (1 - k) * (1 - k));
        c.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
        c.lineWidth = 3;
        c.strokeStyle = S.base90;
        c.strokeText(f.text, f.x, y);
        c.fillStyle = S.gold;
        c.fillText(f.text, f.x, y);
      }
      c.globalAlpha = 1;

      // 다음 웨이브 예보 (발원 곁, 자리는 placeForecast 가 잰다)
      if (showFc) {
        c.font = FONT_CHIP;
        c.textAlign = 'left';
        c.textBaseline = 'middle';
        chipAt.forEach((at, k) => {
          const list = fcChips[k];
          if (!at || !list) return;
          list.forEach((gr, q) => {
            const y = at.y + q * (CHIP_H + 4);
            roundBox(c, at.x, y, gr.w, CHIP_H, 11);
            c.fillStyle = S.base90;
            c.fill();
            c.lineWidth = 1.2;
            c.strokeStyle = S.famDim[gr.fam];
            c.stroke();
            const gx = at.x + 12;
            const gy = y + CHIP_H / 2;
            const r = gr.boss ? 5.5 : gr.big ? 5 : 4;
            c.beginPath();
            if (gr.fam === 'bio') c.arc(gx, gy, r, 0, Math.PI * 2);
            else if (gr.fam === 'ai') {
              c.moveTo(gx, gy - r * 1.15);
              c.lineTo(gx + r * 1.15, gy);
              c.lineTo(gx, gy + r * 1.15);
              c.lineTo(gx - r * 1.15, gy);
              c.closePath();
            } else {
              c.moveTo(gx + r * 1.2, gy);
              c.lineTo(gx - r * 0.8, gy - r);
              c.lineTo(gx - r * 0.8, gy + r);
              c.closePath();
            }
            c.fillStyle = S.famBody[gr.fam];
            c.fill();
            c.fillStyle = S.ink;
            c.fillText(gr.text, gx + 9, gy + 0.5);
          });
        });
      }

      // 놓쳤을 때 가장자리가 붉게
      const lk = (now - leakT) / 650;
      if (lk >= 0 && lk < 1) {
        const grad = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.62);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, S.bad50);
        c.globalAlpha = 1 - lk;
        c.fillStyle = grad;
        c.fillRect(0, 0, W, H);
        c.globalAlpha = 1;
      }
    };

    // ───── 누르기 · 끌기 · 확대 ─────
    const pts = new Map<number, Pt>();
    let drag: null | { x: number; y: number; tx: number; ty: number; moved: boolean } = null;
    let pinch: null | { d: number; R: number; tx: number; ty: number; mx: number; my: number } = null;
    let wasPinch = false;

    const clampCam = (): void => {
      const k = cam.R / base.R;
      if (k < 1) {
        cam.R = base.R;
      } else if (k > 3) {
        const f = 3 / k;
        const cx = area.x + area.w / 2;
        const cy = area.y + area.h / 2;
        cam.tx = cx - (cx - cam.tx) * f;
        cam.ty = cy - (cy - cam.ty) * f;
        cam.R = base.R * 3;
      }
      // 맞춘 화면의 가운데가 화면 밖으로 나가지 않게
      const z = cam.R / base.R;
      const cx = area.x + area.w / 2;
      const cy = area.y + area.h / 2;
      const ox = cx - base.tx;
      const oy = cy - base.ty;
      const mx = area.w * 0.5 * z;
      const my = area.h * 0.5 * z;
      const wantX = cam.tx + ox * z;
      const wantY = cam.ty + oy * z;
      if (wantX < cx - mx) cam.tx += cx - mx - wantX;
      if (wantX > cx + mx) cam.tx -= wantX - (cx + mx);
      if (wantY < cy - my) cam.ty += cy - my - wantY;
      if (wantY > cy + my) cam.ty -= wantY - (cy + my);
    };

    const zoomAt = (k: number, x: number, y: number): void => {
      const R = Math.max(base.R, Math.min(base.R * 3, cam.R * k));
      const f = R / cam.R;
      cam.tx = x - (x - cam.tx) * f;
      cam.ty = y - (y - cam.ty) * f;
      cam.R = R;
      clampCam();
      camChanged(true);
    };

    const local = (e: { clientX: number; clientY: number }): Pt => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };

    const tap = (x: number, y: number): void => {
      const props = pr.current;
      if (!geo) return;
      if (props.moving !== null) {
        const best = nearRegion(x, y);
        if (best >= 0) props.onRegion(best);
        else props.onEmpty();
        return;
      }
      const a = world ? alphaOf(world) : 0;
      let gBest = -1;
      let gd = HIT_GUARD;
      guards.forEach((g, k) => {
        const d = Math.hypot(g.x0 + (g.x1 - g.x0) * a - x, g.y0 + (g.y1 - g.y0) * a - y);
        if (d < gd) {
          gd = d;
          gBest = k;
        }
      });
      let sk = -1;
      let sj = -1;
      let sd = HIT_SITE;
      for (let k = 0; k < siteXY.length; k++)
        for (let j = 0; j < siteXY[k].length; j++) {
          const d = Math.hypot(siteXY[k][j].x - x, siteXY[k][j].y - y);
          if (d < sd) {
            sd = d;
            sk = k;
            sj = j;
          }
        }
      // 수호자와 자리가 겹치면 더 가까운 쪽
      if (gBest >= 0 && (sk < 0 || gd <= sd)) {
        props.onGuardian(gBest);
        return;
      }
      if (sk >= 0) {
        props.onSite(sk, sj, { x: siteXY[sk][sj].x, y: siteXY[sk][sj].y });
        return;
      }
      props.onEmpty();
    };

    const onDown = (e: PointerEvent): void => {
      cv.setPointerCapture?.(e.pointerId);
      const p = local(e);
      pts.set(e.pointerId, p);
      if (pts.size === 1) {
        drag = { x: p.x, y: p.y, tx: cam.tx, ty: cam.ty, moved: false };
        wasPinch = false;
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, R: cam.R, tx: cam.tx, ty: cam.ty, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
        wasPinch = true;
        drag = null;
      }
    };
    const onMove = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse' && pts.size === 0) hover = local(e);
      if (!pts.has(e.pointerId)) return;
      const p = local(e);
      pts.set(e.pointerId, p);
      if (pinch && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        const R = Math.max(base.R, Math.min(base.R * 3, pinch.R * (d / pinch.d)));
        const f = R / pinch.R;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        cam.R = R;
        cam.tx = mx - (pinch.mx - pinch.tx) * f;
        cam.ty = my - (pinch.my - pinch.ty) * f;
        clampCam();
        camChanged(true);
        return;
      }
      if (!drag) return;
      const dx = p.x - drag.x;
      const dy = p.y - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < DRAG_PX) return;
      // 맞춘 화면 그대로면 끌어도 움직이지 않는다 (누르기와 다투지 않게)
      if (cam.R <= base.R * 1.01) {
        drag.moved = true;
        return;
      }
      drag.moved = true;
      cam.tx = drag.tx + dx;
      cam.ty = drag.ty + dy;
      clampCam();
      camChanged(true);
    };
    const onUp = (e: PointerEvent): void => {
      if (!pts.has(e.pointerId)) return;
      const p = local(e);
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 0) {
        if (drag && !drag.moved && !wasPinch && e.type === 'pointerup') tap(p.x, p.y);
        drag = null;
      }
    };
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      const p = local(e);
      zoomAt(Math.exp(-e.deltaY * 0.0016), p.x, p.y);
    };
    const onLeave = (): void => {
      hover = null;
    };
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('pointerleave', onLeave);
    cv.addEventListener('wheel', onWheel, { passive: false });

    api.current = {
      fit: () => {
        fit();
        pr.current.onCamera();
      },
      siteXY: (r, s) => {
        const p = siteXY[r]?.[s];
        return p ? { x: p.x, y: p.y } : null;
      },
      regionXY: (r) => {
        const p = regXY[r];
        return p ? { x: p.x, y: p.y } : null;
      },
      sourceMid: () => {
        if (!srcXY.length) return null;
        let x = 0;
        let y = 0;
        for (const s of srcXY) {
          x += s.x;
          y += s.y;
        }
        return { x: x / srcXY.length, y: y / srcXY.length };
      },
      obstacles: () => {
        const hard: MapBox[] = [];
        const soft: MapBox[] = [];
        const w = D.world;
        if (!geo || !w) return { hard, soft };
        if (w === world && w.waves.started !== fcWave) refreshForecast(w);
        const sq = (p: Pt, r: number): MapBox => ({ x: p.x - r, y: p.y - r, w: r * 2, h: r * 2 });
        for (const list of siteXY) for (const s of list) hard.push(sq(s, HIT_SITE));
        for (const r of regXY) hard.push(sq(r, HIT_GUARD));
        for (const s of srcXY) soft.push(sq(s, 27));
        for (const l of labels) soft.push({ x: l.x - l.hw, y: l.y, w: l.hw * 2, h: LABEL_H });
        if (w.waves.nextIn > 0 && !w.ended) {
          for (const b of chipAt) if (b) soft.push({ ...b });
          for (const m of fcMarks) if (m.vis) soft.push(sq(m, 10));
        }
        return { hard, soft };
      },
      rangeBox: (ri, si, deg) => {
        const g = geo;
        const at = g?.regions[ri]?.sites[si];
        if (!g || !at || !(deg > 0)) return null;
        // auraPath 와 같은 식: 원의 중심은 원판 가운데 쪽으로 cos(deg) 만큼 들어오고, 긴 반지름은 R·sin(deg)
        const f = at.lat * RAD;
        const dl = (at.lon - g.lon0) * RAD;
        const cf = Math.cos(f);
        const ex = cf * Math.sin(dl);
        const ey = g.s0 * cf * Math.cos(dl) - g.c0 * Math.sin(f);
        const cr = Math.cos(deg * RAD);
        const r = cam.R * Math.sin(deg * RAD);
        const x = cam.tx + cam.R * cr * ex;
        const y = cam.ty + cam.R * cr * ey;
        return { x: x - r, y: y - r, w: 2 * r, h: 2 * r };
      },
    };

    // 개발용: 콘솔에서 화면 좌표를 들여다본다 (자리 간격 · 예보 자리 시험)
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__defMap = {
        api: api.current,
        state: () => ({ W, H, area, cam, base, geo, regXY, siteXY, srcXY, fcMarks, chipAt, guards, labels }),
        project: (lat: number, lon: number) => (geo && project(lat, lon) ? { x: P.x, y: P.y } : null),
      };
    }

    const ro = new ResizeObserver(() => resize());
    ro.observe(box);
    // 맞춰 넣을 빈 곳(.def-free)만 바뀌어도 (보스 막대 자리 등) 다시 잰다
    ro.observe(probe);
    resize();
    if (D.world) resetWorld(D.world);
    setDefDraw(draw);
    // 글꼴이 늦게 오면 이름표 너비가 바뀌므로 자리를 다시 재고 다시 그린다
    void document.fonts?.ready?.then(() => {
      if (api.current === null) return;
      placeLabels();
      placeForecast();
      needCache = true;
    });
    return () => {
      setDefDraw(null);
      offEvents();
      ro.disconnect();
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onUp);
      cv.removeEventListener('pointerleave', onLeave);
      cv.removeEventListener('wheel', onWheel);
      api.current = null;
      if (import.meta.env.DEV) delete (window as unknown as Record<string, unknown>).__defMap;
    };
  }, []);

  return (
    <div className="def-map" ref={wrap}>
      <canvas ref={canvas} className="def-canvas" onContextMenu={(e) => e.preventDefault()} />
      <div className="def-free" ref={free} aria-hidden="true" />
      {offFit && (
        <button className="def-fit icon-btn" onClick={() => api.current?.fit()} aria-label="지도 맞추기">
          <Icon name="fit" />
        </button>
      )}
    </div>
  );
});
