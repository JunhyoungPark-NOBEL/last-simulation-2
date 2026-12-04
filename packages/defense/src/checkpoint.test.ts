import { describe, expect, it } from 'vitest';
import { build, checkpointDistance, checkpointLines, createDefense, ctxOf, defTick, enemyViews, levelGeo, spawnEnemy } from './index';

function setup(rank: number, model = 'suit') {
  const w = createDefense({ level: 'c1-01', seed: 17, noWaves: true, bonus: { models: { block: model } } });
  const geo = levelGeo(w.cfg.level);
  const route = geo.routes[0];
  const ri = route.wr[1], length = route.legs[0].len;
  expect(build(w, ri, 0, 'block').ok).toBe(true);
  w.guardians = [];
  w.dome.fill(0);
  w.combat.picked = Array(rank).fill('checkpoint');
  return { w, geo, ri, length, line: checkpointDistance(length, rank) };
}

describe('전진 검문선', () => {
  it('카드를 고를수록 같은 길의 더 앞에서 멈추고, 풀려난 뒤 같은 검문을 또 받지 않는다', () => {
    const positions: number[] = [];
    for (const rank of [0, 1, 2]) {
      const { w, geo, line } = setup(rank);
      const e = spawnEnemy(w, 'swarm', 0, { d: line - .01 });
      defTick(w);
      expect(e.d).toBeCloseTo(line, 6);
      expect(e.hold).toBeGreaterThan(0);
      expect(w.events.at(-1)).toMatchObject({ type: 'held', uid: e.uid, forward: rank > 0 });
      const gateId = enemyViews(w).find(v => v.uid === e.uid)!.gateLine;
      if (rank) expect(checkpointLines(geo, rank).map(l => l.key)).toContain(gateId);
      else expect(gateId).toBe(-1);
      positions.push(e.d);
      for (let i = 0; i < 300 && e.leg === 0; i++) defTick(w);
      expect(e.leg).toBe(1);
      expect(w.events.filter(ev => ev.type === 'held' && ev.uid === e.uid)).toHaveLength(1);
    }
    expect(positions[0]).toBeGreaterThan(positions[1]);
    expect(positions[1]).toBeGreaterThan(positions[2]);
  });

  it('전진선을 지나간 위협은 도시에서 검문하고, 우회형과 오작동은 기종 규칙을 따른다', () => {
    const { w, line, ri, length } = setup(1);
    const passing = spawnEnemy(w, 'swarm', 0, { d: line + .01 });
    const bypass = spawnEnemy(w, 'agent', 0, { d: line - .01 });
    const front = spawnEnemy(w, 'swarm', 0, { d: line - .01 });
    w.regions[ri].sites[0]!.stun = 1;
    defTick(w);
    expect(passing.d).toBeGreaterThan(line);
    expect(front.hold).toBe(0);
    w.regions[ri].sites[0]!.stun = 0;
    for (let i = 0; i < 300 && passing.hold === 0; i++) defTick(w);
    expect(passing.d).toBeCloseTo(length);
    expect(w.events.filter(ev => ev.type === 'held' && ev.uid === bypass.uid)).toHaveLength(0);
    expect(w.events).toContainEqual(expect.objectContaining({ type: 'held', uid: passing.uid, forward: false }));

    const catcher = setup(1, 'netSwitch');
    const agent = spawnEnemy(catcher.w, 'agent', 0, { d: catcher.line - .01 });
    defTick(catcher.w);
    expect(agent.hold).toBeGreaterThan(0);
  });

  it('감속 표시와 실제 이동 속도에는 기종의 85% 상한과 우회 규칙이 같이 적용된다', () => {
    const { w, length } = setup(7, 'airFilter');
    spawnEnemy(w, 'swarm', 0, { d: length - 1 });
    spawnEnemy(w, 'agent', 0, { d: length - 1 });
    const c = ctxOf(w);
    expect(c.slow[0]).toBeCloseTo(.85);
    expect(c.slow[1]).toBe(0);
    expect(enemyViews(w).map(e => e.checkpointSlow)).toEqual(c.slow);
  });
});
