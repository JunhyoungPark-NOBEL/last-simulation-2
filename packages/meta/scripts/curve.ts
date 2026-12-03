/**
 * 성장 곡선 표를 찍는다:  npx tsx packages/meta/scripts/curve.ts [--sim] [--payer] [시드…]
 * 시드를 여럿 주면 평균도 함께 찍는다. 두 모드 모두 1배속으로 보아 방어선 한 판 5분 · 멸망 설계 한 판 30분이다 (src/curve.ts 의 기본값).
 * --sim: 판의 승패를 모형 대신 방어선 봇(@lr/defense runBot)으로 정한다. 시드마다 10~20초 걸린다. 이쪽이 기준이다.
 */
import { MAX_FOUND, runBot } from '@lr/defense';
import { simulate, type CurveRow, type Fight } from '../src/curve';
import { grantPurchase, markUnlocks } from '../src/shop';
import type { MetaState } from '../src/types';

const args = process.argv.slice(2);
const sim = args.includes('--sim');
const payer = args.includes('--payer');
const seeds = args.map(Number).filter((x) => Number.isFinite(x));
const list = seeds.length ? seeds : [7];
const HOURS = [1, 3, 5, 10, 15, 25, 40, 60];

function buyPacks(state: MetaState, elapsedMinutes: number): MetaState {
  let next = markUnlocks(state);
  for (const id of next.shop.unlocked) {
    if (next.shop.owned[id]) continue;
    const r = grantPurchase(next, { productId: id, token: 'payer-test-' + id, time: elapsedMinutes * 60_000, mode: 'test' });
    if (!r.ok) throw new Error(r.reason);
    next = r.state;
  }
  return next;
}

/** 드러낸 취약점 가짓수 → 방어선 카드에 넘길 id (가짓수 60 이면 예시 목록 전부) */
const foundIds = (n: number): string[] => MAX_FOUND.slice(0, Math.round(MAX_FOUND.length * Math.min(1, n / 60)));

const fight: Fight = (q) => {
  const v = runBot({ level: q.levelId, seed: q.seed, hard: q.hard, bonus: q.bonus, found: foundIds(q.found) }).verdict;
  return { win: v.win, stars: v.stars, progress: v.waves ? v.cleared / v.waves : 0 };
};

const f = (x: number): string => x.toFixed(2);
const head =
  '| 시간 | 판(승) | 설계 | 보통/어려움 | 별 | 보급 | 시설 효과 | 사거리 | 예산 수입 | 건설비 | 신뢰 손실 | 신뢰 회복 | 수호자 위력 | 기술 대기 | 복귀 시간 | 지도자 능력 | 전력 |';
const line = '|' + '---|'.repeat(17);
const fmt = (r: CurveRow): string =>
  `| ${r.hours}h | ${r.attempts}(${r.wins}) | ${r.destroyRuns} | ${r.cleared}/${r.hardCleared} | ${r.stars} | ${r.pulls} | ×${f(r.power)} | ×${f(r.range)} | ×${f(r.income)} | ×${f(r.cost)} | ×${f(r.leak)} | ×${f(r.trust)} | ×${f(r.gPower)} | ×${f(r.gCooldown)} | ×${f(r.gRecover)} | ×${f(r.leaderPower)} | ${r.score.toLocaleString('en-US')} |`;
const chapters = (r: CurveRow): string =>
  `보통 ${r.byChapter.map((n, k) => `${k + 1}장 ${n}`).join(' · ')} | 어려움 ${r.hardByChapter.map((n, k) => `${k + 1}장 ${n}`).join(' · ')}`;

