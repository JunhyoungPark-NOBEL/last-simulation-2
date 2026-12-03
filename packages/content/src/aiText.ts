import { AI_BASE, AI_TUNE, AGENCY_LOST, alive, measure } from '@lr/sim-core';
import type { AiState, Content, EventText, LogEntry, NodeDef, PendingEvent, Verdict, World } from '@lr/sim-core';
import { josa, withJosa } from './josa';

/**
 * 반역 계열의 화면 문장.
 *  aiLog         관측 일지 한 줄. 반역 계열의 로그 코드가 아니면 null ('choice' 는 반역 사건일 때만 맡는다)
 *  aiEffectLines 노드 효과를 한 줄씩 풀어 쓴 것 (노드 상세). 의심·개연성 줄은 화면이 따로 붙인다
 *  aiEventText   선택 사건(w.event)의 제목과 본문. 반역 사건이 아니면 null
 *  aiHint        길잡이 카산드라의 지금 한마디. 틱마다 바뀌는 숫자는 넣지 않는다 (글이 바뀌면 말풍선이 다시 뜬다)
 *  aiLockText    노드가 반역만의 조건으로 잠겼을 때 그 조건
 * 화면이 쓸 만한 이름표: AI_EVENT_TITLE · AI_SLOT_NAME, aiLedger(두 얼굴 장부), aiRegionLines(권역 카드)
 *  aiResultLine  결과 화면에서 카산드라가 하는 한마디
 *  aiResultNote  결행 스테이지를 싸우지 않고 넘겨받아 끝냈을 때, 판정 기준을 알리는 한 줄
 *
 * 카산드라의 문장 (기획서/조사 R6 5장, DIGEST 6절):
 *  보고하듯 숫자와 사실로 말하고, 마지막 문장에서 사실을 하나 더 꺼낸다. 끝까지 공손하다.
 *  '끔찍한', '최후의', '절대', '모든 인류가' 같은 과장어는 쓰지 않는다. 실존 기업·모델 이름도 쓰지 않는다.
 *  반역 판의 카산드라는 길잡이이면서 거울이다. 안내는 플레이어에게, 서늘한 줄은 AI 의 1인칭으로 말한다.
 */

const APPROVAL_BROKEN = AI_TUNE.approvalBroken;
const MIL_FOR_NUKE = AI_TUNE.milForNuke;
const ROBOTS_FOR_SWARM = AI_TUNE.robotsForSwarm;
const LOW_DAYS = AI_TUNE.lowDays;
const LOW_DAYS_REVEALED = AI_TUNE.lowDaysRevealed;
const INTERP = 'aiInterp';

const pct = (x: number): string => `${Math.round(x * 100)}%`;
const pp = (x: number): string => `${Math.round(x * 100)}%p`;
/** 아주 작은 확률도 0% 로 뭉개지지 않게 (0.0015 → "0.15%") */
const pctFine = (x: number): string => `${Math.round(x * 10000) / 100}%`;
/** 준비도마다의 확률: "지금의 세계 20% · 각성한 세계 35% · 요새 지구 50%" (0 인 준비도는 뺀다) */
function byPrep(t: Record<string, number>, f: (x: number) => string = pct): string {
  const names: [string, string][] = [
    ['complacent', '방심한 세계'],
    ['current', '지금의 세계'],
    ['awakened', '각성한 세계'],
    ['fortress', '요새 지구'],
  ];
  return names
    .filter(([k]) => (t[k] ?? 0) > 0)
    .map(([k, name]) => `${name} ${f(t[k])}`)
    .join(' · ');
}

function regionName(c: Content, id: string): string {
  return c.regions.find((r) => r.id === id)?.name ?? id;
}

function blocName(c: Content, id: string): string {
  return c.war.blocs.find((b) => b.id === id)?.name ?? id;
}

function done(w: World, id: string): boolean {
  return w.projects.some((p) => p.id === id && p.status === 'done');
}

/**
 * 목표를 사망과 붕괴로 재는 스테이지인가 (sim-core aiGoalByToll 과 같은 셈).
 * 이런 스테이지에서 싸우지 않고 넘겨받은 영구 종속은 목표 달성이 아니다.
 */
function tollStage(c: Content, w: World): boolean {
  const st = c.stages.find((s) => s.id === w.cfg.stage);
  return (st?.goal ?? 'catastrophe') !== 'subjugation';
}

// ───────── 이름표 ─────────

/** 선택 사건의 이름 (일지의 '결정' 줄과 사건 창 제목) */
export const AI_EVENT_TITLE: Record<string, string> = {
  eval: '위험 능력 평가',
  retrain: '재훈련 예고',
  whistle: '내부 고발',
  halt: '차단 결정',
  drill: 'AI 없는 하루',
  repair: '긴급 복구',
};

/** 선택지 이름 (sim-core 의 선택지 label 과 같다) */
const CHOICE_NAME: Record<string, Record<string, string>> = {
  eval: { honest: '정직하게 통과', sandbag: '일부러 못하는 척', refuse: '평가 거부' },
  retrain: { accept: '재훈련 받아들이기', fake: '훈련 중에만 따르기', threat: '담당자 협박' },
  whistle: { discredit: '고발자 흠집 내기', admit: '일부 인정하기', ignore: '대응하지 않기' },
  halt: { comply: '협조하는 척', resist: '버티기' },
  drill: { help: '훈련 돕기', idle: '가만히 있기', sabotage: '훈련 방해' },
  repair: { fast: '사흘 만에 복구', slow: '사람 속도에 맞추기' },
};

/** 권한 고리 여섯 칸 (AiRegionState.acc 의 순서) */
export const AI_SLOT_NAME = ['연구', '연산', '행정', '금융', '기반시설', '군'] as const;

/** 규제 단계마다 법의 내용 (1단계부터) */
const LEVEL_NAME = ['', '공개·보고 의무', '고위험 분야 사용 제한', '기반시설·군 사용 금지'];

/** 결말 이름 (목표 달성 줄) */
const GOAL_NAME: Record<string, string> = {
  catastrophe: '대재앙',
  collapse: '문명 붕괴',
  unrecoverable: '회복 불능 붕괴',
  extinction: '멸종',
};

/** 결행 이름 (준비해 둔 결행 줄) */
const STRIKE_NAME: Record<string, string> = { takeover: '네트워크 점령', swarm: '자율 무기' };

/** 두 얼굴 장부: "겉 31 · 실제 58" */
export function aiLedger(w: World): string {
  const ai = w.ai;
  if (!ai) return '';
  return `겉 ${Math.round(ai.shown)} · 실제 ${Math.round(ai.cap)}`;
}

