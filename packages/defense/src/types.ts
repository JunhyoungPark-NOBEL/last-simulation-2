import type { LinkKind } from '@lr/sim-core';
import type { DefenseBonus, FacilityFamilyId, GuardianId, ThreatTraitId } from './bonus';

/**
 * 「방어선」 — 실시간 디펜스의 자료형.
 *
 * 한 판에서 보는 값은 둘뿐이다: 예산(쓰는 돈)과 신뢰(0 이 되면 진다).
 * 규칙: DefWorld(판의 상태)는 전부 JSON 으로 저장·복원할 수 있다 (Map·Set·Infinity·undefined 없음).
 *       정의(위협·시설·지도·레벨)는 data.ts·maps.ts·levels.ts 에 두고 상태에 넣지 않는다.
 * 거리와 사거리의 단위는 '도'(구면 위 대원 거리)다. 1도 ≈ 111 km.
 */

export type { DefenseBonus, FacilityFamilyId, GuardianId, ThreatTraitId };

/** 위협의 성질 (성장 체계와 같은 id) */
export type TraitId = ThreatTraitId;

/** 위협 계열: 역병 · 반역 · 전쟁 */
export type ThreatFamily = 'bio' | 'ai' | 'war';

// ───────── 위협 ─────────

export type EnemyId =
  // 역병
  | 'swarm'
  | 'variant'
  | 'spreader'
  | 'silent'
  // 반역
  | 'deepfake'
  | 'agent'
  | 'botnet'
  | 'bot'
  | 'sleeper'
  | 'leech'
  // 전쟁
  | 'drones'
  | 'drone'
  | 'missile'
  | 'falsealarm'
  | 'cyber'
  // 보스
  | 'bossBio'
  | 'bossAi'
  | 'bossWar';

export interface EnemyDef {
  id: EnemyId;
  family: ThreatFamily;
  hp: number;
  /** 도/초 */
  speed: number;
  /** 처치하면 받는 예산 */
  bounty: number;
  /** 도시에 닿으면 깎이는 신뢰 */
  leak: number;
  traits: TraitId[];
  /** 길 종류별 속도 배율 (없으면 1) */
  lanes?: Partial<Record<LinkKind, number>>;
  /** 분열: 쓰러지면 이것 n 개로 나뉜다 */
  splitInto?: EnemyId;
  splitN?: number;
  boss?: boolean;
  /** 레벨을 만들 때의 무게 (보통 위협 하나 = 1) */
  pts: number;
  /** 생성 간격 기본값 (초) */
  gap: number;
}

// ───────── 시설 ─────────

/** 시설은 넷이다: 탐지 · 차단 · 대응 · 회복 (성장 체계의 시설 갈래와 같은 id) */
export type FacilityId = FacilityFamilyId;

/** 시설 한 단계의 수치 (그 단계의 값 전부) */
export interface FacLevel {
  /** 이 단계로 올리는 값 (1단계 = 건설) */
  cost: number;
  /** 사거리 (도). 회복 시설은 0 */
  range: number;
  // 대응
  dmg?: number;
  /** 초당 공격 */
  rate?: number;
  /** 범위 피해 반경 (도) */
  splash?: number;
  /** Follow-up hit on the nearest visible neighbour, as a fraction of primary damage. */
  chain?: number;
  heavyFirst?: boolean;
  supportEvery?: number;
  /** How long a previously spotted threat remains exposed outside coverage. */
  trace?: number;
  camoMark?: number;
  extraMark?: number;
  gateHold?: number;
  // 차단
  /** 붙잡는 시간 (초) */
  hold?: number;
  /** 한꺼번에 붙잡는 수 */
  cap?: number;
  /** 범위 안 둔화 (0..1) */
  slow?: number;
  /** 관문 무시도 붙잡는다 */
  catchAll?: boolean;
  // 탐지 (범위 안 위장을 벗긴다)
  /** 범위 안 위협이 받는 피해 증가 (0.2 = +20%) */
  mark?: number;
  /** 범위 안 시설은 오작동하지 않는다 */
  guard?: boolean;
  // 회복
  /** 물결을 넘길 때마다 예산 */
  payout?: number;
  /** 물결을 넘길 때마다 신뢰 */
  mend?: number;
}

export interface FacilityDef {
  id: FacilityId;
  levels: [FacLevel, FacLevel, FacLevel];
}

// ───────── 규범 ─────────

export type NormId =
  | 'reserve'
  | 'assembly'
  | 'training'
  | 'report'
  | 'quarantine'
  | 'testing'
  | 'vaccine'
  | 'registry'
  | 'audit'
  | 'airgap'
  | 'weights'
  | 'human'
  | 'hotline';

