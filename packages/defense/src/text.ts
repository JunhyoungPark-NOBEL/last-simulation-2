import { CLASS } from '@lr/survival';
import { CARDS, CARD_FX, ENEMIES, FACILITIES, GUARDIAN_FX, MOD_FX, NORM_FX, TUNE } from './data';
import { LEADER, LEADER_FX } from './leaders';
import type { DefVerdict } from './score';
import type {
  CardId,
  DefEvent,
  EnemyId,
  FacilityId,
  GuardianId,
  LeaderEffectId,
  ModId,
  NormId,
  Reason,
  TraitId,
} from './types';

/**
 * 「방어선」의 화면 글. 합니다체로 짧게 쓴다.
 * 낱말: 웨이브(물결이라 하지 않는다) · 놓침/놓친 위협(누출이라 하지 않는다) · 예산 · 신뢰 · 시설 · 규범 · 취약점 카드 · 수호자 · 보스 · 별.
 * 수치가 들어가는 글은 data.ts 의 값에서 만든다 (값을 바꾸면 글도 따라 바뀐다).
 */

const pct = (x: number): string => `${Math.round(x * 100)}%`;

/**
 * 끝 글자의 받침 (한글 · 숫자 · 영문). b: 받침이 있다, l: 그 받침이 ㄹ 이다.
 * 닫는 괄호 · 따옴표 · 문장 부호는 건너뛴다 (「집단 감염」 → 염).
 */
function tail(word: string): { b: boolean; l: boolean } {
  const s = word.replace(/[\s」』)\]'"”’.,!?…]+$/u, '');
  if (!s) return { b: false, l: false };
  const ch = s[s.length - 1];
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28;
    return { b: jong !== 0, l: jong === 8 };
  }
  // 숫자는 끝 자리로 읽는다: 일·칠·팔은 ㄹ 받침, 삼·육도 받침이 있다.
  // 0 으로 끝나면 영·십·백·천·만으로 읽어 늘 받침이 있다 (ㄹ 은 아니다). 1,000 처럼 쉼표가 있어도 같다
  if (ch >= '0' && ch <= '9') return { b: '013678'.includes(ch), l: '178'.includes(ch) };
  // 영문은 글자 이름으로 읽는다: L 엘 · M 엠 · N 엔 · R 알. 소문자 단어 끝의 r 은 받침 없이 읽는다 (Computer → 컴퓨터)
  return { b: /[lmnLMNR]/.test(ch), l: /[lLR]/.test(ch) };
}

/** 조사를 붙인다: josa('대응팀', '을/를') → '대응팀을'. '으로/로'는 ㄹ 받침 뒤에서 '로'다 (서울로 · 1로 · URL로) */
export function josa(word: string, pair: '을/를' | '이/가' | '은/는' | '과/와' | '으로/로'): string {
  const [withB, without] = pair.split('/');
  const t = tail(word);
  const useB = pair === '으로/로' ? t.b && !t.l : t.b;
  return word + (useB ? withB : without);
}

// ───────── 화면의 기본 낱말 ─────────

export const HUD_TEXT = {
  title: '방어선',
  budget: '예산',
  trust: '신뢰',
  wave: '웨이브',
  nextWave: '다음 웨이브',
  callEarly: '앞당기기',
  start: '시작',
  boss: '보스',
  hard: '어려움',
  normal: '보통',
  stars: '별',
  build: '짓기',
  upgrade: '강화',
  sell: '판매',
  level: '단계',
  cards: '취약점 카드',
  guardians: '수호자',
  leader: '지도자',
  norms: '규범',
  pickNorm: '규범을 하나 고르세요',
  paused: '고르는 동안 멈춥니다',
  speed: '배속',
  /** 판에서 처음 방어막이 막았을 때 한 번 */
  domeFirst: '도시 방어막이 위협을 밀어냈습니다 · 웨이브를 넘기면 다시 찹니다',
} as const;

/** '웨이브 3/10' */
export function waveLabel(now: number, total: number): string {
  return `${HUD_TEXT.wave} ${now}/${total}`;
}

// ───────── 시설 ─────────

export const FACILITY_NAME: Record<FacilityId, string> = {
  detect: '감시소',
  block: '검문소',
  respond: '대응팀',
  recover: '복구 센터',
};

/** 시설의 갈래 (성장 체계의 시설 갈래와 같은 이름) */
export const FACILITY_ROLE: Record<FacilityId, string> = {
  detect: '탐지',
  block: '차단',
  respond: '대응',
  recover: '회복',
};

