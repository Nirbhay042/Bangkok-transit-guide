import { useMemo } from 'react';
import { ExternalLink } from 'lucide-react';
import { getListPublicHotelCardOverridesQueryKey, useListPublicHotelCardOverrides } from '@workspace/api-client-react';
import { AppShell } from '../components/AppShell';
import { photoCredits } from '../data/photo-credits';
import { getStaticTranslation, useLanguage } from '../i18n/LanguageProvider';

export default function PhotoCreditsPage() {
  const { locale } = useLanguage();
  const translate = (value: string) => getStaticTranslation(locale, value);
  const hotelOverrides = useListPublicHotelCardOverrides({
    query: { queryKey: getListPublicHotelCardOverridesQueryKey(), staleTime: 60_000 },
  });
  const credits = useMemo(() => {
    const combined = [...photoCredits];
    for (const item of hotelOverrides.data?.items ?? []) {
      const override = item.overrides;
      if (item.isHidden || !override.imageCredit?.trim()) continue;
      combined.push({
        title: override.name?.trim() || 'Bangkok hotel',
        credit: override.imageCredit.trim(),
        ...(override.imageSource?.trim() ? { sourceUrl: override.imageSource.trim() } : {}),
        ...(override.imageLicenseUrl?.trim() ? { licenseUrl: override.imageLicenseUrl.trim() } : {}),
      });
    }
    const unique = new Map<string, typeof combined[number]>();
    for (const item of combined) {
      const key = item.sourceUrl ?? `${item.title}:${item.credit}`;
      if (!unique.has(key)) unique.set(key, item);
    }
    return [...unique.values()].sort((a, b) => a.title.localeCompare(b.title));
  }, [hotelOverrides.data?.items]);
  return (
    <AppShell
      eyebrow={translate('Image acknowledgements')}
      title={translate('Photo credits')}
      intro={translate('Sources and licensing for photos used in this guide.')}
      className="photo-credits-shell"
    >
      <section className="photo-credits-list" aria-label={translate('Photo credits')}>
        {credits.map((item, index) => (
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
