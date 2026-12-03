import { t, useLocale } from '../i18n/locale';
import { useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import { geoDistance, geoGraticule10, geoOrthographic, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import landTopo from 'world-atlas/land-110m.json';
import { alive } from '@lr/sim-core';
import type { Content, World } from '@lr/sim-core';
import { famView } from '../family';
import { people, pctFine } from '../fmt';
import { Settings } from '../settings';
import type { Theme } from '../settings';
import { Icon } from './Icons';
import { GlobeFx } from './globeFx';
import type { GlobeFrame } from './globeFx';

/* eslint-disable @typescript-eslint/no-explicit-any */
// 지형: 공유 저작물인 공개 지도 데이터(Natural Earth 1:110m)
const LAND: any = feature(landTopo as any, (landTopo as any).objects.land);
const GRATICULE = geoGraticule10();

/** 캔버스는 CSS 변수를 못 읽으므로, 화면 색별 값을 여기 따로 둔다. (r,g,b 묶음은 투명도를 붙여 쓴다) */
interface Palette {
  ink: string;
  sig: string;
  hum: string;
  /** 표식 안쪽과 글자 테두리에 쓰는 바탕색 */
  base: string;
  halo: string;
  sea: [string, string, string];
  land: string;
  coast: string;
  grid: number;
}
const PALETTE: Record<Theme, Palette> = {
  dark: {
    ink: '238,242,246',
    sig: '255,107,53',
    hum: '79,209,197',
    base: '6,14,26',
    halo: '96,170,255',
    sea: ['#1c4064', '#11294a', '#081629'],
    land: '#2b4a5e',
    coast: 'rgba(150,196,214,0.4)',
    grid: 0.045,
  },
  light: {
    ink: '27,36,51',
    sig: '214,66,14',
    hum: '10,122,112',
    base: '255,253,248',
    halo: '70,130,190',
    sea: ['#e2eff6', '#c6deec', '#a8cade'],
    land: '#f6f0df',
    coast: 'rgba(92,108,118,0.6)',
    grid: 0.08,
  },
};
const FONT = '600 12px "Pretendard Variable",Pretendard,"Segoe UI","Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';

interface Pt {
  id: string;
  kind: 'region' | 'refuge';
  x: number;
  y: number;
  r: number;
}

interface View {
  lon: number;
  lat: number;
  zoom: number;
  w: number;
  h: number;
  /** HUD 가 가리는 위·아래 여백 */
  padT: number;
  padB: number;
  hover: string | null;
  drag: null | { x: number; y: number; lon: number; lat: number; moved: boolean };
  /** 두 손가락 확대 */
  touches: Map<number, [number, number]>;
  pinch: null | { dist: number; zoom: number };
  pts: Pt[];
}

/** 권역 하나를 그리는 방법. 멸망 설계는 세계 상태에서 만들고, 살아남기는 지구 상태에서 만들어 넘긴다. */
export interface RegionMark {
  /** 안쪽 원의 크기 0..1 */
  fill: number;
  tone: 'sig' | 'hum' | 'ink';
  /** 안쪽 원의 진하기 0..1 */
  inten: number;
  /** 주황 번짐 0..1 */
  glow: number;
  /** 바깥 호 0..1 */
  arc: number;
  arcTone: 'sig' | 'hum';
  bold: boolean;
  dashed: boolean;
  cross: boolean;
  /** 연결선: 뜨거운가, 얼마나 열려 있는가 */
  hot: boolean;
  open: number;
  tip: string;
}

/** 권역 표식은 갈래가 정한다 (역병은 감염, 반역은 의존·장악, 전쟁은 위기의 단) */
function worldMarks(world: World, content: Content): RegionMark[] {
  return famView(world.cfg.family).marks(world, content);
}

interface Props {
  /** 멸망 설계의 세계. 없으면 marks 를 그린다 */
  world?: World;
  /** 살아남기 모드의 권역 표식 (권역 순서대로) */
  marks?: RegionMark[];
  /** 처음에 바라볼 권역 */
  center?: string;
  content: Content;
  /** 다시 그리기 신호 */
  version: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
}

const clampZoom = (z: number): number => Math.max(0.7, Math.min(3.2, z));

/**
 * 구형 지구 (정사영 투영).
 * 권역은 원(크기 = 인구). 감염이 도는 곳은 붉게 번지고, 바깥 호는 문명 지수다.
 * 색 정보에는 모양을 함께 쓴다 — 붕괴는 가위표, 국경 통제는 점선 테, 피난처는 마름모.
 */
export function Globe({ world, marks: given, center: centerId, content, version, selected, onSelect }: Props) {
  const locale = useLocale();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const tipTimer = useRef(0);
  const marksRef = useRef<RegionMark[]>([]);
  // 효과 캔버스: 지구와 같은 투영을 쓰고(frameRef), 일지의 새 줄을 연출로 바꾼다 (globeFx.ts)
  const fxRef = useRef<HTMLCanvasElement>(null);
  const fxEng = useRef<GlobeFx | null>(null);
  const frameRef = useRef<GlobeFrame | null>(null);
  const worldRef = useRef(world);
  worldRef.current = world;
  const start = content.regions.find((r) => r.id === (world ? world.cfg.startRegion : centerId));
  const view = useRef<View>({
    lon: start ? start.lon : 0,
    lat: start ? Math.max(-35, Math.min(45, start.lat)) : 15,
    zoom: 1,
    w: 0,
    h: 0,
    padT: 0,
    padB: 0,
    hover: null,
    drag: null,
    touches: new Map(),
    pinch: null,
    pts: [],
  });

  const draw = (): void => {
    const cv = canvasRef.current;
    const v = view.current;
    if (!cv || v.w < 10 || v.h < 10) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, v.w, v.h);
    const P = PALETTE[Settings.theme];
    const INK = P.ink;
    // 갈래 색: 역병 주황 · 반역 보라 · 전쟁 진홍
    const SIGNAL = world ? famView(world.cfg.family).signal(Settings.theme) : P.sig;
    const HUM = P.hum;
    const BASE = P.base;

    const availH = Math.max(80, v.h - v.padT - v.padB);
    const cx = v.w / 2;
    const cy = v.padT + availH / 2;
    // 낮은 화면(휴대폰 가로)에서는 지구를 HUD 뒤로 조금 넘치게 키운다
    const base = Math.min(v.w * 0.47, availH * (availH < 340 ? 0.66 : 0.47));
    const R = base * v.zoom;
    // 작은 화면에서는 권역 표식도 함께 줄인다
    const ms = Math.max(0.6, Math.min(1.1, base / 320));
    const proj = geoOrthographic().scale(R).translate([cx, cy]).rotate([-v.lon, -v.lat]).clipAngle(90).precision(0.5);
    const path = geoPath(proj, ctx);

    // 대기: 구 바깥으로 번지는 옅은 빛
    const halo = ctx.createRadialGradient(cx, cy, R * 0.96, cx, cy, R * 1.16);
    halo.addColorStop(0, `rgba(${P.halo},0.22)`);
    halo.addColorStop(1, `rgba(${P.halo},0)`);
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.16, 0, Math.PI * 2);
    ctx.fill();

    // 바다: 왼쪽 위에서 빛이 드는 구
    const sea = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
    sea.addColorStop(0, P.sea[0]);
    sea.addColorStop(0.65, P.sea[1]);
    sea.addColorStop(1, P.sea[2]);
    ctx.beginPath();
    path({ type: 'Sphere' });
    ctx.fillStyle = sea;
    ctx.fill();

    // 경위선
    ctx.beginPath();
    path(GRATICULE);
    ctx.strokeStyle = `rgba(${INK},${P.grid})`;
    ctx.lineWidth = 0.5;
    ctx.stroke();

    // 땅
    ctx.beginPath();
    path(LAND);
    ctx.fillStyle = P.land;
    ctx.fill();
    ctx.strokeStyle = P.coast;
    ctx.lineWidth = 0.7;
    ctx.stroke();

    const center: [number, number] = [v.lon, v.lat];
    frameRef.current = { proj, cx, cy, R, ms, zoom: v.zoom, center };
    const byId = new Map(content.regions.map((d, i) => [d.id, i]));
    const marks = given ?? (world ? worldMarks(world, content) : []);
    marksRef.current = marks;

    // 감염의 번짐: 유병률이 높을수록 넓고 짙게
    ctx.save();
    ctx.beginPath();
    path({ type: 'Sphere' });
    ctx.clip();
    for (let i = 0; i < content.regions.length; i++) {
      const d = content.regions[i];
      const m = marks[i];
      if (!m || m.glow <= 0) continue;
      if (geoDistance([d.lon, d.lat], center) > Math.PI / 2 - 0.03) continue;
      const p = proj([d.lon, d.lat]);
      if (!p) continue;
      const inten = m.glow;
      const rr = (4 + Math.sqrt(d.pop / 1e9) * 11) * Math.sqrt(v.zoom) * ms;
      const br = rr * (1.8 + 2.4 * inten);
      const g = ctx.createRadialGradient(p[0], p[1], rr * 0.4, p[0], p[1], br);
      g.addColorStop(0, `rgba(${SIGNAL},${0.55 * inten})`);
      g.addColorStop(1, `rgba(${SIGNAL},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p[0], p[1], br, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 연결
    for (const l of content.links) {
      const ia = byId.get(l.a);
      const ib = byId.get(l.b);
      if (ia === undefined || ib === undefined) continue;
      const a = marks[ia];
      const b = marks[ib];
      if (!a || !b) continue;
      const da = content.regions[ia];
      const db = content.regions[ib];
      const hot = a.hot || b.hot;
      const open = a.open * b.open;
      const alpha = (hot ? 0.5 : 0.12) * (0.3 + 0.7 * open) * (0.5 + 0.5 * l.w);
      ctx.beginPath();
      path({
        type: 'LineString',
        coordinates: [
          [da.lon, da.lat],
          [db.lon, db.lat],
        ],
      });
      ctx.setLineDash(l.kind === 'land' ? [] : l.kind === 'sea' ? [7, 4] : [2, 4]);
      ctx.strokeStyle = hot ? `rgba(${SIGNAL},${alpha})` : `rgba(${INK},${alpha})`;
      ctx.lineWidth = hot ? 1.3 : 0.8;
      ctx.stroke();
    }
    ctx.setLineDash([]);

    const pts: Pt[] = [];
    ctx.font = FONT;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';

    // 권역
    for (let i = 0; i < content.regions.length; i++) {
      const d = content.regions[i];
      const m = marks[i];
      if (!m) continue;
      if (geoDistance([d.lon, d.lat], center) > Math.PI / 2 - 0.03) continue;
      const p = proj([d.lon, d.lat]);
      if (!p) continue;
      const [x, y] = p;
      const rr = (4 + Math.sqrt(d.pop / 1e9) * 11) * Math.sqrt(v.zoom) * ms;
      pts.push({ id: d.id, kind: 'region', x, y, r: rr });
      const live = m.fill;
      const tone = m.tone === 'sig' ? SIGNAL : m.tone === 'hum' ? HUM : INK;

      // 원래 인구의 자리 (비어 가는 것이 보이도록)
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${BASE},0.82)`;
      ctx.fill();
      ctx.strokeStyle = `rgba(${INK},${m.bold ? 0.85 : 0.4})`;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 살아 있는 사람: 안쪽 원. 붉을수록 유병률이 높다
      if (live > 0.02) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.5, rr * live - 1.5), 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${tone},${m.inten})`;
        ctx.fill();
      }

      // 문명 지수: 바깥 호
      const civ = m.arc;
      ctx.beginPath();
      ctx.arc(x, y, rr + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * civ);
      ctx.strokeStyle = m.arcTone === 'sig' ? `rgba(${SIGNAL},0.95)` : `rgba(${HUM},0.9)`;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.lineCap = 'butt';

      // 국경 통제: 점선 테
      if (m.dashed) {
        ctx.beginPath();
        ctx.arc(x, y, rr + 8, 0, Math.PI * 2);
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = `rgba(${INK},0.55)`;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 붕괴: 가위표
      if (m.cross) {
        const k = rr * 0.62;
        ctx.beginPath();
        ctx.moveTo(x - k, y - k);
        ctx.lineTo(x + k, y + k);
        ctx.moveTo(x + k, y - k);
        ctx.lineTo(x - k, y + k);
        ctx.strokeStyle = `rgba(${INK},0.95)`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      const isSel = selected === d.id;
      const isHover = v.hover === d.id;
      if (isSel) {
        ctx.beginPath();
        ctx.arc(x, y, rr + 12, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${INK},0.95)`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      if (isSel || isHover || v.zoom >= 1.35 || d.pop >= 2.5e8) {
        const tx = x + rr + 9;
        ctx.strokeStyle = `rgba(${BASE},0.85)`;
        ctx.lineWidth = 3.5;
        ctx.strokeText(t(d.name), tx, y);
        ctx.fillStyle = `rgba(${INK},${isSel || isHover ? 1 : 0.82})`;
        ctx.fillText(t(d.name), tx, y);
      }
    }

    // 피난처: 마름모
    for (let i = 0; world && i < content.refuges.length; i++) {
      const d = content.refuges[i];
      const f = world.refuges[i];
      if (geoDistance([d.lon, d.lat], center) > Math.PI / 2 - 0.03) continue;
      const p = proj([d.lon, d.lat]);
      if (!p) continue;
      const [x, y] = p;
      const k = 5;
      pts.push({ id: d.id, kind: 'refuge', x, y, r: 9 });
      ctx.beginPath();
      ctx.moveTo(x, y - k);
      ctx.lineTo(x + k, y);
      ctx.lineTo(x, y + k);
      ctx.lineTo(x - k, y);
      ctx.closePath();
      const gone = f.pop < d.pop * 0.1;
      ctx.fillStyle = f.infected ? `rgba(${SIGNAL},0.95)` : `rgba(${BASE},0.9)`;
      ctx.fill();
      if (f.cut) ctx.setLineDash([2, 2]);
      ctx.strokeStyle = `rgba(${HUM},${gone ? 0.3 : 0.95})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);
      if (v.hover === d.id) {
        ctx.strokeStyle = `rgba(${BASE},0.85)`;
        ctx.lineWidth = 3.5;
        ctx.strokeText(t(d.name), x + 10, y);
        ctx.fillStyle = `rgba(${INK},1)`;
        ctx.fillText(t(d.name), x + 10, y);
      }
    }
    v.pts = pts;
    fxEng.current?.redraw();
  };

  const drawRef = useRef(draw);
  drawRef.current = draw;

  // 상태가 바뀔 때마다 다시 그린다
  useEffect(() => {
    fxEng.current?.sync(worldRef.current);
    drawRef.current();
  }, [version, selected, locale]);

  // 크기 변화
  useEffect(() => {
    const wrap = wrapRef.current;
    const cv = canvasRef.current;
    if (!wrap || !cv) return;
    const fit = (): void => {
      const rect = wrap.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const css = getComputedStyle(wrap);
      view.current.w = rect.width;
      view.current.h = rect.height;
      view.current.padT = parseFloat(css.getPropertyValue('--hud-top')) || 0;
      view.current.padB = parseFloat(css.getPropertyValue('--hud-bottom')) || 0;
      cv.width = Math.max(1, Math.round(rect.width * dpr));
      cv.height = Math.max(1, Math.round(rect.height * dpr));
      cv.style.width = `${rect.width}px`;
      cv.style.height = `${rect.height}px`;
      fxEng.current?.resize(rect.width, rect.height, dpr);
      drawRef.current();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  // 효과 캔버스 (멸망 설계의 사건 연출 · 상시 효과). 지구가 사라지면 고리도 멈춘다
  useEffect(() => {
    const cv = fxRef.current;
    if (!cv) return;
    const eng = new GlobeFx(cv, content, () => frameRef.current, () => marksRef.current);
    fxEng.current = eng;
    eng.resize(view.current.w, view.current.h, window.devicePixelRatio || 1);
    eng.sync(worldRef.current);
    // 개발용 손잡이: 창이 뒤에 있어 rAF 가 멈췄을 때 콘솔에서 한 프레임씩 그려 본다
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__globeFx = eng;
    return () => {
      eng.dispose();
      fxEng.current = null;
      if (import.meta.env.DEV) delete (window as unknown as Record<string, unknown>).__globeFx;
    };
  }, [content]);

  const pick = (x: number, y: number, slack = 6): Pt | null => {
    let best: Pt | null = null;
    let bestD = Infinity;
    for (const p of view.current.pts) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d <= p.r + slack && d < bestD) {
        best = p;
        bestD = d;
      }
    }
    return best;
  };

  const local = (e: ReactPointerEvent<HTMLCanvasElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [e.clientX - rect.left, e.clientY - rect.top];
  };

  const showTip = (p: Pt | null, x: number, y: number): void => {
    const tip = tipRef.current;
    if (!tip) return;
    window.clearTimeout(tipTimer.current);
    if (!p) {
      tip.style.display = 'none';
      return;
    }
    let text = '';
    if (p.kind === 'region') {
      const i = content.regions.findIndex((d) => d.id === p.id);
      text = marksRef.current[i]?.tip ?? '';
    } else if (world) {
      const i = content.refuges.findIndex((d) => d.id === p.id);
      const d = content.refuges[i];
      const f = world.refuges[i];
      text = `피난처 · ${d.name}\n${people(f.pop)}명 · 격리 ${d.isolation}${f.infected ? '\n유입됨' : ''}${f.cut ? '\n보급 끊김' : ''}`;
    }
    tip.textContent = text;
    tip.style.display = 'block';
    tip.style.left = `${Math.max(8, Math.min(x + 14, view.current.w - 190))}px`;
    tip.style.top = `${Math.max(view.current.padT + 4, y - 10)}px`;
  };

  const pinchDist = (): number => {
    const ps = [...view.current.touches.values()];
    return ps.length >= 2 ? Math.hypot(ps[0][0] - ps[1][0], ps[0][1] - ps[1][1]) : 0;
  };

  const onDown = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    const [x, y] = local(e);
    const v = view.current;
    v.touches.set(e.pointerId, [x, y]);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (v.touches.size >= 2) {
      v.drag = null;
      v.pinch = { dist: pinchDist(), zoom: v.zoom };
      return;
    }
    v.drag = { x, y, lon: v.lon, lat: v.lat, moved: false };
  };

  const onMove = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    const [x, y] = local(e);
    const v = view.current;
    if (v.touches.has(e.pointerId)) v.touches.set(e.pointerId, [x, y]);
    if (v.pinch && v.touches.size >= 2) {
      const d = pinchDist();
      if (v.pinch.dist > 0 && d > 0) {
        v.zoom = clampZoom(v.pinch.zoom * (d / v.pinch.dist));
        drawRef.current();
      }
      return;
    }
    if (v.drag) {
      const dx = x - v.drag.x;
      const dy = y - v.drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 5) v.drag.moved = true;
      if (v.drag.moved) {
        const k = 90 / (Math.min(v.w, v.h) * 0.45 * v.zoom);
        v.lon = v.drag.lon - dx * k;
        v.lat = Math.max(-80, Math.min(80, v.drag.lat + dy * k));
        showTip(null, 0, 0);
        drawRef.current();
      }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    const p = pick(x, y);
    const id = p ? p.id : null;
    showTip(p, x, y);
    if (id !== v.hover) {
      v.hover = id;
      e.currentTarget.style.cursor = p && p.kind === 'region' ? 'pointer' : 'grab';
      drawRef.current();
    }
  };

  const onUp = (e: ReactPointerEvent<HTMLCanvasElement>): void => {
    const v = view.current;
    v.touches.delete(e.pointerId);
    if (v.pinch) {
      if (v.touches.size < 2) v.pinch = null;
      v.drag = null;
      return;
    }
    const drag = v.drag;
    v.drag = null;
    if (drag && !drag.moved) {
      const [x, y] = local(e);
      const p = pick(x, y, e.pointerType === 'mouse' ? 6 : 14);
      if (p && p.kind === 'region') onSelect(p.id);
      else if (p && p.kind === 'refuge' && e.pointerType !== 'mouse') {
        showTip(p, x, y);
        tipTimer.current = window.setTimeout(() => showTip(null, 0, 0), 2600);
      }
    }
  };

  const onLeave = (): void => {
    view.current.hover = null;
    showTip(null, 0, 0);
    drawRef.current();
  };

  const zoomBy = (k: number): void => {
    view.current.zoom = clampZoom(view.current.zoom * k);
    drawRef.current();
  };

  const onWheel = (e: ReactWheelEvent<HTMLCanvasElement>): void => zoomBy(e.deltaY > 0 ? 0.9 : 1.1);

  return (
    <div className="globe" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={onLeave}
        onWheel={onWheel}
        aria-label="지구. 끌어서 돌리고, 휠이나 두 손가락으로 확대하고, 권역을 눌러 고릅니다."
      />
      <canvas ref={fxRef} className="globe-fx" aria-hidden="true" />
      <div className="tip" ref={tipRef} />
      <div className="zoom">
        <button className="icon-btn small" onClick={() => zoomBy(1.25)} aria-label="확대">
          <Icon name="plus" size={16} />
        </button>
        <button className="icon-btn small" onClick={() => zoomBy(0.8)} aria-label="축소">
          <Icon name="minus" size={16} />
        </button>
      </div>
    </div>
  );
}
