import type { StageDef } from '@lr/sim-core';
import { aiStages } from './stagesAi';
import { warStages } from './stagesWar';

/**
 * 스테이지 = 계열 × 출발 권역. 출발지마다 공략법이 크게 갈리도록 골랐다.
 * 같은 계열 안에서는 쉬운 것부터 차례로 열린다 (앞 스테이지의 목표 결말에 닿으면 다음이 열린다).
 * 순서는 설계 가설이다. 기준 봇의 측정(packages/balance)으로 다시 정렬한다.
 *
 * 역병 — AI 가 설계를 도운 병원체. 첫 판은 자연의 병원체로 시작해 규칙을 익히고,
 * 두 번째 판부터 '누가 설계했는가'가 드러난다.
 */
export const bioStages: StageDef[] = [
  {
    id: 'bio-1',
    family: 'bio',
    order: 1,
    region: 'as_s',
    origin: 'O1',
    title: '사람의 바다',
    concept: '사람이 많고 검사망이 성깁니다. 빨리 퍼지는 만큼 빨리 지칩니다. 숙주 소진을 배우는 곳입니다.',
    traits: ['인구 20억', '검사망 성김'],
    goal: 'catastrophe',
    stars: 1,
  },
  {
    id: 'bio-2',
    family: 'bio',
    order: 2,
    region: 'ea_c',
    origin: 'O2',
    title: '거대한 환승역',
    concept: '세계로 가는 길이 가장 많고, 대응도 가장 빠릅니다. 문이 닫히기 전에 빠져나가야 합니다.',
    traits: ['연결 최고', '대응 빠름'],
    goal: 'catastrophe',
    stars: 2,
    mods: { detection: 1.15 },
  },
  {
    id: 'bio-3',
    family: 'bio',
    order: 3,
    region: 'af_w',
    origin: 'O3',
    title: '느린 불씨',
    concept: '밖으로 난 길이 적습니다. 허브에 옮겨 붙을 때까지 꺼지지 않고 버텨야 합니다.',
    traits: ['연결 약함', '인구 많음'],
    goal: 'collapse',
    stars: 3,
  },
  {
    id: 'bio-4',
    family: 'bio',
    order: 4,
    region: 'eu_w',
    origin: 'O2',
    title: '감시의 도시',
    concept: '검사망이 세계에서 가장 촘촘합니다. 검사에 잡히지 않는 것이 전부입니다.',
    traits: ['검사망 최고', '허브'],
    goal: 'collapse',
    stars: 3,
    mods: { detection: 1.3 },
  },
  {
    id: 'bio-5',
    family: 'bio',
    order: 5,
    region: 'pac',
    origin: 'O3',
    title: '닫힌 항구',
    concept: '바다로 난 뱃길 몇 개가 전부입니다. 항구가 닫히기 전에 떠나야 합니다.',
    traits: ['고립', '뱃길 몇 개'],
    goal: 'collapse',
    stars: 4,
    mods: { insight: 2, seed: 2 },
  },
  {
    id: 'bio-6',
    family: 'bio',
    order: 6,
    region: 'pol',
    origin: 'O3',
    title: '마지막 기지',
    concept: '사람이 거의 없는 얼음 위의 거점. 세계는 이미 주의 경보를 내린 채 기다리고 있습니다.',
    traits: ['인구 극소', '처음부터 주의 경보'],
    goal: 'unrecoverable',
    stars: 5,
    mods: { alert: 1, insight: 4, seed: 3 },
  },
];

export const stages: StageDef[] = [...bioStages, ...aiStages, ...warStages];
