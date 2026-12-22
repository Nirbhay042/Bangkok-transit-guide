import { AppShell } from '../components/AppShell';
import './AboutPage.css';

const featureSections = [
  {
    id: 'transit',
    title: 'Rail and bus',
    features: [
      {
        id: 'rail',
        title: 'Bangkok rail lines',
        description: 'Explore routes across BTS Sukhumvit, BTS Silom and BTS Gold; MRT Blue, Purple, Yellow and Pink; SRT Dark Red and Light Red; Airport Rail Link; and BRT. Check station connections and route details, with fares, distance and journey time shown where available.',
        details: 'The Metro guide covers 37,038 supported one-way station pairs. Fares are verified for 29,143 pairs; fares for other pairs are calculated using formulas based on available route and fare data. Route details can include station sequences, transfers and timetables.',
      },
      {
        id: 'buses',
        title: 'Bus routes, stops and fares',
        description: 'Search by route number or stop, or find listed buses between two stops. Open routes to review their stops and directions, browse the stop directory, and check operator and fare guidance where listed.',
        details: 'Filter by service type, follow a route’s stop sequence, or open a stop to see the routes that serve it.',
      },
    ],
  },
  {
    id: 'places',
    title: 'Places to stay, eat and explore',
    features: [
      {
        id: 'hotels',
        title: 'Hotels and stays',
        description: 'Explore hotels by area, review location and nearby rail connections, and compare room, rating and price details when available. Prices may be estimates or dated snapshots; check current dates, availability and charges before booking.',
      },
      {
        id: 'restaurants',
        title: 'Restaurants and street food',
        description: 'Browse restaurants, cafés and street food by area. Check location, food labels, ratings, photos and opening details when a listing provides them.',
        details: 'Use food-preference labels and area details to narrow choices; ratings, photos and opening hours appear when available.',
      },
      {
        id: 'places',
        title: 'Neighborhoods and places',
        description: 'Find practical information about Bangkok neighborhoods, local markets and places to visit, including nearby transit context when available.',
        details: 'Area guides bring together nearby stations, airport arrival routes, transport tips, markets and places to visit.',
      },
    ],
  },
  {
    id: 'tools',
    title: 'Helpful tools for travelers',
    features: [
      {
        id: 'map',
        title: 'Map and saved places',
        description: 'Use the Bangkok map to explore places and transit context, then save favorites on your device for later.',
        details: 'Search place names, filter nearby categories, request directions and keep useful favorites on your device.',
      },
      {
        id: 'community',
        title: 'Traveler community',
        description: 'Read traveler field notes and practical advice, or sign in to publish a note and reply to other travelers.',
      },
      {
        id: 'languages',
        title: '11 supported languages',
        description: 'Choose among 11 supported languages for the interface and guide content. Traveler-written posts and captions stay in the language they were written.',
      },
    ],
  },
];

export default function AboutPage() {
  return (
    <AppShell
      eyebrow="Bangkok Transit Guide"
      title="About Bangkok Transit Guide"
      className="about-page"
    >
      <article className="about-content motion-visible">
        <p className="about-content__intro" data-testid="text-about-intro">
          Bangkok Transit Guide brings practical transit information and city guides together to help you get around Bangkok.
        </p>
        <p className="about-content__lead" data-testid="text-about-lead">
          Compare rail connections, search buses and stops, and find hotels, restaurants and neighborhood information without switching between separate guides.
        </p>

        {featureSections.map((section) => (
          <section className="about-content__section motion-visible" key={section.id} data-testid={`section-about-${section.id}`}>
            <h2>{section.title}</h2>
            <div className="about-content__features">
              {section.features.map((feature) => (
                <section className="about-content__feature motion-visible" key={feature.id} data-testid={`card-about-feature-${feature.id}`}>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                  {'details' in feature && <p className="about-content__feature-details">{feature.details}</p>}
                </section>
              ))}
            </div>
          </section>
        ))}

        <section className="about-content__section motion-visible">
          <h2>Made for everyday travel</h2>
          <p data-testid="text-about-audience">
            Whether you live in Bangkok or are visiting, use the guide to check connections, compare available route information and find places near the areas you plan to visit.
          </p>
        </section>

        <section className="about-content__section motion-visible">
          <h2>Contact and feedback</h2>
          <p>
            See an outdated detail or have a suggestion? Send feedback so we can improve the information travelers use.
          </p>
          <p><strong>Support email:</strong>{' '}
            <a href="mailto:bangkoktransitguide06@gmail.com">bangkoktransitguide06@gmail.com</a>
          </p>
        </section>
      </article>
    </AppShell>
  );
}
