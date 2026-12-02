import { applyVolume, Volume } from './audio';
import { touch } from './session';

/**
 * 기기에 남는 화면·소리 설정. 판의 결과에는 영향을 주지 않는다.
 * 화면 색은 <html data-theme> 로 전하고, 실제 색 값은 styles.css 의 변수가 정한다.
 * (첫 판과 같은 주소에 올라가도 섞이지 않도록 저장 이름 앞에 ls2 를 붙인다)
 */
export type Theme = 'dark' | 'light';
/** 소리 크기: 끔 · 작게 · 보통 · 크게 */
export type Level = 0 | 1 | 2 | 3;
export const LEVEL_NAME = ['끔', '작게', '보통', '크게'] as const;
const LEVEL_VOL = [0, 0.35, 0.7, 1];

const KEY = 'ls2.settings';
/** 브라우저 주소창·상태 표시줄에 쓰는 색 */
const BAR: Record<Theme, string> = { dark: '#07111f', light: '#f3efe6' };

export interface SettingsShape {
  theme: Theme;
  music: Level;
  sfx: Level;
  voice: Level;
}

export const Settings: SettingsShape = { theme: 'dark', music: 2, sfx: 2, voice: 2 };

/** Android 앱(Capacitor)에서만 있는 창구: 상태 표시줄의 글자색을 바꾼다 */
interface NativeBars {
  Capacitor?: { Plugins?: { SystemBars?: { setStyle?: (o: { style: 'DARK' | 'LIGHT' }) => Promise<void> } } };
}

function applyTheme(): void {
  document.documentElement.dataset.theme = Settings.theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', BAR[Settings.theme]);
  // 'DARK' = 어두운 바탕용(밝은 글자), 'LIGHT' = 밝은 바탕용(어두운 글자)
  try {
    const bars = (window as unknown as NativeBars).Capacitor?.Plugins?.SystemBars;
    void bars?.setStyle?.({ style: Settings.theme === 'light' ? 'LIGHT' : 'DARK' })?.catch(() => undefined);
  } catch {
    // 브라우저에서는 해당 없음
  }
}

function applySound(): void {
  Volume.music = LEVEL_VOL[Settings.music];
  Volume.sfx = LEVEL_VOL[Settings.sfx];
  Volume.voice = LEVEL_VOL[Settings.voice];
  applyVolume();
}

const isLevel = (v: unknown): v is Level => v === 0 || v === 1 || v === 2 || v === 3;

/** 앱을 띄울 때 한 번: 저장된 설정을 읽어 화면과 소리에 입힌다. */
export function initSettings(): void {
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as Partial<Record<keyof SettingsShape, unknown>>) : null;
    if (saved) {
      if (saved.theme === 'light' || saved.theme === 'dark') Settings.theme = saved.theme;
      if (isLevel(saved.music)) Settings.music = saved.music;
      if (isLevel(saved.sfx)) Settings.sfx = saved.sfx;
      if (isLevel(saved.voice)) Settings.voice = saved.voice;
    }
  } catch {
    // 저장소를 못 쓰는 환경에서는 기본값으로 둔다
  }
  applyTheme();
  applySound();
}

function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(Settings));
  } catch {
    // 저장하지 못해도 이번 실행 동안은 적용된다
  }
}

export function setTheme(theme: Theme): void {
  if (Settings.theme === theme) return;
  Settings.theme = theme;
  save();
  applyTheme();
  touch();
}

export function setLevel(kind: 'music' | 'sfx' | 'voice', level: Level): void {
  if (Settings[kind] === level) return;
  Settings[kind] = level;
  save();
  applySound();
  touch();
}
