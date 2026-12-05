import { describe, expect, it } from 'vitest';
import * as defense from '@lr/defense';
import { CLASS } from '@lr/survival';
import { NO_BONUS, type DefenseBonus } from '@lr/defense';
import {
  BOX,
  BOXES,
  BOX_IDS,
  CAP,
  CURRENCIES,
  GEAR,
  GEAR_DEF,
  GEAR_MAX_LEVEL,
  GRADES,
  ICONS,
  LEADERS,
  LEADER_IDS,
  PPM,
  SCIENTISTS,
  SCIENTIST_IDS,
  SLOTS,
  SLOT_IDS,
  alerts,
  autoEquip,
  boxOdds,
  boxesView,
  charView,
  claimCollection,
  collectionStatus,
  computeBonus,
  createMeta,
  defenseRewardPreview,
  defenseStageLoot,
  designRewardPreview,
  dismantle,
  effectiveRates,
  equip,
  grantCodex,
  grantDefenseResult,
  grantDestroyResult,
  inventory,
  itemView,
  levelUp,
  levelUpCost,
  loadMeta,
  loadoutView,
  merge,
  mergeAll,
  mergeCandidates,
  pityStatus,
  PLAYER_MAX_XP,
  playerProgress,
  pendingDesignFund,
  powerScore,
  previewDismantle,
  previewLevelUp,
  previewMerge,
  previewStarUp,
  pull,
  rollBatch,
  setGuardians,
  setLeader,
  setLock,
  spark,
  sparkOptions,
  starUp,
  unequip,
  wallet,
  type BoxDef,
  type BoxState,
  type GradeIndex,
  type MetaState,
} from './index';
import { maxedState, simulate, type CurveRow } from './curve';
import { chapterChars } from './data';
import { grantGear } from './grant';
import { clone } from './state';
import { modText } from './text';

// ───────── 도움 ─────────

const fresh = (seed = 1): MetaState => createMeta(seed);
const rich = (seed = 1): MetaState => {
  const s = fresh(seed);
  s.wallet = { funds: 10_000_000, plans: 100_000, notes: 100_000, ticket: 10_000, special: 10_000 };
  return s;
};
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  if (!r.ok) throw new Error(`명령 실패: ${(r as unknown as { reason: string }).reason}`);
  return r as Extract<T, { ok: true }>;
};
const give = (s: MetaState, def: string, grade: GradeIndex, n = 1): string[] => {
  const out: string[] = [];
  for (let k = 0; k < n; k++) out.push(grantGear(s, def, grade).item.uid);
  return out;
};
const box0 = (): BoxState => ({ epic: 0, legend: 0, mileage: 0, pulls: 0 });
const lowest = (): number => 0.999999;

/** 강화가 '좋아지는 쪽'으로만 움직였는가 */
function notWorse(a: DefenseBonus, b: DefenseBonus): string[] {
  const bad: string[] = [];
  const up = (k: string, x: number, y: number): void => void (y + 1e-9 < x && bad.push(`${k}: ${x} → ${y}`));
  const down = (k: string, x: number, y: number): void => void (y > x + 1e-9 && bad.push(`${k}: ${x} → ${y}`));
  for (const f of defense.FACILITY_FAMILIES) {
    up(`power.${f}`, a.power[f], b.power[f]);
    up(`range.${f}`, a.range[f], b.range[f]);
  }
  up('rate', a.rate, b.rate);
  down('cost', a.cost, b.cost);
  up('budget0', a.budget0, b.budget0);
  up('income', a.income, b.income);
  up('trust0', a.trust0, b.trust0);
  up('trust', a.trust, b.trust);
  down('normCost', a.normCost, b.normCost);
  down('leak', a.leak, b.leak);
  down('dependency', a.dependency, b.dependency);
  up('cardSlots', a.cardSlots, b.cardSlots);
  for (const [t, v] of Object.entries(a.vsTrait)) up(`vs.${t}`, v ?? 1, b.vsTrait[t as keyof typeof b.vsTrait] ?? 1);
  for (const id of defense.GUARDIANS) {
    const x = a.guardian[id] ?? { power: 1, cooldown: 1, recover: 1 };
    const y = b.guardian[id] ?? { power: 1, cooldown: 1, recover: 1 };
    up(`g.${id}.power`, x.power, y.power);
    down(`g.${id}.cooldown`, x.cooldown, y.cooldown);
    down(`g.${id}.recover`, x.recover, y.recover);
  }
  if (a.leader && b.leader === a.leader) up('leaderPower', a.leaderPower, b.leaderPower);
  return bad;
}

function allFinite(x: unknown, path = 'b'): string[] {
  if (typeof x === 'number') return Number.isFinite(x) ? [] : [path];
  if (x && typeof x === 'object') return Object.entries(x).flatMap(([k, v]) => allFinite(v, `${path}.${k}`));
  return [];
}

// ───────── 자료 ─────────

describe('자료', () => {
  it('등급 여섯, 칸 여섯, 칸마다 장비 넷, 과학자 여덟, 지도자 여덟', () => {
    expect(GRADES.map((g) => g.name)).toEqual(['일반', '고급', '희귀', '영웅', '전설', '신화']);
    expect(SLOT_IDS).toHaveLength(6);
    for (const slot of SLOT_IDS) expect(GEAR.filter((g) => g.slot === slot)).toHaveLength(4);
    expect(SCIENTISTS).toHaveLength(8);
    expect(LEADERS).toHaveLength(8);
    expect(ICONS.length).toBeGreaterThanOrEqual(12);
    expect(ICONS.length).toBeLessThanOrEqual(16);
  });

  it('장비 효과는 영웅·전설·신화에서 하나씩 켜진다', () => {
    for (const g of GEAR) {
      expect(g.effects.map((e) => e.unlock)).toEqual([3, 4, 5]);
      expect(ICONS).toContain(g.icon);
      for (const e of g.effects) expect(e.mod.v).toBeGreaterThan(0);
    }
  });

  it('이름이 겹치지 않고, 문장에 빈 값이 없다', () => {
    const names = [...GEAR.map((g) => g.name), ...SCIENTISTS.map((s) => s.person), ...LEADERS.map((l) => l.name), ...CURRENCIES.map((c) => c.name), ...BOXES.map((b) => b.name)];
    expect(new Set(names).size).toBe(names.length);
    const texts = [
      ...GEAR.flatMap((g) => [g.blurb, ...g.effects.map((e) => modText(e.mod))]),
      ...SCIENTISTS.flatMap((s) => [s.blurb, ...s.effects.map((e) => modText(e.mod))]),
      ...LEADERS.flatMap((l) => [l.blurb, l.abilityDesc, modText(l.extra)]),
    ];
    for (const t of texts) expect(t).not.toMatch(/undefined|NaN|null/);
  });

  it('지도자의 고유 능력은 방어선의 LEADER_EFFECTS 에 있다', () => {
    const fx = (defense as Record<string, unknown>).LEADER_EFFECTS as { id: string }[] | undefined;
    if (!fx) return; // 방어선이 아직 내보내지 않았으면 건너뛴다
    const ids = new Set(fx.map((x) => x.id));
    for (const l of LEADERS) expect(ids.has(l.ability)).toBe(true);
    expect(new Set(LEADERS.map((l) => l.ability)).size).toBe(LEADERS.length);
  });

  it('과학자는 방어선의 수호자와 같다', () => {
    expect([...SCIENTIST_IDS].sort()).toEqual([...defense.GUARDIANS].sort());
    for (const scientist of SCIENTISTS) expect(scientist.person).toBe(CLASS[scientist.id].person);
    expect(SCIENTISTS.filter(scientist => scientist.grade === 4).map(scientist => scientist.person)).toEqual(['준형', '해리']);
  });

  it('시설·위협 성질의 이름은 방어선의 것을 그대로 쓴다', () => {
    for (const f of defense.FACILITY_FAMILIES) expect(modText({ k: 'power', fam: f, v: 0.1 })).toBe(`${defense.FACILITY_NAME[f]} 효과 +10%`);
    for (const t of defense.THREAT_TRAITS) expect(modText({ k: 'vs', trait: t, v: 0.1 })).toBe(`${defense.TRAIT_NAME[t]} 위협이 받는 피해 +10%`);
    expect(modText({ k: 'rate', v: 0.05 })).toBe('대응팀 공격 속도 +5%');
    expect(modText({ k: 'dependency', v: 0.1 })).toBe('빼앗기는 예산 −10%');
  });

  it('화면 문장에 쓰지 않기로 한 낱말이 없다', () => {
    const texts = [
      ...SLOTS.flatMap((x) => [x.name, x.main, x.role]),
      ...GEAR.flatMap((g) => [g.name, g.blurb, ...g.effects.map((e) => modText(e.mod))]),
      ...SCIENTISTS.flatMap((s) => [s.person, s.role, s.blurb, ...s.effects.map((e) => modText(e.mod))]),
      ...LEADERS.flatMap((l) => [l.name, l.blurb, l.abilityName, l.abilityDesc, modText(l.extra), modText({ ...l.passive.mod, v: 0.1 } as never)]),
      ...CURRENCIES.flatMap((c) => [c.name, c.desc]),
      ...BOX_IDS.flatMap((id) => {
        const o = boxOdds(id);
        return [BOX[id].blurb, ...o.notes, ...o.pity.map((p) => p.text), o.guarantee10.text, o.spark.text];
      }),
    ];
    for (const t of texts) expect(t, t).not.toMatch(/누출|물결|곁의|관문 무시|의존 흡수|현재의 세계|업그레이드|운명|궁극|압도적|전설적/);
  });

  it('복구 센터에는 사거리 효과가 없다 (방어선에서 사거리가 없는 시설)', () => {
    const mods = [
      ...GEAR.flatMap((g) => g.effects.map((e) => e.mod)),
      ...SCIENTISTS.flatMap((s) => s.effects.map((e) => e.mod)),
      ...LEADERS.flatMap((l) => [l.passive.mod, l.extra]),
    ];
    for (const m of mods) expect(m.k === 'range' && 'fam' in m && m.fam === 'recover').toBe(false);
    // '모든 시설 사거리'를 받아도 복구 센터 사거리는 1 그대로
    const s = rich(2);
    const [drone] = give(s, 'drone', 5);
    const t = ok(equip(s, drone)).state;
    const b = computeBonus(t);
    expect(b.range.detect).toBeGreaterThan(1);
    expect(b.range.recover).toBe(1);
  });

  it('장의 별 상자 인물 조각(A·B)은 방어선 그 장의 기본 수호자다', () => {
    defense.CHAPTERS.forEach((ch, k) => {
      const who = chapterChars(k + 1);
      // 순서까지 같아야 한다: 수호자가 한 명인 장은 첫째가 나간다
      expect([who.A, who.B], `${k + 1}장`).toEqual([...ch.guardians]);
    });
  });

  it('10회 보급 문구는 천장이 이미 보장하는 것보다 약하게 적지 않는다', () => {
    for (const b of BOXES)
      for (const p of b.pity) if (p.every <= 10) expect(b.guarantee10Grade, b.name).toBeGreaterThanOrEqual(p.grade);
  });
});

