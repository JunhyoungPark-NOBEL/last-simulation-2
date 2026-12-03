import { describe, expect, it } from 'vitest';
import { content } from '@lr/content';
import {
  BT,
  CARDS,
  CLASSES,
  FACILITIES,
  RESEARCH,
  ST,
  botCampaign,
  botFight,
  botYear,
  build,
  canBuild,
  canResearch,
  canUse,
  cardAt,
  concludeCrisis,
  createCrisis,
  createEarth,
  doResearch,
  endRound,
  incoming,
  isRemote,
  layers,
  nextYear,
  passYear,
  recruit,
  risk,
  setTeam,
  slots,
  syncKnowledge,
  useSkill,
} from './index';
import type { Earth, Knowledge } from './index';

const NONE: Knowledge = { found: [], nodes: [], runs: 0 };
const ALL: Knowledge = {
  found: [...new Set(RESEARCH.map((r) => r.need.disc).filter((x): x is string => !!x))],
  nodes: [...new Set([...CARDS.map((k) => k.node), ...RESEARCH.map((r) => r.need.node).filter((x): x is string => !!x)])],
  runs: 10,
};
const idx = (id: string): number => content.regions.findIndex((r) => r.id === id);

describe('자료', () => {
  it('전개 카드와 연구의 열쇠는 실제 특성·취약점을 가리킨다', () => {
    const nodes = new Set(content.bio.nodes.map((n) => n.id));
    const discs = new Set(content.discoveries.map((d) => d.id));
    for (const k of CARDS) expect(nodes.has(k.node), k.node).toBe(true);
    for (const r of RESEARCH) {
      if (r.need.node) expect(nodes.has(r.need.node), r.id).toBe(true);
      if (r.need.disc) expect(discs.has(r.need.disc), r.id).toBe(true);
    }
  });

  it('id 가 겹치지 않고, 국면마다 낼 카드가 모자라지 않는다', () => {
    for (const list of [FACILITIES, RESEARCH, CLASSES]) {
      const ids = list.map((x) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    for (const scenario of ['natural', 'leak', 'engineered'] as const) {
      for (let ph = 1; ph <= 3; ph++) {
        const n = CARDS.filter((k) => k.phase === ph && (!k.only || k.only === scenario)).length;
        expect(n).toBeGreaterThanOrEqual(BT.phases[ph - 1]);
      }
    }
    expect(BT.phases.reduce((a, b) => a + b, 0)).toBe(BT.rounds);
  });

  it('역병 갈래의 모든 취약점에 대응하는 방어 연구가 있다', () => {
    // 이 연구 목록은 1판(역병 갈래)의 것이다. 반역(ai_)·전쟁(war_) 취약점은 2판의 방어선 카드가 받는다
    const needs = new Set(RESEARCH.map((r) => r.need.disc));
    for (const d of content.discoveries.filter((x) => !/^(ai|war)_/.test(x.id))) expect(needs.has(d.id), d.id).toBe(true);
  });

  it('직군마다 기술이 셋이고, 처음 세 사람만으로 다섯 계통을 모두 쓸 수 있다', () => {
    for (const k of CLASSES) expect(k.skills.length).toBe(3);
    const fam = new Set(CLASSES.filter((k) => ['epi', 'comm', 'rescue'].includes(k.id)).flatMap((k) => k.skills.map((s) => s.family)));
    expect(fam.size).toBe(5);
  });
});

describe('지구', () => {
  it('시작할 때 세기 멸망 확률은 여섯에 하나 안팎이다', () => {
    const e = createEarth(content, 1, NONE);
    expect(e.risk0).toBeGreaterThan(0.12);
    expect(e.risk0).toBeLessThan(0.22);
  });

  it('시설은 자리·예산·행동이 있어야 짓고, 층 점수를 올린다', () => {
    const e = createEarth(content, 1, NONE);
    const i = idx('eu_w');
    const before = layers(e, content).detect.pts;
    expect(build(e, content, i, 'watch')).toBe(true);
    expect(layers(e, content).detect.pts).toBeGreaterThan(before);
    expect(e.actions).toBe(ST.actions - 1);
    expect(e.budget).toBe(ST.start.budget - 6);
    // 외딴 피난처는 외딴 권역에만
    expect(isRemote(content.regions[i])).toBe(false);
    expect(canBuild(e, content, i, 'haven')).toBe('remote');
    // 예산이 모자라면 못 짓는다
    e.budget = 0;
    expect(canBuild(e, content, i, 'watch')).toBe('budget');
    // 자리가 다 차면 못 짓는다
    e.budget = 999;
    e.actions = 99;
    for (let k = e.regions[i].fac.length; k < slots(content.regions[i]); k++) expect(build(e, content, i, 'stock')).toBe(true);
    expect(canBuild(e, content, i, 'stock')).toBe('full');
  });

  it('같은 권역에 같은 시설을 거듭 지으면 덜 오르고, 흉터가 있으면 더 덜 오른다', () => {
    const e = createEarth(content, 1, NONE);
    e.budget = 999;
    e.actions = 99;
    const i = idx('ea_c');
    const p0 = layers(e, content).detect.pts;
    build(e, content, i, 'watch');
    const p1 = layers(e, content).detect.pts;
    build(e, content, i, 'watch');
    const p2 = layers(e, content).detect.pts;
    expect(p2 - p1).toBeLessThan(p1 - p0);
    e.regions[i].scar = 2;
    expect(layers(e, content).detect.pts).toBeLessThan(p2);
  });

  it('방어 연구는 리허설에서 찾은 취약점이 있어야 열린다', () => {
    const e = createEarth(content, 1, NONE);
    e.science = 99;
    expect(canResearch(e, 'r_sewage')).toBe('locked');
    const r = syncKnowledge(e, { found: ['stealth_1m'], nodes: ['O1'], runs: 2 });
    expect(r.unlocked).toBe(2);
    expect(r.xp).toBe(2 * ST.xp.run);
    expect(canResearch(e, 'r_sewage')).toBeNull();
    const before = risk(e, content).century;
    expect(doResearch(e, 'r_sewage')).toBe(true);
    expect(risk(e, content).century).toBeLessThan(before);
    expect(canResearch(e, 'r_sewage')).toBe('done');
    // 같은 기록을 다시 받아도 경험치를 또 주지 않는다
    expect(syncKnowledge(e, { found: ['stealth_1m'], nodes: ['O1'], runs: 2 }).xp).toBe(0);
  });

  it('조용한 해에는 신뢰가 깎이고(예방의 역설), 기념비가 그것을 줄인다', () => {
    const quietYear = (memorials: number): number => {
      const e = createEarth(content, 3, NONE);
      e.budget = 99;
      for (let k = 0; k < memorials; k++) {
        e.actions = 1;
        build(e, content, k, 'memorial');
      }
      const t = e.trust;
      for (let guard = 0; guard < 400; guard++) {
        const probe = JSON.parse(JSON.stringify(e)) as Earth;
        probe.rng = e.rng + guard * 7919;
        if (passYear(probe, content) === 'quiet') return probe.trust - t;
      }
      throw new Error('조용한 해를 만들지 못했습니다');
    };
    const bare = quietYear(0);
    expect(bare).toBeLessThan(0);
    expect(quietYear(2)).toBeGreaterThan(bare);
  });

  it('수호자는 직군마다 한 명만 영입한다', () => {
    const e = createEarth(content, 1, NONE);
    expect(recruit(e, 'epi')).toBe(false);
    expect(recruit(e, 'align')).toBe(true);
    expect(recruit(e, 'align')).toBe(false);
    expect(e.guardians.length).toBe(4);
  });
});

describe('위기 조우', () => {
  const fight = (known: Knowledge, seed = 5): Earth => {
    const e = createEarth(content, seed, known);
    createCrisis(e, content);
    setTeam(e, ['epi', 'comm', 'rescue']);
    return e;
  };

  it('리허설에서 써 본 특성의 전개 카드는 처음부터 보인다', () => {
    expect(fight(NONE).crisis!.deck.every((k) => !k.open)).toBe(true);
    expect(fight(ALL).crisis!.deck.every((k) => k.open)).toBe(true);
    expect(fight(NONE).crisis!.deck.length).toBe(BT.rounds);
  });

  it('가려진 전개는 기세가 더 오르고, 탐지가 그것을 밝힌다', () => {
    const e = fight(NONE);
    const cr = e.crisis!;
    cr.deck[0] = { node: 'S1', open: false };
    const hidden = incoming(cr).push;
    expect(useSkill(e, 'epi', 'read')).toBe(true);
    expect(cardAt(cr, 1)!.open).toBe(true);
    expect(incoming(cr).push).toBeLessThan(hidden);
    // 같은 기술은 한 라운드에 한 번만
    expect(canUse(e, 'epi', 'read')).toBe('used');
    expect(cr.ap).toBe(BT.ap - 1);
  });

  it('봉쇄는 기세를 막고, 협조가 높을수록 잘 막는다', () => {
    const low = fight(ALL);
    low.crisis!.coop = 20;
    useSkill(low, 'rescue', 'order');
    const high = fight(ALL);
    high.crisis!.coop = 90;
    useSkill(high, 'rescue', 'order');
    expect(high.crisis!.block).toBeGreaterThan(low.crisis!.block);
    const before = high.crisis!.momentum;
    const gain = incoming(high.crisis!).gain;
    endRound(high);
    expect(high.crisis!.momentum).toBeCloseTo(Math.min(100, before + gain), 6);
  });

  it('보이는 전개의 특수 효과는 맞는 계통으로 막는다', () => {
    const hit = fight(ALL);
    hit.crisis!.deck[0] = { node: 'C4', open: true };
    const c0 = hit.crisis!.coop;
    endRound(hit);
    expect(hit.crisis!.coop).toBeLessThan(c0);

    const stop = fight(ALL);
    stop.crisis!.deck[0] = { node: 'C4', open: true };
    useSkill(stop, 'comm', 'brief');
    const c1 = stop.crisis!.coop;
    endRound(stop);
    expect(stop.crisis!.coop).toBe(c1);
  });

  it('해결 프로젝트를 끝내면 이기고, 기세가 가득 차면 참사다', () => {
    const win = fight(ALL);
    win.crisis!.project = win.crisis!.goal - 1;
    useSkill(win, 'epi', 'vaccine');
    expect(win.crisis!.stage).toBe('done');
    expect(win.crisis!.outcome).toBe('perfect');
    concludeCrisis(win, content);
    expect(win.phase).toBe('report');
    expect(win.report!.outcome).toBe('perfect');
    expect(win.trust).toBeGreaterThan(ST.start.trust);
    nextYear(win, content);
    expect(win.phase).toBe('plan');
    expect(win.crisis).toBeNull();

    const lose = fight(NONE);
    lose.crisis!.momentum = 99.5;
    endRound(lose);
    expect(lose.crisis!.outcome).toBe('disaster');
    concludeCrisis(lose, content);
    expect(lose.crisis!.grade).not.toBeNull();
    expect(['report', 'ended']).toContain(lose.phase);
  });

  it('봇은 첫 위기(1단계)를 처음 세 사람으로 막아 낸다', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const e = createEarth(content, seed, NONE);
      createCrisis(e, content);
      botFight(e, content);
      expect(['perfect', 'held'], `seed ${seed}`).toContain(e.report?.outcome);
    }
  });
});

