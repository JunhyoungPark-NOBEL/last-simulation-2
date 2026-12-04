import { bell, live, noise, tone } from './engine';
import type { Bus, Out } from './engine';
import { ENTRY_SCAN_MS, SCAN_ARRIVAL } from '../entryTiming';

/**
 * 효과음. 모두 짧고 부드럽게: 누를 때마다 들리는 소리는 귀에 걸리지 않아야 한다.
 * (높은 소리는 짧게, 낮은 소리는 작게. 날카로운 사각파는 경고에만 쓴다)
 */
export type Sfx =
  // 화면 조작
  | 'tap'
  | 'confirm'
  | 'back'
  | 'toggle'
  | 'open'
  | 'scan'
  | 'close'
  | 'deny'
  // 멸망 설계
  | 'buy'
  | 'discover'
  | 'alert'
  | 'phase'
  | 'turn'
  | 'strike'
  // 살아남기
  | 'place'
  | 'upgrade'
  | 'sell'
  | 'hit'
  | 'fieldXP'
  | 'fieldReady'
  | 'fieldPick'
  | 'zap'
  | 'heavyShot'
  | 'relayShot'
  | 'relayHop'
  | 'waveShot'
  | 'leak'
  | 'wave'
  | 'boss'
  | 'skill'
  | 'norm'
  | 'reveal'
  | 'coin'
  | 'glitch'
  | 'shield'
  | 'shieldUp'
  // 보급 · 강화
  | 'rattle'
  | 'charge'
  | 'burst'
  | 'flip'
  | 'rare'
  | 'merge'
  // 결과
  | 'win'
  | 'lose'
  | 'star';

/** 같은 소리가 너무 촘촘히 겹치지 않게 (디펜스에서 명중음이 수십 번 날 때) */
const GAP: Partial<Record<Sfx, number>> = { shield: 0.09, hit: 0.075, fieldXP: 0.16, zap: 0.09,
  heavyShot: .12, relayShot: .10, relayHop: .10, waveShot: .12, coin: 0.05, tap: 0.03, leak: 0.12, reveal: 0.1, flip: 0.035, rattle: 0.05 };
const last: Partial<Record<Sfx, number>> = {};

export interface SfxOpt {
  /** 음량 배율 */
  gain?: number;
  /** 음높이 배율 */
  pitch?: number;
  /** 좌우 -1..1 */
  pan?: number;
}

export function sfx(name: Sfx, opt: SfxOpt = {}): void {
  const b = live();
  if (!b) return;
  const t = b.ctx.currentTime + 0.005;
  const gap = GAP[name];
  if (gap) {
    const prev = last[name] ?? -1;
    if (t - prev < gap) return;
    last[name] = t;
  }
  const k = opt.gain ?? 1;
  const p = opt.pitch ?? 1;
  const pan = opt.pan ?? 0;
  RECIPE[name](b, b.sfx, t, k, p, pan);
}

type Recipe = (b: Bus, d: Out, t: number, k: number, p: number, pan: number) => void;

