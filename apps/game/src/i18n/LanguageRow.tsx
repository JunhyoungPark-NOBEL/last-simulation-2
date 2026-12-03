import { languageNames, setLocale, useLocale } from './locale';
import type { Locale } from './locale';

export function LanguageRow() {
  const language = useLocale();
  return <label className="menu-item plain language-row">
    <span><b>언어</b></span>
    <select value={language} aria-label="언어" onChange={event => setLocale(event.target.value as Locale)}>
      {(Object.keys(languageNames) as Locale[]).map(code =>
        <option key={code} value={code} lang={code} translate="no">{languageNames[code]}</option>)}
    </select>
  </label>;
}
