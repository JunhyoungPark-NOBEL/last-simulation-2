import { describe, expect, it } from 'vitest';
import {
  LEVELS, build, checkpointDistance, checkpointForSite, checkpointKey, checkpointLines, checkpointSite, createDefense,
  checkpointTraffic, ctxOf, defTick, enemyViews, facilityKey, forecast, levelGeo, MAP_REGIONS, sell, siteOptions, spawnEnemy, upgrade,
} from './index';

it('4-07 첫 웨이브에서 같은 서아시아의 두 길목에 서로 다른 적 수를 예고한다', () => {
  const level = 'c4-07';
  const w = createDefense({ level, seed: 7 });
  const fc = forecast(w)!;
  const westAsia = checkpointLines(levelGeo(level), 0).filter(line => MAP_REGIONS[line.to].id === 'as_w');
  const traffic = Object.fromEntries(westAsia.map(line => [MAP_REGIONS[line.from].id, checkpointTraffic(level, line.key, fc)]));
  expect(traffic).toEqual({ as_c: 8, af_e: 0 });
});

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
  it('차단 중 카드를 골라도 잡혀 있던 적은 원래 길목의 정원에 계속 잡힌다', () => {
    const { w, line } = setup(0, 'gate');
    const enemy = spawnEnemy(w, 'swarm', 0, { d: line - .01 });
    defTick(w);
    const road = enemyViews(w).find(e => e.uid === enemy.uid)!.gateLine;
    expect(road).toBeGreaterThanOrEqual(0);
    w.combat.picked.push('checkpoint');
    expect(ctxOf(w).held.get(enemy.holdBy)).toBe(1);
    expect(enemyViews(w).find(e => e.uid === enemy.uid)!.gateLine).toBe(road);
  });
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

  it('합류하는 길마다 따로 지어야 멈춘다. 빈터가 꽉 차도 두 길의 건설·정원·강화·판매는 독립적이다', () => {
    const w = createDefense({ level: 'c1-04', seed: 23, noWaves: true, bonus: {
      models: { block: 'airFilter' }, range: { block: 3, detect: 1, respond: 1, recover: 1 },
    } });
    const geo = levelGeo(w.cfg.level);
    const region = geo.routes[0].wr[2];
    const roads = geo.routes.slice(0, 2).map(r => {
      const dest = r.wr.indexOf(region);
      return checkpointKey(r.nodes[dest - 1], r.nodes[dest]);
    });
    const [a, b] = roads.map(road => checkpointSite(w, region, road));
    expect(a).not.toBe(b);
    expect(checkpointSite(w, region, -1)).toBe(-1);
    w.budget = 1000;
    w.guardians = [];
    w.dome.fill(0);
    for (let i = 0; i < geo.sites[region].length; i++) expect(build(w, region, i, 'recover').ok).toBe(true);
    const quote = siteOptions(w, region, a)!.build!;
    expect(quote.map(option => option.kind)).toEqual(['block']);
    const budget = w.budget;
    expect(build(w, region, a, 'respond').ok).toBe(false);
    expect(build(w, region, a, 'block').ok).toBe(true);
    expect(build(w, region, a, 'block').ok).toBe(false);
    expect(w.budget).toBe(budget - quote[0].cost);
    expect(w.events.at(-1)).toMatchObject({ type: 'build', site: a, road: roads[0] });
    const approach = (i: number) => {
      const route = geo.routes[i], leg = route.wr.indexOf(region) - 1;
      return spawnEnemy(w, 'swarm', i, { leg, d: checkpointDistance(route.legs[leg].len, 0) - .01 });
    };
    const first = approach(0), pass = approach(1);
    const slow = ctxOf(w).checkpointSlow;
    expect(slow[0]).toBeGreaterThan(0);
    expect(slow[1]).toBe(0);
    defTick(w);
    expect(first.hold).toBeGreaterThan(0);
    expect(pass.hold).toBe(0);
    const secondBudget = w.budget;
    expect(build(w, region, b, 'block').ok).toBe(true);
    expect(w.budget).toBe(secondBudget - quote[0].cost);
    expect(upgrade(w, region, b).ok).toBe(true);
    expect(w.regions[region].sites[a]!.level).toBe(1);
    expect(w.regions[region].sites[b]!.level).toBe(2);
    const cap = ctxOf(w).byKey.get(facilityKey(region, a))!.st.cap!;
    const queue = Array.from({ length: cap }, () => approach(0));
    const second = approach(1);
    defTick(w);
    expect(queue.filter(e => e.hold > 0)).toHaveLength(cap - 1);
    expect(second.hold).toBeGreaterThan(0);
    expect(second.holdBy).not.toBe(first.holdBy);
    expect(pass.hold).toBe(0);
    expect(sell(w, region, a).ok).toBe(true);
    expect(w.events.at(-1)).toMatchObject({ type: 'sell', site: a, road: roads[0] });
    expect(first.hold).toBe(0);
    expect(second.hold).toBeGreaterThan(0);
    const last = approach(0), next = approach(1);
    defTick(w);
    expect(last.hold).toBe(0);
    expect(next.hold).toBeGreaterThan(0);
    expect(enemyViews(w).filter(e => e.held).every(e => e.gateLine === roads[1])).toBe(true);
  });

  it('옛 판의 검문소는 유입로 한 곳에 남고 나머지 길에는 새로 지을 수 있다', () => {
    const w = createDefense({ level: 'c1-04', seed: 31, noWaves: true });
    const geo = levelGeo(w.cfg.level), ri = geo.routes[0].wr[2];
    w.budget = 1000;
    // Before road pads existed, every region contained only the roadside slots.
    w.regions.forEach((r, i) => r.sites.length = geo.sites[i].length);
    expect(build(w, ri, 0, 'block').ok).toBe(true);
    delete w.regions[ri].sites[0]!.road;
    const saved = JSON.parse(JSON.stringify(w)) as typeof w;
    const [a, b] = checkpointLines(geo, 0).filter(line => line.ri === ri);
    expect(checkpointSite(saved, ri, a.key)).toBe(0);
    const other = checkpointSite(saved, ri, b.key);
    expect(build(saved, ri, other, 'block').ok).toBe(true);
    expect(checkpointForSite(saved, ri, other, 2)?.key).toBe(b.key);
    expect(sell(saved, ri, 0).ok).toBe(true);
    expect(saved.regions[ri].sites[other]?.kind).toBe('block');
    expect(checkpointSite(saved, ri, a.key)).toBe(geo.sites[ri].length);
  });

  it('모든 판에서 시설 주소가 겹치지 않고 모든 길목에 독립 부지가 있다', () => {
    for (const level of LEVELS) {
      const w = createDefense({ level: level.id, seed: 23 });
      const geo = levelGeo(level.id);
      const keys = w.regions.flatMap((r, ri) => r.sites.map((_, si) => facilityKey(ri, si)));
      expect(new Set(keys).size).toBe(keys.length);
      for (const line of checkpointLines(geo, 0)) {
        const si = checkpointSite(w, line.ri, line.key);
        expect(si).toBeGreaterThanOrEqual(geo.sites[line.ri].length);
        expect(checkpointForSite(w, line.ri, si, 3)?.key).toBe(line.key);
      }
    }
  });
});
