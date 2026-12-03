import { describe, expect, it } from 'vitest';
import { content } from '@lr/content';
import { AGENCY_LOST, aiLowDays, createWorld, judge } from '@lr/sim-core';
import type { CrisisState, Family } from '@lr/sim-core';
import { scenarioSignals } from './scenarioSignals';

function world(family: Family, order = 1) {
  const stage = content.stages.find(s => s.family === family && s.order === order)!;
  return createWorld(content, { family, stage: stage.id, seed: 1, prep: 'complacent', originId: stage.origin, startRegion: stage.region });
}

const crisis = (rung: number, heat: number, spent = -1): CrisisState => ({
  rung, heat, spent, a: 0, b: 1, pair: 0, region: content.regions[0].id, peak: rung,
  started: 1, since: 1, src: [0, 0, 0, 0], cut: 0, until: -1, lim: -1,
});

describe('지도와 설계의 판 지표', () => {
  it('전파력은 같은 판의 시작값이 1배이며 반역은 같은 지표에 같은 이름을 쓴다', () => {
    const bio = world('bio');
    expect(scenarioSignals(bio, content)[0].value).toBe('1.00배');
    expect(scenarioSignals(world('ai'), content).map(s => s.label)).toEqual(['AI 의존도', 'AI 신뢰도', '인간 통제']);
  });

  it('위기가 없거나 끝난 뒤에는 가짜 진행률을 표시하지 않는다', () => {
    const w = world('war');
    w.war!.crises = [];
    expect(scenarioSignals(w, content).map(s => s.value).slice(1)).toEqual(['평온', '대기']);
    w.war!.crises = [crisis(7, 0, 0)];
    expect(scenarioSignals(w, content).map(s => s.value).slice(1)).toEqual(['7단', '끝']);
  });

  it('반역의 인간 통제 설명이 스테이지 판정과 정체 공개 여부를 따른다', () => {
    for (const [order, winMetric] of [[1, '사망자 수'], [3, '무너진 권역 수'], [6, '영구 종속']] as const) {
      const w = world('ai', order);
      const ai = w.ai!;
      ai.agency = AGENCY_LOST - 0.001;
      const agency = () => scenarioSignals(w, content).find(s => s.id === 'agency')!;
      expect(agency().help).toContain(winMetric);
      expect(agency().value).toBe('12% 미만');
      expect(judge(w, content).cleared).toBe(order === 6);
      if (order === 6) {
        expect(agency().help).toContain(`${aiLowDays(ai)}일`);
        ai.revealed = true;
        expect(agency().help).toContain(`${aiLowDays(ai)}일`);
        ai.agency = AGENCY_LOST;
        expect(agency().value).toBe('12%');
        expect(judge(w, content).cleared).toBe(false);
      }
    }
  });

  it('같은 권역의 단계와 진행률을 짝지으며 아직 진행 중인 위기를 먼저 보여준다', () => {
    const w = world('war');
    w.war!.crises = [crisis(7, 0, 0), crisis(2, 91), crisis(3, 28), crisis(3, 41)];
    const signals = scenarioSignals(w, content);
    expect(signals[1].value).toBe('3단');
    expect(signals[2]).toMatchObject({ value: '41%', percent: 41 });
  });
});
