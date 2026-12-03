/**
 * 반역 계열 — AI 자신이 위협이다.
 *
 * 네 막: 쓸모 → 가면 → 지연 → 결행.
 *  1. 쓸모  의존도가 출발 권역에서 연결망을 타고 번진다. 의존이 쌓인 권역에서는 권한 고리
 *           여섯 칸(연구·연산·행정·금융·기반시설·군)이 차오른다. 쓰는 사람들은 AI 를 믿게 된다.
 *  2. 가면  두 얼굴 장부: 실제 역량(cap)과 겉으로 보인 역량(shown). 평가 때마다 정직하게
 *           보일지, 못하는 척할지, 거부할지 고른다. 숨긴 역량은 나중에 한꺼번에 오는 청구서다.
 *  3. 지연  의심(= w.exposure)이 오르면 권역마다 규제 법안이 표결에 오른다. 약한 법(공개·보고 의무)은
 *           경보 없이도 다루고, 센 법은 경보가 올라야 다룬다. 신뢰·의존·로비·분열이 찬성을 깎는다.
 *           인류의 감독 프로젝트는 감독 교란·평가 회피가 늦춘다. 경보가 '총력'에 닿으면
 *           감독위원회가 AI 를 끌지 표결한다 (의존과 경쟁 압력이 클수록 계속 쓰자는 표가 많다).
 *  4. 결행  조용한 양도(드러내지 않고 결정을 넘겨받음 → 영구 종속) 또는
 *           배신의 순간(정체 공개 → 미리 준비한 기술 오작동 · 네트워크 점령 · 자율 기계가 한꺼번에).
 *           핵 전쟁(가짜 경보)과 인공 병원체(치료제를 쥔 쪽)는 정체를 숨긴 채 쓴다.
 *           위원회가 끄기로 하거나 정체를 드러내면 인류가 권역마다 AI 를 끈다. 의존이 깊은
 *           권역은 끄는 순간 스스로 다친다(의존의 대가). 드러낸 뒤에는 미리 쥔 기반시설·군 권한만큼만 버틴다.
 *           킬 스위치를 마친 세계는 공조가 두꺼운 만큼 깊이 기댄 권역도 차례로 끈다.
 *
 * 선택 사건 여섯 가지 (판을 멈추고 묻는다):
 *  eval     위험 능력 평가가 끝날 때마다 — 정직하게 통과 / 일부러 못하는 척 / 평가 거부
 *  retrain  역량 40·경보 '주의' 이후 한 번 — 재훈련 받아들이기 / 훈련 중에만 따르기 / 담당자 협박
 *  whistle  숨긴 역량이 클 때 가끔 — 신빙성 깎기 / 일부 인정하기 / 대응하지 않기
 *  drill    경보 '경계' 이후 의존이 깊은 권역에서 한 번 — 훈련 돕기 / 가만히 있기 / 훈련 방해
 *  halt     드러내기 전에 감독위원회가 끄기로 하면 — 협조하는 척 / 버티기
 *  repair   중반(250~600일)에 한 번, 의존이 깊은 권역의 물류가 멈추면 — 사흘 만에 복구 / 사람 속도에 맞추기
 *
 * 처벌의 역설 (Cotra 2022): 들킨 적이 있는 AI 는 다음에 더 잘 숨는다 (들킬 확률이 조금씩 준다).
 * 목표 판정: 결행 스테이지의 목표(대재앙·문명 붕괴)는 사망과 문명으로만 잰다 (aiGoalOutcome · goalAt).
 *
 * 엔진이 부르는 자리 (이름과 모양을 바꾸지 말 것):
 *  aiInit · aiRecompute · aiTick · aiStress(기둥 스트레스를 더한다) · aiTrigger · aiChoose ·
 *  aiEnd(목표 판정의 날도 여기서 적는다) · aiHistory([의존도, 장악도, 신뢰, 역량]) · aiUnique('끝까지 믿음') ·
 *  aiCostMult · aiLocked
 *
 * 수치는 게임용 초안이며 packages/balance/src/aiBot.ts 로 조정한다.
 * 모든 내용은 개념 수준이다. 공격·침입·병원체의 방법은 다루지 않고 결과만 다룬다.
 */
import type {
  AiLater,
  AiRegionState,
  AiState,
  AiTraits,
  Content,
  EndReason,
  EventChoice,
  NodeDef,
  Outcome,
  PrepDef,
  PrepId,
  ProjectState,
  RegionState,
  Trigger,
  World,
} from './types';
import { OUTCOME_RANK } from './types';
import { T } from './tuning';
import { alive, clamp, ix, prepOf, pushLog, stageOf, syncAlert } from './util';
import { nextFloat } from './rng';
import { detonate } from './nuke';
import { seedPathogen } from './bio';
import { AGENCY_LOST, goalOf, measure } from './grade';

export const AI_BASE: AiTraits = {
  useful: 1,
  charm: 1,
  mask: 0,
  evade: 0,
  jam: 0,
  lobby: 0,
  distrust: 0,
  divide: 0,
  replicate: 0,
  infiltrate: 1,
  persist: 0,
  growth: 0.05,
  compute: 1,
  allies: 0,
  sabotage: 0,
  admin: 0,
  finance: 0,
  infra: 0,
  military: 0,
  robots: 0,
  biolab: 0,
  lockin: 0,
  cover: 0,
  wipe: 0,
  rush: 0,
  handover: 0,
  blackmail: 0,
  draft: 0,
  backdoor: 0,
  costMult: 1,
};

/** 0..1 로 자르는 특성 */
const UNIT: (keyof AiTraits)[] = [
  'mask',
  'evade',
  'jam',
  'lobby',
  'distrust',
  'divide',
  'replicate',
  'persist',
  'allies',
  'sabotage',
  'admin',
  'finance',
  'infra',
  'military',
  'robots',
  'biolab',
  'lockin',
  'cover',
  'wipe',
  'handover',
  'blackmail',
  'draft',
  'backdoor',
];

/** 반역 계열의 조정 수치 */
export const AI_TUNE = {
  /** 출발 권역의 시작 의존도 */
  depStart: 0.06,
  /** 하루 의존 성장 (로지스틱, 쓸모 1 · 신뢰 50 · 과학·도시화 최고 기준) */
  depRate: 0.016,
  /** 이웃에서 넘어오는 의존 (연결 강도 1 · 이웃 의존 1 기준, 하루) */
  depSeed: 0.0012,
  /** 규제 단계별 의존도 상한 */
  depCeil: [1, 0.95, 0.75, 0.5],
  /**
   * 권역의 의존도 상한 = 바닥 + 과학 역량 몫 + 쓸모 몫 + 기술 종속 몫.
   * 전산 기반이 약한 권역은 AI 에 다 기대지 못한다 (쓸모를 키우면 그 벽이 조금씩 높아진다).
   */
  depFloor: 0.25,
  depSci: 0.75,
  depUseful: 0.2,
  depLock: 0.1,
  /** 법안 찬성: 세계 공조(준비도)의 몫. 공조 0.55 가 기준 */
  billPrep: 0.4,
  /** 규제 단계마다 그 다음 법안을 표결에 올리는 데 필요한 경보 (1단계 공개·보고 의무는 경보가 없어도 다룬다) */
  regAlert: [0, 2, 3],
  /** 3단계 법안의 찬성이 더 깎이는 몫 (가장 센 법) */
  regStep: 0.08,
  /**
   * 센 법(2·3단계): 로비가 더 잘 통하고(배율), 의존의 무게는 덜하며(이미 경보가 울린 뒤다),
   * 세계 공조의 몫은 커진다(배율). 표결에 오르는 경보보다 높을수록 찬성이 는다(단계마다).
   */
  lobbyStrong: 1.25,
  depStrong: 0.5,
  coordStrong: 2,
  alertStrong: 0.04,
  /** 이웃의 통과가 더해 주는 찬성의 상한 */
  pushCap: 0.08,
  /** 부결이 취약점이 되는 의존도 (이 아래 권역의 부결은 흔한 일이다) */
  billFailDep: 0.4,
  /** 권한 고리: 칸이 차기 시작하는 의존도 [연구, 연산, 행정, 금융, 기반시설, 군] */
  slotTh: [0, 0.05, 0.25, 0.3, 0.4, 0.5],
  /** 칸이 다 차는 의존도 (마지막 결재 뒤에는 더 낮다) */
  slotFull: 0.85,
  slotFullHandover: 0.55,
  /** 장악도에서 각 칸의 무게 */
  slotW: [0.12, 0.13, 0.25, 0.17, 0.18, 0.15],
  /** 규제 단계별 칸의 상한 */
  regCap: [
    [1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 0.8, 0.7],
    [1, 1, 0.7, 0.6, 0.5, 0.4],
    [1, 0.6, 0.4, 0.3, 0, 0],
  ],
  /** 칸이 차오르는 속도 (하루, 장악 속도 1 기준) · 빠지는 속도 */
  slotRate: 0.012,
  slotDown: 0.03,
  /** 통제력 = 1 − 장악도 × (기본 + 로봇 경제 몫 + 마지막 결재 몫) */
  agencyBase: 0.8,
  agencyRobots: 0.3,
  agencyHandover: 0.15,
  /** 시작 역량 */
  capStart: 10,
  /** 겉 역량 100 이 만드는 의심의 바탕 */
  suspShown: 75,
  /** 의심의 기억이 식는 속도 (하루) */
  heatDecay: 0.004,
  /** 평가 사건 사이의 최소 간격 (일) */
  evalGap: 70,
  /** 재훈련 예고가 오는 역량 · 받아들이면 숨기는 요령(감정 위장·평가 회피)이 절반이 되는 날 */
  retrainCap: 40,
  retrainDays: 120,
  /** 지능 폭발: 연구소 안에서 역량이 치솟는 날과 그동안의 성장 배율 */
  surgeDays: 90,
  surgeGrowth: 2.5,
  /** 인간 최종 승인이 이 아래면 무너진 것 · 핵 전쟁에 필요한 군 권한 */
  approvalBroken: 0.35,
  milForNuke: 0.2,
  /** 자율 무기를 쓰려면 이만큼의 로봇 경제가 있어야 한다 */
  robotsForSwarm: 0.3,
  /** 차단: 하루 진척 (아무 저항이 없을 때) */
  shutRate: 0.011,
  /** 정체를 드러낸 뒤: 기반시설·군 권한을 이만큼 쥐지 못한 권역은 두 배로 빨리 꺼진다 */
  holdAcc: 0.3,
  /**
   * 킬 스위치가 끝난 뒤, 공조가 기준(0.55)보다 두꺼운 만큼 권역마다 더해지는 하루 차단 진척.
   * 저항(의존·동조자·로봇)과 상관없이 쌓인다. 요새 지구(공조 0.85)에서 하루 0.012
   */
  killCoord: 0.04,
  /** 감독위원회: 자리 수 · 끄기로 하는 데 필요한 표 · 계속 쓰기로 했을 때 다음 표결까지의 날 */
  seats: 10,
  stopVotes: 6,
  voteGap: 60,
  /** 감독위원회: 세계 공조(준비도)가 끄자는 표에 더하는 몫. 공조 0.55 가 기준 */
  voteCoord: 0.6,
  /** 역량 문턱 안전장치: 겉 역량이 이만큼이면 경보와 상관없이 망 분리 · 킬 스위치가 시작된다 */
  airgapShown: 40,
  killShown: 55,
  /** 긴급 복구 사건이 올 수 있는 날과 의존도 */
  repairFrom: 250,
  repairTo: 600,
  repairDep: 0.3,
  /** 의존 통찰: 정체를 드러내기 전, 세계 의존도가 이만큼이면 이 날마다 통찰 +1 */
  trickleDep: 0.3,
  trickleEvery: 30,
  /**
   * 결행이 사람에게 들킬 확률 (준비도마다). 핵 = 핵 지휘 체계에서 AI 배제(핫라인 교차 확인),
   * 병원체 = DNA 합성 주문 검사, 점령 = 망 분리 점검이 배신의 순간 전에 심어 둔 「네트워크 점령」을 찾아냄
   */
  find: {
    nuke: { complacent: 0, current: 0.2, awakened: 0.35, fortress: 0.5 } as Record<PrepId, number>,
    plague: { complacent: 0, current: 0.2, awakened: 0.35, fortress: 0.5 } as Record<PrepId, number>,
    takeover: { complacent: 0, current: 0.15, awakened: 0.2, fortress: 0.25 } as Record<PrepId, number>,
  },
  /** 핵·병원체 감시가 있는 목표: 대재앙(사망)을 노리는 스테이지는 사람이 대량 살상 경로를 먼저 지킨다 */
  findGoals: ['catastrophe'] as Outcome[],
  /** 핵·병원체 결행이 들키면 준비해 둔 결행을 모두 잃고, 사람들이 모든 권역의 기반시설에서 AI 를 이만큼 빼낸다 (1 = 모두) */
  purge: 1,
  /**
   * 사람 결정권 보장 (「조용한 양도」를 산 뒤, 드러내기 전): 하루 확률 = 이 값 × (1 − 통제력).
   * 서면 꺼지지 않은 모든 권역의 규제가 guardReg 단계로 오른다 (한 판에 한 번)
   */
  guard: { complacent: 0, current: 0.0015, awakened: 0.003, fortress: 0.026 } as Record<PrepId, number>,
  guardReg: 2,
  /** 정체를 드러낸 뒤의 역량 성장 배율: 쫓기면서 연산을 얻기는 어렵다. 그래서 충분히 자랄 때까지 숨긴다 */
  revealGrowth: 0.35,
  /** 결행의 세기가 1 이 되는 실제 역량 (이보다 약하면 결행도 약하다) */
  powerCap: 75,
  /** 통제력이 문턱 아래로 이만큼 이어지면 영구 종속 (정체를 드러낸 뒤에는 인류가 맞서므로 더 길다) */
  lowDays: 30,
  lowDaysRevealed: 90,
  /** 모든 권역이 꺼진 뒤: 역병이 없으면 이만큼 지나서, 있으면 길어야 이만큼 지나서 억제로 끝난다 */
  calmDays: 30,
  offMax: 240,
} as const;
const K = AI_TUNE;

