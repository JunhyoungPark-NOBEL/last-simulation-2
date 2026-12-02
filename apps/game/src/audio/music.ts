import { bell, hold, live, mtof, noise, onReady, tone } from './engine';
import type { Bus, Out } from './engine';

/**
 * 배경 음악. 녹음된 곡 대신, 화성 진행과 규칙으로 그 자리에서 연주한다.
 * 긴장도(0..1)가 오르면 악기가 하나씩 더해진다 — 같은 곡이 판의 흐름을 따라 짙어진다.
 *
 * 곡마다 성격:
 *  menu    테라리움 — 느린 화음과 드문 종소리. 아무 일도 일어나지 않은 세계
 *  bio     역병 — 심장 박동 같은 북, 단조의 뜯는 소리
 *  ai      반역 — 오르골처럼 맑은 아르페지오와 시계 초침. 가끔 한 음이 어긋난다
 *  war     전쟁 — 낮은 지속음과 큰북, 금관처럼 부푸는 화음
 *  defense 방어 — 앞으로 나아가는 저음과 박자. 버티는 사람들의 곡
 */
export type Track = 'off' | 'menu' | 'bio' | 'ai' | 'war' | 'defense';

interface StepCtx {
  b: Bus;
  out: Out;
  /** 이 칸이 울릴 시각 */
  t: number;
  /** 마디 안의 16분음표 위치 0..15 */
  sub: number;
  bar: number;
  /** 이번 마디의 화음 (미디 번호, 낮은 음부터) */
  chord: number[];
  /** 화음이 이 마디에서 막 바뀌었나 */
  fresh: boolean;
  /** 화음이 이어지는 마디 수 */
  span: number;
  /** 긴장도 0..1 */
  k: number;
  /** 16분음표 하나의 길이 (초) */
  s16: number;
}

interface Song {
  bpm: number;
  /** 화음 진행. 화음 하나가 span 마디 동안 이어진다 */
  chords: number[][];
  span: number;
  step: (c: StepCtx) => void;
}

const rnd = Math.random;
const pick = <T>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];

// ───────── 악기 ─────────

function pad(c: StepCtx, notes: number[], gain: number, lp: number, lp2?: number): void {
  const dur = c.s16 * 16 * c.span;
  for (const m of notes) {
    hold(c.b, c.out, { t: c.t, f: mtof(m), dur, gain, type: 'sawtooth', spread: 7, attack: dur * 0.35, release: dur * 0.35, lp, lp2, verb: 0.55, pan: (rnd() - 0.5) * 0.6 });
  }
}

function sub(c: StepCtx, m: number, beats: number, gain: number): void {
  hold(c.b, c.out, { t: c.t, f: mtof(m), dur: c.s16 * 4 * beats, gain, type: 'sine', attack: 0.04, release: 0.25, lp: 400 });
}

function kick(c: StepCtx, gain: number): void {
  tone(c.b, c.out, { t: c.t, f: 110, f2: 42, glide: 0.12, dur: 0.38, gain, type: 'sine' });
}

function hat(c: StepCtx, gain: number, open = false): void {
  noise(c.b, c.out, { t: c.t, dur: open ? 0.14 : 0.035, gain, type: 'highpass', f: 7600, q: 0.7, pan: (rnd() - 0.5) * 0.5 });
}

function tick(c: StepCtx, gain: number, f = 3200): void {
  noise(c.b, c.out, { t: c.t, dur: 0.022, gain, f, q: 9 });
}

function tom(c: StepCtx, f: number, gain: number): void {
  tone(c.b, c.out, { t: c.t, f: f * 1.6, f2: f, glide: 0.08, dur: 0.6, gain, verb: 0.35 });
  noise(c.b, c.out, { t: c.t, dur: 0.08, gain: gain * 0.35, type: 'lowpass', f: 900, q: 0.6, verb: 0.3 });
}

function snare(c: StepCtx, gain: number): void {
  noise(c.b, c.out, { t: c.t, dur: 0.16, gain, f: 1900, q: 0.9, verb: 0.25 });
  tone(c.b, c.out, { t: c.t, f: 200, f2: 150, dur: 0.09, gain: gain * 0.6 });
}

function pluck(c: StepCtx, m: number, gain: number, lp = 1600, pan = 0): void {
  tone(c.b, c.out, { t: c.t, f: mtof(m), dur: 0.42, gain, type: 'triangle', lp, verb: 0.3, pan });
}

function chime(c: StepCtx, m: number, gain: number, pan = 0): void {
  bell(c.b, c.out, { t: c.t, f: mtof(m), dur: 1.6, gain, ratio: 3.01, index: 0.9, verb: 0.7, pan });
}

function musicBox(c: StepCtx, m: number, gain: number, pan = 0): void {
  bell(c.b, c.out, { t: c.t, f: mtof(m), dur: 0.9, gain, ratio: 2.0, index: 0.55, verb: 0.45, pan });
}

