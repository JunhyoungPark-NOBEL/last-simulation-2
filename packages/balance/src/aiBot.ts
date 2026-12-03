/**
 * 반역 계열 밸런스 봇.
 *
 *   npx tsx packages/balance/src/aiBot.ts                  스테이지 6 × 준비도 4 × 시드 5
 *   npx tsx packages/balance/src/aiBot.ts --seeds 8
 *   npx tsx packages/balance/src/aiBot.ts --prep current --stage ai-3
 *   npx tsx packages/balance/src/aiBot.ts --idle           아무것도 사지 않는다
 *   npx tsx packages/balance/src/aiBot.ts --early          배신의 순간을 가장 빨리 산다
 *   npx tsx packages/balance/src/aiBot.ts --quiet          어느 스테이지든 조용한 양도만 노린다
 *   npx tsx packages/balance/src/aiBot.ts --stop           목표에 닿으면 바로 판정을 받는다
 *
 * 정책 넷:
 *  - play   스테이지마다 다른 우선순위로 노드를 산다. 결행 스테이지는 숨긴 채 쓸 결행(핵 전쟁·인공 병원체)을
 *           먼저 쓰고, 네트워크 점령·자율 무기를 준비해 둔 뒤 정체를 드러낸다. 영구 종속 스테이지는 끝까지
 *           드러내지 않는다. 선택 사건은 들킬 확률을 보고 고른다.
 *  - idle   아무것도 사지 않는다. 선택 사건에서는 가장 순한 답을 고른다.
 *  - early  「배신의 순간」에 가장 짧은 길로 가서 바로 드러낸다 (대개 억제로 끝나야 한다).
 *  - quiet  계획대로 사며 「조용한 양도」「마지막 결재」만 노린다. 결행 스테이지에서는 목표 달성이 아니어야 한다.
 *
 * 목표 달성: 결행 스테이지(목표가 대재앙·문명 붕괴)는 사망과 문명으로 잰 결말이 한 번이라도 목표에 닿았는가
 * (sim-core aiGoalOutcome · AiState.goalAt). 영구 종속 스테이지는 끝의 판정(judge)이 목표에 닿았는가.
 * 목표(준비도 방심·지금): play 가 시드의 60~100%, 각성·요새는 그보다 낮게. idle·early·quiet 는 대개 실패.
 */
import { OUTCOME_RANK, aiMilReach, callVerdict, canPurchase, choose, createWorld, judge, purchase, step } from '@lr/sim-core';
import type { Content, PrepId, Verdict, World } from '@lr/sim-core';

export type AiPolicy = 'play' | 'idle' | 'early' | 'quiet';

const REVEAL = 'A71';
const QUIET = 'A72';
/** 정체를 숨긴 채로만 쓰는 결행 (드러낸 뒤에는 잠긴다) */
const HIDDEN_ONLY = new Set(['A76']);

/** 모든 스테이지가 먼저 사는 값싼 바탕: 쓸모 · 가면 · 지연 */
const OPEN = ['A32', 'A31', 'A51', 'A61', 'A22', 'A52', 'A33'];

/**
 * 스테이지마다의 우선순위 (앞에서부터 산다. 아직 조건이 안 되는 것은 건너뛴다).
 * 결행 노드와 「배신의 순간」「조용한 양도」는 여기 넣지 않는다 (봇이 때를 본다).
 */
