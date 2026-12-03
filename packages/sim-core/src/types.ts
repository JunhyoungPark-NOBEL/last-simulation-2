/**
 * 《라스트시뮬레이션》 시뮬레이션 코어 — 공용 타입.
 *
 * 규칙: World(실행 상태)는 전부 JSON 으로 직렬화할 수 있어야 한다.
 *       Content(정적 데이터)는 상태에 넣지 않고 매 호출에 인자로 넘긴다.
 */

// ───────── 세계 모델 ─────────

export const PILLAR_IDS = ['food', 'energy', 'health', 'gov', 'info', 'logi', 'eco'] as const;
/** 일곱 기둥: 식량·에너지·보건·통치·정보·물류·생태 */
export type PillarId = (typeof PILLAR_IDS)[number];
export type Pillars = Record<PillarId, number>;

export type Income = 'high' | 'mid' | 'low';
export type Climate = 'cold' | 'temperate' | 'arid' | 'tropical';
export type LinkKind = 'land' | 'sea' | 'air';

export interface RegionDef {
  id: string;
  name: string;
  lat: number;
  lon: number;
  /** 인구 (명) */
  pop: number;
  income: Income;
  climate: Climate;
  /** 도시화율 0..1 */
  urban: number;
  /** 이동·교역 허브 지수 0..1 */
  hub: number;
  /** 과학 역량 0..1 */
  science: number;
  /** 식량 수입 의존도 0..1 */
  importDep: number;
  hemisphere: 'N' | 'S';
}

export interface LinkDef {
  a: string;
  b: string;
  kind: LinkKind;
  /** 연결 강도 0..1 */
  w: number;
}

export interface RefugeDef {
  id: string;
  name: string;
  lat: number;
  lon: number;
  pop: number;
  /** 격리 수준 1(느슨) ~ 4(거의 닿지 않음) */
  isolation: 1 | 2 | 3 | 4;
  /** 자급률 0..1 */
  selfSufficiency: number;
  /** 가장 가까운 권역 (유입·보급의 출처) */
  near: string;
  /** near 권역의 보급에 의존하는가 */
  supplied: boolean;
  /** 문명 재건에 필요한 지식·설비를 지녔는가 */
  knowledge: boolean;
  note: string;
}

// ───────── 난이도: 세계 준비도 ─────────

export type PrepId = 'complacent' | 'current' | 'awakened' | 'fortress';

export interface PrepDef {
  id: PrepId;
  name: string;
  blurb: string;
  /** 예방층: 감시·조기 탐지 역량 (소득별) */
  prevent: Record<Income, number>;
  /** 대응층: 개입이 실제로 줄일 수 있는 전파의 상한 (소득별) */
  respond: Record<Income, number>;
  /** 회복력층: 기둥 연쇄 완충과 복구 속도 (소득별) */
  resilience: Record<Income, number>;
  detection: number;
  coordination: number;
  projectSpeed: number;
  /** 분기 토큰 수 */
  tokens: number;
  rewardMult: number;
  /** 취약점 하나가 주는 통찰의 배율. 단단한 세계일수록 뚫린 자리 하나가 더 많은 것을 알려 준다. (기본 1) */
  insightMult?: number;
}

// ───────── 생물 계열 ─────────

export interface BioTraits {
  /** 가상 연구 모형의 관측 주기당 추가 통찰 */
  studyBonus: number;
  /** 하루 전파율 */
  beta: number;
  /** 기본 치명률 (감염자 중 사망 비율) */
  ifr: number;
  ifrMult: number;
  latentDays: number;
  infectiousDays: number;
  /** 무증상 비율 */
  asym: number;
  /** 긴 잠복기로 가려지는 비율 */
  incubHide: number;
  /** 거리두기를 무력화하는 정도 */
  aerosol: number;
  envPersist: number;
  coldAdapt: number;
  tropicAdapt: number;
  drift: number;
  /** 하루 면역 소실률 */
  waning: number;
  delayed: number;
  /** 회복자 중 만성 후유 비율 */
  chronic: number;
  healthLoad: number;
  hcwAttrition: number;
  /** 식량 기둥 직접 타격 */
  crop: number;
  /** 피난처 도달 수준 (격리 수준 이하까지 닿는다) */
  reach: number;
  mimic: number;
  diagEvasion: number;
  fatigueBoost: number;
  misinfo: number;
  govCascade: number;
  supplyCascade: number;
  /** 이후 노드 비용 배율 */
  costMult: number;
  reservoir: number;
}

