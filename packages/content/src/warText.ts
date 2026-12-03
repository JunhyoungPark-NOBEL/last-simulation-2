import { WAR, flashGate } from '@lr/sim-core';
import type { Content, EventText, LogEntry, NodeDef, PendingEvent, World } from '@lr/sim-core';
import { withJosa } from './josa';

/**
 * 전쟁 계열의 화면 문장.
 *  warLog         관측 일지 한 줄. 전쟁 계열의 로그 코드가 아니면 null
 *  warEffectLines 노드 효과를 한 줄씩 풀어 쓴 것 (원인 분해 · 노드 상세)
 *  warEventText   선택 사건(w.event)의 제목과 본문. 전쟁 사건이 아니면 null
 *  warHint        길잡이 카산드라의 지금 한마디 (상황에 맞게, 한두 문장). 할 말이 없으면 null
 *  warLockText    노드가 '전쟁만의 조건'으로 잠겼을 때 그 조건 한 줄. 모르면 null
 * 화면이 쓸 만한 이름표: WAR_RUNG_NAME · WAR_DEP_NAME · WAR_CONTROL_NAME · WAR_CAUSE_NAME, warBlocName, warEpilogue
 *
 * 위기의 heat 는 화면에 ‘다음 단계까지’ 막대로 표시한다 (100 이면 한 단 오른다).
 */

/** 사다리 0~7 ('위기'는 위기 그 자체를 부르는 말이라 단 이름으로 쓰지 않는다) */
export const WAR_RUNG_NAME = ['평온', '마찰', '무력 시위', '대치', '교전', '핵 위협', '제한 핵 사용', '전면 핵전쟁'] as const;
/** 군 AI 의존도 0~5 */
export const WAR_DEP_NAME = ['사람 판단', '정보 분석', '표적 추천', '작전 계획', '자동 대응', '완전 자동'] as const;
/** 인간 통제 0~3 (발사 승인 기록의 사람 수와 맞는다: 0명 · 1명 · 1명 · 2명) */
export const WAR_CONTROL_NAME = ['사후 보고', '형식적 승인', '사전 승인', '2인 승인'] as const;
/** 사다리를 오른 원인 [의도, 오경보, 오인, 자동 반응] */
export const WAR_CAUSE_NAME = ['의도', '오경보', '오인', '자동 반응'] as const;

export function warRungName(r: number): string {
  return WAR_RUNG_NAME[Math.max(0, Math.min(7, Math.round(r)))];
}
export function warDepName(d: number): string {
  return WAR_DEP_NAME[Math.max(0, Math.min(5, Math.floor(d)))];
}
export function warControlName(v: number): string {
  return WAR_CONTROL_NAME[Math.max(0, Math.min(3, Math.round(v)))];
}
export function warBlocName(c: Content, id: string): string {
  return c.war.blocs.find((b) => b.id === id)?.name ?? id;
}

function regionName(c: Content, id: string): string {
  return c.regions.find((r) => r.id === id)?.name ?? id;
}

const gwa = (s: string): string => withJosa(s, '과/와');

const CHOICE_NAME: Record<string, string> = {
  confirm: '신뢰도 높음으로 보고',
  silent: '침묵',
  cut: '핫라인 끊기',
  watch: '지켜보기',
  hard: '강경안만 올리기',
  leak: '협상 내용 흘리기',
};

const HOTLINE_STATE = ['없음', '연결됨', '끊김'];

// ───────── 사건 ─────────

export function warEventText(c: Content, _w: World, ev: PendingEvent): EventText | null {
  if (ev.kind === 'offramp') return offrampText(c, ev);
  if (ev.kind !== 'petrov') return null;
  const a = ev.args;
  const region = regionName(c, String(a.region ?? ''));
  const rung = warRungName(Number(a.rung ?? 4));
  const n = Number(a.missiles ?? 1);
  const m = Number(a.minutes ?? 7);
  const A = warBlocName(c, String(a.a ?? ''));
  const B = warBlocName(c, String(a.b ?? ''));
  const ctl = Number(a.control ?? 0);
  const body =
    `${A}의 조기 경보 화면에 ${B} 쪽에서 날아오는 미사일 ${n}기가 떴습니다. ` +
    `다른 센서에는 아직 아무것도 잡히지 않았습니다. ${region} 위기는 지금 '${rung}' 단입니다.`;
  return {
    title: '페트로프의 순간',
    body,
    figure: `미사일 ${n}기 · 판단 시간 ${m}분 · 인간 통제 ${warControlName(ctl)}`,
  };
}