export const FACILITY_DESC: Record<FacilityId, string> = {
  detect: '숨은 위협을 드러내고, 범위 안 위협이 피해를 더 받게 합니다.',
  block: '권역에 들어온 위협을 잠시 붙잡습니다. 주변을 지나는 위협은 느려집니다.',
  respond: '범위 안에서 보이는 위협을 공격합니다.',
  recover: '웨이브를 넘길 때마다 예산을 보탭니다. 2단계부터 신뢰도 조금 되찾습니다.',
};

/** 단계별 한 줄 (그 단계에서 무엇이 되는지) */
export function facilityLevelLine(kind: FacilityId, level: 1 | 2 | 3): string {
  const st = FACILITIES[kind].levels[level - 1];
  switch (kind) {
    case 'detect':
      return st.guard ? `위협이 받는 피해 +${pct(st.mark ?? 0)}, 주변 시설이 멈추지 않습니다.` : `위협이 받는 피해 +${pct(st.mark ?? 0)}`;
    case 'block':
      return st.catchAll
        ? `${st.hold}초 붙잡기, 검문을 피하는 위협도 붙잡습니다.`
        : `${st.hold}초 붙잡기, 한 번에 ${st.cap}개까지`;
    case 'respond':
      return st.splash ? `피해 ${st.dmg}, 주변 위협까지 함께 맞힙니다.` : `피해 ${st.dmg}, 초당 ${st.rate}회`;
    case 'recover':
      // 웨이브를 넘길 때마다 한 번 받는다 (sim.ts 의 웨이브 통과)
      return st.mend ? `웨이브마다 예산 ${st.payout}, 신뢰 ${st.mend}` : `웨이브마다 예산 ${st.payout}`;
  }
}

// ───────── 위협 ─────────

/** 위협의 성질. 성장 체계(packages/meta)도 이 이름을 가져다 쓴다 */
export const TRAIT_NAME: Record<TraitId, string> = {
  camo: '위장',
  gate: '검문 회피',
  regen: '재생',
  jam: '오작동 유발',
  split: '분열',
  drain: '예산 잠식',
  big: '대형',
};

export const TRAIT_DESC: Record<TraitId, string> = {
  camo: '감시소 범위 밖에서는 보이지 않습니다.',
  gate: '검문소에 서지 않습니다.',
  regen: '한동안 맞지 않으면 체력이 다시 찹니다.',
  jam: '주변 시설을 잠시 멈추게 합니다.',
  split: '쓰러지면 작은 위협 둘로 나뉩니다.',
  drain: '살아 있는 동안 예산을 조금씩 빼 갑니다.',
  big: '체력이 많고, 검문소에 오래 잡혀 있지 않습니다.',
};

/**
 * 위협 이름. 감염은 사람이 아니라 감염으로 부른다 (환자를 과녁으로 그리지 않는다).
 * 보스 셋은 폭주가 아니라 배신 · 설계 · 승인 없는 발사로 읽히게 짓는다.
 */
export const ENEMY_NAME: Record<EnemyId, string> = {
  swarm: '감염 무리',
  silent: '무증상 감염',
  variant: '변이주',
  spreader: '집단 감염',
  deepfake: '딥페이크',
  agent: '자율 에이전트',
  botnet: '봇넷',
  bot: '봇',
  sleeper: '잠복 모델',
  leech: '의존 유도 AI',
  drones: '무인기 편대',
  drone: '무인기',
  missile: '미사일',
  falsealarm: '오경보',
  cyber: '사이버 공격',
  bossBio: '설계된 역병',
  bossAi: '등 돌린 AI',
  bossWar: '자동 보복',
};

