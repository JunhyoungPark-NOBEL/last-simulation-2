import { alive } from '@lr/sim-core';
import type { ProjectDef, RegionState, World } from '@lr/sim-core';
import { clamp01 } from '../fmt';

/** 인류 대응 버튼: 지금 돌아가는 프로젝트 하나의 진행도 (없으면 경보 상태) */
export function projectHeadline(w: World, defs: ProjectDef[]): { label: string; frac: number } {
  const act = w.projects.find((p) => p.status === 'active');
  if (act) {
    const frac = clamp01(act.progress / act.need);
    const name = defs.find((d) => d.id === act.id)?.name ?? act.id;
    return { label: `${name} ${Math.round(frac * 100)}%`, frac };
  }
  const done = w.projects.filter((p) => p.status === 'done').length;
  if (done > 0) return { label: `완료 ${done}개`, frac: 1 };
  return { label: w.alert === 0 ? '아직 모름' : '대기', frac: 0 };
}

/** 권역의 사망 (원인과 무관하게) */
export const deadIn = (r: RegionState): number => Math.max(0, r.pop0 - alive(r));

/** 인구 원의 크기 */
export const popFill = (r: RegionState): number => Math.sqrt(clamp01(alive(r) / r.pop0));
