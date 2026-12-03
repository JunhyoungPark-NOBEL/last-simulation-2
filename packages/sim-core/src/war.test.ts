import { describe, expect, it } from 'vitest';
import { content, eventText, familyHint, formatLog, resultLine, validateContent } from '@lr/content';
import type { CrisisState, PrepId, World } from './types';
import { choose, createWorld, purchase, step } from './engine';
import { judge } from './grade';
import { cloneWorld } from './util';
import { AUTO_RESPONSE, RUNG, WAR, controlEff, flashGate, warPairs, warUnique } from './war';

/** 전쟁 스테이지 하나로 세계를 만든다 */
function warWorld(stage = 'war-2', seed = 11, prep: PrepId = 'current'): World {
  const st = content.stages.find((s) => s.id === stage);
  if (!st) throw new Error(stage);
  return createWorld(content, { seed, prep, originId: st.origin, startRegion: st.region, family: 'war', stage });
}

/** n 틱 진행. 페트로프의 순간에는 침묵하고, 물러설 길은 지켜본다 */
function play(w: World, n: number): void {
  for (let i = 0; i < n && !w.ended; i++) {
    if (w.event) choose(w, content, w.event.kind === 'offramp' ? 'watch' : 'silent');
    step(w, content);
  }
}

/** 두 진영 사이에 위기를 손으로 놓는다 (keep 이 아니면 다른 위기는 지운다) */
function crisis(w: World, a: string, b: string, rung: number, keep = false): CrisisState {
  const st = w.war!;
  const ai = content.war.blocs.findIndex((x) => x.id === a);
  const bi = content.war.blocs.findIndex((x) => x.id === b);
  const pairs = warPairs(content);
  const p = pairs.findIndex(([x, y]) => (x === ai && y === bi) || (x === bi && y === ai));
  const fp = content.war.flashpoints.find((f) => (f.a === a && f.b === b) || (f.a === b && f.b === a));
  const k: CrisisState = {
    a: pairs[p][0],
    b: pairs[p][1],
    pair: p,
    region: fp ? fp.region : content.war.blocs[bi].regions[0],
    rung,
    heat: 0,
    started: w.tick,
    since: w.tick,
    peak: rung,
    src: [0, 0, 0, 0],
    cut: 0,
    spent: -1,
    until: -1,
    lim: -1,
  };
  st.crises = keep ? [...st.crises, k] : [k];
  return k;
}

/** 진영 순번 */
const blocIx = (id: string): number => content.war.blocs.findIndex((x) => x.id === id);

/** 긴장·의존·오경보를 걷어 낸 조용한 세계 */
function cool(w: World): void {
  const st = w.war!;
  st.tension = st.tension.map(() => 0);
  st.base = st.base.map(() => 0);
  for (const b of st.blocs) b.dep = 0;
  st.traits.falseAlarm = 0;
}

const meanFood = (w: World): number => w.regions.reduce((s, r) => s + r.pillars.food, 0) / w.regions.length;
const logged = (w: World, code: string): number => w.log.filter((e) => e.code === code).length;

