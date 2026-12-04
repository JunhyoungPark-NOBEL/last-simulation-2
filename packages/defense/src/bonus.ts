/**
 * 방어선 밖에서 들어오는 강화 — 성장 체계(장비 · 과학자 · 지도자 · 강화)가 만든다.
 *
 * 계약: 방어선(packages/defense)은 createDefense 에서 이것을 받아 적용만 한다.
 *       무엇이 이것을 만드는지는 모른다. 성장 체계(packages/meta)가 이것을 만든다.
 *       모든 값의 기본은 '강화 없음'(NO_BONUS)이다. 빠진 칸·잘못된 값은 기본값으로 바로잡는다 (mergeBonus).
 *       강화 없이 1장을 깰 수 있고, 2장부터는 강화가 점점 더 필요하다 (balance.ts 의 표).
 *
 * 이름(id)은 두 패키지가 함께 쓴다. 바꾸려면 두 쪽을 같이 고친다.
 *
 * 시설 네 갈래와 power 의 뜻: 탐지 = 표시(범위 안 위협이 더 받는 피해) · 차단 = 붙잡는 시간
 *   · 대응 = 공격 피해 · 회복 = 웨이브마다 주는 예산과 신뢰. 회복은 사거리가 없어 range.recover 는 쓰이지 않는다.
 */

/** 시설 갈래: 탐지 · 차단 · 대응 · 회복 */
export type FacilityFamilyId = 'detect' | 'block' | 'respond' | 'recover';
export const FACILITY_FAMILIES: FacilityFamilyId[] = ['detect', 'block', 'respond', 'recover'];

/** 위협의 성질: 위장 · 검문 회피 · 재생 · 오작동 유발 · 분열 · 예산 잠식 · 대형 (화면 이름은 text.ts 의 TRAIT_NAME) */
export type ThreatTraitId = 'camo' | 'gate' | 'regen' | 'jam' | 'split' | 'drain' | 'big';
export const THREAT_TRAITS: ThreatTraitId[] = ['camo', 'gate', 'regen', 'jam', 'split', 'drain', 'big'];

/**
 * 수호자 (1판 살아남기의 여덟 인물과 같은 id).
 * epi 역학자 · neg 군축 협상가 · earth 지구시스템 과학자 · orbit 행성방위관
 * align 정렬 연구자 · comm 위기 소통가 · sys 시스템 공학자 · rescue 현장 구조대장
 */
export type GuardianId = 'epi' | 'neg' | 'earth' | 'orbit' | 'align' | 'comm' | 'sys' | 'rescue';
export const GUARDIANS: GuardianId[] = ['epi', 'neg', 'earth', 'orbit', 'align', 'comm', 'sys', 'rescue'];

export interface GuardianBonus {
  /** 주변 효과(오라)와 기술의 세기 배율 (1 = 기본) */
  power: number;
  /** 기술 재사용 대기 배율 (1 = 기본, 작을수록 빨리 돈다) */
  cooldown: number;
  /** 보스에게 밀려난 뒤 돌아오는 시간 배율 (1 = 기본, 작을수록 빨리 돌아온다) */
  recover: number;
}

export interface DefenseBonus {
  /** Equipped facility blueprints, captured when the run starts. */
  models?: import('./facilityModels').FacilityModels;
  /** 시설 갈래별 위력 배율 (탐지 표시 · 차단 붙잡는 시간 · 대응 피해 · 회복 예산과 신뢰) */
  power: Record<FacilityFamilyId, number>;
  /** 시설 갈래별 사거리 배율 (회복은 사거리가 없다) */
  range: Record<FacilityFamilyId, number>;
  /** 대응 시설의 공격 속도 배율 */
  rate: number;
  /** 건설·강화 비용 배율 (작을수록 싸다) */
  cost: number;
  /** 시작 예산 더하기 */
  budget0: number;
  /** 예산 수입 배율 (시간 수입 · 처치 · 웨이브 보너스 · 회복 시설 · 앞당기기 등. 판매 환급은 빼고) */
  income: number;
  /** 시작 신뢰이자 신뢰 상한에 더하기 (기본 100) */
  trust0: number;
  /** 신뢰를 되찾는 양의 배율 (회복 시설 · 규범 · 구조대장 기술 · 지도자) */
  trust: number;
  /** 규범 대가(수입 감소 · 건설비 · 기술 대기)의 배율 (작을수록 가볍다) */
  normCost: number;
  /** 놓친 위협 하나가 깎는 신뢰의 배율 (작을수록 덜 깎인다) */
  leak: number;
  /** 그 성질을 가진 위협이 받는 피해의 배율 (없으면 1) */
  vsTrait: Partial<Record<ThreatTraitId, number>>;
  /** 수호자별 강화 (없으면 기본) */
  guardian: Partial<Record<GuardianId, GuardianBonus>>;
  /** 출전시킬 수호자 (앞에서부터 레벨이 허락하는 수까지, 비면 장의 기본값) */
  guardians: GuardianId[];
  /** 지도자의 고유 능력 id (방어선이 LEADER_EFFECTS 로 정의한다). 없거나 모르는 id 면 지도자 버튼이 없다 */
  leader: string | null;
  /** 지도자 고유 능력의 세기 배율 (지도자 등급·강화가 올린다) */
  leaderPower: number;
  /** 예산 잠식 위협이 빼 가는 예산의 배율 (작을수록 덜 빠진다) */
  dependency: number;
  /** 한 판에 가져가는 취약점 카드 칸 더하기 (기본 2, 최대 4) */
  cardSlots: number;
}

const fam = (v: number): Record<FacilityFamilyId, number> => ({ detect: v, block: v, respond: v, recover: v });

/** 강화 없음 */
export const NO_BONUS: DefenseBonus = {
  power: fam(1),
  range: fam(1),
  rate: 1,
  cost: 1,
  budget0: 0,
  income: 1,
  trust0: 0,
  trust: 1,
  normCost: 1,
  leak: 1,
  vsTrait: {},
  guardian: {},
  guardians: [],
  leader: null,
  leaderPower: 1,
  dependency: 1,
  cardSlots: 0,
};

/** 강화 없음의 새 사본 (고쳐 써도 NO_BONUS 가 바뀌지 않게) */
export function noBonus(): DefenseBonus {
  return JSON.parse(JSON.stringify(NO_BONUS)) as DefenseBonus;
}
