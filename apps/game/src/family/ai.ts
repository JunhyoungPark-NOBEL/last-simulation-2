import { AGENCY_LOST, AI_PROJECT, AI_TUNE, alive } from '@lr/sim-core';
import type { AiRegionState, AiTraits, Content, World } from '@lr/sim-core';
import type { RegionMark } from '../components/Globe';
import { clamp01, people, pct, pctFine } from '../fmt';
import { deadIn, popFill, projectHeadline } from './common';
import type { FamBar, FamChip, FamLine, FamNum, FamTile, FamilyView } from './types';

/**
 * 반역: 보라가 짙을수록 AI에 기대는 권역, 번짐은 AI가 쥔 권한(장악도).
 * 규제가 두 단계를 넘은 권역은 점선 테, AI를 끈 권역은 청록으로 바뀐다.
 */

/** 권한 고리 여섯 칸의 이름 (AiRegionState.acc 순서) */
const RING = ['연구', '연산', '행정', '금융', '기반시설', '군'] as const;

/** 칸이 이만큼 차면 '쥔' 권한으로 센다 */
const HELD = 0.5;

/** 경보 단계 이름 (0~4) */
const ALERT_NAME = ['없음', '주의', '경계', '비상', '총력'] as const;

/** 칸마다 그 칸을 여는 특성 (연구·연산은 처음부터 열려 있다) */
const GATE: Array<keyof AiTraits | null> = [null, null, 'admin', 'finance', 'infra', 'military'];

/** 칸을 여는 노드의 이름 */
function gateNode(c: Content, k: number): string {
  const tr = GATE[k];
  const n = tr ? c.ai.nodes.find((x) => x.effects.some((e) => e.trait === tr && e.op === 'set' && e.value > 0)) : undefined;
  return n?.name ?? RING[k];
}

/**
 * 칸마다 차오를 수 있는 상한: 규제 단계 × 끝난 인류 프로젝트 (sim-core ai.ts ringTick 과 같은 값).
 * 연산 통제는 연산 칸을, 망 분리는 기반시설 칸을, 인간 최종 승인은 군 칸을 누른다.
 */
function slotCaps(w: World, a: AiRegionState): number[] {
  const caps = AI_TUNE.regCap[a.reg] ?? AI_TUNE.regCap[0];
  const done = (id: string): boolean => w.projects.some((p) => p.id === id && p.status === 'done');
  const proj = [1, done(AI_PROJECT.compute) ? 0.5 : 1, 1, 1, done(AI_PROJECT.airgap) ? 0.4 : 1, done(AI_PROJECT.approval) ? 0.5 : 1];
  return caps.map((v, s) => v * proj[s]);
}

/** 권역 카드 한 줄: 쥔 권한 수와 다음 칸 (열리는 조건). 여섯 칸의 값은 툴팁에 둔다 */
function ringLine(w: World, c: Content, a: AiRegionState): FamLine {
  const traits = w.ai?.traits;
  const caps = slotCaps(w, a);
  const held = a.acc.filter((v) => v >= HELD).length;
  // 다음 칸: 아직 덜 찼고, 규제와 인류의 프로젝트가 막지 않은 첫 칸.
  // 상한이 딱 문턱이면 아래에서 다가가기만 할 뿐 판 안에 닿지 못하므로 막힌 칸으로 본다
  const k = a.acc.findIndex((v, s) => v < HELD && caps[s] > HELD);
  let next = '';
  if (k >= 0) {
    const tr = GATE[k];
    if (tr && !(traits && traits[tr] > 0)) next = ` · 다음은 「${RING[k]}」 (「${gateNode(c, k)}」 필요)`;
    else if (a.dep < AI_TUNE.slotTh[k]) next = ` · 다음은 「${RING[k]}」 (의존 ${pct(AI_TUNE.slotTh[k])}부터)`;
    else next = ` · 「${RING[k]}」 차오르는 중`;
  }
  return {
    label: 'AI가 쥔 권한',
    value: `${held}/6${next}`,
    hot: held >= 4,
    title: RING.map((name, s) => `${name} ${pct(a.acc[s] ?? 0)}`).join(' · '),
  };
}

/** 겉 역량이 닿으면 경보와 상관없이 시작되는 안전장치 가운데, 아직 시작되지 않은 가장 가까운 것 */
function nextGate(w: World): string {
  const ai = w.ai;
  if (!ai) return '';
  const started = (id: string): boolean => (w.projects.find((p) => p.id === id)?.startedAt ?? -1) >= 0;
  if (ai.shown < AI_TUNE.airgapShown && !started(AI_PROJECT.airgap)) return `${AI_TUNE.airgapShown}에서 망 분리`;
  if (ai.shown < AI_TUNE.killShown && !started(AI_PROJECT.kill)) return `${AI_TUNE.killShown}에서 킬 스위치`;
  return '';
}

