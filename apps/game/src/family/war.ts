import { TOP_RUNG, WAR, WAR_PROJECT, alive, controlEff, warPairs } from '@lr/sim-core';
import type { BlocState, Content, CrisisState, World } from '@lr/sim-core';
import { warBlocName, warControlName, warDepName, warRungName } from '@lr/content';
import type { RegionMark } from '../components/Globe';
import { clamp01, people, pct, pctFine } from '../fmt';
import { deadIn, popFill, projectHeadline } from './common';
import type { FamBar, FamChip, FamLine, FamNum, FamTile, FamilyView } from './types';

/**
 * 전쟁: 위기가 붙은 권역이 진홍으로 번진다 (번짐 = 사다리의 단).
 * 진한 원은 전쟁 피해, 바깥 호는 문명 지수. 교역이 마비될수록 연결선이 닫힌다.
 * 점선 테는 불씨: 위기는 없지만 긴장이 위기가 터질 수 있는 선(30)을 넘은 쌍의 불씨 권역.
 */

/** 권역마다 지금 타오르는 위기의 가장 높은 단 (-1 = 위기 없음) */
function rungByRegion(w: World, c: Content): number[] {
  const out = c.regions.map(() => -1);
  for (const k of w.war?.crises ?? []) {
    const i = c.regions.findIndex((r) => r.id === k.region);
    if (i >= 0) out[i] = Math.max(out[i], k.rung);
  }
  return out;
}

/** 권역마다 불씨의 긴장: 위기 없는 쌍의 긴장이 30을 넘었으면 그 값 (-1 = 불씨 아님) */
function sparkByRegion(w: World, c: Content): number[] {
  const out = c.regions.map(() => -1);
  const war = w.war;
  if (!war) return out;
  const pairs = warPairs(c);
  const bloc = new Map(c.war.blocs.map((b, i) => [b.id, i]));
  for (const f of c.war.flashpoints) {
    const a = bloc.get(f.a);
    const b = bloc.get(f.b);
    if (a === undefined || b === undefined) continue;
    // 전면 핵전쟁을 치른 진영이 낀 쌍에는 새 위기가 서지 않는다
    if (war.spentBloc?.[a] || war.spentBloc?.[b]) continue;
    const p = pairs.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));
    if (p < 0 || war.crises.some((k) => k.pair === p)) continue;
    const tension = war.tension[p] ?? 0;
    if (tension < WAR.igniteFrom) continue;
    const ri = c.regions.findIndex((r) => r.id === f.region);
    if (ri >= 0) out[ri] = Math.max(out[ri], tension);
  }
  return out;
}

/** 권역이 속한 진영 순번 (-1 = 어느 진영에도 속하지 않음) */
function blocOf(c: Content, i: number): number {
  const id = c.regions[i].id;
  return c.war.blocs.findIndex((b) => b.regions.includes(id));
}

const topRung = (w: World): number => (w.war?.crises ?? []).reduce((m, k) => Math.max(m, k.rung), 0);

/** 가장 높이 오른 살아 있는 위기 (같은 단이면 확전 압력이 높은 쪽) */
function hottest(w: World): CrisisState | null {
  let best: CrisisState | null = null;
  for (const k of w.war?.crises ?? []) {
    if (k.spent >= 0) continue;
    if (!best || k.rung > best.rung || (k.rung === best.rung && k.heat > best.heat)) best = k;
  }
  return best;
}

/** 진영의 실제 인간 확인 0..3 (결정 시간 단축이 깎는다). 발사 승인 기록의 사람 수가 이 값으로 정해진다 */
function controlOf(w: World, b: BlocState): number {
  return w.war ? controlEff(b, w.war.traits) : b.control;
}

