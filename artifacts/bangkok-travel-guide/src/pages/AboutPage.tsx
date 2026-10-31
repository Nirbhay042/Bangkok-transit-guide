import { AppShell } from '../components/AppShell';
import './AboutPage.css';

const features = [
  {
    title: 'Transit routes and trip planning',
    description: 'Explore Bangkok transit routes with station-by-station details, available connections, and fare, distance, or journey-time information where provided.',
  },
  {
    title: 'Interactive transit map',
    description: 'View Bangkok transit lines, stations, and interchange points on the network map.',
  },
  {
    title: 'Hotels and stays',
    description: 'Browse stays and use nearby station information to plan connections to and from your accommodation.',
  },
  {
    title: 'Attractions and markets',
    description: 'Discover Bangkok landmarks, night markets, shopping destinations, and practical visiting information.',
  },
];

export default function AboutPage() {
  return (
    <AppShell
      eyebrow="Bangkok Transit Guide"
      title="About Bangkok Transit Guide"
      className="about-page"
    >
      <article className="about-content">
        <p className="about-content__intro">
          Welcome to Bangkok Transit Guide — your digital companion for navigating, exploring, and experiencing Bangkok.
        </p>
        <p className="about-content__lead">
          Whether you are planning a daily commute or visiting the city for the first time, this guide brings transit information, curated places, and trip-planning tools together in one place.
        </p>

        <section className="about-content__section">
          <h2>Our mission</h2>
          <p>
            Bangkok’s expanding transit network connects multiple operators and lines, which can make planning a journey feel complicated. Our aim is to make that information easier to understand and use.
          </p>
          <p>
            Bangkok Transit Guide pairs structured transit information with a city guide to help travelers plan journeys, review available trip costs, and discover places across Bangkok.
          </p>
        </section>

        <section className="about-content__section">
          <h2>What you can explore</h2>
          <div className="about-content__features">
            {features.map((feature) => (
              <section className="about-content__feature" key={feature.title}>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </section>
            ))}
          </div>
        </section>

        <section className="about-content__section about-content__split">
          <div>
            <h2>Transit information</h2>
            <p>
              The guide uses a structured station-to-station network to present routes and connection details. Interchange points such as Siam, Tao Poon, Asok / Sukhumvit, Wat Phra Sri Mahathat, and Nonthaburi Civic Center help explain where lines meet.
            </p>
          </div>
          <div>
            <h2>Who it is for</h2>
            <ul>
              <li><strong>Daily commuters:</strong> Review routes, connections, and available fare details.</li>
              <li><strong>Visitors:</strong> Plan journeys between airports, hotels, attractions, and markets.</li>
              <li><strong>Transit enthusiasts:</strong> Explore Bangkok’s connected rail and transit network.</li>
            </ul>
          </div>
        </section>

        <section className="about-content__section">
          <h2>Contact and feedback</h2>
          <p>
            We continue to expand the guide as transit services and visitor information develop across the Bangkok Metropolitan Region.
          </p>
          <p><strong>Website:</strong> Bangkok Transit Guide</p>
          <p>
            <strong>Support email:</strong>{' '}
            <a href="mailto:bangkoktransitguide06@gmail.com">bangkoktransitguide06@gmail.com</a>
          </p>
        </section>
      </article>
    </AppShell>
  );
}
