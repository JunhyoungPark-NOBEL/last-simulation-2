/**
 * Web Audio로 음악과 효과음을 합성하고 입장 스캔음과 함께 재생한다.
 *
 * - 브라우저의 자동 재생 정책 때문에, 첫 손길(누르기·키 입력)에 AudioContext 를 만들고 깨운다.
 * - 화면이 가려지면 멈추고, 돌아오면 다시 켠다 (휴대폰 배터리·백그라운드 소음).
 * - 버스: 음악 / 효과음 / 목소리. 버스마다 마른 소리(dry)와 잔향 보내기(wet)가 있고,
 *   잔향 장치는 하나를 같이 쓴다. 음량을 줄이면 잔향도 함께 줄어든다.
 */

/** 소리를 보낼 곳: 마른 소리와 잔향 보내기 */
export interface Out {
  dry: GainNode;
  wet: GainNode;
}

export interface Bus {
  ctx: AudioContext;
  music: Out;
  sfx: Out;
  voice: Out;
  noise: AudioBuffer;
}

/** 0..1. 설정 화면이 바꾼다. */
export const Volume = { music: 0.55, sfx: 0.8, voice: 0.7 };
/** 음악은 효과음보다 조금 낮게 섞는다 */
const MUSIC_TRIM = 0.7;

let bus: Bus | null = null;
let unlocked = false;
const readyFns = new Set<(b: Bus) => void>();

type AudioCtor = typeof AudioContext;

function ctor(): AudioCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** 잔향의 충격 응답: 양쪽 귀에 따로 만든 잡음이 지수적으로 잦아든다 */
function impulse(ctx: AudioContext, seconds: number, decay: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const len = Math.max(1, Math.floor(rate * seconds));
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      // 처음 몇 밀리초는 비워 두어 소리가 '방 안'에 놓이게 한다
      const pre = i < rate * 0.012 ? 0 : 1;
      d[i] = pre * (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
  }
  return buf;
}

function whiteNoise(ctx: AudioContext): AudioBuffer {
  const len = ctx.sampleRate;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function build(): Bus | null {
  const C = ctor();
  if (!C) return null;
  let ctx: AudioContext;
  try {
    ctx = new C({ latencyHint: 'interactive' });
  } catch {
    return null;
  }
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 10;
  comp.ratio.value = 4;
  comp.attack.value = 0.004;
  comp.release.value = 0.22;
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(comp);
  comp.connect(ctx.destination);

  const conv = ctx.createConvolver();
  conv.buffer = impulse(ctx, 2.6, 2.8);
  const wetOut = ctx.createGain();
  wetOut.gain.value = 0.32;
  conv.connect(wetOut);
  wetOut.connect(master);

  const out = (v: number): Out => {
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    dry.gain.value = v;
    wet.gain.value = v;
    dry.connect(master);
    wet.connect(conv);
    return { dry, wet };
  };

  return {
    ctx,
    music: out(Volume.music * MUSIC_TRIM),
    sfx: out(Volume.sfx),
    voice: out(Volume.voice),
    noise: whiteNoise(ctx),
  };
}

/** 지금 소리를 낼 수 있으면 버스를, 아니면 null 을 돌려준다. */
export function live(): Bus | null {
  return bus && bus.ctx.state === 'running' ? bus : null;
}

/** 소리를 낼 수 있게 되면 한 번 불린다 (이미 되어 있으면 바로). */
export function onReady(fn: (b: Bus) => void): void {
  const b = live();
  if (b) fn(b);
  else readyFns.add(fn);
}

function flushReady(): void {
  const b = live();
  if (!b) return;
  unlocked = true;
  const fns = [...readyFns];
  readyFns.clear();
  for (const fn of fns) fn(b);
}

function unlock(): void {
  if (!bus) bus = build();
  if (!bus) return;
  const ctx = bus.ctx;
  if (ctx.state !== 'running') {
    if (!document.hidden) void ctx.resume().then(flushReady).catch(() => undefined);
  } else {
    flushReady();
  }
}

/** 볼륨이 바뀌면 버스에 반영한다. */
export function applyVolume(): void {
  if (!bus) return;
  const t = bus.ctx.currentTime;
  const set = (o: Out, v: number): void => {
    o.dry.gain.setTargetAtTime(v, t, 0.06);
    o.wet.gain.setTargetAtTime(v, t, 0.06);
  };
  set(bus.music, Volume.music * MUSIC_TRIM);
  set(bus.sfx, Volume.sfx);
  set(bus.voice, Volume.voice);
}

let installed = false;

/** 앱을 띄울 때 한 번. 첫 손길을 기다렸다가 소리를 깨운다. */
export function installAudio(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const wake = (): void => unlock();
  // 캡처 단계에서 받아야 버튼의 첫 누름 소리부터 들린다
  window.addEventListener('pointerdown', wake, { capture: true });
  window.addEventListener('keydown', wake, { capture: true });
  window.addEventListener('touchend', wake, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (!bus) return;
    if (document.hidden) void bus.ctx.suspend().catch(() => undefined);
    else if (unlocked) void bus.ctx.resume().then(flushReady).catch(() => undefined);
  });
}

