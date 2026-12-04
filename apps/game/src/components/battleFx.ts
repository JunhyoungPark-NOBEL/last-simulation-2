import { facilityModel } from '@lr/defense';
import type { DefenseBonus, EnemyId, GuardianId, ThreatFamily } from '@lr/defense';
import { getMeta } from '../metaStore';
import type { Theme } from '../settings';

/*
 * 살아남기 전투의 연출 재료 (기획서/12_디자인_아트.md 5절). 그리는 순서와 때는 DefenseMap 이 정한다.
 *
 * - 세 시설은 판이 시작될 때 확정된 기종으로 그린다. 등급은 섬광과 잔상의 강도에만 쓰인다.
 * - 프레임마다 새 객체 · 문자열을 만들지 않는다: 입자는 고정 크기 풀(Particles)을 돌려 쓰고,
 *   빛은 미리 그린 스프라이트(glow)를 찍는다 (shadowBlur 를 쓰지 않는다).
 * - 어두운 화면에서는 빛을 더하고(lighter), 밝은 화면에서는 진한 색을 그냥 얹는다.
 */

const TAU = Math.PI * 2;

// ───────── 착용 목록 → 모양 ─────────

export type SlotKey = 'detect' | 'block' | 'respond' | 'recover' | 'comm' | 'command';
export const SLOT_KEYS: readonly SlotKey[] = ['detect', 'block', 'respond', 'recover', 'comm', 'command'];

export interface Gear {
  id: string;
  grade: number;
  level: number;
  /** 0 일반 · 고급, 1 희귀 · 영웅 (꼬리 · 입자가 는다), 2 전설 · 신화 (겹 장식 · 맞을 때 고리 하나 더) */
  tier: 0 | 1 | 2;
}
export type Skin = Record<SlotKey, Gear | null>;

export const NO_SKIN: Skin = { detect: null, block: null, respond: null, recover: null, comm: null, command: null };

/** 지금 낀 장비 (판을 시작할 때 한 번 읽는다). 읽지 못하면 기본 모양 */
export function readSkin(bonus: DefenseBonus): Skin {
  const out: Skin = { ...NO_SKIN };
  try {
    const m = getMeta();
    for (const k of SLOT_KEYS) {
      const uid = m.equip?.[k];
      const g = uid ? m.gear.find((x) => x.uid === uid) : undefined;
      if (g) out[k] = { id: g.def, grade: g.grade, level: g.level, tier: g.grade >= 4 ? 2 : g.grade >= 2 ? 1 : 0 };
    }
  } catch {
    // 성장 상태가 없으면(시험 화면 등) 기본 모양
  }
  for (const role of ['respond', 'detect', 'block'] as const) {
    const id = facilityModel(bonus, role);
    if (out[role]?.id !== id) out[role] = { id, grade: 0, level: 1, tier: 0 };
  }
  return out;
}

// ───────── 색 ─────────

export type FxColor =
  | 'teal'
  | 'amber'
  | 'gold'
  | 'green'
  | 'purple'
  | 'yellow'
  | 'orange'
  | 'frost'
  | 'warm'
  | 'water'
  | 'silver'
  | 'red'
  | 'white'
  | 'bio'
  | 'ai'
  | 'war';
export const FX_COLORS: readonly FxColor[] = ['teal', 'amber', 'gold', 'green', 'purple', 'yellow', 'orange', 'frost', 'warm', 'water', 'silver', 'red', 'white', 'bio', 'ai', 'war'];
const CI: Record<FxColor, number> = Object.fromEntries(FX_COLORS.map((c, i) => [c, i])) as Record<FxColor, number>;
export const colorIndex = (c: FxColor): number => CI[c];

const RGB: Record<Theme, Record<FxColor, string>> = {
  dark: {
    teal: '79,209,197',
    amber: '255,176,64',
    gold: '255,200,87',
    green: '96,222,140',
    purple: '178,152,255',
    yellow: '255,224,96',
    orange: '255,148,72',
    frost: '150,212,255',
    warm: '255,198,132',
    water: '92,192,255',
    silver: '214,224,236',
    red: '255,84,84',
    white: '255,255,255',
    bio: '255,128,72',
    ai: '176,160,255',
    war: '255,100,128',
  },
  light: {
    teal: '10,122,112',
    amber: '190,108,0',
    gold: '154,98,0',
    green: '22,138,70',
    purple: '104,70,210',
    yellow: '150,112,0',
    orange: '196,88,20',
    frost: '28,118,196',
    warm: '186,106,36',
    water: '18,108,196',
    silver: '86,100,118',
    red: '200,36,36',
    white: '36,46,60',
    bio: '214,78,24',
    ai: '104,80,222',
    war: '204,40,72',
  },
};

/** 테마가 바뀔 때 한 번 만드는 색 글자 */
export interface FxStyle {
  theme: Theme;
  /** 빛을 더하는 합성 (어두운 화면) */
  add: GlobalCompositeOperation;
  rgb: Record<FxColor, string>;
  solid: string[];
  /** 갈래별 위협 색 (몸 · 흐림) */
  a: (c: FxColor, k: number) => string;
}

export function fxStyle(theme: Theme): FxStyle {
  const rgb = RGB[theme];
  const memo = new Map<string, string>();
  return {
    theme,
    add: theme === 'dark' ? 'lighter' : 'source-over',
    rgb,
    solid: FX_COLORS.map((c) => `rgb(${rgb[c]})`),
    a: (c, k) => {
      const key = `${c}${k}`;
      let s = memo.get(key);
      if (!s) memo.set(key, (s = `rgba(${rgb[c]},${k})`));
      return s;
    },
  };
}

// ───────── 빛 스프라이트 ─────────

const SPRITE = 64;
const spriteCache = new Map<string, HTMLCanvasElement>();

/** 가운데가 밝은 둥근 빛 (지름 64px 를 늘려 찍는다) */
export function glow(theme: Theme, c: FxColor): HTMLCanvasElement {
  const key = `${theme}${c}`;
  let cv = spriteCache.get(key);
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = cv.height = SPRITE;
  const g = cv.getContext('2d')!;
  const rgb = RGB[theme][c];
  const h = SPRITE / 2;
  const gr = g.createRadialGradient(h, h, 0, h, h, h);
  if (theme === 'dark') {
    gr.addColorStop(0, 'rgba(255,255,255,0.95)');
    gr.addColorStop(0.18, `rgba(${rgb},0.9)`);
    gr.addColorStop(0.45, `rgba(${rgb},0.32)`);
  } else {
    gr.addColorStop(0, `rgba(${rgb},0.75)`);
    gr.addColorStop(0.3, `rgba(${rgb},0.4)`);
    gr.addColorStop(0.55, `rgba(${rgb},0.12)`);
  }
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  g.fillRect(0, 0, SPRITE, SPRITE);
  spriteCache.set(key, cv);
  return cv;
}

// ───────── 입자 ─────────

export const P_GLOW = 0;
export const P_SPARK = 1;
export const P_SHARD = 2;
export const P_RING = 3;
export const P_PLUS = 4;
export const P_SQUARE = 5;
export const P_STAR = 6;
export const P_COIN = 7;
/** 연기 · 먼지: 부드럽게 커지며 옅어지는 회색 덩이 (빛을 더하지 않는다) */
export const P_SMOKE = 8;

/** 입자 상한 (모바일 예산, 기획서 7절) */
export const PARTICLE_N = 160;

/**
 * 고정 크기 입자 풀. 위치는 시각으로 바로 잰다 (프레임마다 상태를 고치지 않는다):
 * x = x0 + vx·(1 − e^(−d·t))/d, y 는 거기에 ½·g·t² 를 더한다.
 */