/** 위협 설명 (전투 화면의 '새 위협' 쪽지). 앞은 정체, 뒤는 하는 일 */
export const ENEMY_DESC: Record<EnemyId, string> = {
  swarm: '흔한 감염입니다. 하나하나는 약합니다.',
  silent: '증상이 없어 감시소가 있어야 보입니다.',
  variant: '맞지 않는 동안 회복합니다.',
  spreader: '한곳에서 크게 번진 감염입니다. 느리지만 체력이 아주 많습니다.',
  deepfake: '빠르고 약한 가짜 정보입니다.',
  agent: '사람의 확인 없이 움직여, 검문소에 서지 않습니다.',
  botnet: '사람들의 기기를 몰래 점령한 연결망입니다. 쓰러지면 봇 둘로 나뉩니다.',
  bot: '봇넷에서 나온 작은 조각입니다.',
  sleeper: '평가 때는 얌전했던 모델입니다. 숨어서 다가와 가까운 시설을 멈춥니다.',
  leech: '공감하는 척하며 사람들을 기대게 만든 AI입니다. 쓰러뜨리기 전까지 예산을 빼 갑니다.',
  drones: '쓰러지면 무인기 둘로 나뉩니다.',
  drone: '작고 빠릅니다.',
  missile: '하늘길에서 아주 빠르고, 검문소에 서지 않습니다.',
  falsealarm: '없는 공격을 알리는 경보입니다. 울리면 주변 시설이 잠시 멈춥니다.',
  cyber: '검문을 피하고, 맞지 않으면 회복합니다.',
  bossBio: 'AI가 설계한 병원체입니다. 체력이 줄면 감염 무리를 부르고, 끝에 가까우면 빨라지며 주변 수호자의 손발을 묶습니다.',
  bossAi: '모든 평가를 통과했던 AI입니다. 주변 시설을 멈춥니다. 체력이 줄면 봇을 부르고, 더 줄면 빨라지며 가까운 수호자의 손발을 묶습니다.',
  bossWar: '사람의 승인 없이 경보만 보고 움직이는 보복 체계입니다. 체력이 줄면 무인기를 부르고, 끝에 가까우면 빨라지며 가까운 수호자의 손발을 묶습니다.',
};

// ───────── 레벨의 변화 요소 ─────────

export const MOD_NAME: Record<ModId, string> = {
  fast: '빠른 위협',
  swarm: '물량 공세',
  tough: '단단한 위협',
  lean: '빠듯한 예산',
  rush: '짧은 휴식',
  camo: '숨은 위협',
  closed: '막힌 길',
  few: '건설 자리 부족',
  boss: '보스',
};

export const MOD_DESC: Record<ModId, string> = {
  fast: `위협이 ${pct((MOD_FX.fast.speed ?? 1) - 1)} 빠릅니다.`,
  swarm: `수가 ${pct((MOD_FX.swarm.count ?? 1) - 1)} 많고, 하나하나는 약합니다.`,
  tough: `위협의 체력이 ${pct((MOD_FX.tough.hp ?? 1) - 1)} 많습니다.`,
  lean: `시작 예산이 ${pct(1 - (MOD_FX.lean.budget ?? 1))} 적고, 초당 예산도 ${pct(1 - (MOD_FX.lean.income ?? 1))} 줄어듭니다.`,
  rush: '웨이브 사이 쉬는 시간이 절반입니다.',
  camo: `위협의 ${pct(MOD_FX.camo.camo ?? 0)}가 숨어서 옵니다.`,
  closed: '길 하나가 막혀 있습니다.',
  few: '권역마다 건설 자리가 하나씩 적습니다.',
  boss: '마지막 웨이브에 보스가 옵니다.',
};

// ───────── 규범 ─────────

export const NORM_NAME: Record<NormId, string> = {
  reserve: '비상 예비비',
  assembly: '시민 숙의',
  training: '대응 훈련',
  report: '사고 보고 의무',
  quarantine: '입국 검역',
  testing: '검사 확대',
  vaccine: '백신 우선 접종',
  registry: '위험 모델 등록제',
  audit: '상시 감사',
  airgap: '망 분리',
  weights: '가중치 보안',
  human: '인간 최종 승인',
  hotline: '핫라인 협정',
};

/** 규범의 좋은 점 */
export const NORM_GOOD: Record<NormId, string> = {
  reserve: `예산 ${josa(String(NORM_FX.reserve), '을/를')} 바로 받습니다.`,
  assembly: `하나도 놓치지 않고 넘긴 웨이브마다 신뢰 ${josa(String(NORM_FX.assemblyTrust), '을/를')} 되찾습니다.`,
  training: `대응팀 피해 +${pct(NORM_FX.trainingDmg)}`,
  report: '위협을 하나 놓치면, 같은 종류는 더 숨지 못합니다.',
  quarantine: `검문소가 ${pct(NORM_FX.quarantineHold)} 더 오래 붙잡습니다.`,
  testing: `감시소 사거리 +${pct(NORM_FX.testingRange)}`,
  vaccine: `새로 오는 역병 위협의 체력 −${pct(NORM_FX.vaccineHp)}`,
  registry: `AI 위협이 받는 피해 +${pct(NORM_FX.registryDmg)}`,
  audit: 'AI 위협이 숨지 못합니다.',
  airgap: `시설이 멈추는 시간 −${pct(NORM_FX.airgapJam)}`,
  weights: `예산을 빼 가는 양이 ${pct(1 - NORM_FX.weightsDrain)}로 줄고, 분열 조각이 하나 줄어듭니다.`,
  human: `검문소를 피하던 위협도 ${NORM_FX.humanHold}초 멈춥니다.`,
  hotline: `전쟁 위협이 ${pct(NORM_FX.hotlineSlow)} 느려집니다.`,
};

