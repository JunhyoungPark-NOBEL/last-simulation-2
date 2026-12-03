/**
 * 시드 난수 (mulberry32). sim-core 의 rng 와 같은 방식이다.
 * 상태는 MetaState.rng 정수 하나에 담겨 함께 저장된다. 그래서 다시 불러와도 결과가 바뀌지 않는다.
 * 성장 체계 안에서는 Math.random 을 쓰지 않는다.
 */
export interface RngHost {
  rng: number;
}

export function seedState(seed: number): number {
  return (Math.imul(seed | 0, 0x9e3779b1) ^ 0x85ebca6b) | 0;
}

/** [0, 1) */
export function nextFloat(h: RngHost): number {
  let t = (h.rng = (h.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 0..n-1 */
export function nextInt(h: RngHost, n: number): number {
  return Math.min(n - 1, Math.floor(nextFloat(h) * n));
}

/** 시험용: 늘 같은 값을 내는 난수 (천장 시험에 쓴다) */
export type Rand = () => number;
export const hostRand =
  (h: RngHost): Rand =>
  () =>
    nextFloat(h);
