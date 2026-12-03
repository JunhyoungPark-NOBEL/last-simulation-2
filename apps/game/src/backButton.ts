import type { AppPlugin } from '@capacitor/app';
import { D, quitDefense, setPaused } from './defenseRun';
import { backToSurvive } from './defenseStore';
import { S, closeGraph, selectRegion, setTab, setView, toSetup, togglePause } from './session';
import type { World } from '@lr/sim-core';
import { Tut, currentStep, endTutorial } from './tutorial';

/*
 * Android 의 뒤로 가기 (기기의 뒤로 단추 · 가장자리에서 쓸어 넘기기).
 * Capacitor 의 App 플러그인이 받아 여기로 넘긴다. 홈 화면에 설치한 웹 앱(standalone)에서는 브라우저의 뒤로 가기를 받는다.
 * 브라우저 탭과 파일 하나짜리 판에서는 아무것도 걸지 않는다.
 *
 * 먼저 맞는 것 하나만 한다:
 *  1. 창이 떠 있으면 맨 위의 것을 그 창의 닫기 단추처럼 닫는다. 창 안에 앞 단계(확인 물음 · 합성 화면)가 있으면 앞 단계로.
 *     답해야 판이 이어지는 창(선택 사건 · 규범 고르기)은 닫지 않는다.
 *  2. 멸망 설계 판은 판을 세우고 메뉴를 연다 (그 메뉴를 뒤로 가기로 닫으면 판이 다시 흐른다). 살아남기 판은 멈춤 창을 연다.
 *  3. 결과 · 살아남기 · 보급 · 강화 화면은 화면의 돌아가기 단추처럼 한 단계 위로 간다.
 *  4. 시작 화면(멸망 설계 탭)에서는 앱을 끝내지 않고 내린다.
 *
 * 닫는 길은 화면에 이미 있는 것을 그대로 쓴다: 세션 함수(closeGraph · toSetup …)가 있으면 그것을,
 * 화면 안에만 있는 창(서랍 · 메뉴 · 보급 연출)은 그 창의 단추를 누른다. 살아남기의 자리 메뉴는 Esc 처리를 그대로 탄다.
 * 누를 단추는 모양(class) 대신 data-back 표시로 찾는다 (backButton.test.ts 가 표시가 남아 있는지 본다):
 *  - data-back="step"   창 안의 앞 단계로 (확인 물음의 「취소」, 강화 창의 「정보로 돌아가기」)
 *  - data-back="close"  창 · 서랍 · 안내를 닫는다
 *  - data-back="menu"   판 위쪽 띠의 메뉴 단추
 *  - data-back="ring"   살아남기의 자리 메뉴 (있는지만 본다)
 *  - data-back="up"     살아남기 결과 창의 「레벨 목록」
 *  - data-back="supply" 보급 화면 (data-phase 가 연출 단계), 그 안의 data-back="next" 는 연출을 한 단계 넘기는 단추
 *  - data-sheet="menu"  판 메뉴 서랍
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
function press(el: Element | null | undefined): boolean {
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

/**
 * 뒤로 가기가 흐르던 판을 세우고 연 메뉴 (그 판의 세계). 그 메뉴를 뒤로 가기로 닫으면 판을 다시 흐르게 한다:
 * 살아남기의 멈춤 창을 뒤로 가기로 닫으면 판이 이어지는 것과 같게. 메뉴를 다른 길(닫기 단추 · 바깥)로 닫았으면 잊는다
 */
let menuPaused: World | null = null;

// 메뉴 단추로 연 메뉴는 뒤로 가기가 연 것이 아니다 (뒤로 가기가 연 메뉴를 닫기 단추로 닫고 단추로 다시 연 경우 포함):
// 그 메뉴를 뒤로 가기로 닫아도 판은 선 채로 둔다. 뒤로 가기가 메뉴 단추를 누를 때도 여기를 지나지만, 그 뒤에 다시 적는다
if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    (e) => {
      if (e.target instanceof Element && e.target.closest('[data-back="menu"]')) menuPaused = null;
    },
    true,
  );
}

