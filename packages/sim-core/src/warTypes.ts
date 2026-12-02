/**
 * 전쟁 계열(AI 가 부추긴 확전) 의 상태 타입.
 * 이 파일은 전쟁 계열 담당이 자유롭게 고친다. World 는 `war?: WarState` 로만 이것을 안다.
 */

export interface WarTraits {
  /** 경쟁 압력: 긴장이 쌓이는 속도 배율 */
  race: number;
  /** 지휘 자동화 0..1 */
  auto: number;
  /** 오경보 확률 배율 */
  falseAlarm: number;
  /** 기만: 위기마다 오해를 키운다 */
  deceive: number;
  /** 도발: 위기가 생기는 빈도 */
  provoke: number;
  /** 확전 성향 */
  escalate: number;
  /** 소통 단절 0..1 */
  silence: number;
  /** 도시 표적: 핵 공격의 직접 피해 배율 */
  cities: number;
  /** 그을음: 핵겨울의 세기 배율 */
  soot: number;
  /** 사이버 공격: 기반시설 피해 */
  cyber: number;
  /** 자율 무기: 재래식 교전의 피해 */
  swarm: number;
  /** 이후 노드 비용 배율 */
  costMult: number;
}

export interface CrisisState {
  /** 맞선 두 진영 (blocs 의 순번) */
  a: number;
  b: number;
  /** 불이 붙은 권역 */
  region: string;
  /** 사다리의 단 0..7 */
  rung: number;
  /** 다음 단으로 미는 압력 0..100 */
  heat: number;
  started: number;
}

export interface WarState {
  traits: WarTraits;
  /** 진영 쌍마다의 긴장 0..100 */
  tension: number[];
  crisis: CrisisState | null;
  /** 이번 판에서 닿은 가장 높은 단 */
  top: number;
  crises: number;
  exchanged: boolean;
  /** 진영별로 남은 탄두 */
  arsenal: number[];
}

/** 전쟁 노드의 trigger (획득 즉시 한 번). 전쟁 담당이 늘려도 된다 */
export type WarTrigger = 'crisis' | 'falseAlarm' | 'exchange';

/** 전쟁 스테이지의 조정 (StageMods 에 합쳐진다). 전쟁 담당이 늘려도 된다 */
export interface WarStageMods {
  /** 시작 긴장 */
  tension?: number;
  /** 진영 지휘 자동화 */
  auto?: number;
}
