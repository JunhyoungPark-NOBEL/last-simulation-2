import type { Family, Outcome } from '@lr/sim-core';
import { aiGuideSignals } from './aiGuide';

const bio = [
  { id: 'spread', label: '전파력', help: '1배는 이번 판의 시작값이에요. 이 숫자는 설계의 속성이고, 실제로 몇 명이 아픈지는 지도 아래 ‘감염 중’에 나와요.' },
  { id: 'exposure', label: '발각도', help: '사람들이 이상 징후를 얼마나 알아챘는지 보여 줘요. 수치가 오르면 경보와 인류의 대응도 달라질 수 있어요.' },
  { id: 'fatality', label: '기본 치명률', help: '게임이 피해를 계산할 때 쓰는 기본 비율이에요. 같은 설계라도 권역 상태에 따라 결과가 달라져요. 실제 사망자 수는 지도 아래에서 확인해요.' },
] as const;

const war = [
  { id: 'tension', label: '진영 긴장', help: '서로 가장 경계하는 두 진영의 수치예요. 긴장이 높아지면 지도에서 위기가 생길 수 있어요. 아직 충돌이 시작되지 않았다면 옆에는 ‘평온’이 떠요.' },
  { id: 'rung', label: '충돌 단계', help: '지금 진행 중인 위기 가운데 가장 높은 단계를 보여 줘요. 단계가 오를 때마다 지도에서 그 권역의 변화가 보이고, 위기가 가라앉으면 단계도 내려갈 수 있어요.' },
  { id: 'progress', label: '다음 단계까지', help: '옆에 표시된 위기의 진행률이에요. 막대가 100%에 닿으면 다음 단계로 넘어가요. ‘대기’라면 아직 진행 중인 위기가 없어요.' },
] as const;

export function designLessons(family: Family, goal: Outcome, revealed = false) {
  if (family === 'ai') return aiGuideSignals(goal, revealed);
  return family === 'war' ? war : bio;
}
