import type { Band, Family, Outcome, PrepId, ResearchInsight, StageDef, Verdict, World } from '@lr/sim-core';
import { BANDS } from '@lr/sim-core';
import { content, PREP_ORDER } from '@lr/content';
import { PREP_RESEARCH } from '@lr/meta';
import { STAGE_CARDS } from '@lr/defense';

/**
 * 도감과 기록. 브라우저 로컬 저장소에 남는다 (2판은 `ls2.*` 열쇠를 써서 1판의 기록과 섞이지 않는다).
 *  - 취약점: 멸망 설계에서 드러낸 빈틈. 살아남기(방어선)에서 취약점 카드가 된다
 *  - 스테이지 기록: 스테이지 × 세계 준비도 칸마다 최고 점수·등급·결말·처음 깬 날
 */
export const CODEX_STORAGE_KEY = 'ls2.codex';

export interface StageRecord {
  /** 최고 점수 0..10,000 */
  score: number;
  /** 최고 점수의 등급 */
  band: Band;
  /** 최고 점수의 결말 */
  outcome: Outcome;
  /** 목표 결말에 닿은 적이 있는가 */
  cleared: boolean;
  /** 처음 깬 날 (YYYY-MM-DD). 아직이면 '' */
  firstClear: string;
  plays: number;
}

export interface Codex {
  v: 2;
  runs: number;
  /** 빌드 6까지의 관측 기록. 보유 카드는 스테이지 클리어 기록으로 계산한다. */
  found: Record<string, number>;
  /** 기본 취약점 id → 목표를 달성한 가장 높은 난이도의 방어 지식. 없는 옛 발견은 1이다. */
  evidence: Record<string, number>;
  /** 특성 id → 써 본 판 수 (발원 포함) */
  nodes: Record<string, number>;
  /** `${스테이지}|${준비도}` → 기록 */
  stages: Record<string, StageRecord>;
  /** 마지막으로 고른 것 (다음에 열 때 그 자리에서 시작) */
  last: { family: Family; stage: string; prep: PrepId } | null;
  /** 가장 최근에 끝낸 역병 판의 연구 집계. 기록 기능이 없던 버전에는 없다. */
  lastBioResearch?: ResearchInsight | null;
}

const empty = (): Codex => ({ v: 2, runs: 0, found: {}, evidence: {}, nodes: {}, stages: {}, last: null });

let cache: Codex | null = null;
let savedRaw: string | null = null;

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
function researchTotals(value: unknown): ResearchInsight | null {
  if (!isMap(value)) return null;
  const { saved, income } = value;
  return typeof saved === 'number' && Number.isSafeInteger(saved) && saved >= 0 &&
    typeof income === 'number' && Number.isSafeInteger(income) && income >= 0 ? { saved, income } : null;
}
function readCodex(raw: string | null): Codex {
  const data = raw ? JSON.parse(raw) as Partial<Codex> | null : null;
  if (data?.v !== 2 || !isMap(data.found)) return empty();
  const evidence = Object.fromEntries(Object.entries(isMap(data.evidence) ? data.evidence : {})
    .filter(([, n]) => Number.isInteger(n) && n >= 2 && n <= 4));
  return { ...empty(), ...data, found: data.found, nodes: isMap(data.nodes) ? data.nodes : {},
    stages: isMap(data.stages) ? data.stages : {}, evidence, lastBioResearch: researchTotals(data.lastBioResearch) };
}

export function loadCodex(refresh = false): Codex {
  if (cache && !refresh) return cache;
  try {
    const raw = localStorage.getItem(CODEX_STORAGE_KEY);
    if (!cache || raw !== savedRaw) cache = readCodex(raw);
    savedRaw = raw;
  } catch {
    cache ??= empty();
  }
  return cache;
}

function save(c: Codex): void {
  cache = c;
  try {
    const raw = JSON.stringify(c);
    localStorage.setItem(CODEX_STORAGE_KEY, raw);
    savedRaw = raw;
  } catch {
    // 저장소를 쓸 수 없으면 이번 실행 동안만 기억한다
  }
}

const recKey = (stage: string, prep: PrepId): string => `${stage}|${prep}`;

export function stageRecord(stage: string, prep: PrepId): StageRecord | null {
  return loadCodex().stages[recKey(stage, prep)] ?? null;
}

export type CardGrade = 0 | 1 | 2 | 3 | 4;

/** 이전 버전의 클리어도 그대로 인정한다. 패배, 반복 승리, 낮은 난이도는 등급을 바꾸지 않는다. */
export function stageCardGrade(stage: string, stages = loadCodex().stages): CardGrade {
  if (!STAGE_CARDS[stage]) return 0;
  for (let i = PREP_ORDER.length - 1; i >= 0; i--) {
    const prep = PREP_ORDER[i];
    if (stages[recKey(stage, prep)]?.cleared) return PREP_RESEARCH[prep].knowledgeLevel as CardGrade;
  }
  return 0;
}

/** 어느 준비도에서든 목표 결말에 닿은 적이 있는가 */
export function stageCleared(stage: string): boolean {
  return PREP_ORDER.some((p) => stageRecord(stage, p)?.cleared);
}

/** 같은 갈래의 스테이지 (순서대로) */
export function familyStages(f: Family): StageDef[] {
  return content.stages.filter((s) => s.family === f).sort((a, b) => a.order - b.order);
}

/** 갈래의 1번은 늘 열려 있다. 그다음은 바로 앞 스테이지를 깨면 열린다. */
export function stageUnlocked(stage: string): boolean {
  const st = content.stages.find((s) => s.id === stage);
  if (!st) return false;
  if (st.order <= 1) return true;
  return familyStages(st.family).some(s =>
    (s.order === st.order - 1 && stageCleared(s.id)) ||
    (s.order >= st.order && PREP_ORDER.some(p => played(stageRecord(s.id, p))))
  );
}

