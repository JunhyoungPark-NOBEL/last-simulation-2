import { FACILITY_MODELS } from '@lr/defense';
import type {
  BoxDef,
  BoxId,
  CharId,
  CurrencyDef,
  CurrencyId,
  GearDef,
  GradeDef,
  GradeIndex,
  IconKey,
  LeaderDef,
  LeaderId,
  ScientistDef,
  ScientistId,
  SlotDef,
  SlotId,
} from './types';
import type { PrepId } from '@lr/sim-core';

/**
 * 성장 체계의 정적 자료와 조율 값. 설계: 기획서/11_성장_보급_강화.md
 * 장비는 개념 수준의 이름만 싣는다 (실제 장비의 사양·사용법은 싣지 않는다).
 * 지도자는 가상의 직함이다. 실존 인물·기관·제품은 쓰지 않는다.
 */

// ───────── 등급 ─────────

export const GRADES: GradeDef[] = [
  { index: 0, id: 'common', name: '일반', color: { dark: '#A9B1BB', light: '#5F6773' } },
  { index: 1, id: 'uncommon', name: '고급', color: { dark: '#5ECB86', light: '#23784A' } },
  { index: 2, id: 'rare', name: '희귀', color: { dark: '#5BA9F4', light: '#1F63BE' } },
  { index: 3, id: 'epic', name: '영웅', color: { dark: '#B98AF4', light: '#6F35C9' } },
  { index: 4, id: 'legend', name: '전설', color: { dark: '#F3BD4E', light: '#95590A' } },
  { index: 5, id: 'myth', name: '신화', color: { dark: '#F36F63', light: '#B9302A' } },
];
export const GRADE_NAME = GRADES.map((g) => g.name);
export const MAX_GRADE: GradeIndex = 5;

// ───────── 장비 칸 ─────────

export const SLOTS: SlotDef[] = [
  { id: 'detect', name: '감시소', main: '감시소 효과', minus: false, k: 1, icon: 'sensor', role: '감시소 범위 안의 위협이 피해를 더 받습니다.' },
  { id: 'block', name: '검문소', main: '검문소 효과', minus: false, k: 1, icon: 'shield', role: '검문소가 위협을 더 오래 붙잡습니다.' },
  { id: 'respond', name: '대응팀', main: '대응팀 효과', minus: false, k: 1, icon: 'medkit', role: '대응팀의 공격이 세집니다.' },
  { id: 'recover', name: '회복', main: '복구 센터 효과', minus: false, k: 1, icon: 'shelter', role: '복구 센터가 예산과 신뢰를 더 보탭니다.' },
  { id: 'comm', name: '통신', main: '신뢰 손실', minus: true, k: 0.4, icon: 'radio', role: '위협을 놓쳤을 때 잃는 신뢰가 줄어듭니다.' },
  { id: 'command', name: '지휘', main: '예산 수입', minus: false, k: 0.4, icon: 'command', role: '판 중에 들어오는 예산이 늘어납니다.' },
];
export const SLOT: Record<SlotId, SlotDef> = Object.fromEntries(SLOTS.map((s) => [s.id, s])) as Record<SlotId, SlotDef>;
export const SLOT_IDS: SlotId[] = SLOTS.map((s) => s.id);

/** 위력 칸이 받쳐 주는 시설 갈래 */
export const SLOT_FAM: Partial<Record<SlotId, 'detect' | 'block' | 'respond' | 'recover'>> = {
  detect: 'detect',
  block: 'block',
  respond: 'respond',
  recover: 'recover',
};

/** 물건 그림 16개 (화면이 SVG 로 그린다) */
export const ICONS: IconKey[] = [
  'sensor',
  'scope',
  'satellite',
  'lab',
  'shield',
  'gate',
  'network',
  'filter',
  'medkit',
  'vial',
  'shelter',
  'generator',
  'radio',
  'command',
  'person',
  'seal',
];

// ───────── 장비 24종 (칸마다 넷) ─────────

