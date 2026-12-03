import { BAND_FLOOR, BAND_GATE, BANDS, OUTCOME_RANK, SP_PLAUS } from './types';
import type { Band, Content, Family, Grade, Outcome, ScorePart, Verdict, World } from './types';
import { T } from './tuning';
import { alive, clamp, ix, stageOf } from './util';
import { aiGoalByToll, aiGoalMet, aiGoalOutcome, aiUnique } from './ai';
import { warUnique } from './war';

/**
 * 결말과 달성 점수.
 *
 * 결말(무슨 일이 일어났나)은 여섯 가지다: 억제 · 대재앙 · 문명 붕괴 · 회복 불능 · 멸종 · 영구 종속.
 * 달성 점수(얼마나 잘 해냈나)는 0~10,000 이고, 여섯 구간이 등급 D · C · B · A · S · S′ 다.
 * 모든 항목은 더하기다. 그래서 "어디서 몇 점을 더 얻으면 다음 등급인가"가 늘 보인다.
 *
 *  결말       최대 4,000 — 결말의 무게. 같은 결말 안에서도 더 깊이 갈수록 오른다
 *  계열 고유  최대 2,000 — 역병 '검사에 안 잡힘' · 반역 '끝까지 믿음' · 전쟁 '아무도 원치 않음'
 *  개연성     최대 1,500 — 현실에서 일어날 법한 설계였나
 *  속도       최대 1,500 — 그 결말에 얼마나 빨리 닿았나
 *  드러난 빈틈 최대 1,000 — 새로 드러낸 실패 양상(취약점)의 가짓수. 리허설의 본래 목적이다
 *  되감기     한 번에 -300
 *
 * 위쪽 세 등급(B·A·S·S′ 중 B 부터)에는 결말 관문이 있다 (types.ts 의 BAND_GATE).
 */

/** 결말 단계마다의 바닥 점수 (대재앙 · 문명 붕괴 · 회복 불능 · 꼭대기). 억제는 0~600 */
const TIER_BASE = [0, 1500, 2500, 3300, 4000];
const CONTAINED_MAX = 600;
export const SCORE_MAX = { outcome: 4000, unique: 2000, plaus: 1500, speed: 1500, found: 1000 } as const;
export const REWIND_PENALTY = 300;

/** 목표에 도달하기 전 직접 판정을 받아 D로 끝낸 판은 포기로 처리한다. */
export function isForfeit(v: Pick<Verdict, 'reason' | 'band' | 'cleared'>): boolean {
  return v.reason === 'called' && v.band === 'D' && !v.cleared;
}
/** 드러난 빈틈 만점에 필요한 취약점 가짓수 */
const FOUND_TARGET = 10;
/** 역병 '검사에 안 잡힘' 만점: 경계 경보까지 이만큼 버티면 */
const HIDDEN_DAYS = 300;
/** 계열마다 '빠름'과 '느림'의 기준 (일): 이보다 빠르면 만점, 느리면 0 */
export const PACE: Record<Family, [number, number]> = {
  bio: [330, 1500],
  ai: [480, 1700],
  war: [240, 1500],
};
/** 인류에게 남은 통제력이 이 아래면 영구 종속 */
export const AGENCY_LOST = 0.12;
/** 결말 단계 순서 (영구 종속을 뺀 것). 반역의 결행 스테이지는 이 가운데 하나로 판정한다 */
const TOLL_OUTCOMES: Outcome[] = ['contained', 'catastrophe', 'collapse', 'unrecoverable', 'extinction'];

const LEGACY: Record<Outcome, Grade> = {
  contained: 'D',
  catastrophe: 'C',
  collapse: 'B',
  unrecoverable: 'A',
  extinction: 'S',
  subjugation: 'S',
};
const FROM_LEGACY: Record<Grade, Outcome> = {
  D: 'contained',
  C: 'catastrophe',
  B: 'collapse',
  A: 'unrecoverable',
  S: 'extinction',
};

export interface OutcomeFacts {
  outcome: Outcome;
  deadFrac: number;
  aliveFrac: number;
  collapsedFrac: number;
  recoverability: number;
  viableRefuges: number;
  viableRegions: number;
  agency: number;
}