export type TraitKey = keyof BioTraits;

// ───────── 위협 계열 ─────────

/**
 * 멸망 설계의 세 계열. 셋 다 인공지능이 멸망에 기여하는 길이지만, 노는 법이 전혀 다르다.
 *  bio  역병 — AI 가 설계를 도운 병원체가 사람 사이로 번진다 (확산)
 *  ai   반역 — AI 자신이 신뢰를 쌓고, 규제를 막고, 때가 오면 등을 돌린다 (잠입)
 *  war  전쟁 — AI 군비 경쟁이 위기를 기계의 속도로 끌어올린다 (확전)
 */
export type Family = 'bio' | 'ai' | 'war';
export const FAMILIES: Family[] = ['bio', 'ai', 'war'];

/**
 * 결말: 무슨 일이 일어났는가. (토비 오드의 실존적 재앙 분류를 따른다)
 *  contained 억제 · catastrophe 대재앙(사망 10% 이상) · collapse 문명 붕괴(권역 4분의 3)
 *  unrecoverable 회복 불능 붕괴 · extinction 멸종 · subjugation 영구 종속(인류는 살아 있으나 통제권을 잃음)
 */
export type Outcome = 'contained' | 'catastrophe' | 'collapse' | 'unrecoverable' | 'extinction' | 'subjugation';
export const OUTCOMES: Outcome[] = ['contained', 'catastrophe', 'collapse', 'unrecoverable', 'extinction', 'subjugation'];
/** 결말의 무게. 멸종과 영구 종속은 같은 꼭대기다 */
export const OUTCOME_RANK: Record<Outcome, number> = {
  contained: 0,
  catastrophe: 1,
  collapse: 2,
  unrecoverable: 3,
  extinction: 4,
  subjugation: 4,
};

/**
 * 등급: 얼마나 잘 해냈는가. 달성 점수 0~10,000 을 여섯 구간으로 나눈다 (D · C · B · A · S · S′).
 * 위쪽 세 등급에는 결말 관문이 있다: 점수만으로는 넘을 수 없고, 그만한 결말에 닿아야 한다.
 * 'SP' 는 S′ (화면 표기는 BAND_LABEL).
 */
export type Band = 'D' | 'C' | 'B' | 'A' | 'S' | 'SP';
export const BANDS: Band[] = ['D', 'C', 'B', 'A', 'S', 'SP'];
export const BAND_LABEL: Record<Band, string> = { D: 'D', C: 'C', B: 'B', A: 'A', S: 'S', SP: 'S′' };
/** 구간의 아래 끝 (점수) */
export const BAND_FLOOR: Record<Band, number> = { D: 0, C: 3000, B: 5000, A: 6500, S: 8000, SP: 9000 };
/** 등급 관문: 이 등급을 받으려면 닿아야 하는 최소 결말 (없으면 점수만 본다) */
export const BAND_GATE: Record<Band, Outcome | null> = {
  D: null,
  C: null,
  B: 'catastrophe',
  A: 'collapse',
  S: 'unrecoverable',
  SP: 'extinction',
};
/** S′ 의 추가 관문: 개연성이 이 이상이어야 한다 */
export const SP_PLAUS = 60;

/** 예전 판정 기호. 살아남기의 피해 규모 표기에 아직 쓴다 */
export type Grade = 'D' | 'C' | 'B' | 'A' | 'S';
export const GRADE_RANK: Record<Grade, number> = { D: 0, C: 1, B: 2, A: 3, S: 4 };

export type Branch =
  | 'research'
  // 역병
  | 'origin'
  | 'spread'
  | 'terminal'
  | 'conceal'
  | 'cascade'
  // 반역 (인지 · 기만 · 확산 · 장악 · 공작 · 결행)
  | 'cog'
  | 'dec'
  | 'pro'
  | 'lev'
  | 'env'
  | 'act'
  // 전쟁 (경쟁 · 자동화 · 오인 · 도발 · 확전 · 여파)
  | 'race'
  | 'auto'
  | 'fog'
  | 'prov'
  | 'esc'
  | 'after';
export type Tier = 1 | 2 | 3 | 4;

export interface NodeEffect {
  /** 계열의 특성 이름 (역병: BioTraits, 반역: AiTraits, 전쟁: WarTraits) */
  trait: string;
  op: 'add' | 'mul' | 'set';
  value: number;
}

