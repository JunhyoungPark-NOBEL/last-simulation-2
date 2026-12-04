import { useEffect, useRef } from 'react';
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo';
import { atlasLand } from './atlasLand';
import type { Family, RegionDef, StageDef } from '@lr/sim-core';
import { content } from '@lr/content';
import { MAP, type LevelDef } from '@lr/defense';
import { Settings } from '../settings';
import { t, useLocale } from '../i18n/locale';

/**
 * 시나리오 그림: 천천히 도는 지구 위에 갈래마다 다른 흔적을 얹는다.
 *  역병 — 사람 많은 곳에서 번지는 주황 얼룩과 항로를 따라 움직이는 점
 *  반역 — 권역을 잇는 보라색 연결망과 그 위를 오가는 신호
 *  전쟁 — 대륙 사이를 넘는 탄도 궤적과 착탄 지점의 고리
 *  복합 — 셋을 조금씩 함께 (살아남기의 마지막 장)
 * guard 를 켜면 지구를 감싸는 청록 방어선 고리가 돈다 (살아남기 카드).
 * 그림 파일 없이 게임의 지구 그림과 같은 방식으로 그린다 (어두운·밝은 화면 색 모두).
 */

/* eslint-disable @typescript-eslint/no-explicit-any */
const GRID = geoGraticule10();

type LonLat = [number, number];
export type ArtKind = Family | 'mixed';

const ACCENT: Record<ArtKind, { dark: string; light: string }> = {
  bio: { dark: '255,107,53', light: '217,80,28' },
  ai: { dark: '164,147,255', light: '106,82,224' },
  war: { dark: '255,92,120', light: '207,44,74' },
  mixed: { dark: '79,209,197', light: '10,122,112' },
};
/** 방어선 고리의 색 (--hum) */
const HUM = { dark: '79,209,197', light: '10,122,112' };
const THEME = {
  dark: { sea: ['#173a5c', '#0e2442', '#071426'], land: '#2a4759', coast: 'rgba(150,196,214,0.32)', grid: 'rgba(238,242,246,0.05)', ink: '238,242,246' },
  light: { sea: ['#e4f0f6', '#c9e0ec', '#aacbdd'], land: '#f5efdf', coast: 'rgba(92,108,118,0.5)', grid: 'rgba(27,36,51,0.07)', ink: '27,36,51' },
};

/** 작은 결정적 난수 (그림이 매번 같게) */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

interface Arc {
  a: LonLat;
  b: LonLat;
  /** 이 호를 지나는 점의 출발 시각 차 */
  phase: number;
  speed: number;
}
interface Spot {
  p: LonLat;
  r: number;
  phase: number;
}
interface Scene {
  spots: Spot[];
  arcs: Arc[];
  lon0: number;
  lat0: number;
}

const ll = (id: string): LonLat | null => {
  const r = content.regions.find((x) => x.id === id);
  return r ? [r.lon, r.lat] : null;
};

function sceneOf(f: Family): Scene {
  const R = content.regions;
  const rnd = rng(f === 'bio' ? 11 : f === 'ai' ? 23 : 37);
  const byPop = [...R].sort((a, b) => b.pop * (0.5 + b.urban) - a.pop * (0.5 + a.urban));
  if (f === 'bio') {
    const hubs = [...R].sort((a, b) => b.hub - a.hub).slice(0, 7);
    const src = byPop[0];
    return {
      lon0: src.lon - 20,
      lat0: 18,
      spots: byPop.slice(0, 11).map((r) => ({ p: [r.lon, r.lat], r: 0.5 + Math.sqrt(r.pop / byPop[0].pop) * 0.9, phase: rnd() * 6 })),
      arcs: hubs.filter((h) => h !== src).map((h) => ({ a: [src.lon, src.lat] as LonLat, b: [h.lon, h.lat] as LonLat, phase: rnd(), speed: 0.12 + rnd() * 0.1 })),
    };
  }
  if (f === 'ai') {
    const arcs: Arc[] = [];
    for (const l of content.links) {
      const a = ll(l.a);
      const b = ll(l.b);
      if (a && b && rnd() < 0.62) arcs.push({ a, b, phase: rnd(), speed: 0.18 + rnd() * 0.22 });
    }
    return {
      lon0: 10,
      lat0: 24,
      spots: R.map((r) => ({ p: [r.lon, r.lat] as LonLat, r: 0.4 + r.science * 0.8, phase: rnd() * 6 })),
      arcs,
    };
  }
  // 전쟁: 북반구의 큰 권역들 사이를 넘는 궤적
  const north = byPop.filter((r) => r.lat > 15).slice(0, 8);
  const arcs: Arc[] = [];
  for (let i = 0; i < 7; i++) {
    const a = north[Math.floor(rnd() * north.length)];
    let b = north[Math.floor(rnd() * north.length)];
    if (a === b) b = north[(north.indexOf(a) + 3) % north.length];
    arcs.push({ a: [a.lon, a.lat], b: [b.lon, b.lat], phase: rnd(), speed: 0.1 + rnd() * 0.07 });
  }
  return { lon0: 60, lat0: 32, spots: [], arcs };
}

