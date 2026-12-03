import type { Content, World } from '@lr/sim-core';
import { AGENCY_LOST, computeTraits, goalOf } from '@lr/sim-core';
import { warRungName } from '@lr/content';
import { crisisProgress, hottest } from './family/war';
import { aiGuideSignals } from './aiGuide';
import type { AiSignalId } from './aiGuide';
import { designLessons } from './designLessons';

export interface ScenarioSignal {
  id: AiSignalId | 'tension' | 'rung' | 'progress' | 'spread' | 'exposure' | 'fatality';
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
    const { dep, trust, agency, revealed } = w.ai;
    const values = { dependence: percent(100 * dep), trust: percent(trust), agency: percent(100 * agency) };
    const threshold = percent(100 * AGENCY_LOST);
    return aiGuideSignals(goalOf(w, c), revealed).map(signal => {
      const n = values[signal.id];
      // 11.9%도 반올림하면 12%다. 종속 판정선을 넘은 쪽에서는 숫자로 그 차이를 남긴다.
      const justBelow = signal.id === 'agency' && n === threshold && agency < AGENCY_LOST;
      return { ...signal, percent: n, value: justBelow ? `${threshold}% 미만` : n + '%' };
    });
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
      { id: 'tension', label: '진영 긴장', value: tension + '/100', percent: tension, help: designLessons('war', goalOf(w, c))[0].help },
      { id: 'rung', label: '충돌 단계', value: crisis ? rung + '단' : '평온', help: crisis ? `${where} · ${warRungName(rung)}. ${last ? '마지막 단계의 기록입니다.' : '진행 중인 위기 중 단계가 가장 높은 곳입니다.'}` : '지금은 위기가 없습니다. 위기가 생기면 그곳의 단계를 보여 줍니다.' },
      { id: 'progress', label: '다음 단계까지', value: progress === undefined ? (last ? '끝' : '대기') : progress + '%', percent: progress,
        help: !crisis ? '위기가 생기면 이 막대가 움직여요.' : last ? '이 위기는 더 진행되지 않아요.' : `${where}의 막대예요. 100%가 되면 충돌이 한 단계 커져요. 위기가 가라앉으면 막대도 줄어요.` },
    ];
  }
  const exposure = percent(w.exposure);
  const startingSpread = computeTraits(c, w.cfg.originId, [w.cfg.originId]).beta;
  const spread = startingSpread > 0 ? (w.traits.beta / startingSpread).toFixed(2) + '배' : '—';
  const fatality = (100 * w.traits.ifr * w.traits.ifrMult).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  const bioHelp = designLessons('bio', goalOf(w, c));
  return [
    { id: 'spread', label: '전파력', value: spread, help: bioHelp[0].help },
    { id: 'exposure', label: '발각도', value: exposure + '/100', percent: exposure, help: bioHelp[1].help },
    { id: 'fatality', label: '기본 치명률', value: fatality + '%', help: bioHelp[2].help },
  ];
}
