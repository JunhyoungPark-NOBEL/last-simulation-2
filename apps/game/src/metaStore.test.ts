import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefense, judgeDefense } from '@lr/defense';
import { CURRENCIES, GEAR_IDS, ICONS, createMeta, levelUp, pull } from '@lr/meta';
import type { MetaState } from '@lr/meta';
import { isGlyph } from './components/Glyphs';
import * as store from './metaStore';
import { touch } from './session';

// 화면을 다시 그리는 고리는 시험에서 필요 없다 (session 은 브라우저 전용 모듈을 끌어온다)
vi.mock('./session', () => ({ touch: vi.fn() }));

class MemoryStorage {
  m = new Map<string, string>();
  getItem(k: string): string | null {
    return this.m.has(k) ? (this.m.get(k) as string) : null;
  }
  setItem(k: string, v: string): void {
    this.m.set(k, String(v));
  }
  removeItem(k: string): void {
    this.m.delete(k);
  }
  clear(): void {
    this.m.clear();
  }
}

let ls: MemoryStorage;
beforeEach(() => {
  ls = new MemoryStorage();
  vi.stubGlobal('localStorage', ls);
  vi.mocked(touch).mockClear();
  store.reloadMeta();
  vi.mocked(touch).mockClear();
});

describe('readSave: 저장값 읽기', () => {
  it('없거나 깨진 저장값은 새 상태가 된다 (던지지 않는다)', () => {
    const fresh = createMeta(7);
    for (const raw of [null, undefined, '', '{', 'null', '[]', '"text"', '42', '{"v":999}', '{"v":1,"wallet":"x","gear":7}']) {
      const s = store.readSave(raw, 7);
      expect(s.wallet).toEqual(fresh.wallet);
      expect(s.gear).toEqual([]);
    }
  });

  it('제대로 된 저장값은 그대로 돌아온다', () => {
    const r = pull({ ...createMeta(3), wallet: { ...createMeta(3).wallet, ticket: 10 } }, 'gear', 10);
    if (!r.ok) throw new Error(r.reason);
    const back = store.readSave(JSON.stringify(r.state), 1);
    expect(back.gear.map((g) => g.uid)).toEqual(r.state.gear.map((g) => g.uid));
    expect(back.boxes.gear).toEqual(r.state.boxes.gear);
    expect(back.wallet).toEqual(r.state.wallet);
  });

  it('모르는 장비와 겹칠 uid 번호를 바로잡는다', () => {
    const s = createMeta(1) as MetaState;
    s.gear = [
      { uid: 'g5', def: 'toString', grade: 0, level: 1 },
      { uid: 'g9', def: GEAR_IDS[0], grade: 0, level: 1 },
    ];
    s.equip.detect = 'g5';
    s.nextUid = 2;
    const back = store.readSave(JSON.stringify(s), 1);
    expect(back.gear.some((g) => g.def === 'toString')).toBe(false);
    expect(back.equip.detect).toBeNull();
    expect(back.nextUid).toBeGreaterThan(Math.max(0, ...back.gear.map((g) => Number(g.uid.slice(1)))));
  });
});

describe('applyMeta: 성공한 명령만 저장한다', () => {
  it('처음에는 저장값이 없고, 실패한 명령은 저장하지 않는다', () => {
    expect(store.getMeta().wallet.ticket).toBe(0);
    const r = store.applyMeta((s) => pull(s, 'gear', 1));
    expect(r.ok).toBe(false);
    expect(ls.getItem('ls2.meta')).toBeNull();
    expect(touch).not.toHaveBeenCalled();
  });

  it('성공하면 저장하고 화면을 다시 그린다', () => {
    const before = store.getMeta();
    const r = store.applyMeta((s) => ({ ok: true as const, state: { ...s, wallet: { ...s.wallet, ticket: 3 } } }));
    expect(r.ok).toBe(true);
    expect(store.getMeta()).not.toBe(before);
    expect(JSON.parse(ls.getItem('ls2.meta') ?? '{}').wallet.ticket).toBe(3);
    expect(touch).toHaveBeenCalledTimes(1);
    // 다시 읽어도 같다
    store.reloadMeta();
    expect(store.getMeta().wallet.ticket).toBe(3);
  });

  it('명령이 던져도 상태는 그대로이고 실패로 돌아온다', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const before = store.getMeta();
    const r = store.applyMeta(() => {
      throw new Error('boom');
    });
    expect(r.ok).toBe(false);
    expect(store.getMeta()).toBe(before);
    expect(ls.getItem('ls2.meta')).toBeNull();
    quiet.mockRestore();
  });

  it('깨진 저장값으로 시작해도 쓸 수 있다', () => {
    ls.setItem('ls2.meta', '{"v":1,"gear":[{"uid":1}],"wallet":{"funds":"lots"}');
    store.reloadMeta();
    const s = store.getMeta();
    expect(s.wallet.funds).toBeGreaterThan(0);
    const r = store.applyMeta((x) => levelUp(x, 'sci:epi'));
    expect(r.ok).toBe(true);
  });
});

