import {
  BAND_NOTES,
  BAND_NAME,
  BAND_ORDER,
  CODEX_STEPS,
  COLLECTION_STEPS,
  CURRENCY,
  DEF_REWARD,
  DEF_STAR,
  FIRST_CLEAR_EXTRA,
  GEAR_DEF,
  GEAR_IDS,
  LEADER_IDS,
  PREP_NAME,
  PREP_RESEARCH,
  SCIENTIST_IDS,
  chapterChars,
  chapterMult,
  charGrade,
  round10,
} from './data';
import { addShards, charFamily, charName, grantChar, grantGear, label } from './grant';
import { nextInt } from './rng';
import { advancedFundKey, advancedPrep, defenseFundKey, defenseStageFund, designStageFund, pendingDesignFund } from './clearFunds';
import { awardPlayerXp, defenseXp, designXp, PLAYER_MAX_XP } from './player';
import { add, charState, clone, fail } from './state';
import { gradeName } from './text';
import type { CharId, Cmd, CurrencyId, DefenseResult, DestroyResult, GradeIndex, MetaState, RewardLine } from './types';

/**
 * 판 결과 → 보상.
 *
 * 살아남기(방어선)가 가장 넉넉하다. 보상은 장(章)이 뒤로 갈수록 커진다.
 *  - 이길 때마다: 연구비 · 설계도 (별이 많을수록, 어려움일수록 많이)
 *  - 보통과 어려움에서 각각 레벨 첫 승리에 기금을 준다. 별과 장 상자에서는 보급권·강화 재료를 받는다.
 *  - 장마다 한 번: 별 상자 셋 (별 1/3 · 2/3 · 전부) — 인물 조각으로 원하는 과학자를 노력으로 얻는다
 * 멸망 설계: 판 보상(등급·준비도 비례) + 스테이지 첫 클리어 + 스테이지 × 준비도 × 등급(C·B·A·S·S′) 한 번씩
 * 도감: 드러낸 취약점 가짓수의 문턱마다 한 번.
 *
 * 한 번만 주는 보상은 성장 체계의 장부(claimed)를 따른다. 앱이 넘기는 firstClear 는 참고만 한다.
 */

export type Spec =
  | { t: 'cur'; id: CurrencyId | 'premium'; n: number }
  | { t: 'gear'; grade: GradeIndex; def?: string }
  | { t: 'char'; id: CharId }
  | { t: 'shard'; id: CharId; n: number };

/** 스펙 하나를 실제로 주고 보상 줄을 만든다 */
function realize(s: MetaState, sp: Spec, reason: string, first: boolean, out: RewardLine[]): void {
  if (sp.t === 'cur') {
    if (sp.n <= 0) return;
    if (sp.id === 'premium') s.shop.premium.bonus += sp.n;
    else add(s, sp.id, sp.n);
    const c = CURRENCY[sp.id];
    out.push({ kind: 'currency', id: sp.id, amount: sp.n, name: c.name, icon: c.icon, reason, ...(first ? { first } : {}) });
    return;
  }
  if (sp.t === 'gear') {
    const def = sp.def ?? GEAR_IDS[nextInt(s, GEAR_IDS.length)];
    const { item } = grantGear(s, def, sp.grade);
    const lb = label('gear', def);
    out.push({ kind: 'item', id: def, amount: 1, name: lb.name, icon: lb.icon, grade: sp.grade, family: 'gear', uid: item.uid, reason, ...(first ? { first } : {}) });
    return;
  }
  if (sp.t === 'char') {
    const fam = charFamily(sp.id);
    const got = grantChar(s, sp.id);
    const lb = label(fam, sp.id);
    out.push({
      kind: 'item',
      id: sp.id,
      amount: 1,
      name: lb.name,
      icon: lb.icon,
      grade: charGrade(sp.id),
      family: fam,
      uid: lb.uid ?? undefined,
      reason,
      ...(first ? { first } : {}),
      converted: got.converted,
    });
    return;
  }
  const conv = addShards(s, sp.id, sp.n);
  out.push({
    kind: 'shard',
    id: sp.id,
    amount: sp.n,
    name: `${charName(sp.id)} 조각`,
    icon: 'shard',
    grade: charGrade(sp.id),
    family: charFamily(sp.id),
    reason,
    ...(first ? { first } : {}),
    converted: conv,
  });
}

