import { describe, expect, it } from 'vitest';
import {
  CARDS,
  CARD_FX,
  CARD_IDS,
  CHAPTERS,
  ENEMIES,
  ENEMY_IDS,
  FACILITIES,
  FACILITY_IDS,
  FULL_BONUS,
  GUARDIANS,
  GUARDIAN_FX,
  H15_BONUS,
  H15_FOUND,
  H25_BONUS,
  H40_BONUS,
  LEADER_FX,
  TRAIT_BIT,
  LEADER_EFFECTS,
  LEADER_IDS,
  LEVELS,
  LEVEL,
  LEVEL_ORDER,
  MAP_REGIONS,
  MAX_BONUS,
  MAX_FOUND,
  MID_BONUS,
  MID_FOUND,
  NORM_IDS,
  NO_BONUS,
  TICK,
  TRAITS,
  angleDeg,
  build,
  callWaveEarly,
  cardForDiscovery,
  cardOffers,
  cardViews,
  checkpointDistance,
  chooseNorm,
  chooseCombatUpgrade,
  createDefense,
  defHud,
  defStep,
  defTick,
  drainEvents,
  enemyVec,
  enemyViews,
  eventText,
  forecast,
  guardianVec,
  guardianViews,
  hardUnlocked,
  hurt,
  judgeDefense,
  latLonOf,
  levelGeo,
  levelInfo,
  levelMapView,
  levelUnlocked,
  leaderView,
  mergeBonus,
  moveGuardian,
  nextLevel,
  normView,
  openPick,
  playCard,
  reliefLack,
  resolveLoadout,
  runBot,
  sell,
  siteOptions,
  siteViews,
  skillBlock,
  spawnEnemy,
  stepCost,
  upgrade,
  useLeader,
  useSkill,
  vecOf,
  ENEMY_NAME,
  TRAIT_NAME,
  MOD_NAME,
  FACILITY_NAME,
  NORM_NAME,
  NORM_GOOD,
  CARD_NAME,
  GUARDIAN_NAME,
  SKILL_NAME,
  SKILL_DESC,
  GUARDIAN_AURA,
  REASON_TEXT,
  ENEMY_DESC,
  TRAIT_DESC,
  MOD_DESC,
  FACILITY_DESC,
  HUD_TEXT,
  LEVEL_TEXT,
  cardDesc,
  facilityLevelLine,
  josa,
  normCost,
  NORM_FX,
  TUNE,
  cardFit,
  eligibleNorms,
  leaderBlock,
  leaderBlockText,
  leaderDesc,
  resultLine,
} from './index';
import type { CardId, CardOffer, DefEvent, DefEventBody, DefVerdict, DefWorld, DefenseBonus, Enemy, EnemyId, LeaderEffectId, ModId, NormId, Reason } from './index';

const run = (w: DefWorld, sec: number): void => {
  const n = Math.round(sec / TICK);
  for (let i = 0; i < n && !w.ended; i++) {
    if (w.norms.offer) chooseNorm(w, w.norms.offer[0]);
    if (w.combat.offer) chooseCombatUpgrade(w, w.combat.offer[0]);
    defTick(w);
  }
};

describe('캠페인 자료', () => {
  it('4장 × 10레벨, id 와 사슬이 맞다', () => {
    expect(CHAPTERS).toHaveLength(4);
    expect(LEVELS).toHaveLength(40);
    expect(new Set(LEVEL_ORDER).size).toBe(40);
    for (const ch of CHAPTERS) {
      expect(ch.levels).toHaveLength(10);
      ch.levels.forEach((id, i) => {
        const l = LEVEL[id];
        expect(l.chapter).toBe(ch.n);
        expect(l.index).toBe(i + 1);
        expect(l.id).toBe(`c${ch.n}-${String(i + 1).padStart(2, '0')}`);
        expect(l.hardUnlock).toBe(ch.levels[9]);
      });
    }
    expect(LEVEL['c1-01'].unlock).toBeNull();
    expect(LEVEL['c1-02'].unlock).toBe('c1-01');
    expect(LEVEL['c2-01'].unlock).toBe('c1-10');
    expect(levelUnlocked('c1-01', [])).toBe(true);
    expect(levelUnlocked('c1-02', [])).toBe(false);
    expect(levelUnlocked('c2-01', ['c1-10'])).toBe(true);
    expect(hardUnlocked('c1-03', ['c1-03'])).toBe(false);
    expect(hardUnlocked('c1-03', ['c1-10'])).toBe(true);
    expect(nextLevel('c1-10')).toBe('c2-01');
    expect(nextLevel('c4-10')).toBeNull();
  });

  it('레벨마다 성질은 넷 이하, 길은 이어져 있고, 보스 레벨은 끝 웨이브가 보스다', () => {
    for (const l of LEVELS) {
      expect(l.traits.length).toBeLessThanOrEqual(4);
      expect(l.waves.length).toBeGreaterThanOrEqual(5);
      const geo = levelGeo(l.id);
      expect(geo.routes.length).toBe(l.routes.length);
      for (const r of geo.routes) for (const leg of r.legs) expect(leg.len).toBeGreaterThan(0);
      for (const wave of l.waves) for (const [kind, n, route] of wave.g) {
        expect(ENEMIES[kind]).toBeDefined();
        expect(n).toBeGreaterThan(0);
        expect(route).toBeLessThan(l.routes.length);
      }
      expect(!!l.waves[l.waves.length - 1].boss).toBe(l.boss);
      expect(l.hp).toBeGreaterThan(0);
    }
  });

  it('레벨마다 하나는 새로운 것이 있다 (새 위협 · 변화 요소 · 다른 지도 · 늘어난 길)', () => {
    LEVELS.forEach((l, i) => {
      const prev = i > 0 ? LEVELS[i - 1] : null;
      const novel = !prev || l.fresh.length > 0 || l.mods.length > 0 || l.map !== prev.map || l.routes.length > prev.routes.length;
      expect(novel, l.id).toBe(true);
    });
  });

  it('건설 자리는 권역 중심 가까이에 있다', () => {
    for (const l of LEVELS) {
      const geo = levelGeo(l.id);
      geo.sites.forEach((list, i) => {
        expect(list.length).toBeGreaterThan(0);
        for (const s of list) expect(angleDeg(s.v, geo.wv[i])).toBeCloseTo(3.5, 3);
      });
    }
  });

  it('레벨 안내와 지도 모양을 만든다', () => {
    const info = levelInfo('c2-04')!;
    expect(info.chapterName).toBe('반역');
    expect(info.traits.length).toBeGreaterThan(0);
    const map = levelMapView('c4-10');
    expect(map.routes.length).toBe(7);
    expect(map.routes[0].points.length).toBeGreaterThan(5);
    expect(map.regions.every((r) => r.sites.length >= 1)).toBe(true);
    expect(levelInfo('nope')).toBeNull();
  });
});

