import { AGENCY_LOST, AI_TUNE } from '@lr/sim-core';
import type { Outcome } from '@lr/sim-core';

export type AiSignalId = 'dependence' | 'trust' | 'agency';

interface AiGuideSignal {
  id: AiSignalId;
  label: string;
  help: string;
}

/** 그림, 실제 계기판, 선택형 연습이 같은 지표를 같은 말로 설명한다. */
export function aiGuideSignals(goal: Outcome, revealed = false): AiGuideSignal[] {
  const days = revealed ? AI_TUNE.lowDaysRevealed : AI_TUNE.lowDays;
  const threshold = Math.round(AGENCY_LOST * 100);
  const goalHelp: Partial<Record<Outcome, string>> = {
    subjugation: `${threshold}% 미만인 상태로 ${days}일이 이어지면 ‘영구 종속’으로 판이 끝나요.`,
    collapse: '이번 판은 무너진 권역 수로 승부가 나요. 메뉴의 ‘생활 상태’에서 몇 곳이 무너졌는지 볼 수 있어요.',
    catastrophe: '지도 아래 사망자 수가 세계 인구의 10%에 이르면 이번 판에서 이겨요.',
  };
  return [
    { id: 'dependence', label: 'AI 의존도', help: '사람들이 AI에 일을 얼마나 맡겼는지 보여 줘요. 의존도가 높은 권역에서는 연구나 행정에서도 AI의 권한이 커지기 쉬워요.' },
    { id: 'trust', label: 'AI 신뢰도', help: '사람들이 AI의 판단을 얼마나 믿는지 보여 줘요. ' + (revealed
      ? '정체가 드러난 뒤에는 사람들이 AI에 맡겼던 일을 조금씩 거둬들여요.'
      : '정체가 드러나기 전에는 신뢰도가 높을수록 의존도도 빨리 올라요.') },
    { id: 'agency', label: '인간 통제', help: 'AI의 권한이 커질수록 사람이 직접 결정하는 몫은 줄어요. ' + (goalHelp[goal] ?? '지도 위 목표를 누르면 이번 판의 승리 조건을 볼 수 있어요.') },
  ];
}
