/**
 * 핵 사용과 핵겨울 — 전쟁·반역 계열이 함께 쓰는 층.
 * 개념 수준의 게임용 수치다. 근거의 크기 감각은 다음을 따른다:
 *  - 대규모 교환(탄두 약 4,400기): 직접 사망 약 3억 6천만, 그을음 약 150 Tg (Xia 외 2022, Nature Food)
 *  - 지역 핵전쟁(탄두 약 100기): 그을음 약 5 Tg 로도 세계 식량 생산이 흔들린다 (같은 논문)
 *  - 겨울은 2~3년 차에 가장 깊고 10년 가까이 이어진다. 세기에는 과학적 논쟁이 있다 (Reisner 외 2018)
 */
import type { Content, World } from './types';
import { alive, clamp, pushLog } from './util';

export const NUKE = {
  /** 탄두 한 기가 도시에서 앗아 가는 목숨 (평균) */
  perWarhead: 8e4,
  /** 한 번에 죽을 수 있는 몫의 상한: 도시 인구의 이만큼 */
  urbanCap: 0.85,
  /** 탄두 한 기가 성층권에 올리는 그을음 (Tg) */
  sootPerWarhead: 0.035,
  /** 그을음이 겨울로 바뀌는 눈금 (Tg): 1 - exp(-soot / sootScale) */
  sootScale: 60,
  /** 겨울이 그을음을 따라가는 속도 (하루) */
  winterRise: 1 / 120,
  /** 그을음이 걷히는 속도 (하루): 약 5년 e-folding */
  sootDecay: 1 / (5 * 365),
  /** 겨울이 식량 기둥에 주는 최대 스트레스 */
  foodHit: 0.9,
} as const;

/**
 * 권역 ri 에 탄두 n 기가 떨어진다. 직접 사망 · 기반시설 충격 · 그을음을 남긴다.
 * cities: 도시 표적 배율 (1 = 기본). 돌려주는 값은 그 자리에서 죽은 사람 수.
 */
export function detonate(w: World, c: Content, ri: number, n: number, cities = 1): number {
  const r = w.regions[ri];
  const d = c.regions[ri];
  if (!r || !d || n <= 0) return 0;
  const N = alive(r);
  let died = 0;
  if (N >= 1) {
    died = Math.min(N * NUKE.urbanCap * d.urban, n * NUKE.perWarhead * cities);
    const k = 1 - died / N;
    r.S *= k;
    r.E *= k;
    r.I *= k;
    r.L *= k;
    r.R *= k;
    r.V *= k;
    r.C *= k;
    r.deadStrike += died;
    // 기반시설 충격: 한꺼번에 무너진다 (이후의 회복은 기둥 모형이 맡는다)
    const frac = clamp(died / Math.max(1, N * d.urban), 0, 1);
    const p = r.pillars;
    p.energy = Math.max(0, p.energy - 45 * frac);
    p.logi = Math.max(0, p.logi - 45 * frac);
    p.health = Math.max(0, p.health - 40 * frac);
    p.gov = Math.max(0, p.gov - 35 * frac);
    p.info = Math.max(0, p.info - 30 * frac);
  }
  const nk = w.nuke;
  nk.detonations += n;
  nk.soot += n * NUKE.sootPerWarhead * cities * (0.5 + 0.5 * d.urban);
  if (nk.firstAt < 0) nk.firstAt = w.tick;
  pushLog(w, 'strike', 'nuke', { region: r.id, n: Math.round(n), dead: Math.round(died) });
  return died;
}

/** 위도에 따른 겨울의 세기: 중·고위도 농업이 가장 크게 무너진다 */
function latFactor(lat: number, hemisphere: 'N' | 'S'): number {
  const a = Math.abs(lat);
  const band = a >= 40 ? 1 : a >= 20 ? 0.8 : 0.55;
  return band * (hemisphere === 'S' ? 0.75 : 1);
}

/** 핵겨울 한 틱: 그을음 → 겨울 → 식량·생태·에너지 스트레스. bioStress 뒤에 부른다 (스트레스를 더한다). */
export function nukeStress(w: World, c: Content): void {
  const nk = w.nuke;
  if (nk.soot <= 0.01 && nk.winter <= 0.001) return;
  const target = 1 - Math.exp(-nk.soot / NUKE.sootScale);
  nk.winter += (target - nk.winter) * NUKE.winterRise;
  nk.soot *= 1 - NUKE.sootDecay;
  const wt = nk.winter;
  if (wt <= 0.001) return;
  for (let i = 0; i < w.regions.length; i++) {
    const r = w.regions[i];
    const d = c.regions[i];
    if (alive(r) < 1) continue;
    const lf = latFactor(d.lat, d.hemisphere);
    const s = r.stress;
    s.food = clamp(s.food + wt * lf * NUKE.foodHit, 0, 0.95);
    s.eco = clamp(s.eco + wt * 0.6, 0, 0.95);
    s.energy = clamp(s.energy + wt * (d.climate === 'cold' ? 0.3 : 0.12), 0, 0.95);
    s.health = clamp(s.health + wt * 0.1, 0, 0.95);
  }
}
