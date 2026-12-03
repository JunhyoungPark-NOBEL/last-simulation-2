import type { Content, World } from '@lr/sim-core';
import { computeTraits } from '@lr/sim-core';
import { warRungName } from '@lr/content';
import { crisisProgress, hottest } from './family/war';

export interface ScenarioSignal {
  label: string;
  value: string;
  help: string;
  /** 이미 백분율인 지표에만 막대를 붙인다. */
  percent?: number;
}

const percent = (n: number): number => Math.round(Math.max(0, Math.min(100, n)));

/** 지도와 설계 화면이 같은 판에서 읽는 세 가지 지표. 예상 피해와 승률을 추정하지 않는다. */
export function scenarioSignals(w: World, c: Content): ScenarioSignal[] {
  if (w.ai) {
    const dep = percent(100 * w.ai.dep);
    const trust = percent(w.ai.trust);
    const agency = percent(100 * w.ai.agency);
    return [
      { label: 'AI 의존도', value: dep + '%', percent: dep, help: '사람들이 AI에 얼마나 일을 맡겼는지 보여 줘요.' },
      { label: 'AI 신뢰도', value: trust + '%', percent: trust, help: '사람들이 AI를 얼마나 믿는지 보여 줘요.' },
      { label: '인간 통제', value: agency + '%', percent: agency, help: '사람이 직접 결정할 수 있는 힘입니다. 수치가 작으면 AI가 더 많은 결정을 맡고 있습니다.' },
    ];
  }
  if (w.war) {
    const tension = percent(Math.max(0, ...w.war.tension));
    const crisis = hottest(w) ?? w.war.crises.reduce<(typeof w.war.crises)[number] | null>(
      (best, next) => !best || next.rung > best.rung ? next : best, null,
    );
    const rung = crisis?.rung ?? 0;
    const progress = crisis ? crisisProgress(crisis) : undefined;
    const last = !!crisis && progress === undefined;
    const where = c.regions.find(r => r.id === crisis?.region)?.name ?? '';
    return [
      { label: '진영 긴장', value: tension + '/100', percent: tension, help: '서로 경계하는 정도입니다. 진영 사이에 생긴 긴장 중 가장 큰 값을 보여 줍니다.' },
      { label: '충돌 단계', value: crisis ? rung + '단' : '평온', help: crisis ? `${where} · ${warRungName(rung)}. ${last ? '마지막 단계의 기록입니다.' : '진행 중인 위기 중 단계가 가장 높은 곳입니다.'}` : '지금은 위기가 없습니다. 위기가 생기면 그곳의 단계를 보여 줍니다.' },
      { label: '다음 단계까지', value: progress === undefined ? (last ? '끝' : '대기') : progress + '%', percent: progress,
        help: !crisis ? '위기가 생기면 이 막대가 움직여요.' : last ? '이 위기는 더 진행되지 않아요.' : `${where}의 막대예요. 100%가 되면 충돌이 한 단계 커져요. 위기가 가라앉으면 막대도 줄어요.` },
    ];
  }
  const exposure = percent(w.exposure);
  const startingSpread = computeTraits(c, w.cfg.originId, [w.cfg.originId]).beta;
  const spread = startingSpread > 0 ? (w.traits.beta / startingSpread).toFixed(2) + '배' : '—';
  const fatality = (100 * w.traits.ifr * w.traits.ifrMult).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  return [
    { label: '전파력', value: spread, help: '이 판을 처음 시작할 때의 기본 전파력이 1배예요. 지금 감염 중인 인원은 지도 아래에서 볼 수 있어요.' },
    { label: '발각도', value: exposure + '/100', percent: exposure, help: '현재 세계가 이상 징후를 얼마나 알아챘는지 보여 줍니다. 경보에도 이 수치가 반영됩니다.' },
    { label: '기본 치명률', value: fatality + '%', help: '현재 설계에 설정된 게임 속 치명률입니다. 실제 피해는 권역의 상태에 따라서도 달라집니다.' },
  ];
}
