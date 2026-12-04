import { describe, expect, it } from 'vitest';
import { CARD_FX, LEVEL, LEVELS, createDefense, forecast } from '@lr/defense';
import { defenseGuidePages, defenseLesson, forecastCue } from './defenseGuide';

describe('살아남기 그림 및 플레이 튜토리얼', () => {
  it('4장 초반의 두 갈래와 후반의 세 갈래를 선택한 레벨에 맞게 설명한다', () => {
    expect(defenseLesson(LEVEL['c4-01']).mix).toBe('역병과 반역');
    expect(defenseLesson(LEVEL['c4-04']).mix).toBe('반역과 전쟁');
    expect(defenseLesson(LEVEL['c4-07']).mix).toBe('역병·반역·전쟁');
  });

  it('실제 첫 무리를 기준으로 시설과 적의 특징을 안내한다', () => {
    expect(defenseLesson(LEVEL['c4-02'])).toMatchObject({ firstName: '무증상 감염', facility: 'detect' });
    expect(defenseLesson(LEVEL['c3-01']).waveCue).toContain('둘로 나뉘어요');
    expect(defenseLesson(LEVEL['c4-01'])).toMatchObject({ firstName: '감염 무리', facility: 'respond' });
  });

  it('40개 레벨 모두 같은 장의 그림과 실제 웨이브 수를 쓰며 예보 탭은 복합 위기에 열린다', () => {
    for (const level of LEVELS) {
      const pages = defenseGuidePages(level);
      expect(pages[0].text).toContain(level.waves.length + '번째 웨이브');
      expect(pages[0].picture).toBe(level.chapter === 1 ? 'survive-goal' : `survive-c${level.chapter}-goal`);
      expect(pages.some(p => p.label === '다음 무리')).toBe(level.family === 'mixed');
      expect(pages.at(-1)).toMatchObject({ label: '전투 레벨', picture: 'survive-field' });
    }
  });

  it('복합 위기 연습에서 현재 난이도의 출발지 표식과 같은 개수를 읽어 준다', () => {
    for (const hard of [false, true]) {
      const world = createDefense({ level: 'c4-04', seed: 7, hard });
      const next = forecast(world)!;
      const count = next.bySource[0].groups[0].count;
      expect(forecastCue(next)).toContain(`‘◆ ×${count}’`);
      expect(forecastCue(null)).toBe('');
    }
  });

  it('첫 판에 실제로 들고 가는 기술과 카드를 그림 예시로 쓴다', () => {
    const first = createDefense({ level: 'c1-01', seed: 7 });
    const pages = defenseGuidePages(LEVEL['c1-01']);
    const lock = first.cards.find(c => c.id === 'sealOne');
    expect(lock).toBeDefined();
    expect(first.guardians.some(g => g.id === 'epi')).toBe(true);
    expect(pages.find(p => p.picture === 'survive-hand')?.text).toContain(`${CARD_FX.sealTime(lock!.level)}초`);
    expect(pages.find(p => p.picture === 'survive-skill')?.text).toContain('역학 조사');
  });
});