// ───────── 확률 ─────────

describe('확률', () => {
  it('상자마다 모든 칸의 확률을 더하면 정확히 100% (백만분율 정수)', () => {
    for (const b of BOXES) {
      const sum = b.rows.reduce((a, r) => a + r.pools.reduce((x, p) => x + p.ppm, 0), 0);
      expect(sum).toBe(PPM);
      for (const r of b.rows) for (const p of r.pools) expect(Number.isInteger(p.ppm)).toBe(true);
    }
  });

  it('공개 확률표: 등급 합 100%, 물건 합 = 등급 확률, 실제 확률 합 100%', () => {
    for (const id of BOX_IDS) {
      const o = boxOdds(id);
      expect(o.grades.reduce((a, g) => a + g.pct, 0)).toBeCloseTo(100, 9);
      for (const g of o.grades) expect(g.items.reduce((a, it) => a + it.pct, 0)).toBeCloseTo(g.pct, 9);
      expect(o.grades.reduce((a, g) => a + g.effPct, 0)).toBeCloseTo(100, 6);
      const eff = effectiveRates(BOX[id]);
      // 천장이 있으면 실제 확률이 표의 확률보다 높다
      for (const g of o.grades.filter((x) => x.grade >= 3)) expect(eff[g.grade] * 100).toBeGreaterThanOrEqual(g.pct - 1e-9);
      for (const g of o.grades) expect(g.text).toMatch(/^\d+(\.\d+)?%$/);
    }
  });

  it('장비 보급: 신화는 나오지 않는다 (합성으로만)', () => {
    for (const b of BOXES) expect(b.rows.some((r) => r.grade === 5)).toBe(false);
  });

  it('현재 보급 확률은 다음 추첨과 일치하며 전설·영웅이 동시에 확정되면 전설이 우선한다', () => {
    for (const box of BOXES) {
      const epic = box.pity.find(p => p.grade === 3)!.every;
      const legend = box.pity.find(p => p.grade === 4)!.every;
      for (const floor of [0, 3, 4] as const) {
        const state = { ...box0(), epic: floor ? epic - 1 : 0, legend: floor === 4 ? legend - 1 : 0 };
        const odds = boxOdds(box.id, state);
        expect(odds.nextFloor).toBe(floor);
        const grades = odds.grades.filter(g => g.grade >= floor).sort((a, b) => b.grade - a.grade);
        expect(grades.reduce((sum, g) => sum + g.nextPct, 0)).toBeCloseTo(100, 9);
        expect(odds.grades.filter(g => g.grade < floor).every(g => g.nextPct === 0)).toBe(true);
        let boundary = 0;
        for (const g of grades) {
          const upper = boundary + g.nextPct / 100;
          // Probe both sides of the advertised interval using the real single-draw RNG.
          for (const r of [boundary + 1e-8, upper - 1e-8]) {
            expect(rollBatch(box, { ...state }, 1, () => r)[0].grade).toBe(g.grade);
          }
          expect(g.items.reduce((sum, it) => sum + it.nextPct, 0)).toBeCloseTo(g.nextPct, 9);
          boundary = upper;
        }
      }
    }
    const special = boxOdds('special', { ...box0(), legend: 29 }).grades.find(g => g.grade === 4)!;
    expect(special.pct).toBe(5);
    expect(special.nextPct).toBe(100);
    expect(special.items.filter(it => it.family === 'gear').reduce((sum, it) => sum + it.nextPct, 0)).toBeCloseTo(60, 9);
    expect(special.items.filter(it => it.family !== 'gear').every(it => it.nextPct === 8)).toBe(true);
  });
});

// ───────── 천장 ─────────

describe('천장', () => {
  for (const id of BOX_IDS) {
    it(`${BOX[id].name}: 운이 가장 나빠도 정확히 N 번째에 확정`, () => {
      const b = BOX[id];
      const epic = b.pity.find((p) => p.grade === 3)!.every;
      const legend = b.pity.find((p) => p.grade === 4)!.every;
      const st = box0();
      const rolls = rollBatch(b, st, legend * 2, lowest);
      const minGrade = b.rows[0].grade;
      expect(legend % epic).toBe(0);
      rolls.forEach((r, k) => {
        const n = k + 1;
        if (n % legend === 0) expect(r.grade, `${n}번째`).toBe(4);
        else if (n % epic === 0) expect(r.grade, `${n}번째`).toBe(3);
        else expect(r.grade, `${n}번째`).toBe(minGrade);
        expect(r.pityKind, `${n}번째`).toBe(n % legend === 0 ? 'legend' : n % epic === 0 ? 'epic' : null);
      });
      // 계수기는 확정 뒤 0 으로
      expect(st.legend).toBe(0);
    });
  }

  it('천장 계수기는 그 등급 이상이 나오면 처음부터 다시 센다', () => {
    const b = BOX.gear;
    const st = box0();
    rollBatch(b, st, 7, lowest);
    expect(st.epic).toBe(7);
    rollBatch(b, st, 1, () => 0); // 가장 좋은 운: 전설
    expect(st.epic).toBe(0);
    expect(st.legend).toBe(0);
  });

  it('pityStatus 는 남은 횟수를 보인다', () => {
    let s = rich(5);
    s.boxes.gear.epic = 6;
    const p = pityStatus(s, 'gear');
    expect(p.pity[0]).toMatchObject({ grade: 3, every: 10, count: 6, left: 4 });
    s = ok(pull(s, 'gear', 1)).state;
    expect(pityStatus(s, 'gear').pulls).toBe(1);
  });

  it('10회 보급: 확정 등급이 하나는 나온다 (천장이 없는 상자로도)', () => {
    const plain: BoxDef = { ...BOX.gear, pity: [], guarantee10Grade: 2 };
    const r = rollBatch(plain, box0(), 10, lowest);
    expect(r.slice(0, 9).every((x) => x.grade === 0)).toBe(true);
    expect(r[9].grade).toBeGreaterThanOrEqual(2);
    expect(r[9].pityKind).toBe('ten');
    // 1회씩 열 때는 확정이 없다
    const singles = Array.from({ length: 10 }, () => rollBatch(plain, box0(), 1, lowest)[0].grade);
    expect(singles.every((g) => g === 0)).toBe(true);
  });

  it('실제 보급 10회는 늘 확정 등급 이상을 포함한다', () => {
    for (const id of BOX_IDS)
      for (let seed = 1; seed <= 40; seed++) {
        const r = ok(pull(rich(seed), id, 10));
        expect(r.results).toHaveLength(10);
        expect(r.bestGrade).toBeGreaterThanOrEqual(BOX[id].guarantee10Grade);
        expect(Math.max(...r.results.map((x) => x.grade))).toBe(r.bestGrade);
      }
  });

  it('마일리지: 모이면 고른 것을 받고, 천장 계수기는 그대로', () => {
    let s = rich(3);
    s.boxes.gear.mileage = 100;
    s.boxes.gear.epic = 4;
    const opt = sparkOptions('gear')[0];
    const r = ok(spark(s, 'gear', opt.defId));
    expect(r.result.grade).toBe(4);
    expect(r.state.boxes.gear.mileage).toBe(0);
    expect(r.state.boxes.gear.epic).toBe(4);
    s = r.state;
    const no = spark(s, 'gear', opt.defId);
    expect(no.ok).toBe(false);
  });
});

