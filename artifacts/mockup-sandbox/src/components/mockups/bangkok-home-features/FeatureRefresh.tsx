import { ArrowUpRight } from 'lucide-react';
import './_group.css';
import './FeatureRefresh.css';

const guideFeatures = [
  {
    label: 'Hotels',
    href: '/guide/hotels',
    testId: 'link-feature-hotels',
    image:
      'https://upload.wikimedia.org/wikipedia/commons/6/6c/MO_Bangkok_exterior.jpg',
    alt: 'Mandarin Oriental Bangkok beside the Chao Phraya River',
    position: 'center 54%',
  },
  {
    label: 'Eat',
    href: '/guide/food',
    testId: 'link-feature-eat',
    image: '/__mockup/images/bangkok-yaowarat.jpg',
    alt: 'Bangkok street food in Yaowarat',
    position: 'center 56%',
  },
  {
    label: 'Metro',
    href: '/guide/metro',
    testId: 'link-feature-metro',
    image:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e1/Train_running_the_BTS_Skytrain%2C_Bangkok%2C_Thailand.jpg/1280px-Train_running_the_BTS_Skytrain%2C_Bangkok%2C_Thailand.jpg',
    alt: 'BTS Skytrain running above a Bangkok street',
    position: 'center 48%',
  },
  {
    label: 'Streets',
    href: '/guide/streets',
    testId: 'link-feature-streets',
    image:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/68/Bangkok%2C_Thailand%2C_Sukhumvit_Road%2C_2024.jpg/1280px-Bangkok%2C_Thailand%2C_Sukhumvit_Road%2C_2024.jpg',
    alt: 'Sukhumvit Road in Bangkok',
    position: 'center 58%',
  },
  {
    label: 'Popular places',
    href: '/guide/places',
    testId: 'link-feature-places',
    image:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/30/A_roof_of_a_building_at_the_Grand_Palace%2C_Bangkok%2C_sunrise%2C_2017.jpg/1280px-A_roof_of_a_building_at_the_Grand_Palace%2C_Bangkok%2C_sunrise%2C_2017.jpg',
    alt: 'Golden roof detail at Bangkok’s Grand Palace',
    position: 'center 48%',
  },
  {
    label: 'Plan a trip',
    href: '/trips',
    testId: 'link-feature-plan-trip',
    image:
      'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/Templo_Wat_Arun%2C_Bangkok%2C_Tailandia%2C_2013-08-22%2C_DD_30.jpg/1280px-Templo_Wat_Arun%2C_Bangkok%2C_Tailandia%2C_2013-08-22%2C_DD_30.jpg',
    alt: 'Wat Arun beside the Chao Phraya River',
    position: 'center 48%',
  },
];

export function FeatureRefresh() {
  return (
    <main className="feature-refresh-shell">
      <section className="feature-refresh" aria-labelledby="feature-refresh-title">
        <div className="feature-refresh-heading">
          <div className="feature-refresh-heading-copy">
            <div className="feature-refresh-eyebrow">A field guide to Bangkok</div>
            <h1 id="feature-refresh-title">
              Find your way
              <br />
              <em>into the city.</em>
            </h1>
          </div>
          <p className="feature-refresh-intro">
            Start with what you need. The good bits of Bangkok are closer than
            they look.
          </p>
        </div>

        <div className="feature-refresh-grid" aria-label="Explore the guide">
          {guideFeatures.map((feature, index) => (
            <a
              className="feature-refresh-card"
              href={feature.href}
              key={feature.href}
              data-testid={feature.testId}
            >
              <img
                className="feature-refresh-image"
                src={feature.image}
                alt={feature.alt}
                loading={index < 3 ? 'eager' : 'lazy'}
                style={{ objectPosition: feature.position }}
              />
              <span className="feature-refresh-shade" aria-hidden="true" />
              <span className="feature-refresh-index" aria-hidden="true">
                0{index + 1}
              </span>
              <span className="feature-refresh-card-bottom">
                <span className="feature-refresh-label">{feature.label}</span>
                <span className="feature-refresh-arrow" aria-hidden="true">
                  <ArrowUpRight size={19} strokeWidth={1.8} />
                </span>
              </span>
            </a>
          ))}
        </div>

        <div className="feature-refresh-footer">
          <span className="feature-refresh-note">
            Six ways to get closer to Bangkok
          </span>
          <a className="feature-refresh-cta" href="/sign-up">
            Create an account to explore
            <ArrowUpRight size={16} strokeWidth={1.8} aria-hidden="true" />
          </a>
        </div>
      </section>
    </main>
  );
}