export const GEAR: GearDef[] = [
  // 탐지
  {
    id: 'diagKit',
    slot: 'detect',
    name: FACILITY_MODELS.diagKit.name,
    icon: 'scope',
    blurb: FACILITY_MODELS.diagKit.detail,
    effects: [
      { unlock: 3, mod: { k: 'range', fam: 'detect', v: 0.08 } },
      { unlock: 4, mod: { k: 'vs', trait: 'camo', v: 0.12 } },
      { unlock: 5, mod: { k: 'power', fam: 'all', v: 0.04 } },
    ],
  },
  {
    id: 'sewageKit',
    slot: 'detect',
    name: FACILITY_MODELS.sewageKit.name,
    icon: 'lab',
    blurb: FACILITY_MODELS.sewageKit.detail,
    effects: [
      { unlock: 3, mod: { k: 'vs', trait: 'camo', v: 0.1 } },
      { unlock: 4, mod: { k: 'leak', v: 0.04 } },
      { unlock: 5, mod: { k: 'range', fam: 'detect', v: 0.12 } },
    ],
  },
  {
    id: 'thermalCam',
    slot: 'detect',
    name: FACILITY_MODELS.thermalCam.name,
    icon: 'sensor',
    blurb: FACILITY_MODELS.thermalCam.detail,
    effects: [
      { unlock: 3, mod: { k: 'vs', trait: 'regen', v: 0.1 } },
      { unlock: 4, mod: { k: 'power', fam: 'respond', v: 0.05 } },
      { unlock: 5, mod: { k: 'rate', v: 0.04 } },
    ],
  },
  {
    id: 'drone',
    slot: 'detect',
    name: FACILITY_MODELS.drone.name,
    icon: 'satellite',
    blurb: FACILITY_MODELS.drone.detail,
    effects: [
      { unlock: 3, mod: { k: 'range', fam: 'detect', v: 0.1 } },
      { unlock: 4, mod: { k: 'vs', trait: 'big', v: 0.12 } },
      { unlock: 5, mod: { k: 'range', fam: 'all', v: 0.05 } },
    ],
  },
  // 차단
  {
    id: 'suit',
    slot: 'block',
    name: FACILITY_MODELS.suit.name,
    icon: 'shield',
    blurb: FACILITY_MODELS.suit.detail,
    effects: [
      { unlock: 3, mod: { k: 'leak', v: 0.03 } },
      { unlock: 4, mod: { k: 'power', fam: 'recover', v: 0.05 } },
      { unlock: 5, mod: { k: 'leak', v: 0.06 } },
    ],
  },
  {
    id: 'gate',
    slot: 'block',
    name: FACILITY_MODELS.gate.name,
    icon: 'gate',
    blurb: FACILITY_MODELS.gate.detail,
    effects: [
      { unlock: 3, mod: { k: 'range', fam: 'block', v: 0.08 } },
      { unlock: 4, mod: { k: 'vs', trait: 'gate', v: 0.12 } },
      { unlock: 5, mod: { k: 'power', fam: 'block', v: 0.08 } },
    ],
  },
  {
    id: 'netSwitch',
    slot: 'block',
    name: FACILITY_MODELS.netSwitch.name,
    icon: 'network',
    blurb: FACILITY_MODELS.netSwitch.detail,
    effects: [
      { unlock: 3, mod: { k: 'vs', trait: 'jam', v: 0.12 } },
      { unlock: 4, mod: { k: 'dependency', v: 0.08 } },
      { unlock: 5, mod: { k: 'vs', trait: 'drain', v: 0.15 } },
    ],
  },
  {
    id: 'airFilter',
    slot: 'block',
    name: FACILITY_MODELS.airFilter.name,
    icon: 'filter',
    blurb: FACILITY_MODELS.airFilter.detail,
    effects: [
      { unlock: 3, mod: { k: 'vs', trait: 'split', v: 0.1 } },
      { unlock: 4, mod: { k: 'range', fam: 'block', v: 0.1 } },
      { unlock: 5, mod: { k: 'power', fam: 'all', v: 0.04 } },
    ],
  },
  // 대응
  {
    id: 'firstAid',
    slot: 'respond',
    name: FACILITY_MODELS.firstAid.name,
    icon: 'medkit',
    blurb: FACILITY_MODELS.firstAid.detail,
    effects: [
      { unlock: 3, mod: { k: 'range', fam: 'respond', v: 0.08 } },
      { unlock: 4, mod: { k: 'leak', v: 0.04 } },
      { unlock: 5, mod: { k: 'gPower', v: 0.08 } },
    ],
  },
  {
    id: 'vaccine',
    slot: 'respond',
    name: FACILITY_MODELS.vaccine.name,
    icon: 'vial',
    blurb: FACILITY_MODELS.vaccine.detail,
    effects: [
      { unlock: 3, mod: { k: 'vs', trait: 'regen', v: 0.12 } },
      { unlock: 4, mod: { k: 'budget0', v: 25 } },
      { unlock: 5, mod: { k: 'power', fam: 'respond', v: 0.08 } },
    ],
  },
  {
    id: 'sequencer',
    slot: 'respond',
    name: FACILITY_MODELS.sequencer.name,
    icon: 'sensor',
    blurb: FACILITY_MODELS.sequencer.detail,
    effects: [
      { unlock: 3, mod: { k: 'vs', trait: 'split', v: 0.12 } },
      { unlock: 4, mod: { k: 'power', fam: 'detect', v: 0.05 } },
      { unlock: 5, mod: { k: 'rate', v: 0.05 } },
    ],
  },
  {
    id: 'ambulance',
    slot: 'respond',
    name: FACILITY_MODELS.ambulance.name,
    icon: 'medkit',
    blurb: FACILITY_MODELS.ambulance.detail,
    effects: [
      { unlock: 3, mod: { k: 'vs', trait: 'big', v: 0.1 } },
      { unlock: 4, mod: { k: 'power', fam: 'recover', v: 0.1 } },
      { unlock: 5, mod: { k: 'gRecover', v: 0.1 } },
    ],
  },
  // 회복
  {
    id: 'generator',
    slot: 'recover',
    name: '비상 발전기',
    icon: 'generator',
    blurb: '비상 전력으로 보급선을 유지해 전투 중 들어오는 예산을 늘립니다.',
    effects: [
      { unlock: 3, starting: .01, mod: { k: 'income', v: 0.03 } },
      { unlock: 4, mod: { k: 'vs', trait: 'jam', v: 0.12 } },
      { unlock: 5, mod: { k: 'rate', v: 0.05 } },
    ],
  },
  {
    id: 'rations',
    slot: 'recover',
    name: '비상식량',
    icon: 'shelter',
    blurb: '식량을 미리 비축해 첫 웨이브 전에 쓸 수 있는 예산을 늘립니다.',
    effects: [
      { unlock: 3, starting: 10, mod: { k: 'budget0', v: 20 } },
      { unlock: 4, mod: { k: 'leak', v: 0.04 } },
      { unlock: 5, mod: { k: 'income', v: 0.05 } },
    ],
  },
  {
    id: 'purifier',
    slot: 'recover',
    name: '휴대용 정수기',
    icon: 'filter',
    blurb: '대피소에 깨끗한 물을 공급해 신뢰를 회복할 때 더 많이 되찾습니다.',
    effects: [
      { unlock: 3, mod: { k: 'power', fam: 'recover', v: 0.08 } },
      { unlock: 4, starting: .02, mod: { k: 'trust', v: 0.06 } },
      { unlock: 5, mod: { k: 'leak', v: 0.06 } },
    ],
  },
  {
    id: 'tent',
    slot: 'recover',
    name: '구호 텐트',
    icon: 'shelter',
    blurb: '대피소를 미리 열어 더 높은 신뢰로 시작하고, 회복할 수 있는 한도도 높입니다.',
    effects: [
      { unlock: 3, starting: 2, mod: { k: 'trust0', v: 5 } },
      { unlock: 4, mod: { k: 'power', fam: 'recover', v: 0.06 } },
      { unlock: 5, mod: { k: 'power', fam: 'all', v: 0.04 } },
    ],
  },
  // 통신
  {
    id: 'walkie',
    slot: 'comm',
    name: '무전기',
    icon: 'radio',
    blurb: '현장에 바로 연락해 수호자가 다음 기술을 더 빨리 쓸 수 있습니다.',
    effects: [
      { unlock: 3, mod: { k: 'trust0', v: 5 } },
      { unlock: 4, starting: .02, mod: { k: 'gCooldown', v: 0.05 } },
      { unlock: 5, mod: { k: 'gCooldown', v: 0.08 } },
    ],
  },
  {
    id: 'satPhone',
    slot: 'comm',
    name: '위성 전화',
    icon: 'satellite',
    blurb: '멀리 있는 시설에도 좌표를 전해 탐지·차단·공격이 닿는 거리를 늘립니다.',
    effects: [
      { unlock: 3, starting: .01, mod: { k: 'range', fam: 'all', v: 0.03 } },
      { unlock: 4, mod: { k: 'trust', v: 0.08 } },
      { unlock: 5, mod: { k: 'budget0', v: 40 } },
    ],
  },
  {
    id: 'megaphone',
    slot: 'comm',
    name: '확성기',
    icon: 'radio',
    blurb: '새 규범을 시민에게 알려, 규범을 고를 때 따르는 불이익을 줄입니다.',
    effects: [
      { unlock: 3, starting: .02, mod: { k: 'normCost', v: 0.05 } },
      { unlock: 4, mod: { k: 'trust0', v: 8 } },
      { unlock: 5, mod: { k: 'trust', v: 0.12 } },
    ],
  },
  {
    id: 'hotline',
    slot: 'comm',
    name: '직통 전화',
    icon: 'network',
    blurb: '검문소를 우회하는 적의 위치를 바로 알려, 그 적에게 더 큰 피해를 줍니다.',
    effects: [
      { unlock: 3, starting: .04, mod: { k: 'vs', trait: 'gate', v: 0.1 } },
      { unlock: 4, mod: { k: 'normCost', v: 0.06 } },
      { unlock: 5, mod: { k: 'leaderPower', v: 0.1 } },
    ],
  },
  // 지휘
  {
    id: 'board',
    slot: 'command',
    name: '상황판',
    icon: 'command',
    blurb: '미리 배치 계획을 세워, 첫 시설을 지을 때 쓸 예산을 더 확보합니다.',
    effects: [
      { unlock: 3, starting: 10, mod: { k: 'budget0', v: 20 } },
      { unlock: 4, mod: { k: 'cost', v: 0.03 } },
      { unlock: 5, mod: { k: 'cardSlots', v: 1 } },
    ],
  },
  {
    id: 'commandCar',
    slot: 'command',
    name: '지휘 차량',
    icon: 'command',
    blurb: '현장 가까이에서 지휘해 수호자의 기술과 주변 지원 효과가 강해집니다.',
    effects: [
      { unlock: 3, starting: .02, mod: { k: 'gPower', v: 0.05 } },
      { unlock: 4, mod: { k: 'gRecover', v: 0.08 } },
      { unlock: 5, mod: { k: 'gPower', v: 0.08 } },
    ],
  },
  {
    id: 'tablet',
    slot: 'command',
    name: '현장 태블릿',
    icon: 'network',
    blurb: '필요한 물자만 요청해 시설을 짓고 강화하는 데 드는 예산을 아낍니다.',
    effects: [
      { unlock: 3, starting: .01, mod: { k: 'cost', v: 0.03 } },
      { unlock: 4, mod: { k: 'rate', v: 0.03 } },
      { unlock: 5, mod: { k: 'cost', v: 0.05 } },
    ],
  },
  {
    id: 'manual',
    slot: 'command',
    name: '위기 대응 매뉴얼',
    icon: 'command',
    blurb: '대피 순서를 미리 정해, 적이 도시에 도착해도 잃는 신뢰를 줄입니다.',
    effects: [
      { unlock: 3, mod: { k: 'normCost', v: 0.05 } },
      { unlock: 4, mod: { k: 'budget0', v: 30 } },
      { unlock: 5, starting: .02, mod: { k: 'leak', v: 0.06 } },
    ],
  },
];
export const GEAR_DEF: Record<string, GearDef> = Object.fromEntries(GEAR.map((g) => [g.id, g]));
export const GEAR_IDS: string[] = GEAR.map((g) => g.id);

