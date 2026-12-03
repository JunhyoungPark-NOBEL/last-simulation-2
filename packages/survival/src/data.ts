import type { CardDef, ClassDef, ClassId, FacilityDef, Family, Layer, ResearchDef, ScenarioId, Stat } from './types';

/**
 * 살아남기 모드의 정적 자료.
 * 시설과 연구는 현실에서 논의되는 대비책의 개념 수준 이름만 싣는다 (실행 방법은 싣지 않는다).
 */

export const LAYERS: Layer[] = ['prevent', 'detect', 'respond', 'resil'];

export const LAYER_NAME: Record<Layer, string> = {
  prevent: '예방',
  detect: '탐지',
  respond: '대응',
  resil: '회복력',
};

/** 층마다 낮추는 것 */
export const LAYER_ROLE: Record<Layer, string> = {
  prevent: '사건이 일어날 확률',
  detect: '위기로 번질 확률',
  respond: '대응에 실패할 확률',
  resil: '멸종급으로 커질 확률',
};

export const FAMILY_NAME: Record<Family, string> = {
  detect: '탐지',
  contain: '봉쇄',
  relieve: '완화',
  persuade: '설득',
  push: '돌파',
};

export const FAMILY_ROLE: Record<Family, string> = {
  detect: '가려진 전개를 밝힙니다',
  contain: '기세가 오르는 것을 막습니다',
  relieve: '피해를 덜어 냅니다',
  persuade: '협조를 올립니다',
  push: '해결을 앞당깁니다',
};

export const STAT_NAME: Record<Stat, string> = {
  expertise: '전문성',
  field: '현장력',
  persuasion: '설득력',
  composure: '침착',
};

export const CAT_NAME: Record<FacilityDef['cat'], string> = {
  prevent: '예방',
  detect: '탐지',
  respond: '대응',
  resil: '회복력',
  science: '연구',
  memorial: '기념',
};

// ───────── 시설 ─────────

export const FACILITIES: FacilityDef[] = [
  {
    id: 'watch',
    name: '하수·유전체 감시망',
    cat: 'detect',
    cost: 6,
    layer: 'detect',
    base: 3,
    by: 'hub',
    k: 5,
    perk: { calmStart: 2 },
    perkCap: 6,
    desc: '오가는 사람이 많은 권역일수록 일찍 잡아냅니다.',
  },
  {
    id: 'lab',
    name: '생물안전 연구소',
    cat: 'prevent',
    cost: 7,
    layer: 'prevent',
    base: 3,
    by: 'science',
    k: 5,
    science: 1,
    desc: '실험실 사고를 줄입니다. 과학 역량이 높은 권역에서 효과가 큽니다.',
  },
  {
    id: 'screen',
    name: '합성 주문 검사소',
    cat: 'prevent',
    cost: 6,
    layer: 'prevent',
    base: 2,
    by: 'science',
    k: 6,
    desc: '위험한 주문을 걸러 냅니다. 과학 역량이 높은 권역에서 효과가 큽니다.',
  },
  {
    id: 'wild',
    name: '숲·습지 복원지',
    cat: 'prevent',
    cost: 5,
    layer: 'prevent',
    base: 3,
    by: 'tropical',
    k: 4,
    heals: true,
    desc: '사람과 야생동물이 부딪히는 자리를 줄입니다. 권역의 흉터도 빨리 지웁니다.',
  },
  {
    id: 'vax',
    name: '백신 플랫폼',
    cat: 'respond',
    cost: 9,
    layer: 'respond',
    base: 3,
    by: 'science',
    k: 5,
    perk: { push: 0.1 },
    perkCap: 5,
    desc: '위기 때 「돌파」가 한 곳마다 10% 세집니다.',
  },
  {
    id: 'stock',
    name: '보호구 비축 기지',
    cat: 'respond',
    cost: 6,
    layer: 'respond',
    base: 3,
    by: 'pop',
    k: 4,
    perk: { contain: 0.08 },
    perkCap: 5,
    desc: '위기 때 「봉쇄」가 한 곳마다 8% 세집니다. 인구가 많은 권역에서 효과가 큽니다.',
  },
  {
    id: 'comms',
    name: '위기 소통 센터',
    cat: 'respond',
    cost: 5,
    layer: 'respond',
    base: 3,
    perk: { coop: 4, calm: 0.5 },
    perkCap: 4,
    desc: '위기 때 협조가 높게 시작합니다. 막아 낸 일을 알려 신뢰를 지킵니다.',
  },
  {
    id: 'vault',
    name: '종자·지식 저장고',
    cat: 'resil',
    cost: 8,
    layer: 'resil',
    base: 5,
    by: 'cold',
    k: 3,
    desc: '무너져도 다시 시작할 씨앗을 남깁니다. 추운 권역에서 오래 보존됩니다.',
  },
  {
    id: 'haven',
    name: '외딴 피난처',
    cat: 'resil',
    cost: 11,
    layer: 'resil',
    base: 10,
    remoteOnly: true,
    desc: '끝까지 닿지 않는 자리를 남깁니다. 외딴 권역에만 지을 수 있습니다.',
  },
  {
    id: 'campus',
    name: '연구 대학',
    cat: 'science',
    cost: 7,
    science: 2,
    desc: '해마다 과학 +2. 과학 역량이 높은 권역에서는 +3.',
  },
  {
    id: 'memorial',
    name: '일어나지 않은 재앙 기념비',
    cat: 'memorial',
    cost: 4,
    perk: { calm: 1 },
    perkCap: 3,
    desc: '조용한 해에도 대비의 값을 기억하게 합니다. 신뢰가 덜 깎입니다.',
  },
];

