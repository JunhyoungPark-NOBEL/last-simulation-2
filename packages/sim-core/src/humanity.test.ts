import { describe, expect, it } from 'vitest';
import { content, eventText, formatLog } from '@lr/content';
import type { Content, PrepId, RegionState, World } from './types';
import { choose, createWorld, step } from './engine';
import { T } from './tuning';
import { alive } from './util';

/** 역병 스테이지 하나로 세계를 만든다 */
function bioWorld(stage = 'bio-1', seed = 2031, prep: PrepId = 'current', c: Content = content): World {
  const st = c.stages.find((s) => s.id === stage);
  if (!st) throw new Error(stage);
  return createWorld(c, { seed, prep, originId: st.origin, startRegion: st.region, family: 'bio', stage });
}

/** 아무 조작 없는 한 틱: 첫 보고가 걸려 있으면 그대로 두고 진행한다 */
function tick(w: World): void {
  if (w.event) choose(w, content, 'leave');
  step(w, content);
}

/** 선택 사건이 걸리거나 판이 끝날 때까지 진행한다 */
function untilEvent(w: World): void {
  while (!w.event && !w.ended) step(w, content);
  expect(w.event).not.toBeNull();
}

const living = (w: World): RegionState[] => w.regions.filter((r) => alive(r) >= 1);

describe('역병: 권역별 봉쇄와 완화', () => {
  it('비상으로 오르는 날에는 살아 있는 모든 권역이 함께 조인다', () => {
    const w = bioWorld();
    while (w.alertAt[3] < 0 && !w.ended) tick(w);
    expect(w.alertAt[3]).toBe(w.tick);
    for (const r of living(w)) expect(r.measureLevel).toBeGreaterThanOrEqual(3);
  });

  it('비상으로 오르는 날에는 이미 비상 조치인 권역도 푸는 날짜를 다시 센다', () => {
    const w = bioWorld();
    // 경계 경보 중에 한 권역이 비상 조치를 29일째 풀기 직전이다. 오늘 세계가 비상으로 오른다
    w.alert = 2;
    w.alertAt[1] = 0;
    w.alertAt[2] = 0;
    w.exposure = 80;
    const r = w.regions.find((x) => x.id === 'eu_n');
    if (!r) throw new Error('eu_n');
    r.measureLevel = 3;
    r.calmDays = T.alert.calmDays - 1;
    step(w, content);
    expect(w.alert).toBe(3);
    expect(w.alertAt[3]).toBe(w.tick);
    expect(r.measureLevel).toBe(3);
    expect(r.calmDays).toBe(1);
    expect(w.hum.liftAt).toBe(-1);
    for (const x of living(w)) expect(x.measureLevel).toBeGreaterThanOrEqual(3);
  });

  it('걸린 조치보다 가벼운 날이 30일 이어지면 한 단계씩 푼다', () => {
    const w = bioWorld();
    // 주의 경보 중에 감염이 닿지 않은 권역 하나가 비상 조치를 걸고 있다
    w.alert = 1;
    w.alertAt[1] = 0;
    w.exposure = 30;
    const r = w.regions.find((x) => x.id === 'eu_n');
    if (!r) throw new Error('eu_n');
    r.measureLevel = 3;
    r.calmDays = 0;
    const levels: number[] = [];
    for (let i = 0; i < 2 * T.alert.calmDays; i++) {
      step(w, content);
      levels.push(r.measureLevel);
    }
    const at = (day: number): number => levels[day - 1];
    expect(at(T.alert.calmDays - 1)).toBe(3);
    expect(at(T.alert.calmDays)).toBe(2);
    expect(at(2 * T.alert.calmDays - 1)).toBe(2);
    expect(at(2 * T.alert.calmDays)).toBe(1);
    expect(w.hum.liftAt).toBe(T.alert.calmDays);
    const lift = w.log.find((e) => e.code === 'bioLift');
    expect(lift?.args.region).toBe('eu_n');
  });

  it('푸는 것은 권역마다 따로이고, 푼 권역도 다시 조인다', () => {
    const w = bioWorld();
    let split = false;
    let spread = 0;
    const lifted = new Set<string>();
    let reclosed = '';
    while (!w.ended) {
      const before = w.regions.map((r) => r.measureLevel);
      tick(w);
      if (w.alert >= 3) {
        const live = living(w);
        if (new Set(live.map((r) => r.measureLevel)).size > 1) split = true;
        const d = live.map((r) => r.distancing);
        spread = Math.max(spread, Math.max(...d) - Math.min(...d));
      }
      w.regions.forEach((r, i) => {
        if (before[i] >= 3 && r.measureLevel < 3) lifted.add(r.id);
        else if (!reclosed && lifted.has(r.id) && before[i] < 3 && r.measureLevel >= 3) reclosed = r.id;
      });
    }
    expect(split).toBe(true);
    expect(spread).toBeGreaterThan(0.1);
    expect(reclosed).not.toBe('');
    // 일지에는 첫 봉쇄 해제와 첫 국경 통제만 한 줄씩 남는다
    const lifts = w.log.filter((e) => e.code === 'bioLift');
    expect(lifts.length).toBe(1);
    expect(lifts[0].t).toBe(w.hum.liftAt);
    expect(formatLog(content, lifts[0], 'bio')).toMatch(/^첫 봉쇄 해제 — \S/);
    const borders = w.log.filter((e) => e.code === 'bioBorders');
    expect(borders.length).toBe(1);
    expect(borders[0].t).toBe(w.alertAt[2]);
    expect(formatLog(content, borders[0], 'bio')).toBe('국경 통제 — 하늘길부터 좁아집니다');
  });
});

