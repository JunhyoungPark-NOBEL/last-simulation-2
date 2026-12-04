import type { FacilityFamilyId, GuardianId, ThreatTraitId } from '@lr/defense';
import type { Band, PrepId } from '@lr/sim-core';

/**
 * 성장 체계의 자료형.
 * 상태(MetaState)는 JSON 으로 그대로 저장된다 (앱이 localStorage 'ls2.meta' 에 둔다).
 */

// ───────── 등급 ─────────

/** 0 일반 · 1 고급 · 2 희귀 · 3 영웅 · 4 전설 · 5 신화 */
export type GradeIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type GradeId = 'common' | 'uncommon' | 'rare' | 'epic' | 'legend' | 'myth';
export interface GradeDef {
  index: GradeIndex;
  id: GradeId;
  name: string;
  /** 글자·테두리 색. 어두운 화면과 밝은 화면에서 각각 읽히는 값 */
  color: { dark: string; light: string };
}

// ───────── 이름표 ─────────

export type SlotId = 'detect' | 'block' | 'respond' | 'recover' | 'comm' | 'command';
export type ItemFamily = 'gear' | 'scientist' | 'leader';
export type ScientistId = GuardianId;
export type LeaderId =
  | 'president'
  | 'premier'
  | 'spokesperson'
  | 'speaker'
  | 'secretaryGeneral'
  | 'chair'
  | 'aiOversight'
  | 'disasterChief';
export type CharId = ScientistId | LeaderId;
/** 방어선(packages/defense)의 LEADER_EFFECTS id */
export type LeaderEffectRef =
  | 'emergencyOrder'
  | 'budgetSurge'
  | 'trustSurge'
  | 'fastTrack'
  | 'globalSlow'
  | 'rally'
  | 'aiAudit'
  | 'relief';
export type CurrencyId = 'funds' | 'plans' | 'notes' | 'ticket' | 'special';
export type BoxId = 'gear' | 'people' | 'special';

/** 물건 그림 (화면이 SVG 로 그린다). 16개로 고정 */
export type IconKey =
  | 'sensor'
  | 'scope'
  | 'satellite'
  | 'lab'
  | 'shield'
  | 'gate'
  | 'network'
  | 'filter'
  | 'medkit'
  | 'vial'
  | 'shelter'
  | 'generator'
  | 'radio'
  | 'command'
  | 'person'
  | 'seal';
/** 재화 그림 */
export type CurrencyIcon = 'coin' | 'blueprint' | 'book' | 'medal' | 'ticket' | 'shard' | 'box' | 'token';

// ───────── 효과 ─────────

export type Fam = FacilityFamilyId;
export type Trait = ThreatTraitId;

/**
 * 방어선 강화 하나. v 는 비율(0.03 = 3%)이고, budget0 · trust0 · cardSlots 만 그대로의 수다.
 * 줄이는 효과(cost · normCost · leak · dependency · …Cooldown · …Recover)도 v 는 양수로 적는다 (줄이는 양).
 * 모든 효과는 좋아지는 방향뿐이다 — 그래서 무엇을 올려도 강화가 줄지 않는다.
 */
export type Mod =
  | { k: 'power'; fam: Fam | 'all'; v: number }
  | { k: 'range'; fam: Fam | 'all'; v: number }
  | { k: 'rate'; v: number }
  | { k: 'cost'; v: number }
  | { k: 'budget0'; v: number }
  | { k: 'income'; v: number }
  | { k: 'trust0'; v: number }
  | { k: 'trust'; v: number }
  | { k: 'normCost'; v: number }
  | { k: 'leak'; v: number }
  | { k: 'vs'; trait: Trait; v: number }
  | { k: 'dependency'; v: number }
  | { k: 'cardSlots'; v: number }
  /** 모든 수호자 */
  | { k: 'gPower'; v: number }
  | { k: 'gCooldown'; v: number }
  | { k: 'gRecover'; v: number }
  | { k: 'leaderPower'; v: number }
  /** 그 과학자 자신 (출전했을 때) */
  | { k: 'selfPower'; v: number }
  | { k: 'selfCooldown'; v: number }
  | { k: 'selfRecover'; v: number };

// ───────── 정의 ─────────

