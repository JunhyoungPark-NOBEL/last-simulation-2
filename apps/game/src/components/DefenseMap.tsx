import { t as localize, useLocale } from '../i18n/locale';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { geoCircle, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import landTopo from 'world-atlas/land-110m.json';
import { COMBAT_UPGRADES, ENEMIES, FACILITY_IDS, HUD_TEXT, LEVEL, RADAR_RANGE_PER_CARD, TUNE, alphaOf, ctxOf, domeMaxOf, enemiesInView, forecast, guardianViews, levelMapView, stepCost } from '@lr/defense';
import type { CombatUpgradeId, DefEvent, DefWorld, EnemyId, FacilityId, GuardianId, LeaderEffectId, ThreatFamily } from '@lr/defense';
import { D, onDefEvent, setDefDraw } from '../defenseRun';
import { Settings } from '../settings';
import type { Theme } from '../settings';
import {
  CRACKS,
  GUARD_COLOR,
  NO_SKIN,
  P_COIN,
  P_GLOW,
  P_PLUS,
  P_RING,
  P_SHARD,
  P_SPARK,
  P_SQUARE,
  P_STAR,
  Particles,
  colorIndex,
  domeBody,
  drawEnemy,
  drawFacilityShot,
  drawShotContact,
  drawShotTrace,
  drawSupportShot,
  drawRelayLink,
  drawGuardMotif,
  fxStyle,
  effectPower,
  glow,
  readSkin,
  shotColor,
  shotStyle,
} from './battleFx';
import type { DomeStyle, FxColor, FxStyle, ShotStyle, Skin } from './battleFx';
import { FACILITY_UPGRADE, FIELD_INSTALL_MS, drawFieldInstall, drawFieldRank, fieldTint } from './fieldUpgradeFx';
import { Icon } from './Icons';
import { drawFieldStructure, nozzleLength, stationSignalY, vehiclePivot } from './fieldStructures';
import { MAP_REGIONS, angleDeg, checkpointDistance, checkpointForSite, checkpointLines, checkpointSite, facilityKey, levelGeo } from '@lr/defense';
import type { CheckpointLine } from '@lr/defense';
import { checkpointShoulder, drawCheckpointDrag, drawCheckpointLine } from './checkpointFx';
import { clearRoad, type RoadEdge } from './roadsideLayout';
import { drawTraceClock, drawWatchSignal, drawWatchedRoads, watchTint } from './watchFx';
import { sfx } from '../audio';

/*
 * 살아남기의 지도. 캔버스 하나에 정사영 지구를 그린다.
 * 움직이지 않는 것(바다·땅·길·권역)은 따로 그려 두고(cache), 매 프레임에는 위협·시설·효과만 얹는다.
 * 고리는 defenseRun 의 것 하나를 쓴다 (setDefDraw). 프레임마다 새 객체를 만들지 않도록 풀을 돌려 쓴다.
 * 연출 재료(낀 장비에 따른 탄 · 방어막 무늬 · 위협의 모양 · 입자)는 battleFx.ts 에 있다 (기획서/12_디자인_아트.md 5절).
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
const enemyRadius = (m: Mob, zoom: number): number => (m.boss ? 14 : m.big ? 9.2 : 6.5) * zoom;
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

type FieldAnchor = { at: 'site'; index: number; site: number } | { at: 'gate' | 'city' | 'source' | 'guardian' | 'enemy'; index: number };

function bonusTarget(id: CombatUpgradeId, kind: EnemyId, big: boolean): boolean {
  if (id === 'heavy') return big;
  return id === 'interceptor' && (ENEMIES[kind].traits.includes('split') || kind === 'bot' || kind === 'drone');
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
const F_TRACK = 32;
const F_THERMAL = 64;
const F_DETECTED = 128;

interface Mob {
  uid: number;
  kind: EnemyId;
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
  /** 마지막으로 맞은 때 (하얗게 번쩍) · 방어막에 튕긴 때와 그 자리 (잔상) */
  hitT: number;
  healthBeforeHit: number;
  healthChangedAt: number;
  acquiredAt: number;
  traceLeft: number;
  traceMax: number;
  holdLeft: number;
  holdMax: number;
  checkpointSlow: number;
  bumpT: number;
  bx: number;
  by: number;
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
  /** 파동의 위도·경도와 실제 광역 판정 반지름(도) */
  col: FxColor;
  splash: number;
  lat: number;
  lon: number;
  link: boolean;
  support: boolean;
  power: number;
  rank: number;
  targetBonus: CombatUpgradeId | null;
}

/** 지도 전체에 걸리는 큰 연출 (지도자 능력 · 웨이브 시작의 지휘 장비 · 수호자 기술) */
interface Big {
  t0: number;
  life: number;
  kind: LeaderEffectId | 'cmdBoard' | 'cmdCar' | 'cmdTablet' | 'cmdManual' | 'skillOrbit' | 'skillComm' | 'none';
  /** 권역 번호 (수호자 기술) */
  ri: number;
}
const BIG_N = 6;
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
  xp: number;
}

const BEAM_N = 40;
const RING_N = 28;
const FLOAT_N = 22;
/** 탄이 날아가는 시간 · 맞은 자리의 섬광까지 (ms). 피해는 규칙에서 이미 들어갔다: 그림만 짧게 늦는다 */
const SHOT_FLY = 110;
const BEAM_LIFE = 360;
const FLOAT_LIFE = 950;
/** 방어막 그림의 가장 작은 반지름 (px): 좁은 화면에서도 막이 읽히게 */
const DOME_MIN = 18;
/** 방어막이 막을 때 번쩍임 · 다시 찰 때 차오름 (ms) */
const DOME_HIT_MS = 420;
const DOME_UP_MS = 900;

/** '+N' 글자를 한 번만 만든다 */
const plusText: string[] = [];
const xpText = (n: number): string => (plusText[n] ??= `+${n} XP`);

// ───────── 컴포넌트 ─────────

export interface MapSel {
  ri: number;
  si: number;
  road?: number;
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
  rangeBox(ri: number, si: number, deg: number, road?: number): MapBox | null;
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
  onRoad: (ri: number, road: number, at: Pt) => void;
  onGuardian: (gi: number) => void;
  onRegion: (ri: number) => void;
  onEmpty: () => void;
  /** 카메라가 움직였다 (떠 있는 메뉴를 닫는다) */
  onCamera: () => void;
}

const reducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const DefenseMap = forwardRef<DefenseMapHandle, Props>(function DefenseMap(props, ref) {
  const locale = useLocale();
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
    rangeBox: (ri, si, deg, road) => api.current?.rangeBox(ri, si, deg, road) ?? null,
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
    /** 건설 자리의 참 위치 (사거리 · 훑기 연출의 중심) */
    let siteTru: Pt[][] = [];
    let srcXY: Pt[] = [];
    let srcDir: Pt[] = [];
    /** 이름표 (지킬 권역 · 발원): 글자 가운데 x, 위 y, 반너비 hw. src 는 발원 번호 (권역이면 -1). 자리는 placeLabels 가 잰다 */
    let labels: Array<{ text: string; x: number; y: number; hw: number; src: number }> = [];
    let lanes: Path2D[] = [];
    /** 사거리 원을 다시 만들지 정하는 열쇠 (지금 사거리 · 강화한 뒤의 사거리) */
    const rk = { ri: -1, si: -1, road: -1, range: 0, cam: -1 };
    const nk = { ri: -1, si: -1, road: -1, range: 0, cam: -1 };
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
    const beams: Beam[] = Array.from({ length: BEAM_N }, () => ({ t0: -1e9, x0: 0, y0: 0, x1: 0, y1: 0, col: 'teal' as FxColor, splash: 0, lat: 0, lon: 0, link: false, support: false, power: 0, rank: 0, targetBonus: null }));
    const rings: Ring[] = Array.from({ length: RING_N }, () => ({ t0: -1e9, life: 1, x: 0, y: 0, r0: 0, r1: 0, kind: 0 as const }));
    const floats: Floater[] = Array.from({ length: FLOAT_N }, () => ({ t0: -1e9, x: 0, y: 0, xp: 0 }));
    let bi = 0;
    let ri = 0;
    let fi = 0;
    const fieldUpgrades = new Map<CombatUpgradeId, number>();
    let lineRank = -1;
    let gateLines: CheckpointLine[] = [];
    let lineLevel = '';
    let roadScreenCam = -1;
    type RoadPad = CheckpointLine & Pt & { angle: number; dx: number; dy: number; side: number; markerOffset: number };
    let roadScreen: RoadPad[] = [];
    const roadFootprints = new Map<string, { path: Path2D; box: MapBox }>();
    const currentGateLines = (w: DefWorld): CheckpointLine[] => {
      const rank = fieldUpgrades.get('checkpoint') ?? 0;
      if (lineRank !== rank || lineLevel !== w.cfg.level) {
        lineLevel = w.cfg.level;
        lineRank = rank;
        gateLines = checkpointLines(levelGeo(w.cfg.level), rank);
        gates.clear();
        roadScreenCam = -1;
        rk.cam = nk.cam = -1;
      }
      return gateLines;
    };
    const roadSites = (w: DefWorld) => {
      const lines = currentGateLines(w);
      if (roadScreenCam !== camVer) {
        roadScreen = [];
        roadFootprints.clear();
        for (const line of lines) {
          if (!project(line.at.lat, line.at.lon)) continue;
          const x = P.x, y = P.y;
          if (!project(line.toward.lat, line.toward.lon)) continue;
          const angle = Math.atan2(P.y - y, P.x - x);
          const dx = Math.cos(angle), dy = Math.sin(angle);
          roadScreen.push({ ...line, x, y, angle, dx, dy, side: dx >= 0 ? -1 : 1, markerOffset: 8 });
        }
        // A fork can be only a finger-width across in portrait. Put each sign and booth on
        // the shoulder facing away from its neighbours while the barrier stays on its own lane.
        for (const pad of roadScreen) {
          const neighbours = roadScreen.filter(other => other !== pad && Math.hypot(other.x - pad.x, other.y - pad.y) < 52);
          if (!neighbours.length) continue;
          const clearance = (side: number) => {
            const x = pad.x - pad.dy * side * 20, y = pad.y + pad.dx * side * 20 - 5;
            return Math.min(...neighbours.map(q => Math.hypot(q.x - x, q.y - y)));
          };
          if (clearance(-pad.side) > clearance(pad.side) + 2) pad.side *= -1;
          pad.markerOffset = 14;
        }
        roadScreenCam = camVer;
      }
      return roadScreen;
    };
    // A checkpoint can only slow enemies travelling along this directed stretch of road.
    const roadFootprint = (key: number, range: number) => {
      if (!world || range <= 0) return null;
      const line = roadSites(world).find(pad => pad.key === key);
      if (!line) return null;
      const id = key + '/' + range;
      const cached = roadFootprints.get(id);
      if (cached) return cached;
      const from = MAP_REGIONS[line.from], to = MAP_REGIONS[line.to];
      const point = geoInterpolate([from.lon, from.lat], [to.lon, to.lat]);
      const length = angleDeg(from.v, to.v);
      if (length <= 0) return null;
      const stop = checkpointDistance(length, lineRank);
      const first = Math.max(0, stop - range), last = Math.min(length, stop + range);
      const steps = Math.max(1, Math.ceil((last - first) / 2));
      const path = new Path2D();
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, penDown = false;
      for (let i = 0; i <= steps; i++) {
        const [lon, lat] = point((first + (last - first) * i / steps) / length);
        if (!project(lat, lon)) { penDown = false; continue; }
        if (penDown) path.lineTo(P.x, P.y); else path.moveTo(P.x, P.y);
        penDown = true;
        x0 = Math.min(x0, P.x); y0 = Math.min(y0, P.y);
        x1 = Math.max(x1, P.x); y1 = Math.max(y1, P.y);
      }
      if (!Number.isFinite(x0)) return null;
      const result = { path, box: { x: x0 - 5, y: y0 - 5, w: x1 - x0 + 10, h: y1 - y0 + 10 } };
      roadFootprints.set(id, result);
      return result;
    };
    const selectedCenter = (s: MapSel) => s.road !== undefined && world
      ? currentGateLines(world).find(line => line.key === s.road)?.at : geo?.regions[s.ri]?.sites[s.si];
    const gateCounts = new Map<number, number>();
    const gates = new Map<number, { change: number; was: number; to: number }>();
    const teamworkLabel = localize('협공');
    const teamwork = { time: -1e9, lat: 0, lon: 0 };
    let fieldInstall: { id: CombatUpgradeId; time: number; anchors: FieldAnchor[] } | null = null;
    let leakT = -1e9;
    let nowMs = performance.now();

    // 낀 장비에 따른 연출 (판마다 읽는다) · 연출 색 · 입자 · 큰 연출
    let skin: Skin = NO_SKIN;
    let FX: FxStyle = fxStyle(theme);
    let shot: ShotStyle = 'beam';
    let dome: DomeStyle = 'glass';
    const parts = new Particles();
    parts.on = !still;
    const bigs: Big[] = Array.from({ length: BIG_N }, () => ({ t0: -1e9, life: 1, kind: 'none' as Big['kind'], ri: -1 }));
    let bgi = 0;
    /** 권역마다: 방어막이 막은 때 · 닿은 쪽 (라디안) · 다시 찬 때 */
    let domeHitT: number[] = [];
    let domeHitA: number[] = [];
    let domeUpT: number[] = [];
    /** Live spherical range, including temporary buffs. Offline sites are excluded. */
    const facRange = new Map<number, number>();
    const watchRanges = new Map<number, number>();
    const mounts = new Map<number, { aim: number; fired: number; follow: number; followAt: number }>();
    let watchRevision = 0;
    const watchRoads = { revision: -1, cam: -1, rank: -1, lanes: new Path2D(), coverage: new Path2D(), former: [] as Path2D[] };
    const signals: { at: number; key: number; uid: number; lat: number; lon: number; assisted: boolean }[] = [];
    // One contact per station at a time, at most two on the entire map.
    const signalContact = (key: number, uid: number, lat: number, lon: number, at: number, assisted: boolean): boolean => {
      const old = signals.find(s => s.key === key && at - s.at < 780);
      if (old) {
        if (old.uid === uid && assisted) {
          old.assisted = true;
          old.lat = lat; old.lon = lon;
        }
        return false;
      }
      if (signals.length >= 2) return false;
      signals.push({ key, uid, lat, lon, at, assisted });
      return true;
    };
    /** 회복 시설 연출의 다음 입자 시각 (열쇠 ri*4+si) */
    const recNext = new Map<number, number>();
    /** 큰 순간의 가장자리 빛 */
    let edgeT = -1e9;
    let edgeCol: FxColor = 'gold';
    const big = (kind: Big['kind'], life: number, ri = -1): void => {
      const b = bigs[bgi];
      bgi = (bgi + 1) % BIG_N;
      b.t0 = nowMs;
      b.life = life;
      b.kind = kind;
      b.ri = ri;
    };
    const edge = (col: FxColor): void => {
      if (still) return;
      edgeT = nowMs;
      edgeCol = col;
    };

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
      // Road pads stay on the simulated route. Move roadside touch targets out of their way.
      const g = geo!;
      for (const line of checkpointLines(levelGeo(g.level), fieldUpgrades.get('checkpoint') ?? 0)) {
        if (project(line.at.lat, line.at.lon)) fixed.push({ x: P.x, y: P.y, r: 42 });
      }
      const edges: RoadEdge[] = [];
      for (const route of g.routes) {
        let a: Pt | null = null;
        for (const [lat, lon] of route.pts) {
          if (!project(lat, lon)) { a = null; continue; }
          const b = { x: P.x, y: P.y };
          if (a) edges.push({ a, b });
          a = b;
        }
      }
      const nearby = flat.map(p => edges.filter(({ a, b }) =>
        p.x >= Math.min(a.x, b.x) - 100 && p.x <= Math.max(a.x, b.x) + 100 &&
        p.y >= Math.min(a.y, b.y) - 100 && p.y <= Math.max(a.y, b.y) + 100));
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
        for (let i = 0; i < flat.length; i++) {
          const a = flat[i];
          worst = Math.max(worst, clearRoad(a, nearby[i], 25));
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
      siteTru = g.regions.map((r) => r.sites.map((s) => (project(s.lat, s.lon), { x: P.x, y: P.y })));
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
        const hw = c.measureText(localize(s.name)).width / 2 + 3;
        const ly = srcLabelUp(k) ? p.y - 30 : p.y + 15;
        labels.push({ text: localize(s.name), x: pullIn(p, p.x, hw), y: fitY(ly), hw, src: k });
      });
      g.regions.forEach((r, k) => {
        if (!r.target) return;
        const p = regXY[k];
        const { x: cx, y: cy } = p;
        const hw = c.measureText(localize(r.name)).width / 2 + 3;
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
        labels.push({ text: localize(r.name), x: pullIn(p, best.x, hw), y: fitY(best.y), hw, src: -1 });
      });
    };

    // ───── 틱마다: 위협·수호자 찍기 ─────
    const snapshot = (w: DefWorld, restoring = false): void => {
      gateCounts.clear();
      stamp++;
      const context = ctxOf(w);
      const views = enemiesInView(context, 0);
      live.length = 0;
      for (const v of views) {
        let m = byUid.get(v.uid);
        if (!m) {
          m = spare.pop() ?? ({} as Mob);
          m.uid = v.uid;
          m.kind = v.kind;
          m.hitT = -1e9;
          m.healthBeforeHit = m.hp = v.hp;
          m.healthChangedAt = -1e9;
          m.flags = 0;
          m.acquiredAt = -1e9;
          m.traceLeft = m.traceMax = 0;
          m.holdLeft = m.holdMax = 0;
          m.bumpT = -1e9;
          m.bx = 0;
          m.by = 0;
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
        if (v.hp < m.hp) {
          const remaining = Math.max(0, Math.min(1, 1 - (nowMs - m.healthChangedAt - 120) / 230));
          m.healthBeforeHit = m.hp + (m.healthBeforeHit - m.hp) * remaining;
          m.healthChangedAt = Math.max(nowMs, m.hitT);
        } else if (v.hp > m.hp) m.healthBeforeHit = v.hp;
        m.hp = v.hp;
        const acquired = v.watchSource >= 0 && !(m.flags & F_DETECTED);
        if (acquired && !restoring) m.acquiredAt = nowMs;
        if (v.traceLeft > m.traceLeft || v.detected) m.traceMax = v.traceLeft;
        m.traceLeft = v.traceLeft;
        if (v.holdLeft > m.holdLeft) m.holdMax = v.holdLeft;
        m.holdLeft = v.holdLeft;
        m.checkpointSlow = v.checkpointSlow;
        if (v.gateLine >= 0) gateCounts.set(v.gateLine, (gateCounts.get(v.gateLine) ?? 0) + 1);
        m.flags = (v.held ? F_HELD : 0) | (v.stunned ? F_STUN : 0) | (v.sealed ? F_SEAL : 0) | (v.marked ? F_MARK : 0) | (v.revealed ? F_REVEAL : 0)
          | (v.tracked ? F_TRACK : 0) | (v.thermal ? F_THERMAL : 0) | (v.detected ? F_DETECTED : 0);
        m.stamp = stamp;
        reprojectMob(m);
        if (acquired && !restoring && m.vis && m.x1 >= 0 && m.x1 <= W && m.y1 >= 0 && m.y1 <= H) {
          if (signalContact(v.watchSource, v.uid, v.lat, v.lon, nowMs, false)) sfx('watchLock');
        }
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
      facRange.clear();
      for (const ref of context.fac) {
        if (!ref.ok || (ref.f.kind !== 'block' && ref.f.kind !== 'detect')) continue;
        const key = facilityKey(ref.ri, ref.si);
        facRange.set(key, ref.range);
        if (ref.f.kind === 'detect' && watchRanges.get(key) !== ref.range) {
          watchRanges.set(key, ref.range);
          watchRevision++;
        }
      }
      for (const key of watchRanges.keys()) {
        const ref = context.byKey.get(key);
        if (ref?.ok && ref.f.kind === 'detect') continue;
        watchRanges.delete(key);
        watchRevision++;
      }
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
      teamwork.time = -1e9;
      for (const b of bigs) b.t0 = -1e9;
      parts.clear();
      fieldUpgrades.clear();
      gates.clear();
      lineRank = -1;
      for (const id of w.combat.picked) fieldUpgrades.set(id, (fieldUpgrades.get(id) ?? 0) + 1);
      fieldInstall = null;
      leakT = -1e9;
      edgeT = -1e9;
      skin = readSkin(w.cfg.bonus);
      shot = shotStyle(skin);
      dome = fieldUpgrades.has('recharge') ? 'hex' : 'glass';
      domeHitT = w.regions.map(() => -1e9);
      domeHitA = w.regions.map(() => -Math.PI / 2);
      domeUpT = w.regions.map(() => -1e9);
      watchRanges.clear();
      watchRevision++;
      signals.length = 0;
      mounts.clear();
      recNext.clear();
      snapshot(w, true);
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
    const sitePt = (region: string, site: number, road?: number): Pt | null => {
      const k = geo?.regionIndex[region];
      if (k !== undefined && world && (road !== undefined || world.regions[k]?.sites[site]?.kind === 'block')) {
        const key = road ?? checkpointForSite(world, k, site)?.key;
        return roadSites(world).find(line => line.key === key) ?? null;
      }
      return k === undefined ? null : (siteXY[k]?.[site] ?? null);
    };
    /** 방어막의 화면 반지름 (px): 막에 닿는 거리(TUNE.domeR 도)를 투영한 크기, 좁은 화면에서는 DOME_MIN */
    const domePx = (): number => Math.max(DOME_MIN, cam.R * Math.sin(TUNE.domeR * RAD));
    const regionK = (region: string): number => geo?.regionIndex[region] ?? -1;
    /** 지도자 능력의 색 (가장자리 빛) */
    const LEADER_COLOR: Record<LeaderEffectId, FxColor> = {
      emergencyOrder: 'gold',
      budgetSurge: 'gold',
      trustSurge: 'teal',
      fastTrack: 'teal',
      globalSlow: 'frost',
      rally: 'warm',
      aiAudit: 'purple',
      relief: 'green',
    };
    /** 지킬 권역들의 화면 위치 */
    const targetsXY = (): Pt[] => (geo ? regXY.filter((_, k) => geo!.regions[k]?.target) : []);

    const fieldPoint = (anchor: FieldAnchor): Pt | undefined => {
      switch (anchor.at) {
        case 'gate': return world ? roadSites(world).find(line => line.key === anchor.index) : undefined;
        case 'site': return world ? sitePt(world.regions[anchor.index].id, anchor.site) ?? undefined : undefined;
        case 'city': return regXY[anchor.index];
        case 'source': return srcXY[anchor.index];
        case 'guardian': {
          const g = guards[anchor.index];
          return g && !g.away ? { x: g.x1, y: g.y1 } : undefined;
        }
        case 'enemy': {
          const m = byUid.get(anchor.index);
          return m?.vis ? { x: m.x1, y: m.y1 } : undefined;
        }
      }
    };

    const beginFieldInstall = (id: CombatUpgradeId, now: number): void => {
      if (!world || !geo) return;
      fieldUpgrades.set(id, world.combat.picked.filter(picked => picked === id).length);
      if (id === 'recharge') dome = 'hex';
      // Collected XP is already reflected in the new level. Keep its floating text off the installation cue.
      for (const f of floats) f.t0 = -1e9;
      const anchors: FieldAnchor[] = [];
      const kind = COMBAT_UPGRADES[id].facility;
      if (kind || id === 'insulation' || id === 'procurement') {
        world.regions.forEach((r, k) => r.sites.forEach((f, j) => {
          const affected = kind ? f?.kind === kind : id === 'insulation' ? !!f : !f || f.level < 3;
          if (!affected) return;
          if (f?.kind === 'block') {
            const line = checkpointForSite(world!, k, j);
            if (line) anchors.push({ at: 'gate', index: line.key });
          } else if (j < siteXY[k].length) anchors.push({ at: 'site', index: k, site: j });
        }));
      } else if (id === 'recharge' || id === 'repair') {
        geo.regions.forEach((r, k) => { if (r.target) anchors.push({ at: 'city', index: k }); });
      } else if (id === 'coordination') {
        guards.forEach((g, k) => { if (!g.away) anchors.push({ at: 'guardian', index: k }); });
      } else if (id === 'interceptor' || id === 'heavy') {
        for (const m of live) if (m.vis && bonusTarget(id, m.kind, m.big)) anchors.push({ at: 'enemy', index: m.uid });
        if (anchors.length === 0) {
          // A future upgrade should point to the next matching wave's real source, even between waves.
          const routes = new Set<number>();
          const matches = (kind: EnemyId) => bonusTarget(id, kind, ENEMIES[kind].traits.includes('big'));
          for (const e of world.waves.queue) if (matches(e.kind)) routes.add(e.route);
          for (const wave of LEVEL[world.cfg.level].waves.slice(world.waves.started)) {
            if (routes.size) break;
            for (const [enemy, , route] of wave.g) if (matches(enemy)) routes.add(route);
          }
          const sources = new Set(Array.from(routes, r => geo!.routes[r].src));
          for (const src of sources) anchors.push({ at: 'source', index: src });
        }
      }
      // In a crowded chapter, show one emblem and at most two secondary installation cues.
      const cx = area.x + area.w / 2, cy = area.y + area.h / 2;
      const distance = (anchor: FieldAnchor) => {
        const p = fieldPoint(anchor);
        return p ? Math.hypot(p.x - cx, p.y - cy) : Infinity;
      };
      anchors.sort((a, b) => distance(a) - distance(b));
      fieldInstall = { id, time: now, anchors: anchors.slice(0, 3) };
    };

    // 사건은 그리기 바로 앞에 꺼내지므로 지난 프레임의 시각을 쓴다
    const onEvent = (e: DefEvent): void => {
      if (!geo) return;
      const now = nowMs;
      switch (e.type) {
        case 'fire': {
          const s = sitePt(e.region, e.site);
          if (!s) break;
          let x0 = s.x, y0 = s.y;
          if (e.from) {
            if (!project(e.from.lat, e.from.lon)) break;
            x0 = P.x;
            y0 = P.y;
          }
          if (!project(e.lat, e.lon)) break;
          const fireRank = fieldUpgrades.get('firepower') ?? 0;
          if (!e.from) {
            const key = geo.regionIndex[e.region] * 4 + e.site;
            const px = x0 + vehiclePivot.x, py = y0 + vehiclePivot.y;
            const angle = Math.atan2(P.y - py, P.x - px);
            const turret = mounts.get(key);
            if (e.support && turret) {
              turret.follow = angle;
              turret.followAt = now + 90;
            } else mounts.set(key, { aim: angle, fired: now, follow: angle, followAt: Infinity });
            const reach = nozzleLength(skin.respond?.id, fireRank);
            x0 = px + Math.cos(angle) * reach;
            y0 = py + Math.sin(angle) * reach;
          }
          const b = beams[bi];
          bi = (bi + 1) % BEAM_N;
          b.t0 = now + (e.support ? 90 : e.from && !still ? SHOT_FLY : 0);
          b.link = !!e.from;
          b.support = !!e.support;
          b.x0 = x0;
          b.y0 = y0;
          b.x1 = P.x;
          b.y1 = P.y;
          b.col = shotColor(shot);
          if (b.support) b.col = 'amber';
          b.splash = e.splash;
          b.lat = e.lat;
          b.lon = e.lon;
          // 맞는 순간(탄이 닿을 때): 하얗게 번쩍 + 불티. 등급이 높으면 불티가 늘고 고리가 하나 더
          const fly = still || shot === 'beam' ? 0 : SHOT_FLY;
          const m = byUid.get(e.uid);
          b.rank = fireRank;
          b.power = effectPower(skin.respond, fireRank);
          // Preserve a watch assist even when the marked enemy dies before the next map snapshot.
          const focusApplies = skin.detect?.id !== 'thermalCam' || e.thermalFocus;
          if (e.watchSource !== undefined && e.watchSource >= 0 && focusApplies && fieldUpgrades.has('radar') &&
              P.x >= 0 && P.x <= W && P.y >= 0 && P.y <= H) {
            signalContact(e.watchSource, e.uid, e.lat, e.lon, b.t0 + fly, true);
          }
          b.targetBonus = m && fieldUpgrades.has('heavy') && m.big ? 'heavy'
            : m && fieldUpgrades.has('interceptor') && bonusTarget('interceptor', m.kind, m.big) ? 'interceptor' : null;
          if (m) m.hitT = b.t0 + fly;
          const tier = skin.respond?.tier ?? 0;
          const a = Math.atan2(P.y - y0, P.x - x0);
          const impact = b.t0 + fly;
          parts.burst(impact, P_SPARK, b.col, P.x, P.y, (shot === 'heavy' ? 6 : 2) + tier, shot === 'heavy' ? 112 : 80, 260, 1.3, 0.5, a, 1.7, 5);
          if (tier >= 2) parts.spawn(impact, P_RING, b.col, P.x, P.y, 0, 0, 320, 3, 13);
          break;
        }
        case 'kill': {
          if (!project(e.lat, e.lon)) break;
          if (e.teamwork && now - teamwork.time > 1800 && P.x >= 15 && P.x <= W - 15 && P.y >= area.y && P.y <= area.y + area.h - 25) {
            teamwork.time = now;
            teamwork.lat = e.lat;
            teamwork.lon = e.lon;
          }
          const def = ENEMIES[e.enemy];
          const col = def.family as FxColor;
          if (def.boss) {
            parts.burst(now, P_SHARD, col, P.x, P.y, 16, 160, 950, 4, 1.4, 0, Math.PI * 2, 2.2);
            parts.burst(now, P_SPARK, 'gold', P.x, P.y, 12, 240, 650, 2, 0.6, 0, Math.PI * 2, 3);
            parts.spawn(now, P_GLOW, col, P.x, P.y, 0, 0, 600, 34, 8);
            ring(P.x, P.y, 8, 72, 820, 2);
            edge(col);
          } else {
            // 조각이 흩어진다 (AI 는 네모 화소)
            const large = def.traits.includes('big');
            parts.burst(now, def.family === 'ai' ? P_SQUARE : P_SHARD, col, P.x, P.y, large ? 9 : 5, large ? 120 : 85, 560, large ? 2.6 : 1.9, 0.6, 0, Math.PI * 2, 3.2);
            parts.spawn(now, P_GLOW, col, P.x, P.y, 0, 0, 280, large ? 17 : 10, 3);
          }
          if (e.xp > 0 && !still) {
            const y = P.y - 8;
            const group = floats.find(f => now - f.t0 < 140 && (f.x - P.x) ** 2 + (f.y - y) ** 2 < 24 ** 2);
            if (group) group.xp += e.xp;
            else {
              const f = floats[fi];
              fi = (fi + 1) % FLOAT_N;
              f.t0 = now;
              f.x = P.x;
              f.y = y;
              f.xp = e.xp;
            }
          }
          break;
        }
        case 'leak': {
          leakT = now;
          const k = regionK(e.region);
          if (k >= 0) {
            const c0 = regXY[k];
            ring(c0.x, c0.y, 10, 46, 700, 2);
            // 막이 없을 때 뚫고 들어온 자리에 붉은 조각
            const m = byUid.get(e.uid);
            const a = m ? Math.atan2(m.y1 - c0.y, m.x1 - c0.x) : -Math.PI / 2;
            const r = domePx();
            parts.burst(now, P_SHARD, 'red', c0.x + Math.cos(a) * r, c0.y + Math.sin(a) * r, 7, 95, 620, 2.3, 0.7, a + Math.PI, 2.2, 3);
          }
          break;
        }
        case 'dome': {
          const k = regionK(e.region);
          if (k < 0) break;
          const c0 = regXY[k];
          const vis = project(e.lat, e.lon);
          const a = vis ? Math.atan2(P.y - c0.y, P.x - c0.x) : -Math.PI / 2;
          domeHitT[k] = now;
          domeHitA[k] = a;
          const r = domePx();
          const hx = c0.x + Math.cos(a) * r;
          const hy = c0.y + Math.sin(a) * r;
          const tier = fieldUpgrades.has('recharge') ? 1 : 0;
          const col: FxColor = dome === 'circuit' ? 'yellow' : dome === 'flow' ? 'frost' : 'teal';
          parts.burst(now, P_SPARK, col, hx, hy, 6 + tier * 2, 130, 400, 1.5, 0.5, a, 2, 4);
          parts.spawn(now, P_GLOW, col, hx, hy, 0, 0, 340, 15 + tier * 3, 4);
          parts.spawn(now, P_RING, col, hx, hy, 0, 0, 440, 2, r * 0.75);
          const m = byUid.get(e.uid);
          if (m) {
            m.bumpT = now;
            m.hitT = now;
            m.bx = vis ? P.x : hx;
            m.by = vis ? P.y : hy;
          }
          if (e.killed) parts.burst(now, P_SHARD, ENEMIES[e.enemy].family as FxColor, hx, hy, 7, 95, 540, 2.1, 0.6, a, 2.6, 3);
          break;
        }
        case 'domeUp': {
          const k = regionK(e.region);
          if (k < 0) break;
          domeUpT[k] = now;
          const c0 = regXY[k];
          const r = domePx();
          for (let j = 0; j < 8; j++) {
            const a = (j / 8) * Math.PI * 2;
            parts.spawn(now + j * 45, P_STAR, 'teal', c0.x + Math.cos(a) * r, c0.y + Math.sin(a) * r, 0, -16, 720, 3.6, 0.8);
          }
          break;
        }
        case 'held': {
          // 검문소가 붙잡을 때: 차단 칸 장비의 모양
          const m = byUid.get(e.uid);
          if (!m?.vis) break;
          const road = e.line === undefined || !world ? undefined : roadSites(world).find(line => line.key === e.line);
          const x = road?.x ?? m.x1, y = road?.y ?? m.y1;
          const id = skin.block?.id;
          if (id === 'netSwitch') parts.burst(now, P_SPARK, 'teal', x, y, 6, 95, 320, 1.2, 0.5);
          else if (id === 'airFilter') parts.burst(now, P_GLOW, 'purple', x, y, 4, 28, 520, 4, 1, 0, Math.PI * 2, 1.5);
          else if (id === 'suit') parts.spawn(now, P_RING, 'amber', x, y, 0, 0, 400, 4, 15);
          else if (id === 'gate') parts.burst(now, P_SQUARE, 'amber', x, y, 4, 55, 380, 1.3, 0.6);
          break;
        }
        case 'jam': {
          const s = sitePt(e.region, e.site);
          if (s) {
            ring(s.x, s.y, 8, 26, 600, 3);
            parts.burst(now, P_SQUARE, 'ai', s.x, s.y, 5, 60, 420, 1.4, 0.5);
            if (fieldUpgrades.has('insulation')) parts.spawn(now + 120, P_RING, 'purple', s.x, s.y, 0, 0, 380, 18, 8);
          }
          break;
        }
        case 'build':
        case 'upgrade': {
          const s = sitePt(e.region, e.site, e.road);
          if (s) {
            ring(s.x, s.y, 10, 34, 520, 1);
            parts.burst(now, P_STAR, e.type === 'upgrade' ? 'gold' : 'teal', s.x, s.y, e.type === 'upgrade' ? 8 : 5, 62, 620, 3.2, 0.8, 0, Math.PI * 2, 3);
            if (fieldUpgrades.has('procurement')) parts.spawn(now, P_COIN, 'gold', s.x + 11, s.y + 5, 0, -24, 520, 3.5, 2);
          }
          break;
        }
        case 'combatUpgrade': {
          beginFieldInstall(e.upgrade, performance.now());
          break;
        }
        case 'sell': {
          const s = sitePt(e.region, e.site, e.road);
          if (s) ring(s.x, s.y, 16, 6, 360, 1);
          break;
        }
        case 'skill': {
          const k = regionK(e.region);
          if (k < 0) break;
          const c0 = regXY[k];
          ring(c0.x, c0.y, 12, Math.max(60, cam.R * Math.sin(12 * RAD)), 800, 1);
          const col = GUARD_COLOR[e.guardian];
          parts.burst(now, P_GLOW, col, c0.x, c0.y, 10, 130, 720, 6, 1.5, 0, Math.PI * 2, 2.5);
          if (e.guardian === 'orbit') big('skillOrbit', 950, k);
          if (e.guardian === 'rescue') parts.burst(now, P_PLUS, 'green', c0.x, c0.y, 6, 55, 820, 3.6, 2, -Math.PI / 2, 1.8, 1.5, -20);
          // 위기 소통가의 기술: 도시 방어막이 밝아진다
          if (e.guardian === 'comm') geo.regions.forEach((r, j) => r.target && (domeUpT[j] = now));
          break;
        }
        case 'leader': {
          big(e.effect, 1500);
          edge(LEADER_COLOR[e.effect]);
          if (e.effect === 'budgetSurge') {
            // 복구 센터(없으면 지킬 권역)에서 동전이 솟는다
            let n = 0;
            world?.regions.forEach((reg, k) =>
              reg.sites.forEach((f, j) => {
                const s0 = siteXY[k]?.[j];
                if (!f || f.kind !== 'recover' || !s0) return;
                n++;
                parts.burst(now, P_COIN, 'gold', s0.x, s0.y - 6, 6, 70, 1000, 3.2, 2.6, -Math.PI / 2, 1.3, 1.6, 40);
              }),
            );
            if (!n) for (const q of targetsXY()) parts.burst(now, P_COIN, 'gold', q.x, q.y - 8, 8, 80, 1000, 3.2, 2.6, -Math.PI / 2, 1.4, 1.6, 40);
          } else if (e.effect === 'globalSlow') {
            for (let j = 0; j < 18; j++) parts.spawn(now + j * 30, P_STAR, 'frost', area.x + Math.random() * area.w, area.y + Math.random() * area.h, 0, 10, 900, 3, 1);
          } else if (e.effect === 'relief' || e.effect === 'trustSurge') {
            const col: FxColor = e.effect === 'relief' ? 'green' : 'teal';
            for (const q of targetsXY()) parts.burst(now, P_PLUS, col, q.x, q.y, 5, 60, 900, 3.6, 2, -Math.PI / 2, 2, 1.5, -18);
          }
          break;
        }
        case 'waveStart': {
          const cmd = skin.command?.id;
          if (cmd) big(cmd === 'board' ? 'cmdBoard' : cmd === 'commandCar' ? 'cmdCar' : cmd === 'tablet' ? 'cmdTablet' : 'cmdManual', 1400);
          if (e.boss) edge('red');
          break;
        }
        case 'waveClear': {
          // 복구 센터: 예산(동전)과 신뢰(초록 십자)를 보탠다
          world?.regions.forEach((reg, k) =>
            reg.sites.forEach((f, j) => {
              const s0 = siteXY[k]?.[j];
              if (!f || f.kind !== 'recover' || !s0) return;
              parts.burst(now, P_COIN, 'gold', s0.x, s0.y - 6, 4, 45, 950, 3, 2.4, -Math.PI / 2, 1.2, 1.4, 30);
              if (fieldUpgrades.has('relief')) parts.spawn(now + 180, P_COIN, 'gold', s0.x + 5, s0.y - 7, 5, -26, 690, 6, 3);
              if (f.level >= 2) parts.spawn(now + 160, P_PLUS, 'green', s0.x, s0.y - 10, 0, -26, 900, 4, 2.4);
            }),
          );
          edge('teal');
          break;
        }
        case 'bossPhase':
        case 'card': {
          const m = byUid.get(e.uid);
          if (m) ring(m.x1, m.y1, 10, 48, 700, e.type === 'card' ? 1 : 2);
          if (e.type === 'bossPhase') edge(ENEMIES[e.enemy].family as FxColor);
          break;
        }
        default:
          break;
      }
    };
    const offEvents = onDefEvent(onEvent);

    // ───── 매 프레임 ─────
    const TAU = Math.PI * 2;
    const flash = (c: CanvasRenderingContext2D, col: FxColor, x: number, y: number, r: number): void => {
      c.globalCompositeOperation = FX.add;
      c.drawImage(glow(theme, col), x - r, y - r, r * 2, r * 2);
      c.globalCompositeOperation = 'source-over';
    };

    const drawMob = (m: Mob, x: number, y: number, s: number, now: number, t: number): void => {
      const c = ctx;
      const r = enemyRadius(m, s);
      const dim = (m.flags & (F_STUN | F_SEAL)) !== 0;
      // 방어막에 튕긴 자리의 잔상
      const bk = now - m.bumpT;
      if (bk >= 0 && bk < 340 && !still) {
        c.globalAlpha = (1 - bk / 340) * 0.5;
        drawEnemy(c, m.kind, m.bx, m.by, r, m.ang, 0, S.famBody[m.fam], S.base90, S.base70, true);
        c.globalAlpha = 1;
      }
      drawEnemy(c, m.kind, x, y, r, m.ang, t + (m.uid % 7) * 0.9, dim ? S.famDim[m.fam] : S.famBody[m.fam], S.base90, S.base70, still);
      // 맞은 순간 번쩍
      const hk = now - m.hitT;
      if (hk >= 0 && hk < 95) {
        c.globalAlpha = 1 - hk / 95;
        flash(c, theme === 'dark' ? 'white' : m.fam, x, y, r * 1.7 + 3);
        c.globalAlpha = 1;
      }
      const lag = Math.max(0, Math.min(1, 1 - (now - m.healthChangedAt - 120) / 230));
      const trailing = still ? m.hp : m.hp + Math.max(0, m.healthBeforeHit - m.hp) * lag;
      if (m.boss) {
        if (trailing > m.hp) {
          c.beginPath(); c.arc(x, y, r + 5, -Math.PI / 2 + TAU * m.hp, -Math.PI / 2 + TAU * trailing);
          c.lineWidth = 3; c.strokeStyle = FX.solid[colorIndex('gold')]; c.stroke();
        }
        c.beginPath();
        c.arc(x, y, r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * m.hp);
        c.lineWidth = 3;
        c.strokeStyle = S.famPulse[m.fam];
        c.stroke();
      } else if (m.hp < 0.995) {
        const w2 = Math.max(16, r * 3.2);
        c.fillStyle = S.base90;
        c.fillRect(x - w2 / 2 - 1, y - r - 7, w2 + 2, 4);
        c.fillStyle = FX.solid[colorIndex('gold')];
        c.fillRect(x - w2 / 2, y - r - 6, w2 * trailing, 2.4);
        c.fillStyle = S.ink;
        c.fillRect(x - w2 / 2, y - r - 6, w2 * m.hp, 2.4);
      }
    };

    /** 검문소에 붙잡힌 위협의 덧그림: 차단 칸 장비의 모양 (기본은 네모 틀) */
    const drawHeld = (x: number, y: number, r: number, t: number, power: number): void => {
      const c = ctx;
      c.lineWidth = 1.45 + power * .42;
      c.strokeStyle = S.hum;
      switch (skin.block?.id) {
        case 'suit': {
          c.strokeStyle = FX.solid[colorIndex('amber')];
          c.beginPath();
          for (let q = 0; q <= 6; q++) {
            const a = (q / 6) * TAU + Math.PI / 6;
            if (q) c.lineTo(x + Math.cos(a) * (r + 1.5), y + Math.sin(a) * (r + 1.5));
            else c.moveTo(x + Math.cos(a) * (r + 1.5), y + Math.sin(a) * (r + 1.5));
          }
          c.stroke();
          return;
        }
        case 'gate': {
          c.strokeStyle = FX.solid[colorIndex('amber')];
          c.beginPath();
          c.moveTo(x - r, y - r);
          c.lineTo(x + r, y - r);
          c.moveTo(x - r, y + r);
          c.lineTo(x + r, y + r);
          for (let q = -1; q <= 1; q++) {
            c.moveTo(x + q * r * 0.7, y - r);
            c.lineTo(x + q * r * 0.7, y + r);
          }
          c.stroke();
          return;
        }
        case 'netSwitch': {
          c.strokeRect(x - r, y - r, r * 2, r * 2);
          c.fillStyle = FX.solid[colorIndex('teal')];
          const on = still ? 0 : Math.floor(t * 8) % 4;
          for (let q = 0; q < 4; q++) {
            const px = q % 2 ? x + r : x - r;
            const py = q < 2 ? y - r : y + r;
            c.globalAlpha = q === on ? 1 : 0.45;
            c.fillRect(px - 1.6, py - 1.6, 3.2, 3.2);
          }
          c.globalAlpha = 1;
          return;
        }
        case 'airFilter': {
          c.strokeStyle = FX.solid[colorIndex('purple')];
          const a = still ? 0 : t * 4;
          c.beginPath();
          c.arc(x, y, r + 1, a, a + 2.2);
          c.moveTo(x + Math.cos(a + Math.PI) * (r + 1), y + Math.sin(a + Math.PI) * (r + 1));
          c.arc(x, y, r + 1, a + Math.PI, a + Math.PI + 2.2);
          c.stroke();
          return;
        }
        default:
          c.strokeRect(x - r, y - r, r * 2, r * 2);
      }
    };

    /** 방어막이 막은 자리: 테가 번쩍이고 그 자리의 무늬가 드러난다 */
    const drawDomeHit = (x: number, y: number, r: number, a: number, k: number): void => {
      const c = ctx;
      const hx = x + Math.cos(a) * r;
      const hy = y + Math.sin(a) * r;
      const w = 0.5 + (1 - k) * 0.35;
      c.globalAlpha = k;
      c.lineCap = 'round';
      c.strokeStyle = FX.solid[colorIndex('white')];
      c.lineWidth = 2.6;
      c.beginPath();
      c.arc(x, y, r, a - w, a + w);
      c.stroke();
      c.strokeStyle = FX.solid[colorIndex(dome === 'circuit' ? 'yellow' : dome === 'flow' ? 'frost' : 'teal')];
      c.lineWidth = 1.3;
      c.beginPath();
      switch (dome) {
        case 'hex': {
          const sz = Math.max(3.5, r / 4.2);
          for (let j = -1; j <= 1; j++) {
            const b = a + (j * sz * 1.75) / r;
            const cx = x + Math.cos(b) * (r - sz);
            const cy = y + Math.sin(b) * (r - sz);
            for (let q = 0; q <= 6; q++) {
              const h = (q / 6) * TAU;
              if (q) c.lineTo(cx + Math.cos(h) * sz, cy + Math.sin(h) * sz);
              else c.moveTo(cx + Math.cos(h) * sz, cy + Math.sin(h) * sz);
            }
          }
          break;
        }
        case 'bars': {
          const nx = -Math.sin(a);
          const ny = Math.cos(a);
          for (let j = -2; j <= 2; j++) {
            const bx = hx + nx * j * 4 - Math.cos(a) * 3;
            const by = hy + ny * j * 4 - Math.sin(a) * 3;
            c.moveTo(bx, by - 6);
            c.lineTo(bx, by + 6);
          }
          break;
        }
        case 'circuit': {
          // 닿은 곳에서 안쪽으로 튀는 번개 두 줄
          for (let side = -1; side <= 1; side += 2) {
            c.moveTo(hx, hy);
            for (let q = 1; q <= 4; q++) {
              const u = q / 5;
              const jx = -Math.sin(a) * side * (q % 2 ? 4 : -2) * k;
              const jy = Math.cos(a) * side * (q % 2 ? 4 : -2) * k;
              c.lineTo(hx + (x - hx) * u * 0.7 + jx + side * 2, hy + (y - hy) * u * 0.7 + jy);
            }
          }
          break;
        }
        case 'flow': {
          const rr = 4 + (1 - k) * 9;
          c.arc(hx, hy, rr, a + Math.PI * 0.6, a + Math.PI * 1.6);
          c.moveTo(hx + Math.cos(a + Math.PI * 0.9) * rr * 1.7, hy + Math.sin(a + Math.PI * 0.9) * rr * 1.7);
          c.arc(hx, hy, rr * 1.7, a + Math.PI * 0.9, a + Math.PI * 1.5);
          break;
        }
        default: {
          // 유리: 닿은 곳에서 안쪽으로 퍼지는 물결
          const r1 = 4 + (1 - k) * 12;
          c.arc(hx, hy, r1, a + Math.PI * 0.55, a + Math.PI * 1.45);
          c.moveTo(hx + Math.cos(a + Math.PI * 0.6) * r1 * 1.8, hy + Math.sin(a + Math.PI * 0.6) * r1 * 1.8);
          c.arc(hx, hy, r1 * 1.8, a + Math.PI * 0.6, a + Math.PI * 1.4);
        }
      }
      c.stroke();
      c.globalAlpha = 1;
    };

    /**
     * 도시 방어막 (지킬 권역마다). 밝기 · 위쪽 호의 칸이 남은 막기, 막기가 없으면 점선 테 + 금.
     * 무늬는 차단 칸 장비가 정한다 (battleFx.domeStyle). 막은 자리에 섬광 · 물결, 다시 차면 가운데에서 테까지 차오른다.
     */
    const drawDomes = (w: DefWorld, now: number, t: number): void => {
      const c = ctx;
      const g = geo!;
      const max = domeMaxOf(w);
      const r = domePx();
      const body = domeBody(dome, theme, r, dpr);
      const half = body.width / dpr / 2;
      const tier = fieldUpgrades.has('recharge') ? 1 : 0;
      const hum = colorIndex('teal');
      for (let k = 0; k < g.regions.length; k++) {
        if (!g.regions[k].target || !regXY[k]) continue;
        const { x, y } = regXY[k];
        const n = w.dome?.[k] ?? 0;
        const up = n >= 1 - 1e-9;
        const lvl = Math.max(0, Math.min(1, n / max));
        const hk = still ? 0 : Math.max(0, 1 - (now - domeHitT[k]) / DOME_HIT_MS);
        const uk = still ? 0 : Math.max(0, 1 - (now - domeUpT[k]) / DOME_UP_MS);
        const flick = up || still ? 1 : 0.72 + 0.28 * Math.sin(t * 13 + k);
        // 바깥 빛
        c.globalAlpha = Math.min(1, (up ? 0.14 + 0.12 * lvl : 0.04) + 0.4 * hk + 0.3 * uk);
        flash(c, 'teal', x, y, r * 1.7);
        // 몸 (유리 + 무늬 + 반사광)
        c.globalAlpha = Math.min(1, (up ? 0.5 + 0.5 * lvl : 0.22) * flick + 0.45 * hk + 0.35 * uk);
        if (dome === 'flow' && !still) {
          c.save();
          c.translate(x, y);
          c.rotate(t * 0.5);
          c.drawImage(body, -half, -half, half * 2, half * 2);
          c.restore();
        } else c.drawImage(body, x - half, y - half, half * 2, half * 2);
        // 테
        c.globalAlpha = up ? Math.min(1, 0.55 + 0.35 * lvl + 0.3 * hk) : 0.42 * flick;
        c.lineWidth = 1.4 + tier * 0.45;
        c.strokeStyle = FX.solid[hum];
        if (!up) c.setLineDash([4, 3]);
        c.beginPath();
        c.arc(x, y, r, 0, TAU);
        c.stroke();
        c.setLineDash([]);
        if (tier >= 2 && up) {
          // 전설 · 신화: 겹 테 + 테를 도는 빛 한 점
          c.globalAlpha = 0.45;
          c.lineWidth = 0.8;
          c.beginPath();
          c.arc(x, y, r + 3, 0, TAU);
          c.stroke();
          const a = still ? -Math.PI / 4 : t * 0.9 + k;
          c.globalAlpha = 0.95;
          flash(c, 'white', x + Math.cos(a) * r, y + Math.sin(a) * r, 5);
        }
        // 금 (막기가 없을 때)
        if (!up) {
          c.globalAlpha = 0.7 * flick;
          c.strokeStyle = S.bad;
          c.lineWidth = 1.1;
          c.beginPath();
          for (const line of CRACKS)
            line.forEach(([u, v], q) => (q ? c.lineTo(x + u * r, y + v * r) : c.moveTo(x + u * r, y + v * r)));
          c.stroke();
        }
        // 막기 칸 (위쪽 호): 찬 칸은 밝게, 차오르는 칸은 그만큼만
        const span = Math.PI * (max > 2 ? 0.7 : 0.55);
        const gap = max > 1 ? 0.08 : 0;
        const seg = (span - gap * (max - 1)) / max;
        const a0 = -Math.PI / 2 - span / 2;
        c.lineCap = 'round';
        c.globalAlpha = 1;
        if (fieldUpgrades.has('recharge')) {
          // Parallel blue contact strips stay visible while the charge segments above show actual capacity.
          c.strokeStyle = fieldTint('recharge', FX);
          c.lineWidth = 2;
          c.beginPath();
          c.arc(x, y, r + 2, -0.42, 0.42);
          c.moveTo(x + Math.cos(Math.PI - 0.42) * (r + 2), y + Math.sin(Math.PI - 0.42) * (r + 2));
          c.arc(x, y, r + 2, Math.PI - 0.42, Math.PI + 0.42);
          c.stroke();
        }
        for (let q = 0; q < max; q++) {
          const s0 = a0 + q * (seg + gap);
          c.lineWidth = 4.2;
          c.strokeStyle = S.base70;
          c.beginPath();
          c.arc(x, y, r + 6, s0, s0 + seg);
          c.stroke();
          const fill = Math.max(0, Math.min(1, n - q));
          if (fill <= 0.02) continue;
          c.lineWidth = 2.4;
          c.strokeStyle = fill >= 1 - 1e-9 ? FX.solid[hum] : FX.a('teal', 0.5);
          c.beginPath();
          c.arc(x, y, r + 6, s0, s0 + seg * fill);
          c.stroke();
        }
        if (hk > 0) drawDomeHit(x, y, r, domeHitA[k], hk);
        if (uk > 0) {
          c.globalAlpha = uk;
          c.strokeStyle = FX.solid[hum];
          c.lineWidth = 2;
          c.beginPath();
          c.arc(x, y, Math.max(2, r * (1 - uk * 0.85)), 0, TAU);
          c.stroke();
        }
        c.globalAlpha = 1;
      }
    };

    /** 작은 무인기 (위에서 본 X 자 네 날개) */
    const droneAt = (x: number, y: number, a: number): void => {
      const c = ctx;
      const k = 5;
      c.strokeStyle = FX.solid[colorIndex('silver')];
      c.lineWidth = 1.3;
      c.beginPath();
      for (let q = 0; q < 4; q++) {
        const b = a + Math.PI / 4 + (q * Math.PI) / 2;
        c.moveTo(x, y);
        c.lineTo(x + Math.cos(b) * k, y + Math.sin(b) * k);
      }
      c.stroke();
      c.fillStyle = FX.solid[colorIndex('teal')];
      for (let q = 0; q < 4; q++) {
        const b = a + Math.PI / 4 + (q * Math.PI) / 2;
        c.beginPath();
        c.arc(x + Math.cos(b) * k, y + Math.sin(b) * k, 1.6, 0, TAU);
        c.fill();
      }
    };

    /**
     * 시설 둘레의 연출 (탐지 · 회복 칸 장비가 정한다). 멈춘 시설은 쉰다. 움직임 줄이기에서는 그리지 않는다.
     * 칸 장비가 희귀 이상이면 시설 둘레에 그 색의 고리, 전설 이상이면 고리를 도는 빛.
     */
    const drawFacFx = (w: DefWorld, now: number, t: number): void => {
      if (still) return;
      const c = ctx;
      const det = skin.detect?.id ?? '';
      const rec = skin.recover?.id ?? '';
      const headY = stationSignalY(fieldUpgrades.get('radar') ?? 0);
      c.lineCap = 'round';
      for (let k = 0; k < siteXY.length; k++) {
        const reg = w.regions[k];
        if (!reg) continue;
        for (let j = 0; j < siteXY[k].length; j++) {
          const f = reg.sites[j];
          if (!f || f.stun > 0 || f.kind === 'block') continue;
          const ic = siteXY[k][j];
          const ph = t + k * 0.37 + j * 0.61;
          const gear = skin[f.kind];
          if (gear && gear.tier >= 1 && f.kind === 'recover') {
            const col: FxColor = 'green';
            c.globalAlpha = 0.55;
            c.lineWidth = 1;
            c.strokeStyle = FX.solid[colorIndex(col)];
            c.beginPath();
            c.arc(ic.x, ic.y, 16, 0, TAU);
            c.stroke();
            if (gear.tier >= 2) {
              const a = ph * 1.4;
              c.globalAlpha = 0.95;
              flash(c, col, ic.x + Math.cos(a) * 16, ic.y + Math.sin(a) * 16, 4.5);
            }
            c.globalAlpha = 1;
          }
          if (f.kind === 'detect') {
            const tru = siteTru[k]?.[j] ?? ic;
            const deg = facRange.get(k * 4 + j) ?? 0;
            const R = deg > 0 ? Math.max(16, cam.R * Math.sin(deg * RAD)) : 40;
            const site = geo!.regions[k].sites[j];
            switch (det) {
              case 'thermalCam': {
                // 회전 부채꼴 훑기 (주황, 희귀 이상이면 보라 꼬리)
                const a = ph * 2.2;
                c.fillStyle = FX.a('orange', 0.12);
                c.beginPath();
                c.moveTo(ic.x, ic.y + headY);
                c.arc(tru.x, tru.y, R, a - 0.55, a);
                c.closePath();
                c.fill();
                if ((skin.detect?.tier ?? 0) >= 1) {
                  c.fillStyle = FX.a('purple', 0.07);
                  c.beginPath();
                  c.moveTo(ic.x, ic.y + headY);
                  c.arc(tru.x, tru.y, R, a - 1.1, a - 0.55);
                  c.closePath();
                  c.fill();
                }
                c.strokeStyle = FX.a('yellow', 0.6);
                c.lineWidth = 1.2;
                c.beginPath();
                c.moveTo(ic.x, ic.y + headY);
                c.lineTo(tru.x + Math.cos(a) * R, tru.y + Math.sin(a) * R);
                c.stroke();
                break;
              }
              case 'drone': {
                // 위를 도는 작은 무인기 (희귀 이상이면 둘)
                const ro = Math.min(R * 0.6, 44);
                c.setLineDash([2, 4]);
                c.strokeStyle = FX.a('teal', 0.3);
                c.lineWidth = 1;
                c.beginPath();
                c.arc(tru.x, tru.y, ro, 0, TAU);
                c.stroke();
                c.setLineDash([]);
                const n = (skin.detect?.tier ?? 0) >= 1 ? 2 : 1;
                for (let q = 0; q < n; q++) {
                  const a = ph * 1.1 + q * Math.PI;
                  droneAt(tru.x + Math.cos(a) * ro, tru.y + Math.sin(a) * ro, ph * 9);
                }
                break;
              }
              case 'sewageKit': {
                // 물방울 파문 (납작한 타원 셋)
                c.strokeStyle = FX.solid[colorIndex('water')];
                c.lineWidth = 1.2;
                for (let q = 0; q < 3; q++) {
                  const u = (ph / 2.4 + q / 3) % 1;
                  const rr = 8 + u * R * 0.75;
                  c.globalAlpha = (1 - u) * 0.4;
                  c.beginPath();
                  c.ellipse(tru.x, tru.y, rr, rr * 0.5, 0, 0, TAU);
                  c.stroke();
                }
                c.globalAlpha = 1;
                break;
              }
              case 'diagKit': {
                // 맥박 고리: 짧게 두 번
                c.strokeStyle = FX.solid[colorIndex('teal')];
                c.lineWidth = 1.4;
                const u0 = (ph / 1.8) % 1;
                for (let q = 0; q < 2; q++) {
                  const u = u0 - q * 0.12;
                  if (u < 0) continue;
                  c.globalAlpha = (1 - u) * 0.38;
                  c.save();
                  c.translate((ic.x - tru.x) * (1 - u), (ic.y + headY - tru.y) * (1 - u));
                  if (deg > 0 && auraPath(c, site.lat, site.lon, deg * (.15 + u * .85))) c.stroke();
                  c.restore();
                }
                c.globalAlpha = 1;
                break;
              }
              default: {
                // 기본: 옅은 탐지 고리 하나
                const u = (ph / 2.6) % 1;
                c.strokeStyle = FX.solid[colorIndex('teal')];
                c.lineWidth = 1;
                c.globalAlpha = (1 - u) * 0.2;
                c.beginPath();
                c.arc(tru.x, tru.y, 12 + u * (R - 12), 0, TAU);
                c.stroke();
                c.globalAlpha = 1;
              }
            }
          } else if (f.kind === 'recover') {
            const key = k * 4 + j;
            switch (rec) {
              case 'generator': {
                // 깜박이는 전기 아크 둘
                const seed = Math.floor(t * 7) + key * 13;
                c.strokeStyle = FX.solid[colorIndex('yellow')];
                c.lineWidth = 1.2;
                c.globalAlpha = 0.85;
                c.beginPath();
                for (let q = 0; q < 2; q++) {
                  const a = ((seed * 2.39 + q * 3.1) % TAU) - Math.PI;
                  let px = ic.x + Math.cos(a) * 13;
                  let py = ic.y + Math.sin(a) * 13;
                  c.moveTo(px, py);
                  for (let z = 1; z <= 3; z++) {
                    const jit = ((seed * (z + 3) * 7.13) % 1) * 6 - 3;
                    px += Math.cos(a) * 3.5 - Math.sin(a) * jit;
                    py += Math.sin(a) * 3.5 + Math.cos(a) * jit;
                    c.lineTo(px, py);
                  }
                }
                c.stroke();
                c.globalAlpha = 1;
                break;
              }
              case 'rations': {
                // 보급 꾸러미가 내려온다
                if (now >= (recNext.get(key) ?? 0)) {
                  recNext.set(key, now + 2300 + (key % 5) * 170);
                  parts.spawn(now, P_SQUARE, 'amber', ic.x + ((key * 7) % 9) - 4, ic.y - 34, 0, 30, 1100, 2.3, 2);
                }
                break;
              }
              case 'purifier': {
                c.strokeStyle = FX.solid[colorIndex('water')];
                c.lineWidth = 1.2;
                for (let q = 0; q < 2; q++) {
                  const u = (ph / 2 + q / 2) % 1;
                  c.globalAlpha = (1 - u) * 0.45;
                  c.beginPath();
                  c.arc(ic.x, ic.y, 13 + u * 14, 0, TAU);
                  c.stroke();
                }
                c.globalAlpha = 1;
                break;
              }
              case 'tent': {
                // 따뜻한 빛 무리가 피어오른다
                if (now >= (recNext.get(key) ?? 0)) {
                  recNext.set(key, now + 460);
                  parts.spawn(now, P_GLOW, 'warm', ic.x + (((now / 97 + key) % 1) - 0.5) * 18, ic.y + 4, 0, -15, 1400, 4, 1.5, 0.4);
                }
                break;
              }
              default: {
                const u = (ph / 3) % 1;
                c.strokeStyle = FX.solid[colorIndex('green')];
                c.lineWidth = 1.2;
                c.globalAlpha = (1 - u) * 0.32;
                c.beginPath();
                c.arc(ic.x, ic.y, 13 + u * 10, 0, TAU);
                c.stroke();
                c.globalAlpha = 1;
              }
            }
          }
        }
      }
    };

    /** 통신 칸 장비: 수호자 둘레의 연출 */
    const drawComm = (gd: Guard, x: number, y: number, t: number): void => {
      const id = skin.comm?.id;
      if (!id || still || gd.away) return;
      const c = ctx;
      c.lineCap = 'round';
      switch (id) {
        case 'walkie': {
          // 짧은 전파 호 (양옆)
          c.strokeStyle = FX.solid[colorIndex('teal')];
          c.lineWidth = 1.5;
          for (let q = 0; q < 2; q++) {
            const u = (t * 1.2 + q * 0.5) % 1;
            c.globalAlpha = (1 - u) * 0.9;
            const rr = 18 + u * 9;
            c.beginPath();
            c.arc(x, y, rr, -0.5, 0.5);
            c.stroke();
            c.beginPath();
            c.arc(x, y, rr, Math.PI - 0.5, Math.PI + 0.5);
            c.stroke();
          }
          break;
        }
        case 'satPhone': {
          // 하늘에서 내려오는 신호
          const u = (t / 2.2) % 1;
          if (u < 0.4) {
            const k = u / 0.4;
            c.globalAlpha = 1 - k;
            c.strokeStyle = FX.solid[colorIndex('frost')];
            c.lineWidth = 2;
            c.beginPath();
            c.moveTo(x, y - 90 + k * 64);
            c.lineTo(x, y - 17);
            c.stroke();
            flash(c, 'frost', x, y - 16, 9);
          }
          break;
        }
        case 'megaphone': {
          // 퍼지는 음파 (위쪽으로)
          c.strokeStyle = FX.solid[colorIndex('amber')];
          c.lineWidth = 1.5;
          for (let q = 0; q < 3; q++) {
            const u = (t * 0.9 + q / 3) % 1;
            c.globalAlpha = (1 - u) * 0.85;
            c.beginPath();
            c.arc(x, y, 17 + u * 24, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
            c.stroke();
          }
          break;
        }
        case 'hotline': {
          // 수호자와 주변 효과 안의 시설을 잇는 선
          const rr = cam.R * Math.sin(gd.aura * RAD);
          const w = world;
          if (!w || rr <= 0) break;
          c.setLineDash([3, 5]);
          c.lineDashOffset = -t * 22;
          c.strokeStyle = FX.a('teal', 0.65);
          c.lineWidth = 1.3;
          c.beginPath();
          for (const gate of roadSites(w)) {
            if (!w.regions[gate.ri].sites[checkpointSite(w, gate.ri, gate.key)] || Math.hypot(gate.x - x, gate.y - y) > rr) continue;
            c.moveTo(x, y); c.lineTo(gate.x, gate.y);
          }
          for (let k = 0; k < siteTru.length; k++)
            for (let j = 0; j < siteTru[k].length; j++) {
              const facility = w.regions[k]?.sites[j];
              if (!facility || facility.kind === 'block') continue;
              const q = siteTru[k][j];
              if (Math.hypot(q.x - x, q.y - y) > rr) continue;
              c.moveTo(x, y);
              c.lineTo(siteXY[k][j].x, siteXY[k][j].y);
            }
          c.stroke();
          c.setLineDash([]);
          c.lineDashOffset = 0;
          break;
        }
        default:
          break;
      }
      c.globalAlpha = 1;
    };

    /** 대응 시설의 탄 (대응 칸 장비): 날아가는 동안 · 맞은 자리 */
    const drawShots = (now: number): void => {
      const c = ctx;
      c.lineCap = 'round';
      for (const b of beams) {
        const age = now - b.t0;
        const life = b.link ? 420 : BEAM_LIFE;
        if (age < 0 || age >= life) continue;
        if (b.link) {
          const u = still ? 1 : Math.min(1, age / SHOT_FLY);
          const opacity = 1 - Math.max(0, age - SHOT_FLY) / (life - SHOT_FLY);
          drawRelayLink(c, FX, b.x0, b.y0, b.x1, b.y1, u, opacity, b.power);
          continue;
        }
        const ci = colorIndex(b.col);
        const fly = still || shot === 'beam' ? 0 : SHOT_FLY;
        if (age < fly) {
          const u = age / fly;
          if (b.support) drawSupportShot(c, FX, b.x0, b.y0, b.x1, b.y1, u, 0, still);
          else drawFacilityShot(c, FX, shot, b.x0, b.y0, b.x1, b.y1, u, b.power, b.rank);
          // 쏘는 자리의 섬광
          if (age < 70) {
            c.globalAlpha = 1 - age / 70;
            flash(c, b.col, b.x0, b.y0, 8 + b.power * 2.5);
          }
        } else {
          const k = (age - fly) / (BEAM_LIFE - fly);
          if (b.support) {
            drawSupportShot(c, FX, b.x0, b.y0, b.x1, b.y1, 1, k, still);
          } else if (still && b.rank > 0) {
            drawShotTrace(c, FX, shot, b.x0, b.y0, b.x1, b.y1, b.power, 1 - k, b.rank);
          } else if ((still || shot === 'beam') && age < 150) {
            // 기본: 곧은 빛줄기가 잠깐 남는다
            c.globalAlpha = 1 - age / 150;
            c.strokeStyle = FX.solid[ci];
            c.lineWidth = 1.6;
            c.beginPath();
            c.moveTo(b.x0, b.y0);
            c.lineTo(b.x1, b.y1);
            c.stroke();
            c.globalAlpha = 1;
          } else if (!still) {
            drawShotTrace(c, FX, shot, b.x0, b.y0, b.x1, b.y1, b.power, 1 - k, b.rank);
          }
          if (b.splash && auraPath(c, b.lat, b.lon, b.splash * (still ? 1 : Math.min(1, .2 + k * 2.2)))) {
            c.globalAlpha = (1 - k) * .16;
            c.fillStyle = FX.solid[ci]; c.fill();
            c.globalAlpha = (1 - k) * .9;
            c.strokeStyle = FX.solid[ci]; c.lineWidth = 1.8 + b.power * .55; c.stroke();
          }
          c.globalAlpha = 1;
          if (!b.support) drawShotContact(c, FX, shot, b.x1, b.y1, Math.atan2(b.y1 - b.y0, b.x1 - b.x0), b.power, still ? .3 : k);
          if (b.targetBonus) {
            c.globalAlpha = 1 - k;
            c.strokeStyle = fieldTint(b.targetBonus, FX);
            c.lineWidth = 2;
            const r = still ? 10 : 8 + 5 * k;
            for (let i = 0; i < 4; i++) {
              const a = (i + 0.5) * TAU / 4;
              c.beginPath();
              c.arc(b.x1, b.y1, r, a - 0.3, a + 0.3);
              c.stroke();
            }
          }
        }
        c.globalAlpha = 1;
      }
    };

    /** 지도 전체에 걸리는 큰 연출 (지도자 능력 · 웨이브 시작의 지휘 장비 · 수호자 기술). 움직임 줄이기에서는 쉰다 */
    const drawBigs = (now: number): void => {
      if (still) return;
      const c = ctx;
      const cmdTier = skin.command?.tier ?? 0;
      for (const b of bigs) {
        const age = now - b.t0;
        if (age < 0 || age >= b.life) continue;
        const u = age / b.life;
        const fade = u < 0.12 ? u / 0.12 : 1 - (u - 0.12) / 0.88;
        const ease = 1 - (1 - u) * (1 - u);
        c.globalAlpha = fade;
        c.lineCap = 'round';
        switch (b.kind) {
          case 'emergencyOrder':
          case 'trustSurge':
          case 'relief': {
            // 도시에서 퍼지는 파동
            const col: FxColor = b.kind === 'emergencyOrder' ? 'gold' : b.kind === 'trustSurge' ? 'teal' : 'green';
            const maxR = Math.hypot(W, H) * (b.kind === 'relief' ? 0.2 : 0.55);
            c.strokeStyle = FX.solid[colorIndex(col)];
            for (const q of targetsXY())
              for (let z = 0; z < 2; z++) {
                const v = Math.max(0, Math.min(1, u * 1.3 - z * 0.22));
                if (v <= 0) continue;
                c.lineWidth = 3.2 * (1 - v) + 0.6;
                c.beginPath();
                c.arc(q.x, q.y, 10 + maxR * (1 - (1 - v) * (1 - v)), 0, TAU);
                c.stroke();
              }
            break;
          }
          case 'fastTrack': {
            // 속도선
            c.strokeStyle = FX.a('white', 0.75);
            c.lineWidth = 1.6;
            c.beginPath();
            for (let i = 0; i < 14; i++) {
              const yy = area.y + ((i * 0.618 + 0.1) % 1) * area.h;
              const xx = area.x + (((u * 1.7 + i * 0.37) % 1.4) - 0.2) * area.w;
              c.moveTo(xx, yy);
              c.lineTo(xx - 46 - (i % 3) * 14, yy + 9);
            }
            c.stroke();
            break;
          }
          case 'globalSlow': {
            // 서리 파동 (지도 가운데에서)
            const cx = area.x + area.w / 2;
            const cy = area.y + area.h / 2;
            c.strokeStyle = FX.solid[colorIndex('frost')];
            for (let z = 0; z < 2; z++) {
              const v = Math.max(0, Math.min(1, u * 1.25 - z * 0.2));
              c.lineWidth = 5 * (1 - v) + 0.8;
              c.beginPath();
              c.arc(cx, cy, 10 + Math.hypot(W, H) * 0.6 * (1 - (1 - v) * (1 - v)), 0, TAU);
              c.stroke();
            }
            break;
          }
          case 'rally': {
            // 수호자에게 빛줄기
            for (const gd of guards) {
              const x = gd.x1;
              const y = gd.y1;
              c.strokeStyle = FX.a('warm', 0.8);
              c.lineWidth = 7 * (1 - u) + 2;
              c.beginPath();
              c.moveTo(x, y - 140);
              c.lineTo(x, y - 10);
              c.stroke();
              flash(c, 'warm', x, y, 22);
            }
            break;
          }
          case 'aiAudit': {
            // 보라 주사선이 지도를 위에서 아래로 훑는다
            const yy = area.y + area.h * ease;
            c.fillStyle = FX.a('purple', 0.12);
            c.fillRect(area.x, yy - 26, area.w, 26);
            c.strokeStyle = FX.solid[colorIndex('purple')];
            c.lineWidth = 1.8;
            c.beginPath();
            c.moveTo(area.x, yy);
            c.lineTo(area.x + area.w, yy);
            c.stroke();
            break;
          }
          case 'cmdBoard': {
            // 전술 격자가 왼쪽에서 오른쪽으로 훑고 지나간다
            const bw = 90 + cmdTier * 30;
            const bx = area.x - bw + (area.w + bw * 2) * u;
            c.save();
            c.beginPath();
            c.rect(bx - bw / 2, area.y, bw, area.h);
            c.clip();
            c.strokeStyle = FX.a('teal', 0.32);
            c.lineWidth = 1;
            c.beginPath();
            for (let xx = Math.floor((bx - bw) / 18) * 18; xx < bx + bw; xx += 18) {
              c.moveTo(xx, area.y);
              c.lineTo(xx, area.y + area.h);
            }
            for (let yy = area.y; yy < area.y + area.h; yy += 18) {
              c.moveTo(bx - bw / 2, yy);
              c.lineTo(bx + bw / 2, yy);
            }
            c.stroke();
            c.restore();
            c.globalAlpha = fade;
            c.strokeStyle = FX.solid[colorIndex('teal')];
            c.lineWidth = 1.8;
            c.beginPath();
            c.moveTo(bx + bw / 2, area.y);
            c.lineTo(bx + bw / 2, area.y + area.h);
            c.stroke();
            break;
          }
          case 'cmdCar': {
            // 도시에서 퍼지는 레이더 원 + 도는 바늘
            const maxR = Math.min(W, H) * (0.42 + cmdTier * 0.06);
            c.strokeStyle = FX.solid[colorIndex('teal')];
            for (const q of targetsXY()) {
              c.lineWidth = 2 * (1 - u) + 0.6;
              c.beginPath();
              c.arc(q.x, q.y, maxR * ease, 0, TAU);
              c.stroke();
              const a = u * TAU * 1.3 - Math.PI / 2;
              c.lineWidth = 1.4;
              c.beginPath();
              c.moveTo(q.x, q.y);
              c.lineTo(q.x + Math.cos(a) * maxR * ease, q.y + Math.sin(a) * maxR * ease);
              c.stroke();
            }
            break;
          }
          case 'cmdTablet': {
            // 발원마다 홀로그램 표식 (모서리 꺾쇠가 좁혀 들어온다)
            const sz = 30 - 14 * ease;
            c.strokeStyle = FX.solid[colorIndex('teal')];
            c.lineWidth = 1.6;
            c.beginPath();
            for (const q of srcXY) {
              for (let z = 0; z < 4; z++) {
                const sx = z % 2 ? 1 : -1;
                const sy = z < 2 ? -1 : 1;
                c.moveTo(q.x + sx * sz, q.y + sy * (sz - 6));
                c.lineTo(q.x + sx * sz, q.y + sy * sz);
                c.lineTo(q.x + sx * (sz - 6), q.y + sy * sz);
              }
              c.moveTo(q.x, q.y - sz - 10);
              c.lineTo(q.x + 4, q.y - sz - 6);
              c.lineTo(q.x, q.y - sz - 2);
              c.lineTo(q.x - 4, q.y - sz - 6);
              c.closePath();
            }
            c.stroke();
            break;
          }
          case 'cmdManual': {
            // 체크 표시가 차례로 켜진다 (도시 위)
            c.strokeStyle = FX.solid[colorIndex('green')];
            c.lineWidth = 2.2;
            for (const q of targetsXY())
              for (let z = 0; z < 3; z++) {
                if (u < z * 0.16) continue;
                const cx = q.x + (z - 1) * 14;
                const cy = q.y - domePx() - 18;
                c.beginPath();
                c.moveTo(cx - 4, cy);
                c.lineTo(cx - 1, cy + 3.5);
                c.lineTo(cx + 5, cy - 4);
                c.stroke();
              }
            break;
          }
          case 'skillOrbit': {
            // 행성방위관: 하늘에서 광선
            const q = regXY[b.ri];
            if (!q) break;
            c.strokeStyle = FX.a('frost', 0.85);
            c.lineWidth = 9 * (1 - u) + 2;
            c.beginPath();
            c.moveTo(q.x, q.y - 220);
            c.lineTo(q.x, q.y);
            c.stroke();
            c.strokeStyle = FX.solid[colorIndex('white')];
            c.lineWidth = 2;
            c.stroke();
            flash(c, 'frost', q.x, q.y, 26);
            break;
          }
          default:
            break;
        }
        c.globalAlpha = 1;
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
      if (s.road !== undefined) return roadFootprint(s.road, range)?.path ?? null;
      const at = selectedCenter(s);
      const d = at ? geoPath(d3proj())(geoCircle().center([at.lon, at.lat]).radius(range).precision(3)()) : null;
      return d ? new Path2D(d) : null;
    };

    const paintWatchRoads = (): void => {
      if (!watchRanges.size) return;
      const rank = fieldUpgrades.get('radar') ?? 0;
      if (watchRoads.revision !== watchRevision || watchRoads.cam !== camVer || watchRoads.rank !== rank) {
        const expanded = rank > 0 && skin.detect?.id === 'diagKit';
        watchRoads.lanes = new Path2D();
        for (const lane of lanes) watchRoads.lanes.addPath(lane);
        watchRoads.coverage = new Path2D();
        watchRoads.former = [];
        for (const [key, range] of watchRanges) {
          const site = { ri: Math.floor(key / 4), si: key % 4 };
          const area = ringPath(site, range);
          if (area) watchRoads.coverage.addPath(area);
          if (!expanded) continue;
          const oldArea = ringPath(site, range / RADAR_RANGE_PER_CARD ** rank);
          if (oldArea) {
            const outside = new Path2D(oldArea);
            outside.rect(0, 0, W, H);
            watchRoads.former.push(outside);
          }
        }
        watchRoads.cam = camVer;
        watchRoads.revision = watchRevision;
        watchRoads.rank = rank;
      }
      drawWatchedRoads(ctx, watchRoads.lanes, watchRoads.coverage, watchRoads.former, watchTint(skin.detect?.id, FX), rank > 0);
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
        FX = fxStyle(theme);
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
      paintWatchRoads();

      // 고른 자리의 사거리 (참 위치). 강화하면 쓸 사거리는 그 위에 금색 점선으로
      const sel = props.sel;
      if (sel && props.range > 0) {
        if (rk.ri !== sel.ri || rk.si !== sel.si || rk.road !== (sel.road ?? -1) || rk.range !== props.range || rk.cam !== camVer) {
          rk.road = sel.road ?? -1;
          rk.ri = sel.ri;
          rk.si = sel.si;
          rk.range = props.range;
          rk.cam = camVer;
          rangePath = ringPath(sel, props.range);
        }
        if (rangePath) {
          if (sel.road === undefined) {
            c.fillStyle = S.hum06; c.fill(rangePath); c.setLineDash([5, 5]);
          }
          c.lineWidth = sel.road === undefined ? 1.5 : 5;
          c.strokeStyle = S.hum70;
          c.stroke(rangePath);
          c.setLineDash([]);
        }
      }
      if (sel && props.next > 0) {
        if (nk.ri !== sel.ri || nk.si !== sel.si || nk.road !== (sel.road ?? -1) || nk.range !== props.next || nk.cam !== camVer) {
          nk.road = sel.road ?? -1;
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
      if (sel && sel.road === undefined && (props.range > 0 || props.next > 0)) {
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
        c.fillStyle = FX.a(GUARD_COLOR[gd.id], picked ? 0.14 : 0.07);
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

      // 도시 방어막 (위협 · 시설 아래)
      drawDomes(w, now, t);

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

      // 시설 둘레의 연출 (탐지 훑기 · 회복의 빛 · 장비 등급 고리)
      drawFacFx(w, now, t);

      const blockRank = fieldUpgrades.get('checkpoint') ?? 0;
      const visibleRoads = roadSites(w);
      for (const line of visibleRoads) {
        const si = checkpointSite(w, line.ri, line.key);
        const f = w.regions[line.ri].sites[si];
        if (f?.kind !== 'block') continue;
        const level = f.level, active = f.stun <= 0;
        const radius = active ? facRange.get(facilityKey(line.ri, si)) ?? 0 : 0;
        if (skin.block?.id === 'airFilter' && radius) {
          const area = roadFootprint(line.key, radius);
          if (area) {
            c.strokeStyle = FX.a('purple', .19); c.lineWidth = 9; c.stroke(area.path);
            c.strokeStyle = FX.a('purple', .65); c.lineWidth = 1.5;
            c.setLineDash([2, 5]); c.stroke(area.path); c.setLineDash([]);
          }
        }
        const held = gateCounts.get(line.key) ?? 0;
        const to = held > 0 ? 1 : 0;
        let swing = gates.get(line.key);
        if (!swing) {
          swing = { change: now - 170, was: to, to };
          gates.set(line.key, swing);
        }
        const elapsed = still ? 1 : Math.min(1, (now - swing.change) / (swing.to ? 105 : 165));
        const closure = swing.was + (swing.to - swing.was) * elapsed;
        if (swing.to !== to) { swing.was = closure; swing.to = to; swing.change = now; }
        drawCheckpointLine(c, line.x, line.y, line.angle, blockRank, still ? to : closure, held, skin.block?.id ?? 'suit', FX, level, active, line.side);
      }
      for (const pad of visibleRoads) {
        if (sel?.road === pad.key) {
          c.beginPath(); c.arc(pad.x, pad.y, 21, 0, Math.PI * 2);
          c.lineWidth = 2; c.strokeStyle = S.gold; c.stroke();
        }
        if (w.regions[pad.ri].sites[checkpointSite(w, pad.ri, pad.key)] || props.moving !== null) continue;
        // Keep the lane open. A raised arm and a build mark stand on its shoulder.
        c.save();
        c.translate(pad.x, pad.y);
        c.rotate(pad.angle);
        const side = pad.side;
        c.translate(0, side * pad.markerOffset);
        c.fillStyle = S.base90;
        c.strokeStyle = S.gold;
        c.lineCap = 'round';
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(-5, 0); c.lineTo(5, side * 4);
        c.stroke();
        c.strokeStyle = S.base90;
        c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(-2, side * .2); c.lineTo(-1, side * 2.9);
        c.moveTo(2, side * 1.7); c.lineTo(3, side * 4.3);
        c.stroke();
        c.translate(-6, 0);
        c.rotate(-pad.angle);
        c.beginPath(); c.arc(0, 0, 6.5, 0, 2 * Math.PI); c.fill();
        c.strokeStyle = S.gold; c.lineWidth = 1; c.stroke();
        c.strokeStyle = S.ink;
        c.lineWidth = 2;
        c.beginPath(); c.moveTo(-3, 0); c.lineTo(3, 0); c.moveTo(0, -3); c.lineTo(0, 3); c.stroke();
        c.restore();
      }
      for (let i = signals.length - 1; i >= 0; i--) {
        const pulse = signals[i], age = now - pulse.at;
        if (age >= 760 || !watchRanges.has(pulse.key)) { signals.splice(i, 1); continue; }
        if (age < 0) continue;
        const from = siteXY[Math.floor(pulse.key / 4)]?.[pulse.key % 4];
        if (!from) continue;
        const contact = byUid.get(pulse.uid);
        let x: number, y: number;
        if (contact?.vis && (contact.flags & F_DETECTED)) {
          x = contact.x0 + (contact.x1 - contact.x0) * a;
          y = contact.y0 + (contact.y1 - contact.y0) * a;
        } else {
          if (!project(pulse.lat, pulse.lon)) continue;
          x = P.x; y = P.y;
        }
        const sensorRank = fieldUpgrades.get('radar') ?? 0;
        drawWatchSignal(c, { x: from.x, y: from.y + stationSignalY(sensorRank) }, x, y, age, watchTint(skin.detect?.id, FX), still, pulse.assisted,
          skin.detect?.id, sensorRank);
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
          if (f?.kind === 'block') continue; // A legacy roadside slot may still own a gate.
          const isSel = !!sel && sel.road === undefined && sel.ri === k && sel.si === j;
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
            const roadside = f.kind === 'respond' || f.kind === 'detect';
            if (roadside) {
              const key = k * 4 + j;
              const mount = mounts.get(key);
              const follow = mount && mount.followAt <= now;
              const aim = mount ? (follow ? mount.follow : mount.aim) : Math.atan2(regXY[k].y - y, regXY[k].x - x);
              const since = mount ? now - (follow ? mount.followAt : mount.fired) : Infinity;
              const lit = f.kind === 'detect' && signals.some(pulse => pulse.key === key && now >= pulse.at && now - pulse.at < 500);
              drawFieldStructure(c, skin[f.kind]?.id, f.kind === 'detect', x, y, aim, since, t * 1.4 + key, lit, stun, still, fieldUpgrades.get(FACILITY_UPGRADE[f.kind]) ?? 0);
            } else {
              c.beginPath(); c.arc(x, y, 13, 0, Math.PI * 2);
              c.fillStyle = S.base90; c.fill();
              c.lineWidth = 1.4 + f.level * 0.5;
              c.strokeStyle = stun ? S.ink30 : f.level === 3 ? S.gold : S.hum; c.stroke();
              glyph(p.fac[f.kind], x, y, 15, stun ? S.ink45 : S.ink, 2);
            }
            const field = FACILITY_UPGRADE[f.kind];
            if (fieldUpgrades.has(field)) drawFieldRank(c, roadside ? x + 7 : x, roadside ? y + 20 : y, fieldTint(field, FX), fieldUpgrades.get(field));
            else if (stun && fieldUpgrades.has('insulation')) drawFieldRank(c, x, y, fieldTint('insulation', FX));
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
        if (skin.block?.id === 'airFilter' && m.checkpointSlow > 0 && !(m.flags & (F_HELD | F_STUN | F_SEAL))) {
          const body = enemyRadius(m, zoom);
          drawCheckpointDrag(c, x, y, m.ang, body + 2, m.checkpointSlow, FX);
        }
        drawMob(m, x, y, zoom, now, t);
      }
      // 덧그림 (붙잡힘 · 표시 · 드러남)을 한꺼번에
      c.lineWidth = 1.4;
      for (const m of live) {
        if (!m.vis || !(m.flags & (F_HELD | F_MARK | F_REVEAL | F_SEAL))) continue;
        const x = m.x0 + (m.x1 - m.x0) * a;
        const y = m.y0 + (m.y1 - m.y0) * a;
        const r = enemyRadius(m, zoom) + 3.5;
        if (m.flags & F_HELD) {
          const strength = effectPower(skin.block, fieldUpgrades.get('checkpoint') ?? 0);
          drawHeld(x, y, r, t, strength);
          // The lit portion retreats as the actual hold expires. The enemy remains visible between the jaws.
          const remaining = m.holdMax ? Math.min(1, m.holdLeft / m.holdMax) : 0;
          c.fillStyle = S.base90;
          c.fillRect(x - r - 1, y + r + 2, r * 2 + 2, 3.5);
          c.fillStyle = fieldTint('checkpoint', FX);
          c.fillRect(x - r, y + r + 3, r * 2 * remaining, 1.7);
          c.lineWidth = 1.4;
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
        if (m.flags & F_DETECTED && (now - m.acquiredAt < 650 || now - m.hitT < 260)) {
          const strength = effectPower(skin.detect, fieldUpgrades.get('radar') ?? 0);
          const p = still ? 1 : Math.min(1, (now - m.acquiredAt) / 220);
          const d = r + 2 + (1 - p) * 5;
          const tick = 2.5 + strength * .85;
          c.strokeStyle = FX.solid[colorIndex(m.flags & F_THERMAL ? 'orange' : 'teal')];
          c.lineWidth = 1.3 + strength * .45;
          c.beginPath();
          for (let side = -1; side <= 1; side += 2) {
            c.moveTo(x + side * (d - tick), y - tick); c.lineTo(x + side * d, y); c.lineTo(x + side * (d - tick), y + tick);
          }
          c.stroke();
          c.lineWidth = 1.4;
        }
        if (m.flags & F_REVEAL) {
          if ((m.flags & F_TRACK) && !(m.flags & F_DETECTED)) {
            drawTraceClock(c, x, y, r + 3, m.traceLeft, m.traceMax, watchTint('sewageKit', FX));
            continue;
          }
          if (m.flags & (F_TRACK | F_THERMAL)) {
            c.save();
            c.translate(x, y);
            c.strokeStyle = FX.solid[colorIndex(m.flags & F_THERMAL ? 'orange' : 'water')];
            c.lineWidth = 1.6;
            c.beginPath();
            for (let corner = 0; corner < 4; corner++) {
              c.moveTo(-r, -r + 3); c.lineTo(-r, -r); c.lineTo(-r + 3, -r);
              c.rotate(Math.PI / 2);
            }
            c.stroke(); c.restore();
          }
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
        if (!gd.away) {
          drawGuardMotif(c, gd.id, x, y, 14, t + k * 1.3, FX, still);
          drawComm(gd, x, y, t + k * 0.7);
          if (fieldUpgrades.has('coordination')) drawFieldRank(c, x, y, fieldTint('coordination', FX));
        }
      });

      // 효과: 탄 (대응 칸 장비) · 입자 (불티 · 조각 · 빛)
      drawShots(now);
      parts.draw(c, now, FX);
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
      // 지도 전체의 큰 연출 (지도자 능력 · 지휘 장비 · 수호자 기술)
      drawBigs(now);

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
        const text = xpText(f.xp);
        c.strokeText(text, f.x, y);
        c.fillStyle = S.hum;
        c.fillText(text, f.x, y);
      }
      c.globalAlpha = 1;

      const teamworkAge = now - teamwork.time;
      if (teamworkAge < 850 && project(teamwork.lat, teamwork.lon) && P.x >= 0 && P.x <= W && P.y >= area.y && P.y <= area.y + area.h - 28) {
        c.save();
        c.font = FONT_CHIP;
        const width = Math.ceil(c.measureText(teamworkLabel).width) + 15;
        const x = Math.max(2, Math.min(W - width - 2, P.x - width / 2)), y = P.y + 11;
        c.globalAlpha = still ? 1 : Math.min(1, (850 - teamworkAge) / 180);
        roundBox(c, x, y, width, 17, 6);
        c.fillStyle = S.base90;
        c.fill();
        c.strokeStyle = S.hum;
        c.lineWidth = 1;
        c.stroke();
        c.fillStyle = S.ink;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(teamworkLabel, x + width / 2, y + 8.5);
        c.restore();
      }
      if (fieldInstall) {
        const elapsed = now - fieldInstall.time;
        if (elapsed >= FIELD_INSTALL_MS) fieldInstall = null;
        else {
          let primary = true;
          for (const anchor of fieldInstall.anchors) {
            const point = fieldPoint(anchor);
            if (!point || point.x < 13 || point.x > W - 13 || point.y < area.y || point.y > area.y + area.h) continue;
            const below = point.y < area.y + 79 && point.y + 53 < area.y + area.h;
            drawFieldInstall(c, point.x, point.y, fieldInstall.id, elapsed, still, FX, primary, below);
            primary = false;
          }
        }
      }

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
            c.fillText(localize(gr.text), gx + 9, gy + 0.5);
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
      // 큰 순간(보스 · 웨이브 정리 · 지도자 능력)의 가장자리 빛. 흔들림은 쓰지 않는다
      const ek = (now - edgeT) / 800;
      if (ek >= 0 && ek < 1) {
        const grad = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.hypot(W, H) * 0.62);
        grad.addColorStop(0, FX.a(edgeCol, 0));
        grad.addColorStop(1, FX.a(edgeCol, 0.34));
        c.globalAlpha = 1 - ek;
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
          if (world?.regions[k].sites[j]?.kind === 'block') continue;
          const d = Math.hypot(siteXY[k][j].x - x, siteXY[k][j].y - y);
          if (d < sd) {
            sd = d;
            sk = k;
            sj = j;
          }
        }
      // Use the same projected positions as the road artwork. Choose a single nearest target.
      let road: RoadPad | undefined;
      let roadDistance = 24;
      if (world) for (const pad of roadSites(world)) {
        const built = !!world.regions[pad.ri].sites[checkpointSite(world, pad.ri, pad.key)];
        // The centre of the lane and the visible booth (or empty +) both respond.
        const lateral = pad.side * (built ? checkpointShoulder(lineRank, skin.block?.id ?? 'suit') + 2 : pad.markerOffset);
        const ahead = built ? 0 : -6;
        const iconX = pad.x - pad.dy * lateral + pad.dx * ahead;
        const iconY = pad.y + pad.dx * lateral + pad.dy * ahead - (built ? 7 : 0);
        const d = Math.min(Math.hypot(pad.x - x, pad.y - y), Math.hypot(iconX - x, iconY - y));
        if (d < roadDistance) { road = pad; roadDistance = d; }
      }
      if (road && (sk < 0 || roadDistance <= sd) && (gBest < 0 || roadDistance < gd)) {
        props.onRoad(road.ri, road.key, { x: road.x, y: road.y });
        return;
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

    let pendingTap: Pt | null = null;
    const onDown = (e: PointerEvent): void => {
      pendingTap = null;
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
        if (drag && !drag.moved && !wasPinch && e.type === 'pointerup') pendingTap = p;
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
    // Open the menu on the completed click. Mounting it on pointerup could let
    // the same finger's compatibility click spend currency on the newly exposed button.
    const onMapClick = () => {
      const point = pendingTap;
      pendingTap = null;
      if (point) tap(point.x, point.y);
    };
    cv.addEventListener('click', onMapClick);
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
        for (let ri = 0; ri < siteXY.length; ri++) siteXY[ri].forEach((s, si) => {
          if (w.regions[ri].sites[si]?.kind !== 'block') hard.push(sq(s, HIT_SITE));
        });
        for (const pad of roadSites(w)) {
          hard.push(sq(pad, 22));
        }
        for (const r of regXY) hard.push(sq(r, HIT_GUARD));
        for (const s of srcXY) soft.push(sq(s, 27));
        for (const l of labels) soft.push({ x: l.x - l.hw, y: l.y, w: l.hw * 2, h: LABEL_H });
        if (w.waves.nextIn > 0 && !w.ended) {
          for (const b of chipAt) if (b) soft.push({ ...b });
          for (const m of fcMarks) if (m.vis) soft.push(sq(m, 10));
        }
        return { hard, soft };
      },
      rangeBox: (ri, si, deg, road) => {
        if (road !== undefined) return roadFootprint(road, deg)?.box ?? null;
        const g = geo;
        const at = selectedCenter({ ri, si, road });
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
        state: () => ({ W, H, area, cam, base, geo, regXY, siteXY, roadSites: world ? roadSites(world) : [], srcXY, fcMarks, chipAt, guards, labels }),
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
      cv.removeEventListener('click', onMapClick);
      cv.removeEventListener('pointerdown', onDown);
      cv.removeEventListener('pointermove', onMove);
      cv.removeEventListener('pointerup', onUp);
      cv.removeEventListener('pointercancel', onUp);
      cv.removeEventListener('pointerleave', onLeave);
      cv.removeEventListener('wheel', onWheel);
      api.current = null;
      if (import.meta.env.DEV) delete (window as unknown as Record<string, unknown>).__defMap;
    };
  }, [locale]);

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
