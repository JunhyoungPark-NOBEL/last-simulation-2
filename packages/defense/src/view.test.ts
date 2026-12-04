import { describe, expect, it } from 'vitest';
import {
  ENEMY_NAME,
  FACILITIES,
  GUARDIAN_FX,
  LEVEL,
  LEVEL_ORDER,
  REASON_TEXT,
  TICK,
  TUNE,
  angleDeg,
  build,
  callBlock,
  callWaveEarly,
  chooseNorm,
  chooseCombatUpgrade,
  createDefense,
  defTick,
  drainEvents,
  enemyViews,
  forecast,
  guardianViews,
  hurt,
  judgeDefense,
  leaderBlockText,
  leaderView,
  levelGeo,
  levelMapView,
  lostWave,
  moveGuardian,
  playCard,
  resultLine,
  siteOptions,
  siteViews,
  spawnEnemy,
  startWave,
  upgrade,
  useLeader,
  useSkill,
  vecOf,
} from './index';
import type { DefWorld, EnemyId, FacilityId } from './index';

/**
 * 화면이 읽는 조회(query.ts)에 더한 값: 보스 국면 · 길별 예보 · 수호자의 목적지와 주변 효과 반경 ·
 * 짓기 · 강화 미리 보기의 사거리 · 진 판의 웨이브 · 지도자 버튼이 흐린 까닭.
 */

/** 길 0 의 끝(목표 바로 앞)에 위협을 놓는다: 다음 틱에 닿는다 */
function atGoal(w: DefWorld, kind: EnemyId, wave: number, route = 0) {
  const r = levelGeo(w.cfg.level).routes[route];
  const last = r.legs.length - 1;
  return spawnEnemy(w, kind, route, { wave, leg: last, d: r.legs[last].len - 0.01, camo: false });
}

/** 길 0 의 처음에 위협을 놓는다 (한동안 닿지 않는다) */
function atStart(w: DefWorld, kind: EnemyId, wave: number) {
  return spawnEnemy(w, kind, 0, { wave, leg: 0, d: 0, camo: false });
}

describe('위협 조회: 보스 국면', () => {
  it('국면과 봉쇄 여부를 판에서 그대로 옮긴다 (보스가 아니면 0 · false)', () => {
    const w = createDefense({ level: 'c1-10', seed: 1, noWaves: true, found: ['toll_1b'], loadout: ['sealBoss'] });
    const boss = spawnEnemy(w, 'bossBio', 0, { leg: 0, d: 0.5 });
    const small = spawnEnemy(w, 'swarm', 0, { leg: 0, d: 0.2, camo: false });
    const view = (uid: number) => enemyViews(w, 0, true).find((e) => e.uid === uid)!;
    expect(view(boss.uid)).toMatchObject({ boss: true, phase: 0, phaseSealed: false });
    expect(view(small.uid)).toMatchObject({ boss: false, phase: 0, phaseSealed: false });

    hurt(w, boss, boss.maxHp * (1 - TUNE.phases[0]) + 1);
    expect(boss.phase).toBe(1);
    expect(view(boss.uid).phase).toBe(1);

    // 보스 봉쇄: 다음 국면의 능력을 막아 둔다
    expect(playCard(w, 'sealBoss', boss.uid).ok).toBe(true);
    expect(view(boss.uid).phaseSealed).toBe(true);
    hurt(w, boss, boss.hp - boss.maxHp * TUNE.phases[1] + 1);
    expect(view(boss.uid)).toMatchObject({ phase: 2, phaseSealed: false });
  });
});