/**
 * 규범의 대가 (없으면 null). k = 강화의 normCost (작을수록 대가가 작다).
 * 수입 대가는 시간에 따라 들어오는 예산에만 걸린다 (처치 · 웨이브 보너스 · 복구 센터는 그대로).
 * 그래서 '예산 수입'(성장 체계에서는 모든 수입)이 아니라 '초당 예산'이라 쓴다.
 */
export function normCost(id: NormId, k = 1): string | null {
  const v = (x: number): string => pct(x * Math.max(0, k));
  switch (id) {
    case 'training':
      return `초당 예산 −${v(NORM_FX.trainingIncome)}`;
    case 'quarantine':
      return `초당 예산 −${v(NORM_FX.quarantineIncome)}`;
    case 'testing':
      return `건설비 +${v(NORM_FX.testingCost)}`;
    case 'vaccine':
      return `건설비 +${v(NORM_FX.vaccineCost)}`;
    case 'registry':
      return `초당 예산 −${v(NORM_FX.registryIncome)}`;
    case 'audit':
      return `초당 예산 −${v(NORM_FX.auditIncome)}`;
    case 'airgap':
      return `초당 예산 −${v(NORM_FX.airgapIncome)}`;
    case 'human':
      return `수호자 기술 대기시간 +${v(NORM_FX.humanSkill)}`;
    default:
      return null;
  }
}

// ───────── 취약점 카드 ─────────

export const CARD_NAME: Record<CardId, string> = {
  revealSignal: '신호 추적',
  revealMask: '정체 확인',
  revealAlarm: '교차 확인',
  weakRegen: '재생 약점',
  weakSplit: '분열 약점',
  weakGate: '검문 회피 약점',
  weakBig: '대형 약점',
  weakDrain: '예산 잠식 약점',
  weakCamo: '위장 약점',
  weakJam: '오작동 유발 약점',
  weakBio: '역병 대응 훈련',
  weakWar: '전쟁 대응 훈련',
  sealOne: '봉쇄',
  sealBoss: '보스 봉쇄',
  unlockDetect: '감시소 할인',
  unlockBlock: '검문소 할인',
  unlockRespond: '대응팀 할인',
  unlockRecover: '복구 센터 할인',
};

const FAMILY_NAME = { bio: '역병', ai: 'AI', war: '전쟁' } as const;

/** 카드 설명 (등급 1..4 의 수치로) */
export function cardDesc(id: CardId, level = 1): string {
  const d = CARDS[id];
  switch (d.kind) {
    case 'reveal': {
      const t = CARD_FX.revealTime(level);
      const mark = `${FAMILY_NAME[d.family ?? 'bio']} 위협은 피해를 ${pct(CARD_FX.revealMark)} 더 받습니다.`;
      // 교차 확인: 경보를 한 번 더 확인하는 동안 오작동으로 멈추지 않는다 (commands.ts)
      if (id === 'revealAlarm') return `${t}초 동안 숨은 위협을 드러내고, 오작동으로 시설이 멈추지 않게 합니다. ${mark}`;
      return `${t}초 동안 숨은 위협을 모두 드러냅니다. ${mark}`;
    }
    case 'weak':
      if (d.family) return `${FAMILY_NAME[d.family]} 위협이 받는 피해 +${pct(CARD_FX.familyWeakK(level))}`;
      return `${TRAIT_NAME[d.trait ?? 'big']} 위협이 받는 피해 +${pct(CARD_FX.weakK(level))}`;
    case 'seal':
      return d.boss
        ? `보스를 ${CARD_FX.sealBossTime(level)}초 묶고, 다음 국면의 능력을 막습니다. 웨이브마다 한 번.`
        : `위협 하나를 ${CARD_FX.sealTime(level)}초 묶습니다. 웨이브마다 한 번.`;
    case 'unlock':
      return `${josa(FACILITY_NAME[d.fac ?? 'respond'], '을/를')} 짓고 강화하는 비용이 ${pct(CARD_FX.unlockDiscount(level))} 줄어듭니다.`;
  }
}

