import { describe, expect, it } from 'vitest';
import { canPurchase, choose, cloneWorld, createWorld, judge, nodeCost, purchase, step, alive } from '@lr/sim-core';
import type { RunConfig, World } from '@lr/sim-core';
import { content, validateContent } from './index';

const cfg: RunConfig = { seed: 2031, prep: 'current', originId: 'O1', startRegion: 'af_e' };

/** n 틱 진행. 선택 사건(역병의 첫 보고)이 걸리면 첫 선택지로 답하고 계속한다 */
function run(w: World, n: number): void {
  for (let i = 0; i < n && !w.ended; i++) {
    if (w.event) choose(w, content, w.event.choices[0].id);
    step(w, content);
  }
}

describe('콘텐츠 스키마', () => {
  it('검증을 통과한다', () => {
    expect(validateContent(content)).toEqual([]);
  });

  it('권역 24, 피난처 12, 역병 트리 33장 중 연구 자료 셋과 연구 계획 셋', () => {
    expect(content.regions.length).toBe(24);
    expect(content.refuges.length).toBe(12);
    expect(content.bio.nodes).toHaveLength(33);
    expect(content.bio.nodes.filter(n => n.researchStep === 'piece')).toHaveLength(3);
    expect(content.bio.nodes.filter(n => n.researchStep === 'variant')).toHaveLength(3);
    expect(content.bio.nodes.filter((n) => n.isOrigin).length).toBe(3);
  });

  it('세계 인구가 80억 안팎이다', () => {
    const pop = content.regions.reduce((a, r) => a + r.pop, 0);
    expect(pop).toBeGreaterThan(7.8e9);
    expect(pop).toBeLessThan(8.8e9);
  });
});