describe('예보: 길 · 발원별로 나눈다', () => {
  it('길별 수를 더하면 웨이브 전체와 같고, startWave 가 그 길에 내보내는 수와 같다 (모든 레벨 · 보통 · 어려움)', () => {
    let multiSource = false;
    let sharedSource = false;
    for (const id of LEVEL_ORDER) {
      const level = LEVEL[id];
      const mv = levelMapView(id);
      for (const hard of [false, true]) {
        for (let i = 0; i < level.waves.length; i++) {
          const w = createDefense({ level: id, seed: 1, hard, noWaves: true });
          w.waves.started = i;
          const fc = forecast(w)!;
          expect(fc.wave).toBe(i + 1);
          // 길별 · 발원별 합 = 전체
          const total = (gs: Array<{ kind: EnemyId; count: number }>): Record<string, number> => {
            const out: Record<string, number> = {};
            for (const g of gs) out[g.kind] = (out[g.kind] ?? 0) + g.count;
            return out;
          };
          expect(total(fc.byRoute.flatMap((r) => r.groups)), `${id} ${i}`).toEqual(total(fc.groups));
          expect(total(fc.bySource.flatMap((s) => s.groups)), `${id} ${i}`).toEqual(total(fc.groups));
          // 길의 발원 · 목표는 지도의 길과 같다
          for (const r of fc.byRoute) {
            const nodes = mv.routes[r.route].nodes;
            expect(r.source).toBe(nodes[0].id);
            expect(r.target).toBe(nodes[nodes.length - 1].id);
            expect(r.boss).toBe(r.groups.some((g) => g.kind.startsWith('boss')));
          }
          for (const s of fc.bySource) {
            expect(mv.sources.some((p) => p.id === s.source)).toBe(true);
            expect(s.routes).toEqual(fc.byRoute.filter((r) => r.source === s.source).map((r) => r.route));
          }
          if (fc.bySource.length >= 2) multiSource = true;
          if (fc.byRoute.length > fc.bySource.length) sharedSource = true;
          // 실제로 내보내는 수
          startWave(w);
          const sent: Record<string, number> = {};
          for (const q of w.waves.queue) sent[`${q.route}|${q.kind}`] = (sent[`${q.route}|${q.kind}`] ?? 0) + q.left;
          const told: Record<string, number> = {};
          for (const r of fc.byRoute) for (const g of r.groups) told[`${r.route}|${g.kind}`] = g.count;
          expect(told, `${id} ${hard ? 'hard' : 'normal'} wave ${i + 1}`).toEqual(sent);
        }
      }
    }
    // 이 시험이 나눔을 실제로 거친다: 발원이 둘인 웨이브, 한 발원에서 길 둘을 쓰는 웨이브가 있다
    expect(multiSource).toBe(true);
    expect(sharedSource).toBe(true);
  });

  it('남은 웨이브가 없으면 null 이고, 이름은 위협 이름 그대로다', () => {
    const w = createDefense({ level: 'c4-04', seed: 1, noWaves: true });
    const fc = forecast(w)!;
    for (const r of fc.byRoute) for (const g of r.groups) expect(g.name).toBe(ENEMY_NAME[g.kind]);
    w.waves.started = LEVEL['c4-04'].waves.length;
    expect(forecast(w)).toBeNull();
  });
});