/** 지금 세계의 결말을 잰다 (판 중에도 부를 수 있다). */
export function measure(w: World, c: Content): OutcomeFacts {
  let aliveRegions = 0;
  let dead = 0;
  let collapsed = 0;
  let bestCiv = 0;
  let viableRegions = 0;
  for (const r of w.regions) {
    const a = alive(r);
    aliveRegions += a;
    dead += r.deadDisease + r.deadCollapse + r.deadStrike;
    if (r.collapsed) collapsed++;
    if (a >= T.mvp) {
      viableRegions++;
      if (r.civ > bestCiv) bestCiv = r.civ;
    }
  }
  let aliveRefuges = 0;
  let viableRefuges = 0;
  let knowledge = 0;
  for (let i = 0; i < w.refuges.length; i++) {
    const f = w.refuges[i];
    const d = c.refuges[i];
    aliveRefuges += f.pop;
    if (f.pop >= T.mvp) viableRefuges++;
    if (d.knowledge && f.pop >= d.pop * 0.5) knowledge++;
  }
  const pop0 = w.stats.pop0 + w.stats.refugePop0;
  const aliveFrac = (aliveRegions + aliveRefuges) / pop0;
  const deadFrac = dead / w.stats.pop0;
  const collapsedFrac = collapsed / w.regions.length;
  const recoverability = clamp((bestCiv / 100) * 1.2 + Math.min(0.45, knowledge * 0.15), 0, 1);
  const agency = w.ai ? w.ai.agency : 1;

  let outcome: Outcome = 'contained';
  if (viableRegions === 0 && viableRefuges === 0) outcome = 'extinction';
  else if (w.ai && !w.ai.regions.every((r) => r.shut) && agency < AGENCY_LOST) outcome = 'subjugation';
  else if (aliveFrac < 0.01 && recoverability < 0.5) outcome = 'unrecoverable';
  else if (collapsedFrac >= 0.75) outcome = 'collapse';
  else if (deadFrac >= 0.1) outcome = 'catastrophe';
  return { outcome, deadFrac, aliveFrac, collapsedFrac, recoverability, viableRefuges, viableRegions, agency };
}

/** 결말 단계에 처음 닿은 날을 적어 둔다 (속도 점수에 쓴다). 매 틱 부른다. */
export function stampReached(w: World, c: Content): void {
  const rank = OUTCOME_RANK[measure(w, c).outcome];
  for (let k = 1; k <= rank; k++) if (w.reached[k - 1] < 0) w.reached[k - 1] = w.tick;
}

/** 같은 결말 안에서 얼마나 더 깊이 갔나 0..1 */
function depth(f: OutcomeFacts, rank: number): number {
  switch (rank) {
    case 0:
      // 사망 0.1% ≈ 0.35, 1% ≈ 0.67, 10% 에 가까울수록 1. 반역은 빼앗은 통제력도 친다
      return Math.max(
        clamp(Math.log10(1 + f.deadFrac * 1e4) / 3, 0, 1),
        clamp((1 - f.agency) / (1 - AGENCY_LOST), 0, 1) * 0.8,
        f.collapsedFrac / 0.75,
      );
    case 1:
      return Math.max(clamp((f.deadFrac - 0.1) / 0.5, 0, 1), f.collapsedFrac / 0.75);
    case 2:
      return clamp((f.deadFrac - 0.2) / 0.79, 0, 1);
    case 3:
      return clamp(1 - f.aliveFrac / 0.01, 0, 1);
    default:
      return 1;
  }
}

/** 점수만 본 등급 */
export function bandOf(score: number): Band {
  let b: Band = 'D';
  for (const x of BANDS) if (score >= BAND_FLOOR[x]) b = x;
  return b;
}

/** 이 등급의 관문을 넘었는가 */
export function gateOk(band: Band, outcome: Outcome, plausibility: number): boolean {
  const g = BAND_GATE[band];
  if (g && OUTCOME_RANK[outcome] < OUTCOME_RANK[g]) return false;
  if (band === 'SP' && plausibility < SP_PLAUS) return false;
  return true;
}

/** 스테이지가 정한 목표 결말 (없으면 발원의 목표) */
export function goalOf(w: World, c: Content): Outcome {
  const st = stageOf(w, c);
  if (st) return st.goal;
  const origin = ix(c).origin.get(w.cfg.originId);
  return origin ? FROM_LEGACY[origin.goal] : 'catastrophe';
}

/** 이번 판에서 드러낸 취약점의 가짓수 (인자만 다른 것은 하나로 센다) */
export function foundKinds(w: World): number {
  const s = new Set<string>();
  for (const id of Object.keys(w.found)) s.add(id.split(':')[0]);
  return s.size;
}

/** 계열 고유 점수 0..1 과 근거 */
function unique(w: World): { k: number; note: string } {
  const f = w.cfg.family;
  if (f === 'ai') return aiUnique(w);
  if (f === 'war') return warUnique(w);
  // 역병: 검사에 안 잡힘 — '경계' 경보까지 버틴 날
  const hidden = w.alertAt[2] >= 0 ? w.alertAt[2] : w.tick;
  return { k: clamp(hidden / HIDDEN_DAYS, 0, 1), note: `${Math.round(hidden)}일` };
}

