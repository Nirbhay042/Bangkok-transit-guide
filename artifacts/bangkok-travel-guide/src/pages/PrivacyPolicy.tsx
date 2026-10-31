import { AppShell } from '../components/AppShell';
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
          Welcome to Bangkok Transit Guide (&quot;we,&quot; &quot;our,&quot; or &quot;us&quot;). We are committed to protecting your privacy and ensuring a transparent user experience. This Privacy Policy explains how we collect, use, and safeguard your information when you visit and use our website.
        </p>

        <section className="privacy-policy-section">
          <h2>1. Information We Collect</h2>
          <p>We collect minimal information to provide you with accurate transit routes, fare details, and optimal user experiences.</p>
          <h3>a. Information You Provide Voluntarily</h3>
          <p><strong>Contact Information:</strong> If you reach out to us via email or contact forms, we may collect your name, email address, and the content of your message.</p>
          <p><strong>User Feedback:</strong> Any suggestions, corrections, or inquiries you submit regarding transit routes or site features.</p>
          <h3>b. Automatically Collected Information</h3>
          <p><strong>Usage Data:</strong> Standard web analytics data, including your IP address, browser type, operating system, referring URLs, pages viewed, and time spent on our website.</p>
          <p><strong>Device &amp; Location Information:</strong> Non-precise location data based on your IP address to help display relevant transit lines and maps.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>2. How We Use Your Information</h2>
          <p>We use the collected information for the following purposes:</p>
          <ul>
            <li><strong>To Provide &amp; Improve Services:</strong> Ensuring route matrices, schedules, and fares are accurate and easy to navigate.</li>
            <li><strong>To Optimize User Experience:</strong> Understanding how visitors interact with our interactive maps and tools so we can improve layout and performance.</li>
            <li><strong>To Respond to Inquiries:</strong> Answering your questions, feedback, or support requests.</li>
            <li><strong>Website Security:</strong> Monitoring and preventing security issues, fraud, or technical errors.</li>
          </ul>
        </section>

        <section className="privacy-policy-section">
          <h2>3. Cookies and Tracking Technologies</h2>
          <p>Bangkok Transit Guide uses cookies and similar tracking technologies to enhance site navigation, analyze traffic, and personalize content.</p>
          <p><strong>Essential Cookies:</strong> Necessary for the basic functionality of the website.</p>
          <p><strong>Analytics Cookies:</strong> Help us understand site traffic and usage patterns (e.g., via Google Analytics).</p>
          <p>You can choose to disable or customize cookies through your individual browser settings. However, doing so may affect certain website functionalities.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>4. Third-Party Services &amp; Links</h2>
          <p>Our website may include links to third-party transit operators (such as BTS, MRT, ARL, or SRT) or embed third-party services (such as map layers or analytics tools).</p>
          <p>We do not control and are not responsible for the privacy practices or content of third-party websites.</p>
          <p>We encourage you to read the privacy policies of any third-party sites you visit.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>5. Data Security</h2>
          <p>We implement reasonable administrative, technical, and physical security measures to protect your information against unauthorized access, alteration, disclosure, or destruction. However, please note that no method of transmission over the Internet is 100% secure.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>6. Children&apos;s Privacy</h2>
          <p>Our website provides public transportation routing and informational content suitable for all ages. We do not knowingly collect personal identifiable information from children under 13 (or under 18 without parental consent). If you believe a child has provided us with personal information, please contact us immediately so we can remove it.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>7. Changes to This Privacy Policy</h2>
          <p>We may update our Privacy Policy from time to time to reflect changes in our practices or legal requirements. Any updates will be posted on this page with a revised &quot;Last Updated&quot; date.</p>
        </section>

        <section className="privacy-policy-section">
          <h2>8. Contact Us</h2>
          <p>If you have any questions, concerns, or requests regarding this Privacy Policy, please contact us at:</p>
          <p><strong>Website:</strong> Bangkok Transit Guide</p>
          <p><strong>Email:</strong> support@bangkoktransitguide.com (Replace with your actual email)</p>
        </section>
      </article>
    </AppShell>
  );
}