describe('수호자 조회: 목적지 · 주변 효과 반경', () => {
  it('서 있으면 목적지가 없고, 보내면 그 권역, 날아가는 중에 바꾸면 먼저 닿을 곳(via)과 마지막 목적지를 준다', () => {
    const w = createDefense({ level: 'c2-05', seed: 1, noWaves: true });
    const mv = levelMapView('c2-05');
    const g = w.guardians[0];
    const start = g.a;
    const others = w.regions.map((_, i) => i).filter((i) => i !== start);
    expect(others.length).toBeGreaterThanOrEqual(2);
    const [far, next] = others;

    let v = guardianViews(w)[0];
    expect(v).toMatchObject({ moving: false, dest: null, via: null, auraRange: TUNE.aura });

    expect(moveGuardian(w, 0, far).ok).toBe(true);
    defTick(w);
    v = guardianViews(w)[0];
    expect(v.moving).toBe(true);
    expect(v.dest).toEqual({ region: w.regions[far].id, ri: far, lat: mv.regions[far].lat, lon: mv.regions[far].lon });
    expect(v.via).toBeNull();

    expect(moveGuardian(w, 0, next).ok).toBe(true);
    v = guardianViews(w)[0];
    expect(v.dest?.ri).toBe(next);
    expect(v.via?.ri).toBe(far);

    // 손발이 묶여도 목적지는 남는다 (풀리면 이어 간다)
    g.away = 3;
    v = guardianViews(w)[0];
    expect(v.moving).toBe(false);
    expect(v.dest?.ri).toBe(next);
    g.away = 0;

    for (let i = 0; i < 5000 && g.b >= 0; i++) defTick(w);
    v = guardianViews(w)[0];
    expect(v).toMatchObject({ moving: false, dest: null, via: null, region: w.regions[next].id });
  });

  it('주변 효과 반경은 sim 이 쓰는 반경이다: 반경 안 자리만 지구시스템 과학자의 사거리 효과를 받는다', () => {
    const w = createDefense({ level: 'c3-09', seed: 1, noWaves: true, guardians: ['earth'] });
    w.budget = 1e6;
    const geo = levelGeo('c3-09');
    const gv = guardianViews(w)[0];
    const at = vecOf(gv.lat, gv.lon);
    let inside = 0;
    let outside = 0;
    geo.sites.forEach((sites, ri) =>
      sites.forEach((s, si) => {
        build(w, ri, si, 'respond');
        const range = siteViews(w).find((x) => x.ri === ri && x.site === si)!.facility!.range;
        const base = FACILITIES.respond.levels[0].range;
        if (angleDeg(at, s.v) <= gv.auraRange - 1e-6) {
          inside++;
          expect(range).toBeCloseTo(base * (1 + GUARDIAN_FX.earthRange), 6);
        } else if (angleDeg(at, s.v) > gv.auraRange + 1e-6) {
          outside++;
          expect(range).toBe(base);
        }
      }),
    );
    expect(inside).toBeGreaterThan(0);
    expect(outside).toBeGreaterThan(0);
  });
});

describe('자리 메뉴: 짓기 · 강화 미리 보기의 사거리', () => {
  const rangeAt = (w: DefWorld, ri: number, si: number): number => siteViews(w).find((s) => s.ri === ri && s.site === si)!.facility!.range;

  it('짓기 넷과 다음 단계의 사거리는 지은 뒤 siteViews 가 주는 사거리와 같다 (수호자 주변 효과 포함)', () => {
    for (const kind of ['detect', 'block', 'respond', 'recover'] as FacilityId[]) {
      const w = createDefense({ level: 'c3-02', seed: 1, noWaves: true, guardians: ['earth', 'neg'], bonus: { range: { detect: 1.1, block: 1.05, respond: 1.2, recover: 1 } } });
      w.budget = 1e6;
      w.norms.picked.push('testing'); // 감시소 사거리 +
      const ri = w.guardians[0].a;
      const opt = siteOptions(w, ri, 0)!;
      const b = opt.build!.find((o) => o.kind === kind)!;
      if (kind === 'recover') expect(b.range).toBe(0);
      expect(build(w, ri, 0, kind).ok).toBe(true);
      expect(b.range, kind).toBe(rangeAt(w, ri, 0));
      for (const level of [2, 3] as const) {
        const o = siteOptions(w, ri, 0)!;
        expect(o.facility!.range, `${kind} ${level - 1}`).toBe(rangeAt(w, ri, 0));
        expect(o.upgrade!.level).toBe(level);
        const next = o.upgrade!.range;
        expect(upgrade(w, ri, 0).ok).toBe(true);
        expect(rangeAt(w, ri, 0), `${kind} ${level}`).toBe(next);
      }
      const top = siteOptions(w, ri, 0)!;
      expect(top.upgrade).toBeNull();
      expect(top.facility!.range).toBe(rangeAt(w, ri, 0));
    }
  });

  it('지구시스템 과학자 곁이면 늘고, 정밀 관측 같은 잠깐의 효과는 넣지 않는다', () => {
    const w = createDefense({ level: 'c3-02', seed: 1, noWaves: true, guardians: ['earth', 'neg'] });
    const ri = w.guardians[0].a;
    const base = FACILITIES.respond.levels[0].range;
    const respond = (): number => siteOptions(w, ri, 0)!.build!.find((o) => o.kind === 'respond')!.range;
    expect(respond()).toBeCloseTo(base * (1 + GUARDIAN_FX.earthRange), 6);
    // 정밀 관측: 잠깐 늘어나는 몫은 미리 보기에 넣지 않는다 (siteViews 와 같다)
    const g = w.guardians[0];
    const far = w.regions.map((_, i) => i).find((i) => angleDeg(levelGeo('c3-02').wv[i], levelGeo('c3-02').wv[g.a]) > TUNE.aura + 8);
    expect(useSkill(w, 'earth').ok).toBe(true);
    expect(w.fx.range.t).toBeGreaterThan(0);
    expect(respond()).toBeCloseTo(base * (1 + GUARDIAN_FX.earthRange), 6);
    // 수호자가 떠나면 주변 효과도 빠진다
    if (far !== undefined) {
      moveGuardian(w, 0, far);
      for (let i = 0; i < 5000 && g.b >= 0; i++) defTick(w);
      expect(respond()).toBe(base);
    }
    // 손발이 묶인 동안에는 효과가 없다
    const w2 = createDefense({ level: 'c3-02', seed: 1, noWaves: true, guardians: ['earth', 'neg'] });
    w2.guardians[0].away = 5;
    expect(siteOptions(w2, w2.guardians[0].a, 0)!.build!.find((o) => o.kind === 'respond')!.range).toBe(base);
  });
});

