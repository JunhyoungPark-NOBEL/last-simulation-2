import type {
  CardDef,
  CardId,
  EnemyDef,
  EnemyId,
  FacilityDef,
  FacilityId,
  GuardianDef,
  GuardianId,
  ModId,
  NormDef,
  NormId,
  TraitId,
} from './types';
import { THREAT_TRAITS } from './bonus';

/**
 * 「방어선」의 정적 자료와 조율 값.
 * 시설과 규범은 현실에서 논의되는 대비책의 개념 수준 이름만 싣는다 (실행 방법은 싣지 않는다).
 * 수치는 봇으로 맞춘 초기값이다. 밸런스 표: npx tsx packages/defense/src/balance.ts
 */

/** 고정 틱 (초). 10 Hz */
export const TICK = 0.1;

export const TUNE = {
  /** 시작 신뢰 (= 상한). 0 이 되면 진다 */
  trust: 100,
  /** 별: 남은 신뢰가 이만큼 이상이면 ★★ · ★★★ */
  star2: 40,
  star3: 80,
  /** 첫 물결 전 준비 시간 · 물결이 다 나온 뒤 다음 물결까지 (초) */
  prep: 25,
  gap: 18,
  /** 초당 예산 */
  income: 1.0,
  /** 앞당겨 부르기: 당긴 1초마다 예산, 상한 */
  early: 1.0,
  earlyCap: 30,
  /** 물결을 넘기면 = clearBase + clearPer × 물결 번호(1부터) */
  clearBase: 10,
  clearPer: 2,
  /** 판매 환급 비율 */
  sellBack: 0.6,
  /** 재생: 맞지 않은 지 이만큼 지나면 · 초당 최대 체력의 비율 */
  regenDelay: 2,
  regenRate: 0.05,
  /** 오작동 유발: 간격 · 반경 · 멈춤 · 한 번에 멈추는 시설 수 */
  jamEvery: 6,
  jamRange: 8,
  jamStun: 3,
  jamMax: 1,
  /** 의존 흡수: 살아 있는 동안 초당 빼앗는 예산 */
  drain: 0.6,
  /** 수호자: 오라 반경 · 이동 속도 (도/초) · 밀려난 시간 · 보스가 밀어내는 반경 */
  aura: 12,
  gSpeed: 10,
  away: 12,
  knock: 15,
  /** 보스 국면: 체력 비율 문턱 */
  phases: [0.66, 0.33],
  /** 검문소: 대형·보스는 짧게 붙잡힌다 */
  holdBig: 0.5,
  holdBoss: 0.25,
  /** 어려움: 체력 · 수 (네 마리 이상 무리가 늘고, 둘 이상 무리는 더 촘촘히 온다) · 시작 예산 */
  hardHp: 1.3,
  hardCount: 1.15,
  hardBudget: 0.9,
  /**
   * 마지막 장 어려움의 체력. 4장 보통은 실제 성장 곡선(40시간)으로 맞춰져 있어 다른 장과 같은 배율을 쓴다 (예전 ×1 에서는
   * 40시간 강화로 4장 어려움 27/30). 이제 40시간 강화로는 앞 여섯 레벨쯤에 그치고(20/30), 다 키운 상태에서 끝난다 (balance.ts --hard --only c4).
   * 주의: sim.ts 의 levelMods 는 레벨마다 결과를 기억해 두므로, 어려움 배율을 실행 중에 바꾸면 이미 한 번 계산한 레벨에는
   * 반영되지 않는다. 배율을 견줄 때는 프로세스를 따로 띄운다.
   */
  hardHpLast: 1.3,
  /**
   * 도시 방어막 (지킬 권역마다 하나). 위협이 목표에서 domeR 도 앞의 막에 닿으면 막기 1 (보스 2) 을 쓰고,
   * 체력의 domeHit 비율만큼 피해를 주며 domePush 도 밀어내고 domeStun 초 멈춰 세운다. 막기가 없으면 그대로 지나간다.
   * 막기 수 = round(domeMax + (차단 위력 − 1) × domePer). domeRegen 초마다 하나씩, 웨이브를 넘기면 가득 다시 찬다.
   * 밀려난 위협은 다시 걸어오므로 막은 놓침을 늦추고 깎을 뿐 없애지는 않는다: 시설 없이 막만으로는 이기지 못한다
   * (밸런스 표: balance.ts, 기획서/12 8절).
   */
  domeMax: 1,
  domePer: 1,
  domeR: 4,
  domePush: 1.5,
  domeStun: 0.3,
  domeRegen: 60,
  domeHit: { normal: 0.15, big: 0.06, boss: 0.02 },
};

