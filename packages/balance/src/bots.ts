import { canPurchase, choose, createWorld, judge, purchase, step } from '@lr/sim-core';
import type { Content, PrepId, RunConfig, Verdict, World } from '@lr/sim-core';

/**
 * 헤드리스 봇. 성향이 다른 스크립트 셋으로 밸런스를 잰다 (기획서 08 §3).
 * 봇은 우선순위 목록을 위에서부터 사되, 통찰이 모자라면 기다린다.
 */
export interface Bot {
  id: string;
  name: string;
  /** 발원별 시작 권역 */
  start: Record<string, string>;
  priority: string[];
  /** 발원별로 다른 우선순위를 쓸 때 */
  priorityFor?: Record<string, string[]>;
  /** 조건이 참이 될 때까지 해당 노드를 사지 않고 기다린다 */
  gates?: Record<string, (w: World) => boolean>;
  /** 역병의 첫 보고: 'bury' 면 통찰이 되는 한 덮는다 (생략하면 그대로 둔다) */
  report?: 'leave' | 'bury';
}

const attack = (w: World): number => w.stats.cumInf / w.stats.pop0;

export const BOTS: Bot[] = [
  {
    // 숨어서 넓게 퍼진 다음, 풍토병이 된 뒤에 치명률을 올린다
    id: 'stealth',
    name: '은밀형',
    start: { O1: 'af_e', O2: 'ea_c', O3: 'af_e' },
    priority: ['C1', 'S1', 'X3', 'S3', 'C2', 'E1', 'E2', 'S7', 'S8', 'C3', 'C4', 'E4', 'X1', 'S2', 'S4', 'O4', 'X2', 'S5', 'E6', 'E5'],
    gates: {
      // 충분히 퍼지기 전에는 치명률을 올리지 않는다
      E2: (w) => attack(w) > 0.2 || w.alert >= 3 || w.tick > 300,
    },
  },
  {
    // 처음부터 빠르고 치명적으로
    id: 'blitz',
    name: '속공형',
    start: { O1: 'ea_c', O2: 'ea_c', O3: 'eu_w' },
    priority: ['S1', 'X3', 'O5', 'E1', 'E2', 'S2', 'S7', 'S8', 'E4', 'X1', 'S3', 'C1', 'C3', 'C4', 'S5', 'E6', 'X2', 'O4', 'E5'],
  },
  {
    // 병보다 기둥을 노린다: 일손·병원·물류·신뢰
    id: 'cascade',
    name: '연쇄형',
    start: { O1: 'as_s', O2: 'ea_c', O3: 'as_s' },
    priority: ['S1', 'C1', 'X3', 'E3', 'C3', 'X2', 'E4', 'X1', 'C4', 'E1', 'E2', 'S3', 'S7', 'S8', 'O4', 'E5', 'S2', 'S5', 'E6'],
  },
  {
    // 대응층을 겨눈다: 숨고, 지치게 하고, 백신을 따돌린다
    id: 'attrition',
    name: '지구전형',
    start: { O1: 'af_e', O2: 'ea_c', O3: 'af_e' },
    priority: ['C1', 'S1', 'X3', 'S3', 'C3', 'S7', 'C4', 'E1', 'E2', 'S8', 'S2', 'O4', 'E4', 'X1', 'C2', 'X2', 'E5', 'S5', 'E6'],
    gates: {
      E2: (w) => attack(w) > 0.15 || w.alert >= 3 || w.tick > 300,
    },
    // 첫 보고를 덮어 한 달을 번다 (다른 봇은 그대로 둔다. 은밀형도 덮으면 16시드 기준 오히려 덜 깬다)
    report: 'bury',
  },
];

/**
 * 걸려 있는 선택 사건에 답한다. 역병의 첫 보고는 봇의 성향대로 고르고 (덮을 통찰이 모자라면 그대로 둔다),
 * 그 밖의 사건은 낼 수 있는 첫 선택지를 고른다. 봇이 없으면(아무 조작 없는 세계) 늘 그대로 둔다.
 */
export function answerEvent(w: World, c: Content, bot: Bot | null): void {
  const ev = w.event;
  if (!ev || w.ended) return;
  if (ev.kind === 'report' && bot?.report === 'bury' && choose(w, c, 'bury')) return;
  const ch = ev.choices.find((x) => (x.cost ?? 0) <= w.insight) ?? ev.choices[0];
  choose(w, c, ch.id);
}

/** 봇의 한 틱: 살 수 있는 만큼 산다. */
export function botAct(w: World, c: Content, bot: Bot, skip?: ReadonlySet<string>): void {
  for (let guard = 0; guard < 8; guard++) {
    let target: string | null = null;
    const list = (bot.priorityFor && bot.priorityFor[w.cfg.originId]) || bot.priority;
    for (const id of list) {
      if (skip && skip.has(id)) continue;
      const chk = canPurchase(w, c, id);
      if (chk.ok || chk.reason === 'insight') {
        target = id;
        break;
      }
    }
    if (!target) return;
    const gate = bot.gates ? bot.gates[target] : undefined;
    if (gate && !gate(w)) return;
    if (!purchase(w, c, target)) return;
  }
}

export interface RunResult {
  verdict: Verdict;
  world: World;
}

export interface RunOptions {
  seed: number;
  prep: PrepId;
  originId: string;
  /** 이 노드들은 사지 않는다 (단일 노드 의존도 측정용) */
  skip?: ReadonlySet<string>;
  horizon?: number;
}

export function runBot(c: Content, bot: Bot, opt: RunOptions): RunResult {
  const cfg: RunConfig = {
    seed: opt.seed,
    prep: opt.prep,
    originId: opt.originId,
    startRegion: bot.start[opt.originId] ?? c.regions[0].id,
    horizon: opt.horizon,
  };
  const w = createWorld(c, cfg);
  while (!w.ended) {
    if (w.event) {
      answerEvent(w, c, bot);
      if (w.event) throw new Error(`봇이 답하지 못한 사건: ${w.event.kind}`);
    }
    botAct(w, c, bot, opt.skip);
    step(w, c);
  }
  return { verdict: judge(w, c), world: w };
}