export interface SlotDef {
  id: SlotId;
  name: string;
  /** 주 능력치 이름 */
  main: string;
  /** 주 능력치가 깎는 쪽이면 true (통신: 신뢰 손실 −) */
  minus: boolean;
  /** 주 능력치 배율: 위력 칸 1, 통신·지휘 0.4 */
  k: number;
  icon: IconKey;
  /** 이 칸이 받쳐 주는 것 (한 줄) */
  role: string;
}

export interface GearEffect {
  /** 이 등급에서 mod의 전체 수치에 도달한다. */
  unlock: 3 | 4 | 5;
  mod: Mod;
  /** 지원 장비를 처음 장착할 때부터 적용되는 몫 */
  starting?: number;
}

export interface GearDef {
  id: string;
  slot: SlotId;
  name: string;
  icon: IconKey;
  blurb: string;
  effects: [GearEffect, GearEffect, GearEffect];
}

export interface StarEffect {
  /** 이 별부터 켜진다 */
  stars: 2 | 3 | 4 | 5;
  /** 보유: 갖고만 있어도 / 출전: 그 과학자가 방어선에 나갈 때 */
  scope: 'owned' | 'deployed';
  mod: Mod;
}

export interface ScientistDef {
  id: ScientistId;
  /** 이름 (서윤) */
  person: string;
  /** 직업 (역학자) */
  role: string;
  /** 분야 (생물 위험) */
  field: string;
  grade: 2 | 3 | 4;
  icon: IconKey;
  blurb: string;
  effects: StarEffect[];
}

export interface LeaderDef {
  id: LeaderId;
  /** 직함이 곧 이름이다 (가상의 직함, 실존 인물이 아니다) */
  name: string;
  grade: 2 | 3 | 4;
  icon: IconKey;
  blurb: string;
  ability: LeaderEffectRef;
  abilityName: string;
  abilityDesc: string;
  /** 지도자 효과: 별 1~5 의 값 */
  passive: { mod: Mod; byStars: [number, number, number, number, number] };
  /** 별 3부터 더해지는 효과 */
  extra: Mod;
}

export interface CurrencyDef {
  id: CurrencyId | 'shard' | 'mileage' | 'premium';
  name: string;
  short: string;
  desc: string;
  icon: CurrencyIcon;
  /** 지갑에 보이는 재화인가 (조각·마일리지는 인물·상자에 붙어 있다) */
  wallet: boolean;
}

export interface Cost<C extends CurrencyId | 'premium' = CurrencyId> {
  currency: C;
  amount: number;
}

/** 보급 상자의 한 칸: 이 등급에서 이 무리가 나올 확률 (백만분율). 무리 안의 물건은 모두 같은 확률이다 */
export interface PoolDef {
  family: 'gear' | 'char';
  ids: string[];
  ppm: number;
}
export interface OddsRow {
  grade: GradeIndex;
  pools: PoolDef[];
}

export interface BoxDef {
  id: BoxId;
  name: string;
  blurb: string;
  cost1: Cost;
  cost10: Cost;
  /** 기금으로 직접 열 때의 가격 */
  alt1: Cost<'premium'>;
  alt10: Cost<'premium'>;
  rows: OddsRow[];
  /** 10회 보급이면 이 등급 이상이 하나는 꼭 나온다 */
  guarantee10Grade: GradeIndex;
  /** 천장: 이 횟수 안에 이 등급 이상이 꼭 나온다 (보이는 계수기) */
  pity: { grade: GradeIndex; every: number }[];
  /** 마일리지: 한 번 열 때마다 per 만큼 쌓이고, cost 를 모으면 이 등급의 물건 하나를 골라 받는다 */
  spark: { per: number; cost: number; grade: GradeIndex };
}

// ───────── 상태 ─────────

export interface GearItem {
  uid: string;
  def: string;
  grade: GradeIndex;
  level: number;
  locked?: boolean;
}

export interface CharState {
  owned: boolean;
  /** 0 = 아직 없음, 1..5 */
  stars: number;
  /** 0 = 아직 없음 */
  level: number;
  shards: number;
}

export interface BoxState {
  /** 마지막 영웅 이상 뒤로 연 횟수 */
  epic: number;
  /** 마지막 전설 이상 뒤로 연 횟수 */
  legend: number;
  mileage: number;
  pulls: number;
}

