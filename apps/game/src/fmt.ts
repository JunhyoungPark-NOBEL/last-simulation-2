import { getLocale } from './i18n/locale';

/** 화면용 숫자·날짜 표기 */
const compactPopulation = {
  en: new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }),
  es: new Intl.NumberFormat('es', { notation: 'compact', maximumFractionDigits: 1 }),
  'zh-Hans': new Intl.NumberFormat('zh-Hans', { notation: 'compact', maximumFractionDigits: 1 }),
  ja: new Intl.NumberFormat('ja', { notation: 'compact', maximumFractionDigits: 1 }),
};

export function people(x: number): string {
  x = Math.round(x);
  if (!(x > 0)) return '0';
  const language = getLocale();
  if (language !== 'ko') return compactPopulation[language].format(x);
  if (x >= 1e8) return `${(x / 1e8).toFixed(x >= 1e9 ? 1 : 2)}억`;
  if (x >= 1e4) return `${Math.round(x / 1e4).toLocaleString('ko-KR')}만`;
  return Math.round(x).toLocaleString('ko-KR');
}

export function pct(x: number, digits = 0): string {
  return `${(x * 100).toFixed(digits)}%`;
}

/** 작은 비율을 읽기 좋게: 0.004% 도 0% 로 뭉개지 않는다 */
export function pctFine(x: number): string {
  const v = x * 100;
  if (v <= 0) return '0%';
  if (v < 0.01) return '<0.01%';
  if (v < 1) return `${v.toFixed(2)}%`;
  if (v < 10) return `${v.toFixed(1)}%`;
  return `${Math.round(v)}%`;
}

const START_YEAR = 2031;

export function dateOf(tick: number): string {
  const year = START_YEAR + Math.floor(tick / 365);
  const month = Math.min(12, Math.floor((tick % 365) / 30.42) + 1);
  return `${year}.${String(month).padStart(2, '0')}`;
}

export function dayOf(tick: number): string {
  return `D+${tick}`;
}

export function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}