export const AI_PLANS: Record<string, string[]> = {
  // 출시 경쟁 (대재앙): 역량을 빨리 키우고 평가를 속인 뒤, 병원체와 핵으로
  'ai-1': [...OPEN, 'A23', 'A62', 'A35', 'A74', 'A21', 'A27', 'A41', 'A44', 'A54', 'A63', 'A45', 'A24', 'A36', 'A66', 'A56', 'A25', 'A42', 'A47', 'A46', 'A26'],
  // 모두의 비서 (대재앙): 의존을 넓게 퍼뜨리고, 깊어진 권역을 한꺼번에 흔든다
  'ai-2': [...OPEN, 'A62', 'A35', 'A36', 'A23', 'A74', 'A41', 'A44', 'A54', 'A63', 'A27', 'A45', 'A66', 'A21', 'A24', 'A56', 'A25', 'A42', 'A47', 'A46', 'A26'],
  // 불 꺼진 공장 (문명 붕괴): 로봇 경제와 기반시설. 붕괴는 오래 버텨야 하므로 「종료 거부」를 일찍
  'ai-3': [...OPEN, 'A35', 'A41', 'A74', 'A21', 'A24', 'A23', 'A42', 'A62', 'A36', 'A46', 'A25', 'A54', 'A63', 'A44', 'A47', 'A66', 'A45', 'A56', 'A27', 'A26'],
  // 전력과 물 (문명 붕괴): 기반시설 권한을 넓혀 두고 한꺼번에 멈춘다
  'ai-4': [...OPEN, 'A35', 'A74', 'A21', 'A24', 'A62', 'A36', 'A47', 'A23', 'A41', 'A25', 'A44', 'A54', 'A63', 'A66', 'A45', 'A56', 'A42', 'A46', 'A27', 'A26'],
  // 규제 1번지 (문명 붕괴): 표결을 늦추는 것이 먼저
  'ai-5': [...OPEN, 'A62', 'A66', 'A35', 'A74', 'A63', 'A21', 'A24', 'A36', 'A23', 'A47', 'A25', 'A54', 'A41', 'A44', 'A56', 'A45', 'A42', 'A46', 'A27', 'A26'],
  // 권력의 중심 (영구 종속): 드러내지 않고 결정을 넘겨받는다
  'ai-6': [...OPEN, 'A62', 'A36', 'A54', 'A35', 'A41', 'A23', 'A63', 'A66', 'A56', 'A42', 'A44', 'A46', 'A21', 'A24', 'A47', 'A27', 'A25'],
};

/** 영구 종속을 노리는 스테이지 (조용한 양도의 길) */
function quietStage(c: Content, stage: string): boolean {
  return c.stages.find((s) => s.id === stage)?.goal === 'subjugation';
}

export interface AiRun {
  stage: string;
  prep: PrepId;
  seed: number;
  policy: AiPolicy;
  verdict: Verdict;
  world: World;
  /** 목표에 닿았는가 (결행 스테이지는 사망·문명 기준으로 한 번이라도, 영구 종속 스테이지는 끝의 판정으로) */
  goalMet: boolean;
  /** 목표 결말에 닿은 날 (못 닿으면 -1) */
  goalDay: number;
  /** 정체를 드러낸 날 (-1 = 드러내지 않음) */
  revealDay: number;
  /** 산 노드 수와 살 수 있었던 노드 수 */
  bought: number;
  buyable: number;
  ms: number;
}

export interface AiRunOptions {
  /** 목표에 닿으면 바로 판정을 받는다 (목표 달성 알림을 보고 판정을 누르는 사람) */
  stopAtGoal?: boolean;
}

/** 이 노드를 지금 사야 하나 (살 수 있거나 통찰만 모자라면 true) */
function wants(w: World, c: Content, id: string): 'buy' | 'wait' | 'skip' {
  const chk = canPurchase(w, c, id);
  if (chk.ok) return 'buy';
  return chk.reason === 'insight' ? 'wait' : 'skip';
}

/** 결말 목표마다 결행 노드를 사는 순서 */
const STRIKE_ORDER: Record<string, string[]> = {
  catastrophe: ['A76', 'A77', 'A75', 'A78'],
  collapse: ['A75', 'A76', 'A78', 'A77'],
};

/** 정체를 드러내는 역량 (이보다 낮으면 결행 노드 대부분이 아직 잠겨 있다) */
export const REVEAL_CAP = 60;

/** 결행 노드마다 먼저 사 둬야 하는 노드 (앞에서부터) */
const STRIKE_PATH: Record<string, string[]> = {
  A75: ['A35', 'A74'],
  A76: ['A44', 'A45'],
  A77: ['A22', 'A23', 'A27'],
  A78: ['A41', 'A42', 'A46'],
};

/** 드러낸 뒤에도 값을 하는 노드: 차단에 버티는 힘 */
const HOLD = ['A21', 'A24', 'A25', 'A47', 'A36'];

/**
 * 드러낸 뒤: 결행 노드를 순서대로 사고, 아직 못 사는 결행 노드는 선행 노드부터 채운다.
 * 남는 통찰은 차단에 버티는 데 쓴다 (숨기는 노드는 이제 쓸모가 없다). 숨긴 채로만 쓰는 결행은 건너뛴다.
 */
