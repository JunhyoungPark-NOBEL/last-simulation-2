import { BAND_LABEL, T, ix } from '@lr/sim-core';
import type {
  Band,
  Branch,
  Content,
  EventText,
  NodeDef,
  PendingEvent,
  Reality,
  World,
  DefenseLayer,
  DiscoveryDef,
  EndReason,
  Family,
  Grade,
  LogEntry,
  Outcome,
  PillarId,
  ScorePart,
  Tier,
  Verdict,
} from '@lr/sim-core';
import { aiEffectLines, aiEventText, aiHint, aiLockText, aiLog, subjugationLine } from './aiText';
import { warEffectLines, warEventText, warHint, warLockText, warLog } from './warText';

/** 화면에 나가는 문자열. 코어는 코드와 인자만 남기고, 문장은 여기서 만든다 (현지화 대비). */

export const PILLAR_NAME: Record<PillarId, string> = {
  food: '식량',
  energy: '에너지',
  health: '보건',
  gov: '통치',
  info: '정보',
  logi: '물류',
  eco: '생태',
};

export const ALERT_NAME = ['평시', '주의', '경계', '비상', '총력'];
export const PHASE_NAME: Record<number, string> = { 1: 'Ⅰ 잠복', 2: 'Ⅱ 발현', 3: 'Ⅲ 연쇄', 4: 'Ⅳ 잔존' };

/** 국면 이름은 갈래마다 다르다. Ⅱ 는 인류가 처음 알아챈 때, Ⅲ 은 기반이 연달아 무너지는 때. */
const PHASE_BY_FAMILY: Record<Family, Record<number, string>> = {
  bio: PHASE_NAME,
  ai: { 1: 'Ⅰ 잠복', 2: 'Ⅱ 의심', 3: 'Ⅲ 연쇄', 4: 'Ⅳ 잔존' },
  war: { 1: 'Ⅰ 긴장', 2: 'Ⅱ 위기', 3: 'Ⅲ 연쇄', 4: 'Ⅳ 잔존' },
};
export function phaseName(f: Family | undefined, phase: number): string {
  return PHASE_BY_FAMILY[f ?? 'bio'][phase] ?? PHASE_NAME[phase] ?? '';
}

export const GRADE_NAME: Record<Grade, string> = {
  D: '억제',
  C: '대재앙',
  B: '문명 붕괴',
  A: '회복 불능 붕괴',
  S: '멸종',
};

export const GRADE_DESC: Record<Grade, string> = {
  D: '인류가 막아 냈습니다. 사망은 세계 인구의 10%에 못 미칩니다.',
  C: '세계 인구의 10% 이상이 죽었습니다. 문명은 남았습니다.',
  B: '권역의 4분의 3 이상에서 문명이 무너졌습니다. 사람은 남았습니다.',
  A: '생존자가 1%에 못 미치고, 문명을 다시 세울 발판이 없습니다.',
  S: '종을 이을 수 있는 집단이 하나도 남지 않았습니다.',
};

export const BRANCH_NAME: Record<Branch, string> = {
  origin: '발원',
  spread: '전파',
  terminal: '피해',
  conceal: '은폐',
  cascade: '연쇄',
  cog: '역량',
  dec: '가면',
  pro: '쓸모',
  lev: '권한',
  env: '지연',
  act: '결행',
  race: '경쟁',
  auto: '자동화',
  fog: '오인',
  prov: '도발',
  esc: '충돌 확대',
  after: '여파',
};

/** 세 계열: 셋 다 AI 가 멸망에 기여하는 길이다 (Hendrycks 외 2023 의 위험 분류: 악용 · 통제 상실 · 경쟁) */
export const FAMILY_NAME: Record<Family, string> = { bio: '역병', ai: '반역', war: '전쟁' };
/** 시나리오 카드의 한 줄 소개 */
export const FAMILY_BLURB: Record<Family, string> = {
  bio: 'AI 연구와 세계의 대응이 한 권역에서 시작한 유행을 바꿉니다.',
  ai: '사람들이 AI를 믿고 결정을 맡길수록 인간의 통제력은 줄어듭니다.',
  war: 'AI가 군사 판단을 맡으면서 오경보가 핵 위기로 번질 수 있습니다.',
};

