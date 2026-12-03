import { beforeEach, describe, expect, it, vi } from 'vitest';
import { content, PREP_ORDER } from '@lr/content';
import { createDefense } from '@lr/defense';
import { createWorld, judge } from '@lr/sim-core';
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
  it('같은 난이도 재도전에 통찰 1만 더하고 포기·다른 칸·첫 승리 후에는 주지 않는다', async () => {
    const { recordRun, retryInsight } = await import('./codex');
    const { S, again, requestVerdict, startRun } = await import('./session');
    startRun();
    const normal = S.world!.insight;
    requestVerdict();
    expect(retryInsight('ai-1', 'complacent')).toBe(0);
    const { world, verdict } = play('ai-1', 'complacent');
    const failed = { ...verdict, tick: 200, reason: 'horizon' as const, cleared: false };
    recordRun(world, failed);
    recordRun(world, failed);
    expect(retryInsight('ai-1', 'current')).toBe(0);
    expect(retryInsight('ai-2', 'complacent')).toBe(0);
    again();
    expect(S.world!.cfg.retryAssist).toBe(true);
    expect(S.world!.insight).toBe(normal + 1);
    expect(S.world!.insightEarned).toBe(normal + 1);
    recordRun(world, { ...verdict, cleared: true });
    recordRun(world, failed);
    again();
    expect(S.world!.insight).toBe(normal);
  });

  it('옛 미클리어 기록 중 포기와 구별되는 C등급 이상에 재도전 지원을 적용한다', async () => {
    const rec = { score: 3200, band: 'C', outcome: 'contained', plays: 1, cleared: false, firstClear: '' };
    storage.set('ls2.codex', JSON.stringify({ v: 2, found: {}, stages: {
      'bio-1|complacent': rec, 'ai-1|complacent': { ...rec, score: 2100, band: 'D' },
    } }));
    const { retryInsight } = await import('./codex');
    expect(retryInsight('bio-1', 'complacent')).toBe(1);
    expect(retryInsight('ai-1', 'complacent')).toBe(0);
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
    expect(knowledge().found).toEqual(['ai_approval']);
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

  it('클리어한 판에서 실제 발견한 종류만 강해지고, 같은 지역·같은 난이도를 반복해도 점수를 더 주지 않는다', async () => {
    const { knowledge, recordRun } = await import('./codex');
    const { world, verdict } = play('ai-1', 'awakened', ['ai_approval:a', 'ai_approval:b']);
    recordRun(world, { ...verdict, cleared: false });
    expect(knowledge().evidence).toEqual({});
    expect(recordRun(world, { ...verdict, cleared: true }).verified).toEqual(['ai_approval']);
    expect(recordRun(world, { ...verdict, cleared: true }).verified).toEqual([]);
    expect(knowledge().found).toEqual(['ai_approval']);
    expect(knowledge().evidence).toEqual({ ai_approval: 3 });
    const deploy = () => createDefense({ level: 'c1-01', seed: 5, ...knowledge(), loadout: ['weakGate'] });
    expect(deploy().cards.find(c => c.id === 'weakGate')?.level).toBe(2);
    const higher = play('ai-1', 'fortress', ['ai_approval:b']);
    recordRun(higher.world, { ...higher.verdict, cleared: true });
    expect(deploy().cards.find(c => c.id === 'weakGate')?.level).toBe(3);
  });
});