describe('전쟁 — 결정성과 직렬화', () => {
  it('같은 시드와 같은 조작은 같은 세계를 만든다', () => {
    const a = warWorld('war-1', 5);
    const b = warWorld('war-1', 5);
    for (const w of [a, b]) for (const id of ['WA1', 'WF1', 'WP1']) expect(purchase(w, content, id)).toBe(true);
    play(a, 700);
    play(b, 700);
    expect(a.war!.count).toBeGreaterThan(0);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('세계는 JSON 으로 오가고, 되살린 세계는 같은 미래를 낸다', () => {
    const w = warWorld('war-2', 9);
    for (const id of ['WA1', 'WP1', 'WF1', 'WR1']) purchase(w, content, id);
    play(w, 400);
    const text = JSON.stringify(w);
    const back = JSON.parse(text) as World;
    expect(JSON.stringify(back)).toBe(text);
    const copy = cloneWorld(w);
    play(w, 300);
    play(back, 300);
    play(copy, 300);
    expect(JSON.stringify(back)).toBe(JSON.stringify(w));
    expect(JSON.stringify(copy)).toBe(JSON.stringify(w));
  });
});

describe('전쟁 — 확전 사다리', () => {
  it('긴장이 높고 양쪽이 기계에 기대면 위기가 사다리를 오른다', () => {
    const w = warWorld('war-2', 21);
    const st = w.war!;
    const k = crisis(w, 'west', 'north', 1);
    st.tension[k.pair] = 95;
    st.blocs[k.a].dep = 4.5;
    st.blocs[k.b].dep = 4.5;
    play(w, 150);
    expect(st.top).toBeGreaterThanOrEqual(RUNG.clash);
    expect(st.climbs.reduce((s, x) => s + x, 0)).toBeGreaterThanOrEqual(3);
  });

  it('열이 차면 그 틱에 바로 오르지만, 내려오려면 그 단에 머문 시간이 필요하다', () => {
    const w = warWorld('war-2', 4);
    cool(w);
    const k = crisis(w, 'west', 'north', RUNG.standoff);
    // 오르기: 열 100 → 다음 틱에 한 단
    k.heat = 150;
    step(w, content);
    expect(k.rung).toBe(RUNG.clash);
    // 내려오기: 열이 아무리 낮아도 머문 날이 모자라면 그대로다
    const t0 = w.tick;
    k.heat = -1000;
    step(w, content);
    expect(k.rung).toBe(RUNG.clash);
    let t = w.tick;
    while (k.rung === RUNG.clash && w.tick - t0 < 400) {
      step(w, content);
      t = w.tick;
    }
    expect(k.rung).toBe(RUNG.standoff);
    expect(t - t0).toBeGreaterThanOrEqual(WAR.dwell[RUNG.clash]);
  });

  it('식은 세계에서도 높은 단의 위기가 다 가라앉기까지는 여러 달이 걸린다', () => {
    const w = warWorld('war-2', 6);
    cool(w);
    const k = crisis(w, 'west', 'north', RUNG.signal);
    const t0 = w.tick;
    while (w.war!.crises.includes(k) && w.tick - t0 < 1000) step(w, content);
    const days = w.tick - t0;
    let minDays = 0;
    for (let r = 1; r <= RUNG.signal; r++) minDays += WAR.dwell[r];
    expect(w.war!.crises.includes(k)).toBe(false);
    expect(days).toBeGreaterThanOrEqual(minDays);
    expect(w.war!.falls).toBeGreaterThanOrEqual(RUNG.signal);
  });

  it('긴장 상한: 교전 위로는 단이 올라도 긴장이 더 쌓이지 않고, 이웃에서 번지는 긴장은 쌍마다 15까지다', () => {
    // 같은 쌍의 위기 단만 다른 세 세계: 하루 뒤의 긴장 = 목표 × tUp
    const after = (rung: number): number => {
      const w = warWorld('war-1', 8);
      cool(w);
      const k = crisis(w, 'west', 'north', rung);
      step(w, content);
      return w.war!.tension[k.pair];
    };
    expect(after(RUNG.clash)).toBeCloseTo(WAR.rungTension * WAR.rungTensionCap * WAR.tUp, 2);
    expect(after(RUNG.limited)).toBeCloseTo(after(RUNG.clash), 9);
    expect(after(RUNG.standoff)).toBeLessThan(after(RUNG.clash));
    // 동맹 연루(연쇄 참전): 서방·북방 쌍에 이웃 위기 둘이 번진다 (상한이 없으면 +40)
    const w = warWorld('war-2', 8);
    cool(w);
    crisis(w, 'west', 'east', RUNG.limited);
    crisis(w, 'north', 'south', RUNG.limited, true);
    const p = warPairs(content).findIndex(([x, y]) => x === blocIx('west') && y === blocIx('north'));
    step(w, content);
    expect(w.war!.tension[p]).toBeCloseTo(WAR.spillCap * WAR.tUp, 2);
  });

  it('확실한 보복: 큰 비축끼리 맞선 쌍은 핵 위협 단에서 덜 오르고, 선제공격 유인이 이것을 없앤다', () => {
    const heatAfter = (northArsenal: number, first: number): number => {
      const w = warWorld('war-2', 31);
      cool(w);
      const k = crisis(w, 'west', 'north', RUNG.signal);
      const st = w.war!;
      st.tension[k.pair] = 90;
      st.base[k.pair] = 90;
      st.blocs[k.a].dep = 4;
      st.blocs[k.b].dep = 4;
      st.blocs[k.b].arsenal = northArsenal;
      st.traits.deceive = 1;
      st.traits.first = first;
      step(w, content);
      return k.heat;
    };
    const secure = heatAfter(5600, 0);
    // 한쪽 비축이 작으면 확실한 보복이 없다 (의도·오인·자동은 같고 내려오는 힘만 다르다)
    expect(heatAfter(900, 0)).toBeGreaterThan(secure);
    expect(heatAfter(5600, 1)).toBeGreaterThan(heatAfter(900, 0));
  });
});

describe('전쟁 — 페트로프의 순간', () => {
  /** 걸러지지 않는 오경보를 매일 띄워 페트로프의 순간을 연다 */
  function petrovWorld(): World {
    const w = warWorld('war-2', 13);
    cool(w);
    const k = crisis(w, 'west', 'north', RUNG.clash);
    k.since = w.tick;
    const t = w.war!.traits;
    t.falseAlarm = 1000;
    t.blind = 5;
    w.insight = 20;
    for (let i = 0; i < 5 && !w.event; i++) step(w, content);
    return w;
  }

  it('판을 멈추고, 세 선택 모두 사건을 풀어 판을 다시 움직인다', () => {
    const w = petrovWorld();
    expect(w.event?.kind).toBe('petrov');
    expect(w.event!.choices.map((c) => c.id).sort()).toEqual(['confirm', 'cut', 'silent']);
    const tick = w.tick;
    step(w, content);
    expect(w.tick).toBe(tick);
    expect(choose(w, content, 'nonsense')).toBe(false);
    expect(w.event).not.toBeNull();
    for (const id of ['confirm', 'silent', 'cut']) {
      const v = cloneWorld(w);
      const spent = v.insightSpent;
      const cost = v.event!.choices.find((c) => c.id === id)!.cost ?? 0;
      expect(choose(v, content, id)).toBe(true);
      expect(v.event).toBeNull();
      expect(v.insightSpent).toBe(spent + cost);
      expect(logged(v, 'warPetrovResult')).toBe(1);
      v.war!.traits.falseAlarm = 0;
      step(v, content);
      expect(v.tick).toBe(tick + 1);
    }
  });

  it('통찰이 모자라면 비싼 선택은 고를 수 없다', () => {
    const w = petrovWorld();
    w.insight = 0;
    expect(choose(w, content, 'confirm')).toBe(false);
    expect(w.event).not.toBeNull();
    expect(choose(w, content, 'silent')).toBe(true);
  });

  it('선택마다 대가가 다르다', () => {
    const w = petrovWorld();
    const st0 = w.war!;
    const k0 = st0.crises[0];
    st0.blocs[k0.a].dep = 3;
    st0.blocs[k0.b].dep = 3;
    const both =(v: World, f: (b: { dep: number; base: number }) => number): number[] =>
      [v.war!.blocs[k0.a], v.war!.blocs[k0.b]].map(f);
    /** 지휘부가 믿을 확률을 0 이나 1 로 고정하고 고른다 */
    const pick = (id: string, p: number): World => {
      const v = cloneWorld(w);
      const key = id === 'confirm' ? 'pConfirm' : id === 'silent' ? 'pSilent' : 'pCut';
      v.event!.args[key] = p;
      choose(v, content, id);
      return v;
    };
    // 거짓으로 드러난 보고: 열은 그대로, 군 AI 의존 −0.25, 통제의 바탕 +0.1, 종말 시계 +3
    const confirm = pick('confirm', 0);
    expect(confirm.war!.crises[0].heat).toBeCloseTo(k0.heat, 9);
    expect(both(confirm, (b) => b.dep)).toEqual(both(w, (b) => b.dep - 0.25));
    expect(both(confirm, (b) => b.base)).toEqual(both(w, (b) => Math.min(3, b.base + 0.1)));
    expect(confirm.exposure).toBeCloseTo(w.exposure + 3, 9);
    // 침묵했는데 믿었다: 한 단 오르고 통제의 바탕 −0.3 / 의심했다: 열 −20, 통제의 바탕 +0.15
    const believed = pick('silent', 1);
    expect(believed.war!.crises[0].rung).toBe(k0.rung + 1);
    expect(both(believed, (b) => b.base)).toEqual(both(w, (b) => Math.max(0, b.base - 0.3)));
    const doubted = pick('silent', 0);
    expect(doubted.war!.crises[0].heat).toBeCloseTo(k0.heat - 20, 9);
    expect(both(doubted, (b) => b.base)).toEqual(both(w, (b) => Math.min(3, b.base + 0.15)));
    // 핫라인 끊기: 30일, 종말 시계 바로 +5, 의심해도 열은 그대로
    const cut = pick('cut', 0);
    expect(cut.war!.crises[0].cut).toBe(WAR.petrovCut);
    expect(cut.war!.crises[0].heat).toBeCloseTo(k0.heat, 9);
    expect(cut.exposure).toBeCloseTo(w.exposure + WAR.petrovCutClock, 9);
  });

  it('일지에는 고른 답이 먼저, 판단과 그 결과(확전)가 뒤에 적힌다', () => {
    const w = petrovWorld();
    const n0 = w.log.length;
    w.event!.args.pSilent = 1;
    expect(choose(w, content, 'silent')).toBe(true);
    const fresh = w.log.slice(n0);
    expect(fresh.map((e) => e.code).slice(0, 2)).toEqual(['choice', 'warPetrovResult']);
    const up = fresh.findIndex((e) => e.code === 'warUp');
    expect(up).toBeGreaterThan(1);
    // 판단 줄이 미리 적은 단은 실제로 오른 단과 같다
    expect(fresh[1].args.rung).toBe(fresh[up].args.rung);
  });
});

describe('전쟁 — 물러설 길', () => {
  /** 작은 비축이 낀 쌍(확실한 보복 없음)의 위기를 교전에서 핵 위협으로 밀어 올린다 */
  function offrampWorld(): { w: World; k: CrisisState } {
    const w = warWorld('war-2', 37);
    cool(w);
    const k = crisis(w, 'west', 'east', RUNG.clash);
    w.insight = 20;
    k.heat = 150;
    step(w, content);
    return { w, k };
  }

  it('위기가 처음 핵 위협 단에 오르면 판이 멈추고 비밀 협상이 열린다', () => {
    const { w, k } = offrampWorld();
    expect(k.rung).toBe(RUNG.signal);
    expect(w.event?.kind).toBe('offramp');
    expect(w.event!.choices.map((c) => c.id)).toEqual(['watch', 'hard', 'leak']);
    expect(eventText(content, w, w.event!).title).toBe('물러설 길');
    const tick = w.tick;
    step(w, content);
    expect(w.tick).toBe(tick);
    expect(choose(w, content, 'silent')).toBe(false);
    expect(w.war!.offramp).toBe(1);
  });

  it('지켜보면 타결될 수 있고, 강경안은 확전 압력을, 흘리기는 핫라인 단절을 남긴다', () => {
    const { w, k } = offrampWorld();
    const st = w.war!;
    const T0 = st.tension[k.pair];
    const pick = (id: string, pDeal: number): World => {
      const v = cloneWorld(w);
      v.event!.args.pDeal = pDeal;
      expect(choose(v, content, id)).toBe(true);
      expect(v.event).toBeNull();
      return v;
    };
    // 타결: 교전 단으로 내려오고 긴장 −10, 진행 중인 인류 프로젝트가 교훈을 얻는다
    const active = w.projects.filter((p) => p.status === 'active').map((p) => p.id);
    const deal = pick('watch', 1);
    expect(deal.war!.crises[0].rung).toBe(RUNG.clash);
    expect(deal.war!.falls).toBe(st.falls + 1);
    expect(deal.war!.tension[k.pair]).toBeCloseTo(Math.max(0, T0 - 10), 9);
    for (const id of active) {
      const a = w.projects.find((p) => p.id === id)!;
      const b = deal.projects.find((p) => p.id === id)!;
      expect(b.progress).toBeCloseTo(a.progress + WAR.lesson * a.need, 9);
    }
    const fail = pick('watch', 0);
    expect(fail.war!.crises[0].rung).toBe(RUNG.signal);
    // 강경안 (◆2): 오인의 확전 압력 +30
    const hard = pick('hard', 1);
    expect(hard.insightSpent).toBe(w.insightSpent + 2);
    expect(hard.war!.crises[0].rung).toBe(RUNG.signal);
    expect(hard.war!.crises[0].heat).toBeCloseTo(k.heat + WAR.offrampHard, 9);
    expect(hard.war!.crises[0].src[2]).toBeCloseTo(k.src[2] + WAR.offrampHard, 9);
    // 흘리기 (◆1): 깨지면 30일 핫라인 단절, 아니면 지켜보기처럼 끝난다 (여기서는 타결 확률 0)
    const leak = pick('leak', 0);
    const r = leak.log.filter((e) => e.code === 'warOfframpResult').map((e) => e.args.result)[0];
    expect(['leak', 'fail']).toContain(r);
    if (r === 'leak') expect(leak.war!.crises[0].cut).toBe(WAR.offrampCut);
    expect(leak.war!.crises[0].rung).toBe(RUNG.signal);
  });

  it('한 판에 두 번까지, 서로 120일 넘게, 페트로프의 순간과 60일 넘게 떨어져 열린다', () => {
    const { w, k } = offrampWorld();
    choose(w, content, 'watch');
    const st = w.war!;
    // 같은 위기가 내려갔다 다시 올라도 처음이 아니면 열리지 않는다 (간격이 넉넉해도)
    k.rung = RUNG.clash;
    st.offrampAt = w.tick - 10 * WAR.petrovGap;
    k.heat = 150;
    step(w, content);
    expect(k.rung).toBe(RUNG.signal);
    expect(w.event).toBeNull();
    // 처음 오른 위기라도, 120일이 지났어도, 페트로프의 순간이 막 있었으면 열리지 않는다
    k.rung = RUNG.clash;
    k.peak = RUNG.clash;
    st.offrampAt = w.tick - WAR.petrovGap;
    st.petrovAt = w.tick;
    k.heat = 150;
    step(w, content);
    expect(w.event).toBeNull();
    // 둘 다 떨어져 있으면 두 번째가 열리고, 그 뒤로는 열리지 않는다
    k.rung = RUNG.clash;
    k.peak = RUNG.clash;
    st.offrampAt = w.tick - WAR.petrovGap;
    st.petrovAt = w.tick - WAR.offrampApart;
    k.heat = 150;
    step(w, content);
    expect(w.event?.kind).toBe('offramp');
    choose(w, content, 'watch');
    k.rung = RUNG.clash;
    k.peak = RUNG.clash;
    st.offrampAt = w.tick - 10 * WAR.petrovGap;
    k.heat = 150;
    step(w, content);
    expect(w.event).toBeNull();
    expect(st.offramp).toBe(WAR.offrampMax);
  });
});

describe('전쟁 — 인간 통제', () => {
  it("결정 시간 단축까지 친 실제 확인이 0.9 아래면 '형식적 승인'을 발견한다", () => {
    const w = warWorld('war-1', 41);
    cool(w);
    const st = w.war!;
    for (const b of st.blocs) {
      b.control = 1.5;
      b.base = 1.5;
    }
    step(w, content);
    expect(w.found['war_rubber']).toBeUndefined();
    st.traits.haste = 1;
    expect(controlEff(st.blocs[0], st.traits)).toBeLessThan(WAR.rubber);
    step(w, content);
    expect(w.found['war_rubber']).toBeDefined();
  });
});

describe('전쟁 — 섬광 전쟁', () => {
  function flashWorld(depB: number, flash: number): { w: World; k: CrisisState } {
    const w = warWorld('war-2', 17);
    cool(w);
    const k = crisis(w, 'west', 'north', RUNG.crisis);
    w.war!.traits.flash = flash;
    w.war!.blocs[k.a].dep = 5;
    w.war!.blocs[k.b].dep = depB;
    return { w, k };
  }

  /** 열을 채워 세 번 오르게 하고, 한 번에 한 단씩만 올랐는지 본다 */
  function stepsOneByOne(w: World, k: CrisisState): void {
    for (let i = 0; i < 3; i++) {
      const r = k.rung;
      k.heat = 150;
      step(w, content);
      expect(k.rung).toBe(r + 1);
    }
    expect(logged(w, 'warFlash')).toBe(0);
  }

  it('자동 반격이 없으면 한쪽이라도 자동 대응 단계 아래일 때 한 번에 한 단씩만 오른다', () => {
    const { w, k } = flashWorld(AUTO_RESPONSE - 0.5, 0);
    expect(flashGate(w.war!.traits)).toBe(AUTO_RESPONSE);
    stepsOneByOne(w, k);
  });

  it("자동 반격이 있으면 문턱이 '작전 계획'으로 내려간다", () => {
    const below = flashWorld(WAR.flashGate - 0.5, 8);
    expect(flashGate(below.w.war!.traits)).toBe(WAR.flashGate);
    stepsOneByOne(below.w, below.k);
    // flash 8 이면 확률이 1 을 넘는다: 양쪽이 문턱 위면 반드시 섬광 전쟁
    const { w, k } = flashWorld(WAR.flashGate + 0.5, 8);
    k.heat = 150;
    step(w, content);
    expect(k.rung).toBeGreaterThanOrEqual(RUNG.crisis + 2);
    expect(logged(w, 'warFlash')).toBe(1);
    expect(w.war!.climbs[3]).toBeGreaterThanOrEqual(1);
  });

  it('자동 반격을 얻는 즉시 가장 뜨거운 위기의 두 진영이 의존도 +1', () => {
    const w = warWorld('war-2', 19);
    cool(w);
    const k = crisis(w, 'west', 'east', RUNG.standoff);
    const st = w.war!;
    st.blocs[k.a].dep = 2.5;
    st.blocs[k.b].dep = 4.6;
    const before = st.blocs.map((b) => b.dep);
    w.insight = 100;
    for (const id of ['WA1', 'WA3', 'WA6']) expect(purchase(w, content, id)).toBe(true);
    expect(st.blocs[k.a].dep).toBeCloseTo(3.5, 9);
    expect(st.blocs[k.b].dep).toBe(5);
    for (let i = 0; i < st.blocs.length; i++) if (i !== k.a && i !== k.b) expect(st.blocs[i].dep).toBe(before[i]);
    expect(flashGate(st.traits)).toBe(WAR.flashGate);
    expect(logged(w, 'warRetaliate')).toBe(1);
  });

  it('자동 반격은 전면 핵전쟁을 치른 진영의 위기를 건너뛰고 아직 싸우는 쌍에 쓰인다', () => {
    const w = warWorld('war-2', 43);
    cool(w);
    const k = crisis(w, 'west', 'north', RUNG.limited);
    k.lim = w.tick;
    crisis(w, 'west', 'east', RUNG.signal, true);
    const fresh = crisis(w, 'east', 'south', RUNG.standoff, true);
    k.heat = 150;
    step(w, content);
    const st = w.war!;
    expect(st.spentBloc[blocIx('west')]).toBe(true);
    const before = st.blocs.map((b) => b.dep);
    w.insight = 100;
    for (const id of ['WA1', 'WA3', 'WA6']) expect(purchase(w, content, id)).toBe(true);
    // 서방·동방 위기(남은 날 동안 타오르는 위기)가 더 높아도 동방·남방 쌍이 받는다
    for (let i = 0; i < st.blocs.length; i++) {
      const hit = i === fresh.a || i === fresh.b;
      expect(st.blocs[i].dep, String(i)).toBeCloseTo(hit ? Math.min(5, before[i] + 1) : before[i], 9);
    }
  });

  it('서킷 브레이커가 생기면 카산드라는 섬광 전쟁을 예고하지 않는다', () => {
    const w = warWorld('war-2', 47);
    cool(w);
    const k = crisis(w, 'west', 'north', RUNG.crisis);
    w.war!.blocs[k.a].dep = 5;
    w.war!.blocs[k.b].dep = 5;
    expect(familyHint(content, w) ?? '').toContain('두세 단');
    w.projects.find((p) => p.id === 'w_breaker')!.status = 'done';
    expect(familyHint(content, w) ?? '').not.toContain('두세 단');
  });
});

describe('전쟁 — 위기 종료의 교훈', () => {
  /** 대치까지 올랐던 위기를 마찰 단에서 끝낸다 */
  function calmed(allDone: boolean): string {
    const w = warWorld('war-2', 53);
    cool(w);
    if (allDone) for (const p of w.projects) p.status = 'done';
    const k = crisis(w, 'west', 'north', RUNG.friction);
    k.peak = RUNG.standoff;
    k.since = w.tick - 100;
    k.heat = -1000;
    step(w, content);
    const e = w.log.find((x) => x.code === 'warCalm');
    expect(e).toBeDefined();
    return formatLog(content, e!, 'war');
  }

  it('앞당길 인류 프로젝트가 남아 있을 때만 일지에 교훈을 적는다', () => {
    expect(calmed(false)).toContain('인류 대응이 앞당겨졌습니다');
    expect(calmed(true)).not.toContain('인류 대응');
  });
});

describe('전쟁 — 핵 사용과 겨울', () => {
  it('제한 핵 사용과 전면 교환이 그을음을 남기고, 겨울이 식량을 무너뜨린다', () => {
    const w = warWorld('war-2', 23);
    cool(w);
    const k = crisis(w, 'west', 'north', RUNG.signal);
    const food0 = meanFood(w);
    k.heat = 150;
    step(w, content);
    expect(k.rung).toBe(RUNG.limited);
    expect(w.war!.strikes).toBeGreaterThan(0);
    expect(w.nuke.soot).toBeGreaterThan(0);
    expect(logged(w, 'warLimited')).toBe(1);
    const sootLimited = w.nuke.soot;
    k.heat = 150;
    step(w, content);
    expect(k.rung).toBe(RUNG.exchange);
    expect(w.war!.exchanged).toBe(true);
    expect(w.nuke.soot).toBeGreaterThan(sootLimited * 5);
    expect(w.nuke.soot).toBeLessThanOrEqual(WAR.sootCap);
    play(w, 365);
    expect(w.nuke.winter).toBeGreaterThan(0.2);
    expect(meanFood(w)).toBeLessThan(food0 - 20);
    expect(w.found['war_winter']).toBeDefined();
    // 전면 교환을 치른 두 진영이 낀 쌍에는 새 위기가 서지 않는다
    const spent = [blocIx('west'), blocIx('north')];
    expect(w.war!.spentBloc.filter((x) => x).length).toBe(2);
    for (const x of w.war!.crises) {
      if (spent.includes(x.a) || spent.includes(x.b)) expect(x.spent, x.region).toBeGreaterThanOrEqual(0);
    }
  });

  it('전면 핵전쟁을 치른 두 진영만 멈춘다: 핵 위협 위의 얽힌 위기는 두 달 더 타오르고, 남의 위기는 그대로다', () => {
    const w = warWorld('war-2', 29);
    cool(w);
    const k = crisis(w, 'west', 'north', RUNG.limited);
    k.lim = w.tick;
    const hot = crisis(w, 'west', 'east', RUNG.signal, true);
    const low = crisis(w, 'north', 'south', RUNG.standoff, true);
    const other = crisis(w, 'east', 'south', RUNG.crisis, true);
    k.heat = 150;
    step(w, content);
    const st = w.war!;
    expect(k.rung).toBe(RUNG.exchange);
    expect(st.exchanged).toBe(true);
    expect(st.spentBloc[blocIx('west')] && st.spentBloc[blocIx('north')]).toBe(true);
    expect(st.spentBloc[blocIx('east')] || st.spentBloc[blocIx('south')]).toBe(false);
    expect(k.spent).toBeGreaterThanOrEqual(0);
    expect(low.spent).toBeGreaterThanOrEqual(0);
    expect(hot.spent).toBe(-1);
    expect(hot.until).toBe(w.tick + WAR.afterDays);
    expect(other.spent).toBe(-1);
    expect(other.until).toBe(-1);
    expect(w.log.find((e) => e.code === 'warExchange')?.args.live).toBe(1);
    // 남은 날이 다 되면 얽힌 위기도 꺼진다. 남의 위기는 끝까지 그대로 살아 있다
    for (let i = 0; i < WAR.afterDays && !w.event; i++) step(w, content);
    expect(hot.spent).toBeGreaterThanOrEqual(0);
    expect(hot.until).toBe(-1);
    if (st.crises.includes(other)) expect(other.spent).toBe(-1);
  });
});

describe('전쟁 — 평화', () => {
  it('위기 없이 긴장이 낮은 날이 이어지면 평화로 끝난다', () => {
    const w = warWorld('war-5', 3);
    cool(w);
    w.war!.crises = [];
    play(w, 1825);
    expect(w.ended?.reason).toBe('peace');
    expect(w.ended!.tick).toBeGreaterThanOrEqual(WAR.peaceMin);
    expect(judge(w, content).cleared).toBe(false);
  });
});

describe('전쟁 — 고유 점수 "아무도 원치 않음"', () => {
  it('의도가 아닌 오름의 몫을 재고, 핵이 쓰였으면 승인 기록을 남긴다', () => {
    const w = warWorld('war-1', 2);
    const st = w.war!;
    st.climbs = [1, 1, 1, 1];
    expect(warUnique(w).k).toBeCloseTo(0.75);
    expect(warUnique(w).note).toBe('75%');
    const part = judge(w, content).parts.find((p) => p.key === 'unique');
    expect(part?.value).toBe(1500);
    st.strikes = 2;
    st.approvers = 0;
    // 점수 줄의 근거는 핵이 쓰여도 몫이다. 승인 기록은 결과 화면의 카산드라 한 줄이 적는다
    expect(warUnique(w).note).toBe('75%');
    expect(resultLine(w, judge(w, content))).toBe('발사 승인 기록: 인간 0명.');
    st.climbs = [0, 0, 0, 0];
    expect(warUnique(w).k).toBe(0);
  });
});

describe('전쟁 — 콘텐츠', () => {
  it('검증을 통과한다', () => {
    expect(validateContent(content)).toEqual([]);
  });

  it('노드는 28~36개이고, 모두 현실 근거를 달고, 선행 노드는 바로 왼쪽 열에 있다', () => {
    const nodes = content.war.nodes.filter((n) => !n.isOrigin && n.branch !== 'research');
    expect(content.war.nodes.filter(n => n.branch === 'research')).toHaveLength(3);
    expect(nodes.length).toBeGreaterThanOrEqual(28);
    expect(nodes.length).toBeLessThanOrEqual(36);
    const pos = new Map(content.war.nodes.map((n) => [n.id, n.pos]));
    const cells = new Set<string>();
    for (const n of content.war.nodes) {
      expect(cells.has(n.pos.join(',')), n.id).toBe(false);
      cells.add(n.pos.join(','));
      if (n.isOrigin) continue;
      expect(n.reality, n.id).toBeTruthy();
      expect((n.basis ?? '').length, n.id).toBeGreaterThan(10);
      for (const r of n.requires ?? []) expect(n.pos[0] - pos.get(r)![0], `${r}→${n.id}`).toBe(1);
    }
  });

  it('엔진이 주는 발견은 모두 정의돼 있고, 살아남기의 방어를 예고한다', () => {
    const ids = [
      'war_tension', 'war_crisis', 'war_standoff', 'war_clash', 'war_signal', 'war_limited', 'war_exchange',
      'war_strike', 'war_false', 'war_mis', 'war_auto', 'war_flash', 'war_reliance', 'war_rubber', 'war_petrov',
      'war_spill', 'war_blockade', 'war_grid', 'war_winter', 'war_famine',
    ];
    const defs = new Map(content.discoveries.map((d) => [d.id, d]));
    for (const id of ids) {
      expect(defs.has(id), id).toBe(true);
      expect(defs.get(id)!.defense, id).toBeTruthy();
    }
    expect(content.discoveries.filter((d) => d.id.startsWith('war_')).length).toBeGreaterThanOrEqual(12);
  });

  it('인류 프로젝트 8개와 스테이지 6개가 있고, 스테이지 설명은 한 줄에 들어간다', () => {
    expect(content.war.projects.length).toBe(8);
    const stages = content.stages.filter((s) => s.family === 'war');
    expect(stages.map((s) => s.id)).toEqual(['war-1', 'war-2', 'war-3', 'war-4', 'war-5', 'war-6']);
    for (const s of stages) expect([...s.concept].length, s.id).toBeLessThanOrEqual(40);
  });
});