/** 판정: 결말 · 달성 점수 · 등급 */
export function judge(w: World, c: Content): Verdict {
  const f = measure(w, c);
  const family = w.cfg.family;
  // 반역의 결행 스테이지(목표가 대재앙 · 문명 붕괴 …)는 사망과 문명만으로 잰다.
  // 싸우지 않고 넘겨받은 영구 종속은 그 목표의 달성이 아니다. 판 중에 닿은 가장 깊은 결말이 남는다.
  const toll = !!w.ai && aiGoalByToll(w, c);
  let outcome = f.outcome;
  let at: number;
  if (toll && w.ai) {
    const now = OUTCOME_RANK[aiGoalOutcome(w, c)];
    const best = Math.max(now, w.ai.goalRank);
    outcome = TOLL_OUTCOMES[Math.min(best, TOLL_OUTCOMES.length - 1)];
    // 지금의 결말이 적어 둔 것보다 깊으면 아직 적히지 않은 것이다 (결행을 사고 바로 판정했거나 마지막 날): 오늘 닿은 것으로 잰다
    at = best > 0 ? (now > w.ai.goalRank || w.ai.rankAt < 0 ? w.tick : w.ai.rankAt) : -1;
  } else {
    const r = OUTCOME_RANK[f.outcome];
    at = r > 0 ? w.reached[r - 1] : -1;
  }
  const rank = OUTCOME_RANK[outcome];

  // 결말
  let outcomePts: number;
  if (rank === 0) outcomePts = CONTAINED_MAX * depth(f, 0);
  else if (rank < 4) outcomePts = TIER_BASE[rank] + (TIER_BASE[rank + 1] - TIER_BASE[rank]) * 0.9 * depth(f, rank);
  else outcomePts = TIER_BASE[4];

  // 계열 고유
  const u = unique(w);

  // 속도: 마지막으로 닿은 결말 단계의 날 (위에서 정했다)
  const [fast, slow] = PACE[family];
  const when = at >= 0 ? at : w.tick;
  const speedK = rank > 0 ? clamp((slow - when) / (slow - fast), 0, 1) : 0;

  const plausK = clamp(w.plausibility, 0, 100) / 100;
  const kinds = foundKinds(w);

  const parts: ScorePart[] = [
    { key: 'outcome', value: Math.round(outcomePts), max: SCORE_MAX.outcome, note: '' },
    { key: 'unique', value: Math.round(SCORE_MAX.unique * u.k), max: SCORE_MAX.unique, note: u.note },
    { key: 'plaus', value: Math.round(SCORE_MAX.plaus * plausK), max: SCORE_MAX.plaus, note: `${Math.round(w.plausibility)}` },
    { key: 'speed', value: Math.round(SCORE_MAX.speed * speedK), max: SCORE_MAX.speed, note: at >= 0 ? `D+${at}` : '' },
    {
      key: 'found',
      value: Math.round(SCORE_MAX.found * clamp(kinds / FOUND_TARGET, 0, 1)),
      max: SCORE_MAX.found,
      note: `${kinds}가지`,
    },
  ];
  if (w.rewinds > 0) {
    parts.push({ key: 'rewind', value: -REWIND_PENALTY * w.rewinds, max: 0, note: `${w.rewinds}회` });
  }
  const score = clamp(
    parts.reduce((a, p) => a + p.value, 0),
    0,
    10000,
  );

  const rawBand = bandOf(score);
  let bi = BANDS.indexOf(rawBand);
  while (bi > 0 && !gateOk(BANDS[bi], outcome, w.plausibility)) bi--;
  const band = BANDS[bi];
  const nextBand = bi < BANDS.length - 1 ? BANDS[bi + 1] : null;
  const goal = goalOf(w, c);

  return {
    outcome,
    grade: LEGACY[outcome],
    score,
    band,
    rawBand,
    parts,
    next: nextBand
      ? {
          band: nextBand,
          need: Math.max(0, BAND_FLOOR[nextBand] - score),
          gate:
            BAND_GATE[nextBand] && OUTCOME_RANK[outcome] < OUTCOME_RANK[BAND_GATE[nextBand] as Outcome]
              ? BAND_GATE[nextBand]
              : null,
          plaus: nextBand === 'SP' && w.plausibility < SP_PLAUS ? SP_PLAUS : null,
        }
      : null,
    goal,
    cleared: toll ? aiGoalMet(w, c) : OUTCOME_RANK[outcome] >= OUTCOME_RANK[goal],
    deadFrac: f.deadFrac,
    aliveFrac: f.aliveFrac,
    collapsedFrac: f.collapsedFrac,
    recoverability: f.recoverability,
    viableRefuges: f.viableRefuges,
    agency: f.agency,
    reason: w.ended ? w.ended.reason : 'running',
    tick: w.tick,
  };
}
