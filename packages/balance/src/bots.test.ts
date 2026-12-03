import { describe, expect, it } from 'vitest';
import { content } from '@lr/content';
import { createWorld, step } from '@lr/sim-core';
import type { World } from '@lr/sim-core';
import { BOTS, answerEvent, runBot } from './bots';

const reportChoice = (w: World) => w.log.find((e) => e.code === 'choice' && e.args.kind === 'report');

/** 첫 보고가 걸린 세계 (아무것도 사지 않고 기다린다) */
function atReport(): World {
  const w = createWorld(content, { seed: 1000, prep: 'current', originId: 'O1', startRegion: 'af_e' });
  while (!w.event && !w.ended) step(w, content);
  expect(w.event?.kind).toBe('report');
  return w;
}

describe('역병 봇과 첫 보고', () => {
  it('봇 넷이 발원 셋 모두에서 첫 보고에 답하고 판을 끝까지 돈다', () => {
    for (const bot of BOTS) {
      for (const originId of ['O1', 'O2', 'O3']) {
        const { world } = runBot(content, bot, { seed: 1000, prep: 'current', originId });
        const tag = `${bot.id} ${originId}`;
        expect(world.ended, tag).toBeTruthy();
        expect(world.event, tag).toBeNull();
        // 보고가 열렸고 답을 들었다: 그대로 두었으면 그날 주의, 덮었으면 그날 「묻힌 첫 보고」
        const at = world.hum.reportAt;
        expect(at, tag).toBeGreaterThan(0);
        expect(world.alertAt[1] === at || world.found.report_buried === at, tag).toBe(true);
      }
    }
  });

  it('덮는 봇은 통찰이 되면 덮고, 모자라면 그대로 둔다. 봇이 없으면 그대로 둔다', () => {
    const bury = BOTS.find((b) => b.report === 'bury');
    if (!bury) throw new Error('덮는 봇이 없다');

    const rich = atReport();
    rich.insight = 10;
    answerEvent(rich, content, bury);
    expect(rich.event).toBeNull();
    expect(reportChoice(rich)?.args.choice).toBe('bury');

    const poor = atReport();
    poor.insight = 0;
    answerEvent(poor, content, bury);
    expect(poor.event).toBeNull();
    expect(reportChoice(poor)?.args.choice).toBe('leave');

    const idle = atReport();
    idle.insight = 10;
    answerEvent(idle, content, null);
    expect(idle.event).toBeNull();
    expect(reportChoice(idle)?.args.choice).toBe('leave');
  });
});