// ───────── 성질 ─────────

export const TRAIT_BIT: Record<TraitId, number> = {
  camo: 1,
  gate: 2,
  regen: 4,
  jam: 8,
  split: 16,
  drain: 32,
  big: 64,
};
export const TRAITS: TraitId[] = THREAT_TRAITS;

export function traitMask(list: readonly TraitId[]): number {
  let m = 0;
  for (const t of list) m |= TRAIT_BIT[t];
  return m;
}

export function traitList(mask: number): TraitId[] {
  return TRAITS.filter((t) => (mask & TRAIT_BIT[t]) !== 0);
}

// ───────── 위협 ─────────

const E = (d: EnemyDef): EnemyDef => d;

export const ENEMIES: Record<EnemyId, EnemyDef> = {
  // 역병 — 사람의 길을 따라 번진다
  swarm: E({ id: 'swarm', family: 'bio', hp: 40, speed: 1.5, bounty: 3, leak: 4, traits: [], lanes: { air: 1.3 }, pts: 1, gap: 1.0 }),
  silent: E({ id: 'silent', family: 'bio', hp: 50, speed: 1.5, bounty: 4, leak: 5, traits: ['camo'], lanes: { air: 1.3 }, pts: 1.3, gap: 1.3 }),
  variant: E({ id: 'variant', family: 'bio', hp: 80, speed: 1.35, bounty: 5, leak: 5, traits: ['regen'], lanes: { air: 1.3 }, pts: 1.9, gap: 1.5 }),
  spreader: E({ id: 'spreader', family: 'bio', hp: 480, speed: 0.9, bounty: 25, leak: 12, traits: ['big'], lanes: { air: 1.2 }, pts: 9, gap: 6 }),
  // 반역 — 연결망을 탄다
  deepfake: E({ id: 'deepfake', family: 'ai', hp: 34, speed: 2.0, bounty: 2, leak: 3, traits: [], pts: 0.9, gap: 0.7 }),
  agent: E({ id: 'agent', family: 'ai', hp: 95, speed: 1.55, bounty: 6, leak: 5, traits: ['gate'], pts: 2.3, gap: 1.6 }),
  botnet: E({ id: 'botnet', family: 'ai', hp: 110, speed: 1.3, bounty: 5, leak: 5, traits: ['split'], splitInto: 'bot', splitN: 2, pts: 3.2, gap: 2.0 }),
  bot: E({ id: 'bot', family: 'ai', hp: 38, speed: 1.7, bounty: 2, leak: 3, traits: [], pts: 1, gap: 0.6 }),
  sleeper: E({ id: 'sleeper', family: 'ai', hp: 140, speed: 1.2, bounty: 9, leak: 6, traits: ['camo', 'jam'], pts: 3.6, gap: 2.4 }),
  leech: E({ id: 'leech', family: 'ai', hp: 180, speed: 1.1, bounty: 10, leak: 5, traits: ['drain'], pts: 4, gap: 3.0 }),
  // 전쟁 — 하늘길이 빠르다
  drones: E({ id: 'drones', family: 'war', hp: 70, speed: 1.7, bounty: 4, leak: 5, traits: ['split'], splitInto: 'drone', splitN: 2, lanes: { air: 1.3 }, pts: 2.2, gap: 1.6 }),
  drone: E({ id: 'drone', family: 'war', hp: 26, speed: 2.1, bounty: 1, leak: 2, traits: [], lanes: { air: 1.3 }, pts: 0.7, gap: 0.6 }),
  missile: E({ id: 'missile', family: 'war', hp: 100, speed: 1.9, bounty: 8, leak: 8, traits: ['gate'], lanes: { air: 1.6 }, pts: 2.9, gap: 2.2 }),
  falsealarm: E({ id: 'falsealarm', family: 'war', hp: 90, speed: 1.45, bounty: 6, leak: 4, traits: ['jam'], pts: 2.4, gap: 2.0 }),
  cyber: E({ id: 'cyber', family: 'war', hp: 120, speed: 1.4, bounty: 8, leak: 6, traits: ['gate', 'regen'], pts: 3.2, gap: 2.2 }),
  // 보스 — 체력 66% · 33% 에서 움직임이 바뀐다
  bossBio: E({ id: 'bossBio', family: 'bio', hp: 3600, speed: 0.8, bounty: 150, leak: 30, traits: ['big'], lanes: { air: 1.2 }, boss: true, pts: 60, gap: 0 }),
  bossAi: E({ id: 'bossAi', family: 'ai', hp: 4000, speed: 0.8, bounty: 150, leak: 30, traits: ['big', 'jam'], boss: true, pts: 66, gap: 0 }),
  bossWar: E({ id: 'bossWar', family: 'war', hp: 3800, speed: 0.85, bounty: 150, leak: 35, traits: ['big'], lanes: { air: 1.3 }, boss: true, pts: 64, gap: 0 }),
};

