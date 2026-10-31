import { Bell, Settings } from 'lucide-react';
import { Link } from 'wouter';
import { AppShell } from '../components/AppShell';
import './AccountTools.css';

export default function NotificationsPage() {
  return (
    <AppShell
      eyebrow="Traveler updates"
      title="Notifications"
      intro="Updates for your Bangkok guide activity will appear here."
      className="account-tools-page"
    >
      <section className="account-tools-card notifications-empty" aria-labelledby="notifications-empty-title">
        <span className="account-tools-icon"><Bell size={21} aria-hidden="true" /></span>
        <h2 id="notifications-empty-title">You're all caught up.</h2>
        <p>There are no notifications to show right now.</p>
        <Link className="button-secondary" href="/settings">
          <Settings size={15} aria-hidden="true" />
          Open settings
        </Link>
      </section>
    </AppShell>
  );
}