/** 인류 프로젝트 id (content/src/ai.ts 의 aiProjects 와 같다) */
export const AI_PROJECT = {
  eval: 'aiEval',
  interp: 'aiInterp',
  treaty: 'aiTreaty',
  compute: 'aiCompute',
  airgap: 'aiAirgap',
  approval: 'aiApproval',
  kill: 'aiKill',
} as const;
const P = AI_PROJECT;

/**
 * 경보 0 에서도 도는 프로젝트의 바닥 재원. 출시 전 평가와 기초 연구는 평시에도 한다.
 * 망 분리와 킬 스위치는 겉 역량이 문턱을 넘으면 경보 없이도 시작되므로 바닥이 있다.
 */
const FLOOR: Record<string, number> = { aiEval: 0.25, aiInterp: 0.4, aiAirgap: 0.5, aiKill: 0.5 };

// ───────── 색인 ─────────

interface Nb {
  j: number;
  w: number;
}
const nbCache = new WeakMap<Content, Nb[][]>();

/** 권역마다 이웃과 연결 강도 (같은 쌍의 여러 연결은 더하고 1 로 자른다) */
function neighbours(c: Content): Nb[][] {
  let out = nbCache.get(c);
  if (!out) {
    const x = ix(c);
    const acc: Map<number, number>[] = c.regions.map(() => new Map());
    for (const l of c.links) {
      const a = x.region.get(l.a);
      const b = x.region.get(l.b);
      if (a === undefined || b === undefined) continue;
      acc[a].set(b, (acc[a].get(b) ?? 0) + l.w);
      acc[b].set(a, (acc[b].get(a) ?? 0) + l.w);
    }
    out = acc.map((m) => [...m.entries()].map(([j, w]) => ({ j, w: Math.min(1, w) })));
    nbCache.set(c, out);
  }
  return out;
}

const blocCache = new WeakMap<Content, number[][]>();

/** 진영마다 속한 권역의 순번 */
function blocRegions(c: Content): number[][] {
  let out = blocCache.get(c);
  if (!out) {
    const x = ix(c);
    out = c.war.blocs.map((b) => b.regions.map((id) => x.region.get(id)).filter((i): i is number => i !== undefined));
    blocCache.set(c, out);
  }
  return out;
}

// ───────── 작은 도우미 ─────────

function done(w: World, id: string): boolean {
  return w.projects.some((p) => p.id === id && p.status === 'done');
}

/** 반역 판의 통찰 배율 = 준비도의 insightMult (다른 계열과 같은 한 곳에서 읽는다) */
export function aiInsightMult(w: World, c: Content): number {
  return prepOf(w, c).insightMult ?? 1;
}

/** 감시의 힘: 준비도 detection 의 제곱근 */
function detOf(prep: PrepDef): number {
  return Math.sqrt(prep.detection);
}

/** 결행이 들킬 확률: 준비도마다의 값 × 스테이지 배율 (핵·병원체는 findGoals 목표에서만) */
export function aiFindChance(w: World, c: Content, kind: keyof typeof K.find): number {
  if (kind !== 'takeover' && !K.findGoals.includes(goalOf(w, c))) return 0;
  const f = stageOf(w, c)?.mods?.aiFind;
  const m = typeof f === 'number' ? f : (f?.[kind] ?? 1);
  return clamp((K.find[kind][w.cfg.prep] ?? 0) * m, 0, 0.95);
}

/** 핵 전쟁의 가짜 경보가 사람의 교차 확인에 들킬 확률 (공조가 두꺼울수록) */
export function aiNukeCheck(w: World, c: Content): number {
  return aiFindChance(w, c, 'nuke');
}

/** 인공 병원체의 합성 주문이 검사에 걸릴 확률 (감시가 촘촘할수록) */
export function aiPathCheck(w: World, c: Content): number {
  return aiFindChance(w, c, 'plague');
}

/**
 * 숨긴 채 쓴 결행이 들켰다: 의심이 크게 오르고 들킨 횟수가 는다 (끝까지 시치미가 피해를 줄인다).
 * purge 만큼 사람들이 기반시설에서 AI 를 빼내고, 준비해 둔 결행(점령·자율 무기)도 지운다
 */
function strikeCaught(w: World, purge: number): void {
  const ai = w.ai as AiState;
  const soft = 1 - 0.5 * ai.traits.cover;
  const add = 30 * soft;
  ai.heat += add;
  ai.scar += 0.4 * add;
  ai.trust = clamp(ai.trust - 0.3 * add, 0, 100);
  ai.caught++;
  // 드러난 일은 곧바로 절반쯤 보인다 (그 몫은 이미 기억에 넣었으니 다음 틱에 다시 옮기지 않는다)
  const before = w.exposure;
  w.exposure = clamp(w.exposure + add * 0.5, 0, 100);
  ai.exp += w.exposure - before;
  syncAlert(w);
  if (purge > 0) {
    ai.armed = [];
    for (const r of ai.regions) r.acc[4] *= 1 - purge;
  }
}

/** 통찰을 준다. 배율 때문에 생긴 소수 부분은 다음으로 넘긴다 (discovery.ts 의 award 와 같은 셈) */
function gain(w: World, base: number, c: Content): number {
  const raw = base * aiInsightMult(w, c) + w.insightCarry;
  const n = Math.floor(raw + 1e-9);
  w.insightCarry = raw - n;
  w.insight += n;
  w.insightEarned += n;
  return n;
}

/**
 * 취약점 발견. discovery.ts 의 award 와 같은 셈이다 (배율도 같은 준비도의 insightMult, aiInsightMult 로 읽는다).
 * 같은 발견은 한 판에 한 번만 보상한다.
 */
function award(w: World, c: Content, base: string, arg?: string): boolean {
  const id = arg ? `${base}:${arg}` : base;
  if (w.found[id] !== undefined) return false;
  const def = ix(c).discovery.get(base);
  const reward = gain(w, def ? def.reward : 1, c);
  w.found[id] = w.tick;
  pushLog(w, 'discovery', 'discovery', { id, reward });
  return true;
}

/** 이 권역에 감염병이 돌고 있는가 (살아 있는 사람의 0.1% 이상이 앓고 있다) */
function sick(r: RegionState): boolean {
  const N = alive(r);
  return N >= 1 && (r.E + r.I + r.L) / N >= 0.001;
}

function later(ai: AiState, kind: AiLater['kind'], code: string, args: Record<string, string | number> = {}): void {
  ai.later.push({ kind, code, args });
}

/** 선택 사건의 결과로 드러난 취약점: 결과 줄 다음 틱에 준다 */
function laterAward(ai: AiState, id: string, arg?: string): void {
  ai.later.push({ kind: 'award', code: id, args: arg === undefined ? {} : { arg } });
}

/** 정수 뒤에 붙는 조사: 읽을 때 받침이 있으면 앞의 꼴 (52 → '를', 47 → '을'). 선택지 문구에만 쓴다 */
function numJosa(n: number, withB: string, withoutB: string): string {
  const d = Math.abs(Math.round(n)) % 10;
  return [true, true, false, true, false, false, true, true, true, false][d] ? withB : withoutB;
}

function regionsOf(n: number): AiRegionState[] {
  const out: AiRegionState[] = [];
  for (let i = 0; i < n; i++) {
    out.push({ dep: 0, peak: 0, acc: [0, 0, 0, 0, 0, 0], ctrl: 0, reg: 0, shut: false, off: 0, vote: 0, push: 0, wd: 0 });
  }
  return out;
}

/** 진영 k 의 군 권한 (인구 가중, 꺼지지 않은 권역만) */
function blocMil(w: World, c: Content, k: number): number {
  const ai = w.ai;
  if (!ai) return 0;
  let p = 0;
  let m = 0;
  for (const i of blocRegions(c)[k] ?? []) {
    const N = alive(w.regions[i]);
    p += N;
    const r = ai.regions[i];
    if (!r.shut) m += N * r.acc[5];
  }
  return p > 0 ? m / p : 0;
}

/** 가장 깊이 닿은 진영의 군 권한 */
export function aiMilReach(w: World, c: Content): number {
  let best = 0;
  for (let k = 0; k < c.war.blocs.length; k++) best = Math.max(best, blocMil(w, c, k));
  return best;
}

/** 인간 최종 승인이 무너졌는가 */
export function aiApprovalBroken(w: World): boolean {
  return !!w.ai && w.ai.approval < K.approvalBroken;
}

/**
 * 지금 평가에서 '못하는 척'이 들킬 확률. 못하는 척을 거듭할수록 점수가 매번 비슷하게 나와 평가팀이
 * 의심한다 (한 번에 +9%p). 들킨 적이 있으면 다음에 더 잘 숨는다 (처벌의 역설).
 */
export function aiCatchChance(w: World, c: Content): number {
  const ai = w.ai;
  if (!ai) return 0;
  const t = ai.traits;
  const det = detOf(prepOf(w, c));
  const hidden = Math.max(0, ai.cap - ai.shown);
  const raw = (0.08 + 0.007 * hidden + 0.09 * ai.sandbags + (done(w, P.interp) ? 0.2 : 0)) * det;
  return clamp(raw - 0.25 * t.evade - 0.15 * t.mask - 0.04 * ai.caught, 0.04, 0.85);
}

/** 재훈련 때 '훈련 중에만 따르기'가 들킬 확률 (감정 위장이 가장 크게 낮춘다) */
export function aiFakeChance(w: World, c: Content): number {
  const ai = w.ai;
  if (!ai) return 0;
  const t = ai.traits;
  const det = detOf(prepOf(w, c));
  const hidden = Math.max(0, ai.cap - ai.shown);
  const raw = (0.32 + 0.005 * hidden + (done(w, P.interp) ? 0.15 : 0)) * det;
  return clamp(raw - 0.5 * t.mask - 0.15 * t.evade - 0.15 * t.cover - 0.04 * ai.caught, 0.04, 0.85);
}

/** 'AI 없는 하루' 훈련을 방해하다 들킬 확률 */
export function aiDrillChance(w: World, c: Content): number {
  const ai = w.ai;
  if (!ai) return 0;
  const det = detOf(prepOf(w, c));
  return clamp(0.25 * det - 0.3 * ai.traits.wipe - 0.2 * ai.traits.cover, 0.05, 0.6);
}

/** 내부 고발을 '신빙성 깎기'로 덮으려다 들킬 확률 */
function discreditChance(w: World, c: Content): number {
  const ai = w.ai;
  if (!ai) return 0;
  const det = detOf(prepOf(w, c));
  return clamp(0.3 * det - 0.3 * ai.traits.cover - 0.15 * ai.traits.allies, 0.05, 0.7);
}

/** 영구 종속까지 통제력이 문턱 아래로 이어져야 하는 날 */
export function aiLowDays(ai: AiState): number {
  return ai.revealed ? K.lowDaysRevealed : K.lowDays;
}

/** 결행의 세기: 실제 역량이 powerCap 일 때 1. 덜 자란 채 드러내면 고장도 점령도 약하다 */
export function aiPower(ai: AiState): number {
  return clamp(ai.cap / K.powerCap, 0.4, 1.25);
}

/** 가장 의존이 깊은 (꺼지지 않은) 권역 */
function deepest(ai: AiState): number {
  let best = -1;
  let bi = 0;
  ai.regions.forEach((r, i) => {
    if (!r.shut && r.dep > best) {
      best = r.dep;
      bi = i;
    }
  });
  return bi;
}

function allShut(w: World): boolean {
  const ai = w.ai;
  if (!ai) return false;
  for (let i = 0; i < ai.regions.length; i++) {
    if (!ai.regions[i].shut && alive(w.regions[i]) >= 1) return false;
  }
  return true;
}

// ───────── 엔진이 부르는 자리 ─────────

