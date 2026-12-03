import type { RunConfig } from '@lr/sim-core';
import { frontierStage } from './codex';
import { S, selectStage, setConfig, startRun, touch, watch } from './session';
import type { Session } from './session';

/**
 * 첫 판 튜토리얼.
 * 실제 한 판 위에서 화면 요소를 하나씩 짚어 준다. 설명 단계에서는 시간을 멈추고,
 * 행동 단계에서는 플레이어가 직접 누를 때까지 기다린다.
 */
const KEY = 'ls2.tutorial';
/** 튜토리얼에서 처음 사게 하는 특성 */
const FIRST = 'S1';

export interface TutStep {
  id: string;
  screen: 'play' | 'result';
  /** 가리킬 화면 요소 (CSS 선택자). 없으면 화면 가운데에 띄운다. */
  target?: string;
  /** 가리킬 요소가 스크롤 영역 안에 있으면 보이는 곳으로 끌어온다 */
  scroll?: boolean;
  /** 말풍선이 덮지 말아야 할 자리 (CSS 선택자). 말풍선을 그 밖 — 아래 판이면 위, 오른쪽 기둥이면 왼쪽 — 에 둔다 */
  clear?: string;
  title: string;
  body: string;
  /** 있으면 '행동 단계': 이 조건이 참이 될 때까지 플레이어의 조작을 기다린다. 없으면 '다음' 버튼으로 넘긴다. */
  done?: (s: Session) => boolean;
  /** 이 조건이 될 때까지는 띄우지 않는다 (그동안 게임은 평소대로 흐른다) */
  ready?: (s: Session) => boolean;
  /** 조건이 깨지면 한 단계 뒤로 간다 (예: 설계 화면을 닫아 버렸을 때) */
  back?: (s: Session) => boolean;
  /** '다음' 대신 쓸 버튼 글자 */
  button?: string;
}

const owns = (s: Session): boolean => !!s.world && s.world.owned.includes(FIRST);
const tick = (s: Session): number => (s.world ? s.world.tick : 0);

export const STEPS: TutStep[] = [
  {
    id: 'intro',
    screen: 'play',
    title: '여기서 시작합니다',
    body: '지구 위의 주황 점이 병원체가 처음 나타난 곳입니다. 병원체 편에 서서 인류의 방어가 어디서 뚫리는지 찾아보세요.',
  },
  {
    id: 'open',
    screen: 'play',
    target: '.hud-main.design',
    title: '설계 열기',
    body: '여기서 모아 둔 통찰(◆)로 병원체에 특성을 붙입니다.',
    done: (s) => s.graphOpen || owns(s),
  },
  {
    id: 'pick',
    screen: 'play',
    target: `[data-node="${FIRST}"]`,
    scroll: true,
    title: '특성 고르기',
    body: '테두리가 금색이면 지금 얻을 수 있습니다. 「호흡기 전파」부터 고르세요.',
    done: (s) => (s.graphOpen && s.focusNode === FIRST) || owns(s),
    back: (s) => !s.graphOpen && !owns(s),
  },
  {
    id: 'buy',
    screen: 'play',
    target: '.detail-buy .btn',
    // 방금 고른 특성의 이름 · 효과를 읽으며 누르게, 말풍선은 설명 창 밖에 둔다
    clear: '.graph-detail',
    title: '획득',
    body: '획득을 누르면 특성이 붙습니다. 통찰 3이 듭니다.',
    done: owns,
    back: (s) => !owns(s) && (!s.graphOpen || s.focusNode !== FIRST),
  },
  {
    id: 'close',
    screen: 'play',
    target: '.graph-head .icon-btn',
    title: '지구로 돌아가기',
    body: '이제 병원체가 사람 사이로 퍼집니다. 설계 화면을 닫으세요.',
    done: (s) => !s.graphOpen,
  },
  {
    id: 'play',
    screen: 'play',
    target: '.speed',
    title: '시간 흐르게 하기',
    body: '▶를 누르면 시간이 1초에 하루씩 흐릅니다. 기다릴 때는 2×나 3×로 빨리 넘기세요.',
    done: (s) => !s.paused,
  },
  {
    id: 'world',
    screen: 'play',
    target: '.hud-world',
    title: '세계 현황',
    body: '감염·사망·남은 인구·문명 지수입니다. 문명이 많이 무너질수록 점수가 높습니다.',
    ready: (s) => tick(s) >= 8,
  },
  {
    id: 'insight',
    screen: 'play',
    target: '.hud-main.design',
    title: '통찰 모으기',
    body: '병원체가 새 권역에 닿거나 방어가 뚫릴 때마다 통찰이 쌓입니다. 얻을 수 있는 특성이 생기면 이 버튼이 빛납니다.',
  },
  {
    id: 'alert',
    screen: 'play',
    target: '.chip-card.alert',
    title: '경보',
    body: '인류가 눈치채면 경보가 오르고, 봉쇄와 백신 개발이 시작됩니다. 들키기 전에 멀리 퍼뜨리세요.',
  },
  {
    id: 'humanity',
    screen: 'play',
    target: '.hud-main.humanity',
    title: '인류 대응',
    body: '인류가 무엇을 준비하고 있는지, 백신까지 며칠 남았는지 여기서 봅니다.',
  },
  {
    id: 'goal',
    screen: 'play',
    target: '.chip-card.goal',
    title: '이번 판의 목표',
    body: '이 결말에 닿으면 성공입니다. 판정은 마지막 날에 나오며, 왼쪽 위 메뉴에서 먼저 받을 수도 있습니다.',
  },
  {
    id: 'free',
    screen: 'play',
    title: '이제 직접 해 보세요',
    body: '권역을 누르면 자세한 정보가 나옵니다. 실수했다면 위쪽 되감기로 돌아가면 됩니다. 막힐 때는 왼쪽 아래 조언을 보세요.',
    button: '시작',
  },
  {
    id: 'result',
    screen: 'result',
    title: '취약점이 남습니다',
    body: '이번 판에서 찾은 취약점은 기록에 쌓입니다. 「한 판 더」로 다른 경로를 시험해 보세요.',
    button: '확인',
  },
];