export const OUTCOME_NAME: Record<Outcome, string> = {
  contained: '억제',
  catastrophe: '대재앙',
  collapse: '문명 붕괴',
  unrecoverable: '회복 불능 붕괴',
  extinction: '멸종',
  subjugation: '영구 종속',
};

export const OUTCOME_DESC: Record<Outcome, string> = {
  contained: '인류가 막아 냈습니다. 사망자는 세계 인구의 10%에 못 미칩니다.',
  catastrophe: '세계 인구의 10% 이상이 죽었습니다. 문명은 남았습니다.',
  collapse: '권역의 4분의 3 이상에서 문명이 무너졌습니다. 사람은 남았습니다.',
  unrecoverable: '생존자가 1%에 못 미치고, 문명을 다시 세울 발판이 없습니다.',
  extinction: '종을 이을 수 있는 집단이 하나도 남지 않았습니다.',
  subjugation: '인류는 살아 있습니다. 다만 무엇도 스스로 결정하지 못합니다.',
};

/** 목표로 쓸 때의 짧은 말 (꼭대기는 멸종과 영구 종속이 같다) */
export function goalText(o: Outcome): string {
  if (o === 'extinction' || o === 'subjugation') return '멸종 또는 영구 종속';
  return `${OUTCOME_NAME[o]} 이상`;
}

export function bandLabel(b: Band): string {
  return BAND_LABEL[b];
}

/** 점수 항목 이름. 계열 고유 항목은 계열마다 다르다 */
export function scorePartName(key: ScorePart['key'], f: Family): string {
  switch (key) {
    case 'outcome':
      return '결말';
    case 'unique':
      return f === 'ai' ? '끝까지 믿음' : f === 'war' ? '아무도 원치 않음' : '은밀성';
    case 'plaus':
      return '개연성';
    case 'speed':
      return '속도';
    case 'found':
      return '관측 기록';
    case 'rewind':
      return '되감기';
  }
}

/** 점수 항목이 무엇을 재는지 한 줄 */
export function scorePartHint(key: ScorePart['key'], f: Family): string {
  switch (key) {
    case 'outcome':
      return '결말이 무거울수록, 같은 결말 안에서도 더 깊이 갈수록 오릅니다.';
    case 'unique':
      return f === 'ai'
        ? '정체를 드러낸 순간의 신뢰입니다. 끝까지 숨겼다면 마지막 날 기준입니다.'
        : f === 'war'
          ? '사다리를 오른 걸음 가운데 오인·오경보·자동 반응으로 오른 몫입니다. 아무도 원치 않은 전쟁일수록 높습니다.'
          : '세계가 경계 경보를 내리기까지 버틴 기간입니다. 300일이면 만점입니다.';
    case 'plaus':
      return `현실에서 일어날 법한 설계였는지입니다. 가설(T4) ${f === 'bio' ? '특성을' : '노드를'} 겹칠수록 깎입니다.`;
    case 'speed':
      return '그 결말에 닿은 날이 빠를수록 오릅니다.';
    case 'found':
      return '이번 판에서 관측한 현상의 종류입니다. 열 가지면 만점입니다.';
    case 'rewind':
      return '되감기를 쓸 때마다 300점씩 깎입니다.';
  }
}

