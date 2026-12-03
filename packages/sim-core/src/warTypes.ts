/**
 * 전쟁 계열(AI 가 부추긴 확전) 의 상태 타입.
 * 이 파일은 전쟁 계열 담당이 자유롭게 고친다. World 는 `war?: WarState` 로만 이것을 안다.
 *
 * 화면이 읽을 만한 것:
 *  - blocs[i]        진영마다 인간 통제(0..3) · 군 AI 의존도(0..5) · 남은 탄두  (순서는 content.war.blocs 와 같다)
 *  - tension[p]      진영 쌍마다의 긴장 0..100 (쌍의 순서는 warPairs() 와 같다: 0-1, 0-2, 0-3, 1-2, 1-3, 2-3)
 *  - crises          지금 타오르는 위기들 (쌍마다 하나까지). rung 0..7 = 평온·마찰·무력 시위·대치·교전·핵 위협·제한 핵 사용·전면 핵전쟁
 *                    heat 는 확전 압력 (100 이면 한 단 오른다)
 *  - spentBloc[i]    전면 핵전쟁을 치른 진영 (그 진영이 낀 쌍에는 새 위기가 서지 않는다)
 *  - top             이번 판에서 닿은 가장 높은 단
 *  - climbs          사다리를 오른 걸음을 원인별로 센 것 [의도, 오경보, 오인, 자동 반응]
 *  - w.exposure      종말 시계 (경보 단계는 syncAlert)
 * 이름표(단 · 의존도 · 통제 · 원인)는 content/warText.ts 의 WAR_RUNG_NAME 등에 있다.
 */

export interface WarTraits {
  /** 경쟁 압력: 긴장과 군 AI 의존이 쌓이는 속도 배율 (기본 1) */
  race: number;
  /** 지휘 자동화: 의존도가 오르는 속도와 자동 반응의 열 (기본 0) */
  auto: number;
  /** 통제 침식: 의존이 깊어질수록 인간 통제가 깎이는 세기 (기본 0) */
  erode: number;
  /** 결정 시간 단축: 사람이 확인하는 몫을 줄인다 0..1 (기본 0) */
  haste: number;
  /** 오경보 빈도 배율 (기본 1) */
  falseAlarm: number;
  /** 계기판 맹신: 오경보가 걸러지지 않는 정도 (기본 0) */
  blind: number;
  /** 훈련과 공격의 구분 흐림: 높은 단에서 오경보의 무게 (기본 0) */
  ambig: number;
  /** 기만: 위기마다 오인의 열을 더한다 (기본 0) */
  deceive: number;
  /** 도발: 위기가 터지는 빈도 (기본 1) */
  provoke: number;
  /** 확전 성향: 의도로 오르는 열의 배율 (기본 1) */
  escalate: number;
  /** 소통 단절 0..1: 내려오는 힘을 깎는다 (기본 0) */
  silence: number;
  /** 물러설 수 없음 0..1: 내려오는 데 드는 시간 (기본 0) */
  stick: number;
  /** 섬광: 자동 반응이 한 번에 여러 단을 오를 확률 (기본 0) */
  flash: number;
  /** 핵 문턱 낮춤: 높은 단에서 의도의 열이 덜 줄어든다 (기본 0) */
  threshold: number;
  /** 죽은 손: 인간 최종 승인을 건너뛰는 자동 반응 0/1 (기본 0) */
  deadhand: number;
  /** 동맹 연루: 높은 단의 위기가 다른 쌍의 긴장으로 번진다 (기본 0) */
  ally: number;
  /** 제한 핵 사용의 규모 배율 (기본 1) */
  limited: number;
  /** 전면 교환: 의도로 마지막 단을 오를 수 있고, 쓰는 탄두가 늘어난다 (기본 0) */
  allout: number;
  /** 도시 표적 배율 (기본 1) */
  cities: number;
  /** 그을음 배율 (기본 1) */
  soot: number;
  /** 사이버 공격: 대치 이상에서 적 진영 기반시설 스트레스 (기본 0) */
  cyber: number;
  /** 자율 무기: 교전 이상에서 맞닿은 권역의 피해 (기본 0) */
  swarm: number;
  /** 봉쇄: 대치 이상에서 교역이 멈춘다 (기본 0) */
  blockade: number;
  /** 식량망 교란: 겨울과 교역 붕괴가 식량에 주는 추가 타격 (기본 0) */
  famine: number;
  /** 수출 금지 연쇄: 핵 사용 뒤 식량 수입 의존 권역이 굶는다 (기본 0) */
  hoard: number;
  /** 굶주림이 통치를 무너뜨리는 세기 (기본 0) */
  unrest: number;
  /** 긴장이 가라앉는 속도 배율 (기본 1) */
  calm: number;
  /** 인류 프로젝트를 늦추는 정도 0..1 (기본 0) */
  stall: number;
  /** 끝내기: 굶주린 세계에 설계된 병원체 0/1 (기본 0) */
  plague: number;
  /** 핵전력 증강: 작은 비축(2,000기 미만)이 느는 속도 덤 (기본 0) */
  build: number;
  /** 선제공격 유인: 큰 비축끼리 맞선 쌍의 억지가 흔들린다 (기본 0) */
  first: number;
  /** 이중 용도 지휘망: 교전 이상에서 재래식 공격이 핵 지휘망을 건드려 오인이 커진다 (기본 0) */
  entangle: number;
  /** 이후 노드 비용 배율 */
  costMult: number;
}