/** 서랍 · 창을 닫는다. 창 안에 앞 단계가 있으면 그리로 돌아간다 */
function closeScrim(scrim: HTMLElement): BackResult {
  // 확인 물음(판 메뉴의 판정 받기 · 처음으로, 살아남기 멈춤 창의 다시 시작 · 그만두기)의 「취소」, 강화 창의 합성 · 별 · 분해 → 정보
  if (press(scrim.querySelector('[data-back="step"]'))) return 'step';
  const menu = !!scrim.querySelector('[data-sheet="menu"]');
  // 현재 창의 닫기 단추
  if (!press(scrim.querySelector('[data-back="close"]'))) {
    // 모르는 창: 바깥의 어두운 바탕을 누른 것처럼
    scrim.click();
  }
  if (menu && menuPaused && menuPaused === S.world) {
    menuPaused = null;
    if (S.paused) togglePause();
  }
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
  if (S.view === 'system') {
    setView('globe');
    return 'up';
  }
  if (S.selected) {
    selectRegion(null);
    return 'region';
  }
  // 아무것도 열려 있지 않으면 판을 세우고 메뉴(판정 받기 · 처음으로)를 연다
  const running = !S.paused;
  if (running) togglePause();
  menuPaused = press(document.querySelector('[data-back="menu"]')) && running ? w : null;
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
    // 결과 창의 「레벨 목록」. 판이 막 끝나 마지막 모습을 보여 주는 동안(창이 아직 없다)은 기다린다
    return press(document.querySelector('[data-back="up"]')) ? 'up' : 'wait';
  }
  // 멈춤 창과 그 안의 확인 물음 · 화면과 소리 창
  const scrim = topScrim();
  if (scrim) return closeScrim(scrim);
  // 규범은 골라야 판이 이어진다
  if (v.hud.picking) return 'blocked';
  // 지은 시설 창은 그 닫기 단추, 수호자 옮기기 안내는 「취소」
  if (press(document.querySelector('[data-back="close"]'))) return 'close';
  // 자리 메뉴에는 닫기 단추가 없다: 지도의 빈 곳을 누른 것과 같은 판 화면의 Esc 처리로 닫는다
  if (document.querySelector('[data-back="ring"]')) {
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
  // 보급: 상자를 여는 중이면 화면의 단추처럼 한 단계씩 넘긴다 (받은 것은 이미 보관함에 들어 있다).
  // 흔들리는 상자 → 바로 열기, 카드 → 「모두 열기」, 다 뒤집었으면 「확인」(상자 앞으로). 뚜껑이 열리는 짧은 사이는 기다린다
  const sup = document.querySelector<HTMLElement>('[data-back="supply"]');
  if (sup && sup.dataset.phase !== 'idle') return press(sup.querySelector('[data-back="next"]')) ? 'supply' : 'wait';
  // 살아남기 · 보급 · 강화 탭 → 처음 탭(멸망 설계)
  if (S.tab !== 'destroy') {
    setTab('destroy');
    return 'up';
  }
  return 'exit';
}

/** 뒤로 가기 한 번. 앱을 내려야 하면 'exit' 을 돌려준다 (내리는 것은 부른 쪽이 한다) */
export function handleBack(): BackResult {
  // 결과·강화 화면에서 연 상점도 겹쳐진 창부터 한 장씩 닫는다.
  if (document.querySelector('[data-shop-layer]')) {
    const layer = topScrim();
    if (layer) return closeScrim(layer);
  }
  // 뒤로 가기가 연 메뉴를 다른 길로 닫았으면 잊는다 (나중에 단추로 연 메뉴를 닫을 때 판이 흐르지 않게)
  if (menuPaused && (menuPaused !== S.world || !document.querySelector('[data-sheet="menu"]'))) menuPaused = null;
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

/** 뒤로 가기 한 번을 처리한다 (처리하다 난 오류는 앱을 멈추지 않게 삼킨다) */
function safeBack(): BackResult {
  try {
    return handleBack();
  } catch (e) {
    console.error(e);
    return 'wait';
  }
}

/**
 * 홈 화면에 설치한 웹 앱(standalone): 뒤로 가기가 페이지를 떠나 진행 중인 판을 잃지 않게, 기록 한 칸을 쌓아 두고
 * 뒤로 가기가 그 칸을 꺼낼 때(popstate) 앱의 뒤로 가기로 쓴 뒤 다시 쌓는다. 시작 화면에서는 다시 쌓지 않는다:
 * 한 번 더 누르면 시스템이 앱을 닫는다 (그 전에 화면을 누르면 다시 쌓는다). 브라우저 탭에서는 뒤로 가기를 가로채지 않는다
 */
function installWebBack(force = false): void {
  const standalone =
    force ||
    (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!standalone) return;
  installed = true;
  let armed = false;
  const arm = (): void => {
    if (armed) return;
    armed = true;
    history.pushState({ lrBack: true }, '');
  };
  window.addEventListener('popstate', () => {
    armed = false;
    if (safeBack() !== 'exit') arm();
  });
  window.addEventListener('pointerdown', arm, true);
  arm();
}

/** 앱을 띄울 때 한 번 (main.tsx). Android 앱이면 기기의 뒤로 단추를, 설치한 웹 앱이면 브라우저의 뒤로 가기를 받는다 */
export function installBackButton(): void {
  if (installed) return;
  const cap = (window as unknown as NativeWindow).Capacitor;
  const app = cap?.Plugins?.App;
  if (!app || !cap?.isNativePlatform?.()) {
    installWebBack();
    return;
  }
  installed = true;
  void app.addListener('backButton', () => {
    // 시작 화면: 앱을 끝내지 않고 내린다 (exitApp 은 쓰지 않는다)
    if (safeBack() === 'exit') void Promise.resolve(app.minimizeApp()).catch(() => undefined);
  });
}

// 개발용 손잡이: 브라우저에서 뒤로 가기를 눌러 본다 — window.__back(). install 은 가짜 Capacitor 로 앱 쪽 연결을,
// web 은 설치한 웹 앱의 뒤로 가기(기록 한 칸)를 시험할 때
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__back = Object.assign(() => handleBack(), {
    install: installBackButton,
    web: () => installWebBack(true),
  });
}
