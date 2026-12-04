/** 무료 플레이 보급 재원 상한. npx tsx packages/meta/scripts/pull-budget.ts */
import assert from 'node:assert/strict';
import { PREP_ORDER, content } from '@lr/content';
import { CHAPTERS, LEVEL } from '@lr/defense';
import {
  BOX, GEAR_IDS, LEADER_IDS, SCIENTIST_IDS, claimCollection, collectionStatus,
  createMeta, grantCodex, grantDefenseResult, grantDestroyResult, loadMeta, premiumOf, pull,
} from '../src';
import type { BoxId, Cmd, MetaState } from '../src';
import { grantChar, grantGear } from '../src/grant';

function balance(s: MetaState) {
  return { 기금: premiumOf(s).total, 일반권: s.wallet.ticket, 특별권: s.wallet.special };
}

function accepted<T>(cmd: Cmd<T>) {
  if (!cmd.ok) throw new Error(cmd.reason);
  return cmd.state;
}

let state = createMeta(1);
const rows: Record<string, ReturnType<typeof balance>> = { '시작 지갑': balance(state) };

function settle(source: string, cmd: Cmd) {
  const before = balance(state);
  state = loadMeta(JSON.parse(JSON.stringify(accepted(cmd))));
  const after = balance(state);
  const row = rows[source] ??= { 기금: 0, 일반권: 0, 특별권: 0 };
  row.기금 += after.기금 - before.기금;
  row.일반권 += after.일반권 - before.일반권;
  row.특별권 += after.특별권 - before.특별권;
}

// 첫 클리어 재원과 별·등급 완주 재원을 구별한다. 세 번째 순회는 새 판 번호로 다시 깬 경우다.
const passes = [
  { stars: 1, band: 'A', higher: false, replay: false },
  { stars: 3, band: 'SP', higher: true, replay: false },
  { stars: 3, band: 'SP', higher: true, replay: true },
] as const;
for (const { stars, band, higher, replay } of passes) {
  for (const hard of [false, true]) {
    const mode = hard ? '어려움' : '보통';
    const source = `살아남기 ${mode} ${higher ? '추가 별' : '첫 클리어'}`;
    for (const chapter of CHAPTERS) {
      for (const levelId of chapter.levels) {
        const { index } = LEVEL[levelId];
        settle(replay ? '재도전' : source, grantDefenseResult(state, {
          levelId, chapter: chapter.n, index, chapterLevels: chapter.levels.length, hard,
          win: true, stars, runId: `${levelId}/${hard}/${stars}/${replay}`,
        }));
      }
    }
  }
  for (const stage of content.stages) {
    for (const prep of PREP_ORDER) {
      const source = higher ? '멸망 설계 S·S′' : '멸망 설계 첫 클리어';
      settle(replay ? '재도전' : source, grantDestroyResult(state, {
        stageId: stage.id, prep, cleared: true, band, runId: `${stage.id}/${prep}/${band}/${replay}`,
      }));
    }
  }
  settle(replay ? '재도전' : '취약점 도감', grantCodex(state, content.stages.length));
}
assert.deepEqual(rows['재도전'], { 기금: 0, 일반권: 0, 특별권: 0 });

// 카드·장비 수집 보상의 상한은 별도 집계한다. 무료 뽑기에서 모든 종류가 반드시 나오는 것은 아니다.
for (const id of GEAR_IDS) if (!(id in state.seen)) grantGear(state, id, 0);
for (const id of [...SCIENTIST_IDS, ...LEADER_IDS]) grantChar(state, id);
settle('장비·인물 수집 완성', claimCollection(state));
assert.equal(collectionStatus(state).claimable, 0);
console.table({ ...rows, 합계: balance(state) });

function spend(initial: MetaState, premiumBoxes: BoxId[], buyOneSpecialFirst = false) {
  let wallet = initial;
  const opened = { gear: 0, people: 0, special: 0 };
  function open(box: BoxId, count: 1 | 10, source: 'ticket' | 'premium') {
    wallet = accepted(pull(wallet, box, count, source));
    opened[box] += count;
  }
  // 보유권은 종류당 1회 한 장, 10회 열 장이다.
  for (const box of ['gear', 'special'] as const) {
    const prices = BOX[box];
    assert.equal(prices.cost1.amount, 1);
    assert.equal(prices.cost10.amount, 10);
    const voucher = prices.cost1.currency;
    while (wallet.wallet[voucher] >= 10) open(box, 10, 'ticket');
    while (wallet.wallet[voucher] >= 1) open(box, 1, 'ticket');
  }
  if (buyOneSpecialFirst) open('special', 1, 'premium');
  // 같은 상자에서는 10회 할인을 우선 쓴 뒤 남은 기금으로 가능한 만큼 낱개를 연다.
  for (const box of premiumBoxes) {
    assert(BOX[box].alt10.amount <= 10 * BOX[box].alt1.amount);
    for (const count of [10, 1] as const) {
      const cost = count === 10 ? BOX[box].alt10.amount : BOX[box].alt1.amount;
      while (premiumOf(wallet).total >= cost) open(box, count, 'premium');
    }
  }
  return { 일반: opened.gear + opened.people, 특별: opened.special, 합계: wallet.stats.pulls, 남은기금: premiumOf(wallet).total };
}
assert.equal(state.stats.pulls, 0);
assert.deepEqual([BOX.gear.alt1, BOX.gear.alt10], [BOX.people.alt1, BOX.people.alt10]);
console.table({
  '기금을 모두 일반 보급에': spend(state, ['gear']),
  '기금으로 특별 1회, 나머지는 일반': spend(state, ['gear'], true),
  '기금을 모두 특별 보급에': spend(state, ['special']),
  '특별 우선, 잔액은 일반 보급에': spend(state, ['special', 'gear']),
});
