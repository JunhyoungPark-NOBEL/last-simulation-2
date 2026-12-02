import type { BlocDef, FlashpointDef, NodeDef, OriginDef, ProjectDef } from '@lr/sim-core';

/**
 * 전쟁 계열 콘텐츠 (뼈대: 전쟁 계열 담당이 채운다).
 * 노드 id 는 'W' 로 시작한다 (다른 계열과 겹치지 않게).
 * 진영은 실존 국가가 아니라 권역을 묶은 가상의 연합이다. 탄두 수는 게임 단위다.
 */
export const warBlocs: BlocDef[] = [
  { id: 'west', name: '서방 연합', regions: ['na_w', 'na_e', 'eu_w', 'eu_n', 'oce'], arsenal: 5500 },
  { id: 'north', name: '북방 연합', regions: ['n_eur', 'eu_e', 'as_c'], arsenal: 5600 },
  { id: 'east', name: '동방 연합', regions: ['ea_c'], arsenal: 600 },
  { id: 'south', name: '남방 연합', regions: ['as_s'], arsenal: 350 },
];

/** 두 진영이 맞닿은 불씨 권역 (전쟁 계열 담당이 다듬는다) */
export const warFlashpoints: FlashpointDef[] = [
  { a: 'west', b: 'north', region: 'eu_e' },
  { a: 'west', b: 'east', region: 'ea_m' },
  { a: 'north', b: 'east', region: 'as_c' },
  { a: 'east', b: 'south', region: 'as_s' },
  { a: 'west', b: 'south', region: 'as_w' },
  { a: 'north', b: 'south', region: 'as_c' },
];

export const warOrigins: OriginDef[] = [
  {
    id: 'W0',
    family: 'war',
    name: 'AI 군비 경쟁',
    scenario: 'AI 가 부추긴 전쟁',
    desc: '나라들이 앞다투어 군에 AI 를 들입니다. 결정은 점점 빨라지고, 확인할 시간은 점점 줄어듭니다.',
    traits: {},
    seed: 0,
    plausBase: 85,
    goal: 'C',
    cap: 'B',
    minScience: 0,
  },
];

export const warNodes: NodeDef[] = [
  {
    id: 'W0',
    family: 'war',
    code: 'W-0',
    name: 'AI 군비 경쟁',
    branch: 'race',
    tier: 1,
    cost: 0,
    isOrigin: true,
    effects: [],
    causal: '나라들이 앞다투어 군에 AI 를 들입니다.',
    desc: '나라들이 앞다투어 군에 AI 를 들입니다.',
    counter: '군비 통제 조약',
    pos: [0, 0],
  },
];

export const warProjects: ProjectDef[] = [];