describe('한 판 전체', () => {
  it('같은 시드와 같은 조작은 같은 결과를 낸다', () => {
    const a = botCampaign(createEarth(content, 7, ALL), content);
    const b = botCampaign(createEarth(content, 7, ALL), content);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    const c = botCampaign(createEarth(content, 8, ALL), content);
    expect(JSON.stringify(c)).not.toBe(JSON.stringify(a));
  });

  it('저장했다 불러와도 이어서 같은 결과를 낸다', () => {
    const whole = botCampaign(createEarth(content, 11, ALL), content);
    let e = createEarth(content, 11, ALL);
    for (let guard = 0; guard < 400 && e.phase !== 'ended'; guard++) {
      botYear(e, content);
      // 몇 해마다 JSON 으로 왕복한다 (저장 → 불러오기)
      if (e.year % 7 === 0) e = JSON.parse(JSON.stringify(e)) as Earth;
    }
    expect(JSON.stringify(e)).toBe(JSON.stringify(whole));
  });

  it('끝까지 가면 엔딩이 정해지고, 리허설을 많이 해 본 지구가 더 안전하다', () => {
    let none = 0;
    let all = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const a = botCampaign(createEarth(content, seed, NONE), content);
      const b = botCampaign(createEarth(content, seed, ALL), content);
      expect(a.phase).toBe('ended');
      expect(a.ending).not.toBeNull();
      expect(a.year).toBeLessThanOrEqual(ST.endYear);
      if (a.ending !== 'extinct') none += risk(a, content).century;
      else none += 1;
      all += b.ending === 'extinct' ? 1 : risk(b, content).century;
    }
    expect(all).toBeLessThan(none);
  });
});
