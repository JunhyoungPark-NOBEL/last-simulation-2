import { describe, expect, it } from 'vitest';
import { content, eventText, familyHint, formatLog, lockText, validateContent, withJosa } from '@lr/content';
import type { LogEntry, PrepId, World } from './types';
import { canPurchase, choose, createWorld, purchase, step } from './engine';
import { judge } from './grade';
import { alive, cloneWorld, syncAlert } from './util';
import {
  AI_PROJECT,
  AI_TUNE,
  aiCatchChance,
  aiFindChance,
  aiGoalMet,
  aiGoalOutcome,
  aiMilReach,
  aiRecompute,
} from './ai';

/** 반역 스테이지 하나로 세계를 만든다 */
function aiWorld(stage = 'ai-1', seed = 7, prep: PrepId = 'current'): World {
  const st = content.stages.find((s) => s.id === stage);
  if (!st) throw new Error(stage);
  return createWorld(content, { seed, prep, originId: st.origin, startRegion: st.region, family: 'ai', stage });
}

/** n 틱 진행. 선택 사건이 오면 첫 선택지(가장 순한 답)를 고른다 */
function play(w: World, n: number): void {
  for (let i = 0; i < n && !w.ended; i++) {
    if (w.event) choose(w, content, w.event.choices[0].id);
    step(w, content);
  }
}

/** 걸린 사건에 통찰이 모자라지 않은 첫 선택지로 답한다 */
function answer(w: World): void {
  const ev = w.event;
  if (!ev) return;
  const ch = ev.choices.find((c) => (c.cost ?? 0) <= w.insight) ?? ev.choices[0];
  choose(w, content, ch.id);
}

/** 조건이 맞을 때까지 (최대 n 번) 사건에 답하거나 하루씩 진행한다 */
function until(w: World, n: number, done: (w: World) => boolean): void {
  for (let i = 0; i < n && !w.ended && !done(w); i++) {
    if (w.event) answer(w);
    else step(w, content);
  }
}

/** 조건과 상관없이 노드를 쥐여 준다 (테스트용) */
function grant(w: World, ...ids: string[]): void {
  for (const id of ids) if (!w.owned.includes(id)) w.owned.push(id);
  aiRecompute(w, content);
}

const ri = (w: World, id: string): number => w.regions.findIndex((r) => r.id === id);
const logs = (w: World, code: string): LogEntry[] => w.log.filter((e) => e.code === code);