export class Particles {
  private readonly t0: Float64Array;
  private readonly life: Float32Array;
  private readonly x: Float32Array;
  private readonly y: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly drag: Float32Array;
  private readonly grav: Float32Array;
  private readonly s0: Float32Array;
  private readonly s1: Float32Array;
  private readonly rot: Float32Array;
  private readonly vr: Float32Array;
  private readonly col: Uint8Array;
  private readonly kind: Uint8Array;
  private i = 0;
  /** 가장 늦게 사라지는 입자의 시각 (ms). 이것이 지나면 그릴 것이 없다 */
  private until = -1e9;
  /** 꺼 두면(움직임 줄이기) 아무것도 만들지 않는다 */
  on = true;

  /** n = 풀 크기 (전투 지도 160, 멸망 설계 지구 120) */
  constructor(private readonly n = PARTICLE_N) {
    this.t0 = new Float64Array(n).fill(-1e9);
    this.life = new Float32Array(n).fill(1);
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.drag = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.s0 = new Float32Array(n);
    this.s1 = new Float32Array(n);
    this.rot = new Float32Array(n);
    this.vr = new Float32Array(n);
    this.col = new Uint8Array(n);
    this.kind = new Uint8Array(n);
  }

  clear(): void {
    this.t0.fill(-1e9);
    this.until = -1e9;
  }

  /** now 에 아직 그릴 입자가 있는가 */
  alive(now: number): boolean {
    return now < this.until;
  }

  /** 입자 하나. life 는 ms, 속도는 px/초 */
  spawn(now: number, kind: number, c: FxColor, x: number, y: number, vx: number, vy: number, life: number, s0: number, s1: number, drag = 0, grav = 0, rot = 0, vr = 0): void {
    if (!this.on) return;
    const k = this.i;
    this.i = (k + 1) % this.n;
    this.t0[k] = now;
    if (now + life > this.until) this.until = now + life;
    this.life[k] = life;
    this.x[k] = x;
    this.y[k] = y;
    this.vx[k] = vx;
    this.vy[k] = vy;
    this.drag[k] = drag;
    this.grav[k] = grav;
    this.s0[k] = s0;
    this.s1[k] = s1;
    this.rot[k] = rot;
    this.vr[k] = vr;
    this.col[k] = CI[c];
    this.kind[k] = kind;
  }

  /** (x, y) 에서 사방으로 n 개 (ang 쪽으로 spread 만큼 모아 낼 수도 있다) */
  burst(now: number, kind: number, c: FxColor, x: number, y: number, n: number, speed: number, life: number, s0: number, s1: number, ang = 0, spread = TAU, drag = 3, grav = 0): void {
    if (!this.on) return;
    for (let j = 0; j < n; j++) {
      const a = ang + (spread >= TAU ? (j / n) * TAU + Math.random() * 0.6 : (Math.random() - 0.5) * spread);
      const v = speed * (0.55 + Math.random() * 0.6);
      this.spawn(now, kind, c, x, y, Math.cos(a) * v, Math.sin(a) * v, life * (0.75 + Math.random() * 0.4), s0, s1, drag, grav, Math.random() * TAU, (Math.random() - 0.5) * 8);
    }
  }

  draw(c: CanvasRenderingContext2D, now: number, st: FxStyle): void {
    const add = st.add;
    if (now >= this.until) return;
    for (let k = 0; k < this.n; k++) {
      const age = now - this.t0[k];
      const life = this.life[k];
      if (age < 0 || age >= life) continue;
      const u = age / life;
      const t = age / 1000;
      const d = this.drag[k];
      const f = d > 0 ? (1 - Math.exp(-d * t)) / d : t;
      const x = this.x[k] + this.vx[k] * f;
      const y = this.y[k] + this.vy[k] * f + 0.5 * this.grav[k] * t * t;
      const s = this.s0[k] + (this.s1[k] - this.s0[k]) * u;
      const a = u < 0.15 ? u / 0.15 : 1 - (u - 0.15) / 0.85;
      const kind = this.kind[k];
      const cc = FX_COLORS[this.col[k]];
      c.globalAlpha = Math.max(0, a);
      switch (kind) {
        case P_GLOW: {
          c.globalCompositeOperation = add;
          c.drawImage(glow(st.theme, cc), x - s, y - s, s * 2, s * 2);
          c.globalCompositeOperation = 'source-over';
          break;
        }
        case P_SPARK: {
          // 나아가는 쪽으로 늘인 짧은 선
          const ex = Math.exp(-d * t);
          const k2 = 0.035;
          c.globalCompositeOperation = add;
          c.strokeStyle = st.solid[this.col[k]];
          c.lineWidth = s;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(x - this.vx[k] * ex * k2, y - (this.vy[k] * ex + this.grav[k] * t) * k2);
          c.stroke();
          c.globalCompositeOperation = 'source-over';
          break;
        }
        case P_SHARD: {
          const r = this.rot[k] + this.vr[k] * t;
          const ca = Math.cos(r) * s;
          const sa = Math.sin(r) * s;
          c.fillStyle = st.solid[this.col[k]];
          c.beginPath();
          c.moveTo(x + ca, y + sa);
          c.lineTo(x - ca * 0.6 - sa * 0.7, y - sa * 0.6 + ca * 0.7);
          c.lineTo(x - ca * 0.6 + sa * 0.5, y - sa * 0.6 - ca * 0.5);
          c.closePath();
          c.fill();
          break;
        }
        case P_RING: {
          c.strokeStyle = st.solid[this.col[k]];
          c.lineWidth = 1.6 * (1 - u) + 0.4;
          c.beginPath();
          c.arc(x, y, Math.max(0.5, s), 0, TAU);
          c.stroke();
          break;
        }
        case P_PLUS: {
          const w = s * 0.36;
          c.fillStyle = st.solid[this.col[k]];
          c.fillRect(x - w, y - s, w * 2, s * 2);
          c.fillRect(x - s, y - w, s * 2, w * 2);
          break;
        }
        case P_SQUARE: {
          const r = this.rot[k] + this.vr[k] * t * 0.3;
          c.save();
          c.translate(x, y);
          c.rotate(r);
          c.fillStyle = st.solid[this.col[k]];
          c.fillRect(-s, -s, s * 2, s * 2);
          c.restore();
          break;
        }
        case P_STAR: {
          c.globalCompositeOperation = add;
          c.fillStyle = st.solid[this.col[k]];
          c.beginPath();
          c.moveTo(x, y - s);
          c.quadraticCurveTo(x, y, x + s, y);
          c.quadraticCurveTo(x, y, x, y + s);
          c.quadraticCurveTo(x, y, x - s, y);
          c.quadraticCurveTo(x, y, x, y - s);
          c.fill();
          c.globalCompositeOperation = 'source-over';
          break;
        }
        case P_SMOKE: {
          c.fillStyle = st.solid[CI.silver];
          c.globalAlpha = Math.max(0, a) * 0.3;
          c.beginPath();
          c.arc(x, y, Math.max(0.5, s), 0, TAU);
          c.fill();
          break;
        }
        case P_COIN: {
          c.fillStyle = st.solid[CI.gold];
          c.beginPath();
          c.ellipse(x, y, s * Math.abs(Math.cos(t * 9)) + 0.6, s, 0, 0, TAU);
          c.fill();
          break;
        }
        default:
          break;
      }
    }
    c.globalAlpha = 1;
  }
}

// ───────── 위협의 모양 (기획서 5.2절) ─────────

