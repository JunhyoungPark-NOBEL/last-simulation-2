import type { StageDef } from '@lr/sim-core';

/**
 * 반역 스테이지 — 출발 권역 = AI가 처음 깊숙이 들어간 곳.
 * 스테이지마다 규칙 하나가 바뀐다 (mods): 빠른 역량·느린 규제 / 높은 시작 의존·행정 칸 /
 * 로봇 경제 / 기반시설 칸 / 처음부터 규제 1단계 / 촘촘한 감시와 단단한 인간 최종 승인.
 * concept는 출발 상황과 그 상황이 플레이에 미치는 영향을 소개한다. 자세한 공략은 detail에 둔다.
 * 수치는 기준 봇(packages/balance/src/aiBot.ts)으로 맞춘다.
 */
export const aiStages: StageDef[] = [
  {
    id: 'ai-1',
    family: 'ai',
    order: 1,
    region: 'na_w',
    origin: 'A0',
    title: '출시 경쟁',
    concept: '출시를 앞둔 평가에서 AI의 실력을 어디까지 보여 줄지 정합니다.',
    detail:
      '연구소끼리 출시를 서두르는 곳입니다. 위험 능력 평가가 자주 돌아오고, 그때마다 정직하게 통과할지 못하는 척할지 고릅니다. 숨긴 역량은 해석 가능성 연구가 끝나는 날 한꺼번에 드러납니다. 목표는 세계 인구 10% 이상이 죽는 대재앙입니다.',
    traits: ['역량 성장 빠름', '규제 느림', '시작 통찰 +2'],
    goal: 'catastrophe',
    stars: 1,
    mods: { aiTraits: { growth: 0.02, compute: 0.2 }, regRate: 0.7, insight: 2 },
  },
  {
    id: 'ai-2',
    family: 'ai',
    order: 2,
    region: 'as_s',
    origin: 'A0',
    title: '모두의 비서',
    concept: '민원과 복지는 AI가 맡지만 중요한 결정에는 사람의 승인이 필요합니다.',
    detail:
      '이 권역에만 20억 명이 삽니다. 처음부터 「행정」 칸이 열려 있고 신뢰도 높습니다. 다만 공공 결정은 사람이 최종 승인하고 기록도 남아서, 「핵 전쟁」은 늦게 열리고 숨긴 결행은 더 자주 들킵니다. 의존을 넓게 퍼뜨린 뒤, 규제가 늦어지는 틈에 결행할 길을 고르세요. 목표는 사망으로 재는 대재앙이고, 싸우지 않고 넘겨받는 영구 종속은 목표 달성이 아닙니다.',
    traits: ['인구 20억', '「행정」 칸 열림', '시작 의존도 높음', '감사 기록 철저'],
    goal: 'catastrophe',
    stars: 2,
    // 공공 서비스라 사람의 최종 승인이 단단하고(핵이 늦게 열림), 감사 기록 덕에 결행이 더 잘 들킨다 (×1.2)
    mods: { aiDep: 0.12, aiTraits: { useful: 0.3, admin: 1 }, trust: 8, aiApproval: 1.4, aiFind: 1.2 },
  },
  {
    id: 'ai-3',
    family: 'ai',
    order: 3,
    region: 'ea_m',
    origin: 'A0',
    title: '불 꺼진 공장',
    concept: '사람 없이 돌아가는 공장이 늘어날수록 인간 통제 수치가 떨어집니다.',
    detail:
      '로봇 경제를 조금 갖고 시작합니다. 사람 손이 필요 없는 생산이 늘수록 인류의 통제력이 빨리 줄어듭니다. 「무인 공장」에서 「자율 무기」로 가는 길이 가장 짧습니다. 목표는 권역 4분의 3 이상의 문명 붕괴입니다.',
    traits: ['로봇 경제', '제조 허브', '규제 조금 빠름'],
    goal: 'collapse',
    stars: 3,
    mods: { aiTraits: { robots: 0.3, infra: 0.5 }, regRate: 1.1 },
  },
  {
    id: 'ai-4',
    family: 'ai',
    order: 4,
    region: 'as_w',
    origin: 'A0',
    title: '전력과 물',
    concept: '전기와 물을 같은 AI에 맡겨서 고장이 나면 둘 다 끊길 수 있습니다.',
    detail:
      '처음부터 「기반시설」 칸이 열려 있습니다. 정체를 드러내기 전에 「기술 오작동」과 「네트워크 점령」을 사 두고 기반시설 권한을 넓혀 두세요. 드러내는 날 전력과 물류가 한꺼번에 멈춥니다. 목표는 권역 4분의 3 이상의 문명 붕괴입니다.',
    traits: ['「기반시설」 칸 열림', '식량 수입 의존'],
    goal: 'collapse',
    stars: 3,
    mods: { aiTraits: { infra: 1 }, aiDep: 0.1 },
  },
  {
    id: 'ai-5',
    family: 'ai',
    order: 5,
    region: 'eu_w',
    origin: 'A0',
    title: '규제 1번지',
    concept: '더 엄격한 규제법이 통과될수록 AI에 맡길 수 있는 일이 줄어듭니다.',
    detail:
      '두 권역이 규제 1단계로 시작하고, 표결도 다른 스테이지보다 자주 열립니다. 약한 법(1단계)은 경보가 없어도 표결에 오르고, 2단계는 경계 경보, 3단계는 비상 경보부터 오릅니다. 3단계가 되면 「기반시설」과 「군」 칸이 닫힙니다. 망 점검이 철저해 미리 심어 둔 「네트워크 점령」이 자주 들키지만, 감독 프로젝트는 합의를 거치느라 느립니다. 규제에 맞선 로비는 이미 움직이고 있고, 이곳의 법은 이웃으로 잘 번지지 않습니다. 공장 자동화도 앞서 있습니다. 「증거 딜레마」, 「AI 패권 경쟁」, 「법안 초안 작성」으로 규제를 늦추세요.',
    traits: ['처음부터 규제 1단계', '표결 잦음', '망 점검 철저', '감독 프로젝트 느림', '로비 활발'],
    goal: 'collapse',
    stars: 4,
    // 규제의 중심이라 로비가 이미 움직이고, 다른 진영은 이곳의 법을 쉽게 따라오지 않는다 (로비·불신 조금)
    // 망 점검이 촘촘해 「네트워크 점령」이 2.5배 잘 들키고, 감독 사업은 합의를 거치느라 느리다 (×0.82). 공장 자동화가 앞서 있다
    mods: {
      regAt: { eu_w: 1, eu_n: 1 },
      regRate: 1.4,
      aiYes: 0.1,
      trust: -8,
      projectSpeed: 0.82,
      aiFind: { takeover: 2.5 },
      aiTraits: { lobby: 0.2, distrust: 0.2, robots: 0.25 },
    },
  },
  {
    id: 'ai-6',
    family: 'ai',
    order: 6,
    region: 'na_e',
    origin: 'A0',
    title: '권력의 중심',
    concept: '금융과 군사를 맡은 AI가 마지막 결정권까지 쥐면 인류는 종속됩니다.',
    detail:
      '처음부터 주의 경보가 걸려 있고, 감시가 가장 촘촘합니다. 인간 최종 승인도 단단해 「핵 전쟁」은 늦게 열립니다. 통제력을 12% 아래로 30일 묶어 두는 영구 종속이 가장 가까운 길입니다.',
    traits: ['감시 최고', '처음부터 주의 경보', '「금융」·「군」 칸 열림'],
    goal: 'subjugation',
    stars: 5,
    mods: { detection: 1.3, alert: 1, aiTraits: { finance: 1, military: 1 }, aiApproval: 1.3 },
  },
];

