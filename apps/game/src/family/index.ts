import type { Family } from '@lr/sim-core';
import { AI_VIEW } from './ai';
import { BIO_VIEW } from './bio';
import type { FamilyView } from './types';
import { WAR_VIEW } from './war';

export type { FamBar, FamChip, FamLine, FamNum, FamTile, FamilyView } from './types';

/** 갈래의 판 화면 표시 */
export function famView(f: Family | undefined): FamilyView {
  return f === 'ai' ? AI_VIEW : f === 'war' ? WAR_VIEW : BIO_VIEW;
}
