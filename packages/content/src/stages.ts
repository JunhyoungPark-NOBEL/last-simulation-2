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
    title: '붐비는 거리',
    concept: '거리가 붐벼 병이 빨리 퍼지지만, 사망자가 너무 일찍 늘면 유행이 꺾입니다.',
    detail:
      '「호흡기 전파」를 먼저 사고, 「높은 치사율」은 「서서히 악화」를 갖춘 뒤로 미루세요. 경보 칸의 가는 줄이 절반쯤 차면 첫 보고가 올라옵니다. 통찰 3을 들여 덮으면 한 달 동안 경보가 오르지 않습니다.',
    traits: ['인구 20억', '검사 부족'],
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
    concept: '세계 곳곳의 여행객이 거쳐 가는 길목입니다. 유행 소식이 퍼지면 하늘길도 하나둘 닫힙니다.',
    detail:
      '이번에는 「호흡기 전파」와 함께 「감기로 위장」을 일찍 사 두세요. 위장은 첫 보고를 늦추고, 보고가 올라간 뒤에도 원인 규명을 더디게 만듭니다. 경보가 경계에 닿는 날부터 국경 통제로 하늘길이 좁아집니다.',
    traits: ['연결 최고', '탐지 빠름'],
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
    concept: '이웃 권역으로 가는 길이 적어, 이곳에서 환자가 늘어도 다른 권역은 한동안 조용합니다.',
    detail:
      '「AI 설계 지원」을 일찍 사 두면 그 뒤의 특성이 4분의 1 싸집니다. 「동시다발 발생」은 아직 닿지 않은 허브 세 곳에서 한꺼번에 유행을 일으킵니다. 목표가 문명 붕괴이니 「물류 마비」나 「의료진 탈진」처럼 기둥을 치는 특성을 고르세요.',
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
    title: '서류상 1위',
    concept: '검사로 병을 일찍 발견해도 당국을 믿는 사람이 적어, 경보가 울린 뒤에도 유행이 이어집니다.',
    detail:
      '숨는 데 통찰을 쓰기보다 「호흡기 전파」와 「서서히 악화」로 먼저 판을 키우세요. 「높은 치사율」은 그다음입니다. 백신을 맞겠다는 사람이 적어 접종이 시작돼도 속도가 붙지 않습니다.',
    traits: ['검사망 최고', '신뢰 낮음'],
    goal: 'collapse',
    stars: 3,
    // 대비 지수 1위가 대응 1위는 아니었다: 검사망은 최고, 사회적 신뢰는 낮다 (순응·접종 의향 ×0.8)
    mods: { detection: 1.3, publicTrust: 0.8 },
  },
  {
    id: 'bio-5',
    family: 'bio',
    order: 5,
    region: 'pac',
    origin: 'O3',
    title: '닫힌 항구',
    concept: '섬들을 바깥세상과 잇는 뱃길은 몇 개뿐입니다. 항구가 닫히면 유행도 섬에 머물기 쉽습니다.',
    detail:
      '통찰을 2 더 들고 시작하니 「AI 설계 지원」부터 노려 보세요. 「물건에 묻어 전파」는 뱃길로 나가는 힘을 키우고 거리두기도 덜 듣게 합니다. 국경 통제가 걸려도 뱃길은 하늘길보다 덜 막힙니다.',
    traits: ['고립', '뱃길 적음'],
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
    concept: '세계는 이미 경보를 내렸습니다. 피난처가 남으면 문명이 무너져도 다시 일어설 수 있습니다.',
    detail:
      '첫 보고는 오지 않고, 통찰을 4 더 들고 시작합니다. 「AI 설계 지원」으로 값을 낮춘 다음 「잦은 변이」와 「재감염」으로 백신을 따돌리세요. 지식을 간직한 피난처가 남아 있으면 회복 불능 붕괴까지 가기 어렵습니다. 고립된 피난처에는 「외딴 섬까지」가 있어야 병이 닿습니다.',
    traits: ['인구 극소', '처음부터 주의 경보'],
    goal: 'unrecoverable',
    stars: 5,
    mods: { alert: 1, insight: 4, seed: 3 },
  },
];

export const stages: StageDef[] = [...bioStages, ...aiStages, ...warStages];
