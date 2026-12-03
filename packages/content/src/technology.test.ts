import { describe, expect, it } from 'vitest';
import { canPurchase, createWorld, judge, purchase, step } from '@lr/sim-core';
import type { Family, NodeDef } from '@lr/sim-core';
import { content, formatLog, resultLine } from './index';

function world(family: Family) {
  const stage = content.stages.find(s => s.family === family)!;
  const w = createWorld(content, { stage: stage.id, family, seed: 17, prep: 'current', originId: stage.origin, startRegion: stage.region });
  w.insight = 100;
  return w;
}

describe('AI 연구와 결과 기록', () => {
  it.each(['bio', 'ai', 'war'] as const)('%s에서 연구와 현장 도입이 실제로 연결된다', family => {
    const w = world(family);
    expect(purchase(w, content, family + '-tech-physical')).toBe(false);
    expect(purchase(w, content, family + '-tech-benchmark')).toBe(true);
    expect(purchase(w, content, family + '-tech-physical')).toBe(true);
    expect(purchase(w, content, family + '-tech-general')).toBe(true);
    if (w.ai) expect(w.ai.traits.useful).toBeGreaterThan(1);
    if (w.war) expect(w.war.traits.auto).toBeGreaterThan(0);
    if (family === 'bio') expect(w.traits.studyBonus).toBe(1);
  });

  it('두 조각이 갖춰지면 한 변이를 합성하고 그 판의 통찰 보너스를 받는다', () => {
    const w = world('bio');
    for (const id of ['benchmark', 'physical', 'pattern-0']) expect(purchase(w, content, 'bio-tech-' + id)).toBe(true);
    expect(canPurchase(w, content, 'bio-tech-variant-0').reason).toBe('requires');
    for (const id of ['pattern-1', 'variant-0', 'pattern-2']) expect(purchase(w, content, 'bio-tech-' + id)).toBe(true);
    expect(canPurchase(w, content, 'bio-tech-variant-2').reason).toBe('excluded');
    w.tick = 74;
    const before = w.insight;
    step(w, content);
    expect(w.insight - before).toBeGreaterThanOrEqual(5);
  });

  it('연구 절약액은 구매 전에 보유한 연구 할인만, 추가 수입은 실제 지급분만 센다', () => {
    const w = world('bio');
    const benchmark = content.bio.nodes.find(n => n.id === 'bio-tech-benchmark')!;
    const ordinary: NodeDef = { ...benchmark, id: 'ordinary-discount', branch: 'cascade', cost: 1,
      effects: [{ trait: 'costMult', op: 'mul', value: .75 }, { trait: 'studyBonus', op: 'add', value: 2 }] };
    const item: NodeDef = { ...ordinary, id: 'full-price-20', cost: 20, effects: [] };
    const c = { ...content, bio: { ...content.bio, nodes: [...content.bio.nodes, ordinary, item] } };
    expect(purchase(w, c, ordinary.id)).toBe(true);
    expect(purchase(w, c, benchmark.id)).toBe(true);
    expect(w.researchInsight).toEqual({ saved: 0, income: 0 });
    expect(canPurchase(w, c, item.id).cost).toBe(14);
    expect(purchase(w, c, item.id)).toBe(true);
    expect(purchase(w, c, item.id)).toBe(false);
    expect(w.researchInsight?.saved).toBe(1); // 일반 할인을 포함한 15점과 실제 구매가 14점의 차이
    expect(purchase(w, c, 'bio-tech-physical')).toBe(true);
    expect(w.researchInsight?.income).toBe(0);
    w.tick = 73;
    step(w, c);
    expect(w.researchInsight?.income).toBe(0);
    step(w, c);
    expect(w.researchInsight?.income).toBe(1);
    expect(world('ai').researchInsight).toBeUndefined();
  });

  it('살아 있는 위기에서 수동으로 끝낸 전쟁 판에는 일어나지 않은 협상을 기록하지 않는다', () => {
    const w = world('war');
    w.war!.crises = [{ a: 0, b: 1, pair: 0, region: w.cfg.startRegion, rung: 1, peak: 1, heat: 11, src: [0,0,0,0], cut: 0, until: -1, lim: -1, spent: -1, since: 1, started: 1 }];
    w.ended = { reason: 'called', tick: w.tick };
    expect(resultLine(w, judge(w, content))).toContain('판정을 요청한 순간');
    w.war!.crises = [];
    expect(resultLine(w, judge(w, content))).toContain('진행 중인 위기가 없었습니다');
  });

  it('같은 날의 도입은 마지막 카드를 기준으로 30일 뒤 실제 평균 의존도를 한 번 적는다', () => {
    const w = world('war');
    const average = () => (w.war!.blocs.reduce((sum, bloc) => sum + bloc.dep, 0) / w.war!.blocs.length).toFixed(2);
    const initial = average();
    for (const id of ['benchmark', 'physical', 'general']) expect(purchase(w, content, 'war-tech-' + id)).toBe(true);
    for (let day = 0; day < 29; day++) step(w, content);
    expect(w.log.some(l => l.code === 'warAdoptionReview')).toBe(false);
    step(w, content);
    const entries = w.log.filter(l => l.code === 'warAdoptionReview');
    expect(entries).toHaveLength(1);
    expect(entries[0].args).toEqual({ node: 'war-tech-general', days: 30, initial, current: average() });
    expect(formatLog(content, entries[0], 'war')).toContain('‘범용 AI 등장’ 선택 후 30일');
  });
});
