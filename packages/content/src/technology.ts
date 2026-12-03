import type { Family, NodeDef, NodeEffect } from '@lr/sim-core';

const discount = (factor: number): NodeEffect => ({ trait: 'costMult', op: 'mul', value: factor });
const study = (points: number): NodeEffect => ({ trait: 'studyBonus', op: 'add', value: points });
const adoption = (family: Family, value: number): NodeEffect =>
  ({ trait: family === 'ai' ? 'useful' : 'auto', op: 'add', value });

/** 같은 연구 이정표에 각 판의 규칙을 붙인다. 합성은 게임의 통찰과 카드 비용에만 작용한다. */
export function technology(family: Family): NodeDef[] {
  const prefix = family + '-tech-';
  const origins = family === 'bio' ? ['O1', 'O2', 'O3'] : [family === 'ai' ? 'A0' : 'W0'];
  const benchmark = prefix + 'benchmark';
  const fieldTrial = { bio: '현장 장비가 기록을 모아 75일마다 통찰을 1점 더 받아요.', ai: '현장 업무부터 AI에 맡기면서 의존도가 더 빨리 올라요.', war: '현장에 AI가 들어가 진영이 자동화를 도입하는 속도가 올라요.' };
  const generalTrial = { bio: '여러 연구를 함께 분석해 이후 설계 비용이 15% 줄어요.', ai: '여러 분야의 일을 AI에 맡겨 의존도가 더 빠르게 올라요.', war: '여러 분야에서 AI를 쓰면서 진영의 자동화가 더 빨라져요.' };
  const common: NodeDef[] = [
    { id: benchmark, family, code: 'AI·1', branch: 'research', researchStep: 'benchmark', name: '로그 퍼플렉시티 0.7', tier: 1, cost: 3, origins,
      desc: '같은 시험에서 로그 퍼플렉시티가 처음 0.7 아래로 내려갔어요. 앞 문장을 보고 다음에 올 말을 전보다 잘 예상했다는 뜻이에요.',
      causal: '문장 예측 성능 향상 → 이후 설계 비용 5% 감소', counter: '처음 보는 자료로 다시 시험',
      basis: 'Kaplan 등(2020)은 언어 모델의 시험 손실을 측정했다. 0.7은 이 게임의 가상 시험 기준이다.', reality: 'lab', effects: [discount(.95)], pos: [1, 16] },
    { id: prefix + 'physical', family, code: 'AI·2', branch: 'research', researchStep: 'adoption', name: '피지컬 AI 등장', tier: 2, cost: 6, requires: [benchmark],
      desc: '로봇이 말로 듣던 지시를 실제 물건을 옮기는 동작으로 옮겨요. 시범 운영이 끝나자 현장에서도 써 보자는 요청이 들어와요.',
      causal: fieldTrial[family], counter: '낯선 장소에서 사람과 함께 재시험',
      basis: 'Brohan 등(2023)의 RT-2는 제한된 환경에서 낯선 물체와 지시로 로봇을 시험했다. 게임 속 보급 속도는 가정이다.',
      reality: 'lab', effects: family === 'bio' ? [study(1)] : [adoption(family, .10)], pos: [2, 15] },
    { id: prefix + 'general', family, code: 'AI·3', branch: 'research', researchStep: 'adoption', name: '범용 AI 등장', tier: 3, cost: 10, requires: [benchmark],
      desc: '번역을 하던 AI가 처음 보는 일정표까지 짜냈어요. 이 가상의 세계에서는 여러 분야의 평가를 거쳐 범용 AI가 현장에 들어갑니다.',
      causal: generalTrial[family], counter: '분야별 독립 평가와 사람의 최종 확인',
      basis: 'Morris 등(ICML 2024)은 능력의 깊이와 범위를 따로 평가하자고 제안했다. 게임 속 범용 AI 등장은 가설이다.',
      reality: 'hypo', effects: family === 'bio' ? [discount(.85)] : [adoption(family, .18)], pos: [2, 17] },
  ];
  if (family !== 'bio') return common;

  const patterns = ['빛', '박자', '고리'];
  const tokens: NodeDef[] = patterns.map((name, i) => ({
    id: prefix + 'pattern-' + i, family, code: 'M·' + (i + 1), branch: 'research', researchStep: 'piece', name: name + ' 조각',
    tier: 1, cost: 2, requiresAny: [prefix + 'physical', prefix + 'general'],
    effects: [discount(.98)], pos: [3, 15 + i],
    desc: '가상 변이에 넣을 무늬예요. 서로 다른 조각 둘을 고르면 그 조합의 합성 카드가 열려요.',
    causal: '조각 수집 → 조합 해금 · 이후 설계 비용 2% 감소', counter: '다른 조합과 비용 비교',
    reality: 'hypo', basis: '게임 전용 퍼즐 조각. 모형의 이름과 효과는 창작이다.',
  }));
  const recipes = [
    { name: '잔광형 변이', pair: [0, 1], effect: [study(3)], text: '75일마다 통찰을 3점 더 받아요.' },
    { name: '프리즘형 변이', pair: [0, 2], effect: [discount(.75)], text: '이후 카드의 설계 비용이 25% 줄어요.' },
    { name: '메아리형 변이', pair: [1, 2], effect: [study(1), discount(.88)], text: '75일마다 통찰을 1점 더 받고 이후 설계 비용이 12% 줄어요.' },
  ];
  const variants: NodeDef[] = recipes.map((r, i) => ({
    id: prefix + 'variant-' + i, family, code: 'V·' + (i + 1), branch: 'research', researchStep: 'variant', name: r.name,
    tier: 2, cost: 6, requires: r.pair.map(j => tokens[j].id), excludes: recipes.flatMap((_, j) => j === i ? [] : [prefix + 'variant-' + j]),
    pos: [4, 15 + i], effects: r.effect, reality: 'hypo', causal: r.pair.map(j => patterns[j]).join(' + ') + ' → ' + r.name,
    desc: '한 판에 한 가지 가상 변이를 완성할 수 있어요. ' + r.text,
    counter: '완성 전에 두 조각과 보너스 확인', basis: '화면 속 무늬를 합성하는 가상 모형. 보너스는 게임의 연구 자원에 적용된다.',
  }));
  return [...common, ...tokens, ...variants];
}