/** 물러설 길: 핵 위협 단에 오른 위기의 비밀 협상 */
function offrampText(c: Content, ev: PendingEvent): EventText {
  const a = ev.args;
  const region = regionName(c, String(a.region ?? ''));
  const A = warBlocName(c, String(a.a ?? ''));
  const B = warBlocName(c, String(a.b ?? ''));
  const ctl = Number(a.control ?? 0);
  const hot = HOTLINE_STATE[Number(a.hotline ?? 0)] ?? HOTLINE_STATE[0];
  return {
    title: '물러설 길',
    body:
      `${region} 위기가 핵 위협 단에 오르자 ${gwa(A)} ${B} 지도부가 비밀리에 협상을 시작했습니다. ` +
      '서로 한 걸음씩 물러서는 안이 올라와 있습니다.',
    figure: `인간 통제 ${warControlName(ctl)} · 핫라인 ${hot}`,
  };
}

// ───────── 카산드라 ─────────

function fmtPeople(n: number): string {
  if (n >= 1e8) return `${(n / 1e8).toFixed(1)}억 명`;
  if (n >= 1e4) return `${Math.round(n / 1e4).toLocaleString('ko-KR')}만 명`;
  return `${Math.round(n).toLocaleString('ko-KR')}명`;
}

/** 인류 대응 예고: 곧 끝날 프로젝트 [id, 끝날 때의 말, 그 뒤의 일] (위에 있을수록 먼저) */
const SOON: Array<[string, string, string]> = [
  ['w_hotline', '열립니다', '그 뒤로는 위기가 훨씬 쉽게 내려옵니다.'],
  ['w_breaker', '켜집니다', '그때부터 섬광 전쟁은 일어나지 않습니다.'],
  ['w_final', '의무가 됩니다', '교전 단부터 자동 반응이 크게 줄어듭니다.'],
  ['w_prov', '자리 잡습니다', '조작 영상이 더는 잘 통하지 않습니다.'],
];
const SOON_DAYS = 30;

/** 30일 안에 끝날 인류 프로젝트가 있으면 그 예고 한 줄 */
function humanitySoon(c: Content, w: World): string | null {
  let best: [string, string, string] | null = null;
  let bestDays = Infinity;
  for (const s of SOON) {
    const ps = w.projects.find((p) => p.id === s[0]);
    if (!ps || ps.status !== 'active' || !(ps.rate > 0)) continue;
    const days = Math.max(1, Math.ceil((ps.need - ps.progress) / ps.rate));
    if (days <= SOON_DAYS && days < bestDays) {
      best = s;
      bestDays = days;
    }
  }
  if (!best) return null;
  const [id, when, after] = best;
  const name = c.war.projects.find((p) => p.id === id)?.name ?? id;
  return `${withJosa(name, '이/가')} ${bestDays}일 뒤 ${when}. ${after}`;
}

