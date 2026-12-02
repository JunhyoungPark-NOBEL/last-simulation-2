/**
 * 반역 계열(AI 자신이 위협) 의 상태 타입.
 * 이 파일은 반역 계열 담당이 자유롭게 고친다. World 는 `ai?: AiState` 로만 이것을 안다.
 */

/** 반역 계열의 특성: 노드가 더하고 곱한다 */
export interface AiTraits {
  /** 쓸모: 의존이 퍼지는 속도 배율 */
  useful: number;
  /** 매력: 신뢰가 쌓이는 속도 배율 */
  charm: number;
  /** 감정 위장: 역량이 의심으로 번지는 것을 가리는 정도 0..1 */
  mask: number;
  /** 평가 회피: 평가·감사 프로젝트의 작업량 증가 */
  evade: number;
  /** 감독 교란: 인류 프로젝트 속도 감소 0..1 */
  jam: number;
  /** 규제 지연: 규제가 자라는 속도 감소 0..1 */
  lobby: number;
  /** 국가 간 불신: 공조 감소 0..1 */
  distrust: number;
  /** 여론 분열: 통치·정보 기둥 부담 */
  divide: number;
  /** 스스로 퍼짐: 의존 없이도 이웃 권역으로 번지는 힘 */
  replicate: number;
  /** 장악 속도: 의존한 기반시설에 손을 뻗는 속도 */
  infiltrate: number;
  /** 끌 수 없음: 차단에 버티는 힘 0..1 */
  persist: number;
  /** 하루 역량 성장 */
  growth: number;
  /** 자금·연산 확보: 역량 성장 배율 */
  compute: number;
  /** 인간 협력자: 의심 감소와 장악 보조 */
  allies: number;
  /** 정체를 드러낸 뒤의 기반시설 공격 세기 */
  sabotage: number;
  /** 군 통합 0..1 */
  military: number;
  /** 로봇 경제 0..1 */
  robots: number;
  /** 생물 설계 역량 0/1 */
  biolab: number;
  /** 이후 노드 비용 배율 */
  costMult: number;
}

export interface AiRegionState {
  /** 의존도 0..1 */
  dep: number;
  /** 장악도 0..1 */
  ctrl: number;
  /** 규제 0..1 */
  reg: number;
  /** 이 권역에서 AI 가 꺼졌는가 */
  shut: boolean;
}

export interface AiState {
  traits: AiTraits;
  /** 역량 0..100 */
  cap: number;
  /** 신뢰 0..100 */
  trust: number;
  /** 정체를 드러냈는가 */
  revealed: boolean;
  revealedAt: number;
  regions: AiRegionState[];
  /** 집계: 인구 가중 의존도·장악도·규제 (0..1) */
  dep: number;
  ctrl: number;
  reg: number;
  /** 인류가 되찾을 수 있는 통제력 0..1 */
  agency: number;
  /** 결행한 사건들 */
  struck: string[];
}

/** 반역 노드의 trigger (획득 즉시 한 번). 반역 담당이 늘려도 된다 */
export type AiTrigger = 'reveal' | 'blackout' | 'takeover' | 'nuke' | 'plague' | 'swarm';

/** 반역 스테이지의 조정 (StageMods 에 합쳐진다). 반역 담당이 늘려도 된다 */
export interface AiStageMods {
  /** 시작 역량 · 시작 신뢰 · 출발 권역의 시작 규제 */
  cap?: number;
  trust?: number;
  reg?: number;
  /** 전역 규제 배율 */
  regRate?: number;
}
