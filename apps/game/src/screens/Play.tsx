import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { content } from '@lr/content';
import { CausalGraph } from '../components/CausalGraph';
import { EventModal } from '../components/EventModal';
import { Globe } from '../components/Globe';
import {
  BottomHud,
  HumanitySheet,
  LogSheet,
  MenuSheet,
  PauseToast,
  RefugeSheet,
  RegionCard,
  RewindSheet,
  StatusChips,
  TopBar,
} from '../components/Hud';
import { SystemView } from '../components/SystemView';
import {
  S,
  answer,
  buy,
  closeGraph,
  enterLobby,
  focusNode,
  openGraph,
  requestVerdict,
  rewind,
  selectRegion,
  setAutoPause,
  setSpeed,
  setView,
  showNotice,
  toSetup,
  togglePause,
} from '../session';

type Panel = 'menu' | 'log' | 'rewind' | 'humanity' | 'refuges' | null;

/**
 * 알림(.toast)의 위 끝을 판 화면 기준으로 재어 --toast-top 에 적는다. 위로 매단 작은 줄(휴대폰 가로)이 있으면 그 줄의 위 끝.
 * 떠오르는 움직임(translate)은 빼고 잰다 (offsetTop). 알림이 없으면 지운다
 */
function syncToastTop(root: HTMLElement | null): void {
  if (!root) return;
  const toast = root.querySelector<HTMLElement>('.toast');
  let top = '';
  if (toast) {
    let y = 0;
    let el: HTMLElement | null = toast;
    while (el && el !== root) {
      y += el.offsetTop;
      el = el.offsetParent as HTMLElement | null;
    }
    const sub = toast.querySelector<HTMLElement>('.toast-sub');
    if (sub) y += Math.min(0, sub.offsetTop);
    if (el === root) top = `${Math.round(y)}px`;
  }
  if (root.style.getPropertyValue('--toast-top') === top) return;
  if (top) root.style.setProperty('--toast-top', top);
  else root.style.removeProperty('--toast-top');
}