/** 미리 보기용 줄 (상태를 바꾸지 않는다) */
export function specLine(sp: Spec, reason: string, first: boolean): RewardLine {
  const f = first ? { first } : {};
  if (sp.t === 'cur') {
    const c = CURRENCY[sp.id];
    return { kind: 'currency', id: sp.id, amount: sp.n, name: c.name, icon: c.icon, reason, ...f };
  }
  if (sp.t === 'gear') {
    if (sp.def) {
      const lb = label('gear', sp.def);
      return { kind: 'item', id: sp.def, amount: 1, name: lb.name, icon: lb.icon, grade: sp.grade, family: 'gear', reason, ...f };
    }
    return { kind: 'item', id: 'random', amount: 1, name: `${gradeName(sp.grade)} 장비 (무작위)`, icon: 'shield', grade: sp.grade, family: 'gear', reason, ...f };
  }
  if (sp.t === 'char') {
    const lb = label(charFamily(sp.id), sp.id);
    return { kind: 'item', id: sp.id, amount: 1, name: lb.name, icon: lb.icon, grade: charGrade(sp.id), family: charFamily(sp.id), reason, ...f };
  }
  return { kind: 'shard', id: sp.id, amount: sp.n, name: `${charName(sp.id)} 조각`, icon: 'shard', grade: charGrade(sp.id), family: charFamily(sp.id), reason, ...f };
}

const clampInt = (x: unknown, lo: number, hi: number, d: number): number =>
  typeof x === 'number' && Number.isFinite(x) ? Math.min(hi, Math.max(lo, Math.floor(x))) : d;

function rememberRun(s: MetaState, runId?: string): void {
  if (!runId) return;
  s.runs.push(runId);
}

// ───────── 살아남기 (방어선) ─────────

/** 이긴 판의 연구비·설계도 */
export function defenseWinSpecs(c: number, i: number, stars: number, hard: boolean): Spec[] {
  const mc = chapterMult(c);
  const hk = hard ? DEF_REWARD.hard : 1;
  const sk = DEF_REWARD.starK[Math.max(1, Math.min(3, stars))];
  return [
    { t: 'cur', id: 'funds', n: round10(DEF_REWARD.funds * mc * (1 + DEF_REWARD.idx * (i - 1)) * hk * sk) },
    { t: 'cur', id: 'plans', n: Math.max(1, Math.round(DEF_REWARD.plans * mc * hk * sk)) },
  ];
}

/** 같은 재화는 한 줄로 합친다 (보상 화면에 '특별 보급권 1'이 두 번 나오지 않게). 처음 나온 자리를 지킨다 */
export function mergeSpecs(specs: Spec[]): Spec[] {
  const out: Spec[] = [];
  for (const sp of specs) {
    const same = sp.t === 'cur' ? out.find((x): x is Extract<Spec, { t: 'cur' }> => x.t === 'cur' && x.id === sp.id) : undefined;
    if (same && sp.t === 'cur') same.n += sp.n;
    else out.push(sp.t === 'cur' ? { ...sp } : sp);
  }
  return out;
}

/**
 * 레벨의 별 보상 (k = 1 이 첫 클리어).
 *  ★1: 보급권 및 장 중간·마지막 추가 보상. 기금은 같은 난이도의 첫 승리 장부에서 계산한다.
 *  ★2: 연구비 · 설계도 (어려움 ×1.6)
 *  ★3: 장에 따라 늘어나는 연구비와 설계도
 */
