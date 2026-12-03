import type { NodeDef, NodeEffect } from '@lr/sim-core';

const discount = (factor: number): NodeEffect => ({ trait: 'costMult', op: 'mul', value: factor });
const income = (points: number): NodeEffect => ({ trait: 'studyBonus', op: 'add', value: points });

const patterns = ['빛', '박자', '고리'];
const recipes = [
  { name: '잔광형 변이', pair: [0, 1], effects: [income(3)], benefit: '75일마다 통찰 3점을 더 받아요.' },
  { name: '프리즘형 변이', pair: [0, 2], effects: [discount(.75)], benefit: '다음 카드부터 통찰을 25% 덜 써요.' },
  { name: '메아리형 변이', pair: [1, 2], effects: [income(1), discount(.88)], benefit: '75일마다 통찰 1점을 더 받아요. 다음 카드부터 통찰을 12% 덜 써요.' },
];
const pieceId = (index: number) => 'bio-tech-pattern-' + index;
const variantId = (index: number) => 'bio-tech-variant-' + index;

const pieces = patterns.map((name, i): NodeDef => ({
  id: pieceId(i), code: 'M·' + (i + 1), name: name + ' 조각',
  branch: 'cascade', researchStep: 'piece', tier: 1, cost: 2, pos: [2, 10 + i],
  requires: ['X3'], effects: [], reality: 'hypo',
  desc: '다른 무늬 한 장과 짝을 맞추세요. 두 무늬에 맞는 변이 카드를 고를 수 있어요.',
  causal: recipes.filter(r => r.pair.includes(i)).map(r => r.name).join(' · '),
  counter: '조합에 필요한 나머지 무늬 확인', basis: '게임 속 무늬 퍼즐.',
}));

const variants = recipes.map((r, i): NodeDef => ({
  id: variantId(i), code: 'V·' + (i + 1), name: r.name,
  branch: 'cascade', researchStep: 'variant', tier: 2, cost: 6, pos: [3, 10 + i],
  requires: r.pair.map(pieceId), excludes: recipes.flatMap((_, j) => j === i ? [] : [variantId(j)]),
  effects: r.effects, reality: 'hypo', desc: r.benefit,
  causal: r.pair.map(j => patterns[j]).join(' + ') + ' → ' + r.name,
  counter: '한 판에 변이 하나만 완성할 수 있어요.', basis: '게임 속 무늬 퍼즐.',
}));

/** All three designs grow from X3 on the plague map. Retain IDs used by collection records. */
export const bioPatterns = [...pieces, ...variants];
