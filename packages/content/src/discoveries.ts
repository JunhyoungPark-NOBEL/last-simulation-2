import type { DiscoveryDef } from '@lr/sim-core';

/**
 * 취약점(발견) 정의. 통찰(◆)은 이것으로만 크게 쌓인다.
 * title·text 의 {region} {pillar} {from} {to} 는 발견 id 의 인자로 채운다.
 * defense 는 살아남기 모드(3단계)에서 이 취약점이 여는 방어 연구의 예고다.
 */
export const discoveries: DiscoveryDef[] = [
  // 확산 경로
  {
    id: 'seed',
    title: '{region} 유입 경로',
    text: '{region}까지 닿는 이동 경로가 확인됐습니다.',
    reward: 1,
    cat: 'spread',
    defense: '권역 검역 거점',
  },
  {
    id: 'all_regions',
    title: '전 권역 도달',
    text: '스물네 권역 모두에 닿았습니다. 닿지 않은 곳은 이제 피난처뿐입니다.',
    reward: 3,
    cat: 'spread',
    defense: '세계 이동 제한 규약',
  },
  {
    id: 'border_leak',
    title: '닫힌 국경의 누수',
    text: '통제가 걸린 국경을 넘어 새 권역에 들어갔습니다. 육로와 뱃길은 하늘길처럼 쉽게 닫히지 않습니다.',
    reward: 3,
    cat: 'spread',
    defense: '육로·화물 검역',
  },
  {
    id: 'second_wave',
    title: '2차 유행',
    text: '잦아들던 유행이 같은 권역에서 다시 솟았습니다. 조치를 푼 시점이 너무 일렀습니다.',
    reward: 3,
    cat: 'spread',
    defense: '단계적 완화 기준',
  },
  {
    id: 'reservoir_return',
    title: '동물에서 돌아온 병원체',
    text: '사람 사이 전파가 끊긴 권역으로 동물에 숨어 있던 병원체가 다시 넘어왔습니다.',
    reward: 3,
    cat: 'spread',
    defense: '원헬스 감시망',
  },

  // 탐지 실패
  {
    id: 'stealth_100k',
    title: '조용한 십만',
    text: '감염자가 십만 명에 이르도록 경보가 한 번도 울리지 않았습니다.',
    reward: 2,
    cat: 'detect',
    defense: '원인 불명 증후군 감시',
  },
  {
    id: 'stealth_1m',
    title: '조용한 백만',
    text: '감염자가 백만 명을 넘는 동안 경보는 경계 단계에 오르지 않았습니다.',
    reward: 2,
    cat: 'detect',
    defense: '하수 기반 조기 경보',
  },
  {
    id: 'stealth_10m',
    title: '조용한 천만',
    text: '천만 명이 감염되도록 본격적인 대응이 시작되지 않았습니다.',
    reward: 3,
    cat: 'detect',
    defense: '유전체 감시망',
  },
  {
    id: 'report_buried',
    title: '묻힌 첫 보고',
    text: '첫 보고가 윗선에서 멈췄습니다. 세계가 알게 되기까지 한 달이 더 걸립니다.',
    reward: 1,
    cat: 'detect',
    defense: '공익 신고자 보호',
  },

  // 규모
  { id: 'attack_1', title: '세계 인구 1% 감염', text: '감염자가 세계 인구의 1%를 넘었습니다.', reward: 1, cat: 'toll', defense: '초기 봉쇄 훈련' },
  { id: 'attack_10', title: '세계 인구 10% 감염', text: '열 명 가운데 한 명이 감염됐습니다.', reward: 1, cat: 'toll', defense: '대량 검사 역량' },
  { id: 'attack_50', title: '세계 인구 절반 감염', text: '인류의 절반이 감염됐습니다. 막는 단계는 지났습니다.', reward: 2, cat: 'toll', defense: '범용 백신 플랫폼' },
  { id: 'toll_100k', title: '사망 십만', text: '사망자가 십만 명을 넘었습니다.', reward: 1, cat: 'toll', defense: '중환자 병상 예비' },
  { id: 'toll_1m', title: '사망 백만', text: '사망자가 백만 명을 넘었습니다.', reward: 1, cat: 'toll', defense: '치료제 신속 개발' },
  { id: 'toll_10m', title: '사망 천만', text: '사망자가 천만 명을 넘었습니다.', reward: 1, cat: 'toll', defense: '의료 인력 예비' },
  { id: 'toll_100m', title: '사망 일억', text: '사망자가 일억 명을 넘었습니다. 병 자체보다 무너진 기둥이 더 많이 죽이기 시작합니다.', reward: 2, cat: 'toll', defense: '기둥 완충 비축' },
  { id: 'toll_1b', title: '사망 십억', text: '사망자가 십억 명을 넘었습니다.', reward: 3, cat: 'toll', defense: '문명 재건 계획' },

  // 기둥과 연쇄
  {
    id: 'pillar_warn',
    title: '{pillar} 기둥 위태',
    text: '{pillar} 기둥이 처음으로 위태 수준(30 미만)에 들어섰습니다.',
    reward: 1,
    cat: 'cascade',
    defense: '{pillar} 완충 설비',
  },
  {
    id: 'pillar_collapse',
    title: '{pillar} 기둥 붕괴',
    text: '{pillar} 기둥이 처음으로 붕괴 수준(10 미만)까지 내려갔습니다.',
    reward: 2,
    cat: 'cascade',
    defense: '{pillar} 비상 복구대',
  },
  {
    id: 'cascade',
    title: '연쇄: {from} → {to}',
    text: '{to} 기둥이 병의 직접 타격이 아니라 {from} 기둥의 결손 때문에 위태로워졌습니다.',
    reward: 1,
    cat: 'cascade',
    defense: '{from}–{to} 의존 차단',
  },
  {
    id: 'import_famine',
    title: '수입 의존 기근',
    text: '감염이 거의 없는 권역에서 식량이 먼저 무너졌습니다. 원인은 병이 아니라 멈춘 교역입니다.',
    reward: 3,
    cat: 'cascade',
    defense: '전략 식량 비축',
  },
  {
    id: 'trade_halt',
    title: '교역망 정지',
    text: '세계 교역망의 건전성이 40 아래로 떨어졌습니다. 허브 권역의 물류가 서면 모두가 섭니다.',
    reward: 3,
    cat: 'cascade',
    defense: '필수 물류 통로',
  },
  {
    id: 'region_collapse',
    title: '첫 권역 붕괴',
    text: '한 권역의 문명 지수가 20 아래로 내려갔습니다. 그곳에서는 더 이상 조직된 대응이 나오지 않습니다.',
    reward: 4,
    cat: 'cascade',
    defense: '권역 간 지원 협약',
  },
  {
    id: 'health_overrun',
    title: '고소득 권역 의료 과부하',
    text: '병상이 가장 많은 권역에서도 수요가 수용력의 세 배를 넘었습니다.',
    reward: 2,
    cat: 'cascade',
    defense: '병상 탄력 확장',
  },

  // 대응 실패
  {
    id: 'fatigue_break',
    title: '방역 피로 임계',
    text: '비상 단계인데도 순응도가 무너졌습니다. 조치는 선포됐지만 지켜지지 않습니다.',
    reward: 3,
    cat: 'response',
    defense: '생계 지원 연동 방역',
  },
  {
    id: 'lockdown_lifted',
    title: '생계가 방역을 이겼다',
    text: '물류와 식량이 위태로워지자, 비상 단계인데도 봉쇄를 풀 수밖에 없었습니다.',
    reward: 3,
    cat: 'response',
    defense: '생계 보전 기금',
  },
  {
    id: 'drift_setback',
    title: '변이가 백신을 앞질렀다',
    text: '백신이 완성되기 전에 병원체가 달라졌습니다. 개발이 뒤로 밀렸습니다.',
    reward: 3,
    cat: 'response',
    defense: '변이 대응 신속 개량',
  },
  {
    id: 'vaccine_late',
    title: '너무 늦은 백신',
    text: '백신이 나왔을 때는 이미 인류의 절반이 감염된 뒤였습니다.',
    reward: 2,
    cat: 'response',
    defense: '100일 백신 체계',
  },
  {
    id: 'eradication_blocked',
    title: '근절 불가',
    text: '병원체가 동물에 숨어 있어 뿌리 뽑을 수 없습니다. 이 병과는 함께 살아야 합니다.',
    reward: 2,
    cat: 'response',
    defense: '가축·야생동물 방역',
  },

  // 피난처
  {
    id: 'refuge_breach',
    title: '피난처 유입',
    text: '격리된 피난처 안에서 첫 환자가 나왔습니다. 닫힌 공동체는 한 번 뚫리면 피할 곳이 없습니다.',
    reward: 4,
    cat: 'refuge',
    defense: '피난처 검역 규약',
  },
  {
    id: 'refuge_cut',
    title: '끊긴 보급선',
    text: '보급을 대던 권역이 무너지면서 피난처가 고립됐습니다. 자급하지 못하는 피난처는 병 없이도 줄어듭니다.',
    reward: 3,
    cat: 'refuge',
    defense: '피난처 자급 설비',
  },
];