export function defenseStarSpecs(levelId: string, c: number, i: number, k: number, hard: boolean, chapterLevels = 10): Spec[] {
  const mc = chapterMult(c);
  const boss = i === chapterLevels;
  const mid = i === Math.ceil(chapterLevels / 2);
  if (k === 1) {
    const f = DEF_STAR.first;
    const out: Spec[] = [];
    const ticket = hard ? (f.hardTicket[Math.min(c, f.hardTicket.length) - 1] ?? 0) : f.ticket;
    if (hard && (mid || boss)) out.push({ t: 'cur', id: 'special', n: 1 });
    else if (ticket > 0) out.push({ t: 'cur', id: 'ticket', n: ticket });
    if (!hard) {
      const x = FIRST_CLEAR_EXTRA[levelId];
      if (x?.ticket) out.push({ t: 'cur', id: 'ticket', n: x.ticket });
      if (x?.leader) out.push({ t: 'char', id: x.leader });
      if (x?.shards) out.push({ t: 'shard', id: x.shards[0], n: x.shards[1] });
    }
    if (mid) out.push({ t: 'gear', grade: hard ? 3 : 2 });
    if (boss) out.push({ t: 'cur', id: 'special', n: 1 });
    return mergeSpecs(out);
  }
  if (k === 2) {
    const hk = hard ? DEF_REWARD.hard : 1;
    return [
      { t: 'cur', id: 'funds', n: round10(DEF_STAR.second.funds * mc * hk) },
      { t: 'cur', id: 'plans', n: Math.round(DEF_STAR.second.plans * mc * hk) },
    ];
  }
  const third = DEF_STAR.third[clampInt(c, 1, DEF_STAR.third.length, 1) - 1];
  return [{ t: 'cur', id: 'funds', n: third.funds }, { t: 'cur', id: 'plans', n: third.plans }];
}

function firstDefensePremium(s: MetaState, levelId: string, hard: boolean): Spec[] {
  const n = defenseStageFund(levelId);
  return n && !s.claimed[defenseFundKey(levelId, hard)] ? [{ t: 'cur', id: 'premium', n }] : [];
}

/** 장의 별 상자 (t = 1, 2, 3). 어려움은 특별 보급권과 더 많은 인물 조각을 준다 */
export function chapterChestSpecs(c: number, t: number, hard: boolean): Spec[] {
  const who = chapterChars(c);
  if (!hard) {
    if (t === 1) return [{ t: 'cur', id: 'ticket', n: 3 }];
    if (t === 2) return [{ t: 'cur', id: 'special', n: 1 }, { t: 'shard', id: who.A, n: 10 }];
    return [{ t: 'cur', id: 'special', n: 1 }, { t: 'shard', id: who.B, n: 10 }, { t: 'cur', id: 'plans', n: 30 }];
  }
  if (t === 1) return [{ t: 'cur', id: 'special', n: 1 }, { t: 'shard', id: who.A, n: 20 }];
  if (t === 2) return [{ t: 'cur', id: 'special', n: 1 }, { t: 'shard', id: who.B, n: 20 }];
  return [{ t: 'cur', id: 'special', n: 2 }, { t: 'shard', id: who.L, n: 20 }, { t: 'cur', id: 'plans', n: 30 }];
}

/** 장 별 상자의 이유 줄 (미리 보기와 받을 때 같은 말) */
const chestReason = (c: number, at: number, hard: boolean): string => `${hard ? '어려움 ' : ''}${c}장 별 ${at}개`;

export const chestThresholds = (chapterLevels = 10): number[] => {
  const max = 3 * chapterLevels;
  return [Math.ceil(max / 3), Math.ceil((2 * max) / 3), max];
};

/** 장의 별 합계 (어려움은 따로 센다) */
export function chapterStars(s: MetaState, chapter: number, hard: boolean): number {
  const p = hard ? 'h:' : 'n:';
  let n = 0;
  for (const [k, v] of Object.entries(s.stars)) if (k.startsWith(p) && v.c === chapter) n += v.s;
  return n;
}

export interface DefenseGrant {
  rewards: RewardLine[];
  /** 이번에 처음 받은 별 (예: [2, 3]) */
  newStars: number[];
  firstClear: boolean;
  best: number;
  chapterStars: number;
  chapterMax: number;
}