const SCENES: Partial<Record<Family, Scene>> = {};
const scene = (f: Family): Scene => (SCENES[f] ??= sceneOf(f));
/** 복합 그림의 처음 시점 */
const MIXED_VIEW = { lon0: 40, lat0: 26 };

/** 방어선 고리 위의 시설 표시: 연결이 많은 권역 */
let GUARD_SPOTS: LonLat[] | null = null;
const guardSpots = (): LonLat[] => (GUARD_SPOTS ??= [...content.regions].sort((a, b) => b.hub - a.hub).slice(0, 9).map((r) => [r.lon, r.lat] as LonLat));

/** 살아남기도 첫 웨이브가 실제로 들어오는 길의 출발점을 찍는다. */
function firstWaveOrigin(level: LevelDef): string {
  const group = level.waves[0].g.reduce((first, next) => (next[3] ?? 0) < (first[3] ?? 0) ? next : first);
  const mapRoute = level.routes[group[2]];
  return MAP[level.map].routes[mapRoute][0];
}

export function StageCover(props: { stage: StageDef } | { level: LevelDef }) {
  const locale = useLocale();
  const selection = 'stage' in props ? props.stage : props.level;
  const regionId = 'stage' in props ? props.stage.region : firstWaveOrigin(props.level);
  const focus = content.regions.find(r => r.id === regionId);
  return <section className="stage-cover" role="img" aria-label={focus && t(`출발 권역 · ${focus.name}`, locale)}>
    <ScenarioArt family={selection.family} guard={'level' in props} focus={focus} selectionId={selection.id} />
  </section>;
}

