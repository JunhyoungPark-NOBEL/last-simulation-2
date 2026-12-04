import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/*
 * 기기의 뒤로 가기(backButton.ts)는 누를 단추를 모양(class) 대신 data-back · data-sheet 표시로 찾는다.
 * 표시가 화면 코드에서 빠지면 뒤로 가기가 소리 없이 다른 길(바깥 누르기 · 멈춤 · 앱 내리기)로 새고, 타입 검사도 잡지 못한다.
 * 화면을 띄우지 않고 소스만 읽어 찾는 표시가 제자리에 있는지 본다.
 */

const SRC = fileURLToPath(new URL('.', import.meta.url));

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? tsxFiles(join(dir, e.name)) : e.name.endsWith('.tsx') ? [join(dir, e.name)] : [],
  );
}

const back = readFileSync(join(SRC, 'backButton.ts'), 'utf8');
const ui = new Map(tsxFiles(SRC).map((f) => [f.slice(SRC.length).replace(/\\/g, '/'), readFileSync(f, 'utf8')]));
const count = (file: string, text: string): number => (ui.get(file) ?? '').split(text).length - 1;

it('보급에서 상점으로 갔다가 다시 민 뒤에는 뒤로 한 번에 홈으로 돌아온다', async () => {
  const { S, enterLobby, openHub, backInLobby, openCategories, openStages, setTab } = await import('./session');
  enterLobby();
  openHub('supply');
  openHub('shop');
  expect(S.tab).toBe('shop');
  openHub('supply');
  expect(backInLobby()).toBe(true);
  expect(S.lobbyPage).toBe('home');
  expect(backInLobby()).toBe(false);

  openCategories('survive');
  openStages('survive');
  setTab('shop');
  expect(backInLobby()).toBe(true);
  expect([S.lobbyPage, S.tab]).toEqual(['stages', 'survive']);
  enterLobby();
});

describe('뒤로 가기 표시', () => {
  it('backButton.ts 가 찾는 data-back 표시가 화면 코드에 모두 있다', () => {
    const wanted = new Set([...back.matchAll(/\[data-back="([a-z]+)"\]/g)].map((m) => m[1]));
    expect([...wanted].sort()).toEqual(['close', 'menu', 'next', 'ring', 'step', 'supply', 'up']);
    const all = [...ui.values()].join('\n');
    for (const v of wanted) expect(all.includes(`data-back="${v}"`), `data-back="${v}"`).toBe(true);
  });

  it('창마다 닫기 · 앞 단계 단추에 표시가 붙어 있다', () => {
    // 공용 서랍(메뉴 · 일지 · 되감기 · 인류 대응 · 피난처 · 설정)의 닫기, 판 메뉴 확인 물음의 「취소」, 판 위쪽 띠의 메뉴 단추
    expect(count('components/Hud.tsx', 'data-back="close"')).toBe(1);
    expect(count('components/Hud.tsx', 'data-back="step"')).toBe(1);
    expect(count('components/Hud.tsx', 'data-back="menu"')).toBe(1);
    // 강화 창과 보급 창, 두 모드에서 선택해서 여는 튜토리얼
    // 장비 상세 · 슬롯별 장비 선택 · 일괄 합성 · 전력 보너스 창
    expect(count('screens/Armory.tsx', 'data-back="close"')).toBe(4);
    const picker = ui.get('screens/Armory.tsx')!.split('function GearPicker(')[1].split('function LeaderCard(')[0];
    expect(picker).toContain('data-back="close"');
    expect(count('components/VulnerabilityCollection.tsx', 'data-back="close"')).toBe(1);
    expect(count('screens/Armory.tsx', 'data-back="step"')).toBe(1);
    expect(count('screens/Supply.tsx', 'data-back="close"')).toBe(2);
    expect(count('components/Lobby.tsx', '<ModeGuideButton')).toBeGreaterThan(0);
    expect(count('screens/Setup.tsx', '<ModeGuideButton')).toBe(0);
    expect(count('components/ModeGuide.tsx', 'data-back="close"')).toBe(1);
    // 살아남기: 지은 시설 창 · 수호자 옮기기 안내 · 멈춤 창의 닫기, 멈춤 창 확인 물음의 「취소」, 자리 메뉴, 결과 창의 「레벨 목록」
    expect(count('screens/Defense.tsx', 'data-back="close"')).toBe(3);
    expect(count('screens/Defense.tsx', 'data-back="step"')).toBe(1);
    expect(count('screens/Defense.tsx', 'data-back="ring"')).toBe(1);
    expect(count('screens/Defense.tsx', 'data-back="up"')).toBe(1);
  });

  it('판 메뉴 서랍과 보급 연출을 알아볼 수 있다', () => {
    // 뒤로 가기가 연 판 메뉴를 뒤로 가기로 닫으면 판이 다시 흐른다: 메뉴 서랍은 data-sheet="menu"
    expect(back.includes('[data-sheet="menu"]')).toBe(true);
    expect(count('components/Hud.tsx', 'data-sheet={kind}')).toBe(1);
    expect(count('components/Hud.tsx', '<Sheet title="메뉴" side="center" kind="menu"')).toBe(1);
    // 보급 화면: 연출 단계(data-phase, 쉬는 단계는 'idle')와 한 단계 넘기는 단추(상자 · 모두 열기 · 확인)
    expect(count('screens/Supply.tsx', 'data-back="supply" data-phase={phase}')).toBe(1);
    expect(back.includes("dataset.phase !== 'idle'")).toBe(true);
    expect(count('screens/Supply.tsx', "phase === 'idle'")).toBeGreaterThan(0);
    expect(count('screens/Supply.tsx', 'data-back="next"')).toBe(3);
  });
});
