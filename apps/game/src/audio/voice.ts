import { live } from './engine';

/**
 * 카산드라의 목소리. 말 대신 음절마다 짧은 음을 낸다 (글자가 찍히는 속도와 맞춘다).
 * 한글 음절의 초성·중성으로 음높이를 정하므로, 같은 문장은 늘 같은 가락으로 들린다.
 *
 * creep(0..1): 높을수록 목소리가 가끔 비틀린다 — 한 옥타브 떨어지거나, 지직거리거나, 같은 음을 더듬는다.
 * AI 계열 판에서 카산드라가 조금씩 '이상해지는' 연출에 쓴다.
 */

/** 글자 하나가 찍히는 간격 (초). 말풍선의 타자 효과도 이 값을 쓴다 */
export const CHAR_SEC = 0.032;

/** 단조 음계 (반음): 차분하지만 어딘가 서늘한 쪽 */
const SCALE = [0, 2, 3, 5, 7, 8, 10, 12];
const BASE = 330;

/** 지금 말하고 있는 소리들 (새로 말하거나 끊을 때 멈춘다) */
let current: AudioScheduledSourceNode[] = [];

function stopAll(): void {
  const b = live();
  const now = b ? b.ctx.currentTime : 0;
  for (const o of current) {
    try {
      o.stop(now);
    } catch {
      // 이미 멈춘 소리
    }
  }
  current = [];
}

function syllablePitch(code: number, i: number): number {
  if (code >= 0xac00 && code <= 0xd7a3) {
    const s = code - 0xac00;
    const cho = Math.floor(s / 588);
    const jung = Math.floor((s % 588) / 28);
    return SCALE[(cho + jung * 3) % SCALE.length];
  }
  // 영문·숫자는 글자 코드로
  return SCALE[(code + i) % SCALE.length];
}

const SILENT = /[\s.,!?…·—–\-:;'"“”‘’()[\]{}0-9%]/;

/**
 * 문장을 말한다. 이전에 말하던 것은 끊는다.
 * 돌려주는 함수를 부르면 말을 멈춘다.
 */
export function speak(text: string, opt: { creep?: number; rate?: number } = {}): () => void {
  stopAll();
  const b = live();
  if (!b) return () => undefined;
  const ctx = b.ctx;
  const creep = Math.max(0, Math.min(1, opt.creep ?? 0));
  const step = CHAR_SEC / (opt.rate ?? 1);
  const t0 = ctx.currentTime + 0.03;
  const nodes: OscillatorNode[] = [];
  // 너무 긴 문장은 앞부분만 소리 낸다 (글자는 끝까지 찍힌다)
  const chars = [...text].slice(0, 90);
  let n = 0;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (SILENT.test(ch)) continue;
    // 음절마다 소리를 내되, 연달아 세 개마다 하나는 쉰다 (기관총처럼 들리지 않게)
    n++;
    if (n % 3 === 0) continue;
    const t = t0 + i * step;
    const code = ch.codePointAt(0) ?? 0;
    let semi = syllablePitch(code, i);
    // 문장 끝으로 갈수록 살짝 내려앉는다
    const fall = i / Math.max(8, chars.length);
    let f = BASE * Math.pow(2, (semi - 2 * fall) / 12);
    let type: OscillatorType = 'sine';
    let dur = 0.045;
    let gain = 0.07;
    // 비틀림
    const r = Math.random();
    if (creep > 0 && r < creep * 0.22) {
      f *= 0.5;
      type = 'square';
      gain = 0.045;
      dur = 0.06;
    } else if (creep > 0 && r < creep * 0.3) {
      semi += 1;
      f = BASE * Math.pow(2, semi / 12) * 1.5;
      type = 'sawtooth';
      gain = 0.035;
    }
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f * 1.02, t);
    osc.frequency.exponentialRampToValueAtTime(f, t + 0.02);
    // 두 번째 배음을 조금 섞어 사람 목소리처럼 둥글게
    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(f * 2, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const g2 = ctx.createGain();
    g2.gain.value = 0.25;
    const fl = ctx.createBiquadFilter();
    fl.type = 'bandpass';
    fl.frequency.value = 1100;
    fl.Q.value = 0.8;
    osc.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(fl);
    fl.connect(b.voice.dry);
    // 비틀린 음은 잔향을 길게 남겨 서늘하게
    if (type !== 'sine') fl.connect(b.voice.wet);
    osc.start(t);
    osc2.start(t);
    osc.stop(t + dur + 0.02);
    osc2.stop(t + dur + 0.02);
    nodes.push(osc, osc2);
    // 더듬기: 같은 음을 아주 짧게 한 번 더
    if (creep > 0.4 && Math.random() < creep * 0.12) {
      const o3 = ctx.createOscillator();
      o3.type = 'square';
      o3.frequency.value = f;
      const g3 = ctx.createGain();
      g3.gain.setValueAtTime(0.0001, t + dur);
      g3.gain.exponentialRampToValueAtTime(0.03, t + dur + 0.004);
      g3.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.03);
      o3.connect(g3);
      g3.connect(fl);
      o3.start(t + dur);
      o3.stop(t + dur + 0.05);
      nodes.push(o3);
    }
  }
  current = nodes;
  return () => {
    if (current === nodes) stopAll();
  };
}

/** 말하던 것을 끊는다 */
export function hush(): void {
  stopAll();
}
