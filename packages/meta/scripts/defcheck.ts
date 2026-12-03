/**
 * 성장 곡선의 강화로 방어선 레벨을 실제로 깰 수 있는지 본다 (방어선 봇):
 *   npx tsx packages/meta/scripts/defcheck.ts [시드 수=3] [곡선 시드=7]
 * 줄: 방어선의 기준 강화(없음 · 중간 · 최대)와 성장 곡선(모형, 1배속 시계: 방어선 5분 · 멸망 설계 30분)의 1 · 5 · 15 · 25 · 40 · 60 · 80 시간 강화.
 * 칸: 장마다 이긴 판 / 판 수 (보통 | 어려움). 수호자는 그 장의 기본 수호자를 쓴다 (강화 세기는 성장 체계의 값).
 */
import { CHAPTERS, LEVELS, MAX_BONUS, MAX_FOUND, MID_BONUS, MID_FOUND, NO_BONUS, runBot, type DefenseBonus } from '@lr/defense';
import { computeBonus } from '../src/bonus';
import { maxedState, simulate } from '../src/curve';

const args = process.argv.slice(2).map(Number).filter((x) => Number.isFinite(x));
const SEEDS = args[0] ?? 3;
const CURVE_SEED = args[1] ?? 7;
const HOURS = [1, 5, 15, 25, 40, 60, 80];

const rows = simulate({ hours: HOURS, seed: CURVE_SEED });
const maxed = { ...computeBonus(maxedState()), guardians: [] };
const profiles: { label: string; bonus: DefenseBonus; found: string[]; evidence?: Record<string, number> }[] = [
  { label: '방어선 기준: 없음', bonus: NO_BONUS, found: [] },
  { label: '방어선 기준: 중간', bonus: MID_BONUS, found: MID_FOUND },
  { label: '방어선 기준: 최대 (= CAP 전부)', bonus: MAX_BONUS, found: MAX_FOUND },
  ...rows.map((r) => ({ label: `성장 곡선 ${r.hours}시간`, bonus: { ...r.bonus, guardians: [] }, found: Object.keys(r.cardGrades), evidence: r.cardGrades })),
  { label: '다 키운 상태 (모두 신화·★5)', bonus: maxed, found: MAX_FOUND, evidence: Object.fromEntries(MAX_FOUND.map((id) => [id, 4])) },
];

const t0 = Date.now();
console.log(`시드 ${SEEDS}개 · 성장 곡선 시드 ${CURVE_SEED}`);
console.log(`| 강화 | ${CHAPTERS.map((c) => `${c.n}장 보통`).join(' | ')} | ${CHAPTERS.map((c) => `${c.n}장 어려움`).join(' | ')} |`);
console.log('|' + '---|'.repeat(1 + 2 * CHAPTERS.length));
for (const p of profiles) {
  const cell = (chapter: number, hard: boolean): string => {
    let wins = 0;
    let runs = 0;
    for (const l of LEVELS.filter((x) => x.chapter === chapter))
      for (let s = 1; s <= SEEDS; s++) {
        runs++;
        if (runBot({ level: l.id, seed: s * 7919, hard, bonus: p.bonus, found: p.found, evidence: p.evidence }).verdict.win) wins++;
      }
    return `${wins}/${runs}`;
  };
  const normal = CHAPTERS.map((c) => cell(c.n, false));
  const hard = CHAPTERS.map((c) => cell(c.n, true));
  console.log(`| ${p.label} | ${normal.join(' | ')} | ${hard.join(' | ')} |`);
}
console.log(`\n${((Date.now() - t0) / 1000).toFixed(1)}초`);
for (const r of [...rows.map((x) => ({ label: `${x.hours}h`, bonus: x.bonus })), { label: '다 키운 상태', bonus: maxed }]) {
  const b = r.bonus;
  const g = Object.entries(b.guardian)
    .map(([id, x]) => `${id} ${x!.power}/${x!.cooldown}/${x!.recover}`)
    .join(', ');
  console.log(
    `${r.label} 강화: 효과 ${Object.values(b.power).join('/')} · 사거리 ${Object.values(b.range).join('/')} · 공격 속도 ${b.rate} · 건설비 ${b.cost} · 시작 예산 +${b.budget0} · 수입 ${b.income} · 최대 신뢰 +${b.trust0} · 신뢰 회복 ${b.trust} · 규범 ${b.normCost} · 신뢰 손실 ${b.leak} · 잠식 ${b.dependency} · 카드 +${b.cardSlots} · 지도자 ${b.leader} ${b.leaderPower} · 성질 ${JSON.stringify(b.vsTrait)} · 수호자 ${g}`,
  );
}
