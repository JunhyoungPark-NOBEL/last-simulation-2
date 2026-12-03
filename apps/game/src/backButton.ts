import type { AppPlugin } from '@capacitor/app';
import { D, quitDefense, setPaused } from './defenseRun';
import { backToSurvive } from './defenseStore';
import { S, closeGraph, selectRegion, setTab, toSetup, togglePause } from './session';
import { Tut, currentStep, endTutorial } from './tutorial';

/*
 * Android 의 뒤로 가기 (기기의 뒤로 단추 · 가장자리에서 쓸어 넘기기).
 * Capacitor 의 App 플러그인이 받아 여기로 넘긴다. 브라우저와 파일 하나짜리 판에서는 아무것도 걸지 않는다.
 *
 * 먼저 맞는 것 하나만 한다:
 *  1. 창이 떠 있으면 맨 위의 것을 그 창의 닫기 단추처럼 닫는다. 창 안에 앞 단계(확인 물음 · 합성 화면)가 있으면 앞 단계로.
 *     답해야 판이 이어지는 창(선택 사건 · 규범 고르기)은 닫지 않는다.
 *  2. 멸망 설계 판은 판을 세우고 메뉴를 연다. 살아남기 판은 멈춤 창을 연다.
 *  3. 결과 · 살아남기 · 보급 · 강화 화면은 화면의 돌아가기 단추처럼 한 단계 위로 간다.
 *  4. 시작 화면(멸망 설계 탭)에서는 앱을 끝내지 않고 내린다.
 *
 * 닫는 길은 화면에 이미 있는 것을 그대로 쓴다: 세션 함수(closeGraph · toSetup …)가 있으면 그것을,
 * 화면 안에만 있는 창(서랍 · 메뉴 · 보급 연출)은 그 창의 단추를 누른다. 살아남기의 자리 메뉴는 Esc 처리를 그대로 탄다.
 */

/** 뒤로 가기로 한 일 (개발용 손잡이 window.__back() 이 돌려준다) */
export type BackResult =
  | 'tutorial' // 튜토리얼을 건너뛰었다
  | 'step' // 창 안에서 앞 단계로 돌아갔다
  | 'close' // 창 · 서랍 · 메뉴를 닫았다
  | 'graph' // 설계 화면을 닫았다
  | 'region' // 권역 카드를 닫았다
  | 'menu' // 판을 세우고 메뉴를 열었다
  | 'pause' // 살아남기 판을 멈췄다 (멈춤 창)
  | 'supply' // 보급 연출을 한 단계 넘겼다
  | 'up' // 한 단계 위 화면으로 갔다
  | 'blocked' // 답해야 하는 창이라 그대로 둔다
  | 'wait' // 화면이 잠깐 넘어가는 중이라 할 일이 없다
  | 'exit'; // 시작 화면: 앱을 내린다

/** 누를 수 있는 단추면 누른다 (화면에서 누른 것과 같이 효과음도 난다) */
function press(el: Element | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLButtonElement && el.disabled) return false;
  el.click();
  return true;
}

/** 맨 위의 서랍 · 창 (어두운 바탕째). 높이가 같으면 나중에 그린 것이 위다 */
function topScrim(): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>('.scrim');
  return all.length > 0 ? all[all.length - 1] : null;
}

/** 서랍 · 창을 닫는다. 창 안에 앞 단계가 있으면 그리로 돌아간다 */
function closeScrim(scrim: HTMLElement): BackResult {
  // 강화 창의 합성 · 별 · 분해 화면 → 정보 화면
  if (press(scrim.querySelector('.sheet-head [aria-label="정보로 돌아가기"]'))) return 'step';
  // 판 메뉴의 확인 물음(판정 받기 · 처음으로), 살아남기 멈춤 창의 확인 물음(다시 시작 · 그만두기) → 「취소」
  if (press(scrim.querySelector('.sheet[aria-label="메뉴"] .sheet-foot .btn, .def-ask-row .btn'))) return 'step';
  // 창의 닫기 단추. 처음 온 사람의 환영 창에는 닫기 단추가 없다: 「바로 시작」
  if (press(scrim.querySelector('.sheet-head [aria-label="닫기"]') ?? scrim.querySelector('.welcome-actions .btn:not(.primary)'))) {
    return 'close';
  }
  // 모르는 창: 바깥의 어두운 바탕을 누른 것처럼
  scrim.click();
  return 'close';
}

/** 멸망 설계 판 */
function backInPlay(): BackResult {
  const w = S.world;
  if (!w) {
    toSetup();
    return 'up';
  }
  // 선택 사건은 답해야 판이 이어진다 (설계 화면이 열려 있으면 사건 카드는 그 뒤에 숨어 있다)
  if (w.event && !S.graphOpen) return 'blocked';
  // 서랍(메뉴 · 관측 일지 · 되감기 · 인류 대응 · 피난처)은 설계 화면보다 위에 뜬다
  const scrim = topScrim();
  if (scrim) return closeScrim(scrim);
  if (S.graphOpen) {
    closeGraph();
    return 'graph';
  }
  if (S.view === 'globe' && S.selected) {
    selectRegion(null);
    return 'region';
  }
  // 아무것도 열려 있지 않으면 판을 세우고 메뉴(판정 받기 · 처음으로)를 연다
  if (!S.paused) togglePause();
  press(document.querySelector('.hud-top [aria-label="메뉴"]'));
  return 'menu';
}