// ───────── 보급 ─────────

describe('보급', () => {
  it('선택한 보급권과 기금은 각기 해당 잔액에서 차감한다', () => {
    const s = fresh();
    const r = pull(s, 'gear', 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/보급권이 1 모자랍니다/);
    expect(r.ok || pull(s, 'gear', 1, 'premium').ok).toBe(false);
    s.shop.premium.bonus = 100;
    const r2 = ok(pull(s, 'gear', 1, 'premium'));
    expect(r2.paid).toEqual({ currency: 'premium', amount: 100 });
    s.wallet.ticket = 1;
    expect(ok(pull(s, 'gear', 1)).paid).toEqual({ currency: 'ticket', amount: 1 });
  });

  it('같은 시드는 같은 결과, 받은 상태는 그대로', () => {
    const a = rich(9);
    const before = JSON.stringify(a);
    const r1 = ok(pull(a, 'special', 10));
    const r2 = ok(pull(rich(9), 'special', 10));
    expect(JSON.stringify(a)).toBe(before);
    expect(r1.results.map((x) => [x.grade, x.defId])).toEqual(r2.results.map((x) => [x.grade, x.defId]));
  });

  it('기존 장착 UID와 성장 기록으로 같은 시설을 꺼내고, 해제하면 기본 시설로 돌아간다', () => {
    const old = fresh(391);
    const facility = grantGear(old, 'sequencer', 3).item;
    facility.level = 13;
    facility.locked = true;
    old.equip.respond = facility.uid;
    const saved = JSON.stringify(old);
    const loaded = loadMeta(JSON.parse(saved));
    expect(loaded).toEqual(old);
    const bonus = computeBonus(loaded);
    expect(defense.facilityModel(bonus, 'respond')).toBe('sequencer');
    expect(itemView(loaded, facility.uid)).toMatchObject({
      name: defense.FACILITY_MODELS.sequencer.name, slot: 'respond', grade: 3, level: 13, equipped: true, locked: true,
    });
    const dismounted = ok(unequip(loaded, facility.uid)).state;
    expect(defense.facilityModel(computeBonus(dismounted), 'respond')).toBe(defense.DEFAULT_FACILITY_MODELS.respond);
    expect(dismounted.gear).toEqual(old.gear);
    expect(dismounted.wallet).toEqual(old.wallet);
  });

  it('보급으로 얻는 12개 시설이 아이템 화면과 전투에서 같은 역할과 이름을 쓴다', () => {
    const odds = boxOdds('gear').grades.flatMap(grade => grade.items);
    for (const [id, model] of Object.entries(defense.FACILITY_MODELS)) {
      expect(odds.some(item => item.defId === id && item.name === model.name)).toBe(true);
      const s = fresh();
      const { item } = grantGear(s, id, 0);
      const active = ok(equip(s, item.uid)).state;
      expect(defense.facilityModel(computeBonus(active), model.role)).toBe(id);
      expect(itemView(active, item.uid)).toMatchObject({ name: model.name, blurb: model.detail, slot: model.role });
      expect(GEAR_DEF[id].slot).toBe(model.role);
    }
  });

  it('JSON 으로 저장했다 읽어도 같은 상태, 같은 다음 결과', () => {
    let s = rich(11);
    s = ok(pull(s, 'gear', 10)).state;
    s = ok(pull(s, 'people', 10)).state;
    const back = loadMeta(JSON.parse(JSON.stringify(s)));
    expect(back).toEqual(s);
    const n1 = ok(pull(s, 'gear', 10)).results.map((x) => x.defId);
    const n2 = ok(pull(back, 'gear', 10)).results.map((x) => x.defId);
    expect(n1).toEqual(n2);
  });

  it('loadMeta 는 망가진 값을 고친다', () => {
    expect(loadMeta(null, 3)).toEqual(createMeta(3));
    expect(loadMeta({ v: 999 }, 3)).toEqual(createMeta(3));
    const s = loadMeta({ v: 1, seed: 4, wallet: { funds: 'x', ticket: -5 }, gear: [{ uid: 'g1', def: '없는것', grade: 2 }], leader: 'president' }, 4);
    expect(s.wallet.funds).toBe(1000);
    expect(s.wallet.ticket).toBe(0);
    expect(s.gear).toHaveLength(0);
    expect(s.leader).toBeNull();
  });

  it('중복은 버려지지 않는다: 인물은 조각, 별이 다 차면 재화', () => {
    let s = rich(2);
    for (let k = 0; k < 30; k++) s = ok(pull(s, 'people', 10)).state;
    const r = ok(pull(s, 'people', 10));
    for (const x of r.results) {
      if (x.isNew) continue;
      expect(x.converted).not.toBeNull();
      expect(x.converted!.amount).toBeGreaterThan(0);
    }
  });
});

// ───────── 합성 · 레벨 ─────────