// ───────── 방어 연구 ─────────

/**
 * 방어 연구. 멸망 설계에서 찾은 취약점 하나가 연구 하나를 연다.
 * (취약점 정의의 defense 예고와 같은 이름을 쓴다)
 */
export const RESEARCH: ResearchDef[] = [
  // 예방
  { id: 'r_wildlife', name: '야생동물 교역 관리', layer: 'prevent', pts: 9, cost: 5, need: { node: 'O1' }, desc: '동물에서 사람으로 넘어오는 자리를 줄입니다.' },
  { id: 'r_report', name: '실험실 사고 보고 의무', layer: 'prevent', pts: 9, cost: 5, need: { node: 'O2' }, desc: '작은 사고가 숨겨지지 않게 합니다.' },
  { id: 'r_dualuse', name: '이중 용도 연구 감독', layer: 'prevent', pts: 10, cost: 7, trust: 2, need: { node: 'O3' }, desc: '위험한 연구에 한 번 더 눈을 둡니다.' },
  { id: 'r_aieval', name: 'AI 생물 위험 평가', layer: 'prevent', pts: 10, cost: 8, need: { node: 'X3' }, desc: 'AI가 위험한 설계를 돕지 않는지 미리 확인합니다.' },
  { id: 'r_onehealth', name: '원헬스 감시망', layer: 'prevent', pts: 9, cost: 7, need: { disc: 'reservoir_return' }, desc: '사람·가축·야생동물을 함께 봅니다.' },
  { id: 'r_livestock', name: '가축·야생동물 방역', layer: 'prevent', pts: 8, cost: 6, need: { disc: 'eradication_blocked' }, desc: '병원체가 동물에 숨어들 자리를 줄입니다.' },
  // 탐지
  { id: 'r_quarantine', name: '권역 검역 거점', layer: 'detect', pts: 5, cost: 4, need: { disc: 'seed' }, desc: '권역 사이의 길목에 눈을 둡니다.' },
  { id: 'r_cargo', name: '육로·화물 검역', layer: 'detect', pts: 7, cost: 6, need: { disc: 'border_leak' }, desc: '닫힌 국경의 틈을 메웁니다.' },
  { id: 'r_syndrome', name: '원인 불명 증후군 감시', layer: 'detect', pts: 7, cost: 5, need: { disc: 'stealth_100k' }, desc: '이름 없는 병을 일찍 알아챕니다.' },
  { id: 'r_sewage', name: '하수 기반 조기 경보', layer: 'detect', pts: 8, cost: 6, need: { disc: 'stealth_1m' }, perk: { calmStart: 3 }, desc: '증상이 없어도 흔적을 잡습니다. 위기의 기세가 낮게 시작합니다.' },
  { id: 'r_genome', name: '유전체 감시망', layer: 'detect', pts: 10, cost: 8, need: { disc: 'stealth_10m' }, perk: { calmStart: 3 }, desc: '달라진 모습을 바로 읽습니다. 위기의 기세가 낮게 시작합니다.' },
  { id: 'r_testing', name: '대량 검사 역량', layer: 'detect', pts: 6, cost: 5, trust: 1, need: { disc: 'attack_10' }, desc: '누가 걸렸는지 빨리 가려냅니다.' },
  { id: 'r_whistle', name: '공익 신고자 보호', layer: 'detect', pts: 6, cost: 5, need: { disc: 'report_buried' }, desc: '위험을 먼저 알린 사람을 불이익에서 지킵니다.' },
  // 대응
  { id: 'r_drill', name: '초기 봉쇄 훈련', layer: 'respond', pts: 5, cost: 4, need: { disc: 'attack_1' }, perk: { contain: 0.08 }, desc: '위기 때 「봉쇄」가 8% 세집니다.' },
  { id: 'r_travel', name: '세계 이동 제한 규약', layer: 'respond', pts: 8, cost: 8, trust: 4, need: { disc: 'all_regions' }, perk: { contain: 0.12 }, desc: '위기 때 「봉쇄」가 12% 세집니다. 불편한 조치라 신뢰가 듭니다.' },
  { id: 'r_easing', name: '단계적 완화 기준', layer: 'respond', pts: 7, cost: 6, need: { disc: 'second_wave' }, desc: '조치를 너무 일찍 풀지 않게 합니다.' },
  { id: 'r_universal', name: '범용 백신 플랫폼', layer: 'respond', pts: 10, cost: 9, need: { disc: 'attack_50' }, perk: { push: 0.15 }, desc: '위기 때 「돌파」가 15% 세집니다.' },
  { id: 'r_icu', name: '중환자 병상 예비', layer: 'respond', pts: 5, cost: 4, need: { disc: 'toll_100k' }, desc: '병원이 넘치는 시점을 늦춥니다.' },
  { id: 'r_therapy', name: '치료제 신속 개발', layer: 'respond', pts: 7, cost: 6, need: { disc: 'toll_1m' }, desc: '백신보다 먼저 쓸 수단을 마련합니다.' },
  { id: 'r_staff', name: '의료 인력 예비', layer: 'respond', pts: 7, cost: 6, need: { disc: 'toll_10m' }, desc: '의료진이 지쳐 쓰러지지 않게 합니다.' },
  { id: 'r_surge', name: '병상 탄력 확장', layer: 'respond', pts: 7, cost: 6, need: { disc: 'health_overrun' }, desc: '필요할 때 병상을 빠르게 늘립니다.' },
  { id: 'r_livelihood', name: '생계 지원 연동 방역', layer: 'respond', pts: 8, cost: 7, need: { disc: 'fatigue_break' }, perk: { coop: 8 }, desc: '위기 때 협조가 높게 시작합니다.' },
  { id: 'r_fund', name: '생계 보전 기금', layer: 'respond', pts: 7, cost: 6, need: { disc: 'lockdown_lifted' }, perk: { coop: 6 }, desc: '생계 때문에 방역이 무너지지 않게 합니다.' },
  { id: 'r_variant', name: '변이 대응 신속 개량', layer: 'respond', pts: 8, cost: 7, need: { disc: 'drift_setback' }, perk: { antiDrift: true }, desc: '해결을 되돌리는 전개의 효과가 절반이 됩니다.' },
  { id: 'r_100days', name: '100일 백신 체계', layer: 'respond', pts: 9, cost: 8, need: { disc: 'vaccine_late' }, perk: { push: 0.15 }, desc: '위기 때 「돌파」가 15% 세집니다.' },
  { id: 'r_multi', name: '동시다발 대응 훈련', layer: 'respond', pts: 6, cost: 5, need: { node: 'O5' }, desc: '여러 곳에서 한꺼번에 터져도 흔들리지 않게 합니다.' },
  // 회복력
  { id: 'r_buffer', name: '기둥 완충 비축', layer: 'resil', pts: 9, cost: 7, need: { disc: 'toll_100m' }, desc: '기둥 하나가 흔들려도 버틸 시간을 법니다.' },
  { id: 'r_rebuild', name: '문명 재건 계획', layer: 'resil', pts: 12, cost: 10, need: { disc: 'toll_1b' }, desc: '최악에서도 다시 일어설 순서를 정해 둡니다.' },
  { id: 'r_pillar', name: '기둥 완충 설비', layer: 'resil', pts: 6, cost: 5, need: { disc: 'pillar_warn' }, desc: '위태로운 기둥에 여유를 둡니다.' },
  { id: 'r_repair', name: '기둥 비상 복구대', layer: 'resil', pts: 8, cost: 7, need: { disc: 'pillar_collapse' }, desc: '무너진 기둥을 빨리 다시 세웁니다.' },
  { id: 'r_decouple', name: '의존 고리 차단', layer: 'resil', pts: 7, cost: 6, need: { disc: 'cascade' }, desc: '한 기둥의 붕괴가 옆으로 번지지 않게 합니다.' },
  { id: 'r_food', name: '전략 식량 비축', layer: 'resil', pts: 9, cost: 7, need: { disc: 'import_famine' }, desc: '수입이 끊겨도 굶지 않게 합니다.' },
  { id: 'r_corridor', name: '필수 물류 통로', layer: 'resil', pts: 8, cost: 7, need: { disc: 'trade_halt' }, desc: '세계가 멈춰도 꼭 필요한 길은 열어 둡니다.' },
  { id: 'r_aid', name: '권역 간 지원 협약', layer: 'resil', pts: 10, cost: 8, need: { disc: 'region_collapse' }, desc: '쓰러진 권역을 이웃이 받쳐 줍니다.' },
  { id: 'r_refugeq', name: '피난처 검역 규약', layer: 'resil', pts: 10, cost: 8, need: { disc: 'refuge_breach' }, desc: '마지막 자리까지 뚫리지 않게 합니다.' },
  { id: 'r_refuges', name: '피난처 자급 설비', layer: 'resil', pts: 9, cost: 7, need: { disc: 'refuge_cut' }, desc: '보급이 끊겨도 피난처가 버팁니다.' },
];

