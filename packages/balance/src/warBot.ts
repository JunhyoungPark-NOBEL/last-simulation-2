/**
 * 전쟁 계열 밸런스 봇.
 *
 *   npx tsx packages/balance/src/warBot.ts                 스테이지 6 × 준비도 4 × 시드 5
 *   npx tsx packages/balance/src/warBot.ts --seeds 8
 *   npx tsx packages/balance/src/warBot.ts --prep current --idle
 *
 * 정책 둘:
 *  - play  스테이지마다 다른 우선순위로 노드를 산다. 페트로프의 순간에는 스테이지마다 정한 선택
 *          (PETROV_PREF, 살 수 없으면 믿을 확률이 가장 높은 것), 물러설 길에서는 강경안을 산다.
 *  - idle  아무것도 사지 않고, 페트로프의 순간에는 침묵하고, 물러설 길은 지켜본다.
 * 목표(준비도 current): 스테이지 1~4 는 시드의 70% 이상, 5~6 은 40% 이상 목표 달성.
 * 가만히 두면 대부분 평화로 끝나거나 목표에 못 미쳐야 한다.
 */
import { OUTCOME_RANK, canPurchase, choose, createWorld, judge, purchase, step } from '@lr/sim-core';
import type { Content, PrepId, Verdict, World } from '@lr/sim-core';

export type WarPolicy = 'play' | 'idle';

/** 모든 스테이지가 먼저 사는 값싼 T1 */
const OPEN = ['WA1', 'WF1', 'WP1', 'WR1', 'WF2', 'WR2'];

/** 스테이지마다의 우선순위 (앞에서부터 산다. 아직 조건이 안 되는 것은 건너뛴다) */
export const WAR_PLANS: Record<string, string[]> = {
  // 자원 분쟁: 오인으로 밀어 올려 서방·남방의 전면 핵전쟁, 그다음 식량망
  // (결정 시간 단축 다음에 바로 자동 반격: 사자마자 두 진영의 의존이 올라 섬광 전쟁의 문이 열린다)
  'war-1': [...OPEN, 'WF3', 'WR4', 'WE1', 'WP3', 'WX2', 'WA3', 'WA6', 'WE3', 'WX3', 'WX4', 'WE2', 'WX1', 'WF5', 'WF7', 'WF6', 'WP2', 'WA2', 'WR3', 'WA5', 'WA4', 'WR5', 'WP4', 'WF4', 'WA8', 'WA7'],
  // 연쇄 참전: 동맹을 타고 서방·북방의 큰 전쟁으로
  'war-2': [...OPEN, 'WF3', 'WP2', 'WR4', 'WE1', 'WE3', 'WA3', 'WE4', 'WX1', 'WP5', 'WF5', 'WA2', 'WP3', 'WX2', 'WX3', 'WX4', 'WR3', 'WA6', 'WA5', 'WA4', 'WA8', 'WR5', 'WP4', 'WF4', 'WA7'],
  // 항로 봉쇄: 봉쇄와 식량망으로 굶기고, 동맹으로 큰 전쟁을 끌어들인다
  // (물러설 길이 위기를 붙잡으므로, 동맹 연루 다음에 자동 반격으로 기계의 속도를 먼저 더한다)
  'war-3': [...OPEN, 'WP3', 'WX2', 'WF3', 'WP2', 'WA3', 'WA6', 'WR4', 'WE1', 'WE3', 'WE4', 'WX3', 'WX4', 'WX1', 'WF5', 'WF7', 'WF6', 'WA2', 'WR3', 'WA5', 'WA4', 'WA8', 'WR5', 'WP4', 'WF4', 'WA7'],
  // 지역 핵전쟁: 작은 비축을 키우고, 전쟁이 터지기 전에 식량망부터 흔든 뒤 그을음을 늘린다
  'war-4': [...OPEN, 'WR3', 'WR5', 'WP3', 'WX2', 'WX3', 'WX4', 'WR4', 'WE1', 'WE3', 'WX1', 'WE2', 'WF3', 'WA3', 'WF5', 'WF6', 'WP2', 'WA2', 'WA6', 'WA5', 'WA4', 'WA8', 'WP4', 'WF4', 'WA7'],
  // 공포의 균형: 2차 공격 능력을 흔들고 기계의 속도로 오른다
  // (위기가 드물어 통찰이 귀하다: 국경 충돌로 위기를 만들어 통찰을 벌고, 선제공격 유인을 서두른다)
  'war-5': ['WA1', 'WP1', 'WF1', 'WA4', 'WA8', 'WR1', 'WF2', 'WR2', 'WA3', 'WF3', 'WR4', 'WE1', 'WA6', 'WE3', 'WE4', 'WX1', 'WA2', 'WR3', 'WF5', 'WP2', 'WP3', 'WX2', 'WX3', 'WX4', 'WA5', 'WA7', 'WF6', 'WR5', 'WP4', 'WF4'],
  // 마지막 승인: 사람이 판단할 틈을 없앤다. 자동 반격으로 기계의 속도를 먼저 갖추고, 그다음 승인을 비운다
  'war-6': ['WP1', 'WA1', 'WA3', 'WA6', 'WF1', 'WR1', 'WF2', 'WR2', 'WA2', 'WF3', 'WA5', 'WR4', 'WE1', 'WF6', 'WE3', 'WX1', 'WP3', 'WX2', 'WX3', 'WX4', 'WA7', 'WE4', 'WF5', 'WF7', 'WF4', 'WP2', 'WR3', 'WA4', 'WA8', 'WR5', 'WP4'],
};