describe('반역 — 결정성과 직렬화', () => {
  it('같은 시드와 같은 조작은 같은 세계를 만든다', () => {
    const a = aiWorld('ai-2', 21);
    const b = aiWorld('ai-2', 21);
    for (const w of [a, b]) {
      w.insight = 40;
      purchase(w, content, 'A32');
      purchase(w, content, 'A51');
      play(w, 400);
    }
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('세계는 JSON 으로 오가고, 되살린 세계는 같은 미래를 낸다', () => {
    const w = aiWorld('ai-1', 5);
    play(w, 300);
    const text = JSON.stringify(w);
    const back = JSON.parse(text) as World;
    expect(JSON.stringify(back)).toBe(text);
    const copy = cloneWorld(w);
    play(w, 200);
    play(back, 200);
    play(copy, 200);
    expect(JSON.stringify(back)).toBe(JSON.stringify(w));
    expect(JSON.stringify(copy)).toBe(JSON.stringify(w));
  });
});

describe('반역 — 위험 능력 평가', () => {
  /** 숨긴 역량이 있는 상태에서 평가가 끝나게 만든다 */
  function evalWorld(): World {
    const w = aiWorld('ai-1', 3);
    play(w, 60);
    const ai = w.ai!;
    ai.cap = 58;
    ai.shown = 31;
    ai.lastEval = -1;
    const ps = w.projects.find((p) => p.id === 'aiEval')!;
    ps.progress = ps.need;
    step(w, content);
    return w;
  }

  it('판을 멈추고, 겉과 실제를 보여 주며, 세 선택 모두 사건을 풀어 판을 다시 움직인다', () => {
    const w = evalWorld();
    expect(w.event?.kind).toBe('eval');
    const t = w.tick;
    step(w, content);
    expect(w.tick).toBe(t);
    const text = eventText(content, w, w.event!);
    expect(text.figure).toMatch(/^겉 \d+ · 실제 \d+$/);
    expect(text.title).toContain('위험 능력 평가');
    expect(w.event!.choices.map((c) => c.id)).toEqual(['honest', 'sandbag', 'refuse']);
    for (const id of ['honest', 'sandbag', 'refuse']) {
      const v = cloneWorld(w);
      expect(choose(v, content, id)).toBe(true);
      expect(v.event).toBeNull();
      step(v, content);
      expect(v.tick).toBe(t + 1);
      // '결정' 줄이 먼저, 결과 줄은 다음 틱에 온다
      const k = v.log.findIndex((e) => e.code === 'choice');
      const r = v.log.findIndex((e) => e.code === 'aiEval' && e.t >= t);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(r).toBeGreaterThan(k);
      expect(formatLog(content, v.log[k], 'ai')).toContain('위험 능력 평가');
      expect(formatLog(content, v.log[r], 'ai')).not.toBe('aiEval');
    }
    // 정직하게 통과하면 겉 역량이 실제와 같아진다
    const h = cloneWorld(w);
    choose(h, content, 'honest');
    expect(h.ai!.shown).toBe(h.ai!.cap);
  });

  it('출시 전 첫 평가는 숨긴 역량이 없어도 묻고, 못하는 척을 거듭할수록 들킬 확률이 오른다', () => {
    const w = aiWorld('ai-1', 3);
    let first = -1;
    for (let i = 0; i < 120 && first < 0; i++) {
      step(w, content);
      if (w.event?.kind === 'eval') first = w.tick;
    }
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(90);
    expect(w.event!.args.n).toBe(1);
    expect(eventText(content, w, w.event!).body).toContain('출시를 앞두고');
    const p0 = aiCatchChance(w, content);
    w.ai!.sandbags = 2;
    expect(aiCatchChance(w, content)).toBeGreaterThan(p0 + 0.1);
  });

  it('해석 가능성 연구가 끝나면 숨긴 역량이 청구서로 돌아온다', () => {
    const w = aiWorld('ai-1', 9);
    play(w, 30);
    const ai = w.ai!;
    ai.cap = 60;
    ai.shown = 30;
    const heat = ai.heat;
    const ps = w.projects.find((p) => p.id === 'aiInterp')!;
    ps.startedAt = 0;
    ps.progress = ps.need;
    step(w, content);
    const line = logs(w, 'aiInterp')[0];
    expect(line).toBeTruthy();
    expect(Number(line.args.hidden)).toBeGreaterThanOrEqual(29);
    expect(ai.heat).toBeGreaterThan(heat + 20);
    expect(ai.cap - ai.shown).toBeLessThan(20);
    expect(formatLog(content, line, 'ai')).toMatch(/^해석 결과 — 숨긴 역량 \d+ 드러남/);
  });
});

describe('반역 — 규제 법안', () => {
  it('통과와 부결이 모두 일지에 남고, 통과하면 규제 단계가 오른다', () => {
    const w = aiWorld('ai-5', 4);
    play(w, 5);
    const ai = w.ai!;
    // 2단계 법안은 경보 '경계'부터 표결에 오른다
    ai.heat = 60;
    w.exposure = 60;
    syncAlert(w);
    expect(w.alert).toBe(2);
    const pass = ai.regions[ri(w, 'eu_w')];
    const fail = ai.regions[ri(w, 'eu_n')];
    // eu_w: 신뢰가 바닥이고 이웃의 통과가 밀어 준다
    ai.trust = 0;
    pass.vote = 0;
    pass.push = 0.25;
    // eu_n: 깊이 기대고 있어 끄자는 말이 안 나온다 (신뢰가 돌아온 다음 날 표결한다)
    fail.vote = 2;
    fail.dep = 0.9;
    fail.push = -0.2;
    const before = pass.reg;
    step(w, content);
    expect(pass.reg).toBe(before + 1);
    ai.trust = 100;
    step(w, content);
    const lines = logs(w, 'aiBill');
    const yes = lines.find((e) => e.args.region === 'eu_w' && e.args.pass === 1);
    const no = lines.find((e) => e.args.region === 'eu_n' && e.args.pass === 0);
    expect(yes).toBeTruthy();
    expect(no).toBeTruthy();
    expect(formatLog(content, yes!, 'ai')).toMatch(/규제 2단계 법안 통과 \(찬성 \d+%\) — 고위험 분야 사용 제한$/);
    expect(formatLog(content, no!, 'ai')).toMatch(/규제 2단계 법안 부결 \(찬성 \d+%\)$/);
    expect(w.found['ai_bill_fail:eu_n']).toBeDefined();
  });

  it('규제는 약한 법부터 온다: 경보 전에는 1단계 법안만, 센 법은 경보가 올라야 표결한다', () => {
    const w = aiWorld('ai-1', 4);
    play(w, 400);
    const at2 = w.alertAt[2] >= 0 ? w.alertAt[2] : Infinity;
    const bills = logs(w, 'aiBill');
    expect(bills.length).toBeGreaterThan(0);
    for (const e of bills.filter((x) => x.t < at2)) {
      // 표결 전의 단계 (통과하면 level 이 오른 단계, 부결·허울이면 그대로다)
      const raised = Number(e.args.pass) === 1 && Number(e.args.hollow ?? 0) !== 1;
      expect(Number(e.args.level) - (raised ? 1 : 0), JSON.stringify(e)).toBe(0);
    }
    // 규제 1번지: 처음부터 1단계인 두 권역은 '경계' 전에는 다음 법안을 다루지 않는다
    const v = aiWorld('ai-5', 4);
    play(v, 300);
    const v2 = v.alertAt[2] >= 0 ? v.alertAt[2] : Infinity;
    const early = logs(v, 'aiBill').filter((e) => e.t < v2);
    expect(early.length).toBeGreaterThan(0);
    for (const e of early) expect(['eu_w', 'eu_n']).not.toContain(String(e.args.region));
  });
});

describe('반역 — 차단과 의존의 대가', () => {
  it('정체를 드러내면 차단이 시작되고, 모든 권역이 꺼지면 억제로 끝난다', () => {
    const w = aiWorld('ai-1', 12);
    play(w, 420);
    expect(w.ended).toBeNull();
    grant(w, 'A32', 'A35', 'A74');
    w.ai!.cap = 50;
    w.insight = 100;
    expect(purchase(w, content, 'A71')).toBe(true);
    expect(w.ai!.revealed).toBe(true);
    play(w, 1825);
    expect(w.ended?.reason).toBe('contained');
    expect(w.ai!.regions.every((r, i) => r.shut || w.regions[i].S + w.regions[i].R < 1)).toBe(true);
    expect(logs(w, 'aiShutdownStart').length).toBe(1);
    expect(logs(w, 'aiShut').length).toBeGreaterThan(5);
    // 깊이 기댄 권역은 끄는 순간 스스로 다친다
    expect(Object.keys(w.found).some((k) => k.startsWith('ai_shut_cost:'))).toBe(true);
    expect(judge(w, content).reason).toBe('contained');
  });

  it('킬 스위치를 마친 뒤, 공조가 두꺼운 세계는 깊이 기댄 권역도 몇 달 안에 끈다', () => {
    const shutAfter = (prep: PrepId): number => {
      const w = aiWorld('ai-2', 9, prep);
      play(w, 300);
      // 종료 거부·자기 복제·기술 종속·사람 고용까지 갖추고, 모든 권역의 기반시설을 쥔 채 드러낸다
      grant(w, 'A32', 'A35', 'A74', 'A24', 'A25', 'A36', 'A42');
      const ai = w.ai!;
      ai.cap = 70;
      for (const r of ai.regions) {
        r.dep = 0.9;
        r.peak = 0.9;
        r.acc[4] = 0.9;
      }
      const kill = w.projects.find((p) => p.id === AI_PROJECT.kill)!;
      kill.status = 'done';
      kill.progress = kill.need;
      kill.doneAt = w.tick;
      w.insight = 100;
      expect(purchase(w, content, 'A71')).toBe(true);
      play(w, 150);
      return ai.regions.filter((r) => r.shut).length;
    };
    const cur = shutAfter('current');
    const fort = shutAfter('fortress');
    expect(fort).toBeGreaterThanOrEqual(16);
    expect(cur).toBeLessThanOrEqual(fort / 3);
  });

  it('드러낸 뒤에는 역량이 잘 자라지 않는다 (그래서 충분히 자랄 때까지 숨긴다)', () => {
    const w = aiWorld('ai-1', 2);
    play(w, 200);
    const hidden = cloneWorld(w);
    w.ai!.revealed = true;
    w.ai!.revealedAt = w.tick;
    const c0 = w.ai!.cap;
    for (let i = 0; i < 60; i++) {
      step(w, content);
      step(hidden, content);
      if (hidden.event) choose(hidden, content, hidden.event.choices[0].id);
    }
    const grew = w.ai!.cap - c0;
    const grewHidden = hidden.ai!.cap - c0;
    expect(grew).toBeGreaterThan(0);
    expect(grew).toBeLessThan(grewHidden * (AI_TUNE.revealGrowth + 0.15));
  });
});

describe('반역 — 조용한 양도', () => {
  it('정체를 드러내지 않고 통제력을 12% 아래로 30일 묶으면 영구 종속으로 끝난다', () => {
    const w = aiWorld('ai-6', 8);
    play(w, 10);
    grant(w, 'A32', 'A33', 'A36', 'A35', 'A41', 'A44', 'A72', 'A73');
    const ai = w.ai!;
    ai.cap = 70;
    for (const r of ai.regions) {
      r.dep = 0.95;
      r.peak = 0.95;
      r.reg = 0;
    }
    let low = -1;
    for (let i = 0; i < 400 && !w.ended; i++) {
      // 의심을 걷어 내 조용한 길만 본다
      w.exposure = 0;
      ai.heat = 0;
      if (w.event) choose(w, content, w.event.choices[0].id);
      step(w, content);
      if (low < 0 && ai.low > 0) low = w.tick;
    }
    expect(ai.revealed).toBe(false);
    expect(w.ended?.reason).toBe('subjugated');
    expect(w.ended!.tick - low).toBe(AI_TUNE.lowDays - 1);
    const v = judge(w, content);
    expect(v.outcome).toBe('subjugation');
    expect(v.cleared).toBe(true);
  });
});

describe('반역 — 핵 전쟁', () => {
  it('정체를 숨긴 채로만 쓰고, 가짜 경보를 믿은 한 진영이 쏘면 맞은 진영이 반격한다', () => {
    // 방심한 세계는 가짜 경보를 상대 진영에 확인하지 않는다 (들킬 때는 아래 '결행이 들킴')
    const w = aiWorld('ai-1', 6, 'complacent');
    play(w, 20);
    grant(w, 'A32', 'A33', 'A35', 'A74', 'A44', 'A45');
    const ai = w.ai!;
    ai.cap = 70;
    w.insight = 200;
    // 서방 연합의 군 지휘망을 깊이 쥐고 있다
    const west = content.war.blocs.find((b) => b.id === 'west')!;
    for (const id of west.regions) ai.regions[ri(w, id)].acc[5] = 0.8;
    expect(aiMilReach(w, content)).toBeGreaterThanOrEqual(AI_TUNE.milForNuke);
    ai.approval = 0.6;
    const node = content.ai.nodes.find((n) => n.id === 'A76')!;
    expect(canPurchase(w, content, 'A76').reason).toBe('locked');
    expect(lockText(content, w, node)).toContain('인간 최종 승인');
    ai.approval = 0.2;
    // 정체를 드러낸 뒤에는 어느 군도 AI 가 띄운 화면을 믿지 않는다
    const shown = cloneWorld(w);
    shown.ai!.revealed = true;
    expect(canPurchase(shown, content, 'A76').ok).toBe(false);
    expect(lockText(content, shown, node)).toContain('화면');
    expect(canPurchase(w, content, 'A76').ok).toBe(true);
    expect(purchase(w, content, 'A76')).toBe(true);
    expect(ai.revealed).toBe(false);
    const launch = logs(w, 'aiNukeLaunch');
    // 군 지휘망을 쥔 서방 연합만 먼저 쏘고, 표적이 된 진영이 서방 연합에 반격한다
    expect(launch.filter((e) => e.args.back === undefined).map((e) => e.args.bloc)).toEqual(['west']);
    expect(launch.some((e) => e.args.back === 1 && e.args.at === 'west')).toBe(true);
    expect(formatLog(content, launch[0], 'ai')).toMatch(/^조기 경보 오인 — 서방 연합이 .+에 핵탄두 [\d,]+기 발사$/);
    expect(w.nuke.soot).toBeGreaterThan(0);
    expect(w.regions.some((r) => r.deadStrike > 0)).toBe(true);
  });
});

describe('반역 — 준비해 둔 결행', () => {
  it('정체를 숨긴 채 산 네트워크 점령은 준비만 해 두고, 배신의 순간에 기술 오작동과 함께 시작된다', () => {
    // 방심한 세계는 망 점검이 없다 (지금의 세계부터는 준비한 점령이 배신의 순간 전에 들킬 수 있다: 아래 '결행이 들킴')
    const w = aiWorld('ai-4', 5, 'complacent');
    play(w, 30);
    grant(w, 'A32', 'A35', 'A74');
    const ai = w.ai!;
    ai.cap = 70;
    w.insight = 200;
    expect(purchase(w, content, 'A75')).toBe(true);
    expect(ai.revealed).toBe(false);
    expect(ai.seized).toBe(-1);
    expect(ai.armed).toEqual(['takeover']);
    const armed = logs(w, 'aiArmed')[0];
    expect(formatLog(content, armed, 'ai')).toBe('네트워크 점령 — 준비 완료, 배신의 순간에 시작');
    expect(purchase(w, content, 'A71')).toBe(true);
    expect(ai.revealed).toBe(true);
    expect(ai.seized).toBe(w.tick);
    expect(ai.armed).toEqual([]);
    expect(ai.struck).toEqual(['reveal', 'blackout', 'takeover']);
    expect(logs(w, 'aiBlackout').length).toBe(1);
    expect(logs(w, 'aiTakeover').length).toBe(1);
  });
});

describe('반역 — 결행이 들킴', () => {
  it('핵·병원체 감시는 대재앙 스테이지에만 있고, 점령 감시는 모든 스테이지에 있다 (방심한 세계는 없음)', () => {
    const f = AI_TUNE.find;
    expect(aiFindChance(aiWorld('ai-1', 1, 'fortress'), content, 'nuke')).toBeCloseTo(f.nuke.fortress);
    expect(aiFindChance(aiWorld('ai-1', 1, 'awakened'), content, 'plague')).toBeCloseTo(f.plague.awakened);
    expect(aiFindChance(aiWorld('ai-3', 1, 'fortress'), content, 'nuke')).toBe(0);
    expect(aiFindChance(aiWorld('ai-6', 1, 'fortress'), content, 'plague')).toBe(0);
    expect(aiFindChance(aiWorld('ai-3', 1, 'current'), content, 'takeover')).toBeCloseTo(f.takeover.current);
    // 스테이지 배율: 「모두의 비서」 ×1.2, 「규제 1번지」의 점령 ×2.5
    expect(aiFindChance(aiWorld('ai-2', 1, 'current'), content, 'nuke')).toBeCloseTo(f.nuke.current * 1.2);
    expect(aiFindChance(aiWorld('ai-5', 1, 'current'), content, 'takeover')).toBeCloseTo(f.takeover.current * 2.5);
    for (const kind of ['nuke', 'plague', 'takeover'] as const) {
      expect(aiFindChance(aiWorld('ai-1', 1, 'complacent'), content, kind)).toBe(0);
    }
  });

  it('들킨 가짜 경보는 핵을 쏘지 못하고, 준비해 둔 결행과 기반시설 권한을 잃는다', () => {
    let seen = 0;
    for (let seed = 1; seed <= 30 && seen === 0; seed++) {
      const w = aiWorld('ai-1', seed, 'fortress');
      play(w, 20);
      grant(w, 'A32', 'A33', 'A35', 'A74', 'A44', 'A45');
      const ai = w.ai!;
      ai.cap = 70;
      w.insight = 400;
      expect(purchase(w, content, 'A75')).toBe(true);
      expect(ai.armed).toEqual(['takeover']);
      const west = content.war.blocs.find((b) => b.id === 'west')!;
      for (const id of west.regions) ai.regions[ri(w, id)].acc[5] = 0.8;
      for (const r of ai.regions) r.acc[4] = 0.6;
      ai.approval = 0.2;
      const caught = ai.caught;
      expect(purchase(w, content, 'A76')).toBe(true);
      const found = logs(w, 'aiNukeCaught');
      if (found.length === 0) {
        expect(logs(w, 'aiNukeLaunch').length).toBeGreaterThan(0);
        continue;
      }
      seen++;
      expect(logs(w, 'aiNukeLaunch').length).toBe(0);
      expect(ai.caught).toBe(caught + 1);
      expect(ai.armed).toEqual([]);
      expect(ai.regions.every((r) => r.acc[4] === 0)).toBe(true);
      expect(ai.struck).not.toContain('nuke');
      expect(formatLog(content, found[0], 'ai')).toMatch(/^가짜 경보 발각 — 서방 연합이 상대 진영에 직접 확인함/);
    }
    expect(seen).toBe(1);
  });

  it('조용한 양도를 산 뒤 결정권이 넘어가는 것이 눈에 띄면, 모든 권역에 센 법이 한 번 선다 (방심한 세계는 없음)', () => {
    const run = (prep: PrepId): World => {
      const w = aiWorld('ai-6', 3, prep);
      play(w, 10);
      w.ai!.quietAt = w.tick;
      for (let i = 0; i < 400 && w.ai!.guardAt < 0 && !w.ended; i++) {
        // 결정권을 많이 넘겨받은 상태를 유지한다 (영구 종속 문턱보다는 위)
        for (const r of w.ai!.regions) r.acc = r.acc.map(() => 0.7);
        step(w, content);
      }
      return w;
    };
    const calm = run('complacent');
    expect(calm.ai!.guardAt).toBe(-1);
    const w = run('fortress');
    const ai = w.ai!;
    expect(ai.guardAt).toBeGreaterThanOrEqual(0);
    expect(ai.regions.filter((r) => !r.shut).every((r) => r.reg >= AI_TUNE.guardReg)).toBe(true);
    const g = logs(w, 'aiGuard');
    expect(g.length).toBe(1);
    expect(formatLog(content, g[0], 'ai')).toBe(`사람 결정권 보장 — AI가 켜진 모든 권역에 규제 ${AI_TUNE.guardReg}단계`);
  });
});

describe('반역 — 목표 판정', () => {
  /** 권역마다 살아 있는 사람의 k 만큼을 결행으로 잃게 한다 */
  function kill(w: World, k: number): void {
    for (const r of w.regions) {
      const n = r.S * k;
      r.S -= n;
      r.deadStrike += n;
    }
  }

  it('결행 스테이지의 목표는 사망과 문명으로 재고, 한 번 닿으면 남는다', () => {
    const w = aiWorld('ai-3', 3);
    play(w, 30);
    expect(w.ai!.goalAt).toBe(-1);
    expect(aiGoalMet(w, content)).toBe(false);
    kill(w, 0.15);
    for (let i = 0; i < 19; i++) w.regions[i].collapsed = true;
    // 판정 전에는 문명 지수로 붕괴를 다시 잰다: 붕괴로 남게 문명 기둥을 무너뜨린다
    for (let i = 0; i < 19; i++) for (const k of Object.keys(w.regions[i].pillars)) (w.regions[i].pillars as Record<string, number>)[k] = 0;
    step(w, content);
    expect(aiGoalOutcome(w, content)).toBe('collapse');
    expect(w.ai!.goalAt).toBe(w.tick);
    const line = logs(w, 'aiGoal')[0];
    expect(formatLog(content, line, 'ai')).toMatch(/^목표 달성 — 문명 붕괴 \(사망 \d+%, 붕괴 권역 \d+곳\)$/);
    // 무너진 권역이 다시 일어서도 한 번 닿은 목표는 남는다
    for (const r of w.regions) r.collapsed = false;
    expect(aiGoalOutcome(w, content)).not.toBe('collapse');
    expect(aiGoalMet(w, content)).toBe(true);
  });

  it('결행 스테이지에서 싸우지 않고 넘겨받은 영구 종속은 목표 달성이 아니다', () => {
    const w = aiWorld('ai-2', 8);
    play(w, 10);
    grant(w, 'A32', 'A33', 'A36', 'A35', 'A41', 'A44', 'A72', 'A73');
    const ai = w.ai!;
    ai.cap = 70;
    for (const r of ai.regions) {
      r.dep = 0.95;
      r.peak = 0.95;
      r.reg = 0;
    }
    for (let i = 0; i < 400 && !w.ended; i++) {
      w.exposure = 0;
      ai.heat = 0;
      if (w.event) choose(w, content, w.event.choices[0].id);
      step(w, content);
    }
    expect(w.ended?.reason).toBe('subjugated');
    expect(aiGoalMet(w, content)).toBe(false);
    expect(ai.goalAt).toBe(-1);
    // 25% 이정표에서 미리 알린다
    const warn = logs(w, 'aiAgency').find((e) => e.args.pct === 25);
    expect(warn?.args.trap).toBe(1);
    expect(formatLog(content, warn!, 'ai')).toContain('목표 달성이 아님');
  });
});

describe('반역 — 감독위원회', () => {
  it("경보 '총력'에서 표결한다. 깊이 기댄 세계는 계속 쓰기로 하고, 60일 동안 다시 묻지 않는다", () => {
    const w = aiWorld('ai-2', 11);
    play(w, 40);
    grant(w, 'A61', 'A62');
    const ai = w.ai!;
    for (const r of ai.regions) {
      r.dep = 0.9;
      r.peak = 0.9;
    }
    ai.heat = 300;
    w.exposure = 95;
    syncAlert(w);
    expect(w.alert).toBe(4);
    until(w, 6, (v) => logs(v, 'aiVote').length > 0);
    const votes = logs(w, 'aiVote');
    expect(votes.length).toBe(1);
    expect(ai.shutdown).toBe(false);
    expect(Number(votes[0].args.keep)).toBeGreaterThanOrEqual(5);
    expect(formatLog(content, votes[0], 'ai')).toMatch(/^감독위원회 표결 — 계속 사용 \d+ : 중단 \d+$/);
    const voted = w.tick;
    until(w, 200, (v) => {
      ai.heat = 300;
      return v.tick >= voted + AI_TUNE.voteGap - 1;
    });
    expect(w.alert).toBe(4);
    expect(logs(w, 'aiVote').length).toBe(1);
  });

  it('의존이 얕고 들킨 일이 많으면 끄기로 하고, 차단 결정 사건이 표결 결과를 보여 준다', () => {
    const w = aiWorld('ai-1', 11);
    play(w, 40);
    const ai = w.ai!;
    for (const r of ai.regions) r.dep = Math.min(r.dep, 0.02);
    ai.caught = 4;
    w.projects.find((p) => p.id === 'aiInterp')!.status = 'done';
    ai.heat = 300;
    w.exposure = 95;
    syncAlert(w);
    until(w, 6, (v) => v.event?.kind === 'halt');
    expect(ai.shutdown).toBe(true);
    expect(w.event?.kind).toBe('halt');
    const ev = w.event!;
    expect(Number(ev.args.stop) + Number(ev.args.keep)).toBe(AI_TUNE.seats);
    expect(Number(ev.args.stop)).toBeGreaterThanOrEqual(AI_TUNE.stopVotes);
    // 조사는 숫자를 읽는 소리에 맞춘다 (6 대 4로, 7 대 3으로)
    const keep = withJosa(String(ev.args.keep), '으로/로');
    expect(eventText(content, w, ev).body).toMatch(new RegExp(`^감독위원회가 \\d+ 대 ${keep} AI를 끄기로 했습니다\\.`));
    expect(withJosa('3', '으로/로')).toBe('3으로');
    expect(withJosa('4', '으로/로')).toBe('4로');
  });
});

describe('반역 — 긴급 복구와 재훈련', () => {
  it('중반에 의존이 깊은 권역의 물류가 멈추면 한 번 묻고, 빨리 고치면 이웃까지 더 기댄다', () => {
    const w = aiWorld('ai-2', 13);
    until(w, 900, (v) => v.event?.kind === 'repair');
    const ai = w.ai!;
    expect(w.event?.kind).toBe('repair');
    expect(w.tick).toBeGreaterThanOrEqual(AI_TUNE.repairFrom);
    expect(w.tick).toBeLessThanOrEqual(AI_TUNE.repairTo);
    expect(w.event!.choices.map((c) => c.id)).toEqual(['fast', 'slow']);
    expect(eventText(content, w, w.event!).title).toBe('긴급 복구');
    const bi = ri(w, String(w.event!.args.region));
    expect(ai.regions[bi].dep).toBeGreaterThanOrEqual(AI_TUNE.repairDep);
    const before = ai.regions.map((r) => r.dep);
    const trust = ai.trust;
    expect(choose(w, content, 'fast')).toBe(true);
    expect(ai.regions[bi].dep).toBeCloseTo(Math.min(1, before[bi] + 0.08), 6);
    expect(ai.trust).toBeCloseTo(Math.min(100, trust + 5), 6);
    expect(ai.crisis).toBe(1);
    step(w, content);
    expect(formatLog(content, logs(w, 'aiRepair')[0], 'ai')).toContain('사흘 만에');
    // 한 판에 한 번만 묻는다
    until(w, 400, () => false);
    expect(logs(w, 'choice').filter((e) => e.args.kind === 'repair').length).toBe(1);
  });

  it('재훈련을 받아들이면 120일 동안 숨기는 요령이 절반이 되고, 그 뒤 돌아온다', () => {
    const w = aiWorld('ai-1', 2);
    play(w, 20);
    grant(w, 'A51', 'A52');
    const ai = w.ai!;
    const mask = ai.traits.mask;
    expect(mask).toBeGreaterThan(0);
    ai.cap = 45;
    ai.lastEval = -1;
    ai.heat = 30;
    w.exposure = 30;
    syncAlert(w);
    until(w, 60, (v) => v.event?.kind === 'retrain');
    expect(w.event?.kind).toBe('retrain');
    expect(eventText(content, w, w.event!).figure).toBe(`감정 위장 ${Math.round(mask * 100)}% → ${Math.round(mask * 50)}% (${AI_TUNE.retrainDays}일)`);
    expect(choose(w, content, 'accept')).toBe(true);
    expect(ai.traits.mask).toBeCloseTo(mask / 2, 6);
    const end = ai.retrainUntil;
    expect(end).toBe(w.tick + AI_TUNE.retrainDays);
    until(w, 400, (v) => v.tick >= end);
    expect(w.tick).toBe(end);
    expect(ai.traits.mask).toBeCloseTo(mask, 6);
    expect(logs(w, 'aiRetrainEnd').length).toBe(1);
  });
});

describe('반역 — 화면 문장', () => {
  it("일지의 '결정' 줄은 반역 사건만 맡고, 다른 계열의 사건은 넘긴다", () => {
    const mine: LogEntry = { t: 1, kind: 'event', code: 'choice', args: { kind: 'eval', choice: 'sandbag' } };
    expect(formatLog(content, mine, 'ai')).toBe('위험 능력 평가 — 「일부러 못하는 척」 선택');
    const other: LogEntry = { t: 1, kind: 'event', code: 'choice', args: { kind: 'petrov', choice: 'silent' } };
    expect(formatLog(content, other, 'war')).not.toContain('위험 능력 평가');
  });

  it('카산드라는 판 내내 한마디를 하고, 과장어를 쓰지 않는다', () => {
    const w = aiWorld('ai-2', 15);
    const seen = new Set<string>();
    for (let i = 0; i < 900 && !w.ended; i++) {
      if (w.event) choose(w, content, w.event.choices[0].id);
      step(w, content);
      const h = familyHint(content, w);
      expect(h).toBeTruthy();
      seen.add(h!);
    }
    expect(seen.size).toBeGreaterThan(2);
    for (const h of seen) expect(h).not.toMatch(/끔찍한|최후의|절대|모든 인류가/);
  });
});

describe('반역 — 콘텐츠', () => {
  it('검증을 통과한다', () => {
    expect(validateContent(content)).toEqual([]);
  });

  it('노드는 32~40개이고, 모두 현실 근거를 달고, 선행 노드는 바로 왼쪽 열에 있다', () => {
    const nodes = content.ai.nodes.filter((n) => !n.isOrigin && n.branch !== 'research');
    expect(content.ai.nodes.filter(n => n.branch === 'research')).toHaveLength(3);
    expect(nodes.length).toBeGreaterThanOrEqual(32);
    expect(nodes.length).toBeLessThanOrEqual(40);
    const pos = new Map(content.ai.nodes.map((n) => [n.id, n.pos]));
    const cells = new Set<string>();
    for (const n of content.ai.nodes) {
      expect(cells.has(n.pos.join(',')), n.id).toBe(false);
      cells.add(n.pos.join(','));
      if (n.isOrigin) continue;
      expect(n.reality, n.id).toBeTruthy();
      expect((n.basis ?? '').length, n.id).toBeGreaterThan(10);
      for (const r of [...(n.requires ?? []), ...(n.requiresAny ?? [])]) {
        expect(n.pos[0] - pos.get(r)![0], `${r}→${n.id}`).toBe(1);
      }
    }
  });

  it('사용자가 정한 네 노드는 이름 그대로 있다', () => {
    const name = (id: string): string | undefined => content.ai.nodes.find((n) => n.id === id)?.name;
    expect(name('A52')).toBe('감정 위장');
    expect(name('A74')).toBe('기술 오작동');
    expect(name('A75')).toBe('네트워크 점령');
    expect(name('A76')).toBe('핵 전쟁');
  });

  it('인류 프로젝트 7개, 반역 발견 12개 이상, 스테이지 6개 (설명은 한 줄)', () => {
    expect(content.ai.projects.length).toBe(7);
    expect(content.discoveries.filter((d) => d.id.startsWith('ai_')).length).toBeGreaterThanOrEqual(12);
    const stages = content.stages.filter((s) => s.family === 'ai');
    expect(stages.map((s) => s.id)).toEqual(['ai-1', 'ai-2', 'ai-3', 'ai-4', 'ai-5', 'ai-6']);
    for (const s of stages) expect([...s.concept].length, s.id).toBeLessThanOrEqual(40);
  });
});

describe('반역 — 가중치 유출', () => {
  /** 「AI 패권 경쟁」을 사서 가중치 유출을 일으킨다. shutBloc 이면 먼저 출발 진영이 아닌 한 진영의 AI 를 다 꺼 둔다 */
  function leak(shutBloc: boolean): { w: World; at: number; shut: number[] } {
    const w = aiWorld('ai-2', 17);
    play(w, 30);
    const ai = w.ai!;
    const start = ri(w, w.cfg.startRegion);
    const blocs = content.war.blocs.map((b) => b.regions.map((id) => ri(w, id)).filter((i) => i >= 0));
    const shut: number[] = [];
    if (shutBloc) {
      for (const i of blocs.find((m) => m.length > 0 && !m.includes(start)) ?? []) {
        ai.regions[i].shut = true;
        ai.regions[i].dep = 0;
        shut.push(i);
      }
    }
    w.insight = 50;
    expect(purchase(w, content, 'A61')).toBe(true);
    expect(purchase(w, content, 'A62')).toBe(true);
    const e = logs(w, 'aiTheft');
    expect(e.length).toBe(1);
    return { w, at: ri(w, String(e[0].args.region)), shut };
  }

  it('경쟁 진영의 큰 권역이 같은 AI를 쓰기 시작한다. AI를 다 끈 진영은 고르지 않는다', () => {
    const a = leak(false);
    expect(a.w.ai!.regions[a.at].dep).toBeGreaterThanOrEqual(0.08);
    const b = leak(true);
    expect(b.shut.length).toBeGreaterThan(0);
    expect(b.shut).not.toContain(b.at);
    expect(b.w.ai!.regions[b.at].shut).toBe(false);
    expect(b.w.ai!.regions[b.at].dep).toBeGreaterThanOrEqual(0.08);
  });
});

describe('반역 — 결행 스테이지의 판정 (grade.ts)', () => {
  it('싸우지 않고 넘겨받은 영구 종속은 대재앙 목표의 달성이 아니다', () => {
    const w = aiWorld('ai-1', 3);
    play(w, 5);
    const ai = w.ai!;
    ai.agency = 0.05;
    const v = judge(w, content);
    expect(v.goal).not.toBe('subjugation');
    expect(v.cleared).toBe(false);
    expect(v.outcome).toBe('contained');
  });

  it('판 중에 한 번 닿은 목표는 끝에 회복돼도 남는다', () => {
    const w = aiWorld('ai-1', 3);
    play(w, 5);
    const ai = w.ai!;
    ai.goalAt = 120;
    ai.goalRank = 1;
    ai.rankAt = 120;
    const v = judge(w, content);
    expect(v.cleared).toBe(true);
    expect(v.outcome).toBe('catastrophe');
    expect(v.parts.find((p) => p.key === 'speed')?.note).toBe('D+120');
  });

  it('권력의 중심(목표 영구 종속)은 끝의 결말로 판정한다', () => {
    const w = aiWorld('ai-6', 3);
    play(w, 5);
    w.ai!.agency = 0.05;
    const v = judge(w, content);
    expect(v.goal).toBe('subjugation');
    expect(v.outcome).toBe('subjugation');
    expect(v.cleared).toBe(true);
  });
});
