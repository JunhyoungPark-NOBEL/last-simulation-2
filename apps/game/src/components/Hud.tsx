import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { PILLAR_IDS, T, alive } from '@lr/sim-core';
import type { Content, World } from '@lr/sim-core';
import { ALERT_NAME, GRADE_NAME, LAYER_NAME, PHASE_NAME, PILLAR_NAME, formatLog } from '@lr/content';
import { dateOf, dayOf, pct, pctFine, people } from '../fmt';
import type { Checkpoint } from '../session';
import { LEVEL_NAME, Settings, setLevel, setTheme } from '../settings';
import type { Level } from '../settings';
import { nodeState } from './CausalGraph';
import { Icon } from './Icons';

/*
 * 플레이 화면의 HUD. 지구가 화면 전체를 쓰고, 나머지는 그 위에 얹힌다.
 * 늘 보이는 것은 숫자 몇 개와 큰 버튼 셋뿐이고, 자세한 내용은 눌렀을 때만 연다.
 */

// ───────── 공용: 서랍 ─────────

export function Sheet({
  title,
  side = 'right',
  onClose,
  children,
}: {
  title: string;
  side?: 'right' | 'left' | 'center';
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="scrim" onClick={onClose}>
      <section className={`sheet sheet-${side}`} role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="닫기">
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
          어두운
        </button>
        <button className={light ? 'on' : ''} aria-pressed={light} onClick={() => setTheme('light')}>
          밝은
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
      <button className="icon-btn" onClick={p.onMenu} aria-label="메뉴">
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
              {formatLog(p.content, last)}
            </span>
          </>
        ) : (
          <span className="ticker-text dim">관측 일지</span>
        )}
      </button>
      <button className="icon-btn with-badge" onClick={p.onRewind} disabled={p.tokens <= 0} title="되감기 (분기 토큰)" aria-label={`되감기, 분기 토큰 ${p.tokens}개`}>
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