function played(record: StageRecord | null): boolean {
  return !!record && (record.cleared || record.plays > 0 || Number.isFinite(record.score));
}

/** 새 스테이지의 첫 난이도는 방심이다. 예전 판에서 시도한 난이도와 그 아래는 계속 열린다. */
export function prepUnlocked(stage: string, prep: PrepId): boolean {
  const rank = PREP_ORDER.indexOf(prep);
  if (rank < 0 || !stageUnlocked(stage)) return false;
  if (rank === 0) return true;
  return PREP_ORDER.some((p, i) => {
    const rec = stageRecord(stage, p);
    return played(rec) && (i >= rank || (i === rank - 1 && !!rec?.cleared));
  });
}

/** 다른 스테이지로 이동하면 거기서 이미 열린 난이도 범위로 맞춘다. */
export function availablePrep(stage: string, desired: PrepId): PrepId {
  const rank = PREP_ORDER.indexOf(desired);
  for (let i = rank; i > 0; i--) if (prepUnlocked(stage, PREP_ORDER[i])) return PREP_ORDER[i];
  return 'complacent';
}

/** 이 갈래에서 지금 열려 있는 스테이지 가운데 아직 안 깬 첫 번째 (없으면 마지막) */
export function frontierStage(f: Family): StageDef | null {
  const list = familyStages(f);
  return list.find((s) => stageUnlocked(s.id) && !stageCleared(s.id)) ?? list.filter((s) => stageUnlocked(s.id)).pop() ?? null;
}

export function rememberChoice(family: Family, stage: string, prep: PrepId): void {
  const c = loadCodex(true);
  save({ ...c, last: { family, stage, prep } });
}

const today = (): string => {
  const d = new Date();
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export interface RunRecord {
  /** 이번 판에서 도감에 처음 오른 취약점 */
  fresh: string[];
  /** 이 칸의 이전 기록 (처음이면 null) */
  prev: StageRecord | null;
  /** 갱신된 기록 */
  rec: StageRecord | null;
  /** 이번 판으로 새로 열린 스테이지 id */
  unlocked: string | null;
  /** 같은 스테이지에서 이번 클리어로 열린 다음 준비도 */
  unlockedPrep: PrepId | null;
  /** 이번에 더 강한 근거를 확보한 기본 취약점 id (권역별 중복 제외) */
  verified: string[];
  previousBioResearch: ResearchInsight | null;
}

/** 한 판의 결과를 도감과 기록에 더한다. */
export function recordRun(w: World, v: Verdict): RunRecord {
  const c = loadCodex(true);
  const previousBioResearch = w.cfg.family === 'bio' ? c.lastBioResearch ?? null : null;
  if (w.cfg.family === 'bio') c.lastBioResearch = researchTotals(w.researchInsight);
  const fresh: string[] = [];
  const verified: string[] = [];
  for (const id of w.owned) c.nodes[id] = (c.nodes[id] ?? 0) + 1;
  c.runs++;

  const stage = w.cfg.stage;
  let prev: StageRecord | null = null;
  let rec: StageRecord | null = null;
  let unlocked: string | null = null;
  let unlockedPrep: PrepId | null = null;
  if (stage) {
    const st = content.stages.find((s) => s.id === stage);
    const next = st ? familyStages(st.family).find((s) => s.order === st.order + 1) : undefined;
    const wasOpen = next ? stageUnlocked(next.id) : true;
    const nextPrep = PREP_ORDER[PREP_ORDER.indexOf(w.cfg.prep) + 1];
    const wasPrepOpen = nextPrep ? prepUnlocked(stage, nextPrep) : true;
    const key = recKey(stage, w.cfg.prep);
    prev = c.stages[key] ? { ...c.stages[key] } : null;
    const better = !prev || v.score > prev.score;
    rec = {
      score: better ? v.score : prev!.score,
      band: better ? v.band : prev!.band,
      outcome: better ? v.outcome : prev!.outcome,
      cleared: (prev?.cleared ?? false) || v.cleared,
      firstClear: prev?.firstClear || (v.cleared ? today() : ''),
      plays: (prev?.plays ?? 0) + 1,
    };
    const oldGrade = stageCardGrade(stage, c.stages);
    c.stages[key] = rec;
    const newGrade = stageCardGrade(stage, c.stages);
    if (newGrade > oldGrade) (oldGrade === 0 ? fresh : verified).push(stage);
    save(c);
    if (next && !wasOpen && stageUnlocked(next.id)) unlocked = next.id;
    if (nextPrep && !wasPrepOpen && prepUnlocked(stage, nextPrep)) unlockedPrep = nextPrep;
  } else {
    save(c);
  }
  return { fresh, prev, rec, unlocked, unlockedPrep, verified, previousBioResearch };
}

/** 등급 비교 (높을수록 큼) */
export const bandRank = (b: Band): number => BANDS.indexOf(b);

/** 살아남기(방어선)로 건너가는 지식: 찾은 취약점(기본 id), 써 본 특성, 리허설 횟수 */
export function knowledge(): { found: string[]; evidence: Record<string, number>; nodes: string[]; runs: number } {
  const c = loadCodex();
  const evidence: Record<string, number> = {};
  for (const stage of Object.keys(STAGE_CARDS)) {
    const grade = stageCardGrade(stage, c.stages);
    if (grade) evidence[stage] = grade;
  }
  return { found: Object.keys(evidence), evidence, nodes: Object.keys(c.nodes), runs: c.runs };
}
