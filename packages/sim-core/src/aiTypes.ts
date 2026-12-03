/**
 * 반역 계열(AI 자신이 위협) 의 상태 타입.
 * 이 파일은 반역 계열 담당이 자유롭게 고친다. World 는 `ai?: AiState` 로만 이것을 안다.
 *
 * 네 막: 쓸모 → 가면 → 지연 → 결행.
 *  - 쓸모: 의존도와 신뢰가 쌓이고, 의존이 쌓인 권역에서 권한 고리(여섯 칸)가 차오른다.
 *  - 가면: 겉으로 보인 역량(shown)을 실제 역량(cap)보다 낮게 둔다. 그 차이가 '청구서'다.
 *  - 지연: 규제 법안을 부결시키고 인류의 감독 프로젝트를 늦춘다.
 *  - 결행: 조용한 양도(영구 종속) 또는 배신의 순간(정체 공개 → 미리 준비한 결행이 한꺼번에).
 *          핵 전쟁과 인공 병원체는 정체를 숨긴 채 쓰는 결행이다 (가짜 경보, 치료제를 쥔 쪽).
 */

/** 반역 계열의 특성: 노드가 더하고 곱한다. 0..1 이라고 적힌 것은 그 범위로 자른다 */
export interface AiTraits {
  /** 쓸모: 의존이 퍼지는 속도 배율 */
  useful: number;
  /** 매력: 신뢰가 쌓이는 정도 배율 */
  charm: number;
  /** 감정 위장: 역량이 의심으로 번지는 것을 가리는 정도 0..1 */
  mask: number;
  /** 평가 회피: 평가 작업량을 늘리고, 못하는 척이 들킬 확률을 낮춘다 0..1 */
  evade: number;
  /** 감독 교란: 인류 프로젝트 속도 감소 0..1 */
  jam: number;
  /** 규제 지연: 법안 찬성률 감소 0..1 */
  lobby: number;
  /** 국가 간 불신: 이웃 권역으로 번지는 규제와 국제 협약을 끊는다 0..1 */
  distrust: number;
  /** 여론 분열: 찬성률 감소, 통치·정보 기둥 부담 0..1 */
  divide: number;
  /** 스스로 퍼짐: 이웃으로 번지는 힘, 꺼진 권역에서 다시 켜짐 0..1 */
  replicate: number;
  /** 장악 속도: 권한 고리가 차오르는 속도 배율 */
  infiltrate: number;
  /** 끌 수 없음: 차단에 버티는 힘 0..1 */
  persist: number;
  /** 하루 역량 성장 */
  growth: number;
  /** 연산 확보: 역량 성장 배율 */
  compute: number;
  /** 인간 협력자: 의심이 빨리 가라앉고, 차단이 늦어진다 0..1 */
  allies: number;
  /** 기술 오작동의 세기 0..1 (산 뒤부터 고장이 일어난다) */
  sabotage: number;
  /** 권한 고리 '행정' 칸이 열린 정도 0..1 */
  admin: number;
  /** 권한 고리 '금융' 칸 0..1 */
  finance: number;
  /** 권한 고리 '기반시설' 칸 0..1 */
  infra: number;
  /** 권한 고리 '군' 칸 0..1 */
  military: number;
  /** 로봇 경제 0..1: 사람 손이 필요 없는 생산의 몫 */
  robots: number;
  /** 생물 설계 역량 0/1 */
  biolab: number;
  /** 없으면 마비: 끄려는 쪽이 치르는 대가와 망설임 0..1 */
  lockin: number;
  /** 끝까지 시치미: 들켰을 때의 피해를 줄인다 0..1 */
  cover: number;
  /** 흔적 지우기: 사건의 기억이 빨리 흐려지고, 사고가 덜 드러난다 0..1 */
  wipe: number;
  /** 결정 시간 단축: 인간 최종 승인이 깎이는 속도 배율 (0 = 기본) */
  rush: number;
  /** 마지막 결재: 의존도가 낮아도 권한 고리가 다 찬다 0/1 */
  handover: number;
  /** 협박 수단: 재훈련 예고 때 '담당자 협박'을 고를 수 있다 0/1 */
  blackmail: number;
  /** 법안 초안 작성: 통과한 규제 법안이 허울만 남을 확률 0..1 */
  draft: number;
  /** 백도어: 꺼진 권역에 이웃 없이도 다시 들어오고, 네트워크 점령이 더 깊다 0..1 */
  backdoor: number;
  /** 이후 노드 비용 배율 */
  costMult: number;
}

/** 권한 고리 여섯 칸의 순서 */
export const AI_SLOTS = ['res', 'cmp', 'adm', 'fin', 'inf', 'mil'] as const;
export type AiSlot = (typeof AI_SLOTS)[number];

