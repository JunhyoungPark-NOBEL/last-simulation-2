import { alive } from '@lr/sim-core';
import type { Content, World } from '@lr/sim-core';
import type { RegionMark } from '../components/Globe';
import { clamp01, people, pct, pctFine } from '../fmt';
import type { FamBar, FamChip, FamLine, FamNum, FamTile, FamilyView } from './types';

/** 역병: 감염이 도는 곳이 주황으로 번지고, 바깥 호는 문명 지수다 */

function marks(world: World, content: Content): RegionMark[] {
  return content.regions.map((d, i) => {
    const r = world.regions[i];
    const N = alive(r);
    const prev = N > 0 ? (r.E + r.I) / N : 0;
    const heat = Math.log10(1 + prev * 1e5) / 5;
    return {
      fill: Math.sqrt(clamp01(N / r.pop0)),
      tone: prev > 0 ? 'sig' : 'ink',
      inten: prev > 0 ? Math.min(1, 0.25 + heat * 0.75) : 0.16,
      glow: prev > 0 ? Math.min(1, 0.15 + heat * 0.85) : 0,
      arc: clamp01(r.civ / 100),
      arcTone: r.civ < 40 ? 'sig' : 'hum',
      bold: r.seededAt >= 0,
      // 점선 테 = 봉쇄가 실제로 걸린 권역 (국경 통제는 아래 open 으로 길을 흐리게 한다)
      dashed: r.distancing >= 0.5,
      cross: r.collapsed,
      hot: r.E + r.I > 100,
      open: 1 - r.border,
      tip: `${d.name}\n감염 중 ${people(r.E + r.I)} (${pctFine(prev)})\n문명 ${r.civ.toFixed(0)}${r.collapsed ? ' · 붕괴' : ''}`,
    };
  });
}

function bar(w: World): FamBar {
  const s = w.stats;
  const deadF = clamp01(s.dead / s.pop0);
  const actF = s.active >= 1 ? Math.max(0.004, Math.min(1 - deadF, s.active / s.pop0)) : 0;
  return {
    dark: deadF,
    fam: actF,
    title: `누적 감염 ${people(s.cumInf)} · 사망 ${pctFine(deadF)} · 문명 지수 ${s.civ.toFixed(0)}`,
    aria: `세계 인구 가운데 사망 ${pctFine(deadF)}, 감염 중 ${pctFine(s.active / s.pop0)}`,
    nums: [
      { label: '감염 중', value: people(s.active), tone: 'fam' },
      { label: '사망', value: people(s.dead), tone: 'dead' },
      { label: '인구', value: people(s.alive), tone: 'pop' },
      { label: '문명', value: s.civ.toFixed(0), tone: 'civ', low: s.civ < 40, title: '일곱 기둥으로 본 세계 문명의 건전성' },
    ],
  };
}

function chips(w: World): FamChip[] {
  const ex = w.stats.exhaustion;
  if (ex >= 0.85) return [];
  return [
    {
      key: 'exhaust',
      label: '숙주 소진',
      value: `×${ex.toFixed(2)}`,
      tone: 'warn',
      title: '숙주 소진: 숙주를 빨리, 눈에 띄게 쓰러뜨리는 병은 전파력이 깎입니다.',
    },
  ];
}

function regionNums(w: World, _c: Content, i: number): FamNum[] {
  const r = w.regions[i];
  return [
    { label: '감염 중', value: people(r.E + r.I), tone: 'fam' },
    { label: '사망', value: people(r.deadDisease + r.deadCollapse), tone: 'dead' },
    { label: '인구', value: people(alive(r)), tone: 'pop' },
  ];
}

function regionMore(w: World, _c: Content, i: number): FamLine[] {
  const r = w.regions[i];
  return [
    { label: '누적 감염', value: pctFine(r.cumInf / r.pop0) },
    { label: '사망 원인', value: `감염병 ${people(r.deadDisease)} · 기반 붕괴 ${people(r.deadCollapse)}` },
    { label: '거리두기', value: `${pct(r.distancing)} · 순응 ${pct(r.compliance)}` },
    { label: '방역 피로', value: pct(r.fatigue) },
    { label: '국경 통제', value: pct(r.border) },
    { label: '의료 부하', value: `×${r.overload.toFixed(1)}`, hot: r.overload > 1 },
  ];
}

function humanityHeadline(w: World, c: Content): { label: string; frac: number } {
  const name = (id: string): string => c.bio.projects.find((d) => d.id === id)?.name ?? id;
  if (w.hum.vaccine) {
    let v = 0;
    let n = 0;
    for (const r of w.regions) {
      v += r.V;
      n += alive(r);
    }
    const frac = n > 0 ? v / n : 0;
    return { label: `접종 ${Math.round(frac * 100)}%`, frac };
  }
  const vac = w.projects.find((p) => p.id === 'vaccine');
  if (vac && vac.status === 'active') {
    const frac = clamp01(vac.progress / vac.need);
    return { label: `백신 ${Math.round(frac * 100)}%`, frac };
  }
  const act = w.projects.find((p) => p.status === 'active');
  if (act) {
    const frac = clamp01(act.progress / act.need);
    return { label: `${name(act.id)} ${Math.round(frac * 100)}%`, frac };
  }
  return { label: w.alert === 0 ? '아직 모름' : '대기', frac: 0 };
}

function humanityTiles(w: World): FamTile[] {
  let dist = 0;
  let comp = 0;
  let popSum = 0;
  let infectious = 0;
  for (const r of w.regions) {
    const N = alive(r);
    dist += r.distancing * N;
    comp += r.compliance * N;
    popSum += N;
    infectious += r.I;
  }
  const avg = (x: number): number => (popSum > 0 ? x / popSum : 0);
  const caught = infectious > 0 ? w.stats.visCases / infectious : 0;
  return [
    { label: '예방 · 포착률', value: pctFine(caught), title: '감염자 가운데 감시망에 드러난 비율' },
    { label: '대응 · 순응', value: pct(avg(comp)), title: `거리두기(지금 ${pct(avg(dist))})가 실제로 지켜지는 정도` },
    { label: '회복력 · 교역', value: w.stats.tradeHealth.toFixed(0), title: '세계 교역망의 건전성' },
  ];
}

export const BIO_VIEW: FamilyView = {
  signal: (theme) => (theme === 'light' ? '214,66,14' : '255,107,53'),
  marks,
  bar,
  chips,
  regionNums,
  regionTag: () => '',
  regionMore,
  humanityHeadline,
  humanityTiles,
  glowLegend: '주황 번짐 = 감염이 도는 곳',
  dashLegend: '점선 테 = 봉쇄 중',
};