export function StatusChips({ world, content }: { world: World; content: Content }) {
  const origin = content.bio.origins.find((o) => o.id === world.cfg.originId);
  const ex = world.stats.exhaustion;
  return (
    <div className="hud-status">
      <div
        className={`chip-card alert a${world.alert}`}
        title={`노출 ${world.exposure.toFixed(0)} / 100. 드러난 환자와 사망이 노출을 올리고, 노출이 경보 단계를 정합니다.`}
      >
        <small>경보</small>
        <b>{ALERT_NAME[world.alert]}</b>
        <span className="pips">
          {[1, 2, 3, 4].map((i) => (
            <i key={i} className={world.alert >= i ? 'on' : ''} />
          ))}
        </span>
      </div>
      {origin && (
        <div className="chip-card goal" title={`${PHASE_NAME[world.phase]} · 이 시나리오의 목표 등급`}>
          <small>목표</small>
          <b>
            {origin.goal} <span>{GRADE_NAME[origin.goal]}</span>
          </b>
        </div>
      )}
      {ex < 0.85 && (
        <div className="chip-card warn" title="숙주 소진: 숙주를 빨리, 눈에 띄게 쓰러뜨리는 병은 전파력이 깎입니다.">
          <small>숙주 소진</small>
          <b>×{ex.toFixed(2)}</b>
        </div>
      )}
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

function humanityHeadline(w: World, c: Content): { label: string; frac: number } {
  const name = (id: string): string => c.bio.projects.find((d) => d.id === id)?.name ?? id;
  if (w.hum.vaccine) {
    let v = 0;
    let n = 0;
    for (const r of w.regions) {
      v += r.V;
      n += alive(r);
    }
    const frac = n > 0 ? v / n : 0;
    return { label: `접종 ${Math.round(frac * 100)}%`, frac };
  }
  const vac = w.projects.find((p) => p.id === 'vaccine');
  if (vac && vac.status === 'active') {
    const frac = Math.max(0, Math.min(1, vac.progress / vac.need));
    return { label: `백신 ${Math.round(frac * 100)}%`, frac };
  }
  const act = w.projects.find((p) => p.status === 'active');
  if (act) {
    const frac = Math.max(0, Math.min(1, act.progress / act.need));
    return { label: `${name(act.id)} ${Math.round(frac * 100)}%`, frac };
  }
  return { label: w.alert === 0 ? '아직 모름' : '대기', frac: 0 };
}

interface BottomProps {
  world: World;
  content: Content;
  onGraph: () => void;
  onHumanity: () => void;
}

export function BottomHud({ world, content, onGraph, onHumanity }: BottomProps) {
  const s = world.stats;
  let buyable = 0;
  for (const n of content.bio.nodes) if (nodeState(world, content, n).state === 'open') buyable++;
  const hum = humanityHeadline(world, content);
  const deadF = Math.max(0, Math.min(1, s.dead / s.pop0));
  const actF = s.active >= 1 ? Math.max(0.004, Math.min(1 - deadF, s.active / s.pop0)) : 0;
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

      <div className="hud-world">
        <div
          className="world-bar"
          title={`누적 감염 ${people(s.cumInf)} · 사망 ${pctFine(deadF)} · 문명 지수 ${s.civ.toFixed(0)}`}
          role="img"
          aria-label={`세계 인구 가운데 사망 ${pctFine(deadF)}, 감염 중 ${pctFine(s.active / s.pop0)}`}
        >
          <span className="seg dead" style={{ width: `${deadF * 100}%` }} />
          <span className="seg inf" style={{ width: `${actF * 100}%` }} />
        </div>
        <div className="world-nums">
          <span className="wn inf">
            <small>감염 중</small>
            <b>{people(s.active)}</b>
          </span>
          <span className="wn dead">
            <small>사망</small>
            <b>{people(s.dead)}</b>
          </span>
          <span className="wn pop">
            <small>인구</small>
            <b>{people(s.alive)}</b>
          </span>
          <span className={`wn civ${s.civ < 40 ? ' low' : ''}`} title="일곱 기둥으로 본 세계 문명의 건전성">
            <small>문명</small>
            <b>{s.civ.toFixed(0)}</b>
          </span>
        </div>
      </div>

      <button className="hud-main humanity" onClick={onHumanity} title="인류의 대응">
        <span className="hud-main-text right">
          <small>인류 대응</small>
          <b>{hum.label}</b>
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
  if (w.owned.length === 1 && w.tick < 40) return '첫 특성을 고르세요. 「호흡기 전파」는 퍼지는 힘, 「감기로 위장」은 숨는 힘입니다.';
  if (w.stats.exhaustion < 0.85) return '눈에 띄게 죽이는 병은 스스로 길을 끊습니다. 「서서히 악화」가 그 손해를 줄입니다.';
  if (w.phase === 4) return '남은 것은 흩어진 생존자와 피난처. 마지막 1%가 가장 어렵습니다.';
  if (w.phase === 3) return '기둥이 서로를 끌어내립니다. 「기둥」 보기에서 번지는 방향을 확인하세요.';
  if (w.hum.vaccine) return '접종이 시작됐습니다. 물류·정보가 약한 권역은 느립니다.';
  if (w.alert >= 2) return '백신 개발이 시작됐습니다. 「인류 대응」에서 남은 날을 확인하세요.';
  if (w.alert === 1) return '누군가 눈치챘습니다. 원인 규명이 끝나면 위장은 통하지 않습니다.';
  if (w.stats.active > 1000) return '아직 아무도 모릅니다. 들키기 전에 멀리 갈수록 통찰이 쌓입니다.';
  return '통찰은 새 취약점을 발견할 때 쌓입니다. 새 권역에 닿는 것부터.';
}

export function Advisor({ world }: { world: World }) {
  const text = hint(world);
  const [closed, setClosed] = useState('');
  if (closed === text) return null;
  return (
    <div className="advisor" role="status">
      <b>카산드라</b>
      <span>{text}</span>
      <button className="icon-btn small" onClick={() => setClosed(text)} aria-label="길잡이 닫기">
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}

// ───────── 자동 정지 알림 ─────────

export function PauseToast({ note, onResume }: { note: string; onResume: () => void }) {
  if (!note) return null;
  return (
    <div className="toast" role="status">
      <span>{note}</span>
      <button className="btn small" onClick={onResume}>
        <Icon name="play" size={14} /> 계속
      </button>
    </div>
  );
}

// ───────── 권역 카드 ─────────

export function RegionCard({ world, content, id, onClose }: { world: World; content: Content; id: string; onClose: () => void }) {
  const [more, setMore] = useState(false);
  const i = content.regions.findIndex((d) => d.id === id);
  if (i < 0) return null;
  const d = content.regions[i];
  const r = world.regions[i];
  const N = alive(r);
  const dead = r.deadDisease + r.deadCollapse;
  const income = d.income === 'high' ? '고소득' : d.income === 'mid' ? '중소득' : '저소득';
  const climate = { cold: '한랭', temperate: '온대', arid: '건조', tropical: '열대' }[d.climate];
  const act = r.E + r.I;
  return (
    <aside className={`region-card${r.collapsed ? ' down' : ''}`}>
      <header>
        <div>
          <h3>{d.name}</h3>
          <span className="tags">
            {income} · {climate}
            {r.collapsed ? ' · 붕괴' : ''}
          </span>
        </div>
        <button className="icon-btn small" onClick={onClose} aria-label="닫기">
          <Icon name="close" size={16} />
        </button>
      </header>
      <div className="rc-nums">
        <span className="wn inf">
          <small>감염 중</small>
          <b>{people(act)}</b>
        </span>
        <span className="wn dead">
          <small>사망</small>
          <b>{people(dead)}</b>
        </span>
        <span className="wn pop">
          <small>인구</small>
          <b>{people(N)}</b>
        </span>
      </div>
      <div className="rc-pillars">
        {PILLAR_IDS.map((p) => {
          const v = r.pillars[p];
          const cls = v < T.pillar.collapse ? ' c2' : v < T.pillar.warn ? ' c1' : v < T.pillar.deficitFrom ? ' c0' : '';
          return (
            <div key={p} className={`pl${cls}`} title={`${PILLAR_NAME[p]} ${v.toFixed(0)} (기준 ${r.base[p].toFixed(0)})`}>
              <span className="pl-bar">
                <span className="pl-fill" style={{ height: `${Math.max(3, Math.min(100, v))}%` }} />
              </span>
              <span className="pl-name">{PILLAR_NAME[p]}</span>
            </div>
          );
        })}
      </div>
      {more && (
        <dl className="rc-more">
          <dt>누적 감염</dt>
          <dd>{pctFine(r.cumInf / r.pop0)}</dd>
          <dt>사망 원인</dt>
          <dd>
            병 {people(r.deadDisease)} · 붕괴 {people(r.deadCollapse)}
          </dd>
          <dt>거리두기</dt>
          <dd>
            {pct(r.distancing)} · 순응 {pct(r.compliance)}
          </dd>
          <dt>방역 피로</dt>
          <dd>{pct(r.fatigue)}</dd>
          <dt>국경 통제</dt>
          <dd>{pct(r.border)}</dd>
          <dt>의료 과부하</dt>
          <dd className={r.overload > 1 ? 'hot' : ''}>×{r.overload.toFixed(1)}</dd>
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
  const s = world.stats;
  let dist = 0;
  let comp = 0;
  let popSum = 0;
  let infectious = 0;
  for (const r of world.regions) {
    const N = alive(r);
    dist += r.distancing * N;
    comp += r.compliance * N;
    popSum += N;
    infectious += r.I;
  }
  const avg = (x: number): number => (popSum > 0 ? x / popSum : 0);
  const caught = infectious > 0 ? s.visCases / infectious : 0;
  return (
    <Sheet title="인류 대응" onClose={onClose}>
      <div className="tiles">
        <div className="tile" title="감염자 가운데 감시망에 드러난 비율">
          <small>예방 · 포착률</small>
          <b>{pctFine(caught)}</b>
        </div>
        <div className="tile" title={`거리두기 ${pct(avg(dist))} 가운데 실제로 지켜지는 정도`}>
          <small>대응 · 순응</small>
          <b>{pct(avg(comp))}</b>
        </div>
        <div className="tile" title="세계 교역망의 건전성">
          <small>회복력 · 교역</small>
          <b>{s.tradeHealth.toFixed(0)}</b>
        </div>
      </div>
      <div className="projects">
        {world.projects
          .filter((p) => p.status !== 'hidden')
          .map((p) => {
            const def = content.bio.projects.find((d) => d.id === p.id);
            if (!def) return null;
            const frac = Math.max(0, Math.min(1, p.progress / p.need));
            let note = '';
            if (p.status === 'done') note = `완료 ${dayOf(p.doneAt)}`;
            else if (p.status === 'blocked') note = '성립 불가';
            else if (p.status === 'active') note = p.rate > 0 ? `${Math.ceil((p.need - p.progress) / p.rate)}일 남음` : '자금 없음';
            else {
              const req = (def.requires ?? []).filter((id) => !world.projects.some((x) => x.id === id && x.status === 'done'));
              note = req.length > 0 ? `${content.bio.projects.find((d) => d.id === req[0])?.name ?? req[0]} 다음` : `경보 '${ALERT_NAME[def.minAlert]}'부터`;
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
            <span>{formatLog(content, e)}</span>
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
        분기 토큰 <b>{tokens}</b>개. 고른 시점으로 돌아가 다른 선택을 해 볼 수 있습니다.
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
  autoPause,
  onAutoPause,
  onVerdict,
  onQuit,
  onClose,
}: {
  autoPause: boolean;
  onAutoPause: (on: boolean) => void;
  onVerdict: () => void;
  onQuit: () => void;
  onClose: () => void;
}) {
  const [ask, setAsk] = useState<'verdict' | 'quit' | null>(null);
  return (
    <Sheet title="메뉴" side="center" onClose={onClose}>
      {ask ? (
        <>
          <p className="sheet-lead">
            {ask === 'verdict' ? '지금 상태로 판정을 받고 이 판을 끝냅니다.' : '이 판을 버리고 처음 화면으로 돌아갑니다.'}
          </p>
          <div className="sheet-foot">
            <button className="btn" onClick={() => setAsk(null)}>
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
              <i className="lg lg-glow" /> 붉은 번짐 = 감염이 도는 곳
            </li>
            <li>
              <i className="lg lg-arc" /> 바깥 호 = 문명 지수
            </li>
            <li>
              <i className="lg lg-dash" /> 점선 테 = 국경 통제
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