describe('합성', () => {
  it('일반·고급·희귀는 같은 장비 셋 → 한 등급 위, 주인의 레벨은 남는다', () => {
    let s = rich();
    const [a, b, c] = give(s, 'walkie', 0, 3);
    s = ok(levelUp(s, a, 5)).state;
    const r = ok(merge(s, a));
    expect(r.grade).toBe(1);
    const it = r.state.gear.find((g) => g.uid === a)!;
    expect(it.level).toBe(6);
    expect(r.state.gear.find((g) => g.uid === b || g.uid === c)).toBeUndefined();
  });

  it('다른 장비끼리는 희귀까지 합성할 수 없다', () => {
    const s = rich();
    const [a] = give(s, 'walkie', 1);
    const [b, c] = give(s, 'satPhone', 1, 2);
    const r = merge(s, a, [b, c]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('RULE');
    const auto = merge(s, a);
    expect(auto.ok).toBe(false);
    if (!auto.ok) expect(auto.reason).toBe('같은 고급 「무전기」가 2개 더 있어야 합니다.');
  });

  it('영웅부터는 같은 칸의 같은 등급이면 된다', () => {
    let s = rich();
    const [a] = give(s, 'diagKit', 3);
    give(s, 'drone', 3);
    give(s, 'thermalCam', 3);
    give(s, 'gate', 3); // 다른 칸
    const r = ok(merge(s, a));
    expect(r.grade).toBe(4);
    expect(r.state.gear.filter((g) => g.grade === 3).map((g) => g.def)).toEqual(['gate']);
    s = r.state;
    expect(GEAR_MAX_LEVEL[4]).toBe(50);
  });

  it('장착하거나 잠근 장비는 재료가 되지 않는다', () => {
    let s = rich();
    const [a, b, c] = give(s, 'firstAid', 0, 3);
    s = ok(equip(s, b)).state;
    expect(merge(s, a, [b, c]).ok).toBe(false);
    s = ok(setLock(s, c, true)).state;
    expect(merge(s, a).ok).toBe(false);
    // 장착한 장비는 주인이 될 수 있다
    give(s, 'firstAid', 0, 2);
    expect(ok(merge(s, b)).grade).toBe(1);
  });

  it('신화는 더 합성할 수 없다', () => {
    const s = rich();
    const [a] = give(s, 'board', 5);
    give(s, 'tablet', 5, 2);
    const r = merge(s, a);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('MAXED');
  });

  it('합성 재료에 들인 연구비·설계도는 돌려받는다', () => {
    let s = rich();
    const [a, b, c] = give(s, 'tent', 0, 3);
    s = ok(levelUp(s, b, 9)).state;
    const funds = s.wallet.funds;
    const r = ok(merge(s, a, [b, c]));
    expect(r.refund.find((x) => x.currency === 'funds')!.amount).toBeGreaterThan(0);
    expect(r.state.wallet.funds).toBeGreaterThan(funds);
  });

  it('한꺼번에 합성은 낮은 등급부터 겹쳐 올린다', () => {
    const s = rich();
    give(s, 'rations', 0, 9);
    const r = ok(mergeAll(s));
    expect(r.state.gear.filter((g) => g.def === 'rations').map((g) => g.grade)).toEqual([2]);
    expect(mergeCandidates(r.state)).toHaveLength(0);
  });
});

describe('레벨', () => {
  it('최고 레벨은 등급이 정하고, 넘으면 까닭을 말한다', () => {
    let s = rich();
    const [a] = give(s, 'generator', 0);
    s = ok(levelUp(s, a, 99)).state;
    expect(s.gear[0].level).toBe(GEAR_MAX_LEVEL[0]);
    const r = levelUp(s, a, 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe('MAXED');
    expect(levelUpCost(s, a)).toBeNull();
  });

  it('재화가 모자라면 무엇이 얼마나 모자란지 말한다', () => {
    const s = fresh();
    const [a] = give(s, 'generator', 2);
    s.wallet.funds = 0;
    const r = levelUp(s, a, 1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/^연구비가 \d[\d,]* 모자랍니다\.$/);
  });

  it('과학자: 별이 최고 레벨을 정하고, 조각으로 별을 올린다', () => {
    let s = rich();
    s = ok(levelUp(s, 'sci:epi', 99)).state;
    expect(s.sci.epi.level).toBe(20);
    expect(starUp(s, 'sci:epi').ok).toBe(false);
    s.sci.epi.shards = 10;
    s = ok(starUp(s, 'sci:epi')).state;
    expect(s.sci.epi.stars).toBe(2);
    s = ok(levelUp(s, 'sci:epi', 99)).state;
    expect(s.sci.epi.level).toBe(30);
  });

  it('조각으로 영입한다', () => {
    let s = rich();
    s.ldr.premier.shards = 20;
    const r = ok(starUp(s, 'ldr:premier'));
    expect(r.recruited).toBe(true);
    s = r.state;
    expect(s.ldr.premier).toMatchObject({ owned: true, stars: 1, level: 1, shards: 0 });
  });

  it('분해: 장착한 것은 안 되고, 들인 비용과 등급만큼의 설계도를 돌려받는다', () => {
    let s = rich();
    const [a, b] = give(s, 'hotline', 2, 2);
    s = ok(equip(s, a)).state;
    expect(dismantle(s, [a]).ok).toBe(false);
    const plans = s.wallet.plans;
    const r = ok(dismantle(s, [b]));
    expect(r.state.wallet.plans).toBe(plans + 15);
    expect(previewDismantle(s, [b]).refund[0].need).toBe(15);
  });
});

// ───────── 장착 ─────────

describe('장착', () => {
  it('장비는 칸마다 하나, 과학자는 둘, 지도자는 하나', () => {
    let s = rich();
    const [a, b] = give(s, 'diagKit', 2, 2);
    s = ok(equip(s, a)).state;
    s = ok(equip(s, b)).state;
    expect(s.equip.detect).toBe(b);
    s = ok(equip(s, 'sci:epi')).state;
    s = ok(equip(s, 'sci:comm')).state;
    s = ok(equip(s, 'sci:rescue')).state;
    // 새로 고른 사람이 맨 앞, 가장 오래된 epi 가 빠진다
    expect(s.guardians).toEqual(['rescue', 'comm']);
    expect(setGuardians(s, ['epi', 'comm', 'rescue']).ok).toBe(false);
    expect(setGuardians(s, ['orbit']).ok).toBe(false);
    expect(setLeader(s, 'president').ok).toBe(false);
    s.ldr.president = { owned: true, stars: 1, level: 1, shards: 0 };
    s = ok(setLeader(s, 'president')).state;
    expect(computeBonus(s).leader).toBe('emergencyOrder');
    s = ok(unequip(s, 'ldr:president')).state;
    expect(s.leader).toBeNull();
    s = ok(unequip(s, 'detect')).state;
    expect(s.equip.detect).toBeNull();
  });

  it('autoEquip 은 칸마다 전력이 가장 높은 장비를 낀다', () => {
    const s = rich();
    give(s, 'gate', 0);
    const [best] = give(s, 'gate', 3);
    const r = ok(autoEquip(s));
    expect(r.state.equip.block).toBe(best);
    expect(r.changed).toContain('block');
  });
});

// ───────── 강화 (방어선으로 가는 값) ─────────

describe('강화', () => {
  it('새 상태는 정확히 강화 없음', () => {
    for (const seed of [1, 2, 99]) expect(computeBonus(fresh(seed))).toEqual(NO_BONUS);
  });

  it('무엇을 올려도 어떤 값도 나빠지지 않고, 전력은 오른다', () => {
    let s = rich(4);
    const steps: ((x: MetaState) => MetaState)[] = [];
    const [g1, , ,] = give(s, 'diagKit', 2, 3);
    steps.push((x) => ok(equip(x, g1)).state);
    steps.push((x) => ok(levelUp(x, g1, 5)).state);
    steps.push((x) => ok(merge(x, g1)).state);
    steps.push((x) => ok(levelUp(x, g1, 10)).state);
    steps.push((x) => ok(setGuardians(x, ['epi'])).state);
    steps.push((x) => ok(levelUp(x, 'sci:epi', 10)).state);
    steps.push((x) => {
      x = clone(x);
      x.sci.epi.shards = 100;
      return x;
    });
    for (let k = 0; k < 4; k++) steps.push((x) => ok(starUp(x, 'sci:epi')).state);
    steps.push((x) => {
      x = clone(x);
      x.ldr.chair = { owned: true, stars: 1, level: 1, shards: 100 };
      return ok(setLeader(x, 'chair')).state;
    });
    steps.push((x) => ok(levelUp(x, 'ldr:chair', 5)).state);
    steps.push((x) => ok(starUp(x, 'ldr:chair')).state);
    steps.push((x) => ok(starUp(x, 'ldr:chair')).state);
    for (const slot of SLOT_IDS) {
      const def = GEAR.find((g) => g.slot === slot)!.id;
      steps.push((x) => {
        x = clone(x);
        const [u] = give(x, def, 5);
        return ok(equip(x, u)).state;
      });
    }
    let b = computeBonus(s);
    let p = powerScore(s);
    for (const [k, step] of steps.entries()) {
      s = step(s);
      const b2 = computeBonus(s);
      const p2 = powerScore(s);
      expect(notWorse(b, b2), `단계 ${k}`).toEqual([]);
      expect(p2, `단계 ${k}`).toBeGreaterThanOrEqual(p);
      expect(allFinite(b2)).toEqual([]);
      b = b2;
      p = p2;
    }
    expect(p).toBeGreaterThan(powerScore(fresh(4)));
  });

  it('레벨을 올리면 전력이 반드시 오른다 (장착한 것)', () => {
    let s = rich(8);
    const [u] = give(s, 'vaccine', 3);
    s = ok(equip(s, u)).state;
    for (let k = 0; k < 20; k++) {
      const before = powerScore(s);
      s = ok(levelUp(s, u, 1)).state;
      expect(powerScore(s)).toBeGreaterThan(before);
    }
  });

  it('상한 밖으로 나가지 않는다 (모든 것을 최고로)', () => {
    const s = rich(6);
    for (const slot of SLOT_IDS)
      for (const g of GEAR.filter((x) => x.slot === slot)) {
        const [u] = give(s, g.id, 5);
        s.gear.find((x) => x.uid === u)!.level = 60;
        s.equip[slot] = u;
      }
    for (const id of SCIENTIST_IDS) s.sci[id] = { owned: true, stars: 5, level: 60, shards: 0 };
    for (const id of LEADER_IDS) s.ldr[id] = { owned: true, stars: 5, level: 30, shards: 0 };
    s.guardians = ['orbit', 'align'];
    for (const id of LEADER_IDS) {
      s.leader = id;
      const b = computeBonus(s);
      expect(allFinite(b)).toEqual([]);
      for (const f of defense.FACILITY_FAMILIES) {
        expect(b.power[f]).toBeLessThanOrEqual(CAP.power);
        expect(b.range[f]).toBeLessThanOrEqual(CAP.range);
      }
      expect(b.cost).toBeGreaterThanOrEqual(CAP.costMin);
      expect(b.leak).toBeGreaterThanOrEqual(CAP.leakMin);
      expect(b.income).toBeLessThanOrEqual(CAP.income);
      expect(b.leaderPower).toBeLessThanOrEqual(CAP.leaderPower);
      for (const g of Object.values(b.guardian)) {
        expect(g!.power).toBeLessThanOrEqual(CAP.gPower);
        expect(g!.cooldown).toBeGreaterThanOrEqual(CAP.gCooldownMin);
      }
      expect(Number.isFinite(powerScore(s))).toBe(true);
    }
  });

  it('다 키운 상태: 자동 장착은 칸마다 화면의 전력이 가장 큰 장비를 끼고, 상한에서 버려지는 효과는 전력에 넣지 않는다', () => {
    const s = maxedState();
    const b = computeBonus(s);
    expect(allFinite(b)).toEqual([]);
    for (const slot of SLOT_IDS) {
      const powers = s.gear.filter((g) => GEAR_DEF[g.def].slot === slot).map((g) => ({ uid: g.uid, p: itemView(s, g.uid)!.power }));
      const best = Math.max(...powers.map((x) => x.p));
      expect(powers.find((x) => x.uid === s.equip[slot])!.p, slot).toBe(best);
    }
    // 수호자 위력이 상한(1.9)에 닿은 뒤로는 수호자 위력 장비(지휘 차량)가 전력을 거의 올리지 못한다
    expect(Object.values(b.guardian).every((g) => g!.power <= CAP.gPower)).toBe(true);
  });

  it('출전자를 정하지 않으면 수호자 목록은 비고, 정하면 둘까지', () => {
    let s = rich();
    expect(computeBonus(s).guardians).toEqual([]);
    s = ok(setGuardians(s, ['epi', 'rescue'])).state;
    expect(computeBonus(s).guardians).toEqual(['epi', 'rescue']);
  });
});

// ───────── 보상 ─────────

const lv = (id: string, stars: number, extra: Partial<{ hard: boolean; win: boolean; runId: string }> = {}) => {
  const m = /^c(\d+)-(\d+)$/.exec(id)!;
  return { levelId: id, chapter: Number(m[1]), index: Number(m[2]), stars, hard: false, win: true, ...extra };
};

describe('플레이어 레벨', () => {
  it('첫 보통 승리로 2레벨에 오르고, 다시 깨면 첫 승리 몫만 빠진다', () => {
    const run = lv('c1-01', 1, { runId: 'd1' });
    const first = ok(grantDefenseResult(fresh(), run));
    expect(first.rewards[0]).toMatchObject({ kind: 'experience', amount: 60, levelUp: { from: 1, to: 2 } });
    expect(playerProgress(first.state)).toMatchObject({ level: 2, xp: 0, needed: 70 });
    const repeat = ok(grantDefenseResult(first.state, { ...run, runId: 'd2' }));
    expect(repeat.rewards[0]).toMatchObject({ kind: 'experience', amount: 50 });
    const idle = ok(grantDefenseResult(repeat.state, { ...run, runId: 'idle', win: false, defended: false, progress: 0.3 }));
    expect(idle.state.playerXp).toBe(110);
    expect(idle.rewards.some(line => line.kind === 'experience')).toBe(false);
  });

  it('멸망 설계는 실제 선택과 경과일을 반영하고, 난이도 첫 목표 보상은 한 번이다', () => {
    const run = { stageId: 'ai-1', prep: 'complacent' as const, band: 'B' as const, cleared: true, elapsedDays: 900, cardsChosen: 4 };
    const first = ok(grantDestroyResult(fresh(), run));
    expect(first.state.playerXp).toBe(180);
    const second = ok(grantDestroyResult(first.state, { ...run, elapsedDays: 60 }));
    expect(second.state.playerXp - first.state.playerXp).toBe(45);
    const next = ok(grantDestroyResult(second.state, { ...run, prep: 'current', elapsedDays: 60 }));
    expect(next.state.playerXp - second.state.playerXp).toBe(70);
    const idle = ok(grantDestroyResult(fresh(), { ...run, band: 'D', cleared: false, cardsChosen: 0 }));
    expect(idle.state.playerXp).toBe(0);
    const long = ok(grantDestroyResult(fresh(), { ...run, elapsedDays: 99999, cardsChosen: 99 }));
    expect(long.state.playerXp).toBe(360);
  });

  it('기존 저장의 승리와 첫 달성을 소급하고 여러 번 읽어도 중복 지급하지 않는다', () => {
    const { playerXp: _missing, ...old } = fresh();
    old.stats.wins = 4;
    old.stars = { 'n:c1-01': { c: 1, i: 1, s: 3 }, 'h:c1-01': { c: 1, i: 1, s: 1 } };
    old.claimed = { 'des:ai-1:first': 1, 'des:ai-1:complacent:clear': 1, 'des:ai-1:current:clear': 1, 'des:war-1:first': 1 };
    const migrated = loadMeta(old);
    expect(migrated.playerXp).toBe(4 * 50 + 2 * 10 + 10 + 3 * 60);
    expect(loadMeta(migrated).playerXp).toBe(migrated.playerXp);
    expect(loadMeta({ ...old, playerXp: 0 }).playerXp).toBe(0);
    expect(loadMeta({ ...old, playerXp: -5 }).playerXp).toBe(0);
    expect(loadMeta({ ...old, playerXp: 9999999 }).playerXp).toBe(PLAYER_MAX_XP);
  });

  it('마지막 레벨에는 남은 만큼만 지급하며 오래된 판을 다시 불러도 한 번만 지급한다', () => {
    const run = lv('c1-01', 3);
    let state = fresh();
    for (let i = 0; i < 66; i++) state = ok(grantDefenseResult(state, { ...run, runId: 'r-' + i })).state;
    const replay = ok(grantDefenseResult(loadMeta(state), { ...run, runId: 'r-0' }));
    expect(replay.rewards).toEqual([]);
    expect(replay.state.playerXp).toBe(state.playerXp);
    const last = ok(grantDefenseResult({ ...fresh(), playerXp: PLAYER_MAX_XP - 1 }, run));
    expect(last.rewards[0]).toMatchObject({ amount: 1, levelUp: { from: 49, to: 50 } });
    expect(playerProgress(last.state)).toEqual({ level: 50, xp: 0, needed: 0, maxLevel: 50, total: 11700 });
    const capped = ok(grantDefenseResult(loadMeta(last.state), run));
    expect(capped.rewards.some(line => line.kind === 'experience')).toBe(false);
    expect(capped.rewards.some(line => line.kind === 'currency')).toBe(true);
  });
});

describe('보상: 방어선', () => {
  it('보통·어려움의 최초 승리, 설계 첫 승리·상위 두 단계의 공통 첫 승리에 기금을 준다', () => {
    for (const hard of [true, false]) {
      const loss = ok(grantDefenseResult(fresh(), lv('c4-10', 0, { hard, win: false })));
      expect(loss.state.shop.premium.bonus).toBe(0);
      const first = ok(grantDefenseResult(loss.state, lv('c4-10', 1, { hard })));
      expect(first.rewards.find(r => r.id === 'premium')).toMatchObject({ amount: 260, first: true });
      const stars = ok(grantDefenseResult(first.state, lv('c4-10', 3, { hard })));
      expect(stars.state.shop.premium.bonus).toBe(260);
      expect(defenseRewardPreview(stars.state, lv('c4-10', 3, { hard: !hard })).stars[0].rewards.some(r => r.id === 'premium')).toBe(true);
      const later = ok(grantDefenseResult(stars.state, lv('c4-10', 3, { hard: !hard })));
      expect(later.state.shop.premium.bonus).toBe(520);
      expect(defenseRewardPreview(later.state, lv('c4-10', 3)).stars.flatMap(s => s.rewards).some(r => r.id === 'premium')).toBe(false);
    }
    const stage = { stageId: 'war-2', band: 'S' as const, prep: 'current' as const, cleared: true };
    expect(pendingDesignFund(fresh(), stage.stageId, 'current')).toBe(40);
    expect(pendingDesignFund(fresh(), stage.stageId, 'fortress')).toBe(80);
    const win = ok(grantDestroyResult(fresh(), stage));
    expect(win.state.shop.premium.bonus).toBe(40);
    const advanced = ok(grantDestroyResult(win.state, { ...stage, prep: 'fortress' }));
    expect(advanced.state.shop.premium.bonus).toBe(80);
    expect(pendingDesignFund(advanced.state, stage.stageId, 'awakened')).toBe(0);
    expect(ok(grantDestroyResult(advanced.state, { ...stage, prep: 'awakened' })).state.shop.premium.bonus).toBe(80);
    const hardFirst = ok(grantDestroyResult(fresh(), { ...stage, prep: 'awakened' }));
    expect(hardFirst.state.shop.premium.bonus).toBe(80);
    expect(ok(grantDestroyResult(hardFirst.state, stage)).state.shop.premium.bonus).toBe(80);
    expect(ok(grantDestroyResult(fresh(), { ...stage, prep: 'fortress', cleared: false })).state.shop.premium.bonus).toBe(0);
  });
  it('살아남기 보상 미리보기는 장 상자와 중복 조각을 합산하고 다음 목표의 지급량만 표시한다', () => {
    let state = fresh();
    for (let i = 1; i < 10; i++) {
      state = ok(grantDefenseResult(state, lv(`c1-${String(i).padStart(2, '0')}`, 1))).state;
    }
    state.ldr.disasterChief.owned = true;
    state.ldr.disasterChief.stars = 1;
    const boss = lv('c1-10', 1);
    const snapshot = JSON.stringify(state);
    const { stars, rewards } = defenseStageLoot(state, boss);
    expect(stars).toBe(1);
    expect(JSON.stringify(state)).toBe(snapshot);
    const paid = ok(grantDefenseResult(state, boss)).state;
    expect(rewards.find(r => r.id === 'premium')?.amount).toBe(paid.shop.premium.bonus - state.shop.premium.bonus);
    expect(rewards.find(r => r.id === 'ticket')?.amount).toBe(paid.wallet.ticket - state.wallet.ticket);
    expect(rewards.find(r => r.id === 'disasterChief')).toMatchObject({ kind: 'shard', amount: paid.ldr.disasterChief.shards - state.ldr.disasterChief.shards });
    const next = defenseStageLoot(paid, boss);
    expect(next.stars).toBe(2);
    expect(next.rewards.some(r => r.id === 'premium' || r.id === 'disasterChief')).toBe(false);
    const again = defenseStageLoot(paid, { ...boss, hard: true });
    expect(again.stars).toBe(1);
    expect(again.rewards.some(r => r.id === 'premium')).toBe(true);
    const done = ok(grantDefenseResult(paid, { ...boss, stars: 3 })).state;
    const replay = defenseStageLoot({ ...done, playerXp: PLAYER_MAX_XP }, boss);
    expect(replay.stars).toBe(3);
    expect(replay.rewards.map(r => r.id)).toEqual(['funds', 'plans']);
    const mid = defenseStageLoot(fresh(), lv('c1-05', 1));
    expect(mid.rewards.find(r => r.family === 'gear')).toMatchObject({ id: 'random', grade: 2 });
  });
  it('스테이지 보상 미리보기에서 이미 받은 첫 승리 보너스와 만렙 경험치를 제외한다', () => {
    const run = { stageId: 'bio-1', prep: 'complacent' as const, band: 'D' as const, cleared: true };
    const before = fresh();
    const preview = designRewardPreview(before, run.stageId, run.prep);
    const win = ok(grantDestroyResult(before, run));
    expect(preview).toMatchObject({ tickets: 2, fund: 30, notes: 2, bonusXp: 25, winXp: 35 });
    expect(win.state.wallet.notes - before.wallet.notes).toBe(preview.notes + preview.runNotes[0]);
    expect(win.state.playerXp - before.playerXp).toBe(preview.bonusXp + preview.winXp);
    expect(designRewardPreview(win.state, run.stageId, run.prep)).toMatchObject({ tickets: 0, fund: 0, notes: 0, bonusXp: 0 });
    expect(designRewardPreview(win.state, run.stageId, 'awakened')).toMatchObject({ tickets: 0, fund: 30, notes: 7 });
    expect(designRewardPreview({ ...before, playerXp: PLAYER_MAX_XP }, run.stageId, run.prep)).toMatchObject({ winXp: 0, bonusXp: 0, canEarnMoreXp: false });
  });
  it('옛 저장에서 이미 깬 두 번째 난이도 몫만 이관하며 재접속·별 추가·난이도 순서에 상관없이 중복되지 않는다', () => {
    for (const v of [1, 2]) {
      const old = fresh();
      old.shop.premium = { bonus: 5, paid: 7, test: 9 };
      old.stars['n:c1-02'] = { c: 1, i: 2, s: 2 };
      old.claimed['def:h:c1-02:s1'] = 1;
      old.claimed['def:h:c1-01:s1'] = 1;
      old.claimed['des:war-2:fortress:clear'] = 1;
      old.claimed['des:war-2:awakened:clear'] = 1;
      old.claimed['des:ai-1:fortress:S'] = 1;
      let s = loadMeta({ ...old, v, wallet: { ...old.wallet, medals: 100 } });
      const retro = v === 1 ? 175 : 75;
      expect(s.shop.premium).toEqual({ bonus: retro, paid: 7, test: 9 });
      expect(loadMeta(s)).toEqual(s);
      for (const hard of [true, false]) s = ok(grantDefenseResult(s, lv('c1-02', 3, { hard }))).state;
      s = ok(grantDefenseResult(s, lv('c1-01', 3, { hard: true }))).state;
      s = ok(grantDestroyResult(s, { stageId: 'war-2', prep: 'fortress', cleared: true, band: 'S' })).state;
      expect(s.shop.premium.bonus).toBe(retro);
      s = ok(grantDefenseResult(loadMeta(s), lv('c1-01', 3))).state;
      expect(s.shop.premium.bonus).toBe(retro + 30);
    }
  });
  it('승리와 별 보상은 연구비와 설계도를 주고 노트는 주지 않는다', () => {
    for (const hard of [false, true]) {
      const won = ok(grantDefenseResult(fresh(), lv('c1-01', 3, { hard })));
      expect(won.rewards.filter((r) => r.reason === '승리 보상').map((r) => r.id)).toEqual(['funds', 'plans']);
      expect(won.rewards.some((r) => r.id === 'notes')).toBe(false);
      expect(won.rewards.find((r) => r.reason.includes('★2') && r.id === 'plans')?.amount).toBe(hard ? 19 : 12);
    }
  });

  it('첫 클리어와 별 보상은 한 번씩만', () => {
    let s = fresh();
    const r1 = ok(grantDefenseResult(s, lv('c1-01', 1)));
    expect(r1.firstClear).toBe(true);
    expect(r1.newStars).toEqual([1]);
    expect(r1.rewards.some((x) => x.first && x.reason === '첫 클리어' && x.id === 'ticket')).toBe(true);
    s = r1.state;
    const r2 = ok(grantDefenseResult(s, lv('c1-01', 1)));
    expect(r2.firstClear).toBe(false);
    expect(r2.rewards.some((x) => x.first)).toBe(false);
    s = r2.state;
    const r3 = ok(grantDefenseResult(s, lv('c1-01', 3)));
    expect(r3.newStars).toEqual([2, 3]);
    expect(r3.rewards.filter((x) => x.first).map((x) => x.reason)).toEqual(expect.arrayContaining(['★2 달성', '★3 달성']));
    const r4 = ok(grantDefenseResult(r3.state, lv('c1-01', 3)));
    expect(r4.newStars).toEqual([]);
  });

  it('보통과 어려움은 따로 센다. 어려움 첫 클리어는 더 좋은 보급권', () => {
    let s = fresh();
    s = ok(grantDefenseResult(s, lv('c1-05', 1))).state;
    const h = ok(grantDefenseResult(s, lv('c1-05', 1, { hard: true })));
    expect(h.firstClear).toBe(true);
    expect(h.rewards.some((x) => x.id === 'special' && x.reason === '어려움 첫 클리어')).toBe(true);
    expect(h.rewards.some((x) => x.kind === 'item' && x.grade === 3)).toBe(true);
  });

  it('장이 뒤일수록 판 보상이 크다', () => {
    const funds = (c: number): number => ok(grantDefenseResult(fresh(), lv(`c${c}-03`, 3))).rewards.find((x) => x.id === 'funds' && x.reason === '승리 보상')!.amount;
    expect(funds(2)).toBeGreaterThan(funds(1));
    expect(funds(3)).toBeGreaterThan(funds(2));
    expect(funds(4)).toBeGreaterThan(funds(3));
  });

  it('진 판도 조금은 받고, 별은 오르지 않는다', () => {
    const r = ok(grantDefenseResult(fresh(), { ...lv('c2-04', 0), win: false, progress: 0.5 }));
    expect(r.rewards).toHaveLength(2);
    expect(r.rewards).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'funds', reason: '참가 보상' }),
      expect.objectContaining({ id: 'playerXp', amount: 20 }),
    ]));
    expect(r.newStars).toEqual([]);
    expect(r.state.stars).toEqual({});
  });

  it('같은 runId 는 두 번 주지 않는다', () => {
    const s = ok(grantDefenseResult(fresh(), lv('c1-02', 2, { runId: 'r1' }))).state;
    const again = ok(grantDefenseResult(s, lv('c1-02', 3, { runId: 'r1' })));
    expect(again.rewards).toEqual([]);
    expect(again.state).toBe(s);
  });

  it('장의 별 상자: 별 10 · 20 · 30 개에서 한 번씩', () => {
    let s = fresh();
    const got: string[] = [];
    for (let i = 1; i <= 10; i++) {
      const r = ok(grantDefenseResult(s, lv(`c1-${String(i).padStart(2, '0')}`, 3)));
      got.push(...r.rewards.filter((x) => x.reason.startsWith('1장 별')).map((x) => x.reason));
      s = r.state;
    }
    expect([...new Set(got)]).toEqual(['1장 별 10개', '1장 별 20개', '1장 별 30개']);
    expect(defenseRewardPreview(s, { levelId: 'c1-01', chapter: 1, index: 1, hard: false }).chests.every((c) => c.claimed)).toBe(true);
  });

  it('어려움 별 상자: 미리 보기와 받을 때의 이유 줄이 같다', () => {
    const before = defenseRewardPreview(fresh(), { levelId: 'c2-01', chapter: 2, index: 1, hard: true });
    let s = fresh();
    const got: string[] = [];
    for (let i = 1; i <= 4; i++) {
      const r = ok(grantDefenseResult(s, lv(`c2-${String(i).padStart(2, '0')}`, 3, { hard: true })));
      got.push(...r.rewards.filter((x) => x.reason.includes('장 별')).map((x) => x.reason));
      s = r.state;
    }
    expect([...new Set(got)]).toEqual(['어려움 2장 별 10개']);
    expect(before.chests[0].rewards.map((x) => x.reason)).toEqual(before.chests[0].rewards.map(() => '어려움 2장 별 10개'));
    // 어려움 첫 상자의 조각은 그 장의 A (= 수호자가 한 명인 장에서 나가는 사람)
    expect(before.chests[0].rewards.find((x) => x.kind === 'shard')?.id).toBe(defense.CHAPTERS[1].guardians[0]);
  });

  it('보스 레벨 첫 클리어에는 지도자가 함께 온다 (1장)', () => {
    const r = ok(grantDefenseResult(fresh(), lv('c1-10', 1)));
    expect(r.state.ldr.disasterChief.owned).toBe(true);
    expect(r.rewards.some((x) => x.kind === 'item' && x.family === 'leader')).toBe(true);
  });
});

