import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import {
  getGetCurrentPremiumPassQueryKey,
  getGetPremiumPassConfigQueryKey,
  useCreateInternationalPremiumPass,
  useCreatePremiumPass,
  useGetCurrentPremiumPass,
  useGetPremiumPassConfig,
  useVerifyPremiumPassCheckout,
} from '@workspace/api-client-react';
import type { CurrentPremiumPass, PremiumPassCheckoutSession } from '@workspace/api-client-react';
import { CalendarClock, Check, CircleAlert, CreditCard, LoaderCircle, ShieldCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../lib/auth-client';
import { getSafeErrorMessage } from '../lib/connectionStatus';
import { useLocalCurrency } from '../lib/currencyDisplay';
import './SubscriptionCheckout.css';

type RazorpaySuccess = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

type RazorpayInstance = {
  open: () => void;
  on: (event: 'payment.failed', callback: (response: { error?: { description?: string; reason?: string } }) => void) => void;
};

type RazorpayOptions = {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  image: string;
  description: string;
  handler: (response: RazorpaySuccess) => void;
  modal: { ondismiss: () => void };
  theme: { color: string };
};

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

function formatMoney(amountMinor: number, currency: string) {
  try {
    const fractionDigits = new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2;
    const amount = amountMinor / (10 ** fractionDigits);
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      ...(Number.isInteger(amount) ? { maximumFractionDigits: 0 } : {}),
    })
      .format(amount)
      .replace(/^US(?=\$)/u, '');
  } catch {
    return `${(amountMinor / 100).toFixed(2)} ${currency}`;
  }
}

function amountFromMinor(amountMinor: number, currency: string) {
  try {
    const fractionDigits = new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2;
    return amountMinor / (10 ** fractionDigits);
  } catch {
    return amountMinor / 100;
  }
}

function formatDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
}

function errorMessage(error: unknown, fallback: string) {
  return getSafeErrorMessage(error, fallback);
}

function waitFor(milliseconds: number) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

async function loadRazorpay() {
  if (window.Razorpay) return true;
  const existing = document.querySelector<HTMLScriptElement>('script[data-razorpay-checkout]');
  if (existing) {
    await new Promise<void>((resolve, reject) => {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Checkout could not be loaded. Please try again.')), { once: true });
    });
    return Boolean(window.Razorpay);
  }
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpayCheckout = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Checkout could not be loaded. Please try again.'));
    document.body.appendChild(script);
  });
  return Boolean(window.Razorpay);
}

function PremiumPassDetails({ premiumPass }: { premiumPass: CurrentPremiumPass }) {
  const expires = formatDate(premiumPass.expiresAt);
  const statusText = premiumPass.hasPremiumAccess
    ? 'Premium pass active'
    : premiumPass.status === 'captured'
      ? 'Premium pass expired'
      : premiumPass.status === 'created' || premiumPass.status === 'authorized'
        ? 'Waiting for payment confirmation'
        : premiumPass.status === 'failed'
          ? 'Payment failed'
          : 'No active access';

  return (
    <section className="subscription-checkout__current" aria-labelledby="current-pass-title" data-testid="panel-current-premium-pass">
      <div className="subscription-checkout__current-mark" aria-hidden="true"><Check size={20} /></div>
      <div className="subscription-checkout__current-copy">
        <p className="subscription-checkout__kicker">Your Premium pass</p>
        <h2 id="current-pass-title" data-testid="text-current-plan">{premiumPass.planName}</h2>
        <p className="subscription-checkout__current-meta" data-testid="status-current-premium-pass">
          <span>{statusText}</span> · <span>{premiumPass.durationDays}-day access</span>
        </p>
        {expires && (
          <p className="subscription-checkout__renewal" data-testid="text-current-pass-expiry">
            {premiumPass.hasPremiumAccess ? 'Access ends' : 'Expired on'} {expires}
          </p>
        )}
      </div>
      <span className={`subscription-checkout__badge${premiumPass.hasPremiumAccess ? ' is-active' : ''}`} data-testid="status-premium-access">
        {premiumPass.hasPremiumAccess ? 'Access active' : 'No active access'}
      </span>
    </section>
  );
}