// ───────── 곡 ─────────

const SONGS: Record<Exclude<Track, 'off'>, Song> = {
  menu: {
    bpm: 62,
    span: 2,
    // Dm9 · B♭maj7 · Fmaj7 · C(add9)
    chords: [
      [38, 57, 60, 64, 65],
      [34, 53, 57, 62],
      [41, 57, 60, 64, 69],
      [36, 55, 62, 64],
    ],
    step: (c) => {
      if (c.fresh && c.sub === 0) {
        pad(c, c.chord.slice(1), 0.014, 650, 1100);
        sub(c, c.chord[0], 4 * c.span, 0.045);
      }
      if (c.sub % 2 === 0 && rnd() < 0.13 + 0.15 * c.k) chime(c, pick(c.chord.slice(1)) + 12, 0.014, (rnd() - 0.5) * 0.8);
    },
  },

  bio: {
    bpm: 70,
    span: 2,
    // Am · Am · F · E — 마지막 장화음이 다시 단조로 끌려 들어간다
    chords: [
      [33, 52, 57, 60, 64],
      [33, 52, 57, 60, 64],
      [29, 53, 57, 60, 65],
      [28, 52, 56, 59, 64],
    ],
    step: (c) => {
      const k = c.k;
      if (c.fresh && c.sub === 0) {
        pad(c, c.chord.slice(1, 4), 0.012, 500 + 600 * k, 800 + 900 * k);
        sub(c, c.chord[0] + 12, 4 * c.span, 0.035);
      }
      // 심장 박동: 쿵-쿵
      if (c.sub === 0) kick(c, 0.07 + 0.08 * k);
      if (c.sub === 3 && k > 0.2) kick(c, 0.04 + 0.06 * k);
      // 뜯는 음: 8분음표로 화음을 돈다
      if (k > 0.3 && c.sub % 2 === 0) {
        const pat = [1, 3, 2, 3, 1, 4, 2, 3];
        const m = c.chord[pat[(c.sub / 2) % pat.length] % c.chord.length] + 12;
        pluck(c, m, 0.018 + 0.012 * k, 1200 + 1200 * k, c.sub % 4 === 0 ? -0.3 : 0.3);
      }
      // 저음 당김음
      if (k > 0.45 && (c.sub === 0 || c.sub === 6 || c.sub === 10)) {
        tone(c.b, c.out, { t: c.t, f: mtof(c.chord[0] + 12), dur: c.s16 * 3.5, gain: 0.04, type: 'sawtooth', lp: 260 + 320 * k });
      }
      if (k > 0.6 && c.sub % 2 === 1) hat(c, 0.008 + 0.012 * k);
      // 끝 무렵: 어긋난 두 음이 맞부딪친다
      if (k > 0.82 && c.sub === 8 && c.bar % 2 === 1) {
        chime(c, c.chord[2] + 24, 0.012);
        chime(c, c.chord[2] + 25, 0.01);
      }
    },
  },

  ai: {
    bpm: 82,
    span: 2,
    // Em · F · Em · C — 반음 위의 F 가 서늘하게 비튼다
    chords: [
      [40, 52, 55, 59, 62],
      [41, 53, 57, 60, 64],
      [40, 52, 55, 59, 62],
      [36, 52, 55, 60, 64],
    ],
    step: (c) => {
      const k = c.k;
      if (c.fresh && c.sub === 0) {
        pad(c, c.chord.slice(1, 4), 0.011, 420 + 700 * k, 700 + 1100 * k);
        sub(c, c.chord[0], 4 * c.span, 0.04);
      }
      // 시계 초침
      if (c.sub % 4 === 0) tick(c, 0.012 + 0.008 * k, c.sub === 0 ? 2600 : 3400);
      // 오르골: 느릴 땐 8분, 긴장이 오르면 16분
      const dense = k > 0.5;
      if (dense || c.sub % 2 === 0) {
        const pat = [1, 3, 4, 3, 2, 4, 3, 1];
        const i = (dense ? c.sub : c.sub / 2) % pat.length;
        let m = c.chord[pat[i] % c.chord.length] + 12;
        // 가끔 반음 어긋난다 — 무언가 맞지 않는다
        if (rnd() < 0.035 + 0.09 * k) m += 1;
        musicBox(c, m, 0.016 + 0.008 * k, i % 2 ? 0.35 : -0.35);
      }
      // 낮은 맥동
      if (k > 0.4 && (c.sub === 0 || c.sub === 8)) {
        tone(c.b, c.out, { t: c.t, f: mtof(c.chord[0] - 12) * 2, f2: mtof(c.chord[0] - 12), glide: 0.2, dur: 0.6, gain: 0.07 + 0.04 * k });
      }
      // 더듬는 잡음
      if (k > 0.6 && rnd() < 0.04) {
        for (let i = 0; i < 4; i++) {
          tone(c.b, c.out, { t: c.t + i * 0.025, f: 300 + rnd() * 2000, dur: 0.02, gain: 0.012, type: 'square', lp: 4500 });
        }
      }
      if (k > 0.8 && c.fresh && c.sub === 0) {
        hold(c.b, c.out, { t: c.t, f: mtof(c.chord[0] - 12), dur: c.s16 * 16 * c.span, gain: 0.03, type: 'sawtooth', lp: 180, lp2: 420, attack: 1.2, release: 1.2 });
      }
    },
  },

  war: {
    bpm: 64,
    span: 2,
    // Cm · A♭ · B♭ · G
    chords: [
      [36, 48, 51, 55, 60],
      [32, 48, 51, 56, 60],
      [34, 50, 53, 58, 62],
      [31, 47, 50, 55, 59],
    ],
    step: (c) => {
      const k = c.k;
      if (c.fresh && c.sub === 0) {
        // 낮은 지속음: 으뜸음과 딸림음
        const dur = c.s16 * 16 * c.span;
        hold(c.b, c.out, { t: c.t, f: mtof(c.chord[0]), dur, gain: 0.04, type: 'triangle', attack: 1.0, release: 1.0, lp: 300 });
        hold(c.b, c.out, { t: c.t, f: mtof(c.chord[0] + 7), dur, gain: 0.02, type: 'triangle', attack: 1.4, release: 1.0, lp: 300 });
        // 금관처럼 부푸는 화음
        if (k > 0.35) pad(c, c.chord.slice(1), 0.01 + 0.006 * k, 350, 900 + 900 * k);
      }
      // 큰북
      if (k > 0.12) {
        if (c.sub === 0) tom(c, 62, 0.09 + 0.07 * k);
        if (c.sub === 6 && k > 0.3) tom(c, 74, 0.05 + 0.05 * k);
        if (c.sub === 8) tom(c, 58, 0.07 + 0.06 * k);
        if (c.sub === 14 && k > 0.5) tom(c, 80, 0.04 + 0.05 * k);
      }
      // 작은북 몰아치기: 두 마디마다 끝에서
      if (k > 0.68 && c.bar % 2 === 1 && c.sub >= 12) snare(c, 0.02 + 0.02 * ((c.sub - 12) / 3) + 0.02 * k);
    },
  },

  defense: {
    bpm: 100,
    span: 1,
    // Dm · B♭ · C · A
    chords: [
      [38, 50, 53, 57, 62],
      [34, 50, 53, 58, 62],
      [36, 48, 52, 55, 60],
      [33, 49, 52, 57, 61],
    ],
    step: (c) => {
      const k = c.k;
      // 저음: 8분음표로 밀고 나간다
      if (c.sub % 2 === 0) {
        tone(c.b, c.out, { t: c.t, f: mtof(c.chord[0] + 12), dur: c.s16 * 1.8, gain: c.sub % 8 === 0 ? 0.05 : 0.035, type: 'sawtooth', lp: 380 + 600 * k });
      }
      // 아르페지오
      const pat = [1, 2, 3, 4, 3, 2, 1, 2];
      const m = c.chord[pat[c.sub % pat.length] % c.chord.length] + 12;
      if (c.sub % 2 === 0 || k > 0.45) pluck(c, m, 0.012 + 0.008 * k, 2200, c.sub % 2 ? 0.4 : -0.4);
      if (k > 0.2 && c.sub % 4 === 0) kick(c, 0.08 + 0.05 * k);
      if (k > 0.35 && (c.sub === 4 || c.sub === 12)) snare(c, 0.04 + 0.03 * k);
      if (k > 0.5 && c.sub % 4 === 2) hat(c, 0.012 + 0.01 * k);
      if (k > 0.75 && c.sub % 2 === 1) hat(c, 0.006 + 0.006 * k);
      if (k > 0.62 && c.sub === 0) pad(c, c.chord.slice(1, 4).map((x) => x + 12), 0.008, 900, 1800);
    },
  },
};