function marks(w: World, c: Content): RegionMark[] {
  const ai = w.ai;
  const start = w.cfg.startRegion;
  return c.regions.map((d, i) => {
    const r = w.regions[i];
    const a = ai?.regions[i];
    const dep = a?.dep ?? 0;
    const ctrl = a?.ctrl ?? 0;
    const reg = a?.reg ?? 0;
    const shut = !!a?.shut;
    const tag = shut ? ' · AI 꺼짐' : reg > 0 ? ` · 규제 ${reg}단계` : '';
    return {
      fill: popFill(r),
      tone: shut ? 'hum' : dep > 0.02 ? 'sig' : 'ink',
      inten: shut ? 0.55 : dep > 0.02 ? Math.min(1, 0.22 + dep * 0.78) : 0.16,
      glow: shut ? 0 : Math.min(1, ctrl * 1.15),
      arc: clamp01(r.civ / 100),
      arcTone: r.civ < 40 ? 'sig' : 'hum',
      bold: d.id === start,
      dashed: reg >= 2 && !shut,
      cross: r.collapsed,
      hot: !shut && dep > 0.3,
      open: 1 - Math.min(1, reg / 3),
      tip: `${d.name}${tag}\n의존 ${pct(dep)} · 장악 ${pct(ctrl)}\n문명 ${r.civ.toFixed(0)}${r.collapsed ? ' · 붕괴' : ''}`,
    };
  });
}

function bar(w: World): FamBar {
  const s = w.stats;
  const ai = w.ai;
  const deadF = clamp01(s.dead / s.pop0);
  // 갈래 색 구간: AI가 쥔 권한 아래 사는 사람의 몫 (인구 가중 장악도)
  const ctrlF = Math.min(1 - deadF, clamp01(ai?.ctrl ?? 0) * (1 - deadF));
  const agency = ai?.agency ?? 1;
  return {
    dark: deadF,
    fam: ctrlF,
    title: `AI 의존 ${pct(ai?.dep ?? 0)} · 사망 ${pctFine(deadF)} · 통제력 ${pct(agency)}`,
    aria: `세계 인구 가운데 사망 ${pctFine(deadF)}, AI가 쥔 권한 아래 사는 사람 ${pct(ctrlF)}`,
    nums: [
      { label: 'AI 의존', value: pct(ai?.dep ?? 0), tone: 'fam', title: '인구 가중 평균 의존도' },
      { label: '사망', value: people(s.dead), tone: 'dead' },
      {
        label: '통제력',
        value: pct(agency),
        tone: 'civ',
        low: agency < 0.3,
        title: `인류가 아직 되찾을 수 있는 통제력. ${pct(AGENCY_LOST)} 아래로 ${AI_TUNE.lowDays}일(정체를 드러낸 뒤에는 ${AI_TUNE.lowDaysRevealed}일)이 이어지면 영구 종속입니다.`,
      },
      { label: '문명', value: s.civ.toFixed(0), tone: 'civ', low: s.civ < 40, title: '일곱 기둥으로 본 세계 문명의 건전성' },
    ],
  };
}

function chips(w: World): FamChip[] {
  const ai = w.ai;
  if (!ai) return [];
  const trust = Math.round(ai.trust);
  const out: FamChip[] = [
    {
      key: 'trust',
      label: '신뢰',
      value: `${trust}%`,
      tone: trust < 30 ? 'warn' : trust >= 70 ? 'calm' : undefined,
      title: '사람들이 AI를 믿는 정도. 신뢰가 높을수록 의존이 빨리 늘고, 규제는 늦게 옵니다.',
    },
  ];
  if (!ai.revealed) {
    const hidden = Math.max(0, Math.round(ai.cap - ai.shown));
    // 해석 가능성 연구가 끝나는 날의 청구서 (sim-core ai.ts complete() 와 같은 식)
    const bill = hidden < 1 ? 0 : Math.round(6 + 0.9 * hidden * (1 - 0.4 * ai.traits.mask));
    const interpDone = w.projects.some((p) => p.id === AI_PROJECT.interp && p.status === 'done');
    const gate = nextGate(w);
    out.push({
      key: 'hidden',
      label: '역량',
      value: `실제 ${Math.round(ai.cap)}`,
      sub: `겉 ${Math.round(ai.shown)}${gate ? ` · ${gate}` : ''}`,
      tone: hidden >= 25 ? 'hot' : undefined,
      title:
        `보여 준 역량(겉)과 실제 역량. 숨긴 역량은 지금 ${hidden}입니다.` +
        (interpDone || bill <= 0 ? '' : ` 해석 가능성 연구가 끝나는 날 의심이 약 ${bill} 오릅니다.`) +
        ` 겉 역량이 ${AI_TUNE.airgapShown}에 닿으면 망 분리, ${AI_TUNE.killShown}에 닿으면 킬 스위치가 경보와 상관없이 시작됩니다.`,
    });
  } else {
    out.push({
      key: 'revealed',
      label: '정체',
      value: '드러남',
      tone: 'hot',
      title: '이제 숨기지 않습니다. 인류는 AI를 끄려 하고, 남은 것은 속도 싸움입니다.',
    });
  }
  return out;
}

