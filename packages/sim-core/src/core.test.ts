import { describe, expect, it } from 'vitest';
import type { Content, World } from './types';
import { nextFloat, poisson, seedState } from './rng';
import { choose, createWorld, step as stepOnly } from './engine';
import { pillarTick } from './pillars';
import { exhaustionFactor, BASE_TRAITS } from './bio';
import { alive } from './util';

/** 한 틱 진행. 선택 사건(역병의 첫 보고 등)이 걸려 있으면 첫 선택지로 답하고 나서 진행한다 */
function step(w: World, c: Content): void {
  if (w.event) choose(w, c, w.event.choices[0].id);
  stepOnly(w, c);
}

/** 코어만 시험하기 위한 최소 콘텐츠: 권역 셋, 피난처 하나, 노드 없음. */
function fixture(): Content {
  const prep = {
    id: 'current' as const,
    name: 'test',
    blurb: '',
    prevent: { high: 0.45, mid: 0.25, low: 0.1 },
    respond: { high: 0.55, mid: 0.35, low: 0.2 },
    resilience: { high: 0.4, mid: 0.3, low: 0.2 },
    detection: 1,
    coordination: 0.55,
    projectSpeed: 1,
    tokens: 2,
    rewardMult: 1,
  };
  return {
    regions: [
      { id: 'a', name: 'A', lat: 40, lon: 0, pop: 3e8, income: 'high', climate: 'temperate', urban: 0.8, hub: 1, science: 1, importDep: 0.2, hemisphere: 'N' },
      { id: 'b', name: 'B', lat: 10, lon: 40, pop: 5e8, income: 'low', climate: 'tropical', urban: 0.4, hub: 0.4, science: 0.1, importDep: 0.4, hemisphere: 'N' },
      { id: 'c', name: 'C', lat: -30, lon: 140, pop: 3e7, income: 'mid', climate: 'temperate', urban: 0.7, hub: 0.3, science: 0.5, importDep: 0.1, hemisphere: 'S' },
    ],
    links: [
      { a: 'a', b: 'b', kind: 'air', w: 0.8 },
      { a: 'b', b: 'c', kind: 'sea', w: 0.4 },
    ],
    refuges: [
      { id: 'r', name: 'R', lat: -70, lon: 0, pop: 2000, isolation: 3, selfSufficiency: 0.2, near: 'c', supplied: true, knowledge: true, note: '' },
    ],
    preps: { complacent: prep, current: prep, awakened: prep, fortress: prep },
    bio: {
      origins: [
        { id: 'O1', name: 'o', scenario: 's', desc: '', traits: { beta: 0.24 }, seed: 5, plausBase: 100, goal: 'C', cap: 'B', minScience: 0 },
      ],
      nodes: [
        { id: 'O1', code: 'B-O1', name: 'o', branch: 'origin', tier: 1, cost: 0, isOrigin: true, effects: [], causal: 'x', desc: 'x', counter: 'x', pos: [0, 0] },
      ],
      projects: [
        { id: 'identify', name: 'i', layer: 'prevent', work: 20, minAlert: 1, desc: '' },
        { id: 'vaccine', name: 'v', layer: 'respond', work: 250, minAlert: 2, requires: ['identify'], desc: '' },
      ],
    },
    ai: { origins: [], nodes: [], projects: [] },
    war: { origins: [], nodes: [], projects: [], blocs: [], flashpoints: [] },
    discoveries: [{ id: 'cascade', title: 't', text: 't', reward: 2, cat: 'cascade', defense: 'd' }],
    stages: [],
  };
}

describe('시드 난수', () => {
  it('같은 시드는 같은 수열을 낸다', () => {
    const a = { rng: seedState(42) };
    const b = { rng: seedState(42) };
    for (let i = 0; i < 100; i++) expect(nextFloat(a)).toBe(nextFloat(b));
  });

  it('다른 시드는 다른 수열을 낸다', () => {
    const a = { rng: seedState(1) };
    const b = { rng: seedState(2) };
    let same = 0;
    for (let i = 0; i < 50; i++) if (nextFloat(a) === nextFloat(b)) same++;
    expect(same).toBeLessThan(3);
  });

  it('값은 [0, 1) 안에 있고 포아송 평균이 맞는다', () => {
    const h = { rng: seedState(7) };
    let sum = 0;
    for (let i = 0; i < 4000; i++) {
      const u = nextFloat(h);
      expect(u).toBeGreaterThanOrEqual(0);
      expect(u).toBeLessThan(1);
      sum += poisson(h, 3);
    }
    expect(sum / 4000).toBeGreaterThan(2.8);
    expect(sum / 4000).toBeLessThan(3.2);
    expect(poisson(h, 0)).toBe(0);
    const big = poisson(h, 400);
    expect(big).toBeGreaterThan(300);
    expect(big).toBeLessThan(500);
  });
});