/** 방어선 한 판의 보상을 준다 */
export function grantDefenseResult(state: MetaState, r: DefenseResult): Cmd<DefenseGrant> {
  if (!r || typeof r.levelId !== 'string' || !r.levelId) return fail('BAD_INPUT', '레벨을 알 수 없습니다.');
  const c = clampInt(r.chapter, 1, 99, 1);
  const i = clampInt(r.index, 1, 99, 1);
  const lv = clampInt(r.chapterLevels, 1, 99, 10);
  const win = !!r.win;
  const stars = win ? Math.max(1, clampInt(r.stars, 0, 3, 1)) : 0;
  const hard = !!r.hard;
  const key = `${hard ? 'h' : 'n'}:${r.levelId}`;
  const prev = state.stars[key]?.s ?? 0;
  if (r.runId && state.runs.includes(r.runId))
    return { ok: true, state, rewards: [], newStars: [], firstClear: false, best: prev, chapterStars: chapterStars(state, c, hard), chapterMax: 3 * lv };

  const s = clone(state);
  const out: RewardLine[] = [];
  const prog = typeof r.progress === 'number' && Number.isFinite(r.progress) ? Math.min(1, Math.max(0, r.progress)) : 0;
  if (win) {
    for (const sp of defenseWinSpecs(c, i, stars, hard)) realize(s, sp, '승리 보상', false, out);
    for (const sp of firstDefensePremium(s, r.levelId, hard)) {
      s.claimed[defenseFundKey(r.levelId, hard)] = 1;
      realize(s, sp, hard ? '어려움 첫 클리어' : '첫 클리어', true, out);
    }
  } else {
    const full = DEF_REWARD.funds * chapterMult(c) * (1 + DEF_REWARD.idx * (i - 1)) * (hard ? DEF_REWARD.hard : 1);
    realize(s, { t: 'cur', id: 'funds', n: Math.max(DEF_REWARD.lossMin, round10(full * DEF_REWARD.loss * prog)) }, '참가 보상', false, out);
  }

  const newStars: number[] = [];
  if (win) {
    for (let k = prev + 1; k <= stars; k++) {
      const ck = `def:${key}:s${k}`;
      if (s.claimed[ck]) continue;
      s.claimed[ck] = 1;
      newStars.push(k);
      const reason = k === 1 ? (hard ? '어려움 첫 클리어' : '첫 클리어') : `${hard ? '어려움 ' : ''}★${k} 달성`;
      for (const sp of defenseStarSpecs(r.levelId, c, i, k, hard, lv)) realize(s, sp, reason, true, out);
    }
    s.stars[key] = { c, i, s: Math.max(prev, stars) };
    s.stats.wins += 1;
  }

  if (win || r.defended !== false) awardPlayerXp(s, defenseXp(win, hard, newStars.includes(1), prog), out);
  const total = chapterStars(s, c, hard);
  chestThresholds(lv).forEach((th, t) => {
    const ck = `defch:${hard ? 'h' : 'n'}:${c}:${t + 1}`;
    if (total < th || s.claimed[ck]) return;
    s.claimed[ck] = 1;
    const reason = chestReason(c, th, hard);
    for (const sp of chapterChestSpecs(c, t + 1, hard)) realize(s, sp, reason, true, out);
  });

  s.stats.runs += 1;
  rememberRun(s, r.runId);
  return {
    ok: true,
    state: s,
    rewards: out,
    newStars,
    firstClear: newStars.includes(1),
    best: s.stars[key]?.s ?? 0,
    chapterStars: total,
    chapterMax: 3 * lv,
  };
}

export interface DefensePreview {
  /** 아직 받지 않은 별 보상 (★1 = 첫 클리어) */
  stars: { k: number; claimed: boolean; rewards: RewardLine[] }[];
  /** ★3 으로 이겼을 때의 판 보상 */
  win: RewardLine[];
  chests: { at: number; claimed: boolean; rewards: RewardLine[] }[];
  chapterStars: number;
}

