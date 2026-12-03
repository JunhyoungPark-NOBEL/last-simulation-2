/**
 * 멸망 설계 지구 위의 연출 (기획서/12_디자인_아트.md 6절).
 * 지구 캔버스 위에 효과 전용 캔버스를 한 장 더 올린다 (눌림은 지구로 통과).
 *
 * - 사건: 일지에 새로 오른 줄을 읽어 꼬리별 · 파문 · 충격파 · 궤적 등을 띄운다.
 *   자리는 경위도로 들고 있다가 그릴 때마다 투영한다 (지구를 돌려도 붙어 있다). 작은 입자만 화면 좌표다.
 * - 상시: 뜨거운 연결선을 따라 흐르는 입자, 붕괴 권역의 연기, 핵겨울의 회색 막, 피난처 방어막,
 *   위기의 붉은 고리, 장악된 권역의 격자.
 * - 예산 (7절): 입자 120 · 사건 24. 사건이 없으면 상시 효과만 30fps, 그것도 없으면 멈춘다.
 *   움직임 줄이기면 상시 움직임을 끄고, 사건은 움직이지 않는 표식으로 잠깐 보였다 사라진다.
 */
import { geoDistance, geoInterpolate } from 'd3-geo';
import type { GeoProjection } from 'd3-geo';
import type { Content, LogEntry, World } from '@lr/sim-core';
import { Settings } from '../settings';
import type { Theme } from '../settings';
import { P_SHARD, P_SMOKE, P_SPARK, Particles, colorIndex, fxStyle, glow } from './battleFx';
import type { FxColor, FxStyle } from './battleFx';

const TAU = Math.PI * 2;
/** 이만큼 넘어가면 지구 뒤쪽 (Globe 와 같은 문턱) */
const HIDE = Math.PI / 2 - 0.03;
const REC_N = 24;
const PART_N = 120;
/** 한 번에 받는 사건 연출 상한 (빠르게 돌릴 때 어지럽지 않게) */
const PER_SYNC = 10;
/** 핵 궤적이 날아가는 시간 (ms). 같은 때 오른 '핵' 줄의 폭발은 이만큼 늦춘다 */
const FLY = 1200;

type LL = [number, number];
type Interp = (t: number) => LL;
type Pt = [number, number];

/** Globe 가 마지막으로 그린 투영 (효과도 같은 것을 쓴다) */
export interface GlobeFrame {
  proj: GeoProjection;
  cx: number;
  cy: number;
  R: number;
  /** 작은 화면의 표식 배율 */
  ms: number;
  zoom: number;
  center: LL;
}

/** 권역 표식 가운데 연결선 흐름에 쓰는 것 (Globe 의 RegionMark) */
export interface FlowMark {
  hot: boolean;
  open: number;
}

type Kind =
  | 'comet'
  | 'ripple'
  | 'rim'
  | 'tighten'
  | 'ring'
  | 'alarm'
  | 'collapse'
  | 'shatter'
  | 'scan'
  | 'blackout'
  | 'grid'
  | 'fold'
  | 'bloom'
  | 'missile'
  | 'blast'
  | 'emp';

interface Rec {
  kind: Kind;
  t0: number;
  life: number;
  /** 자리 (꼬리별 · 궤적은 a → b) */
  a: LL;
  b: LL;
  ip: Interp | null;
  /** 권역 원의 크기를 정할 인구 (0 = 권역이 아님) */
  pop: number;
  /** 세기: 위기의 단, 경보 단계, 폭발 크기 */
  n: number;
  col: FxColor;
}

const reducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (u: number): number => 1 - (1 - u) * (1 - u);
const clamp01 = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);
/** Globe 의 권역 원 반지름과 같은 식 */
const regionR = (pop: number, f: GlobeFrame): number => (4 + Math.sqrt(pop / 1e9) * 11) * Math.sqrt(f.zoom) * f.ms;
const famColor = (w: World | undefined): FxColor => (w?.cfg.family === 'ai' ? 'ai' : w?.cfg.family === 'war' ? 'war' : 'bio');

export class GlobeFx {
  private readonly c: CanvasRenderingContext2D | null;
  private readonly recs: Rec[] = Array.from({ length: REC_N }, () => ({
    kind: 'ripple' as Kind,
    t0: -1e9,
    life: 1,
    a: [0, 0] as LL,
    b: [0, 0] as LL,
    ip: null,
    pop: 0,
    n: 0,
    col: 'white' as FxColor,
  }));
  private ri = 0;
  private readonly parts = new Particles(PART_N);
  private world: World | undefined;
  /** 읽은 일지의 끝: 마지막 줄의 날과 그날 읽은 줄 수 (일지는 400줄에서 앞을 잘라 낸다) */
  private lastT = -1;
  private nAt = 0;
  private raf = 0;
  private drawnAt = -1e9;
  private theme: Theme | null = null;
  private FX: FxStyle = fxStyle('dark');
  private readonly still = reducedMotion();
  private w = 0;
  private h = 0;
  private dpr = 1;
  /** 상시 효과가 있는가 (sync · redraw 때 다시 잰다) */
  private amb = false;
  private readonly reg: Map<string, number>;
  private readonly ref: Map<string, number>;
  private readonly regLL: LL[];
  private readonly refLL: LL[];
  private readonly links: Array<{ ia: number; ib: number; ip: Interp }> = [];
  /** 진영 → 가장 큰 권역의 자리 (궤적의 출발 · 도착) */
  private readonly bloc = new Map<string, LL>();

  constructor(
    private readonly cv: HTMLCanvasElement,
    private readonly content: Content,
    private readonly frame: () => GlobeFrame | null,
    private readonly marks: () => ReadonlyArray<FlowMark | undefined>,
  ) {
    this.c = cv.getContext('2d');
    this.parts.on = !this.still;
    this.reg = new Map(content.regions.map((d, i) => [d.id, i]));
    this.ref = new Map(content.refuges.map((d, i) => [d.id, i]));
    this.regLL = content.regions.map((d) => [d.lon, d.lat]);
    this.refLL = content.refuges.map((d) => [d.lon, d.lat]);
    for (const l of content.links) {
      const ia = this.reg.get(l.a);
      const ib = this.reg.get(l.b);
      if (ia === undefined || ib === undefined) continue;
      this.links.push({ ia, ib, ip: geoInterpolate(this.regLL[ia], this.regLL[ib]) });
    }
    for (const b of content.war?.blocs ?? []) {
      let best = -1;
      for (const id of b.regions) {
        const i = this.reg.get(id);
        if (i !== undefined && (best < 0 || content.regions[i].pop > content.regions[best].pop)) best = i;
      }
      if (best >= 0) this.bloc.set(b.id, this.regLL[best]);
    }
  }

