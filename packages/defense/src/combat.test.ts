import { describe, expect, it } from 'vitest';
import {
  COMBAT_UPGRADES, TICK, build, callWaveEarly, chooseCombatUpgrade, chooseNorm, combatPaused,
  createDefense, ctxOf, defHud, defStep, defTick, drawCombatOffer, hurt, levelGeo, normMods,
  siteOptions, spawnEnemy, stepCost, useLeader, useSkill,
} from './index';
import type { CombatUpgradeId, DefWorld } from './types';

function pick(w: DefWorld, id: CombatUpgradeId): void {
  w.combat.xp = w.combat.next;
  w.combat.offer = [id];
  expect(chooseCombatUpgrade(w, id).ok).toBe(true);
}

describe('살아남기 전투 레벨', () => {
  it('감시 보너스를 받은 대응팀 사격으로 검문소에 붙잡힌 적을 제압했을 때만 협공을 알린다', () => {
    const w = createDefense({ level: 'c1-01', seed: 12, noWaves: true });
    build(w, 0, 1, 'respond');
    const team = w.regions[0].sites[1]!;
    for (const [held, detected, responder, teamwork] of [
      [true, true, true, true], [true, false, true, false],
      [false, true, true, false], [true, true, false, false],
    ]) {
      const enemy = spawnEnemy(w, 'swarm', 0);
      enemy.hold = held ? 1 : 0;
      enemy.holdBy = held ? 2 : -1;
      enemy.markT = 2; // A guardian's mark alone is not a watch station's bonus.
      enemy.markK = .1;
      hurt(w, enemy, 1e6, 1, detected ? .1 : 0, responder ? team : null);
      const event = w.events.find(e => e.type === 'kill' && e.uid === enemy.uid);
      expect(event?.type === 'kill' && !!event.teamwork).toBe(teamwork);
    }
  });

  it('같은 배치를 1배속·3배속으로 플레이해도 첫 네 장과 제압 시점이 같고, 고르는 동안에는 세계가 멈춘다', () => {
    const results = [1, 3].map(speed => {
      const w = createDefense({ level: 'c1-01', seed: 17 });
      build(w, 0, 1, 'respond');
      build(w, 1, 2, 'block');
      for (let frame = 0; frame < 9000 && !combatPaused(w); frame++) defStep(w, speed / 60);
      const offer = w.combat.offer!;
      expect(new Set(offer).size).toBe(4);
      expect(offer.some(id => COMBAT_UPGRADES[id].facility)).toBe(true);
      expect(offer).not.toContain('relief');
      expect(offer).not.toContain('radar');
      expect(w.stats.kills).toBe(3);
      const pausedTick = w.tick;
      expect(defHud(w).picking).toBe(true);
      expect(defStep(w, 20)).toBe(0);
      expect(callWaveEarly(w)).toMatchObject({ ok: false, reason: 'picking' });
      expect(chooseCombatUpgrade(w, 'heavy').ok).toBe(false);
      expect(w.tick).toBe(pausedTick);
      expect(w.acc).toBe(0);
      const clone: DefWorld = JSON.parse(JSON.stringify(w));
      for (const world of [w, clone]) {
        expect(chooseCombatUpgrade(world, offer[0]).ok).toBe(true);
        expect(chooseCombatUpgrade(world, offer[0]).ok).toBe(false);
        expect(world.combat).toMatchObject({ level: 2, next: 17, xp: 0, offer: null });
        expect(defStep(world, TICK)).toBe(1);
      }
      expect(w).toEqual(clone);
      return [pausedTick, offer];
    });
    expect(results[0]).toEqual(results[1]);
  });

  it('분열, 수호자 기술, 누출을 각각 계산하고 제압 중복을 막는다', () => {
    const w = createDefense({ level: 'c3-01', seed: 7, noWaves: true, guardians: ['orbit'] });
    const parent = spawnEnemy(w, 'drones', 0);
    hurt(w, parent, 1e6);
    hurt(w, parent, 1e6);
    expect(w.combat.xp).toBe(1);
    const children = w.enemies.filter(e => e.kind === 'drone');
    expect(children).toHaveLength(2);
    children.forEach(e => hurt(w, e, 1e6));
    const target = spawnEnemy(w, 'swarm', 0);
    target.hp = 1;
    expect(useSkill(w, 'orbit').ok).toBe(true);
    expect(w.combat.xp).toBe(4);
    expect(w.events.filter(e => e.type === 'kill')).toHaveLength(4);
    const r = levelGeo(w.cfg.level).routes[0];
    w.dome.fill(0);
    spawnEnemy(w, 'swarm', 0, { leg: r.legs.length - 1, d: r.legs[r.legs.length - 1].len });
    defTick(w);
    expect(w.stats.leaks).toBe(1);
    expect(w.combat.xp).toBe(4);
    chooseCombatUpgrade(w, w.combat.offer![0]);
    expect(w.combat.xp).toBe(1);
  });

  it('긴급 입법과 레벨 선택은 겹치지 않고, 마지막 위협으로 문턱에 닿아도 결과가 먼저다', () => {
    const w = createDefense({ level: 'c1-01', seed: 1, bonus: { leader: 'fastTrack' } });
    w.combat.xp = 3;
    expect(useLeader(w).ok).toBe(true);
    defTick(w);
    expect(w.combat.offer).toBeNull();
    chooseNorm(w, w.norms.offer![0]);
    defTick(w);
    expect(combatPaused(w)).toBe(false);
    for (let t = 0; t < 61; t++) defTick(w);
    expect(w.norms.offer).toBeNull();
    expect(w.combat.offer).toHaveLength(4);
    expect(useLeader(w)).toMatchObject({ reason: 'picking' });

    const final = createDefense({ level: 'c1-01', seed: 1 });
    final.waves.started = final.waves.done.length;
    final.waves.done.fill(true);
    final.combat.xp = 2;
    hurt(final, spawnEnemy(final, 'swarm', 0), 1e6);
    defTick(final);
    expect(final.ended?.win).toBe(true);
    expect(final.combat.offer).toBeNull();
    expect(final.events.some(e => e.type === 'combatOffer')).toBe(false);
    expect(createDefense(final.cfg).combat).toMatchObject({ level: 1, xp: 0, picked: [] });
  });

  it('시설과 위협에 맞는 네 장을 제시한다. 위협이 지나가면 관련 카드도 빠진다', () => {
    const w = createDefense({ level: 'c4-10', seed: 2, noWaves: true });
    const initialRng = w.rng;
    const parent = spawnEnemy(w, 'drones', 0);
    for (let i = 0; i < 12; i++) {
      const offer = drawCombatOffer(w);
      expect(new Set(offer).size).toBe(4);
      expect(offer).toContain('interceptor');
      expect(offer.every(id => !COMBAT_UPGRADES[id].facility)).toBe(true);
    }
    hurt(w, parent, 1e6);
    w.enemies.filter(e => !e.dead).forEach(e => hurt(w, e, 1e6));
    expect(drawCombatOffer(w)).not.toContain('interceptor');
    const rngAfterEnemies = w.rng;
    drawCombatOffer(w);
    expect(w.rng).toBe(rngAfterEnemies);
    expect(w.rng).not.toBe(initialRng);
  });

  it('카드를 고르면 실제 위력·시설 가격·기술 대기·신뢰와 예산이 카드에 적힌 만큼 달라진다', () => {
    const w = createDefense({ level: 'c1-01', seed: 1, noWaves: true });
    build(w, 0, 1, 'respond');
    const power = ctxOf(w).fac[0].power;
    const oldLine = siteOptions(w, 0, 1)!.facility!.line;
    pick(w, 'firepower');
    expect(ctxOf(w).fac[0].power).toBeCloseTo(power * 1.1);
    expect(siteOptions(w, 0, 1)!.facility!.line).not.toBe(oldLine);
    const cost = stepCost(w, 'block', 1);
    pick(w, 'procurement');
    expect(stepCost(w, 'block', 1)).toBeLessThan(cost);
    expect(normMods(w).cost).toBeCloseTo(0.93);
    w.guardians[0].cd = 40;
    pick(w, 'coordination');
    expect(w.guardians[0].cd).toBe(34);
    expect(normMods(w).skillCd).toBeCloseTo(0.85);
    const trust = w.trustMax;
    pick(w, 'repair');
    expect(w.trust).toBe(trust + 6);
    expect(w.trustMax).toBe(w.trust);
    const budget = w.budget;
    pick(w, 'supplies');
    expect(w.budget).toBe(budget + 35);
    expect(w.combat.next).toBe(0);
    hurt(w, spawnEnemy(w, 'swarm', 0), 1e6);
    expect(w.combat.xp).toBe(0);
  });
});