/** 선택 화면의 다음 별 목표. 실제 지급 함수를 복사본에 적용해 장 상자와 중복 인물 전환까지 반영한다. */
export function defenseStageLoot(s: MetaState, q: Pick<DefenseResult, 'levelId' | 'chapter' | 'index' | 'hard' | 'chapterLevels'>) {
  const key = `${q.hard ? 'h' : 'n'}:${q.levelId}`;
  const best = s.stars[key]?.s ?? 0;
  const stars = [1, 2, 3].find(k => k > best && !s.claimed[`def:${key}:s${k}`]) ?? 3;
  const result = grantDefenseResult(s, { ...q, win: true, stars });
  const rewards: RewardLine[] = [];
  if (!result.ok) return { stars, rewards };

  const after = result.state;
  const reason = '승리 보상';
  for (const id of ['premium', 'ticket', 'special', 'funds', 'plans', 'notes'] as const) {
    const n = id === 'premium' ? after.shop.premium.bonus - s.shop.premium.bonus : after.wallet[id] - s.wallet[id];
    if (n > 0) rewards.push(specLine({ t: 'cur', id, n }, reason, false));
  }
  const characters = new Set<CharId>();
  for (const line of result.rewards) {
    if (line.kind === 'experience') rewards.push(line);
    if (line.family === 'gear' && line.grade !== undefined) {
      // 무작위 장비의 등급만 공개한다.
      rewards.push(specLine({ t: 'gear', grade: line.grade }, reason, false));
    }
    if (line.family === 'scientist' || line.family === 'leader') characters.add(line.id as CharId);
  }
  for (const id of characters) {
    const before = charState(s, id);
    const next = charState(after, id);
    if (next.owned && !before.owned) rewards.push(specLine({ t: 'char', id }, reason, false));
    if (next.shards > before.shards) rewards.push(specLine({ t: 'shard', id, n: next.shards - before.shards }, reason, false));
  }
  return { stars, rewards };
}

/** 레벨 고르는 화면의 보상 미리 보기 */
export function defenseRewardPreview(
  s: MetaState,
  q: { levelId: string; chapter: number; index: number; hard: boolean; chapterLevels?: number },
): DefensePreview {
  const lv = q.chapterLevels ?? 10;
  const key = `${q.hard ? 'h' : 'n'}:${q.levelId}`;
  return {
    stars: [1, 2, 3].map((k) => {
      const reason = k === 1 ? (q.hard ? '어려움 첫 클리어' : '첫 클리어') : `${q.hard ? '어려움 ' : ''}★${k} 달성`;
      return {
        k,
        claimed: !!s.claimed[`def:${key}:s${k}`],
        rewards: [...(k === 1 ? firstDefensePremium(s, q.levelId, q.hard) : []),
          ...defenseStarSpecs(q.levelId, q.chapter, q.index, k, q.hard, lv)].map((sp) => specLine(sp, reason, true)),
      };
    }),
    win: defenseWinSpecs(q.chapter, q.index, 3, q.hard).map((sp) => specLine(sp, '승리 보상', false)),
    chests: chestThresholds(lv).map((at, t) => ({
      at,
      claimed: !!s.claimed[`defch:${q.hard ? 'h' : 'n'}:${q.chapter}:${t + 1}`],
      rewards: chapterChestSpecs(q.chapter, t + 1, q.hard).map((sp) => specLine(sp, chestReason(q.chapter, at, q.hard), true)),
    })),
    chapterStars: chapterStars(s, q.chapter, q.hard),
  };
}

// ───────── 멸망 설계 ─────────

const stageOrder = (id: string): number => {
  const m = /(\d+)$/.exec(id);
  return m ? Math.max(1, Math.min(12, Number(m[1]))) : 1;
};

function designRunNotes(stageId: string, prep: string, band: string): number {
  const pk = PREP_RESEARCH[prep as DestroyResult['prep']]?.notesMultiplier ?? 1;
  const amount = (BAND_NOTES[band] ?? 1) * pk * (1 + 0.1 * (stageOrder(stageId) - 1));
  return Math.max(1, Math.round(amount));
}

const DESIGN_FIRST_TICKETS = 2;

export function designRewardPreview(s: MetaState, id: string, prep: DestroyResult['prep']) {
  const first = !s.claimed[`des:${id}:${prep}:clear`];
  const xpLeft = PLAYER_MAX_XP - s.playerXp;
  const winXp = Math.min(xpLeft, designXp(0, 0, true, false));
  return {
    fund: pendingDesignFund(s, id, prep),
    tickets: s.claimed[`des:${id}:first`] ? 0 : DESIGN_FIRST_TICKETS,
    notes: first ? PREP_RESEARCH[prep].firstClearNotes : 0,
    bonusXp: first ? Math.min(xpLeft, designXp(0, 0, true, true)) - winXp : 0,
    runNotes: [designRunNotes(id, prep, 'D'), designRunNotes(id, prep, 'SP')],
    winXp,
    canEarnMoreXp: xpLeft > winXp,
  };
}