/** 카드가 늘 켜져 있는지 · 누르는지 */
export const CARD_KIND_TEXT = { active: '누르는 카드', passive: '늘 켜짐' } as const;

// ───────── 수호자 ─────────

/** 수호자 이름 (살아남기 1판의 여덟 인물과 같다) */
export const GUARDIAN_NAME: Record<GuardianId, string> = {
  epi: CLASS.epi.name,
  neg: CLASS.neg.name,
  earth: CLASS.earth.name,
  orbit: CLASS.orbit.name,
  align: CLASS.align.name,
  comm: CLASS.comm.name,
  sys: CLASS.sys.name,
  rescue: CLASS.rescue.name,
};

/** 수호자 주변에 늘 걸리는 효과 (오라) */
export const GUARDIAN_AURA: Record<GuardianId, string> = {
  epi: `가까운 역병 위협이 ${pct(GUARDIAN_FX.epiSlow)} 느려집니다.`,
  neg: `주변 전쟁 위협이 ${pct(GUARDIAN_FX.negSlow)} 느려집니다.`,
  earth: `주변 시설 사거리 +${pct(GUARDIAN_FX.earthRange)}`,
  orbit: `주변 대형 위협이 받는 피해 +${pct(GUARDIAN_FX.orbitBig)}`,
  align: `가까운 AI 위협을 드러내고 ${pct(GUARDIAN_FX.alignSlow)} 느리게 합니다.`,
  comm: `주변 대응팀의 공격이 ${pct(GUARDIAN_FX.commRate)} 빨라집니다.`,
  sys: `주변 시설이 멈추는 시간 −${pct(GUARDIAN_FX.sysJam)}`,
  rescue: `가까운 권역에서 위협을 놓쳐도 신뢰를 ${pct(GUARDIAN_FX.rescueLeak)} 덜 잃습니다.`,
};

export const SKILL_NAME: Record<GuardianId, string> = {
  epi: '역학 조사',
  neg: '휴전 협상',
  earth: '정밀 관측',
  orbit: '궤도 타격',
  align: '긴급 정지',
  comm: '위기 브리핑',
  sys: '시스템 복구',
  rescue: '긴급 구조',
};

export const SKILL_DESC: Record<GuardianId, string> = {
  epi: `주변 위협을 ${GUARDIAN_FX.epiTime}초 동안 드러내고, 피해를 ${pct(GUARDIAN_FX.epiMark)} 더 받게 합니다.`,
  neg: `가까운 위협을 ${GUARDIAN_FX.negStun}초 멈춥니다. 전쟁 위협은 더 오래 멈춥니다.`,
  earth: `${GUARDIAN_FX.earthTime}초 동안 모든 시설의 사거리가 ${pct(GUARDIAN_FX.earthRangeK)} 늘어납니다.`,
  orbit: `가장 큰 위협 하나에 피해 ${josa(String(GUARDIAN_FX.orbitDmg), '을/를')} 줍니다.`,
  align: `주변 AI 위협을 ${GUARDIAN_FX.alignStun}초 멈춥니다.`,
  comm: `${GUARDIAN_FX.commTime}초 동안 위협을 놓쳐도 신뢰를 절반만 잃습니다.`,
  sys: `멈춘 시설을 모두 되살립니다. ${GUARDIAN_FX.sysTime}초 동안 시설이 멈추지 않고, 대응팀 공격이 ${pct(GUARDIAN_FX.sysRate)} 빨라집니다.`,
  rescue: `신뢰를 ${GUARDIAN_FX.rescueTrust} 되찾습니다.`,
};

// ───────── 지도자 ─────────

export const LEADER_NAME: Record<LeaderEffectId, string> = Object.fromEntries(
  Object.values(LEADER).map((d) => [d.id, d.name]),
) as Record<LeaderEffectId, string>;

