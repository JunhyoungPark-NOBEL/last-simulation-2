import { canPurchase, famContent, goalOf } from '@lr/sim-core';
import type { Outcome, World } from '@lr/sim-core';
import { content, OUTCOME_NAME, withJosa } from '@lr/content';
import type { DefWorld } from '@lr/defense';
import { D, startDefense } from './defenseRun';
import { hardOn, isOpen, selectedLevel } from './defenseStore';
import { S, startRun, touch, watch } from './session';
import type { Session } from './session';
import { designLessons } from './designLessons';
import { cardLesson } from './cardGuide';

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
  optional?: string;
  freePick?: boolean;
  skip?: (s: Session) => boolean;
}

export function guideGoal(goal: Outcome): string {
  switch (goal) {
    case 'catastrophe': return '게임 속 세계 인구 10명 중 1명 이상이 사망하면 이 목표에 닿아요.';
    case 'collapse': return `지도에 있는 ${content.regions.length}개 권역 중 ${Math.ceil(content.regions.length * 0.75)}곳에서 문명이 무너지면 돼요.`;
    case 'unrecoverable': return '살아남은 사람이 아주 적고, 도시를 다시 세우기도 어려운 상태예요.';
    case 'subjugation': return '사람들이 스스로 결정할 힘을 잃으면 ‘영구 종속’이에요. 이 판은 ‘멸종’으로도 이겨요.';
    case 'extinction': return '다음 세대를 이어 갈 집단이 사라지면 이 판이 끝나요.';
    case 'contained': return '지도 위 목표를 보고 이번 판의 결과를 확인해요.';
  }
}