describe('역병: 옛 저장', () => {
  /** 이번에 생긴 필드를 지운 저장본 */
  const oldSave = (w: World): World => {
    const o = JSON.parse(JSON.stringify(w));
    for (const r of o.regions) {
      delete r.measureLevel;
      delete r.calmDays;
    }
    delete o.hum.alertHold;
    delete o.hum.reportAt;
    delete o.hum.liftAt;
    return o as World;
  };

  it('첫 보고 전의 저장: 이어서 돌고, 첫 보고도 한 번 열린다', () => {
    const w0 = bioWorld();
    for (let i = 0; i < 100; i++) tick(w0);
    expect(w0.alertAt[1]).toBe(-1);
    const w = oldSave(w0);
    let reports = 0;
    for (let i = 0; i < 600 && !w.ended; i++) {
      if (w.event?.kind === 'report') reports++;
      tick(w);
    }
    expect(reports).toBe(1);
    expect(w.alertAt[1]).toBe(w.hum.reportAt);
    for (const r of w.regions) {
      expect(Number.isFinite(r.measureLevel)).toBe(true);
      expect(Number.isFinite(r.calmDays)).toBe(true);
      expect(Number.isFinite(r.distancing)).toBe(true);
    }
  });

  it('봉쇄 중의 저장: 없는 단계는 0 으로 읽고 다음 날 다시 맞춘다', () => {
    const w0 = bioWorld();
    while (w0.alertAt[3] < 0 && !w0.ended) tick(w0);
    const w = oldSave(w0);
    expect(w.regions[0].measureLevel).toBeUndefined();
    tick(w);
    for (const r of living(w)) expect(r.measureLevel).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < 300 && !w.ended; i++) tick(w);
    for (const r of w.regions) {
      expect(Number.isFinite(r.measureLevel)).toBe(true);
      expect(Number.isFinite(r.compliance)).toBe(true);
    }
  });
});