// ───────── 수호자 ─────────

export const CLASSES: ClassDef[] = [
  {
    id: 'epi',
    name: '역학자',
    person: '서윤',
    field: '생물 위험',
    base: { expertise: 8, field: 5, persuasion: 4, composure: 5 },
    growth: { expertise: 0.7, field: 0.3, persuasion: 0.2, composure: 0.3 },
    passive: { kind: 'layer', layer: 'detect' },
    passiveText: '평소에는 탐지를 올립니다.',
    skills: [
      { id: 'read', name: '신호 판독', family: 'detect', ap: 1, stat: 'expertise', power: 4, text: '가려진 전개를 밝히고 그 기세를 꺾습니다.' },
      { id: 'trace', name: '접촉 추적망', family: 'contain', ap: 1, stat: 'expertise', power: 7, text: '옮기는 고리를 끊어 기세를 막습니다.' },
      { id: 'vaccine', name: '백신 가속', family: 'push', ap: 2, stat: 'expertise', power: 15, text: '해결 프로젝트를 크게 앞당깁니다.' },
    ],
  },
  {
    id: 'comm',
    name: '위기 소통가',
    person: '민재',
    field: '정보·신뢰',
    base: { expertise: 4, field: 4, persuasion: 9, composure: 6 },
    growth: { expertise: 0.2, field: 0.3, persuasion: 0.7, composure: 0.4 },
    passive: { kind: 'calm' },
    passiveText: '조용한 해에 신뢰가 덜 깎입니다.',
    skills: [
      { id: 'brief', name: '대국민 브리핑', family: 'persuade', ap: 1, stat: 'persuasion', power: 9, text: '협조를 올립니다. 협조가 높을수록 봉쇄가 잘 통합니다.' },
      { id: 'debunk', name: '허위정보 대응', family: 'persuade', ap: 2, stat: 'persuasion', power: 15, shield: true, text: '협조를 크게 올리고, 가려진 전개라도 협조를 깎지 못하게 합니다.' },
      { id: 'mend', name: '신뢰 회복', family: 'relieve', ap: 1, stat: 'persuasion', power: 4, text: '불안을 가라앉혀 피해를 덜어 냅니다.' },
    ],
  },
  {
    id: 'rescue',
    name: '현장 구조대장',
    person: '강산',
    field: '대응 전반',
    base: { expertise: 4, field: 9, persuasion: 5, composure: 6 },
    growth: { expertise: 0.2, field: 0.7, persuasion: 0.3, composure: 0.4 },
    passive: { kind: 'layer', layer: 'respond' },
    passiveText: '평소에는 대응을 올립니다.',
    skills: [
      { id: 'evac', name: '대피', family: 'relieve', ap: 1, stat: 'field', power: 5, text: '사람을 먼저 옮겨 피해를 덜어 냅니다.' },
      { id: 'medic', name: '야전 의료', family: 'relieve', ap: 2, stat: 'field', power: 11, text: '피해를 크게 덜어 냅니다.' },
      { id: 'order', name: '질서 유지', family: 'contain', ap: 1, stat: 'field', power: 7, text: '현장을 붙잡아 기세를 막습니다.' },
    ],
  },
  {
    id: 'neg',
    name: '군축 협상가',
    person: '도현',
    field: '핵 위험',
    base: { expertise: 5, field: 4, persuasion: 8, composure: 7 },
    growth: { expertise: 0.3, field: 0.2, persuasion: 0.6, composure: 0.5 },
    passive: { kind: 'budget' },
    passiveText: '해마다 예산을 더 받아 옵니다.',
    skills: [
      { id: 'hotline', name: '직통 회선', family: 'persuade', ap: 1, stat: 'persuasion', power: 8, text: '권역 사이의 말을 이어 협조를 올립니다.' },
      { id: 'ease', name: '긴장 완화', family: 'contain', ap: 1, stat: 'persuasion', power: 7, text: '서로 떠넘기지 않게 해 기세를 막습니다.' },
      { id: 'accord', name: '검증 합의', family: 'contain', ap: 2, stat: 'persuasion', power: 15, text: '권역이 함께 문을 닫습니다. 기세를 크게 막습니다.' },
    ],
  },
  {
    id: 'earth',
    name: '지구시스템 과학자',
    person: '하린',
    field: '기후·생태',
    base: { expertise: 8, field: 5, persuasion: 4, composure: 5 },
    growth: { expertise: 0.6, field: 0.4, persuasion: 0.2, composure: 0.3 },
    passive: { kind: 'layer', layer: 'prevent' },
    passiveText: '평소에는 예방을 올립니다.',
    skills: [
      { id: 'forecast', name: '임계 예측', family: 'detect', ap: 1, stat: 'expertise', power: 3, reveal: 2, text: '이번과 다음 전개를 함께 밝힙니다.' },
      { id: 'adapt', name: '적응 계획', family: 'relieve', ap: 1, stat: 'expertise', power: 5, text: '버틸 방법을 마련해 피해를 덜어 냅니다.' },
      { id: 'restore', name: '복원 설계', family: 'push', ap: 2, stat: 'expertise', power: 12, heal: 3, text: '해결을 앞당기고 피해도 조금 덜어 냅니다.' },
    ],
  },
  {
    id: 'orbit',
    name: '행성방위관',
    person: '준형',
    field: '우주·지질',
    base: { expertise: 6, field: 6, persuasion: 4, composure: 8 },
    growth: { expertise: 0.4, field: 0.4, persuasion: 0.2, composure: 0.6 },
    passive: { kind: 'layer', layer: 'resil' },
    passiveText: '평소에는 회복력을 올립니다.',
    skills: [
      { id: 'track', name: '궤도 결정', family: 'detect', ap: 1, stat: 'composure', power: 3, reveal: 2, text: '위에서 흐름을 읽어 이번과 다음 전개를 밝힙니다.' },
      { id: 'mission', name: '임무 설계', family: 'push', ap: 2, stat: 'composure', power: 14, text: '해결 프로젝트를 앞당깁니다.' },
      { id: 'launch', name: '대체 발사', family: 'relieve', ap: 1, stat: 'composure', power: 4, text: '끊긴 보급을 다른 길로 보내 피해를 덜어 냅니다.' },
    ],
  },
  {
    id: 'align',
    name: '정렬 연구자',
    person: '해리',
    field: '인공지능',
    base: { expertise: 9, field: 3, persuasion: 5, composure: 6 },
    growth: { expertise: 0.7, field: 0.2, persuasion: 0.3, composure: 0.4 },
    passive: { kind: 'science' },
    passiveText: '해마다 과학을 더 냅니다.',
    skills: [
      { id: 'probe', name: '내부 탐침', family: 'detect', ap: 1, stat: 'expertise', power: 5, text: '가려진 전개를 밝히고 그 기세를 꺾습니다.' },
      { id: 'isolate', name: '격리 절차', family: 'contain', ap: 1, stat: 'expertise', power: 7, text: '번질 길을 닫아 기세를 막습니다.' },
      { id: 'cassandra', name: '카산드라 면담', family: 'push', ap: 2, stat: 'expertise', power: 17, coopCost: 4, text: 'AI의 도움으로 해결을 크게 앞당깁니다. AI에 기댄다는 불안으로 협조가 조금 깎입니다.' },
    ],
  },
  {
    id: 'sys',
    name: '시스템 공학자',
    person: '태오',
    field: '에너지·물류',
    base: { expertise: 6, field: 8, persuasion: 3, composure: 6 },
    growth: { expertise: 0.4, field: 0.6, persuasion: 0.2, composure: 0.4 },
    passive: { kind: 'budget' },
    passiveText: '해마다 예산을 더 아껴 줍니다.',
    skills: [
      { id: 'reroute', name: '우회 공급', family: 'relieve', ap: 1, stat: 'field', power: 5, text: '막힌 길을 돌려 피해를 덜어 냅니다.' },
      { id: 'release', name: '비축 방출', family: 'contain', ap: 1, stat: 'field', power: 7, text: '쌓아 둔 보호구를 풀어 기세를 막습니다.' },
      { id: 'grid', name: '전력망 복구', family: 'push', ap: 2, stat: 'field', power: 12, heal: 3, text: '병원과 공장을 다시 돌려 해결을 앞당기고 피해도 덜어 냅니다.' },
    ],
  },
];