export const ENEMY_IDS = Object.keys(ENEMIES) as EnemyId[];
/** 정의의 성질 비트 */
export const ENEMY_MASK: Record<EnemyId, number> = Object.fromEntries(
  ENEMY_IDS.map((id) => [id, traitMask(ENEMIES[id].traits)]),
) as Record<EnemyId, number>;

/** 보스가 국면 1 에 부르는 호위 (성질 없는 작은 위협) */
export const ESCORT: Partial<Record<EnemyId, [EnemyId, number]>> = {
  bossBio: ['swarm', 5],
  bossAi: ['bot', 4],
  bossWar: ['drone', 5],
};

// ───────── 시설 ─────────

export const FACILITIES: Record<FacilityId, FacilityDef> = {
  // 탐지: 범위 안 위장을 벗기고, 범위 안 위협이 더 아프게 한다. 3단계는 곁의 시설을 오작동에서 지킨다
  detect: {
    id: 'detect',
    levels: [
      { cost: 70, range: 13, mark: 0.15 },
      { cost: 80, range: 16, mark: 0.25 },
      { cost: 120, range: 19, mark: 0.35, guard: true },
    ],
  },
  // 차단: 권역에 닿은 위협을 잠시 붙잡고, 범위 안 위협을 느리게 한다. 3단계는 관문 무시도 붙잡는다
  block: {
    id: 'block',
    levels: [
      { cost: 70, range: 10, hold: 2.5, cap: 3, slow: 0.25 },
      { cost: 90, range: 12, hold: 3.5, cap: 4, slow: 0.3 },
      { cost: 140, range: 14, hold: 4.5, cap: 6, slow: 0.35, catchAll: true },
    ],
  },
  // 대응: 보이는 위협을 친다. 3단계는 곁의 위협도 함께 친다
  respond: {
    id: 'respond',
    levels: [
      { cost: 80, range: 12, dmg: 12, rate: 1.25 },
      { cost: 110, range: 14, dmg: 22, rate: 1.3 },
      { cost: 170, range: 16, dmg: 34, rate: 1.4, splash: 4 },
    ],
  },
  // 회복: 물결을 넘길 때마다 예산을 보태고, 2단계부터 신뢰도 되살린다
  recover: {
    id: 'recover',
    levels: [
      { cost: 90, range: 0, payout: 18, mend: 0 },
      { cost: 100, range: 0, payout: 30, mend: 1 },
      { cost: 140, range: 0, payout: 45, mend: 2 },
    ],
  },
};

export const FACILITY_IDS: FacilityId[] = ['detect', 'block', 'respond', 'recover'];