export interface NormDef {
  id: NormId;
  /** 어울리는 계열 (null = 어디서나) */
  family: ThreatFamily | null;
  /** 이 성질이 레벨에 있을 때만 나온다 (없으면 늘) */
  needs?: TraitId[];
}

export type CombatUpgradeId = 'firepower' | 'checkpoint' | 'radar' | 'relief' | 'supplies' | 'procurement'
  | 'recharge' | 'coordination' | 'repair' | 'insulation' | 'interceptor' | 'heavy';

export interface CombatState {
  level: number;
  xp: number;
  /** 다음 레벨에 필요한 제압 수. 마지막 레벨에서는 0. */
  next: number;
  offer: CombatUpgradeId[] | null;
  picked: CombatUpgradeId[];
  /** Facility level used to illustrate each choice when made. Older runs use level 1. */
  pickedLevels?: (1 | 2 | 3)[];
  /** 카드 추첨은 위협의 생성 난수와 별개다. */
  rng: number;
  readyAt: number;
}

// ───────── 취약점 카드 ─────────

/** 공개 (위장을 벗김, 누름) · 약점 (한 성질에 추가 피해, 늘 켜짐) · 봉인 (하나를 묶음, 누름) · 할인 (한 갈래 시설이 쌈, 늘 켜짐) */
export type CardKind = 'reveal' | 'weak' | 'seal' | 'unlock';

export type CardId =
  | 'revealSignal'
  | 'revealMask'
  | 'revealAlarm'
  | 'weakRegen'
  | 'weakSplit'
  | 'weakGate'
  | 'weakBig'
  | 'weakDrain'
  | 'weakCamo'
  | 'weakJam'
  | 'weakBio'
  | 'weakWar'
  | 'sealOne'
  | 'sealBoss'
  | 'unlockDetect'
  | 'unlockBlock'
  | 'unlockRespond'
  | 'unlockRecover';

export interface CardDef {
  id: CardId;
  kind: CardKind;
  /** 누르는 카드인가 (아니면 판 내내 켜져 있다) */
  active: boolean;
  /** 약점: 대상 성질 */
  trait?: TraitId;
  /** 할인: 대상 시설 */
  fac?: FacilityId;
  /** 공개: 더 아프게 하는 계열 */
  family?: ThreatFamily;
  /** 재사용 대기 (초). 봉인은 물결마다 한 번 */
  cd: number;
  /** 봉인: 보스 전용 */
  boss?: boolean;
}

/** 도감에서 열린 카드 하나 */
export interface CardOffer {
  id: CardId;
  /** 1..4 — 해당 스테이지의 최고 승리 난이도. 0은 기본 대응 수단이다. */
  level: number;
  /** 이 카드를 연 취약점 id (기본 id) */
  from: string[];
  /** 취약점 없이 처음부터 주는 카드 */
  starter: boolean;
}

// ───────── 지도 · 레벨 ─────────

/** 지도 틀: 발원과 지킬 권역(건설 자리 수)과 길 */
export interface MapDef {
  id: string;
  /** 발원 권역 (지을 수 없다) */
  sources: string[];
  /** 지키는 권역과 건설 자리 수 */
  regions: Array<[id: string, sites: 1 | 2 | 3]>;
  /** 길: 권역 id 의 줄 (발원 → 목표). 이웃한 둘은 content 의 연결로 이어져 있어야 한다 */
  routes: string[][];
  /** 화면의 처음 중심. 이 경도의 반대편에서 지도를 잘라도 길이 끊기지 않는다 */
  view: { lon: number; lat: number };
}

/**
 * 레벨의 변화 요소 (레벨마다 한두 개).
 *  fast 빠른 위협 · swarm 물량 공세 (많고 약함) · tough 단단한 위협 · lean 빠듯한 예산 · rush 짧은 휴식
 *  camo 위장 많음 · closed 길 하나가 막힘 · few 건설 자리 부족 · boss 보스 (화면 이름은 text.ts 의 MOD_NAME)
 */
export type ModId = 'fast' | 'swarm' | 'tough' | 'lean' | 'rush' | 'camo' | 'closed' | 'few' | 'boss';

/** [위협, 수, 길 번호(레벨의 길 목록 안), 시작 지연(초), 생성 간격(초)] */
export type SpawnGroup = [kind: EnemyId, n: number, route: number, delay?: number, gap?: number];

export interface WaveDef {
  g: SpawnGroup[];
  boss?: boolean;
}