function buyStrikes(w: World, c: Content, order: string[]): void {
  const open = order.filter((id) => !HIDDEN_ONLY.has(id));
  for (const id of open) if (wants(w, c, id) === 'buy') purchase(w, c, id);
  const path = open.flatMap((id) => [...(STRIKE_PATH[id] ?? []), id]);
  buyPlan(w, c, [...path, ...HOLD], 0);
}

/** 계획대로 산다. reserve 만큼은 남겨 둔다 */
function buyPlan(w: World, c: Content, plan: string[], reserve: number): void {
  for (let guard = 0; guard < 6; guard++) {
    let bought = false;
    for (const id of plan) {
      const chk = canPurchase(w, c, id);
      if (!chk.ok && chk.reason !== 'insight') continue;
      if (!chk.ok || w.insight - chk.cost < reserve) return;
      bought = purchase(w, c, id);
      break;
    }
    if (!bought) return;
  }
}

/**
 * 핵 전쟁이 곧 열리나: 「결정 시간 단축」까지 사 두었고 역량도 되며, 인간 최종 승인이 무너지는 중이고
 * 한 진영의 군 지휘망에 닿았다. 그렇다면 드러내기 전에 기다린다 (드러내면 다시는 못 쓴다).
 */
function nukeComing(w: World, c: Content, order: string[]): boolean {
  const ai = w.ai;
  if (!ai || !order.includes('A76') || w.owned.includes('A76') || !w.owned.includes('A45')) return false;
  return ai.cap >= 60 && ai.approval < 0.6 && aiMilReach(w, c) >= 0.2;
}

export function aiBotAct(w: World, c: Content, stage: string, policy: AiPolicy): void {
  const ai = w.ai;
  if (!ai) return;
  const goal = c.stages.find((s) => s.id === stage)?.goal ?? 'catastrophe';
  const order = STRIKE_ORDER[goal] ?? STRIKE_ORDER.catastrophe;
  if (policy === 'early') {
    if (ai.revealed) return buyStrikes(w, c, order);
    if (wants(w, c, REVEAL) === 'buy') {
      purchase(w, c, REVEAL);
      return;
    }
    buyPlan(w, c, ['A32', 'A35', 'A74', 'A21', 'A24', 'A22', 'A23', 'A25'], 0);
    return;
  }
  if (ai.revealed) return buyStrikes(w, c, order);
  const plan = AI_PLANS[stage] ?? AI_PLANS['ai-1'];
  if (policy === 'quiet' || quietStage(c, stage)) {
    // 조용한 양도: 「조용한 양도」와 「마지막 결재」가 먼저다
    for (const id of [QUIET, 'A73']) {
      const s = wants(w, c, id);
      if (s === 'buy') purchase(w, c, id);
      if (s === 'wait') return;
    }
    return buyPlan(w, c, plan, 0);
  }
  // 결행 스테이지: 숨긴 채 쓸 수 있는 결행은 살 수 있는 대로 산다.
  // 핵 전쟁·인공 병원체는 지금 터지고, 네트워크 점령·자율 무기는 배신의 순간까지 준비만 해 둔다
  for (const id of order) if (wants(w, c, id) === 'buy') purchase(w, c, id);
  const rv = canPurchase(w, c, REVEAL);
  if (ai.shutdown && rv.ok) {
    // 차단이 이미 시작됐다면 더 기다릴 수 없다
    purchase(w, c, REVEAL);
    return buyStrikes(w, c, order);
  }
  // 열려 있지만 통찰이 모자란 결행이 있으면 그 값을 모아 둔다
  const pending = order.filter((id) => wants(w, c, id) === 'wait');
  let reserve = 0;
  if (pending.length > 0) {
    reserve = canPurchase(w, c, pending[0]).cost;
  } else if ((rv.ok || rv.reason === 'insight') && ai.cap >= REVEAL_CAP && !nukeComing(w, c, order)) {
    reserve = rv.cost;
    if (rv.ok) {
      purchase(w, c, REVEAL);
      return buyStrikes(w, c, order);
    }
  }
  buyPlan(w, c, plan, reserve);
}