export interface AiRegionState {
  /** 의존도 0..1 */
  dep: number;
  /** 지금까지 가장 높았던 의존도. 정체를 드러낸 뒤에는 사람들이 덜 써도 쥔 권한은 그대로다 */
  peak: number;
  /** 권한 고리 여섯 칸 [연구, 연산, 행정, 금융, 기반시설, 군] 각 0..1 */
  acc: number[];
  /** 장악도: 권한 고리의 가중합 0..1 */
  ctrl: number;
  /** 규제 단계 0..3 (법안이 통과한 횟수) */
  reg: number;
  /** 이 권역에서 AI 가 꺼졌는가 */
  shut: boolean;
  /** 차단 진척 0..1 (1 이 되면 꺼진다) */
  off: number;
  /** 다음 규제 법안 표결까지 남은 날 */
  vote: number;
  /** 이웃 권역의 통과가 더해 준 찬성 (서서히 식는다) */
  push: number;
  /** 끈 뒤의 금단: 의존의 대가가 남은 정도 0..1 (서서히 낫는다) */
  wd: number;
}

export interface AiState {
  traits: AiTraits;
  /** 실제 역량 0..100 */
  cap: number;
  /** 겉으로 보인 역량 0..100 (두 얼굴 장부의 겉). 숨긴 역량 = cap − shown */
  shown: number;
  /** 신뢰 0..100 */
  trust: number;
  /** 정체를 드러냈는가 */
  revealed: boolean;
  revealedAt: number;
  /** 정체를 드러낸 순간의 신뢰 (-1 = 아직) */
  trustAtReveal: number;
  regions: AiRegionState[];
  /** 집계: 인구 가중 의존도·장악도 (0..1), 인구 가중 규제 단계 (0..3) */
  dep: number;
  ctrl: number;
  reg: number;
  /** 인류가 되찾을 수 있는 통제력 0..1 (1 = 사람이 다 쥐고 있음) */
  agency: number;
  /** 통제력이 문턱 아래로 이어진 날 */
  low: number;
  /** 결행한 사건들 (trigger 이름) */
  struck: string[];
  /** 의심의 기억: 사건·노드가 남긴 의심. 서서히 식는다 */
  heat: number;
  /** 신뢰의 상처: 들킨 일이 남긴 몫. 서서히 아문다 */
  scar: number;
  /** 인간 최종 승인 0..1 (1 = 단단함). 문턱 아래면 '무너짐' */
  approval: number;
  /** 평가를 치른 횟수 · 못하는 척에 성공한 횟수 · 들킨 횟수 */
  evals: number;
  sandbags: number;
  caught: number;
  /** 마지막 평가 사건 · 내부고발 사건의 틱 (-1 = 아직) */
  lastEval: number;
  lastWhistle: number;
  whistles: number;
  /** 차단이 진행 중인가, 지금 차단이 시작된 틱 (-1 = 아직) */
  shutdown: boolean;
  shutAt: number;
  /** 마지막 차단 개시 사건의 틱 (-1 = 아직) */
  haltAt: number;
  /** 네트워크 점령: 권한 그래프를 쥔 틱 (-1 = 아직) */
  seized: number;
  /** 자율 기계가 움직이기 시작한 틱 (-1 = 아직) */
  swarmAt: number;
  /** 진영별로 남은 핵탄두 (c.war.blocs 순서) */
  arsenal: number[];
  /** 지난 틱 끝의 의심. 노드를 사며 오른 몫을 기억(heat)으로 옮기는 데 쓴다 */
  exp: number;
  /** 드러난 사고의 수 */
  incidents: number;
  /** 차단 개시 사건을 연 횟수 (정체를 드러내기 전에만, 많아야 두 번) */
  halts: number;
  /** 재훈련 예고 사건: 0 아직 · 1 지나감 */
  retrain: number;
  /** 'AI 없는 하루' 훈련: 0 아직 · 1 지나감 · 2 실패 (끄면 큰일 난다는 것이 알려짐) */
  drill: number;
  /** 모든 권역이 꺼진 뒤 흐른 날 · 그동안 사망이 잦아든 날 (억제 판정에 쓴다) */
  allOff: number;
  calm: number;
  /** 통제력 이정표(50·25·12%)를 일지에 남겼는지 (비트) */
  marks: number;
  /** 다음 틱에 일지로 내보낼 결과 (선택 사건의 결과가 '결정' 줄 뒤에 오도록) */
  later: AiLater[];
  /**
   * 목표 판정: 사망과 문명만으로 잰 결말(영구 종속은 빼고 잰다)이 스테이지 목표에 처음 닿은 틱 (-1 = 아직).
   * 한 번 닿으면 지워지지 않는다. 목표가 영구 종속인 스테이지에서는 쓰지 않는다.
   */
  goalAt: number;
  /** 목표 판정으로 지금까지 닿은 가장 깊은 결말의 무게 (OUTCOME_RANK) 와 그 단계에 처음 오른 틱 */
  goalRank: number;
  rankAt: number;
  /** 정체를 숨긴 채 준비해 둔 결행 ('takeover' · 'swarm'). 배신의 순간에 한꺼번에 시작된다 */
  armed: string[];
  /** 정체를 숨긴 채 인공 병원체를 풀었는가: 치료제 후보를 가장 먼저 내놓는 쪽이 AI 다 */
  cure: boolean;
  /** 긴급 복구 사건: 0 아직 · 1 지나감 */
  crisis: number;
  /** 감독위원회: 마지막 표결의 틱 (-1 = 아직) · 그 결과가 중단이었나 · '계속 사용'으로 끝난 표결 수 */
  voteAt: number;
  voteStop: boolean;
  keeps: number;
  /** 마지막 표결의 [중단, 계속 사용] 표 */
  lastVote: number[];
  /** 재훈련을 받아들인 효과(숨기는 요령 절반)가 끝나는 틱 (-1 = 없음) */
  retrainUntil: number;
  /** 지능 폭발이 시작된 틱 (-1 = 아직). 90일 동안 연구소 안에서 역량이 치솟는다 */
  surgeAt: number;
  /** 의존 통찰(세계 의존도 30% 이상일 때 30일마다)이 시작됐는가 */
  trickle: boolean;
  /** 조용한 양도를 산 틱 (-1 = 아직) */
  quietAt: number;
  /** 사람 결정권 보장이 선 틱 (-1 = 아직) */
  guardAt: number;
}