/** 플레이 화면: 지구가 화면 전체를 쓰고, HUD 가 그 위에 얹힌다. */
export function Play({ version }: { version: number }) {
  const world = S.world;
  const [panel, setPanel] = useState<Panel>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (document.querySelector('.signals-scrim')) return;
      if ((e.code === 'Space' || e.key === ' ') && (e.target as Element | null)?.closest?.('.scenario-signals')) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.defaultPrevented || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.code === 'Space' || e.key === 'Tab') && (e.target as HTMLElement | null)?.closest('button, summary, [role="dialog"]')) return;
      if (e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        if (!S.graphOpen) togglePause();
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        setSpeed(Number(e.key) as 1 | 2 | 3);
      } else if (e.key === 'g' || e.key === 'G') {
        if (S.graphOpen) closeGraph();
        else openGraph();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        setView(S.view === 'globe' ? 'system' : 'globe');
      } else if (e.key === 'Escape') {
        if (S.graphOpen) closeGraph();
        else if (!document.querySelector('.scrim') && S.view === 'system') setView('globe');
        else setPanel(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // 좁은 화면에서는 상태 표시가 두 줄이 될 수 있다.
  const stackRef = useRef<HTMLDivElement>(null);
  const hasWorld = !!world;
  useLayoutEffect(() => {
    const el = stackRef.current;
    const root = el?.parentElement;
    if (!el || !root) return;
    const sync = (): void => {
      const top = root.getBoundingClientRect().top;
      // 태블릿 폭에서는 칩이 두 줄이 되기도 한다: 가운데 알림이 둘째 줄을 덮지 않게 칩 아래 끝을 잰다
      const status = el.querySelector('.hud-status');
      const statusBottom = status ? status.getBoundingClientRect().bottom - top : 0;
      if (statusBottom > 0) root.style.setProperty('--status-bottom', `${Math.round(statusBottom + 8)}px`);
    };
    sync();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(sync) : null;
    ro?.observe(el);
    // 넓은 화면에서는 .hud-stack 이 상자를 만들지 않으므로(display: contents) 칩 줄을 따로 지켜본다
    const status = el.querySelector('.hud-status');
    if (status) ro?.observe(status);
    window.addEventListener('resize', sync);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', sync);
    };
  }, [hasWorld]);

  // 휴대폰 가로에서는 권역 카드가 알림(매단 작은 줄까지) 위에서 끝난다: 알림의 위 끝을 재어 둔다 (styles.css 의 --toast-top).
  // 알림 글의 길이와 작은 줄에 따라 높이가 바뀌므로 그릴 때마다 잰다 (바뀐 때만 적는다)
  const playRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => syncToastTop(playRef.current));
  useEffect(() => {
    const onResize = (): void => syncToastTop(playRef.current);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!world) return null;
  const refugesAlive = world.refuges.filter((f, i) => f.pop >= content.refuges[i].pop * 0.5).length;
  const close = (): void => setPanel(null);
  // 판이 멈춰 있으면 정지 알림(목표 달성 제안이면 「판정 받기」까지)이 그 자리를 지킨다. 그동안 띄운 짧은 알림(칩 풀이 등)은
  // 알림 밖에 매단 작은 줄로 보인다: 알림 글이 바뀌면 상자 크기가 바뀌어 「계속」을 누르려던 자리가 지도로 바뀐다
  const held = S.paused && !!S.pauseNote;
  const offer = held && S.goalOffer;
  const note = held ? S.pauseNote : S.notice;
  // 권역 카드와 알림이 함께 뜨면 서로 비켜 선다 (styles.css 의 card-open · toast-open)
  const cardOpen = S.view === 'globe' && !!S.selected;

  return (
    <div ref={playRef} className={`play f-${world.cfg.family ?? 'bio'}${cardOpen ? ' card-open' : ''}${note ? ' toast-open' : ''}`}>
      <div className={`stage v-${S.view}`}>
        {S.view === 'globe' ? (
          <Globe world={world} content={content} version={version} selected={S.selected} onSelect={selectRegion} />
        ) : (
          <SystemView world={world} content={content} selected={S.selected} onSelect={selectRegion} onMap={() => setView('globe')} />
        )}
      </div>

      <TopBar
        world={world}
        content={content}
        paused={S.paused}
        speed={S.speed}
        tokens={S.tokens}
        onMenu={() => setPanel('menu')}
        onLog={() => setPanel('log')}
        onRewind={() => setPanel('rewind')}
        onPause={togglePause}
        onSpeed={setSpeed}
      />
      <div className="hud-stack" ref={stackRef}>
        <StatusChips world={world} content={content} onNote={showNotice} />
        <PauseToast
          note={note}
          sub={held ? S.notice : ''}
          onResume={S.paused ? togglePause : undefined}
          onVerdict={offer ? requestVerdict : undefined}
        />
      </div>

      {cardOpen && S.selected && <RegionCard world={world} content={content} id={S.selected} onClose={() => selectRegion(null)} />}
      <BottomHud
        world={world}
        content={content}
        onGraph={() => openGraph()}
        onHumanity={() => setPanel('humanity')}
        onNote={showNotice}
      />

      {panel === 'humanity' && <HumanitySheet world={world} content={content} onClose={close} />}
      {panel === 'refuges' && <RefugeSheet world={world} content={content} onClose={close} />}
      {panel === 'log' && <LogSheet world={world} content={content} onClose={close} />}
      {panel === 'rewind' && (
        <RewindSheet world={world} checkpoints={S.checkpoints} tokens={S.tokens} onRewind={rewind} onClose={close} />
      )}
      {panel === 'menu' && (
        <MenuSheet
          family={world.cfg.family ?? 'bio'}
          refugeCount={`${refugesAlive}/${world.refuges.length}`}
          onPillars={() => { setView('system'); close(); }}
          onRefuges={() => setPanel('refuges')}
          autoPause={S.autoPause}
          onAutoPause={setAutoPause}
          onVerdict={requestVerdict}
          onQuit={() => { toSetup(); enterLobby(); }}
          onClose={close}
        />
      )}

      {S.graphOpen && (
        <CausalGraph world={world} content={content} focus={S.focusNode} onFocus={focusNode} onBuy={buy} onClose={closeGraph} />
      )}
      {world.event && !S.graphOpen && <EventModal world={world} content={content} onAnswer={answer} />}
    </div>
  );
}
