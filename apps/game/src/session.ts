import { useSyncExternalStore } from 'react';
import { AGENCY_LOST, AI_TUNE, callVerdict, choose, cloneWorld, createWorld, famContent, goalOf, judge, purchase, step } from '@lr/sim-core';
import type { LogEntry, PrepId, RunConfig, Verdict, World } from '@lr/sim-core';
import { ALERT_NAME, OUTCOME_NAME, content, eventText, formatLog, phaseName } from '@lr/content';
import type { RewardLine } from '@lr/meta';
import { availablePrep, familyStages, frontierStage, knowledge, loadCodex, recordRun, rememberChoice, stageUnlocked } from './codex';
import type { RunRecord } from './codex';
import { sfx, stinger } from './audio';
import { getMeta, grantDestroy, isForfeit, newRunId } from './metaStore';

/**
 * 시뮬레이션 세션. 시뮬레이션 상태(World)는 코어가 제자리에서 바꾸므로,
 * 화면은 version 숫자를 구독해 다시 그린다.
 */
export type Screen = 'setup' | 'play' | 'result' | 'defense';
/** 시작 화면에서 고르는 모드: 멸망 설계(리허설) · 살아남기(진짜 지구) */
export type Mode = 'destroy' | 'survive';
/** 두 플레이 모드와 홈에서 열 수 있는 장착·보급·상점 화면. */
export type Tab = Mode | 'supply' | 'armory' | 'shop';
export type HubPage = 'home' | Exclude<Tab, Mode>;
export type LobbyPage = 'entry' | 'home' | 'categories' | 'stages' | 'utility';
type LobbyLocation = { page: LobbyPage; tab: Tab };

export interface Checkpoint {
  tick: number;
  label: string;
  world: World;
}

export interface Session {
  screen: Screen;
  mode: Mode;
  tab: Tab;
  lobbyPage: LobbyPage;
  cfg: RunConfig;
  world: World | null;
  verdict: Verdict | null;
  speed: 1 | 2 | 3;
  paused: boolean;
  autoPause: boolean;
  /** 자동 정지의 이유 (화면 상단에 한 줄로 보인다) */
  pauseNote: string;
  /** 같은 자리에 잠깐 띄우는 한 줄 (터치 화면에서 경보 칸을 누르면 그 풀이). 판은 멈추지 않는다 */
  notice: string;
  /** 스테이지 목표에 닿은 것을 이미 알렸나 (판마다 한 번) */
  goalSeen: boolean;
  /** 목표 달성 알림이 떠 있다: 알림에 「판정 받기」 단추를 함께 보인다 */
  goalOffer: boolean;
  checkpoints: Checkpoint[];
  tokens: number;
  selected: string | null;
  view: 'globe' | 'system';
  graphOpen: boolean;
  focusNode: string | null;
  /** 이번 판에서 도감에 처음 오른 취약점 */
  fresh: string[];
  /** 이번 판의 기록 갱신 (결과 화면) */
  record: RunRecord | null;
  /** 이번 판의 번호 (보상을 판마다 한 번만 주는 데 쓴다) */
  runId: string;
  /** 이번 판에 받은 보상 (결과 화면). 받을 것이 없었으면 빈 목록 */
  rewards: RewardLine[] | null;
  error: string;
}

/**
 * 배속별 초당 틱 수 (1틱 = 하루).
 * 1배속은 하루에 1초 — 지구를 보며 다음 수를 궁리할 시간이 있어야 한다.
 * 기다리는 구간은 2·3배속으로 넘긴다. (시뮬레이션 날짜 기준의 밸런스와는 무관하다)
 */
const RATES = [0, 1, 3, 10];
const MAX_CHECKPOINTS = 10;

/** 처음 고른 상태: 지난번 고른 스테이지, 처음이면 반역 1 (가장 궁금해할 갈래) · 방심한 세계 */
function initialConfig(): RunConfig {
  const last = loadCodex().last;
  const st = content.stages.find((s) => s.id === (last?.stage ?? 'ai-1')) ?? content.stages[0];
  return stageConfig({ seed: 2031, prep: last?.prep ?? 'complacent', originId: st.origin, startRegion: st.region, family: st.family, stage: st.id });
}