/** 클리어 여부는 첫 클리어 보상에만 영향을 준다. */
export function destroyRunSpecs(stageId: string, prep: string, band: string, _cleared?: boolean): Spec[] {
  return [{ t: 'cur', id: 'notes', n: designRunNotes(stageId, prep, band) }];
}

/** 스테이지 × 준비도마다 한 번: 등급 C · B · A · S · S′ 에 처음 닿을 때 */
export function bandMilestoneSpecs(band: string, prep: string): Spec[] {
  switch (band) {
    case 'C':
      return [{ t: 'cur', id: 'notes', n: 4 }];
    case 'B':
    case 'A':
      return [{ t: 'cur', id: 'notes', n: 7 }];
    case 'S':
      return [{ t: 'cur', id: 'ticket', n: 1 }];
    case 'SP':
      return prep === 'awakened' || prep === 'fortress'
        ? [{ t: 'cur', id: 'ticket', n: 1 }, { t: 'cur', id: 'special', n: 1 }]
        : [{ t: 'cur', id: 'ticket', n: 1 }];
    default:
      return [];
  }
}

/** 멸망 설계 한 판의 보상을 준다 */
export function grantDestroyResult(state: MetaState, r: DestroyResult): Cmd<{ rewards: RewardLine[]; firstClear: boolean }> {
  if (!r || typeof r.stageId !== 'string' || !r.stageId) return fail('BAD_INPUT', '스테이지를 알 수 없습니다.');
  if (!Object.hasOwn(PREP_RESEARCH, r.prep)) return fail('BAD_INPUT', '준비도를 알 수 없습니다.');
  const bi = BAND_ORDER.indexOf(r.band as (typeof BAND_ORDER)[number]);
  if (bi < 0) return fail('BAD_INPUT', '등급을 알 수 없습니다.');
  if (r.runId && state.runs.includes(r.runId)) return { ok: true, state, rewards: [], firstClear: false };

  const s = clone(state);
  const out: RewardLine[] = [];
  for (const sp of destroyRunSpecs(r.stageId, r.prep, r.band)) realize(s, sp, '판 보상', false, out);

  let firstClear = false;
  const fk = `des:${r.stageId}:first`;
  const stageFund = designStageFund(r.stageId);
  if (r.cleared && !s.claimed[fk]) {
    s.claimed[fk] = 1;
    firstClear = true;
    realize(s, { t: 'cur', id: 'ticket', n: DESIGN_FIRST_TICKETS }, '첫 클리어', true, out);
    if (stageFund) realize(s, { t: 'cur', id: 'premium', n: stageFund }, '첫 클리어', true, out);
  }
  const advancedKey = advancedFundKey(r.stageId);
  if (r.cleared && stageFund && advancedPrep(r.prep) && !s.claimed[advancedKey]) {
    s.claimed[advancedKey] = 1;
    realize(s, { t: 'cur', id: 'premium', n: stageFund }, `${PREP_NAME[r.prep]} 첫 클리어`, true, out);
  }
  const clearKey = `des:${r.stageId}:${r.prep}:clear`;
  const days = clampInt(r.elapsedDays, 0, 1800, 0);
  const cards = clampInt(r.cardsChosen, 0, 10, 0);
  awardPlayerXp(s, designXp(days, cards, r.cleared, r.cleared && !s.claimed[clearKey]), out);
  if (r.cleared && !s.claimed[clearKey]) {
    s.claimed[clearKey] = 1;
    realize(s, { t: 'cur', id: 'notes', n: PREP_RESEARCH[r.prep].firstClearNotes }, `${PREP_NAME[r.prep]} 첫 클리어`, true, out);
  }
  for (let b = 1; b <= bi; b++) {
    const band = BAND_ORDER[b];
    const ck = `des:${r.stageId}:${r.prep}:${band}`;
    if (s.claimed[ck]) continue;
    s.claimed[ck] = 1;
    for (const sp of bandMilestoneSpecs(band, r.prep)) realize(s, sp, `${BAND_NAME[band]} 등급 달성`, true, out);
  }
  const bk = `${r.stageId}:${r.prep}`;
  s.bands[bk] = Math.max(s.bands[bk] ?? 0, bi);
  if (typeof r.found === 'number') codexInto(s, r.found, out);
  s.stats.runs += 1;
  rememberRun(s, r.runId);
  return { ok: true, state: s, rewards: out, firstClear };
}

