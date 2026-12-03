import { content, PREP_ORDER } from '@lr/content';
import { T, canPurchase, createWorld, famContent, judge, purchase, step } from '@lr/sim-core';
import type { PrepId, StageDef, World } from '@lr/sim-core';
import { BOTS, answerEvent, botAct } from './bots';
import { aiBotAct, answerAiEvent } from './aiBot';
import { WAR_PLANS, answerWarEvent, warBotAct } from './warBot';

// Compare identical stage, seed, first pick and decision cadence under the two sets of game rules.
const previousStart = 6;
const seedCount = Number(process.argv[2] ?? 12);
const seedOffset = Number(process.argv[3] ?? 0);
if (!Number.isSafeInteger(seedCount) || seedCount < 1 || !Number.isSafeInteger(seedOffset) || seedOffset < 0) {
  throw new Error('사용법: npx tsx packages/balance/src/clearRates.ts [시드 수] [시작 시드 번호]');
}

function startingWorld(stage: StageDef, prep: PrepId, seed: number, start: number): World {
  const world = createWorld(content, {
    seed, prep, stage: stage.id, family: stage.family, originId: stage.origin, startRegion: stage.region,
  });
  // Stages keep their own starting adjustment under both sets of rules.
  world.insight += start - T.insight.start;
  world.insightEarned = world.insight;
  return world;
}

function play(world: World, stage: StageDef, i: number, first?: string): boolean {
  const bot = BOTS[i % BOTS.length];
  if (first && !purchase(world, content, first)) throw new Error('공통 첫 선택을 살 수 없습니다.');
  while (!world.ended) {
    if (world.event) {
      switch (stage.family) {
        case 'bio': answerEvent(world, content, bot); break;
        case 'ai': answerAiEvent(world, content, stage.id, 'play'); break;
        case 'war': answerWarEvent(world, content, 'play', stage.id); break;
      }
      if (world.event) throw new Error('선택 사건을 마치지 못했습니다.');
    }
    if (world.tick > 0 && world.tick % 9 === 0) {
      if (judge(world, content).cleared) return true;
      switch (stage.family) {
        case 'bio': botAct(world, content, bot); break;
        case 'ai': aiBotAct(world, content, stage.id, 'play'); break;
        case 'war': warBotAct(world, content, WAR_PLANS[stage.id]); break;
      }
      if (world.event) continue;
    }
    step(world, content);
  }
  return judge(world, content).cleared;
}

const groups = new Map<string, { attempts: number; oldWins: number; newWins: number }>();
for (const stage of content.stages) {
  for (const prep of PREP_ORDER) {
    for (let i = seedOffset; i < seedOffset + seedCount; i++) {
      const seed = 1000 + i * 7919;
      const oldWorld = startingWorld(stage, prep, seed, previousStart);
      const newWorld = startingWorld(stage, prep, seed, T.insight.start);
      const options = famContent(content, stage.family).nodes
        .filter(n => !n.isOrigin && canPurchase(oldWorld, content, n.id).ok && canPurchase(newWorld, content, n.id).ok)
        .sort((a, b) => a.id.localeCompare(b.id));
      const first = options[(i + stage.order - 1) % options.length]?.id;
      const oldWin = play(oldWorld, stage, i, first);
      const newWin = play(newWorld, stage, i, first);
      for (const key of ['all', stage.family, prep]) {
        const row = groups.get(key) ?? { attempts: 0, oldWins: 0, newWins: 0 };
        row.attempts++;
        row.oldWins += Number(oldWin);
        row.newWins += Number(newWin);
        groups.set(key, row);
      }
    }
  }
}
console.table(Object.fromEntries(groups));