/** 시작 화면 이외의 진입점(다시 하기·다음 스테이지·지난 선택)에도 같은 열림 규칙을 적용한다. */
function stageConfig(cfg: RunConfig): RunConfig {
  if (!cfg.stage) return cfg;
  const requested = content.stages.find(s => s.id === cfg.stage);
  const stage = requested ?? frontierStage(cfg.family ?? 'ai') ?? content.stages[0];
  return { ...cfg, family: stage.family, stage: stage.id, originId: stage.origin, startRegion: stage.region, prep: availablePrep(stage.id, cfg.prep) };
}

export const S: Session = {
  screen: 'setup',
  mode: 'destroy',
  tab: 'destroy',
  lobbyPage: 'entry',
  cfg: initialConfig(),
  world: null,
  verdict: null,
  speed: 1,
  paused: true,
  autoPause: true,
  pauseNote: '',
  notice: '',
  goalSeen: false,
  goalOffer: false,
  checkpoints: [],
  tokens: 0,
  selected: null,
  view: 'globe',
  graphOpen: false,
  focusNode: null,
  fresh: [],
  record: null,
  runId: '',
  rewards: null,
  error: '',
};

let version = 0;
const listeners = new Set<() => void>();
/** 화면이 다시 그려지기 전에 먼저 불리는 감시자 (튜토리얼이 단계 조건을 확인한다) */
const watchers = new Set<() => void>();

function emit(): void {
  for (const w of watchers) w();
  version++;
  for (const l of listeners) l();
}

export function watch(fn: () => void): void {
  watchers.add(fn);
}