/** 위협 한 마리를 그린다. r 은 기본 반지름, ang 은 나아가는 쪽, t 는 초 (천천히 도는 장식) */
export function drawEnemy(
  c: CanvasRenderingContext2D,
  kind: EnemyId,
  x: number,
  y: number,
  r: number,
  ang: number,
  t: number,
  body: string,
  edge: string,
  dark: string,
  still: boolean,
): void {
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const spin = still ? 0 : t;
  c.fillStyle = body;
  c.strokeStyle = edge;
  switch (kind) {
    // ── 감염 ──
    case 'swarm': {
      // 작은 원 셋의 무리
      c.beginPath();
      for (let j = 0; j < 3; j++) {
        const a = spin * 1.4 + (j * TAU) / 3;
        const px = x + Math.cos(a) * r * 0.55;
        const py = y + Math.sin(a) * r * 0.55;
        c.moveTo(px + r * 0.62, py);
        c.arc(px, py, r * 0.62, 0, TAU);
      }
      c.fill();
      c.lineWidth = 1;
      c.stroke();
      // The leading cell has a distinct nucleus even when several swarms overlap.
      c.fillStyle = dark;
      c.beginPath();
      c.arc(x + Math.cos(spin * 1.4) * r * .55, y + Math.sin(spin * 1.4) * r * .55, r * .24, 0, TAU);
      c.fill();
      return;
    }
    case 'silent': {
      // 점선 원 (숨는 위협)
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.globalAlpha *= 0.55;
      c.fill();
      c.globalAlpha /= 0.55;
      c.setLineDash([2, 2]);
      c.lineWidth = 1.4;
      c.strokeStyle = body;
      c.stroke();
      c.setLineDash([]);
      c.fillStyle = dark;
      c.beginPath();
      c.ellipse(x + ca * r * .14, y + sa * r * .14, r * .44, r * .25, ang, 0, TAU);
      c.fill();
      return;
    }
    case 'variant': {
      // 가시 돋은 원
      c.beginPath();
      for (let j = 0; j < 8; j++) {
        const a = spin * 0.6 + (j * TAU) / 8;
        const rr = j % 2 ? r * 0.92 : r * 1.38;
        const px = x + Math.cos(a) * rr;
        const py = y + Math.sin(a) * rr;
        if (j) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
      c.closePath();
      c.fill();
      c.lineWidth = 1.1;
      c.stroke();
      return;
    }
    case 'spreader': {
      // 포자를 뿜는 큰 원
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
      c.lineWidth = 1.4;
      c.stroke();
      c.fillStyle = dark;
      c.beginPath();
      for (let j = 0; j < 3; j++) {
        const a = spin * 0.8 + (j * TAU) / 3;
        c.moveTo(x + Math.cos(a) * r * 0.45 + r * 0.2, y + Math.sin(a) * r * 0.45);
        c.arc(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * 0.2, 0, TAU);
      }
      c.fill();
      // 바깥으로 떠가는 포자
      c.fillStyle = body;
      c.beginPath();
      for (let j = 0; j < 4; j++) {
        const ph = still ? 0.5 : (spin * 0.5 + j / 4) % 1;
        const a = j * 1.9 + 0.4;
        const rr = r * (1.25 + ph * 0.9);
        c.moveTo(x + Math.cos(a) * rr + 1.4, y + Math.sin(a) * rr);
        c.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 1.4 * (1 - ph * 0.6), 0, TAU);
      }
      c.fill();
      return;
    }
    case 'bossBio': {
      // 핵이 보이는 큰 세포: 출렁이는 막 + 핵 + 작은 기관
      c.beginPath();
      for (let j = 0; j <= 18; j++) {
        const a = (j / 18) * TAU;
        const rr = r * (1 + 0.07 * Math.sin(a * 3 + spin * 2.2) + 0.04 * Math.sin(a * 5 - spin * 1.3));
        const px = x + Math.cos(a) * rr;
        const py = y + Math.sin(a) * rr;
        if (j) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
      c.closePath();
      c.fill();
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = dark;
      c.beginPath();
      c.arc(x + ca * r * 0.15, y + sa * r * 0.15, r * 0.42, 0, TAU);
      c.fill();
      c.beginPath();
      c.arc(x - ca * r * 0.45 + sa * r * 0.3, y - sa * r * 0.45 - ca * r * 0.3, r * 0.13, 0, TAU);
      c.arc(x - ca * r * 0.3 - sa * r * 0.5, y - sa * r * 0.3 + ca * r * 0.5, r * 0.1, 0, TAU);
      c.fill();
      return;
    }
    // ── AI ──
    case 'deepfake': {
      // 어긋난 겹 마름모
      const k = r * 1.15;
      const o = r * 0.45;
      c.globalAlpha *= 0.45;
      diamond(c, x - o, y - o * 0.4, k);
      c.fill();
      c.globalAlpha /= 0.45;
      diamond(c, x + o * 0.4, y + o * 0.2, k);
      c.fill();
      c.lineWidth = 1.1;
      c.stroke();
      return;
    }
    case 'agent': {
      // 눈 박힌 마름모
      diamond(c, x, y, r * 1.25);
      c.fill();
      c.lineWidth = 1.2;
      c.stroke();
      c.fillStyle = dark;
      c.beginPath();
      c.ellipse(x, y, r * 0.55, r * 0.32, 0, 0, TAU);
      c.fill();
      c.fillStyle = body;
      c.beginPath();
      c.arc(x + ca * r * 0.15, y + sa * r * 0.1, r * 0.2, 0, TAU);
      c.fill();
      return;
    }
    case 'botnet': {
      // 선으로 이은 네모 무리
      const q = r * 0.48;
      const pts = 3;
      c.lineWidth = 1;
      c.strokeStyle = body;
      c.beginPath();
      for (let j = 0; j <= pts; j++) {
        const a = spin * 0.9 + (j * TAU) / pts;
        const px = x + Math.cos(a) * r * 0.75;
        const py = y + Math.sin(a) * r * 0.75;
        if (j) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
      c.stroke();
      c.strokeStyle = edge;
      for (let j = 0; j < pts; j++) {
        const a = spin * 0.9 + (j * TAU) / pts;
        const px = x + Math.cos(a) * r * 0.75;
        const py = y + Math.sin(a) * r * 0.75;
        c.fillRect(px - q, py - q, q * 2, q * 2);
        c.strokeRect(px - q, py - q, q * 2, q * 2);
      }
      return;
    }
    case 'bot': {
      const q = r * 0.85;
      c.fillRect(x - q, y - q, q * 2, q * 2);
      c.lineWidth = 1;
      c.strokeRect(x - q, y - q, q * 2, q * 2);
      c.fillStyle = dark;
      c.fillRect(x - q * .58, y - q * .25, q * 1.16, Math.max(1.2, q * .44));
      return;
    }
    case 'sleeper': {
      // 흐린 마름모 (잠든 듯 천천히 밝아졌다 흐려진다)
      const k = still ? 0.6 : 0.45 + 0.25 * Math.sin(spin * 1.6);
      c.globalAlpha *= k;
      diamond(c, x, y, r * 1.2);
      c.fill();
      c.globalAlpha /= k;
      c.setLineDash([2, 2]);
      c.lineWidth = 1.3;
      c.strokeStyle = body;
      c.stroke();
      c.setLineDash([]);
      return;
    }
    case 'leech': {
      // 촉수 달린 마름모: 뒤로 끌리는 선 셋
      c.lineWidth = 1.3;
      c.strokeStyle = body;
      c.beginPath();
      for (let j = -1; j <= 1; j++) {
        const wob = still ? 0 : Math.sin(spin * 5 + j * 1.7) * r * 0.3;
        const bx = x - ca * r * 0.8 + -sa * j * r * 0.45;
        const by = y - sa * r * 0.8 + ca * j * r * 0.45;
        c.moveTo(bx, by);
        c.quadraticCurveTo(bx - ca * r * 0.8 - sa * wob, by - sa * r * 0.8 + ca * wob, bx - ca * r * 1.6, by - sa * r * 1.6);
      }
      c.stroke();
      c.strokeStyle = edge;
      diamond(c, x, y, r * 1.15);
      c.fill();
      c.lineWidth = 1.2;
      c.stroke();
      return;
    }
    case 'bossAi': {
      // 위성 노드가 도는 팔각 핵
      c.lineWidth = 1.2;
      c.strokeStyle = body;
      c.beginPath();
      for (let j = 0; j < 3; j++) {
        const a = spin * 0.8 + (j * TAU) / 3;
        c.moveTo(x, y);
        c.lineTo(x + Math.cos(a) * r * 1.55, y + Math.sin(a) * r * 1.55);
      }
      c.stroke();
      c.strokeStyle = edge;
      c.beginPath();
      for (let j = 0; j < 8; j++) {
        const a = (j / 8) * TAU + Math.PI / 8;
        const px = x + Math.cos(a) * r;
        const py = y + Math.sin(a) * r;
        if (j) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
      c.closePath();
      c.fill();
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = dark;
      diamond(c, x, y, r * 0.42);
      c.fill();
      c.fillStyle = body;
      for (let j = 0; j < 3; j++) {
        const a = spin * 0.8 + (j * TAU) / 3;
        const px = x + Math.cos(a) * r * 1.55;
        const py = y + Math.sin(a) * r * 1.55;
        c.beginPath();
        c.arc(px, py, r * 0.24, 0, TAU);
        c.fill();
        c.lineWidth = 1.2;
        c.stroke();
      }
      return;
    }
    // ── 전쟁 ──
    case 'drones': {
      // 갈매기 셋 (나아가는 쪽으로 V 대형)
      for (let j = 0; j < 3; j++) {
        const back = j === 0 ? -0.5 : 0.55;
        const side = j === 0 ? 0 : j === 1 ? -0.85 : 0.85;
        gull(c, x - ca * r * back - sa * side * r, y - sa * r * back + ca * side * r, ca, sa, r * 0.62);
      }
      c.fill();
      c.lineWidth = 0.9;
      c.stroke();
      return;
    }
    case 'drone': {
      gull(c, x, y, ca, sa, r * 0.95);
      c.fill();
      c.lineWidth = 1;
      c.stroke();
      return;
    }
    case 'missile': {
      // 긴 몸통 + 깜박이는 불꽃 꼬리
      const fl = still ? 1 : 0.75 + 0.35 * Math.sin(spin * 31);
      c.fillStyle = dark;
      c.beginPath();
      c.moveTo(x - ca * r * 1.1 - sa * r * 0.35, y - sa * r * 1.1 + ca * r * 0.35);
      c.lineTo(x - ca * r * (1.1 + 1.3 * fl), y - sa * r * (1.1 + 1.3 * fl));
      c.lineTo(x - ca * r * 1.1 + sa * r * 0.35, y - sa * r * 1.1 - ca * r * 0.35);
      c.closePath();
      c.fill();
      c.fillStyle = body;
      c.beginPath();
      c.moveTo(x + ca * r * 1.5, y + sa * r * 1.5);
      c.lineTo(x + ca * r * 0.6 - sa * r * 0.45, y + sa * r * 0.6 + ca * r * 0.45);
      c.lineTo(x - ca * r * 1.1 - sa * r * 0.45, y - sa * r * 1.1 + ca * r * 0.45);
      c.lineTo(x - ca * r * 1.1 + sa * r * 0.45, y - sa * r * 1.1 - ca * r * 0.45);
      c.lineTo(x + ca * r * 0.6 + sa * r * 0.45, y + sa * r * 0.6 - ca * r * 0.45);
      c.closePath();
      c.fill();
      c.lineWidth = 1.1;
      c.stroke();
      return;
    }
    case 'falsealarm':
    case 'cyber': {
      // 느낌표 삼각형 · 회로 삼각형 (위를 가리키는 삼각형: 경보판처럼 늘 똑바로)
      const k = r * 1.3;
      c.beginPath();
      c.moveTo(x, y - k);
      c.lineTo(x + k * 0.95, y + k * 0.7);
      c.lineTo(x - k * 0.95, y + k * 0.7);
      c.closePath();
      c.fill();
      c.lineWidth = 1.2;
      c.stroke();
      c.fillStyle = dark;
      c.strokeStyle = dark;
      if (kind === 'falsealarm') {
        c.fillRect(x - k * 0.09, y - k * 0.45, k * 0.18, k * 0.62);
        c.fillRect(x - k * 0.09, y + k * 0.3, k * 0.18, k * 0.17);
      } else {
        c.lineWidth = Math.max(0.8, k * 0.13);
        c.beginPath();
        c.moveTo(x - k * 0.45, y + k * 0.38);
        c.lineTo(x - k * 0.1, y + k * 0.38);
        c.lineTo(x + k * 0.1, y + k * 0.05);
        c.lineTo(x + k * 0.38, y + k * 0.05);
        c.stroke();
        c.beginPath();
        c.arc(x + k * 0.38, y + k * 0.05, k * 0.11, 0, TAU);
        c.fill();
      }
      return;
    }
    case 'bossWar': {
      // 호위 고리를 두른 큰 삼각형
      c.lineWidth = 1.4;
      c.strokeStyle = body;
      c.setLineDash([3, 4]);
      c.lineDashOffset = -spin * 14;
      c.beginPath();
      c.arc(x, y, r * 1.55, 0, TAU);
      c.stroke();
      c.setLineDash([]);
      c.lineDashOffset = 0;
      c.strokeStyle = edge;
      const k = r * 1.3;
      c.beginPath();
      c.moveTo(x + ca * k, y + sa * k);
      c.lineTo(x - ca * k * 0.7 - sa * k * 0.85, y - sa * k * 0.7 + ca * k * 0.85);
      c.lineTo(x - ca * k * 0.35, y - sa * k * 0.35);
      c.lineTo(x - ca * k * 0.7 + sa * k * 0.85, y - sa * k * 0.7 - ca * k * 0.85);
      c.closePath();
      c.fill();
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = dark;
      c.beginPath();
      c.arc(x, y, r * 0.3, 0, TAU);
      c.fill();
      return;
    }
    default: {
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
      c.lineWidth = 1.2;
      c.stroke();
    }
  }
}

function diamond(c: CanvasRenderingContext2D, x: number, y: number, k: number): void {
  c.beginPath();
  c.moveTo(x, y - k);
  c.lineTo(x + k, y);
  c.lineTo(x, y + k);
  c.lineTo(x - k, y);
  c.closePath();
}

/** 갈매기 모양 (나아가는 쪽 (ca, sa)) 을 지금 경로에 더한다 */
function gull(c: CanvasRenderingContext2D, x: number, y: number, ca: number, sa: number, k: number): void {
  c.beginPath();
  c.moveTo(x + ca * k, y + sa * k);
  c.lineTo(x - ca * k * 0.8 - sa * k * 1.1, y - sa * k * 0.8 + ca * k * 1.1);
  c.lineTo(x - ca * k * 0.2, y - sa * k * 0.2);
  c.lineTo(x - ca * k * 0.8 + sa * k * 1.1, y - sa * k * 0.8 - ca * k * 1.1);
  c.closePath();
}

/** 위협의 갈래 색 이름 */
export const famColor = (f: ThreatFamily): FxColor => f;

// ───────── 도시 방어막 ─────────

export type DomeStyle = 'glass' | 'hex' | 'bars' | 'circuit' | 'flow';

/** 차단 칸의 장비가 방어막의 무늬를 정한다 (2장 표) */
const domeCache = new Map<string, HTMLCanvasElement>();

/**
 * 방어막의 몸 (반구 유리 + 무늬 + 위쪽 반사광)을 한 번 그려 둔다. 반지름 r(px), 배율 dpr.
 * 프레임마다는 이것을 밝기만 바꿔 찍는다.
 */
export function domeBody(style: DomeStyle, theme: Theme, r: number, dpr: number): HTMLCanvasElement {
  const R = Math.max(6, Math.round(r));
  const key = `${style}${theme}${R}${dpr}`;
  let cv = domeCache.get(key);
  if (cv) return cv;
  if (domeCache.size > 24) domeCache.clear();
  const pad = 4;
  const size = (R + pad) * 2;
  cv = document.createElement('canvas');
  cv.width = cv.height = Math.ceil(size * dpr);
  const g = cv.getContext('2d')!;
  g.scale(dpr, dpr);
  const cx = R + pad;
  const cy = R + pad;
  const rgb = RGB[theme].teal;
  const dark = theme === 'dark';
  // 유리: 가운데는 비고 가장자리로 갈수록 짙다 (반구를 위에서 본 모습)
  const gr = g.createRadialGradient(cx - R * 0.25, cy - R * 0.3, R * 0.1, cx, cy, R);
  gr.addColorStop(0, `rgba(${rgb},${dark ? 0.04 : 0.03})`);
  gr.addColorStop(0.7, `rgba(${rgb},${dark ? 0.1 : 0.08})`);
  gr.addColorStop(0.93, `rgba(${rgb},${dark ? 0.26 : 0.2})`);
  gr.addColorStop(1, `rgba(${rgb},${dark ? 0.42 : 0.32})`);
  g.fillStyle = gr;
  g.beginPath();
  g.arc(cx, cy, R, 0, TAU);
  g.fill();
  // 무늬 (원 안으로 자른다)
  g.save();
  g.beginPath();
  g.arc(cx, cy, R - 0.5, 0, TAU);
  g.clip();
  g.strokeStyle = `rgba(${rgb},${dark ? 0.42 : 0.36})`;
  g.lineWidth = 0.8;
  g.beginPath();
  if (style === 'hex') {
    const s = Math.max(4, R / 3.4);
    const hh = s * Math.sqrt(3);
    for (let row = -6; row <= 6; row++)
      for (let col = -6; col <= 6; col++) {
        const hx = cx + col * s * 1.5;
        const hy = cy + row * hh + (col % 2 ? hh / 2 : 0);
        if (Math.hypot(hx - cx, hy - cy) > R + s) continue;
        for (let j = 0; j <= 6; j++) {
          const a = (j / 6) * TAU;
          const px = hx + Math.cos(a) * s * 0.92;
          const py = hy + Math.sin(a) * s * 0.92;
          if (j) g.lineTo(px, py);
          else g.moveTo(px, py);
        }
      }
  } else if (style === 'bars') {
    const step = Math.max(4, R / 3.2);
    for (let x = cx - R; x <= cx + R; x += step) {
      g.moveTo(x, cy - R);
      g.lineTo(x, cy + R);
    }
    for (let y = cy - R + step / 2; y <= cy + R; y += step * 1.6) {
      g.moveTo(cx - R, y);
      g.lineTo(cx + R, y);
    }
  } else if (style === 'circuit') {
    // 회로 격자: 꺾인 선과 마디
    const step = Math.max(5, R / 2.6);
    let seed = 7;
    const rnd = (): number => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let y = cy - R + step / 2; y < cy + R; y += step)
      for (let x = cx - R + step / 2; x < cx + R; x += step) {
        if (rnd() < 0.35) continue;
        const dx = rnd() < 0.5 ? step : 0;
        const dy = dx ? 0 : step;
        g.moveTo(x, y);
        g.lineTo(x + dx * 0.5, y + dy * 0.5);
        g.lineTo(x + dx * 0.5 + (dy ? step * 0.3 : 0), y + dy * 0.5 + (dx ? step * 0.3 : 0));
        g.moveTo(x + 1.3, y);
        g.arc(x, y, 1.3, 0, TAU);
      }
  } else if (style === 'flow') {
    // 기류: 가운데로 감기는 곡선 (돌리는 것은 프레임에서)
    for (let j = 0; j < 5; j++) {
      const a0 = (j / 5) * TAU;
      for (let q = 0; q <= 14; q++) {
        const u = q / 14;
        const a = a0 + u * 2.4;
        const rr = R * (0.18 + u * 0.8);
        const px = cx + Math.cos(a) * rr;
        const py = cy + Math.sin(a) * rr;
        if (q) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
    }
  } else {
    // 유리: 위도선 둘 + 경도선 하나 (반구가 읽히게)
    g.ellipse(cx, cy + R * 0.35, R * 0.94, R * 0.28, 0, 0, TAU);
    g.moveTo(cx + R * 0.78, cy - R * 0.25);
    g.ellipse(cx, cy - R * 0.25, R * 0.78, R * 0.22, 0, 0, TAU);
    g.moveTo(cx, cy - R);
    g.ellipse(cx, cy, R * 0.42, R, 0, -Math.PI / 2, Math.PI / 2);
  }
  g.stroke();
  g.restore();
  // 위쪽 반사광 (왼쪽 위의 초승달)
  g.strokeStyle = dark ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.85)';
  g.lineWidth = Math.max(1.2, R * 0.08);
  g.lineCap = 'round';
  g.beginPath();
  g.arc(cx, cy, R * 0.8, Math.PI * 1.08, Math.PI * 1.42);
  g.stroke();
  domeCache.set(key, cv);
  return cv;
}

/** 금이 간 방어막의 금 (반지름 1 기준, 가운데에서 바깥으로). 한 번 만든다 */
export const CRACKS: ReadonlyArray<ReadonlyArray<[number, number]>> = [
  [
    [0.15, -0.1],
    [0.42, -0.28],
    [0.55, -0.22],
    [0.82, -0.48],
  ],
  [
    [0.42, -0.28],
    [0.5, -0.5],
    [0.62, -0.76],
  ],
  [
    [-0.1, 0.12],
    [-0.38, 0.2],
    [-0.52, 0.46],
    [-0.74, 0.58],
  ],
  [
    [-0.38, 0.2],
    [-0.66, 0.08],
    [-0.94, 0.14],
  ],
  [
    [0.05, 0.2],
    [0.2, 0.55],
    [0.12, 0.9],
  ],
];

// ───────── 수호자의 표식 (기획서 2장 과학자 표) ─────────

export const GUARD_COLOR: Record<GuardianId, FxColor> = {
  epi: 'orange',
  comm: 'teal',
  rescue: 'green',
  neg: 'silver',
  earth: 'green',
  sys: 'yellow',
  orbit: 'frost',
  align: 'purple',
};

/** 수호자 둘레의 작은 장식 (주변 효과 영역이 아니라 인물 곁). r 은 표식 반지름 */
export function drawGuardMotif(c: CanvasRenderingContext2D, id: GuardianId, x: number, y: number, r: number, t: number, st: FxStyle, still: boolean): void {
  const col = GUARD_COLOR[id];
  const ph = still ? 0.3 : t;
  c.lineCap = 'round';
  switch (id) {
    case 'epi': {
      // 주황 표식 점들이 맴돈다
      c.fillStyle = st.solid[colorIndex(col)];
      for (let j = 0; j < 3; j++) {
        const a = ph * 1.3 + (j * TAU) / 3;
        c.beginPath();
        c.arc(x + Math.cos(a) * (r + 7), y + Math.sin(a) * (r + 7), 2.2, 0, TAU);
        c.fill();
      }
      return;
    }
    case 'comm': {
      // 청록 동심원
      c.strokeStyle = st.solid[colorIndex(col)];
      c.lineWidth = 1.4;
      for (let j = 0; j < 2; j++) {
        const u = still ? 0.4 + j * 0.3 : (ph * 0.55 + j * 0.5) % 1;
        c.globalAlpha = (1 - u) * 0.8;
        c.beginPath();
        c.arc(x, y, r + 3 + u * 16, 0, TAU);
        c.stroke();
      }
      c.globalAlpha = 1;
      return;
    }
    case 'rescue': {
      // 초록 십자 맥박
      const u = still ? 0.5 : (ph * 0.7) % 1;
      const s = 3.2 + (1 - u) * 1.5;
      c.globalAlpha = 0.35 + 0.65 * (1 - u);
      c.fillStyle = st.solid[colorIndex(col)];
      const px = x + r * 0.95;
      const py = y - r * 0.95;
      c.fillRect(px - s * 0.36, py - s, s * 0.72, s * 2);
      c.fillRect(px - s, py - s * 0.36, s * 2, s * 0.72);
      c.globalAlpha = 1;
      return;
    }
    case 'neg': {
      // 은빛 고리 (천천히 도는 점선)
      c.strokeStyle = st.solid[colorIndex(col)];
      c.lineWidth = 1.6;
      c.setLineDash([5, 4]);
      c.lineDashOffset = -ph * 10;
      c.beginPath();
      c.arc(x, y, r + 5, 0, TAU);
      c.stroke();
      c.setLineDash([]);
      c.lineDashOffset = 0;
      return;
    }
    case 'earth': {
      // 녹색 물결 (납작한 타원이 퍼진다)
      c.strokeStyle = st.solid[colorIndex(col)];
      c.lineWidth = 1.3;
      for (let j = 0; j < 2; j++) {
        const u = still ? 0.35 + j * 0.3 : (ph * 0.45 + j * 0.5) % 1;
        c.globalAlpha = (1 - u) * 0.85;
        c.beginPath();
        c.ellipse(x, y + r * 0.55, r + u * 14, (r + u * 14) * 0.38, 0, 0, TAU);
        c.stroke();
      }
      c.globalAlpha = 1;
      return;
    }
    case 'sys': {
      // 노란 회로 선: 여덟 방향 짧은 선이 차례로 켜진다
      c.strokeStyle = st.solid[colorIndex(col)];
      c.lineWidth = 1.4;
      for (let j = 0; j < 8; j++) {
        const on = still ? j % 2 === 0 : (Math.floor(ph * 6) + j) % 3 === 0;
        if (!on) continue;
        const a = (j / 8) * TAU + Math.PI / 8;
        const r0 = r + 3;
        const r1 = r + 8;
        c.beginPath();
        c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0);
        c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
        c.lineTo(x + Math.cos(a + 0.25) * r1, y + Math.sin(a + 0.25) * r1);
        c.stroke();
      }
      return;
    }
    case 'orbit': {
      // 궤도를 도는 위성
      c.strokeStyle = st.a(col, 0.45);
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(x, y, r + 9, (r + 9) * 0.42, -0.35, 0, TAU);
      c.stroke();
      const a = ph * 1.6;
      const ex = Math.cos(a) * (r + 9);
      const ey = Math.sin(a) * (r + 9) * 0.42;
      const px = x + ex * Math.cos(-0.35) - ey * Math.sin(-0.35);
      const py = y + ex * Math.sin(-0.35) + ey * Math.cos(-0.35);
      c.fillStyle = st.solid[colorIndex(col)];
      c.fillRect(px - 3.2, py - 1, 6.4, 2);
      c.beginPath();
      c.arc(px, py, 1.9, 0, TAU);
      c.fill();
      return;
    }
    case 'align': {
      // 보라 격자 훑기: 도는 선 하나 + 격자점
      c.fillStyle = st.a(col, 0.7);
      for (let j = -1; j <= 1; j++)
        for (let q = -1; q <= 1; q++) {
          if (!j && !q) continue;
          c.fillRect(x + j * (r + 5) - 1, y + q * (r + 5) - 1, 2, 2);
        }
      const a = ph * 2.2;
      c.strokeStyle = st.solid[colorIndex(col)];
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(x + Math.cos(a) * (r + 1), y + Math.sin(a) * (r + 1));
      c.lineTo(x + Math.cos(a) * (r + 10), y + Math.sin(a) * (r + 10));
      c.stroke();
      return;
    }
    default:
      return;
  }
}

// ───────── 대응 시설의 탄 (대응 칸 장비) ─────────

export type ShotStyle = 'beam' | 'bolt' | 'heavy' | 'relay' | 'wave';

export function shotStyle(skin: Skin): ShotStyle {
  switch (skin.respond?.id) {
    case 'firstAid':
      return 'bolt';
    case 'vaccine':
      return 'heavy';
    case 'sequencer':
      return 'relay';
    case 'ambulance':
      return 'wave';
    default:
      return 'beam';
  }
}

/** The same accent identifies a facility on its portrait and in the field. */
export function shotColor(style: ShotStyle): FxColor {
  switch (style) {
    case 'bolt':
      return 'amber';
    case 'heavy':
      return 'orange';
    case 'relay':
      return 'teal';
    case 'wave':
      return 'purple';
    default:
      return 'teal';
  }
}

/** Thickness and contrast grow on one hit; extra sparks never stand in for extra targets. */
export function effectPower(gear: Gear | null, cards: number): number {
  const grade = gear?.grade ?? 0, level = gear?.level ?? 1;
  return Math.min(3.6, grade * .32 + Math.min(.85, Math.max(0, level - 1) * .055) + cards * .78);
}

const supportHeight = (t: number, start: number, lift: number) => (1 - t) * (start - 4 * lift * t);

/** The mobile team's second target gets a paired tracer on its own firing line. */
export function drawSupportShot(c: CanvasRenderingContext2D, fx: FxStyle, sx: number, sy: number,
  ex: number, ey: number, flight: number, contact: number, still: boolean) {
  const dx = ex - sx, dy = ey - sy, length = Math.hypot(dx, dy);
  c.save();
  c.translate(sx, sy); c.rotate(Math.atan2(dy, dx));
  c.lineCap = 'round';
  c.strokeStyle = fx.solid[colorIndex('amber')];
  c.globalAlpha = flight < 1 ? .96 : .66 * (1 - contact);
  c.lineWidth = 1.8;
  const tail = still || flight === 1 ? 0 : Math.max(0, flight - 19 / Math.max(1, length));
  // The offset barrel kicks the shot outward before it meets the other target.
  // This short arc stays legible even when that enemy is right beside the icon.
  const bend = Math.max(4.5, 13 - length * .18);
  c.beginPath();
  for (let rail = 0; rail < 2; rail++) {
    const lift = bend + rail * 2.8;
    const startY = -3 - rail * 1.8;
    const y0 = supportHeight(tail, startY, lift), y1 = supportHeight(flight, startY, lift);
    c.moveTo(length * tail, y0);
    const mid = (tail + flight) / 2;
    c.quadraticCurveTo(length * mid, 2 * supportHeight(mid, startY, lift) - (y0 + y1) / 2, length * flight, y1);
  }
  c.stroke();
  if (flight === 1) {
    c.strokeStyle = fx.solid[colorIndex('white')];
    c.lineWidth = 1.7;
    c.globalAlpha = still ? .94 : 1 - contact;
    const size = still ? 6 : 4.8 + contact * 5;
    c.beginPath();
    for (const side of [-1, 1]) {
      c.moveTo(length - 3, side * (size + 2)); c.lineTo(length, side * size); c.lineTo(length + 3, side * (size + 2));
    }
    c.stroke();
  }
  c.restore();
}

/** Motion is drawn in the shot's local coordinate system, including the relay's real second segment. */
export function drawFacilityShot(c: CanvasRenderingContext2D, fx: FxStyle, style: ShotStyle,
  sx: number, sy: number, ex: number, ey: number, u: number, power: number, rank: number) {
  const dx = ex - sx, dy = ey - sy;
  const length = Math.hypot(dx, dy);
  const head = length * u;
  const color = shotColor(style);
  c.save();
  c.translate(sx, sy);
  c.rotate(Math.atan2(dy, dx));
  c.strokeStyle = fx.solid[colorIndex(color)];
  c.fillStyle = c.strokeStyle;
  c.lineJoin = 'round';
  if (style === 'relay') {
    const steps = Math.max(2, Math.min(12, Math.ceil(length / 7)));
    c.beginPath();
    c.moveTo(0, 0);
    for (let j = 1; j < steps && j * length / steps < head; j++) {
      const y = (j % 2 ? -1 : 1) * Math.sin(j / steps * Math.PI) * 3.4;
      c.lineTo(j * length / steps, y);
    }
    c.lineTo(head, 0);
    c.lineWidth = 4 + power * 1.6;
    c.globalAlpha = .32;
    c.stroke();
    c.globalAlpha = 1;
    c.lineWidth = 1.5 + power * .58;
    c.stroke();
    c.fillStyle = fx.theme === 'dark' ? '#f1fffc' : '#074e52';
    const tip = 2 + power * .65;
    c.fillRect(head - tip, -tip, tip * 2, tip * 2);
  } else if (style === 'wave') {
    for (let j = 0; j < 3; j++) {
      const x = head - j * (4.5 + power);
      if (x < 0) break;
      c.globalAlpha = 1 - j * .28;
      c.lineWidth = (j === 0 ? 2.4 : 1.3) + power * .36;
      c.beginPath();
      c.ellipse(x, 0, 2 + j * .5, 4 + 1.5 * j + power * 1.45, 0, 0, TAU);
      c.stroke();
    }
  } else {
    const heavy = style === 'heavy';
    const len = Math.min(head, (heavy ? 22 : 14) + power * 4);
    const half = (heavy ? 3.8 : 2.1) + power * .75;
    c.globalAlpha = .28;
    c.lineWidth = half * 2.8;
    c.beginPath(); c.moveTo(head - len, 0); c.lineTo(head, 0); c.stroke();
    c.globalAlpha = 1;
    c.beginPath();
    c.moveTo(head + 2, 0); c.lineTo(head - 5, -half);
    c.lineTo(head - len, 0); c.lineTo(head - 5, half);
    c.closePath(); c.fill();
    if ((heavy || power > .65) && head > 5) {
      c.strokeStyle = fx.theme === 'dark' ? '#fffae0' : '#6a3818';
      c.lineWidth = 1.2 + power * .26;
      c.beginPath(); c.moveTo(head - len * .7, 0); c.lineTo(head - 1, 0); c.stroke();
    }
  }
  if (rank > 0) drawPacketWake(c, fx, style, head, rank, 1);
  c.restore();
}

/** A firing signature rides the one real projectile. It never spawns another contact. */
function drawPacketWake(c: CanvasRenderingContext2D, fx: FxStyle, style: ShotStyle, head: number, rank: number, fade: number): void {
  const layers = Math.min(rank, 3);
  c.strokeStyle = fx.solid[colorIndex(shotColor(style))];
  c.lineCap = 'round';
  for (let i = 0; i < layers; i++) {
    const x = head - 5 - i * 7;
    if (x < 3) break;
    const wing = 3.8 + layers + i * .6;
    c.globalAlpha = fade * (.92 - i * .17);
    c.lineWidth = i === 0 ? 1.9 : 1.35;
    c.beginPath();
    if (style === 'relay') {
      // Alternating induction coils around the same signal conductor.
      c.ellipse(x, 0, 2.3, wing, i % 2 ? .38 : -.38, 0, TAU);
    } else if (style === 'heavy' || style === 'wave') {
      // Heavy rounds push a short wake. The pressure gun leaves a longer curved wavefront.
      const side = style === 'wave' ? 1 : -1;
      c.moveTo(x - side * 3.5, -wing);
      c.quadraticCurveTo(x + side * 3, 0, x - side * 3.5, wing);
    } else {
      c.moveTo(x - 4, -wing); c.lineTo(x, -1.7);
      c.moveTo(x - 4, wing); c.lineTo(x, 1.7);
    }
    c.stroke();
  }
}

/** An afterglow along the one shot that actually landed. It clears before the next salvo. */
export function drawShotTrace(c: CanvasRenderingContext2D, fx: FxStyle, style: ShotStyle,
  sx: number, sy: number, ex: number, ey: number, power: number, fade: number, rank: number) {
  c.save();
  c.translate(sx, sy);
  c.rotate(Math.atan2(ey - sy, ex - sx));
  const length = Math.hypot(ex - sx, ey - sy);
  if (rank > 0) drawPacketWake(c, fx, style, length * .78, rank, fade * .78);
  if (style === 'relay') {
    // Retain the bent conductor from the emitter after its head reaches the first contact.
    const hops = Math.max(2, Math.min(12, Math.ceil(length / 7)));
    c.beginPath(); c.moveTo(0, 0);
    for (let j = 1; j < hops; j++) c.lineTo(j * length / hops, (j % 2 ? -1 : 1) * Math.sin(j / hops * Math.PI) * 3.4);
    c.lineTo(length, 0);
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = fx.solid[colorIndex('teal')]; c.lineWidth = 3.8 + power * 1.8;
    c.globalAlpha = fade * .40; c.stroke();
    c.strokeStyle = fx.theme === 'dark' ? '#c9fff0' : '#075954'; c.lineWidth = 1.5 + power * .52;
    c.globalAlpha = fade * .94; c.stroke();
    c.restore(); return;
  }
  const width = (style === 'heavy' ? 3.5 : 1.4) + power * .8;
  c.fillStyle = fx.solid[colorIndex(shotColor(style))];
  c.globalAlpha = fade * (.26 + power * .07);
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(length * .68, -width, length, -width * .55);
  c.lineTo(length, width * .55);
  c.quadraticCurveTo(length * .68, width, 0, 0);
  c.fill();
  if (style === 'heavy' && rank > 0) {
    // A single piston-shaped wake, with cartridge grooves on the line to its one target.
    const tip = length - 3, back = Math.max(0, tip - (11 + Math.min(3, rank) * 4));
    const half = 2.3 + Math.min(rank, 3) * .55;
    c.globalAlpha = fade;
    c.fillStyle = fx.theme === 'dark' ? '#ffc282' : '#974720';
    c.strokeStyle = fx.theme === 'dark' ? '#482e27' : '#ffe2ab'; c.lineWidth = 1.25;
    c.beginPath(); c.moveTo(tip, 0); c.lineTo(tip - 4, -half); c.lineTo(back, -half);
    c.lineTo(back, half); c.lineTo(tip - 4, half); c.closePath(); c.fill(); c.stroke();
    c.beginPath();
    for (let i = 0; i < Math.min(3, rank); i++) {
      const x = back + 2.5 + i * 3.2;
      if (x >= tip - 4) break;
      c.moveTo(x, -half); c.lineTo(x, half);
    }
    c.stroke();
  } else if (style === 'heavy' || power > 1.3) {
    c.globalAlpha = fade * .8;
    c.strokeStyle = c.fillStyle;
    c.lineWidth = 1.25;
    c.beginPath(); c.moveTo(length * .45, 0); c.lineTo(length, 0); c.stroke();
  }
  c.restore();
}

/** Localized contact shapes. Their footprint is graphic feedback; only the wave ring shows a damage area. */
export function drawShotContact(c: CanvasRenderingContext2D, fx: FxStyle, style: ShotStyle,
  x: number, y: number, angle: number, power: number, phase: number, rank: number) {
  const fade = Math.max(0, 1 - phase), open = Math.min(1, phase * 5);
  const radius = (style === 'heavy' ? 9 : 6) + power * 2.4;
  const ink = fx.solid[colorIndex(shotColor(style))];
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.globalAlpha = fade;
  c.strokeStyle = ink;
  c.fillStyle = ink;
  c.lineWidth = 1.25 + power * .29;
  if (style === 'wave') {
    // A compression pulse collapses at its origin; the separate geographic ripple moves outwards.
    c.beginPath(); c.ellipse(0, 0, radius * (1 - open * .6), radius * .62, 0, 0, TAU); c.stroke();
  } else if (style === 'relay') {
    const r = radius * (.6 + open * .35);
    c.strokeRect(-r * .68, -r * .68, r * 1.36, r * 1.36);
  } else if (style === 'heavy' && rank > 0) {
    // A reinforced hit splits a single impact face along either side of the bore.
    // The light faces and dark cut edges remain readable across a dome or a city label.
    const kit = Math.min(rank, 3);
    const travel = Math.min(1, phase / .72);
    const nose = 5 + travel * 9, spread = 5 + travel * (7 + kit);
    c.globalAlpha = Math.min(1, fade * 2);
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(nose - 3, side * (spread - 3));
      c.lineTo(nose + 4 + kit, side * (spread - 1));
      c.lineTo(nose + 1, side * (spread + 4));
      c.lineTo(nose - 6 - kit, side * (spread + 6));
      c.closePath();
      c.fillStyle = '#ed9b57'; c.fill();
      c.strokeStyle = '#45332e'; c.lineWidth = 2; c.stroke();
      c.beginPath(); c.moveTo(nose - 5, side * (spread + 4.2));
      c.lineTo(nose + .5, side * (spread + 2.5)); c.lineTo(nose + 3, side * spread);
      c.strokeStyle = '#ffedbd'; c.lineWidth = 1.8; c.stroke();
    }
  } else if (style === 'heavy') {
    // A single blunt hit with two broad wedges thrown forwards. Keep the centre of the enemy clear.
    const size = 6 + power * 1.45;
    const push = 2 + open * 5;
    for (const side of [-1, 1]) {
      c.beginPath(); c.moveTo(push + size, side * size * .82);
      c.lineTo(push + size * .30, side * size * .31); c.lineTo(push + size * .11, side * 1.6);
      c.lineTo(push + size * .52, side * size * .24); c.closePath(); c.fill();
    }
  } else {
    const n = 3;
    for (let i = 0; i < n; i++) {
      const a = (i / (n - 1) - .5) * 2.45;
      const dx = Math.cos(a), dy = Math.sin(a);
      const root = 2 + radius * open * .5, tip = root + (radius + 2) * fade;
      c.beginPath();
      c.moveTo(dx * tip, dy * tip);
      c.lineTo(dx * root - dy * c.lineWidth, dy * root + dx * c.lineWidth);
      c.lineTo(dx * root + dy * c.lineWidth, dy * root - dx * c.lineWidth); c.fill();
    }
  }
  c.fillStyle = fx.theme === 'dark' ? '#fff9e6' : '#473329';
  const center = (1.9 + .56 * power) * fade;
  c.beginPath(); c.arc(0, 0, center, 0, TAU); c.fill();
  c.restore();
}