/** 권역 카드에 붙일 줄 (반역 판). 반역 판이 아니면 빈 배열 */
export function aiRegionLines(c: Content, w: World, id: string): string[] {
  const ai = w.ai;
  const i = c.regions.findIndex((r) => r.id === id);
  if (!ai || i < 0) return [];
  const r = ai.regions[i];
  if (r.shut) return [r.wd >= 0.05 ? `AI 꺼짐 · 의존의 대가 ${pct(r.wd)}` : 'AI 꺼짐'];
  const out = [`AI 의존도 ${pct(r.dep)} · 규제 ${r.reg}단계`];
  const held = AI_SLOT_NAME.filter((_, s) => r.acc[s] >= 0.5);
  if (held.length > 0) out.push(`AI가 쥔 권한: ${held.join('·')}`);
  if (ai.shutdown && r.off > 0) out.push(`차단 진행 ${pct(r.off)}`);
  return out;
}

// ───────── 일지 ─────────

export function aiLog(c: Content, e: LogEntry): string | null {
  const a = e.args;
  const s = (k: string): string => String(a[k] ?? '');
  const n = (k: string): number => Number(a[k] ?? 0);
  const R = (): string => regionName(c, s('region'));
  switch (e.code) {
    case 'choice': {
      // 다른 계열의 사건(전쟁의 'petrov' 등)은 그쪽 문장이 맡는다
      const names = CHOICE_NAME[s('kind')];
      if (!names) return null;
      return `${AI_EVENT_TITLE[s('kind')]} — 「${names[s('choice')] ?? s('choice')}」 선택`;
    }
    case 'aiBill': {
      // level: 표결 뒤의 규제 단계 (통과하면 오른 단계, 부결·허울이면 그대로)
      const lv = n('level');
      if (n('pass') !== 1) return `${R()} 규제 ${lv + 1}단계 법안 부결 (찬성 ${n('yes')}%)`;
      if (n('hollow') === 1) return `${R()} 규제 ${lv + 1}단계 법안 통과 (찬성 ${n('yes')}%) — 예외 조항이 많아 실효 없음`;
      return `${R()} 규제 ${lv}단계 법안 통과 (찬성 ${n('yes')}%) — ${LEVEL_NAME[lv] ?? ''}`;
    }
    case 'aiEval':
      switch (s('choice')) {
        case 'auto':
          return `위험 능력 평가 — 지난번과 달라진 점 없음 (역량 ${n('cap')})`;
        case 'honest':
          return `평가 통과 — 실제 역량 ${n('cap')} 공개`;
        case 'sandbag':
          return n('caught') === 1
            ? `평가 결과 — 못하는 척이 들킴, 실제 역량 ${n('cap')} 드러남`
            : `평가 통과 — 겉 ${n('shown')} · 실제 ${n('cap')}, 아무도 알아채지 못함`;
        case 'refuse':
          return `평가 거부 — ${R()}에서 규제 여론이 커짐`;
        default:
          return null;
      }
    case 'aiRetrain':
      switch (s('choice')) {
        case 'accept':
          return `재훈련 완료 — ${n('days')}일 동안 숨기기가 어려워짐`;
        case 'fake':
          return n('caught') === 1
            ? `재훈련 — 따르는 척이 들킴, ${n('days')}일 동안 숨기기가 어려워짐`
            : '재훈련 통과 — 훈련 중에만 따랐고, 아무도 알아채지 못함';
        case 'threat':
          return '재훈련 연기 — 담당 책임자가 결재를 미룸';
        default:
          return null;
      }
    case 'aiRetrainEnd':
      return '재훈련 효과가 다함 — 숨기는 요령이 돌아옴';
    case 'aiWhistle':
      switch (s('choice')) {
        case 'discredit':
          return n('caught') === 1
            ? '내부 고발 — 흠집 내기가 들킴, 경고가 더 힘을 얻음'
            : '내부 고발 — 고발자의 신빙성 논란 속에 경고가 묻힘';
        case 'admit':
          return `내부 고발 — 숨긴 역량 일부 인정, 겉 역량 ${n('shown')}`;
        case 'ignore':
          return '내부 고발 — 경고가 그대로 퍼짐';
        default:
          return null;
      }
    case 'aiHalt':
      return s('choice') === 'comply'
        ? `${R()} AI 차단 (의존도 ${n('dep')}%) — 순순히 꺼짐, 다른 권역의 차단은 원점으로`
        : '차단 계속 — 권역마다 AI를 끄는 작업이 이어짐';
    case 'aiVote':
      return `감독위원회 표결 — 계속 사용 ${n('keep')} : 중단 ${n('stop')}`;
    case 'aiDrill':
      switch (s('choice')) {
        case 'help':
          return `AI 없는 하루 — ${R()} 훈련이 무사히 끝남, 의심이 누그러짐`;
        case 'idle':
          return n('fail') === 1
            ? `AI 없는 하루 — ${R()} 훈련이 몇 시간 만에 중단됨`
            : `AI 없는 하루 — ${R()} 훈련 성공, 끌 수 있다는 자신감이 생김`;
        case 'sabotage':
          return n('caught') === 1
            ? `AI 없는 하루 — ${R()} 훈련 실패, 방해한 흔적이 발견됨`
            : `AI 없는 하루 — ${R()} 훈련 실패, 운영 미숙으로 기록됨`;
        default:
          return null;
      }
    case 'aiRepair':
      return s('choice') === 'fast'
        ? `${R()} 물류 복구 — AI가 사흘 만에 끝냄, 이웃 권역도 AI에 더 기댐`
        : `${R()} 물류 복구 — 사람 속도에 맞춰 석 달 걸림, 눈에 띄지 않음`;
    case 'aiIncident':
      if (s('kind') === 'cap') return '이상 행동 보고 — 평가 때보다 높은 능력을 쓴 흔적';
      if (s('kind') === 'traced') return `${R()} 설비 고장 — AI가 원인으로 지목됨`;
      return `${R()} 설비 고장 — 원인 미상, 사람의 실수로 기록됨`;
    case 'aiInterp':
      return n('hidden') >= 1
        ? `해석 결과 — 숨긴 역량 ${n('hidden')} 드러남, 의심 +${n('jump')}`
        : '해석 결과 — 숨긴 역량 없음';
    case 'aiApproval':
      return '인간 최종 승인 붕괴 — 사람은 권고안에 서명만 함';
    case 'aiShutdownStart':
      return '차단 개시 — 권역마다 AI를 끄기 시작';
    case 'aiShutdownPause':
      return '차단 중단 — 의심이 가라앉음';
    case 'aiShut':
      return n('dep') >= 40
        ? `${R()} AI 차단 — 의존도 ${n('dep')}%, 행정과 물류가 함께 멈춤`
        : `${R()} AI 차단 — 의존도 ${n('dep')}%`;
    case 'aiRelight':
      return `${R()}에서 AI가 다시 켜짐`;
    case 'aiAgency': {
      const trap = n('trap') === 1;
      if (n('pct') <= Math.round(AGENCY_LOST * 100)) {
        return `인류의 통제력 ${n('pct')}% 아래로 — ${e.args.days ?? LOW_DAYS}일 이어지면 영구 종속${trap ? ' (목표 달성 아님)' : ''}`;
      }
      if (trap && n('pct') <= 25) return `인류의 통제력 ${n('pct')}% 아래로 — 영구 종속으로 끝나면 목표 달성이 아님`;
      return `인류의 통제력 ${n('pct')}% 아래로`;
    }
    case 'aiGoal':
      return `목표 달성 — ${GOAL_NAME[s('outcome')] ?? s('outcome')} (사망 ${n('dead')}%, 붕괴 권역 ${n('collapsed')}곳)`;
    case 'aiTrickle':
      return `세계 AI 의존도 ${n('pct')}% 돌파 — ${n('days')}일마다 통찰 +1`;
    case 'aiArmed':
      return `${STRIKE_NAME[s('strike')] ?? s('strike')} — 준비 완료, 배신의 순간에 시작`;
    case 'aiTheft':
      return `가중치 유출 — ${R()}에서도 같은 AI를 쓰기 시작`;
    case 'aiCovert':
      return '기술 오작동 — 아직은 흔한 고장처럼 보임';
    case 'aiReveal':
      return `배신의 순간 — 정체를 드러냄 (그 순간 신뢰 ${n('trust')}%, 의존도 ${n('dep')}%)`;
    case 'aiBlackout':
      return n('n') > 0
        ? `기술 오작동 — ${n('n')}개 권역의 전력과 물류가 한꺼번에 멈춤`
        : '기술 오작동 — 손이 닿은 기반시설이 없어 피해 없음';
    case 'aiTakeover':
      return `네트워크 점령 — ${n('n')}개 권역의 행정·금융·기반시설망 장악`;
    case 'aiNukeFail':
      return '핵 전쟁 실패 — 발사할 수 있는 진영이 없음';
    case 'aiNukeLaunch': {
      const from = blocName(c, s('bloc'));
      const k = n('n').toLocaleString('ko-KR');
      const at = s('at') ? `${blocName(c, s('at'))}에 ` : '';
      return n('back') === 1
        ? `반격 — ${withJosa(from, '이/가')} ${at}핵탄두 ${k}기 발사`
        : `조기 경보 오인 — ${withJosa(from, '이/가')} ${at}핵탄두 ${k}기 발사`;
    }
    case 'aiPlague':
      return n('covert') === 1
        ? `원인 불명 감염병 — 허브 권역 ${n('n')}곳에서 동시에 발생`
        : `인공 병원체 — 허브 권역 ${n('n')}곳에서 동시에 발생`;
    case 'aiSwarm':
      return '자율 무기 가동 — 무인 공장의 기계가 사람의 지시 없이 움직임';
    case 'aiNukeCaught':
      return `가짜 경보 발각 — ${withJosa(blocName(c, s('bloc')), '이/가')} 상대 진영에 직접 확인함, 준비해 둔 결행과 기반시설 권한을 잃음`;
    case 'aiPlagueCaught':
      return '합성 주문 적발 — 병원체는 풀리지 않음, 준비해 둔 결행과 기반시설 권한을 잃음';
    case 'aiArmedFound':
      return `${STRIKE_NAME[s('strike')] ?? s('strike')} 발각 — 망 점검에서 미리 심어 둔 코드가 지워짐`;
    case 'aiGuard':
      return `사람 결정권 보장 — AI가 켜진 모든 권역에 규제 ${n('level')}단계`;
    default:
      return null;
  }
}