// ───────── 합성 도구 ─────────

function tail(b: Bus, node: AudioNode, out: Out, verb: number | undefined, pan: number | undefined): void {
  let last: AudioNode = node;
  if (pan && b.ctx.createStereoPanner) {
    const p = b.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    node.connect(p);
    last = p;
  }
  last.connect(out.dry);
  if (verb) {
    const s = b.ctx.createGain();
    s.gain.value = verb;
    last.connect(s);
    s.connect(out.wet);
  }
}

/** 짧은 소리 하나: 주파수 곡선과 (빠르게 올라 지수적으로 잦아드는) 음량 곡선을 가진 발진기 */
export function tone(
  b: Bus,
  out: Out,
  o: {
    t: number;
    f: number;
    f2?: number;
    /** 주파수가 f→f2 로 가는 시간 (초). 생략하면 dur */
    glide?: number;
    dur: number;
    type?: OscillatorType;
    gain: number;
    attack?: number;
    /** 잔향 보내기 0..1 */
    verb?: number;
    detune?: number;
    /** 저역 통과 필터 (Hz) */
    lp?: number;
    /** 대역 통과 필터 (Hz) */
    bp?: number;
    q?: number;
    pan?: number;
  },
): void {
  const ctx = b.ctx;
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f, o.t);
  if (o.f2 !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f2), o.t + (o.glide ?? o.dur));
  if (o.detune) osc.detune.value = o.detune;
  const g = ctx.createGain();
  const a = o.attack ?? 0.004;
  g.gain.setValueAtTime(0.0001, o.t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), o.t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, o.t + Math.max(a + 0.01, o.dur));
  let node: AudioNode = osc;
  if (o.lp || o.bp) {
    const fl = ctx.createBiquadFilter();
    fl.type = o.bp ? 'bandpass' : 'lowpass';
    fl.frequency.value = o.bp ?? o.lp ?? 1000;
    fl.Q.value = o.q ?? (o.bp ? 4 : 0.7);
    node.connect(fl);
    node = fl;
  }
  node.connect(g);
  tail(b, g, out, o.verb, o.pan);
  osc.start(o.t);
  osc.stop(o.t + o.dur + 0.05);
}