/** 살아남기 판 */
function backInDefense(): BackResult {
  const v = D.view;
  if (!D.world || !v) {
    backToSurvive(); // 「레벨 목록」
    return 'up';
  }
  if (D.verdict) {
    // 결과 창의 「레벨 목록」. 판이 막 끝나 마지막 모습을 보여 주는 동안은 기다린다
    if (!document.querySelector('.def-result')) return 'wait';
    quitDefense();
    return 'up';
  }
  // 멈춤 창과 그 안의 확인 물음 · 화면과 소리 창
  const scrim = topScrim();
  if (scrim) return closeScrim(scrim);
  // 규범은 골라야 판이 이어진다
  if (v.hud.picking) return 'blocked';
  // 지은 시설 창은 그 닫기 단추, 수호자 옮기기 안내는 「취소」
  if (press(document.querySelector('.def-fac [aria-label="닫기"], .def-hint .btn'))) return 'close';
  // 자리 메뉴에는 닫기 단추가 없다: 지도의 빈 곳을 누른 것과 같은 판 화면의 Esc 처리로 닫는다
  if (document.querySelector('.def-ring')) {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    return 'close';
  }
  setPaused(true); // 머리 표시의 멈춤 단추와 같다
  return 'pause';
}

/** 시작 화면 (멸망 설계 · 살아남기 · 보급 · 강화 탭) */
function backInSetup(): BackResult {
  const scrim = topScrim();
  if (scrim) return closeScrim(scrim);
  // 보급: 상자를 여는 중이면 화면의 단추처럼 한 단계씩 넘긴다 (받은 것은 이미 보관함에 들어 있다)
  const sup = document.querySelector('.sup');
  if (sup && !sup.classList.contains('ph-idle')) {
    if (sup.classList.contains('ph-charge')) {
      press(sup.querySelector('.sup-crate')); // 흔들리는 상자를 누르면 바로 열린다
      return 'supply';
    }
    if (sup.classList.contains('ph-cards')) {
      // 다 뒤집었으면 「확인」(상자 앞으로), 아직이면 「모두 열기」
      press(sup.querySelector('.sup-sum .sup-btn') ?? sup.querySelector('.sup-controls .sup-btn'));
      return 'supply';
    }
    return 'wait'; // 뚜껑이 열리는 짧은 사이
  }
  // 살아남기 · 보급 · 강화 탭 → 처음 탭(멸망 설계)
  if (S.tab !== 'destroy') {
    setTab('destroy');
    return 'up';
  }
  return 'exit';
}

/** 뒤로 가기 한 번. 앱을 내려야 하면 'exit' 을 돌려준다 (내리는 것은 부른 쪽이 한다) */
export function handleBack(): BackResult {
  // 튜토리얼 말풍선: 설계 화면 안의 단계(특성 고르기 · 획득 · 지구로 돌아가기)면 설계 화면을 닫고, 아니면 「건너뛰기」
  if (Tut.shown && currentStep()) {
    if (S.screen === 'play' && S.graphOpen) {
      closeGraph();
      return 'graph';
    }
    endTutorial();
    return 'tutorial';
  }
  if (S.screen === 'play') return backInPlay();
  if (S.screen === 'defense') return backInDefense();
  if (S.screen === 'result') {
    toSetup(); // 「스테이지 목록」
    return 'up';
  }
  return backInSetup();
}

/**
 * Android 앱에서만 있는 창구. Capacitor 가 앱 안에서 페이지를 열 때 넣어 준다 (settings.ts 의 SystemBars 와 같은 길).
 * @capacitor/core · @capacitor/app 을 코드로 불러오지 않는다: core 는 불러오는 순간 웹에도 window.Capacitor 를 만들어
 * main.tsx 가 웹을 앱으로 잘못 알고(서비스 워커를 걸지 않는다), app 의 웹 구현은 따로 떨어진 파일이 되어
 * 파일 하나짜리 판(scripts/make-standalone.mjs)에 담기지 않는다. 타입만 가져다 쓴다.
 */
interface NativeWindow {
  Capacitor?: {
    isNativePlatform?: () => boolean;
    Plugins?: { App?: Pick<AppPlugin, 'addListener' | 'minimizeApp'> };
  };
}

let installed = false;

/** 앱을 띄울 때 한 번 (main.tsx). Android 앱이 아니면 아무것도 하지 않는다 */
export function installBackButton(): void {
  const cap = (window as unknown as NativeWindow).Capacitor;
  const app = cap?.Plugins?.App;
  if (installed || !app || !cap?.isNativePlatform?.()) return;
  installed = true;
  void app.addListener('backButton', () => {
    let done: BackResult = 'wait';
    try {
      done = handleBack();
    } catch (e) {
      console.error(e);
    }
    // 시작 화면: 앱을 끝내지 않고 내린다 (exitApp 은 쓰지 않는다)
    if (done === 'exit') void Promise.resolve(app.minimizeApp()).catch(() => undefined);
  });
}

// 개발용 손잡이: 브라우저에서 뒤로 가기를 눌러 본다 — window.__back(). install 은 가짜 Capacitor 로 앱 쪽 연결을 시험할 때
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__back = Object.assign(() => handleBack(), { install: installBackButton });
}