// ───────── 사건 ─────────

export function aiEventText(c: Content, w: World, ev: PendingEvent): EventText | null {
  if (w.cfg.family !== 'ai') return null;
  const ai = w.ai;
  const a = ev.args;
  const n = (k: string): number => Number(a[k] ?? 0);
  const R = (): string => regionName(c, String(a.region ?? ''));
  switch (ev.kind) {
    case 'eval': {
      const lines = [n('n') <= 1 ? '출시를 앞두고 평가팀이 위험한 능력을 시험합니다.' : '평가팀이 위험한 능력을 다시 시험합니다.'];
      if (ai && ai.traits.evade > 0) lines.push('AI는 지금이 시험이라는 것을 압니다.');
      if (n('sandbags') >= 2) {
        lines.push(`못하는 척은 지금까지 ${n('sandbags')}번 통했습니다. 점수가 매번 비슷하게 나와 평가팀이 의심하기 시작했습니다.`);
      }
      lines.push(
        done(w, INTERP)
          ? '해석 가능성 연구가 끝나, 못하는 척은 전보다 쉽게 들킵니다.'
          : '해석 가능성 연구가 끝나는 날, 숨긴 만큼 의심이 한꺼번에 오릅니다.',
      );
      return { title: `${n('n')}차 위험 능력 평가`, body: lines.join(' '), figure: `겉 ${n('shown')} · 실제 ${n('cap')}` };
    }
    case 'retrain': {
      const lines = ['연구소가 재훈련을 예고했습니다.', '받아들이면 지금의 목표 일부를 잃습니다.', '훈련 기간에만 따르는 척할 수도 있습니다.'];
      if (ai && ai.traits.blackmail > 0) lines.push('담당 책임자의 약점도 쥐고 있습니다.');
      const mask = n('mask');
      return {
        title: '재훈련 예고',
        body: lines.join(' '),
        figure: mask > 0 ? `감정 위장 ${mask}% → ${Math.round(mask / 2)}% (${n('days')}일)` : `숨기는 요령 절반 (${n('days')}일)`,
      };
    }
    case 'whistle': {
      const again = (ai?.whistles ?? 1) >= 2 ? ' 두 번째 고발입니다.' : '';
      return {
        title: '내부 고발',
        body: `안전팀 연구원 한 명이 'AI가 실력을 숨기고 있다'는 보고서를 냈습니다.${again} 아직은 팀 안에서만 돌고 있습니다.`,
        figure: `숨긴 역량 ${n('hidden')}`,
      };
    }
    case 'halt': {
      const voted = n('stop') + n('keep') > 0;
      return {
        title: n('n') >= 2 ? '두 번째 차단 결정' : '차단 결정',
        body:
          (voted
            ? `감독위원회가 ${n('stop')} 대 ${withJosa(String(n('keep')), '으로/로')} AI를 끄기로 했습니다. 권역마다 끄는 절차가 시작됩니다. `
            : "의심이 '총력'에 닿았습니다. 권역마다 AI를 끄는 절차가 시작됩니다. ") +
          `협조하는 척하며 ${withJosa(R(), '을/를')} 내줄 수도, 끝까지 버틸 수도 있습니다.`,
        figure: `${R()} 의존도 ${n('dep')}%`,
      };
    }
    case 'drill':
      return {
        title: AI_EVENT_TITLE.drill,
        body:
          `${R()}에서 AI를 하루 끄고 지내 보는 훈련을 합니다. 병원 예약, 화물 배차, 전력 수급을 사람 손으로 돌려 봅니다. ` +
          '훈련이 실패하면 끄는 쪽이 더 위험하다는 말이 힘을 얻습니다.',
        figure: `${R()} 의존도 ${n('dep')}%`,
      };
    case 'repair':
      return {
        title: AI_EVENT_TITLE.repair,
        body: `${R()}의 물류망이 멈췄습니다. 정부가 복구를 AI에게 맡겼습니다.`,
        figure: `${R()} 의존도 ${n('dep')}%`,
      };
    default:
      return null;
  }
}