export const CLASS: Record<ClassId, ClassDef> = Object.fromEntries(CLASSES.map((c) => [c.id, c])) as Record<ClassId, ClassDef>;

/** 처음부터 함께하는 세 사람 */
export const STARTERS: ClassId[] = ['epi', 'comm', 'rescue'];

// ───────── 전개 카드 ─────────

export const CARDS: CardDef[] = [
  // 국면 1 — 발원
  { node: 'C1', phase: 1, push: 6, special: { kind: 'fog' }, counter: 'detect', text: '다음 전개가 가려집니다.' },
  { node: 'C2', phase: 1, push: 7, special: { kind: 'jam' }, text: '이번 라운드에는 탐지가 통하지 않습니다.' },
  { node: 'S1', phase: 1, push: 9, text: '기세만 올립니다.' },
  { node: 'S4', phase: 1, push: 8, special: { kind: 'pierce' }, counter: 'detect', text: '봉쇄가 절반만 통합니다.' },
  { node: 'O5', phase: 1, push: 13, text: '기세를 크게 올립니다.', only: 'engineered' },
  // 국면 2 — 확대
  { node: 'S2', phase: 2, push: 13, text: '기세를 크게 올립니다.' },
  { node: 'S3', phase: 2, push: 9, special: { kind: 'pierce' }, counter: 'detect', text: '봉쇄가 절반만 통합니다.' },
  { node: 'S5', phase: 2, push: 9, special: { kind: 'surge', v: 4 }, counter: 'contain', text: '다음 전개의 기세가 4 더 오릅니다.' },
  { node: 'S6a', phase: 2, push: 11, text: '기세만 올립니다.' },
  { node: 'S6b', phase: 2, push: 11, text: '기세만 올립니다.' },
  { node: 'C3', phase: 2, push: 6, special: { kind: 'coop', v: 12 }, counter: 'persuade', text: '협조가 12 깎입니다.' },
  { node: 'C4', phase: 2, push: 7, special: { kind: 'coop', v: 16 }, counter: 'persuade', text: '협조가 16 깎입니다.' },
  { node: 'E1', phase: 2, push: 8, special: { kind: 'damage', v: 5 }, counter: 'relieve', text: '피해가 5 늘어납니다.' },
  // 국면 3 — 경주
  { node: 'S7', phase: 3, push: 9, special: { kind: 'project', v: 14 }, counter: 'detect', text: '해결이 14 뒤로 밀립니다.' },
  { node: 'S8', phase: 3, push: 10, special: { kind: 'project', v: 8 }, counter: 'push', text: '해결이 8 뒤로 밀립니다.' },
  { node: 'E2', phase: 3, push: 9, special: { kind: 'damage', v: 10 }, counter: 'relieve', text: '피해가 10 늘어납니다.' },
  { node: 'E3', phase: 3, push: 6, special: { kind: 'damage', v: 5, coop: 6 }, counter: 'relieve', text: '피해가 5 늘고 협조가 6 깎입니다.' },
  { node: 'E4', phase: 3, push: 8, special: { kind: 'tire' }, counter: 'relieve', text: '다음 라운드의 행동력이 1 줄어듭니다.' },
  { node: 'E5', phase: 3, push: 9, special: { kind: 'damage', v: 7 }, counter: 'contain', text: '피해가 7 늘어납니다.' },
  { node: 'E6', phase: 3, push: 8, special: { kind: 'damage', v: 6 }, counter: 'contain', text: '피해가 6 늘어납니다.' },
  { node: 'X1', phase: 3, push: 9, special: { kind: 'coop', v: 12 }, counter: 'persuade', text: '협조가 12 깎입니다.' },
  { node: 'X2', phase: 3, push: 8, special: { kind: 'damage', v: 8 }, counter: 'relieve', text: '피해가 8 늘어납니다.' },
  { node: 'O4', phase: 3, push: 8, special: { kind: 'project', v: 10 }, counter: 'contain', text: '해결이 10 뒤로 밀립니다.' },
];

