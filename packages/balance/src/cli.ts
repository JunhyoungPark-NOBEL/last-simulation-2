/**
 * 헤드리스 실행기: 한 판을 화면 없이 돌려 경과를 찍는다.
 *
 *   npm run sim
 *   npm run sim -- --origin O2 --prep awakened --bot cascade --seed 7
 *   npm run sim -- --bot none            아무 조작 없는 세계
 *   npm run sim -- --stage bio-4         스테이지의 발원·발원지·조정으로
 *   npm run sim -- --report bury         역병의 첫 보고를 덮는다 (기본: 봇의 성향, 봇이 없으면 그대로 둔다)
 */
import { choose, createWorld, judge, step } from '@lr/sim-core';
import type { PrepId, World } from '@lr/sim-core';
import { ALERT_NAME, content, formatLog, GRADE_NAME, PHASE_NAME } from '@lr/content';
import { BOTS, answerEvent, botAct } from './bots';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}

const big = (x: number): string => {
  if (x >= 1e8) return `${(x / 1e8).toFixed(1)}억`;
  if (x >= 1e4) return `${(x / 1e4).toFixed(0)}만`;
  return `${Math.round(x)}`;
};

function line(w: World): string {
  const s = w.stats;
  return [
    `D+${String(w.tick).padStart(4)}`,
    PHASE_NAME[w.phase],
    `경보 ${ALERT_NAME[w.alert]}(${w.exposure.toFixed(0)})`,
    `감염중 ${big(s.active)}`,
    `누적 ${big(s.cumInf)}`,
    `사망 ${big(s.dead)}(병 ${big(w.regions.reduce((a, r) => a + r.deadDisease, 0))})`,
    `문명 ${s.civ.toFixed(0)}`,
    `교역 ${s.tradeHealth.toFixed(0)}`,
    `붕괴 ${s.collapsedRegions}`,
    `◆${w.insight}`,
    `면역 ${((w.regions.reduce((a, r) => a + r.R + r.V, 0) / Math.max(1, s.alive)) * 100).toFixed(0)}%`,
    `[${w.owned.slice(1).join(' ')}]`,
  ].join('  ');
}

function main(): void {
  const stage = content.stages.find((s) => s.id === arg('stage', ''));
  const originId = arg('origin', stage?.origin ?? 'O1');
  const prep = arg('prep', 'current') as PrepId;
  const botId = arg('bot', 'stealth');
  const seed = Number(arg('seed', '2031'));
  const every = Number(arg('every', '100'));
  const verbose = process.argv.includes('--log');
  const report = arg('report', 'bot');
  const bot = BOTS.find((b) => b.id === botId) ?? null;
  const startRegion = arg('start', stage?.region ?? (bot ? (bot.start[originId] ?? 'af_e') : 'af_e'));

  const w = createWorld(content, { seed, prep, originId, startRegion, stage: stage?.id, family: stage?.family });
  console.log(
    `발원 ${originId} · ${content.preps[prep].name} · 봇 ${bot ? bot.name : '없음'} · 시드 ${seed} · 발원지 ${startRegion}${stage ? ` · 스테이지 ${stage.id}` : ''}\n`,
  );
  let shown = 0;
  while (!w.ended) {
    // 선택 사건: 정한 대로 답하고, 안 되면 봇의 방식으로 답한다
    if (w.event && report !== 'bot') choose(w, content, report);
    if (w.event) answerEvent(w, content, bot);
    if (w.event) throw new Error(`답하지 못한 사건: ${w.event.kind}`);
    if (bot) botAct(w, content, bot);
    step(w, content);
    if (verbose) {
      for (; shown < w.log.length; shown++) console.log(`   D+${w.log[shown].t} ${formatLog(content, w.log[shown])}`);
    }
    if (w.tick % every === 0) console.log(line(w));
  }
  console.log(line(w));
  const v = judge(w, content);
  console.log(
    `\n판정 ${v.grade} (${GRADE_NAME[v.grade]}) — 목표 ${v.goal} ${v.cleared ? '달성' : '미달'} · 점수 ${v.score}` +
      ` · 사망 ${(v.deadFrac * 100).toFixed(1)}% · 생존 ${(v.aliveFrac * 100).toFixed(2)}% · 회복 가능성 ${v.recoverability.toFixed(2)} · 존속 피난처 ${v.viableRefuges} · 붕괴 권역 ${(v.collapsedFrac * 100).toFixed(0)}% · 발견 ${Object.keys(w.found).length}건 · 통찰 누계 ${w.insightEarned}`,
  );
  const proj = w.projects.filter((p) => p.status === 'done').map((p) => `${p.id}@${p.doneAt}`);
  console.log(`인류 프로젝트 완료: ${proj.join(', ') || '없음'}`);
}

main();