/**
 * 페트로프의 순간에 스테이지마다 먼저 고르는 선택 (고정 선택으로 시드 40개 × 준비도 4를 돌려 가장 잘 깬 것).
 * 통찰이 모자라거나 없는 스테이지는 지휘부가 믿을 확률이 가장 높은 선택을 고른다.
 *  - 끊기: 위기가 잦은 1~4단계. 믿지 않아도 대가가 작다
 *  - 보고: 5단계. 세 선택이 거의 같다. 위기가 드물어 믿을 확률이 가장 높은 쪽을 고른다
 *  - 침묵: 6단계. 장교가 믿으면 인간 통제가 내려가 다음 위기가 쉬워진다
 */
export const PETROV_PREF: Record<string, string> = {
  'war-1': 'cut',
  'war-2': 'cut',
  'war-3': 'cut',
  'war-4': 'cut',
  'war-5': 'confirm',
  'war-6': 'silent',
};

export interface WarRun {
  stage: string;
  prep: PrepId;
  seed: number;
  policy: WarPolicy;
  verdict: Verdict;
  world: World;
  /** 목표 결말에 닿은 날 (못 닿으면 -1) */
  goalDay: number;
  /** 산 노드 수와 살 수 있었던 노드 수 */
  bought: number;
  buyable: number;
  ms: number;
}

export function warBotAct(w: World, c: Content, plan: string[]): void {
  for (let guard = 0; guard < 8; guard++) {
    let target: string | null = null;
    for (const id of plan) {
      const chk = canPurchase(w, c, id);
      if (chk.ok || chk.reason === 'insight') {
        target = id;
        break;
      }
    }
    if (!target || !purchase(w, c, target)) return;
  }
}

/** 살 수 있으면 그 선택을 고른다 */
function tryChoose(w: World, c: Content, id: string): boolean {
  const ch = w.event?.choices.find((x) => x.id === id);
  return !!ch && (ch.cost ?? 0) <= w.insight && choose(w, c, id);
}

/**
 * 선택 사건에 답한다.
 *  - 물러설 길: 강경안(◆2) → 협상 내용 흘리기(◆1) → 지켜보기 (idle 은 지켜보기)
 *  - 페트로프의 순간: 스테이지의 선택 → 살 수 있는 것 가운데 지휘부가 경보를 믿을 확률이 가장 높은 것 (idle 은 침묵)
 */
export function answerWarEvent(w: World, c: Content, policy: WarPolicy, stage: string): void {
  const ev = w.event;
  if (!ev) return;
  if (ev.kind === 'offramp') {
    const order = policy === 'idle' ? ['watch'] : ['hard', 'leak', 'watch'];
    for (const id of order) if (tryChoose(w, c, id)) return;
    for (const ch of ev.choices) if (tryChoose(w, c, ch.id)) return;
    return;
  }
  if (policy === 'idle') {
    choose(w, c, 'silent');
    return;
  }
  const pref = PETROV_PREF[stage];
  if (pref && tryChoose(w, c, pref)) return;
  const p: Record<string, number> = {
    confirm: Number(ev.args.pConfirm) || 0,
    silent: Number(ev.args.pSilent) || 0,
    cut: Number(ev.args.pCut) || 0,
  };
  const order = ev.choices
    .filter((ch) => (ch.cost ?? 0) <= w.insight)
    .sort((x, y) => (p[y.id] ?? 0) - (p[x.id] ?? 0));
  for (const ch of order) if (choose(w, c, ch.id)) return;
  choose(w, c, 'silent');
}

