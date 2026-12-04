import type { NodeDef, NodeEffect } from '@lr/sim-core';

const discount = (factor: number): NodeEffect => ({ trait: 'costMult', op: 'mul', value: factor });
const income = (points: number): NodeEffect => ({ trait: 'studyBonus', op: 'add', value: points });

const records = [
  { name: '변이 관측 기록', description: '시뮬레이션에서 변이가 언제 관측됐는지 모은 기록이에요.' },
  { name: '연구 일정표', description: '정기 관측에 쓸 수 있는 시간을 확인해요.' },
  { name: '설계 비용표', description: '설계에 드는 통찰을 어디서 아낄 수 있는지 살펴봐요.' },
];
const plans = [
  { name: '정기 관측', records: [0, 1], effects: [income(3)], benefit: '75일마다 통찰 3점을 더 받아요.' },
  { name: '설계 비용 절감', records: [0, 2], effects: [discount(.75)], benefit: '다음 카드부터 통찰을 25% 덜 써요.' },
  { name: '관측과 설계 병행', records: [1, 2], effects: [income(1), discount(.88)], benefit: '75일마다 통찰 1점을 더 받아요. 다음 카드부터 통찰을 12% 덜 써요.' },
];
// These IDs also identify cards in saves from earlier versions.
const recordId = (index: number) => 'bio-tech-pattern-' + index;
const planId = (index: number) => 'bio-tech-variant-' + index;

const recordCards = records.map((record, i): NodeDef => ({
  id: recordId(i), code: 'M·' + (i + 1), name: record.name,
  branch: 'cascade', researchStep: 'piece', tier: 1, cost: 2, pos: [2, 10 + i],
  requires: ['X3'], effects: [], reality: 'hypo',
  desc: record.description,
  causal: plans.filter(plan => plan.records.includes(i)).map(plan => plan.name).join(' · '),
  counter: '원하는 계획에 필요한 자료를 확인하세요.', basis: '연구 계획의 비용과 보상은 게임 규칙이에요.',
}));

const planCards = plans.map((plan, i): NodeDef => ({
  id: planId(i), code: 'V·' + (i + 1), name: plan.name,
  branch: 'cascade', researchStep: 'variant', tier: 2, cost: 6, pos: [3, 10 + i],
  requires: plan.records.map(recordId), excludes: plans.flatMap((_, j) => j === i ? [] : [planId(j)]),
  effects: plan.effects, reality: 'hypo', desc: plan.benefit,
  causal: plan.records.map(j => records[j].name).join(' + ') + ' → ' + plan.name,
  counter: '한 판에 연구 계획을 하나만 선택할 수 있어요.', basis: '연구 계획의 비용과 보상은 게임 규칙이에요.',
}));

export const bioPatterns = [...recordCards, ...planCards];
