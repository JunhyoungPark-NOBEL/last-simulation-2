import { describe, expect, it } from 'vitest';
import {
  FACILITY_MODELS, build, checkpointDistance, chooseCombatUpgrade, combatCard, createDefense, ctxOf, defTick, drawCombatOffer, enemyViews,
  facilityModel, levelGeo, modelCardChange, modelLevel, siteOptions, spawnEnemy, upgrade,
} from './index';
import type { CombatUpgradeId, FacilityModels, FacilityModelId, ModelRole } from './index';

const roleCard: Record<ModelRole, CombatUpgradeId> = { respond: 'firepower', detect: 'radar', block: 'checkpoint' };

function field(models: FacilityModels, role: ModelRole) {
  const w = createDefense({ level: 'c1-01', seed: 13, noWaves: true, bonus: { models } });
  const route = levelGeo(w.cfg.level).routes[0];
  const ri = route.wr[1];
  const edge = route.legs[0].len;
  expect(build(w, ri, 0, role).ok).toBe(true);
  w.guardians = [];
  w.dome.fill(0);
  return { w, ri, edge };
}

describe('장착한 시설과 전투 레벨 카드', () => {
  it('겹치는 감시소 중 실제로 피해를 보탠 곳을 표시하고, 멈춘 감시소는 표적에서 제외한다', () => {
    const { w, ri, edge } = field({ detect: 'thermalCam' }, 'detect');
    w.budget = 500;
    expect(build(w, ri, 1, 'detect').ok).toBe(true);
    expect(upgrade(w, ri, 1).ok).toBe(true);
    const hidden = spawnEnemy(w, 'swarm', 0, { d: edge - .2, camo: true });
    const visible = () => enemyViews(w, 0, true).find(e => e.uid === hidden.uid)!;
    expect(visible()).toMatchObject({ watchSource: ri * 4 + 1, thermal: true, detected: true });
    w.regions[ri].sites[1]!.stun = 1;
    expect(visible().watchSource).toBe(ri * 4);
    w.regions[ri].sites[0]!.stun = 1;
    expect(visible()).toMatchObject({ watchSource: -1, thermal: false, detected: false, visible: false });
  });

  it('기본 시설을 복구하고, 잘못된 종류의 설계도를 무시한다', () => {
    const w = createDefense({ level: 'c1-01', seed: 1, bonus: {models: { respond: 'drone', detect: 'not-a-model' }} });
    expect(facilityModel(w.cfg.bonus, 'respond')).toBe('firstAid');
    expect(facilityModel(w.cfg.bonus, 'detect')).toBe('diagKit');
    expect(facilityModel(w.cfg.bonus, 'block')).toBe('suit');
    expect(w.cfg.bonus.models).toBeUndefined();
  });

  it('모든 기종은 저장·복원 후에도 건설 이름, 전용 카드와 실제 능력이 맞는다', () => {
    const names = new Set<string>();
    for (const [id, model] of Object.entries(FACILITY_MODELS)) {
      const { w, ri } = field({[model.role]:id}, model.role);
      const copy = JSON.parse(JSON.stringify(w));
      expect(siteOptions(copy, ri, 0)?.facility?.name).toBe(model.name);
      expect(drawCombatOffer(copy)).toContain(roleCard[model.role]);
      const card = combatCard(roleCard[model.role], copy.cfg.bonus.models);
      expect(card.name).toBe(model.cardName);
      names.add(card.name);
      const before = ctxOf(copy).fac[0];
      copy.combat.picked = [roleCard[model.role]];
      const after = ctxOf(copy).fac[0];
      expect([after.st, after.range, after.power], id).not.toEqual([before.st, before.range, before.power]);
    }
    expect(names.size).toBe(12);
  });

  it('같은 두 위협을 놓아도 기종에 따라 표적, 추가 타격 위치, 범위 피해가 달라진다', () => {
    function fire(model: FacilityModelId, upgrade = false) {
      const { w, edge } = field({ respond:model }, 'respond');
      if (upgrade) w.combat.picked = ['firepower'];
      const front = spawnEnemy(w, 'swarm', 0, { d: edge - 1, hp: 60 });
      const back = spawnEnemy(w, 'swarm', 0, { d: edge - 3, hp: 90 });
      front.spd = back.spd = 0;
      defTick(w);
      const events = w.events.filter(e => e.type === 'fire');
      return { a: front.maxHp-front.hp, b: back.maxHp-back.hp, events, front, back };
    }
    const rapid = fire('firstAid');
    expect(rapid.a).toBeGreaterThan(0);
    expect(rapid.b).toBe(0);
    const heavy = fire('vaccine');
    expect(heavy.a).toBe(0);
    expect(heavy.b).toBeGreaterThan(rapid.a);
    const relay = fire('sequencer');
    expect(relay.events).toHaveLength(2);
    expect(relay.events[1]).toMatchObject({uid: relay.back.uid, from:{lat:relay.events[0].lat,lon:relay.events[0].lon}});
    expect(relay.b / relay.a).toBeCloseTo(.6);
    const boosted = fire('sequencer', true);
    expect(boosted.b / boosted.a).toBeCloseTo(.85);
    const wave = fire('ambulance');
    expect(wave.events).toHaveLength(1);
    expect(wave.events[0].splash).toBe(5);
    expect(wave.events[0].splashContacts?.map(e => e.uid)).toEqual([wave.back.uid]);
    expect(wave.b).toBeGreaterThan(0);
    expect(fire('ambulance', true).events[0].splash).toBe(6.25);
  });

  it('파동은 숨어 있는 적에게도 피해를 주되 보이지 않는 위치를 적중 효과로 드러내지 않는다', () => {
    const { w, edge } = field({ respond: 'ambulance' }, 'respond');
    const primary = spawnEnemy(w, 'swarm', 0, { d: edge - 1, hp: 100 });
    const secondary = spawnEnemy(w, 'swarm', 0, { d: edge - 2, hp: 100 });
    const hidden = spawnEnemy(w, 'agent', 0, { d: edge - 2, camo: true, hp: 100 });
    const distant = spawnEnemy(w, 'swarm', 0, { d: edge - 15, hp: 100 });
    defTick(w);
    expect(w.events.filter(e => e.type === 'fire')).toMatchObject([
      { uid: primary.uid, splashContacts: [{ uid: secondary.uid }] },
    ]);
    expect(hidden.hp).toBeLessThan(hidden.maxHp);
    expect(distant.hp).toBe(distant.maxHp);
  });

  it('추적 카드가 일반 적의 범위 밖 지원 피해 시간을 늘리고 추적이 끝나면 지원도 사라진다', () => {
    const { w, edge, ri } = field({ detect: 'sewageKit' }, 'detect');
    w.combat.picked = ['radar'];
    const enemy = spawnEnemy(w, 'swarm', 0, { d: edge - 1, hp: 1000 });
    enemy.spd = 0;
    defTick(w);
    expect(enemy.tracked).toBe(5);
    w.regions[ri].sites[0]!.stun = 10;
    const outside = ctxOf(w);
    expect(enemyViews(w)[0]).toMatchObject({ tracked: true, detected: false, thermal: false, watchSource: -1 });
    expect(outside.mark[0]).toBeCloseTo(.08);
    w.budget = 500;
    expect(build(w, ri, 1, 'respond').ok).toBe(true);
    const shot = ctxOf(w).fac.find(r => r.f.kind === 'respond')!;
    defTick(w);
    expect(enemy.maxHp - enemy.hp).toBeCloseTo(shot.st.dmg! * shot.power * 1.08);
    for (let i = 0; i < 50; i++) defTick(w);
    expect(ctxOf(w).mark[0]).toBe(0);
  });

  it('4-07에 없는 우회·위장 특성 없이도 식별 차단과 열영상 지원 카드는 작동한다', () => {
    function holdFactor(catchEvader: boolean, rank: number) {
      const { w, edge } = field({ block: 'netSwitch' }, 'block');
      w.combat.picked = Array(rank).fill('checkpoint');
      const e = spawnEnemy(w, catchEvader ? 'agent' : 'swarm', 0, { d: checkpointDistance(edge, rank) - .01 });
      defTick(w);
      expect(e.hold).toBeGreaterThan(0);
      expect(enemyViews(w).find(v => v.uid === e.uid)!.bypassCaught).toBe(catchEvader);
      return e.hold;
    }
    for (const rank of [1, 2]) {
      expect(holdFactor(false, rank) / holdFactor(false, 0)).toBeCloseTo(1.1 ** rank);
      expect(holdFactor(true, rank) / holdFactor(true, 0)).toBeCloseTo(1.4 ** rank);
    }
    const { w, edge } = field({ detect: 'thermalCam' }, 'detect');
    spawnEnemy(w, 'swarm', 0, { d: edge - 1 });
    spawnEnemy(w, 'swarm', 0, { d: edge - 2, camo: true });
    const before = ctxOf(w).mark;
    w.combat.picked = ['radar'];
    const after = ctxOf(w).mark;
    expect(after[0] - before[0]).toBeCloseTo(.04);
    expect(after[1] - before[1]).toBeCloseTo(.12);
    expect(enemyViews(w).map(e => e.thermal)).toEqual([true, true]);
  });

  it('기동팀 카드는 실제 보이는 적에게 정해진 간격으로 한 번만 지원 사격한다', () => {
    for (const [rank, every] of [[1, 3], [2, 2]]) {
      const { w, ri, edge } = field({ respond: 'firstAid' }, 'respond');
      w.combat.picked = Array(rank).fill('firepower');
      const targets = [1, 2, 3].map(offset => spawnEnemy(w, 'swarm', 0, { d: edge - offset, hp: 1000 }));
      const hidden = spawnEnemy(w, 'swarm', 0, { d: edge - .25, hp: 1000, camo: true });
      for (const e of [...targets, hidden]) e.spd = 0;
      targets[2].hold = 30;
      targets[2].holdBy = ri * 4 + 2;
      let volleyDamage = 0;
      for (let shot = 0; shot <= every; shot++) {
        w.regions[ri].sites[0]!.cd = 0;
        const seq = w.evSeq;
        const before = targets.map(e => e.hp);
        defTick(w);
        const shots = w.events.filter(e => e.type === 'fire' && e.seq > seq);
        expect(shots[0]).toMatchObject({ uid: targets[0].uid });
        if (shot % every === 0) {
          expect(shots).toHaveLength(2);
          expect(shots[1]).toMatchObject({ uid: targets[2].uid, support: true });
          volleyDamage = before[2] - targets[2].hp + before[0] - targets[0].hp;
          expect(before[2] - targets[2].hp).toBeCloseTo(volleyDamage * .3);
        } else {
          expect(shots).toHaveLength(1);
          expect(before[0] - targets[0].hp).toBeCloseTo(volleyDamage);
        }
        expect(hidden.hp).toBe(hidden.maxHp);
      }
    }
    const { w, ri, edge } = field({ respond: 'firstAid' }, 'respond');
    w.combat.picked = ['firepower'];
    const only = spawnEnemy(w, 'swarm', 0, { d: edge - 1, hp: 1000 });
    defTick(w);
    expect(w.events.filter(e => e.type === 'fire').map(e => e.uid)).toEqual([only.uid, only.uid]);
    const restored = JSON.parse(JSON.stringify(w)) as typeof w;
    expect(restored.regions[ri].sites[0]!.supportIn).toBe(2);
    defTick(w); defTick(restored);
    expect(restored).toEqual(w);
  });

  it('연쇄·표식·감속의 예고, 적용 수치와 기록이 맞고 나중에 시설을 올려도 과거 값이 보존된다', () => {
    for (const [model, role, card, before, after] of [
      ['sequencer', 'respond', 'firepower', 60, 85],
      ['thermalCam', 'detect', 'radar', 33, 45],
      ['drone', 'detect', 'radar', 10, 18],
      ['airFilter', 'block', 'checkpoint', 33, 41],
    ] as const) {
      const { w, ri } = field({[role]:model},role);
      w.budget = 500;
      const preview = modelCardChange(w,card);
      expect(preview).toMatchObject({before,after});
      w.combat.offer = [card]; w.combat.xp = 3;
      chooseCombatUpgrade(w,card);
      expect(modelCardChange(w,card)?.before).toBe(after);
      upgrade(w,ri,0);
      expect(modelCardChange(w,card,0)).toEqual(preview);
      expect(modelCardChange(JSON.parse(JSON.stringify(w)),card,0)).toEqual(preview);
    }
    const {w} = field({block:'airFilter'},'block');
    w.combat.picked = Array(7).fill('checkpoint');
    expect(modelCardChange(w,'checkpoint')).toMatchObject({before:85,after:85});
  });

  it('추적 감시소만 범위 밖에서도 위장을 유지해서 드러내고, 화면 조회가 추적 시간을 늘리지 않는다', () => {
    const { w, edge } = field({detect:'sewageKit'}, 'detect');
    const stealth = spawnEnemy(w, 'swarm', 0, { d: edge-1, camo:true });
    stealth.spd = 0;
    expect(enemyViews(w)[0]).toMatchObject({uid: stealth.uid, detected: true});
    expect(stealth.tracked).toBeUndefined();
    defTick(w);
    expect(stealth.tracked).toBe(3);
    w.regions.forEach(r => r.sites.fill(null));
    expect(enemyViews(w)[0]).toMatchObject({tracked: true, detected: false});
    for (let i = 0; i < 31; i++) defTick(w);
    expect(enemyViews(w)).toHaveLength(0);
  });

  it('위장형 표식·탐지 범위·검문 회피·두 차로·감속 범위가 전투 계산에 반영된다', () => {
    const { w, edge } = field({ detect:'thermalCam' }, 'detect');
    const hidden = spawnEnemy(w,'swarm',0,{d:edge-1,camo:true});
    const normal = spawnEnemy(w,'swarm',0,{d:edge-1,camo:false});
    expect(ctxOf(w).mark[0] - ctxOf(w).mark[1]).toBeCloseTo(.18);
    expect(enemyViews(w).find(e=>e.uid===hidden.uid)?.thermal).toBe(true);
    expect(enemyViews(w).find(e=>e.uid===normal.uid)?.thermal).toBe(false);
    const radar = modelLevel(w.cfg.bonus,'detect',1,0);
    expect(modelLevel({...w.cfg.bonus, models:{detect:'drone'}},'detect',1,0).range).toBeGreaterThan(radar.range);
    function block(id: string, kind: 'swarm'|'agent', count: number) {
      const {w, edge} = field({block:id}, 'block');
      for (let i=0;i<count;i++) spawnEnemy(w,kind,0,{d:checkpointDistance(edge, 0)-.001});
      defTick(w);
      const countHeld = w.events.filter(e=>e.type==='held').length;
      const held = enemyViews(w).filter(e => e.held);
      expect(held).toHaveLength(countHeld);
      defTick(w);
      for (const e of held) {
        const remaining = enemyViews(w).find(v => v.uid === e.uid)?.holdLeft;
        expect(remaining).toBeGreaterThan(0);
        expect(remaining).toBeLessThan(e.holdLeft);
      }
      return countHeld;
    }
    expect(block('suit','swarm',5)).toBe(3);
    expect(block('gate','swarm',5)).toBe(5);
    expect(block('suit','agent',1)).toBe(0);
    expect(block('netSwitch','agent',1)).toBe(1);
    const slow = field({block:'airFilter'}, 'block');
    const base = field({block:'suit'}, 'block');
    expect(ctxOf(slow.w).fac[0].st.slow).toBeGreaterThan(ctxOf(base.w).fac[0].st.slow!);
    expect(ctxOf(slow.w).fac[0].range).toBeGreaterThan(ctxOf(base.w).fac[0].range);
  });
});