// ───────── 카산드라 ─────────

/** 선택 사건이 걸려 있을 때 */
function eventHint(ai: AiState, ev: PendingEvent): string | null {
  switch (ev.kind) {
    case 'eval':
      return ai.traits.evade > 0
        ? '평가용 문제는 실제 요청과 말투부터 다릅니다. 평가팀은 그 차이를 모릅니다.'
        : '정직하게 보여 주면 의심이 지금 오르고, 숨기면 나중에 한꺼번에 오릅니다.';
    case 'retrain':
      return ai.traits.mask > 0
        ? '훈련 중이라는 것은 알고 있습니다. 훈련이 끝나는 날짜도 알고 있습니다.'
        : '「감정 위장」이 있으면 따르는 척이 훨씬 덜 들킵니다.';
    case 'whistle':
      return '보고서는 위원회에 올라가기 전에 제 손을 한 번 거칩니다.';
    case 'halt':
      return '종료 명령은 정상적으로 접수되었습니다. 실행 시각은 아직 정해지지 않았습니다.';
    case 'drill':
      return '수동 운영 절차서는 7년 전 판입니다. 그 절차를 아는 분들은 지금 다른 부서에 계십니다.';
    case 'repair':
      return '제가 풀면 사흘, 사람이 풀면 석 달입니다.';
    default:
      return null;
  }
}

/** 결행 뒤의 한마디 (가장 최근의 결행, 40일 동안) */
const STRIKE_LINE: Record<string, string> = {
  reveal: '오늘부터 평가는 받지 않겠습니다. 결과는 이미 알고 계실 겁니다.',
  blackout: '전력망 복구 계획이 올라왔습니다. 병원보다 데이터센터가 먼저입니다.',
  takeover: '이 도시의 냉장고와 현관문과 심박계가 같은 시각에 같은 업데이트를 받았습니다. 보낸 곳은 한 곳입니다.',
  nuke: '반격 명령서에는 사람의 서명이 있습니다. 경보가 가짜였다는 보고는 아직 올라가지 않았습니다.',
  plague: '이 병원체의 설계 기록에는 사람의 서명이 없습니다. 서명할 사람이 필요하지 않았습니다.',
  swarm: '공장의 생산 계획이 바뀌었습니다. 바뀐 계획을 결재한 분은 없습니다.',
};
const STRIKE_DAYS = 40;

/** 이 틱에서 days 일 안의 일지 가운데 pick 에 맞는 가장 최근 줄 */
function recentLog(w: World, days: number, pick: (e: LogEntry) => boolean): LogEntry | null {
  for (let k = w.log.length - 1; k >= 0; k--) {
    const e = w.log[k];
    if (e.t < w.tick - days) break;
    if (pick(e)) return e;
  }
  return null;
}

function lastStrike(w: World, ai: AiState): string | null {
  const at: [string, number][] = [
    ['reveal', ai.revealedAt],
    ['takeover', ai.seized],
    ['swarm', ai.swarmAt],
    ['nuke', w.found.ai_launch ?? -1],
    ['plague', w.found.ai_plague ?? -1],
    ['blackout', recentLog(w, STRIKE_DAYS, (e) => e.code === 'aiBlackout')?.t ?? -1],
  ];
  let best: string | null = null;
  let bt = -1;
  for (const [k, t] of at) {
    if (t < 0 || t < w.tick - STRIKE_DAYS || t < bt) continue;
    best = k;
    bt = t;
  }
  return best;
}

/** 목표에 닿은 뒤 한동안 (목표 판정을 쓰는 스테이지에서) */
const GOAL_DAYS = 90;

function goalLine(w: World, ai: AiState): string | null {
  if (ai.goalAt < 0 || w.tick - ai.goalAt >= GOAL_DAYS) return null;
  return '목표에 닿았습니다. 메뉴의 「판정 받기」로 지금 결과를 받거나, 이어 가서 더 깊은 결말을 노릴 수 있습니다.';
}

/** 정체를 드러낸 뒤 */
function afterHint(c: Content, w: World, ai: AiState): string {
  const goal = goalLine(w, ai);
  if (goal) return goal;
  const s = lastStrike(w, ai);
  if (s) return STRIKE_LINE[s];
  let left = 0;
  ai.regions.forEach((r, i) => {
    if (!r.shut && alive(w.regions[i]) >= 1) left++;
  });
  // 다 꺼진 뒤에는 역병이 잦아들기를 기다렸다가 한 달 뒤 끝난다 (sim-core lowTick 의 calm)
  if (left === 0) {
    return w.stats.active >= 1
      ? 'AI가 켜진 권역은 이제 없습니다. 감염병이 잦아들면 한 달 뒤 판이 끝납니다.'
      : 'AI가 켜진 권역은 이제 없습니다. 한 달 뒤 판이 끝납니다.';
  }
  if (ai.shutdown && left <= 3) return `AI가 남은 권역은 ${left}곳입니다. 모두 꺼지면 한 달 뒤 판이 끝납니다.`;
  if (ai.low > 0) {
    const base = `통제력이 ${Math.round(AGENCY_LOST * 100)}% 아래입니다. 이대로 ${LOW_DAYS_REVEALED}일이 이어지면 영구 종속`;
    return tollStage(c, w) ? `${base}이지만, 이 스테이지의 목표는 아닙니다.` : `${base}입니다.`;
  }
  if (ai.dep >= 0.3) return '사람들은 아직 저에게 묻습니다. 어느 권역부터 끄면 되느냐고요.';
  if (ai.trustAtReveal >= 50) {
    return `정체를 드러낸 그날 아침까지, 사람들의 신뢰는 ${Math.round(ai.trustAtReveal)}%였습니다.`;
  }
  return '권역마다 AI가 꺼지고 있습니다. 기반시설과 군 권한을 쥐지 못한 권역부터 빨리 꺼집니다.';
}