describe('보상: 멸망 설계 · 도감 · 모음', () => {
  it('난이도 첫 클리어 노트는 스테이지마다 한 번씩이며, 첫 클리어 보급권 장부와 별개다', () => {
    let state = fresh();
    state.claimed['des:ai-1:first'] = 1; // 이전 버전에서 스테이지 첫 보급권을 이미 받았다
    for (const [prep, amount] of [['complacent', 2], ['current', 4], ['awakened', 7], ['fortress', 12]] as const) {
      const request = { stageId: 'ai-1', prep, band: 'D' as const, cleared: true };
      const loss = ok(grantDestroyResult(state, { ...request, cleared: false }));
      expect(loss.rewards.some(r => r.first)).toBe(false);
      const win = ok(grantDestroyResult(loss.state, request));
      expect(win.rewards.filter(r => r.first && r.id === 'notes')).toMatchObject([{ id: 'notes', amount }]);
      expect(win.rewards.filter(r => r.first && r.id === 'premium').map(r => r.amount)).toEqual(prep === 'awakened' ? [30] : []);
      const repeat = ok(grantDestroyResult(win.state, request));
      expect(repeat.rewards.some(r => r.first)).toBe(false);
      state = repeat.state;
    }
    expect(state.wallet.ticket).toBe(0);
  });

  it('멸망 설계는 연구 노트와 공용 보급권을 지급하고 이전 등급 보상 장부를 지킨다', () => {
    const s = fresh();
    s.claimed['des:bio-6:fortress:B'] = 1;
    const result = ok(grantDestroyResult(s, { stageId: 'bio-6', prep: 'fortress', band: 'SP', cleared: true, found: 100 }));
    expect(result.rewards.every((r) => ['playerXp', 'notes', 'ticket', 'special', 'premium'].includes(r.id))).toBe(true);
    expect(result.rewards.find((r) => r.reason === '판 보상')).toMatchObject({ id: 'notes', amount: 20 });
    expect(result.rewards.find((r) => r.reason === '첫 클리어')).toMatchObject({ id: 'ticket', amount: 2 });
    expect(result.rewards.some((r) => r.reason === 'B 등급 달성')).toBe(false);
  });

  it('스테이지 첫 클리어 한 번, 등급 문턱은 스테이지 × 준비도마다 한 번', () => {
    let s = fresh();
    const r1 = ok(grantDestroyResult(s, { stageId: 'bio-1', prep: 'current', band: 'A', cleared: true }));
    expect(r1.firstClear).toBe(true);
    const reasons = r1.rewards.filter((x) => x.first).map((x) => x.reason);
    expect(reasons).toEqual(expect.arrayContaining(['첫 클리어', 'C 등급 달성', 'B 등급 달성', 'A 등급 달성']));
    s = r1.state;
    const r2 = ok(grantDestroyResult(s, { stageId: 'bio-1', prep: 'current', band: 'B', cleared: true }));
    expect(r2.rewards.some((x) => x.first)).toBe(false);
    const r3 = ok(grantDestroyResult(r2.state, { stageId: 'bio-1', prep: 'current', band: 'SP', cleared: true }));
    expect(r3.rewards.filter((x) => x.first).map((x) => x.reason)).toEqual(['S 등급 달성', 'S′ 등급 달성']);
    const r4 = ok(grantDestroyResult(r3.state, { stageId: 'bio-1', prep: 'fortress', band: 'C', cleared: false }));
    expect(r4.rewards.filter((x) => x.first).map((x) => x.reason)).toEqual(['C 등급 달성']);
  });

  it('잘못된 입력은 까닭과 함께 거절한다', () => {
    const s = fresh();
    expect(grantDestroyResult(s, { stageId: 'bio-1', prep: 'nope' as never, band: 'A', cleared: true }).ok).toBe(false);
    expect(grantDestroyResult(s, { stageId: 'bio-1', prep: 'current', band: 'Z' as never, cleared: true }).ok).toBe(false);
    expect(grantDefenseResult(s, { levelId: '', chapter: 1, index: 1, stars: 1, hard: false, win: true }).ok).toBe(false);
  });

  it('도감 문턱은 한 번씩', () => {
    let s = fresh();
    const r = ok(grantCodex(s, 10));
    expect(r.rewards.map((x) => x.reason)).toEqual(['취약점 3가지 발견', '취약점 6가지 발견', '취약점 10가지 발견']);
    s = r.state;
    expect(ok(grantCodex(s, 12)).rewards).toEqual([]);
  });

  it('모음 보상: 닿은 것만, 한 번씩', () => {
    let s = fresh();
    expect(claimCollection(s).ok).toBe(false);
    for (const g of GEAR.slice(0, 6)) grantGear(s, g.id, 0);
    expect(collectionStatus(s).claimable).toBe(1);
    s = ok(claimCollection(s)).state;
    expect(collectionStatus(s).claimable).toBe(0);
  });
});