export function gearKind(slot: SlotId): string {
  return slot === 'detect' || slot === 'block' || slot === 'respond'
    ? SLOT[slot].name
    : `지원 장비 · ${SLOT[slot].name}`;
}

// ───────── 과학자 8명 (= 방어선의 수호자) ─────────

export const SCIENTISTS: ScientistDef[] = [
  {
    id: 'epi',
    person: '서윤',
    role: '역학자',
    field: '생물 위험',
    grade: 2,
    icon: 'person',
    blurb: '감염이 어디서 번지는지 가장 먼저 알아챕니다.',
    effects: [
      { stars: 2, scope: 'owned', mod: { k: 'power', fam: 'detect', v: 0.03 } },
      { stars: 3, scope: 'deployed', mod: { k: 'selfCooldown', v: 0.1 } },
      { stars: 4, scope: 'owned', mod: { k: 'vs', trait: 'regen', v: 0.1 } },
      { stars: 5, scope: 'deployed', mod: { k: 'selfPower', v: 0.1 } },
    ],
  },
  {
    id: 'comm',
    person: '민재',
    role: '위기 소통가',
    field: '정보·신뢰',
    grade: 2,
    icon: 'person',
    blurb: '위기 때 무엇이 사실인지 알리는 일을 합니다.',
    effects: [
      { stars: 2, scope: 'owned', mod: { k: 'trust', v: 0.05 } },
      { stars: 3, scope: 'deployed', mod: { k: 'selfRecover', v: 0.15 } },
      { stars: 4, scope: 'owned', mod: { k: 'trust0', v: 5 } },
      { stars: 5, scope: 'deployed', mod: { k: 'selfCooldown', v: 0.1 } },
    ],
  },
  {
    id: 'rescue',
    person: '강산',
    role: '현장 구조대장',
    field: '대응 전반',
    grade: 2,
    icon: 'person',
    blurb: '사고 현장에서 구조를 지휘합니다.',
    effects: [
      { stars: 2, scope: 'owned', mod: { k: 'power', fam: 'respond', v: 0.03 } },
      { stars: 3, scope: 'deployed', mod: { k: 'selfRecover', v: 0.15 } },
      { stars: 4, scope: 'owned', mod: { k: 'leak', v: 0.03 } },
      { stars: 5, scope: 'deployed', mod: { k: 'selfPower', v: 0.1 } },
    ],
  },
  {
    id: 'neg',
    person: '도현',
    role: '군축 협상가',
    field: '핵 위험',
    grade: 3,
    icon: 'person',
    blurb: '서로 믿지 못하는 나라들을 한자리에 앉힙니다.',
    effects: [
      { stars: 2, scope: 'owned', mod: { k: 'power', fam: 'block', v: 0.03 } },
      { stars: 3, scope: 'deployed', mod: { k: 'selfCooldown', v: 0.1 } },
      { stars: 4, scope: 'owned', mod: { k: 'normCost', v: 0.05 } },
      { stars: 5, scope: 'deployed', mod: { k: 'selfPower', v: 0.1 } },
    ],
  },
  {
    id: 'earth',
    person: '하린',
    role: '지구시스템 과학자',
    field: '기후·생태',
    grade: 3,
    icon: 'person',
    blurb: '기후와 생태계의 이상 신호를 읽어 냅니다.',
    effects: [
      { stars: 2, scope: 'owned', mod: { k: 'power', fam: 'recover', v: 0.03 } },
      { stars: 3, scope: 'deployed', mod: { k: 'selfRecover', v: 0.15 } },
      { stars: 4, scope: 'owned', mod: { k: 'income', v: 0.03 } },
      { stars: 5, scope: 'deployed', mod: { k: 'selfCooldown', v: 0.1 } },
    ],
  },
  {
    id: 'sys',
    person: '태오',
    role: '시스템 공학자',
    field: '에너지·물류',
    grade: 3,
    icon: 'person',
    blurb: '전기와 물류가 멈추면 다시 돌려놓습니다.',
    effects: [
      { stars: 2, scope: 'owned', mod: { k: 'income', v: 0.02 } },
      { stars: 3, scope: 'deployed', mod: { k: 'selfCooldown', v: 0.1 } },
      { stars: 4, scope: 'owned', mod: { k: 'cost', v: 0.03 } },
      { stars: 5, scope: 'deployed', mod: { k: 'selfPower', v: 0.1 } },
    ],
  },
  {
    id: 'orbit',
    person: '준형',
    role: '행성방위관',
    field: '우주·지질',
    grade: 4,
    icon: 'person',
    blurb: '위성으로 지구 전체를 내려다봅니다.',
    effects: [
      { stars: 2, scope: 'owned', mod: { k: 'vs', trait: 'big', v: 0.06 } },
      { stars: 3, scope: 'deployed', mod: { k: 'selfPower', v: 0.1 } },
      { stars: 4, scope: 'owned', mod: { k: 'range', fam: 'detect', v: 0.05 } },
      { stars: 5, scope: 'deployed', mod: { k: 'selfCooldown', v: 0.1 } },
    ],
  },
  {
    id: 'align',
    person: '해리',
    role: '정렬 연구자',
    field: '인공지능',
    grade: 4,
    icon: 'person',
    blurb: 'AI가 사람이 원하는 대로 움직이는지 확인합니다.',
    effects: [
      { stars: 2, scope: 'owned', mod: { k: 'dependency', v: 0.05 } },
      { stars: 3, scope: 'deployed', mod: { k: 'selfCooldown', v: 0.1 } },
      { stars: 4, scope: 'owned', mod: { k: 'vs', trait: 'drain', v: 0.1 } },
      { stars: 5, scope: 'deployed', mod: { k: 'selfPower', v: 0.1 } },
    ],
  },
];
export const SCIENTIST: Record<ScientistId, ScientistDef> = Object.fromEntries(SCIENTISTS.map((s) => [s.id, s])) as Record<
  ScientistId,
  ScientistDef