/**
 * 지도자 능력 설명을 LEADER_FX 의 수치로 만든다. p = 세기 배율(DefenseBonus.leaderPower).
 * gain 을 주면 예산 · 신뢰 수입 배율(DefenseBonus.income · trust)까지 반영한다 (판에서 실제로 받는 양).
 * p = 1 이고 gain 이 없으면 LEADER_EFFECTS 의 desc 와 글자까지 같고,
 * 판 화면의 leaderView(query.ts)와도 같은 문장이다 (둘 다 시험이 지킨다). 성장 화면의 지도자 카드가 쓸 수 있다.
 */
export function leaderDesc(id: LeaderEffectId, p = 1, gain: { income?: number; trust?: number } = {}): string {
  const k = Number.isFinite(p) && p > 0 ? p : 1;
  const r1 = (x: number): number => Math.round(x * 10) / 10;
  switch (id) {
    case 'emergencyOrder':
      return `이번 웨이브에 잃은 신뢰의 ${josa(pct(Math.min(1, LEADER_FX.refund * k)), '을/를')} 되찾습니다. 한 판에 한 번.`;
    case 'budgetSurge':
      return `예산 ${josa(String(Math.round(LEADER_FX.budget * k * (gain.income ?? 1))), '을/를')} 바로 받습니다.`;
    case 'trustSurge':
      // 판 화면의 신뢰는 정수로 보이므로 (Defense.tsx 의 Math.round) 여기도 정수로 쓴다
      return `신뢰를 ${Math.round(LEADER_FX.trust * k * (gain.trust ?? 1))} 되찾습니다.`;
    case 'fastTrack':
      return '규범을 하나 더 고릅니다. 한 판에 한 번.';
    case 'globalSlow': {
      const keep = pct(1 - LEADER_FX.slow);
      return `${r1(LEADER_FX.slowT * k)}초 동안 모든 위협이 ${keep === '50%' ? '절반' : keep} 속도로 움직입니다.`;
    }
    case 'rally':
      return `수호자 기술을 바로 다시 쓸 수 있고, ${LEADER_FX.rallyT}초 동안 수호자 주변 효과가 ${pct(LEADER_FX.rallyAura * k)} 세집니다.`;
    case 'aiAudit':
      return `AI 위협을 모두 드러내고 ${r1(LEADER_FX.auditStun * k)}초 멈춥니다.`;
    case 'relief':
      return `${LEADER_FX.reliefT}초 동안 대응팀 공격이 ${pct(LEADER_FX.reliefRate * k)} 빨라집니다.`;
  }
}

/**
 * 지도자 버튼이 흐린 까닭. 'noTarget' 은 능력마다 무엇이 없는지 말한다
 * (REASON_TEXT.noTarget 은 카드 · 기술도 함께 쓰므로 그대로 둔다).
 * lack 은 인력 증원에만 쓴다 (commands.ts 의 reliefLack: 대응팀이 없는지, 막을 위협이 없는지).
 */
export function leaderBlockText(id: LeaderEffectId, r: Reason, lack: 'team' | 'threat' | null = null): string {
  if (r !== 'noTarget') return REASON_TEXT[r];
  switch (id) {
    case 'emergencyOrder':
      return '이번 웨이브에 잃은 신뢰가 없습니다.';
    case 'trustSurge':
      return '신뢰가 이미 가득 찼습니다.';
    case 'fastTrack':
      return '더 고를 규범이 없습니다.';
    case 'aiAudit':
      return '지금은 AI 위협이 없습니다.';
    case 'relief':
      return lack === 'team' ? '지금은 대응팀이 없습니다.' : '지금은 막을 위협이 없습니다.';
    default:
      return REASON_TEXT.noTarget;
  }
}

// ───────── 명령이 안 될 때 ─────────

export const REASON_TEXT: Record<Reason, string> = {
  ended: '판이 끝났습니다.',
  picking: '먼저 규범을 고르세요.',
  region: '없는 권역입니다.',
  site: '없는 자리입니다.',
  occupied: '이미 시설이 있습니다.',
  empty: '시설이 없습니다.',
  kind: '알 수 없는 시설입니다.',
  budget: '예산이 모자랍니다.',
  maxLevel: '이미 3단계입니다.',
  norm: '지금 고를 수 없는 규범입니다.',
  noOffer: '지금은 고를 규범이 없습니다.',
  combatUpgrade: '지금 고를 수 없는 전투 강화입니다.',
  card: '가져온 카드가 아닙니다.',
  passive: '늘 켜져 있는 카드입니다.',
  cardCd: '아직 다시 쓸 수 없습니다.',
  usedThisWave: '이번 웨이브에 이미 썼습니다.',
  noTarget: '쓸 대상이 없습니다.',
  guardian: '없는 수호자입니다.',
  away: '수호자의 손발이 아직 묶여 있습니다.',
  skillCd: '기술을 준비하고 있습니다.',
  noWave: '남은 웨이브가 없습니다.',
  spawning: '웨이브가 오는 중입니다.',
  leader: '함께하는 지도자가 없습니다.',
  leaderCd: '아직 다시 쓸 수 없습니다.',
  noCharges: '이번 판에는 다 썼습니다.',
};

