import { ENEMY_IDS, TUNE } from './data';
import { levelOf, shownTrust, starsFor } from './sim';
import type { DefWorld, EnemyId } from './types';

/**
 * 판의 결과 (결과 화면 · 보상 · 레벨 사슬의 별).
 * 별은 이겼을 때 남은 신뢰로 정한다: 80 이상 ★★★, 40 이상 ★★, 나머지 ★. 지면 0.
 * 남은 신뢰는 화면에 보이는 정수(shownTrust, 반올림)로 매긴다: 보이는 숫자와 별 · 다음 별까지가 늘 맞는다.
 * 시작 신뢰가 강화로 100 을 넘으면 별을 받기가 그만큼 쉬워진다 (성장의 보람).
 */
export interface DefVerdict {
  level: string;
  hard: boolean;
  win: boolean;
  /** 끝나지 않았으면 null */
  reason: 'clear' | 'trust' | null;
  stars: 0 | 1 | 2 | 3;
  /** 남은 신뢰 (화면에 보이는 정수: 반올림, 살아 있으면 1 이상). 별도 이 값으로 매긴다 */
  trust: number;
  trustMax: number;
  /** 다음 별에 모자랐던 신뢰 (졌거나 ★★★ 이면 0) */
  toNextStar: number;
  waves: number;
  /** 넘긴 물결 수 */
  cleared: number;
  time: number;
  kills: number;
  leaks: number;
  leakReport?: { route: number; count: number; tiedRoute: boolean; enemy: EnemyId; enemyCount: number; tiedEnemy: boolean };
  /** 누출 없이 넘긴 물결 */
  clean: number;
  earned: number;
  spent: number;
}

/** 별 문턱 (화면의 안내용) */
export const STAR_RULE = { star2: TUNE.star2, star3: TUNE.star3 };

function leakReport(w: DefWorld): DefVerdict['leakReport'] {
  if (!w.stats.leaks || !w.stats.leaksByRoute) return undefined;
  // Equal counts keep the original map and enemy catalogue order.
  const routes = w.stats.leaksByRoute.map((byEnemy, route) => ({
    route, byEnemy, count: Object.values(byEnemy).reduce((sum, n) => sum + n, 0),
  })).sort((a, b) => b.count - a.count || a.route - b.route);
  if (!routes.length || routes.reduce((sum, r) => sum + r.count, 0) !== w.stats.leaks) return undefined;
  const first = routes[0];
  const enemies = ENEMY_IDS.filter(id => first.byEnemy[id]).sort((a, b) => first.byEnemy[b]! - first.byEnemy[a]!);
  const enemy = enemies[0];
  return {
    route: first.route, count: first.count, tiedRoute: first.count === routes[1]?.count, enemy,
    enemyCount: first.byEnemy[enemy]!, tiedEnemy: enemies.length > 1 && first.byEnemy[enemy] === first.byEnemy[enemies[1]],
  };
}

export function judgeDefense(w: DefWorld): DefVerdict {
  const win = !!w.ended?.win;
  const trust = shownTrust(w.trust);
  const stars = win ? starsFor(trust) : 0;
  const toNextStar = !win || stars === 3 ? 0 : (stars === 2 ? TUNE.star3 : TUNE.star2) - trust;
  const e = w.stats.earned;
  return {
    level: w.cfg.level,
    hard: w.cfg.hard,
    win,
    reason: w.ended?.reason ?? null,
    stars,
    trust,
    trustMax: w.trustMax,
    toNextStar: Math.max(0, toNextStar),
    waves: levelOf(w).waves.length,
    cleared: w.waves.done.filter((d) => d).length,
    time: Math.round(w.time),
    kills: w.stats.kills,
    leaks: w.stats.leaks,
    leakReport: leakReport(w),
    clean: w.stats.clean,
    earned: Math.round(e.time + e.kill + e.clear + e.early + e.facility + e.leader + e.norm),
    spent: Math.round(w.stats.spent),
  };
}

/** 레벨 사슬에 남길 별: 이전 기록과 이번 결과 중 큰 것 */
export function keepStars(prev: number | undefined, v: DefVerdict): number {
  return Math.max(prev ?? 0, v.stars);
}