describe('화면 글', () => {
  const allText = (): string[] => {
    const out: string[] = [];
    const add = (o: Record<string, unknown>): void => {
      for (const v of Object.values(o)) if (typeof v === 'string') out.push(v);
    };
    [ENEMY_NAME, ENEMY_DESC, TRAIT_NAME, TRAIT_DESC, MOD_NAME, MOD_DESC, FACILITY_NAME, FACILITY_DESC, NORM_NAME, NORM_GOOD, CARD_NAME, GUARDIAN_NAME, SKILL_NAME, SKILL_DESC, GUARDIAN_AURA, REASON_TEXT, HUD_TEXT].forEach((o) => add(o as Record<string, unknown>));
    add(LEVEL_TEXT as unknown as Record<string, unknown>);
    for (const id of CARD_IDS) for (const lv of [1, 2, 3]) out.push(cardDesc(id, lv));
    for (const id of NORM_IDS) out.push(normCost(id) ?? '');
    for (const id of FACILITY_IDS) for (const lv of [1, 2, 3] as const) out.push(facilityLevelLine(id, lv));
    for (const l of LEVELS) out.push(l.name, l.line);
    for (const c of CHAPTERS) out.push(c.name, c.line);
    for (const d of LEADER_EFFECTS) out.push(d.name, d.desc);
    for (const d of LEADER_EFFECTS) for (const p of [1, 1.5, 2]) out.push(leaderDesc(d.id, p, { income: 1.5, trust: 1.6 }));
    for (const d of LEADER_EFFECTS) for (const r of ['noTarget', 'leaderCd', 'noCharges'] as Reason[]) out.push(leaderBlockText(d.id, r));
    return out;
  };

  it('모든 id 에 이름이 있다', () => {
    for (const id of ENEMY_IDS) expect(ENEMY_NAME[id]).toBeTruthy();
    for (const t of TRAITS) expect(TRAIT_NAME[t]).toBeTruthy();
    for (const id of FACILITY_IDS) expect(FACILITY_NAME[id]).toBeTruthy();
    for (const id of NORM_IDS) expect(NORM_NAME[id] && NORM_GOOD[id]).toBeTruthy();
    for (const id of CARD_IDS) expect(CARD_NAME[id]).toBeTruthy();
    for (const id of GUARDIANS) expect(GUARDIAN_NAME[id] && SKILL_NAME[id] && GUARDIAN_AURA[id]).toBeTruthy();
    for (const m of ['fast', 'swarm', 'tough', 'lean', 'rush', 'camo', 'closed', 'few', 'boss'] as ModId[]) expect(MOD_NAME[m]).toBeTruthy();
  });

  it('웨이브 · 놓침 낱말을 쓰고, 물결 · 누출은 쓰지 않는다', () => {
    for (const s of allText()) {
      expect(s).not.toMatch(/물결|누출/);
      // 정한 낱말: 곁 → 주변·가까운 · 관문 무시 → 검문 회피 · 의존 흡수 → 예산 잠식
      expect(s).not.toMatch(/곁|관문|의존 흡수/);
      expect(s).not.toMatch(/undefined|NaN/);
    }
    expect(HUD_TEXT.upgrade).toBe('강화');
    expect(HUD_TEXT.sell).toBe('판매');
  });

  it('조사를 받침에 맞춘다', () => {
    expect(josa('대응팀', '을/를')).toBe('대응팀을');
    expect(josa('감시소', '을/를')).toBe('감시소를');
    expect(josa('등 돌린 AI', '을/를')).toBe('등 돌린 AI를');
    expect(josa('100', '을/를')).toBe('100을');
    expect(josa('2', '을/를')).toBe('2를');
    expect(josa('12', '이/가')).toBe('12가');
    expect(josa('행성방위관', '이/가')).toBe('행성방위관이');
    expect(josa('서울', '으로/로')).toBe('서울로');
    expect(josa('집', '으로/로')).toBe('집으로');
    expect(josa('사람', '과/와')).toBe('사람과');
    expect(josa('AI', '은/는')).toBe('AI는');
    // 숫자는 끝 자리를 읽는 소리로: 일 · 칠 · 팔은 ㄹ 받침이라 '로', 삼 · 십은 '으로'
    expect(josa('1', '으로/로')).toBe('1로');
    expect(josa('7', '으로/로')).toBe('7로');
    expect(josa('8', '으로/로')).toBe('8로');
    expect(josa('3', '으로/로')).toBe('3으로');
    expect(josa('10', '으로/로')).toBe('10으로');
    expect(josa('1,000', '을/를')).toBe('1,000을');
    expect(josa('90%', '을/를')).toBe('90%를');
    // 닫는 괄호 · 따옴표는 건너뛰고 그 앞 글자를 본다
    expect(josa('「봉쇄」', '을/를')).toBe('「봉쇄」를');
    expect(josa('「대응팀」', '이/가')).toBe('「대응팀」이');
    expect(josa('(서울)', '으로/로')).toBe('(서울)로');
    // 영문은 글자 이름으로: L 엘 · M 엠 · N 엔 은 받침, S 에스 · I 아이 는 받침 없음
    expect(josa('URL', '을/를')).toBe('URL을');
    expect(josa('URL', '으로/로')).toBe('URL로');
    expect(josa('SNS', '이/가')).toBe('SNS가');
    expect(josa('', '을/를')).toBe('를');
  });
});