export const Tut = {
  active: false,
  i: 0,
  /** 지금 말풍선을 띄울 조건이 되었는가 */
  shown: false,
};

/** 설명 단계에서 우리가 시간을 멈췄다면, 넘어갈 때 다시 흐르게 한다 */
let resume = false;
let savedAutoPause = true;
/** 튜토리얼 판이 덮어쓴 캠페인 설정 (스테이지 · 난이도). 끝나면 되돌린다 */
let savedCfg: RunConfig | null = null;
/** 처음 온 사람의 튜토리얼이었나: 끝나면 방금 익힌 역병의 스테이지에 놓는다 */
let firstVisit = false;
/** 저장소를 쓸 수 없는 환경에서는 이번 실행 동안만 기억한다 */
let seenInMemory = false;

export function tutorialSeen(): boolean {
  if (seenInMemory) return true;
  try {
    return localStorage.getItem(KEY) === 'done';
  } catch {
    return false;
  }
}

function markSeen(): void {
  seenInMemory = true;
  try {
    localStorage.setItem(KEY, 'done');
  } catch {
    // 저장하지 못해도 이번 실행 동안은 다시 묻지 않는다
  }
}

export function currentStep(): TutStep | null {
  return Tut.active ? (STEPS[Tut.i] ?? null) : null;
}

/** 플레이 화면에서 안내가 진행 중인가 (그동안 다른 조언은 숨긴다) */
export function tutorialGuiding(): boolean {
  const st = currentStep();
  return !!st && st.screen === 'play';
}

function finish(): void {
  Tut.active = false;
  Tut.shown = false;
  resume = false;
  S.autoPause = savedAutoPause;
  restoreConfig();
}

/**
 * 튜토리얼 판은 스테이지 없이 연다. 끝나면 고르던 스테이지와 난이도로 되돌린다
 * (그대로 두면 「시작」·「한 판 더」가 보상도 기록도 없는 튜토리얼 판을 다시 연다).
 * 처음 온 사람은 방금 익힌 역병의 스테이지로 간다.
 */
function restoreConfig(): void {
  const cfg = savedCfg;
  savedCfg = null;
  if (!cfg) return;
  S.cfg = cfg;
  if (firstVisit || !cfg.stage) {
    const st = frontierStage('bio');
    if (st) selectStage(st.id);
  }
}

/** 가장 쉬운 설정으로 새 판을 열고 안내를 시작한다. */
export function startTutorial(): void {
  if (!savedCfg) savedCfg = { ...S.cfg };
  firstVisit = !tutorialSeen();
  markSeen();
  setConfig({ originId: 'O1', prep: 'complacent', startRegion: 'af_e', family: 'bio', stage: undefined });
  startRun();
  if (S.screen !== 'play') {
    // 판을 열지 못했으면 설정만 되돌린다
    restoreConfig();
    return;
  }
  // 안내 중에는 자동 정지 알림이 말풍선과 겹치지 않게 꺼 둔다
  savedAutoPause = S.autoPause;
  S.autoPause = false;
  S.speed = 1;
  Tut.active = true;
  Tut.i = 0;
  Tut.shown = false;
  resume = false;
  touch();
}

/** 환영 창에서 튜토리얼 없이 시작하기를 골랐다. */
export function declineTutorial(): void {
  markSeen();
}

/** 건너뛰기 */
export function endTutorial(): void {
  if (!Tut.active) return;
  finish();
  touch();
}

/** 설명 단계의 '다음' */
export function nextStep(): void {
  const st = currentStep();
  if (!st || st.done) return;
  Tut.i++;
  if (st.id === 'free') S.autoPause = savedAutoPause;
  if (resume) {
    resume = false;
    S.paused = false;
    S.pauseNote = '';
  }
  touch();
}

/** 세션이 바뀔 때마다 불린다: 단계의 조건을 확인해 앞뒤로 옮긴다. */
function sync(): void {
  if (!Tut.active) return;
  if (S.screen === 'setup') {
    finish();
    return;
  }
  // 안내 도중에 판이 끝났으면 마지막 단계로 건너뛴다
  if (S.screen === 'result' && STEPS[Tut.i] && STEPS[Tut.i].screen === 'play') Tut.i = STEPS.length - 1;

  for (let guard = 0; guard < STEPS.length * 2; guard++) {
    const st = STEPS[Tut.i];
    if (!st) break;
    if (st.back && Tut.i > 0 && st.back(S)) {
      Tut.i--;
      continue;
    }
    if (st.done && st.done(S)) {
      Tut.i++;
      continue;
    }
    break;
  }

  const st = STEPS[Tut.i];
  if (!st) {
    finish();
    return;
  }
  Tut.shown = st.screen === S.screen && (!st.ready || st.ready(S));
  // 설명 단계에서는 읽는 동안 시간을 멈춘다
  if (Tut.shown && !st.done && S.screen === 'play' && !S.paused) {
    S.paused = true;
    S.pauseNote = '';
    resume = true;
  }
}

watch(sync);