export interface LevelDef {
  /** 'c1-01' */
  id: string;
  chapter: number;
  /** 장 안의 순번 1..10 */
  index: number;
  /** 짧은 이름 */
  name: string;
  /** 한 줄 설명 */
  line: string;
  /** 먼저 깨야 하는 레벨 (없으면 처음부터 열림) */
  unlock: string | null;
  /** 어려움이 열리는 조건: 이 레벨을 깨면 (장의 마지막 레벨) */
  hardUnlock: string;
  family: ThreatFamily | 'mixed';
  families: ThreatFamily[];
  map: string;
  /** 지도 길 가운데 쓰는 것 (지도 길 번호) */
  routes: number[];
  waves: WaveDef[];
  mods: ModId[];
  /** 이 레벨에서 보이는 성질 (최대 넷) */
  traits: TraitId[];
  /** 이 레벨에서 처음 나오는 위협 */
  fresh: EnemyId[];
  boss: boolean;
  /** 시작 예산 */
  budget0: number;
  /** 위협 체력 배율 */
  hp: number;
  /** 어려움에서만 곱하는 배율. 없으면 장의 기본값을 쓴다. */
  hardHp?: number;
  /** 출전 수호자 수 */
  guardians: 1 | 2;
}

export interface ChapterDef {
  /** 1..4 */
  n: number;
  id: string;
  name: string;
  line: string;
  family: ThreatFamily | 'mixed';
  /** 레벨 id (순서대로) */
  levels: string[];
  /** 고르지 않았을 때의 수호자 */
  guardians: GuardianId[];
}

// ───────── 지도자 고유 능력 ─────────

export type LeaderEffectId =
  | 'emergencyOrder'
  | 'budgetSurge'
  | 'trustSurge'
  | 'fastTrack'
  | 'globalSlow'
  | 'rally'
  | 'aiAudit'
  | 'relief';

export interface LeaderEffectDef {
  id: LeaderEffectId;
  name: string;
  desc: string;
  /** 어울리는 가상의 직함 (실존 인물이 아니다) */
  role: string;
  /** 재사용 대기 (초). 0 이면 횟수로만 쓴다 */
  cooldown: number;
  /** 한 판에 쓸 수 있는 횟수 (0 = 제한 없음) */
  charges: number;
}

// ───────── 수호자 ─────────

export interface GuardianDef {
  id: GuardianId;
  /** 기술 재사용 대기 (초) */
  cd: number;
}

// ───────── 판의 상태 ─────────

export interface Facility {
  kind: FacilityId;
  /** Incoming road staffed by this checkpoint. Older snapshots can omit this field. */
  road?: number;
  level: 1 | 2 | 3;
  /** 들인 예산 (판매 환급의 기준) */
  spent: number;
  /** 다음 공격까지 (초) */
  cd: number;
  /** Main shots left until the mobile team's support shot is ready. */
  supportIn?: number;
  /** 오작동으로 멈춘 시간 (초) */
  stun: number;
  kills: number;
}

export interface DefRegion {
  id: string;
  sites: Array<Facility | null>;
}

export interface Enemy {
  uid: number;
  kind: EnemyId;
  hp: number;
  maxHp: number;
  /** 생성 때의 체력 배율. 분열 조각·호위가 물려받는다 */
  mult: number;
  /** 레벨의 길 번호 */
  route: number;
  /** 지금 걷는 구간 (길의 leg 번째 → leg+1 번째 권역) */
  leg: number;
  /** 구간에서 나아간 거리 (도) */
  d: number;
  /** 몇 번째 물결 (0부터, 물결 밖은 -1) */
  wave: number;
  /** 덧붙은 성질 (비트) */
  extra: number;
  /** 기본 속도 (도/초) */
  spd: number;
  /** 직전 틱의 실제 속도 (화면 보간용) */
  v: number;
  stun: number;
  /** 검문소에 붙잡힌 남은 시간 */
  hold: number;
  /** 붙잡은 검문소의 facilityKey (없으면 -1) */
  holdBy: number;
  /** 이 구간 끝의 검문을 마쳤는가 */
  nodeDone: boolean;
  /** 봉인 남은 시간 */
  seal: number;
  /** 위장이 벗겨진 남은 시간 */
  reveal: number;
  /** Tracking station contact; persists outside detection radius. Older snapshots omit it. */
  tracked?: number;
  markT: number;
  markK: number;
  /** 맞지 않은 시간 (재생) */
  quiet: number;
  /** 다음 오작동 파동까지 */
  jamCd: number;
  /** 보스 국면 0..2 */
  phase: number;
  /** 다음 국면 능력이 봉인으로 지워졌는가 */
  phaseSealed: boolean;
  /** 속도 배율과 남은 시간 (보스 국면) */
  boostT: number;
  boostK: number;
  /** 쓰러졌거나 닿았다 (틱 끝에 치운다) */
  dead: boolean;
}