/** 오래 이어지는 소리 (패드·저음): 천천히 올라 머물다 잦아든다 */
export function hold(
  b: Bus,
  out: Out,
  o: {
    t: number;
    f: number;
    dur: number;
    gain: number;
    type?: OscillatorType;
    /** 같은 음을 두 개 겹쳐 살짝 어긋나게 (센트) */
    spread?: number;
    attack?: number;
    release?: number;
    lp?: number;
    /** 필터가 열리는 정도 (lp 에서 lp2 로) */
    lp2?: number;
    q?: number;
    verb?: number;
    pan?: number;
  },
): void {
  const ctx = b.ctx;
  const a = Math.min(o.attack ?? 0.4, o.dur * 0.5);
  const r = Math.min(o.release ?? 0.6, o.dur * 0.5);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, o.t);
  g.gain.linearRampToValueAtTime(o.gain, o.t + a);
  g.gain.setValueAtTime(o.gain, o.t + o.dur - r);
  g.gain.linearRampToValueAtTime(0.0001, o.t + o.dur);
  const fl = ctx.createBiquadFilter();
  fl.type = 'lowpass';
  fl.frequency.setValueAtTime(o.lp ?? 2000, o.t);
  if (o.lp2) fl.frequency.linearRampToValueAtTime(o.lp2, o.t + o.dur * 0.7);
  fl.Q.value = o.q ?? 0.6;
  const spread = o.spread ?? 0;
  const dets = spread ? [-spread, spread] : [0];
  for (const det of dets) {
    const osc = ctx.createOscillator();
    osc.type = o.type ?? 'sawtooth';
    osc.frequency.value = o.f;
    osc.detune.value = det;
    osc.connect(fl);
    osc.start(o.t);
    osc.stop(o.t + o.dur + 0.05);
  }
  fl.connect(g);
  tail(b, g, out, o.verb, o.pan);
}

/** 잡음 한 토막 (치는 소리·바람 소리) */
export function noise(
  b: Bus,
  out: Out,
  o: {
    t: number;
    dur: number;
    gain: number;
    type?: BiquadFilterType;
    f: number;
    f2?: number;
    q?: number;
    attack?: number;
    verb?: number;
    pan?: number;
  },
): void {
  const ctx = b.ctx;
  const src = ctx.createBufferSource();
  src.buffer = b.noise;
  // 같은 잡음이 반복돼 들리지 않게 시작점을 흔든다
  const offset = Math.random() * 0.7;
  const fl = ctx.createBiquadFilter();
  fl.type = o.type ?? 'bandpass';
  fl.frequency.setValueAtTime(o.f, o.t);
  if (o.f2) fl.frequency.exponentialRampToValueAtTime(o.f2, o.t + o.dur);
  fl.Q.value = o.q ?? 1;
  const g = ctx.createGain();
  const a = o.attack ?? 0.002;
  g.gain.setValueAtTime(0.0001, o.t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), o.t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, o.t + Math.max(a + 0.005, o.dur));
  src.connect(fl);
  fl.connect(g);
  tail(b, g, out, o.verb, o.pan);
  src.start(o.t, offset, o.dur + 0.05);
}

/** 종소리 (주파수 변조): 금속성의 맑은 소리 */
export function bell(
  b: Bus,
  out: Out,
  o: { t: number; f: number; dur: number; gain: number; ratio?: number; index?: number; verb?: number; pan?: number },
): void {
  const ctx = b.ctx;
  const car = ctx.createOscillator();
  const mod = ctx.createOscillator();
  const mg = ctx.createGain();
  car.frequency.value = o.f;
  mod.frequency.value = o.f * (o.ratio ?? 3.5);
  const idx = (o.index ?? 2.2) * o.f;
  mg.gain.setValueAtTime(idx, o.t);
  mg.gain.exponentialRampToValueAtTime(Math.max(1, idx * 0.05), o.t + o.dur * 0.7);
  mod.connect(mg);
  mg.connect(car.frequency);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, o.t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain), o.t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, o.t + o.dur);
  car.connect(g);
  tail(b, g, out, o.verb, o.pan);
  car.start(o.t);
  mod.start(o.t);
  car.stop(o.t + o.dur + 0.05);
  mod.stop(o.t + o.dur + 0.05);
}

/** 미디 번호 → 주파수 */
export const mtof = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);
