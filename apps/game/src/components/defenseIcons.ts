import type { FacilityId, GuardianId } from '@lr/defense';
import type { IconName } from './Icons';

/*
 * 살아남기 판 화면이 함께 쓰는 아이콘 이름 (Icons.tsx 의 이름).
 * 컴포넌트 파일(DefenseMap.tsx)에서 따로 둔다: 컴포넌트만 내보내는 파일이어야 Vite 가 고칠 때 화면을 통째로 새로 읽지 않는다.
 * 지도의 캔버스 그림(DefenseMap 의 FAC_PATH · GUARD_PATH)도 같은 모양이다.
 */

/** 수호자 아이콘 이름 (머리 표시의 초상과 지도의 그림이 같다) */
export const GUARD_ICON = {
  epi: 'flask',
  neg: 'balance',
  earth: 'globe',
  orbit: 'satellite',
  align: 'chip',
  comm: 'voice',
  sys: 'settings',
  rescue: 'people',
} as const satisfies Record<GuardianId, IconName>;

/** 시설 아이콘 이름 */
export const FAC_ICON = { detect: 'radar', block: 'barrier', respond: 'target', recover: 'mend' } as const satisfies Record<FacilityId, IconName>;