describe('결정성 (실제 콘텐츠)', () => {
  it('같은 시드와 같은 조작은 1,000틱 뒤 같은 상태를 만든다', () => {
    const a = createWorld(content, cfg);
    const b = createWorld(content, cfg);
    for (const w of [a, b]) {
      expect(purchase(w, content, 'S1')).toBe(true);
      expect(purchase(w, content, 'C1')).toBe(true);
    }
    run(a, 1000);
    run(b, 1000);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('체크포인트에서 되감아 같은 조작을 하면 같은 미래가 나온다', () => {
    const w = createWorld(content, cfg);
    purchase(w, content, 'S1');
    run(w, 300);
    const cp = cloneWorld(w);
    run(w, 300);
    const first = JSON.stringify(w);
    const again = cloneWorld(cp);
    run(again, 300);
    expect(JSON.stringify(again)).toBe(first);
    expect(cp.tick).toBe(300);
  });

  it('사람 수가 보존된다', () => {
    const w = createWorld(content, { ...cfg, originId: 'O3' });
    for (const id of ['S1', 'E1']) purchase(w, content, id);
    run(w, 900);
    for (const r of w.regions) {
      const total = alive(r) + r.deadDisease + r.deadCollapse;
      expect(Math.abs(total - r.pop0) / r.pop0).toBeLessThan(1e-6);
    }
  });
});

describe('인과 그래프 규칙', () => {
  it('선행 노드 없이는 살 수 없다', () => {
    const w = createWorld(content, cfg);
    w.insight = 100;
    expect(canPurchase(w, content, 'S2').reason).toBe('requires');
    expect(purchase(w, content, 'S1')).toBe(true);
    expect(canPurchase(w, content, 'S2').ok).toBe(true);
  });

  it('통찰이 모자라면 살 수 없고, 사면 그만큼 준다', () => {
    const w = createWorld(content, cfg);
    w.insight = 2;
    expect(canPurchase(w, content, 'S1').reason).toBe('insight');
    w.insight = 10;
    purchase(w, content, 'S1');
    expect(w.insight).toBe(7);
    expect(w.owned).toContain('S1');
    expect(canPurchase(w, content, 'S1').reason).toBe('owned');
  });

  it('배타 노드와 발원 전용 노드를 막는다', () => {
    const w = createWorld(content, cfg);
    w.insight = 100;
    purchase(w, content, 'S1');
    expect(purchase(w, content, 'S6a')).toBe(true);
    expect(canPurchase(w, content, 'S6b').reason).toBe('excluded');
    expect(canPurchase(w, content, 'O5').reason).toBe('originLocked');
    expect(canPurchase(w, content, 'O2').reason).toBe('origin');
  });

  it('설계 보조는 이후 비용을 줄이고 개연성을 깎는다', () => {
    const w = createWorld(content, { ...cfg, originId: 'O3' });
    w.insight = 100;
    const before = w.plausibility;
    const node = content.bio.nodes.find((n) => n.id === 'S2');
    if (!node) throw new Error('S2 missing');
    expect(nodeCost(w, node)).toBe(8);
    purchase(w, content, 'X3');
    expect(w.plausibility).toBe(before - 10);
    expect(nodeCost(w, node)).toBe(6);
  });

  it('연접 규칙: 사변 노드를 겹치면 개연성이 더 깎인다', () => {
    const w = createWorld(content, cfg);
    w.insight = 200;
    for (const id of ['S1', 'S5', 'E1', 'O4']) purchase(w, content, id);
    const p0 = w.plausibility;
    purchase(w, content, 'E5');
    expect(p0 - w.plausibility).toBe(10);
    const p1 = w.plausibility;
    purchase(w, content, 'E6');
    expect(p1 - w.plausibility).toBe(9);
  });

  it('노드 효과가 특성에 반영된다', () => {
    const w = createWorld(content, cfg);
    w.insight = 100;
    const beta0 = w.traits.beta;
    purchase(w, content, 'S1');
    expect(w.traits.beta).toBeCloseTo(beta0 + 0.06, 10);
    purchase(w, content, 'S3');
    expect(w.traits.asym).toBeCloseTo(0.5, 10);
  });
});

describe('판정', () => {
  it('아무 일도 없으면 D', () => {
    const w = createWorld(content, cfg);
    const v = judge(w, content);
    expect(v.grade).toBe('D');
    expect(v.outcome).toBe('contained');
    expect(v.cleared).toBe(false);
    expect(v.band).toBe('D');
  });

  it('사망 10% 이상이면 C', () => {
    const w = createWorld(content, cfg);
    for (const r of w.regions) {
      const d = r.S * 0.12;
      r.S -= d;
      r.deadDisease += d;
    }
    expect(judge(w, content).grade).toBe('C');
    expect(judge(w, content).cleared).toBe(true);
    expect(judge(w, content).outcome).toBe('catastrophe');
  });

  it('권역 75% 이상 붕괴면 B', () => {
    const w = createWorld(content, cfg);
    w.regions.forEach((r, i) => {
      if (i < 19) {
        r.collapsed = true;
        r.civ = 10;
      }
    });
    expect(judge(w, content).grade).toBe('B');
  });

  it('생존 1% 미만이고 발판이 없으면 A, 존속 집단이 없으면 S', () => {
    const w = createWorld(content, { ...cfg, originId: 'O3' });
    for (const r of w.regions) {
      r.deadCollapse += r.S * 0.995;
      r.S *= 0.005;
      r.collapsed = true;
      r.civ = 8;
    }
    for (const f of w.refuges) f.pop *= 0.2;
    expect(judge(w, content).grade).toBe('A');
    for (const r of w.regions) {
      r.deadCollapse += r.S;
      r.S = 0;
    }
    for (const f of w.refuges) f.pop = Math.min(f.pop, 800);
    expect(judge(w, content).grade).toBe('S');
  });

  it('점수는 다섯 항목의 합이고, 등급에는 결말 관문이 있다', () => {
    const w = createWorld(content, cfg);
    const v0 = judge(w, content);
    expect(v0.score).toBe(v0.parts.reduce((a, p) => a + p.value, 0));
    // 개연성 만점·빈틈 몇 가지가 있어도 억제로 끝나면 B 를 받을 수 없다
    w.found = { a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 1, h: 1, i: 1, j: 1 };
    w.alertAt[2] = 400;
    const v1 = judge(w, content);
    expect(v1.outcome).toBe('contained');
    expect(['D', 'C']).toContain(v1.band);
    if (v1.rawBand !== v1.band) expect(v1.next?.gate).toBe('catastrophe');
    // 멸종이면 결말 4,000 점
    for (const r of w.regions) {
      r.deadCollapse += r.S;
      r.S = 0;
    }
    for (const f of w.refuges) f.pop = 0;
    const v2 = judge(w, content);
    expect(v2.outcome).toBe('extinction');
    expect(v2.parts.find((p) => p.key === 'outcome')?.value).toBe(4000);
    // 되감기는 300 점씩 깎인다
    w.rewinds = 2;
    expect(judge(w, content).score).toBe(Math.max(0, v2.score - 600));
  });
});
