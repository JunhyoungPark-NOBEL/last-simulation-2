import { useSyncExternalStore } from 'react';
import catalogue from './catalog.json';

export const languageNames = { ko: '한국어', en: 'English', es: 'Español', 'zh-Hans': '简体中文', ja: '日本語' } as const;
export type Locale = keyof typeof languageNames;
type TranslationLocale = Exclude<Locale, 'ko'>;
const column = { en: 0, es: 1, 'zh-Hans': 2, ja: 3 } satisfies Record<TranslationLocale, number>;
const key = 'ls2.locale';
const messages: Record<string, readonly string[]> = catalogue;
const listeners = new Set<() => void>();
const korean = /[가-힣]/;
const slot = /\{(\d+|region|pillar|from|to)\}/g;
const particles = new Set(['은', '는', '이', '가', '을', '를', '에', '의', '로', '으로', '에서', '와', '과', '이/가', '은/는', '을/를', '과/와', '으로/로']);
const particleEnd = /^(?:으로|에서|은|는|이|가|을|를|에|의|로|와|과)(?![가-힣])/;
const spanishIntegers = new Intl.NumberFormat('es', { useGrouping: true });
/** Saved economic values use Korean grouping; format the visible amount in the selected language. */
export function displayNumber(value: string, language: Locale = current): string {
  if (language !== 'es' || !/^[-+−]?\d{1,3}(?:,\d{3})+$/.test(value)) return value;
  const sign = /^[-+−]/.exec(value)?.[0] ?? '';
  return sign + spanishIntegers.format(Number(value.slice(sign.length).replaceAll(',', '')));
}

export function deviceLocale(preferences: readonly string[]): Locale {
  for (const language of preferences) {
    const code = language.toLowerCase().split(/[-_]/)[0];
    if (code === 'zh') return 'zh-Hans';
    if (code === 'ko' || code === 'en' || code === 'es' || code === 'ja') return code;
  }
  return 'en';
}

function initialLocale(): Locale {
  if (typeof document === 'undefined') return 'ko';
  try {
    const saved = localStorage.getItem(key);
    if (saved && Object.prototype.hasOwnProperty.call(languageNames, saved)) return saved as Locale;
  } catch { /* Local preferences are optional in private browsing. */ }
  return typeof navigator === 'undefined' ? 'ko' : deviceLocale(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

let current: Locale = initialLocale();
export const getLocale = (): Locale => current;
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const useLocale = (): Locale => useSyncExternalStore(subscribe, getLocale, () => 'ko');

export function syncDocumentLocale(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = current;
  document.title = t('라스트 시뮬레이션');
}

export function setLocale(language: Locale): void {
  if (!Object.prototype.hasOwnProperty.call(languageNames, language)) return;
  try { localStorage.setItem(key, language); } catch { /* The current session still changes. */ }
  if (current === language) return;
  current = language;
  syncDocumentLocale();
  for (const notify of listeners) notify();
}

// Only presentation strings enter this lookup. Save keys, effects and content IDs stay language independent.
const templates = Object.entries(messages).flatMap(([source, translations]) => {
  const slots = Array.from(source.matchAll(slot), m => m[1]);
  if (!slots.length || /\}\{/.test(source)) return [];
  const parts = source.split(/\{(?:\d+|region|pillar|from|to)\}/);
  const anchor = parts.reduce((best, part) => part.trim().length > best.length ? part.trim() : best, '');
  if (!korean.test(anchor) || particles.has(anchor)) return [];
  const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let expression = escape(parts[0]);
  for (const part of parts.slice(1)) {
    const count = /^(?:등급|장|초|일|회|점|개|곳|명|배|단|원|%|기 |년|월|분)/.test(part);
    expression += (count ? '([-+−]?[\\d.,]+|[SABCD]′?)' : '(.+?)') + escape(part);
  }
  const matcher = new RegExp('^' + expression + '$');
  return [{ anchor, matcher, slots, translations, specificity: parts.join('').length }];
}).sort((a, b) => b.specificity - a.specificity);
const caches: Record<TranslationLocale, Map<string, string>> = {
  en: new Map(), es: new Map(), 'zh-Hans': new Map(), ja: new Map(),
};
const terms = new Map<string, string[]>();
for (const word of Object.keys(messages)) {
  if (word.length > 64 || !korean.test(word) || word.includes('{') || particles.has(word)) continue;
  const initial = word[0];
  const group = terms.get(initial) ?? [];
  group.push(word);
  terms.set(initial, group);
}
for (const list of terms.values()) list.sort((a,b) => b.length-a.length);

function joinedLabels(source: string, language: TranslationLocale): string {
  let cursor = 0;
  let text = '';
  while (cursor < source.length) {
    // Starting inside an unknown Korean word would splice a different meaning into the phrase.
    const startsWord = cursor === 0 || !korean.test(source[cursor - 1]);
    const word = startsWord && terms.get(source[cursor])?.find(candidate => {
      if (!source.startsWith(candidate, cursor)) return false;
      const rest = source.slice(cursor + candidate.length);
      return !korean.test(candidate.at(-1)!) || !korean.test(rest[0] ?? '') || particleEnd.test(rest);
    });
    if (word) {
      text += messages[word][column[language]];
      cursor += word.length;
      cursor += particleEnd.exec(source.slice(cursor))?.[0].length ?? 0;
    } else text += source[cursor++];
  }
  return text;
}

function translate(source: string, language: TranslationLocale, depth: number): string {
  if (!korean.test(source)) return displayNumber(source, language);
  if (particles.has(source)) return '';
  const index = column[language];
  const known = messages[source];
  if (known) return known[index];
  // The game assembles Korean particles before handing a complete phrase to the UI.
  // Resolve a captured name in its dictionary form before inserting it in the target sentence.
  if (depth > 0) {
    const quoted = /^[‘「“](.+)[’」”](?:이에요|예요)?$/.exec(source);
    if (quoted) return translate(quoted[1], language, depth + 1);
    const inflected = /^(.+?)(?:이에요|예요|에서|으로|을|를|이|가|은|는|과|와)$/.exec(source);
    if (inflected) {
      const base = inflected[1];
      if (!korean.test(base)) return base;
      if (messages[base]) return messages[base][index];
    }
  }
  if (depth > 4) return joinedLabels(source, language);
  for (const pattern of templates) {
    if (!source.includes(pattern.anchor)) continue;
    const result = pattern.matcher.exec(source);
    if (!result) continue;
    const args: Record<string, string> = {};
    pattern.slots.forEach((n, i) => { args[n] = translate(result[i+1], language, depth+1); });
    if (Object.values(args).some(arg => korean.test(arg))) continue;
    return pattern.translations[index].replace(slot, (_, n: string) => args[n] ?? '');
  }
  // Rejoin independently assembled menu breadcrumbs, event titles and enumerations.
  const chunks = source.split(/(\s*[·→—|\n]\s*|\s+\/\s+|(?<=[.!?])\s+)/);
  if (chunks.length > 1) return chunks.map((part,i) => i % 2 ? part : translate(part, language, depth+1)).join('');
  return joinedLabels(source, language);
}

export function t(value: string, language: Locale = current): string {
  if (language === 'ko' || !korean.test(value)) return value;
  const cache = caches[language];
  const cached = cache.get(value);
  if (cached !== undefined) return cached;
  const source = value.trim().replace(/\s+/g, ' ');
  const localized = translate(source, language, 0);
  const text = value.slice(0, value.length-value.trimStart().length) + localized + value.slice(value.trimEnd().length);
  if (cache.size >= 4096) cache.clear();
  cache.set(value, text);
  return text;
}