export interface PullRecord {
  /** 몇 번째 보급인가 (전체 누계, 1부터) */
  n: number;
  box: BoxId;
  grade: GradeIndex;
  family: ItemFamily;
  def: string;
  pity: boolean;
}

export interface PremiumBuckets {
  test: number;
  bonus: number;
  paid: number;
}

export interface ShopLog {
  no: string;
  kind: 'buy' | 'spend';
  product: string;
  mode: 'test' | 'play';
  priceKrw?: number;
  premium: number;
  grants: { id: CurrencyId | 'premium'; amount: number }[];
  time: number;
}

export interface ShopState {
  premium: PremiumBuckets;
  owned: Record<string, { mode: 'test' | 'play'; time: number }>;
  day: string;
  today: Record<string, number>;
  log: ShopLog[];
  nextTest: number;
  nextSpend: number;
  unlocked: string[];
  fresh: string[];
  account: string;
}

export interface MetaState {
  v: number;
  playerXp: number;
  seed: number;
  rng: number;
  nextUid: number;
  wallet: Record<CurrencyId, number>;
  shop: ShopState;
  gear: GearItem[];
  sci: Record<ScientistId, CharState>;
  ldr: Record<LeaderId, CharState>;
  /** 칸마다 장착한 장비 uid */
  equip: Record<SlotId, string | null>;
  /** 출전시킬 과학자 (최대 둘). 비면 방어선이 장의 기본값을 쓴다 */
  guardians: ScientistId[];
  leader: LeaderId | null;
  boxes: Record<BoxId, BoxState>;
  /** 본 적 있는 장비와 그 최고 등급 (도감) */
  seen: Record<string, GradeIndex>;
  /** 한 번만 받는 보상의 장부 */
  claimed: Record<string, 1>;
  /** 살아남기 레벨의 최고 별: 키 'n:c1-03' · 'h:c1-03' */
  stars: Record<string, { c: number; i: number; s: number }>;
  /** 멸망 설계의 최고 등급: 키 'bio-1:current' → BANDS 의 순번 */
  bands: Record<string, number>;
  /** 이미 보상을 준 판 (runId) */
  runs: string[];
  /** 보급 기록 (최근 100회, 오래된 것부터) */
  history: PullRecord[];
  stats: { pulls: number; merges: number; levelUps: number; wins: number; runs: number; found: number };
}

// ───────── 명령의 결과 ─────────

export type FailCode =
  | 'NOT_FOUND'
  | 'NO_FUNDS'
  | 'MAXED'
  | 'BAD_INPUT'
  | 'NOT_OWNED'
  | 'NO_MATERIAL'
  | 'LOCKED'
  | 'EQUIPPED'
  | 'RULE';

export interface Fail {
  ok: false;
  code: FailCode;
  /** 화면에 그대로 띄울 한 문장 */
  reason: string;
}

/** 모든 명령은 새 상태를 돌려준다. 받은 상태는 건드리지 않는다. 실패하면 이유만 돌려준다 */
export type Cmd<T = object> = ({ ok: true; state: MetaState } & T) | Fail;

// ───────── 화면용 자료 ─────────

export interface CostLine<C extends CurrencyId | 'premium' = CurrencyId> {
  currency: C;
  name: string;
  icon: CurrencyIcon;
  need: number;
  have: number;
}

export interface EffectView {
  text: string;
  /** 장비: 이 등급부터 (없으면 null) */
  unlockGrade: GradeIndex | null;
  /** 과학자·지도자: 이 별부터 (없으면 null) */
  unlockStars: number | null;
  /** '영웅 등급부터' · '★3부터' · '' */
  unlockLabel: string;
  /** 장착: 장비를 끼면 / 보유: 갖고 있으면 / 출전: 방어선에 나가면 / 지도자: 지도자로 세우면 */
  scope: 'equipped' | 'owned' | 'deployed' | 'leader';
  active: boolean;
}

export interface MainStat {
  label: string;
  /** 퍼센트 값 (예: 14.2 → '+14.2%', 통신은 음수로 '−14.2%') */
  value: number;
  unit: '%';
  text: string;
}

