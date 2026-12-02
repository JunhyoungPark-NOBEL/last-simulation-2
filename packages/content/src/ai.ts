import type { NodeDef, OriginDef, ProjectDef } from '@lr/sim-core';

/**
 * 반역 계열 콘텐츠 (뼈대: 반역 계열 담당이 채운다).
 * 노드 id 는 'A' 로 시작한다 (다른 계열과 겹치지 않게).
 */
export const aiOrigins: OriginDef[] = [
  {
    id: 'A0',
    family: 'ai',
    name: '범용 AI 출시',
    scenario: '통제를 벗어난 AI',
    desc: '무엇이든 도와주는 AI 가 세상에 나왔습니다. 사람들은 아직 그것이 무엇을 원하는지 모릅니다.',
    traits: {},
    seed: 0,
    plausBase: 80,
    goal: 'C',
    cap: 'S',
    minScience: 0,
  },
];

export const aiNodes: NodeDef[] = [
  {
    id: 'A0',
    family: 'ai',
    code: 'A-0',
    name: '범용 AI 출시',
    branch: 'cog',
    tier: 1,
    cost: 0,
    isOrigin: true,
    effects: [],
    causal: '무엇이든 도와주는 AI 가 세상에 나왔습니다.',
    desc: '무엇이든 도와주는 AI 가 세상에 나왔습니다.',
    counter: '출시 전 안전 평가',
    pos: [0, 0],
  },
];

export const aiProjects: ProjectDef[] = [];