export default function SubscriptionCheckout() {
  const { isLoaded, isSignedIn } = useAuth();
  const currency = useLocalCurrency();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [awaitingPaymentVerification, setAwaitingPaymentVerification] = useState(false);
  const [paymentRegionOverride, setPaymentRegionOverride] = useState<'international' | 'india' | null>(null);
  const configQuery = useGetPremiumPassConfig({
    query: { queryKey: getGetPremiumPassConfigQueryKey(), refetchOnWindowFocus: false },
  });
  const currentQuery = useGetCurrentPremiumPass({
    query: {
      queryKey: getGetCurrentPremiumPassQueryKey(),
      enabled: Boolean(isLoaded && isSignedIn),
      refetchOnWindowFocus: false,
    },
  });
  const createPass = useCreatePremiumPass();
  const createInternationalPass = useCreateInternationalPremiumPass();
  const verifyCheckout = useVerifyPremiumPassCheckout();
  const config = configQuery.data;
  const premiumPass = currentQuery.data?.pass ?? null;
  const adminAccess = currentQuery.data?.adminAccess === true;
  const paymentRegion = paymentRegionOverride ?? 'international';
  const indiaAmount = config?.amountMinor != null && config.currency
    ? amountFromMinor(config.amountMinor, config.currency)
    : null;
  const indiaAmountInLocal = indiaAmount === null || !config?.currency
    ? null
    : currency.convert(indiaAmount, config.currency);
  const indiaUsdEquivalent = indiaAmountInLocal === null
    ? null
    : currency.formatInCurrency(indiaAmountInLocal, 'USD');
  const internationalCurrency = config?.internationalCurrency ?? 'USD';
  const internationalAmountMinor = config?.internationalAmountMinor ?? 199;
  const internationalPriceLocal = currency.format(
    amountFromMinor(internationalAmountMinor, internationalCurrency),
    internationalCurrency,
    { maximumFractionDigits: 2 },
  );
  const passDurationDays = paymentRegion === 'india'
    ? config?.durationDays ?? 7
    : config?.internationalDurationDays ?? config?.durationDays ?? 7;
  const passPrice = paymentRegion === 'india'
    ? config?.amountMinor != null && config.currency
      ? `${formatMoney(config.amountMinor, config.currency)} ${config.currency}`
      : null
    : config?.internationalAmountMinor != null && config.internationalCurrency
      ? `${formatMoney(config.internationalAmountMinor, config.internationalCurrency)} ${config.internationalCurrency}`
      : '$1.99 USD';
  const checkoutBusy = createPass.isPending || createInternationalPass.isPending || verifyCheckout.isPending || awaitingPaymentVerification;
  const checkoutReady = Boolean(config?.checkoutAvailable && !config.testModeOnly);
  const internationalCheckoutReady = Boolean(config?.internationalCheckoutAvailable);
  const selectedCheckoutReady = paymentRegion === 'india' ? checkoutReady : internationalCheckoutReady;
  const selectedCheckoutUnavailableReason = paymentRegion === 'india'
    ? config?.checkoutAvailable && config.testModeOnly
      ? 'This environment is in Razorpay test mode. Use the published Production site to make a real payment.'
      : config?.unavailableReason || 'The Premium pass cannot be purchased right now. Please check back later.'
    : config?.internationalUnavailableReason || 'International checkout is not available yet.';
  const canStartCheckout = Boolean(
    checkoutReady
    && isSignedIn
    && !adminAccess
    && !checkoutBusy
    && !premiumPass?.hasPremiumAccess,
  );

  const refreshStatus = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetCurrentPremiumPassQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetPremiumPassConfigQueryKey() }),
    ]);
  };

  const launchCheckout = async (session: PremiumPassCheckoutSession) => {
    const available = await loadRazorpay();
    if (!available || !window.Razorpay) throw new Error('Checkout is unavailable in this browser. Please try again later.');
    const checkout = new window.Razorpay({
      key: session.keyId,
      order_id: session.orderId,
      amount: session.amountMinor,
      currency: session.currency,
      name: 'Bangkok Transit Guide',
      image: new URL(`${import.meta.env.BASE_URL}bangkok-transit-guide-symbol.png`, window.location.origin).toString(),
      description: session.planDescription || session.planName,
      theme: { color: '#2563eb' },
      modal: {
        ondismiss: () => {
          setAwaitingPaymentVerification(false);
          setNotice({ type: 'info', message: 'Checkout was closed. No payment was confirmed.' });
        },
      },
      handler: async (response) => {
        const verificationInput = {
          razorpayOrderId: response.razorpay_order_id,
          razorpayPaymentId: response.razorpay_payment_id,
          razorpaySignature: response.razorpay_signature,
        };
        setAwaitingPaymentVerification(true);
        setNotice({ type: 'info', message: 'Payment received. Confirming your Premium access securely…' });
        try {
          let result: Awaited<ReturnType<typeof verifyCheckout.mutateAsync>> | null = null;
          for (let attempt = 0; attempt < 8; attempt += 1) {
            result = await verifyCheckout.mutateAsync({ data: verificationInput });
            if (
              result.hasPremiumAccess
              || result.status === 'captured'
              || result.status === 'failed'
              || result.status === 'refunded'
            ) break;
            if (attempt < 7) {
              setNotice({
                type: 'info',
                message: 'Razorpay is confirming the payment. Checking again automatically…',
              });
              await waitFor(2000);
            }
          }
          await refreshStatus();
          if (!result) throw new Error('Payment verification did not return a result.');
          setNotice({
            type: result.verified && result.hasPremiumAccess ? 'success' : 'info',
            message: result.message || (result.hasPremiumAccess
              ? 'Your one-time payment is confirmed. Premium access expires automatically.'
              : 'Payment has not been captured yet. We checked automatically; refresh the status again shortly.'),
          });
        } catch (error) {
          const refreshed = await currentQuery.refetch().catch(() => null);
          if (refreshed?.data?.pass?.hasPremiumAccess) {
            setNotice({
              type: 'success',
              message: 'Your payment is confirmed and Premium access is active for seven days.',
            });
          } else {
            setNotice({ type: 'error', message: errorMessage(error, 'We could not verify this payment. Please refresh your pass status.') });
          }
        } finally {
          setAwaitingPaymentVerification(false);
        }
      },
    });
    checkout.on('payment.failed', (response) => {
      setNotice({
        type: 'error',
        message: response.error?.description || response.error?.reason || 'Payment did not complete. You can try again.',
      });
    });
    checkout.open();
  };

  const beginCheckout = async () => {
    setNotice(null);
    try {
      const session = await createPass.mutateAsync();
      await launchCheckout(session);
    } catch (error) {
      setNotice({ type: 'error', message: errorMessage(error, 'Checkout could not be started. Please try again.') });
    }
  };

  const beginInternationalCheckout = async () => {
    setNotice(null);
    try {
      const session = await createInternationalPass.mutateAsync();
      await launchCheckout(session);
    } catch (error) {
      setNotice({ type: 'error', message: errorMessage(error, 'International checkout could not be started. Please try again.') });
    }
  };

  return (
    <AppShell
      eyebrow="ACCOUNT · PREMIUM PASS"
      title="Manage your Premium pass."
      intro="Review the one-time offer and your current access."
      className="subscription-checkout-shell"
    >
      <div className="subscription-checkout">
        <div className="subscription-checkout__layout">
          {isSignedIn && currentQuery.isPending ? (
          <section className="subscription-checkout__international" role="status" data-testid="status-access-loading">
            Checking your account access…
          </section>
          ) : adminAccess ? (
          <section className="subscription-checkout__admin-access" role="status" data-testid="status-admin-premium-access">
            <ShieldCheck size={24} aria-hidden="true" />
            <div>
              <strong>Admin access enabled</strong>
              <p>All Premium features are unlocked for this administrator account. No pass purchase is needed.</p>
            </div>
          </section>
          ) : currency.isLoading ? (
          <section className="subscription-checkout__international" role="status" data-testid="status-currency-loading">
            Detecting your country and local currency…
          </section>
          ) : paymentRegion === 'india' ? (
          <section className="subscription-checkout__offer" aria-labelledby="offer-title">
            <div className="subscription-checkout__offer-top">
              <img
                className="subscription-checkout__brand-logo"
                src={`${import.meta.env.BASE_URL}bangkok-transit-guide-symbol.png`}
                alt="Bangkok Transit Guide"
              />
              <span className="subscription-checkout__seal">
                <ShieldCheck size={17} /> {checkoutReady ? 'Razorpay checkout' : 'One-time access'}
              </span>
            </div>

            {configQuery.isLoading ? (
              <div className="subscription-checkout__skeleton" data-testid="status-plan-loading" role="status" aria-label="Loading Premium pass details">
                <span /><span /><span />
              </div>
            ) : configQuery.isError ? (
              <div className="subscription-checkout__query-error" role="alert" data-testid="status-plan-error">
                <p>{errorMessage(configQuery.error, 'Premium pass details could not be loaded.')}</p>
                <button type="button" onClick={() => { void configQuery.refetch(); }} data-testid="button-retry-plan">Try again</button>
              </div>
            ) : (
              <>
                <p className="subscription-checkout__offer-index">India offer · Razorpay</p>
                <h2 id="offer-title" data-testid="text-plan-name">{config?.planName || 'Premium pass'}</h2>
                <p className="subscription-checkout__description" data-testid="text-plan-description">
                  Unlock all Premium features across the guide.
                </p>
                {config?.amountMinor != null && config.currency && (
                  <div className="subscription-checkout__price" data-testid="text-plan-price">
                    <strong>{formatMoney(config.amountMinor, config.currency)} {config.currency}</strong>
                    {config.durationDays != null && <span>one-time · {config.durationDays} days</span>}
                  </div>
                )}
                {config?.amountMinor != null && config.currency && (
                  <p className="subscription-checkout__currency-equivalent" data-testid="text-india-price-equivalent">
                    {indiaUsdEquivalent
                      ? `Approx. ${indiaUsdEquivalent} USD equivalent.`
                      : 'USD equivalent is temporarily unavailable.'}
                    {' '}Checkout charges {formatMoney(config.amountMinor, config.currency)} {config.currency}.
                  </p>
                )}
                {config?.durationDays != null && (
                  <p className="subscription-checkout__term" data-testid="text-plan-term">
                    One-time payment. Access ends automatically after {config.durationDays} days. No automatic renewal.
                  </p>
                )}
                <details className="subscription-checkout__payment-method-switch">
                  <summary>Change payment method</summary>
                  <button
                    type="button"
                    className="subscription-checkout__payment-region-switch"
                    onClick={() => setPaymentRegionOverride('international')}
                    data-testid="button-switch-international-payment"
                  >
                    Use international checkout instead
                  </button>
                </details>
                <div className="subscription-checkout__divider" />
                {checkoutReady && (
                  <p className="subscription-checkout__fineprint">
                    Continue to open Razorpay checkout. Payment is processed there, and access starts after our server verifies it.
                  </p>
                )}
                {!checkoutReady && (
                  <div className="subscription-checkout__unavailable" role="status" data-testid="status-checkout-unavailable">
                    <CircleAlert size={18} aria-hidden="true" />
                    <div>
                      <strong>{config?.checkoutAvailable && config.testModeOnly ? 'Live payment is unavailable in Preview' : 'Checkout is unavailable'}</strong>
                      <p>
                        {config?.checkoutAvailable && config.testModeOnly
                          ? 'This environment is in Razorpay test mode. Use the published Production site to make a real payment.'
                          : config?.unavailableReason || 'The Premium pass cannot be purchased right now. Please check back later.'}
                      </p>
                    </div>
                  </div>
                )}
                {!isLoaded ? (
                  <div className="subscription-checkout__auth-note" role="status" data-testid="status-auth-loading">Checking your account…</div>
                ) : !isSignedIn ? (
                  <div className="subscription-checkout__auth-note" data-testid="status-sign-in-required">
                    Sign in to get a Premium pass.
                    <Link href={`/sign-in?redirect_url=${encodeURIComponent(window.location.pathname)}`} data-testid="link-premium-pass-sign-in">Sign in</Link>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="subscription-checkout__pay"
                    disabled={!canStartCheckout}
                    onClick={() => void beginCheckout()}
                    data-testid="button-start-checkout"
                    aria-label={checkoutReady ? 'Continue to Razorpay checkout' : 'Checkout unavailable'}
                  >
                    {checkoutBusy ? <LoaderCircle size={17} className="subscription-checkout__spin" /> : <CreditCard size={17} />}
                    {checkoutBusy
                      ? 'Preparing checkout'
                      : premiumPass?.hasPremiumAccess
                        ? 'Premium pass active'
                        : checkoutReady
                          ? 'Continue to Razorpay'
                          : config?.checkoutAvailable && config.testModeOnly
                            ? 'Live payment on published site'
                            : 'Checkout unavailable'}
                  </button>
                )}
              </>
            )}
          </section>
          ) : (
          <section className="subscription-checkout__international" aria-labelledby="international-offer-title" data-testid="panel-international-offer">
            <div className="subscription-checkout__international-heading">
              <span className="subscription-checkout__international-label">7-day Premium pass</span>
              <span className="subscription-checkout__international-days">7 days · one-time</span>
            </div>
            <h2 id="international-offer-title">Bangkok Transit Guide Premium 7-Day Pass</h2>
            <p className="subscription-checkout__international-copy">
              Unlock all Premium features across the guide.
            </p>
            <p className="subscription-checkout__international-price" data-testid="text-international-plan-price">
              {formatMoney(internationalAmountMinor, internationalCurrency)} {internationalCurrency}
              <span> for 7 days</span>
            </p>
            <p className="subscription-checkout__currency-equivalent" data-testid="text-international-price-equivalent">
              {internationalPriceLocal
                ? `${internationalCurrency === currency.currencyCode ? 'Local price' : 'Approx. local equivalent'}: ${internationalPriceLocal} ${currency.currencyCode}.`
                : `Local equivalent in ${currency.currencyCode} is temporarily unavailable.`}
              {' '}Checkout charges {formatMoney(internationalAmountMinor, internationalCurrency)} {internationalCurrency}.
            </p>
            <details className="subscription-checkout__payment-method-switch">
              <summary>Change payment method</summary>
              <button
                type="button"
                className="subscription-checkout__payment-region-switch"
                onClick={() => setPaymentRegionOverride('india')}
                data-testid="button-switch-india-payment"
              >
                Pay using Indian payment methods
              </button>
            </details>
            {!internationalCheckoutReady ? (
              <div className="subscription-checkout__international-unavailable" role="status" data-testid="status-international-checkout-unavailable">
                <CircleAlert size={17} aria-hidden="true" />
                <p>{config?.internationalUnavailableReason || 'International checkout is not available yet. Please use the India offer if it applies to you.'}</p>
              </div>
            ) : (
              <p className="subscription-checkout__international-note">
                Payment is handled in Razorpay Checkout and Premium access begins after verification.
              </p>
            )}
            {!isLoaded ? (
              <div className="subscription-checkout__auth-note" role="status">Checking your account…</div>
            ) : !isSignedIn ? (
              <div className="subscription-checkout__auth-note">
                Sign in to get a Premium pass.
                <Link href={`/sign-in?redirect_url=${encodeURIComponent(window.location.pathname)}`} data-testid="link-international-sign-in">Sign in</Link>
              </div>
            ) : (
              <button
                type="button"
                className="subscription-checkout__pay subscription-checkout__pay--international"
                disabled={!internationalCheckoutReady || checkoutBusy || adminAccess || Boolean(premiumPass?.hasPremiumAccess)}
                onClick={() => void beginInternationalCheckout()}
                data-testid="button-start-international-checkout"
                aria-label={internationalCheckoutReady ? 'Continue to international checkout' : 'International checkout unavailable'}
              >
                {createInternationalPass.isPending || verifyCheckout.isPending || awaitingPaymentVerification
                  ? <LoaderCircle size={17} className="subscription-checkout__spin" />
                  : <CreditCard size={17} />}
                {premiumPass?.hasPremiumAccess
                  ? 'Premium pass active'
                  : createInternationalPass.isPending
                    ? 'Preparing checkout'
                    : internationalCheckoutReady
                      ? 'Continue to checkout'
                      : 'International checkout unavailable'}
              </button>
            )}
          </section>
          )}

          <aside className="subscription-checkout__side">
            <div className="subscription-checkout__trust">
              <span className="subscription-checkout__trust-icon"><ShieldCheck size={19} /></span>
              <div>
                <h3>{selectedCheckoutReady ? 'Pay securely with Razorpay' : 'Payment checkout unavailable'}</h3>
                <p>
                  {selectedCheckoutReady
                    ? 'Continue opens Razorpay checkout. Payment details are handled there, and our server verifies payment before access begins.'
                    : selectedCheckoutUnavailableReason}
                </p>
              </div>
            </div>
            <div className="subscription-checkout__payment-flow">
              <Check size={18} aria-hidden="true" />
              <p>
                {config?.durationDays != null
                  ? `One payment gives ${config.durationDays} days of access, with no automatic renewal.`
                  : 'Payment is verified before Premium access is enabled.'}
              </p>
            </div>
          </aside>
        </div>

        {notice && (
          <div className={`subscription-checkout__notice is-${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'} data-testid={`status-checkout-${notice.type}`}>
            {notice.type === 'success' ? <Check size={18} /> : <CircleAlert size={18} />}
            <p>{notice.message}</p>
            {notice.type === 'error' && (
              <button type="button" onClick={() => { setNotice(null); void currentQuery.refetch(); }} data-testid="button-refresh-after-checkout-error">Refresh status</button>
            )}
          </div>
        )}

        <section className="subscription-checkout__status-area" aria-labelledby="premium-pass-status-title">
          <div className="subscription-checkout__section-heading">
            <div>
              <p className="subscription-checkout__kicker">ACCOUNT STATUS</p>
              <h2 id="premium-pass-status-title">Premium pass details</h2>
            </div>
            <button
              type="button"
              className="subscription-checkout__refresh"
              onClick={() => void currentQuery.refetch()}
              disabled={!isSignedIn || currentQuery.isFetching}
              data-testid="button-refresh-premium-pass"
            >
              {currentQuery.isFetching ? <LoaderCircle size={15} className="subscription-checkout__spin" /> : <CalendarClock size={15} />}
              Refresh pass status
            </button>
          </div>
          {!isLoaded || (isSignedIn && currentQuery.isLoading) ? (
            <div className="subscription-checkout__loading-status" role="status" data-testid="status-premium-pass-loading">
              <span /><span /><small>Loading Premium pass status</small>
            </div>
          ) : !isSignedIn ? (
            <div className="subscription-checkout__empty" data-testid="status-premium-pass-sign-in">
              <p>Sign in to see your Premium pass and payment history.</p>
            </div>
          ) : currentQuery.isError ? (
            <div className="subscription-checkout__query-error" role="alert" data-testid="status-premium-pass-error">
              <p>{errorMessage(currentQuery.error, 'Your Premium pass status could not be loaded.')}</p>
              <button type="button" onClick={() => { void currentQuery.refetch(); }} data-testid="button-retry-premium-pass">Try again</button>
            </div>
          ) : premiumPass ? (
            <PremiumPassDetails premiumPass={premiumPass} />
          ) : (
            <div className="subscription-checkout__empty" data-testid="status-no-premium-pass">
              <span className="subscription-checkout__empty-line" />
              <div><h3>No Premium pass yet</h3><p>Your one-time purchase and payment history will appear here.</p></div>
            </div>
          )}

          {isSignedIn && currentQuery.data && (
            <section className="subscription-checkout__payments" aria-labelledby="payment-history-title">
              <h3 id="payment-history-title">Payment history</h3>
              {currentQuery.data.payments.length ? (
                <ul>
                  {currentQuery.data.payments.map((payment) => (
                    <li key={payment.id} data-testid={`row-payment-${payment.id}`}>
                      <span><strong>{payment.status}</strong><small>{formatDate(payment.createdAt) || 'Date unavailable'}</small></span>
                      <span className="subscription-checkout__payment-amount" data-testid={`text-payment-amount-${payment.id}`}>{formatMoney(payment.amountMinor, payment.currency)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="subscription-checkout__payments-empty" data-testid="status-no-payments">No payments recorded.</p>
              )}
            </section>
          )}
        </section>

        <section className="subscription-checkout__faq" aria-labelledby="premium-pass-faq-title">
          <div className="subscription-checkout__section-heading">
            <div>
              <p className="subscription-checkout__kicker">PREMIUM PASS</p>
              <h2 id="premium-pass-faq-title">Frequently asked questions</h2>
            </div>
          </div>
          <div className="subscription-checkout__faq-list">
            <details className="subscription-checkout__faq-item" data-testid="faq-premium-duration">
              <summary>How long does the Premium pass last?</summary>
              <p>{`The pass lasts ${passDurationDays} days from confirmed payment.`}</p>
            </details>
            <details className="subscription-checkout__faq-item" data-testid="faq-premium-renewal">
              <summary>Does the pass renew automatically?</summary>
              <p>Premium is a one-time seven-day pass; it does not renew automatically.</p>
            </details>
            <details className="subscription-checkout__faq-item" data-testid="faq-premium-features">
              <summary>What does the pass unlock?</summary>
              <p>The Map stays free. Free allowances are 100 hotels, 50 restaurant listings, 10 attractions, 50 markets, and five Metro route/fare calculations each Bangkok day. A valid seven-day Premium pass unlocks the rest.</p>
            </details>
            <details className="subscription-checkout__faq-item" data-testid="faq-premium-refunds">
              <summary>What is the refund policy?</summary>
              <p>Successful Premium pass payments are non-refundable.</p>
            </details>
            <details className="subscription-checkout__faq-item" data-testid="faq-premium-cancellation">
              <summary>What is the cancellation policy?</summary>
              <p>{`No cancellation is needed. The pass ends after ${passDurationDays} days. You can close Razorpay checkout before completing payment.`}</p>
            </details>
            <details className="subscription-checkout__faq-item" data-testid="faq-premium-payment-methods">
              <summary>Which payment methods can I use?</summary>
              <p>Razorpay shows the methods available for your location at checkout; options can vary.</p>
            </details>
          </div>
        </section>

        <section className="subscription-checkout__terms" aria-labelledby="premium-pass-terms-title">
          <div className="subscription-checkout__terms-heading">
            <div>
              <p className="subscription-checkout__kicker">BEFORE YOU PAY</p>
              <h2 id="premium-pass-terms-title">Terms and conditions</h2>
              <p>Review these terms before payment.</p>
            </div>
          </div>
          <ul className="subscription-checkout__terms-list">
            <li>{`One-time amount: ${passPrice ?? 'the displayed amount'} for ${passDurationDays} days. Access begins after payment is verified.`}</li>
            <li>No automatic renewal; access expires when the pass period ends.</li>
            <li>Successful Premium pass payments are non-refundable.</li>
            <li>Razorpay shows the methods available for your location at checkout; options can vary.</li>
          </ul>
          <Link href="/terms-of-use" className="subscription-checkout__terms-link" data-testid="link-full-terms">
            Read the full Terms of Use
          </Link>
        </section>
      </div>
    </AppShell>
  );
}