/** 세션 밖의 상태(튜토리얼 단계 등)가 바뀌었을 때 화면을 다시 그리게 한다. */
export function touch(): void {
  emit();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** 세션을 구독한다. 돌려주는 숫자는 바뀔 때마다 오르는 판 번호다. */
export function useSession(): number {
  return useSyncExternalStore(subscribe, () => version);
}

/**
 * 되감기 목록에 지금의 세계를 남긴다. 앞 줄에 묶으면 이름만 덧붙고 그 줄의 세계(앞 줄을 남길 때의 세계)는 그대로다.
 *  - 'day'   같은 날 남긴 줄에만 묶는다 (같은 걸음에서 일어난 일이다). 경보 · 국면 · 사건 · 목표 달성:
 *            며칠 앞의 줄에 묶으면 그 줄로 되감을 때 그 일이 일어나기 전의 세계가 돌아온다
 *  - 'near'  20일 안의 앞 줄에 묶는다. 정기 기록 (그사이 큰일이 없었으니 앞 줄의 세계로 충분하다)
 *  - 'own'   묶지 않는다. 산 결행이 들키거나 사건에 답해 오른 경보: 같은 날의 앞 줄은 사거나 고르기 전의 세계다
 */
function checkpoint(label: string, mode: 'day' | 'near' | 'own' = 'day'): void {
  if (!S.world) return;
  const last = S.checkpoints[S.checkpoints.length - 1];
  const span = mode === 'near' ? 20 : mode === 'day' ? 1 : 0;
  if (last && last.tick > 0 && S.world.tick - last.tick < span) {
    last.label = `${last.label} · ${label}`;
    return;
  }
  S.checkpoints.push({ tick: S.world.tick, label, world: cloneWorld(S.world) });
  // 시작 시점은 남기고, 가장 오래된 것부터 버린다
  if (S.checkpoints.length > MAX_CHECKPOINTS) S.checkpoints.splice(1, 1);
}

export function setMode(mode: Mode): void {
  openCategories(mode);
}

const lobbyTrail: LobbyLocation[] = [];

function showLobby(page: LobbyPage, tab: Tab): void {
  S.lobbyPage = page;
  S.tab = tab;
  if (tab === 'destroy' || tab === 'survive') S.mode = tab;
  S.screen = 'setup';
  emit();
}

function visitLobby(page: LobbyPage, tab: Tab): void {
  if (S.screen === 'setup' && S.lobbyPage === page && S.tab === tab) return;
  lobbyTrail.push({ page: S.lobbyPage, tab: S.tab });
  showLobby(page, tab);
}

export function enterLobby(): void {
  lobbyTrail.length = 0;
  showLobby('home', S.mode);
}

/** Primary pages are neighbours. Retracing a swipe unwinds the same back path. */
export function openHub(page: HubPage): void {
  if (page === 'home') { enterLobby(); return; }
  const previous = lobbyTrail[lobbyTrail.length - 1];
  if (previous?.page === 'utility' && previous.tab === page) { backInLobby(); return; }
  visitLobby('utility', page);
}

export function openCategories(mode: Mode): void {
  visitLobby('categories', mode);
}

export function openStages(mode: Mode): void {
  visitLobby('stages', mode);
}

export function backInLobby(): boolean {
  const previous = lobbyTrail.pop();
  if (!previous) {
    if (S.lobbyPage === 'entry' || S.lobbyPage === 'home') return false;
    enterLobby();
    return true;
  }
  showLobby(previous.page, previous.tab);
  return true;
}

/** 장비 관리·보급에서 쓰는 바로가기. 돌아가면 이 단추를 눌렀던 화면이다. */
export function setTab(tab: Tab): void {
  if (tab === 'destroy' || tab === 'survive') openStages(tab);
  else visitLobby('utility', tab);
}

export function setScreen(screen: Screen): void {
  S.screen = screen;
  emit();
}

export function setConfig(patch: Partial<RunConfig>): void {
  S.cfg = stageConfig({ ...S.cfg, ...patch });
  const origin = famContent(content, S.cfg.family ?? 'bio').origins.find((o) => o.id === S.cfg.originId);
  const region = content.regions.find((r) => r.id === S.cfg.startRegion);
  if (origin && region && region.science < origin.minScience) {
    const ok = content.regions.find((r) => r.science >= origin.minScience);
    if (ok) S.cfg.startRegion = ok.id;
  }
  if (S.cfg.stage && (patch.prep || patch.stage)) rememberChoice(S.cfg.family ?? 'bio', S.cfg.stage, S.cfg.prep);
  emit();
}

/** 스테이지를 고른다 (갈래·발원·출발 권역이 스테이지를 따라간다) */
export function selectStage(id: string): void {
  const st = content.stages.find((s) => s.id === id);
  if (!st) return;
  S.cfg = stageConfig({ ...S.cfg, stage: st.id });
  S.error = '';
  rememberChoice(st.family, st.id, S.cfg.prep);
  emit();
}

export function startRun(): void {
  // Capture legacy first clears before this run can write a new stage record.
  getMeta();
  loadCodex(true);
  S.cfg = stageConfig(S.cfg);
  if (S.cfg.stage && !stageUnlocked(S.cfg.stage)) {
    S.error = '앞 스테이지의 목표를 달성하면 시작할 수 있습니다.';
    emit();
    return;
  }
  if (S.cfg.stage) rememberChoice(S.cfg.family ?? 'bio', S.cfg.stage, S.cfg.prep);
  try {
    S.world = createWorld(content, S.cfg);
  } catch (e) {
    S.error = e instanceof Error ? e.message : String(e);
    emit();
    return;
  }
  S.error = '';
  S.verdict = null;
  S.checkpoints = [];
  checkpoint('시작');
  S.tokens = content.preps[S.cfg.prep].tokens;
  S.paused = true;
  S.pauseNote = '';
  clearNotice();
  S.goalSeen = false;
  S.goalOffer = false;
  S.selected = null;
  S.view = 'globe';
  S.graphOpen = false;
  S.focusNode = null;
  S.fresh = [];
  S.record = null;
  S.runId = newRunId('des');
  S.rewards = null;
  S.screen = 'play';
  emit();
}

function finish(): void {
  if (!S.world || S.verdict) return;
  S.verdict = judge(S.world, content);
  S.record = recordRun(S.world, S.verdict);
  S.fresh = S.record.fresh;
  // 성장 보상: 판마다 한 번 (같은 runId 는 성장 체계가 두 번 주지 않는다).
  // 같은 판을 다시 끝내면 빈 줄이 오므로, 그때는 이미 받은 목록을 그대로 보인다.
  // 판정을 요청해 D 등급으로 끝낸 판은 판 보상 없이 도감 보상만 받는다 (결과 화면이 까닭을 적는다)
  const stage = S.world.cfg.stage;
  const got = stage
    ? grantDestroy(
        {
          stageId: stage,
          elapsedDays: S.world.tick,
          cardsChosen: S.world.owned.length - 1,
          prep: S.world.cfg.prep,
          band: S.verdict.band,
          cleared: S.verdict.cleared,
          found: knowledge().found.length,
          runId: S.runId,
        },
        isForfeit(S.verdict),
      )
    : null;
  S.rewards = got && got.length === 0 && S.rewards ? S.rewards : got;
  S.paused = true;
  S.graphOpen = false;
  S.screen = 'result';
}

/** 새로 쌓인 일지에 맞춰 소리를 낸다 (한 번에 너무 많이 울리지 않게 종류마다 한 번) */
function cue(entries: LogEntry[]): void {
  const kinds = new Set(entries.map((e) => e.kind));
  if (kinds.has('strike')) sfx('strike');
  else if (kinds.has('discovery')) sfx('discover');
  else if (kinds.has('node')) sfx('buy', { gain: 0.6 });
}

/** 오늘(w.tick) 일지에 오른 줄 가운데 code 가 맞는 것 (없으면 undefined) */
function loggedToday(w: World, code: string): LogEntry | undefined {
  for (let k = w.log.length - 1; k >= 0 && w.log[k].t === w.tick; k--) if (w.log[k].code === code) return w.log[k];
  return undefined;
}

/**
 * 스테이지 목표에 닿았나 (판정과 같은 기준). 닿았으면 그 판정, 아니면 null.
 * 꼭대기 목표(멸종 · 영구 종속)는 닿는 순간 판이 저절로 끝나므로 따로 알리지 않는다.
 */
function goalReached(w: World): Verdict | null {
  if (!w.cfg.stage) return null;
  const goal = goalOf(w, content);
  if (goal === 'extinction' || goal === 'subjugation') return null;
  const v = judge(w, content);
  return v.cleared ? v : null;
}

/**
 * 반역의 결행 스테이지에서 통제력이 깊이 꺾인 날(25% · 12% 이정표)의 경고: 이대로 영구 종속으로 끝나면 목표 달성이 아니다.
 * 50% 이정표 줄에도 trap 표시가 붙지만 그 줄에는 경고가 없으므로 25% 이정표부터. 목표에 이미 닿았으면 알릴 것이 없다
 */
function trapWarning(w: World): LogEntry | undefined {
  if (S.goalSeen) return undefined;
  const line = loggedToday(w, 'aiAgency');
  if (!line || Number(line.args.trap ?? 0) !== 1 || Number(line.args.pct ?? 100) > 25) return undefined;
  return line;
}

/** 통제력 경고를 정지 알림(합니다체 문장)에 이어 적을 때의 문장. 따로 띄울 때는 일지 줄 그대로 쓴다 */
function trapSentence(line: LogEntry): string {
  const pct = Number(line.args.pct);
  const head = `인류의 통제력이 ${pct}% 아래로 떨어졌습니다.`;
  if (pct <= Math.round(AGENCY_LOST * 100)) {
    return `${head} 이 상태가 ${Number(line.args.days ?? AI_TUNE.lowDays)}일 이어지면 영구 종속으로 끝나는데, 목표 달성으로 치지 않습니다.`;
  }
  return `${head} 이대로 영구 종속으로 끝나면 목표 달성으로 치지 않습니다.`;
}

/** 목표 달성 알림의 한 줄. 반역은 한 번 닿은 목표가 남고, 다른 갈래는 판정을 받을 때의 결말로 잰다 */
function goalNote(w: World, v: Verdict): string {
  if (w.cfg.family === 'ai') {
    const line = loggedToday(w, 'aiGoal');
    const head = line ? formatLog(content, line, 'ai') : `목표 달성 — ${OUTCOME_NAME[v.outcome]}`;
    return `${head}. 이어 가도 성공은 그대로입니다.`;
  }
  return `목표 달성 — ${OUTCOME_NAME[v.outcome]}. 지금 판정을 받으면 성공으로 기록됩니다.`;
}

/** n 틱 진행. 경보 격상·국면 전환 때 체크포인트를 남기고, 설정에 따라 멈춘다. */
export function advance(n: number): void {
  const w = S.world;
  if (!w) return;
  const log0 = w.log.length;
  for (let i = 0; i < n; i++) {
    if (w.ended || w.event) break;
    const alert = w.alert;
    const phase = w.phase;
    step(w, content);
    const trap = trapWarning(w);
    if (w.event) {
      // 선택 사건: 판이 멈추고 묻는다. 고르기 전의 순간으로 되감을 수 있게 남겨 둔다
      checkpoint(eventText(content, w, w.event).title);
      sfx('turn');
      // 같은 날의 통제력 경고는 사건 카드에 가려지므로 답한 뒤에 띄운다
      if (trap) pendingNotice = formatLog(content, trap, 'ai');
      break;
    }
    let stop = '';
    if (w.alert > alert) {
      sfx('alert');
      // 체크포인트와 정지는 그 단계에 처음 닿은 날만 (경보가 내려갔다 다시 오를 때마다 멈추지 않게)
      if (w.alertAt[w.alert] === w.tick) {
        checkpoint(`경보 ${ALERT_NAME[w.alert]}`);
        // 역병이 처음 경계에 닿은 날은 국경 통제가 시작된다 (일지의 그 줄은 같은 날의 프로젝트 소식에 가려진다)
        const why = loggedToday(w, 'bioBorders') ? '국경 통제로 하늘길부터 좁아집니다' : '인류 대응이 바뀝니다';
        stop = `경보 격상 — ${ALERT_NAME[w.alert]}. ${why}.`;
      }
    }
    if (w.phase !== phase) {
      sfx('phase');
      const pn = phaseName(w.cfg.family, w.phase);
      checkpoint(pn);
      stop = `국면 전환 — ${pn}.`;
    }
    if (w.tick % 180 === 0) checkpoint('정기 기록', 'near');
    if (w.ended) {
      finish();
      break;
    }
    // 스테이지 목표에 처음 닿은 날: 판을 세우고 판정을 권한다 (판마다 한 번. 자동 정지를 끈 사람에게는 알림만)
    if (!S.goalSeen) {
      const v = goalReached(w);
      if (v) {
        S.goalSeen = true;
        sfx('win');
        checkpoint('목표 달성');
        const note = goalNote(w, v);
        if (S.autoPause) {
          S.paused = true;
          S.pauseNote = note;
          S.goalOffer = true;
          break;
        }
        showNotice(note);
        continue;
      }
    }
    // 첫 봉쇄 해제는 판을 세우지 않고 알림 자리에 잠깐 띄운다 (휴대폰 세로에서는 소식 줄이 접혀 있다).
    // 같은 날 자동 정지가 걸리면 정지 알림이 먼저다
    const lift = stop && S.autoPause ? undefined : loggedToday(w, 'bioLift');
    if (lift) showNotice(formatLog(content, lift, w.cfg.family));
    if (stop && S.autoPause) {
      S.paused = true;
      // 통제력 경고가 같은 날이면 정지 알림에 문장으로 이어 적는다 (잠깐 띄우는 알림은 정지 알림 아래 작은 줄로 4초만 보인다)
      S.pauseNote = trap ? `${stop} ${trapSentence(trap)}` : stop;
      break;
    }
    if (trap) showNotice(formatLog(content, trap, 'ai'));
  }
  if (w.log.length > log0) cue(w.log.slice(log0));
  emit();
}

/** 선택 사건에 답한다 */
export function answer(choiceId: string): void {
  const w = S.world;
  if (!w || !w.event) return;
  const log0 = w.log.length;
  const alert = w.alert;
  const phase = w.phase;
  if (!choose(w, content, choiceId)) {
    sfx('deny');
    return;
  }
  // 답이 그 자리에서 경보를 올리면(역병의 첫 보고) 경보 격상 때처럼 소리와 체크포인트를 남긴다.
  // 판은 사건 카드로 이미 멈춰 있었으니 다시 세우지 않는다. 같은 날의 사건 줄은 고르기 전의 세계라
  // 답한 뒤의 첫 줄은 따로 남기고, 둘째 줄(경보와 국면이 함께 바뀐 날)은 그 줄에 묶는다
  let after: 'own' | 'day' = 'own';
  if (w.alert > alert) {
    sfx('alert');
    checkpoint(`경보 ${ALERT_NAME[w.alert]}`, after);
    after = 'day';
  } else {
    sfx('confirm');
  }
  if (w.phase !== phase) {
    sfx('phase');
    checkpoint(phaseName(w.cfg.family, w.phase), after);
  }
  if (w.log.length > log0) cue(w.log.slice(log0));
  // 사건 카드에 가려 미뤄 둔 알림이 있으면 이제 띄운다
  flushNotice();
  emit();
}

export function togglePause(): void {
  if (!S.world || S.world.ended) return;
  S.paused = !S.paused;
  if (!S.paused) {
    S.pauseNote = '';
    S.goalOffer = false;
  }
  emit();
}

let noticeTimer: ReturnType<typeof setTimeout> | undefined;
const NOTICE_MS = 4000;

/** 설계 화면이나 사건 카드에 가려 보이지 않을 알림: 화면을 닫거나 사건에 답한 뒤에 띄운다 */
let pendingNotice = '';

/** 미뤄 둔 알림을 이제 보일 수 있으면 띄운다 (띄웠으면 true) */
function flushNotice(): boolean {
  if (!pendingNotice || S.graphOpen || S.world?.event) return false;
  const text = pendingNotice;
  pendingNotice = '';
  showNotice(text);
  return true;
}

/** 알림 자리에 한 줄을 잠깐 띄운다 (자동 정지 알림이 있으면 그 위에 잠시 덮인다) */
export function showNotice(text: string): void {
  clearTimeout(noticeTimer);
  S.notice = text;
  emit();
  noticeTimer = setTimeout(() => {
    S.notice = '';
    emit();
  }, NOTICE_MS);
}

/** 띄워 둔 한 줄을 바로 거둔다 (새 판이나 시작 화면에 지난 판의 알림이 남지 않게) */
function clearNotice(): void {
  clearTimeout(noticeTimer);
  S.notice = '';
  pendingNotice = '';
}

export function setSpeed(v: 1 | 2 | 3): void {
  S.speed = v;
  if (S.world && !S.world.ended) {
    S.paused = false;
    S.pauseNote = '';
    S.goalOffer = false;
  }
  emit();
}

export function setAutoPause(on: boolean): void {
  S.autoPause = on;
  emit();
}

/** 산 결행이 그 자리에서 들켰을 때 일지에 오르는 줄 (가짜 경보 발각 · 합성 주문 적발 · 결행 발각) */
const CAUGHT_ON_BUY = new Set(['aiNukeCaught', 'aiPlagueCaught', 'aiArmedFound']);

export function buy(id: string): boolean {
  const w = S.world;
  if (!w) return false;
  const log0 = w.log.length;
  const alert = w.alert;
  const ok = purchase(w, content, id);
  if (ok) {
    // 산 결행이 그 자리에서 들키면 경보가 뛴다: 경보 격상 때처럼 소리와 체크포인트를 남기고,
    // 무엇을 잃었는지 알린다 (휴대폰에서는 소식 줄이 접혀 있어 경보 칸만 바뀌면 모르고 지나간다)
    if (w.alert > alert) {
      sfx('alert');
      // 앞 줄에 묶지 않는다. 같은 날(정기 기록 · 경보로 멈춘 날)의 줄이라도 그 줄은 사기 전의 세계다
      if (w.alertAt[w.alert] === w.tick) checkpoint(`경보 ${ALERT_NAME[w.alert]}`, 'own');
    }
    const caught = w.log.slice(log0).find((e) => CAUGHT_ON_BUY.has(e.code));
    if (caught) {
      const note = formatLog(content, caught, w.cfg.family);
      // 설계 화면을 닫으면 정지 알림으로 읽는다. 목표 달성 제안이 떠 있으면 그 아래에 잠깐 띄운다
      if (S.autoPause && !S.goalOffer) {
        S.paused = true;
        S.pauseNote = note;
      } else if (S.graphOpen) pendingNotice = note;
      else showNotice(note);
    }
  }
  emit();
  return ok;
}

export function requestVerdict(): void {
  if (!S.world || S.world.ended) return;
  callVerdict(S.world);
  finish();
  emit();
}

/** 분기 토큰을 써서 체크포인트로 되감는다. 그 뒤의 체크포인트는 사라진다. */
export function rewind(index: number): void {
  const cp = S.checkpoints[index];
  if (!cp || S.tokens <= 0 || !S.world || S.world.ended) return;
  if (cp.tick >= S.world.tick) return;
  S.tokens--;
  const used = S.world.rewinds + 1;
  S.world = cloneWorld(cp.world);
  // 되감기는 점수에서 덜어 낸다 (되감은 시점의 세계에는 아직 그 횟수가 없다)
  S.world.rewinds = used;
  S.world.log.push({ t: S.world.tick, kind: 'info', code: 'rewind', args: { tick: cp.tick } });
  S.checkpoints = S.checkpoints.slice(0, index + 1);
  // 목표에 닿기 전으로 되감았으면 다시 닿을 때 또 알린다
  S.goalSeen = !!goalReached(S.world);
  S.goalOffer = false;
  // 되감기 전의 세계에서 미뤄 둔 알림은 버린다
  pendingNotice = '';
  S.paused = true;
  S.pauseNote = `D+${cp.tick} 시점으로 되감았습니다.`;
  emit();
}

export function selectRegion(id: string | null): void {
  S.selected = id;
  emit();
}

export function setView(v: 'globe' | 'system'): void {
  S.view = v;
  emit();
}

export function openGraph(nodeId?: string): void {
  S.graphOpen = true;
  if (nodeId) S.focusNode = nodeId;
  emit();
}

export function closeGraph(): void {
  S.graphOpen = false;
  if (flushNotice()) return;
  emit();
}

export function focusNode(id: string | null): void {
  S.focusNode = id;
  emit();
}

export function toSetup(): void {
  S.screen = 'setup';
  S.world = null;
  S.verdict = null;
  S.rewards = null;
  S.paused = true;
  clearNotice();
  emit();
}

/** 한 판 더: 같은 설정, 다음 시드 */
export function again(): void {
  S.cfg = { ...S.cfg, seed: S.cfg.seed + 1 };
  startRun();
}

/** 다음 스테이지에서 열려 있는 범위 안에 원래 준비도를 맞춘다. */
export function nextStage(): void {
  const cur = content.stages.find((s) => s.id === S.cfg.stage);
  if (!cur) return;
  const nxt = familyStages(cur.family).find((s) => s.order === cur.order + 1);
  if (!nxt || !stageUnlocked(nxt.id)) return;
  selectStage(nxt.id);
  startRun();
}

/** 결과에서 방금 열린 준비도로 같은 스테이지를 다시 연다. */
export function nextDifficulty(): void {
  const prep = S.record?.unlockedPrep;
  const cfg = S.world?.cfg;
  if (!cfg?.stage || !prep || !stageUnlocked(cfg.stage) || availablePrep(cfg.stage, prep) !== prep) return;
  S.cfg = stageConfig({ ...cfg, prep, seed: cfg.seed + 1 });
  startRun();
}

/** 결과가 나오는 순간의 음 (결과 화면이 점수를 세기 전에) */
export function resultStinger(v: Verdict): void {
  stinger(v.cleared ? 'good' : v.outcome === 'contained' ? 'bad' : 'grim');
}

export function setPrep(prep: PrepId): void {
  setConfig({ prep });
}

// ───────── 게임 루프 ─────────

let last = 0;
let acc = 0;

function frame(ts: number): void {
  const w = S.world;
  if (S.screen === 'play' && w && !S.paused && !w.ended && !S.graphOpen) {
    const dt = Math.min(0.1, (ts - last) / 1000);
    acc += dt * RATES[S.speed];
    const n = Math.min(Math.floor(acc), 6);
    if (n > 0) {
      acc -= Math.floor(acc);
      advance(n);
    }
  } else {
    acc = 0;
  }
  last = ts;
  requestAnimationFrame(frame);
}

if (typeof requestAnimationFrame === 'function') requestAnimationFrame(frame);

// 개발용 손잡이: 브라우저 콘솔에서 상태를 들여다보고 틱을 넘길 수 있다 (배포 빌드에는 넣지 않는다)
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__lr = { S, advance, buy, startRun, setConfig, requestVerdict, rewind, selectStage, answer, setScreen, setTab };
}
