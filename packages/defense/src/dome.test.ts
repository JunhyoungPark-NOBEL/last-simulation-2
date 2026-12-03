import { describe, expect, it } from 'vitest';
import { ENEMIES, LEVEL_ORDER, MAX_BONUS, MAX_FOUND, TUNE, createDefense, defTick, domeMaxOf, levelGeo, runBot, spawnEnemy } from './index';
import type { DefEvent, DefWorld } from './index';

/*
 * 도시 방어막 (기획서/12_디자인_아트.md 5.3절).
 * 위협이 목표의 막에 닿으면 막기를 쓰고 피해를 주며 밀어낸다. 막기가 없으면 그대로 지나가 신뢰를 깎는다.
 */

const LEVEL = 'c1-01';

/** 길 r 의 마지막 구간에서 막의 경계 바로 앞에 위협을 세운다 */
function atEdge(w: DefWorld, kind: Parameters<typeof spawnEnemy>[1], r = 0, before = 0.05) {
  const route = levelGeo(w.cfg.level).routes[r];
  const last = route.legs.length - 1;
  return spawnEnemy(w, kind, r, { leg: last, d: route.legs[last].len - TUNE.domeR - before });
}

function ticksUntil(w: DefWorld, done: () => boolean, max = 200): void {
  for (let i = 0; i < max && !done(); i++) defTick(w);
}

const typed = <T extends DefEvent['type']>(w: DefWorld, type: T) => w.events.filter((e): e is Extract<DefEvent, { type: T }> => e.type === type);

describe('도시 방어막', () => {
  it('지킬 권역에만 막이 있고, 차단 위력이 막기 수를 늘린다', () => {
    const w = createDefense({ level: LEVEL, seed: 1, noWaves: true });
    const geo = levelGeo(LEVEL);
    w.dome.forEach((n, i) => expect(n, String(i)).toBe(geo.isTarget[i] ? domeMaxOf(w) : 0));
    expect(domeMaxOf(w)).toBe(TUNE.domeMax);
    const strong = createDefense({ level: LEVEL, seed: 1, noWaves: true, bonus: MAX_BONUS });
    expect(domeMaxOf(strong)).toBeGreaterThan(domeMaxOf(w));
  });

  it('막에 닿은 위협은 밀려나 멈추고 피해를 입으며, 신뢰는 깎이지 않는다', () => {
    const w = createDefense({ level: LEVEL, seed: 1, noWaves: true });
    const target = levelGeo(LEVEL).routes[0].target;
    const e = atEdge(w, 'swarm');
    const trust0 = w.trust;
    ticksUntil(w, () => typed(w, 'dome').length > 0, 5);
    const hit = typed(w, 'dome')[0];
    expect(hit).toMatchObject({ uid: e.uid, region: w.regions[target].id, left: TUNE.domeMax - 1, killed: false });
    expect(hit.dmg).toBeCloseTo(TUNE.domeHit.normal, 2);
    expect(e.hp).toBeCloseTo(e.maxHp * (1 - TUNE.domeHit.normal), 3);
    expect(e.stun).toBeGreaterThan(0);
    const leg = levelGeo(LEVEL).routes[0].legs[e.leg];
    expect(e.d).toBeCloseTo(leg.len - TUNE.domeR - TUNE.domePush, 3);
    expect(w.trust).toBe(trust0);
    expect(w.dome[target]).toBeCloseTo(TUNE.domeMax - 1, 1);
  });

  it('막기를 다 쓰면 다음 위협은 지나가 신뢰를 깎는다', () => {
    const w = createDefense({ level: LEVEL, seed: 1, noWaves: true });
    const target = levelGeo(LEVEL).routes[0].target;
    w.dome[target] = 0;
    atEdge(w, 'swarm');
    const trust0 = w.trust;
    ticksUntil(w, () => w.stats.leaks > 0, 300);
    expect(typed(w, 'dome')).toHaveLength(0);
    expect(w.stats.leaks).toBe(1);
    expect(w.trust).toBeLessThan(trust0);
  });

  it('보스는 막기를 둘 쓰고, 막에 닿아 쓰러진 위협은 처치로 친다', () => {
    const w = createDefense({ level: 'c1-10', seed: 1, noWaves: true, bonus: MAX_BONUS });
    const target = levelGeo('c1-10').routes[0].target;
    const cap = domeMaxOf(w);
    expect(cap).toBeGreaterThanOrEqual(2);
    atEdge(w, 'bossBio');
    ticksUntil(w, () => typed(w, 'dome').length > 0, 5);
    expect(w.dome[target]).toBeCloseTo(cap - 2, 1);

    const v = createDefense({ level: LEVEL, seed: 1, noWaves: true });
    const weak = atEdge(v, 'swarm');
    weak.hp = 1;
    const budget0 = v.budget;
    ticksUntil(v, () => typed(v, 'dome').length > 0, 5);
    expect(typed(v, 'dome')[0].killed).toBe(true);
    expect(typed(v, 'kill').map((k) => k.uid)).toContain(weak.uid);
    expect(v.stats.kills).toBe(1);
    expect(v.budget).toBeGreaterThan(budget0 + ENEMIES.swarm.bounty - 1);
  });

  it('막 안에서 생긴 위협(분열 조각 등)은 막에 걸리지 않는다', () => {
    const w = createDefense({ level: LEVEL, seed: 1, noWaves: true });
    atEdge(w, 'swarm', 0, -0.5);
    ticksUntil(w, () => w.stats.leaks > 0, 100);
    expect(typed(w, 'dome')).toHaveLength(0);
    expect(w.stats.leaks).toBe(1);
  });

  it('막기는 시간이 지나면 하나씩 차고, 웨이브를 넘기면 가득 찬다', () => {
    const w = createDefense({ level: LEVEL, seed: 1, noWaves: true, bonus: MAX_BONUS });
    const target = levelGeo(LEVEL).routes[0].target;
    const cap = domeMaxOf(w);
    w.dome[target] = 0;
    for (let i = 0; i < Math.round(TUNE.domeRegen / 0.1) + 1; i++) defTick(w);
    expect(w.dome[target]).toBeGreaterThanOrEqual(1);
    expect(w.dome[target]).toBeLessThan(cap);

    // 웨이브 하나를 비우면 가득
    w.dome[target] = 0;
    w.waves.started = 1;
    w.waves.live[0] = 0;
    defTick(w);
    expect(w.waves.done[0]).toBe(true);
    expect(w.dome[target]).toBe(cap);
    expect(typed(w, 'domeUp').some((e) => e.region === w.regions[target].id && e.n === cap)).toBe(true);
  });

  it('막만으로는 이기지 못한다: 강화를 다 키워도 가만히 있으면 모든 레벨에서 진다', () => {
    for (const level of LEVEL_ORDER) {
      const run = runBot({ level, seed: 1, bonus: MAX_BONUS, found: MAX_FOUND }, { idle: true });
      expect(run.verdict.win, level).toBe(false);
    }
  });
});
