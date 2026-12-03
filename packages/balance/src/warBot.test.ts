import { describe, expect, it } from 'vitest';
import { content } from '@lr/content';
import { PETROV_PREF, WAR_PLANS, formatCell, runWar, warTable } from './warBot';

describe('전쟁 밸런스 봇', () => {
  it('전쟁 스테이지마다 계획이 있고, 계획은 실제 전쟁 노드만 담는다', () => {
    const ids = new Set(content.war.nodes.filter((n) => !n.isOrigin).map((n) => n.id));
    const stages = content.stages.filter((s) => s.family === 'war');
    for (const st of stages) {
      const plan = WAR_PLANS[st.id];
      expect(plan, st.id).toBeDefined();
      for (const id of plan) expect(ids.has(id), `${st.id} ${id}`).toBe(true);
      expect(new Set(plan).size, st.id).toBe(plan.length);
    }
    // 페트로프의 순간에 먼저 고르는 선택은 실제 스테이지와 실제 선택만 가리킨다
    for (const [stage, choice] of Object.entries(PETROV_PREF)) {
      expect(stages.some((s) => s.id === stage), stage).toBe(true);
      expect(['confirm', 'silent', 'cut'], stage).toContain(choice);
    }
  });

  it('한 판이 끝까지 빨리 돌고, 표 한 줄을 만든다', () => {
    const r = runWar(content, 'war-2', 'current', 1000, 'play');
    expect(r.world.ended).toBeTruthy();
    expect(r.bought).toBeGreaterThan(5);
    expect(r.bought).toBeLessThanOrEqual(r.buyable);
    expect(r.ms).toBeLessThan(2000);
    const [cell] = warTable(content, ['current'], 1, 'idle', 'war-1');
    expect(cell.runs[0].bought).toBe(0);
    expect(formatCell(cell)).toContain('war-1');
  });
});
