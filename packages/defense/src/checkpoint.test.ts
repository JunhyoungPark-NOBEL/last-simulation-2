import { describe, expect, it } from 'vitest';
import { build, checkpointDistance, checkpointLines, createDefense, ctxOf, defTick, enemyViews, levelGeo, sell, spawnEnemy, upgrade } from './index';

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
      expect(checkpointLines(geo, rank).map(l => l.key)).toContain(gateId);
      positions.push(e.d);
      for (let i = 0; i < 300 && e.leg === 0; i++) defTick(w);
      expect(e.leg).toBe(1);
      expect(w.events.filter(ev => ev.type === 'held' && ev.uid === e.uid)).toHaveLength(1);
    }
    expect(positions[0]).toBeGreaterThan(positions[1]);
    expect(positions[1]).toBeGreaterThan(positions[2]);
  });

  it('차단선을 이미 지나간 적을 도시에서 다시 붙잡지 않고, 우회형과 오작동은 기종 규칙을 따른다', () => {
    const { w, line, ri } = setup(1);
    const passing = spawnEnemy(w, 'swarm', 0, { d: line + .01 });
    const bypass = spawnEnemy(w, 'agent', 0, { d: line - .01 });
    const front = spawnEnemy(w, 'swarm', 0, { d: line - .01 });
    w.regions[ri].sites[0]!.stun = 1;
    defTick(w);
    expect(passing.d).toBeGreaterThan(line);
    expect(front.hold).toBe(0);
    w.regions[ri].sites[0]!.stun = 0;
    for (let i = 0; i < 300 && passing.leg === 0; i++) defTick(w);
    expect(passing.leg).toBe(1);
    expect(w.events.filter(ev => ev.type === 'held' && ev.uid === bypass.uid)).toHaveLength(0);
    expect(w.events.filter(e => e.type === 'held' && e.uid === passing.uid)).toHaveLength(0);

    const catcher = setup(1, 'netSwitch');
    const agent = spawnEnemy(catcher.w, 'agent', 0, { d: catcher.line - .01 });
    defTick(catcher.w);
    expect(agent.hold).toBeGreaterThan(0);
  });

  it('감속 표시와 실제 이동 속도에는 기종의 85% 상한과 우회 규칙이 같이 적용된다', () => {
    const { w, line, length } = setup(7, 'airFilter');
    spawnEnemy(w, 'swarm', 0, { d: line });
    spawnEnemy(w, 'agent', 0, { d: line });
    spawnEnemy(w, 'swarm', 0, { d: length - 1 });
    const c = ctxOf(w);
    expect(c.slow[0]).toBeCloseTo(.85);
    expect(c.slow[1]).toBe(0);
    expect(c.slow[2]).toBe(0); // The slow field moved with the gate.
    expect(enemyViews(w).map(e => e.checkpointSlow)).toEqual(c.slow);
  });

  it('합류하는 두 길의 차단기가 한 검문소의 정원을 공유하며 증설·판매가 모두에 적용된다', () => {
    const w = createDefense({ level: 'c1-04', seed: 23, noWaves: true });
    const geo = levelGeo(w.cfg.level);
    const region = geo.routes[0].wr[2];
    const lineKeys = checkpointLines(geo, 0).filter(l => l.ri === region).map(l => l.key);
    expect(lineKeys).toHaveLength(2);
    w.budget = 800;
    w.guardians = [];
    w.dome.fill(0);
    expect(build(w, region, 0, 'block').ok).toBe(true);
    const approach = (i: number) => {
      const route = geo.routes[i], leg = route.wr.indexOf(region) - 1;
      return spawnEnemy(w, 'swarm', i, { leg, d: checkpointDistance(route.legs[leg].len, 0) - .01 });
    };
    const group = [approach(0), approach(1), approach(0), approach(1)];
    defTick(w);
    expect(group.map(e => e.hold > 0)).toEqual([true, true, true, false]);
    const seen = new Set(enemyViews(w).filter(e => e.held).map(e => e.gateLine));
    expect(seen).toEqual(new Set(lineKeys));
    expect(upgrade(w, region, 0).ok).toBe(true);
    const next = approach(1);
    defTick(w);
    expect(next.hold).toBeGreaterThan(0);
    expect(sell(w, region, 0).ok).toBe(true);
    expect(enemyViews(w).every(e => !e.held && e.gateLine === -1)).toBe(true);
    const last = approach(0);
    defTick(w);
    expect(last.hold).toBe(0);
  });
});
