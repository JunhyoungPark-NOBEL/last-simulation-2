import policy from '../apps/game/src/privacy/content.json';
import publisher from '../apps/game/src/privacy/publisher.json';

const escape = (value: string) => value.replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** A public, script-free policy with the same copy and contact details as the offline settings. */
export function renderPrivacyPage(): string {
  const languages = Object.entries(policy);
  const links = languages.map(([lang, copy]) =>
    `<a href="#${lang}" lang="${lang}" hreflang="${lang}">${escape(copy.language)}</a>`).join(' ');
  const articles = languages.map(([lang, copy]) => {
    const sections = copy.sections.map(([title, body]) =>
      `<section><h2>${escape(title)}</h2><p>${escape(body)}</p></section>`).join('\n');
    return `<article id="${lang}" lang="${lang}">
      <h1>${escape(copy.app)} · ${escape(copy.title)}</h1>
      <p>${escape(publisher.operator)} · ${escape(copy.effective)} <time>${escape(publisher.effectiveDate)}</time></p>
      ${sections}
      <p>${escape(copy.contact)}<br><a href="mailto:${escape(publisher.email)}">${escape(publisher.email)}</a></p>
    </article>`;
  });
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark"><title>${escape(policy.ko.app)} · ${escape(policy.ko.title)}</title>
<style>
body{font:1rem/1.7 system-ui,sans-serif;max-width:46rem;margin:auto;padding:1rem 1.25rem 4rem;overflow-wrap:anywhere}
nav{display:flex;flex-wrap:wrap;gap:.45rem 1rem;padding:.5rem 0}
article{border-top:1px solid #858b91;padding:1rem 0 2rem;scroll-margin-top:.75rem}
h1{font-size:1.55rem;line-height:1.35}h2{font-size:1.12rem;margin:1.4rem 0 .3rem}p{margin:.4rem 0}
</style></head><body><nav aria-label="언어 · Language">${links}</nav><main>${articles.join('\n')}</main></body></html>`;
}