describe('역병: 첫 보고', () => {
  it('경보가 오르기 전, 노출이 10 에 닿으면 열리고 답을 들을 때까지 판이 멈춘다', () => {
    const w = bioWorld();
    untilEvent(w);
    const ev = w.event;
    if (!ev) throw new Error('no event');
    expect(ev.kind).toBe('report');
    expect(ev.at).toBe(w.tick);
    expect(w.hum.reportAt).toBe(w.tick);
    expect(w.alert).toBe(0);
    expect(w.alertAt[1]).toBe(-1);
    expect(w.exposure).toBeGreaterThanOrEqual(T.report.exposure);
    expect(ev.choices.map((x) => x.id)).toEqual(['leave', 'bury']);
    expect(ev.choices[1].cost).toBe(T.report.cost);
    expect(eventText(content, w, ev).title).toBe('첫 보고');
    step(w, content);
    expect(w.tick).toBe(ev.at);
  });

  it('보고가 열린 날에는 노출이 문턱을 넘어도 경보가 오르지 않는다', () => {
    const w = bioWorld();
    w.exposure = 30;
    step(w, content);
    expect(w.event?.kind).toBe('report');
    expect(w.exposure).toBeGreaterThanOrEqual(T.alert.thresholds[0]);
    expect(w.alert).toBe(0);
    expect(choose(w, content, 'leave')).toBe(true);
    expect(w.alert).toBe(1);
  });

  it('그대로 두면 그날로 경보가 주의로 오르고, 국면도 그날 바뀐다', () => {
    const w = bioWorld();
    untilEvent(w);
    const at = w.tick;
    const insight = w.insight;
    expect(w.phase).toBe(1);
    expect(choose(w, content, 'leave')).toBe(true);
    expect(w.event).toBeNull();
    expect(w.alert).toBe(1);
    expect(w.alertAt[1]).toBe(at);
    expect(w.phase).toBe(2);
    expect(w.exposure).toBeGreaterThanOrEqual(T.alert.thresholds[0]);
    expect(w.insight).toBe(insight);
    expect(w.found.report_buried).toBeUndefined();
    // 고른 답이 먼저 적히고, 그 결과가 뒤따른다
    expect(w.log.slice(-3).map((e) => formatLog(content, e, 'bio'))).toEqual([
      '첫 보고 — 위로 올라갔습니다',
      '경보 격상 — 주의',
      '국면 전환 — Ⅱ 발현',
    ]);
    // 다음 날 국면 전환이 한 번 더 적히지 않는다 (화면이 그 줄로 다시 멈추지 않는다)
    step(w, content);
    expect(w.log.filter((e) => e.code === 'phase' && e.args.phase === 2).length).toBe(1);
  });

  it('덮으면 통찰 3 을 내고 노출이 5 내려가며, 30일 동안 경보가 오르지 않는다', () => {
    const w = bioWorld();
    untilEvent(w);
    const at = w.tick;
    const hold = at + T.report.hold;
    w.insight = 5;
    const exposure = w.exposure;
    expect(choose(w, content, 'bury')).toBe(true);
    expect(w.event).toBeNull();
    expect(w.exposure).toBeCloseTo(exposure - T.report.bury, 9);
    expect(w.hum.alertHold).toBe(hold);
    // 발견 「묻힌 첫 보고」의 보상 1 이 돌아온다 (지금의 세계)
    expect(w.found.report_buried).toBe(at);
    expect(w.insight).toBe(5 - T.report.cost + 1);
    expect(w.phase).toBe(1);
    // 덮었다는 줄이 먼저, 그 대가로 얻은 발견이 뒤에 적힌다
    const tail = w.log.slice(-2);
    expect(tail.map((e) => e.code)).toEqual(['choice', 'discovery']);
    expect(formatLog(content, tail[0], 'bio')).toBe('첫 보고 — 윗선에서 덮였습니다');
    // 노출을 주의 문턱 위에 붙잡아 두어도 정한 날까지는 오르지 않는다
    while (w.tick < hold) {
      w.exposure = 30;
      step(w, content);
      if (w.tick < hold) expect(w.alert).toBe(0);
    }
    expect(w.alert).toBe(1);
    expect(w.alertAt[1]).toBe(hold);
  });

  it('통찰이 모자라면 덮을 수 없다', () => {
    const w = bioWorld();
    untilEvent(w);
    w.insight = T.report.cost - 1;
    expect(choose(w, content, 'bury')).toBe(false);
    expect(w.event?.kind).toBe('report');
    expect(choose(w, content, 'leave')).toBe(true);
    expect(w.insight).toBe(T.report.cost - 1);
  });

  it('한 판에 한 번만 열린다', () => {
    const w = bioWorld();
    untilEvent(w);
    w.insight = 10;
    expect(choose(w, content, 'bury')).toBe(true);
    // 덮은 뒤 노출이 다시 10 을 넘어도 새 보고는 없다
    w.exposure = 15;
    step(w, content);
    expect(w.event).toBeNull();
    let more = 0;
    while (!w.ended) {
      if (w.event) more++;
      tick(w);
    }
    expect(more).toBe(0);
  });

  it('「마지막 기지」는 노출이 가라앉아도 처음 건 주의 경보 아래로 내려가지 않는다', () => {
    const w = bioWorld('bio-6');
    expect(w.alert).toBe(1);
    let lowest = 4;
    for (let i = 0; i < 400 && !w.ended; i++) {
      tick(w);
      lowest = Math.min(lowest, w.alert);
    }
    expect(lowest).toBe(1);
    expect(w.log.some((e) => e.code === 'alertDown' && e.args.level === 0)).toBe(false);
    // 위로 오른 경보는 주의까지는 내려간다
    w.alert = 2;
    w.exposure = 5;
    step(w, content);
    expect(w.alert).toBe(1);
    step(w, content);
    expect(w.alert).toBe(1);
  });

  it('경보의 바닥은 스테이지가 처음부터 건 단계뿐이다', () => {
    const w = bioWorld('bio-1');
    w.alert = 1;
    w.alertAt[1] = 0;
    w.exposure = 5;
    step(w, content);
    expect(w.alert).toBe(0);
  });

  it('처음부터 주의 경보인 「마지막 기지」에는 없다', () => {
    const w = bioWorld('bio-6');
    expect(w.alertAt[1]).toBe(0);
    let events = 0;
    while (!w.ended) {
      if (w.event) events++;
      tick(w);
    }
    expect(events).toBe(0);
    expect(w.hum.reportAt).toBe(-1);
  });
});

