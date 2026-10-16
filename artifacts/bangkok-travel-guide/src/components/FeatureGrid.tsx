import { ArrowRight } from 'lucide-react';
import { Link } from 'wouter';
import { guideFeatures } from '../data/features';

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
      <div className="feature-overview-grid">
        {guideFeatures.map((feature) => (
          <Link
            className="feature-overview-card"
            href={feature.href}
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
      {!hasTravelerAccess && (
        <Link className="button-primary feature-overview-cta" href="/sign-up">
          Create an account to explore <ArrowRight size={15} />
        </Link>
      )}
    </section>
  );
}
