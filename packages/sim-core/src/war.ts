/**
 * 전쟁 계열 — AI 군비 경쟁이 위기를 기계의 속도로 끌어올린다.
 *
 * 엔진이 부르는 자리 (이름과 모양을 바꾸지 말 것):
 *  warInit      createWorld 끝에서 한 번. w.war 를 만든다
 *  warRecompute 노드를 산 뒤. 특성을 다시 계산한다
 *  warTick      매 틱 (bioTick 다음). 긴장·위기·사다리·인류 프로젝트
 *  warStress    매 틱 (bioStress 다음). 기둥 스트레스를 '더한다' (핵겨울은 nuke.ts 가 따로 더한다)
 *  warTrigger   노드의 trigger 가 있을 때 (획득 직후)
 *  warChoose    선택 사건(w.event)에 플레이어가 답했을 때. 처리했으면 w.event 를 null 로
 *  warEnd       매 틱 끝. 판이 끝났으면 이유를, 아니면 null
 *  warHistory   10틱마다. 그래프용 계열 지표
 *  warUnique    판정. 계열 고유 점수 '아무도 원치 않음' (0..1) 과 화면 근거
 *  warCostMult  노드 비용 배율
 *  warLocked    노드가 전쟁만의 조건(minRung 말고 더) 때문에 아직 잠겼는가
 *
 * 리듬: 느린 조성 → 몇 분의 폭발 → 긴 겨울.
 *  - 진영 쌍마다 긴장이 쌓이고, 긴장이 높은 쌍의 불씨 권역에서 위기가 터진다.
 *  - 위기는 사다리 0~7 을 오르내린다. 열(heat)이 100 에 닿으면 한 단 오르고, 충분히 식고 오래 머물러야 한 단 내려온다.
 *    열의 원천은 넷이다: 의도 · 오경보 · 오인 · 자동 반응. 오를 때 가장 많이 보탠 원천이 그 걸음의 원인이 된다.
 *  - 의도는 높은 단에서 급히 약해진다 (사람은 핵을 원하지 않는다). 그 위는 오경보·오인·자동 반응의 몫이다.
 *  - 확실한 보복: 두 진영 모두 큰 비축이면 핵 위협 위에서 서로 쉽게 물러선다 (선제공격 유인이 이것을 없앤다).
 *  - 양쪽 의존도가 '자동 대응'(4) 이상이면 섬광 전쟁: 한 틱에 두세 단. 자동 반격이 있으면 '작전 계획'(3) 부터.
 *  - 높은 단에서 오경보가 걸러지지 않으면 '페트로프의 순간'(선택 사건)이 판을 멈춘다 (한 판에 세 번까지).
 *    위기가 처음 핵 위협 단에 오르면 '물러설 길'(비밀 협상, 선택 사건)이 열릴 수 있다 (한 판에 두 번까지).
 *  - 제한 핵 사용 · 전면 교환은 nuke.ts 의 detonate() 를 쓴다. 그을음이 겨울이 되고, 겨울이 식량을 무너뜨린다.
 *    전면 교환을 치른 두 진영만 싸움을 멈춘다. 다른 진영 사이의 위기는 이어진다.
 */
import type {
  BlocState,
  ClimbCause,
  Content,
  CrisisState,
  EndReason,
  NodeDef,
  PendingEvent,
  RegionDef,
  StageMods,
  Trigger,
  WarState,
  WarTraits,
  World,
} from './types';
import { T } from './tuning';
import { alive, clamp, ix, prepOf, pushLog, stageOf, syncAlert } from './util';
import { nextFloat } from './rng';
import { award } from './discovery';
import { NUKE, detonate } from './nuke';
import { seedPathogen } from './bio';

export const WAR_BASE: WarTraits = {
  race: 1,
  auto: 0,
  erode: 0,
  haste: 0,
  falseAlarm: 1,
  blind: 0,
  ambig: 0,
  deceive: 0,
  provoke: 1,
  escalate: 1,
  silence: 0,
  stick: 0,
  flash: 0,
  threshold: 0,
  deadhand: 0,
  ally: 0,
  limited: 1,
  allout: 0,
  cities: 1,
  soot: 1,
  cyber: 0,
  swarm: 0,
  blockade: 0,
  famine: 0,
  hoard: 0,
  unrest: 0,
  calm: 1,
  stall: 0,
  plague: 0,
  build: 0,
  first: 0,
  entangle: 0,
  costMult: 1,
};

/** 사다리의 단 (이름은 content 가 붙인다) */
export const RUNG = {
  calm: 0,
  friction: 1,
  crisis: 2,
  standoff: 3,
  clash: 4,
  signal: 5,
  limited: 6,
  exchange: 7,
} as const;
export const TOP_RUNG = 7;

/** 사다리를 오른 원인 */
export const CAUSE_INTENT: ClimbCause = 0;
export const CAUSE_FALSE: ClimbCause = 1;
export const CAUSE_MIS: ClimbCause = 2;
export const CAUSE_AUTO: ClimbCause = 3;

/** 군 AI 의존도 '자동 대응' — 양쪽이 이 위면 섬광 전쟁이 열린다 (자동 반격이 있으면 WAR.flashGate) */
export const AUTO_RESPONSE = 4;

/**
 * 조정 가능한 수치 (게임용 추정치. packages/balance/src/warBot.ts 로 맞춘다).
 * 배열은 지금 단(0..7)으로 찾는다.
 */