// ───────── 규범 (물결 사이에 셋 중 하나) ─────────

export const NORMS: Record<NormId, NormDef> = {
  reserve: { id: 'reserve', family: null },
  assembly: { id: 'assembly', family: null },
  training: { id: 'training', family: null },
  report: { id: 'report', family: null, needs: ['camo'] },
  quarantine: { id: 'quarantine', family: 'bio' },
  testing: { id: 'testing', family: 'bio' },
  vaccine: { id: 'vaccine', family: 'bio' },
  registry: { id: 'registry', family: 'ai' },
  audit: { id: 'audit', family: 'ai', needs: ['camo'] },
  airgap: { id: 'airgap', family: null, needs: ['jam'] },
  weights: { id: 'weights', family: 'ai', needs: ['split', 'drain'] },
  // 인간 최종 승인: 사람의 확인을 건너뛰는 위협(자율 에이전트 · 미사일 · 사이버 공격)이 있으면 어느 계열이든
  human: { id: 'human', family: null, needs: ['gate'] },
  hotline: { id: 'hotline', family: 'war' },
};

export const NORM_IDS = Object.keys(NORMS) as NormId[];
/** 한 번에 보여 주는 규범 수 */
export const OFFER = 3;

/** 규범의 수치. '대가'(cost·income)는 강화의 normCost 가 곱해진다 */
export const NORM_FX = {
  /** 비상 예비비: 바로 받는 예산 */
  reserve: 100,
  /** 시민 숙의: 누출 없이 넘긴 물결마다 신뢰 */
  assemblyTrust: 2,
  /** 대응 훈련: 대응 피해 · 대가 수입 */
  trainingDmg: 0.15,
  trainingIncome: 0.1,
  /** 입국 검역: 붙잡는 시간 · 대가 수입 */
  quarantineHold: 0.35,
  quarantineIncome: 0.05,
  /** 검사 확대: 탐지 사거리 · 대가 건설비 */
  testingRange: 0.3,
  testingCost: 0.05,
  /** 백신 우선 접종: 새 역병 위협 체력 · 대가 건설비 */
  vaccineHp: 0.15,
  vaccineCost: 0.08,
  /** 위험 모델 등록제: AI 위협이 받는 피해 · 대가 수입 */
  registryDmg: 0.15,
  registryIncome: 0.05,
  /** 상시 감사: AI 위협의 위장이 늘 벗겨진다 · 대가 수입 */
  auditIncome: 0.1,
  /** 망 분리: 오작동 시간 감소 · 대가 수입 */
  airgapJam: 0.7,
  airgapIncome: 0.08,
  /** 가중치 보안: 의존 흡수 감소 (분열 조각도 하나 준다) */
  weightsDrain: 0.5,
  /** 인간 최종 승인: 관문 무시도 검문소에서 이만큼 멈춘다 · 대가 기술 대기 */
  humanHold: 1.5,
  humanSkill: 0.2,
  /** 핫라인 협정: 전쟁 위협 둔화 */
  hotlineSlow: 0.15,
};

// ───────── 취약점 카드 ─────────

