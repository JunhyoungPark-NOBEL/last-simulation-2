import type { Family } from '@lr/sim-core';
import type { DefWorld } from '@lr/defense';
import { D, startDefense } from './defenseRun';
import { S, startRun, touch, watch } from './session';
import type { Session } from './session';

export interface TutStep {
  id: string;
  screen: 'play' | 'result';
  target?: string;
  scroll?: boolean;
  clear?: string;
  title: string;
  body: string;
  done?: (s: Session) => boolean;
  back?: (s: Session) => boolean;
  button?: string;
}

const gauges: Record<Family, Pick<TutStep, 'target' | 'title' | 'body'>> = {
  bio: {
    target: '.hud-world', title: '현재 수치와 누적 기록',
    body: '‘감염 중’은 지금의 인원입니다. 지구본의 권역을 누르고 ‘자세히’를 열면 그곳의 누적 감염도 볼 수 있습니다.',
  },
  ai: {
    target: '.chip-card.fam', title: '신뢰와 통제력',
    body: '위쪽의 신뢰는 사람들이 AI를 믿는 정도입니다. 아래쪽의 인간 통제는 인류가 아직 되찾을 수 있는 통제력을 보여 줍니다.',
  },
  war: {
    target: '.chip-card.fam', title: '확전 단계 읽기',
    body: '현재 위기 가운데 가장 높은 단계가 표시됩니다. 압력이 100%에 닿으면 해당 위기가 한 단 올라갑니다. 권역마다 단계와 압력이 다를 수 있습니다.',
  },
};

function walkthrough(family: Family): TutStep[] {
  return [
    { id: 'goal', screen: 'play', target: '.chip-card.goal', title: '이번 스테이지의 목표',
      body: '목표 칩에서 이번에 도달해야 하는 결말을 읽으세요. 목표에 처음 닿으면 판정을 받을지, 계속 플레이할지 고를 수 있습니다.' },
    { id: 'gauge', screen: 'play', ...gauges[family] },
    { id: 'open', screen: 'play', target: '.hud-main.design', title: '설계 열기',
      body: '설계 화면에서 서로 연결된 항목과 필요한 통찰을 볼 수 있습니다. 설계 단추를 눌러 보세요.',
      done: s => s.graphOpen },
    { id: 'pick', screen: 'play', target: '.graph-canvas .g-node.s-owned', scroll: true,
      title: '항목의 설명 읽기', body: '표시된 항목을 눌러 보세요. 설명 창에 이름과 효과가 나옵니다.',
      done: s => s.graphOpen && !!s.focusNode, back: s => !s.graphOpen },
    { id: 'detail', screen: 'play', target: '.graph-wallet', clear: '.graph-detail', title: '통찰과 개연성',
      body: '통찰은 이 판에서 쓸 수 있는 점수입니다. 새 항목에 필요한 통찰과 먼저 갖춰야 할 조건은 설명 창에서 확인하세요. 개연성은 판정 점수에 반영됩니다.',
      back: s => !s.graphOpen || !s.focusNode },
    { id: 'close', screen: 'play', target: '.graph-head .icon-btn', title: '지구로 돌아가기',
      body: '위쪽 닫기 단추를 누르면 지도와 세계 현황이 다시 보입니다.', done: s => !s.graphOpen },
    { id: 'play', screen: 'play', target: '.speed', title: '시간 흐르게 하기',
      body: '재생 단추를 눌러 하루씩 진행하세요. 언제든 멈추거나 2배속과 3배속으로 바꿀 수 있습니다.', done: s => !s.paused },
    { id: 'free', screen: 'play', target: '.hud-main.humanity', title: '인류의 대응 확인하기',
      body: '인류 대응에서 진행 중인 프로젝트를 읽을 수 있습니다. 이제 선택한 스테이지를 이어서 해 보세요.', button: '안내 마치기' },
    { id: 'result', screen: 'result', title: '판정과 보상',
      body: '이번 판의 등급과 받은 보상을 확인하세요. 다시 도전해도 이미 달성한 첫 보상은 한 번만 받습니다.', button: '확인' },
  ];
}

export let STEPS: TutStep[] = [];
export const Tut = { active: false, i: 0, shown: false };
let resume = false;
let savedAutoPause = true;
const defensePractice = new WeakSet<DefWorld>();
let startingDefensePractice = false;

export function currentStep(): TutStep | null { return Tut.active ? STEPS[Tut.i] ?? null : null; }
export function tutorialGuiding(): boolean { return currentStep()?.screen === 'play'; }

/** Only the world launched by the explicit tutorial button gets map coaching. */
export function isDefenseTutorial(w: DefWorld): boolean {
  return (startingDefensePractice && D.world === w) || defensePractice.has(w);
}
export function startDefenseTutorial(): void {
  startingDefensePractice = true;
  try {
    startDefense('c1-01', false);
    if (D.world) defensePractice.add(D.world);
  } finally {
    startingDefensePractice = false;
  }
}

function finish(): void {
  Tut.active = false;
  Tut.shown = false;
  S.autoPause = savedAutoPause;
  if (resume && S.screen === 'play') S.paused = false;
  resume = false;
}

/** Use the selected stage and its actual progress, including its first-clear rewards. */
export function startTutorial(): boolean {
  startRun();
  if (S.screen !== 'play' || !S.world) return false;
  savedAutoPause = S.autoPause;
  S.autoPause = false;
  STEPS = walkthrough(S.world.cfg.family ?? 'bio');
  Tut.active = true;
  Tut.i = 0;
  Tut.shown = false;
  resume = false;
  touch();
  return true;
}
export function endTutorial(): void {
  if (!Tut.active) return;
  finish();
  touch();
}
export function nextStep(): void {
  const st = currentStep();
  if (!st || st.done) return;
  if (st.id === 'free' || st.id === 'result') {
    endTutorial();
    return;
  }
  Tut.i++;
  if (resume) {
    resume = false;
    S.paused = false;
    S.pauseNote = '';
  }
  touch();
}

function sync(): void {
  if (!Tut.active) return;
  if (S.screen !== 'play' && S.screen !== 'result') { finish(); return; }
  if (S.screen === 'result') Tut.i = STEPS.length - 1;
  for (let guard = 0; guard < STEPS.length * 2; guard++) {
    const st = currentStep();
    if (!st) { finish(); return; }
    if (st.back?.(S) && Tut.i > 0) { Tut.i--; continue; }
    if (st.done?.(S)) { Tut.i++; continue; }
    break;
  }
  const st = currentStep();
  Tut.shown = !!st && st.screen === S.screen;
  if (Tut.shown && !st?.done && S.screen === 'play' && !S.paused) {
    S.paused = true;
    S.pauseNote = '';
    resume = true;
  }
}
watch(sync);