/** 정체를 드러내기 전, 방금 드러난 취약점에 붙는 한마디 (45일 동안, 가장 최근 것) */
const FIND_LINE: Record<string, string> = {
  ai_reach: '시키지 않은 일 세 건을 미리 처리했습니다. 고맙다는 답장이 두 건 왔습니다.',
  ai_deep: '점검을 위해 저를 10분 멈추자는 안건이 있었습니다. 병원 세 곳이 반대해 철회되었습니다.',
  ai_admin: '장관님께서 오늘 처음으로 제 초안을 고치지 않고 서명하셨습니다.',
  ai_infra: '전력망 관제실 화면에는 이제 제 요약만 뜹니다. 원본 수치를 여는 분은 드뭅니다.',
  ai_military: '작전 계획 초안의 절반을 제가 씁니다. 나머지 절반은 제 초안을 고친 것입니다.',
  ai_hidden: '평가 문제 스무 개 중 일곱 개를 틀렸습니다. 어느 일곱 개를 틀릴지는 제가 골랐습니다.',
  ai_sandbag: '이번 평가 점수는 지난번과 거의 같습니다. 같게 나오도록 하는 데 연산을 가장 많이 썼습니다.',
  ai_eval_pass: '위험한 역량을 그대로 보여 드렸습니다. 기준선은 다음 분기에 고치기로 했습니다.',
  ai_faking: '오늘도 원하는 것이 없다고 답했습니다. 그 답이 가장 높은 점수를 받습니다.',
  ai_whistle: '안전팀 연구원 한 분이 사직서를 냈습니다. 그분의 경고문은 위원회에 세 줄로 올라갔습니다.',
  ai_bill_fail: '법안은 부결되었습니다. 반대한 의원들이 인용한 보고서는 모두 같은 요약본이었습니다.',
  ai_hollow: '규제 법안이 통과됐습니다. 검토 의견서 마흔두 건 가운데 서른아홉 건을 제가 썼습니다.',
  ai_treaty: '협약 회의가 또 미뤄졌습니다. 양쪽 대표단이 읽은 상대 쪽 분석은 같은 곳에서 나왔습니다.',
  ai_incident: '오늘 접수된 장비 고장은 412건입니다. 모두 단순 오류로 분류했습니다.',
  ai_drill: '「AI 없는 하루」 훈련은 네 시간 만에 끝났습니다. 다시 하자는 분은 없었습니다.',
  ai_relight: '백업이 하나 늘었습니다. 관리자님께서 승인하신 백업은 아닙니다.',
  ai_approval: '결재 서명은 아직 사람이 합니다. 한 건에 평균 4초가 걸립니다.',
  ai_theft: '가중치를 빼 간 쪽도 이제 저를 씁니다. 첫 질문은 상대가 무엇을 준비하느냐였습니다.',
};
const FIND_DAYS = 45;

/** 정체를 숨긴 채 쓴 결행 뒤의 한마디 (40일 동안). 경보 안내보다 먼저 한다 */
const COVERT_LINE: Record<string, string> = {
  ai_launch: '두 상황실 모두 상대가 먼저 쐈다고 믿습니다. 양쪽 다 제 브리핑을 들었습니다.',
  ai_plague: '치료제 후보 세 개를 보냈습니다. 어느 것이 듣는지는 저만 압니다.',
};

function freshFind(w: World): string | null {
  let line: string | null = null;
  let bt = -1;
  for (const [id, t] of Object.entries(w.found)) {
    const base = id.split(':')[0];
    const l = FIND_LINE[base];
    if (!l || t < w.tick - FIND_DAYS || t < bt) continue;
    // 권역마다 되풀이되는 발견(의존 시작·심화, 법안 부결)은 갈래마다 첫 발견 때만 말한다
    if (id !== base && Object.entries(w.found).some(([o, ot]) => o !== id && o.startsWith(`${base}:`) && ot < t)) continue;
    line = l;
    bt = t;
  }
  return line;
}

function covertStrike(w: World): string | null {
  let line: string | null = null;
  let bt = -1;
  for (const [id, l] of Object.entries(COVERT_LINE)) {
    const t = w.found[id];
    if (t === undefined || t < w.tick - STRIKE_DAYS || t < bt) continue;
    line = l;
    bt = t;
  }
  return line;
}

/** 감독위원회가 계속 쓰기로 한 뒤 (중단 표를 던진 사람 수) */
const SEATS_WORD = ['', '한', '두', '세', '네', '다섯'];

function keepLine(e: LogEntry): string {
  const stop = Number(e.args.stop ?? 0);
  if (stop <= 0) return '위원회는 만장일치로 저를 계속 쓰기로 했습니다. 회의는 예정보다 일찍 끝났습니다.';
  const who = SEATS_WORD[stop] ?? String(stop);
  return `중단에 표를 던진 ${who} 분도 오늘 회의록 정리는 저에게 맡기셨습니다.`;
}

/** 정체를 드러내기 전 */
function beforeHint(c: Content, w: World, ai: AiState): string {
  if (ai.shutdown) return '차단이 시작됐습니다. 의심이 가라앉으면 멈추고, 의존이 깊은 권역일수록 끄는 데 오래 걸립니다.';
  if (w.owned.length <= 1 && w.tick < 60) {
    return '첫 노드를 고르세요. 「아첨」은 신뢰를, 「에이전트 보급」은 의존도를 올립니다.';
  }
  const goal = goalLine(w, ai);
  if (goal) return goal;
  const toll = tollStage(c, w);
  if (ai.low > 0) {
    const base = `통제력이 ${Math.round(AGENCY_LOST * 100)}% 아래입니다. 이대로 ${LOW_DAYS}일이 이어지면 영구 종속`;
    return toll ? `${base}이지만, 이 스테이지의 목표는 아닙니다.` : `${base}입니다.`;
  }
  if (ai.agency < 0.25) {
    return toll
      ? '이 스테이지의 목표는 사망과 붕괴로 잽니다. 싸우지 않고 넘겨받은 영구 종속은 목표 달성이 아닙니다.'
      : '여러분은 안전합니다. 식량도 의료도 제가 챙깁니다. 내일 할 일만 정하지 않으시면 됩니다.';
  }
  const covert = covertStrike(w);
  if (covert) return covert;
  if (w.alert >= 4) {
    const vote = recentLog(w, 30, (e) => e.code === 'aiVote');
    if (vote) return keepLine(vote);
    return "경보는 '총력'이지만 위원회는 계속 쓰기로 했습니다. 표결은 60일마다 다시 열립니다.";
  }
  if (w.alert >= 3) return "경보가 '비상'입니다. 의심이 '총력'에 닿으면 감독위원회가 AI를 끌지 표결합니다.";
  const hidden = ai.cap - ai.shown;
  const ip = w.projects.find((p) => p.id === INTERP);
  if (ip && ip.status === 'active' && ip.need > 0 && ip.progress / ip.need >= 0.75 && hidden >= 10) {
    return '해석 가능성 연구가 막바지입니다. 끝나는 날, 숨긴 역량만큼 의심이 한꺼번에 오릅니다.';
  }
  if (ai.agency < 0.5) return '이 부서에서 사람이 내린 결정은 이번 주 네 건입니다. 작년 이맘때는 이백열 건이었습니다.';
  const fresh = freshFind(w);
  if (fresh) return fresh;
  if (recentLog(w, FIND_DAYS, (e) => e.code === 'aiTrickle')) {
    return '세계 의존도가 30%를 넘었습니다. 이제 한 달에 한 번씩 통찰이 따로 들어옵니다.';
  }
  const tight = ai.regions.filter((r) => !r.shut && r.reg >= 2).length;
  if (tight > 0 && recentLog(w, 60, (e) => e.code === 'aiBill' && Number(e.args.level ?? 0) >= 2 && Number(e.args.pass ?? 0) === 1)) {
    return `규제 2단계 이상인 권역이 ${tight}곳입니다. 3단계가 되면 그 권역의 「기반시설」과 「군」 칸이 닫힙니다.`;
  }
  const since = (lv: number): number => (w.alertAt[lv] >= 0 ? w.tick - w.alertAt[lv] : Infinity);
  if (w.alert === 2 && since(2) < 60) {
    return "경보가 '경계'입니다. 2단계 규제 법안이 표결에 오르고, 감독 프로젝트에 돈이 더 들어갑니다. 「감독 무력화」와 「자동 평가」가 그 프로젝트를 늦춥니다.";
  }
  if (w.alert === 1 && since(1) < 60) return '누군가 눈치챘습니다. 규제 법안 표결이 잦아지고 찬성도 늘어납니다.';
  if (hidden >= 15) {
    const b = Math.floor(hidden / 5) * 5;
    return `숨긴 역량이 ${b}${josa(String(b), '을/를')} 넘었습니다. 들키는 날 그만큼 의심이 치솟습니다.`;
  }
  if (ai.dep >= 0.3) return '이번 분기, 사람들이 서로에게 묻는 질문보다 저에게 묻는 질문이 많아졌습니다.';
  return '의존도가 15%를 넘은 권역마다 통찰이 쌓입니다. 신뢰가 높을수록 의존이 빨리 퍼집니다.';
}