describe('0단계 완료 기준: 결정적 진행', () => {
  it('아무 조작 없는 세계가 1,000틱 진행하고, 같은 시드는 같은 결과를 낸다', () => {
    const c = fixture();
    const cfg = { seed: 2031, prep: 'current' as const, originId: 'O1', startRegion: 'b' };
    const w1 = createWorld(c, cfg);
    const w2 = createWorld(c, cfg);
    for (let i = 0; i < 1000; i++) {
      step(w1, c);
      step(w2, c);
    }
    expect(w1.tick).toBe(w1.ended ? w1.ended.tick : 1000);
    expect(JSON.stringify(w1)).toBe(JSON.stringify(w2));
  });

  it('다른 시드는 다른 결과를 낸다', () => {
    const c = fixture();
    const w1 = createWorld(c, { seed: 1, prep: 'current', originId: 'O1', startRegion: 'b' });
    const w2 = createWorld(c, { seed: 2, prep: 'current', originId: 'O1', startRegion: 'b' });
    for (let i = 0; i < 400; i++) {
      step(w1, c);
      step(w2, c);
    }
    expect(JSON.stringify(w1.regions)).not.toBe(JSON.stringify(w2.regions));
  });

  it('사람 수가 보존된다 (생존 + 사망 = 처음 인구)', () => {
    const c = fixture();
    const w = createWorld(c, { seed: 5, prep: 'current', originId: 'O1', startRegion: 'a' });
    for (let i = 0; i < 700; i++) step(w, c);
    for (const r of w.regions) {
      const total = alive(r) + r.deadDisease + r.deadCollapse;
      expect(Math.abs(total - r.pop0) / r.pop0).toBeLessThan(1e-6);
      for (const k of ['S', 'E', 'I', 'L', 'R', 'V'] as const) expect(r[k]).toBeGreaterThanOrEqual(-1e-6);
    }
  });

  it('상태는 JSON 으로 왕복해도 같다', () => {
    const c = fixture();
    const w = createWorld(c, { seed: 9, prep: 'current', originId: 'O1', startRegion: 'a' });
    for (let i = 0; i < 300; i++) step(w, c);
    const s = JSON.stringify(w);
    expect(JSON.stringify(JSON.parse(s))).toBe(s);
    // NaN 과 Infinity 는 JSON 에서 null 이 된다 — 상태에 섞여 있으면 안 된다
    expect(s.replace('"ended":null', '').replace('"event":null', '')).not.toContain('null');
  });
});

describe('기둥 연쇄', () => {
  it('에너지가 무너지면 기대는 기둥들이 직접 타격 없이 내려간다', () => {
    const c = fixture();
    const w = createWorld(c, { seed: 3, prep: 'current', originId: 'O1', startRegion: 'a' });
    const low = w.regions[1];
    const before = { ...low.pillars };
    low.stress.energy = 0.95;
    for (let i = 0; i < 400; i++) pillarTick(w, c);
    expect(low.pillars.energy).toBeLessThan(10);
    expect(low.pillars.food).toBeLessThan(before.food - 15);
    expect(low.pillars.logi).toBeLessThan(before.logi - 10);
    expect(low.pillars.health).toBeLessThan(before.health - 10);
    expect(low.warn.energy).toBe(2);
    // 기둥 하나가 무너진 것만으로는 권역 전체가 미끄러지지 않는다 (되먹임 이득 < 1)
    expect(low.collapsed).toBe(false);

    // 둘째 기둥(물류)까지 무너지면 식량이 직접 타격 없이 위태 수준으로 내려간다
    low.stress.logi = 0.95;
    for (let i = 0; i < 400; i++) pillarTick(w, c);
    expect(low.warn.food).toBeGreaterThanOrEqual(1);
    expect(Object.keys(w.found).some((k) => k.startsWith('cascade:') && k.endsWith('>food'))).toBe(true);
    for (const r of w.regions) {
      for (const v of Object.values(r.pillars)) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(100);
      }
    }
  });

  it('회복력이 높은 권역은 같은 충격에 덜 내려간다', () => {
    const c = fixture();
    const w = createWorld(c, { seed: 3, prep: 'current', originId: 'O1', startRegion: 'a' });
    w.regions[0].stress.energy = 0.95;
    w.regions[1].stress.energy = 0.95;
    for (let i = 0; i < 400; i++) pillarTick(w, c);
    const dropHigh = w.regions[0].base.food - w.regions[0].pillars.food;
    const dropLow = w.regions[1].base.food - w.regions[1].pillars.food;
    expect(dropHigh).toBeLessThan(dropLow);
  });
});

describe('숙주 소진 (생물 계열 고유 규칙)', () => {
  it('치명적이고 눈에 띄는 병일수록 전파가 깎인다', () => {
    const mild = exhaustionFactor(BASE_TRAITS, 0.004);
    const lethal = exhaustionFactor(BASE_TRAITS, 0.08);
    expect(mild).toBeGreaterThan(0.95);
    expect(lethal).toBeLessThan(mild);
    expect(lethal).toBeGreaterThan(0.4);
  });

  it('지연 치명과 무증상은 벌점을 줄인다', () => {
    const base = exhaustionFactor(BASE_TRAITS, 0.08);
    const delayed = exhaustionFactor({ ...BASE_TRAITS, delayed: 1 }, 0.08);
    const asym = exhaustionFactor({ ...BASE_TRAITS, asym: 0.5 }, 0.08);
    expect(delayed).toBeGreaterThan(base);
    expect(asym).toBeGreaterThan(base);
  });
});