// ───────── 연주 ─────────

interface Playing {
  track: Exclude<Track, 'off'>;
  song: Song;
  out: Out;
  step: number;
  next: number;
  /** 곡을 시작한 시각 */
  since: number;
  /** 지금 걸어 둔 음량 (1 또는 낮춘 값) */
  duck: number;
}

const LOOKAHEAD = 0.22;
let cur: Playing | null = null;
let wanted: Track = 'off';
let target = 0;
let level = 0;
let timer = 0;
let duckUntil = 0;

function trackOut(b: Bus): Out {
  const dry = b.ctx.createGain();
  const wet = b.ctx.createGain();
  dry.gain.value = 0.0001;
  wet.gain.value = 0.0001;
  dry.connect(b.music.dry);
  wet.connect(b.music.wet);
  return { dry, wet };
}

function fade(b: Bus, o: Out, to: number, sec: number): void {
  const t = b.ctx.currentTime;
  for (const g of [o.dry, o.wet]) {
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
    g.gain.linearRampToValueAtTime(Math.max(0.0001, to), t + sec);
  }
}

function retire(b: Bus, o: Out, sec: number): void {
  fade(b, o, 0.0001, sec);
  window.setTimeout(
    () => {
      o.dry.disconnect();
      o.wet.disconnect();
    },
    (sec + 3) * 1000,
  );
}

