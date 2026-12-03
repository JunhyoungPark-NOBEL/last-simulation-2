import type { Band, Family, Outcome, PrepId, StageDef, Verdict, World } from '@lr/sim-core';
import { BANDS } from '@lr/sim-core';
import { content, PREP_ORDER } from '@lr/content';

/**
 * 도감과 기록. 브라우저 로컬 저장소에 남는다 (2판은 `ls2.*` 열쇠를 써서 1판의 기록과 섞이지 않는다).
 *  - 취약점: 멸망 설계에서 드러낸 빈틈. 살아남기(방어선)에서 취약점 카드가 된다
 *  - 스테이지 기록: 스테이지 × 세계 준비도 칸마다 최고 점수·등급·결말·처음 깬 날
 */
const KEY = 'ls2.codex';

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
  /** 취약점 id → 발견한 판 수 */
  found: Record<string, number>;
  /** 특성 id → 써 본 판 수 (발원 포함) */
  nodes: Record<string, number>;
  /** `${스테이지}|${준비도}` → 기록 */
  stages: Record<string, StageRecord>;
  /** 마지막으로 고른 것 (다음에 열 때 그 자리에서 시작) */
  last: { family: Family; stage: string; prep: PrepId } | null;
}

const empty = (): Codex => ({ v: 2, runs: 0, found: {}, nodes: {}, stages: {}, last: null });

let cache: Codex | null = null;

export function loadCodex(): Codex {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const data = raw ? (JSON.parse(raw) as Codex) : null;
    cache = data && data.v === 2 && typeof data.found === 'object' ? { ...empty(), ...data } : empty();
  } catch {
    cache = empty();
  }
  return cache;
}

function save(c: Codex): void {
  cache = c;
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    // 저장소를 쓸 수 없으면 이번 실행 동안만 기억한다
  }
}

const recKey = (stage: string, prep: PrepId): string => `${stage}|${prep}`;

export function stageRecord(stage: string, prep: PrepId): StageRecord | null {
  return loadCodex().stages[recKey(stage, prep)] ?? null;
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
  const prev = familyStages(st.family).find((s) => s.order === st.order - 1);
  return prev ? stageCleared(prev.id) : true;
}

/** 이 갈래에서 지금 열려 있는 스테이지 가운데 아직 안 깬 첫 번째 (없으면 마지막) */
export function frontierStage(f: Family): StageDef | null {
  const list = familyStages(f);
  return list.find((s) => stageUnlocked(s.id) && !stageCleared(s.id)) ?? list.filter((s) => stageUnlocked(s.id)).pop() ?? null;
}

export function rememberChoice(family: Family, stage: string, prep: PrepId): void {
  const c = loadCodex();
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
}

/** 한 판의 결과를 도감과 기록에 더한다. */
export function recordRun(w: World, v: Verdict): RunRecord {
  const c = loadCodex();
  const fresh: string[] = [];
  for (const id of Object.keys(w.found)) {
    if (!c.found[id]) fresh.push(id);
    c.found[id] = (c.found[id] ?? 0) + 1;
  }
  for (const id of w.owned) c.nodes[id] = (c.nodes[id] ?? 0) + 1;
  c.runs++;

  const stage = w.cfg.stage;
  let prev: StageRecord | null = null;
  let rec: StageRecord | null = null;
  let unlocked: string | null = null;
  if (stage) {
    const st = content.stages.find((s) => s.id === stage);
    const next = st ? familyStages(st.family).find((s) => s.order === st.order + 1) : undefined;
    const wasOpen = next ? stageUnlocked(next.id) : true;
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
    c.stages[key] = rec;
    save(c);
    if (next && !wasOpen && stageUnlocked(next.id)) unlocked = next.id;
  } else {
    save(c);
  }
  return { fresh, prev, rec, unlocked };
}

/** 등급 비교 (높을수록 큼) */
export const bandRank = (b: Band): number => BANDS.indexOf(b);

/** 살아남기(방어선)로 건너가는 지식: 찾은 취약점(기본 id), 써 본 특성, 리허설 횟수 */
export function knowledge(): { found: string[]; nodes: string[]; runs: number } {
  const c = loadCodex();
  const found = [...new Set(Object.keys(c.found).map((id) => id.split(':')[0]))];
  return { found, nodes: Object.keys(c.nodes), runs: c.runs };
}