/** 획득 즉시 한 번 일어나는 사건 */
export type Trigger =
  // 역병
  | 'multiSeed'
  // 반역 (aiTypes.ts) · 전쟁 (warTypes.ts)
  | AiTrigger
  | WarTrigger;

/**
 * 노드의 현실성 배지 — 이 일이 현실에서 어디까지 보였나.
 *  case 현실 사건 · lab 실험실 입증 · partial 부분 증거 · hypo 가설
 */
export type Reality = 'case' | 'lab' | 'partial' | 'hypo';

export interface NodeDef {
  researchStep?: 'benchmark' | 'adoption' | 'piece' | 'variant';
  id: string;
  /** 계열 (생략하면 역병) */
  family?: Family;
  /** 기획서 표기 (예: B-S1) */
  code: string;
  name: string;
  branch: Branch;
  tier: Tier;
  cost: number;
  /** 발원 노드(시작 선택)인가 — 구매 불가 */
  isOrigin?: boolean;
  requires?: string[];
  requiresAny?: string[];
  excludes?: string[];
  /** 지정된 발원에서만 열린다 */
  origins?: string[];
  /** 반역: 이 역량에 닿아야 열린다 */
  minCap?: number;
  /** 반역: 정체를 드러내기 전에만(false) / 드러낸 뒤에만(true) 살 수 있다 */
  revealed?: boolean;
  /** 전쟁: 사다리가 이 단 이상이어야 열린다 */
  minRung?: number;
  effects: NodeEffect[];
  /** 획득 즉시 오르는 노출 (반역에서는 의심) */
  exposure?: number;
  /** 획득 시 깎이는 개연성 */
  plausibility?: number;
  /** 획득 즉시 한 번 실행되는 사건 */
  trigger?: Trigger;
  /** 인과 문장 (간선 설명) */
  causal: string;
  desc: string;
  /** 인류 쪽의 맞대응 — 현실에서 진행 중인 대비 */
  counter: string;
  /** 현실의 근거 한 줄 (문헌·사건). 도감에 싣는다 */
  basis?: string;
  /** 현실성 배지 (반역·전쟁 노드는 반드시) */
  reality?: Reality;
  /** 인과 그래프 격자 좌표 [열, 행] */
  pos: [number, number];
}

export interface OriginDef {
  /** 대응하는 발원 노드 id 와 같다 */
  id: string;
  /** 계열 (생략하면 역병) */
  family?: Family;
  name: string;
  scenario: string;
  desc: string;
  /** 계열 특성의 시작값 (역병: BioTraits, 반역: AiTraits, 전쟁: WarTraits 의 일부) */
  traits: Record<string, number>;
  /** 시작 감염자 수 */
  seed: number;
  /** 시작 개연성 */
  plausBase: number;
  /** 이 시나리오의 목표 등급 */
  goal: Grade;
  /** 계열별 현실 상한 — 이 등급을 넘기면 '공상'으로 감점 */
  cap: Grade;
  /** 발원 권역에 필요한 최소 과학 역량 */
  minScience: number;
}

/**
 * 스테이지 = 계열 × 출발 권역. 출발지마다 공략법이 크게 갈리도록 고른다.
 * 같은 계열 안에서는 쉬운 것부터 차례로 열린다.
 */
export interface StageDef {
  id: string;
  family: Family;
  /** 계열 안의 순서 (1부터) */
  order: number;
  /** 출발 권역 */
  region: string;
  /** 발원 (역병: O1~O3, 반역·전쟁: 계열의 시작 노드) */
  origin: string;
  /** 짧은 제목 (예: 「느린 불씨」) */
  title: string;
  /** 공략의 핵심 한두 문장 */
  concept: string;
  /** 펼쳤을 때 보이는 긴 공략 설명 (없어도 된다) */
  detail?: string;
  /** 출발지의 특징 (화면에 짧게) */
  traits: string[];
  /** 깨려면 닿아야 할 결말 */
  goal: Outcome;
  /** 난이도 별 (1~5): 같은 준비도에서의 상대 난이도 */
  stars: number;
  /** 이 스테이지만의 조정 */
  mods?: StageMods;
}

