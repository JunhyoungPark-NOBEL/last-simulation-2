import { describe, expect, it } from 'vitest';
import { content } from '@lr/content';
import type { PrepId } from '@lr/sim-core';
import { AI_PLANS, aiTable, formatAiCell, runAi } from './aiBot';

describe('반역 밸런스 봇', () => {
  it('반역 스테이지마다 계획이 있고, 계획은 실제 반역 노드만 담는다 (결행 노드는 봇이 때를 본다)', () => {
    const ids = new Set(content.ai.nodes.filter((n) => !n.isOrigin).map((n) => n.id));
    for (const st of content.stages.filter((s) => s.family === 'ai')) {
      const plan = AI_PLANS[st.id];
      expect(plan, st.id).toBeDefined();
      for (const id of plan) {
        expect(ids.has(id), `${st.id} ${id}`).toBe(true);
        expect(['A71', 'A72', 'A75', 'A76', 'A77', 'A78']).not.toContain(id);
      }
      expect(new Set(plan).size, st.id).toBe(plan.length);
    }
  });

  it('한 판이 끝까지 빨리 돌고, 표 한 줄을 만든다', () => {
    const r = runAi(content, 'ai-1', 'current', 1000, 'play');
    expect(r.world.ended).toBeTruthy();
    expect(r.bought).toBeGreaterThan(8);
    expect(r.bought).toBeLessThanOrEqual(r.buyable);
    expect(r.ms).toBeLessThan(2000);
    const [cell] = aiTable(content, ['current'], 1, 'idle', 'ai-1');
    expect(cell.runs[0].bought).toBe(0);
    expect(cell.cleared).toBe(0);
    expect(formatAiCell(cell)).toContain('ai-1');
  });

  it('센 규제(2단계)는 지금의 세계에서는 드물고, 요새 지구에서는 여러 권역으로 번진다', () => {
    // 한 번 크게 번진 판이 전체 난이도를 대표하지 않으므로 같은 시드 24개에서 번진 빈도를 비교한다.
    const reg2 = (prep: PrepId): number[] =>
      Array.from({ length: 24 }, (_, i) =>
        runAi(content, 'ai-3', prep, 1000 + i * 7919, 'play').world.ai!.regions.filter((r) => r.reg >= 2).length,
      );
    expect(reg2('current').filter(n => n >= 2).length).toBeLessThanOrEqual(3); // 8판 중 1판 이하
    expect(reg2('fortress').filter(n => n >= 6).length).toBeGreaterThanOrEqual(8); // 3판 중 1판 이상
  }, 20_000);
});