const RECIPE: Record<Sfx, Recipe> = {
  // 누르기: 짧은 '똑'. 높은 사인이 살짝 내려앉고, 아주 작은 잡음이 손끝 느낌을 준다
  tap: (b, d, t, k, p) => {
    tone(b, d, { t, f: 1180 * p, f2: 820 * p, glide: 0.03, dur: 0.055, gain: 0.13 * k, type: 'sine' });
    noise(b, d, { t, dur: 0.014, gain: 0.035 * k, f: 5200, q: 1.2 });
  },
  confirm: (b, d, t, k, p) => {
    tone(b, d, { t, f: 660 * p, dur: 0.09, gain: 0.11 * k, type: 'triangle' });
    tone(b, d, { t: t + 0.065, f: 990 * p, dur: 0.14, gain: 0.11 * k, type: 'triangle', verb: 0.15 });
  },
  back: (b, d, t, k, p) => {
    tone(b, d, { t, f: 740 * p, dur: 0.08, gain: 0.1 * k, type: 'triangle' });
    tone(b, d, { t: t + 0.06, f: 520 * p, dur: 0.12, gain: 0.09 * k, type: 'triangle' });
  },
  toggle: (b, d, t, k, p) => {
    tone(b, d, { t, f: 1900 * p, f2: 1500 * p, dur: 0.03, gain: 0.07 * k });
    noise(b, d, { t, dur: 0.01, gain: 0.03 * k, f: 6000 });
  },
  open: (b, d, t, k) => {
    noise(b, d, { t, dur: 0.2, gain: 0.05 * k, f: 380, f2: 1700, q: 1.6, attack: 0.05 });
    tone(b, d, { t: t + 0.02, f: 520, f2: 780, dur: 0.16, gain: 0.04 * k, attack: 0.03 });
  },
  scan: (b, d, t, k) => {
    // 판독음 아래로 떨어져 나오는 조각이 좌우로 지나간다.
    noise(b, d, { t, dur: 0.024, gain: 0.045 * k, f: 1350, q: 1.2 });
    tone(b, d, { t, f: 410, dur: 0.045, gain: 0.08 * k, type: 'triangle' });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const delay = reduced ? .038 : ENTRY_SCAN_MS * SCAN_ARRIVAL / 1000;
    if (!reduced) {
      tone(b, d, { t: t + .09, f: 165, f2: 247, dur: delay - .09, attack: .12, gain: .027 * k });
      noise(b, d, { t: t + .1, dur: delay - .14, f: 540, f2: 1900, q: 1.2, attack: .13, gain: .014 * k });
      for (const [i, pan] of [-.38, .52, -.78, .88].entries()) {
        const onset = t + delay * (.36 + i * .24);
        noise(b, d, { t: onset, dur: .26, attack: .06, gain: .022 * k, f: 1050 + i * 105, f2: 430, q: 1.5, pan });
        tone(b, d, { t: onset, f: 440 - i * 38, f2: 270 - i * 22, dur: .105, gain: .016 * k, type: 'triangle', pan });
      }
    }
    tone(b, d, { t: t + delay, f: 660, dur: 0.082, attack: 0.009, gain: 0.085 * k });
  },
  close: (b, d, t, k) => {
    noise(b, d, { t, dur: 0.17, gain: 0.045 * k, f: 1600, f2: 420, q: 1.6, attack: 0.02 });
  },
  // 안 됨: 낮고 무딘 두 번의 '툭툭'
  deny: (b, d, t, k) => {
    tone(b, d, { t, f: 196, dur: 0.07, gain: 0.12 * k, type: 'square', lp: 900 });
    tone(b, d, { t: t + 0.09, f: 185, dur: 0.09, gain: 0.11 * k, type: 'square', lp: 800 });
  },

  // 특성 획득: 밝은 세 음 + 금빛 반짝임
  buy: (b, d, t, k, p) => {
    const f = [784, 988, 1319];
    f.forEach((x, i) => tone(b, d, { t: t + i * 0.055, f: x * p, dur: 0.16, gain: 0.09 * k, type: 'triangle', verb: 0.2 }));
    bell(b, d, { t: t + 0.16, f: 2637 * p, dur: 0.5, gain: 0.035 * k, verb: 0.4, ratio: 2.01, index: 1.2 });
  },
  // 취약점 발견: 맑은 종 두 개
  discover: (b, d, t, k) => {
    bell(b, d, { t, f: 1568, dur: 0.9, gain: 0.07 * k, verb: 0.5, ratio: 3.01, index: 1.6 });
    bell(b, d, { t: t + 0.12, f: 2093, dur: 1.1, gain: 0.06 * k, verb: 0.55, ratio: 3.01, index: 1.4 });
  },
  // 경보 격상: 낮게 깔리는 두 음의 경고
  alert: (b, d, t, k) => {
    for (let i = 0; i < 2; i++) {
      tone(b, d, { t: t + i * 0.42, f: 233, f2: 220, dur: 0.38, gain: 0.08 * k, type: 'sawtooth', lp: 1100, attack: 0.03, verb: 0.35 });
      tone(b, d, { t: t + i * 0.42, f: 277, f2: 262, dur: 0.38, gain: 0.05 * k, type: 'sawtooth', lp: 1000, attack: 0.03, verb: 0.35 });
    }
  },
  // 국면 전환: 깊은 울림
  phase: (b, d, t, k) => {
    tone(b, d, { t, f: 70, f2: 38, glide: 0.5, dur: 1.2, gain: 0.22 * k, verb: 0.3 });
    tone(b, d, { t, f: 147, dur: 1.6, gain: 0.04 * k, type: 'sawtooth', lp: 600, attack: 0.25, verb: 0.5 });
    tone(b, d, { t, f: 175, dur: 1.6, gain: 0.035 * k, type: 'sawtooth', lp: 600, attack: 0.25, verb: 0.5 });
  },
  // 배신의 순간 (AI 가 정체를 드러냄): 낮게 비틀린 화음 + 지직거림
  turn: (b, d, t, k) => {
    tone(b, d, { t, f: 55, f2: 41, dur: 2.2, gain: 0.2 * k, attack: 0.3, verb: 0.4 });
    [0, 1, 6].forEach((n) => tone(b, d, { t, f: 220 * Math.pow(2, n / 12), dur: 2.2, gain: 0.04 * k, type: 'sawtooth', lp: 900, attack: 0.6, verb: 0.6 }));
    for (let i = 0; i < 7; i++) {
      tone(b, d, { t: t + 0.05 + i * 0.07 + Math.random() * 0.03, f: 300 + Math.random() * 1800, dur: 0.03, gain: 0.04 * k, type: 'square', lp: 4000 });
    }
  },
  // 결정타 (핵·대규모 공격): 멀리서 오는 낮은 충격
  strike: (b, d, t, k) => {
    tone(b, d, { t, f: 90, f2: 28, glide: 0.9, dur: 2.4, gain: 0.32 * k, verb: 0.5 });
    noise(b, d, { t, dur: 2.2, gain: 0.12 * k, type: 'lowpass', f: 900, f2: 120, q: 0.5, attack: 0.02, verb: 0.6 });
  },

  // 시설 세우기: '쿵' + 딸깍
  place: (b, d, t, k, p, pan) => {
    tone(b, d, { t, f: 240 * p, f2: 110 * p, dur: 0.14, gain: 0.16 * k, pan });
    noise(b, d, { t, dur: 0.03, gain: 0.05 * k, f: 2400, q: 1.5, pan });
    tone(b, d, { t: t + 0.07, f: 1320 * p, dur: 0.08, gain: 0.05 * k, type: 'triangle', pan });
  },
  upgrade: (b, d, t, k, p, pan) => {
    [523, 659, 784, 1047].forEach((f, i) => tone(b, d, { t: t + i * 0.045, f: f * p, dur: 0.13, gain: 0.075 * k, type: 'triangle', pan, verb: 0.15 }));
  },
  sell: (b, d, t, k, p, pan) => {
    [784, 622, 494].forEach((f, i) => tone(b, d, { t: t + i * 0.05, f: f * p, dur: 0.11, gain: 0.07 * k, type: 'triangle', pan }));
  },
  // 제압 순간은 짧은 저음, 경험치가 들어올 때는 한 박자 뒤의 맑은 신호.
  hit: (b, d, t, k, p, pan) => {
    tone(b, d, { t, f: 245 * p, f2: 108 * p, dur: 0.075, gain: 0.13 * k, type: 'triangle', pan });
    noise(b, d, { t, dur: 0.022, f: 1450 * p, f2: 760 * p, q: 1.1, gain: 0.055 * k, pan });
  },
  fieldXP: (b, d, t, k, p, pan) => {
    tone(b, d, { t: t + 0.035, f: 880 * p, f2: 1046.5 * p, dur: 0.075, gain: 0.075 * k, pan });
  },
  fieldReady: (b, d, t, k) => {
    [523.25, 659.25, 880].forEach((f, i) =>
      tone(b, d, { t: t + 0.072 * i, f, dur: i === 2 ? 0.24 : 0.11, gain: 0.105 * k, type: 'triangle', attack: 0.007 }));
  },
  fieldPick: (b, d, t, k) => {
    noise(b, d, { t, dur: 0.027, f: 1200, q: 1.25, gain: 0.085 * k });
    tone(b, d, { t, f: 196, f2: 140, dur: 0.085, gain: 0.14 * k, type: 'triangle' });
    tone(b, d, { t: t + 0.04, f: 659.25, dur: 0.11, gain: 0.07 * k });
  },
  // 연구·감시 시설의 빔
  zap: (b, d, t, k, p, pan) => {
    tone(b, d, { t, f: 940 * p, f2: 380 * p, dur: .055, gain: .066 * k, type: 'triangle', pan });
    noise(b, d, { t, dur: .019, f: 2100, f2: 1200, gain: .032 * k, pan });
  },
  heavyShot: (b,d,t,k,p,pan) => {
    tone(b,d,{ t, f: 186*p, f2: 76*p, dur: .13, gain: .13*k, type: 'triangle', pan });
    noise(b,d,{ t, f: 1550, f2: 490, dur: .052, gain: .055*k, pan });
  },
  relayShot: (b,d,t,k,p,pan) => {
    tone(b,d,{ t, f: 620*p, f2: 830*p, dur: .071, gain: .075*k, type: 'triangle', pan });
  },
  relayHop: (b,d,t,k,p,pan) => {
    tone(b,d,{ t:t+.105, f: 970*p, f2: 740*p, dur:.08, gain:.066*k, type:'sine',pan });
  },
  waveShot: (b,d,t,k,p,pan) => {
    tone(b,d,{ t, f: 325*p, f2: 158*p, dur: .17, gain: .095*k, type: 'sine', pan });
    tone(b,d,{ t:t+.06, f: 400*p, f2: 210*p, dur:.12, gain:.034*k, type:'triangle',pan });
  },
  // 위협이 권역에 닿음: 둔탁한 충격
  leak: (b, d, t, k, _p, pan) => {
    tone(b, d, { t, f: 120, f2: 60, dur: 0.3, gain: 0.16 * k, pan, verb: 0.2 });
    tone(b, d, { t, f: 110, dur: 0.25, gain: 0.05 * k, type: 'sawtooth', lp: 500, pan });
  },
  // 물결 시작: 낮은 뿔피리처럼
  wave: (b, d, t, k) => {
    [0, 7, 12].forEach((n) =>
      tone(b, d, { t, f: 146.8 * Math.pow(2, n / 12), dur: 1.1, gain: 0.06 * k, type: 'sawtooth', lp: 1300, attack: 0.18, verb: 0.4 }),
    );
  },
  // 큰 위협 등장
  boss: (b, d, t, k) => {
    tone(b, d, { t, f: 49, dur: 2.6, gain: 0.22 * k, attack: 0.4, verb: 0.4 });
    [0, 1, 4, 6].forEach((n) => tone(b, d, { t, f: 98 * Math.pow(2, n / 12), dur: 2.4, gain: 0.04 * k, type: 'sawtooth', lp: 700, attack: 0.8, verb: 0.6 }));
  },
  // 수호자 기술
  skill: (b, d, t, k, p, pan) => {
    noise(b, d, { t, dur: 0.22, gain: 0.05 * k, f: 600, f2: 3200, q: 2, attack: 0.04, pan });
    bell(b, d, { t: t + 0.12, f: 1318 * p, dur: 0.6, gain: 0.05 * k, verb: 0.4, ratio: 2.0, index: 1.4, pan });
  },
  // 규범 채택: 의사봉 + 화음
  norm: (b, d, t, k) => {
    noise(b, d, { t, dur: 0.05, gain: 0.12 * k, f: 1800, q: 2 });
    tone(b, d, { t, f: 160, f2: 90, dur: 0.12, gain: 0.15 * k });
    [0, 4, 7, 12].forEach((n) => tone(b, d, { t: t + 0.12, f: 392 * Math.pow(2, n / 12), dur: 1.0, gain: 0.04 * k, type: 'triangle', attack: 0.05, verb: 0.5 }));
  },
  // 위장한 위협이 드러남: 비틀린 위로 긁는 소리
  reveal: (b, d, t, k, _p, pan) => {
    tone(b, d, { t, f: 300, f2: 2400, dur: 0.16, gain: 0.05 * k, type: 'square', lp: 2800, pan });
    tone(b, d, { t: t + 0.08, f: 2400, f2: 1200, dur: 0.1, gain: 0.03 * k, type: 'square', lp: 2400, pan });
  },
  coin: (b, d, t, k, p) => {
    tone(b, d, { t, f: 1568 * p, dur: 0.06, gain: 0.05 * k, type: 'triangle' });
    tone(b, d, { t: t + 0.05, f: 2093 * p, dur: 0.12, gain: 0.05 * k, type: 'triangle' });
  },
  // 도시 방어막이 위협을 튕겨 냄: 유리 같은 막이 울리는 '팅' + 짧은 전기음
  shield: (b, d, t, k, p, pan) => {
    noise(b, d, { t, dur: 0.07, gain: 0.05 * k, f: 3600, q: 3, pan });
    bell(b, d, { t, f: 740 * p, dur: 0.45, gain: 0.06 * k, ratio: 1.41, index: 0.9, verb: 0.35, pan });
    tone(b, d, { t, f: 220 * p, f2: 140 * p, dur: 0.16, gain: 0.07 * k, pan });
  },
  // 방어막이 다시 참: 낮은 데서 올라오는 맑은 화음
  shieldUp: (b, d, t, k) => {
    noise(b, d, { t, dur: 0.5, gain: 0.03 * k, f: 500, f2: 2600, q: 2, attack: 0.2 });
    [0, 7, 12].forEach((n, i) => tone(b, d, { t: t + 0.08 + i * 0.07, f: 440 * Math.pow(2, n / 12), dur: 0.6, gain: 0.035 * k, type: 'triangle', attack: 0.04, verb: 0.45 }));
  },
  glitch: (b, d, t, k) => {
    for (let i = 0; i < 8; i++) {
      tone(b, d, { t: t + i * 0.022, f: 200 + Math.random() * 2600, dur: 0.018, gain: 0.04 * k, type: 'square', lp: 5000 });
    }
  },

  // 보급 상자가 흔들림: 나무 상자 안에서 무언가 구르는 두 번의 둔탁한 '덜컥'
  rattle: (b, d, t, k, p) => {
    for (let i = 0; i < 2; i++) {
      tone(b, d, { t: t + i * 0.07, f: (170 - i * 25) * p, f2: 90 * p, dur: 0.07, gain: 0.13 * k });
      noise(b, d, { t: t + i * 0.07, dur: 0.045, gain: 0.05 * k, type: 'bandpass', f: 1200 * p, q: 1.4 });
    }
  },
  // 등급 빛이 차오름: 위로 미끄러지는 맑은 소리. pitch 로 단계를 올린다 (등급이 한 칸 오를 때마다 높게)
  charge: (b, d, t, k, p) => {
    tone(b, d, { t, f: 392 * p, f2: 784 * p, glide: 0.32, dur: 0.36, gain: 0.06 * k, type: 'triangle', attack: 0.04, verb: 0.35 });
    bell(b, d, { t: t + 0.3, f: 1568 * p, dur: 0.6, gain: 0.04 * k, verb: 0.5, ratio: 2.0, index: 0.9 });
  },
  // 뚜껑이 열림: 낮은 '퍽' + 바람 소리
  burst: (b, d, t, k) => {
    tone(b, d, { t, f: 150, f2: 60, dur: 0.22, gain: 0.2 * k, verb: 0.25 });
    noise(b, d, { t, dur: 0.5, gain: 0.07 * k, type: 'bandpass', f: 600, f2: 4200, q: 0.8, attack: 0.01, verb: 0.45 });
  },
  // 카드 뒤집기: 짧은 종이 스침
  flip: (b, d, t, k, p) => {
    noise(b, d, { t, dur: 0.07, gain: 0.06 * k, type: 'bandpass', f: 2600 * p, f2: 5200 * p, q: 1.1, attack: 0.008 });
  },
  // 높은 등급이 나옴: 등급마다 한 음씩 높아지는 화음 (pitch 로 조절)
  rare: (b, d, t, k, p) => {
    [0, 4, 7, 11, 14].forEach((n, i) =>
      tone(b, d, { t: t + i * 0.05, f: 523 * p * Math.pow(2, n / 12), dur: 1.4 - i * 0.12, gain: 0.05 * k, type: 'triangle', verb: 0.55 }),
    );
    bell(b, d, { t: t + 0.22, f: 2093 * p, dur: 1.6, gain: 0.05 * k, verb: 0.7, ratio: 3.01, index: 1.3 });
  },
  // 합성: 세 개가 모여 하나가 됨 (빨려 드는 소리 → 맺힘)
  merge: (b, d, t, k) => {
    noise(b, d, { t, dur: 0.45, gain: 0.05 * k, type: 'bandpass', f: 4200, f2: 500, q: 1.4, attack: 0.3 });
    [0, 7, 12].forEach((n, i) => tone(b, d, { t: t + 0.42 + i * 0.03, f: 392 * Math.pow(2, n / 12), dur: 0.9, gain: 0.06 * k, type: 'triangle', verb: 0.5 }));
    bell(b, d, { t: t + 0.46, f: 1568, dur: 1.0, gain: 0.045 * k, verb: 0.55, ratio: 2.0, index: 1.0 });
  },

  // 결과: 목표를 이룸 / 이루지 못함 / 등급 하나 오를 때
  win: (b, d, t, k) => {
    [0, 7, 14, 16, 21].forEach((n, i) =>
      tone(b, d, { t: t + i * 0.09, f: 220 * Math.pow(2, n / 12), dur: 2.2 - i * 0.1, gain: 0.05 * k, type: 'triangle', attack: 0.02, verb: 0.6 }),
    );
    bell(b, d, { t: t + 0.5, f: 1760, dur: 1.8, gain: 0.04 * k, verb: 0.7, ratio: 3.01, index: 1.2 });
  },
  lose: (b, d, t, k) => {
    [0, 3, 6, 10].forEach((n) => tone(b, d, { t, f: 196 * Math.pow(2, n / 12), dur: 2.4, gain: 0.045 * k, type: 'sawtooth', lp: 900, attack: 0.4, verb: 0.6 }));
    tone(b, d, { t, f: 98, f2: 82, dur: 2.4, gain: 0.1 * k, attack: 0.3 });
  },
  star: (b, d, t, k, p) => {
    bell(b, d, { t, f: 1760 * p, dur: 0.7, gain: 0.06 * k, verb: 0.5, ratio: 2.0, index: 1.1 });
    tone(b, d, { t, f: 880 * p, dur: 0.3, gain: 0.05 * k, type: 'triangle' });
  },
};

/** 버튼마다 소리를 일일이 달지 않도록: 화면 전체에서 누름을 받아 알맞은 소리를 낸다. */
let wired = false;
export function wireClickSounds(): void {
  if (wired || typeof document === 'undefined') return;
  wired = true;
  document.addEventListener(
    'click',
    (e) => {
      const el = (e.target as Element | null)?.closest?.('button, [role="button"], a, [data-sfx], input[type="checkbox"], select') as HTMLElement | null;
      if (!el) return;
      const want = el.dataset.sfx;
      if (want === 'none') return;
      if (el instanceof HTMLButtonElement && el.disabled) {
        sfx('deny', { gain: 0.6 });
        return;
      }
      if (want && want in RECIPE) {
        sfx(want as Sfx);
        return;
      }
      sfx('tap');
    },
    { capture: true },
  );
}