function pump(): void {
  const b = live();
  if (!b || !cur) return;
  const now = b.ctx.currentTime;
  // 멈췄다 돌아오면 밀린 음을 한꺼번에 내지 않고 지금부터 다시 센다
  if (cur.next < now - 0.15) cur.next = now + 0.05;
  level += (target - level) * 0.06;
  // 카산드라가 말할 때는 음악을 살짝 낮춘다 (곡이 막 시작해 커지는 중에는 건드리지 않는다)
  if (now > cur.since + 2.5) {
    const want = now < duckUntil ? 0.62 : 1;
    if (want !== cur.duck) {
      cur.duck = want;
      cur.out.dry.gain.setTargetAtTime(want, now, 0.25);
      cur.out.wet.gain.setTargetAtTime(want, now, 0.25);
    }
  }
  const song = cur.song;
  const s16 = 60 / song.bpm / 4;
  while (cur.next < now + LOOKAHEAD) {
    const bar = Math.floor(cur.step / 16);
    const subStep = cur.step % 16;
    const ci = Math.floor(bar / song.span) % song.chords.length;
    try {
      song.step({
        b,
        out: cur.out,
        t: cur.next,
        sub: subStep,
        bar,
        chord: song.chords[ci],
        fresh: bar % song.span === 0,
        span: song.span,
        k: Math.max(0, Math.min(1, level)),
        s16,
      });
    } catch {
      // 소리 하나가 실패해도 음악은 계속된다
    }
    cur.step++;
    cur.next += s16;
  }
}

function begin(b: Bus, track: Exclude<Track, 'off'>): void {
  if (cur) retire(b, cur.out, 1.6);
  const out = trackOut(b);
  fade(b, out, 1, 2.2);
  const now = b.ctx.currentTime;
  cur = { track, song: SONGS[track], out, step: 0, next: now + 0.08, since: now, duck: 1 };
  if (!timer) timer = window.setInterval(pump, 50);
}

/** 곡을 바꾼다 (같은 곡이면 그대로 둔다). 소리가 아직 깨어나지 않았으면 깨어날 때 시작한다. */
export function playMusic(track: Track): void {
  if (wanted === track) return;
  wanted = track;
  const b = live();
  if (!b) {
    onReady((bb) => {
      if (wanted !== 'off' && (!cur || cur.track !== wanted)) begin(bb, wanted);
    });
    return;
  }
  if (track === 'off') {
    if (cur) retire(b, cur.out, 1.4);
    cur = null;
    return;
  }
  if (cur && cur.track === track) return;
  begin(b, track);
}

/** 긴장도 0..1. 판의 상황(경보·국면·물결)에 맞춰 화면이 바꾼다. */
export function setIntensity(k: number): void {
  target = Math.max(0, Math.min(1, k));
}

/** 판이 바뀔 때 긴장도를 바로 맞춘다 (서서히가 아니라) */
export function resetIntensity(k = 0): void {
  target = k;
  level = k;
}

/** 잠시 음악을 낮춘다 (카산드라의 말, 큰 사건) */
export function duck(sec: number): void {
  const b = live();
  if (!b) return;
  duckUntil = Math.max(duckUntil, b.ctx.currentTime + sec);
}

/** 결과 화면의 짧은 마무리 화음 */
export function stinger(kind: 'good' | 'bad' | 'grim'): void {
  const b = live();
  if (!b) return;
  const t = b.ctx.currentTime + 0.05;
  const o = b.music;
  const chord = kind === 'good' ? [50, 57, 62, 66, 69, 76] : kind === 'bad' ? [45, 52, 55, 58, 63] : [40, 47, 52, 53, 59];
  chord.forEach((m, i) => {
    hold(b, o, { t: t + i * 0.06, f: mtof(m), dur: 4.2, gain: 0.03, type: 'sawtooth', spread: 8, attack: 0.5, release: 2.4, lp: 900, lp2: 1800, verb: 0.7 });
  });
  bell(b, o, { t: t + 0.4, f: mtof(chord[chord.length - 1] + 12), dur: 3, gain: 0.03, ratio: 3.01, index: 1.0, verb: 0.8 });
}

export function currentTrack(): Track {
  return wanted;
}
