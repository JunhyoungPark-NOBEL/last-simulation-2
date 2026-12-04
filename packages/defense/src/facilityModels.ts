import type { DefenseBonus, FacilityFamilyId } from './bonus';
import { FACILITIES } from './data';
import type { FacLevel } from './types';

export type ModelRole = Exclude<FacilityFamilyId, 'recover'>;
export type FacilityModels = Partial<Record<ModelRole, string>>;
export const RADAR_RANGE_PER_CARD = 1.18;
export const TRACKED_DAMAGE_BONUS = .08;
type Model = { role: ModelRole; name: string; detail: string; cardName: string; cardDetail: string; stat: string; gain: string };

function model(role: ModelRole, name: string, detail: string, cardName: string, cardDetail: string, stat: string, gain: string): Model {
  return { role, name, detail, cardName, cardDetail, stat, gain };
}

// IDs stay stable across collection, equipment, combat, artwork and saved games.
export const FACILITY_MODELS = {
  firstAid: model('respond', '기동 대응팀', '도시에 가장 가까운 위협부터 빠르게 공격합니다.', '기동팀 지원 사격', '총 화력이 10% 늘어요. 지원 사격 때는 두 발로 나눠 쏴요. 두 번째 탄은 감시소가 찾거나 검문소가 붙잡은 다른 적을 먼저 노리고, 적이 하나면 같은 적을 맞혀요.', '총 사격 피해', '+10%'),
  vaccine: model('respond', '중장비 대응팀', '공격은 느리지만 한 방이 강합니다. 최대 체력이 가장 높은 위협부터 노립니다.', '중장비 출력 증폭', '중장비 대응팀이 한 번 공격할 때 주는 피해가 16% 늘어납니다.', '한 발의 피해', '+16%'),
  sequencer: model('respond', '연쇄 대응팀', '첫 표적을 맞히면 신호가 근처에 보이는 위협 하나로 튑니다.', '연쇄 신호 증폭', '신호가 옮겨간 두 번째 표적에게 더 큰 피해를 줍니다.', '첫 타격 대비 연쇄 피해', '+25%p'),
  ambulance: model('respond', '파동 대응팀', '표적을 맞힌 자리에 파동이 퍼져 주위 위협도 함께 맞습니다.', '충격파 확장', '파동 대응팀이 한 번에 공격하는 범위의 반경이 25% 넓어집니다.', '파동 반경', '+25%'),
  diagKit: model('detect', '레이더 감시소', '범위 안의 위장을 벗깁니다. 대응팀이 그 안의 위협을 공격하면 피해가 늘어납니다.', '레이더 범위 확장', '레이더 감시소가 더 먼 곳까지 위협을 찾아냅니다.', '탐지 반경', '+18%'),
  sewageKit: model('detect', '추적 감시소', '적이 범위를 벗어나도 3초간 추적합니다. 그동안 위장한 적도 보이고 대응팀이 주는 피해가 8% 늘어납니다.', '추적 시간 연장', '적이 감시 범위를 벗어난 뒤에도 2초 더 보이고, 그동안 대응팀이 주는 피해가 8% 늘어납니다.', '범위 밖 추적', '+2초'),
  thermalCam: model('detect', '열영상 감시소', '위장을 벗긴 표적을 밝게 표시합니다. 대응팀이 그 표적에 더 큰 피해를 줍니다.', '열영상 초점 조정', '범위 안의 적에게 주는 추가 피해가 4%p 늘어납니다. 위장한 적에게는 12%p 늘어납니다.', '위장형 추가 피해', '+12%p'),
  drone: model('detect', '항공 감시소', '드론이 넓은 구역의 위장을 찾아냅니다. 표적 하나에 더해 주는 피해는 작습니다.', '항공 표적 식별', '드론이 발견한 위협은 감시 범위 안에서 더 큰 피해를 받습니다.', '표적 추가 피해', '+8%p'),
  suit: model('block', '현장 검문소', '이 길로 오는 적은 차단기에 가까워지면 느려지고, 차단봉 앞에서 잠시 멈춥니다.', '검문 인력 증원', '현장 검문소가 위협을 20% 더 오래 붙잡습니다.', '차단 시간', '+20%'),
  gate: model('block', '2차로 검문소', '차로가 두 개라 한 번에 위협 둘을 더 붙잡습니다. 대신 각 위협을 붙잡는 시간은 짧습니다.', '검문 차로 추가', '2차로 검문소 한 곳이 위협을 하나 더 붙잡을 수 있습니다.', '동시 차단', '+1'),
  netSwitch: model('block', '식별 검문소', '1단계부터 검문을 피하는 위협도 붙잡습니다. 한 번에 붙잡는 수는 적습니다.', '우회 신호 추적', '적을 10% 더 오래 붙잡습니다. 검문을 피하는 적은 40% 더 오래 붙잡습니다.', '차단 시간', '일반 +10% · 우회형 +40%'),
  airFilter: model('block', '감속 검문소', '이 길의 적을 먼 거리부터 느리게 합니다. 차단기에 붙잡아 두는 시간은 짧습니다.', '감속장 강화', '감속장에 들어온 위협은 더 느리게 움직입니다.', '이동 속도 감소', '+8%p'),
} as const;