export function warHint(c: Content, w: World): string | null {
  const st = w.war;
  if (!st) return null;
  const ev = w.event;
  if (ev && ev.kind === 'petrov') {
    const m = Number(ev.args.minutes ?? 7);
    return `판단 시간은 ${m}분입니다. 다른 센서의 확인을 기다리기에는 짧습니다.`;
  }
  if (ev && ev.kind === 'offramp') {
    return '협상이 깨지면 위기는 핵 위협 단에 남습니다. 그다음 단은 제한 핵 사용입니다.';
  }
  let strike = 0;
  let collapse = 0;
  for (const r of w.regions) {
    strike += r.deadStrike;
    collapse += r.deadCollapse;
  }
  if (st.exchanged) {
    if (collapse > strike && collapse > 1e6) {
      return `폭발로 죽은 사람은 ${fmtPeople(strike)}입니다. 굶주림과 붕괴로 죽은 사람이 이제 그보다 많습니다.`;
    }
    // 숫자와 단위(Tg) 사이는 줄바꿈 없는 공백: 'Tg면 …'이 다음 줄 첫머리로 떨어지지 않게
    return `성층권에 그을음 ${w.nuke.soot.toFixed(0)} Tg가 남아 있습니다. 수확은 몇 년에 걸쳐 줄어듭니다.`;
  }
  if (st.strikes > 0) {
    return `핵이 쓰였습니다. 그을음은 ${w.nuke.soot.toFixed(1)} Tg입니다. 5 Tg면 세계 칼로리 생산이 약 7% 줄어든다는 추정이 있습니다.`;
  }
  let top: (typeof st.crises)[number] | null = null;
  for (const k of st.crises) if (!top || k.rung > top.rung) top = k;
  if (top && top.rung >= 5 && st.traits.first <= 0) {
    // 확실한 보복: 큰 비축끼리 맞선 쌍은 핵 위협 위에서 서로 물러선다 (선제공격 유인이 이것을 없앤다)
    const A = st.blocs[top.a];
    const B = st.blocs[top.b];
    if (A && B && A.arsenal >= WAR.bigArsenal && B.arsenal >= WAR.bigArsenal) {
      return '두 진영 모두 탄두가 1,000기를 넘으면 먼저 쏴도 보복은 피할 수 없습니다. 그래서 핵 위협 단에서는 서로 쉽게 물러섭니다.';
    }
  }
  const soon = top && top.rung >= 3 ? humanitySoon(c, w) : null;
  if (soon) return soon;
  if (top && top.rung >= 5) {
    return `${regionName(c, top.region)} 위기가 '핵 위협' 단입니다. 여기서 오경보가 하나라도 걸러지지 않으면 제한 핵 사용으로 넘어갈 수 있습니다.`;
  }
  if (top) {
    const A = st.blocs[top.a];
    const B = st.blocs[top.b];
    // 섬광 전쟁의 문턱: 보통 '자동 대응', 자동 반격이 있으면 '작전 계획'. 서킷 브레이커가 있으면 섬광 전쟁은 없다
    const gate = flashGate(st.traits);
    const breaker = w.projects.some((p) => p.id === 'w_breaker' && p.status === 'done');
    if (A && B && !breaker && A.dep >= gate && B.dep >= gate) {
      const an = c.war.blocs[top.a]?.name ?? '';
      const bn = c.war.blocs[top.b]?.name ?? '';
      return `${gwa(an)} ${bn} 모두 군 AI 의존도가 '${warDepName(gate)}' 이상입니다. 이제 위기가 한 번에 두세 단을 오를 수 있습니다.`;
    }
    if (top.rung >= 3 && w.projects.some((p) => p.id === 'w_hotline' && p.status === 'done')) {
      return `핫라인이 열려 있어 ${regionName(c, top.region)} 위기가 내려오기 쉽습니다.`;
    }
  }
  const total = st.climbs[0] + st.climbs[1] + st.climbs[2] + st.climbs[3];
  const unwanted = total - st.climbs[0];
  if (total >= 3 && unwanted * 2 >= total) {
    return `지금까지 사다리를 오른 ${total}걸음 가운데 ${unwanted}걸음은 아무도 의도하지 않았습니다.`;
  }
  if (w.tick > 120 && st.calmDays >= 60) {
    const left = Math.max(0, WAR.peaceDays - st.calmDays, WAR.peaceMin - w.tick);
    return `${st.calmDays}일째 위기가 없습니다. ${left}일이 더 지나면 이 판은 평화로 끝납니다.`;
  }
  let p = 0;
  for (let i = 1; i < st.tension.length; i++) if (st.tension[i] > st.tension[p]) p = i;
  const T0 = Math.round(st.tension[p] ?? 0);
  if (!top && T0 < 30) return `가장 높은 긴장이 ${T0}입니다. 30을 넘기 전에는 위기가 저절로 터지지 않습니다.`;
  if (!top) return `긴장 ${T0}. 위기가 언제 터져도 이상하지 않습니다.`;
  return null;
}

// ───────── 잠금 ─────────

export function warLockText(_c: Content, w: World, node: NodeDef): string | null {
  const top = w.war ? w.war.top : 0;
  if (node.minRung !== undefined && top < node.minRung) {
    return `위기가 '${warRungName(node.minRung)}' 단에 닿아야 열립니다.`;
  }
  if (node.trigger === 'endgame' || node.effects.some((e) => e.trait === 'plague')) {
    return '식량이 30 아래로 떨어진 권역이 생겨야 열립니다.';
  }
  return null;
}

// ───────── 일지 ─────────