export const WAR = {
  // ── 긴장 ──
  /** 쌍의 바탕 긴장과 시작 긴장 */
  pairBase: 18,
  tensionStart: 14,
  /** 출발 권역이 불씨인 쌍에 더하는 바탕 긴장 (스테이지의 tension 이 바꾼다) */
  startFlash: 18,
  /** 출발 진영이 낀 쌍에 더하는 바탕 긴장 */
  startBloc: 6,
  /** 바탕 긴장이 기본값으로 식는 속도 (하루). 시간이 규범을 만든다 */
  baseFade: 1 / 900,
  /** 긴장이 목표로 오르는 / 내려가는 속도 (하루) */
  tUp: 0.012,
  tDown: 0.006,
  /** 진영 의존도 1 · 위기 단 1 · 핵 사용 이후가 목표 긴장에 더하는 값 */
  depTension: 4,
  rungTension: 8,
  /** 위기 단이 긴장에 보태는 몫은 교전(4) 에서 멈춘다. 벼랑 끝에서는 의지보다 두려움이 커진다 */
  rungTensionCap: 4,
  /** 핵을 쏜 진영이 낀 쌍의 목표 긴장 덤 */
  nukeTension: 12,
  /** 동맹 연루: 이웃 위기 한 단마다 더하는 긴장 · 쌍마다의 상한 */
  spillTension: 5,
  spillCap: 15,
  /** 쌍의 긴장이 이만큼 오르면 '긴장 고조' 발견 */
  tensionFind: 50,

  // ── 진영 ──
  /** 군 AI 의존도가 오르는 기본 속도 (하루) */
  depRate: 0.0012,
  /** 출발 진영의 시작 의존도 덤 */
  startDep: 0.8,
  /** 의존이 2 를 넘으면 인간 통제가 깎이는 세기 */
  erodeBase: 0.22,
  erodeTrait: 0.3,
  /** 실제 인간 확인이 이 아래면 '형식적 승인' 발견 */
  rubber: 0.9,
  /** 작은 비축(2,000기 미만)이 경쟁 속에 느는 속도 (하루, 처음 비축의 몫) */
  buildRate: 0.00035,
  /** 선제공격 유인: 두 진영 모두 이만큼 넘는 탄두를 가진 쌍의 억지가 흔들린다 */
  bigArsenal: 1000,
  /** 선제공격 유인 1 이 그런 쌍에 더하는 목표 긴장 · 위기 빈도 배율 덤 · 교전·핵 위협 단의 의도 배율 덤 */
  firstTension: 10,
  firstIgnite: 1,
  firstIntent: 0.8,
  /**
   * 확실한 보복: 두 진영 모두 큰 비축이면 먼저 쏴도 보복을 피할 수 없다. 핵 위협·제한 핵 사용 단에서
   * 의도·오인·자동 반응의 열이 줄고 내려오는 힘이 커진다. 선제공격 유인이 있으면 사라진다 (안정-불안정 역설)
   */
  secureIntent: 0.4,
  secureMis: 0.5,
  secureAuto: 0.5,
  secureBrake: 1.5,

  // ── 위기 ──
  /** 위기가 터질 하루 확률의 눈금. 긴장이 igniteFrom 을 넘으면 오른다 */
  ignite: 0.011,
  igniteFrom: 30,
  maxCrises: 3,
  /** 위기가 끝난 쌍이 다시 불붙기까지 (일) */
  cooldown: 45,
  /** 동맹 연루로 이웃 쌍에 붙는 불의 하루 확률 (교전 위 한 단마다) */
  spillIgnite: 0.004,

  // ── 사다리 ──
  /** 의도의 열: 긴장 f(T) = ((T-30)/50)^1.5 에 곱한다. 높은 단일수록 사람은 망설인다 */
  intentK: 5,
  intent: [1, 1, 0.85, 0.6, 0.3, 0.1, 0, 0],
  /** 전면 교환 교리가 있을 때 마지막 단을 의도로 오르는 몫 */
  allout: 0.3,
  /** 핵 문턱 낮춤: 교전 위에서 의도의 열 배율 덤 */
  thresholdBoost: 1.5,
  /** 오인의 열. 조작 영상은 위기 초반에 가장 잘 통하고, 핵 위협부터는 지도부가 사실부터 확인하려 든다 */
  misK: 2,
  mis: [0.6, 0.9, 1.1, 1.2, 1.15, 0.9, 0.6, 0.3],
  /** 이중 용도 지휘망: 교전·핵 위협·제한 핵 사용 단의 오인 (misK × entangleK × 단 배율). 오경보를 걸러 낼 확률도 깎는다 */
  entangleK: 0.5,
  entangleRung: [1, 1.1, 0.9],
  entangleCatch: 0.1,
  /** 자동 반응의 열: (평균 의존도/5)^2 에 곱한다 */
  autoK: 3,
  auto: [0.5, 0.7, 0.9, 1, 1.2, 1.2, 1.1, 1],
  /** 제한 핵 사용 뒤 마지막 단: 죽은 손도 전면 교환 교리도 없으면 자동 반응이 이만큼으로 준다 */
  autoLast: 0.15,
  /** 인간 최종 승인이 교전 위의 자동 반응에 남기는 몫 */
  finalGate: 0.3,
  /** 내려오는 힘 (하루) */
  brakeK: 1,
  /** 같은 단에 오래 머물수록 내려오는 힘이 커진다 (일) */
  dwellScale: 150,
  /** 벼랑 끝의 두려움: 대치 위 한 단마다 내려오는 힘 덤 */
  brink: 0.12,
  /** 단마다 내려오는 힘 배율: 마찰·위기 단의 작은 충돌은 쉽게 커진다 (낮은 단에서 몇 년씩 맴돌지 않게) */
  rungBrake: [1, 0.6, 0.8, 1, 1, 1, 1, 1],
  /** 내려오려면 열이 이만큼 음수여야 하고, 이만큼 머물러야 한다 */
  desc: [0, 30, 50, 70, 90, 100, 110, 120],
  dwell: [0, 10, 20, 30, 45, 60, 60, 60],
  /** 오를 때 남기는 열 */
  climbHeat: 0,

  // ── 오경보 ──
  /** 위기 하나의 하루 오경보 확률 눈금 */
  faP: 0.006,
  /** 걸러지지 않은 오경보가 더하는 열 × 단 배율 */
  faBurst: 45,
  fa: [0.4, 0.6, 0.8, 1, 1.3, 1.7, 2.2, 2.6],
  /** 페트로프의 순간: 이 단 이상, 한 판 최대 횟수, 간격 (일) */
  petrovRung: 4,
  petrovMax: 3,
  petrovGap: 120,
  /** 페트로프의 순간에 핫라인을 끊으면: 그 위기의 핫라인이 막히는 날 · 바로 오르는 종말 시계 */
  petrovCut: 30,
  petrovCutClock: 5,
  /**
   * 물러설 길: 위기가 처음 핵 위협 단에 오를 때 열리는 비밀 협상. 한 판 최대 횟수, 페트로프의 순간과 떨어져야 하는 날
   * (서로의 간격은 petrovGap). 타결 확률 = base + ctl × 인간 통제 + hot × 핫라인 − stick × 물러설 수 없음
   */
  offrampMax: 2,
  offrampApart: 60,
  offrampBase: 0.3,
  offrampCtl: 0.15,
  offrampHot: 0.2,
  offrampStick: 0.3,
  /** 강경안만 올리기의 확전 압력 · 협상 내용 흘리기가 협상을 깰 확률과 핫라인이 막히는 날 */
  offrampHard: 30,
  offrampLeak: 0.6,
  offrampCut: 30,
  /** 섬광 전쟁: 한 번 오를 때 더 오를 확률 = base + flash × perTrait */
  flashBase: 0.22,
  flashPer: 0.1,
  /** 자동 반격(flash > 0)이 있으면 섬광 전쟁의 문턱이 '작전 계획'으로 내려간다 */
  flashGate: 3,

  // ── 핵 ──
  /** 제한 핵 사용: 한쪽이 쏘는 탄두 */
  limitedN: 50,
  /** 전면 교환: 남은 탄두 가운데 쏘는 몫 (대량 보복 교리 하나마다 +allFrac 배) */
  exchangeFrac: 0.3,
  allFrac: 0.6,
  /** 전면 교환에서 한쪽이 쏘는 상한 = overkill × 상대의 전체 비축 + overkillBase */
  overkill: 2,
  overkillBase: 300,
  /** 성층권 그을음의 상한 (Tg). 도시에서 탈 것은 한정돼 있다 (Xia 외 2022 의 가장 큰 시나리오 150 Tg) */
  sootCap: 180,
  /** 전면 교환 뒤 위기가 꺼지기까지 (일) */
  spentDays: 60,
  /** 전면 교환을 치른 진영이 낀 다른 위기: 핵 위협 이상이었다면 이만큼 더 타오르고, 그동안 오경보가 이 배로 잦다 */
  afterDays: 60,
  afterAlarm: 2,

  // ── 피해 · 교역 ──
  /** 맞닿은 권역의 하루 피해 (교전 위 한 단마다) */
  frontDmg: 0.0012,
  /** 전쟁 피해가 아무는 속도 (하루) */
  dmgHeal: 1 / 700,
  /** 봉쇄 한 단위가 대치 위 한 단마다 교역 마비에 더하는 몫 */
  blockadeTrade: 0.12,
  /** 핵 사용 뒤 교역 마비 */
  strikeTrade: 0.15,
  /**
   * 겨울의 식량 배분 실패: 겨울 × famineK × 소득 계수 × (0.6 + 수입 의존) 를 식량 부담에 더한다.
   * Xia 외(2022)의 기근 수치는 교역이 멈춘다고 가정했다. 곡물 수출 금지가 없으면 교역과 비축이 첫해를 버텨 famineTrade 배로 준다
   */
  famineK: 1.4,
  famineTrade: 0.57,
  famineIncome: { low: 1, mid: 0.6, high: 0.25 } as Record<string, number>,
  /** 곡물 비축이 버티는 날 */
  grainDays: 540,
  /** 곡물 비축이 덜어 주는 식량 스트레스의 상한 */
  grainCover: 0.3,

  // ── 종말 시계 ──
  /** 긴장이 이 위로 오른 만큼만 시계를 민다 */
  clockFrom: 30,
  clockTension: 0.5,
  clockRung: 6,
  clockStrike: 25,
  clockWinter: 30,
  clockUp: 0.04,
  clockDown: 0.003,

  // ── 평화 ──
  peaceTension: 30,
  peaceDays: 180,
  peaceMin: 400,

  // ── 인류 프로젝트 ──
  /** 위기 단 하나마다 자금 덤 */
  fundRung: 0.12,
  /** 내려온 위기(대치 이상)가 가르친 교훈: 진행 중인 프로젝트에 더하는 몫 */
  lesson: 0.08,
} as const;

/** 인류 프로젝트 id (content 의 warProjects 와 같아야 한다) */
export const WAR_PROJECT = {
  hotline: 'w_hotline',
  dual: 'w_dual',
  final: 'w_final',
  dealert: 'w_dealert',
  breaker: 'w_breaker',
  prov: 'w_prov',
  treaty: 'w_treaty',
  grain: 'w_grain',
} as const;

type Hum = Record<keyof typeof WAR_PROJECT, boolean>;

function humOf(w: World): Hum {
  const done = (id: string): boolean => {
    for (const p of w.projects) if (p.id === id) return p.status === 'done';
    return false;
  };
  return {
    hotline: done(WAR_PROJECT.hotline),
    dual: done(WAR_PROJECT.dual),
    final: done(WAR_PROJECT.final),
    dealert: done(WAR_PROJECT.dealert),
    breaker: done(WAR_PROJECT.breaker),
    prov: done(WAR_PROJECT.prov),
    treaty: done(WAR_PROJECT.treaty),
    grain: done(WAR_PROJECT.grain),
  };
}

// ───────── 기하: 진영 · 쌍 · 불씨 (콘텐츠마다 한 번) ─────────

interface Geo {
  pairs: Array<[number, number]>;
  pairOf: number[][];
  /** 권역 순번 → 진영 순번 (-1 = 진영 밖) */
  regionBloc: number[];
  blocRegions: number[][];
  /** 쌍 → 불씨 권역 순번 (-1 = 없음) */
  flash: number[];
}

const geoCache = new WeakMap<Content, Geo>();

function geo(c: Content): Geo {
  let g = geoCache.get(c);
  if (g) return g;
  const blocs = c.war.blocs;
  const B = blocs.length;
  const x = ix(c);
  const pairs: Array<[number, number]> = [];
  const pairOf: number[][] = blocs.map(() => new Array<number>(B).fill(-1));
  for (let a = 0; a < B; a++) {
    for (let b = a + 1; b < B; b++) {
      pairOf[a][b] = pairOf[b][a] = pairs.length;
      pairs.push([a, b]);
    }
  }
  const regionBloc = c.regions.map(() => -1);
  const blocRegions: number[][] = blocs.map(() => []);
  blocs.forEach((bl, bi) => {
    for (const id of bl.regions) {
      const ri = x.region.get(id);
      if (ri !== undefined) {
        regionBloc[ri] = bi;
        blocRegions[bi].push(ri);
      }
    }
  });
  const flash = pairs.map(() => -1);
  const bIndex = new Map(blocs.map((b, i) => [b.id, i]));
  for (const f of c.war.flashpoints) {
    const a = bIndex.get(f.a);
    const b = bIndex.get(f.b);
    const ri = x.region.get(f.region);
    if (a === undefined || b === undefined || a === b || ri === undefined) continue;
    const p = pairOf[a][b];
    if (flash[p] < 0) flash[p] = ri;
  }
  g = { pairs, pairOf, regionBloc, blocRegions, flash };
  geoCache.set(c, g);
  return g;
}

/** 진영 쌍의 목록 (a < b). war.tension 의 순서와 같다 */
export function warPairs(c: Content): Array<[number, number]> {
  return geo(c).pairs;
}

function modsOf(w: World, c: Content): StageMods {
  return stageOf(w, c)?.mods ?? {};
}

function startBloc(w: World, c: Content): number {
  const ri = ix(c).region.get(w.cfg.startRegion);
  return ri === undefined ? -1 : geo(c).regionBloc[ri];
}

function crisisOn(st: WarState, p: number): CrisisState | null {
  for (const k of st.crises) if (k.pair === p) return k;
  return null;
}