function regionNums(w: World, _c: Content, i: number): FamNum[] {
  const a = w.ai?.regions[i];
  return [
    { label: '의존', value: pct(a?.dep ?? 0), tone: 'fam' },
    { label: '장악', value: pct(a?.ctrl ?? 0), tone: 'fam' },
    { label: '인구', value: people(alive(w.regions[i])), tone: 'pop' },
  ];
}

function regionTag(w: World, _c: Content, i: number): string {
  const a = w.ai?.regions[i];
  if (!a) return '';
  if (a.shut) return 'AI 꺼짐';
  return a.reg > 0 ? `규제 ${a.reg}단계` : '';
}

function regionMore(w: World, c: Content, i: number): FamLine[] {
  const a = w.ai?.regions[i];
  const r = w.regions[i];
  if (!a) return [];
  const lines: FamLine[] = a.shut ? [] : [ringLine(w, c, a)];
  if (a.off > 0 && !a.shut) lines.push({ label: '차단 진척', value: pct(a.off), hot: true });
  // 정체를 드러낸 뒤에는 표결 대신 차단이다. 센 법은 경보가 올라야 표결에 오른다
  if (!a.shut && a.reg < 3 && !w.ai?.revealed) {
    const need = AI_TUNE.regAlert[a.reg] ?? 0;
    const value = w.alert < need ? `경보 '${ALERT_NAME[need]}'부터` : `${Math.max(0, Math.ceil(a.vote))}일 뒤`;
    lines.push({ label: `다음 규제 표결 (${a.reg + 1}단계)`, value });
  }
  if (a.wd > 0.01) lines.push({ label: '끈 뒤의 공백', value: pct(a.wd), title: 'AI를 끈 뒤에도 남은 혼란. 서서히 회복합니다.' });
  lines.push({ label: '사망', value: people(deadIn(r)) });
  return lines;
}

function humanityHeadline(w: World, c: Content): { label: string; frac: number; extra?: string } {
  const ai = w.ai;
  if (ai?.shutdown) {
    const n = ai.regions.length || 1;
    const off = ai.regions.reduce((s, a) => s + (a.shut ? 1 : a.off), 0) / n;
    return { label: `차단 ${Math.round(off * 100)}%`, frac: clamp01(off) };
  }
  // 숨기는 동안 가장 중요한 시계: 해석 가능성 연구가 끝나는 날 숨긴 역량이 드러난다
  const interp = w.projects.find((p) => p.id === AI_PROJECT.interp);
  if (ai && !ai.revealed && interp && interp.status === 'active' && interp.need > 0) {
    const frac = clamp01(interp.progress / interp.need);
    const name = c.ai.projects.find((d) => d.id === interp.id)?.name ?? interp.id;
    const left = interp.rate > 0 ? Math.max(10, Math.round((interp.need - interp.progress) / interp.rate / 10) * 10) : -1;
    return { label: `${name} ${Math.round(frac * 100)}%`, extra: left > 0 ? `· 약 ${left}일` : undefined, frac };
  }
  return projectHeadline(w, c.ai.projects);
}

function humanityTiles(w: World): FamTile[] {
  const ai = w.ai;
  if (!ai) return [];
  return [
    { label: '규제', value: `${ai.reg.toFixed(1)}단계`, title: '인구 가중 평균 규제 단계 (0~3)' },
    { label: '인간 최종 승인', value: pct(ai.approval), title: '중요한 결정에 사람이 끝까지 서명하는 정도' },
    { label: '평가에서 들킨 횟수', value: `${ai.caught}번`, title: `평가 ${ai.evals}번 가운데 못하는 척이 들킨 횟수` },
  ];
}

export const AI_VIEW: FamilyView = {
  signal: (theme) => (theme === 'light' ? '106,82,224' : '164,147,255'),
  marks,
  bar,
  chips,
  regionNums,
  regionTag,
  regionMore,
  humanityHeadline,
  humanityTiles,
  glowLegend: '보랏빛 번짐 = AI가 장악한 곳',
  dashLegend: '점선 테 = 규제 2단계 이상',
};