  // ───────── 바깥에서 부르는 것 ─────────

  /** 지구 상자의 크기 (CSS px) */
  resize(w: number, h: number, dpr: number): void {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.cv.width = Math.max(1, Math.round(w * dpr));
    this.cv.height = Math.max(1, Math.round(h * dpr));
    this.cv.style.width = `${w}px`;
    this.cv.style.height = `${h}px`;
    this.redraw();
  }

  /** 세계가 한 걸음 나아갔다: 새 일지 줄을 연출로 바꾸고 고리를 켠다 */
  sync(world: World | undefined): void {
    if (world !== this.world) {
      // 되감기 · 새 판 · 다시 열기: 남은 연출을 지운다. 0일이면 첫 줄부터(첫 감염의 꼬리별), 아니면 지난 줄은 건너뛴다
      this.world = world;
      this.clear();
      if (world && world.tick > 0) this.markRead(world.log);
      else {
        this.lastT = -1;
        this.nAt = 0;
      }
    }
    if (world) this.read(world);
    this.amb = this.ambient();
    this.kick();
  }

  /** 지구를 돌리거나 키웠다: 지구와 같은 프레임에 맞춰 그린다 */
  redraw(): void {
    const now = performance.now();
    this.amb = this.ambient();
    this.draw(now);
    this.drawnAt = now;
    this.kick();
  }

