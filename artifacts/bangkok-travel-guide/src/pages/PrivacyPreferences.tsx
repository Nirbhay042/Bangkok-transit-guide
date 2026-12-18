import { AppShell } from '../components/AppShell';
import { AnalyticsPreferences } from '../components/SiteAnalytics';
import './PrivacyPolicy.css';

export default function PrivacyPreferencesPage() {
  return (
    <AppShell
      eyebrow="Bangkok Transit Guide"
      title="Privacy Preferences"
      intro="Choose whether this device sends anonymous, daily aggregate usage analytics."
      className="privacy-policy-page"
    >
      <article className="privacy-policy">
        <section className="privacy-policy-section">
          <h2>Aggregate analytics</h2>
          <p>
            This choice applies on this device. Turning analytics off stops future collection here;
            existing daily totals cannot be connected to an individual visitor.
          </p>
          <AnalyticsPreferences />
        </section>
      </article>
    </AppShell>
  );
}
