import { beforeEach, describe, expect, it, vi } from 'vitest';
import { content, PREP_ORDER } from '@lr/content';
import { createDefense } from '@lr/defense';
import { canPurchase, createWorld, judge } from '@lr/sim-core';
import type { PrepId } from '@lr/sim-core';

let storage: Map<string, string>;
beforeEach(() => {
  vi.resetModules();
  storage = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
});

function play(stage: string, prep: PrepId, discoveries: string[] = []) {
  const st = content.stages.find(s => s.id === stage)!;
  const world = createWorld(content, { family: st.family, stage, originId: st.origin, startRegion: st.region, prep, seed: 5 });
  world.found = Object.fromEntries(discoveries.map((id, i) => [id, i]));
  return { world, verdict: judge(world, content) };
}

describe('멸망 설계 난이도와 방어 지식', () => {
  it('실전 튜토리얼은 실제 판정에서만 경험치를 지급하고 건너뛰기·재판정·포기에는 지급하지 않는다', async () => {
    const { getMeta } = await import('./metaStore');
    const { S, selectStage, buy, advance, again, requestVerdict } = await import('./session');
    const { startTutorial, endTutorial } = await import('./tutorial');
    selectStage('bio-1');
    expect(startTutorial()).toBe(true);
    endTutorial();
    expect(getMeta().playerXp).toBe(0);
    const firstCard = content.bio.nodes.find(n => !n.isOrigin && canPurchase(S.world!, content, n.id).ok)!;
    expect(buy(firstCard.id)).toBe(true);
    S.world!.cfg.horizon = 12;
    advance(12);
    expect(S.verdict?.reason).toBe('horizon');
    expect(S.rewards?.find(line => line.kind === 'experience')?.amount).toBe(2);
    requestVerdict();
    again();
    requestVerdict();
    expect(getMeta().playerXp).toBe(2);
    expect(JSON.parse(storage.get('ls2.meta')!).playerXp).toBe(2);
  });

  it('같은 스테이지와 준비도는 새 판과 재도전의 시작 자원이 같다', async () => {
    const { recordRun } = await import('./codex');
    const { S, again, startRun } = await import('./session');
    startRun();
    const normal = S.world!.insight;
    const { world, verdict } = play('ai-1', 'complacent');
    const failed = { ...verdict, tick: 200, reason: 'horizon' as const, cleared: false };
    recordRun(world, failed);
    recordRun(world, failed);
    again();
    expect(S.world!.insight).toBe(normal);
    expect(S.world!.insightEarned).toBe(normal);
    recordRun(world, { ...verdict, cleared: true });
    recordRun(world, failed);
    again();
    expect(S.world!.insight).toBe(normal);
  });

  it('예전 저장의 재도전 표시도 게임 조건을 바꾸지 않는다', async () => {
    const rec = { score: 3200, band: 'C', outcome: 'contained', plays: 1, cleared: false, firstClear: '', retryEligible: true };
    storage.set('ls2.codex', JSON.stringify({ v: 2, found: {}, stages: {
      'ai-1|complacent': rec,
    } }));
    const { S, startRun } = await import('./session');
    startRun();
    expect(S.world!.insight).toBe(play('ai-1', 'complacent').world.insight);
  });

  it('스테이지마다 방심에서 시작하고 목표를 달성해야 바로 다음 난이도가 열린다', async () => {
    const { prepUnlocked, recordRun } = await import('./codex');
    const unlocked = () => PREP_ORDER.filter(p => prepUnlocked('ai-1', p));
    expect(unlocked()).toEqual(['complacent']);
    for (const [i, prep] of PREP_ORDER.entries()) {
      const { world, verdict } = play('ai-1', prep);
      expect(recordRun(world, { ...verdict, cleared: false }).unlockedPrep).toBeNull();
      expect(unlocked()).toEqual(PREP_ORDER.slice(0, i + 1));
      expect(recordRun(world, { ...verdict, cleared: true }).unlockedPrep).toBe(PREP_ORDER[i + 1] ?? null);
      expect(unlocked()).toEqual(PREP_ORDER.slice(0, i + 2));
      expect(recordRun(world, { ...verdict, cleared: true }).unlockedPrep).toBeNull();
    }
    expect(PREP_ORDER.filter(p => prepUnlocked('ai-2', p))).toEqual(['complacent']);
    expect(PREP_ORDER.filter(p => prepUnlocked('ai-3', p))).toEqual([]);
  });

  it('옛 기록의 가장 높은 시도와 낮은 단계는 보존하고, 선택·시작·다음·재시도에도 같은 규칙을 쓴다', async () => {
    storage.set('ls2.codex', JSON.stringify({
      v: 2, runs: 1, found: { ai_approval: 1 }, nodes: {},
      stages: { 'ai-1|awakened': { score: 120, band: 'D', outcome: 'contained', plays: 1, cleared: false, firstClear: '' } },
      last: { family: 'ai', stage: 'ai-1', prep: 'fortress' },
    }));
    const { knowledge, prepUnlocked, recordRun } = await import('./codex');
    const { S, again, nextDifficulty, nextStage, selectStage, setConfig, startRun } = await import('./session');
    expect(knowledge().found).toEqual([]);
    expect(knowledge().evidence).toEqual({});
    expect(PREP_ORDER.filter(p => prepUnlocked('ai-1', p))).toEqual(PREP_ORDER.slice(0, 3));
    expect(S.cfg.prep).toBe('awakened');
    selectStage('ai-6');
    expect(S.cfg.stage).toBe('ai-6'); // 잠겨도 공략을 읽을 수 있다
    startRun();
    expect(S.screen).toBe('setup');
    expect(S.world).toBeNull();
    selectStage('ai-1');
    setConfig({ prep: 'fortress' });
    expect(S.cfg.prep).toBe('awakened');
    const { world, verdict } = play('ai-1', 'awakened');
    S.world = world;
    S.record = recordRun(world, { ...verdict, cleared: true });
    nextDifficulty();
    expect(S.world?.cfg).toMatchObject({ stage: 'ai-1', prep: 'fortress' });
    nextStage();
    expect(S.world?.cfg).toMatchObject({ stage: 'ai-2', prep: 'complacent' });
    S.cfg = { ...S.cfg, prep: 'fortress' };
    again();
    expect(S.world?.cfg.prep).toBe('complacent');
  });

  it('관측 수와 무관하게 승리에서만 한 장을 지급하고, 높은 난이도에서 같은 카드만 강화한다', async () => {
    const { knowledge, recordRun } = await import('./codex');
    const { world, verdict } = play('ai-1', 'awakened', ['ai_approval:a', 'ai_approval:b']);
    recordRun(world, { ...verdict, cleared: false });
    expect(knowledge().evidence).toEqual({});
    expect(knowledge().found).toEqual([]);
    expect(recordRun(world, { ...verdict, cleared: true }).fresh).toEqual(['ai-1']);
    expect(recordRun(world, { ...verdict, cleared: true }).verified).toEqual([]);
    expect(knowledge().found).toEqual(['ai-1']);
    expect(knowledge().evidence).toEqual({ 'ai-1': 3 });
    const deploy = () => createDefense({ level: 'c2-01', seed: 5, ...knowledge(), loadout: ['revealMask'] });
    expect(deploy().cards[0].level).toBe(3);
    const higher = play('ai-1', 'fortress', ['ai_approval:b']);
    expect(recordRun(higher.world, { ...higher.verdict, cleared: true }).verified).toEqual(['ai-1']);
    expect(deploy().cards[0].level).toBe(4);
    expect(recordRun(world, { ...verdict, cleared: true }).verified).toEqual([]);
    expect(deploy().cards[0].level).toBe(4);
  });

  it('역병 연구 성과는 되감기 후 실제 판정된 값만 비교하고 이전 버전, 첫판, 0을 구별한다', async () => {
    storage.set('ls2.codex', JSON.stringify({ v: 2, found: {}, runs: 9, stages: {}, nodes: {} }));
    const { loadCodex } = await import('./codex');
    const { S, again, advance, buy, requestVerdict, rewind, selectStage, startRun, toSetup } = await import('./session');
    selectStage('bio-1');
    startRun();
    requestVerdict();
    expect(S.record?.previousBioResearch).toBeNull();
    expect(loadCodex().lastBioResearch).toEqual({ saved: 0, income: 0 });
    again();
    function completeIncomePattern() {
      S.world!.insight = 40;
      for (const id of ['X3', 'bio-tech-pattern-0', 'bio-tech-pattern-1', 'bio-tech-variant-0']) expect(buy(id)).toBe(true);
    }
    completeIncomePattern();
    S.world!.tick = 74;
    advance(1);
    expect(S.world!.researchInsight?.income).toBe(3);
    rewind(0);
    expect(S.world!.researchInsight).toEqual({ saved: 0, income: 0 });
    completeIncomePattern();
    S.world!.tick = 74;
    S.world!.cfg.horizon = 75;
    advance(1);
    expect(S.verdict?.reason).toBe('horizon');
    expect(S.record?.previousBioResearch).toEqual({ saved: 0, income: 0 });
    const earned = { ...S.world!.researchInsight! };
    expect(earned.income).toBe(3);
    expect(earned.saved).toBeGreaterThan(0);
    const verdictRecord = S.record;
    requestVerdict();
    expect(S.record).toBe(verdictRecord);
    expect(loadCodex().lastBioResearch).toEqual(earned);
    selectStage('war-1');
    startRun();
    requestVerdict();
    selectStage('bio-1');
    startRun();
    toSetup();
    startRun();
    requestVerdict();
    expect(S.record?.previousBioResearch).toEqual(earned);
    expect(loadCodex().lastBioResearch).toEqual({ saved: 0, income: 0 });
  });
});