// ───────── 레벨 사슬 · 결과 ─────────

export const LEVEL_TEXT = {
  locked: '앞 레벨을 깨면 열립니다.',
  chapterLocked: '앞 장을 다 깨면 열립니다.',
  hardLocked: '이 장의 마지막 레벨을 깨면 열립니다.',
  starRule: `남은 신뢰 ${TUNE.star3} 이상이면 별 셋, ${TUNE.star2} 이상이면 별 둘입니다.`,
  newThreat: '새 위협',
  guardians: (n: number): string => `수호자 ${n}명`,
  waves: (n: number): string => `웨이브 ${n}개`,
} as const;

export function resultTitle(v: DefVerdict): string {
  return v.win ? '방어 성공' : '방어 실패';
}

/**
 * 결과 한 줄. 졌을 때 lost 는 신뢰를 모두 잃은 때 돌던 웨이브다 (query.ts 의 lostWave, 판 화면은 늘 넘긴다).
 * lost 가 없으면 넘긴 웨이브 수로 짐작한다: 웨이브가 겹치지 않고, 마지막 누출이 웨이브를 비우지 않았을 때만 맞다.
 */
export function resultLine(v: DefVerdict, lost?: number | null): string {
  if (!v.win) {
    const n = lost && lost > 0 ? Math.min(v.waves, Math.round(lost)) : Math.min(v.waves, v.cleared + 1);
    return `웨이브 ${n}에서 신뢰를 모두 잃었습니다.`;
  }
  if (v.leaks === 0) return '하나도 놓치지 않았습니다.';
  if (v.stars === 3) return '놓친 위협이 있지만 신뢰가 넉넉합니다.';
  return `다음 별까지 신뢰가 ${v.toNextStar} 모자랐습니다.`;
}

// ───────── 사건 알림 (짧은 토스트) ─────────

/**
 * 판의 사건을 짧은 알림으로. 자주 일어나는 것(공격·처치·붙잡힘·오작동 등)은 null.
 * 오작동으로 멈춘 시설은 지도가 보여 준다 (SiteView.stunned).
 * total: 이 레벨의 웨이브 수.
 */
export function eventText(e: DefEvent, total: number): string | null {
  switch (e.type) {
    case 'waveStart':
      return e.boss ? `${waveLabel(e.wave, total)} · 보스가 옵니다` : waveLabel(e.wave, total);
    case 'waveClear':
      return e.clean ? `웨이브 ${e.wave} 통과 · 하나도 놓치지 않았습니다` : `웨이브 ${e.wave} 통과`;
    case 'leak':
      return `${josa(ENEMY_NAME[e.enemy], '을/를')} 놓쳤습니다 (신뢰 −${e.loss})`;
    case 'bossPhase':
      if (e.sealed) return '보스의 능력을 막았습니다';
      return e.phase === 1 ? '보스가 호위를 부릅니다' : '보스가 빨라집니다';
    case 'away':
      // 보스는 수호자를 옮기지 않는다: 그 자리에 선 채 기술 · 주변 효과 · 이동이 멈춘다 (sim.ts 의 보스 국면)
      return `${GUARDIAN_NAME[e.guardian]}의 손발이 묶였습니다 (${Math.round(e.time)}초)`;
    case 'back':
      return `${josa(GUARDIAN_NAME[e.guardian], '이/가')} 다시 움직입니다`;
    case 'pick':
      return HUD_TEXT.pickNorm;
    case 'norm':
      return `규범 채택 · ${NORM_NAME[e.norm]}`;
    case 'card':
      return CARD_NAME[e.card];
    case 'skill':
      return SKILL_NAME[e.guardian];
    case 'leader':
      return LEADER_NAME[e.effect];
    case 'jam':
    case 'dome':
    case 'domeUp':
      return null;
    case 'end':
      return e.win ? '방어 성공' : '방어 실패';
    default:
      return null;
  }
}