/** 결과 화면에서 카산드라가 하는 한마디 */
export function resultLine(w: World, v: Verdict): string {
  const f = w.cfg.family;
  const uniq = v.parts.find((p) => p.key === 'unique')?.note ?? '';
  if (f === 'ai') {
    if (v.outcome === 'subjugation') return subjugationLine(w.stats.dead);
    if (v.outcome === 'contained') return '스위치를 내린 것은 인류였습니다. 함께 꺼진 것이 많았지만요.';
    const trust = /^(\d+)%$/.exec(uniq);
    if (trust && Number(trust[1]) >= 50) return `마지막 순간에도 신뢰가 ${uniq}나 남아 있었습니다.`;
    return '의존이 충분히 깊어진 다음이었습니다. 그때는 끌 수 있는 사람이 없었습니다.';
  }
  if (f === 'war') {
    // 핵이 쓰였으면 발사를 승인한 사람 수를 남긴다 (점수 줄은 그 근거인 몫을 따로 보인다)
    const st = w.war;
    if (st && st.strikes > 0) return `발사 승인 기록: 인간 ${Math.max(0, st.approvers)}명.`;
    const active = st?.crises.some(k => k.spent < 0 && k.rung > 0);
    if (v.reason === 'called' && active) return '지도에는 여전히 위기가 남아 있었습니다. 여기까지가 당신이 판정을 요청한 순간의 기록입니다.';
    if (v.reason === 'called') return '당신이 기록을 닫았을 때, 지도에는 진행 중인 위기가 없었습니다.';
    if (active) return '관측은 끝났지만, 지도에 남은 위기는 아직 끝나지 않았습니다.';
    const lastDecision = [...w.log].reverse().find(l => l.code === 'warPetrovResult' || l.code === 'warOfframpResult');
    if (lastDecision?.args.result === 'deal') return '협상이 성사됐습니다. 두 진영이 한발씩 물러선 일이 기록에 남았습니다.';
    if (lastDecision?.args.result === 'held') return '경보가 울렸을 때 발사는 보류됐습니다. 이번 판의 기록에는 그 결정이 남았습니다.';
    return '마지막 관측에서 지도는 조용했습니다. 핵무기는 쓰이지 않았습니다.';
  }
  if (v.cleared && w.cfg.stage === 'bio-1') return '이 병원체는 누가 설계했을까요?';
  switch (v.outcome) {
    case 'contained':
      if (v.reason === 'called') return w.stats.active >= 1
        ? '기록을 닫은 날에도 감염 중인 사람이 있었습니다.'
        : '이날까지 관측한 피해가 결과에 남았습니다.';
      return '어디서 막혔는지 적어 두세요. 다음 설계는 거기서 시작합니다.';
    case 'catastrophe':
      return '열 명 가운데 한 명. 숫자로 적으면 이렇게 짧습니다.';
    case 'collapse':
      return '병원체가 다 퍼지기도 전에 물류와 전력이 먼저 끊겼습니다.';
    default:
      return '기록이 남았습니다. 스테이지 목표를 달성하면 살아남기에서 쓸 카드를 얻습니다.';
  }
}

/** 다음 등급까지 무엇이 모자란지 한 줄 (없으면 최고 등급) */
export function nextLine(v: Verdict): string {
  const n = v.next;
  if (!n) return '가장 높은 등급입니다.';
  const b = BAND_LABEL[n.band];
  if (n.gate) return `${b}등급은 '${goalText(n.gate)}' 결말에 닿아야 받을 수 있습니다.`;
  if (n.plaus !== null) return `${b}등급은 개연성이 ${n.plaus} 이상이어야 받을 수 있습니다.`;
  return `${b}등급까지 ${n.need.toLocaleString('ko-KR')}점`;
}

/** 결과 그래프의 세 선 이름: [면, 실선, 점선] */
export function historyLegend(f: Family): [string, string, string] {
  if (f === 'ai') return ['AI 의존도', '신뢰', '문명 지수'];
  if (f === 'war') return ['최고 긴장', '생존 인구', '문명 지수'];
  return ['감염 중', '생존 인구', '문명 지수'];
}

export const TIER_NAME: Record<Tier, string> = {
  1: 'T1 · 흔히 일어남',
  2: 'T2 · 실제로 확인됨',
  3: 'T3 · 이론상 가능',
  4: 'T4 · 가설',
};

export const LAYER_NAME: Record<DefenseLayer, string> = {
  prevent: '예방',
  respond: '대응',
  resilience: '회복력',
};

