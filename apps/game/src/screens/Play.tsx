import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { content } from '@lr/content';
import { CausalGraph } from '../components/CausalGraph';
import { EventModal } from '../components/EventModal';
import { Globe } from '../components/Globe';
import {
  Advisor,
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
  ViewSwitch,
} from '../components/Hud';
import { SystemView } from '../components/SystemView';
import {
  S,
  answer,
  buy,
  closeGraph,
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
import { tutorialGuiding } from '../tutorial';

type Panel = 'menu' | 'log' | 'rewind' | 'humanity' | 'refuges' | null;

/** 플레이 화면: 지구가 화면 전체를 쓰고, HUD 가 그 위에 얹힌다. */
export function Play({ version }: { version: number }) {
  const world = S.world;
  const [panel, setPanel] = useState<Panel>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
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
        else setPanel(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // 휴대폰에서는 칩이 몇 줄이 될지 모른다: 기둥 보기가 보기 전환 바로 아래에서 시작하도록 그 높이를 잰다
  const stackRef = useRef<HTMLDivElement>(null);
  const hasWorld = !!world;
  useLayoutEffect(() => {
    const el = stackRef.current;
    const root = el?.parentElement;
    if (!el || !root) return;
    const sync = (): void => {
      const top = root.getBoundingClientRect().top;
      const views = el.querySelector('.hud-views');
      const bottom = (views ?? el).getBoundingClientRect().bottom - top;
      if (bottom > 0) root.style.setProperty('--stack-bottom', `${Math.round(bottom + 8)}px`);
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

  if (!world) return null;
  const refugesAlive = world.refuges.filter((f, i) => f.pop >= content.refuges[i].pop * 0.5).length;
  const close = (): void => setPanel(null);
  // 목표 달성 제안이 떠 있으면 그 줄과 「판정 받기」를 지킨다. 그동안 띄운 짧은 알림(칩 풀이 등)은 아래 작은 줄로 보인다
  const offer = S.paused && S.goalOffer && !!S.pauseNote;
  const note = offer ? S.pauseNote : S.notice || (S.paused ? S.pauseNote : '');
  // 권역 카드와 알림이 함께 뜨면 서로 비켜 선다 (styles.css 의 card-open · toast-open)
  const cardOpen = S.view === 'globe' && !!S.selected;

  return (
    <div className={`play f-${world.cfg.family ?? 'bio'}${cardOpen ? ' card-open' : ''}${note ? ' toast-open' : ''}`}>
      <div className={`stage v-${S.view}`}>
        {S.view === 'globe' ? (
          <Globe world={world} content={content} version={version} selected={S.selected} onSelect={selectRegion} />
        ) : (
          <SystemView world={world} content={content} selected={S.selected} onSelect={selectRegion} />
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
      {/* 휴대폰에서는 한 기둥으로 쌓인다: 칩이 두 줄이 되면 보기 전환과 알림이 따라 내려간다 */}
      <div className="hud-stack" ref={stackRef}>
        <StatusChips world={world} content={content} onNote={showNotice} />
        <ViewSwitch
          view={S.view}
          refuges={refugesAlive}
          refugeTotal={world.refuges.length}
          onView={setView}
          onRefuges={() => setPanel('refuges')}
        />
        <PauseToast
          note={note}
          sub={offer ? S.notice : ''}
          onResume={S.paused ? togglePause : undefined}
          onVerdict={offer ? requestVerdict : undefined}
        />
      </div>

      {cardOpen && S.selected && (
        <RegionCard world={world} content={content} id={S.selected} onClose={() => selectRegion(null)} onNote={showNotice} />
      )}
      {S.view === 'globe' && !tutorialGuiding() && <Advisor world={world} />}
      <BottomHud world={world} content={content} onGraph={() => openGraph()} onHumanity={() => setPanel('humanity')} />

      {panel === 'humanity' && <HumanitySheet world={world} content={content} onClose={close} />}
      {panel === 'refuges' && <RefugeSheet world={world} content={content} onClose={close} />}
      {panel === 'log' && <LogSheet world={world} content={content} onClose={close} />}
      {panel === 'rewind' && (
        <RewindSheet world={world} checkpoints={S.checkpoints} tokens={S.tokens} onRewind={rewind} onClose={close} />
      )}
      {panel === 'menu' && (
        <MenuSheet
          family={world.cfg.family ?? 'bio'}
          autoPause={S.autoPause}
          onAutoPause={setAutoPause}
          onVerdict={requestVerdict}
          onQuit={toSetup}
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
