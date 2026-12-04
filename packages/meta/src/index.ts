/**
 * 성장 체계 — 보급(뽑기) · 장비 · 과학자 · 지도자 · 강화.
 * 스테이지 보상으로 재화와 물품을 얻고, 그것으로 살아남기(방어선)에서 강해진다.
 * 방어선에는 DefenseBonus(packages/defense/src/bonus.ts)로만 이어진다: computeBonus(state).
 * 설계: 기획서/11_성장_보급_강화.md
 *
 * 모든 명령은 순수 함수다. 받은 상태는 건드리지 않고 { ok: true, state, … } 또는 { ok: false, code, reason } 을 돌려준다.
 * 상태는 JSON 그대로 저장한다 (앱: localStorage 'ls2.meta'). 읽을 때는 loadMeta 를 거친다.
 */

export * from './types';
export { playerProgress, PLAYER_MAX_LEVEL, PLAYER_MAX_XP } from './player';
export {
  GRADES,
  GRADE_NAME,
  MAX_GRADE,
  SLOTS,
  SLOT,
  SLOT_IDS,
  ICONS,
  GEAR,
  GEAR_DEF,
  gearKind,
  GEAR_IDS,
  SCIENTISTS,
  SCIENTIST,
  SCIENTIST_IDS,
  STARTERS,
  LEADERS,
  LEADER,
  LEADER_IDS,
  CURRENCIES,
  CURRENCY,
  WALLET_IDS,
  START_WALLET,
  BOXES,
  BOX,
  BOX_IDS,
  PPM,
  CHARS_BY_GRADE,
  GEAR_MAX_LEVEL,
  SCI_MAX_LEVEL,
  LDR_MAX_LEVEL,
  MAX_STARS,
  STAR_COST,
  RECRUIT_COST,
  DUP_SHARDS,
  MERGE_N,
  SAME_DEF_BELOW,
  CAP,
  CODEX_STEPS,
  PREP_RESEARCH,
  COLLECTION_STEPS,
  isScientist,
  isLeader,
  charGrade,
} from './data';
export { META_VERSION, createMeta, loadMeta, isFail, charUid, parseCharUid } from './state';
export { advancedPrep, settleLegacyClearFunds, pendingDesignFund } from './clearFunds';
export * from './shop';
export { boxOdds, effectiveRates, pityStatus, pullCost, pull, sparkOptions, spark, rollBatch } from './gacha';
export type { BoxOdds, OddsGrade, OddsItem, PityLine, PityStatus, PullOk, SparkOption } from './gacha';
export {
  mergeCandidates,
  planMerge,
  merge,
  mergeAll,
  planLevel,
  levelUpCost,
  affordableLevels,
  levelUp,
  starUp,
  planDismantle,
  dismantle,
  setLock,
} from './inventory';
export type { MergeGroup, MergePlan, LevelPlan } from './inventory';
export { equip, unequip, setGuardians, setLeader, autoEquip } from './loadout';
export { computeBonus, powerScore, bonusLines, POWER_W } from './bonus';
export type { BonusLine } from './bonus';
export {
  grantDefenseResult,
  grantDestroyResult,
  designRewardPreview,
  grantCodex,
  defenseRewardPreview,
  defenseStageLoot,
  chapterStars,
  collectionStatus,
  claimCollection,
} from './rewards';
export type { DefenseGrant, DefensePreview, CollectionStatus } from './rewards';
export {
  wallet,
  costLines,
  itemView,
  gearEffects,
  gearView,
  charView,
  inventory,
  loadoutView,
  boxView,
  boxesView,
  previewLevelUp,
  previewMerge,
  previewStarUp,
  previewDismantle,
  alerts,
} from './view';
export type { WalletLine, SlotView, LoadoutView, BoxView, StatChange, LevelPreview, MergePreview, StarPreview, Alerts } from './view';
export { gearMain, gearMaxLevel, charMaxLevel } from './rules';
export { modText, modLabel, modValue, num, oddsText, gradeName } from './text';
