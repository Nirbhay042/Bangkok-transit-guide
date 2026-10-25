import { ExternalLink } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { photoCredits } from '../data/photo-credits';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';

export default function PhotoCreditsPage() {
  const { locale } = useLanguage();
  const translate = (value: string) => getStaticTranslation(locale, value);
  return (
    <AppShell
      eyebrow={translate('Image acknowledgements')}
      title={translate('Photo credits')}
      intro={translate('Sources and licensing for photos used in this guide.')}
      className="photo-credits-shell"
    >
      <section className="photo-credits-list" aria-label={translate('Photo credits')}>
        {photoCredits.map((item, index) => (
          <article className="photo-credit-row" key={`${item.sourceUrl ?? item.title}-${index}`}>
            <div>
              <h2>{item.title}</h2>
              <p>{item.credit}</p>
            </div>
            <div className="photo-credit-links">
              {item.licenseUrl && (
                <a href={item.licenseUrl} target="_blank" rel="noopener noreferrer">
                  {translate('License')} <ExternalLink size={14} />
                </a>
              )}
              {item.sourceUrl && (
                <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">
                  {translate('Source')} <ExternalLink size={14} />
                </a>
              )}
            </div>
          </article>
        ))}
      </section>
    </AppShell>
  );
}