export const CARD: Record<string, CardDef> = Object.fromEntries(CARDS.map((c) => [c.node, c]));

export const PHASE_NAME: Record<1 | 2 | 3, string> = { 1: '발원', 2: '확대', 3: '경주' };

export interface ScenarioDef {
  id: ScenarioId;
  name: string;
  /** 대응하는 발원 특성 */
  origin: string;
  project: string;
  lead: string;
}

export const SCENARIOS: Record<ScenarioId, ScenarioDef> = {
  natural: {
    id: 'natural',
    name: '신종 감염병',
    origin: 'O1',
    project: '백신 개발과 접종',
    lead: '동물에게서 넘어온 병이 사람 사이에서 번지기 시작했습니다.',
  },
  leak: {
    id: 'leak',
    name: '연구 시설 유출',
    origin: 'O2',
    project: '원인 규명과 백신',
    lead: '연구 시설 밖에서 같은 병이 확인됐습니다.',
  },
  engineered: {
    id: 'engineered',
    name: '설계된 병원체',
    origin: 'O3',
    project: '긴급 대항 수단 개발',
    lead: '자연에서 나올 수 없는 병원체가 여러 곳에서 나타났습니다.',
  },
};

export const OUTCOME_NAME = { perfect: '완벽', held: '억제', hurt: '피해', disaster: '참사' } as const;

