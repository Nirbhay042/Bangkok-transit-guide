import { AppShell } from '../components/AppShell';
import { AnalyticsPreferences } from '../components/SiteAnalytics';
import './PrivacyPolicy.css';

export default function PrivacyPolicyPage() {
  return (
    <AppShell
      eyebrow="Bangkok Transit Guide"
      title="Privacy Policy"
      className="privacy-policy-page"
    >
      <article className="privacy-policy">
        <p className="privacy-policy-intro">
          This policy describes how Bangkok Transit Guide handles information when you browse the guide or use account features. Third-party providers have their own privacy policies for information they process.
        </p>

        <section className="privacy-policy-section">
          <h2>1. Information handled by the guide</h2>
          <h3>a. Account and traveler content</h3>
          <p>When you sign in, Firebase Authentication provides the app with an account identifier and basic profile details. Firebase handles authentication credentials; Bangkok Transit Guide does not store your password. If you use account features, the app may store the profile details and content you submit, such as saved places, trips, reviews, comments, photos, captions, and feedback.</p>
          <h3>Payment and subscription records</h3>
          <p>If you choose a paid subscription, Razorpay processes checkout and payment details under its own terms. The guide stores the account identifier, plan, subscription and payment status, provider reference IDs, amount, currency, and relevant timestamps so it can confirm access, show payment history, and manage cancellation. The guide does not store card numbers, security codes, or online banking credentials.</p>
          <h3>b. Location and technical data</h3>
          <p>Your device location is used only after you choose a location-based feature and grant the browser permission. It can be used to center the map, find nearby places, or request directions. The app does not save your live GPS position in its database. Map providers may process coordinates needed to display maps or calculate a route.</p>
          <p>For security and abuse prevention, the server processes request metadata. Rate-limit identifiers are stored in hashed form. Technical error records may include a request ID, route, status, and timestamp; they are not intended to contain passwords or full request contents.</p>
          <h3>Metro daily-use limit</h3>
          <p>To apply the free limit of five Metro route or fare calculations per day and prevent the same browser from resetting that limit by signing in or out, the guide uses a first-party, HTTP-only cookie containing a random signed identifier. The server stores only keyed hashes of that identifier and, when available, the account identifier, alongside a daily calculation count. It does not store the selected station pair for this limit or use it to determine your location. These quota records are retained for up to 90 days and deleted automatically; the daily limit resets at midnight Bangkok time. An internet connection is required to check and record the limit before displaying a route or fare; the map and station search remain available offline.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>2. How information is used</h2>
          <ul>
            <li>Provide maps, transit information, saved trips, and other features you request.</li>
            <li>Store and display content you choose to submit.</li>
            <li>Respond to support requests and feedback.</li>
            <li>Protect the service, enforce rate limits, and diagnose technical failures.</li>
          </ul>
        </section>

        <section className="privacy-policy-section">
          <h2>3. Cookies and local storage</h2>
          <p>Sign-in uses essential Firebase Authentication. The app also uses browser storage for settings and cached public transit data so pages can load faster and some information can remain available offline. To understand which public pages and features are used most, the app sends an allowlisted page category or feature category. The server increments daily totals by country, page, and feature; it does not create visitor or session identifiers, record journeys or active time, link analytics to accounts, or store search text, form contents, full URLs, or raw user-agent strings. Analytics country comes only from the hosting platform&apos;s country-code header. The app also uses the platform country code, or the browser&apos;s time zone if that header is unavailable, temporarily to choose the currency used to display prices; this currency lookup is not stored. If neither signal identifies a country, hotel prices default to THB. The analytics table does not store raw IP addresses, although the hosting provider may process network metadata to deliver and protect requests. Country, page, and feature groups with fewer than five events are hidden in the Admin breakdowns. Aggregate records are retained for up to 90 days and then removed. You can turn off future aggregate analytics below, and the app respects supported Do Not Track and Global Privacy Control signals. Because aggregate totals cannot be linked back to an individual, they cannot be deleted by visitor; turning analytics off stops future collection. Local storage is used only to remember your opt-out choice, not to identify you.</p>
          <p>Browser page-speed and reliability samples are no longer collected by this analytics feature. Samples collected earlier under a separate performance choice remain subject to their original 90-day retention period. Earlier opt-in visitor/session records are also not extended or added to and will expire under their original retention period.</p>
          <AnalyticsPreferences />
        </section>

        <section className="privacy-policy-section">
          <h2>4. Service providers and external links</h2>
          <p>The guide relies on service providers for hosting, database and file storage, authentication, maps, email delivery, and payment processing through Razorpay when you choose a subscription. These providers process information under their own terms and privacy policies; review those policies before using their services.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>5. Storage, requests, and security</h2>
          <p>Account and submitted content are retained as needed to provide the service, meet operational requirements, and address legal obligations.</p>
          <p>To ask about access, correction, or deletion of information you submitted, contact: <a href="mailto:bangkoktransitguide06@gmail.com">bangkoktransitguide06@gmail.com</a>.</p>
          <p>We use technical safeguards, but no internet transmission or storage system can be guaranteed completely secure.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>6. Children&apos;s Privacy</h2>
          <p>The guide is not directed to children under 13, and we do not knowingly ask children under 13 to create accounts or submit personal information. If you believe a child has submitted information, contact us so we can review the request.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>7. Changes to this policy</h2>
          <p>This policy may be updated when the app or its data practices change. The current version will be published on this page.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>8. Contact</h2>
          <p>Questions or privacy requests: <a href="mailto:bangkoktransitguide06@gmail.com">bangkoktransitguide06@gmail.com</a>.</p>
        </section>
      </article>
    </AppShell>
  );
}