/** A curved afterimage connects both actual contacts, even when they occupy nearly the same pixel. */
export function drawRelayLink(c: CanvasRenderingContext2D, fx: FxStyle, sx: number, sy: number, ex: number, ey: number, progress: number, opacity: number, power: number, rank: number) {
  const dx = ex - sx, dy = ey - sy;
  const length = Math.hypot(dx, dy);
  const bend = Math.max(11, Math.min(22, length * .38));
  const cx = (sx + ex) / 2 - (length > 1 ? dy / length : .6) * bend;
  const cy = (sy + ey) / 2 + (length > 1 ? dx / length : -.8) * bend;
  const midX = sx + (cx - sx) * progress, midY = sy + (cy - sy) * progress;
  const hx = midX + (cx + (ex - cx) * progress - midX) * progress;
  const hy = midY + (cy + (ey - cy) * progress - midY) * progress;
  c.save();
  c.strokeStyle = fx.solid[colorIndex('teal')];
  c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(midX, midY, hx, hy);
  c.globalAlpha = opacity * .36; c.lineWidth = 4.8 + power * 1.6; c.stroke();
  c.globalAlpha = opacity; c.lineWidth = 1.6 + power * .6; c.stroke();
  if (power > .65) {
    c.strokeStyle = fx.theme === 'dark' ? '#eafffe' : '#073f47';
    c.lineWidth = .85 + power * .22; c.stroke();
  }
  if (rank > 0) {
    // The card amplifies this second hop. Crimp the actual conductor into coils even
    // on a short jump between stacked enemies; keep its endpoints on the real hits.
    const coils = Math.min(rank, 3);
    c.beginPath();
    for (let i = 0; i < coils; i++) {
      const t = .5 + (i - (coils - 1) / 2) * .21;
      if (progress < t) break;
      const v = 1 - t;
      const x = v * v * sx + 2 * v * t * cx + t * t * ex;
      const y = v * v * sy + 2 * v * t * cy + t * t * ey;
      const angle = Math.atan2(v * (cy - sy) + t * (ey - cy), v * (cx - sx) + t * (ex - cx));
      c.moveTo(x + 2.7 * Math.cos(angle), y + 2.7 * Math.sin(angle));
      c.ellipse(x, y, 2.7, 5.3, angle, 0, TAU);
    }
    c.strokeStyle = '#203e4c'; c.lineWidth = 3.5; c.stroke();
    c.strokeStyle = '#adffdf'; c.lineWidth = 1.6; c.stroke();
  }
  c.lineWidth = 1.6 + power * .6;
  c.strokeStyle = fx.solid[colorIndex('teal')];
  c.beginPath(); c.arc(sx, sy, 4.3, 0, TAU); c.stroke();
  if (progress >= 1) {
    c.strokeStyle = fx.solid[colorIndex('water')];
    const r = 5.5 + power * 1.85;
    c.lineWidth = 1.7 + power * .35;
    c.beginPath(); c.moveTo(ex, ey - r); c.lineTo(ex + r, ey); c.lineTo(ex, ey + r); c.lineTo(ex - r, ey); c.closePath(); c.stroke();
    if (power > .65) { c.fillStyle = fx.theme === 'dark' ? '#e3fff3' : '#123f50'; c.fillRect(ex - 2, ey - 2, 4, 4); }
    if (rank >= 2) {
      // Stacked enemies can collapse the connecting arc to a few pixels. The two
      // receiver jaws bracket this second hit, outside its diamond, at any distance.
      const tip = r + 6 + Math.min(rank - 2, 3);
      c.globalAlpha = Math.min(1, opacity * 1.75);
      c.beginPath();
      for (const side of [-1, 1]) {
        c.moveTo(ex + side * (tip - 4), ey - 5);
        c.lineTo(ex + side * tip, ey); c.lineTo(ex + side * (tip - 4), ey + 5);
      }
      c.strokeStyle = '#233e4d'; c.lineWidth = 4.4; c.stroke();
      c.strokeStyle = '#b7ffeb'; c.lineWidth = 2.2; c.stroke();
    }
  } else {
    c.fillStyle = fx.solid[colorIndex('frost')];
    c.beginPath(); c.arc(hx, hy, 2.1, 0, TAU); c.fill();
  }
  c.restore();
}