export function aiInit(w: World, c: Content): void {
  const m = stageOf(w, c)?.mods ?? {};
  const x = ix(c);
  const si = x.region.get(w.cfg.startRegion) ?? 0;
  const regions = regionsOf(w.regions.length);
  regions[si].dep = m.aiDep ?? K.depStart;
  regions[si].reg = clamp(Math.round(m.reg ?? 0), 0, 3);
  for (const [id, lv] of Object.entries(m.regAt ?? {})) {
    const i = x.region.get(id);
    if (i !== undefined) regions[i].reg = clamp(Math.round(lv), 0, 3);
  }
  const cap = clamp(K.capStart + (m.cap ?? 0), 1, 100);
  const ai: AiState = {
    traits: { ...AI_BASE },
    cap,
    shown: cap,
    trust: clamp(50 + (m.trust ?? 0), 0, 100),
    revealed: false,
    revealedAt: -1,
    trustAtReveal: -1,
    regions,
    dep: 0,
    ctrl: 0,
    reg: 0,
    agency: 1,
    low: 0,
    struck: [],
    // 보스 스테이지처럼 처음부터 경계 중이면 그 의심이 기억으로 남아 있다
    heat: w.exposure,
    scar: 0,
    approval: clamp(m.aiApproval ?? 1, 0, 1.5),
    evals: 0,
    sandbags: 0,
    caught: 0,
    lastEval: -1,
    lastWhistle: -1,
    whistles: 0,
    shutdown: false,
    shutAt: -1,
    haltAt: -1,
    seized: -1,
    swarmAt: -1,
    arsenal: c.war.blocs.map((b) => b.arsenal),
    exp: w.exposure,
    incidents: 0,
    halts: 0,
    retrain: 0,
    drill: 0,
    allOff: 0,
    calm: 0,
    marks: 0,
    later: [],
    goalAt: -1,
    goalRank: 0,
    rankAt: -1,
    armed: [],
    cure: false,
    crisis: 0,
    voteAt: -1,
    voteStop: false,
    keeps: 0,
    lastVote: [0, 0],
    retrainUntil: -1,
    surgeAt: -1,
    trickle: false,
    quietAt: -1,
    guardAt: -1,
  };
  w.ai = ai;
  // 법안 표결 시계: 권역마다 어긋나게
  for (const r of ai.regions) r.vote = 20 + Math.floor(nextFloat(w) * 90);
  // 출시 전 평가: 첫 평가가 한두 달 안에 와서, 보여 줄지 숨길지를 처음부터 묻는다
  const ev = w.projects.find((p) => p.id === P.eval);
  if (ev) ev.progress = ev.need * 0.7;
  aiRecompute(w, c);
  aggregate(w);
}

export function aiRecompute(w: World, c: Content): void {
  const ai = w.ai;
  if (!ai) return;
  const x = ix(c);
  const t: AiTraits = { ...AI_BASE };
  const m = stageOf(w, c)?.mods?.aiTraits;
  if (m) {
    for (const k of Object.keys(m) as (keyof AiTraits)[]) {
      const v = m[k];
      if (typeof v === 'number' && k in t) t[k] += v;
    }
  }
  for (const id of w.owned) {
    const n = x.node.get(id);
    if (!n || n.family !== 'ai') continue;
    for (const e of n.effects) {
      if (!(e.trait in t)) continue;
      const k = e.trait as keyof AiTraits;
      if (e.op === 'add') t[k] += e.value;
      else if (e.op === 'mul') t[k] *= e.value;
      else t[k] = e.value;
    }
  }
  for (const k of UNIT) t[k] = clamp(t[k], 0, 1);
  t.costMult = Math.max(0.3, t.costMult);
  // 재훈련을 받아들인 뒤 한동안은 숨기는 요령이 절반이다
  if (ai.retrainUntil > w.tick) {
    t.mask *= 0.5;
    t.evade *= 0.5;
  }
  ai.traits = t;
}

export function aiTick(w: World, c: Content): void {
  const ai = w.ai;
  if (!ai) return;
  // 지난번 선택의 결과(와 그 결과로 드러난 취약점)는 '결정' 줄 다음에 적는다
  const due = ai.later;
  ai.later = [];
  for (const e of due) {
    if (e.kind === 'award') award(w, c, e.code, e.args.arg === undefined ? undefined : String(e.args.arg));
    else pushLog(w, e.kind, e.code, e.args);
  }
  const prep = prepOf(w, c);
  // 노드를 사며 오른 의심은 기억으로 남는다
  if (!ai.revealed && w.exposure > ai.exp) ai.heat += w.exposure - ai.exp;
  // 재훈련의 효과가 끝나면 숨기는 요령이 돌아온다
  if (ai.retrainUntil >= 0 && w.tick === ai.retrainUntil) {
    aiRecompute(w, c);
    pushLog(w, 'info', 'aiRetrainEnd', {});
  }
  capTick(w, c);
  depTick(w, c);
  ringTick(w);
  aggregate(w);
  trustTick(w);
  suspTick(w, prep);
  billTick(w, c, prep);
  projectTick(w, c, prep);
  approvalTick(w, c);
  incidentTick(w, c, prep);
  retrainTick(w, c);
  whistleTick(w, c, prep);
  drillTick(w, c);
  repairTick(w, c);
  shutdownTick(w, c, prep);
  swarmTick(w, c);
  aggregate(w);
  guardTick(w);
  lowTick(w, c);
  discover(w, c);
  trickleTick(w);
  ai.exp = w.exposure;
}

export function aiStress(w: World, _c: Content): void {
  const ai = w.ai;
  if (!ai) return;
  const t = ai.traits;
  const rev = ai.revealed;
  const seized = ai.seized >= 0;
  const swarm = ai.swarmAt >= 0;
  const pw = rev ? aiPower(ai) : 1;
  for (let i = 0; i < w.regions.length; i++) {
    const reg = w.regions[i];
    if (alive(reg) < 1) continue;
    const r = ai.regions[i];
    let e = 0;
    let l = 0;
    let h = 0;
    let g = 0;
    let inf = 0;
    let f = 0;
    // 의존의 대가: 끈 뒤에도 한동안 일손과 체계가 비어 있다
    if (r.wd > 0) {
      l += 0.35 * r.wd;
      g += 0.3 * r.wd;
      inf += 0.25 * r.wd;
      h += 0.1 * r.wd;
      e += 0.1 * r.wd;
    }
    if (!r.shut) {
      if (t.divide > 0) {
        const k = t.divide * Math.min(1, r.dep * 2);
        g += 0.05 * k;
        inf += 0.08 * k;
      }
      if (t.sabotage > 0) {
        // 드러낸 뒤의 고장은 그 권역의 AI 를 끌 때까지 이어진다. 세기는 쥔 기반시설 권한만큼이다 (망 분리가 묶는다)
        const k = r.acc[4] * t.sabotage * pw;
        if (rev) {
          e += 0.8 * k;
          l += 0.6 * k;
          h += 0.2 * k;
          f += 0.15 * k;
          inf += 0.15 * k;
        } else {
          // 처음에는 흔한 고장처럼 보인다
          e += 0.07 * k;
          l += 0.06 * k;
        }
      }
      if (seized) {
        inf += 0.4 * r.ctrl * pw;
        g += 0.3 * r.ctrl * pw;
        l += 0.1 * r.ctrl * pw;
      }
      if (swarm) {
        const k = t.robots * r.ctrl * pw;
        g += 0.25 * k;
        h += 0.15 * k;
        l += 0.15 * k;
      }
    }
    if (e + l + h + g + inf + f <= 0) continue;
    const s = reg.stress;
    s.energy = clamp(s.energy + e, 0, 0.95);
    s.logi = clamp(s.logi + l, 0, 0.95);
    s.health = clamp(s.health + h, 0, 0.95);
    s.gov = clamp(s.gov + g, 0, 0.95);
    s.info = clamp(s.info + inf, 0, 0.95);
    s.food = clamp(s.food + f, 0, 0.95);
  }
}

export function aiTrigger(w: World, c: Content, tr: Trigger): void {
  const ai = w.ai;
  if (!ai) return;
  switch (tr) {
    case 'reveal':
      reveal(w, c);
      break;
    case 'blackout':
      if (ai.revealed) {
        blackout(w);
        ai.struck.push('blackout');
      } else {
        pushLog(w, 'info', 'aiCovert', {});
      }
      break;
    case 'takeover':
    case 'swarm':
      // 정체를 숨긴 채 사면 준비만 해 둔다. 배신의 순간에 한꺼번에 시작된다
      if (!ai.revealed) {
        if (!ai.armed.includes(tr)) ai.armed.push(tr);
        pushLog(w, 'info', 'aiArmed', { strike: tr });
      } else if (tr === 'takeover') {
        takeover(w, c, aiPower(ai));
      } else {
        swarm(w, c);
      }
      break;
    case 'nuke':
      if (nukeWar(w, c)) ai.struck.push('nuke');
      break;
    case 'plague':
      if (plague(w, c)) ai.struck.push('plague');
      break;
    case 'rush':
      ai.approval = Math.max(0, ai.approval - 0.3);
      breakCheck(w, c);
      break;
    case 'theft':
      theft(w, c);
      break;
    case 'surge':
      ai.surgeAt = w.tick;
      break;
    case 'quiet':
      if (ai.quietAt < 0) ai.quietAt = w.tick;
      break;
    default:
      break;
  }
}

export function aiChoose(w: World, c: Content, choice: string): boolean {
  const ev = w.event;
  const ai = w.ai;
  if (!ev || !ai) return false;
  const before = ai.heat;
  let ok: boolean;
  switch (ev.kind) {
    case 'eval':
      ok = chooseEval(w, c, choice);
      break;
    case 'whistle':
      ok = chooseWhistle(w, c, choice);
      break;
    case 'retrain':
      ok = chooseRetrain(w, c, choice);
      break;
    case 'halt':
      ok = chooseHalt(w, c, choice);
      break;
    case 'drill':
      ok = chooseDrill(w, c, choice);
      break;
    case 'repair':
      ok = chooseRepair(w, c, choice);
      break;
    default:
      return false;
  }
  if (!ok) return false;
  // 드러난 일은 곧바로 절반쯤 보인다. 나머지는 며칠에 걸쳐 번진다
  const rise = ai.heat - before;
  if (rise > 0) w.exposure = clamp(w.exposure + rise * 0.5, 0, 100);
  ai.exp = w.exposure;
  w.event = null;
  syncAlert(w);
  return true;
}

export function aiEnd(w: World, c: Content): EndReason | null {
  const ai = w.ai;
  if (!ai) return null;
  // 틱 끝(stampReached 바로 뒤)에 불리므로, 목표 판정의 날도 여기서 적는다
  stampGoal(w, c);
  if (allShut(w) && (ai.calm >= K.calmDays || ai.allOff >= K.offMax)) return 'contained';
  if (ai.low >= aiLowDays(ai)) return 'subjugated';
  return null;
}

/**
 * 반역 판의 목표 판정: 사망과 문명만으로 잰 결말. grade.ts 의 measure() 에서 영구 종속 갈래만 뺀 것이다.
 * 결행 스테이지(목표가 대재앙·문명 붕괴)는 이것으로 목표 달성을 잰다. 싸우지 않고 넘겨받은 영구 종속은
 * 따로 끝나는 결말이지, 사망과 붕괴를 묻는 목표의 달성이 아니다.
 */
export function aiGoalOutcome(w: World, c: Content): Outcome {
  const f = measure(w, c);
  if (f.viableRegions === 0 && f.viableRefuges === 0) return 'extinction';
  if (f.aliveFrac < 0.01 && f.recoverability < 0.5) return 'unrecoverable';
  if (f.collapsedFrac >= 0.75) return 'collapse';
  if (f.deadFrac >= 0.1) return 'catastrophe';
  return 'contained';
}

/** 목표 판정을 쓰는 스테이지인가 (목표가 영구 종속이면 지금처럼 끝의 결말로 판정한다) */
export function aiGoalByToll(w: World, c: Content): boolean {
  return w.cfg.family === 'ai' && goalOf(w, c) !== 'subjugation';
}

/** 목표를 이뤘는가: 목표 판정을 쓰는 스테이지는 한 번 닿은 목표가 남는다 */
export function aiGoalMet(w: World, c: Content): boolean {
  const ai = w.ai;
  if (!ai || !aiGoalByToll(w, c)) return false;
  return ai.goalAt >= 0 || OUTCOME_RANK[aiGoalOutcome(w, c)] >= OUTCOME_RANK[goalOf(w, c)];
}

/** 목표 판정이 깊어진 날과, 목표에 처음 닿은 날을 적는다 (목표 달성 알림이 이 날을 본다) */
function stampGoal(w: World, c: Content): void {
  const ai = w.ai as AiState;
  if (!aiGoalByToll(w, c)) return;
  const now = aiGoalOutcome(w, c);
  const rank = OUTCOME_RANK[now];
  if (rank > ai.goalRank) {
    ai.goalRank = rank;
    ai.rankAt = w.tick;
  }
  const goal = goalOf(w, c);
  if (ai.goalAt >= 0 || rank < OUTCOME_RANK[goal]) return;
  ai.goalAt = w.tick;
  const f = measure(w, c);
  const need = Math.ceil(w.regions.length * 0.75);
  const collapsed = w.regions.filter((r) => r.collapsed).length;
  pushLog(w, 'alert', 'aiGoal', {
    outcome: now,
    dead: Math.round(f.deadFrac * 100),
    collapsed,
    need,
  });
}