describe('보상은 판마다 한 번', () => {
  it('분리 저장된 승리도 복원하고 이미 달성한 어려움 추가 기금을 한 번만 정산한다', () => {
    ls.setItem('ls2.codex', JSON.stringify({ v: 2, found: {}, stages: {
      'bio-1|current': { cleared: true }, 'bio-2|fortress': { cleared: true }, 'ai-1|fortress': { cleared: false },
    } }));
    ls.setItem('ls2.defense', JSON.stringify({ v: 1, levels: {
      'c1-01': { stars: 2, hard: 0 }, 'c1-03': { stars: 2, hard: 1 },
    } }));
    ls.setItem('ls2.meta', JSON.stringify({ v: 2, claimed: { 'def:h:c1-03:s1': 1, 'des:bio-2:awakened:clear': 1 } }));
    expect(store.getMeta().shop.premium.bonus).toBe(70);
    const hardDesign = store.grantDestroy({ stageId: 'bio-1', prep: 'awakened', band: 'A', cleared: true });
    expect(hardDesign?.find(r => r.id === 'premium')?.amount).toBe(30);
    const again = store.grantDestroy({ stageId: 'bio-1', prep: 'fortress', band: 'A', cleared: true });
    expect(again?.some(r => r.id === 'premium')).toBe(false);
    store.reloadMeta();
    expect(store.getMeta().shop.premium.bonus).toBe(100);
    const defense = { levelId: 'c1-01', chapter: 1, index: 1, stars: 3, win: true, hard: true };
    expect(store.grantDefense(defense)?.find(r => r.id === 'premium')?.amount).toBe(30);
    expect(store.grantDefense(defense)?.some(r => r.id === 'premium')).toBe(false);
    const first = store.grantDefense({ ...defense, levelId: 'c1-02', index: 2, hard: false });
    expect(first?.some(r => r.id === 'premium' && r.amount > 0)).toBe(true);
    expect(store.grantDefense({ ...defense, levelId: 'c1-02', index: 2 })?.find(r => r.id === 'premium')?.amount).toBe(30);
    expect(store.getMeta().shop.premium.bonus).toBe(190);
  });

  it('같은 runId 의 멸망 설계 보상은 두 번 주지 않는다', () => {
    const run = { stageId: 'bio-1', prep: 'complacent' as const, band: 'B' as const, cleared: true, found: 2, runId: store.newRunId('des') };
    const a = store.grantDestroy(run);
    expect(a && a.length).toBeGreaterThan(0);
    const notes = store.getMeta().wallet.notes;
    const b = store.grantDestroy(run);
    expect(b).toEqual([]);
    expect(store.getMeta().wallet.notes).toBe(notes);
  });

  it('판정을 요청해 D 등급으로 끝낸 판은 판 보상이 없고, 도감 보상만 받는다', () => {
    expect(store.isForfeit({ reason: 'called', band: 'D', cleared: false })).toBe(true);
    expect(store.isForfeit({ reason: 'called', band: 'C', cleared: false })).toBe(false);
    expect(store.isForfeit({ reason: 'horizon', band: 'D', cleared: false })).toBe(false);
    expect(store.isForfeit({ reason: 'called', band: 'D', cleared: true })).toBe(false);

    const run = (found: number) => ({ stageId: 'bio-1', prep: 'fortress' as const, band: 'D' as const, cleared: false, found, runId: store.newRunId('des') });
    const before = store.getMeta();
    // 시작하자마자 판정: 아무것도 받지 않고 저장도 하지 않는다 (몇 번을 되풀이해도)
    for (let i = 0; i < 3; i++) expect(store.grantDestroy(run(0), true)).toEqual([]);
    expect(store.getMeta()).toBe(before);
    expect(ls.getItem('ls2.meta')).toBeNull();
    // 새로 찾은 취약점의 도감 보상은 받는다 (판 보상은 없다)
    const got = store.grantDestroy(run(3), true);
    expect(got?.map((l) => l.reason)).toEqual(['취약점 3가지 발견']);
    expect(store.getMeta().wallet.funds).toBe(before.wallet.funds);
    const notes = store.getMeta().wallet.notes;
    // 끝까지 간 D 등급 판은 판 보상을 받는다
    const full = store.grantDestroy(run(3));
    expect(full?.map((l) => l.reason)).toEqual(['판 보상']);
    expect(store.getMeta().wallet.notes).toBeGreaterThan(notes);
  });

  it('틀린 입력은 null 이고 아무것도 바꾸지 않는다', () => {
    const before = store.getMeta();
    expect(store.grantDestroy({ stageId: '', prep: 'complacent', band: 'B', cleared: false })).toBeNull();
    expect(store.getMeta()).toBe(before);
  });

  it('방어선 보상: 같은 판(물건)은 한 번만 받는다', () => {
    const w = createDefense({ level: 'c1-01', seed: 1, bonus: store.metaBonus() });
    const v = { ...judgeDefense(w), win: true, stars: 3 as const, cleared: 5 };
    const a = store.defenseRewards(w, v);
    expect(a && a.length).toBeGreaterThan(0);
    expect(store.defenseRewards(w, v)).toEqual([]);
  });
});

describe('그림: 성장 체계가 쓰는 그림 이름이 모두 있다', () => {
  it('물건 그림(ICONS)과 재화 그림', () => {
    const names = [...ICONS, ...CURRENCIES.map((c) => c.icon)];
    expect(names.filter((n) => !isGlyph(n))).toEqual([]);
  });
});
