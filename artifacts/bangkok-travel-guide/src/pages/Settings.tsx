import { ArrowRight, Bell, CreditCard, Languages, UserRound } from 'lucide-react';
import { Link } from 'wouter';
import {
  getGetSubscriptionAccessPolicyQueryKey,
  useGetSubscriptionAccessPolicy,
} from '@workspace/api-client-react';
import { AppShell } from '../components/AppShell';
import { LANGUAGE_OPTIONS, useLanguage, type AppLocale } from '../i18n/LanguageProvider';
import './AccountTools.css';

export default function SettingsPage() {
  const { locale, setLocale } = useLanguage();
  const subscriptionPolicy = useGetSubscriptionAccessPolicy({
    query: {
      queryKey: getGetSubscriptionAccessPolicyQueryKey(),
      staleTime: 0,
      refetchInterval: 15_000,
      refetchOnWindowFocus: true,
    },
  });

  return (
    <AppShell
      eyebrow="Your account"
      title="Settings"
      intro="Choose how the Bangkok Transit Guide works for you."
      className="account-tools-page"
    >
      <div className="account-tools-grid">
        <section className="account-tools-card" aria-labelledby="language-setting-title">
          <span className="account-tools-icon"><Languages size={21} aria-hidden="true" /></span>
          <h2 id="language-setting-title">Language</h2>
          <p>Choose the language used across the guide.</p>
          <label className="account-tools-select-label" htmlFor="settings-language">Website language</label>
          <select
            id="settings-language"
            className="account-tools-select"
            value={locale}
            onChange={(event) => setLocale(event.target.value as AppLocale)}
          >
            {LANGUAGE_OPTIONS.map((option) => (
              <option key={option.locale} value={option.locale}>{option.nativeName}</option>
            ))}
          </select>
        </section>

        <section className="account-tools-card" aria-labelledby="account-setting-title">
          <span className="account-tools-icon"><UserRound size={21} aria-hidden="true" /></span>
          <h2 id="account-setting-title">Account</h2>
          <p>Update your traveler profile and account details.</p>
          <Link className="button-secondary" href="/profile">
            Manage profile
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </section>

        <section className="account-tools-card" aria-labelledby="notification-setting-title">
          <span className="account-tools-icon"><Bell size={21} aria-hidden="true" /></span>
          <h2 id="notification-setting-title">Notifications</h2>
          <p>Check the latest updates from your traveler account.</p>
          <Link className="button-secondary" href="/notifications">
            View notifications
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </section>

        {subscriptionPolicy.data?.enabled === true && !subscriptionPolicy.isError && <section className="account-tools-card" aria-labelledby="premium-pass-setting-title">
          <span className="account-tools-icon"><CreditCard size={21} aria-hidden="true" /></span>
          <h2 id="premium-pass-setting-title">Premium pass</h2>
          <p>Review the one-time offer and your current access.</p>
          <Link className="button-secondary" href="/subscribe">
            Manage your Premium pass.
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </section>}
      </div>
    </AppShell>
  );
}