>;
export const SCIENTIST_IDS: ScientistId[] = SCIENTISTS.map((s) => s.id);
/** 처음부터 함께하는 세 사람 (1판 살아남기와 같다) */
export const STARTERS: ScientistId[] = ['epi', 'comm', 'rescue'];

// ───────── 지도자 8명 (가상의 직함) ─────────

export const LEADERS: LeaderDef[] = [
  {
    id: 'president',
    name: '대통령',
    grade: 4,
    icon: 'seal',
    blurb: '나라 전체에 비상 명령을 내릴 수 있습니다.',
    ability: 'emergencyOrder',
    abilityName: '비상 명령',
    abilityDesc: '이번 웨이브에 잃은 신뢰를 되찾습니다. 한 판에 한 번.',
    passive: { mod: { k: 'leak', v: 0 }, byStars: [0.05, 0.06, 0.07, 0.08, 0.1] },
    extra: { k: 'trust0', v: 5 },
  },
  {
    id: 'premier',
    name: '비상내각 총리',
    grade: 3,
    icon: 'seal',
    blurb: '예산을 다시 짜서 급한 곳에 먼저 보냅니다.',
    ability: 'budgetSurge',
    abilityName: '추가 예산',
    abilityDesc: '예산을 바로 받습니다.',
    passive: { mod: { k: 'cost', v: 0 }, byStars: [0.04, 0.05, 0.06, 0.07, 0.08] },
    extra: { k: 'budget0', v: 30 },
  },
  {
    id: 'spokesperson',
    name: '정부 대변인',
    grade: 2,
    icon: 'seal',
    blurb: '정부가 내린 결정을 국민에게 설명합니다.',
    ability: 'trustSurge',
    abilityName: '대국민 담화',
    abilityDesc: '신뢰가 조금 오릅니다.',
    passive: { mod: { k: 'trust', v: 0 }, byStars: [0.06, 0.08, 0.1, 0.12, 0.15] },
    extra: { k: 'trust0', v: 5 },
  },
  {
    id: 'speaker',
    name: '의회 의장',
    grade: 3,
    icon: 'seal',
    blurb: '급한 법안을 하루 만에 표결에 부칩니다.',
    ability: 'fastTrack',
    abilityName: '긴급 입법',
    abilityDesc: '규범을 하나 더 고릅니다. 한 판에 한 번.',
    passive: { mod: { k: 'normCost', v: 0 }, byStars: [0.06, 0.07, 0.08, 0.1, 0.12] },
    extra: { k: 'trust', v: 0.05 },
  },
  {
    id: 'secretaryGeneral',
    name: '국제기구 사무총장',
    grade: 4,
    icon: 'seal',
    blurb: '여러 나라가 함께 이동을 제한하도록 설득합니다.',
    ability: 'globalSlow',
    abilityName: '이동 제한',
    abilityDesc: '잠시 모든 위협이 절반 속도로 움직입니다.',
    passive: { mod: { k: 'power', fam: 'block', v: 0 }, byStars: [0.06, 0.07, 0.08, 0.1, 0.12] },
    extra: { k: 'range', fam: 'block', v: 0.06 },
  },
  {
    id: 'chair',
    name: '연합 의장',
    grade: 4,
    icon: 'seal',
    blurb: '각국의 구조 인력을 필요한 곳으로 모읍니다.',
    ability: 'rally',
    abilityName: '총동원',
    abilityDesc: '수호자 기술을 바로 다시 쓸 수 있고, 잠시 오라도 세집니다.',
    passive: { mod: { k: 'gPower', v: 0 }, byStars: [0.06, 0.07, 0.08, 0.1, 0.12] },
    extra: { k: 'gRecover', v: 0.1 },
  },
  {
    id: 'aiOversight',
    name: 'AI 감독위원장',
    grade: 3,
    icon: 'seal',
    blurb: 'AI 시스템을 정기적으로 점검하는 기관의 책임자입니다.',
    ability: 'aiAudit',
    abilityName: 'AI 일제 점검',
    abilityDesc: 'AI 위협을 모두 드러내고 잠시 멈춥니다.',
    passive: { mod: { k: 'dependency', v: 0 }, byStars: [0.1, 0.12, 0.15, 0.18, 0.2] },
    extra: { k: 'power', fam: 'detect', v: 0.05 },
  },
  {
    id: 'disasterChief',
    name: '재난대책 본부장',
    grade: 2,
    icon: 'seal',
    blurb: '재난이 나면 복구 작업을 총괄합니다.',
    ability: 'relief',
    abilityName: '인력 증원',
    abilityDesc: '잠시 대응팀 공격이 빨라집니다.',
    passive: { mod: { k: 'power', fam: 'recover', v: 0 }, byStars: [0.06, 0.07, 0.08, 0.1, 0.12] },
    extra: { k: 'leak', v: 0.03 },
  },
];
export const LEADER: Record<LeaderId, LeaderDef> = Object.fromEntries(LEADERS.map((l) => [l.id, l])) as Record<LeaderId, LeaderDef>;
export const LEADER_IDS: LeaderId[] = LEADERS.map((l) => l.id);