  dispose(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  // ───────── 고리 ─────────

  private kick(): void {
    if (this.raf || typeof requestAnimationFrame !== 'function') return;
    if (!this.busy(performance.now()) && !(this.amb && !this.still)) return;
    this.raf = requestAnimationFrame(this.loop);
  }

  private busy(now: number): boolean {
    if (this.parts.alive(now)) return true;
    for (const r of this.recs) if (now < r.t0 + r.life) return true;
    return false;
  }

  private readonly loop = (now: number): void => {
    this.raf = 0;
    const busy = this.busy(now);
    const amb = this.amb && !this.still;
    // 사건이 있으면 매 프레임, 상시 효과만이면 30fps, 움직임 줄이기면 나타나고 사라질 때만
    const gap = busy ? (this.still ? 200 : 0) : 33;
    if (!busy && !amb) {
      this.draw(now);
      return;
    }
    if (now - this.drawnAt >= gap - 2) {
      this.draw(now);
      this.drawnAt = now;
    }
    this.raf = requestAnimationFrame(this.loop);
  };

  private ambient(): boolean {
    const w = this.world;
    if (!w || w.ended) return false;
    if ((w.nuke?.winter ?? 0) > 0.02) return true;
    if (w.war && w.war.crises.length > 0) return true;
    if (w.ai && w.ai.regions.some((r) => !r.shut && r.ctrl >= 0.3)) return true;
    if (w.regions.some((r) => r.collapsed)) return true;
    const m = this.marks();
    for (const l of this.links) {
      const a = m[l.ia];
      const b = m[l.ib];
      if (a && b && (a.hot || b.hot) && a.open * b.open >= 0.05) return true;
    }
    return false;
  }

  // ───────── 일지 → 연출 ─────────

  private clear(): void {
    for (const r of this.recs) r.t0 = -1e9;
    this.parts.clear();
  }

  private markRead(log: LogEntry[]): void {
    const last = log[log.length - 1];
    if (!last) {
      this.lastT = -1;
      this.nAt = 0;
      return;
    }
    let n = 0;
    for (let i = log.length - 1; i >= 0 && log[i].t === last.t; i--) n++;
    this.lastT = last.t;
    this.nAt = n;
  }

  private read(w: World): void {
    const log = w.log;
    let i = log.length;
    while (i > 0 && log[i - 1].t > this.lastT) i--;
    let j = i;
    while (j > 0 && log[j - 1].t === this.lastT) j--;
    const from = j + Math.min(this.nAt, i - j);
    if (from >= log.length) return;
    const now = performance.now();
    // 궤적이 있는 줄(교환 · 발사)이 함께 왔으면 '핵' 줄의 폭발을 궤적이 닿을 때로 늦춘다
    let fly = 0;
    for (let k = from; k < log.length; k++) {
      const c = log[k].code;
      if (c === 'warExchange' || c === 'warLimited' || c === 'aiNukeLaunch' || c === 'warRetaliate') fly = FLY;
    }
    let budget = PER_SYNC;
    for (let k = from; k < log.length && budget > 0; k++) budget -= this.on(w, log[k], now, fly);
    this.markRead(log);
  }

  private add(kind: Kind, t0: number, life: number, a: LL, pop = 0, n = 0, col: FxColor = 'white', b: LL | null = null, ip: Interp | null = null): void {
    const r = this.recs[this.ri];
    this.ri = (this.ri + 1) % REC_N;
    r.kind = kind;
    r.t0 = t0;
    r.life = life;
    r.a = a;
    r.b = b ?? a;
    r.ip = ip;
    r.pop = pop;
    r.n = n;
    r.col = col;
  }

  /** 지금 살아 있는 그 종류의 연출 수 (흔한 사건이 화면을 덮지 않게) */
  private count(kind: Kind, now: number): number {
    let n = 0;
    for (const r of this.recs) if (r.kind === kind && now < r.t0 + r.life) n++;
    return n;
  }

  /** 반역: 장악도(또는 의존도)가 높은 권역 n 곳 */
  private top(w: World, n: number, key: 'ctrl' | 'dep'): number[] {
    const ai = w.ai;
    if (!ai) return [];
    return ai.regions
      .map((r, i) => [i, r.shut ? -1 : r[key]] as const)
      .filter(([, v]) => v > 0)
      .sort((x, y) => y[1] - x[1])
      .slice(0, n)
      .map(([i]) => i);
  }

  /** 한 줄을 연출로. 쓴 연출 수를 돌려준다 */
  private on(w: World, e: LogEntry, now: number, fly: number): number {
    const sig = famColor(w);
    const A = e.args;
    const regOf = (k: string): number => {
      const v = A[k];
      return typeof v === 'string' ? (this.reg.get(v) ?? -1) : -1;
    };
    const LLr = (i: number): LL => this.regLL[i];
    const pop = (i: number): number => this.content.regions[i].pop;
    const i = regOf('region');
    switch (e.code) {
      case 'start':
        if (i < 0) return 0;
        this.add('ripple', now, 1300, LLr(i), pop(i), 2, sig);
        return 1;
      case 'seed': {
        if (i < 0) return 0;
        const s = regOf('from');
        if (s >= 0 && s !== i && this.count('comet', now) < 6) {
          this.add('comet', now, 1500, LLr(s), pop(i), 0, sig, LLr(i), geoInterpolate(LLr(s), LLr(i)));
          return 1;
        }
        if (this.count('ripple', now) >= 8) return 0;
        this.add('ripple', now, 1000, LLr(i), pop(i), 1, sig);
        return 1;
      }
      case 'alert':
        this.add('rim', now, 1500, [0, 0], 0, Number(A.level) || 1, sig);
        return 1;
      case 'phase':
        this.add('rim', now, 1700, [0, 0], 0, 3, 'gold');
        return 1;
      case 'aiShutdownStart':
        this.add('rim', now, 1500, [0, 0], 0, 1, 'teal');
        return 1;
      case 'bioBorders': {
        // 국경 통제: 통제가 걸린 권역(없으면 큰 권역)마다 점선 고리가 조여든다
        let list = w.regions.map((r, k) => [k, r.border] as const).filter(([, v]) => v > 0.01);
        if (!list.length) list = w.regions.map((_, k) => [k, 1] as const);
        const ks = list
          .map(([k]) => k)
          .sort((x, y) => pop(y) - pop(x))
          .slice(0, 10);
        ks.forEach((k, q) => this.add('tighten', now + q * 70, 1300, LLr(k), pop(k), 0, 'silver'));
        return ks.length;
      }
      case 'bioLift':
        if (i < 0) return 0;
        this.add('ripple', now, 1000, LLr(i), pop(i), 1, 'teal');
        return 1;
      case 'pillarCollapse':
        if (i < 0) return 0;
        this.add('ring', now, 1100, LLr(i), pop(i), 0, 'silver');
        return 1;
      case 'regionCollapse':
        if (i < 0) return 0;
        this.add('collapse', now, 1800, LLr(i), pop(i), 0, sig);
        this.debris(LLr(i), pop(i), now);
        return 1;
      case 'refugeInfected':
      case 'refugeCut': {
        const v = A.refuge;
        const k = typeof v === 'string' ? (this.ref.get(v) ?? -1) : -1;
        if (k < 0) return 0;
        const col: FxColor = e.code === 'refugeInfected' ? 'red' : 'amber';
        this.add('shatter', now, 1000, this.refLL[k], 0, 0, col);
        const p = this.at(this.refLL[k]);
        if (p) this.parts.burst(now, P_SHARD, col, p[0], p[1] - 6, 7, 60, 800, 2.2, 0.8, -Math.PI / 2, Math.PI * 1.2, 2.5, 140);
        return 1;
      }
      case 'aiReveal':
        this.add('scan', now, 1400, [0, 0], 0, 0, 'ai');
        return 1;
      case 'aiBlackout':
      case 'aiTakeover':
      case 'aiSwarm': {
        const n = e.code === 'aiSwarm' ? 3 : Math.min(6, Math.max(1, Number(A.n) || 1));
        const ks = this.top(w, n, 'ctrl');
        const dark = e.code === 'aiBlackout';
        ks.forEach((k, q) => this.add(dark ? 'blackout' : 'grid', now + q * 90, dark ? 1700 : 1600, LLr(k), pop(k), 0, dark ? 'warm' : 'ai'));
        if (e.code === 'aiSwarm') this.add('rim', now, 1500, [0, 0], 0, 2, 'ai');
        return ks.length + (e.code === 'aiSwarm' ? 1 : 0);
      }
      case 'aiShut':
        if (i < 0) return 0;
        this.add('fold', now, 1200, LLr(i), pop(i), 0, 'teal');
        return 1;
      case 'aiRelight':
        if (i < 0) return 0;
        this.add('bloom', now, 1300, LLr(i), pop(i), 0, 'ai');
        return 1;
      case 'aiPlague': {
        const ks = this.top(w, Math.min(3, Math.max(1, Number(A.n) || 1)), 'dep');
        ks.forEach((k, q) => this.add('ripple', now + q * 120, 1100, LLr(k), pop(k), 1, 'bio'));
        return ks.length;
      }
      case 'aiNukeLaunch': {
        const a = this.bloc.get(String(A.bloc));
        const b = this.bloc.get(String(A.at));
        if (!a || !b) return 0;
        const m = Math.min(3, Math.max(1, Number(A.n) || 1));
        for (let q = 0; q < m; q++) this.missile(a, b, now + q * 200 + (A.back ? 450 : 0), q);
        return m;
      }
      case 'warRetaliate': {
        const a = this.bloc.get(String(A.a));
        const b = this.bloc.get(String(A.b));
        if (!a || !b) return 0;
        this.missile(b, a, now, 0);
        this.missile(b, a, now + 220, 1);
        return 2;
      }
      case 'warExchange':
      case 'warLimited': {
        if (i < 0) return 0;
        const cr = w.war?.crises.find((c) => c.region === A.region);
        const blocs = this.content.war?.blocs ?? [];
        const ba = cr ? this.bloc.get(blocs[cr.a]?.id ?? '') : undefined;
        const bb = cr ? this.bloc.get(blocs[cr.b]?.id ?? '') : undefined;
        if (e.code === 'warLimited') {
          if (!ba) return 0;
          this.missile(ba, LLr(i), now, 0);
          return 1;
        }
        if (!ba || !bb) return 0;
        for (let q = 0; q < 4; q++) this.missile(q % 2 ? bb : ba, q % 2 ? ba : bb, now + q * 160, q);
        return 4;
      }
      case 'nuke':
        if (i < 0) return 0;
        this.blast(LLr(i), pop(i), now + fly, 1);
        return 1;
      case 'warEndgame':
        if (i < 0) return 0;
        this.blast(LLr(i), pop(i), now + fly, 2);
        return 1;
      case 'warCrisis':
      case 'warSpill':
        if (i < 0) return 0;
        this.add('ring', now, 1300, LLr(i), pop(i), 1, 'war');
        return 1;
      case 'warUp':
        if (i < 0) return 0;
        this.add('ring', now, 1400, LLr(i), pop(i), Math.max(1, Number(A.rung) || 1), 'war');
        return 1;
      case 'warFlash':
        if (i < 0) return 0;
        this.add('ring', now, 1500, LLr(i), pop(i), Math.max(3, Number(A.to) || 3), 'war');
        return 1;
      case 'warAlarm':
      case 'warFrame':
        if (i < 0) return 0;
        this.add('alarm', now, 1300, LLr(i), pop(i), 0, 'amber');
        return 1;
      case 'warBlackout':
        if (i < 0) return 0;
        this.add('emp', now, 1500, LLr(i), pop(i), 0, 'frost');
        return 1;
      default:
        return 0;
    }
  }

  private pt(f: GlobeFrame, ll: LL): Pt | null {
    if (geoDistance(ll, f.center) > HIDE) return null;
    const p = f.proj(ll);
    return p ? [p[0], p[1]] : null;
  }

  /** 지금 화면에서의 자리 (입자를 낼 때) */
  private at(ll: LL): Pt | null {
    const f = this.frame();
    return f ? this.pt(f, ll) : null;
  }

  /** 핵 궤적 하나. 여러 발이면 도착점을 조금씩 벌린다 */
  private missile(a: LL, b: LL, t0: number, q: number): void {
    const to: LL = q ? [b[0] + (q % 2 ? 1.6 : -1.6) * Math.ceil(q / 2), b[1] + ((q % 3) - 1) * 1.3] : b;
    this.add('missile', t0, FLY + 1100, a, 0, 0, 'warm', to, geoInterpolate(a, to));
    this.soot(to, t0 + FLY, 0);
  }

  private blast(ll: LL, pop: number, t0: number, big: number): void {
    this.add('blast', t0, 1700, ll, pop, big, 'warm');
    this.soot(ll, t0, big);
  }

  /** 섬광 뒤의 불티와 그을음 */
  private soot(ll: LL, t0: number, big: number): void {
    const f = this.frame();
    const p = f && this.pt(f, ll);
    if (!f || !p) return;
    this.parts.burst(t0, P_SPARK, 'warm', p[0], p[1], 5 + big * 3, 80 + big * 30, 520, 1.4, 0.5, 0, TAU, 4);
    this.parts.burst(t0 + 140, P_SMOKE, 'silver', p[0], p[1] - 3, 3 + big * 2, 16, 2000, 3 * f.ms, (10 + big * 4) * f.ms, -Math.PI / 2, 1.5, 1.2, -10);
  }

  /** 권역 붕괴: 떨어지는 조각과 오르는 연기 */
  private debris(ll: LL, pop: number, t0: number): void {
    const f = this.frame();
    const p = f && this.pt(f, ll);
    if (!f || !p) return;
    const rr = regionR(pop, f);
    this.parts.burst(t0, P_SHARD, 'silver', p[0], p[1], 7, 46, 1100, 2.2 * f.ms + 0.6, 1, -Math.PI / 2, 2.6, 2, 110);
    this.parts.burst(t0 + 120, P_SMOKE, 'silver', p[0], p[1] - rr * 0.3, 5, 14, 1900, 3 * f.ms, 10 * f.ms, -Math.PI / 2, 1.4, 1.2, -9);
  }

  // ───────── 그리기 ─────────

  private draw(now: number): void {
    const c = this.c;
    if (!c) return;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, this.w, this.h);
    const f = this.frame();
    if (!f) return;
    if (Settings.theme !== this.theme) {
      this.theme = Settings.theme;
      this.FX = fxStyle(this.theme);
    }
    const t = now / 1000;
    const w = this.world;
    c.lineCap = 'round';
    if (w) {
      this.drawWinter(c, f, w, t);
      this.drawSmoke(c, f, w, t);
      this.drawGrid(c, f, w, t);
      this.drawFlows(c, f, w, t);
      this.drawCrises(c, f, w, t);
      this.drawShields(c, f, w);
    }
    this.drawRecs(c, f, now);
    this.parts.draw(c, now, this.FX);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.setLineDash([]);
  }