export const OUTCOME_TEXT = {
  perfect: '거의 피해 없이 막아 냈습니다.',
  held: '해결 프로젝트를 끝냈습니다. 위기는 잦아들었습니다.',
  hurt: '막아 냈지만 상처가 깊습니다. 권역에 흉터가 남았습니다.',
  disaster: '기세를 꺾지 못했습니다. 위기가 재앙으로 커졌습니다.',
} as const;

export const GRADE_TEXT = {
  C: '대재앙 — 수많은 사람을 잃었지만 문명은 이어집니다.',
  B: '문명 붕괴 — 세계가 무너졌습니다. 남은 것으로 다시 세워야 합니다.',
  A: '근멸종 — 인류는 한 줌만 남았습니다.',
  S: '멸종 — 아무도 남지 않았습니다.',
} as const;

export const ENDING = {
  safe: { title: '실존적 안전', text: '세기 멸망 확률을 천에 하나 아래로 낮췄습니다. 인류는 처음으로, 다음 세기를 기약할 수 있게 됐습니다.' },
  fragile: { title: '위태로운 평화', text: '살아남았고 위험도 크게 줄였습니다. 하지만 아직 안전하다고 말할 수는 없습니다.' },
  survived: { title: '버텨 냈습니다', text: '여기까지 왔습니다. 그러나 주사위는 여전히 인류에게 불리합니다.' },
  extinct: { title: '막지 못했습니다', text: '세 겹의 방어가 모두 뚫렸습니다. 이 지구의 이야기는 여기서 끝납니다.' },
} as const;

export const TRUST_TEXT: Record<string, string> = {
  quiet: '조용한 해 — “대비에 돈을 너무 쓴다”는 여론',
  calm: '기념비와 소통이 대비의 값을 지켰습니다',
  blocked: '막아 낸 일을 알렸습니다',
  perfect: '위기를 완벽하게 막았습니다',
  held: '위기를 막아 냈습니다',
  hurt: '피해가 컸습니다',
  disaster: '재앙을 막지 못했습니다',
  research: '불편한 조치를 도입했습니다',
};