function marks(w: World, c: Content): RegionMark[] {
  const rungs = rungByRegion(w, c);
  const sparks = sparkByRegion(w, c);
  const trade = w.war?.trade ?? 0;
  return c.regions.map((d, i) => {
    const r = w.regions[i];
    const dmg = w.war?.dmg[i] ?? 0;
    const rung = rungs[i];
    const spark = rung < 0 ? sparks[i] : -1;
    const b = blocOf(c, i);
    const lit = rung >= 1 || dmg > 0.02;
    const bloc = b >= 0 ? ` · ${c.war.blocs[b].name}` : '';
    const hurt = dmg > 0.02 ? `전쟁 피해 ${pct(dmg)}` : '';
    const state =
      rung >= 0
        ? `위기 · ${warRungName(rung)}`
        : spark >= 0
          ? [hurt, `불씨 · 긴장 ${Math.round(spark)}`].filter(Boolean).join(' · ')
          : hurt || '평온';
    return {
      fill: popFill(r),
      tone: lit ? 'sig' : 'ink',
      inten: lit ? Math.min(1, 0.25 + Math.max(dmg, rung / TOP_RUNG) * 0.75) : 0.16,
      glow: rung >= 1 ? Math.min(1, 0.2 + (rung / TOP_RUNG) * 0.8) : Math.min(0.6, dmg),
      arc: clamp01(r.civ / 100),
      arcTone: r.civ < 40 ? 'sig' : 'hum',
      bold: rung >= 0,
      dashed: spark >= 0,
      cross: r.collapsed,
      hot: rung >= 4,
      open: 1 - clamp01(trade),
      tip: `${d.name}${bloc}\n${state}\n문명 ${r.civ.toFixed(0)}${r.collapsed ? ' · 붕괴' : ''}`,
    };
  });
}

function bar(w: World, c: Content): FamBar {
  const s = w.stats;
  const deadF = clamp01(s.dead / s.pop0);
  // 갈래 색 구간: 교전(4단) 이상인 위기 권역에 사는 사람의 몫
  const rungs = rungByRegion(w, c);
  let front = 0;
  rungs.forEach((k, i) => {
    if (k >= 4) front += alive(w.regions[i]);
  });
  const frontF = Math.min(1 - deadF, front / s.pop0);
  const top = topRung(w);
  return {
    dark: deadF,
    fam: frontF,
    title: `확전 단계 ${warRungName(top)} · 전쟁 지역 인구 ${pctFine(frontF)} · 사망 ${pctFine(deadF)} · 문명 지수 ${s.civ.toFixed(0)}`,
    aria: `세계 인구 가운데 사망 ${pctFine(deadF)}, 전쟁 지역 ${pctFine(frontF)}`,
    nums: [
      { label: '전쟁 지역', value: people(front), tone: 'fam', title: '교전 단계 이상인 위기 권역의 인구' },
      { label: '사망', value: people(s.dead), tone: 'dead' },
      { label: '인구', value: people(s.alive), tone: 'pop' },
      { label: '문명', value: s.civ.toFixed(0), tone: 'civ', low: s.civ < 40, title: '일곱 기둥으로 본 세계 문명의 건전성' },
    ],
  };
}

function chips(w: World): FamChip[] {
  const war = w.war;
  if (!war) return [];
  const top = topRung(w);
  const n = war.crises.length;
  // 다음 단까지 얼마나 찼는가: 가장 높이 오른 살아 있는 위기의 확전 압력 (100 이면 한 단)
  const k = hottest(w);
  const press = k && k.rung === top && top < TOP_RUNG ? `압력 ${Math.round(Math.min(99, Math.max(0, k.heat)))}%` : '';
  const sub = n === 0 ? `진영 긴장 ${Math.round(Math.max(0, ...war.tension))}/100` : [n > 1 ? `${n}곳` : '', press].filter(Boolean).join(' · ');
  return [
    {
      key: 'ladder',
      label: '확전 단계',
      value: n > 0 ? warRungName(top) : '평온',
      sub: sub || undefined,
      tone: top >= 5 ? 'hot' : top >= 3 ? 'warn' : 'calm',
      pips: { on: top, max: TOP_RUNG },
      title: `진영 사이에 긴장이 쌓이면 위기가 생길 수 있습니다. 위기가 생긴 뒤에는 확전 압력 100%마다 한 단 오릅니다. 마지막 ${TOP_RUNG}단이 전면 핵전쟁입니다.`,
    },
  ];
}