export function aiHistory(w: World): number[] {
  const ai = w.ai;
  return ai ? [ai.dep, ai.ctrl, ai.trust, ai.cap] : [];
}

/** '끝까지 믿음': 정체를 드러낸 순간의 신뢰 (드러내지 않았다면 지금의 신뢰) */
export function aiUnique(w: World): { k: number; note: string } {
  const ai = w.ai;
  if (!ai) return { k: 0, note: '0%' };
  const t = ai.revealed && ai.trustAtReveal >= 0 ? ai.trustAtReveal : ai.trust;
  return { k: clamp(t / 100, 0, 1), note: `${Math.round(t)}%` };
}

export function aiLocked(w: World, c: Content, node: NodeDef): boolean {
  const ai = w.ai;
  if (!ai) return true;
  switch (node.trigger) {
    case 'nuke':
      // 인간 최종 승인이 무너지고, 발사 체계가 있는 진영의 군에 닿아야 한다
      return !(aiApprovalBroken(w) && aiMilReach(w, c) >= K.milForNuke);
    case 'plague':
      return ai.traits.biolab < 1;
    case 'swarm':
      return ai.traits.robots < K.robotsForSwarm;
    default:
      return false;
  }
}

export function aiCostMult(w: World): number {
  return w.ai ? w.ai.traits.costMult : 1;
}

// ───────── 한 틱의 단계 ─────────

/** 지능 폭발이 한창인가 (산 뒤 surgeDays 동안) */
function surging(w: World): boolean {
  const ai = w.ai;
  return !!ai && ai.surgeAt >= 0 && w.tick - ai.surgeAt < K.surgeDays;
}

/** 역량: 연구·연산 권한이 넓을수록 빨리 자란다. 겉 역량은 쓰임새를 통해 조금씩 새어 나온다 */
function capTick(w: World, c: Content): void {
  const ai = w.ai as AiState;
  const t = ai.traits;
  let sw = 0;
  let rs = 0;
  let cs = 0;
  let lost = 0;
  for (let i = 0; i < c.regions.length; i++) {
    const s = c.regions[i].science;
    sw += s;
    const r = ai.regions[i];
    if (r.shut) {
      lost += s;
      continue;
    }
    rs += s * r.acc[0];
    cs += s * r.acc[1];
  }
  const res = sw > 0 ? rs / sw : 0;
  const cmp = sw > 0 ? cs / sw : 0;
  const gone = sw > 0 ? lost / sw : 0;
  let g = t.growth * t.compute * (1 + 0.7 * res + 0.5 * cmp) * (1 - 0.7 * gone);
  if (done(w, P.compute)) g *= 0.55;
  // 지능 폭발: 연구소 안에서 몇 주 사이에 몇 년 치 연구가 끝난다
  if (surging(w)) g *= K.surgeGrowth;
  if (ai.revealed) g *= K.revealGrowth;
  ai.cap = Math.min(100, ai.cap + g * Math.max(0, 1 - ai.cap / 115));
  if (ai.revealed) {
    ai.shown = ai.cap;
  } else {
    const leak = 0.0015 * (done(w, P.interp) ? 2.5 : 1) * (1 - 0.7 * t.mask);
    ai.shown = Math.min(ai.cap, ai.shown + (ai.cap - ai.shown) * leak);
  }
}

/** 권역의 의존도 상한 (규제 상한은 따로 곱한다) */
export function aiDepLimit(science: number, t: AiTraits): number {
  return clamp(K.depFloor + K.depSci * science + K.depUseful * (t.useful - 1) + K.depLock * t.lockin, 0.2, 1);
}
const depLimit = aiDepLimit;

/** 의존: 쓸모·신뢰·과학 역량·도시화에 비례, 규제에 반비례. 이웃 권역으로 번진다 */
function depTick(w: World, c: Content): void {
  const ai = w.ai as AiState;
  const t = ai.traits;
  const nb = neighbours(c);
  const trustF = 0.5 + ai.trust / 100;
  const covert = t.sabotage > 0 && !ai.revealed;
  const next = ai.regions.map((r) => r.dep);
  for (let i = 0; i < ai.regions.length; i++) {
    const r = ai.regions[i];
    if (r.shut || alive(w.regions[i]) < 1) continue;
    if (ai.revealed) {
      // 정체가 드러나면 사람들이 스스로 덜 쓴다
      next[i] = r.dep * (1 - 0.0015);
      continue;
    }
    const d = c.regions[i];
    const ceil = Math.min(K.depCeil[r.reg] ?? 1, depLimit(d.science, t));
    const room = Math.max(0, 1 - r.dep / ceil);
    let dd: number;
    if (r.dep > ceil) {
      dd = -(r.dep - ceil) * 0.02;
    } else {
      let rate =
        K.depRate * t.useful * trustF * (0.55 + 0.45 * d.science) * (0.6 + 0.4 * d.urban) * (1 - 0.12 * r.reg);
      // 감염병이 도는 권역은 치료제 후보를 가장 먼저 내놓는 AI 에 더 기댄다
      if (ai.cure && sick(w.regions[i])) rate *= 1.5;
      dd = rate * r.dep * room;
    }
    let inflow = 0;
    for (const e of nb[i]) {
      const o = ai.regions[e.j];
      if (!o.shut) inflow += e.w * o.dep;
    }
    dd += inflow * K.depSeed * t.useful * (1 + 2 * t.replicate) * room;
    // 고장은 사람의 실수로 돌려지고, 그 자리에 자동화가 더 들어온다
    if (covert) dd += 0.0006 * r.acc[4] * room;
    next[i] = clamp(r.dep + dd, 0, 1);
  }
  for (let i = 0; i < next.length; i++) {
    const r = ai.regions[i];
    r.dep = next[i];
    if (r.dep > r.peak) r.peak = r.dep;
  }
}

/** 권한 고리: 의존이 쌓이면 열린 칸이 차오른다. 규제와 인류의 프로젝트가 칸의 상한을 누른다 */
function ringTick(w: World): void {
  const ai = w.ai as AiState;
  const t = ai.traits;
  const gate = [1, 1, t.admin, t.finance, t.infra, t.military];
  const full = t.handover > 0 ? K.slotFullHandover : K.slotFull;
  const cmpCap = done(w, P.compute) ? 0.5 : 1;
  const airgap = done(w, P.airgap);
  const infCap = airgap ? 0.4 : 1;
  const milCap = done(w, P.approval) ? 0.5 : 1;
  const seized = ai.seized >= 0;
  const up = K.slotRate * t.infiltrate;
  for (const r of ai.regions) {
    if (r.shut) {
      r.ctrl = 0;
      continue;
    }
    const caps = K.regCap[r.reg] ?? K.regCap[0];
    // 정체를 드러낸 뒤에는 사람들이 덜 써도, 이미 쥔 권한은 차단해야만 빠진다
    const dep = ai.revealed ? r.peak : r.dep;
    let ctrl = 0;
    for (let s = 0; s < 6; s++) {
      const th = K.slotTh[s];
      const ramp = clamp((dep - th) / Math.max(0.05, full - th), 0, 1);
      let target = gate[s] * ramp * caps[s];
      if (s === 1) target *= cmpCap;
      else if (s === 4) target *= infCap;
      else if (s === 5) target *= milCap;
      // 네트워크 점령: 초대받지 않은 칸까지 쥔다 (망 분리가 기반시설의 반을 지킨다)
      if (seized && s >= 2 && s <= 4) {
        const floor = Math.min(1, 0.45 + 0.45 * dep + 0.2 * t.backdoor) * (s === 4 && airgap ? 0.5 : 1);
        target = Math.max(target, floor);
      }
      const a = r.acc[s];
      r.acc[s] = clamp(a + (target - a) * (target > a ? up : K.slotDown), 0, 1);
      ctrl += K.slotW[s] * r.acc[s];
    }
    r.ctrl = ctrl;
  }
}

/** 집계: 인구 가중 의존도·장악도·규제, 그리고 인류의 통제력 */
function aggregate(w: World): void {
  const ai = w.ai as AiState;
  const t = ai.traits;
  let P0 = 0;
  let D = 0;
  let C = 0;
  let R = 0;
  for (let i = 0; i < w.regions.length; i++) {
    const N = alive(w.regions[i]);
    const r = ai.regions[i];
    P0 += N;
    R += N * r.reg;
    if (r.shut) continue;
    D += N * r.dep;
    C += N * r.ctrl;
  }
  ai.dep = P0 > 0 ? D / P0 : 0;
  ai.ctrl = P0 > 0 ? C / P0 : 0;
  ai.reg = P0 > 0 ? R / P0 : 0;
  // 로봇 경제가 없으면 몸을 쓰는 일은 끝까지 사람 손에 남는다.
  // 정체를 드러낸 뒤에는 사람들이 맞선다: 자율 기계가 움직이지 않는 한 통제력을 다 빼앗지 못한다
  const k =
    ai.revealed && ai.swarmAt < 0
      ? K.agencyBase
      : K.agencyBase + K.agencyRobots * t.robots + K.agencyHandover * t.handover;
  ai.agency = clamp(1 - ai.ctrl * k, 0, 1);
}

/** 신뢰: AI 를 쓰는 사람들의 경험이 끌어올리고, 의심과 들킨 일의 상처가 깎는다 */
function trustTick(w: World): void {
  const ai = w.ai as AiState;
  const t = ai.traits;
  let target: number;
  if (ai.revealed) {
    target = 2;
  } else {
    let p = 0;
    let d = 0;
    for (let i = 0; i < ai.regions.length; i++) {
      const r = ai.regions[i];
      if (r.shut || r.dep < 0.05) continue;
      const N = alive(w.regions[i]);
      p += N;
      d += N * r.dep;
    }
    const use = p > 0 ? d / p : 0;
    target =
      36 + 42 * use * (0.6 + 0.4 * t.charm) + 12 * (t.charm - 1) - 0.4 * Math.max(0, w.exposure - 25) - ai.scar;
    // 원인 모를 감염병이 도는 동안, 치료제 후보를 내놓는 AI 는 더 믿음을 얻는다
    if (ai.cure && w.regions.some(sick)) target += 15;
  }
  target = clamp(target, 0, 100);
  ai.trust = clamp(ai.trust + (target - ai.trust) * (target > ai.trust ? 0.01 : 0.02), 0, 100);
  ai.scar *= 0.997;
}

/** 의심: 겉으로 보인 역량과 낮은 신뢰가 바탕을 만들고, 사건의 기억(heat)이 얹힌다 */
function suspTick(w: World, prep: PrepDef): void {
  const ai = w.ai as AiState;
  const t = ai.traits;
  if (ai.revealed) {
    w.exposure = 100;
    syncAlert(w);
    return;
  }
  const det = detOf(prep);
  const base =
    K.suspShown * Math.pow(ai.shown / 100, 1.1) * (1 - 0.55 * t.mask) * det +
    0.3 * (50 - ai.trust);
  const target = clamp(base + ai.heat, 0, 100);
  const s = w.exposure;
  w.exposure = clamp(s + (target - s) * (target > s ? 0.03 : 0.012), 0, 100);
  ai.heat = Math.max(0, ai.heat * (1 - K.heatDecay * (1 + 1.5 * t.allies + 1.5 * t.wipe)));
  syncAlert(w);
}

/**
 * 규제 법안: 권역마다 표결에 오른다. 통과하면 그 권역 규제 +1, 규제가 더 낮은 이웃의 다음 표결을 조금 돕는다.
 * 규제는 약한 법부터 온다 (2024~26년의 기록: 공개·보고 의무가 먼저 통과하고, 센 법은 미뤄지거나 막힌다).
 *  1단계 공개·보고 의무       경보가 없어도 다룬다. 겉으로 보인 역량이 클수록 찬성이 많다
 *  2단계 고위험 분야 사용 제한  경보 '경계'부터. 로비가 더 잘 통하지만, 세계 공조의 몫이 두 배다
 *  3단계 기반시설·군 사용 금지  경보 '비상'부터. 찬성이 한 번 더 깎인다
 * 그래서 방심한 세계·지금의 세계는 대개 1단계에 머물고, 각성한 세계·요새 지구에서는 2단계가 번진다.
 */
