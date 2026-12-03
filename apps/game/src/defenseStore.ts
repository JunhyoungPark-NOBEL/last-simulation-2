import { CHAPTERS, LEVEL, LEVELS, hardUnlocked, levelUnlocked, nextLevel } from '@lr/defense';
import type { DefVerdict, LevelDef } from '@lr/defense';
import { S, touch } from './session';

/**
 * 살아남기(방어선)의 레벨 기록. 기기에 남는다 ('ls2.defense').
 * 별은 보통·어려움을 따로 둔다. 레벨이 열리는 규칙은 @lr/defense 의 levelUnlocked · hardUnlocked 를 따른다
 * (보통으로 앞 레벨을 깨면 다음이 열리고, 장의 마지막 레벨을 깨면 그 장의 어려움이 열린다).
 */
const KEY = 'ls2.defense';

export interface LevelRec {
  /** 보통으로 받은 최고 별 (0 이면 아직 못 깸) */
  stars: number;
  /** 어려움으로 받은 최고 별 */
  hard: number;
  /** 보통으로 한 판 수 (옛 기록에는 어려움으로 한 판도 섞여 있다) */
  plays: number;
  /** 어려움으로 한 판 수 (옛 기록에는 없다) */
  hardPlays?: number;
}

interface DefSave {
  v: 1;
  levels: Record<string, LevelRec>;
  /** 마지막으로 고른 레벨 */
  sel: string;
  /** 어려움을 골라 두었는가 (열린 레벨에서만 뜻이 있다) */
  hardOn: boolean;
}

const blank = (): DefSave => ({ v: 1, levels: {}, sel: LEVELS[0].id, hardOn: false });
let cache: DefSave | null = null;

function load(): DefSave {
  if (cache) return cache;
  let s = blank();
  try {
    const raw = localStorage.getItem(KEY);
    const o = raw ? (JSON.parse(raw) as Partial<DefSave>) : null;
    if (o && o.levels && typeof o.levels === 'object') s = { ...s, ...o, v: 1, levels: o.levels };
  } catch {
    // 읽지 못하면 새로 시작한다
  }
  if (!LEVEL[s.sel]) s.sel = LEVELS[0].id;
  cache = s;
  return s;
}

function save(s: DefSave): void {
  cache = s;
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // 저장소를 쓸 수 없으면 이번 실행 동안만 기억한다
  }
}

export const levelRec = (id: string): LevelRec | null => load().levels[id] ?? null;

/** 보통으로 깬 레벨 (열림 판정용) */
export function clearedLevels(): string[] {
  return Object.entries(load().levels)
    .filter(([, r]) => r.stars > 0)
    .map(([id]) => id);
}

export const isOpen = (id: string): boolean => levelUnlocked(id, clearedLevels());
export const isHardOpen = (id: string): boolean => hardUnlocked(id, clearedLevels());

export function chapterLevels(n: number): LevelDef[] {
  const ch = CHAPTERS[n - 1];
  return ch ? ch.levels.map((id) => LEVEL[id]).filter(Boolean) : [];
}

/** 장에서 받은 별 (보통 기준) */
export function chapterStars(n: number): { got: number; max: number } {
  const ls = chapterLevels(n);
  return { got: ls.reduce((s, l) => s + (levelRec(l.id)?.stars ?? 0), 0), max: ls.length * 3 };
}

export const chapterOpen = (n: number): boolean => {
  const first = chapterLevels(n)[0];
  return !!first && isOpen(first.id);
};

/** 장에서 지금 도전할 레벨: 열렸지만 아직 못 깬 첫 레벨 → 없으면 열린 마지막 → 그것도 없으면 첫 레벨 */
export function frontierLevel(n: number): LevelDef | null {
  const ls = chapterLevels(n);
  return ls.find((l) => isOpen(l.id) && !levelRec(l.id)?.stars) ?? ls.filter((l) => isOpen(l.id)).pop() ?? ls[0] ?? null;
}

export const selectedLevel = (): LevelDef => LEVEL[load().sel] ?? LEVELS[0];

/** 지금 고른 레벨을 어려움으로 하는가 (열리지 않았으면 늘 보통) */
export const hardOn = (): boolean => load().hardOn && isHardOpen(load().sel);

export function selectLevel(id: string): void {
  if (!LEVEL[id] || load().sel === id) return;
  save({ ...load(), sel: id });
  touch();
}

export function setHardOn(on: boolean): void {
  save({ ...load(), hardOn: on });
  touch();
}

export interface DefRecordResult {
  prev: LevelRec | null;
  rec: LevelRec;
  /** 보통으로 처음 깼는가 */
  firstClear: boolean;
  /** 이번에 처음 받은 별 (예: [2, 3]) */
  newStars: number[];
  /** 이번에 새로 열린 다음 레벨 */
  unlocked: string | null;
  /** 이번에 그 장의 어려움이 열렸는가 */
  hardOpened: boolean;
}

/** 판의 결과를 기록에 남긴다. 별은 이전보다 높을 때만 바뀐다. */
export function recordDefense(v: DefVerdict): DefRecordResult {
  const s = load();
  const before = clearedLevels();
  const prev = s.levels[v.level] ? { ...s.levels[v.level] } : null;
  // 도전 횟수는 난이도마다 따로 센다 (어려움 칸에 보통의 도전 횟수가 보이지 않게)
  const rec: LevelRec = {
    stars: prev?.stars ?? 0,
    hard: prev?.hard ?? 0,
    plays: (prev?.plays ?? 0) + (v.hard ? 0 : 1),
    hardPlays: (prev?.hardPlays ?? 0) + (v.hard ? 1 : 0),
  };
  const old = v.hard ? rec.hard : rec.stars;
  const newStars: number[] = [];
  for (let k = old + 1; k <= v.stars; k++) newStars.push(k);
  if (v.hard) rec.hard = Math.max(rec.hard, v.stars);
  else rec.stars = Math.max(rec.stars, v.stars);
  save({ ...s, levels: { ...s.levels, [v.level]: rec } });

  const after = clearedLevels();
  const next = nextLevel(v.level);
  return {
    prev,
    rec,
    firstClear: !v.hard && !(prev?.stars ?? 0) && v.stars > 0,
    newStars,
    unlocked: next && !levelUnlocked(next, before) && levelUnlocked(next, after) ? next : null,
    hardOpened: !hardUnlocked(v.level, before) && hardUnlocked(v.level, after),
  };
}

/** 살아남기 탭으로 돌아간다 */
export function backToSurvive(): void {
  S.screen = 'setup';
  S.tab = 'survive';
  S.mode = 'survive';
  S.lobbyPage = 'stages';
  touch();
}
