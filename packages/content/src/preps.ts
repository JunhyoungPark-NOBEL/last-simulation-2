import type { PrepDef, PrepId } from '@lr/sim-core';

/**
 * 세계 준비도 (난이도의 첫째 축).
 * 인류의 세 방어층 — 예방·대응·회복력 — 이 얼마나 두꺼운가로 정의한다.
 * 다섯째 단계 '나의 지구'(살아남기 모드에서 내가 쌓은 방어)는 4단계에서 추가한다.
 */
export const preps: Record<PrepId, PrepDef> = {
  complacent: {
    id: 'complacent',
    name: '방심한 세계',
    blurb: '이 세계는 위험을 늦게 알아차리고, 알아차린 뒤에도 권역들이 좀처럼 힘을 모으지 못합니다. 처음 플레이한다면 여기서 시작해 보세요.',
    prevent: { high: 0.3, mid: 0.15, low: 0.05 },
    respond: { high: 0.4, mid: 0.25, low: 0.1 },
    resilience: { high: 0.35, mid: 0.25, low: 0.15 },
    detection: 0.6,
    coordination: 0.4,
    projectSpeed: 0.7,
    tokens: 3,
    rewardMult: 0.8,
  },
  current: {
    id: 'current',
    name: '지금의 세계',
    blurb: '지금 우리가 갖춘 만큼의 대비입니다. 부유한 권역은 버티고, 나머지는 운에 맡깁니다.',
    prevent: { high: 0.45, mid: 0.25, low: 0.1 },
    respond: { high: 0.55, mid: 0.35, low: 0.2 },
    resilience: { high: 0.4, mid: 0.3, low: 0.2 },
    detection: 1.0,
    coordination: 0.55,
    projectSpeed: 1.0,
    tokens: 2,
    rewardMult: 1.0,
  },
  awakened: {
    id: 'awakened',
    name: '각성한 세계',
    blurb: '한 번 크게 데인 뒤의 세계. 감시가 촘촘하고 대응이 빠릅니다.',
    prevent: { high: 0.65, mid: 0.45, low: 0.25 },
    respond: { high: 0.65, mid: 0.45, low: 0.3 },
    resilience: { high: 0.5, mid: 0.38, low: 0.27 },
    detection: 1.4,
    coordination: 0.7,
    projectSpeed: 1.2,
    tokens: 1,
    rewardMult: 1.4,
    insightMult: 1.2,
  },
  fortress: {
    id: 'fortress',
    name: '요새 지구',
    blurb: '할 수 있는 대비를 다 한 세계. 여기서 찾은 취약점이 가장 값집니다.',
    prevent: { high: 0.85, mid: 0.7, low: 0.5 },
    respond: { high: 0.81, mid: 0.65, low: 0.48 },
    resilience: { high: 0.67, mid: 0.55, low: 0.43 },
    detection: 2.05,
    coordination: 0.85,
    projectSpeed: 1.55,
    tokens: 0,
    rewardMult: 2.0,
    insightMult: 1.45,
  },
};

export const PREP_ORDER: PrepId[] = ['complacent', 'current', 'awakened', 'fortress'];