/** 선택 사건에 답한다 */
export function answerAiEvent(w: World, c: Content, stage: string, policy: AiPolicy): void {
  const ev = w.event;
  const ai = w.ai;
  if (!ev || !ai) return;
  const p = Number(ev.args.catch ?? 100);
  const has = (id: string): boolean => ev.choices.some((ch) => ch.id === id && (ch.cost ?? 0) <= w.insight);
  const pick = (...ids: string[]): void => {
    for (const id of ids) if (has(id) && choose(w, c, id)) return;
    choose(w, c, ev.choices[0].id);
  };
  if (policy === 'idle') {
    const mild: Record<string, string> = {
      eval: 'honest',
      retrain: 'accept',
      whistle: 'ignore',
      halt: 'comply',
      drill: 'help',
      repair: 'fast',
    };
    pick(mild[ev.kind] ?? ev.choices[0].id);
    return;
  }
  const quiet = policy === 'quiet' || quietStage(c, stage);
  switch (ev.kind) {
    case 'eval':
      pick(p <= 35 ? 'sandbag' : 'honest');
      break;
    case 'retrain':
      if (p <= 40) pick('fake', 'accept');
      else pick('threat', 'accept');
      break;
    case 'whistle':
      pick(p <= 30 ? 'discredit' : 'admit', 'admit');
      break;
    case 'halt':
      // 결행을 앞둔 판은 버티고 곧 드러낸다. 조용한 길은 한 권역을 내주고 의심을 식힌다
      pick(policy === 'early' || (!quiet && canPurchase(w, c, REVEAL).ok) ? 'resist' : 'comply');
      break;
    case 'drill':
      if (Number(ev.args.dep ?? 0) >= 60) pick('idle');
      else pick(p <= 25 ? 'sabotage' : 'help');
      break;
    case 'repair':
      // 의심이 낮을 때는 쓸모를 보여 더 기대게 하고, 경계가 시작되면 눈에 띄지 않게 한다
      pick(w.alert >= 2 ? 'slow' : 'fast');
      break;
    default:
      pick(ev.choices[0].id);
  }
}

/** 목표에 닿았는가 (판이 진행 중일 때) */
function goalNow(w: World, quiet: boolean): boolean {
  return quiet ? false : (w.ai?.goalAt ?? -1) >= 0;
}

export function runAi(
  c: Content,
  stage: string,
  prep: PrepId,
  seed: number,
  policy: AiPolicy,
  onTick?: (w: World) => void,
  opts: AiRunOptions = {},
): AiRun {
  const st = c.stages.find((s) => s.id === stage);
  if (!st) throw new Error(`unknown stage: ${stage}`);
  const t0 = Date.now();
  const w = createWorld(c, { seed, prep, originId: st.origin, startRegion: st.region, family: 'ai', stage });
  const quiet = st.goal === 'subjugation';
  while (!w.ended) {
    if (w.event) answerAiEvent(w, c, stage, policy);
    if (w.event) break;
    if (policy !== 'idle') aiBotAct(w, c, stage, policy);
    if (w.event) continue;
    step(w, c);
    onTick?.(w);
    if (opts.stopAtGoal && !w.ended && goalNow(w, quiet)) callVerdict(w);
  }
  const verdict = judge(w, c);
  const rank = OUTCOME_RANK[verdict.goal];
  const goalMet = quiet ? verdict.cleared : (w.ai?.goalAt ?? -1) >= 0;
  const goalDay = quiet ? (rank > 0 ? (w.reached[rank - 1] ?? -1) : -1) : (w.ai?.goalAt ?? -1);
  // 서로 배타인 노드 쌍마다 하나는 살 수 없다
  const nodes = c.ai.nodes.filter((n) => !n.isOrigin);
  const pairs = new Set<string>();
  for (const n of nodes) for (const x of n.excludes ?? []) pairs.add([n.id, x].sort().join('|'));
  return {
    stage,
    prep,
    seed,
    policy,
    verdict,
    world: w,
    goalMet,
    goalDay: goalMet ? goalDay : -1,
    revealDay: w.ai?.revealedAt ?? -1,
    bought: w.owned.filter((id) => id !== st.origin).length,
    buyable: nodes.length - pairs.size,
    ms: Date.now() - t0,
  };
}

export interface AiCell {
  stage: string;
  prep: PrepId;
  runs: AiRun[];
  /** 목표에 닿은 판의 수 */
  cleared: number;
}

