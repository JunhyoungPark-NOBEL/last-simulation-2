import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { PILLAR_IDS, T, famContent, goalOf } from '@lr/sim-core';
import type { Content, Family, Outcome, World } from '@lr/sim-core';
import { ALERT_NAME, LAYER_NAME, OUTCOME_NAME, PILLAR_NAME, content as gameContent, exposureName, familyHint, formatLog, phaseName, withJosa } from '@lr/content';
import { famView } from '../family';
import type { FamNum } from '../family';
import { dateOf, dayOf, people } from '../fmt';
import type { Checkpoint } from '../session';
import { LEVEL_NAME, Settings, setLevel, setTheme } from '../settings';
import type { Level } from '../settings';
import { nodeState } from './CausalGraph';
import { Icon } from './Icons';
import { Typewriter } from './Speech';
import { TestPaymentSettings } from './TestPaymentSettings';
import { shopEnabled } from '../pay';

/*
 * 플레이 화면의 HUD. 지구가 화면 전체를 쓰고, 나머지는 그 위에 얹힌다.
 * 늘 보이는 것은 숫자 몇 개와 큰 버튼 셋뿐이고, 자세한 내용은 눌렀을 때만 연다.
 */

// ───────── 공용: 서랍 ─────────

export function Sheet({
  title,
  side = 'right',
  kind,
  onClose,
  children,
}: {
  title: string;
  side?: 'right' | 'left' | 'center';
  /** 기기의 뒤로 가기가 알아보는 이름 (backButton.ts: data-sheet) */
  kind?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="scrim" onClick={onClose}>
      <section className={`sheet sheet-${side}`} role="dialog" aria-label={title} data-sheet={kind} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="닫기" data-back="close">
            <Icon name="close" />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
      </section>
    </div>
  );
}

// ───────── 설정: 화면 색 ─────────

/** 화면 색 고르기. 게임 안 메뉴와 시작 화면의 설정 창이 함께 쓴다. */
export function ThemeRow() {
  const light = Settings.theme === 'light';
  return (
    <div className="menu-item plain">
      <Icon name={light ? 'sun' : 'moon'} />
      <span>
        <b>화면 색</b>
      </span>
      <div className="choice" role="group" aria-label="화면 색">
        <button className={light ? '' : 'on'} aria-pressed={!light} onClick={() => setTheme('dark')}>
          어둡게
        </button>
        <button className={light ? 'on' : ''} aria-pressed={light} onClick={() => setTheme('light')}>
          밝게
        </button>
      </div>
    </div>
  );
}

