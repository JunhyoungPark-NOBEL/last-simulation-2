/**
 * 밸런스 보고서: 발원 × 세계 준비도 × 봇 × 시드를 헤드리스로 돌려 목표 지표와 비교한다.
 *
 *   npm run balance                 전체 표
 *   npm run balance -- --seeds 40   시드 수 변경
 *   npm run balance -- --ablate     단일 노드 의존도 (현재의 세계 기준)
 */
import { GRADE_RANK } from '@lr/sim-core';
import type { Grade, PrepId } from '@lr/sim-core';
import { content, PREP_ORDER } from '@lr/content';
import { BOTS, runBot } from './bots';
import type { Bot } from './bots';

const TARGET: Record<PrepId, number> = { complacent: 0.8, current: 0.55, awakened: 0.3, fortress: 0.1 };
const GRADES: Grade[] = ['D', 'C', 'B', 'A', 'S'];

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}
const flag = (name: string): boolean => process.argv.includes(`--${name}`);

const pct = (x: number): string => `${Math.round(x * 100)}%`.padStart(4);
const pad = (s: string, n: number): string => s + ' '.repeat(Math.max(0, n - [...s].reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? 2 : 1), 0)));

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

interface Cell {
  achieved: number;
  n: number;
  grades: Record<Grade, number>;
  ticks: number[];
  scores: number[];
  insight: number[];
  dead: number[];
  collapsed: number[];
  attack: number[];
  nodes: number[];
  /** 최빈 등급에서 한 등급 이내인 비율 */
  stable: number;
}

function runCell(bot: Bot, originId: string, prep: PrepId, seeds: number, skip?: ReadonlySet<string>): Cell {
  const cell: Cell = {
    achieved: 0,
    n: seeds,
    grades: { D: 0, C: 0, B: 0, A: 0, S: 0 },
    ticks: [],
    scores: [],
    insight: [],
    dead: [],
    collapsed: [],
    attack: [],
    nodes: [],
    stable: 0,
  };
  const ranks: number[] = [];
  for (let s = 0; s < seeds; s++) {
    const { verdict, world } = runBot(content, bot, { seed: 1000 + s * 7919, prep, originId, skip });
    if (verdict.cleared) cell.achieved++;
    cell.grades[verdict.grade]++;
    cell.ticks.push(verdict.tick);
    cell.scores.push(verdict.score);
    cell.insight.push(world.insightEarned);
    cell.dead.push(verdict.deadFrac);
    cell.collapsed.push(verdict.collapsedFrac);
    cell.attack.push(world.stats.cumInf / world.stats.pop0);
    cell.nodes.push(world.owned.length - 1);
    ranks.push(GRADE_RANK[verdict.grade]);
  }
  const mode = median(ranks);
  cell.stable = ranks.filter((r) => Math.abs(r - mode) <= 1).length / seeds;
  return cell;
}

function main(): void {
  const seeds = Number(arg('seeds', '12'));
  const onlyOrigin = arg('origin', '');
  const onlyPrep = arg('prep', '');
  const origins = content.bio.origins.filter((o) => !onlyOrigin || o.id === onlyOrigin);
  const preps = PREP_ORDER.filter((p) => !onlyPrep || p === onlyPrep);
  const t0 = Date.now();

  console.log(`\n《라스트시뮬레이션》 밸런스 보고서 — 시드 ${seeds}개/칸\n`);
  console.log(`${pad('발원', 16)}${pad('준비도', 14)}${pad('봇', 8)}달성  D/C/B/A/S       종료일  통찰  노드  점수  사망  붕괴  감염  안정`);

  const byPrep: Record<string, { a: number; n: number }> = {};
  const viable: Record<string, number> = {};
  for (const o of origins) {
    for (const p of preps) {
      for (const bot of BOTS) {
        const cell = runCell(bot, o.id, p, seeds);
        const dist = GRADES.map((g) => String(cell.grades[g]).padStart(2)).join('/');
        console.log(
          `${pad(`${o.scenario}(${o.goal})`, 16)}${pad(content.preps[p].name, 14)}${pad(bot.name, 8)}${pct(cell.achieved / cell.n)}  ${dist}  ${String(median(cell.ticks)).padStart(6)}  ${String(median(cell.insight)).padStart(4)}  ${String(median(cell.nodes)).padStart(4)}  ${String(median(cell.scores)).padStart(4)}  ${pct(median(cell.dead))}  ${pct(median(cell.collapsed))}  ${pct(Math.min(9.99, median(cell.attack)))}  ${pct(cell.stable)}`,
        );
        const k = byPrep[p] ?? (byPrep[p] = { a: 0, n: 0 });
        k.a += cell.achieved;
        k.n += cell.n;
        if (cell.achieved / cell.n >= 0.5) viable[`${o.id}|${p}`] = (viable[`${o.id}|${p}`] ?? 0) + 1;
      }
    }
    console.log('');
  }

  console.log('준비도별 목표 달성률 (목표 대비)');
  for (const p of preps) {
    const k = byPrep[p];
    if (!k) continue;
    console.log(`  ${pad(content.preps[p].name, 14)} ${pct(k.a / k.n)}   목표 ${pct(TARGET[p])}`);
  }

  if (flag('ablate')) {
    console.log('\n단일 노드 의존도 — 현재의 세계, 노드 하나를 빼고 다시 돌린 달성률 변화 (목표: 하락 15%p 이하)');
    const ids = content.bio.nodes.filter((n) => !n.isOrigin).map((n) => n.id);
    for (const o of origins) {
      for (const bot of BOTS) {
        const base = runCell(bot, o.id, 'current', seeds);
        const b = base.achieved / base.n;
        const drops: string[] = [];
        for (const id of ids) {
          if (!bot.priority.includes(id)) continue;
          const cell = runCell(bot, o.id, 'current', seeds, new Set([id]));
          const d = b - cell.achieved / cell.n;
          if (d > 0.15) drops.push(`${id} −${Math.round(d * 100)}%p`);
        }
        console.log(`  ${pad(o.scenario, 14)}${pad(bot.name, 8)} 기준 ${pct(b)}  ${drops.length ? drops.join(', ') : '(15%p 넘는 노드 없음)'}`);
      }
    }
  }

  console.log(`\n소요 ${((Date.now() - t0) / 1000).toFixed(1)}초`);
}

main();