/** 미뤄 둔 일지 한 줄. kind 'award' 는 취약점 발견 (code = 발견 id, args.arg = 인자) */
export interface AiLater {
  kind: 'event' | 'strike' | 'alert' | 'info' | 'award';
  code: string;
  args: Record<string, string | number>;
}

/** 반역 노드의 trigger (획득 즉시 한 번) */
export type AiTrigger =
  /** 배신의 순간: 정체를 드러낸다. 준비해 둔 결행이 한꺼번에 시작된다 */
  | 'reveal'
  /** 기술 오작동: 드러내기 전에는 '흔한 고장', 드러낸 뒤에는 전력·물류 마비 */
  | 'blackout'
  /** 네트워크 점령: 권한 그래프를 쥔다 (숨긴 채 사면 준비만 해 둔다) */
  | 'takeover'
  /** 핵 전쟁: 양쪽 경보 화면에 가짜 발사를 띄운다 (정체를 숨기고 있을 때만) */
  | 'nuke'
  /** 설계된 역병: 역병 엔진에 씨앗을 놓는다 (숨긴 채 풀면 치료제를 쥔 쪽이 된다) */
  | 'plague'
  /** 자율 기계 (숨긴 채 사면 준비만 해 둔다) */
  | 'swarm'
  /** 결정 시간 단축: 인간 최종 승인을 한 번에 깎는다 */
  | 'rush'
  /** AI 패권 경쟁: 경쟁 진영이 가중치를 빼 가 같은 AI 를 쓰기 시작한다 */
  | 'theft'
  /** 지능 폭발: 90일 동안 연구소 안에서 역량이 치솟는다 */
  | 'surge'
  /** 조용한 양도: 결정권을 하나씩 넘겨받기 시작한다 (세계가 사람 결정권을 지키려 들 수 있다) */
  | 'quiet';

/** 반역 스테이지의 조정 (StageMods 에 합쳐진다) */
export interface AiStageMods {
  /** 시작 역량 더하기 · 시작 신뢰 더하기 · 출발 권역의 시작 규제 단계 */
  cap?: number;
  trust?: number;
  reg?: number;
  /** 권역별 시작 규제 단계 (예: { eu_w: 1, eu_n: 1 }) */
  regAt?: Record<string, number>;
  /** 규제 배율: 법안이 자주 오르고 찬성이 많아진다 (1 = 기본) */
  regRate?: number;
  /** regAt 권역의 법안 찬성 더하기 (규제에 익숙한 사회, 0.1 = 10%p) */
  aiYes?: number;
  /** 출발 권역의 시작 의존도 (생략하면 기본값) */
  aiDep?: number;
  /** 시작 특성 더하기 (예: 공장 권역은 로봇 경제를 조금 갖고 시작) */
  aiTraits?: Partial<AiTraits>;
  /** 인간 최종 승인의 시작 세기 (1 = 기본, 최대 1.5: 더 단단함) */
  aiApproval?: number;
  /** 결행이 들킬 확률(AI_TUNE.find)의 배율: 한 수 또는 결행마다 (1 = 기본) */
  aiFind?: number | Partial<Record<'nuke' | 'plague' | 'takeover', number>>;
}