export interface ItemView {
  uid: string;
  defId: string;
  family: ItemFamily;
  slot: SlotId | null;
  /** '장비 · 탐지' · '과학자 · 역학자' · '지도자' */
  kind: string;
  name: string;
  /** 과학자의 직업 (역학자), 지도자는 null */
  title: string | null;
  icon: IconKey;
  grade: GradeIndex;
  gradeName: string;
  level: number;
  maxLevel: number;
  /** 과학자·지도자만 (장비는 null) */
  stars: number | null;
  maxStars: number | null;
  /** 다음 별(또는 영입)까지의 조각 */
  shards: { have: number; need: number } | null;
  owned: boolean;
  main: MainStat;
  effects: EffectView[];
  /** 지도자의 고유 능력 */
  ability: { id: LeaderEffectRef; name: string; desc: string } | null;
  /** 장착·출전·지도자로 세움 */
  equipped: boolean;
  locked: boolean;
  /** 지금 레벨을 올릴 수 있는가 (재화까지 본다) */
  canUp: boolean;
  /** 지금 합성할 수 있는가 (재료가 있는가) */
  canMerge: boolean;
  /** 지금 별을 올리거나 영입할 수 있는가 */
  canStar: boolean;
  /** 장착했을 때 전력에 더하는 값 */
  power: number;
  blurb: string;
}

export interface PullResult {
  /** 이번 묶음 안의 순서 (0부터) */
  i: number;
  grade: GradeIndex;
  gradeName: string;
  family: ItemFamily;
  defId: string;
  name: string;
  icon: IconKey;
  /** '장비 · 탐지' · '과학자' · '지도자' */
  kind: string;
  /** 새로 받은 장비의 uid (인물은 'sci:epi' · 'ldr:premier') */
  uid: string | null;
  /** 처음 보는 장비, 처음 영입한 인물 */
  isNew: boolean;
  /** 천장·10회 확정이 등급을 정했는가 */
  pityHit: boolean;
  pityKind: 'legend' | 'epic' | 'ten' | null;
  /** 중복이라 다른 것으로 바뀌었을 때 */
  converted: { currency: CurrencyId | 'shard'; name: string; amount: number } | null;
}

export interface RewardLine {
  kind: 'currency' | 'item' | 'shard' | 'box' | 'experience';
  levelUp?: { from: number; to: number };
  /** 재화 id · 물건 id · 인물 id · 상자 id */
  id: string;
  amount: number;
  name: string;
  icon: IconKey | CurrencyIcon;
  grade?: GradeIndex;
  family?: ItemFamily;
  uid?: string;
  /** 한 번만 받는 보상 */
  first?: boolean;
  /** 짧은 까닭: '첫 클리어' · '★3 달성' · 'A 등급 달성' */
  reason: string;
  /** 중복이라 바뀐 것 (인물 카드) */
  converted?: { currency: CurrencyId | 'shard'; name: string; amount: number } | null;
}

// ───────── 판 결과 (보상의 입력) ─────────

export interface DestroyResult {
  /** 판정을 받은 시간선의 마지막 날과 직접 고른 설계 카드 수 (출발 카드는 제외). */
  elapsedDays?: number;
  cardsChosen?: number;
  /** 'bio-1' … 'war-6' */
  stageId: string;
  prep: PrepId;
  band: Band;
  /** 목표 결말에 닿았는가 */
  cleared: boolean;
  /** 앱의 기록으로 본 첫 클리어 (참고용: 성장 체계는 자기 장부를 따른다) */
  firstClear?: boolean;
  /** 지금까지 도감에 모은 취약점 가짓수 (있으면 도감 보상도 함께 준다) */
  found?: number;
  /** 같은 판을 두 번 주지 않게 (선택) */
  runId?: string;
}

export interface DefenseResult {
  /** 방어 시설을 짓거나 적을 막았는가. 아무 행동 없이 진 판은 활동 경험치가 없다. */
  defended?: boolean;
  /** 'c1-03' */
  levelId: string;
  chapter: number;
  /** 장 안의 순번 1..10 */
  index: number;
  /** 0..3 (이기면 1 이상) */
  stars: number;
  hard: boolean;
  win: boolean;
  /** 앱의 기록으로 본 첫 클리어 (참고용: 성장 체계는 자기 장부를 따른다) */
  firstClear?: boolean;
  /** 진 판: 몇 %까지 버텼나 0..1 (위로 보상) */
  progress?: number;
  /** 장의 레벨 수 (별 상자 문턱을 정한다, 기본 10) */
  chapterLevels?: number;
  runId?: string;
}