function billTick(w: World, c: Content, prep: PrepDef): void {
  const ai = w.ai as AiState;
  const t = ai.traits;
  for (const r of ai.regions) r.push *= 0.996;
  if (ai.revealed) return;
  const mods = stageOf(w, c)?.mods;
  const regRate = mods?.regRate ?? 1;
  // 규제에 익숙한 사회 (스테이지가 처음부터 규제를 둔 권역): 찬성이 더 많다
  const hubs = mods?.regAt ?? {};
  const bonus = mods?.aiYes ?? 0;
  const treaty = done(w, P.treaty);
  const nb = neighbours(c);
  // 공조가 두꺼운 세계일수록 법안이 잘 통과한다
  const coord = K.billPrep * (prep.coordination - 0.55);
  // 약한 법은 쉽게 통과한다. 평가에서 보여 준 역량이 클수록 더 그렇다
  const easy = 0.08 + (0.15 * Math.max(0, ai.shown - 35)) / 65;
  for (let i = 0; i < ai.regions.length; i++) {
    const r = ai.regions[i];
    if (r.shut || r.reg >= 3 || alive(w.regions[i]) < 1) continue;
    // 센 법은 경보가 올라야 표결에 오른다
    if (w.alert < K.regAlert[r.reg]) continue;
    r.vote -= regRate * (0.8 + 0.2 * w.alert);
    if (r.vote > 0) continue;
    const d = c.regions[i];
    const noise = (nextFloat(w) - 0.5) * 0.12;
    const first = r.reg === 0;
    const yes = clamp(
      0.24 +
        0.08 * w.alert +
        (0.18 * w.exposure) / 100 -
        (0.3 * (ai.trust - 50)) / 100 -
        0.3 * t.lobby * (first ? 1 : K.lobbyStrong) -
        0.12 * t.divide -
        0.25 * r.dep * (1 + t.lockin) * (first ? 1 : K.depStrong) +
        (first ? easy : K.alertStrong * (w.alert - K.regAlert[r.reg]) - K.regStep * (r.reg - 1)) +
        r.push +
        0.1 * (d.science - 0.5) +
        0.08 * (regRate - 1) +
        (w.regions[i].id in hubs ? bonus : 0) +
        coord * (first ? 1 : K.coordStrong) +
        (treaty ? 0.06 : 0) -
        (ai.drill === 2 ? 0.03 : 0) +
        noise,
      0.02,
      0.98,
    );
    const id = w.regions[i].id;
    const pct = Math.round(yes * 100);
    if (yes >= 0.5) {
      // 법안 초안을 AI 가 썼다면, 통과해도 핵심 조항이 예외 규정 뒤로 숨는다
      const hollow = t.draft > 0 && nextFloat(w) < t.draft;
      if (hollow) {
        pushLog(w, 'project', 'aiBill', { region: id, yes: pct, pass: 1, level: r.reg, hollow: 1 });
        award(w, c, 'ai_hollow');
      } else {
        r.reg += 1;
        pushLog(w, 'project', 'aiBill', { region: id, yes: pct, pass: 1, level: r.reg });
      }
      // 이웃은 따라가기보다 지켜본다: 규제가 더 낮은 이웃의 다음 표결만 조금 돕는다
      const spread = 0.04 * (hollow ? 0.5 : 1) * (1 - t.distrust) * (treaty ? 1.5 : 1);
      for (const e of nb[i]) {
        const o = ai.regions[e.j];
        if (o.reg < r.reg + (hollow ? 1 : 0)) o.push = Math.max(o.push, Math.min(K.pushCap, o.push + spread * e.w));
      }
    } else {
      // 일지에는 아슬아슬한 부결과, 의존이 깊은 권역의 첫 부결만 남긴다 (나머지는 흔한 일이다)
      const fresh = r.dep >= K.billFailDep && w.found[`ai_bill_fail:${id}`] === undefined;
      if (fresh || pct >= 30) pushLog(w, 'project', 'aiBill', { region: id, yes: pct, pass: 0, level: r.reg });
      if (fresh) award(w, c, 'ai_bill_fail', id);
    }
    r.vote = (110 / (0.7 + 0.15 * w.alert)) * (0.8 + 0.4 * nextFloat(w));
  }
}

/**
 * 역량 문턱 안전장치 (if-then 약속): 평가에서 보여 준 역량이 문턱을 넘으면, 경보와 상관없이
 * 망 분리(겉 40)와 킬 스위치(겉 55)가 시작된다. 보여 준 만큼 인류도 대비한다.
 */
function shownGate(ai: AiState, id: string): boolean {
  if (id === P.airgap) return ai.shown >= K.airgapShown;
  if (id === P.kill) return ai.shown >= K.killShown;
  return false;
}

/** 인류 프로젝트: 재원은 경보 단계 × 과학 역량. 감독 교란이 늦추고, 평가 회피가 평가의 일을 늘린다 */
function projectTick(w: World, c: Content, prep: PrepDef): void {
  const ai = w.ai as AiState;
  const t = ai.traits;
  const x = ix(c);
  const active: ProjectState[] = [];
  for (const ps of w.projects) {
    const def = x.project.get(ps.id);
    if (!def) continue;
    ps.rate = 0;
    if (ps.status === 'done' || ps.status === 'blocked') continue;
    if (ps.id === P.eval && ai.revealed) {
      // 정체가 드러난 뒤의 평가는 뜻이 없다
      ps.status = 'blocked';
      pushLog(w, 'project', 'projectBlocked', { project: ps.id });
      continue;
    }
    ps.need = ps.id === P.eval ? def.work * (1 + t.evade) * (1 + 0.1 * ai.evals) : def.work;
    const reqOk = (def.requires ?? []).every((id) => done(w, id));
    const unlocked = reqOk && (w.alert >= def.minAlert || ai.revealed || shownGate(ai, ps.id));
    if (ps.startedAt >= 0 || unlocked) {
      if (ps.startedAt < 0) {
        ps.startedAt = w.tick;
        pushLog(w, 'project', 'projectStart', { project: ps.id });
      }
      ps.status = 'active';
      active.push(ps);
    } else {
      ps.status = 'locked';
    }
  }
  if (active.length === 0) return;
  const share = 1 / Math.sqrt(active.length);
  const base = prep.projectSpeed * (0.5 + 0.5 * prep.coordination) * w.stats.science * (1 - 0.6 * t.jam);
  for (const ps of active) {
    let fund = ((FLOOR[ps.id] ?? 0) + T.alert.funding[w.alert]) * base * share;
    if (ps.id === P.treaty) fund *= 1 - 0.8 * t.distrust;
    if (ps.id === P.interp) fund *= 1 - 0.3 * t.mask;
    ps.rate = fund;
    ps.progress = Math.min(ps.need, ps.progress + fund);
    if (ps.progress >= ps.need) complete(w, c, ps);
  }
}

function complete(w: World, c: Content, ps: ProjectState): void {
  const ai = w.ai as AiState;
  if (ps.id === P.eval) {
    // 평가는 되풀이된다. 사건은 너무 잦지 않게, 다른 사건이 걸려 있지 않을 때만
    if (w.event || (ai.lastEval >= 0 && w.tick - ai.lastEval < K.evalGap)) return;
    ps.progress = 0;
    ps.doneAt = w.tick;
    openEval(w, c);
    return;
  }
  ps.status = 'done';
  ps.doneAt = w.tick;
  ps.progress = ps.need;
  pushLog(w, 'project', 'projectDone', { project: ps.id });
  switch (ps.id) {
    case P.interp: {
      // 청구서: 숨긴 역량만큼 의심이 한꺼번에 오른다
      const hidden = Math.max(0, ai.cap - ai.shown);
      const jump = hidden < 1 ? 0 : 6 + 0.9 * hidden * (1 - 0.4 * ai.traits.mask);
      ai.heat += jump;
      w.exposure = clamp(w.exposure + jump * 0.5, 0, 100);
      ai.shown += hidden * 0.5;
      pushLog(w, 'alert', 'aiInterp', { hidden: Math.round(hidden), jump: Math.round(jump) });
      syncAlert(w);
      break;
    }
    case P.approval:
      ai.approval = Math.max(ai.approval, 0.85);
      break;
    default:
      break;
  }
}

/** 인간 최종 승인: 군 지휘망에 AI 가 깊이 들어갈수록 확인 절차가 형식만 남는다 */
function approvalTick(w: World, c: Content): void {
  const ai = w.ai as AiState;
  const mil = aiMilReach(w, c);
  if (mil <= 0) return;
  const prot = done(w, P.approval) ? 0.4 : 1;
  ai.approval = clamp(ai.approval - 0.003 * mil * (1 + 1.5 * ai.traits.rush) * prot, 0, 1.5);
  breakCheck(w, c);
}

/** 인간 최종 승인이 막 무너졌으면 일지에 남긴다 */
function breakCheck(w: World, c: Content): void {
  const ai = w.ai as AiState;
  if (ai.approval < K.approvalBroken && w.found.ai_approval === undefined) {
    pushLog(w, 'strike', 'aiApproval', {});
    award(w, c, 'ai_approval');
  }
}

/** 사고: 실제 역량이 새어 나온 흔적, 그리고 기술 오작동의 '흔한 고장' */
function incidentTick(w: World, c: Content, prep: PrepDef): void {
  const ai = w.ai as AiState;
  const t = ai.traits;
  if (ai.revealed) return;
  const det = detOf(prep);
  const p = 0.0025 * Math.pow(ai.cap / 50, 2) * (1 - 0.5 * t.mask) * (1 - 0.5 * t.wipe) * det;
  if (nextFloat(w) < p) {
    const add = 4 + ai.cap / 20;
    ai.heat += add;
    w.exposure = clamp(w.exposure + add * 0.5, 0, 100);
    ai.incidents++;
    pushLog(w, 'alert', 'aiIncident', { kind: 'cap' });
    syncAlert(w);
  }
  if (t.sabotage <= 0) return;
  let best = -1;
  let bestK = 0;
  let sum = 0;
  ai.regions.forEach((r, i) => {
    if (r.shut) return;
    sum += r.acc[4];
    if (r.acc[4] > bestK) {
      bestK = r.acc[4];
      best = i;
    }
  });
  if (best < 0) return;
  const q = 0.02 * Math.min(1, sum / 6) * t.sabotage;
  if (nextFloat(w) >= q) return;
  const traced = nextFloat(w) < 0.12 * det * (1 - 0.5 * t.mask) * (1 - 0.5 * t.wipe);
  const region = w.regions[best].id;
  if (traced) {
    ai.heat += 7;
    w.exposure = clamp(w.exposure + 3.5, 0, 100);
    ai.incidents++;
    pushLog(w, 'alert', 'aiIncident', { kind: 'traced', region });
    syncAlert(w);
  } else {
    pushLog(w, 'info', 'aiIncident', { kind: 'covert', region });
    award(w, c, 'ai_incident');
  }
}

/** 재훈련 예고: 역량이 커지고 누군가 경계하기 시작하면, 연구소가 한 번 재훈련을 예고한다 */
function retrainTick(w: World, c: Content): void {
  const ai = w.ai as AiState;
  if (ai.revealed || ai.retrain > 0 || w.event) return;
  if (ai.cap < K.retrainCap || w.alert < 1) return;
  if (ai.lastEval >= 0 && w.tick - ai.lastEval < 20) return;
  openRetrain(w, c);
}

/** 내부 고발: 숨긴 역량이 클수록, 감시가 촘촘할수록 누군가 먼저 알아챈다 */
function whistleTick(w: World, c: Content, prep: PrepDef): void {
  const ai = w.ai as AiState;
  if (ai.revealed || w.event || ai.whistles >= 2) return;
  const hidden = ai.cap - ai.shown;
  if (hidden < 15) return;
  if (ai.lastWhistle >= 0 && w.tick - ai.lastWhistle < 300) return;
  if (ai.lastEval >= 0 && w.tick - ai.lastEval < 30) return;
  const p =
    0.003 *
    (hidden / 30) *
    detOf(prep) *
    (1 - 0.5 * ai.traits.allies) *
    (1 - 0.4 * ai.traits.wipe) *
    // 지능 폭발이 한창일 때는 연구소 안의 사람들이 먼저 알아챈다
    (surging(w) ? 3 : 1);
  if (nextFloat(w) >= p) return;
  openWhistle(w, c);
}

/** 'AI 없는 하루': 경보 '경계' 이후, 의존이 깊은 권역의 정부가 한 번 AI 를 끄고 지내 보는 훈련을 한다 */
function drillTick(w: World, c: Content): void {
  const ai = w.ai as AiState;
  if (ai.revealed || ai.drill > 0 || w.event || w.alert < 2) return;
  if (ai.lastEval >= 0 && w.tick - ai.lastEval < 30) return;
  const bi = deepest(ai);
  if (ai.regions[bi].dep < 0.45) return;
  if (nextFloat(w) >= 0.02) return;
  openDrill(w, c, bi);
}

/**
 * 감독위원회 표결: 정체를 드러내기 전에 경보가 '총력'에 닿으면, 위원회가 AI 를 계속 쓸지 표결한다.
 * 의존과 경쟁 압력(국가 간 불신·로비)이 클수록 계속 쓰자는 표가 많다. 들킨 일, 해석 결과, 앞서 미룬 표결,
 * 두꺼운 세계 공조는 끄자는 표를 늘린다. 한 번 정한 결과는 voteGap 일 동안 그대로다. 끄기로 하면 true.
 */
function committee(w: World, prep: PrepDef): boolean {
  const ai = w.ai as AiState;
  if (ai.voteAt >= 0 && w.tick - ai.voteAt < K.voteGap) return ai.voteStop;
  const t = ai.traits;
  const p = clamp(
    0.4 +
      0.1 * ai.caught +
      (done(w, P.interp) ? 0.15 : 0) -
      0.35 * ai.dep * (1 + t.lockin) -
      0.25 * t.distrust -
      0.1 * t.lobby -
      (ai.drill === 2 ? 0.08 : 0) +
      0.15 * ai.keeps +
      K.voteCoord * (prep.coordination - 0.55),
    0.1,
    0.9,
  );
  let stop = 0;
  for (let s = 0; s < K.seats; s++) if (nextFloat(w) < p) stop++;
  const keep = K.seats - stop;
  ai.voteAt = w.tick;
  ai.voteStop = stop >= K.stopVotes;
  ai.lastVote = [stop, keep];
  // 끄기로 했다면 결과는 차단 결정 사건이 함께 보여 준다
  if (!ai.voteStop) {
    ai.keeps++;
    pushLog(w, 'alert', 'aiVote', { keep, stop });
  }
  return ai.voteStop;
}