export function ScenarioArt({ family, still = false, guard = false, focus, selectionId }: {
  family: ArtKind;
  still?: boolean;
  guard?: boolean;
  focus?: RegionDef;
  selectionId?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const locale = useLocale();
  const lastCenter = useRef<LonLat | null>(null);
  const theme = Settings.theme;

  useEffect(() => {
    const el = wrap.current;
    const canvas = cv.current;
    if (!el || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const mixed = family === 'mixed';
    const layers: Family[] = focus ? [] : mixed ? ['bio', 'ai', 'war'] : [family];
    const view = mixed ? MIXED_VIEW : scene(family);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const origin: LonLat = lastCenter.current ?? [view.lon0 + 20, view.lat0];
    const destination: LonLat | undefined = focus && [focus.lon, focus.lat];
    const flight = destination && geoInterpolate(origin, destination);
    const distance = destination ? geoDistance(origin, destination) : 0;
    const duration = distance > .001 ? Math.min(1050, 340 + 320 * distance) : 0;
    const settleTime = duration + 340;
    let w = 0;
    let h = 0;
    let raf = 0;
    let visible = true;
    let lastDraw = 0;
    let clock = 0;
    let lastTime = 0;

    const draw = (now: number): void => {
      if (w < 10 || h < 10) return;
      const t = still || motion.matches ? 4 : now / 1000;
      const T = THEME[theme];
      const A0 = ACCENT[family][theme];
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const R = Math.min(w * 0.43, h * 0.46) * (guard ? 0.92 : 1);
      const cx = w / 2;
      const cy = h * (destination ? 0.5 : 0.52);
      const fraction = duration && !motion.matches ? Math.min(1, now / duration) : 1;
      const eased = fraction * fraction * (3 - 2 * fraction);
      const center: LonLat = destination && flight
        ? fraction === 1 ? destination : flight(eased)
        : [view.lon0 + t * 5, view.lat0];
      lastCenter.current = center;
      const proj = geoOrthographic().scale(R).translate([cx, cy]).rotate([-center[0], -center[1], 0]).clipAngle(90).precision(0.6);
      const path = geoPath(proj, ctx);
      const front = (p: LonLat, m = 0.02): boolean => geoDistance(p, center) < Math.PI / 2 - m;

      // 갈래 색의 옅은 대기
      const haloEdge = Math.min(R * 1.32, cx, cy, w - cx, h - cy);
      const halo = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, haloEdge);
      halo.addColorStop(0, `rgba(${A0},${theme === 'dark' ? 0.26 : 0.18})`);
      halo.addColorStop(1, `rgba(${A0},0)`);
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);

      // 바다
      const sea = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      sea.addColorStop(0, T.sea[0]);
      sea.addColorStop(0.6, T.sea[1]);
      sea.addColorStop(1, T.sea[2]);
      ctx.beginPath();
      path({ type: 'Sphere' } as any);
      ctx.fillStyle = sea;
      ctx.fill();

      // 경위선
      ctx.beginPath();
      path(GRID as any);
      ctx.strokeStyle = family === 'ai' ? `rgba(${A0},${theme === 'dark' ? 0.12 : 0.14})` : T.grid;
      ctx.lineWidth = 0.6;
      ctx.stroke();

      // 땅
      ctx.beginPath();
      path(atlasLand);
      ctx.fillStyle = T.land;
      ctx.fill();
      ctx.strokeStyle = T.coast;
      ctx.lineWidth = 0.6;
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      path({ type: 'Sphere' } as any);
      ctx.clip();

      for (const f of layers) {
        const A = ACCENT[f][theme];
        const sc = scene(f);
        if (f === 'bio') {
          // 번지는 얼룩
          const spots = mixed ? sc.spots.slice(0, 6) : sc.spots;
          for (const s of spots) {
            if (!front(s.p)) continue;
            const xy = proj(s.p);
            if (!xy) continue;
            const pulse = 0.75 + 0.25 * Math.sin(t * 1.3 + s.phase);
            const r = R * 0.085 * s.r * pulse * (mixed ? 0.8 : 1);
            const g = ctx.createRadialGradient(xy[0], xy[1], 0, xy[0], xy[1], r);
            g.addColorStop(0, `rgba(${A},0.85)`);
            g.addColorStop(0.45, `rgba(${A},0.35)`);
            g.addColorStop(1, `rgba(${A},0)`);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(xy[0], xy[1], r, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 호 (역병: 항로, 반역: 연결망)
        if (f !== 'war') {
          const arcs = mixed ? sc.arcs.filter((_, k) => k % (f === 'ai' ? 3 : 2) === 0) : sc.arcs;
          ctx.lineWidth = f === 'ai' ? 0.8 : 1;
          ctx.strokeStyle = `rgba(${A},${f === 'ai' ? 0.34 : 0.4})`;
          for (const a of arcs) {
            ctx.beginPath();
            path({ type: 'LineString', coordinates: [a.a, a.b] } as any);
            ctx.stroke();
          }
          // 호를 따라 움직이는 점
          for (const a of arcs) {
            const k = (t * a.speed + a.phase) % 1;
            const p = geoInterpolate(a.a, a.b)(k) as LonLat;
            if (!front(p, 0.04)) continue;
            const xy = proj(p);
            if (!xy) continue;
            ctx.fillStyle = `rgba(${A},0.95)`;
            ctx.beginPath();
            ctx.arc(xy[0], xy[1], f === 'ai' ? 1.6 : 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        if (f === 'ai') {
          // 권역 마디: 작은 네모 (연산 거점)
          const spots = mixed ? sc.spots.filter((_, k) => k % 2 === 0) : sc.spots;
          for (const s of spots) {
            if (!front(s.p)) continue;
            const xy = proj(s.p);
            if (!xy) continue;
            const on = 0.55 + 0.45 * Math.max(0, Math.sin(t * 0.9 + s.phase));
            const z = 2.2 + s.r * 2.2;
            ctx.fillStyle = `rgba(${A},${0.35 + on * 0.55})`;
            ctx.fillRect(xy[0] - z / 2, xy[1] - z / 2, z, z);
          }
        }
      }
      ctx.restore();


      if (layers.includes('war')) {
        // 탄도 궤적: 지표에서 떠올랐다 내려앉는 호 + 앞머리 + 착탄 고리
        const A = ACCENT.war[theme];
        const arcs = mixed ? scene('war').arcs.slice(0, 3) : scene('war').arcs;
        for (const a of arcs) {
          const interp = geoInterpolate(a.a, a.b);
          const span = geoDistance(a.a, a.b);
          const lift = R * Math.min(0.36, 0.12 + span * 0.16);
          const k = (t * a.speed + a.phase) % 1.25;
          const head = Math.min(1, k);
          const pts: [number, number, boolean][] = [];
          for (let i = 0; i <= 40; i++) {
            const s = (i / 40) * head;
            const p = interp(s) as LonLat;
            const xy = proj(p);
            if (!xy) continue;
            const dx = xy[0] - cx;
            const dy = xy[1] - cy;
            const d = Math.hypot(dx, dy) || 1;
            const up = Math.sin(Math.PI * s) * lift;
            pts.push([xy[0] + (dx / d) * up, xy[1] + (dy / d) * up, front(p, -0.25)]);
          }
          if (pts.length < 2 || !front(a.a, -0.2)) continue;
          ctx.lineWidth = 1.2;
          for (let i = 1; i < pts.length; i++) {
            if (!pts[i][2]) break;
            const alpha = 0.15 + 0.75 * (i / pts.length);
            ctx.strokeStyle = `rgba(${A},${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(pts[i - 1][0], pts[i - 1][1]);
            ctx.lineTo(pts[i][0], pts[i][1]);
            ctx.stroke();
          }
          const end = pts[pts.length - 1];
          if (k < 1 && end[2]) {
            ctx.fillStyle = `rgba(${A},1)`;
            ctx.beginPath();
            ctx.arc(end[0], end[1], 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
          // 착탄 뒤 번지는 고리
          if (k >= 1 && front(a.b)) {
            const xy = proj(a.b);
            if (xy) {
              const q = (k - 1) / 0.25;
              ctx.strokeStyle = `rgba(${A},${(1 - q) * 0.9})`;
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.arc(xy[0], xy[1], 3 + q * R * 0.12, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        }
      }

      // 둥근 빛 테두리
      ctx.beginPath();
      path({ type: 'Sphere' } as any);
      ctx.strokeStyle = `rgba(${A0},${theme === 'dark' ? 0.45 : 0.35})`;
      ctx.lineWidth = 1;
      ctx.stroke();

      if (destination) {
        // 고정된 권역 점이 지구와 함께 움직이고, 선택한 점의 고리가 중앙에서 닫힌다.
        const tone = guard ? HUM[theme] : A0;
        for (const region of content.regions) {
          const point: LonLat = [region.lon, region.lat];
          if (region === focus || !front(point)) continue;
          const xy = proj(point);
          if (!xy) continue;
          ctx.beginPath();
          ctx.arc(xy[0], xy[1], Math.max(1.35, R * .012), 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${T.ink},.46)`;
          ctx.fill();
        }
        const target = proj(destination);
        if (label.current) {
          const tag = label.current;
          tag.hidden = !target || !front(destination);
          if (target && !tag.hidden) {
            const halfWidth = tag.offsetWidth / 2;
            const tagX = Math.max(halfWidth + 4, Math.min(w - halfWidth - 4, target[0]));
            const below = target[1] < tag.offsetHeight + 20;
            tag.style.left = `${tagX}px`;
            tag.style.top = `${below ? target[1] + 13 : target[1] - 13 - tag.offsetHeight}px`;
            tag.style.setProperty('--pin-offset', `${target[0] - tagX}px`);
            tag.classList.toggle('below', below);
          }
        }
        if (target && front(destination)) {
          const [x, y] = target;
          const r = Math.min(10, Math.max(6, R * .065));
          const settle = motion.matches ? 1 : Math.max(0, Math.min(1, (now - duration) / (settleTime - duration)));
          ctx.beginPath();
          ctx.arc(x, y, r + 5 * (1 - settle), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${tone},.88)`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(x, y, r * .54, 0, Math.PI * 2);
          ctx.fillStyle = `rgb(${tone})`;
          ctx.fill();
          ctx.strokeStyle = theme === 'dark' ? '#f8faf9' : '#fffdfa';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      } else if (guard) {
        // 방어선: 지구를 감싸고 천천히 도는 점선 고리 + 연결이 많은 권역의 시설 표시
        const H = HUM[theme];
        const rr = R * 1.13;
        ctx.save();
        ctx.setLineDash([R * 0.07, R * 0.045]);
        ctx.lineDashOffset = -t * R * 0.06;
        ctx.strokeStyle = `rgba(${H},${theme === 'dark' ? 0.75 : 0.85})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        for (const p of guardSpots()) {
          if (!front(p, 0.1)) continue;
          const xy = proj(p);
          if (!xy) continue;
          const z = 3.2;
          ctx.save();
          ctx.translate(xy[0], xy[1]);
          ctx.rotate(Math.PI / 4);
          ctx.fillStyle = `rgba(${H},0.95)`;
          ctx.strokeStyle = theme === 'dark' ? 'rgba(7,17,31,0.9)' : 'rgba(255,255,255,0.95)';
          ctx.lineWidth = 1;
          ctx.fillRect(-z, -z, z * 2, z * 2);
          ctx.strokeRect(-z, -z, z * 2, z * 2);
          ctx.restore();
        }
      }
    };

    const loop = (now: number): void => {
      clock += lastTime ? now - lastTime : 0;
      lastTime = now;
      if (!destination || clock < settleTime) raf = requestAnimationFrame(loop);
      // 초당 30장이면 충분하다 (전지·발열)
      if (now - lastDraw < 32 && (!destination || clock < settleTime)) return;
      lastDraw = now;
      draw(clock);
    };

    const updateMotion = (): void => {
      cancelAnimationFrame(raf);
      lastTime = 0;
      if (!visible || document.hidden) return;
      if (destination && motion.matches) clock = settleTime;
      draw(clock);
      if (!still && !motion.matches && (!destination || clock < settleTime)) raf = requestAnimationFrame(loop);
    };

    const size = (): void => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = Math.max(1, el.clientWidth);
      h = Math.max(1, el.clientHeight);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      draw(clock);
    };
    const ro = new ResizeObserver(size);
    ro.observe(el);
    size();
    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver === 'function') {
      io = new IntersectionObserver((es) => {
        visible = es.some((e) => e.isIntersecting && e.intersectionRatio >= .45);
        updateMotion();
      }, { threshold: [.45] });
      io.observe(el);
    }
    document.addEventListener('visibilitychange', updateMotion);
    motion.addEventListener('change', updateMotion);
    updateMotion();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io?.disconnect();
      document.removeEventListener('visibilitychange', updateMotion);
      motion.removeEventListener('change', updateMotion);
    };
  }, [family, still, guard, theme, focus, selectionId, locale]);

  return (
    <div ref={wrap} className="scn-art" aria-hidden="true">
      <canvas ref={cv} />
      {focus && <span ref={label} className="stage-map-label" hidden>{t(focus.name, locale)}</span>}
    </div>
  );
}