export const isScientist = (id: string): id is ScientistId => Object.prototype.hasOwnProperty.call(SCIENTIST, id);
export const isLeader = (id: string): id is LeaderId => Object.prototype.hasOwnProperty.call(LEADER, id);
export const charGrade = (id: CharId): 2 | 3 | 4 => (isScientist(id) ? SCIENTIST[id].grade : LEADER[id as LeaderId].grade);

// ───────── 재화 ─────────

export const CURRENCIES: CurrencyDef[] = [
  { id: 'funds', name: '연구비', short: '연구비', desc: '살아남기의 승리와 참가 보상으로 받습니다. 장비·과학자·지도자의 레벨을 올릴 때 씁니다.', icon: 'coin', wallet: true },
  { id: 'plans', name: '설계도', short: '설계도', desc: '살아남기에서 받습니다. 장비 레벨을 올릴 때 연구비와 함께 듭니다.', icon: 'blueprint', wallet: true },
  { id: 'notes', name: '연구 노트', short: '노트', desc: '멸망 설계에서 받습니다. 과학자 레벨을 올릴 때 연구비와 함께 씁니다.', icon: 'book', wallet: true },
  { id: 'ticket', name: '보급권', short: '보급권', desc: '한 장으로 시설·장비 보급이나 인재 영입을 한 번 엽니다.', icon: 'ticket', wallet: true },
  { id: 'special', name: '특별 보급권', short: '특별 보급권', desc: '특별 보급을 한 번 엽니다. 보스 첫 승리, 장 별 상자, 어려움 보상, 각성·요새 S′, 취약점 18장과 장비·인물 수집으로 얻어요.', icon: 'ticket', wallet: true },
  { id: 'premium', name: '기금', short: '기금', desc: '스테이지 첫 클리어 보상이나 상점에서 받습니다. 보급 상자를 열거나 강화 재료를 살 때 씁니다.', icon: 'token', wallet: false },
  { id: 'shard', name: '조각', short: '조각', desc: '같은 인물이 또 나오면 조각이 됩니다. 모아서 영입하거나 별을 올립니다.', icon: 'shard', wallet: false },
  { id: 'mileage', name: '마일리지', short: '마일리지', desc: '보급을 열 때마다 쌓입니다. 다 모으면 원하는 전설 하나를 고릅니다.', icon: 'box', wallet: false },
];
export const CURRENCY: Record<string, CurrencyDef> = Object.fromEntries(CURRENCIES.map((c) => [c.id, c]));
export const WALLET_IDS: CurrencyId[] = ['funds', 'plans', 'notes', 'ticket', 'special'];