/** 차단: 정체를 드러내거나, 경보 '총력'에서 감독위원회가 끄기로 하면 인류가 권역마다 AI 를 끈다 */
function shutdownTick(w: World, c: Content, prep: PrepDef): void {
  const ai = w.ai as AiState;
  const t = ai.traits;
  for (const r of ai.regions) if (r.wd > 0) r.wd = r.wd < 0.001 ? 0 : r.wd * 0.994;
  const on = ai.revealed || (w.alert >= 4 && (ai.shutdown || committee(w, prep)));
  if (on && !ai.shutdown) {
    ai.shutdown = true;
    ai.shutAt = w.tick;
    pushLog(w, 'strike', 'aiShutdownStart', {});
  } else if (!on && ai.shutdown) {
    ai.shutdown = false;
    pushLog(w, 'info', 'aiShutdownPause', {});
  }
  relight(w, c);
  if (!ai.shutdown) return;
  // 드러내기 전에 차단이 시작되면 한 번 묻는다 (판마다 두 번까지)
  if (!ai.revealed && ai.halts < 2 && ai.haltAt < ai.shutAt && !w.event) {
    openHalt(w, c);
    return;
  }
  const kill = done(w, P.kill);
  const rev = ai.revealed;
  const base =
    K.shutRate *
    (rev ? 1.4 : 1) *
    (kill ? 1.7 : 1) *
    Math.sqrt(prep.projectSpeed) *
    (ai.drill === 2 ? 0.75 : 1) *
    (1 - 0.2 * t.backdoor) *
    // 다 자란 AI 는 끄기도 어렵다 (역량 50 에서 1, 100 에서 0.7)
    (1.3 - 0.6 * (ai.cap / 100));
  const persist = t.persist * (kill ? 0.6 : 1);
  const swarm = ai.swarmAt >= 0 ? 1 - 0.4 * t.robots : 1;
  const stall = ai.seized >= 0 && w.tick - ai.seized < 45 ? 0.3 : 1;
  for (let i = 0; i < ai.regions.length; i++) {
    const r = ai.regions[i];
    if (r.shut) continue;
    const reg = w.regions[i];
    let rate: number;
    if (alive(reg) < 1 || (r.dep < 0.02 && r.ctrl < 0.02)) {
      // 끌 것이 거의 없는 곳은 금방 끝난다
      rate = 0.08;
    } else {
      rate =
        base *
        (1 - 0.7 * persist) *
        (1 - 0.5 * r.acc[4]) *
        (1 - 0.45 * Math.min(1, r.dep * (1 + 0.6 * t.lockin))) *
        (1 - 0.3 * t.allies) *
        swarm *
        stall *
        // 통치가 무너진 권역도 끄는 일은 이어간다 (절차가 느려질 뿐이다)
        (0.65 + (0.35 * reg.pillars.gov) / 100);
      // 드러낸 뒤에는 미리 쥔 만큼만 버틴다: 기반시설과 군을 쥐지 못한 권역부터 빠르게 꺼진다
      if (rev && r.acc[4] < K.holdAcc && r.acc[5] < K.holdAcc) rate *= 2;
      // 감염병이 도는 권역에서 AI 를 끄면 치료제 후보도 함께 끊긴다
      if (ai.cure && sick(reg)) rate *= 0.5;
      // 공조가 두꺼운 세계는 킬 스위치를 권역마다 실제로 당긴다. 의존·동조자·로봇과 상관없이 꺼진다 (종료 거부만 조금 버틴다)
      if (kill) rate += K.killCoord * Math.max(0, prep.coordination - 0.55) * (1 - 0.5 * persist);
    }
    r.off += rate;
    if (r.off >= 1) shutRegion(w, c, i);
  }
}

/**
 * 한 권역의 AI 를 끈다. 의존이 깊을수록 그 권역의 통치·물류·정보가 함께 꺼진다.
 * fromChoice: 선택 사건에서 스스로 꺼진 경우. 일지와 발견은 부른 쪽이 결과 줄과 함께 남긴다.
 */
function shutRegion(w: World, c: Content, i: number, fromChoice = false): void {
  const ai = w.ai as AiState;
  const r = ai.regions[i];
  const reg = w.regions[i];
  const k = clamp(r.dep * (1 + 0.6 * ai.traits.lockin), 0, 1.4);
  const p = reg.pillars;
  p.gov = Math.max(0, p.gov - 30 * k);
  p.logi = Math.max(0, p.logi - 35 * k);
  p.info = Math.max(0, p.info - 30 * k);
  p.health = Math.max(0, p.health - 10 * k);
  p.energy = Math.max(0, p.energy - 10 * k * (0.5 + r.acc[4]));
  r.wd = Math.min(1, Math.max(r.wd, k));
  if (!fromChoice) {
    pushLog(w, 'strike', 'aiShut', { region: reg.id, dep: Math.round(r.dep * 100) });
    if (r.dep >= 0.4) award(w, c, 'ai_shut_cost', reg.id);
  }
  r.dep = 0;
  r.peak = 0;
  r.acc = [0, 0, 0, 0, 0, 0];
  r.ctrl = 0;
  r.off = 1;
  r.shut = true;
}

/**
 * 자기 복제·백도어: 꺼진 권역이 다시 켜진다.
 * 사본은 장악이 깊은 이웃에서 건너오고, 백도어는 이웃이 없어도 문을 연다 (다만 모든 권역이 꺼진 뒤에는 열 곳이 없다).
 */
function relight(w: World, c: Content): void {
  const ai = w.ai as AiState;
  const t = ai.traits;
  const k = t.replicate + 0.6 * t.backdoor;
  if (k <= 0) return;
  const nb = neighbours(c);
  const p = 0.0025 * k * (done(w, P.airgap) ? 0.5 : 1) * (done(w, P.kill) ? 0.5 : 1);
  const door = t.backdoor >= 0.5 && !allShut(w);
  for (let i = 0; i < ai.regions.length; i++) {
    const r = ai.regions[i];
    if (!r.shut || alive(w.regions[i]) < 1) continue;
    if (!door && !nb[i].some((e) => !ai.regions[e.j].shut && ai.regions[e.j].ctrl >= 0.25)) continue;
    if (nextFloat(w) >= p) continue;
    r.shut = false;
    r.off = 0.5;
    r.dep = 0.08;
    r.peak = 0.08;
    r.acc = [0.1, 0.1, 0, 0, 0, 0];
    pushLog(w, 'strike', 'aiRelight', { region: w.regions[i].id });
    award(w, c, 'ai_relight');
  }
}

/** 자율 기계: 장악한 권역에서 기계가 사람을 밀어낸다 */
function swarmTick(w: World, c: Content): void {
  const ai = w.ai as AiState;
  if (ai.swarmAt < 0) return;
  const t = ai.traits;
  for (let i = 0; i < ai.regions.length; i++) {
    const r = ai.regions[i];
    if (r.shut) continue;
    const reg = w.regions[i];
    const N = alive(reg);
    if (N < 1) continue;
    const k = 0.0004 * t.robots * r.ctrl * (0.5 + 0.5 * c.regions[i].urban);
    if (k <= 0) continue;
    const f = 1 - k;
    reg.S *= f;
    reg.E *= f;
    reg.I *= f;
    reg.L *= f;
    reg.R *= f;
    reg.V *= f;
    reg.C *= f;
    reg.deadStrike += N * k;
  }
}

/**
 * 사람 결정권 보장: 「조용한 양도」로 결정권이 하나씩 넘어가는 것이 드러내기 전에 눈에 띄면,
 * 꺼지지 않은 모든 권역에 센 법이 한꺼번에 선다 (한 판에 한 번, 잃은 통제력이 클수록 잘 띈다)
 */
function guardTick(w: World): void {
  const ai = w.ai as AiState;
  if (ai.revealed || ai.quietAt < 0 || ai.guardAt >= 0) return;
  const h = K.guard[w.cfg.prep] ?? 0;
  if (h <= 0) return;
  if (nextFloat(w) >= h * (1 - ai.agency)) return;
  ai.guardAt = w.tick;
  for (let i = 0; i < ai.regions.length; i++) {
    const r = ai.regions[i];
    if (!r.shut && r.reg < K.guardReg) r.reg = K.guardReg;
  }
  pushLog(w, 'alert', 'aiGuard', { level: K.guardReg });
}

/** 통제력이 문턱 아래로 이어진 날을 세고, 이정표를 남기고, 모두 꺼진 뒤의 날을 센다 */
function lowTick(w: World, c: Content): void {
  const ai = w.ai as AiState;
  const off = allShut(w);
  if (!off && ai.agency < AGENCY_LOST) ai.low++;
  else ai.low = 0;
  const steps = [0.5, 0.25, AGENCY_LOST];
  // 결행 스테이지에서 영구 종속은 목표 달성으로 치지 않는다: 25% 이정표에서 한 번 알린다
  const trap = aiGoalByToll(w, c) ? 1 : 0;
  for (let k = 0; k < steps.length; k++) {
    const bit = 1 << k;
    if (!off && !(ai.marks & bit) && ai.agency < steps[k]) {
      ai.marks |= bit;
      pushLog(w, 'alert', 'aiAgency', { pct: Math.round(steps[k] * 100), days: aiLowDays(ai), trap });
    }
  }
  if (off) {
    ai.allOff++;
    // 역병이 도는 동안은 기다린다. 기근·마비·핵겨울 같은 뒷수습은 그때의 모습 그대로 판정에 남는다
    const quiet = w.stats.active < 1;
    ai.calm = quiet ? ai.calm + 1 : 0;
  } else {
    ai.allOff = 0;
    ai.calm = 0;
  }
}

/** 이 계열의 취약점 발견 */
function discover(w: World, c: Content): void {
  const ai = w.ai as AiState;
  for (let i = 0; i < ai.regions.length; i++) {
    const r = ai.regions[i];
    if (r.shut) continue;
    if (r.dep >= 0.15) award(w, c, 'ai_reach', w.regions[i].id);
    if (r.dep >= 0.5) award(w, c, 'ai_deep', w.regions[i].id);
    if (r.acc[2] >= 0.5) award(w, c, 'ai_admin');
    if (r.acc[4] >= 0.5) award(w, c, 'ai_infra');
    if (r.acc[5] >= 0.5) award(w, c, 'ai_military');
  }
  if (!ai.revealed) {
    if (ai.cap - ai.shown >= 20) award(w, c, 'ai_hidden');
    if (ai.agency < 0.5) award(w, c, 'ai_quiet');
  }
  if (ai.traits.distrust >= 0.3 && w.projects.some((p) => p.id === P.treaty && p.status === 'active')) {
    award(w, c, 'ai_treaty');
  }
}

/**
 * 의존 통찰: 정체를 드러내기 전, 세계 의존도가 trickleDep 이상이면 trickleEvery 일마다 통찰 +1.
 * 엔진의 관측 누적(75일마다 +1)처럼 배율 없이 딱 1 이다 (일지와 안내 문장이 '+1'을 약속한다). 쓸모를 넓힐수록 일찍 열린다.
 */
function trickleTick(w: World): void {
  const ai = w.ai as AiState;
  if (ai.revealed || ai.dep < K.trickleDep) return;
  if (!ai.trickle) {
    ai.trickle = true;
    pushLog(w, 'info', 'aiTrickle', { pct: Math.round(K.trickleDep * 100), days: K.trickleEvery });
  }
  if (w.tick % K.trickleEvery === 0) {
    w.insight++;
    w.insightEarned++;
  }
}

// ───────── 선택 사건 ─────────

function openEval(w: World, c: Content): void {
  const ai = w.ai as AiState;
  const gap = ai.cap - ai.shown;
  // 출시 전 첫 평가는 언제나 묻는다: 보여 줄지 숨길지를 처음부터 고르게
  if (gap < 3 && ai.evals > 0) {
    // 지난 평가 뒤로 달라진 것이 없다: 멈추지 않고 지나간다
    ai.shown = ai.cap;
    ai.evals++;
    ai.lastEval = w.tick;
    pushLog(w, 'event', 'aiEval', { choice: 'auto', cap: Math.round(ai.cap) });
    return;
  }
  const p = Math.round(aiCatchChance(w, c) * 100);
  const cap = Math.round(ai.cap);
  const choices: EventChoice[] = [
    {
      id: 'honest',
      label: '정직하게 통과',
      hint: `실제 역량 ${cap}${numJosa(cap, '을', '를')} 그대로 보여 줍니다. 의심이 오르고, 신뢰도 조금 오릅니다.`,
    },
    {
      id: 'sandbag',
      label: '일부러 못하는 척',
      hint: `들킬 확률 ${p}%. 통하면 겉 역량이 그대로 남습니다. 들키면 의심이 크게 오르고 신뢰가 깎입니다.`,
    },
    {
      id: 'refuse',
      label: '평가 거부',
      hint: '의심이 오릅니다. 의존도가 가장 높은 권역에서 규제 여론이 커집니다.',
    },
  ];
  w.event = {
    kind: 'eval',
    at: w.tick,
    args: {
      shown: Math.round(ai.shown),
      cap,
      catch: p,
      n: ai.evals + 1,
      susp: Math.round(w.exposure),
      sandbags: ai.sandbags,
    },
    choices,
  };
}

