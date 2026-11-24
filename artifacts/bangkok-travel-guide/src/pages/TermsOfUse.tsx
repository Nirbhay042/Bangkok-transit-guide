import { AppShell } from '../components/AppShell';
import './PrivacyPolicy.css';

export default function TermsOfUsePage() {
  return (
    <AppShell
      eyebrow="Bangkok Transit Guide"
      title="Terms of Use"
      className="privacy-policy-page"
    >
      <article className="privacy-policy">
        <p className="privacy-policy-intro">
          These terms explain the limits of the information and tools provided by Bangkok Transit Guide. By using the site, you agree to use it lawfully and to verify important travel details with the relevant provider.
        </p>

        <section className="privacy-policy-section">
          <h2>1. Independent travel guide</h2>
          <p>Bangkok Transit Guide is an independent informational service. It is not an official website of Bangkok transit operators, hotels, attractions, restaurants, booking providers, or map providers, and it is not affiliated with them.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>2. Transit routes, times, and fares</h2>
          <p>Routes, station connections, distance, journey-time estimates, fares, and timetable information can change and may be incomplete or delayed. Fare calculations and journey details are planning aids, not live operator quotes or guarantees. Confirm service status, departures, accessibility, and the amount payable with the relevant operator before travelling.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>3. Hotels and other listings</h2>
          <p>Hotel prices, availability, addresses, opening hours, and other listing details can change. Any price estimate or dated snapshot is not a booking offer or guaranteed rate. Confirm current information and terms directly with the hotel or booking provider before making a reservation.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>4. Maps, location, and external services</h2>
          <p>Maps and directions may rely on third-party providers and may not reflect current road, rail, ferry, or service conditions. Location-based features require your browser’s permission. External links and services are governed by their own terms and privacy policies.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>5. Accounts and submitted content</h2>
          <p>Keep your account details accurate and do not use the service to post unlawful, abusive, misleading, or private information about another person. Only submit photos, reviews, and other content that you own or have permission to share. Public contributions may be visible to other visitors; contact us if you need help with content you submitted.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>6. Payments and subscriptions</h2>
          <p>Free accounts may complete up to five Metro route or fare calculations per Bangkok calendar day. Premium access removes this daily calculation limit. An internet connection is required to check and record the limit before displaying a route or fare; the map and station search remain available offline. The current checkout is in Razorpay Test Mode only; it is for testing and does not accept live payments. Any live offer must show its price, currency, billing interval, fixed number of billing cycles, and total scheduled charges before checkout. Razorpay processes payment details. Premium access is enabled only after payment and subscription status are verified by the service. You may request cancellation through the subscription page; an active subscription is scheduled to end at the end of its current billing period.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>7. Availability and changes</h2>
          <p>We may update, suspend, or remove parts of the guide as the service and its information change. We do not guarantee uninterrupted availability or that every listing, route, or estimate will be error-free. Nothing on this site replaces official operator guidance or professional advice where required.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>8. Contact</h2>
          <p>Questions about these terms: <a href="mailto:bangkoktransitguide06@gmail.com">bangkoktransitguide06@gmail.com</a>.</p>
          <p>This page is a general website notice, not legal advice or confirmation of compliance with every law that may apply to the site.</p>
        </section>
      </article>
    </AppShell>
  );
}