// ───────── 화면용 자료 ─────────

describe('화면용 자료', () => {
  it('보관함 · 장착 · 보급 · 지갑 · 알림이 빈 값 없이 나온다', () => {
    let s = rich(12);
    s = ok(pull(s, 'gear', 10)).state;
    s = ok(pull(s, 'people', 10)).state;
    s = ok(autoEquip(s)).state;
    const views = [...inventory(s, 'gear'), ...inventory(s, 'scientist'), ...inventory(s, 'leader')];
    expect(views.length).toBeGreaterThan(10 + 8 + 8 - 1);
    for (const v of views) {
      expect(allFinite(v)).toEqual([]);
      expect(v.name).not.toBe('');
      expect(v.main.text).toMatch(/^([+−]\d+(\.\d)?|0)%$/);
    }
    const lo = loadoutView(s);
    expect(lo.slots).toHaveLength(6);
    expect(lo.power).toBe(powerScore(s));
    expect(boxesView(s)).toHaveLength(3);
    expect(wallet(s).map((w) => w.id)).toEqual(['funds', 'plans', 'notes', 'ticket', 'special']);
    expect(alerts(s).open.length).toBe(3);
  });

  it('장비 효과는 등급에 따라 켜진다', () => {
    const s = rich();
    const [u] = give(s, 'diagKit', 4);
    const v = itemView(s, u)!;
    expect(v.effects.map((e) => e.active)).toEqual([true, true, false]);
    expect(v.effects[2].unlockLabel).toBe('신화 등급부터');
    expect(v.effects[0].text).toBe('감시소 사거리 +8%');
  });

  it('지원 장비는 일반 등급부터 같은 칸 네 종류의 쓰임이 다르다', () => {
    const s = rich();
    for (const slot of ['recover', 'comm', 'command']) {
      const texts = GEAR.filter(g => g.slot === slot).map(g => {
        const [uid] = give(s, g.id, 0);
        const active = itemView(s, uid)!.effects.filter(e => e.active);
        expect(active).toHaveLength(1);
        return active[0].text;
      });
      expect(new Set(texts).size).toBe(4);
    }
  });

  it('기존 비상식량의 시작 예산과 승급 미리보기가 일치하고 해제하면 보너스도 빠진다', () => {
    let s = rich();
    const base = computeBonus(s).budget0;
    const [uid] = give(s, 'rations', 2, 3);
    s = loadMeta(JSON.parse(JSON.stringify(ok(equip(s, uid)).state)));
    expect(computeBonus(s).budget0).toBe(base + 10);
    const p = previewMerge(s, uid);
    if ('ok' in p) throw new Error(p.reason);
    expect(p.result.unlock?.text).toBe('시작 예산 +10');
    s = ok(merge(s, uid)).state;
    expect(computeBonus(s).budget0).toBe(base + 20);
    expect(itemView(s, uid)!.effects.filter(e => e.active).map(e => e.text)).toEqual(['시작 예산 +20']);
    expect(computeBonus(ok(unequip(s, 'recover')).state).budget0).toBe(base);
  });

  it('레벨 미리 보기: 능력치 · 전력 · 비용', () => {
    let s = rich();
    const [u] = give(s, 'gate', 2);
    s = ok(equip(s, u)).state;
    const p = previewLevelUp(s, u, 1);
    if ('ok' in p) throw new Error(p.reason);
    expect(p.stats[0].label).toBe('검문소 효과');
    expect(p.stats[0].to).toBeGreaterThan(p.stats[0].from);
    expect(p.power.to).toBeGreaterThan(p.power.from);
    expect(p.cost.map((c) => c.currency)).toEqual(['funds', 'plans']);
    expect(p.block).toBeNull();
    const sp = previewLevelUp(s, 'sci:epi', 1);
    if ('ok' in sp) throw new Error(sp.reason);
    expect(sp.stats.map((x) => x.label)).toEqual(['위력', '기술 대기시간', '묶이는 시간']);
  });

  it('합성 미리 보기: 재료 자리, 새 등급, 켜지는 효과', () => {
    const s = rich();
    const [a] = give(s, 'vaccine', 3);
    give(s, 'firstAid', 3);
    const p = previewMerge(s, a);
    if ('ok' in p) throw new Error(p.reason);
    expect(p.fodder.filter(Boolean)).toHaveLength(1);
    expect(p.block).toBe('대응팀 칸의 영웅 장비가 1개 더 있어야 합니다.');
    expect(p.result.gradeName).toBe('전설');
    expect(p.result.unlock?.text).toBe('시작 예산 +25');
    expect(p.result.maxLevel).toEqual({ from: 40, to: 50 });
    expect(p.ruleText).toBe('같은 칸의 영웅 장비 둘을 재료로 써서 전설로 올립니다.');
  });

  it('별 미리 보기: 영입과 별', () => {
    const s = rich();
    s.ldr.speaker.shards = 20;
    const p = previewStarUp(s, 'ldr:speaker');
    if ('ok' in p) throw new Error(p.reason);
    expect(p.recruit).toBe(true);
    expect(p.block).toBeNull();
    const q = previewStarUp(s, 'sci:epi');
    if ('ok' in q) throw new Error(q.reason);
    expect(q.block).toBe('서윤 조각이 10개 모자랍니다.');
    expect(charView(s, 'orbit').owned).toBe(false);
  });
});