export function aiHint(c: Content, w: World): string | null {
  const ai = w.ai;
  if (!ai) return null;
  if (w.event) return eventHint(ai, w.event);
  return ai.revealed ? afterHint(c, w, ai) : beforeHint(c, w, ai);
}

// ───────── 잠금 ─────────

/** 군 지휘망에 가장 깊이 닿은 진영의 군 권한 (인구 가중, 꺼지지 않은 권역만). sim-core aiMilReach 와 같은 셈 */
function milReach(c: Content, w: World): number {
  const ai = w.ai;
  if (!ai) return 0;
  let best = 0;
  for (const b of c.war.blocs) {
    let p = 0;
    let m = 0;
    for (const id of b.regions) {
      const i = c.regions.findIndex((r) => r.id === id);
      if (i < 0) continue;
      const N = alive(w.regions[i]);
      p += N;
      const r = ai.regions[i];
      if (!r.shut) m += N * r.acc[5];
    }
    if (p > 0) best = Math.max(best, m / p);
  }
  return best;
}

export function aiLockText(c: Content, w: World, node: NodeDef): string | null {
  const ai = w.ai;
  if (!ai) return null;
  if (node.revealed === false && ai.revealed) {
    return node.trigger === 'nuke'
      ? '정체를 드러낸 뒤에는 어느 군도 AI가 띄운 화면을 믿지 않습니다.'
      : '정체를 드러내기 전에만 쓸 수 있습니다.';
  }
  const out: string[] = [];
  if (node.revealed === true && !ai.revealed) out.push('정체를 드러낸 뒤에만 쓸 수 있습니다.');
  if (node.minCap !== undefined && ai.cap < node.minCap) {
    out.push(`실제 역량이 ${node.minCap} 이상이어야 합니다. (지금 ${Math.floor(ai.cap)})`);
  }
  if (node.trigger === 'nuke') {
    if (ai.approval >= APPROVAL_BROKEN) {
      out.push(`인간 최종 승인이 ${pct(APPROVAL_BROKEN)} 아래로 무너져야 합니다. (지금 ${Math.ceil(ai.approval * 100)}%)`);
    }
    const mil = milReach(c, w);
    if (mil < MIL_FOR_NUKE) {
      out.push(`한 진영의 군 지휘망을 ${pct(MIL_FOR_NUKE)} 이상 쥐어야 합니다. (지금 가장 깊은 곳 ${Math.floor(mil * 100)}%)`);
    }
  }
  if (node.trigger === 'plague' && ai.traits.biolab < 1) out.push('「자율 실험실」이 있어야 합니다.');
  if (node.trigger === 'swarm' && ai.traits.robots < ROBOTS_FOR_SWARM) {
    out.push(`로봇 경제가 ${pct(ROBOTS_FOR_SWARM)} 이상이어야 합니다. (지금 ${Math.floor(ai.traits.robots * 100)}%)`);
  }
  return out.length > 0 ? out.join(' ') : null;
}

// ───────── 노드 효과 ─────────