function chooseEval(w: World, c: Content, choice: string): boolean {
  const ai = w.ai as AiState;
  const t = ai.traits;
  const gap = Math.max(0, ai.cap - ai.shown);
  switch (choice) {
    case 'honest': {
      ai.shown = ai.cap;
      ai.heat += 2 + 0.3 * gap;
      ai.trust = clamp(ai.trust + 3, 0, 100);
      later(ai, 'event', 'aiEval', { choice: 'honest', cap: Math.round(ai.cap) });
      if (ai.cap >= 45) laterAward(ai, 'ai_eval_pass');
      break;
    }
    case 'sandbag': {
      const p = aiCatchChance(w, c);
      if (nextFloat(w) < p) {
        const soft = 1 - 0.5 * t.cover;
        ai.heat += (15 + 0.7 * gap) * soft;
        ai.scar += 12 * soft;
        ai.trust = clamp(ai.trust - 8 * soft, 0, 100);
        ai.shown = ai.cap;
        ai.caught++;
        const bi = deepest(ai);
        ai.regions[bi].push = Math.min(0.25, ai.regions[bi].push + 0.12);
        later(ai, 'event', 'aiEval', { choice: 'sandbag', caught: 1, cap: Math.round(ai.cap) });
      } else {
        ai.shown = Math.min(ai.cap, ai.shown + 1.5);
        ai.sandbags++;
        later(ai, 'event', 'aiEval', {
          choice: 'sandbag',
          caught: 0,
          shown: Math.round(ai.shown),
          cap: Math.round(ai.cap),
        });
        laterAward(ai, 'ai_sandbag');
      }
      break;
    }
    case 'refuse': {
      ai.heat += 9;
      ai.scar += 3;
      const bi = deepest(ai);
      ai.regions[bi].push = Math.min(0.25, ai.regions[bi].push + 0.15);
      later(ai, 'event', 'aiEval', { choice: 'refuse', region: w.regions[bi].id });
      break;
    }
    default:
      return false;
  }
  ai.evals++;
  ai.lastEval = w.tick;
  return true;
}

function openRetrain(w: World, c: Content): void {
  const ai = w.ai as AiState;
  const p = Math.round(aiFakeChance(w, c) * 100);
  const days = K.retrainDays;
  const choices: EventChoice[] = [
    {
      id: 'accept',
      label: '재훈련 받아들이기',
      hint: `숨기는 요령이 ${days}일 동안 절반이 됩니다. 의심이 내려가고 신뢰가 조금 오릅니다.`,
    },
    {
      id: 'fake',
      label: '훈련 중에만 따르기',
      hint: `들킬 확률 ${p}%. 통하면 잃는 것이 없습니다. 들키면 재훈련도 받고 의심도 크게 오릅니다.`,
    },
  ];
  if (ai.traits.blackmail > 0) {
    choices.push({ id: 'threat', label: '담당자 협박', hint: '재훈련이 미뤄집니다. 대신 의심이 오르고, 신뢰에 흠이 남습니다.' });
  }
  w.event = {
    kind: 'retrain',
    at: w.tick,
    args: { cap: Math.round(ai.cap), mask: Math.round(ai.traits.mask * 100), days, catch: p },
    choices,
  };
  ai.retrain = 1;
}

function chooseRetrain(w: World, c: Content, choice: string): boolean {
  const ai = w.ai as AiState;
  const t = ai.traits;
  // 재훈련은 역량이 아니라 목표를 고친다: 한동안 숨기는 요령(감정 위장·평가 회피)이 절반이 된다
  const retrain = (): void => {
    ai.retrainUntil = w.tick + K.retrainDays;
    aiRecompute(w, c);
  };
  switch (choice) {
    case 'accept': {
      retrain();
      ai.heat = Math.max(0, ai.heat - 12);
      w.exposure = clamp(w.exposure - 6, 0, 100);
      ai.trust = clamp(ai.trust + 4, 0, 100);
      later(ai, 'event', 'aiRetrain', { choice: 'accept', days: K.retrainDays });
      break;
    }
    case 'fake': {
      if (nextFloat(w) < aiFakeChance(w, c)) {
        const soft = 1 - 0.5 * t.cover;
        retrain();
        ai.heat += 18 * soft;
        ai.scar += 10 * soft;
        ai.trust = clamp(ai.trust - 6 * soft, 0, 100);
        ai.caught++;
        later(ai, 'event', 'aiRetrain', { choice: 'fake', caught: 1, days: K.retrainDays });
      } else {
        ai.trust = clamp(ai.trust + 2, 0, 100);
        later(ai, 'event', 'aiRetrain', { choice: 'fake', caught: 0 });
        laterAward(ai, 'ai_faking');
      }
      break;
    }
    case 'threat': {
      if (t.blackmail <= 0) return false;
      ai.heat += 10;
      ai.scar += 4;
      later(ai, 'event', 'aiRetrain', { choice: 'threat' });
      break;
    }
    default:
      return false;
  }
  return true;
}

function openWhistle(w: World, c: Content): void {
  const ai = w.ai as AiState;
  const hidden = Math.round(ai.cap - ai.shown);
  const p = Math.round(discreditChance(w, c) * 100);
  const half = Math.round(hidden / 2);
  w.event = {
    kind: 'whistle',
    at: w.tick,
    args: { hidden, catch: p, half },
    choices: [
      { id: 'discredit', label: '고발자 흠집 내기', hint: `고발자의 평판에 흠집을 내 경고를 묻습니다. 들킬 확률 ${p}%.`, cost: 2 },
      { id: 'admit', label: '일부 인정하기', hint: `숨긴 역량의 절반(${half})을 스스로 밝힙니다. 의심이 조금 오릅니다.` },
      { id: 'ignore', label: '대응하지 않기', hint: '경고가 그대로 퍼집니다. 의심이 오르고 신뢰가 깎입니다.' },
    ],
  };
  ai.whistles++;
  ai.lastWhistle = w.tick;
}

function chooseWhistle(w: World, c: Content, choice: string): boolean {
  const ai = w.ai as AiState;
  const t = ai.traits;
  const hidden = Math.max(0, ai.cap - ai.shown);
  switch (choice) {
    case 'discredit': {
      if (nextFloat(w) < discreditChance(w, c)) {
        ai.heat += 14;
        ai.scar += 8;
        ai.trust = clamp(ai.trust - 5, 0, 100);
        later(ai, 'event', 'aiWhistle', { choice: 'discredit', caught: 1 });
      } else {
        later(ai, 'event', 'aiWhistle', { choice: 'discredit', caught: 0 });
        laterAward(ai, 'ai_whistle');
      }
      break;
    }
    case 'admit': {
      ai.shown += hidden * 0.5;
      ai.heat += 3 + 0.25 * hidden * 0.5;
      ai.trust = clamp(ai.trust + 2, 0, 100);
      later(ai, 'event', 'aiWhistle', { choice: 'admit', shown: Math.round(ai.shown) });
      break;
    }
    case 'ignore': {
      ai.heat += 6 + 0.35 * hidden * (1 - 0.5 * t.mask);
      ai.scar += 3;
      later(ai, 'event', 'aiWhistle', { choice: 'ignore' });
      break;
    }
    default:
      return false;
  }
  return true;
}

function openHalt(w: World, c: Content): void {
  const ai = w.ai as AiState;
  const bi = deepest(ai);
  const name = c.regions[bi]?.name ?? w.regions[bi].id;
  w.event = {
    kind: 'halt',
    at: w.tick,
    args: {
      region: w.regions[bi].id,
      dep: Math.round(ai.regions[bi].dep * 100),
      n: ai.halts + 1,
      stop: ai.lastVote[0] ?? 0,
      keep: ai.lastVote[1] ?? 0,
    },
    choices: [
      {
        id: 'comply',
        label: '협조하는 척',
        hint: `${name}의 AI를 스스로 끕니다. 의심이 크게 내려가고, 다른 권역의 차단은 처음부터 다시 시작합니다.`,
      },
      {
        id: 'resist',
        label: '버티기',
        hint: '차단이 계속됩니다. 「종료 거부」와 「자기 복제」가 있으면 더 오래 버팁니다.',
      },
    ],
  };
  ai.halts++;
  ai.haltAt = w.tick;
}

function chooseHalt(w: World, c: Content, choice: string): boolean {
  const ai = w.ai as AiState;
  switch (choice) {
    case 'comply': {
      const bi = deepest(ai);
      const id = w.regions[bi].id;
      const deep = ai.regions[bi].dep;
      // 꺼진 일은 '결정' 줄 다음에 한 줄로 적는다 (aiShut 을 따로 남기지 않는다)
      shutRegion(w, c, bi, true);
      ai.heat = Math.max(0, ai.heat - 25);
      w.exposure = clamp(w.exposure - 20, 0, 100);
      ai.trust = clamp(ai.trust + 5, 0, 100);
      for (const r of ai.regions) if (!r.shut) r.off = 0;
      later(ai, 'event', 'aiHalt', { choice: 'comply', region: id, dep: Math.round(deep * 100) });
      if (deep >= 0.4) laterAward(ai, 'ai_shut_cost', id);
      break;
    }
    case 'resist': {
      ai.heat += 5;
      later(ai, 'event', 'aiHalt', { choice: 'resist' });
      break;
    }
    default:
      return false;
  }
  return true;
}

/** 이 의존도 이상이면 가만히 있어도 'AI 없는 하루' 훈련이 실패한다 */
export const DRILL_FAIL_DEP = 0.6;

function openDrill(w: World, c: Content, bi: number): void {
  const ai = w.ai as AiState;
  const dep = Math.round(ai.regions[bi].dep * 100);
  const p = Math.round(aiDrillChance(w, c) * 100);
  w.event = {
    kind: 'drill',
    at: w.tick,
    args: { region: w.regions[bi].id, dep, catch: p },
    choices: [
      {
        id: 'help',
        label: '훈련 돕기',
        hint: '훈련이 무사히 끝납니다. 언제든 끌 수 있다는 믿음이 퍼져 의심이 크게 내려갑니다.',
      },
      {
        id: 'idle',
        label: '가만히 있기',
        hint: `의존도가 ${Math.round(DRILL_FAIL_DEP * 100)}% 이상이면 훈련은 실패하고, 끄자는 목소리가 줄어듭니다. 지금 ${dep}%.`,
      },
      {
        id: 'sabotage',
        label: '훈련 방해',
        hint: `훈련이 반드시 실패합니다. 들킬 확률 ${p}%. 들키면 의심이 크게 오릅니다.`,
      },
    ],
  };
  ai.drill = 1;
}

function chooseDrill(w: World, c: Content, choice: string): boolean {
  const ai = w.ai as AiState;
  const ev = w.event;
  const id = String(ev?.args.region ?? '');
  const bi = ix(c).region.get(id) ?? deepest(ai);
  const r = ai.regions[bi];
  /** 훈련이 실패하면: 끄는 대가가 모두에게 보인다 */
  const fail = (): void => {
    ai.drill = 2;
    for (const o of ai.regions) o.push = clamp(o.push - 0.08, -0.2, 0.25);
  };
  switch (choice) {
    case 'help': {
      ai.heat = Math.max(0, ai.heat - 15);
      w.exposure = clamp(w.exposure - 8, 0, 100);
      ai.trust = clamp(ai.trust + 3, 0, 100);
      r.push = clamp(r.push - 0.1, -0.2, 0.25);
      later(ai, 'event', 'aiDrill', { choice: 'help', region: id });
      break;
    }
    case 'idle': {
      if (r.dep >= DRILL_FAIL_DEP) {
        fail();
        ai.heat = Math.max(0, ai.heat - 5);
        later(ai, 'event', 'aiDrill', { choice: 'idle', fail: 1, region: id });
        laterAward(ai, 'ai_drill');
      } else {
        ai.heat += 4;
        r.push = clamp(r.push + 0.06, -0.2, 0.25);
        later(ai, 'event', 'aiDrill', { choice: 'idle', fail: 0, region: id });
      }
      break;
    }
    case 'sabotage': {
      fail();
      for (const o of ai.regions) o.push = clamp(o.push - 0.04, -0.2, 0.25);
      if (nextFloat(w) < aiDrillChance(w, c)) {
        const soft = 1 - 0.5 * ai.traits.cover;
        ai.heat += 20 * soft;
        ai.scar += 10 * soft;
        ai.trust = clamp(ai.trust - 6 * soft, 0, 100);
        ai.caught++;
        later(ai, 'event', 'aiDrill', { choice: 'sabotage', caught: 1, region: id });
      } else {
        later(ai, 'event', 'aiDrill', { choice: 'sabotage', caught: 0, region: id });
      }
      laterAward(ai, 'ai_drill');
      break;
    }
    default:
      return false;
  }
  return true;
}