describe('결과 글: 신뢰를 모두 잃은 웨이브', () => {
  it('마지막 누출이 지금 웨이브를 비워도 그 웨이브를 말한다 (넘긴 웨이브 수 + 1 이 아니다)', () => {
    const w = createDefense({ level: 'c1-05', seed: 1, noWaves: true });
    w.waves.started = 3;
    w.waves.done[0] = w.waves.done[1] = true;
    atGoal(w, 'swarm', 2);
    w.waves.live[2] = 1;
    w.trust = 1;
    defTick(w);
    expect(w.ended).toMatchObject({ win: false, reason: 'trust' });
    expect(w.waves.done[2]).toBe(true);
    const v = judgeDefense(w);
    expect(v.cleared).toBe(3);
    expect(lostWave(w)).toBe(3);
    expect(resultLine(v, lostWave(w))).toBe('웨이브 3에서 신뢰를 모두 잃었습니다.');
    // 사건을 비운 뒤에도 (남은 웨이브가 없으면 시작한 웨이브 수)
    drainEvents(w);
    expect(lostWave(w)).toBe(3);
  });

  it('앞당겨 불러 겹치면 그때 돌던 웨이브 가운데 가장 늦은 것을 말한다', () => {
    const w = createDefense({ level: 'c1-05', seed: 1, noWaves: true });
    w.waves.started = 4;
    w.waves.done[0] = w.waves.done[1] = true;
    atGoal(w, 'swarm', 2);
    atStart(w, 'swarm', 2);
    atStart(w, 'swarm', 3);
    w.waves.live[2] = 2;
    w.waves.live[3] = 1;
    w.trust = 1;
    defTick(w);
    expect(w.ended?.win).toBe(false);
    const v = judgeDefense(w);
    expect(v.cleared).toBe(2);
    expect(lostWave(w)).toBe(4);
    expect(resultLine(v, lostWave(w))).toBe('웨이브 4에서 신뢰를 모두 잃었습니다.');
  });

  it('이미 넘긴 웨이브는 치지 않는다: 늦게 부른 웨이브를 먼저 넘기고 앞 웨이브에서 지면 앞 웨이브다', () => {
    const w = createDefense({ level: 'c1-05', seed: 1, noWaves: true });
    w.waves.started = 4;
    w.waves.done[0] = w.waves.done[1] = w.waves.done[3] = true;
    atGoal(w, 'swarm', 2);
    w.waves.live[2] = 1;
    w.trust = 1;
    defTick(w);
    expect(w.ended?.win).toBe(false);
    expect(lostWave(w)).toBe(3);
    expect(resultLine(judgeDefense(w), lostWave(w))).toBe('웨이브 3에서 신뢰를 모두 잃었습니다.');
  });

  it('실제 판: 웨이브를 모두 앞당겨 부르다 지면, 마지막 틱에 돌던 가장 늦은 웨이브다', () => {
    for (const id of ['c1-01', 'c1-04', 'c2-04', 'c2-10']) {
      const w = createDefense({ level: id, seed: 3 });
      let doneBefore: boolean[] = [];
      for (let t = 0; t < 30000 && !w.ended; t++) {
        if (w.norms.offer) chooseNorm(w, w.norms.offer[0]);
        if (w.combat.offer) chooseCombatUpgrade(w, w.combat.offer[0]);
        if (callBlock(w) === null) callWaveEarly(w);
        doneBefore = [...w.waves.done];
        defTick(w);
      }
      expect(w.ended?.win, id).toBe(false);
      let expected = 0;
      for (let i = 0; i < w.waves.started; i++) if (!doneBefore[i]) expected = i + 1;
      const v = judgeDefense(w);
      expect(lostWave(w), id).toBe(expected);
      expect(resultLine(v, lostWave(w))).toBe(`웨이브 ${expected}에서 신뢰를 모두 잃었습니다.`);
      // 넘긴 웨이브 수로 짐작한 예전 글은 여기서 틀렸다
      expect(Math.min(v.waves, v.cleared + 1), id).not.toBe(expected);
    }
  });

  it('이기면 null 이고, 결과 글은 그대로다', () => {
    const w = createDefense({ level: 'c1-01', seed: 1 });
    w.ended = { win: true, reason: 'clear', time: 10 };
    expect(lostWave(w)).toBeNull();
    expect(resultLine(judgeDefense(w), lostWave(w))).toBe('하나도 놓치지 않았습니다.');
    expect(lostWave(createDefense({ level: 'c1-01', seed: 1 }))).toBeNull();
  });
});