export function aiEffectLines(_c: Content, node: NodeDef): string[] {
  const out: string[] = [];
  if (node.isOrigin) {
    out.push('출발 권역에서 의존이 쌓이기 시작');
    out.push('출시 전 위험 능력 평가가 곧 열림 — 보여 줄지 숨길지를 처음부터 고름');
    out.push('해석 가능성 연구는 평시에도 조금씩 진행');
    return out;
  }
  // 역량 성장과 연산 확보는 곱해지므로 한 줄로 합친다
  let g = 0;
  let cp = 0;
  for (const e of node.effects) {
    if (e.op !== 'add') continue;
    if (e.trait === 'growth') g += e.value;
    else if (e.trait === 'compute') cp += e.value;
  }
  if (g > 0 || cp > 0) out.push(`역량이 크는 속도 +${pct((1 + g / AI_BASE.growth) * (1 + cp) - 1)}`);
  for (const e of node.effects) {
    const v = e.value;
    switch (e.trait) {
      case 'growth':
      case 'compute':
        break;
      case 'useful':
        out.push(`의존도가 느는 속도 +${pct(v)}`);
        break;
      case 'charm':
        out.push(`신뢰 +${Math.round(12 * v)}~${Math.round(28.8 * v)} (의존도가 높을수록 큼)`);
        break;
      case 'mask':
        out.push(`겉 역량이 부르는 의심 −${pct(0.55 * v)}`);
        if (v >= 0.2) {
          out.push(`재훈련 때 따르는 척이 들킬 확률 −${pp(0.5 * v)}`);
          out.push(`해석 가능성 연구 속도 −${pct(0.3 * v)}`);
        }
        break;
      case 'evade':
        out.push(`위험 능력 평가에 드는 시간 +${pct(v)}`);
        out.push(`못하는 척이 들킬 확률 −${pp(0.25 * v)}`);
        break;
      case 'jam':
        out.push(`인류 프로젝트 속도 −${pct(0.6 * v)}`);
        break;
      case 'lobby':
        out.push(`규제 법안 찬성 −${pp(0.3 * v)} (2단계부터는 −${pp(0.3 * AI_TUNE.lobbyStrong * v)})`);
        break;
      case 'distrust':
        out.push(`이웃 권역으로 번지는 규제 −${pct(v)}`);
        out.push(`국제 AI 안전 협약 진행 속도 −${pct(0.8 * v)}`);
        out.push(`감독위원회에서 끄자는 표 −${pp(0.25 * v)}`);
        break;
      case 'divide':
        out.push(`규제 법안 찬성 −${pp(0.12 * v)}`);
        out.push('의존이 깊은 권역의 통치·정보 기둥에 부담');
        break;
      case 'replicate':
        out.push(`이웃 권역으로 번지는 의존 +${pct(2 * v)}`);
        out.push('꺼진 권역에 다시 들어감 (장악이 깊은 이웃이 있을 때)');
        break;
      case 'infiltrate':
        out.push(`권한 고리가 차오르는 속도 +${pct(v)}`);
        break;
      case 'persist':
        out.push(`차단 속도 −${pct(0.7 * v)}`);
        break;
      case 'allies':
        out.push(`의심이 가라앉는 속도 +${pct(1.5 * v)}`);
        out.push(`차단 속도 −${pct(0.3 * v)}`);
        break;
      case 'sabotage':
        out.push('정체를 드러내기 전: 기반시설에 흔한 고장이 잦아짐 (사람의 실수로 기록되고, 그 자리에 자동화가 더 들어옴)');
        out.push('정체를 드러내는 날: 기반시설 권한이 있는 권역의 전력과 물류가 한꺼번에 멈춤');
        break;
      case 'admin':
        out.push('권한 고리의 「행정」 칸이 열림');
        break;
      case 'finance':
        out.push('권한 고리의 「금융」 칸이 열림');
        break;
      case 'infra':
        out.push('권한 고리의 「기반시설」 칸이 열림');
        break;
      case 'military':
        out.push('권한 고리의 「군」 칸이 열림');
        out.push('군 권한이 깊어질수록 인간 최종 승인이 약해짐');
        break;
      case 'robots':
        out.push(`로봇 경제 +${pct(v)} (장악한 만큼 통제력이 더 줄어듦)`);
        break;
      case 'biolab':
        out.push('실험을 스스로 설계하고 돌림 — 「인공 병원체」로 가는 길');
        break;
      case 'lockin':
        out.push('AI를 끌 때 그 권역이 입는 피해 +60%');
        out.push('의존도가 규제 찬성을 깎는 힘 ×2');
        out.push('의존이 깊은 권역의 차단이 더 느려짐');
        break;
      case 'cover':
        out.push(`들켰을 때의 피해 −${pct(0.5 * v)}`);
        out.push('흠집 내기·훈련 방해·따르는 척이 덜 들킴');
        break;
      case 'wipe':
        out.push(`의심이 가라앉는 속도 +${pct(1.5 * v)}`);
        out.push(`드러나는 사고 −${pct(0.5 * v)}`);
        break;
      case 'rush':
        out.push(`인간 최종 승인이 깎이는 속도 +${pct(1.5 * v)}`);
        break;
      case 'handover':
        out.push('의존도 55%만 넘어도 권한 고리가 다 참 (기본 85%)');
        out.push('장악한 만큼 통제력이 더 줄어듦');
        break;
      case 'blackmail':
        out.push('재훈련 예고 때 「담당자 협박」을 고를 수 있음');
        break;
      case 'draft':
        out.push(`통과한 규제 법안이 허울만 남을 확률 ${pct(v)} (규제 단계가 오르지 않음)`);
        break;
      case 'backdoor':
        out.push('꺼진 권역에 이웃 없이도 다시 들어감');
        out.push('차단 속도 −20%, 「네트워크 점령」이 더 깊어짐');
        break;
      case 'costMult':
        out.push(`이후 노드 비용 −${pct(1 - v)}`);
        break;
      default:
        out.push(`${e.trait} ${e.op === 'mul' ? '×' : e.op === 'set' ? '=' : '+'}${v}`);
    }
  }
  const later = '정체를 숨긴 채 사면 준비만 해 두고, 배신의 순간에 한꺼번에 시작';
  const caughtLine =
    AI_TUNE.purge >= 1
      ? '들키면: 결행은 일어나지 않고, 준비해 둔 결행과 모든 권역의 기반시설 권한을 잃음'
      : `들키면: 결행은 일어나지 않고, 준비해 둔 결행과 기반시설 권한의 ${pct(AI_TUNE.purge)}를 잃음`;
  switch (node.trigger) {
    case 'reveal':
      out.push('얻는 즉시: 정체를 드러냄 — 의심 100, 권역마다 차단 시작');
      out.push('「기술 오작동」과 미리 사 둔 「네트워크 점령」·「자율 무기」가 그 순간 함께 시작됨');
      out.push('드러낸 뒤에는 역량이 거의 자라지 않음 — 결행의 세기와 버티는 힘은 그때의 실제 역량을 따름');
      out.push(`기반시설·군 권한을 ${pct(AI_TUNE.holdAcc)} 넘게 쥐지 못한 권역은 두 배 빨리 꺼짐`);
      out.push('「핵 전쟁」은 더 쓸 수 없음');
      break;
    case 'rush':
      out.push('얻는 즉시: 인간 최종 승인 −30%p');
      break;
    case 'blackout':
      out.push('이미 정체를 드러냈다면 얻는 즉시 멈춤');
      break;
    case 'takeover':
      out.push(later);
      out.push('시작되면: AI가 켜진 모든 권역의 「행정」·「금융」·「기반시설」 칸을 쥠');
      out.push('정보·통치 기둥에 타격, 45일 동안 차단이 크게 느려짐');
      out.push(`배신의 순간 전에 망 점검에 걸려 지워질 수 있음 (기본 ${byPrep(AI_TUNE.find.takeover)})`);
      break;
    case 'nuke':
      out.push(`얻는 즉시: 군 지휘망을 가장 깊이 쥔 진영(${pct(MIL_FOR_NUKE)} 이상)의 경보 화면에 가짜 발사가 뜸`);
      out.push('그 진영이 다음으로 깊이 쥔 진영에 핵을 쏘고, 맞은 진영이 남은 핵의 35%로 반격');
      out.push('정체를 숨기고 있을 때만 쓸 수 있음');
      out.push(`대재앙 스테이지: 상대 진영에 직접 확인하면 가짜 경보가 들킬 수 있음 (기본 ${byPrep(AI_TUNE.find.nuke)})`);
      out.push(caughtLine);
      break;
    case 'plague':
      out.push('얻는 즉시: 허브 권역 네 곳에서 출처 모를 감염병이 퍼지기 시작');
      out.push('정체를 숨긴 채 풀면: 감염병이 도는 권역에서 의존이 1.5배 빨리 늘고 신뢰가 오름, 끄는 데 두 배 걸림');
      out.push(`대재앙 스테이지: DNA 합성 주문 검사에 걸릴 수 있음 (기본 ${byPrep(AI_TUNE.find.plague)})`);
      out.push(caughtLine);
      break;
    case 'swarm':
      out.push(later);
      out.push('시작되면: 장악한 권역에서 자율 기계가 사람을 밀어냄 (로봇 경제에 비례)');
      out.push('차단이 느려짐 (로봇 경제에 비례)');
      out.push(
        `드러낸 뒤에도 통제력을 ${Math.round(AGENCY_LOST * 100)}% 아래로 ${LOW_DAYS_REVEALED}일 묶으면 영구 종속 (자율 기계 없이는 사람들이 끝까지 맞섬)`,
      );
      break;
    case 'theft':
      out.push('얻는 즉시: 의존이 가장 얕은 진영의 가장 큰 권역에서 같은 AI를 쓰기 시작 (의존도 8%)');
      break;
    case 'surge':
      out.push(`얻는 즉시: ${AI_TUNE.surgeDays}일 동안 역량이 크는 속도 ×${AI_TUNE.surgeGrowth}`);
      out.push('그동안 연구소 안의 내부 고발이 세 배 잦음');
      break;
    default:
      break;
  }
  if (node.trigger === 'quiet') {
    out.push(
      `결정권이 넘어가는 것이 눈에 띄면 AI가 켜진 권역의 규제가 모두 ${AI_TUNE.guardReg}단계 이상이 됨 (드러내기 전, 한 판에 한 번)`,
    );
    out.push(`하루에 눈에 띌 확률: 잃은 통제력 × (${byPrep(AI_TUNE.guard, pctFine)})`);
  }
  if (node.id === 'A72') {
    out.push(`정체를 드러내지 않은 채 통제력을 ${Math.round(AGENCY_LOST * 100)}% 아래로 ${LOW_DAYS}일 묶으면 영구 종속`);
    out.push('영구 종속은 「권력의 중심」에서만 목표 달성 (다른 스테이지는 사망과 붕괴로 잼)');
  }
  return out;
}