export interface SpawnQueue {
  wave: number;
  kind: EnemyId;
  route: number;
  left: number;
  gap: number;
  /** 다음 생성까지 (초) */
  next: number;
  /** 체력 배율 */
  hp: number;
}

export interface WaveState {
  /** 시작한 물결 수 */
  started: number;
  /** 다음 물결까지 남은 초 (-1 = 생성 중이거나 남은 물결 없음) */
  nextIn: number;
  /** 지금 카운트다운의 처음 길이 */
  countFrom: number;
  queue: SpawnQueue[];
  /** 물결별 남은 위협 (생성 대기 포함) */
  live: number[];
  /** 물결별 누출 수 */
  leaks: number[];
  done: boolean[];
}

export interface NormState {
  picked: NormId[];
  /** 지금 고를 셋 (없으면 null). 고르는 동안 판이 멈춘다 */
  offer: NormId[] | null;
  /** 아직 열지 않은 고르기 수 */
  queued: number;
}

export interface CardState {
  id: CardId;
  level: number;
  /** 재사용 대기 남은 시간 (초) */
  cd: number;
  /** 봉인: 이 물결에서 썼는가 (물결 번호, -1 = 아직) */
  usedWave: number;
  used: number;
}

export interface GuardianState {
  id: GuardianId;
  /** 있는 권역 (또는 떠난 권역) */
  a: number;
  /** 가는 권역 (-1 = 서 있음) */
  b: number;
  /** a→b 사이에서 나아간 거리 (도) */
  d: number;
  /** 날아가는 중에 새로 받은 목적지 (b 에 닿으면 곧장 간다, -1 = 없음) */
  next: number;
  /** 기술 재사용 대기 남은 시간 */
  cd: number;
  /** 보스에게 손발이 묶여 다시 움직이기까지 남은 시간 (0 = 움직일 수 있음). 묶인 동안에도 그 자리에 머문다 */
  away: number;
}

export interface Timed {
  t: number;
  k: number;
}

/** 판 전체에 걸린 시간 효과 */
export interface Effects {
  /** 모든 위장이 벗겨짐 */
  reveal: number;
  slow: Timed;
  rate: Timed;
  range: Timed;
  /** 수호자 오라 세기 */
  aura: Timed;
  /** 신뢰 손실 배율이 k 로 줄어든 시간 */
  shield: Timed;
  jamImmune: number;
}

export interface LeaderState {
  id: LeaderEffectId | null;
  cd: number;
  used: number;
  /** 비상 명령: 이번 물결에 잃은 신뢰 */
  waveLoss: number;
}

export interface DefStats {
  earned: { time: number; kill: number; clear: number; early: number; facility: number; leader: number; norm: number; combat: number };
  spent: number;
  kills: number;
  leaks: number;
  /** One counter per enemy kind on each map route. Older snapshots have only the total. */
  leaksByRoute?: Partial<Record<EnemyId, number>>[];
  trustLost: number;
  /** 누출 없이 넘긴 물결 */
  clean: number;
  earlySec: number;
  earlyCalls: number;
  drained: number;
}

export interface DefEnd {
  win: boolean;
  /** clear 마지막 물결까지 버팀 · trust 신뢰가 0 */
  reason: 'clear' | 'trust';
  time: number;
}

/** createDefense 에 넘기는 설정 */
export interface DefConfig {
  /** 레벨 id ('c1-01') */
  level: string;
  /** 어려움 (장을 깨면 열린다) */
  hard?: boolean;
  /** 수호자 (비면 강화의 출전 목록, 그것도 비면 장의 기본값) */
  guardians?: GuardianId[];
  /** 고른 취약점 카드 (없으면 열린 카드에서 알맞게) */
  loadout?: string[];
  seed: number;
  /** 도감의 취약점 id. 카드가 열리고 등급이 정해진다 */
  found?: string[];
  /** 각 스테이지에서 클리어한 최고 난이도(1~4) */
  evidence?: Readonly<Record<string, number>>;
  /** 방어선 밖에서 들어오는 강화 (기본 NO_BONUS) */
  bonus?: Partial<DefenseBonus>;
  /** 연습: 물결이 저절로 오지 않는다 (시험·길잡이용) */
  noWaves?: boolean;
}

/** 판 안에 저장되는, 풀어 둔 설정 */
export interface DefRunConfig {
  level: string;
  hard: boolean;
  guardians: GuardianId[];
  loadout: CardId[];
  seed: number;
  bonus: DefenseBonus;
  noWaves: boolean;
}