describe('지도자 조회: 흐린 까닭', () => {
  it('능력마다 무엇이 없는지 말하고, 다른 까닭은 공통 글을 쓴다', () => {
    const w = createDefense({ level: 'c1-01', seed: 1, bonus: { leader: 'trustSurge' } });
    let v = leaderView(w)!;
    expect(v.reason).toBe('noTarget');
    expect(v.why).toBe(leaderBlockText('trustSurge', 'noTarget'));
    expect(v.why).toBe('신뢰가 이미 가득 찼습니다.');
    w.trust -= 10;
    expect(leaderView(w)!.why).toBeNull();
    expect(useLeader(w).ok).toBe(true);
    v = leaderView(w)!;
    expect(v.reason).toBe('leaderCd');
    expect(v.why).toBe(REASON_TEXT.leaderCd);

    const e = createDefense({ level: 'c1-01', seed: 1, bonus: { leader: 'emergencyOrder' } });
    expect(leaderView(e)!.why).toBe('이번 웨이브에 잃은 신뢰가 없습니다.');
  });
});

describe('조회는 판을 바꾸지 않는다', () => {
  it('더한 조회도 마찬가지다', () => {
    const w = createDefense({ level: 'c3-02', seed: 2, guardians: ['earth', 'neg'], bonus: { leader: 'rally' } });
    w.budget = 1e6;
    build(w, w.guardians[0].a, 0, 'respond');
    moveGuardian(w, 1, 0);
    for (let i = 0; i < Math.round(30 / TICK) && !w.ended; i++) defTick(w);
    const before = JSON.stringify(w);
    forecast(w);
    guardianViews(w);
    enemyViews(w, 0.5, true);
    siteOptions(w, w.guardians[0].a, 0);
    siteOptions(w, w.guardians[0].a, 1);
    leaderView(w);
    lostWave(w);
    expect(JSON.stringify(w)).toBe(before);
  });
});