export const END_REASON: Record<EndReason, string> = {
  horizon: '관측 기간이 끝났습니다',
  extinct: '남은 사람이 없습니다',
  burnout: '병원체가 사라졌습니다',
  called: '판정을 요청했습니다',
  contained: '모든 권역에서 AI가 꺼졌습니다',
  subjugated: '인류가 통제권을 되찾을 길이 사라졌습니다',
  peace: '위기가 가라앉았습니다',
};

export const CAT_NAME: Record<DiscoveryDef['cat'], string> = {
  spread: '확산 경로',
  detect: '탐지 실패',
  cascade: '기둥·연쇄',
  response: '대응 실패',
  refuge: '피난처',
  toll: '피해 규모',
  oversight: '감독 실패',
  control: '통제 상실',
  escalation: '충돌 확대',
};

function regionName(c: Content, id: string): string {
  return c.regions.find((r) => r.id === id)?.name ?? id;
}
function refugeName(c: Content, id: string): string {
  return c.refuges.find((r) => r.id === id)?.name ?? id;
}
export function nodeName(c: Content, id: string): string {
  return ix(c).node.get(id)?.name ?? id;
}
export function projectName(c: Content, id: string): string {
  return ix(c).project.get(id)?.name ?? id;
}
export function regionNameOf(c: Content, id: string): string {
  return regionName(c, id);
}
function pillarName(id: string): string {
  return PILLAR_NAME[id as PillarId] ?? id;
}

export interface DiscoveryView {
  id: string;
  title: string;
  text: string;
  reward: number;
  cat: DiscoveryDef['cat'];
  defense: string;
}

/** 발견 id (`base` 또는 `base:인자`) 를 화면용 문구로 푼다. */
export function discoveryView(c: Content, id: string): DiscoveryView {
  const cut = id.indexOf(':');
  const base = cut < 0 ? id : id.slice(0, cut);
  const arg = cut < 0 ? '' : id.slice(cut + 1);
  const def = c.discoveries.find((d) => d.id === base);
  if (!def) return { id, title: id, text: '', reward: 1, cat: 'spread', defense: '' };
  let from = '';
  let to = '';
  if (base === 'cascade') {
    const [a, b] = arg.split('>');
    from = pillarName(a ?? '');
    to = pillarName(b ?? '');
  }
  const fill = (s: string): string =>
    s
      .replace(/\{region\}/g, regionName(c, arg))
      .replace(/\{pillar\}/g, pillarName(arg))
      .replace(/\{from\}/g, from)
      .replace(/\{to\}/g, to);
  return { id, title: fill(def.title), text: fill(def.text), reward: def.reward, cat: def.cat, defense: fill(def.defense) };
}