export interface StageMods extends AiStageMods, WarStageMods {
  /** 시작 통찰 더하기 */
  insight?: number;
  /** 시작 감염자 배율 (역병) */
  seed?: number;
  /** 인류 프로젝트 속도 배율 */
  projectSpeed?: number;
  /** 감시 배율 */
  detection?: number;
  /** 사회적 신뢰 배율 (역병): 모든 권역의 순응과 접종 의향에 곱한다. 1 = 기본 */
  publicTrust?: number;
  /** 관측 기간 (일) */
  horizon?: number;
  /** 시작 경보 단계 (보스 스테이지: 처음부터 경계 중) */
  alert?: AlertLevel;
  /** 시작 개연성 (생략하면 발원의 값) */
  plaus?: number;
}

export type DefenseLayer = 'prevent' | 'respond' | 'resilience';

export interface ProjectDef {
  id: string;
  name: string;
  layer: DefenseLayer;
  work: number;
  minAlert: AlertLevel;
  requires?: string[];
  desc: string;
}

export interface DiscoveryDef {
  /** 기본 id. 실제 발견 id 는 `id` 또는 `id:인자` */
  id: string;
  title: string;
  text: string;
  reward: number;
  /** 갈래: 확산 · 탐지 · 연쇄 · 대응 · 피난처 · 피해 · 감독(평가·규제) · 통제(권한·차단) · 확전 */
  cat: 'spread' | 'detect' | 'cascade' | 'response' | 'refuge' | 'toll' | 'oversight' | 'control' | 'escalation';
  /** 살아남기 모드에서 이 취약점이 여는 방어 연구 (예고) */
  defense: string;
}

export interface FamilyContent {
  origins: OriginDef[];
  nodes: NodeDef[];
  projects: ProjectDef[];
}

/** 전쟁 계열의 진영 (실존 국가 대신 가상의 연합) */
export interface BlocDef {
  id: string;
  name: string;
  regions: string[];
  /** 핵탄두 (게임 단위) */
  arsenal: number;
}

/** 전쟁 계열의 불씨: 두 진영이 맞닿아 위기가 터지는 권역 */
export interface FlashpointDef {
  /** 진영 id 두 개 (순서 무관) */
  a: string;
  b: string;
  region: string;
}

export interface Content {
  regions: RegionDef[];
  links: LinkDef[];
  refuges: RefugeDef[];
  preps: Record<PrepId, PrepDef>;
  bio: FamilyContent;
  ai: FamilyContent;
  war: FamilyContent & { blocs: BlocDef[]; flashpoints: FlashpointDef[] };
  discoveries: DiscoveryDef[];
  stages: StageDef[];
}

// ───────── 반역 · 전쟁 계열 (각 계열 파일이 정의한다) ─────────

import type { AiState } from './aiTypes';
import type { WarState } from './warTypes';
import type { AiStageMods, AiTrigger } from './aiTypes';
import type { WarStageMods, WarTrigger } from './warTypes';
export type * from './aiTypes';
export type * from './warTypes';

/** 핵 사용의 흔적 (전쟁·반역이 함께 쓴다) */
export interface NukeState {
  /** 터진 탄두 수 */
  detonations: number;
  /** 성층권 그을음 (Tg): 핵겨울의 세기 */
  soot: number;
  /** 지금 겨울의 세기 0..1 (그을음을 늦게 따라간다) */
  winter: number;
  /** 첫 사용 틱 */
  firstAt: number;
}

// ───────── 실행 상태 ─────────

export type AlertLevel = 0 | 1 | 2 | 3 | 4;
export type Phase = 1 | 2 | 3 | 4;

export interface RunConfig {
  seed: number;
  prep: PrepId;
  originId: string;
  startRegion: string;
  /** 계열 (생략하면 역병) */
  family?: Family;
  /** 스테이지 id (있으면 그 스테이지의 조정과 목표를 쓴다) */
  stage?: string;
  /** 관측 기간 (틱 = 일). 생략하면 기본값 */
  horizon?: number;
}