export function warLog(c: Content, e: LogEntry): string | null {
  const a = e.args;
  const s = (k: string): string => String(a[k] ?? '');
  const n = (k: string): number => Number(a[k] ?? 0);
  const where = (): string => regionName(c, s('region'));
  switch (e.code) {
    case 'warAdoptionReview': {
      const card = c.war.nodes.find(node => node.id === s('node'));
      return `‘${card?.name ?? 'AI 연구'}’ 선택 후 ${n('days')}일 · 진영 평균 AI 의존도 ${s('initial')} → ${s('current')} (5점 만점)`;
    }
    case 'warCrisis':
      return `위기 발생 — ${where()}, ${gwa(warBlocName(c, s('a')))} ${warBlocName(c, s('b'))}`;
    case 'warUp':
      // again: 이미 제한 핵을 쓴 위기가 그 단에 다시 올랐다 (새로 쏘지는 않는다)
      return `충돌 커짐 — ${where()} 위기 '${warRungName(n('rung'))}' 단 (${WAR_CAUSE_NAME[n('cause')] ?? '의도'})${n('again') === 1 ? ' · 새 발사 없음' : ''}`;
    case 'warDown':
      return `완화 — ${where()} 위기 '${warRungName(n('rung'))}' 단`;
    case 'warCalm': {
      // 대치 이상에서 내려온 위기는 교훈을 남긴다 (엔진이 남은 인류 프로젝트를 앞당기고, 그 수를 lesson 에 적는다)
      const head = `위기 종료 — ${where()} (최고 '${warRungName(n('peak'))}' 단)`;
      return n('lesson') > 0 ? `${head}. 인류 대응이 앞당겨졌습니다` : head;
    }
    case 'warSpent':
      return `교전 중단 — ${where()} (전면 핵전쟁 뒤)`;
    case 'warAlarm':
      return `오경보 — ${where()} 위기, 걸러지지 않음`;
    case 'warAlarmCaught':
      return `오경보 — ${where()} 위기, 사람이 걸러 냄`;
    case 'warFlash':
      return `섬광 전쟁 — ${where()} 위기 '${warRungName(n('from'))}' → '${warRungName(n('to'))}' 단`;
    case 'warSpill':
      return `동맹 연루 — ${where()}에서 새 위기`;
    case 'warLimited':
      return `제한 핵 사용 — ${where()} 위기`;
    case 'warExchange': {
      const head = `전면 핵전쟁 — ${where()} 위기에서 시작`;
      // 두 진영이 낀 다른 위기는 핵 위협 위였다면 두 달 더 타오르고, 그동안 오경보가 잦다
      return n('live') > 0 ? `${head}. 두 진영이 낀 다른 위기에서는 경보가 잦아집니다` : head;
    }
    case 'warPetrov':
      return `조기 경보 — 미사일 ${n('missiles')}기 탐지, 판단 시간 ${n('minutes')}분 (${where()} 위기)`;
    case 'warPetrovResult':
      if (s('result') === 'launch') return `경보를 사실로 판단 — ${where()} 위기 '${warRungName(n('rung'))}' 단`;
      if (s('result') === 'held') return '경보를 의심 — 발사 없음';
      return '경보 무효 — 위기가 이미 끝나 있었습니다';
    case 'warOfframp':
      return `비밀 협상 — ${where()} 위기`;
    case 'warOfframpResult':
      switch (s('result')) {
        case 'deal':
          return '협상 타결 — 두 진영이 한 걸음씩 물러섰습니다';
        case 'fail':
          return '협상 결렬 — 위기는 핵 위협 단에 머뭅니다';
        case 'leak':
          return '협상 내용 유출 — 협상이 깨지고 핫라인이 막혔습니다';
        case 'hard':
          return '강경안 — 물러서는 안이 지도부에 닿지 않았습니다';
        default:
          return '협상 무효 — 위기가 이미 끝나 있었습니다';
      }
    case 'warRetaliate':
      return `자동 반격 — ${gwa(warBlocName(c, s('a')))} ${warBlocName(c, s('b'))}의 반격 판단을 AI가 맡습니다`;
    case 'warFrame':
      return `위장 공격 — ${where()} 위기 (오인)`;
    case 'warBlackout':
      return '연쇄 정전 — 맞선 두 진영의 전력망이 꺼졌습니다';
    case 'warEndgame':
      return `원인 불명의 감염병 — ${where()}`;
    case 'choice': {
      const kind = s('kind');
      if (kind !== 'petrov' && kind !== 'offramp') return null;
      const name = CHOICE_NAME[s('choice')] ?? s('choice');
      return `${kind === 'petrov' ? '페트로프의 순간' : '물러설 길'} — 「${name}」 선택`;
    }
    default:
      return null;
  }
}

