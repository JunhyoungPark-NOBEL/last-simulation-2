import { useLocale } from '../i18n/locale';
import policy from '../privacy/content.json';
import publisher from '../privacy/publisher.json';
import './privacy.css';

declare const __LASTSIM_THIRD_PARTY_NOTICES__: string;
const licenseLabels = {
  ko: '오픈소스 라이선스', en: 'Open-source licenses', es: 'Licencias de código abierto',
  'zh-Hans': '开源软件许可', ja: 'オープンソースライセンス',
};

export function OpenSourceNotices() {
  const locale = useLocale();
  return <details className="privacy-details third-party-notices">
    <summary>{licenseLabels[locale]}</summary>
    <pre lang="en" translate="no">{__LASTSIM_THIRD_PARTY_NOTICES__}</pre>
  </details>;
}

/** The policy is bundled with the game so it also opens in the offline HTML and APK. */
export function PrivacyDetails() {
  const locale = useLocale();
  const copy = policy[locale];
  return <details className="privacy-details" lang={locale}>
    <summary>{copy.title}</summary>
    <div className="privacy-text">
      <p>{copy.app} · <span translate="no">{publisher.operator}</span><br />{copy.effective} {publisher.effectiveDate}</p>
      {copy.sections.map(([heading, body]) => <section key={heading}>
        <h3>{heading}</h3><p>{body}</p>
      </section>)}
      <p>{copy.contact}<br /><a href={`mailto:${publisher.email}`}>{publisher.email}</a></p>
    </div>
  </details>;
}