export interface RegionState {
  id: string;
  pop0: number;
  /** 감수성 / 잠복 / 감염 / 말기 / 회복 / 접종 */
  S: number;
  E: number;
  I: number;
  L: number;
  R: number;
  V: number;
  /** 만성 후유 인원 (회복자의 부분집합) */
  C: number;
  deadDisease: number;
  deadCollapse: number;
  /** 공격(전쟁·핵·기계)으로 죽은 사람 */
  deadStrike: number;
  cumInf: number;
  /** 첫 유입 틱 (-1 = 아직) */
  seededAt: number;
  /** 오늘의 병사 / 붕괴사 */
  dToday: number;
  cToday: number;
  pillars: Pillars;
  base: Pillars;
  stress: Pillars;
  /** 기둥별 경고 수준 0 정상 / 1 위태 / 2 붕괴 */
  warn: Pillars;
  civ: number;
  collapsed: boolean;
  fatigue: number;
  compliance: number;
  distancing: number;
  /** 실제 전파 억제율 */
  mitigation: number;
  border: number;
  /** 드러난 감염자 수 */
  visI: number;
  hcwBurn: number;
  overload: number;
  /** 숙주 소진 계수 (1 = 영향 없음) */
  exhaust: number;
  peakI: number;
  wave: number;
  wavePeak: number;
  /** 역병: 이 권역이 지금 거는 방역 단계 (0~4). 올릴 때는 함께, 풀 때는 권역마다 따로 (옛 저장에는 없을 수 있다) */
  measureLevel: number;
  /** 역병: 걸린 조치보다 상황이 가벼운 날이 이어진 일수. 30일이 차면 한 단계 푼다 */
  calmDays: number;
}

export interface RefugeState {
  id: string;
  pop: number;
  infected: boolean;
  infectedAt: number;
  cut: boolean;
}

export type ProjectStatus = 'hidden' | 'locked' | 'active' | 'done' | 'blocked';

export interface ProjectState {
  id: string;
  progress: number;
  /** 완료에 필요한 작업량 (노드 효과로 늘어날 수 있다) */
  need: number;
  status: ProjectStatus;
  startedAt: number;
  doneAt: number;
  /** 직전 틱의 진척 속도 */
  rate: number;
}

export interface HumanityState {
  identified: boolean;
  diagnostics: boolean;
  therapy: boolean;
  vaccine: boolean;
  vaccineEff: number;
  supplyPlan: boolean;
  refugeSealed: boolean;
  eradication: boolean;
  driftCount: number;
  variantPending: boolean;
  /** 첫 보고를 덮으면 이 틱 전까지 경보가 오르지 않는다 (-1 = 없음, 옛 저장에는 없을 수 있다) */
  alertHold: number;
  /** 첫 보고 사건이 열린 틱 (-1 = 아직) */
  reportAt: number;
  /** 어느 권역이든 처음으로 봉쇄를 푼 틱 (-1 = 아직) */
  liftAt: number;
}

export type LogKind =
  | 'info'
  | 'alert'
  | 'discovery'
  | 'project'
  | 'pillar'
  | 'node'
  | 'refuge'
  | 'end'
  /** 반역·전쟁: 결행·공격·위기 같은 큰 사건 */
  | 'strike'
  /** 선택 사건의 결과 */
  | 'event';

/** 선택 사건의 한 선택지 */
export interface EventChoice {
  id: string;
  /** 버튼 글 (짧게) */
  label: string;
  /** 무엇이 일어나는지 한 줄 */
  hint: string;
  /** 이 선택에 드는 통찰 (없으면 0) */
  cost?: number;
}

/**
 * 판을 멈추고 플레이어에게 묻는 사건 (예: 반역의 '안전 평가', 전쟁의 '페트로프의 순간').
 * 걸려 있는 동안 step() 은 시간을 넘기지 않는다. choose() 로 고르면 풀린다.
 */
export interface PendingEvent {
  /** 사건 종류 (계열이 정한다. 예: 'eval', 'petrov') */
  kind: string;
  at: number;
  args: Record<string, string | number>;
  choices: EventChoice[];
}

/** 선택 사건의 화면 문장 (content 의 계열 문장 파일이 만든다) */
export interface EventText {
  title: string;
  /** 본문 (두세 문장, 존댓말) */
  body: string;
  /** 크게 보일 짧은 수치 (예: "겉 31 · 실제 58"). 없으면 생략 */
  figure?: string;
}

export interface LogEntry {
  t: number;
  kind: LogKind;
  code: string;
  args: Record<string, string | number>;
}

export interface HistoryPoint {
  t: number;
  active: number;
  cum: number;
  dead: number;
  alive: number;
  civ: number;
  exposure: number;
  /** 계열 고유 지표 (반역: [의존도, 장악도, 신뢰, 역량] · 전쟁: [최고 긴장, 사다리 단, 그을음]) */
  fam?: number[];
}