describe('판의 진행', () => {
  it('같은 시드와 같은 명령이면 같은 판이다', () => {
    const a = runBot({ level: 'c2-03', seed: 42 });
    const b = runBot({ level: 'c2-03', seed: 42 });
    expect(JSON.stringify(a.world)).toBe(JSON.stringify(b.world));
  });

  it('판은 JSON 으로 저장했다가 이어서 돌릴 수 있다', () => {
    const w = createDefense({ level: 'c3-03', seed: 7 });
    build(w, 0, 0, 'respond');
    build(w, 1, 0, 'block');
    run(w, 60);
    const copy = JSON.parse(JSON.stringify(w)) as DefWorld;
    run(w, 40);
    run(copy, 40);
    expect(JSON.stringify(copy)).toBe(JSON.stringify(w));
  });

  it('화면 조회는 판을 바꾸지 않는다', () => {
    const w = createDefense({ level: 'c1-03', seed: 3 });
    build(w, 0, 0, 'detect');
    build(w, 0, 1, 'respond');
    run(w, 40);
    const before = JSON.stringify(w);
    defHud(w);
    siteViews(w);
    siteOptions(w, 0, 0);
    enemyViews(w, 0.5, true);
    guardianViews(w);
    cardViews(w);
    normView(w);
    leaderView(w);
    forecast(w);
    expect(JSON.stringify(w)).toBe(before);
  });

  it('defStep 은 실제 시간을 고정 틱으로 나눈다', () => {
    const w = createDefense({ level: 'c1-01', seed: 1 });
    expect(defStep(w, 0.25)).toBe(2);
    expect(defStep(w, 0.05)).toBe(1);
    expect(w.tick).toBe(3);
  });

  it('가만히 있으면 진다 (강화를 다 키워도)', () => {
    for (const level of ['c1-01', 'c2-01', 'c3-01', 'c4-10']) {
      expect(runBot({ level, seed: 1 }, { idle: true }).verdict.win).toBe(false);
      expect(runBot({ level, seed: 1, bonus: MAX_BONUS, found: MAX_FOUND }, { idle: true }).verdict.win).toBe(false);
    }
  });

  it('강화 없이도 봇이 1장을 깬다', () => {
    for (const l of LEVELS.filter((x) => x.chapter === 1)) {
      const v = runBot({ level: l.id, seed: 11 }).verdict;
      expect(v.win, l.id).toBe(true);
      expect(v.stars).toBeGreaterThanOrEqual(1);
    }
  });

  it('느긋한 봇도 강화 없이 1장을 깬다', () => {
    for (const l of LEVELS.filter((x) => x.chapter === 1)) expect(runBot({ level: l.id, seed: 4 }, { casual: true }).verdict.win, l.id).toBe(true);
  });

  it('성장할수록 잘 버틴다', () => {
    // 아래 승패는 시드 1~10 모두 같다
    const c410 = (bonus?: DefenseBonus, found?: string[]): boolean => runBot({ level: 'c4-10', seed: 5, bonus, found }).verdict.win;
    expect(c410()).toBe(false);
    expect(c410(H15_BONUS, H15_FOUND)).toBe(false);
    expect(c410(H25_BONUS, MAX_FOUND)).toBe(false);
    expect(c410(H40_BONUS, MAX_FOUND)).toBe(true);
    expect(runBot({ level: 'c3-01', seed: 5 }).verdict.win).toBe(false);
    expect(runBot({ level: 'c3-01', seed: 5, bonus: H15_BONUS, found: H15_FOUND }).verdict.win).toBe(true);
    expect(runBot({ level: 'c2-10', seed: 5 }).verdict.win).toBe(false);
    expect(runBot({ level: 'c2-10', seed: 5, bonus: MID_BONUS, found: MID_FOUND }).verdict.win).toBe(true);
  });

  it('실제 계정이 닿는 강화로 장을 끝까지 깬다 (3장 25시간 · 4장 40시간)', () => {
    for (const l of LEVELS.filter((x) => x.chapter === 3)) expect(runBot({ level: l.id, seed: 3, bonus: H25_BONUS, found: MAX_FOUND }).verdict.win, l.id).toBe(true);
    for (const l of LEVELS.filter((x) => x.chapter === 4)) expect(runBot({ level: l.id, seed: 3, bonus: H40_BONUS, found: MAX_FOUND }).verdict.win, l.id).toBe(true);
  });

  it('강화를 다 키우면 마지막 레벨은 어려움까지 깰 수 있다', () => {
    // 다 키운 상태(FULL_BONUS)가 실제 끝이다. 상한(MAX_BONUS)은 그 위의 천장
    expect(runBot({ level: 'c4-10', seed: 7919, bonus: FULL_BONUS, found: MAX_FOUND }).verdict.win).toBe(true);
    expect(runBot({ level: 'c4-10', seed: 7919, hard: true, bonus: FULL_BONUS, found: MAX_FOUND }).verdict.win).toBe(true);
    expect(runBot({ level: 'c4-10', seed: 7919, hard: true, bonus: MAX_BONUS, found: MAX_FOUND }).verdict.win).toBe(true);
  });

  it('한 판은 1초보다 훨씬 빨리 끝난다', () => {
    const t0 = Date.now();
    runBot({ level: 'c4-10', seed: 1, bonus: MAX_BONUS, found: MAX_FOUND });
    expect(Date.now() - t0).toBeLessThan(400);
  });
});

describe('명령', () => {
  const reason = (r: { ok: boolean; reason?: Reason }): Reason | undefined => (r.ok ? undefined : r.reason);

  it('짓기 · 올리기 · 팔기', () => {
    const w = createDefense({ level: 'c1-02', seed: 1 });
    expect(reason(build(w, 'nowhere', 0, 'respond'))).toBe('region');
    expect(reason(build(w, 0, 9, 'respond'))).toBe('site');
    expect(reason(build(w, 0, 0, 'tower' as never))).toBe('kind');
    const b0 = w.budget;
    expect(build(w, 0, 0, 'respond').ok).toBe(true);
    expect(w.budget).toBe(b0 - stepCost(w, 'respond', 1));
    expect(reason(build(w, 0, 0, 'detect'))).toBe('occupied');
    expect(reason(upgrade(w, 0, 1))).toBe('empty');
    w.budget = 10;
    expect(reason(upgrade(w, 0, 0))).toBe('budget');
    w.budget = 10000;
    expect(upgrade(w, 0, 0).ok).toBe(true);
    expect(upgrade(w, 0, 0).ok).toBe(true);
    expect(reason(upgrade(w, 0, 0))).toBe('maxLevel');
    const spent = w.regions[0].sites[0]!.spent;
    const before = w.budget;
    expect(sell(w, 0, 0).ok).toBe(true);
    expect(w.budget).toBe(before + Math.floor(spent * 0.6));
    expect(w.regions[0].sites[0]).toBeNull();
    const opt = siteOptions(w, 0, 0)!;
    expect(opt.build).toHaveLength(4);
  });

  it('규범을 고르는 동안 판이 멈추고, 고르면 다시 흐른다', () => {
    const w = createDefense({ level: 'c1-05', seed: 2, bonus: MAX_BONUS });
    for (let i = 0; i < 6; i++) for (let s = 0; s < 3; s++) build(w, i % w.regions.length, s % w.regions[i % w.regions.length].sites.length, 'respond');
    openPick(w);
    expect(w.norms.offer).not.toBeNull();
    const tick = w.tick;
    expect(defStep(w, 1)).toBe(0);
    defTick(w);
    expect(w.tick).toBe(tick);
    expect(reason(build(w, 0, 0, 'detect'))).toBe('picking');
    expect(reason(callWaveEarly(w))).toBe('picking');
    expect(reason(chooseNorm(w, 'nope' as never))).toBe('norm');
    expect(chooseNorm(w, w.norms.offer![0]).ok).toBe(true);
    expect(w.norms.offer).toBeNull();
    expect(defStep(w, 0.1)).toBe(1);
    expect(reason(chooseNorm(w, 'reserve'))).toBe('noOffer');
  });

  it('카드 · 수호자 · 지도자 · 웨이브 앞당기기', () => {
    const w = createDefense({ level: 'c1-01', seed: 1, loadout: ['sealOne', 'unlockBlock'], bonus: { leader: 'budgetSurge' } });
    expect(reason(playCard(w, 'unlockBlock'))).toBe('passive');
    expect(reason(playCard(w, 'weakBig'))).toBe('card');
    expect(reason(playCard(w, 'sealOne'))).toBe('noTarget');
    // 역학 조사는 주변에 위협이 있어야 쓸 수 있다: 수호자가 선 권역(길의 둘째 마디)에 놓는다
    expect(reason(useSkill(w, 0))).toBe('noTarget');
    const e = spawnEnemy(w, 'swarm', 0, { wave: -1, leg: 1 });
    expect(playCard(w, 'sealOne', e.uid).ok).toBe(true);
    expect(e.seal).toBeGreaterThan(0);
    expect(reason(moveGuardian(w, 'orbit', 0))).toBe('guardian');
    expect(moveGuardian(w, 0, w.regions.length - 1).ok).toBe(true);
    expect(useSkill(w, 0).ok).toBe(true);
    expect(reason(useSkill(w, 0))).toBe('skillCd');
    w.guardians[0].away = 5;
    expect(reason(moveGuardian(w, 0, 0))).toBe('away');
    const b0 = w.budget;
    expect(useLeader(w).ok).toBe(true);
    expect(w.budget).toBeGreaterThan(b0);
    expect(reason(useLeader(w))).toBe('leaderCd');
    const b1 = w.budget;
    expect(callWaveEarly(w).ok).toBe(true);
    expect(w.budget).toBeGreaterThan(b1);
    expect(reason(callWaveEarly(w))).toBe('spawning');
    const none = createDefense({ level: 'c1-01', seed: 1 });
    expect(reason(useLeader(none))).toBe('leader');
  });

  it('사건 알림 글을 만든다', () => {
    const v = runBot({ level: 'c1-02', seed: 3 });
    const texts = v.world.events.map((e) => eventText(e, LEVEL['c1-02'].waves.length)).filter((t): t is string => !!t);
    expect(texts.length).toBeGreaterThan(0);
    for (const t of texts) expect(t).not.toMatch(/undefined|NaN|물결|누출/);
  });
});

