import { ArrowRight } from 'lucide-react';
import './_group.css';

const guideFeatures = [
  { label: 'Hotels', href: '/guide/hotels', testId: 'link-feature-hotels' },
  { label: 'Eat', href: '/guide/food', testId: 'link-feature-eat' },
  { label: 'Metro', href: '/guide/metro', testId: 'link-feature-metro' },
  { label: 'Streets', href: '/guide/streets', testId: 'link-feature-streets' },
  { label: 'Popular places', href: '/guide/places', testId: 'link-feature-places' },
  { label: 'Plan a trip', href: '/trips', testId: 'link-feature-plan-trip' },
];

export function Current() {
  return (
    <main className="feature-mockup-shell">
      <section className="feature-overview home-feature-overview" aria-label="Bangkok guide features">
        <div className="eyebrow">Your Bangkok guide</div>
        <h2 id="homepage-features-title">Features</h2>
        <p className="feature-overview-intro">Choose a feature to open its own page.</p>
        <div className="feature-overview-grid">
          {guideFeatures.map((feature) => (
            <a
              className="feature-overview-card"
              href={feature.href}
              key={feature.href}
              data-testid={feature.testId}
            >
              <h3>{feature.label}</h3>
              <ArrowRight size={16} aria-hidden="true" />
            </a>
          ))}
        </div>
        <a className="feature-overview-cta" href="/sign-up">
          Create an account to explore <ArrowRight size={15} aria-hidden="true" />
        </a>
      </section>
    </main>
  );
}