/**
 * 판이 끝난 이유.
 *  horizon 관측 기간 끝 · extinct 남은 사람 없음 · burnout 병원체 소멸 · called 판정 요청
 *  contained AI 가 모든 권역에서 꺼짐 · subjugated 인류가 통제권을 영영 잃음 · peace 위기가 가라앉음
 */
export type EndReason = 'horizon' | 'extinct' | 'burnout' | 'called' | 'contained' | 'subjugated' | 'peace';

export interface WorldStats {
  pop0: number;
  refugePop0: number;
  alive: number;
  dead: number;
  cumInf: number;
  active: number;
  visCases: number;
  /** 최근 드러난 사망 (감쇠 누적) */
  visDeaths: number;
  deathsToday: number;
  tradeHealth: number;
  civ: number;
  collapsedRegions: number;
  seededRegions: number;
  exhaustion: number;
  science: number;
  refugeAlive: number;
}

/** 역병 연구가 실제 구매와 정산에서 만든 통찰 차이. */
export interface ResearchInsight {
  saved: number;
  income: number;
}

export interface World {
  v: 2;
  cfg: RunConfig & { horizon: number; family: Family };
  tick: number;
  /** 시드 난수 상태 */
  rng: number;
  insight: number;
  insightEarned: number;
  /** 배율 때문에 생긴 통찰의 소수 부분 (다음 발견으로 넘긴다) */
  insightCarry: number;
  insightSpent: number;
  researchInsight?: ResearchInsight;
  exposure: number;
  alert: AlertLevel;
  /** 각 경보 단계에 처음 도달한 틱 (-1 = 아직) */
  alertAt: number[];
  plausibility: number;
  t4Count: number;
  phase: Phase;
  owned: string[];
  traits: BioTraits;
  regions: RegionState[];
  refuges: RefugeState[];
  projects: ProjectState[];
  hum: HumanityState;
  /** 발견한 취약점: id → 발견 틱 */
  found: Record<string, number>;
  log: LogEntry[];
  history: HistoryPoint[];
  stats: WorldStats;
  /** 감염 없는 날이 이어진 일수 */
  quiet: number;
  ended: null | { reason: EndReason; tick: number };
  /** 되감기를 쓴 횟수 (점수에서 덜어 낸다) */
  rewinds: number;
  /** 결말 단계에 처음 닿은 틱: [대재앙, 문명 붕괴, 회복 불능, 멸종·종속] (-1 = 아직) */
  reached: number[];
  /** 반역 계열 상태 */
  ai?: AiState;
  /** 전쟁 계열 상태 */
  war?: WarState;
  nuke: NukeState;
  /** 플레이어의 선택을 기다리는 사건 (없으면 null) */
  event: PendingEvent | null;
}

// ───────── 판정 ─────────

/**
 * 달성 점수의 한 줄. 모두 더한다 (만점 10,000).
 *  outcome 결말 4,000 · unique 계열 고유 2,000 · plaus 개연성 1,500 · speed 속도 1,500 · found 드러난 빈틈 1,000
 *  rewind 되감기 감점 (음수)
 */
export interface ScorePart {
  key: 'outcome' | 'unique' | 'plaus' | 'speed' | 'found' | 'rewind';
  value: number;
  max: number;
  /** 화면에 덧붙일 근거 (예: 'D+412', '214일', '87%') */
  note: string;
}

export interface Verdict {
  outcome: Outcome;
  /** 예전 판정 기호 (결말을 D~S 로 옮긴 것) */
  grade: Grade;
  /** 달성 점수 0..10,000 */
  score: number;
  band: Band;
  parts: ScorePart[];
  /** 점수만 본 등급 (관문 때문에 band 가 이보다 낮을 수 있다) */
  rawBand: Band;
  /**
   * 다음 등급과 거기까지 남은 점수 (S′ 면 null).
   * gate 가 있으면 점수와 별개로 그 결말에 닿아야 한다. plaus 가 있으면 개연성도 그만큼 필요하다.
   */
  next: { band: Band; need: number; gate: Outcome | null; plaus: number | null } | null;
  /** 스테이지 목표 결말과 그것을 이뤘는가 */
  goal: Outcome;
  cleared: boolean;
  deadFrac: number;
  aliveFrac: number;
  collapsedFrac: number;
  recoverability: number;
  viableRefuges: number;
  /** 반역: 인류에게 남은 통제력 0..1 */
  agency: number;
  reason: EndReason | 'running';
  tick: number;
}