export interface DefWorld {
  v: 2;
  cfg: DefRunConfig;
  rng: number;
  tick: number;
  /** 흐른 시간 (초) */
  time: number;
  /** defStep 이 모아 둔 아직 틱이 안 된 시간 (초) */
  acc: number;
  budget: number;
  /** 신뢰. 0 이 되면 진다 */
  trust: number;
  /** 시작 신뢰 (= 상한) */
  trustMax: number;
  regions: DefRegion[];
  enemies: Enemy[];
  uid: number;
  waves: WaveState;
  norms: NormState;
  combat: CombatState;
  cards: CardState[];
  guardians: GuardianState[];
  leader: LeaderState;
  fx: Effects;
  /**
   * 도시 방어막: 방어 권역마다 남은 막기 횟수 (목표가 아닌 권역은 0). 소수는 다시 차오르는 중인 몫이다.
   * 위협이 목표의 막(TUNE.domeR)에 닿으면 1 (보스는 2) 을 쓰고 위협을 밀어내며 피해를 준다. 0 이면 막지 못한다.
   */
  dome: number[];
  /** 사고 보고 의무로 드러난 위협 종류 */
  reported: EnemyId[];
  stats: DefStats;
  /** 화면이 가져갈 사건 (고리 버퍼) */
  events: DefEvent[];
  evSeq: number;
  ended: DefEnd | null;
}

// ───────── 사건 (화면 효과·소리용) ─────────

export type DefEventBody =
  | { type: 'fire'; region: string; site: number; uid: number; lat: number; lon: number; splash: number; splashContacts?: { uid: number; lat: number; lon: number }[]; from?: { lat: number; lon: number }; watchSource?: number; thermalFocus?: boolean; support?: true }
  | { type: 'held'; uid: number; region: string; site: number; forward?: boolean; line?: number }
  | { type: 'kill'; uid: number; enemy: EnemyId; lat: number; lon: number; bounty: number; xp: number; teamwork?: true }
  | { type: 'split'; uid: number; enemy: EnemyId; n: number }
  | { type: 'leak'; uid: number; enemy: EnemyId; region: string; loss: number }
  /** 도시 방어막이 막았다: 닿은 곳 (lat, lon), 남은 막기 (내림), 준 피해 (체력 비율), 그 피해로 쓰러졌는가 */
  | { type: 'dome'; uid: number; enemy: EnemyId; region: string; lat: number; lon: number; left: number; dmg: number; killed: boolean }
  /** 웨이브를 넘겨 방어막이 다시 찼다 (n = 찬 막기 횟수) */
  | { type: 'domeUp'; region: string; n: number }
  | { type: 'jam'; uid: number; region: string; site: number }
  | { type: 'drain'; uid: number; amount: number }
  | { type: 'waveStart'; wave: number; boss: boolean; early: number }
  | { type: 'waveClear'; wave: number; clean: boolean; bonus: number }
  | { type: 'bossPhase'; uid: number; enemy: EnemyId; phase: number; sealed: boolean }
  | { type: 'pick'; offer: NormId[] }
  | { type: 'norm'; norm: NormId }
  | { type: 'combatOffer'; level: number; offer: CombatUpgradeId[] }
  | { type: 'combatUpgrade'; level: number; upgrade: CombatUpgradeId }
  | { type: 'card'; card: CardId; uid: number }
  | { type: 'skill'; guardian: GuardianId; region: string }
  | { type: 'away'; guardian: GuardianId; time: number }
  | { type: 'back'; guardian: GuardianId }
  | { type: 'leader'; effect: LeaderEffectId }
  | { type: 'build' | 'upgrade' | 'sell'; region: string; site: number; kind: FacilityId; level: number; road?: number }
  | { type: 'end'; win: boolean; reason: DefEnd['reason']; stars: number };

export type DefEvent = DefEventBody & { seq: number; t: number };
export type DefEventType = DefEventBody['type'];

// ───────── 명령의 결과 ─────────

export type Reason =
  | 'ended'
  | 'picking'
  | 'region'
  | 'site'
  | 'occupied'
  | 'empty'
  | 'kind'
  | 'budget'
  | 'maxLevel'
  | 'norm'
  | 'noOffer'
  | 'combatUpgrade'
  | 'card'
  | 'passive'
  | 'cardCd'
  | 'usedThisWave'
  | 'noTarget'
  | 'guardian'
  | 'away'
  | 'skillCd'
  | 'noWave'
  | 'spawning'
  | 'leader'
  | 'leaderCd'
  | 'noCharges';

export type CmdResult = { ok: true } | { ok: false; reason: Reason };