describe('StageMods.publicTrust (사회적 신뢰)', () => {
  /** 「서류상 1위」의 신뢰 배율만 바꾼 콘텐츠 */
  const withTrust = (v: number | undefined): Content => ({
    ...content,
    stages: content.stages.map((s) => (s.id === 'bio-4' ? { ...s, mods: { ...s.mods, publicTrust: v } } : s)),
  });

  it('「서류상 1위」는 0.7~0.8 사이의 신뢰 배율을 쓴다', () => {
    const st = content.stages.find((s) => s.id === 'bio-4');
    expect(st?.title).toBe('서류상 1위');
    expect(st?.mods?.publicTrust).toBeGreaterThanOrEqual(0.7);
    expect(st?.mods?.publicTrust).toBeLessThanOrEqual(0.8);
  });

  it('기본값은 1 이고, 배율은 모든 권역의 순응과 접종 의향에 곱해진다', () => {
    const trust = content.stages.find((s) => s.id === 'bio-4')?.mods?.publicTrust ?? 1;
    const oneDay = (c: Content): World => {
      const w = bioWorld('bio-4', 5, 'current', c);
      // 접종이 이미 시작됐다고 두고 하루를 진행한다 (첫날에는 사망이 없어 두려움이 순응을 올리지 않는다)
      w.hum.vaccine = true;
      w.hum.vaccineEff = T.bio.vaccineEff;
      step(w, c);
      return w;
    };
    const low = oneDay(content);
    const unset = oneDay(withTrust(undefined));
    const one = oneDay(withTrust(1));
    expect(trust).toBeLessThan(1);
    for (let i = 0; i < low.regions.length; i++) {
      expect(unset.regions[i].compliance).toBe(one.regions[i].compliance);
      expect(unset.regions[i].V).toBe(one.regions[i].V);
      expect(unset.regions[i].V).toBeGreaterThan(0);
      expect(low.regions[i].compliance).toBeCloseTo(unset.regions[i].compliance * trust, 9);
      expect(low.regions[i].V / unset.regions[i].V).toBeCloseTo(trust, 9);
    }
  });
});
