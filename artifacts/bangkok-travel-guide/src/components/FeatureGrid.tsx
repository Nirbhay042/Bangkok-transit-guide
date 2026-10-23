import { ArrowRight } from 'lucide-react';
import { Link } from 'wouter';
import { guideFeatures } from '../data/features';
import { guideEntries } from '../data/guide';

const homeArtworkIds: Record<string, string> = {
  '/guide/hotels': 'mandarin-oriental',
  '/guide/food': 'thip-samai',
  '/guide/metro': 'bts-sukhumvit',
  '/guide/streets': 'sukhumvit',
  '/guide/places': 'grand-palace',
  '/trips': 'river-boat',
};

function getHomeArtwork(href: string) {
  const entryId = homeArtworkIds[href];
  const entry = guideEntries.find((candidate) => candidate.id === entryId);
  if (!entry?.imageUrl) {
    throw new Error(`Missing homepage feature artwork for ${href}`);
  }
  return entry;
}

function getFeatureHref(href: string, hasTravelerAccess: boolean) {
  return hasTravelerAccess ? href : `/sign-in?redirect_url=${encodeURIComponent(href)}`;
}

export function FeatureGrid({
  hasTravelerAccess,
  variant,
}: {
  hasTravelerAccess: boolean;
  variant: 'home' | 'page';
}) {
  const isHome = variant === 'home';

  return (
    <section
      id={isHome ? 'homepage-features' : undefined}
      className={`feature-overview ${isHome ? 'home-feature-overview' : 'features-page'}`}
      aria-label="Bangkok guide features"
    >
      {isHome && (
        <>
          <div className="eyebrow">Your Bangkok guide</div>
          <h2 id="homepage-features-title">Features</h2>
          <p className="feature-overview-intro">
            Choose a feature to open its own page.
          </p>
        </>
      )}
      {isHome ? (
        <div className="home-feature-photo-grid">
          {guideFeatures.map((feature) => {
            const artwork = getHomeArtwork(feature.href);
            return (
              <div className="home-feature-card-wrap" key={feature.href}>
                <Link
                  className="home-feature-photo-card"
                  href={getFeatureHref(feature.href, hasTravelerAccess)}
                  data-testid={feature.testId}
                >
                  <img
                    className="home-feature-photo"
                    src={artwork.imageUrl}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                  />
                  <span className="home-feature-photo-scrim" aria-hidden="true" />
                  <div className="home-feature-card-copy">
                    <h3>{feature.label}</h3>
                    {hasTravelerAccess && <p>{feature.description}</p>}
                  </div>
                  <span className="home-feature-arrow" aria-hidden="true">
                    <ArrowRight size={18} />
                  </span>
                </Link>
                {artwork.imageCredit && artwork.imageSource && (
                  <a
                    className="home-feature-photo-credit"
                    href={artwork.imageSource}
                    target="_blank"
                    rel="noreferrer"
                    title={`Photo: ${artwork.imageCredit}`}
                    aria-label={`Photo credit: ${artwork.imageCredit}. View source`}
                    data-testid={`link-feature-credit-${feature.testId.replace('link-feature-', '')}`}
                  >
                    Photo: {artwork.imageCredit}
                  </a>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="feature-overview-grid">
          {guideFeatures.map((feature) => (
            <Link
              className="feature-overview-card"
              href={getFeatureHref(feature.href, hasTravelerAccess)}
              key={feature.href}
              data-testid={feature.testId}
            >
              <div>
                <h3>{feature.label}</h3>
                {hasTravelerAccess && <p>{feature.description}</p>}
              </div>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
      {!hasTravelerAccess && (
        <Link className="button-primary feature-overview-cta" href="/sign-up">
          Create an account to explore <ArrowRight size={15} />
        </Link>
      )}
    </section>
  );
}