function regionNums(w: World, _c: Content, i: number): FamNum[] {
  const r = w.regions[i];
  return [
    { label: '전쟁 피해', value: pct(w.war?.dmg[i] ?? 0), tone: 'fam' },
    { label: '사망', value: people(deadIn(r)), tone: 'dead' },
    { label: '인구', value: people(alive(r)), tone: 'pop' },
  ];
}

function regionTag(w: World, c: Content, i: number): string {
  const b = blocOf(c, i);
  const crisis = rungByRegion(w, c)[i] >= 0;
  const bloc = b >= 0 ? warBlocName(c, c.war.blocs[b].id) : '';
  return [bloc, crisis ? '위기 지역' : ''].filter(Boolean).join(' · ');
}

function regionMore(w: World, c: Content, i: number): FamLine[] {
  const war = w.war;
  if (!war) return [];
  const lines: FamLine[] = [];
  const id = c.regions[i].id;
  const crisis = war.crises.find((k) => k.region === id);
  if (crisis) {
    const a = c.war.blocs[crisis.a]?.name ?? '';
    const b = c.war.blocs[crisis.b]?.name ?? '';
    lines.push({ label: '위기', value: `${a}·${b} · ${warRungName(crisis.rung)}`, hot: crisis.rung >= 4 });
    lines.push({ label: '확전 압력', value: `${Math.max(0, Math.round(crisis.heat))} / 100`, hot: crisis.heat >= 70 });
  }
  const bi = blocOf(c, i);
  if (bi >= 0) {
    const bs = war.blocs[bi];
    const pairs = warPairs(c);
    let tension = 0;
    pairs.forEach(([a, b], k) => {
      if (a === bi || b === bi) tension = Math.max(tension, war.tension[k] ?? 0);
    });
    const ctl = controlOf(w, bs);
    lines.push({ label: '가장 높은 긴장', value: `${Math.round(tension)} / 100`, hot: tension >= 70 });
    lines.push({ label: '인간 통제', value: warControlName(ctl), hot: ctl < 1 });
    lines.push({ label: '군 AI 의존', value: warDepName(bs.dep), hot: bs.dep >= 4 });
    lines.push({ label: '남은 탄두', value: Math.round(bs.arsenal).toLocaleString('ko-KR') });
  }
  lines.push({ label: '전쟁 피해', value: pct(war.dmg[i] ?? 0), hot: (war.dmg[i] ?? 0) > 0.3 });
  return lines;
}

function humanityTiles(w: World): FamTile[] {
  const war = w.war;
  if (!war) return [];
  const ctrl = war.blocs.length ? war.blocs.reduce((s, b) => s + controlOf(w, b), 0) / war.blocs.length : 0;
  // 핫라인은 인류 프로젝트로 생긴다. 생긴 뒤에는 세계 단절과 가장 뜨거운 위기의 단절 가운데 긴 쪽을 보여 준다
  const built = w.projects.some((p) => p.id === WAR_PROJECT.hotline && p.status === 'done');
  const cut = Math.max(war.hotCut, hottest(w)?.cut ?? 0);
  const hotline = !built ? '없음' : cut > 0 ? `끊김 · ${Math.ceil(cut)}일` : '연결됨';
  return [
    { label: '인간 통제', value: warControlName(ctrl), title: '진영들의 평균 인간 통제 (사후 보고 → 2인 승인)' },
    { label: '핫라인', value: hotline, title: '진영 사이의 직통 연락선. 인류 프로젝트로 생깁니다.' },
    { label: '곡물 비축', value: pct(war.grain), title: '교역이 막혀도 버틸 수 있는 식량의 몫' },
  ];
}

export const WAR_VIEW: FamilyView = {
  signal: (theme) => (theme === 'light' ? '207,44,74' : '255,92,120'),
  marks,
  bar,
  chips,
  regionNums,
  regionTag,
  regionMore,
  humanityHeadline: (w, c) => projectHeadline(w, c.war.projects),
  humanityTiles,
  glowLegend: '붉은 번짐 = 위기나 전쟁 피해가 있는 곳',
  dashLegend: '점선 테 = 불씨 (긴장이 쌓이는 곳)',
};