/** 처음 지갑 */
export const START_WALLET: Record<CurrencyId, number> = { funds: 1000, plans: 20, notes: 20, ticket: 0, special: 0 };

// ───────── 보급 ─────────

const RARE_CHARS: CharId[] = ['epi', 'comm', 'rescue', 'spokesperson', 'disasterChief'];
const EPIC_CHARS: CharId[] = ['neg', 'earth', 'sys', 'premier', 'speaker', 'aiOversight'];
const LEGEND_CHARS: CharId[] = ['orbit', 'align', 'president', 'secretaryGeneral', 'chair'];
export const CHARS_BY_GRADE: Record<2 | 3 | 4, CharId[]> = { 2: RARE_CHARS, 3: EPIC_CHARS, 4: LEGEND_CHARS };

/** 백만분율. 한 상자의 모든 칸을 더하면 1,000,000 (= 100%) */
export const PPM = 1_000_000;

export const BOXES: BoxDef[] = [
  {
    id: 'gear',
    name: '시설·장비 보급',
    blurb: '살아남기에 배치할 시설과 지원 장비가 나옵니다.',
    cost1: { currency: 'ticket', amount: 1 },
    cost10: { currency: 'ticket', amount: 10 },
    alt1: { currency: 'premium', amount: 100 },
    alt10: { currency: 'premium', amount: 900 },
    rows: [
      { grade: 0, pools: [{ family: 'gear', ids: GEAR_IDS, ppm: 511_000 }] },
      { grade: 1, pools: [{ family: 'gear', ids: GEAR_IDS, ppm: 300_000 }] },
      { grade: 2, pools: [{ family: 'gear', ids: GEAR_IDS, ppm: 150_000 }] },
      { grade: 3, pools: [{ family: 'gear', ids: GEAR_IDS, ppm: 36_000 }] },
      { grade: 4, pools: [{ family: 'gear', ids: GEAR_IDS, ppm: 3_000 }] },
    ],
    // 영웅 천장이 10회라 10회 보급에는 늘 영웅 이상이 하나 들어 있다. 화면 문구와 맞춘다
    guarantee10Grade: 3,
    pity: [
      { grade: 3, every: 10 },
      { grade: 4, every: 50 },
    ],
    spark: { per: 1, cost: 100, grade: 4 },
  },
  {
    id: 'people',
    name: '인재 영입',
    blurb: '과학자와 지도자를 영입합니다. 이미 있는 인물은 조각이 됩니다.',
    cost1: { currency: 'ticket', amount: 1 },
    cost10: { currency: 'ticket', amount: 10 },
    alt1: { currency: 'premium', amount: 100 },
    alt10: { currency: 'premium', amount: 900 },
    rows: [
      { grade: 2, pools: [{ family: 'char', ids: RARE_CHARS, ppm: 800_000 }] },
      { grade: 3, pools: [{ family: 'char', ids: EPIC_CHARS, ppm: 180_000 }] },
      { grade: 4, pools: [{ family: 'char', ids: LEGEND_CHARS, ppm: 20_000 }] },
    ],
    guarantee10Grade: 3,
    pity: [
      { grade: 3, every: 10 },
      { grade: 4, every: 50 },
    ],
    spark: { per: 1, cost: 100, grade: 4 },
  },
  {
    id: 'special',
    name: '특별 보급',
    blurb: '희귀 이상 시설과 지원 장비, 인물이 나옵니다.',
    cost1: { currency: 'special', amount: 1 },
    cost10: { currency: 'special', amount: 10 },
    alt1: { currency: 'premium', amount: 300 },
    alt10: { currency: 'premium', amount: 2700 },
    rows: [
      {
        grade: 2,
        pools: [
          { family: 'gear', ids: GEAR_IDS, ppm: 500_000 },
          { family: 'char', ids: RARE_CHARS, ppm: 200_000 },
        ],
      },
      {
        grade: 3,
        pools: [
          { family: 'gear', ids: GEAR_IDS, ppm: 160_000 },
          { family: 'char', ids: EPIC_CHARS, ppm: 90_000 },
        ],
      },
      {
        grade: 4,
        pools: [
          { family: 'gear', ids: GEAR_IDS, ppm: 30_000 },
          { family: 'char', ids: LEGEND_CHARS, ppm: 20_000 },
        ],
      },
    ],
    guarantee10Grade: 3,
    pity: [
      { grade: 3, every: 5 },
      { grade: 4, every: 30 },
    ],
    spark: { per: 1, cost: 50, grade: 4 },
  },
];
export const BOX: Record<BoxId, BoxDef> = Object.fromEntries(BOXES.map((b) => [b.id, b])) as Record<BoxId, BoxDef>;
export const BOX_IDS: BoxId[] = BOXES.map((b) => b.id);