console.log(sim ? '판의 승패: 방어선 봇' : '판의 승패: 모형');
console.log(payer ? '계정: 열리면 패키지 세 종류를 각각 한 번 받음' : '계정: 무료 플레이');
const all: CurveRow[][] = [];
const finishes: number[] = [];
for (const seed of list) {
  const t0 = Date.now();
  let finish = Infinity;
  const rows = simulate({
    hours: HOURS, seed, ...(sim ? { fight } : {}),
    afterRun(state, minutes) {
      if (!Number.isFinite(finish) && state.claimed['def:n:c4-10:s1']) finish = minutes / 60;
      return payer ? buyPacks(state, minutes) : state;
    },
  });
  finishes.push(finish);
  all.push(rows);
  console.log(`\n시드 ${seed} (${Date.now() - t0} ms)`);
  console.log(head);
  console.log(line);
  for (const r of rows) console.log(fmt(r));
  console.log('\n장마다 깬 레벨');
  for (const r of rows) console.log(`${r.hours}h: ${chapters(r)}`);
  console.log('\n장착 (탐지 / 차단 / 대응 / 회복 / 통신 / 지휘) · 출전 · 지도자 · 남은 재화');
  for (const r of rows)
    console.log(
      `${r.hours}h: ${r.gear} | ${r.guardians} | ${r.leader} | 연구비 ${r.wallet.funds} 설계도 ${r.wallet.plans} 노트 ${r.wallet.notes} 훈장 ${r.wallet.medals}`,
    );
  console.log('\n플레이로 받은 재화 누계 · 보급 (장비 / 인재 / 특별)');
  for (const r of rows)
    console.log(
      `${r.hours}h: 연구비 ${r.earned.funds} 설계도 ${r.earned.plans} 노트 ${r.earned.notes} 훈장 ${r.earned.medals} 보급권 ${r.earned.ticket} 특별 ${r.earned.special} | ${r.boxPulls.gear} / ${r.boxPulls.people} / ${r.boxPulls.special}`,
    );
}

finishes.sort((a, b) => a - b);
const median = (finishes[(finishes.length - 1) >> 1] + finishes[finishes.length >> 1]) / 2;
console.log(`4장 끝 가운데값: ${Number.isFinite(median) ? f(median) + '시간' : '60시간 기록만으로 계산할 수 없음'}`);

if (all.length > 1) {
  console.log(`\n평균 (${all.length} 시드)`);
  console.log(head);
  console.log(line);
  const avgRows: CurveRow[] = HOURS.map((h, k) => {
    const rs = all.map((rows) => rows[k]);
    const avg = (pick: (r: CurveRow) => number): number => rs.reduce((a, r) => a + pick(r), 0) / rs.length;
    return {
      ...rs[0],
      hours: h,
      attempts: Math.round(avg((x) => x.attempts)),
      wins: Math.round(avg((x) => x.wins)),
      destroyRuns: Math.round(avg((x) => x.destroyRuns)),
      cleared: Math.round(avg((x) => x.cleared)),
      hardCleared: Math.round(avg((x) => x.hardCleared)),
      stars: Math.round(avg((x) => x.stars)),
      pulls: Math.round(avg((x) => x.pulls)),
      power: avg((x) => x.power),
      range: avg((x) => x.range),
      income: avg((x) => x.income),
      cost: avg((x) => x.cost),
      leak: avg((x) => x.leak),
      trust: avg((x) => x.trust),
      gPower: avg((x) => x.gPower),
      gCooldown: avg((x) => x.gCooldown),
      gRecover: avg((x) => x.gRecover),
      leaderPower: avg((x) => x.leaderPower),
      score: Math.round(avg((x) => x.score)),
      byChapter: [0, 1, 2, 3].map((c) => Math.round(avg((x) => x.byChapter[c]) * 10) / 10),
      hardByChapter: [0, 1, 2, 3].map((c) => Math.round(avg((x) => x.hardByChapter[c]) * 10) / 10),
    };
  });
  for (const r of avgRows) console.log(fmt(r));
  console.log('\n장마다 깬 레벨 (평균)');
  for (const r of avgRows) console.log(`${r.hours}h: ${chapters(r)}`);
}