export const CARDS: Record<CardId, CardDef> = {
  revealSignal: { id: 'revealSignal', kind: 'reveal', active: true, family: 'bio', cd: 45 },
  revealMask: { id: 'revealMask', kind: 'reveal', active: true, family: 'ai', cd: 45 },
  revealAlarm: { id: 'revealAlarm', kind: 'reveal', active: true, family: 'war', cd: 45 },
  weakRegen: { id: 'weakRegen', kind: 'weak', active: false, trait: 'regen', cd: 0 },
  weakSplit: { id: 'weakSplit', kind: 'weak', active: false, trait: 'split', cd: 0 },
  weakGate: { id: 'weakGate', kind: 'weak', active: false, trait: 'gate', cd: 0 },
  weakBig: { id: 'weakBig', kind: 'weak', active: false, trait: 'big', cd: 0 },
  weakDrain: { id: 'weakDrain', kind: 'weak', active: false, trait: 'drain', cd: 0 },
  weakCamo: { id: 'weakCamo', kind: 'weak', active: false, trait: 'camo', cd: 0 },
  weakJam: { id: 'weakJam', kind: 'weak', active: false, trait: 'jam', cd: 0 },
  weakBio: { id: 'weakBio', kind: 'weak', active: false, family: 'bio', cd: 0 },
  weakWar: { id: 'weakWar', kind: 'weak', active: false, family: 'war', cd: 0 },
  sealOne: { id: 'sealOne', kind: 'seal', active: true, cd: 0 },
  sealBoss: { id: 'sealBoss', kind: 'seal', active: true, cd: 0, boss: true },
  unlockDetect: { id: 'unlockDetect', kind: 'unlock', active: false, fac: 'detect', cd: 0 },
  unlockBlock: { id: 'unlockBlock', kind: 'unlock', active: false, fac: 'block', cd: 0 },
  unlockRespond: { id: 'unlockRespond', kind: 'unlock', active: false, fac: 'respond', cd: 0 },
  unlockRecover: { id: 'unlockRecover', kind: 'unlock', active: false, fac: 'recover', cd: 0 },
};

export const CARD_IDS = Object.keys(CARDS) as CardId[];

/** 카드 수치 (등급 1..4) */
export const CARD_FX = {
  /** 한 판에 가져가는 카드 수 (강화의 cardSlots 가 더한다) · 상한 */
  slots: 2,
  maxSlots: 4,
  revealTime: (lv: number): number => 13 + 2 * lv,
  /** 공개 카드: 그 계열 위협이 받는 피해 증가 */
  revealMark: 0.2,
  /** 약점 카드: 그 성질의 위협이 받는 피해 증가 */
  weakK: (lv: number): number => 0.4 + 0.1 * lv,
  familyWeakK: (lv: number): number => 0.08 + 0.04 * lv,
  sealTime: (lv: number): number => 10 + 2 * lv,
  sealBossTime: (lv: number): number => 3 + 1.5 * lv,
  /** 할인 카드: 그 시설의 비용 감소 */
  unlockDiscount: (lv: number): number => 0.15 + 0.03 * lv,
};

// ───────── 수호자 ─────────

export const GUARDIAN_DEFS: Record<GuardianId, GuardianDef> = {
  epi: { id: 'epi', cd: 35 },
  comm: { id: 'comm', cd: 45 },
  rescue: { id: 'rescue', cd: 60 },
  neg: { id: 'neg', cd: 35 },
  earth: { id: 'earth', cd: 40 },
  orbit: { id: 'orbit', cd: 30 },
  align: { id: 'align', cd: 35 },
  sys: { id: 'sys', cd: 40 },
};

/** 수호자 수치 (강화의 power 를 곱한다) */
export const GUARDIAN_FX = {
  // 곁에 있으면 (오라)
  epiSlow: 0.2,
  commRate: 0.12,
  rescueLeak: 0.25,
  negSlow: 0.25,
  earthRange: 0.15,
  orbitBig: 0.25,
  alignSlow: 0.15,
  sysJam: 0.6,
  // 기술
  epiTime: 10,
  epiMark: 0.3,
  commTime: 15,
  commShield: 0.5,
  rescueTrust: 3,
  negStun: 3,
  negRange: 15,
  earthTime: 12,
  earthRangeK: 0.2,
  orbitDmg: 350,
  alignStun: 3,
  alignRange: 15,
  sysTime: 12,
  sysRate: 0.25,
};

// ───────── 레벨의 변화 요소 ─────────

export const MOD_FX: Record<ModId, { speed?: number; count?: number; hp?: number; budget?: number; income?: number; gap?: number; camo?: number }> = {
  fast: { speed: 1.2 },
  swarm: { count: 1.6, hp: 0.6 },
  tough: { hp: 1.25 },
  lean: { budget: 0.7, income: 0.85 },
  rush: { gap: 0.5 },
  camo: { camo: 0.3 },
  closed: {},
  few: {},
  boss: {},
};
