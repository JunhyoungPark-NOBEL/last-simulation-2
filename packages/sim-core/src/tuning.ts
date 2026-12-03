/**
 * 조정 가능한 수치 모음. 모든 값은 초안이며 packages/balance 의 헤드리스 봇으로 조정한다.
 * 수치를 바꿀 때는 packages/balance/BALANCE_LOG.md 에 이유와 결과를 남긴다.
 */
export const T = {
  /** 관측 기간 (일) */
  horizon: 1825,

  insight: {
    start: 6,
    /** 같은 스테이지·준비도에서 첫 승리 전 재도전할 때 더 주는 시작 통찰 */
    retryBonus: 1,
    /** 관측 누적: 이만큼의 날마다 통찰 +1 */
    trickleEvery: 75,
  },

  /** 병이 기둥에 주는 부담의 계수 */
  stress: {
    /** 결근(유증상·말기·만성 후유)이 각 기둥에 주는 부담 */
    absent: { health: 1.2, logi: 1.6, energy: 1.0, food: 1.1, gov: 0.8, info: 0.5 },
    /** 인구 손실이 각 기둥에 주는 부담 */
    lost: { health: 0.5, logi: 0.7, energy: 0.7, food: 0.5, gov: 0.9, info: 0.6 },
    /** 방역 조치가 물류에 주는 부담 (권역별 봉쇄·완화 도입 뒤 0.12 → 0.14: 봉쇄가 짧아진 만큼 한 번의 봉쇄가 더 무겁다) */
    distancing: 0.14,
    border: 0.1,
    /** 「격리 → 공급망 정지」가 위 부담에 곱하는 배율 */
    supplyCascade: 2.6,
    /** 회복력이 연쇄를 얼마나 덜어 주는가 (damp = 1 − 이 값 × 회복력) */
    resilienceDamp: 0.8,
  },

  alert: {
    /** 노출이 이 값을 넘으면 주의 / 경계 / 비상 / 총력 */
    thresholds: [20, 45, 70, 90],
    hysteresis: 8,
    rise: 0.06,
    /** 드러난 상황이 노출보다 decayGap 넘게 낮으면, 그 차이의 이만큼씩 하루에 내려간다 */
    decay: 0.015,
    decayGap: 10,
    /** 방역 단계별 거리두기 강도 (역병은 권역의 방역 단계, 다른 계열은 권역의 눈앞 상황으로 읽는다) */
    distancing: [0, 0.15, 0.4, 0.7, 0.9],
    /** 경보 단계별 국경 통제 강도 */
    border: [0, 0, 0.5, 0.85, 0.97],
    /** 경보 단계별 프로젝트 자금 */
    funding: [0, 0.4, 0.8, 1.2, 1.6],
    /** 물류·식량이 strainFloor + strainSpan 아래로 내려가면 봉쇄가 풀리기 시작한다 */
    strainFloor: 25,
    strainSpan: 25,
    /** 역병: 권역의 드러난 유병률이 이 값을 넘으면 방역 단계를 경계 / 비상 / (총력 경보 중이면) 총력까지 올린다 */
    localPrev: [2e-5, 2e-4, 2e-3],
    /** 역병: 걸린 조치보다 상황이 가벼운 날이 이만큼 이어지면 그 권역은 한 단계 푼다 */
    calmDays: 30,
  },

  /** 역병의 첫 보고 사건 */
  report: {
    /** 경보가 한 번도 오르지 않은 채 노출이 이 값에 닿으면 첫 보고가 올라온다 */
    exposure: 10,
    /** 덮어 두면 이 기간(일) 동안 경보가 오르지 않는다 */
    hold: 30,
    /** 덮어 두는 데 드는 통찰 */
    cost: 3,
    /** 덮어 두면 내려가는 노출 */
    bury: 5,
  },

  exposure: {
    caseScale: 100,
    caseWeight: 10,
    deathScale: 10,
    deathWeight: 10,
    /** 드러난 사망의 하루 감쇠 (최근 약 두 달의 기억) */
    deathMemory: 0.985,
  },

  pillar: {
    base: { high: 90, mid: 78, low: 62 },
    eco: 70,
    /** 이 값 아래부터 의존 기둥에 결손이 전파된다 */
    deficitFrom: 60,
    /**
     * 의존 결손이 전파되는 세기. 되먹임 이득을 1 아래로 묶어, 문턱을 넘자마자 0 까지
     * 미끄러지는 대신 부담에 비례해 단계적으로 내려가게 한다.
     */
    depGain: 0.8,
    downRate: 0.05,
    upBase: 0.004,
    upRes: 0.012,
    warn: 30,
    collapse: 10,
    /** 권역 문명 지수가 이 값 아래면 '붕괴 권역' */
    civCollapse: 20,
  },

  /** 교역망 건전성이 식량·물류에 미치는 영향 */
  trade: { food: 0.35, logi: 0.2 },

  /** 기둥 붕괴에 따른 하루 사망률 (기둥 값 0 기준) */
  mortality: {
    famine: 0.002,
    health: 0.0002,
    gov: 0.0004,
    energyCold: 0.0006,
    energy: 0.0002,
  },

  bio: {
    /** 연결 강도 1 인 경로의 하루 이동자 */
    travelers: 30000,
    /** 초기 유행이 섞이는 국지 인구 규모 */
    localPool: 5e7,
    noise: 0.16,
    fadeOut: 0.5,
    /** 발원 보호 기간: 이 동안은 발원지에서 우연히 소멸하지 않는다 */
    protectDays: 150,
    seasonAmp: 0.12,
    lateDays: 4,
    lateDaysDelayed: 25,
    /** 인구 대비 중환자 수용력 */
    beds: { high: 0.004, mid: 0.002, low: 0.0008 },
    /** 하루 접종률 */
    vaccRate: { high: 0.01, mid: 0.006, low: 0.003 },
    vaccineEff: 0.85,
    /** 자연 면역이 사라지는 기본 속도 (약 15개월). 유행은 한 번 지나가고 끝나지 않는다. */
    baseWaning: 1 / 450,
    driftProb: 0.0035,
    reservoirProb: 0.004,
  },

  score: { D: 0, C: 100, B: 250, A: 500, S: 1000 },
  /** 최소 존속 개체군 */
  mvp: 5000,
};

export type Tuning = typeof T;