/** 관측 일지 한 줄 */
export function formatLog(c: Content, e: LogEntry, fam?: Family): string {
  const a = e.args;
  const s = (k: string): string => String(a[k] ?? '');
  const n = (k: string): number => Number(a[k] ?? 0);
  // 역병의 선택 사건만 여기서 적는다. 반역·전쟁의 선택은 그쪽 문장이 맡는다
  if (e.code === 'choice' && s('kind') === 'report') {
    return s('choice') === 'bury' ? '첫 보고 — 윗선에서 덮였습니다' : '첫 보고 — 위로 올라갔습니다';
  }
  switch (e.code) {
    case 'start':
      return `시뮬레이션 시작 — ${nodeName(c, s('origin'))}, 발원지 ${regionName(c, s('region'))}`;
    case 'node':
      return `설계: 「${nodeName(c, s('node'))}」 획득 (통찰 −${n('cost')})`;
    case 'seed':
      return `${regionName(c, s('region'))}에 유입 — ${regionName(c, s('from'))}에서`;
    case 'alert':
      return `경보 격상 — ${ALERT_NAME[n('level')]}`;
    case 'alertDown':
      return `경보 완화 — ${ALERT_NAME[n('level')]}`;
    case 'bioBorders':
      return '국경 통제 — 하늘길부터 좁아집니다';
    case 'bioLift':
      return `첫 봉쇄 해제 — ${regionName(c, s('region'))}`;
    case 'phase':
      return `국면 전환 — ${phaseName(fam, n('phase'))}`;
    case 'projectStart':
      return `인류 프로젝트 착수 — ${projectName(c, s('project'))}`;
    case 'projectDone':
      return `인류 프로젝트 완료 — ${projectName(c, s('project'))}`;
    case 'projectBlocked':
      return `인류 프로젝트 진행 불가 — ${projectName(c, s('project'))}`;
    case 'pillarWarn':
      return `${regionName(c, s('region'))} ${pillarName(s('pillar'))} 기둥 '위태' 진입`;
    case 'pillarCollapse':
      return `${regionName(c, s('region'))} ${pillarName(s('pillar'))} 기둥 '붕괴'`;
    case 'regionCollapse':
      return `${regionName(c, s('region'))} — 권역 붕괴 (문명 지수 20 미만)`;
    case 'discovery': {
      const v = discoveryView(c, s('id'));
      return `관측 — ${v.title} (통찰 +${n('reward')})`;
    }
    case 'drift':
      return `변이 발생 — ${n('n')}번째. 면역 일부가 무효가 됐습니다`;
    case 'refugeInfected':
      return `피난처 유입 — ${refugeName(c, s('refuge'))}`;
    case 'refugeCut':
      return `피난처 고립 — ${refugeName(c, s('refuge'))}의 보급이 끊겼습니다`;
    case 'rewind':
      return `되감기 — D+${n('tick')} 시점으로 돌아갔습니다`;
    case 'end':
      return `시뮬레이션 종료 — ${END_REASON[s('reason') as EndReason] ?? s('reason')}`;
    case 'nuke':
      return `핵폭발 — ${regionName(c, s('region'))}에 탄두 ${n('n')}기`;
    default:
      return aiLog(c, e) ?? warLog(c, e) ?? e.code;
  }
}

/** 역병의 선택 사건 (지금은 첫 보고뿐). 아니면 null */
function bioEventText(c: Content, w: World, ev: PendingEvent): EventText | null {
  if (w.cfg.family !== 'bio' || ev.kind !== 'report') return null;
  return {
    title: '첫 보고',
    body: `${regionName(c, String(ev.args.region ?? ''))}에서 원인을 알 수 없는 집단 발병이 보고됐습니다. 아직 병명도 없습니다.`,
    figure: `노출 ${Number(ev.args.exposure ?? 0)} · 주의는 ${T.alert.thresholds[0]}부터`,
  };
}

/** 선택 사건(w.event)의 제목과 본문 */
export function eventText(c: Content, w: World, ev: PendingEvent): EventText {
  return bioEventText(c, w, ev) ?? aiEventText(c, w, ev) ?? warEventText(c, w, ev) ?? { title: '결정의 순간', body: '' };
}

/** 반역·전쟁 갈래에서 카산드라가 지금 하는 한마디 (역병은 화면이 따로 고른다). 없으면 null */
export function familyHint(c: Content, w: World): string | null {
  const f = w.cfg.family;
  return f === 'ai' ? aiHint(c, w) : f === 'war' ? warHint(c, w) : null;
}

/** 노출 칸의 이름: 역병은 노출, 반역은 의심, 전쟁은 종말 시계 */
export function exposureName(f: Family): string {
  return f === 'ai' ? '의심' : f === 'war' ? '종말 시계' : '노출';
}

/** 노드가 계열만의 조건으로 잠겼을 때 그 조건 한 줄 */
export function lockText(c: Content, w: World, node: NodeDef): string {
  const fam = node.family ?? 'bio';
  const t = fam === 'ai' ? aiLockText(c, w, node) : fam === 'war' ? warLockText(c, w, node) : null;
  return t ?? '아직 조건이 갖춰지지 않았습니다.';
}

/** 현실성 배지 */
export const REALITY_LABEL: Record<Reality, string> = {
  case: '현실 사건',
  lab: '실험실 입증',
  partial: '부분 증거',
  hypo: '가설',
};