describe('강화 (DefenseBonus)', () => {
  it('빠진 값은 강화 없음으로 채운다', () => {
    expect(mergeBonus(undefined)).toEqual(NO_BONUS);
    expect(mergeBonus({ income: 1.2 }).income).toBe(1.2);
    expect(mergeBonus({ income: Number.NaN }).income).toBe(1);
  });

  it('모든 값이 판에 걸린다', () => {
    const base = createDefense({ level: 'c2-02', seed: 1 });
    const w = createDefense({
      level: 'c2-02',
      seed: 1,
      bonus: { ...MAX_BONUS, guardians: ['comm'], leader: 'trustSurge' },
    });
    expect(w.budget).toBeGreaterThan(base.budget);
    expect(w.trustMax).toBe(130);
    expect(stepCost(w, 'respond', 1)).toBeLessThan(stepCost(base, 'respond', 1));
    expect(w.cfg.guardians).toEqual(['comm']);
    expect(w.leader.id).toBe('trustSurge');
    expect(w.cards.length).toBe(3);
    // 수입
    const b0 = w.budget;
    const c0 = base.budget;
    defTick(w);
    defTick(base);
    expect(w.budget - b0).toBeGreaterThan(base.budget - c0);
  });

  it('지도자 능력은 여덟, id 가 성장 체계와 같다', () => {
    expect(LEADER_IDS).toEqual(['emergencyOrder', 'budgetSurge', 'trustSurge', 'fastTrack', 'globalSlow', 'rally', 'aiAudit', 'relief']);
    for (const d of LEADER_EFFECTS) expect(d.cooldown > 0 || d.charges > 0).toBe(true);
  });
});

describe('취약점 카드', () => {
  it('취약점은 늘 어떤 카드로 이어지고, 시작 카드는 늘 있다', () => {
    expect(cardForDiscovery('stealth_100k')).toBe('revealSignal');
    expect(cardForDiscovery('ai_unknown_thing')).toBe('revealMask');
    expect(cardForDiscovery('war_unknown_thing')).toBe('revealAlarm');
    const offers = cardOffers([]);
    expect(offers.map((o) => o.id)).toEqual(expect.arrayContaining(['revealSignal', 'weakBig', 'sealOne', 'unlockBlock']));
    const lv = cardOffers(['toll_100k', 'toll_1m', 'toll_10m', 'toll_100m']).find((o) => o.id === 'weakBig')!;
    expect(lv.level).toBe(3);
  });

  it('출전 카드는 칸 수를 넘지 않고, 레벨에 맞는 것부터 고른다', () => {
    const offers = cardOffers(MAX_FOUND);
    expect(resolveLoadout(undefined, offers, 2, 'c1-03')).toContain('revealSignal');
    expect(resolveLoadout(undefined, offers, 3, 'c1-10')).toContain('sealBoss');
    expect(resolveLoadout(['weakBig', 'weakBig', 'nope'], offers, 2)).toEqual(['weakBig']);
    for (const id of CARD_IDS) expect(CARDS[id].active).toBe(CARDS[id].kind === 'reveal' || CARDS[id].kind === 'seal');
  });
});