// ───────── 장비: 주 능력치 · 레벨 · 비용 ─────────

/** 등급별 최고 레벨 */
export const GEAR_MAX_LEVEL = [10, 20, 30, 40, 50, 60] as const;
/** 주 능력치 (%): 등급의 바탕 + 레벨마다 더함. 통신·지휘는 SLOT.k 를 곱한다 */
export const MAIN_BASE = [3, 6, 10, 16, 22, 32] as const;
export const MAIN_PER = [0.3, 0.35, 0.4, 0.5, 0.66, 0.8] as const;

/** 레벨 L → L+1 의 비용 */
export const round10 = (x: number): number => Math.max(10, Math.round(x / 10) * 10);
export const gearFundsAt = (L: number): number => round10(14 * L * (1 + L / 30));
export const gearPlansAt = (L: number): number => 1 + Math.floor(L / 3);

/** 합성 규칙: 이 등급까지는 같은 장비 셋, 그 위로는 같은 칸의 같은 등급 장비면 된다 */
export const SAME_DEF_BELOW: GradeIndex = 3;
/** 합성에 드는 장비 수 (주인 장비 포함) */
export const MERGE_N = 3;
/** 분해하면 돌려받는 설계도 (등급별). 들인 연구비·설계도는 모두 돌려받는다 */
export const DISMANTLE_PLANS = [2, 5, 15, 40, 100, 250] as const;

// ───────── 인물: 별 · 레벨 · 비용 ─────────

export const MAX_STARS = 5;
/** 별 s → s+1 에 드는 조각 (s = 1..4) */
export const STAR_COST = [0, 10, 20, 30, 40] as const;
/** 조각으로 영입할 때 (등급별) */
export const RECRUIT_COST: Record<2 | 3 | 4, number> = { 2: 10, 3: 20, 4: 30 };
/** 중복 카드 한 장 = 조각 */
export const DUP_SHARDS = 10;
/** 별이 다 차서 조각을 더 쓸 데가 없을 때 바뀌는 것 */
export const OVERFLOW_SCI: Record<2 | 3 | 4, number> = { 2: 20, 3: 40, 4: 80 };
export const OVERFLOW_LDR: Record<2 | 3 | 4, number> = { 2: 2000, 3: 4000, 4: 8000 };

export const SCI_MAX_LEVEL = [0, 20, 30, 40, 50, 60] as const;
export const LDR_MAX_LEVEL = [0, 10, 15, 20, 25, 30] as const;
export const sciFundsAt = (L: number): number => round10(20 * L * (1 + L / 25));
export const sciNotesAt = (L: number): number => 1 + Math.floor(L / 3);
export const ldrFundsAt = (L: number): number => round10(60 * L * (1 + L / 15));

/** 수호자: 등급의 바탕 세기, 레벨·별마다 */
export const GUARD = {
  grade: { 2: 0, 3: 0.04, 4: 0.08 } as Record<2 | 3 | 4, number>,
  powerLv: 0.009,
  powerStar: 0.03,
  cooldownLv: 0.004,
  recoverLv: 0.003,
};
/** 지도자: 고유 능력 세기 */
export const LEAD = {
  grade: { 2: 0, 3: 0.05, 4: 0.1 } as Record<2 | 3 | 4, number>,
  lv: 0.01,
  star: 0.04,
};

/**
 * 강화의 상한. 무엇을 얼마나 겹쳐도 이 밖으로 나가지 않는다.
 * (거의 다 키운 사람의 목표: 시설 효과 ×1.7 · 예산 수입 ×1.3 · 건설비 ×0.85 · 신뢰 손실 ×0.7 · 수호자 위력 ×1.8 · 기술 대기 ×0.7)
 */
export const CAP = {
  power: 2,
  range: 1.5,
  rate: 1.3,
  costMin: 0.75,
  budget0: 150,
  income: 1.5,
  trust0: 30,
  trust: 1.6,
  normCostMin: 0.7,
  leakMin: 0.55,
  vs: 1.5,
  dependencyMin: 0.5,
  cardSlots: 1,
  gPower: 1.9,
  gCooldownMin: 0.65,
  gRecoverMin: 0.65,
  leaderPower: 1.6,
};

// ───────── 보상: 살아남기 (방어선) ─────────

/** 장마다 보상 배율 */
export const chapterMult = (c: number): number => (c <= 1 ? 1 : c === 2 ? 1.5 : c === 3 ? 2.2 : 3 + 0.8 * (c - 4));