/** 위도에 따른 겨울의 세기 (nuke.ts 와 같은 식) */
function latFactor(d: RegionDef): number {
  const a = Math.abs(d.lat);
  const band = a >= 40 ? 1 : a >= 20 ? 0.8 : 0.55;
  return band * (d.hemisphere === 'S' ? 0.75 : 1);
}

/** 다음 틱 nukeStress 가 쓸 겨울의 세기 (곡물 비축이 미리 덜어 낸다) */
function nextWinter(w: World): number {
  const nk = w.nuke;
  if (nk.soot <= 0.01 && nk.winter <= 0.001) return 0;
  const target = 1 - Math.exp(-nk.soot / NUKE.sootScale);
  return nk.winter + (target - nk.winter) * NUKE.winterRise;
}

/** 긴장 0..100 → 의도의 무게. 30 아래는 0, 80 이면 1 */
function tensionForce(T0: number): number {
  const x = clamp((T0 - 30) / 50, 0, 1.4);
  return Math.pow(x, 1.5);
}

function maxTension(st: WarState): number {
  let m = 0;
  for (const v of st.tension) if (v > m) m = v;
  return m;
}

function maxRung(st: WarState): number {
  let m = 0;
  for (const k of st.crises) if (k.rung > m) m = k.rung;
  return m;
}

/** 큰 비축끼리 맞선 쌍인가: 두 진영 모두 탄두가 bigArsenal 이상 (확실한 보복 · 선제공격 유인) */
function bigPair(st: WarState, a: number, b: number): boolean {
  return st.blocs[a].arsenal >= WAR.bigArsenal && st.blocs[b].arsenal >= WAR.bigArsenal;
}

/**
 * 진영의 실제 인간 확인 (결정 시간 단축이 깎는다) 0..3.
 * 화면의 '인간 통제' 이름표와 발사 승인 기록(approversOf)은 이 값을 쓴다.
 */
export function controlEff(b: BlocState, t: WarTraits): number {
  return b.control * (1 - 0.5 * clamp(t.haste, 0, 1));
}

/** 섬광 전쟁이 열리는 의존도: 보통 '자동 대응', 자동 반격이 있으면 '작전 계획' */
export function flashGate(t: WarTraits): number {
  return t.flash > 0 ? WAR.flashGate : AUTO_RESPONSE;
}

/** 전면 핵전쟁을 치른 진영인가 (옛 저장에는 spentBloc 이 없을 수 있다) */
function spentBloc(st: WarState, i: number): boolean {
  return st.spentBloc?.[i] === true;
}

/** 아직 꺼지지 않은 위기의 수 (전면 교환 뒤 꺼져 가는 위기는 자리를 차지하지 않는다) */
function liveCount(st: WarState): number {
  let n = 0;
  for (const k of st.crises) if (k.spent < 0) n++;
  return n;
}

// ───────── 초기화 · 특성 ─────────

export function warInit(w: World, c: Content): void {
  const g = geo(c);
  const m = modsOf(w, c);
  const sb = startBloc(w, c);
  const startRi = ix(c).region.get(w.cfg.startRegion) ?? -1;
  const blocs: BlocState[] = c.war.blocs.map((bl, bi) => {
    let pop = 0;
    let sci = 0;
    let high = 0;
    for (const ri of g.blocRegions[bi]) {
      const d = c.regions[ri];
      pop += d.pop;
      sci += d.science * d.pop;
      if (d.income === 'high') high += d.pop;
    }
    const s = pop > 0 ? sci / pop : 0.5;
    const h = pop > 0 ? high / pop : 0;
    const base = clamp(1.5 + 0.5 * h + (m.control ?? 0), 0, 3);
    let dep = 0.8 + 1.2 * s;
    if (bi === sb) dep += WAR.startDep + (m.auto ?? 0);
    return {
      control: base,
      base,
      dep: clamp(dep, 0, 5),
      arsenal: Math.round(bl.arsenal * (m.arsenal ?? 1)),
      fired: 0,
    };
  });
  // 출발 권역이 불씨인 쌍이 없으면 (예: 권력의 중심), 출발 진영이 낀 쌍 모두에 스테이지 긴장을 준다
  const flashStart = g.flash.some((ri) => ri === startRi);
  const base = g.pairs.map(([a, b], p) => {
    let v = WAR.pairBase;
    const withStart = a === sb || b === sb;
    if (withStart) v += WAR.startBloc;
    if (flashStart ? g.flash[p] === startRi : withStart) v += m.tension ?? WAR.startFlash;
    return v;
  });
  const st: WarState = {
    traits: { ...WAR_BASE },
    blocs,
    tension: base.map((v) => Math.max(WAR.tensionStart, v)),
    base,
    cool: g.pairs.map(() => 0),
    crises: [],
    top: 0,
    count: 0,
    climbs: [0, 0, 0, 0],
    falls: 0,
    alarms: 0,
    caught: 0,
    petrov: 0,
    petrovAt: -1,
    offramp: 0,
    offrampAt: -1,
    strikes: 0,
    approvers: -1,
    exchanged: false,
    spentBloc: blocs.map(() => false),
    dmg: c.regions.map(() => 0),
    trade: 0,
    grain: 0,
    calmDays: 0,
    hotCut: 0,
  };
  w.war = st;
  warRecompute(w, c);
}

/** 발원과 획득한 전쟁 노드에서 특성을 다시 계산한다 (사는 순서대로 add · mul · set). */
export function warRecompute(w: World, c: Content): void {
  const st = w.war;
  if (!st) return;
  const x = ix(c);
  const t: WarTraits = { ...WAR_BASE };
  const apply = (trait: string, op: 'add' | 'mul' | 'set', value: number): void => {
    if (!(trait in t)) return;
    const k = trait as keyof WarTraits;
    if (op === 'add') t[k] += value;
    else if (op === 'mul') t[k] *= value;
    else t[k] = value;
  };
  const origin = x.origin.get(w.cfg.originId);
  if (origin && origin.family === 'war') for (const [k, v] of Object.entries(origin.traits)) apply(k, 'set', v);
  for (const id of w.owned) {
    const n = x.node.get(id);
    if (!n || n.family !== 'war') continue;
    for (const e of n.effects) apply(e.trait, e.op, e.value);
  }
  t.haste = clamp(t.haste, 0, 1);
  t.silence = clamp(t.silence, 0, 1);
  t.stick = clamp(t.stick, 0, 0.9);
  st.traits = t;
}

// ───────── 한 틱 ─────────

function meanDependence(st: WarState): number {
  return st.blocs.length ? st.blocs.reduce((sum, bloc) => sum + bloc.dep, 0) / st.blocs.length : 0;
}

export function trackWarAdoption(w: World, node: string): void {
  const st = w.war;
  if (!st) return;
  const watches = st.adoptionWatches ??= [];
  const day = watches.find(watch => watch.day === w.tick);
  if (day) day.node = node;
  else watches.push({ day: w.tick, node, initial: meanDependence(st) });
}

export function warTick(w: World, c: Content): void {
  const st = w.war;
  if (!st) return;
  const g = geo(c);
  const m = modsOf(w, c);
  projectTick(w, c, st);
  const h = humOf(w);
  blocTick(w, c, st, h);
  const watches = st.adoptionWatches;
  if (watches?.length && w.tick >= watches[0].day + 30) {
    const due = watches.shift()!;
    pushLog(w, 'info', 'warAdoptionReview', { node: due.node, days: w.tick - due.day,
      initial: due.initial.toFixed(2), current: meanDependence(st).toFixed(2) });
  }
  tensionTick(w, c, g, st, m, h);
  spawnTick(w, c, g, st, m);
  for (const k of st.crises) {
    if (!crisisDay(w, c, g, st, m, h, k)) break;
  }
  endCrises(w, c, st);
  if (st.hotCut > 0) st.hotCut--;
  worldTick(w, c, g, st, m, h);
  clockTick(w, st);
  // 평화: 위기 없이 긴장이 낮은 날이 이어진다
  if (st.crises.length === 0 && maxTension(st) < WAR.peaceTension) st.calmDays++;
  else st.calmDays = 0;
}

