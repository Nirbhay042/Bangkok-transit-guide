import { ArrowRight } from 'lucide-react';
import { Link } from 'wouter';
import { guideFeatures } from '../data/features';
import { guideEntries } from '../data/guide';

const homeArtworkIds: Record<string, string> = {
  '/guide/hotels': 'mandarin-oriental',
  '/guide/restaurants': 'thip-samai',
  '/guide/metro': 'bts-sukhumvit',
  '/guide/markets': 'sukhumvit',
  '/guide/attractions': 'grand-palace',
  '/plan-a-trip': 'river-boat',
};

const guestGuideDestinations: Record<string, string> = {
  '/guide/hotels': '/guide/hotels',
  '/guide/restaurants': '/guide/restaurants',
  '/guide/metro': '/guide/metro',
  '/guide/markets': '/guide/markets',
  '/guide/attractions': '/guide/attractions',
  '/plan-a-trip': '/plan-a-trip',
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
  if (hasTravelerAccess) return href;
  const publicDestination = guestGuideDestinations[href];
  return publicDestination ?? `/sign-in?redirect_url=${encodeURIComponent(href)}`;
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
      aria-label="Bangkok Transit Guide features"
    >
      {isHome && (
        <>
          <div className="eyebrow">Bangkok Transit Guide</div>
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
          Create an account to save places and plan trips <ArrowRight size={15} />
        </Link>
      )}
    </section>
  );
}