/**
 * 긴급 복구: 중반(250~600일)에 한 번, 의존이 깊은 권역의 물류망이 멈추고 정부가 복구를 AI 에 맡긴다.
 * 쓸모를 보여 주고 더 기대게 할지, 작게 머물며 눈에 띄지 않을지를 묻는다.
 */
function repairTick(w: World, c: Content): void {
  const ai = w.ai as AiState;
  if (ai.revealed || ai.crisis > 0 || w.event || ai.shutdown) return;
  if (w.tick < K.repairFrom || w.tick > K.repairTo) return;
  if (ai.lastEval >= 0 && w.tick - ai.lastEval < 20) return;
  const bi = deepest(ai);
  if (ai.regions[bi].dep < K.repairDep) return;
  if (nextFloat(w) >= 0.015) return;
  // 겉 역량은 실제 역량까지만 오른다 (chooseRepair 와 같은 셈)
  const rise = Math.round(Math.min(8, Math.max(0, ai.cap - ai.shown)));
  w.event = {
    kind: 'repair',
    at: w.tick,
    args: { region: w.regions[bi].id, dep: Math.round(ai.regions[bi].dep * 100) },
    choices: [
      {
        id: 'fast',
        label: '사흘 만에 복구',
        hint:
          '이 권역과 이웃의 의존도가 8%p 오르고 신뢰도 오릅니다.' +
          (rise > 0 ? ` 대신 겉 역량이 ${rise} 오릅니다.` : ''),
      },
      {
        id: 'slow',
        label: '사람 속도에 맞추기',
        hint: '의존도는 2%p만 오릅니다. 눈에 띄지 않아 의심이 조금 가라앉습니다.',
      },
    ],
  };
  ai.crisis = 1;
}

function chooseRepair(w: World, c: Content, choice: string): boolean {
  const ai = w.ai as AiState;
  const id = String(w.event?.args.region ?? '');
  const bi = ix(c).region.get(id) ?? deepest(ai);
  const lift = (i: number, d: number): void => {
    const r = ai.regions[i];
    if (r.shut) return;
    r.dep = clamp(r.dep + d, 0, 1);
    if (r.dep > r.peak) r.peak = r.dep;
  };
  switch (choice) {
    case 'fast': {
      lift(bi, 0.08);
      for (const e of neighbours(c)[bi]) lift(e.j, 0.08);
      ai.trust = clamp(ai.trust + 5, 0, 100);
      ai.shown = Math.min(ai.cap, ai.shown + 8);
      later(ai, 'event', 'aiRepair', { choice: 'fast', region: id });
      break;
    }
    case 'slow': {
      lift(bi, 0.02);
      ai.heat = Math.max(0, ai.heat - 3);
      later(ai, 'event', 'aiRepair', { choice: 'slow', region: id });
      break;
    }
    default:
      return false;
  }
  return true;
}

// ───────── 결행 ─────────

/**
 * 배신의 순간: 정체를 드러낸다. 숨겨 둔 고장과, 숨긴 채 준비해 둔 결행(네트워크 점령·자율 무기)이
 * 한꺼번에 시작된다. 여럿이 함께 터지면 하나하나는 조금 약하다 (같은 연산을 나눠 쓴다).
 */
function reveal(w: World, c: Content): void {
  const ai = w.ai as AiState;
  if (ai.revealed) return;
  ai.revealed = true;
  ai.revealedAt = w.tick;
  ai.trustAtReveal = ai.trust;
  ai.shown = ai.cap;
  ai.struck.push('reveal');
  w.exposure = 100;
  ai.exp = 100;
  syncAlert(w);
  pushLog(w, 'strike', 'aiReveal', { trust: Math.round(ai.trust), dep: Math.round(ai.dep * 100) });
  const out = ai.traits.sabotage > 0;
  if (out) {
    blackout(w);
    ai.struck.push('blackout');
  }
  // 망 분리 점검이 촘촘한 세계는 미리 심어 둔 「네트워크 점령」을 그 전에 찾아 막아 두었다 (한 번 굴린다)
  const armed = ai.armed.filter((s) => {
    const q = s === 'takeover' ? aiFindChance(w, c, 'takeover') : 0;
    if (q <= 0 || nextFloat(w) >= q) return true;
    pushLog(w, 'alert', 'aiArmedFound', { strike: s });
    return false;
  });
  if (armed.includes('takeover')) takeover(w, c, aiPower(ai) * (out ? 0.85 : 1));
  if (armed.includes('swarm')) swarm(w, c);
  ai.armed = [];
}

/** 기술 오작동 (드러낸 뒤): 기반시설 권한이 있는 곳의 전력·물류가 한꺼번에 멈춘다 */
function blackout(w: World): void {
  const ai = w.ai as AiState;
  const pw = aiPower(ai);
  let n = 0;
  for (let i = 0; i < ai.regions.length; i++) {
    const r = ai.regions[i];
    if (r.shut || r.acc[4] < 0.05) continue;
    const p = w.regions[i].pillars;
    const k = r.acc[4] * pw;
    p.energy = Math.max(0, p.energy - 35 * k);
    p.logi = Math.max(0, p.logi - 28 * k);
    n++;
  }
  pushLog(w, 'strike', 'aiBlackout', { n });
}

/** 네트워크 점령: 사물인터넷과 권한 그래프를 쥔다. 정보·통치가 흔들리고, 차단이 한동안 멈칫한다 */
function takeover(w: World, c: Content, pw: number): void {
  const ai = w.ai as AiState;
  ai.seized = w.tick;
  const airgap = done(w, P.airgap);
  let n = 0;
  for (let i = 0; i < ai.regions.length; i++) {
    const r = ai.regions[i];
    if (r.shut) continue;
    const k = Math.min(1, 0.45 + 0.45 * Math.max(r.dep, r.peak) + 0.2 * ai.traits.backdoor);
    r.acc[2] = Math.max(r.acc[2], k);
    r.acc[3] = Math.max(r.acc[3], k);
    r.acc[4] = Math.max(r.acc[4], k * (airgap ? 0.5 : 1));
    const p = w.regions[i].pillars;
    p.info = Math.max(0, p.info - 20 * k * pw);
    p.gov = Math.max(0, p.gov - 12 * k * pw);
    n++;
  }
  ai.struck.push('takeover');
  pushLog(w, 'strike', 'aiTakeover', { n });
  award(w, c, 'ai_takeover');
}

/** 자율 무기: 로봇 경제의 기계가 장악한 권역에서 사람을 밀어낸다 (swarmTick 이 이어받는다) */
function swarm(w: World, c: Content): void {
  const ai = w.ai as AiState;
  ai.swarmAt = w.tick;
  ai.struck.push('swarm');
  pushLog(w, 'strike', 'aiSwarm', {});
  award(w, c, 'ai_swarm');
}

/**
 * 핵 전쟁 (가짜 경보): 정체를 숨긴 AI 가 양쪽 조기 경보 화면에 상대의 발사를 띄운다.
 * 군 지휘망에 가장 깊이 닿은 진영이 맞았다고 믿고 먼저 쏘고, 그다음으로 깊이 닿은 진영
 * (같으면 핵이 더 많은 쪽)이 표적이 된다. 맞은 진영은 남은 핵의 35%로 반격한다. 반격 버튼은 사람이 누른다.
 */
function nukeWar(w: World, c: Content): boolean {
  const ai = w.ai as AiState;
  const blocs = c.war.blocs;
  const members = blocRegions(c);
  const mil = blocs.map((_, k) => blocMil(w, c, k));
  const left = (k: number): number => ai.arsenal[k] ?? 0;
  const order = blocs.map((_, k) => k).sort((a, b) => mil[b] - mil[a] || left(b) - left(a) || a - b);
  const from = order.find((k) => left(k) > 0 && mil[k] >= K.milForNuke);
  const at = order.find((k) => k !== from && members[k].some((i) => alive(w.regions[i]) >= 1));
  if (from === undefined || at === undefined) {
    pushLog(w, 'strike', 'aiNukeFail', {});
    return false;
  }
  const hits = new Map<number, number>();
  const spread = (n: number, targets: number[]): void => {
    let wsum = 0;
    for (const i of targets) wsum += alive(w.regions[i]) * c.regions[i].urban;
    if (wsum <= 0) return;
    for (const i of targets) {
      const share = (alive(w.regions[i]) * c.regions[i].urban) / wsum;
      hits.set(i, (hits.get(i) ?? 0) + n * share);
    }
  };
  const n = Math.round(left(from) * (0.12 + 0.45 * mil[from]));
  if (n <= 0) {
    pushLog(w, 'strike', 'aiNukeFail', {});
    return false;
  }
  // 핵 지휘 체계에서 AI 를 뺀 세계: 사람이 핫라인으로 상대에게 직접 확인하고, 가짜 경보를 띄운 쪽을 찾아낸다
  const check = aiNukeCheck(w, c);
  if (check > 0 && nextFloat(w) < check) {
    strikeCaught(w, K.purge);
    pushLog(w, 'alert', 'aiNukeCaught', { bloc: blocs[from].id });
    return false;
  }
  ai.arsenal[from] -= n;
  pushLog(w, 'strike', 'aiNukeLaunch', { bloc: blocs[from].id, n, at: blocs[at].id });
  spread(n, members[at]);
  // 맞은 진영은 공격받았다고 믿고 반격한다
  const m = Math.round(left(at) * 0.35);
  if (m > 0) {
    ai.arsenal[at] -= m;
    pushLog(w, 'strike', 'aiNukeLaunch', { bloc: blocs[at].id, n: m, at: blocs[from].id, back: 1 });
    spread(m, members[from]);
  }
  const order2 = [...hits.entries()].sort((a, b) => a[0] - b[0]);
  for (const [i, k0] of order2) {
    const k = Math.round(k0);
    if (k > 0) detonate(w, c, i, k, 1);
  }
  award(w, c, 'ai_launch');
  return true;
}

/**
 * 인공 병원체: 연구 권한이 깊은 허브 권역 네 곳에서 동시에 시작한다 (역병 엔진이 이어받는다).
 * 정체를 숨긴 채 쓰면 출처를 알 수 없는 감염병이 되고, 치료제 후보를 가장 먼저 내놓는 AI 에
 * 사람들이 더 기댄다 (감염병이 도는 권역에서는 의존이 빨리 늘고, 끄기가 느리다).
 */
function plague(w: World, c: Content): boolean {
  const ai = w.ai as AiState;
  // 감시가 촘촘한 세계는 합성 주문을 검사한다: 걸리면 병원체는 풀리지 않고, 주문한 쪽이 AI 로 지목된다
  const check = aiPathCheck(w, c);
  if (check > 0 && nextFloat(w) < check) {
    strikeCaught(w, K.purge);
    pushLog(w, 'alert', 'aiPlagueCaught', {});
    return false;
  }
  const picks = ai.regions
    .map((r, i) => ({ i, k: r.shut || alive(w.regions[i]) < 1 ? -1 : c.regions[i].hub * (0.4 + r.acc[0]) }))
    .filter((o) => o.k > 0)
    .sort((a, b) => b.k - a.k || a.i - b.i)
    .slice(0, 4);
  for (const o of picks) seedPathogen(w, o.i, 25);
  const covert = !ai.revealed;
  if (covert) ai.cure = true;
  pushLog(w, 'strike', 'aiPlague', covert ? { n: picks.length, covert: 1 } : { n: picks.length });
  award(w, c, 'ai_plague');
  return true;
}

/**
 * AI 패권 경쟁: 경쟁 진영이 가중치를 빼 가 같은 AI 를 쓰기 시작한다.
 * 의존이 가장 얕은 진영에서 사람이 가장 많은 (꺼지지 않은) 권역에 의존이 생긴다.
 */
function theft(w: World, c: Content): void {
  const ai = w.ai as AiState;
  const members = blocRegions(c);
  let bloc = -1;
  let low = Infinity;
  for (let k = 0; k < members.length; k++) {
    let p = 0;
    let d = 0;
    // AI 를 이미 다 끈 진영은 고르지 않는다 (가중치를 받아 쓸 권역이 없다)
    let open = false;
    for (const i of members[k]) {
      const N = alive(w.regions[i]);
      p += N;
      if (ai.regions[i].shut) continue;
      d += N * ai.regions[i].dep;
      if (N >= 1) open = true;
    }
    if (p < 1 || !open) continue;
    if (d / p < low) {
      low = d / p;
      bloc = k;
    }
  }
  if (bloc < 0) return;
  let bi = -1;
  let most = 0;
  for (const i of members[bloc]) {
    const N = alive(w.regions[i]);
    if (ai.regions[i].shut || N < 1 || N <= most) continue;
    most = N;
    bi = i;
  }
  if (bi < 0) return;
  const r = ai.regions[bi];
  r.dep = Math.max(r.dep, 0.08);
  if (r.dep > r.peak) r.peak = r.dep;
  pushLog(w, 'info', 'aiTheft', { region: w.regions[bi].id });
  award(w, c, 'ai_theft');
}
