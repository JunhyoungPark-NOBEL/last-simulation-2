import type { MetaState, RewardLine } from './types';

export const PLAYER_MAX_LEVEL = 50;
const thresholds = [0];
for (let level = 1; level < PLAYER_MAX_LEVEL; level++) {
  const cost = Math.min(300, 60 + 10 * (level - 1));
  thresholds.push(thresholds[level - 1] + cost);
}
export const PLAYER_MAX_XP = thresholds[PLAYER_MAX_LEVEL - 1];

export function playerProgress(state: Pick<MetaState, 'playerXp'>) {
  const total = state.playerXp;
  const next = thresholds.findIndex(threshold => threshold > total);
  if (next < 0) return { level: PLAYER_MAX_LEVEL, xp: 0, needed: 0, total, maxLevel: PLAYER_MAX_LEVEL };
  const start = thresholds[next - 1];
  return { level: next, xp: total - start, needed: thresholds[next] - start, total, maxLevel: PLAYER_MAX_LEVEL };
}

const DEFENSE_WIN_XP = 50;
const HARD_WIN_BONUS = 10;
const DEFENSE_FIRST_BONUS = 10;
const DESIGN_CLEAR_XP = 35;
const DESIGN_FIRST_BONUS = 25;

export function defenseXp(win: boolean, hard: boolean, first: boolean, waveFraction: number): number {
  if (win) return DEFENSE_WIN_XP + (hard ? HARD_WIN_BONUS : 0) + (first ? DEFENSE_FIRST_BONUS : 0);
  return Math.floor(40 * waveFraction);
}

export function designXp(days: number, cards: number, clear: boolean, first: boolean): number {
  // Pair the clock with distinct choices so leaving the world running after one tap earns at most 30 activity XP.
  const activity = Math.min(Math.floor(days / 6), 30 * cards);
  return activity + (clear ? DESIGN_CLEAR_XP : 0) + (first ? DESIGN_FIRST_BONUS : 0);
}

/** Older saves have complete defense win counts and first-clear receipts, but no elapsed days or waves. */
export function legacyPlayerXp(state: MetaState): number {
  const defense = Object.entries(state.stars).filter(([key, value]) => /^[nh]:c[1-4]-(0[1-9]|10)$/.test(key) && value.s > 0);
  const clears = new Set<string>();
  const clearedStages = new Set<string>();
  const oldFirst = new Set<string>();
  for (const key of Object.keys(state.claimed)) {
    const match = /^des:((?:bio|ai|war)-[1-6]):(?:(complacent|current|awakened|fortress):clear|(first))$/.exec(key);
    if (!match) continue;
    if (match[3]) oldFirst.add(match[1]);
    else {
      clears.add(key);
      clearedStages.add(match[1]);
    }
  }
  for (const stage of oldFirst) if (!clearedStages.has(stage)) clears.add(stage);
  const wins = Math.max(defense.length, state.stats.wins);
  const hardClears = defense.filter(([key]) => key.startsWith('h:')).length;
  const total = wins * DEFENSE_WIN_XP + defense.length * DEFENSE_FIRST_BONUS + hardClears * HARD_WIN_BONUS
    + clears.size * (DESIGN_CLEAR_XP + DESIGN_FIRST_BONUS);
  return Math.min(PLAYER_MAX_XP, total);
}

/** Called on the same cloned save that receives the other rewards for this run. */
export function awardPlayerXp(state: MetaState, earned: number, rewards: RewardLine[]): void {
  const amount = Math.min(earned, PLAYER_MAX_XP - state.playerXp);
  if (amount <= 0) return;
  const from = playerProgress(state).level;
  state.playerXp += amount;
  const to = playerProgress(state).level;
  rewards.unshift({
    kind: 'experience', id: 'playerXp', amount, name: '플레이어 경험치', icon: 'seal', reason: '플레이어 경험치',
    ...(to > from ? { levelUp: { from, to } } : {}),
  });
}