export const DEF_REWARD = {
  /**
   * 이길 때마다: 연구비 · 설계도 (× 장 배율 × 별 배율 × 어려움 배율).
   * 한 판이 1배속으로 5분 남짓이라 (처음 설계는 11분) 시간당 판 수가 2.2배다. 한 번만 주는 보상도 그만큼 빨리 들어오므로
   * 판 보상은 처음 설계(600 · 3 · 3)의 1/3 로 줄였다 (시간당으로는 처음 설계의 70% 남짓).
   */
  funds: 200,
  plans: 1,
  /** 장 안의 순번마다 연구비 +4% */
  idx: 0.04,
  hard: 1.6,
  starK: [0, 0.8, 0.9, 1] as const,
  /** 진 판: 버틴 만큼 연구비의 30%까지 */
  loss: 0.3,
  lossMin: 50,
};

/** 레벨 첫 클리어 기금과 난이도별 별 보상. */
export const DEF_STAR = {
  first: { premium: 20, perChapter: 10, ticket: 1, hardTicket: [0, 0, 1, 1] as number[] },
  second: { funds: 400, plans: 12 },
  third: [
    { funds: 800, plans: 12 }, { funds: 1200, plans: 18 },
    { funds: 1600, plans: 24 }, { funds: 2100, plans: 32 },
  ],
  bossPremium: 50,
};

/** 레벨별 첫 클리어 덤 (보통 난이도) */
export const FIRST_CLEAR_EXTRA: Record<string, { ticket?: number; leader?: LeaderId; shards?: [CharId, number] }> = {
  'c1-01': { ticket: 10 },
  'c1-10': { leader: 'disasterChief' },
  'c2-10': { leader: 'spokesperson' },
  'c3-10': { shards: ['speaker', 20] },
  'c4-10': { shards: ['premier', 20] },
};

/**
 * 장마다 별 상자에서 나오는 인물 조각 (A: 첫 상자 · B: 둘째 · L: 어려움 마지막).
 * A·B 는 방어선 그 장의 기본 수호자(CHAPTERS[].guardians)와 같고 순서도 같다. 레벨 난이도가 이 둘을 키운다고 보고 맞춰져 있다.
 * 수호자가 한 명인 장(1·2장)에서는 A 가 나가므로, A 조각을 먼저 준다.
 */
export const CHAPTER_CHARS: Record<number, { A: CharId; B: CharId; L: CharId }> = {
  1: { A: 'epi', B: 'rescue', L: 'disasterChief' },
  2: { A: 'align', B: 'sys', L: 'aiOversight' },
  3: { A: 'neg', B: 'orbit', L: 'secretaryGeneral' },
  4: { A: 'orbit', B: 'sys', L: 'president' },
};
export const chapterChars = (c: number): { A: CharId; B: CharId; L: CharId } =>
  CHAPTER_CHARS[c] ?? { A: 'comm', B: 'align', L: 'chair' };

// ───────── 보상: 멸망 설계 ─────────

export const BAND_ORDER = ['D', 'C', 'B', 'A', 'S', 'SP'] as const;
export const BAND_NAME: Record<string, string> = { D: 'D', C: 'C', B: 'B', A: 'A', S: 'S', SP: 'S′' };
export const BAND_NOTES: Record<string, number> = { D: 1, C: 3, B: 5, A: 6, S: 7, SP: 8 };
/** 기록에 남는 멸망 설계 보상. 같은 취약점의 지식은 난이도별 최고값 한 번만 센다. */
export const PREP_RESEARCH = {
  complacent: { notesMultiplier: 0.8, firstClearNotes: 2, knowledgeLevel: 1 },
  current:    { notesMultiplier: 1,   firstClearNotes: 4, knowledgeLevel: 2 },
  awakened:   { notesMultiplier: 1.3, firstClearNotes: 7, knowledgeLevel: 3 },
  fortress:   { notesMultiplier: 1.7, firstClearNotes: 12, knowledgeLevel: 4 },
} as const satisfies Record<PrepId, { notesMultiplier: number; firstClearNotes: number; knowledgeLevel: number }>;
export const PREP_NAME: Record<string, string> = {
  complacent: '방심한 세계',
  current: '지금의 세계',
  awakened: '각성한 세계',
  fortress: '요새 지구',
};

// ───────── 보상: 도감 ─────────

type Bundle = Partial<Record<CurrencyId, number>>;

/** 멸망 설계에서 드러낸 취약점 가짓수 */
export const CODEX_STEPS: { n: number; give: Bundle }[] = [
  { n: 3, give: { notes: 20 } },
  { n: 6, give: { ticket: 1 } },
  { n: 10, give: { ticket: 1 } },
  { n: 15, give: { ticket: 2 } },
  { n: 18, give: { special: 1 } },
];

/** 장비 도감 (본 장비 가짓수) · 인물 도감 (영입한 인물 수) */
export const COLLECTION_STEPS: { kind: 'gear' | 'char'; n: number; give: Bundle }[] = [
  { kind: 'gear', n: 6, give: { plans: 10 } },
  { kind: 'gear', n: 12, give: { ticket: 2 } },
  { kind: 'gear', n: 18, give: { plans: 30 } },
  { kind: 'gear', n: 24, give: { special: 2 } },
  { kind: 'char', n: 4, give: { notes: 10 } },
  { kind: 'char', n: 8, give: { ticket: 3 } },
  { kind: 'char', n: 12, give: { special: 1 } },
  { kind: 'char', n: 16, give: { special: 3 } },
];