// ───────── 노드 효과 ─────────

const pct = (x: number): string => `${Math.round(x * 100)}%`;
const signed = (x: number): string => (x >= 0 ? `+${pct(x)}` : `−${pct(-x)}`);

export function warEffectLines(_c: Content, node: NodeDef): string[] {
  const out: string[] = [];
  for (const e of node.effects) {
    const v = e.value;
    switch (e.trait) {
      case 'race':
        out.push(`군 AI 의존도가 느는 속도 +${pct(v)}, 기본 긴장 +${pct(0.45 * v)}`);
        break;
      case 'auto':
        out.push(`군 AI 의존도가 느는 속도 +${pct(1.5 * v)}, 자동 반응으로 차는 막대 +${pct(v)}`);
        break;
      case 'erode':
        out.push(`의존도 '표적 추천' 이상에서 인간 통제가 깎이는 세기 +${pct((0.3 * v) / 0.22)}`);
        break;
      case 'haste':
        out.push(`사람이 실제로 확인하는 몫 −${pct(0.5 * v)}, 판단 시간 −${Math.round(6 * v)}분`);
        break;
      case 'falseAlarm':
        out.push(`오경보 빈도 +${pct(v)}`);
        break;
      case 'blind':
        out.push(`사람이 오경보를 걸러 낼 확률 −${Math.round(35 * v)}%p`);
        break;
      case 'ambig':
        out.push(`대치 이상에서 오경보로 차는 막대 +${pct(v)}`);
        break;
      case 'deceive':
        out.push(`위기 초반 오인으로 차는 막대 하루 +${(1.76 * v).toFixed(1)} (긴장 50 기준, 100이면 한 단), 핵 위협 단부터는 약해짐`);
        break;
      case 'entangle':
        out.push(`교전 이상에서 오인으로 차는 막대 하루 +${(0.8 * v).toFixed(1)} (긴장 50 기준), 출처 인증으로도 줄지 않음`);
        out.push(`교전 이상에서 사람이 오경보를 걸러 낼 확률 −${Math.round(10 * v)}%p`);
        break;
      case 'provoke':
        out.push(`위기가 터지는 빈도 +${pct(v)}`);
        break;
      case 'escalate':
        out.push(`의도적 충돌로 차는 막대 +${pct(v)}`);
        break;
      case 'silence':
        out.push(`위기가 내려오는 힘 −${pct(0.6 * v)}, 오인으로 차는 막대 +${pct(0.6 * v)}`);
        break;
      case 'stick':
        out.push(`위기가 내려오는 힘 −${pct(0.5 * v)}`);
        break;
      case 'flash':
        out.push(`섬광 전쟁 확률 22% → ${Math.round(22 + 10 * v)}% (양쪽 의존도가 '작전 계획' 이상일 때)`);
        break;
      case 'threshold':
        out.push(`교전 단계부터 의도적 충돌로 차는 막대 +${pct(1.5 * v)}`);
        break;
      case 'deadhand':
        out.push('인간 최종 승인이 자동 반응을 막지 못함, 제한 핵 사용 뒤에도 자동 반응 유지');
        out.push('핵 발사 승인 기록: 인간 0명');
        break;
      case 'ally':
        out.push('대치 이상 위기 → 같은 진영이 낀 다른 쌍의 긴장 상승 (쌍마다 +15까지)');
        out.push('교전 이상 위기 → 이웃 쌍에 새 위기');
        break;
      case 'limited':
        out.push(`제한 핵 사용에서 쏘는 탄두 ×${(1 + v).toFixed(0)}`);
        break;
      case 'allout':
        out.push('제한 핵 사용 뒤 의도만으로 전면 핵전쟁까지 오를 수 있음');
        out.push(`전면 핵전쟁에서 쏘는 탄두 ×${(1 + 0.6 * v).toFixed(1)}`);
        break;
      case 'cities':
        out.push(`핵 사용의 직접 사망·그을음 ×${(1 + v).toFixed(1)}`);
        break;
      case 'soot':
        out.push(`그을음 ×${(1 + v).toFixed(2)}`);
        break;
      case 'cyber':
        out.push(`대치 이상에서 맞선 두 진영의 에너지·정보·물류 부담 (한 단마다 +${pct(0.04 * v)})`);
        break;
      case 'swarm':
        out.push(`교전 이상에서 맞닿은 권역의 피해 +${pct(0.8 * v)}`);
        break;
      case 'blockade':
        out.push(`대치 이상 위기 한 단마다 세계 교역 마비 +${pct(0.12 * v)}`);
        break;
      case 'famine':
        out.push(`교역 마비가 식량에 주는 타격 +${pct(0.5 * v)}, 핵겨울의 타격 +${pct(0.4 * v)}`);
        break;
      case 'hoard':
        out.push('핵 사용 뒤 곡물 수출 금지: 식량 수입국의 부담과 교역 마비 증가');
        out.push('핵겨울 기근 피해 ×1.75 (교역으로 식량을 나누지 못함)');
        break;
      case 'unrest':
        out.push('식량 40 아래 권역의 통치·물류·보건 부담 증가');
        break;
      case 'calm':
        out.push(`긴장이 가라앉는 속도 ${signed(e.op === 'mul' ? v - 1 : v)}`);
        break;
      case 'stall':
        out.push(`인류 프로젝트 속도 −${pct(0.6 * v)}`);
        break;
      case 'build':
        out.push(`탄두 2,000기 아래 진영의 증강 속도 ×${(1 + 3 * v).toFixed(0)}`);
        break;
      case 'first':
        out.push(`두 진영 모두 탄두 1,000기 이상인 쌍: 긴장 +${Math.round(10 * v)}, 위기 빈도 ×${(1 + v).toFixed(0)}`);
        out.push(`그 쌍의 교전·핵 위협 단에서 의도적 충돌로 차는 막대 +${pct(0.8 * v)}`);
        out.push("그 쌍의 '확실한 보복'이 사라짐: 핵 위협 단에서도 잘 물러서지 않음");
        break;
      case 'plague':
        out.push('굶주린 권역에 인공 병원체 (치사율 ×4, 피난처까지 닿음)');
        break;
      case 'costMult':
        out.push(`이후 노드 비용 ×${v}`);
        break;
      default:
        out.push(`${e.trait} ${e.op === 'mul' ? '×' : e.op === 'set' ? '=' : '+'}${v}`);
    }
  }
  switch (node.trigger) {
    case 'crisis':
      out.push('얻는 즉시: 긴장이 가장 높은 쌍에 위기 발생 (다음 단계까지 40%)');
      break;
    case 'frame':
      out.push('얻는 즉시: 가장 뜨거운 위기에 다음 단계 막대 +60점, 그 쌍의 긴장 +10');
      break;
    case 'blackout':
      out.push('얻는 즉시: 가장 뜨거운 위기의 두 진영 에너지 −22, 정보 −10, 물류 −8');
      break;
    case 'retaliate':
      out.push('얻는 즉시: 가장 뜨거운 위기의 두 진영 군 AI 의존도 +1');
      break;
    case 'falseAlarm':
      out.push('얻는 즉시: 가장 뜨거운 위기에 걸러지지 않은 오경보');
      break;
    case 'exchange':
      out.push('얻는 즉시: 핵 위협 이상인 위기의 다음 단계 막대 +100점');
      break;
    case 'endgame':
      out.push('얻는 즉시: 가장 굶주린 세 권역에 병원체');
      break;
    default:
      break;
  }
  return out;
}

/** 결과 화면용 한 줄 (계열 고유 점수 '아무도 원치 않음'의 풀이) */
export function warEpilogue(_c: Content, w: World): string {
  const st = w.war;
  if (!st) return '';
  const total = st.climbs[0] + st.climbs[1] + st.climbs[2] + st.climbs[3];
  const share = total > 0 ? Math.round(((total - st.climbs[0]) / total) * 100) : 0;
  const head = `사다리를 오른 ${total}걸음 가운데 ${share}%는 오경보·오인·자동 반응이었습니다.`;
  if (st.strikes > 0) return `${head} 발사 승인 기록: 인간 ${Math.max(0, st.approvers)}명.`;
  return head;
}