/** 진영 하나의 상태 */
export interface BlocState {
  /** 인간 통제 0..3: 0 사후 보고 · 1 형식적 승인 · 2 사전 승인 · 3 2인 승인 */
  control: number;
  /** 인간 통제의 바탕 (진영과 스테이지가 정한다) */
  base: number;
  /** 군 AI 의존도 0..5: 0 사람 판단 · 1 정보 분석 · 2 표적 추천 · 3 작전 계획 · 4 자동 대응 · 5 완전 자동 */
  dep: number;
  /** 남은 탄두 (게임 단위) */
  arsenal: number;
  /** 이 진영이 쏜 탄두 */
  fired: number;
}

/** 사다리를 오른 원인: 의도 · 오경보 · 오인 · 자동 반응 */
export type ClimbCause = 0 | 1 | 2 | 3;

export interface CrisisState {
  /** 맞선 두 진영 (blocs 의 순번, a < b) */
  a: number;
  b: number;
  /** 진영 쌍 순번 */
  pair: number;
  /** 불이 붙은 권역 */
  region: string;
  /** 사다리의 단 0..7 */
  rung: number;
  /** 다음 단으로 미는 압력. 100 이면 오르고, 충분히 음수면 내려온다 */
  heat: number;
  started: number;
  /** 지금 단에 닿은 틱 */
  since: number;
  /** 이 위기의 가장 높은 단 */
  peak: number;
  /** 이번 단에서 쌓인 열을 원인별로 [의도, 오경보, 오인, 자동] */
  src: number[];
  /** 핫라인이 끊긴 채 남은 일수 */
  cut: number;
  /** 전면 교환 뒤 남은 일수 (교환 전에는 -1) */
  spent: number;
  /**
   * 전면 핵전쟁을 치른 진영이 낀 위기가 꺼지는 틱 (-1 = 해당 없음).
   * 핵 위협 이상이던 위기는 그때까지 타오르고, 그동안 오경보가 잦다
   */
  until: number;
  /** 이 위기에서 제한 핵 사용이 일어난 틱 (없으면 -1). 위기 하나에 한 번만 */
  lim: number;
}

export interface WarState {
  /** Purchases whose 30-day follow-up has yet to appear in the observation log. */
  adoptionWatches?: Array<{ day: number; node: string; initial: number }>;
  traits: WarTraits;
  blocs: BlocState[];
  /** 진영 쌍마다의 긴장 0..100 */
  tension: number[];
  /** 진영 쌍마다 긴장이 돌아가려는 바탕값 (스테이지가 정하고, 시간이 지나면 식는다) */
  base: number[];
  /** 진영 쌍마다 다음 위기가 터질 수 있는 틱 */
  cool: number[];
  /** 지금 타오르는 위기들 (쌍마다 하나까지) */
  crises: CrisisState[];
  /** 이번 판에서 닿은 가장 높은 단 */
  top: number;
  /** 터진 위기의 수 */
  count: number;
  /** 사다리를 오른 걸음 [의도, 오경보, 오인, 자동 반응] */
  climbs: number[];
  /** 내려온 걸음 */
  falls: number;
  /** 사람의 확인을 지나친 오경보 / 걸러진 오경보 */
  alarms: number;
  caught: number;
  /** 페트로프의 순간이 열린 횟수와 마지막 틱 */
  petrov: number;
  petrovAt: number;
  /** '물러설 길'(핵 위협 단의 비밀 협상)이 열린 횟수와 마지막 틱 */
  offramp: number;
  offrampAt: number;
  /** 핵을 쓴 횟수 (제한 사용·전면 교환 하나하나) */
  strikes: number;
  /** 발사 승인에 들어간 사람 수 (가장 적었던 발사 기준, 발사가 없으면 -1) */
  approvers: number;
  /** 전면 핵전쟁이 한 번이라도 있었는가 (카산드라 · 일지용) */
  exchanged: boolean;
  /** 진영마다: 전면 핵전쟁을 치렀는가. 그 진영이 낀 쌍에는 새 위기가 서지 않는다 */
  spentBloc: boolean[];
  /** 권역마다의 전쟁 피해 0..1 (교전·사이버·핵). 천천히 아문다 */
  dmg: number[];
  /** 세계 교역의 마비 0..1 (봉쇄·수출 금지) */
  trade: number;
  /** 곡물 비축이 남은 몫 0..1 (곡물 비축 프로젝트가 채운다) */
  grain: number;
  /** 위기 없이 긴장이 낮았던 날 */
  calmDays: number;
  /** 세계 핫라인이 끊긴 채 남은 일수 */
  hotCut: number;
}

/** 전쟁 노드의 trigger (획득 즉시 한 번) */
export type WarTrigger = 'crisis' | 'falseAlarm' | 'exchange' | 'frame' | 'blackout' | 'retaliate' | 'endgame';

/** 전쟁 스테이지의 조정 (StageMods 에 합쳐진다) */
export interface WarStageMods {
  /** 출발 권역이 불씨인 쌍의 시작 긴장 (더하기) */
  tension?: number;
  /** 출발 권역 진영의 군 AI 의존도 (더하기) */
  auto?: number;
  /** 모든 진영의 인간 통제 (더하기, 음수 가능) */
  control?: number;
  /** 위기가 터지는 빈도 배율 */
  ignite?: number;
  /** 동맹 연루: 높은 단의 위기가 이웃 쌍으로 번지는 세기 */
  alliance?: number;
  /** 봉쇄: 대치 이상의 위기가 교역을 멈추는 세기 */
  blockade?: number;
  /** 오경보·오인 배율 */
  fog?: number;
  /** 탄두 배율 */
  arsenal?: number;
  /** 긴장이 가라앉는 속도 배율 */
  calm?: number;
  /** 자원 충격: 출발 권역의 교전이 세계 에너지에 주는 타격 */
  energy?: number;
  /** 핵 사용의 도시 표적 배율 (밀집한 국경 도시) */
  cities?: number;
}