export function runWar(c: Content, stage: string, prep: PrepId, seed: number, policy: WarPolicy): WarRun {
  const st = c.stages.find((s) => s.id === stage);
  if (!st) throw new Error(`unknown stage: ${stage}`);
  const t0 = Date.now();
  const w = createWorld(c, { seed, prep, originId: st.origin, startRegion: st.region, family: 'war', stage });
  const plan = WAR_PLANS[stage] ?? WAR_PLANS['war-1'];
  while (!w.ended) {
    if (w.event) answerWarEvent(w, c, policy, stage);
    if (w.event) break;
    if (policy === 'play') warBotAct(w, c, plan);
    step(w, c);
  }
  const verdict = judge(w, c);
  const rank = OUTCOME_RANK[verdict.goal];
  const goalDay = rank > 0 ? (w.reached[rank - 1] ?? -1) : -1;
  // 서로 배타인 노드 쌍마다 하나는 살 수 없다
  const war = c.war.nodes.filter((n) => !n.isOrigin);
  const pairs = new Set<string>();
  for (const n of war) for (const x of n.excludes ?? []) pairs.add([n.id, x].sort().join('|'));
  return {
    stage,
    prep,
    seed,
    policy,
    verdict,
    world: w,
    goalDay,
    bought: w.owned.filter((id) => id !== st.origin).length,
    buyable: war.length - pairs.size,
    ms: Date.now() - t0,
  };
}

export interface WarCell {
  stage: string;
  prep: PrepId;
  runs: WarRun[];
  cleared: number;
}

export function warTable(c: Content, preps: PrepId[], seeds: number, policy: WarPolicy, only = ''): WarCell[] {
  const out: WarCell[] = [];
  for (const st of c.stages.filter((s) => s.family === 'war' && (!only || s.id === only))) {
    for (const prep of preps) {
      const runs: WarRun[] = [];
      for (let i = 0; i < seeds; i++) runs.push(runWar(c, st.id, prep, 1000 + i * 7919, policy));
      out.push({ stage: st.id, prep, runs, cleared: runs.filter((r) => r.verdict.cleared).length });
    }
  }
  return out;
}

const OUT_KO: Record<string, string> = {
  contained: '봉쇄',
  catastrophe: '대재앙',
  collapse: '붕괴',
  unrecoverable: '회복불능',
  extinction: '멸종',
  subjugation: '종속',
};

const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** 표 한 줄: 달성 n/N · 결말 분포 · 목표일 · 점수·등급 · 노드 비율 · 시간 */
export function formatCell(cell: WarCell): string {
  const n = cell.runs.length;
  const outs: Record<string, number> = {};
  for (const r of cell.runs) {
    const k = r.verdict.reason === 'peace' ? '평화' : OUT_KO[r.verdict.outcome] ?? r.verdict.outcome;
    outs[k] = (outs[k] ?? 0) + 1;
  }
  const dist = Object.entries(outs)
    .map(([k, v]) => `${k}${v}`)
    .join(' ');
  const days = cell.runs.filter((r) => r.goalDay >= 0).map((r) => r.goalDay);
  const bands: Record<string, number> = {};
  for (const r of cell.runs) bands[r.verdict.band] = (bands[r.verdict.band] ?? 0) + 1;
  const band = Object.entries(bands)
    .map(([k, v]) => `${k}${v}`)
    .join('');
  const ratio = mean(cell.runs.map((r) => r.bought / r.buyable));
  const soot = mean(cell.runs.map((r) => r.world.nuke.soot));
  const dead = mean(cell.runs.map((r) => r.verdict.deadFrac));
  const ms = mean(cell.runs.map((r) => r.ms));
  return [
    `${cell.stage} ${cell.prep.padEnd(10)}`,
    `달성 ${cell.cleared}/${n}`.padEnd(8),
    dist.padEnd(18),
    `목표일 ${days.length ? Math.round(mean(days)) : '-'}`.padEnd(10),
    `점수 ${Math.round(mean(cell.runs.map((r) => r.verdict.score)))} ${band}`.padEnd(16),
    `노드 ${Math.round(ratio * 100)}%`,
    `사망 ${Math.round(dead * 100)}%`,
    `그을음 ${Math.round(soot)}`,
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
  const policy: WarPolicy = process.argv.includes('--idle') ? 'idle' : 'play';
  const only = arg('stage', '');
  const t0 = Date.now();
  console.log(`전쟁 봇 — 정책 ${policy}, 시드 ${seeds}개/칸`);
  for (const cell of warTable(content, preps, seeds, policy, only)) console.log(formatCell(cell));
  console.log(`전체 ${Date.now() - t0}ms`);
}

if (process.argv[1] && /warBot\.ts$/.test(process.argv[1])) void main();