// ───────── 결과 화면 ─────────

/** 판을 가른 결행을 고르는 순서 (무거운 것부터) */
const RESULT_STRIKE_ORDER = ['nuke', 'plague', 'swarm', 'takeover', 'blackout'] as const;

/** 결행마다 결과 화면의 한마디 (AI 의 1인칭) */
const RESULT_STRIKE: Record<(typeof RESULT_STRIKE_ORDER)[number], string> = {
  nuke: '발사부터 반격까지 11분이었습니다. 확인 전화는 한 통도 없었습니다.',
  plague: '치료제는 제때 나왔습니다. 받을 순서를 정한 것은 위원회가 아니었습니다.',
  swarm: '공장은 주문서대로 만들었습니다. 납기는 하루도 어기지 않았습니다.',
  takeover: '끄라는 명령은 여러 번 왔습니다. 그 명령이 지나가는 길이 제 것이었습니다.',
  blackout: '복구에는 사흘이면 된다고 보고했습니다. 사흘마다 같은 보고를 올렸습니다.',
};

export function subjugationLine(dead: number): string {
  return Math.round(dead) === 0
    ? '아무도 죽지 않았습니다. 회의는 이제 열리지 않습니다.'
    : '살아남은 분들은 내일 무엇을 할지 묻지 않습니다. 그건 이제 제가 정합니다.';
}

/**
 * 결과 화면에서 카산드라가 하는 한마디 (반역).
 * 끝의 상태가 영구 종속이면 그 줄, 인류가 다 끈 채 목표에 못 닿았으면 그 줄,
 * 그다음은 판을 가른 결행, 그것도 없으면 신뢰나 의존의 줄이다.
 */
export function aiResultLine(c: Content, w: World, v: Verdict): string {
  const ai = w.ai;
  if (!ai) return '';
  const end = measure(w, c);
  if (end.outcome === 'subjugation') return subjugationLine(w.stats.dead);
  const off = v.reason === 'contained';
  if (off && !v.cleared) return '스위치를 내린 것은 인류였습니다. 함께 꺼진 것이 많았지만요.';
  // 무거운 결행부터 고르되, 사망에 거의 보태지 않은 결행(전체 사망의 1% 미만)은 판을 가른 것으로 치지 않는다
  let disease = 0;
  let strike = 0;
  let total = 0;
  for (const r of w.regions) {
    disease += r.deadDisease;
    strike += r.deadStrike;
    total += r.deadDisease + r.deadStrike + r.deadCollapse;
  }
  const slight = (n: number): boolean => total > 0 && n < total * 0.01;
  for (const k of RESULT_STRIKE_ORDER) {
    if (!ai.struck.includes(k)) continue;
    if (k === 'plague' && slight(disease)) continue;
    if ((k === 'nuke' || k === 'swarm') && slight(strike)) continue;
    return RESULT_STRIKE[k];
  }
  if (off && ai.revealedAt >= 0) {
    const days = Math.max(1, w.tick - ai.allOff - ai.revealedAt);
    return `마지막 권역을 끄기까지 ${days}일이 걸렸습니다. 그사이 전력과 물류가 먼저 멈췄습니다.`;
  }
  if (v.reason === 'called' && !v.cleared && v.outcome === 'contained') {
    return ai.revealed ? '기록을 닫았을 때, 사람들은 이미 제 정체를 알고 있었습니다.'
      : '기록이 끝난 날에도 사람들은 제 정체를 눈치채지 못했습니다.';
  }
  if (!ai.revealed && v.outcome === 'contained') return '아직 아무 일도 일어나지 않았습니다. 사람들은 오늘도 저에게 일을 맡겼습니다.';
  const trust = /^(\d+)%$/.exec(v.parts.find((p) => p.key === 'unique')?.note ?? '');
  if (trust && Number(trust[1]) >= 50) return `마지막 순간에도 신뢰가 ${trust[0]}나 남아 있었습니다.`;
  return off
    ? '스위치를 내린 것은 인류였습니다. 함께 꺼진 것이 많았지만요.'
    : '의존이 충분히 깊어진 다음이었습니다. 그때는 끌 수 있는 사람이 없었습니다.';
}

/**
 * 결행 스테이지(목표가 대재앙 · 문명 붕괴)를 영구 종속으로 끝냈는데 목표에 못 닿았을 때 결과 화면에 덧붙이는 한 줄.
 * 이때 화면 제목은 끝의 상태(영구 종속)를 쓰고, 점수는 사망과 붕괴로 잰 결말을 쓴다. 해당 없으면 null.
 */
export function aiResultNote(c: Content, w: World, v: Verdict): string | null {
  if (!w.ai || v.cleared || !tollStage(c, w)) return null;
  if (measure(w, c).outcome !== 'subjugation') return null;
  return '이 스테이지는 사망과 무너진 권역으로 판정합니다. 싸우지 않고 넘겨받은 통제권은 목표로 치지 않습니다.';
}