// ───────── 도감 ─────────

function codexInto(s: MetaState, found: number, out: RewardLine[]): void {
  const n = Math.min(18, Math.max(0, Math.floor(found)));
  s.stats.found = n;
  for (const step of CODEX_STEPS) {
    const ck = `codex:${step.n}`;
    if (n < step.n || s.claimed[ck] || (step.n === 18 && s.claimed['codex:20'])) continue;
    s.claimed[ck] = 1;
    for (const [id, amount] of Object.entries(step.give) as [CurrencyId, number][])
      realize(s, { t: 'cur', id, n: amount }, `취약점 ${step.n}가지 발견`, true, out);
  }
}

/** 도감의 취약점 가짓수로 보상을 준다 (멸망 설계 결과와 따로 불러도 된다) */
export function grantCodex(state: MetaState, found: number): Cmd<{ rewards: RewardLine[] }> {
  if (typeof found !== 'number' || !Number.isFinite(found)) return fail('BAD_INPUT', '취약점 수를 알 수 없습니다.');
  const s = clone(state);
  const out: RewardLine[] = [];
  codexInto(s, found, out);
  return { ok: true, state: s, rewards: out };
}

export interface CollectionStatus {
  gear: { have: number; total: number };
  chars: { have: number; total: number };
  steps: { kind: 'gear' | 'char'; n: number; reached: boolean; claimed: boolean; rewards: RewardLine[] }[];
  claimable: number;
}

export function collectionStatus(s: MetaState): CollectionStatus {
  const gearHave = Object.keys(s.seen).filter((k) => GEAR_DEF[k]).length;
  const charHave = SCIENTIST_IDS.filter((id) => s.sci[id].owned).length + LEADER_IDS.filter((id) => s.ldr[id].owned).length;
  const steps = COLLECTION_STEPS.map((st) => {
    const have = st.kind === 'gear' ? gearHave : charHave;
    const reason = st.kind === 'gear' ? `장비 ${st.n}종 수집` : `인물 ${st.n}명 영입`;
    return {
      kind: st.kind,
      n: st.n,
      reached: have >= st.n,
      claimed: !!s.claimed[`col:${st.kind}:${st.n}`],
      rewards: (Object.entries(st.give) as [CurrencyId, number][]).map(([id, n]) => specLine({ t: 'cur', id, n }, reason, true)),
    };
  });
  return {
    gear: { have: gearHave, total: GEAR_IDS.length },
    chars: { have: charHave, total: SCIENTIST_IDS.length + LEADER_IDS.length },
    steps,
    claimable: steps.filter((x) => x.reached && !x.claimed).length,
  };
}

/** 모음 보상을 받는다 (닿은 것 모두) */
export function claimCollection(state: MetaState): Cmd<{ rewards: RewardLine[] }> {
  const st = collectionStatus(state);
  if (!st.claimable) return fail('NO_MATERIAL', '지금 받을 수집 보상이 없습니다.');
  const s = clone(state);
  const out: RewardLine[] = [];
  for (const step of COLLECTION_STEPS) {
    const ck = `col:${step.kind}:${step.n}`;
    const have = step.kind === 'gear' ? st.gear.have : st.chars.have;
    if (have < step.n || s.claimed[ck]) continue;
    s.claimed[ck] = 1;
    const reason = step.kind === 'gear' ? `장비 ${step.n}종 수집` : `인물 ${step.n}명 영입`;
    for (const [id, n] of Object.entries(step.give) as [CurrencyId, number][]) realize(s, { t: 'cur', id, n }, reason, true, out);
  }
  return { ok: true, state: s, rewards: out };
}
