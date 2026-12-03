import type { Content } from '@lr/sim-core';
import { links, regions } from './regions';
import { refuges } from './refuges';
import { preps } from './preps';
import { nodes, origins, projects } from './bio';
import { aiNodes, aiOrigins, aiProjects } from './ai';
import { warBlocs, warFlashpoints, warNodes, warOrigins, warProjects } from './war';
import { discoveries } from './discoveries';
import { aiDiscoveries } from './aiDiscoveries';
import { warDiscoveries } from './warDiscoveries';
import { stages } from './stages';
import { technology } from './technology';

export const content: Content = {
  regions,
  links,
  refuges,
  preps,
  bio: { origins, nodes: [...nodes, ...technology('bio')], projects },
  ai: { origins: aiOrigins, nodes: [...aiNodes, ...technology('ai')], projects: aiProjects },
  war: { origins: warOrigins, nodes: [...warNodes, ...technology('war')], projects: warProjects, blocs: warBlocs, flashpoints: warFlashpoints },
  discoveries: [...discoveries, ...aiDiscoveries, ...warDiscoveries],
  stages,
};

export { PREP_ORDER } from './preps';
export { TIER_COST, validateContent } from './validate';
export * from './text';
export { josa, withJosa } from './josa';
export { AI_EVENT_TITLE, AI_SLOT_NAME, aiLedger, aiRegionLines, aiResultLine, aiResultNote } from './aiText';
export {
  WAR_CAUSE_NAME,
  WAR_CONTROL_NAME,
  WAR_DEP_NAME,
  WAR_RUNG_NAME,
  warBlocName,
  warControlName,
  warDepName,
  warEpilogue,
  warRungName,
} from './warText';