export type FacilityModelId = keyof typeof FACILITY_MODELS;
export const DEFAULT_FACILITY_MODELS = { respond: 'firstAid', detect: 'diagKit', block: 'suit' } as const;
export const MOBILE_SUPPORT_SHARE = .30;
export const mobileSupportEvery = (rank: number): number => rank <= 0 ? 0 : rank === 1 ? 3 : 2;
export function facilityModel(bonus: Pick<DefenseBonus, 'models'>, role: ModelRole): FacilityModelId;
export function facilityModel(bonus: Pick<DefenseBonus, 'models'>, role: FacilityFamilyId): FacilityModelId | null;
export function facilityModel(bonus: Pick<DefenseBonus, 'models'>, role: FacilityFamilyId): FacilityModelId | null {
  if (role === 'recover') return null;
  const value = bonus.models?.[role] as FacilityModelId | undefined;
  return value && Object.hasOwn(FACILITY_MODELS, value) && FACILITY_MODELS[value].role === role ? value : DEFAULT_FACILITY_MODELS[role];
}

/** Model-specific stats used by both the preview and the fixed-timestep battle. */
export function modelLevel(bonus: DefenseBonus, kind: FacilityFamilyId, level: 1 | 2 | 3, ranks: number): FacLevel {
  const s = FACILITIES[kind].levels[level - 1];
  switch (facilityModel(bonus, kind)) {
    case 'firstAid': return ranks > 0 ? { ...s, supportEvery: mobileSupportEvery(ranks) } : s;
    case 'vaccine': return { ...s, rate: s.rate! * .66, dmg: s.dmg! * 1.55 * 1.16 ** ranks, heavyFirst: true };
    case 'sequencer': return { ...s, dmg: s.dmg! * .80, chain: .60 + .25 * ranks };
    case 'ambulance': return { ...s, splash: (4 + level) * 1.25 ** ranks, dmg: s.dmg! * .81 };
    case 'sewageKit': return { ...s, trace: 3 + 2 * ranks };
    case 'thermalCam': return { ...s, camoMark: .18 + .08 * ranks, extraMark: .04 * ranks };
    case 'drone': return { ...s, range: s.range * 1.35, mark: s.mark! * .68, extraMark: .08 * ranks };
    case 'gate': return { ...s, cap: s.cap! + 2 + ranks, hold: s.hold! * .80 };
    case 'netSwitch': return { ...s, cap: Math.max(1, s.cap! - 1), catchAll: true, hold: s.hold! * 1.1 ** ranks, gateHold: (1.4 / 1.1) ** ranks };
    case 'airFilter': return { ...s, range: s.range * 1.35, hold: s.hold! * .65, slow: Math.min(.85, s.slow! + .08 + .08 * ranks) };
    default: return s;
  }
}