/** 소리 크기 고르기 (음악 · 효과음 · 카산드라 목소리) */
export function SoundRows() {
  const rows: { kind: 'music' | 'sfx' | 'voice'; name: string; icon: 'music' | 'sound' | 'voice' }[] = [
    { kind: 'music', name: '음악', icon: 'music' },
    { kind: 'sfx', name: '효과음', icon: 'sound' },
    { kind: 'voice', name: '카산드라 목소리', icon: 'voice' },
  ];
  return (
    <>
      {rows.map((r) => (
        <div key={r.kind} className="menu-item plain">
          <Icon name={r.icon} />
          <span>
            <b>{r.name}</b>
          </span>
          <div className="choice" role="group" aria-label={`${r.name} 크기`}>
            {LEVEL_NAME.map((label, lv) => (
              <button
                key={label}
                className={Settings[r.kind] === lv ? 'on' : ''}
                aria-pressed={Settings[r.kind] === lv}
                data-sfx={lv === 0 ? 'toggle' : undefined}
                onClick={() => setLevel(r.kind, lv as Level)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="설정" side="center" onClose={onClose}>
      <div className="menu-list">
        <ThemeRow />
        <SoundRows />
        {shopEnabled && <TestPaymentSettings />}
      </div>
    </Sheet>
  );
}

// ───────── 상단 띠: 날짜 · 소식 한 줄 · 되감기 · 속도 ─────────

interface TopProps {
  world: World;
  content: Content;
  paused: boolean;
  speed: number;
  tokens: number;
  onMenu: () => void;
  onLog: () => void;
  onRewind: () => void;
  onPause: () => void;
  onSpeed: (v: 1 | 2 | 3) => void;
}

export function TopBar(p: TopProps) {
  const w = p.world;
  const last = w.log.length > 0 ? w.log[w.log.length - 1] : null;
  const progress = Math.max(0, Math.min(100, (w.tick / w.cfg.horizon) * 100));
  return (
    <header className="hud-top">
      <button className="icon-btn" onClick={p.onMenu} aria-label="메뉴" data-back="menu">
        <Icon name="menu" />
      </button>
      <div className="hud-date" title={`관측 ${w.cfg.horizon}일 가운데 ${w.tick}일째`}>
        <b>{dateOf(w.tick)}</b>
        <span>{dayOf(w.tick)}</span>
      </div>
      <button className="ticker" onClick={p.onLog} title="관측 일지 열기">
        {last ? (
          <>
            <i className={`dot k-${last.kind}`} />
            <span key={`${last.t}-${w.log.length}`} className="ticker-text">
              {formatLog(p.content, last, w.cfg.family)}
            </span>
          </>
        ) : (
          <span className="ticker-text dim">관측 일지</span>
        )}
      </button>
      <button className="icon-btn with-badge" onClick={p.onRewind} disabled={p.tokens <= 0} title={`되감기 · ${p.tokens}회 남음`} aria-label={`되감기, ${p.tokens}회 남음`}>
        <Icon name="rewind" />
        <span className="badge">{p.tokens}</span>
      </button>
      <div className="speed" role="group" aria-label="진행 속도">
        <button className={`speed-play${p.paused ? ' paused' : ''}`} onClick={p.onPause} title="정지 / 재생 (스페이스)" aria-label={p.paused ? '재생' : '정지'}>
          <Icon name={p.paused ? 'play' : 'pause'} size={22} />
        </button>
        {[1, 2, 3].map((v) => (
          <button key={v} className={p.speed === v ? 'on' : ''} onClick={() => p.onSpeed(v as 1 | 2 | 3)} title={`${v}배속 (숫자 ${v})`}>
            {v}×
          </button>
        ))}
      </div>
      <div className="hud-progress">
        <span style={{ width: `${progress}%` }} />
      </div>
    </header>
  );
}

// ───────── 좌상단: 경보와 목표 ─────────

/** 경보 칸의 풀이: 무엇이 경보를 올리는가 (계열마다 다르다) */
const ALERT_WHY: Record<Family, string> = {
  bio: '눈에 띄는 피해가 노출을 올리고, 노출이 경보 단계를 정합니다.',
  ai: '드러난 이상 징후가 의심을 올리고, 의심이 경보 단계를 정합니다.',
  war: '위기가 오를수록 시계가 자정에 다가가고, 시계가 경보 단계를 정합니다.',
};

/** 경보 칸의 가는 줄: 지금 단계의 문턱(평시는 0)에서 다음 단계의 문턱까지 노출(의심 · 종말 시계)이 찬 정도 (총력에는 다음이 없어 줄도 없다) */
function exposureFill(w: World): number | null {
  if (w.alert >= 4) return null;
  const th = T.alert.thresholds;
  const lo = w.alert > 0 ? th[w.alert - 1] : 0;
  return Math.min(1, Math.max(0, (w.exposure - lo) / (th[w.alert] - lo)));
}

/** 목표 칸의 풀이: 언제 성공인가. 반역의 결행 스테이지는 사망과 붕괴로 재고, 한 번 닿으면 남는다 */
function goalWhy(w: World, goal: Outcome): string {
  const phase = phaseName(w.cfg.family, w.phase);
  if (goal === 'extinction' || goal === 'subjugation') return `${phase} · 이 결말에 닿으면 판이 끝나고 성공입니다.`;
  if (w.cfg.family === 'ai') {
    return `${phase} · 사망과 무너진 권역으로 잽니다. 한 번 닿으면 성공이고, 싸우지 않고 넘겨받은 영구 종속은 치지 않습니다.`;
  }
  return `${phase} · 판정을 받을 때 이 결말에 닿아 있으면 성공입니다.`;
}

/** 마우스를 올릴 수 없는 화면 (칸의 풀이를 title 로 볼 수 없다) */
function touchOnly(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches;
}

export function StatusChips({ world, content, onNote }: { world: World; content: Content; onNote?: (text: string) => void }) {
  const goal = goalOf(world, content);
  // 꼭대기 목표는 멸종과 영구 종속 가운데 어느 쪽이든 된다
  const top = goal === 'extinction' || goal === 'subjugation';
  const famChips = famView(world.cfg.family).chips(world, content);
  const fam = world.cfg.family ?? 'bio';
  // 노출(반역은 의심, 전쟁은 종말 시계)이 다음 단계까지 얼마나 찼는지 보여 준다 (숫자는 늘리지 않고, 풀이에 다음 문턱을 적는다)
  const fill = exposureFill(world);
  const next = fill === null ? '' : ` · ${withJosa(ALERT_NAME[world.alert + 1], '은/는')} ${T.alert.thresholds[world.alert]}부터`;
  // 첫 보고를 덮었으면 정한 날까지는 노출이 문턱을 넘어도 경보가 오르지 않는다 (풀이가 숫자와 어긋나지 않게 그 까닭을 적는다)
  const hold = world.hum?.alertHold ?? -1;
  const whyTail = hold > world.tick ? `첫 보고를 덮어 ${dayOf(hold)} 전에는 경보가 오르지 않습니다.` : ALERT_WHY[fam];
  const why = `${exposureName(fam)} ${world.exposure.toFixed(0)} / 100${next}. ${whyTail}`;
  const goalTip = goalWhy(world, goal);
  return (
    <div className="hud-status">
      <div
        className={`chip-card alert a${world.alert}${fill === null ? '' : ' meter'}`}
        title={why}
        onClick={
          onNote
            ? () => {
                if (touchOnly()) onNote(why);
              }
            : undefined
        }
      >
        <small>경보</small>
        <b>{ALERT_NAME[world.alert]}</b>
        <span className="pips">
          {[1, 2, 3, 4].map((i) => (
            <i key={i} className={world.alert >= i ? 'on' : ''} />
          ))}
        </span>
        {fill !== null && (
          <span className="alert-meter" aria-hidden="true">
            <i style={{ width: `${(fill * 100).toFixed(1)}%` }} />
          </span>
        )}
      </div>
      <div
        className="chip-card goal"
        title={goalTip}
        onClick={
          onNote
            ? () => {
                if (touchOnly()) onNote(goalTip);
              }
            : undefined
        }
      >
        <small>목표</small>
        <b>
          {top ? '멸종' : OUTCOME_NAME[goal]} <span>{top ? '또는 영구 종속' : '이상'}</span>
        </b>
      </div>
      {famChips.map((ch) => (
        <div
          key={ch.key}
          className={`chip-card fam${ch.tone ? ' ' + ch.tone : ''}`}
          title={ch.title}
          onClick={
            onNote
              ? () => {
                  if (touchOnly()) onNote(ch.title);
                }
              : undefined
          }
        >
          <small>{ch.label}</small>
          <b>
            {ch.value}
            {ch.sub && <span>{ch.sub}</span>}
          </b>
          {ch.pips && (
            <span className="pips">
              {Array.from({ length: ch.pips.max }, (_, k) => (
                <i key={k} className={ch.pips && ch.pips.on > k ? 'on' : ''} />
              ))}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

// ───────── 우상단: 보기 전환 ─────────

export function ViewSwitch({
  view,
  refuges,
  refugeTotal,
  onView,
  onRefuges,
}: {
  view: 'globe' | 'system';
  refuges: number;
  refugeTotal: number;
  onView: (v: 'globe' | 'system') => void;
  onRefuges: () => void;
}) {
  return (
    <div className="hud-views" role="group" aria-label="보기 전환">
      <button className={view === 'globe' ? 'on' : ''} onClick={() => onView('globe')} title="지구 (Tab)">
        <Icon name="globe" />
        <span>지구</span>
      </button>
      <button className={view === 'system' ? 'on' : ''} onClick={() => onView('system')} title="일곱 기둥 (Tab)">
        <Icon name="pillars" />
        <span>기둥</span>
      </button>
      <button onClick={onRefuges} title="피난처">
        <Icon name="refuge" />
        <span>
          {refuges}/{refugeTotal}
        </span>
      </button>
    </div>
  );
}

// ───────── 하단 HUD: 설계 · 세계 현황 · 인류 대응 ─────────

interface BottomProps {
  world: World;
  content: Content;
  onGraph: () => void;
  onHumanity: () => void;
  /** 터치 화면에서 막대나 숫자를 누르면 그 풀이를 알림 자리에 띄운다 (마우스로는 title 로 읽는다) */
  onNote?: (text: string) => void;
}

export function BottomHud({ world, content, onGraph, onHumanity, onNote }: BottomProps) {
  let buyable = 0;
  const fam = world.cfg.family ?? 'bio';
  for (const n of famContent(content, fam).nodes) if (nodeState(world, content, n).state === 'open') buyable++;
  const view = famView(fam);
  const hum = view.humanityHeadline(world, content);
  const bar = view.bar(world, content);
  const C = 2 * Math.PI * 15;
  return (
    <footer className="hud-bottom">
      <button className={`hud-main design${buyable > 0 ? ' ready' : ''}`} onClick={onGraph} title="설계 (G)">
        <span className="hud-main-icon">
          <Icon name="graph" size={26} />
        </span>
        <span className="hud-main-text">
          <small>설계</small>
          <b>
            <i className="gem" />
            {world.insight}
            <em>통찰</em>
          </b>
        </span>
        {buyable > 0 && <span className="pill">{buyable}</span>}
      </button>

      {/* 막대는 가늘어 누르기 어렵다: 숫자 칸(제 풀이가 있으면 그것)까지 이 자리를 누르면 막대의 풀이를 띄운다 */}
      <div
        className="hud-world"
        onClick={
          onNote
            ? () => {
                if (touchOnly()) onNote(bar.title);
              }
            : undefined
        }
      >
        <div className="world-bar" title={bar.title} role="img" aria-label={bar.aria}>
          <span className="seg dead" style={{ width: `${bar.dark * 100}%` }} />
          <span className="seg inf" style={{ width: `${bar.fam * 100}%` }} />
        </div>
        <div className="world-nums">
          {bar.nums.map((n) => (
            <NumCell key={n.label} n={n} onTip={onNote} />
          ))}
        </div>
      </div>

      <button className="hud-main humanity" onClick={onHumanity} title="인류 대응">
        <span className="hud-main-text right">
          <small>인류 대응</small>
          <b>
            {hum.label}
            {hum.extra && <span className="hum-extra">{hum.extra}</span>}
          </b>
        </span>
        <span className="ring" aria-hidden="true">
          <svg viewBox="0 0 36 36">
            <circle cx="18" cy="18" r="15" className="ring-bg" />
            <circle cx="18" cy="18" r="15" className="ring-fg" strokeDasharray={`${C * hum.frac} ${C}`} transform="rotate(-90 18 18)" />
          </svg>
          <Icon name="shield" size={18} />
        </span>
      </button>
    </footer>
  );
}

// ───────── 길잡이 (카산드라) ─────────

function hint(w: World): string {
  // 선택 사건(첫 보고)이 열려 있는 동안은 카드가 말한다
  if (w.event) return '';
  if (w.owned.length === 1 && w.tick < 40) return '첫 특성을 고르세요. 「호흡기 전파」는 전파력을 높이고, 「감기로 위장」은 눈에 덜 띄게 합니다.';
  if (w.stats.exhaustion < 0.85) return '숙주를 너무 빨리 쓰러뜨리면 전파력이 깎입니다. 「서서히 악화」가 그 손해를 줄입니다.';
  if (w.phase === 4) return '남은 것은 흩어진 생존자와 피난처. 마지막 1%가 가장 어렵습니다.';
  if (w.phase === 3) return '기둥이 서로를 끌어내립니다. 「기둥」 보기에서 번지는 방향을 확인하세요.';
  if (w.hum.vaccine) return '접종이 시작됐습니다. 물류·정보가 약한 권역은 느립니다.';
  // 경보는 내려가기도 하므로, 지금 단계가 아니라 한 번이라도 닿은 단계로 고른다
  if (w.cfg.stage === 'bio-4' && w.alertAt[1] >= 0 && w.alertAt[3] < 0) return '여기서는 금방 들킵니다. 대신 조치가 오래 지켜지지 않습니다.';
  if (w.alertAt[2] >= 0) return '백신 개발이 시작됐습니다. 「인류 대응」에서 남은 날을 확인하세요.';
  if (w.alertAt[1] >= 0) return '누군가 눈치챘습니다. 원인 규명이 끝나면 위장은 통하지 않습니다.';
  if (w.stats.active > 1000) return '아직 아무도 모릅니다. 들키기 전에 멀리 갈수록 통찰이 쌓입니다.';
  return '통찰은 새 취약점을 발견할 때 쌓입니다. 새 권역에 닿는 것부터.';
}

export function Advisor({ world }: { world: World }) {
  // 역병은 화면이 고른 한마디, 반역·전쟁은 갈래가 고른 한마디 (할 말이 없으면 조용히 있는다)
  const bio = (world.cfg.family ?? 'bio') === 'bio';
  const text = familyHint(gameContent, world) ?? (bio ? hint(world) : null);
  // 숫자만 바뀌는 말(남은 날 · 긴장 · 그을음)은 같은 말로 본다: 날마다 처음부터 다시 찍지 않고, 닫은 말이 이튿날 다시 뜨지 않게
  const key = text ? text.replace(/\d[\d.,]*/g, '#') : '';
  const [closed, setClosed] = useState('');
  if (!text || closed === key) return null;
  // 반역 갈래에서 정체가 드러난 뒤에는 카산드라의 목소리가 조금씩 어긋난다
  const creep = world.cfg.family === 'ai' && world.ai?.revealed ? 0.55 : 0;
  return (
    <div className="advisor" role="status">
      <b>카산드라</b>
      <Typewriter text={text} restart={key} creep={creep} />
      <button className="icon-btn small" onClick={() => setClosed(key)} aria-label="길잡이 닫기">
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}

// ───────── 자동 정지 알림 ─────────

export function PauseToast({
  note,
  sub,
  onResume,
  onVerdict,
}: {
  note: string;
  /** 정지 알림(목표 달성 제안 포함)에 잠깐 붙는 작은 줄 (그동안 띄운 칩 풀이 등). 알림이 붙은 쪽의 반대편에 매달린다 */
  sub?: string;
  onResume?: () => void;
  onVerdict?: () => void;
}) {
  if (!note) return null;
  // 판이 흐르는 중에 잠깐 띄운 알림에는 '계속' 단추가 없다. 목표 달성 알림에는 「판정 받기」가 함께 있다.
  // 작은 줄은 알림 상자 밖에 매단다 (v2.css): 상자 크기가 그대로라 단추가 움직이지 않는다
  if (onVerdict) {
    return (
      <div className="toast offer" role="status">
        <span>{note}</span>
        {sub && <small className="toast-sub">{sub}</small>}
        <div className="toast-acts">
          <button className="btn small" onClick={onVerdict} data-sfx="confirm">
            <Icon name="check" size={14} /> 판정 받기
          </button>
          {onResume && (
            <button className="btn small quiet" onClick={onResume}>
              <Icon name="play" size={14} /> 계속
            </button>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className={onResume ? 'toast' : 'toast note'} role="status">
      <span>{note}</span>
      {sub && <small className="toast-sub">{sub}</small>}
      {onResume && (
        <button className="btn small" onClick={onResume}>
          <Icon name="play" size={14} /> 계속
        </button>
      )}
    </div>
  );
}

// ───────── 권역 카드 ─────────

export function RegionCard({ world, content, id, onClose }: { world: World; content: Content; id: string; onClose: () => void }) {
  const [more, setMore] = useState(false);
  // 터치 화면에서 누른 기둥 · 줄 (마우스로는 title 로 읽는다). 풀이는 카드 안에 적는다: 알림 자리에 띄우면
  // 휴대폰 가로에서 카드가 알림 위로 줄어 기둥이 가려지고 다음 누름이 지도에 닿는다.
  // 기둥의 수치는 이름 줄 자리에 겹쳐 적는다 (카드가 아래에 붙는 휴대폰 세로에서도 기둥이 움직이지 않게).
  // 같은 것(또는 풀이)을 다시 누르면 닫는다. 다른 권역을 고르면 지난 풀이는 보이지 않는다
  const [tip, setTip] = useState<{ id: string; key: string } | null>(null);
  const on = tip && tip.id === id ? tip.key : '';
  const toggle = (key: string): void => {
    if (touchOnly()) setTip(on === key ? null : { id, key });
  };
  const i = content.regions.findIndex((d) => d.id === id);
  if (i < 0) return null;
  const d = content.regions[i];
  const r = world.regions[i];
  const view = famView(world.cfg.family);
  const tag = view.regionTag(world, content, i);
  const income = d.income === 'high' ? '고소득' : d.income === 'mid' ? '중소득' : '저소득';
  const climate = { cold: '한랭', temperate: '온대', arid: '건조', tropical: '열대' }[d.climate];
  const lines = more ? view.regionMore(world, content, i) : [];
  const pillarTip = (p: (typeof PILLAR_IDS)[number]): string => `${PILLAR_NAME[p]} ${r.pillars[p].toFixed(0)} (기준 ${r.base[p].toFixed(0)})`;
  const tipPillar = PILLAR_IDS.find((p) => on === `pl:${p}`);
  const tipLine = lines.find((l) => l.title && on === `ln:${l.label}`);
  return (
    <aside className={`region-card${r.collapsed ? ' down' : ''}`}>
      <header>
        <div>
          <h3>{d.name}</h3>
          <span className="tags">
            {income} · {climate}
            {tag ? ` · ${tag}` : ''}
            {r.collapsed ? ' · 붕괴' : ''}
          </span>
        </div>
        <button className="icon-btn small" onClick={onClose} aria-label="닫기">
          <Icon name="close" size={16} />
        </button>
      </header>
      <div className="rc-nums">
        {view.regionNums(world, content, i).map((n) => (
          <NumCell key={n.label} n={n} />
        ))}
      </div>
      <div className={`rc-pillars${tipPillar ? ' reading' : ''}`}>
        {PILLAR_IDS.map((p) => {
          const v = r.pillars[p];
          const cls = v < T.pillar.collapse ? ' c2' : v < T.pillar.warn ? ' c1' : v < T.pillar.deficitFrom ? ' c0' : '';
          return (
            <div key={p} className={`pl${cls}${on === `pl:${p}` ? ' on' : ''}`} title={pillarTip(p)} onClick={() => toggle(`pl:${p}`)}>
              <span className="pl-bar">
                <span className="pl-fill" style={{ height: `${Math.max(3, Math.min(100, v))}%` }} />
              </span>
              <span className="pl-name">{PILLAR_NAME[p]}</span>
            </div>
          );
        })}
        {tipPillar && (
          <span className="rc-read" aria-live="polite">
            {pillarTip(tipPillar)}
          </span>
        )}
      </div>
      {more && (
        <dl className="rc-more">
          {lines.map((l) => (
            <FragmentLine key={l.label} label={l.label} value={l.value} hot={l.hot} title={l.title} onTip={() => toggle(`ln:${l.label}`)}>
              {tipLine === l && (
                <dd className="rc-tip" onClick={() => toggle(`ln:${l.label}`)}>
                  {l.title}
                </dd>
              )}
            </FragmentLine>
          ))}
        </dl>
      )}
      <button className="link-btn" onClick={() => setMore(!more)}>
        {more ? '간단히' : '자세히'}
      </button>
    </aside>
  );
}

// ───────── 서랍: 인류 대응 ─────────

export function HumanitySheet({ world, content, onClose }: { world: World; content: Content; onClose: () => void }) {
  const view = famView(world.cfg.family);
  const defs = famContent(content, world.cfg.family ?? 'bio').projects;
  const tiles = view.humanityTiles(world, content);
  // 터치 화면에는 title 이 뜨지 않는다: 타일을 누르면 풀이를 타일 아래에 적는다.
  // 서랍이 알림 자리를 덮으므로 서랍 안에 둔다. 같은 타일을 다시 누르면 닫는다 (풀이 속 숫자는 판을 따라 바뀐다)
  const [tip, setTip] = useState('');
  const tipTile = tiles.find((t) => t.label === tip);
  return (
    <Sheet title="인류 대응" onClose={onClose}>
      <div className="tiles">
        {tiles.map((t) => (
          <div
            key={t.label}
            className={`tile${t.label === tip ? ' on' : ''}`}
            title={t.title}
            onClick={() => {
              if (touchOnly()) setTip(t.label === tip ? '' : t.label);
            }}
          >
            <small>{t.label}</small>
            <b>{t.value}</b>
          </div>
        ))}
      </div>
      {tipTile && <p className="tile-tip">{tipTile.title}</p>}
      <div className="projects">
        {world.projects
          .filter((p) => p.status !== 'hidden')
          .map((p) => {
            const def = defs.find((d) => d.id === p.id);
            if (!def) return null;
            const frac = Math.max(0, Math.min(1, p.progress / p.need));
            let note = '';
            if (p.status === 'done') note = `완료 ${dayOf(p.doneAt)}`;
            else if (p.status === 'blocked') note = '진행 불가';
            else if (p.status === 'active') note = p.rate > 0 ? `${Math.ceil((p.need - p.progress) / p.rate)}일 남음` : '자금 없음';
            else {
              const req = (def.requires ?? []).filter((id) => !world.projects.some((x) => x.id === id && x.status === 'done'));
              note = req.length > 0 ? `${defs.find((d) => d.id === req[0])?.name ?? req[0]} 완료 후` : `경보 '${ALERT_NAME[def.minAlert]}'부터`;
            }
            return (
              <div key={p.id} className={`proj st-${p.status}`} title={def.desc}>
                <div className="proj-head">
                  <b>{def.name}</b>
                  <span className="proj-layer">{LAYER_NAME[def.layer]}</span>
                  <span className="proj-note">{note}</span>
                </div>
                <div className="proj-bar">
                  <span style={{ width: `${frac * 100}%` }} />
                </div>
                {/* 터치 화면에는 title 이 뜨지 않으므로 풀이를 막대 아래에 적는다 */}
                <small className="proj-desc">{def.desc}</small>
              </div>
            );
          })}
      </div>
    </Sheet>
  );
}

// ───────── 서랍: 피난처 ─────────

export function RefugeSheet({ world, content, onClose }: { world: World; content: Content; onClose: () => void }) {
  return (
    <Sheet title="피난처" onClose={onClose}>
      <p className="sheet-lead">마지막 1%가 숨는 곳. 닿지 못하면 멸종은 없습니다.</p>
      <div className="refuge-grid">
        {content.refuges.map((d, i) => {
          const f = world.refuges[i];
          const gone = f.pop < d.pop * 0.1;
          const state = gone ? '소멸' : f.infected ? '유입' : f.cut ? '보급 끊김' : f.pop < T.mvp ? '존속 불가' : '건재';
          const cls = gone ? ' gone' : f.infected ? ' inf' : f.cut ? ' cut' : '';
          return (
            <div key={d.id} className={`refuge${cls}`} title={d.note}>
              <b>{d.name}</b>
              <span className="refuge-pop">{people(f.pop)}명</span>
              <span className="refuge-state">{state}</span>
              <span className="iso" title={`격리 수준 ${d.isolation}`}>
                {[1, 2, 3, 4].map((k) => (
                  <i key={k} className={d.isolation >= k ? 'on' : ''} />
                ))}
              </span>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

// ───────── 서랍: 관측 일지 ─────────

export function LogSheet({ world, content, onClose }: { world: World; content: Content; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const count = world.log.length;
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [count]);
  return (
    <Sheet title="관측 일지" side="left" onClose={onClose}>
      <div className="log" ref={ref}>
        {world.log.slice(-80).map((e, i) => (
          <div key={`${e.t}-${e.code}-${i}`} className={`log-row k-${e.kind}`}>
            <span className="log-t">{dateOf(e.t)}</span>
            <span>{formatLog(content, e, world.cfg.family)}</span>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

// ───────── 서랍: 되감기 ─────────

export function RewindSheet({
  world,
  checkpoints,
  tokens,
  onRewind,
  onClose,
}: {
  world: World;
  checkpoints: Checkpoint[];
  tokens: number;
  onRewind: (i: number) => void;
  onClose: () => void;
}) {
  const [pick, setPick] = useState<number | null>(null);
  const rows = checkpoints.map((c, i) => ({ c, i })).filter((x) => x.c.tick < world.tick);
  return (
    <Sheet title="되감기" side="center" onClose={onClose}>
      <p className="sheet-lead">
        남은 되감기 <b>{tokens}</b>회. 고른 시점으로 돌아가 다른 선택을 해 볼 수 있습니다.
      </p>
      <div className="cp-list">
        {rows.length === 0 && <p className="dim">아직 돌아갈 시점이 없습니다.</p>}
        {rows.map(({ c, i }) => (
          <button key={`${c.tick}-${i}`} className={`cp${pick === i ? ' on' : ''}`} onClick={() => setPick(i)} disabled={tokens <= 0}>
            <b>{dayOf(c.tick)}</b>
            <span>{c.label}</span>
          </button>
        ))}
      </div>
      <div className="sheet-foot">
        <button className="btn" onClick={onClose}>
          취소
        </button>
        <button
          className="btn primary"
          disabled={pick === null || tokens <= 0}
          onClick={() => {
            if (pick !== null) onRewind(pick);
            onClose();
          }}
        >
          <Icon name="rewind" size={16} /> 이 시점으로
        </button>
      </div>
    </Sheet>
  );
}

// ───────── 서랍: 메뉴 ─────────

export function MenuSheet({
  family,
  autoPause,
  onAutoPause,
  onVerdict,
  onQuit,
  onClose,
}: {
  /** 지구 읽는 법을 갈래에 맞춘다 (없으면 공용 문구) */
  family?: Family;
  autoPause: boolean;
  onAutoPause: (on: boolean) => void;
  onVerdict: () => void;
  onQuit: () => void;
  onClose: () => void;
}) {
  const [ask, setAsk] = useState<'verdict' | 'quit' | null>(null);
  return (
    <Sheet title="메뉴" side="center" kind="menu" onClose={onClose}>
      {ask ? (
        <>
          <p className="sheet-lead">
            {ask === 'verdict' ? '지금 상태로 판정을 받고 이 판을 끝냅니다.' : '이 판을 버리고 처음 화면으로 돌아갑니다.'}
          </p>
          <div className="sheet-foot">
            <button className="btn" onClick={() => setAsk(null)} data-back="step">
              취소
            </button>
            <button
              className="btn primary"
              onClick={() => {
                onClose();
                if (ask === 'verdict') onVerdict();
                else onQuit();
              }}
            >
              확인
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="menu-list">
            <button className="menu-item" onClick={() => setAsk('verdict')}>
              <Icon name="flag" />
              <span>
                <b>판정 받기</b>
                <small>지금 결과로 이 판을 끝냅니다</small>
              </span>
            </button>
            <label className="menu-item">
              <Icon name="pause" />
              <span>
                <b>변곡점에서 자동 정지</b>
                <small>경보가 오르거나 국면이 바뀔 때 멈춥니다</small>
              </span>
              <input type="checkbox" checked={autoPause} onChange={(e) => onAutoPause(e.target.checked)} />
            </label>
            <ThemeRow />
            <SoundRows />
            <button className="menu-item" onClick={() => setAsk('quit')}>
              <Icon name="home" />
              <span>
                <b>처음으로</b>
                <small>이 판을 버리고 나갑니다</small>
              </span>
            </button>
          </div>
          <h3 className="sheet-sub">지구 읽는 법</h3>
          <ul className="legend">
            <li>
              <i className="lg lg-glow" /> {(family && famView(family).glowLegend) || '붉은 번짐 = 감염이 도는 곳'}
            </li>
            <li>
              <i className="lg lg-arc" /> 바깥 호 = 문명 지수
            </li>
            <li>
              <i className="lg lg-dash" /> {(family && famView(family).dashLegend) || '점선 테 = 국경 통제'}
            </li>
            <li>
              <i className="lg lg-x" /> 가위표 = 붕괴한 권역
            </li>
            <li>
              <i className="lg lg-dia" /> 마름모 = 피난처
            </li>
          </ul>
          <p className="dim small">끌어서 돌리고, 휠이나 두 손가락으로 확대합니다. 스페이스 = 정지, G = 설계, Tab = 보기 전환.</p>
        </>
      )}
    </Sheet>
  );
}

// ───────── 공용: 이름 붙은 숫자 ─────────

/**
 * 이름 붙은 숫자 하나 (아래 막대 · 권역 카드).
 * 풀이(title)가 있는 칸은 터치 화면에서 누르면 onTip 으로 풀이를 넘긴다 (마우스로는 title 로 읽는다)
 */
function NumCell({ n, onTip }: { n: FamNum; onTip?: (text: string) => void }) {
  const cls = n.tone === 'fam' ? 'inf' : n.tone;
  const tip = n.title;
  return (
    <span
      className={`wn ${cls}${n.low ? ' low' : ''}`}
      title={tip}
      onClick={
        tip && onTip
          ? (e) => {
              if (!touchOnly()) return;
              e.stopPropagation();
              onTip(tip);
            }
          : undefined
      }
    >
      <small>{n.label}</small>
      <b>{n.value}</b>
    </span>
  );
}

/** 권역 카드 '자세히' 의 한 줄. 풀이가 있는 줄은 터치 화면에서 누르면 onTip 으로 넘긴다. children 은 줄 바로 아래 (펼친 풀이) */
function FragmentLine({
  label,
  value,
  hot,
  title,
  onTip,
  children,
}: {
  label: string;
  value: string;
  hot?: boolean;
  title?: string;
  onTip?: () => void;
  children?: ReactNode;
}) {
  const tap =
    title && onTip
      ? () => {
          if (touchOnly()) onTip();
        }
      : undefined;
  return (
    <>
      <dt title={title} onClick={tap}>
        {label}
      </dt>
      <dd className={hot ? 'hot' : ''} onClick={tap}>
        {value}
      </dd>
      {children}
    </>
  );
}