function walkthrough(w: World): TutStep[] {
  const family = w.cfg.family ?? 'bio';
  const goal = goalOf(w, content);
  const initialCards = w.owned.length;
  const hasChoice = famContent(content, family).nodes.some(n => canPurchase(w, content, n.id).ok);
  const gauges: TutStep[] = designLessons(family, goal, w.ai?.revealed).map(({ id, label, help }) => ({
        id: `gauge-${id}`, screen: 'play', target: `[data-guide="signals"] [data-signal="${id}"]`,
        title: label, body: help,
      }));
  return [
    { id: 'goal', screen: 'play', target: '.chip-card.goal', title: `이번 목표는 ${withJosa('‘' + OUTCOME_NAME[goal] + '’', '이에요/예요')}`,
      body: guideGoal(goal) },
    ...gauges,
    ...(family === 'bio' ? [{ id: 'population', screen: 'play' as const, target: '.hud-world', title: '지도 아래 두 숫자를 같이 봐요',
      body: '‘감염 중’은 지금 아픈 사람, ‘사망’은 지금까지 죽은 사람이에요. 감염 중인 사람이 얼마 없으면 더 퍼지기 어려워요.' }] : []),
    { id: 'open', screen: 'play', target: '.hud-main.design', title: '‘설계’를 눌러 보세요',
      body: '옆의 보석 숫자가 통찰이에요. 이 점수로 새 카드를 골라요.',
      done: s => s.graphOpen },
    { id: 'pick', screen: 'play', target: hasChoice ? '.graph-canvas .g-node.s-open' : '.graph-canvas .g-node.s-owned', scroll: true, freePick: true,
      title: '카드 한 장을 눌러 보세요', body: '첫 번째 터치는 미리 보기예요. 아직 점수를 쓰지 않아요.',
      done: s => s.graphOpen && !!s.focusNode, back: s => !s.graphOpen },
    { id: 'detail', screen: 'play', target: '[data-guide="card-effect"]', scroll: true, title: '이 카드를 사면 뭐가 달라질까요?',
      body: '카드 이름 아래에서 효과를 읽어 보세요. 카드값 할인은 바로 적용돼요. 지도에서 움직이는 수치는 시간을 보내야 변할 수도 있어요.',
      back: s => !s.graphOpen || !s.focusNode },
    { id: 'buy', screen: 'play', target: '.detail-buy', scroll: true, title: '마음에 들면 ‘획득’을 누르세요',
      body: '버튼이 흐리면 아직 살 수 없어요. 지금은 통찰을 아껴도 돼요.', optional: '지금은 넘어가기',
      done: s => !!s.focusNode && !!s.world?.owned.includes(s.focusNode), back: s => !s.graphOpen || !s.focusNode },
    { id: 'receipt', screen: 'play', target: '.graph-signals', title: '방금 바뀐 수치를 보세요',
      body: '위쪽에 이번 선택의 결과가 나와요. 세계가 변하면서 나중에 움직이는 숫자도 있어요.',
      skip: s => !s.graphOpen || (s.world?.owned.length ?? 0) <= initialCards },
    ...(family === 'bio' ? [
      { id: 'pattern-preview', screen: 'play' as const, target: '[data-node="bio-tech-pattern-0"]', scroll: true,
        title: '무늬 조각도 살펴볼까요?', body: '설계도 안에 있는 조각을 눌러 보세요. 아직 잠겨 있어도 조합과 보너스는 미리 볼 수 있어요.',
        optional: '지금은 넘어가기', done: (s: Session) => !s.graphOpen || s.focusNode === 'bio-tech-pattern-0' },
      { id: 'pattern-effect', screen: 'play' as const, target: '.research-options', scroll: true,
        title: '이 두 조각을 모으면 뭘 얻을까요?', body: cardLesson.bio, skip: (s: Session) => !s.graphOpen || s.focusNode !== 'bio-tech-pattern-0' },
    ] : []),
    { id: 'close', screen: 'play', target: '.graph-head .icon-btn', title: '×를 눌러 지도로 돌아가세요',
      body: '지도에서도 같은 숫자를 볼 수 있어요.', done: s => !s.graphOpen },
    { id: 'play', screen: 'play', target: '.speed-play', title: '▶를 눌러 시간을 보내세요',
      body: family === 'ai' ? '시간이 흐르면 사람들이 AI를 쓰는 정도도 달라져요. 다시 누르면 멈춰서 숫자를 볼 수 있어요.'
        : '같은 자리를 다시 누르면 멈춰서 생각할 수 있어요.', done: s => !s.paused },
    { id: 'free', screen: 'play', target: '.chip-card.goal', title: '이제 직접 해 보세요',
      body: goal === 'extinction' || goal === 'subjugation' ? '목표에 닿으면 결과 화면이 열려요.' : '목표 달성 알림이 뜨면 ‘판정 받기’를 눌러 이 판을 끝내세요.', button: '게임 계속하기' },
    { id: 'result', screen: 'result', title: '이번 판의 결과예요',
      body: '‘목표 달성’ 표시가 있으면 성공이에요.', button: '확인' },
  ];
}

export let STEPS: TutStep[] = [];
export const Tut = { active: false, i: 0, shown: false };
let resume = false;
let savedAutoPause = true;
const defensePractice = new WeakSet<DefWorld>();
let startingDefensePractice = false;

export function currentStep(): TutStep | null { return Tut.active ? STEPS[Tut.i] ?? null : null; }

/** Only the world launched by the explicit tutorial button gets map coaching. */
export function isDefenseTutorial(w: DefWorld): boolean {
  return (startingDefensePractice && D.world === w) || defensePractice.has(w);
}
export function startDefenseTutorial(): boolean {
  const level = selectedLevel();
  if (!isOpen(level.id)) return false;
  startingDefensePractice = true;
  try {
    startDefense(level.id, hardOn());
    if (D.world) defensePractice.add(D.world);
    return !!D.world;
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
  STEPS = walkthrough(S.world);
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
  if (!st || (st.done && !st.optional)) return;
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
    if (st.skip?.(S) || st.done?.(S)) { Tut.i++; continue; }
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