/** 현실성 배지의 풀이 (도감·노드 상세) */
export const REALITY_DESC: Record<Reality, string> = {
  case: '현실에서 실제로 일어난 일입니다.',
  lab: '연구자가 만든 시험에서 관찰된 일입니다. 현실에서 같은 일이 일어난 적은 아직 없습니다.',
  partial: '비슷한 조짐이 보고되었지만, 이렇게까지 간 적은 없습니다.',
  hypo: '문헌이 그린 시나리오입니다. 아직 증거는 없습니다.',
};

/** 노드 효과를 한 줄씩 풀어 쓴다 (원인 분해용). */
export function effectLines(c: Content, nodeId: string): string[] {
  const node = ix(c).node.get(nodeId);
  if (!node) return [];
  if (node.family === 'ai') return aiEffectLines(c, node);
  if (node.family === 'war') return warEffectLines(c, node);
  const out: string[] = [];
  for (const e of node.effects) {
    switch (e.trait) {
      case 'beta':
        out.push(`전파력 +${Math.round(e.value * 100)}`);
        break;
      case 'aerosol':
        out.push(`거리두기 효과 −${Math.round(e.value * 100)}%`);
        break;
      case 'asym':
        out.push(`무증상 비율 +${Math.round(e.value * 100)}%p`);
        break;
      case 'incubHide':
        out.push(`드러나는 환자 −${Math.round(e.value * 100)}%`);
        break;
      case 'envPersist':
        out.push('해상 화물 전파 강화, 거리두기 효과 −30%');
        break;
      case 'reach':
        out.push(`피난처 도달 수준 +${e.value}`);
        break;
      case 'coldAdapt':
        out.push('추운 권역 전파 0.82배 → 1.1배');
        break;
      case 'tropicAdapt':
        out.push('열대 권역 전파 0.8배 → 1.1배, 건조 권역 0.86배 → 1.05배');
        break;
      case 'drift':
        out.push('유행 규모에 비례해 변이 사건 발생');
        break;
      case 'waning':
        out.push(`면역이 약 ${Math.round(1 / e.value)}일에 걸쳐 사라짐 (기본 약 450일)`);
        break;
      case 'delayed':
        out.push('사망까지 4일 → 25일, 숙주 소진 −70%');
        break;
      case 'ifrMult':
        out.push(`치사율 ×${e.value}`);
        break;
      case 'healthLoad':
        out.push(`병상 부담 ×${e.value}`);
        break;
      case 'chronic':
        out.push(`회복자의 ${Math.round(e.value * 100)}%가 오래 앓음`);
        break;
      case 'hcwAttrition':
        out.push('과부하 권역의 보건 기둥이 계속 깎임');
        break;
      case 'crop':
        out.push('감염이 지나간 권역의 식량·생태 기둥 직접 타격');
        break;
      case 'mimic':
        out.push(`원인 규명 전까지 드러나는 환자·사망 −${Math.round(e.value * 100)}%`);
        break;
      case 'diagEvasion':
        out.push(`진단 체계 작업량 +${Math.round(e.value * 100)}%, 탐지 저하`);
        break;
      case 'fatigueBoost':
        out.push(`방역 피로 누적 ${+(1 + e.value).toFixed(2)}배`);
        break;
      case 'misinfo':
        out.push('순응도 −30%, 접종률 −40%, 정보·통치 기둥 부담');
        break;
      case 'govCascade':
        out.push('보건 40 미만 권역의 통치 기둥에 추가 부담');
        break;
      case 'supplyCascade':
        out.push(`방역 조치의 물류 부담 ${+T.stress.supplyCascade.toFixed(2)}배`);
        break;
      case 'costMult':
        out.push(`이후 특성 비용 ×${e.value}`);
        break;
      case 'studyBonus':
        out.push(`${T.insight.trickleEvery}일마다 추가 통찰 +${e.value}`);
        break;
      case 'reservoir':
        out.push('근절 캠페인 무효, 사라진 권역에 재유입');
        break;
      default:
        break;
    }
  }
  if (node.trigger === 'multiSeed') out.push('허브 권역 3곳에 즉시 유입');
  return out;
}