describe('글 · 테마 (리뷰)', () => {
  it('지도자 능력 글은 실제 수치를 밝히고, 판 화면의 글과 같은 문장이다', () => {
    const ks: Array<[p: number, income: number, trust: number]> = [
      [1, 1, 1],
      [1.3, 1, 1],
      [1.6, 1.5, 1.6],
      [2, 1.2, 1.3],
    ];
    for (const d of LEADER_EFFECTS) {
      expect(leaderDesc(d.id), d.id).toBe(d.desc);
      expect(leaderDesc(d.id, Number.NaN), d.id).toBe(d.desc);
      // 정해진 수치를 숨기지 않는다 (규범을 하나 더 고르는 긴급 입법만 수치가 없다)
      if (d.id !== 'fastTrack') expect(d.desc, d.id).toMatch(/\d/);
      for (const [p, income, trust] of ks) {
        const w = createDefense({ level: 'c1-01', seed: 1, bonus: { leader: d.id, leaderPower: p, income, trust } });
        expect(leaderView(w)!.desc, `${d.id} ×${p}`).toBe(leaderDesc(d.id, p, { income, trust }));
      }
    }
    // 비상 명령은 잃은 신뢰를 다 돌려주지 않는다 (60% × 세기, 100% 까지)
    expect(leaderDesc('emergencyOrder')).toContain(`${Math.round(LEADER_FX.refund * 100)}%를`);
    expect(leaderDesc('emergencyOrder', 2)).toBe('이번 웨이브에 잃은 신뢰의 100%를 되찾습니다. 한 판에 한 번.');
    expect(leaderDesc('budgetSurge', 1.6, { income: 1.5 })).toBe('예산 144를 바로 받습니다.');
    // 신뢰는 판 화면에서 정수로 보이므로 설명도 정수 (5 × 1.06 = 5.3 → 5)
    expect(leaderDesc('trustSurge', 1.3)).toBe('신뢰를 7 되찾습니다.');
    expect(leaderDesc('trustSurge', 1.06)).toBe('신뢰를 5 되찾습니다.');
    expect(leaderDesc('trustSurge', 1, { trust: 1.25 })).toBe('신뢰를 6 되찾습니다.');
    expect(leaderDesc('globalSlow', 1.5)).toBe('15초 동안 모든 위협이 절반 속도로 움직입니다.');
    // 인력 증원은 대응팀의 공격만 빠르게 한다 (시설이 움직인다고 쓰지 않는다)
    expect(leaderDesc('relief')).toContain('대응팀 공격이');
  });

  it('지도자 버튼이 흐린 까닭을 능력마다 말한다', () => {
    const why = (leader: LeaderEffectId, level = 'c1-01'): string => {
      const w = createDefense({ level, seed: 1, noWaves: true, bonus: { leader } });
      const r = leaderBlock(w);
      return r ? leaderBlockText(leader, r) : '';
    };
    expect(why('trustSurge')).toBe('신뢰가 이미 가득 찼습니다.');
    expect(why('emergencyOrder')).toBe('이번 웨이브에 잃은 신뢰가 없습니다.');
    expect(why('aiAudit', 'c2-01')).toBe('지금은 AI 위협이 없습니다.');
    // 다른 까닭은 공통 글 그대로
    expect(leaderBlockText('rally', 'leaderCd')).toBe(REASON_TEXT.leaderCd);
    expect(leaderBlockText('budgetSurge', 'noTarget')).toBe(REASON_TEXT.noTarget);
  });

  it('놓친 적을 실제 경로와 종류에 한 번씩 세고 동점과 옛 기록을 구분한다', () => {
    const w = createDefense({ level: 'c4-01', seed: 7, noWaves: true });
    const roads = levelGeo(w.cfg.level).routes;
    function arrive(route: number, kind: EnemyId) {
      const legs = roads[route].legs;
      spawnEnemy(w, kind, route, { leg: legs.length - 1, d: legs[legs.length - 1].len - .001 });
      defTick(w);
    }
    expect(judgeDefense(w).leakReport).toBeUndefined();
    arrive(1, 'silent');
    arrive(1, 'silent');
    arrive(0, 'silent');
    arrive(0, 'swarm');
    expect(w.events.filter(e => e.type === 'leak')).toHaveLength(4);
    expect(judgeDefense(w).leakReport).toEqual({ route: 0, count: 2, tiedRoute: true, enemy: 'swarm', enemyCount: 1, tiedEnemy: true });
    arrive(1, 'swarm');
    const revived: DefWorld = JSON.parse(JSON.stringify(w));
    revived.events = [];
    expect(judgeDefense(revived)).toMatchObject({ leaks: 5, leakReport: { route: 1, count: 3, tiedRoute: false, enemy: 'silent', enemyCount: 2, tiedEnemy: false } });
    delete revived.stats.leaksByRoute;
    expect(judgeDefense(revived).leakReport).toBeUndefined();
  });

  it('결과 화면의 남은 신뢰는 별을 매긴 값과 같다', () => {
    expect(LEVEL_TEXT.starRule).toBe(`남은 신뢰 ${TUNE.star3} 이상이면 별 셋, ${TUNE.star2} 이상이면 별 둘입니다.`);
    const verdict = (trust: number): DefVerdict => {
      const w = createDefense({ level: 'c1-01', seed: 1 });
      w.trust = trust;
      w.stats.leaks = 6;
      w.ended = { win: true, reason: 'clear', time: 100 };
      return judgeDefense(w);
    };
    for (const t of [79.75, 79.4, 40.2, 39.6, 39.4, 12.5, 0.3]) {
      const v = verdict(t);
      const line = resultLine(v);
      if (v.stars === 3) {
        expect(line, String(t)).toContain('넉넉');
        continue;
      }
      expect(line, String(t)).toContain(`신뢰가 ${v.toNextStar} 모자랐습니다`);
      expect(v.trust + v.toNextStar, String(t)).toBe(v.stars === 2 ? TUNE.star3 : TUNE.star2);
    }
    // 예전에는 79.75 가 '남은 신뢰 80' 이면서 별 둘이었다
    expect(verdict(79.75).stars).toBe(3);
    expect(resultLine(verdict(79.4))).toBe('다음 별까지 신뢰가 1 모자랐습니다.');
    expect(resultLine(verdict(39.6))).toBe('다음 별까지 신뢰가 40 모자랐습니다.');
  });

  it('사건 알림: 오작동은 지도가 보여 주고, 규범은 채택으로 알린다', () => {
    const ev = (b: DefEventBody): DefEvent => ({ ...b, seq: 0, t: 0 });
    expect(eventText(ev({ type: 'jam', uid: 1, region: 'x', site: 0 }), 10)).toBeNull();
    expect(eventText(ev({ type: 'norm', norm: 'reserve' }), 10)).toBe('규범 채택 · 비상 예비비');
    expect(eventText(ev({ type: 'leak', uid: 1, enemy: 'spreader', region: 'x', loss: 8 }), 10)).toBe('집단 감염을 놓쳤습니다 (신뢰 −8)');
    expect(eventText(ev({ type: 'leak', uid: 1, enemy: 'bossAi', region: 'x', loss: 20 }), 10)).toBe('등 돌린 AI를 놓쳤습니다 (신뢰 −20)');
    // 오경보가 울리는 판: 오작동이 일어나도 알림은 뜨지 않는다
    const v = runBot({ level: 'c3-03', seed: 3 });
    const jams = v.world.events.filter((e) => e.type === 'jam');
    expect(jams.length).toBeGreaterThan(0);
    for (const e of jams) expect(eventText(e, LEVEL['c3-03'].waves.length)).toBeNull();
  });

  it('규범의 수입 대가는 초당 예산에만 걸린다고 쓴다', () => {
    const income: NormId[] = ['training', 'quarantine', 'registry', 'audit', 'airgap'];
    for (const id of income) expect(normCost(id), id).toMatch(/^초당 예산 −\d+%$/);
    expect(normCost('training')).toBe(`초당 예산 −${Math.round(NORM_FX.trainingIncome * 100)}%`);
    expect(MOD_DESC.lean).toMatch(/초당 예산도 \d+% 줄어듭니다/);
    for (const id of NORM_IDS) expect(normCost(id) ?? '', id).not.toContain('예산 수입');
  });

  it('반역 · 전쟁 취약점은 그 장에 실제로 나오는 성질의 카드를 연다', () => {
    const pairs: Array<[string, CardId]> = [
      ['ai_approval', 'weakGate'],
      ['ai_takeover', 'weakSplit'],
      ['ai_infra', 'weakJam'],
      ['ai_deep', 'weakDrain'],
      ['ai_faking', 'weakCamo'],
      ['war_petrov', 'revealAlarm'],
      ['war_auto', 'weakGate'],
      ['war_flash', 'weakSplit'],
      ['war_winter', 'unlockRecover'],
    ];
    for (const [id, card] of pairs) expect(cardForDiscovery(id), id).toBe(card);
    const weak = ['ai_approval', 'ai_admin', 'ai_eval_pass', 'ai_quiet', 'ai_hollow', 'ai_takeover', 'ai_relight', 'ai_swarm', 'ai_infra', 'ai_incident', 'ai_deep', 'ai_drill', 'ai_faking', 'war_auto', 'war_reliance', 'war_rubber', 'war_flash', 'war_clash'];
    for (const id of weak) {
      const def = CARDS[cardForDiscovery(id)];
      const chapter = id.startsWith('ai_') ? 'c2-' : 'c3-';
      expect(def.kind, id).toBe('weak');
      expect(LEVELS.some((l) => l.id.startsWith(chapter) && !!def.trait && l.traits.includes(def.trait)), id).toBe(true);
    }
  });

  it('교차 확인은 오경보가 울리는 레벨에서 먼저 추천한다 (숨은 위협이 없어도)', () => {
    const offer = (id: CardId): CardOffer => ({ id, level: 1, from: [], starter: false });
    expect(LEVEL['c3-03'].traits).toContain('jam');
    expect(LEVEL['c3-03'].traits).not.toContain('camo');
    expect(cardFit('c3-03', offer('revealAlarm'))).toBeGreaterThanOrEqual(3);
    expect(cardFit('c3-03', offer('revealSignal'))).toBeLessThan(1);
    expect(resolveLoadout(undefined, cardOffers(['war_petrov', ...MAX_FOUND]), 2, 'c3-03')[0]).toBe('revealAlarm');
    expect(cardDesc('revealAlarm')).toContain('멈추지 않게');
  });

  it('인간 최종 승인은 검문을 피하는 위협이 있으면 어느 장에서든 나온다', () => {
    const can = (level: string): boolean => eligibleNorms(createDefense({ level, seed: 1 })).includes('human');
    expect(can('c2-02')).toBe(true); // 자율 에이전트
    expect(can('c4-01')).toBe(true); // 역병 + 자율 에이전트 (전쟁 위협 없음)
    for (const l of LEVELS) expect(can(l.id), l.id).toBe(l.traits.includes('gate'));
  });

  it('보스는 폭주가 아니라 배신 · 설계 · 승인 없는 발사로 읽히고, 감염을 사람처럼 부르지 않는다', () => {
    for (const s of [...Object.values(ENEMY_NAME), ...Object.values(ENEMY_DESC)]) expect(s).not.toMatch(/폭주|전파자/);
    expect(ENEMY_DESC.bossWar).toContain('승인 없이');
  });

  it('레벨 · 장 안내는 40자 안팎이고, 같은 끝말이 몰리지 않는다', () => {
    for (const s of [...LEVELS.map((l) => l.line), ...CHAPTERS.map((c) => c.line)]) expect(s.length, s).toBeLessThanOrEqual(40);
    const last = new Map<string, number>();
    for (const l of LEVELS) {
      const w = l.line.replace(/[.!?]$/, '').split(' ').pop()!;
      last.set(w, (last.get(w) ?? 0) + 1);
    }
    expect(Math.max(...last.values())).toBeLessThanOrEqual(3);
    expect(LEVELS.filter((l) => /옵니다\.$/.test(l.line)).length).toBeLessThanOrEqual(4);
  });
});