  private sprite(c: CanvasRenderingContext2D, col: FxColor, x: number, y: number, s: number, a: number): void {
    if (a <= 0) return;
    c.globalAlpha = Math.min(1, a);
    c.globalCompositeOperation = this.FX.add;
    c.drawImage(glow(this.FX.theme, col), x - s, y - s, s * 2, s * 2);
    c.globalCompositeOperation = 'source-over';
  }

  private circle(c: CanvasRenderingContext2D, x: number, y: number, r: number, lw: number, col: FxColor, a: number): void {
    if (a <= 0 || r <= 0) return;
    c.globalAlpha = Math.min(1, a);
    c.lineWidth = lw;
    c.strokeStyle = this.FX.solid[colorIndex(col)];
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.stroke();
  }

  /** 어두운 원 (붕괴 · 정전 · 그을음). 밝은 화면에서는 옅게 */
  private shade(c: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void {
    if (a <= 0 || r <= 0) return;
    c.globalAlpha = Math.min(1, this.FX.theme === 'dark' ? a : a * 0.6);
    c.fillStyle = this.FX.theme === 'dark' ? '#000' : '#2a2020';
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }

  /** 핵겨울: 세기만큼 지구를 덮는 회색 막과 떠도는 그을음 */
  private drawWinter(c: CanvasRenderingContext2D, f: GlobeFrame, w: World, t: number): void {
    const v = w.nuke?.winter ?? 0;
    if (v < 0.02) return;
    const gray = this.FX.theme === 'dark' ? '118,122,132' : '92,96,104';
    c.save();
    c.beginPath();
    c.arc(f.cx, f.cy, f.R, 0, TAU);
    c.clip();
    const g = c.createRadialGradient(f.cx - f.R * 0.3, f.cy - f.R * 0.35, f.R * 0.1, f.cx, f.cy, f.R);
    g.addColorStop(0, `rgba(${gray},${(0.16 * v).toFixed(3)})`);
    g.addColorStop(1, `rgba(${gray},${(0.5 * v).toFixed(3)})`);
    c.globalAlpha = 1;
    c.fillStyle = g;
    c.fillRect(f.cx - f.R, f.cy - f.R, f.R * 2, f.R * 2);
    if (!this.still) {
      c.fillStyle = `rgba(${gray},${Math.min(0.75, 0.3 + 0.5 * v).toFixed(3)})`;
      for (let k = 0; k < 30; k++) {
        const lat = -55 + ((k * 37) % 115);
        const lon = ((((k * 53 + t * (3 + (k % 3) * 1.5)) % 360) + 360) % 360) - 180;
        const p = this.pt(f, [lon, lat]);
        if (p) c.fillRect(p[0] - 0.9, p[1] - 0.9, 1.8, 1.8);
      }
    }
    c.restore();
  }

  /** 무너진 권역에서 오르는 연기 */
  private drawSmoke(c: CanvasRenderingContext2D, f: GlobeFrame, w: World, t: number): void {
    c.fillStyle = this.FX.solid[colorIndex('silver')];
    for (let i = 0; i < w.regions.length; i++) {
      if (!w.regions[i].collapsed || !this.regLL[i]) continue;
      const p = this.pt(f, this.regLL[i]);
      if (!p) continue;
      const rr = regionR(this.content.regions[i].pop, f);
      for (let j = 0; j < 3; j++) {
        const ph = this.still ? (j + 0.5) / 3 : (t * 0.2 + j / 3 + i * 0.13) % 1;
        c.globalAlpha = (1 - ph) * 0.24 * Math.min(1, ph / 0.15);
        c.beginPath();
        c.arc(p[0] + Math.sin(ph * 5 + i) * 3 * f.ms, p[1] - rr * 0.3 - ph * 22 * f.ms, (2.5 + ph * 7) * f.ms, 0, TAU);
        c.fill();
      }
    }
  }

  /** 반역: 장악된 권역을 덮는 보라 격자와 그 위를 지나는 주사선 */
  private drawGrid(c: CanvasRenderingContext2D, f: GlobeFrame, w: World, t: number): void {
    const ai = w.ai;
    if (!ai) return;
    const col = this.FX.solid[colorIndex('ai')];
    for (let i = 0; i < ai.regions.length; i++) {
      const r = ai.regions[i];
      if (r.shut || r.ctrl < 0.3 || !this.regLL[i]) continue;
      const p = this.pt(f, this.regLL[i]);
      if (!p) continue;
      const rad = regionR(this.content.regions[i].pop, f) * 1.9 + 4;
      const k = clamp01((r.ctrl - 0.3) / 0.6);
      this.gridPatch(c, p[0], p[1], rad, Math.max(4, 5 * f.ms), col, 0.1 + 0.2 * k);
      if (!this.still) {
        const yy = p[1] - rad + ((t * 0.45 + i * 0.29) % 1) * rad * 2;
        const half = Math.sqrt(Math.max(0, rad * rad - (yy - p[1]) * (yy - p[1])));
        c.globalAlpha = 0.25 + 0.4 * k;
        c.lineWidth = 1.2;
        c.strokeStyle = col;
        c.beginPath();
        c.moveTo(p[0] - half, yy);
        c.lineTo(p[0] + half, yy);
        c.stroke();
      }
    }
  }

  private gridPatch(c: CanvasRenderingContext2D, x: number, y: number, rad: number, step: number, col: string, a: number): void {
    c.save();
    c.beginPath();
    c.arc(x, y, rad, 0, TAU);
    c.clip();
    c.globalAlpha = a;
    c.strokeStyle = col;
    c.lineWidth = 0.7;
    c.beginPath();
    const n = Math.ceil(rad / step);
    for (let q = -n; q <= n; q++) {
      c.moveTo(x + q * step, y - rad);
      c.lineTo(x + q * step, y + rad);
      c.moveTo(x - rad, y + q * step);
      c.lineTo(x + rad, y + q * step);
    }
    c.stroke();
    c.restore();
  }

  /** 뜨거운 연결선을 따라 흐르는 것: 역병 = 포자, 반역 = 데이터 조각, 전쟁 = 불씨. 뜨거운 쪽에서 나간다 */
  private drawFlows(c: CanvasRenderingContext2D, f: GlobeFrame, w: World, t: number): void {
    if (this.still) return;
    const m = this.marks();
    const fam = w.cfg.family ?? 'bio';
    const col = famColor(w);
    const solid = this.FX.solid[colorIndex(col)];
    let n = 0;
    for (let li = 0; li < this.links.length; li++) {
      const l = this.links[li];
      const a = m[l.ia];
      const b = m[l.ib];
      if (!a || !b || !(a.hot || b.hot)) continue;
      const open = a.open * b.open;
      if (open < 0.05) continue;
      if (++n > 40) break;
      const rev = b.hot && !a.hot;
      for (let j = 0; j < 2; j++) {
        const u = (t / 3.4 + j / 2 + li * 0.37) % 1;
        const p = this.pt(f, l.ip(rev ? 1 - u : u));
        if (!p) continue;
        const fade = Math.min(1, u / 0.12, (1 - u) / 0.12) * (0.45 + 0.55 * open);
        if (fam === 'ai') {
          const s = 1.3 * f.ms + 0.5;
          c.globalAlpha = fade;
          c.fillStyle = solid;
          c.fillRect(p[0] - s, p[1] - s, s * 2, s * 2);
        } else {
          const flick = fam === 'war' ? 0.6 + 0.4 * Math.sin(t * 17 + li * 3 + j) : 1;
          this.sprite(c, col, p[0], p[1], (fam === 'war' ? 3.6 : 4.6) * (0.7 + 0.3 * f.ms), fade * flick);
        }
      }
    }
  }

  /** 전쟁: 타오르는 위기마다 붉은 고리. 단이 높을수록 크고 빠르게 뛴다 */
  private drawCrises(c: CanvasRenderingContext2D, f: GlobeFrame, w: World, t: number): void {
    const war = w.war;
    if (!war) return;
    for (const cr of war.crises) {
      const i = this.reg.get(cr.region);
      if (i === undefined) continue;
      const p = this.pt(f, this.regLL[i]);
      if (!p) continue;
      const rad = regionR(this.content.regions[i].pop, f) + 7 + cr.rung * 2.2 * f.ms;
      const pulse = this.still ? 0.5 : 0.5 + 0.5 * Math.sin(t * (2.2 + cr.rung * 0.5));
      const a = 0.22 + 0.45 * pulse;
      this.circle(c, p[0], p[1], rad, 1.4 + cr.rung * 0.18, 'war', a);
      if (cr.rung >= 4) this.circle(c, p[0], p[1], rad + 4, 0.9, 'war', a * 0.5);
    }
  }

  /** 피난처 방어막: 성하면 청록 유리 반구, 보급이 끊기면 점선, 뚫리면 깨진 붉은 호 */
  private drawShields(c: CanvasRenderingContext2D, f: GlobeFrame, w: World): void {
    for (let i = 0; i < this.refLL.length; i++) {
      const st = w.refuges[i];
      const d = this.content.refuges[i];
      if (!st || !d || st.pop < d.pop * 0.1) continue;
      const p = this.pt(f, this.refLL[i]);
      if (!p) continue;
      const x = p[0];
      const y = p[1] + 4;
      const r = 11;
      const col: FxColor = st.infected ? 'red' : st.cut ? 'amber' : 'teal';
      const solid = this.FX.solid[colorIndex(col)];
      if (!st.infected) {
        c.globalAlpha = st.cut ? 0.06 : 0.13;
        c.fillStyle = solid;
        c.beginPath();
        c.arc(x, y, r, Math.PI, TAU);
        c.closePath();
        c.fill();
      }
      c.globalAlpha = st.infected ? 0.85 : 0.75;
      c.strokeStyle = solid;
      c.lineWidth = 1.3;
      if (st.cut && !st.infected) c.setLineDash([2.5, 2.5]);
      c.beginPath();
      if (st.infected) {
        c.arc(x - 1.5, y, r, Math.PI * 1.04, Math.PI * 1.4);
        c.moveTo(x + 1.5 + Math.cos(Math.PI * 1.58) * r, y + Math.sin(Math.PI * 1.58) * r);
        c.arc(x + 1.5, y, r, Math.PI * 1.58, Math.PI * 1.96);
      } else {
        c.arc(x, y, r, Math.PI, TAU);
        // 유리의 반사광
        c.moveTo(x + Math.cos(Math.PI * 1.22) * (r - 3), y + Math.sin(Math.PI * 1.22) * (r - 3));
        c.arc(x, y, r - 3, Math.PI * 1.22, Math.PI * 1.42);
      }
      c.stroke();
      c.setLineDash([]);
    }
  }

  /** 지구 위 한 점에 높이를 준다 (궤적이 땅에서 떠 보이게): 바깥쪽 + 위쪽 */
  private lift(f: GlobeFrame, p: Pt, h: number): Pt {
    return [p[0] + (p[0] - f.cx) * h * 0.6, p[1] + (p[1] - f.cy) * h * 0.6 - h * f.R * 0.25];
  }

  private drawRecs(c: CanvasRenderingContext2D, f: GlobeFrame, now: number): void {
    const FX = this.FX;
    for (const r of this.recs) {
      const age = now - r.t0;
      if (age < 0 || age >= r.life) continue;
      if (this.still) {
        this.drawStill(c, f, r);
        continue;
      }
      const u = age / r.life;
      const ci = colorIndex(r.col);
      switch (r.kind) {
        case 'comet': {
          const travel = 900;
          if (age < travel && r.ip) {
            const v = ease(age / travel);
            c.strokeStyle = FX.solid[ci];
            let prev: Pt | null = null;
            for (let q = 6; q >= 0; q--) {
              const p = this.pt(f, r.ip(Math.max(0, v - q * 0.04)));
              if (p && prev) {
                c.globalAlpha = (1 - q / 7) * 0.9;
                c.lineWidth = (1 - q / 7) * 2.6 + 0.4;
                c.beginPath();
                c.moveTo(prev[0], prev[1]);
                c.lineTo(p[0], p[1]);
                c.stroke();
              }
              prev = p;
            }
            if (prev) this.sprite(c, r.col, prev[0], prev[1], 7 * f.ms + 2, 1);
          } else {
            const p = this.pt(f, r.b);
            if (!p) break;
            const k = (age - travel) / (r.life - travel);
            this.rings(c, p, regionR(r.pop, f), k, 22 * f.ms, r.col);
            if (k < 0.3) this.sprite(c, r.col, p[0], p[1], 10 * f.ms + 3, 1 - k / 0.3);
          }
          break;
        }
        case 'ripple': {
          const p = this.pt(f, r.a);
          if (!p) break;
          this.rings(c, p, regionR(r.pop, f), u, (14 + r.n * 6) * f.ms, r.col);
          if (u < 0.25) this.sprite(c, r.col, p[0], p[1], 9 * f.ms + 2, 1 - u / 0.25);
          break;
        }
        case 'rim': {
          // 지구 테두리를 한 바퀴 도는 빛 (경보 · 국면). 단계가 높으면 테 전체가 한 번 밝아진다
          const th = -Math.PI / 2 + ease(u) * TAU;
          const fade = u < 0.08 ? u / 0.08 : 1 - u * 0.6;
          c.strokeStyle = FX.solid[ci];
          for (let q = 0; q < 8; q++) {
            c.globalAlpha = fade * (1 - q / 8);
            c.lineWidth = 3.4 - q * 0.32;
            c.beginPath();
            c.arc(f.cx, f.cy, f.R + 1.5, th - (q + 1) * 0.11, th - q * 0.11);
            c.stroke();
          }
          this.sprite(c, r.col, f.cx + Math.cos(th) * (f.R + 1.5), f.cy + Math.sin(th) * (f.R + 1.5), 13, fade);
          if (r.n >= 2) this.circle(c, f.cx, f.cy, f.R + 2, 5, r.col, 0.22 * (1 - u));
          break;
        }
        case 'tighten': {
          const p = this.pt(f, r.a);
          if (!p) break;
          const rr = regionR(r.pop, f);
          c.setLineDash([3, 3]);
          c.lineDashOffset = -age * 0.02;
          this.circle(c, p[0], p[1], rr + 8 + (1 - ease(u)) * 20 * f.ms, 1.3, r.col, u < 0.2 ? u / 0.2 : 1 - (u - 0.2) / 0.8);
          c.setLineDash([]);
          c.lineDashOffset = 0;
          break;
        }
        case 'ring': {
          const p = this.pt(f, r.a);
          if (!p) break;
          const rr = regionR(r.pop, f);
          const span = (12 + r.n * 5) * f.ms;
          for (let z = 0; z < (r.n >= 3 ? 2 : 1); z++) {
            const v = clamp01(u * 1.15 - z * 0.2);
            if (v <= 0) continue;
            this.circle(c, p[0], p[1], rr + 4 + ease(v) * span, 2.6 * (1 - v) + 0.6, r.col, 1 - v);
          }
          break;
        }
        case 'alarm': {
          // 오경보: 호박색 점선 고리가 세 번 깜빡인다
          const p = this.pt(f, r.a);
          if (!p || Math.floor(age / 170) % 2) break;
          c.setLineDash([4, 3]);
          this.circle(c, p[0], p[1], regionR(r.pop, f) + 10 * f.ms, 2, r.col, 0.95 - u * 0.4);
          c.setLineDash([]);
          break;
        }
        case 'collapse': {
          // 무너짐: 어두운 충격파가 번지고 그 테가 붉게 남는다
          const p = this.pt(f, r.a);
          if (!p) break;
          const rr = regionR(r.pop, f);
          const e = ease(u);
          this.shade(c, p[0], p[1], rr * (1 + 2.2 * e), 0.42 * (1 - u));
          this.circle(c, p[0], p[1], rr + e * 30 * f.ms, 3 * (1 - u) + 0.6, r.col, 1 - u);
          break;
        }
        case 'shatter': {
          // 피난처 방어막이 깨진다: 테가 터지고 반구 두 조각이 벌어진다
          const p = this.pt(f, r.a);
          if (!p) break;
          const k = ease(u);
          const x = p[0];
          const y = p[1] + 4;
          this.circle(c, x, y - 4, 9 + k * 14, 2 * (1 - u) + 0.5, r.col, 1 - u);
          c.globalAlpha = 1 - u;
          c.strokeStyle = FX.solid[ci];
          c.lineWidth = 1.5;
          c.beginPath();
          c.arc(x - k * 6, y - k * 3, 11, Math.PI * 1.04, Math.PI * 1.42);
          c.moveTo(x + k * 6 + Math.cos(Math.PI * 1.58) * 11, y - k * 3 + Math.sin(Math.PI * 1.58) * 11);
          c.arc(x + k * 6, y - k * 3, 11, Math.PI * 1.58, Math.PI * 1.96);
          c.stroke();
          break;
        }
        case 'scan': {
          // 정체 드러냄: 보라 주사선이 지구를 위에서 아래로 훑고, 처음 잠깐 화면이 어긋난다
          c.save();
          c.beginPath();
          c.arc(f.cx, f.cy, f.R, 0, TAU);
          c.clip();
          const y = f.cy - f.R + ease(u) * 2 * f.R;
          const g = c.createLinearGradient(0, y - 34, 0, y);
          g.addColorStop(0, FX.a(r.col, 0));
          g.addColorStop(1, FX.a(r.col, 0.32));
          c.globalAlpha = 1 - u * 0.4;
          c.fillStyle = g;
          c.fillRect(f.cx - f.R, y - 34, f.R * 2, 34);
          c.fillStyle = FX.solid[ci];
          c.fillRect(f.cx - f.R, y - 1, f.R * 2, 2);
          if (age < 360) {
            const seed = Math.floor(age / 45);
            c.globalAlpha = 0.32;
            for (let q = 0; q < 3; q++) {
              const h1 = Math.abs(Math.sin(seed * 12.9898 + q * 78.233) * 43758.5453) % 1;
              const h2 = Math.abs(Math.sin(seed * 39.3468 + q * 11.135) * 24634.6345) % 1;
              c.fillRect(f.cx - f.R + (h2 - 0.5) * 18, f.cy - f.R + h1 * 2 * f.R, f.R * 2, 3 + q * 2);
            }
          }
          c.restore();
          break;
        }
        case 'blackout': {
          // 정전: 권역의 불빛이 깜빡이다 꺼지고 어둠이 내려앉았다 걷힌다
          const p = this.pt(f, r.a);
          if (!p) break;
          const rr = regionR(r.pop, f);
          if (age < 760)
            for (let j = 0; j < 6; j++) {
              if ((Math.floor(age / 70) + j * 2) % 3 === 0) continue;
              const ang = (j / 6) * TAU + 0.4;
              this.sprite(c, r.col, p[0] + Math.cos(ang) * rr * 0.95, p[1] + Math.sin(ang) * rr * 0.95, 4 * f.ms + 1, 0.9);
            }
          this.shade(c, p[0], p[1], rr * 1.7, age < 800 ? (age / 800) * 0.45 : 0.45 * (1 - (age - 800) / (r.life - 800)));
          break;
        }
        case 'grid': {
          // 장악: 보라 격자가 권역을 덮으며 번진다
          const p = this.pt(f, r.a);
          if (!p) break;
          const rad = regionR(r.pop, f) * (0.6 + 1.8 * ease(u)) + 3;
          this.gridPatch(c, p[0], p[1], rad, Math.max(4, 5 * f.ms), FX.solid[ci], 0.6 * (1 - u));
          this.circle(c, p[0], p[1], rad, 1.4, r.col, 0.9 * (1 - u));
          break;
        }
        case 'fold': {
          // AI 꺼짐: 청록 고리가 안으로 접혀 든다
          const p = this.pt(f, r.a);
          if (!p) break;
          const rr = regionR(r.pop, f);
          const rad = rr * 0.35 + (rr * 0.65 + 30 * f.ms) * (1 - u * u);
          const a = u < 0.15 ? u / 0.15 : 1 - ((u - 0.15) / 0.85) * 0.6;
          this.circle(c, p[0], p[1], rad, 2.2, r.col, a);
          c.beginPath();
          for (let q = 0; q < 4; q++) {
            const ang = (q * Math.PI) / 2 + Math.PI / 4;
            c.moveTo(p[0] + Math.cos(ang) * (rad + 9), p[1] + Math.sin(ang) * (rad + 9));
            c.lineTo(p[0] + Math.cos(ang) * (rad + 3), p[1] + Math.sin(ang) * (rad + 3));
          }
          c.stroke();
          break;
        }
        case 'bloom': {
          // 다시 켜짐: 보라가 다시 번진다
          const p = this.pt(f, r.a);
          if (!p) break;
          const rad = regionR(r.pop, f) + ease(u) * 24 * f.ms;
          c.globalAlpha = 0.3 * (1 - u);
          c.fillStyle = FX.solid[ci];
          c.beginPath();
          c.arc(p[0], p[1], rad, 0, TAU);
          c.fill();
          this.circle(c, p[0], p[1], rad, 1.6, r.col, 1 - u);
          break;
        }
        case 'missile': {
          if (age < FLY && r.ip) {
            // 궤적: 꼬리가 길게 따라오고 머리는 흰 점
            const v = age / FLY;
            c.strokeStyle = FX.solid[ci];
            let prev: Pt | null = null;
            for (let q = 10; q >= 0; q--) {
              const s = Math.max(0, v - q * 0.035);
              const g = this.pt(f, r.ip(s));
              const p = g && this.lift(f, g, 0.16 * Math.sin(Math.PI * s));
              if (p && prev) {
                c.globalAlpha = (1 - q / 11) * 0.85;
                c.lineWidth = (1 - q / 11) * 2 + 0.4;
                c.beginPath();
                c.moveTo(prev[0], prev[1]);
                c.lineTo(p[0], p[1]);
                c.stroke();
              }
              prev = p;
            }
            if (prev) this.sprite(c, 'white', prev[0], prev[1], 5 * f.ms + 1.5, 1);
          } else {
            const p = this.pt(f, r.b);
            if (!p) break;
            this.burst(c, f, p, (age - FLY) / (r.life - FLY), 0);
          }
          break;
        }
        case 'blast': {
          const p = this.pt(f, r.a);
          if (!p) break;
          this.burst(c, f, p, u, r.n);
          break;
        }
        case 'emp': {
          // 통신 두절: 일렁이는 전자기 고리 + 잠깐 꺼지는 불빛
          const p = this.pt(f, r.a);
          if (!p) break;
          const rr = regionR(r.pop, f);
          const rad = rr + ease(u) * 36 * f.ms;
          c.globalAlpha = 1 - u;
          c.strokeStyle = FX.solid[ci];
          c.lineWidth = 1.6;
          c.beginPath();
          for (let q = 0; q <= 48; q++) {
            const ang = (q / 48) * TAU;
            const rd = rad + Math.sin(ang * 9 + age * 0.025) * 2.2 * f.ms;
            if (q) c.lineTo(p[0] + Math.cos(ang) * rd, p[1] + Math.sin(ang) * rd);
            else c.moveTo(p[0] + Math.cos(ang) * rd, p[1] + Math.sin(ang) * rd);
          }
          c.stroke();
          this.shade(c, p[0], p[1], rr * 1.3, age < 400 ? 0.3 : 0.3 * (1 - (age - 400) / (r.life - 400)));
          break;
        }
        default:
          break;
      }
    }
    c.globalAlpha = 1;
  }

  /** 두 겹 파문 */
  private rings(c: CanvasRenderingContext2D, p: Pt, rr: number, k: number, span: number, col: FxColor): void {
    for (let z = 0; z < 2; z++) {
      const v = clamp01(k * 1.2 - z * 0.25);
      if (v <= 0) continue;
      this.circle(c, p[0], p[1], rr * 0.8 + ease(v) * span, 2 * (1 - v) + 0.5, col, (1 - v) * 0.9);
    }
  }

  /** 섬광 → 충격파 → 그을음 (k 0..1, big 0..2) */
  private burst(c: CanvasRenderingContext2D, f: GlobeFrame, p: Pt, k: number, big: number): void {
    const e = ease(k);
    // 그을음이 먼저 깔리고, 그 위로 섬광과 충격파
    if (k > 0.12) this.shade(c, p[0], p[1], (7 + big * 4) * f.ms * (0.6 + 0.4 * e), 0.34 * (1 - k));
    if (k < 0.26) {
      const v = k / 0.26;
      this.sprite(c, 'warm', p[0], p[1], (18 + v * (26 + big * 12)) * f.ms + 2, (1 - v) * 0.8);
      this.sprite(c, 'white', p[0], p[1], (12 + v * (16 + big * 8)) * f.ms + 2, 1 - v);
    }
    this.circle(c, p[0], p[1], 4 + e * (40 + big * 16) * f.ms, 3 * (1 - k) + 0.6, 'warm', (1 - k) * 0.95);
    this.circle(c, p[0], p[1], 3 + e * (22 + big * 10) * f.ms, 1.4, 'white', (1 - k) * (big > 0 ? 0.7 : 0.4));
  }

  /** 움직임 줄이기: 움직이지 않는 표식 (도착한 자리의 고리 · 지구 테) */
  private drawStill(c: CanvasRenderingContext2D, f: GlobeFrame, r: Rec): void {
    if (r.kind === 'rim' || r.kind === 'scan') {
      this.circle(c, f.cx, f.cy, f.R + 1.5, 2.5, r.col, 0.5);
      return;
    }
    const p = this.pt(f, r.kind === 'comet' || r.kind === 'missile' ? r.b : r.a);
    if (!p) return;
    const rad = r.kind === 'shatter' ? 13 : (r.pop ? regionR(r.pop, f) : 6) + 9;
    if (r.kind === 'collapse' || r.kind === 'blackout' || r.kind === 'blast' || r.kind === 'missile') this.shade(c, p[0], p[1], rad - 3, 0.3);
    if (r.kind === 'tighten' || r.kind === 'alarm') c.setLineDash([3, 3]);
    this.circle(c, p[0], p[1], rad, 2, r.col === 'warm' ? 'white' : r.col, 0.85);
    c.setLineDash([]);
  }
}