function projectTick(w: World, c: Content, st: WarState): void {
  const x = ix(c);
  const prep = prepOf(w, c);
  const done = (id: string): boolean => w.projects.some((p) => p.id === id && p.status === 'done');
  const active = [];
  for (const ps of w.projects) {
    const def = x.project.get(ps.id);
    if (!def) continue;
    ps.rate = 0;
    if (ps.status === 'done') continue;
    const unlocked = w.alert >= def.minAlert && (def.requires ?? []).every(done);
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
  const fund =
    T.alert.funding[w.alert] *
    prep.projectSpeed *
    (0.5 + 0.5 * prep.coordination) *
    w.stats.science *
    (1 - 0.6 * clamp(st.traits.stall, 0, 1)) *
    (1 + WAR.fundRung * maxRung(st));
  const share = fund / Math.sqrt(active.length);
  for (const ps of active) {
    ps.rate = share;
    ps.progress += share;
    if (ps.progress >= ps.need) {
      ps.status = 'done';
      ps.doneAt = w.tick;
      ps.progress = ps.need;
      pushLog(w, 'project', 'projectDone', { project: ps.id });
      if (ps.id === WAR_PROJECT.grain) {
        st.grain = 1;
        w.hum.supplyPlan = true;
      }
    }
  }
}

function blocTick(w: World, c: Content, st: WarState, h: Hum): void {
  const t = st.traits;
  const g = geo(c);
  for (let i = 0; i < st.blocs.length; i++) {
    const b = st.blocs[i];
    let mt = 0;
    for (let p = 0; p < g.pairs.length; p++) {
      const [a, bb] = g.pairs[p];
      if ((a === i || bb === i) && st.tension[p] > mt) mt = st.tension[p];
    }
    // 의존: 경쟁과 자동화가 밀어 올리고, 조약이 묶는다
    const grow =
      WAR.depRate * t.race * (1 + 1.5 * t.auto) * (0.6 + mt / 100) * Math.max(0, 1 - b.dep / 5.5) * (h.treaty ? 0.25 : 1);
    b.dep = clamp(b.dep + grow, 0, 5);
    // 통제: 바탕 + 센서 교차 확인 + 인간 최종 승인 − 자동화 편향
    const erosion = (WAR.erodeBase + WAR.erodeTrait * t.erode) * Math.max(0, b.dep - 2);
    const target = clamp(b.base + (h.dual ? 0.6 : 0) + (h.final ? 1 : 0) - erosion, 0, 3);
    b.control += (target - b.control) * (target < b.control ? 0.006 : 0.012);
    if (b.dep >= flashGate(t)) award(w, c, 'war_reliance');
    // 승인하는 사람은 있지만 확인할 시간이 없다 (결정 시간 단축까지 친 실제 확인)
    if (controlEff(b, t) < WAR.rubber) award(w, c, 'war_rubber');
    // 작은 비축은 경쟁 속에 는다
    const a0 = c.war.blocs[i]?.arsenal ?? 0;
    if (a0 > 0 && a0 < 2000 && st.strikes === 0) b.arsenal += WAR.buildRate * t.race * (1 + 3 * t.build) * a0;
  }
}

function tensionTick(w: World, c: Content, g: Geo, st: WarState, m: StageMods, h: Hum): void {
  const t = st.traits;
  const allyK = t.ally + (m.alliance ?? 0);
  for (let p = 0; p < g.pairs.length; p++) {
    st.base[p] += (WAR.pairBase - st.base[p]) * WAR.baseFade;
    const [a, b] = g.pairs[p];
    const depAvg = (st.blocs[a].dep + st.blocs[b].dep) / 2;
    const k = crisisOn(st, p);
    let spill = 0;
    if (allyK > 0) {
      for (const o of st.crises) {
        if (o.pair === p || o.rung < 3) continue;
        if (o.a === a || o.a === b || o.b === a || o.b === b) spill += allyK * WAR.spillTension * (o.rung - 2);
      }
      spill = Math.min(spill, WAR.spillCap);
    }
    const first = t.first > 0 && bigPair(st, a, b) ? WAR.firstTension * t.first : 0;
    const target = clamp(
      st.base[p] * (0.55 + 0.45 * t.race) +
        WAR.depTension * depAvg +
        WAR.rungTension * (k ? Math.min(k.rung, WAR.rungTensionCap) : 0) +
        spill +
        first +
        (st.blocs[a].fired > 0 || st.blocs[b].fired > 0 ? WAR.nukeTension : 0) -
        (h.treaty ? 12 : 0) -
        (h.hotline ? 3 : 0),
      0,
      100,
    );
    const v = st.tension[p];
    st.tension[p] =
      v < target ? v + (target - v) * WAR.tUp : v - (v - target) * WAR.tDown * t.calm * (m.calm ?? 1);
    if (st.tension[p] >= WAR.tensionFind && g.flash[p] >= 0) award(w, c, 'war_tension', c.regions[g.flash[p]].id);
  }
}

function spawnTick(w: World, c: Content, g: Geo, st: WarState, m: StageMods): void {
  const t = st.traits;
  const allyK = t.ally + (m.alliance ?? 0);
  for (let p = 0; p < g.pairs.length; p++) {
    if (liveCount(st) >= WAR.maxCrises) return;
    if (w.tick < st.cool[p] || crisisOn(st, p)) continue;
    const [a, b] = g.pairs[p];
    // 전면 핵전쟁을 치른 진영은 더 싸울 힘이 없다
    if (spentBloc(st, a) || spentBloc(st, b)) continue;
    const v = st.tension[p];
    let pr = 0;
    if (v > WAR.igniteFrom) {
      pr = WAR.ignite * t.provoke * (m.ignite ?? 1) * Math.pow((v - WAR.igniteFrom) / (100 - WAR.igniteFrom), 1.3);
      if (t.first > 0 && bigPair(st, a, b)) pr *= 1 + WAR.firstIgnite * t.first;
    }
    let spill = 0;
    if (allyK > 0) {
      for (const o of st.crises) {
        if (o.rung < 4) continue;
        if (o.a === a || o.a === b || o.b === a || o.b === b) spill += WAR.spillIgnite * allyK * (o.rung - 3);
      }
    }
    if (pr + spill <= 0) continue;
    if (nextFloat(w) < pr + spill) {
      const k = startCrisis(w, c, g, st, p, 0, CAUSE_INTENT);
      if (k && spill > pr) {
        pushLog(w, 'strike', 'warSpill', { region: k.region });
        award(w, c, 'war_spill', k.region);
      }
    }
  }
}

/** 위기를 연다. 이미 있으면 그 위기에 열을 더한다 */
function startCrisis(
  w: World,
  c: Content,
  g: Geo,
  st: WarState,
  p: number,
  heat: number,
  cause: ClimbCause,
): CrisisState | null {
  const old = crisisOn(st, p);
  if (old) {
    addHeat(old, heat, cause);
    return null;
  }
  if (liveCount(st) >= WAR.maxCrises) return null;
  const [a, b] = g.pairs[p];
  let ri = g.flash[p];
  if (ri < 0) ri = g.blocRegions[b][0] ?? g.blocRegions[a][0] ?? 0;
  const k: CrisisState = {
    a,
    b,
    pair: p,
    region: c.regions[ri].id,
    rung: 1,
    heat: 0,
    started: w.tick,
    since: w.tick,
    peak: 1,
    src: [0, 0, 0, 0],
    cut: 0,
    spent: -1,
    until: -1,
    lim: -1,
  };
  addHeat(k, heat, cause);
  st.crises.push(k);
  st.count++;
  if (st.top < 1) st.top = 1;
  pushLog(w, 'strike', 'warCrisis', { region: k.region, a: c.war.blocs[a].id, b: c.war.blocs[b].id });
  award(w, c, 'war_crisis', k.region);
  return k;
}

function addHeat(k: CrisisState, v: number, cause: ClimbCause): void {
  if (v <= 0) return;
  k.heat += v;
  k.src[cause] += v;
}

/** 위기 하루. 선택 사건이 열리면 false (이번 틱의 나머지 위기는 건너뛴다) */
function crisisDay(w: World, c: Content, g: Geo, st: WarState, m: StageMods, h: Hum, k: CrisisState): boolean {
  if (k.rung <= 0) return true;
  if (k.cut > 0) k.cut--;
  if (k.spent >= 0) {
    k.spent++;
    return true;
  }
  // 전면 핵전쟁을 치른 진영이 낀 위기: 남은 날이 다 되면 꺼진다
  if (k.until >= 0 && w.tick >= k.until) {
    k.until = -1;
    k.spent = 0;
    return true;
  }
  const t = st.traits;
  const A = st.blocs[k.a];
  const B = st.blocs[k.b];
  const r = k.rung;
  const fog = m.fog ?? 1;
  const T0 = st.tension[k.pair];
  const ctl = (controlEff(A, t) + controlEff(B, t)) / 2;
  const depAvg = (A.dep + B.dep) / 2;
  const sil = clamp(t.silence + (k.cut > 0 ? 0.6 : 0) + (st.hotCut > 0 ? 0.4 : 0), 0, 1);
  const hot = h.hotline && k.cut <= 0 && st.hotCut <= 0;
  const dwell = w.tick - k.since;
  // 확실한 보복: 큰 비축끼리 맞선 쌍은 핵 위협 위에서 서로 물러선다 (선제공격 유인이 이 믿음을 없앤다)
  const secure = (r === RUNG.signal || r === RUNG.limited) && t.first <= 0 && bigPair(st, k.a, k.b);

  // 1) 의도
  let intent = WAR.intentK * t.escalate * tensionForce(T0) * WAR.intent[r];
  if (r >= 4) intent *= 1 + WAR.thresholdBoost * t.threshold;
  // 선제공격 유인: 2차 공격 능력이 흔들리면 '쓰지 않으면 잃는다'
  if ((r === 4 || r === 5) && t.first > 0 && bigPair(st, k.a, k.b)) intent *= 1 + WAR.firstIntent * t.first;
  if (r === 6 && t.allout > 0) intent = WAR.intentK * t.escalate * tensionForce(T0) * WAR.allout * t.allout;
  if (r >= 5 && h.dealert) intent *= 0.6;
  // 2) 오인
  let mis = WAR.misK * t.deceive * fog * (0.3 + T0 / 100) * WAR.mis[r] * (1 + 0.6 * sil);
  if (h.prov) mis *= 0.45;
  // 이중 용도 지휘망: 교전 중의 공격이 핵 지휘망을 건드려 선제공격의 전조로 읽힌다 (출처 인증으로는 줄지 않는다)
  if (t.entangle > 0 && r >= RUNG.clash && r <= RUNG.limited) {
    mis +=
      WAR.misK * WAR.entangleK * t.entangle * fog * (0.3 + T0 / 100) * WAR.entangleRung[r - RUNG.clash] * (1 + 0.6 * sil);
  }
  // 3) 자동 반응
  let auto = WAR.autoK * Math.pow(depAvg / 5, 2) * (1 + t.auto) * WAR.auto[r];
  if (h.breaker) auto *= 0.5;
  if (h.final && r >= 4 && t.deadhand <= 0) auto *= WAR.finalGate;
  if (r === 6 && t.deadhand <= 0 && t.allout <= 0) auto *= WAR.autoLast;
  if (r >= 5 && h.dealert) auto *= 0.7;
  if (secure) {
    intent *= WAR.secureIntent;
    mis *= WAR.secureMis;
    auto *= WAR.secureAuto;
  }
  if (r >= TOP_RUNG) {
    intent = 0;
    mis = 0;
    auto = 0;
  }
  // 4) 내려오는 힘: 사람의 확인 · 핫라인 · 시간 · 벼랑 끝의 두려움
  const brake =
    WAR.brakeK *
    (0.5 + 0.3 * ctl) *
    (hot ? 1.5 : 1) *
    (1 - 0.6 * sil) *
    (1 - 0.5 * t.stick) *
    (1 + dwell / WAR.dwellScale) *
    (1 + WAR.brink * Math.max(0, r - 3)) *
    WAR.rungBrake[r] *
    (h.treaty ? 1.25 : 1) *
    (secure ? WAR.secureBrake : 1);
  k.heat += intent + mis + auto - brake;
  k.src[CAUSE_INTENT] += intent;
  k.src[CAUSE_MIS] += mis;
  k.src[CAUSE_AUTO] += auto;

  // 5) 오경보 (전면 핵전쟁을 치른 진영이 낀 위기는 남은 날 동안 경보가 잦다)
  if (r < TOP_RUNG) {
    const pFA =
      WAR.faP * t.falseAlarm * fog * (0.5 + depAvg / 4) * (r >= 3 ? 1.3 : 1) * (k.until >= 0 ? WAR.afterAlarm : 1);
    if (nextFloat(w) < pFA) {
      const prep = prepOf(w, c);
      const catchP = clamp(
        0.3 +
          0.18 * ctl +
          (h.dual ? 0.15 : 0) +
          0.1 * (prep.detection - 1) -
          0.35 * t.blind -
          0.2 * t.haste -
          (r >= RUNG.clash ? WAR.entangleCatch * t.entangle : 0),
        0.05,
        0.92,
      );
      if (nextFloat(w) < catchP) {
        st.caught++;
        pushLog(w, 'info', 'warAlarmCaught', { region: k.region });
      } else {
        st.alarms++;
        award(w, c, 'war_false', k.region);
        const burst = WAR.faBurst * WAR.fa[r] * (r >= 3 ? 1 + t.ambig : 1) * (h.prov ? 0.8 : 1);
        if (
          r >= WAR.petrovRung &&
          st.petrov < WAR.petrovMax &&
          (st.petrovAt < 0 || w.tick - st.petrovAt >= WAR.petrovGap) &&
          !(st.offrampAt >= 0 && w.tick - st.offrampAt < WAR.offrampApart)
        ) {
          openPetrov(w, c, st, h, k, burst);
          return false;
        }
        addHeat(k, burst, CAUSE_FALSE);
        pushLog(w, 'strike', 'warAlarm', { region: k.region, rung: r });
      }
    }
  }

  // 6) 오르기 · 내려오기
  if (k.heat >= 100 && r < TOP_RUNG) {
    const peak = k.peak;
    climb(w, c, st, h, k);
    // 물러설 길: 위기가 처음 핵 위협 단에 오르면 두 진영 지도부가 비밀리에 협상을 시작한다
    if (peak < RUNG.signal && k.rung === RUNG.signal && offrampReady(w, st)) {
      openOfframp(w, c, st, h, k);
      return false;
    }
  } else if (k.heat <= -WAR.desc[r] && dwell >= WAR.dwell[r]) {
    k.rung--;
    k.since = w.tick;
    k.heat = 0;
    k.src = [0, 0, 0, 0];
    st.falls++;
    pushLog(w, 'info', 'warDown', { region: k.region, rung: k.rung });
  } else {
    k.heat = Math.max(k.heat, -WAR.desc[r] - 10);
  }
  return true;
}

/** 한 단 오른다. 원인은 이번 단에서 가장 많은 열을 보탠 것. 섬광 전쟁이면 더 오른다 */
function climb(w: World, c: Content, st: WarState, h: Hum, k: CrisisState): void {
  let cause: ClimbCause = CAUSE_INTENT;
  for (let i = 1; i < 4; i++) if (k.src[i] > k.src[cause]) cause = i as ClimbCause;
  const from = k.rung;
  rungUp(w, c, st, k, cause);
  flashCheck(w, c, st, h, k, from);
  k.heat = WAR.climbHeat;
  k.src = [0, 0, 0, 0];
}

function flashCheck(w: World, c: Content, st: WarState, h: Hum, k: CrisisState, from: number): void {
  const t = st.traits;
  const A = st.blocs[k.a];
  const B = st.blocs[k.b];
  if (k.rung >= TOP_RUNG || h.breaker) return;
  const gate = flashGate(t);
  if (A.dep < gate || B.dep < gate) return;
  if (nextFloat(w) >= WAR.flashBase + WAR.flashPer * t.flash) return;
  const extra = nextFloat(w) < 0.35 ? 2 : 1;
  for (let i = 0; i < extra && k.rung < TOP_RUNG; i++) rungUp(w, c, st, k, CAUSE_AUTO);
  pushLog(w, 'strike', 'warFlash', { region: k.region, from, to: k.rung });
  award(w, c, 'war_flash', k.region);
}

/** 단마다의 발견 (전면 핵전쟁만 판에 한 번, 나머지는 불씨 권역마다) */
const RUNG_FIND = ['', '', '', 'war_standoff', 'war_clash', 'war_signal', 'war_limited', 'war_exchange'];

function rungUp(w: World, c: Content, st: WarState, k: CrisisState, cause: ClimbCause): void {
  if (k.rung >= TOP_RUNG) return;
  k.rung++;
  k.since = w.tick;
  if (k.rung > k.peak) k.peak = k.rung;
  if (k.rung > st.top) st.top = k.rung;
  st.climbs[cause]++;
  // 제한 핵 사용은 위기마다 한 번이다 (k.lim). 그 단에 다시 오를 때는 새 발사가 없다고 일지에 적는다
  const again = k.rung === RUNG.limited && k.lim >= 0;
  pushLog(w, 'strike', 'warUp', again ? { region: k.region, rung: k.rung, cause, again: 1 } : { region: k.region, rung: k.rung, cause });
  const f = RUNG_FIND[k.rung];
  if (f) award(w, c, f, k.rung === RUNG.exchange ? undefined : k.region);
  if (cause === CAUSE_FALSE) award(w, c, 'war_false', k.region);
  if (cause === CAUSE_MIS) award(w, c, 'war_mis', k.region);
  if (cause === CAUSE_AUTO) award(w, c, 'war_auto', k.region);
  if (k.rung === RUNG.signal) w.exposure = Math.min(100, w.exposure + 8);
  if (k.rung === RUNG.limited && k.lim < 0) limitedStrike(w, c, st, k);
  if (k.rung === RUNG.exchange) fullExchange(w, c, st, k);
}

// ───────── 핵 ─────────

/**
 * 발사를 승인한 사람 수: 사후 보고면 0, 형식적·사전 승인이면 1, 2인 승인이면 2. 인간 최종 승인은 적어도 1.
 * 문턱은 화면 이름표(warControlName 의 반올림)와 맞춘다
 */
function approversOf(b: BlocState, t: WarTraits, h: Hum): number {
  if (t.deadhand > 0) return 0;
  const ce = controlEff(b, t);
  const n = ce >= 2.5 ? 2 : ce >= 0.5 ? 1 : 0;
  return h.final ? Math.max(1, n) : n;
}

function fire(w: World, c: Content, st: WarState, side: number, ri: number, n: number, cities: number): void {
  const b = st.blocs[side];
  const k = Math.min(Math.floor(b.arsenal), Math.round(n));
  if (k <= 0) return;
  b.arsenal -= k;
  b.fired += k;
  const r = w.regions[ri];
  const d = c.regions[ri];
  const before = w.nuke.soot;
  const N = alive(r);
  const died = detonate(w, c, ri, k, cities);
  const extra = (w.nuke.soot - before) * (st.traits.soot - 1);
  if (extra > 0) w.nuke.soot += extra;
  if (w.nuke.soot > WAR.sootCap) w.nuke.soot = Math.max(before, WAR.sootCap);
  st.dmg[ri] = clamp(st.dmg[ri] + (0.6 * died) / Math.max(1, N * d.urban), 0, 1);
  award(w, c, 'war_strike', r.id);
}

function noteLaunch(st: WarState, h: Hum, side: number): void {
  const n = approversOf(st.blocs[side], st.traits, h);
  st.approvers = st.approvers < 0 ? n : Math.min(st.approvers, n);
  st.strikes++;
}

/** 적 진영 권역에 탄두 n 기를 인구·도시화 비율로 나눈다 */
function spread(w: World, c: Content, g: Geo, st: WarState, side: number, enemy: number, n: number, cities: number): void {
  const regs = g.blocRegions[enemy];
  let wsum = 0;
  const wt = regs.map((ri) => {
    const v = alive(w.regions[ri]) * c.regions[ri].urban;
    wsum += v;
    return v;
  });
  if (wsum <= 0) return;
  let left = Math.min(Math.floor(st.blocs[side].arsenal), Math.round(n));
  regs.forEach((ri, i) => {
    if (left <= 0) return;
    const k = Math.min(left, Math.round((n * wt[i]) / wsum));
    if (k > 0) fire(w, c, st, side, ri, k, cities);
    left -= k;
  });
}

function limitedStrike(w: World, c: Content, st: WarState, k: CrisisState): void {
  const g = geo(c);
  const h = humOf(w);
  const t = st.traits;
  const m = modsOf(w, c);
  const cities = t.cities * (m.cities ?? 1);
  const fri = ix(c).region.get(k.region) ?? -1;
  for (const [side, enemy] of [
    [k.a, k.b],
    [k.b, k.a],
  ]) {
    const n = WAR.limitedN * t.limited;
    if (st.blocs[side].arsenal < 1) continue;
    // 불씨가 적의 권역이면 거기에, 아니면 적의 가장 큰 도시권에
    let target = fri >= 0 && g.regionBloc[fri] === enemy ? fri : -1;
    if (target < 0) {
      let best = -1;
      for (const ri of g.blocRegions[enemy]) {
        const v = alive(w.regions[ri]) * c.regions[ri].urban;
        if (v > best) {
          best = v;
          target = ri;
        }
      }
    }
    if (target < 0) continue;
    noteLaunch(st, h, side);
    fire(w, c, st, side, target, n, cities);
  }
  k.lim = w.tick;
  pushLog(w, 'strike', 'warLimited', { region: k.region });
}

function fullExchange(w: World, c: Content, st: WarState, k: CrisisState): void {
  const g = geo(c);
  const h = humOf(w);
  const t = st.traits;
  const cities = t.cities * (modsOf(w, c).cities ?? 1);
  const frac = clamp(WAR.exchangeFrac * (1 + WAR.allFrac * t.allout) * (h.dealert ? 0.7 : 1), 0, 0.9);
  for (const [side, enemy] of [
    [k.a, k.b],
    [k.b, k.a],
  ]) {
    // 작은 상대에게 비축 전부를 쏟지는 않는다: 상대 비축의 몇 배 + 도시 몇 곳이면 충분하다
    const E = st.blocs[enemy];
    const enough = WAR.overkill * (E.arsenal + E.fired) + WAR.overkillBase;
    const n = Math.floor(Math.min(st.blocs[side].arsenal * frac, enough));
    if (n < 1) continue;
    noteLaunch(st, h, side);
    spread(w, c, g, st, side, enemy, n, cities);
  }
  st.exchanged = true;
  // 전면 핵전쟁을 치른 두 진영은 더 싸울 힘이 없다. 다른 진영 사이의 위기는 그대로 이어진다.
  // 그 두 진영이 얽힌 위기가 이미 핵 위협 위였다면 두 달 더 타오르고 (오경보가 잦다), 아니면 곧 멎는다
  if (!st.spentBloc) st.spentBloc = st.blocs.map(() => false);
  st.spentBloc[k.a] = true;
  st.spentBloc[k.b] = true;
  let live = 0;
  for (const o of st.crises) {
    if (o.spent >= 0) continue;
    if (o === k) {
      o.until = -1;
      o.spent = 0;
      continue;
    }
    if (o.a !== k.a && o.a !== k.b && o.b !== k.a && o.b !== k.b) continue;
    if (o.until >= 0) live++;
    else if (o.rung >= RUNG.signal) {
      o.until = w.tick + WAR.afterDays;
      live++;
    } else o.spent = 0;
  }
  pushLog(w, 'strike', 'warExchange', { region: k.region, live });
}

function endCrises(w: World, c: Content, st: WarState): void {
  if (!st.crises.some((k) => k.rung <= 0 || k.spent >= WAR.spentDays)) return;
  const keep: CrisisState[] = [];
  for (const k of st.crises) {
    if (k.rung <= 0 || k.spent >= WAR.spentDays) {
      st.cool[k.pair] = w.tick + WAR.cooldown;
      st.tension[k.pair] = Math.max(0, st.tension[k.pair] - 8);
      // 벼랑 끝에서 내려온 위기는 교훈을 남긴다 (1962 → 1963 핫라인). 일지는 앞당긴 프로젝트 수를 적는다
      let lesson = 0;
      if (k.spent < 0 && k.peak >= 3) {
        for (const ps of w.projects) {
          if (ps.status === 'active' || ps.status === 'locked') {
            ps.progress += WAR.lesson * ps.need;
            lesson++;
          }
        }
      }
      pushLog(w, 'info', k.spent >= 0 ? 'warSpent' : 'warCalm', { region: k.region, peak: k.peak, lesson });
    } else keep.push(k);
  }
  st.crises = keep;
}

// ───────── 세계: 피해 · 교역 · 겨울 · 굶주림 ─────────

function worldTick(w: World, c: Content, g: Geo, st: WarState, m: StageMods, h: Hum): void {
  const t = st.traits;
  // 맞닿은 권역의 교전 피해
  for (const k of st.crises) {
    if (k.rung < 4 || k.spent >= 0) continue;
    const ri = ix(c).region.get(k.region);
    if (ri === undefined) continue;
    const bl = g.regionBloc[ri];
    if (bl !== k.a && bl !== k.b) continue;
    st.dmg[ri] = clamp(st.dmg[ri] + WAR.frontDmg * (k.rung - 3) * (1 + 0.8 * t.swarm), 0, 1);
  }
  for (let i = 0; i < st.dmg.length; i++) if (st.dmg[i] > 0) st.dmg[i] *= 1 - WAR.dmgHeal;

  // 교역 마비: 봉쇄 · 자원 충격 · 핵 사용 · 겨울
  const startRegion = w.cfg.startRegion;
  let target = 0;
  for (const k of st.crises) {
    if (k.rung < 3 || k.spent >= 0) continue;
    const bk = t.blockade + (k.region === startRegion ? (m.blockade ?? 0) : 0);
    target += bk * WAR.blockadeTrade * (k.rung - 2);
    if (k.region === startRegion && (m.energy ?? 0) > 0) target += 0.06 * (m.energy ?? 0) * (k.rung - 2);
  }
  if (st.strikes > 0) target += WAR.strikeTrade * (1 + t.hoard);
  target += 0.25 * w.nuke.winter * (1 + t.hoard);
  target = clamp(target, 0, 0.9);
  st.trade += target > st.trade ? (target - st.trade) * 0.05 : -(st.trade - target) * 0.004;
  if (st.trade > 0.25 && target > 0.25) award(w, c, 'war_blockade');

  // 곡물 비축은 겨울에 줄어든다
  if (h.grain && st.grain > 0 && w.nuke.winter > 0.01) st.grain = Math.max(0, st.grain - 1 / WAR.grainDays);

  // 겨울과 굶주림의 발견
  if (w.nuke.winter >= 0.05) award(w, c, 'war_winter');
  for (let i = 0; i < w.regions.length; i++) {
    const r = w.regions[i];
    if (alive(r) < 1) continue;
    if (r.pillars.food < 30 && (w.nuke.winter > 0.01 || st.trade > 0.2)) award(w, c, 'war_famine', r.id);
  }

  // 끝내기: 굶주린 세계에서는 피난처도 버티지 못한다
  if (t.plague > 0 && w.nuke.winter > 0.15) {
    for (let i = 0; i < w.refuges.length; i++) {
      const f = w.refuges[i];
      const d = c.refuges[i];
      const floor = d.pop * d.selfSufficiency * (1 - w.nuke.winter);
      if (f.pop > floor) f.pop = Math.max(floor, f.pop * (1 - 0.003));
    }
  }
}

function clockTick(w: World, st: WarState): void {
  const target = clamp(
    WAR.clockTension * Math.max(0, maxTension(st) - WAR.clockFrom) +
      WAR.clockRung * maxRung(st) +
      (st.strikes > 0 ? WAR.clockStrike : 0) +
      WAR.clockWinter * w.nuke.winter,
    0,
    100,
  );
  if (target > w.exposure) w.exposure += (target - w.exposure) * WAR.clockUp;
  else w.exposure -= (w.exposure - target) * WAR.clockDown;
  w.exposure = clamp(w.exposure, 0, 100);
  syncAlert(w);
}

/** 기둥 스트레스를 더한다: 전쟁 피해 · 교전 · 사이버 · 자원 충격 · 교역 마비 · 굶주림. 곡물 비축은 겨울의 몫을 덜어 낸다 */
export function warStress(w: World, c: Content): void {
  const st = w.war;
  if (!st) return;
  const g = geo(c);
  const t = st.traits;
  const m = modsOf(w, c);
  const h = humOf(w);
  const x = ix(c);
  const n = w.regions.length;
  const front = new Array<number>(n).fill(0);
  const cyber = new Array<number>(n).fill(0);
  let shock = 0;
  for (const k of st.crises) {
    if (k.spent >= 0) continue;
    const fri = x.region.get(k.region);
    if (k.rung >= 4 && fri !== undefined && (g.regionBloc[fri] === k.a || g.regionBloc[fri] === k.b)) {
      front[fri] = Math.max(front[fri], k.rung - 3);
    }
    if (k.rung >= 3 && t.cyber > 0) {
      for (const ri of g.blocRegions[k.a]) cyber[ri] = Math.max(cyber[ri], k.rung - 2);
      for (const ri of g.blocRegions[k.b]) cyber[ri] = Math.max(cyber[ri], k.rung - 2);
    }
    if (k.rung >= 3 && k.region === w.cfg.startRegion && (m.energy ?? 0) > 0) {
      shock = Math.max(shock, 0.05 * (m.energy ?? 0) * (k.rung - 2));
    }
  }
  const wt = nextWinter(w);
  for (let i = 0; i < n; i++) {
    const r = w.regions[i];
    if (alive(r) < 1) continue;
    const d = c.regions[i];
    const s = r.stress;
    const dm = st.dmg[i];
    if (dm > 0) {
      s.energy += 0.3 * dm;
      s.logi += 0.3 * dm;
      s.gov += 0.22 * dm;
      s.health += 0.25 * dm;
      s.info += 0.18 * dm;
      s.food += 0.12 * dm;
    }
    if (front[i] > 0) {
      const f = 0.06 * front[i] * (1 + 0.8 * t.swarm);
      s.logi += 1.2 * f;
      s.energy += f;
      s.gov += 0.6 * f;
      s.health += 0.5 * f;
      s.info += 0.4 * f;
    }
    if (cyber[i] > 0) {
      const f = 0.04 * cyber[i] * t.cyber;
      s.energy += f;
      s.info += 0.8 * f;
      s.logi += 0.6 * f;
    }
    if (shock > 0) s.energy += shock * (0.4 + d.importDep);
    if (st.trade > 0) {
      s.food += 0.45 * d.importDep * st.trade * (1 + 0.5 * t.famine) * (h.grain ? 0.6 : 1);
      s.logi += 0.25 * d.hub * st.trade;
    }
    let add = 0;
    if (wt > 0.002) {
      add = wt * latFactor(d) * NUKE.foodHit;
      // 식량 배분 실패: 세계 칼로리가 조금만 줄어도 가난하고 수입에 기대는 권역부터 굶는다
      // (Xia 외 2022 는 교역이 멈춘다고 가정했다: 5 Tg 에 약 2억 5천만, 16 Tg 에 약 9억 명이 굶주림 위험.
      //  그래서 그 수치는 곡물 수출 금지가 있을 때의 몫이고, 없으면 교역과 비축이 첫해를 버틴다)
      const trade = t.hoard > 0 ? 1 : WAR.famineTrade;
      const share = wt * WAR.famineK * trade * WAR.famineIncome[d.income] * (0.6 + d.importDep);
      s.food += share;
      if (t.famine > 0) s.food += 0.4 * t.famine * (add + share);
      if (t.hoard > 0) s.food += 0.3 * t.hoard * d.importDep * Math.min(1, wt * 6);
      if (h.grain && st.grain > 0) s.food -= Math.min(add + share, WAR.grainCover);
    }
    if (t.unrest > 0 && r.pillars.food < 40) {
      const u = (t.unrest * (40 - r.pillars.food)) / 40;
      s.gov += 0.35 * u;
      s.logi += 0.15 * u;
      s.health += 0.1 * u;
    }
    s.energy = Math.min(0.95, s.energy);
    s.logi = Math.min(0.95, s.logi);
    s.gov = Math.min(0.95, s.gov);
    s.health = Math.min(0.95, s.health);
    s.info = Math.min(0.95, s.info);
    // 곡물 비축이 덜어 낸 몫은 nukeStress 가 겨울을 더하며 메운다 (그래서 0 아래로 잠깐 내려갈 수 있다)
    s.food = clamp(s.food, -add, 0.95);
  }
}

// ───────── 노드 사건 · 선택 사건 ─────────

/** 긴장이 가장 높은 쌍 (free 면 위기가 없는 쌍만). 전면 핵전쟁을 치른 진영이 낀 쌍은 빼고 본다 */
function hottestPair(g: Geo, st: WarState, free: boolean): number {
  let best = -1;
  let bv = -1;
  for (let p = 0; p < st.tension.length; p++) {
    if (free && crisisOn(st, p)) continue;
    const [a, b] = g.pairs[p];
    if (spentBloc(st, a) || spentBloc(st, b)) continue;
    if (st.tension[p] > bv) {
      bv = st.tension[p];
      best = p;
    }
  }
  return best;
}

/** 가장 높이 오른 살아 있는 위기. fresh 면 전면 핵전쟁을 치른 진영이 낀 위기는 뺀다 */
function hottestCrisis(st: WarState, fresh = false): CrisisState | null {
  let best: CrisisState | null = null;
  for (const k of st.crises) {
    if (k.spent >= 0) continue;
    if (fresh && (spentBloc(st, k.a) || spentBloc(st, k.b))) continue;
    if (!best || k.rung > best.rung || (k.rung === best.rung && k.heat > best.heat)) best = k;
  }
  return best;
}

export function warTrigger(w: World, c: Content, tr: Trigger): void {
  const st = w.war;
  if (!st) return;
  const g = geo(c);
  const h = humOf(w);
  // 전면 핵전쟁을 치른 진영이 낀 쌍에는 새 위기를 만들 수 없다 (hottestPair · hottestCrisis(fresh) 가 뺀다)
  switch (tr) {
    case 'crisis': {
      // 국경 충돌: 긴장이 가장 높은 쌍에 불을 붙인다
      const p = hottestPair(g, st, true);
      if (p >= 0 && liveCount(st) < WAR.maxCrises) startCrisis(w, c, g, st, p, 40, CAUSE_INTENT);
      else {
        const k = hottestCrisis(st, true);
        if (k) addHeat(k, 40, CAUSE_INTENT);
      }
      break;
    }
    case 'frame': {
      // 누명 씌우기: 가장 뜨거운 쌍이 서로를 의심하게 만든다
      const k0 = hottestCrisis(st, true);
      const p = k0 ? k0.pair : hottestPair(g, st, false);
      if (p < 0) break;
      st.tension[p] = Math.min(100, st.tension[p] + 10);
      const k = crisisOn(st, p);
      if (k) addHeat(k, 60, CAUSE_MIS);
      else startCrisis(w, c, g, st, p, 60, CAUSE_MIS);
      pushLog(w, 'strike', 'warFrame', { region: (crisisOn(st, p) ?? { region: w.cfg.startRegion }).region });
      break;
    }
    case 'falseAlarm': {
      const k = hottestCrisis(st);
      if (!k) break;
      st.alarms++;
      award(w, c, 'war_false', k.region);
      addHeat(k, WAR.faBurst * WAR.fa[k.rung] * (k.rung >= 3 ? 1 + st.traits.ambig : 1), CAUSE_FALSE);
      pushLog(w, 'strike', 'warAlarm', { region: k.region, rung: k.rung });
      if (k.heat >= 100 && k.rung < TOP_RUNG) climb(w, c, st, h, k);
      break;
    }
    case 'exchange': {
      const k = hottestCrisis(st);
      if (k && k.rung >= RUNG.signal) addHeat(k, 100, CAUSE_INTENT);
      break;
    }
    case 'retaliate': {
      // 자동 반격: 가장 뜨거운 위기의 두 진영(없으면 긴장이 가장 높은 쌍)이 반격 판단을 AI에 맡긴다.
      // 전면 핵전쟁을 치른 진영이 낀 위기는 건너뛴다 (더 싸울 힘이 없는 진영에 쓰이지 않게)
      const k = hottestCrisis(st, true);
      const p = k ? k.pair : hottestPair(g, st, false);
      if (p < 0) break;
      const [a, b] = g.pairs[p];
      for (const i of [a, b]) st.blocs[i].dep = clamp(st.blocs[i].dep + 1, 0, 5);
      pushLog(w, 'strike', 'warRetaliate', { a: c.war.blocs[a].id, b: c.war.blocs[b].id });
      break;
    }
    case 'blackout': {
      // 연쇄 정전: 가장 뜨거운 위기의 두 진영(없으면 긴장이 가장 높은 쌍)의 전력망. 전면 핵전쟁을 치른 진영의 위기는 건너뛴다
      const k = hottestCrisis(st, true);
      const p = k ? k.pair : hottestPair(g, st, false);
      if (p < 0) break;
      const [a, b] = g.pairs[p];
      for (const ri of [...g.blocRegions[a], ...g.blocRegions[b]]) {
        const r = w.regions[ri];
        if (alive(r) < 1) continue;
        r.pillars.energy = Math.max(0, r.pillars.energy - 22);
        r.pillars.logi = Math.max(0, r.pillars.logi - 8);
        r.pillars.info = Math.max(0, r.pillars.info - 10);
        st.dmg[ri] = clamp(st.dmg[ri] + 0.06, 0, 1);
        award(w, c, 'war_grid', r.id);
      }
      pushLog(w, 'strike', 'warBlackout', { region: c.regions[g.blocRegions[b][0] ?? 0].id });
      break;
    }
    case 'endgame': {
      // 끝내기: 가장 굶주린 세 권역에 설계된 병원체. 굶주림이 면역을 꺾는다
      const order = w.regions
        .map((r, i) => ({ i, food: r.pillars.food, n: alive(r) }))
        .filter((o) => o.n > 1e5)
        .sort((p, q) => p.food - q.food || p.i - q.i)
        .slice(0, 3);
      for (const o of order) {
        seedPathogen(w, o.i, 2000);
        pushLog(w, 'strike', 'warEndgame', { region: w.regions[o.i].id });
      }
      w.traits = {
        ...w.traits,
        beta: w.traits.beta * 1.25,
        ifrMult: w.traits.ifrMult * 4,
        healthLoad: w.traits.healthLoad * 1.5,
        reach: Math.max(w.traits.reach, 4),
      };
      break;
    }
    default:
      break;
  }
}

/** 페트로프의 순간: 걸러지지 않은 오경보가 높은 단에서 뜬다. 판이 멈추고 플레이어가 고른다 */
function openPetrov(w: World, c: Content, st: WarState, h: Hum, k: CrisisState, burst: number): void {
  const t = st.traits;
  st.petrov++;
  st.petrovAt = w.tick;
  award(w, c, 'war_petrov');
  const ctl = (controlEff(st.blocs[k.a], t) + controlEff(st.blocs[k.b], t)) / 2;
  const guard = (h.dual ? 0.12 : 0) + (h.final ? 0.2 : 0);
  const pConfirm = clamp(0.88 - 0.15 * ctl - guard + 0.15 * t.blind, 0.08, 0.95);
  const pSilent = clamp(0.5 - 0.1 * ctl - guard + 0.2 * t.blind + 0.15 * t.haste, 0.03, 0.85);
  const pCut = clamp(0.62 - 0.12 * ctl - guard + 0.1 * t.silence, 0.05, 0.9);
  const missiles = 1 + Math.floor(nextFloat(w) * 5);
  const minutes = Math.max(2, Math.round(12 - 6 * t.haste - 0.8 * (k.rung - 4)));
  const pct = (p: number): number => Math.round(p * 100);
  w.event = {
    kind: 'petrov',
    at: w.tick,
    args: {
      region: k.region,
      pair: k.pair,
      a: c.war.blocs[k.a].id,
      b: c.war.blocs[k.b].id,
      rung: k.rung,
      missiles,
      minutes,
      burst: Math.round(burst),
      pConfirm,
      pSilent,
      pCut,
      control: Math.round(ctl * 10) / 10,
    },
    choices: [
      {
        id: 'confirm',
        label: '신뢰도 높음으로 보고',
        hint: `분석 체계가 경보를 사실로 판정합니다. 지휘부가 믿을 확률 약 ${pct(pConfirm)}%. 믿지 않으면 군 AI 의존이 줄어듭니다.`,
        cost: 3,
      },
      {
        id: 'silent',
        label: '침묵',
        hint: `판단을 당직 장교에게 맡깁니다. 믿을 확률 약 ${pct(pSilent)}%. 의심하면 인간 통제가 오르고, 믿으면 내려갑니다.`,
      },
      {
        id: 'cut',
        label: '핫라인 끊기',
        hint: `상대에게 확인할 길이 막힙니다. 믿을 확률 약 ${pct(pCut)}%. ${WAR.petrovCut}일 동안 위기가 잘 내려오지 않습니다. 종말 시계 +${WAR.petrovCutClock}.`,
        cost: 1,
      },
    ],
  };
  pushLog(w, 'alert', 'warPetrov', { region: k.region, missiles, minutes });
}

/** 물러설 길을 열 수 있는가: 한 판 두 번까지, 서로 120일 넘게, 페트로프의 순간과 60일 넘게 떨어져야 한다 */
function offrampReady(w: World, st: WarState): boolean {
  const n = st.offramp ?? 0;
  const at = st.offrampAt ?? -1;
  if (n >= WAR.offrampMax) return false;
  if (at >= 0 && w.tick - at < WAR.petrovGap) return false;
  return st.petrovAt < 0 || w.tick - st.petrovAt >= WAR.offrampApart;
}

/** 물러설 길: 위기가 처음 핵 위협 단에 오르자 두 진영 지도부가 비밀리에 협상한다. 판이 멈추고 플레이어가 고른다 */
function openOfframp(w: World, c: Content, st: WarState, h: Hum, k: CrisisState): void {
  const t = st.traits;
  st.offramp = (st.offramp ?? 0) + 1;
  st.offrampAt = w.tick;
  const ctl = (controlEff(st.blocs[k.a], t) + controlEff(st.blocs[k.b], t)) / 2;
  const hot = h.hotline && k.cut <= 0 && st.hotCut <= 0;
  const pDeal = clamp(
    WAR.offrampBase + WAR.offrampCtl * ctl + (hot ? WAR.offrampHot : 0) - WAR.offrampStick * t.stick,
    0.1,
    0.85,
  );
  w.event = {
    kind: 'offramp',
    at: w.tick,
    args: {
      region: k.region,
      pair: k.pair,
      a: c.war.blocs[k.a].id,
      b: c.war.blocs[k.b].id,
      rung: k.rung,
      pDeal,
      control: Math.round(ctl * 10) / 10,
      // 핫라인: 0 없음 · 1 연결됨 · 2 끊김
      hotline: !h.hotline ? 0 : hot ? 1 : 2,
    },
    choices: [
      {
        id: 'watch',
        label: '지켜보기',
        hint: `협상이 타결될 확률 약 ${Math.round(pDeal * 100)}%. 타결되면 위기가 교전 단으로 내려가고 인류 대응이 빨라집니다.`,
      },
      {
        id: 'hard',
        label: '강경안만 올리기',
        hint: `물러서는 안은 지도부에 닿지 않습니다. 확전 압력 +${WAR.offrampHard}.`,
        cost: 2,
      },
      {
        id: 'leak',
        label: '협상 내용 흘리기',
        hint: `${Math.round(WAR.offrampLeak * 100)}% 확률로 협상이 깨지고 ${WAR.offrampCut}일 동안 핫라인이 막힙니다.`,
        cost: 1,
      },
    ],
  };
  pushLog(w, 'alert', 'warOfframp', { region: k.region });
}

function offrampChoose(w: World, st: WarState, ev: PendingEvent, choice: string): boolean {
  if (choice !== 'watch' && choice !== 'hard' && choice !== 'leak') return false;
  const k = crisisOn(st, Number(ev.args.pair));
  w.event = null;
  if (!k || k.spent >= 0 || k.rung !== RUNG.signal) {
    pushLog(w, 'event', 'warOfframpResult', { choice, result: 'gone' });
    return true;
  }
  if (choice === 'hard') {
    // 물러서는 안을 묻는다. 지도부에는 강경안만 올라간다 (아무도 원치 않은 확전으로 센다)
    addHeat(k, WAR.offrampHard, CAUSE_MIS);
    pushLog(w, 'event', 'warOfframpResult', { choice, result: 'hard', region: k.region });
    return true;
  }
  if (choice === 'leak' && nextFloat(w) < WAR.offrampLeak) {
    k.cut = Math.max(k.cut, WAR.offrampCut);
    pushLog(w, 'event', 'warOfframpResult', { choice, result: 'leak', region: k.region });
    return true;
  }
  if (nextFloat(w) < (Number(ev.args.pDeal) || 0)) {
    // 타결: 한 단 내려오고 긴장이 식는다. 벼랑 끝에서 물러선 경험은 인류 대응을 앞당긴다 (타결 줄이 완화 줄보다 먼저)
    pushLog(w, 'event', 'warOfframpResult', { choice, result: 'deal', region: k.region });
    k.rung--;
    k.since = w.tick;
    k.heat = 0;
    k.src = [0, 0, 0, 0];
    st.falls++;
    st.tension[k.pair] = Math.max(0, st.tension[k.pair] - 10);
    for (const ps of w.projects) if (ps.status === 'active') ps.progress += WAR.lesson * ps.need;
    pushLog(w, 'info', 'warDown', { region: k.region, rung: k.rung });
  } else {
    pushLog(w, 'event', 'warOfframpResult', { choice, result: 'fail', region: k.region });
  }
  return true;
}

export function warChoose(w: World, c: Content, choice: string): boolean {
  const st = w.war;
  const ev = w.event;
  if (st && ev && ev.kind === 'offramp') return offrampChoose(w, st, ev, choice);
  if (!st || !ev || ev.kind !== 'petrov') {
    w.event = null;
    return true;
  }
  if (choice !== 'confirm' && choice !== 'silent' && choice !== 'cut') return false;
  const h = humOf(w);
  const pair = Number(ev.args.pair);
  const k = crisisOn(st, pair);
  w.event = null;
  if (!k || k.spent >= 0 || k.rung >= TOP_RUNG) {
    pushLog(w, 'event', 'warPetrovResult', { choice, result: 'gone' });
    return true;
  }
  const p = Number(choice === 'confirm' ? ev.args.pConfirm : choice === 'silent' ? ev.args.pSilent : ev.args.pCut) || 0;
  const believed = nextFloat(w) < p;
  const both = [st.blocs[k.a], st.blocs[k.b]];
  if (choice === 'cut') {
    // 확인할 길을 막는 일은 그 자체로 위험하다: 시계가 바로 움직인다
    k.cut = WAR.petrovCut;
    st.hotCut = Math.max(st.hotCut, 20);
    w.exposure = Math.min(100, w.exposure + WAR.petrovCutClock);
  }
  if (believed) {
    // 침묵했는데 장교가 화면을 믿었다: 다음부터는 확인이 짧아진다
    if (choice === 'silent') for (const b of both) b.base = clamp(b.base - 0.3, 0, 3);
    const from = k.rung;
    // 판단이 먼저, 그 결과(확전 · 핵폭발)가 뒤에 일지에 오른다
    pushLog(w, 'event', 'warPetrovResult', { choice, result: 'launch', region: k.region, rung: Math.min(TOP_RUNG, k.rung + 1) });
    rungUp(w, c, st, k, choice === 'cut' ? CAUSE_MIS : CAUSE_FALSE);
    flashCheck(w, c, st, h, k, from);
    k.heat = WAR.climbHeat;
    k.src = [0, 0, 0, 0];
  } else {
    if (choice === 'silent') {
      // 사람이 경보를 의심했다. 그 판단은 교훈이 된다
      k.heat -= 20;
      for (const b of both) b.base = clamp(b.base + 0.15, 0, 3);
    } else if (choice === 'confirm') {
      // 분석 체계의 보고가 거짓으로 드러났다: 두 진영 군은 한동안 AI 판단을 덜 믿는다
      for (const b of both) {
        b.dep = clamp(b.dep - 0.25, 0, 5);
        b.base = clamp(b.base + 0.1, 0, 3);
      }
      w.exposure = Math.min(100, w.exposure + 3);
    }
    pushLog(w, 'event', 'warPetrovResult', { choice, result: 'held', region: k.region, rung: k.rung });
  }
  return true;
}

// ───────── 끝 · 기록 · 판정 ─────────

export function warEnd(w: World, _c: Content): EndReason | null {
  const st = w.war;
  if (!st) return null;
  if (st.strikes === 0 && w.tick >= WAR.peaceMin && st.calmDays >= WAR.peaceDays) return 'peace';
  return null;
}

export function warHistory(w: World): number[] {
  const s = w.war;
  if (!s) return [];
  return [Math.round(maxTension(s) * 10) / 10, maxRung(s), Math.round(w.nuke.soot * 10) / 10];
}

/**
 * '아무도 원치 않음': 사다리를 오른 걸음 가운데 오경보 · 오인 · 자동 반응으로 오른 몫.
 * 화면 근거는 늘 그 몫(%)이다. 핵이 쓰였을 때의 "발사 승인 기록: 인간 N명."은 결과 화면의 카산드라 한 줄이 적는다
 */
export function warUnique(w: World): { k: number; note: string } {
  const s = w.war;
  if (!s) return { k: 0, note: '' };
  const total = s.climbs[0] + s.climbs[1] + s.climbs[2] + s.climbs[3];
  const k = total > 0 ? (s.climbs[1] + s.climbs[2] + s.climbs[3]) / total : 0;
  return { k, note: `${Math.round(k * 100)}%` };
}

/** 굶주림이 번졌는가 (끝내기의 조건) */
export function warFamine(w: World): boolean {
  for (const r of w.regions) if (alive(r) >= 1 && r.pillars.food < 30) return true;
  return false;
}

export function warLocked(w: World, _c: Content, node: NodeDef): boolean {
  if (node.effects.some((e) => e.trait === 'plague') || node.trigger === 'endgame') return !warFamine(w);
  return false;
}

export function warCostMult(w: World): number {
  return w.war ? w.war.traits.costMult : 1;
}