describe('지도', () => {
  it('권역 좌표가 구 위의 점이다', () => {
    for (const r of MAP_REGIONS) {
      const v = vecOf(r.lat, r.lon);
      expect(Math.hypot(v[0], v[1], v[2])).toBeCloseTo(1, 9);
    }
  });
});

describe('리뷰에서 고친 것', () => {
  /** 0번 길 위에서 어떤 건설 자리와 maxDeg 안에 드는 점 */
  const spotNear = (w: DefWorld, maxDeg: number): { ri: number; si: number; leg: number; d: number } => {
    const geo = levelGeo(w.cfg.level);
    const r = geo.routes[0];
    for (let ri = 0; ri < geo.sites.length; ri++)
      for (let si = 0; si < geo.sites[ri].length; si++)
        for (let leg = 0; leg < r.legs.length; leg++)
          for (let d = 0.5; d < r.legs[leg].len - 0.5; d += 0.5) {
            const p = enemyVec(w, { route: 0, leg, d, v: 0 } as Enemy, [0, 0, 0]);
            if (angleDeg(p, geo.sites[ri][si].v) < maxDeg) return { ri, si, leg, d };
          }
    throw new Error('자리 없음');
  };

  /** 권역 ri 에 막 닿은 위협 하나 (그 권역을 지나는 길에서) */
  const spawnAtRegion = (w: DefWorld, kind: EnemyId, ri: number): Enemy => {
    const geo = levelGeo(w.cfg.level);
    for (let r = 0; r < geo.routes.length; r++) {
      const k = geo.routes[r].wr.indexOf(ri);
      if (k >= 1) return spawnEnemy(w, kind, r, { leg: k - 1, d: geo.routes[r].legs[k - 1].len - 0.01 });
    }
    throw new Error('길 없음');
  };

  const ticks = (w: DefWorld, n: number): DefWorld['events'] => {
    const out: DefWorld['events'] = [];
    for (let i = 0; i < n; i++) {
      defTick(w);
      out.push(...drainEvents(w));
    }
    return out;
  };

  it('대응팀은 적힌 공격 속도 그대로 쏜다 (0.1초 틱에 맞춰 깎이지 않는다)', () => {
    for (const level of [1, 2, 3] as const)
      for (const rate of [1, 1.05, 1.3]) {
        const w = createDefense({ level: 'c1-01', seed: 3, noWaves: true, bonus: { rate } });
        w.budget = 1e6;
        const s = spotNear(w, 6);
        build(w, s.ri, s.si, 'respond');
        for (let l = 1; l < level; l++) upgrade(w, s.ri, s.si);
        const e = spawnEnemy(w, 'spreader', 0, { leg: s.leg, d: s.d, hp: 1e6 });
        e.spd = 0;
        drainEvents(w);
        const shots = ticks(w, 1200).filter((ev) => ev.type === 'fire').length;
        const nominal = FACILITIES.respond.levels[level - 1].rate! * rate;
        expect(Math.abs(shots / 120 - nominal), `L${level} ×${rate}`).toBeLessThan(0.02);
      }
  });

  it('오작동 유발은 정확히 6초마다 울린다', () => {
    const w = createDefense({ level: 'c3-03', seed: 3, noWaves: true });
    w.budget = 1e6;
    const s = spotNear(w, 6);
    build(w, s.ri, s.si, 'detect');
    const e = spawnEnemy(w, 'falsealarm', 0, { leg: s.leg, d: s.d, hp: 1e6 });
    e.spd = 0;
    drainEvents(w);
    const at: number[] = [];
    for (let i = 0; i < 400; i++) {
      defTick(w);
      for (const ev of drainEvents(w)) if (ev.type === 'jam') at.push(w.tick);
    }
    expect(at.length).toBeGreaterThanOrEqual(6);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBe(60);
  });

  it('분열 조각은 부모를 붙잡던 검문소에 다시 서고, 위장은 부모를 그대로 따른다', () => {
    const w = createDefense({ level: 'c2-03', seed: 5, noWaves: true });
    w.budget = 1e6;
    const route = levelGeo('c2-03').routes[0];
    const k = route.nodes.length - 1;
    expect(build(w, route.wr[k], 0, 'block').ok).toBe(true);
    const parent = spawnEnemy(w, 'botnet', 0, { leg: k - 1, d: checkpointDistance(route.legs[k - 1].len, 0) - 0.3, hp: 1 });
    for (let i = 0; i < 50 && parent.hold <= 0; i++) defTick(w);
    expect(parent.hold).toBeGreaterThan(0);
    // 목표 권역의 검문소에 붙잡힌 채 쓰러진다: 조각이 다음 틱에 바로 새어 나가면 안 된다
    hurt(w, parent, 1e6);
    expect(w.enemies.filter((e) => !e.dead && e.kind === 'bot').every((e) => !e.nodeDone)).toBe(true);
    drainEvents(w);
    const trust0 = w.trust;
    const evs = ticks(w, 15);
    expect(evs.filter((ev) => ev.type === 'held')).toHaveLength(2);
    expect(evs.some((ev) => ev.type === 'leak')).toBe(false);
    expect(w.trust).toBe(trust0);

    // 숨은 위협이 많은 레벨: 보이던 부모는 보이는 조각을, 숨은 부모는 숨은 조각을 낳는다
    for (const camo of [false, true]) {
      const c = createDefense({ level: 'c3-08', seed: 9, noWaves: true });
      for (let i = 0; i < 40; i++) {
        const p = spawnEnemy(c, 'drones', 0, { leg: 0, d: 1, camo });
        const before = c.enemies.length;
        hurt(c, p, 1e6);
        for (const f of c.enemies.slice(before)) expect((f.extra & TRAIT_BIT.camo) !== 0).toBe(camo);
      }
    }
  });

  it('시스템 복구가 인력 증원의 남은 시간을 줄이지 않는다', () => {
    // 인력 증원은 대응팀과 막을 위협이 있어야 쓴다 (아래 시험)
    const w = createDefense({ level: 'c4-01', seed: 1, noWaves: true, guardians: ['orbit', 'sys'], bonus: { leader: 'relief' } });
    expect(build(w, 0, 0, 'respond').ok).toBe(true);
    spawnEnemy(w, 'swarm', 0, { leg: 0, d: 0.5, hp: 1e6 });
    expect(useLeader(w).ok).toBe(true);
    ticks(w, 20);
    const left = w.fx.rate.t;
    expect(left).toBeGreaterThan(GUARDIAN_FX.sysTime);
    expect(useSkill(w, 'sys').ok).toBe(true);
    expect(w.fx.rate.t).toBeCloseTo(left, 6);
    expect(w.fx.rate.k).toBeCloseTo(Math.max(LEADER_FX.reliefRate, GUARDIAN_FX.sysRate), 6);
    // 거꾸로: 시스템 복구 뒤의 인력 증원은 제 시간을 다 받는다
    const v = createDefense({ level: 'c4-01', seed: 1, noWaves: true, guardians: ['orbit', 'sys'], bonus: { leader: 'relief' } });
    build(v, 0, 0, 'respond');
    useSkill(v, 'sys');
    ticks(v, 20);
    spawnEnemy(v, 'swarm', 0, { leg: 0, d: 0.5, hp: 1e6 });
    expect(useLeader(v).ok).toBe(true);
    expect(v.fx.rate.t).toBe(LEADER_FX.reliefT);
  });

  it('인력 증원은 대응팀과 막을 위협이 있어야 쓴다', () => {
    const w = createDefense({ level: 'c1-01', seed: 1, noWaves: true, bonus: { leader: 'relief' } });
    expect(reliefLack(w)).toBe('team');
    expect(leaderBlock(w)).toBe('noTarget');
    expect(leaderView(w)!.why).toBe('지금은 대응팀이 없습니다.');
    expect(useLeader(w).ok).toBe(false);
    expect(w.fx.rate.t).toBe(0);
    // 대응팀만 있고 위협이 없다
    expect(build(w, 0, 0, 'respond').ok).toBe(true);
    expect(reliefLack(w)).toBe('threat');
    expect(leaderView(w)!.why).toBe('지금은 막을 위협이 없습니다.');
    expect(useLeader(w).ok).toBe(false);
    // 둘 다 있으면 쓴다
    spawnEnemy(w, 'swarm', 0, { leg: 0, d: 0.5, hp: 1e6 });
    expect(leaderView(w)!.ready).toBe(true);
    expect(leaderView(w)!.why).toBeNull();
    expect(useLeader(w).ok).toBe(true);
    expect(w.fx.rate.t).toBe(LEADER_FX.reliefT);
    // 세계 없이 부르면 위협 쪽 글 (판 화면이 명령 직후 막혔을 때)
    expect(leaderBlockText('relief', 'noTarget')).toBe('지금은 막을 위협이 없습니다.');
  });

  it('별은 화면에 보이는 신뢰(반올림한 정수)로 매긴다', () => {
    const cases: Array<[trust: number, shown: number, stars: number, toNext: number]> = [
      [79.4, 79, 2, 1],
      [79.6, 80, 3, 0],
      [39.6, 40, 2, 40],
      [39.4, 39, 1, 1],
      [0.3, 1, 1, 39],
    ];
    for (const [t, shown, stars, toNext] of cases) {
      const w = createDefense({ level: 'c1-01', seed: 1 });
      w.trust = t;
      expect(defHud(w).trust).toBe(shown);
      expect(defHud(w).stars).toBe(stars);
      w.ended = { win: true, reason: 'clear', time: 100 };
      const v = judgeDefense(w);
      expect([v.trust, v.stars, v.toNextStar], String(t)).toEqual([shown, stars, toNext]);
    }
    // 판이 끝날 때 알리는 별도 같다
    const w = createDefense({ level: 'c1-01', seed: 1 });
    w.waves.started = w.waves.done.length;
    w.waves.done.fill(true);
    w.trust = 79.6;
    defTick(w);
    const end = w.events.find((e) => e.type === 'end');
    expect(end && end.type === 'end' ? end.stars : -1).toBe(3);
  });

  it('신뢰가 0 이 된 틱에는 웨이브 보상으로 되살아나지 않는다', () => {
    const w = createDefense({ level: 'c1-01', seed: 1, noWaves: true });
    w.budget = 1e6;
    build(w, 0, 0, 'recover');
    upgrade(w, 0, 0); // 2단계: 웨이브를 넘길 때마다 신뢰 1
    const r = levelGeo('c1-01').routes[0];
    const last = r.legs.length - 1;
    spawnEnemy(w, 'swarm', 0, { wave: 0, leg: last, d: r.legs[last].len - 0.01 });
    w.waves.started = 1;
    w.waves.live[0] = 1;
    w.trust = 1;
    defTick(w);
    expect(w.waves.done[0]).toBe(true);
    expect(w.trust).toBe(0);
    expect(w.ended).toMatchObject({ win: false, reason: 'trust' });
  });

  it('보스에게 밀려난 수호자는 순간 이동하지 않고, 돌아오면 가던 길을 잇는다', () => {
    const w = createDefense({ level: 'c1-10', seed: 1, noWaves: true });
    const geo = levelGeo('c1-10');
    const g = w.guardians[0];
    g.a = geo.wIndex['af_w'];
    const boss = spawnEnemy(w, 'bossBio', 0, { leg: 1, d: 0.3 });
    expect(moveGuardian(w, 0, 'as_w').ok).toBe(true);
    defTick(w);
    const before = guardianViews(w, 0)[0];
    expect(before.moving).toBe(true);
    boss.hp = boss.maxHp * 0.34;
    hurt(w, boss, boss.maxHp * 0.02);
    const after = guardianViews(w, 0)[0];
    expect(after.away).toBeGreaterThan(0);
    expect(after.moving).toBe(false);
    expect(angleDeg(vecOf(before.lat, before.lon), vecOf(after.lat, after.lon))).toBeLessThan(0.01);
    // 밀려난 동안은 그 자리에 머문다
    ticks(w, 20);
    const still = guardianViews(w, 0)[0];
    expect(angleDeg(vecOf(after.lat, after.lon), vecOf(still.lat, still.lon))).toBeLessThan(0.01);
    for (let i = 0; i < 1000 && (g.away > 0 || g.b >= 0); i++) defTick(w);
    expect(w.regions[g.a].id).toBe('as_w');
  });

  it('설명 글의 수치는 강화를 따른다 (강화가 없으면 text.ts 의 글 그대로)', () => {
    const base = createDefense({ level: 'c4-01', seed: 1, noWaves: true, guardians: ['orbit', 'rescue'] });
    for (const g of guardianViews(base)) {
      expect(g.skillDesc).toBe(SKILL_DESC[g.id]);
      expect(g.aura).toBe(GUARDIAN_AURA[g.id]);
    }
    const max = createDefense({ level: 'c4-01', seed: 1, noWaves: true, guardians: ['orbit', 'rescue'], bonus: MAX_BONUS });
    const [orbit, rescue] = guardianViews(max);
    expect(orbit.skillDesc).toContain(`피해 ${GUARDIAN_FX.orbitDmg * 2}`);
    expect(orbit.aura).toContain(`+${GUARDIAN_FX.orbitBig * 2 * 100}%`);
    expect(rescue.skillDesc).toContain(`신뢰를 ${Math.round(GUARDIAN_FX.rescueTrust * 2 * 1.6 * 10) / 10} `);
    // 비상 명령은 되찾는 몫을 밝힌다 (60% × 세기)
    const order = (p: number): string => leaderView(createDefense({ level: 'c1-01', seed: 1, bonus: { leader: 'emergencyOrder', leaderPower: p } }))!.desc;
    expect(order(1)).toContain(`${LEADER_FX.refund * 100}%`);
    expect(order(1.5)).toContain('90%');
    expect(order(2)).toContain('100%');
    // 강화가 없으면 LEADER_EFFECTS 의 desc 그대로, 있으면 세기 × 수입 배율이 들어간다
    for (const d of LEADER_EFFECTS)
      expect(leaderView(createDefense({ level: 'c1-01', seed: 1, bonus: { leader: d.id } }))!.desc, d.id).toBe(d.desc);
    const surge = leaderView(createDefense({ level: 'c1-01', seed: 1, bonus: { leader: 'budgetSurge', leaderPower: 1.6, income: 1.5 } }))!.desc;
    expect(surge).toContain(`예산 ${Math.round(LEADER_FX.budget * 1.6 * 1.5)}`);
    // 규범 · 시설 한 줄
    const mid = createDefense({ level: 'c1-05', seed: 1, noWaves: true, bonus: MID_BONUS });
    mid.norms.offer = ['reserve'];
    expect(normView(mid).offer![0].good).toContain('110');
    mid.norms.offer = null;
    mid.budget = 1e6;
    build(mid, 0, 0, 'respond');
    const opt = siteOptions(mid, 0, 0)!;
    expect(opt.facility!.line).toContain(`피해 ${FACILITIES.respond.levels[0].dmg! * 1.25}`);
    expect(opt.upgrade!.line).toContain(`피해 ${FACILITIES.respond.levels[1].dmg! * 1.25}`);
    for (const s of [orbit.skillDesc, orbit.aura, rescue.skillDesc, rescue.aura, order(1.5), opt.facility!.line, opt.upgrade!.line])
      expect(s).not.toMatch(/undefined|NaN|물결|누출|곁/);

    // 강화를 반영한 글은 text.ts 의 글과 꼴이 같다 (수치와 그 뒤의 조사만 다르다). text.ts 의 글을 고치면 여기서 드러난다
    const shape = (s: string): string => s.replace(/\d+(?:\.\d+)?%?[을를이가]?/g, '#').replace(/절반/g, '#');
    for (let i = 0; i < GUARDIANS.length; i += 2) {
      const gw = createDefense({ level: 'c4-01', seed: 1, noWaves: true, guardians: GUARDIANS.slice(i, i + 2), bonus: MAX_BONUS });
      for (const v of guardianViews(gw)) {
        expect(shape(v.skillDesc), v.id).toBe(shape(SKILL_DESC[v.id]));
        expect(shape(v.aura), v.id).toBe(shape(GUARDIAN_AURA[v.id]));
      }
    }
    const nw = createDefense({ level: 'c1-05', seed: 1, noWaves: true, bonus: MAX_BONUS });
    nw.norms.offer = [...NORM_IDS];
    for (const c of normView(nw).offer!) expect(shape(c.good), c.id).toBe(shape(NORM_GOOD[c.id]));
    for (const kind of FACILITY_IDS) {
      const fw = createDefense({ level: 'c1-05', seed: 1, noWaves: true, bonus: MAX_BONUS });
      fw.budget = 1e6;
      expect(build(fw, 0, 0, kind).ok).toBe(true);
      for (const level of [1, 2, 3] as const) {
        expect(shape(siteOptions(fw, 0, 0)!.facility!.line), `${kind} ${level}`).toBe(shape(facilityLevelLine(kind, level)));
        if (level < 3) upgrade(fw, 0, 0);
      }
    }
  });

  it('눌러도 아무것도 바뀌지 않는 기술은 막는다', () => {
    const w = createDefense({ level: 'c4-01', seed: 1, noWaves: true, guardians: ['rescue', 'epi'] });
    expect(skillBlock(w, 'rescue')).toBe('noTarget'); // 신뢰가 가득하다
    w.trust -= 10;
    expect(skillBlock(w, 'rescue')).toBeNull();
    expect(skillBlock(w, 'epi')).toBe('noTarget'); // 주변에 위협이 없다
    spawnAtRegion(w, 'swarm', w.guardians[1].a);
    expect(skillBlock(w, 'epi')).toBeNull();

    const a = createDefense({ level: 'c2-01', seed: 1, noWaves: true, guardians: ['align'] });
    spawnAtRegion(a, 'swarm', a.guardians[0].a);
    expect(skillBlock(a, 'align')).toBe('noTarget'); // AI 위협만 멈춘다
    spawnAtRegion(a, 'deepfake', a.guardians[0].a);
    expect(skillBlock(a, 'align')).toBeNull();

    const n = createDefense({ level: 'c3-01', seed: 1, noWaves: true, guardians: ['neg'] });
    expect(skillBlock(n, 'neg')).toBe('noTarget');
    const d = spawnAtRegion(n, 'drones', n.guardians[0].a);
    expect(useSkill(n, 'neg').ok).toBe(true);
    expect(d.stun).toBeGreaterThan(0);
  });

  it('지은 시설의 사거리에 지구시스템 과학자의 주변 효과가 들어간다 (잠깐의 효과는 빼고)', () => {
    const w = createDefense({ level: 'c3-02', seed: 1, noWaves: true, guardians: ['earth', 'neg'] });
    w.budget = 1e6;
    const ri = w.guardians[0].a;
    build(w, ri, 0, 'respond');
    const range = (): number => siteViews(w).find((s) => s.ri === ri && s.site === 0)!.facility!.range;
    const r1 = FACILITIES.respond.levels[0].range;
    expect(range()).toBeCloseTo(r1 * (1 + GUARDIAN_FX.earthRange), 6);
    expect(useSkill(w, 'earth').ok).toBe(true); // 정밀 관측: 잠깐 늘어난 몫은 빼고 보여 준다
    expect(range()).toBeCloseTo(r1 * (1 + GUARDIAN_FX.earthRange), 6);
    w.guardians[0].away = 5;
    expect(range()).toBe(r1);
  });

  it('위협 · 수호자의 위치는 반올림하지 않는다 (보간이 계단지지 않게)', () => {
    const w = createDefense({ level: 'c1-01', seed: 1, noWaves: true });
    const e = spawnEnemy(w, 'swarm', 0, { d: 1.234 });
    const v = enemyViews(w, 0, true).find((x) => x.uid === e.uid)!;
    expect(v).toMatchObject(latLonOf(enemyVec(w, e, [0, 0, 0])));
    moveGuardian(w, 0, w.regions.length - 1);
    defTick(w);
    expect(guardianViews(w, 0)[0]).toMatchObject(latLonOf(guardianVec(w, w.guardians[0], [0, 0, 0])));
  });

  it('교차 확인을 쓰는 동안 시설이 오작동으로 멈추지 않는다', () => {
    const w = createDefense({ level: 'c3-03', seed: 3, noWaves: true, found: ['war_unknown_thing'], loadout: ['revealAlarm'] });
    w.budget = 1e6;
    const s = spotNear(w, 6);
    build(w, s.ri, s.si, 'respond');
    const e = spawnEnemy(w, 'falsealarm', 0, { leg: s.leg, d: s.d, hp: 1e6 });
    e.spd = 0;
    expect(playCard(w, 'revealAlarm').ok).toBe(true);
    const t = CARD_FX.revealTime(1);
    expect(w.fx.jamImmune).toBe(t);
    drainEvents(w);
    expect(ticks(w, Math.round(t / TICK) - 1).some((ev) => ev.type === 'jam')).toBe(false);
    expect(ticks(w, 70).some((ev) => ev.type === 'jam')).toBe(true);
  });
});