// ───────── 성장 곡선 ─────────

describe('성장 곡선', () => {
  it('1 · 5 · 15 · 40 시간의 강화 (표를 찍는다)', () => {
    const rows = simulate({ hours: [1, 5, 15, 40], seed: 7 });
    console.log(
      rows
        .map(
          (r) =>
            `${r.hours}h 시설 효과 ×${r.power.toFixed(2)} 예산 수입 ×${r.income.toFixed(2)} 건설비 ×${r.cost.toFixed(2)} 신뢰 손실 ×${r.leak.toFixed(2)} 수호자 위력 ×${r.gPower.toFixed(2)} 기술 대기 ×${r.gCooldown.toFixed(2)} 전력 ${r.score} 보급 ${r.pulls}`,
        )
        .join('\n'),
    );
    expect(rows).toHaveLength(4);
    for (let k = 1; k < rows.length; k++) {
      expect(rows[k].power).toBeGreaterThanOrEqual(rows[k - 1].power);
      expect(rows[k].score).toBeGreaterThan(rows[k - 1].score);
    }
    const [h1, , h15, h40] = rows;
    expect(h1.power).toBeLessThan(1.2);
    expect(h15.power).toBeGreaterThan(1.12);
    expect(h15.power).toBeLessThan(1.42);
    expect(h40.power).toBeGreaterThan(1.45);
    expect(h40.power).toBeLessThanOrEqual(CAP.power);
    expect(h40.income).toBeLessThanOrEqual(CAP.income);
    for (const r of rows) expect(allFinite(r)).toEqual([]);
  });

  it('속도: 1배속 시계(방어선 5분 · 멸망 설계 30분)에서 장이 끝나는 시각 (시드 다섯의 가운데값)', () => {
    // 시계는 simulate 의 기본값이다 (두 모드 모두 1배속). 이 다섯 시드는 실제 방어선 곡선(시드 48개, 4장 끝 38시간)보다 느린 편이라
    // 모형으로도 실제로도 4장 끝이 53시간 안팎이다.
    // 판 보상을 줄이기 전 값(이길 때마다 600 연구비 · ★3 보급권)으로 되돌리면 4장이 20시간에 끝나고,
    // 40시간 기준점의 시설 효과에 32시간이면 닿는다. 그만큼 빨라지면 여기서 걸린다. 막혀서 4장을 못 끝내도 걸린다.
    const H = Array.from({ length: 60 }, (_, k) => k + 1);
    const runs = [7, 11, 23, 31, 47].map((seed) => simulate({ hours: H, seed }));
    const median = (ok: (r: CurveRow) => boolean): number => {
      const hs = runs.map((rows) => rows.find(ok)?.hours ?? Infinity).sort((a, b) => a - b);
      return hs[hs.length >> 1];
    };
    const fams = defense.FACILITY_FAMILIES;
    const avgPower = (b: DefenseBonus): number => fams.reduce((a, f) => a + b.power[f], 0) / fams.length;
    const p40 = avgPower(defense.H40_BONUS);
    const [c1, c2, c3, c4] = [1, 2, 3, 4].map((c) => median((r) => r.byChapter[c - 1] >= 10));
    const h40 = median((r) => avgPower(r.bonus) >= p40 - 1e-9);
    const hh = (h: number): string => (Number.isFinite(h) ? `${h}시간` : '60시간 넘어');
    console.log(`장이 끝나는 시각 (가운데값): 1장 ${hh(c1)} · 2장 ${hh(c2)} · 3장 ${hh(c3)} · 4장 ${hh(c4)} · 40시간 기준점의 시설 효과 ${hh(h40)}`);
    // 처음 몇 시간은 넉넉하다
    expect(c1).toBeLessThanOrEqual(3);
    expect(c2).toBeLessThanOrEqual(8);
    // 3장은 15~25시간, 4장은 25~40시간을 노린다. 모형이고 느린 시드가 섞였으므로 앞뒤로 여유를 둔다
    expect(c3).toBeGreaterThanOrEqual(10);
    expect(c3).toBeLessThanOrEqual(25);
    expect(c4).toBeGreaterThanOrEqual(25);
    expect(c4).toBeLessThanOrEqual(60);
    expect(h40).toBeGreaterThanOrEqual(35);
  }, 60_000);
});

void GEAR_DEF;
void GRADES;