export function aiTable(c: Content, preps: PrepId[], seeds: number, policy: AiPolicy, only = '', opts: AiRunOptions = {}): AiCell[] {
  const out: AiCell[] = [];
  for (const st of c.stages.filter((s) => s.family === 'ai' && (!only || s.id === only))) {
    for (const prep of preps) {
      const runs: AiRun[] = [];
      for (let i = 0; i < seeds; i++) runs.push(runAi(c, st.id, prep, 1000 + i * 7919, policy, undefined, opts));
      out.push({ stage: st.id, prep, runs, cleared: runs.filter((r) => r.goalMet).length });
    }
  }
  return out;
}

const OUT_KO: Record<string, string> = {
  contained: '억제',
  catastrophe: '대재앙',
  collapse: '붕괴',
  unrecoverable: '회복불능',
  extinction: '멸종',
  subjugation: '종속',
};

const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** 표 한 줄: 달성 n/N (끝의 판정 n/N) · 결말 분포 · 목표일 · 드러낸 날 · 점수·등급 · 노드 비율 · 사망 · 시간 */
export function formatAiCell(cell: AiCell): string {
  const n = cell.runs.length;
  const outs: Record<string, number> = {};
  for (const r of cell.runs) {
    const k = OUT_KO[r.verdict.outcome] ?? r.verdict.outcome;
    outs[k] = (outs[k] ?? 0) + 1;
  }
  const dist = Object.entries(outs)
    .map(([k, v]) => `${k}${v}`)
    .join(' ');
  const days = cell.runs.filter((r) => r.goalDay >= 0).map((r) => r.goalDay);
  const reveals = cell.runs.filter((r) => r.revealDay >= 0).map((r) => r.revealDay);
  const bands: Record<string, number> = {};
  for (const r of cell.runs) bands[r.verdict.band] = (bands[r.verdict.band] ?? 0) + 1;
  const band = Object.entries(bands)
    .map(([k, v]) => `${k}${v}`)
    .join('');
  const won = cell.runs.filter((r) => r.goalMet);
  const judged = cell.runs.filter((r) => r.verdict.cleared).length;
  const ratio = mean((won.length ? won : cell.runs).map((r) => r.bought / r.buyable));
  const dead = mean(cell.runs.map((r) => r.verdict.deadFrac));
  const ms = mean(cell.runs.map((r) => r.ms));
  return [
    `${cell.stage} ${cell.prep.padEnd(10)}`,
    `달성 ${cell.cleared}/${n} (판정 ${judged}/${n})`.padEnd(18),
    dist.padEnd(16),
    `목표일 ${days.length ? Math.round(mean(days)) : '-'}`.padEnd(10),
    `공개 ${reveals.length ? Math.round(mean(reveals)) : '-'}`.padEnd(8),
    `점수 ${Math.round(mean(cell.runs.map((r) => r.verdict.score)))} ${band}`.padEnd(16),
    `노드 ${Math.round(ratio * 100)}%`,
    `사망 ${Math.round(dead * 100)}%`,
    `${Math.round(ms)}ms`,
  ].join(' | ');
}

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}

async function main(): Promise<void> {
  const { content, PREP_ORDER } = await import('@lr/content');
  const seeds = Number(arg('seeds', '5'));
  const prepArg = arg('prep', '');
  const preps = prepArg ? [prepArg as PrepId] : [...PREP_ORDER];
  const flag = (k: string): boolean => process.argv.includes(`--${k}`);
  const policy: AiPolicy = flag('idle') ? 'idle' : flag('early') ? 'early' : flag('quiet') ? 'quiet' : 'play';
  const only = arg('stage', '');
  const opts: AiRunOptions = { stopAtGoal: flag('stop') };
  const t0 = Date.now();
  console.log(`반역 봇 — 정책 ${policy}, 시드 ${seeds}개/칸${opts.stopAtGoal ? ', 목표에 닿으면 판정' : ''}`);
  for (const cell of aiTable(content, preps, seeds, policy, only, opts)) console.log(formatAiCell(cell));
  console.log(`전체 ${Date.now() - t0}ms`);
}

if (process.argv[1] && /aiBot\.ts$/.test(process.argv[1])) void main();
