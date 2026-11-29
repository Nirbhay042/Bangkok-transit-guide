import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from 'wouter';
import {
  getGetCurrentSubscriptionQueryKey,
  getGetSubscriptionConfigQueryKey,
  useCancelCurrentSubscription,
  useCreateSubscription,
  useGetCurrentSubscription,
  useGetSubscriptionConfig,
  useVerifySubscriptionCheckout,
} from '@workspace/api-client-react';
import type { CurrentSubscription, SubscriptionCheckoutSession } from '@workspace/api-client-react';
import { ArrowLeft, CalendarClock, Check, CircleAlert, CreditCard, LoaderCircle, ShieldCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../lib/auth-client';
import './SubscriptionCheckout.css';

type RazorpaySuccess = {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
};

type RazorpayInstance = {
  open: () => void;
  on: (event: 'payment.failed', callback: (response: { error?: { description?: string; reason?: string } }) => void) => void;
};

type RazorpayOptions = {
  key: string;
  subscription_id: string;
  name: string;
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
    return new Intl.NumberFormat(undefined, { style: 'currency', currency })
      .format(amountMinor / (10 ** fractionDigits));
  } catch {
    return `${(amountMinor / 100).toFixed(2)} ${currency}`;
  }
}

function formatPeriod(period: string | null, interval: number | null) {
  if (!period) return null;
  const unit = period.replace(/ly$/, '');
  return interval && interval > 1 ? `Every ${interval} ${unit}s` : `Every ${unit}`;
}

function formatTerm(totalCycles: number | null | undefined, period: string | null, interval: number | null) {
  const billingPeriod = formatPeriod(period, interval);
  if (!totalCycles || !billingPeriod) return null;
  return `Fixed term: ${totalCycles} billing cycles (${billingPeriod.toLowerCase()}).`;
}

function formatDate(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long', day: 'numeric' }).format(date);
}

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof Error && error.message) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') return error.message;
  return fallback;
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

function SubscriptionDetails({ subscription }: { subscription: CurrentSubscription }) {
  const period = formatPeriod(subscription.period, subscription.interval);
  const ends = formatDate(subscription.currentPeriodEndsAt);
  const statusLabel = subscription.cancelAtCycleEnd ? 'Cancellation scheduled' : subscription.status;
  return (
    <section className="subscription-checkout__current" aria-labelledby="current-subscription-title" data-testid="panel-current-subscription">
      <div className="subscription-checkout__current-mark" aria-hidden="true"><Check size={20} /></div>
      <div className="subscription-checkout__current-copy">
        <p className="subscription-checkout__kicker">Your subscription</p>
        <h2 id="current-subscription-title" data-testid="text-current-plan">{subscription.planName}</h2>
        <p className="subscription-checkout__current-meta" data-testid="status-current-subscription">
          {statusLabel}{period ? ` · ${period}` : ''}
        </p>
        {ends && <p className="subscription-checkout__renewal" data-testid="text-current-period-end">
          {subscription.cancelAtCycleEnd ? 'Access continues through' : 'Current period ends'} {ends}
        </p>}
      </div>
      <span className={`subscription-checkout__badge${subscription.hasPremiumAccess ? ' is-active' : ''}`} data-testid="status-premium-access">
        {subscription.hasPremiumAccess ? 'Access active' : 'No active access'}
      </span>
    </section>
  );
}

function canCancelSubscription(subscription: CurrentSubscription) {
  return !subscription.cancelAtCycleEnd
    && ['created', 'authenticated', 'active', 'pending', 'halted', 'paused'].includes(subscription.status);
}

export default function SubscriptionCheckout() {
  const { isLoaded, isSignedIn } = useAuth();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [cancelConfirm, setCancelConfirm] = useState(false);
  const configQuery = useGetSubscriptionConfig({
    query: { queryKey: getGetSubscriptionConfigQueryKey(), refetchOnWindowFocus: false },
  });
  const currentQuery = useGetCurrentSubscription({
    query: {
      queryKey: getGetCurrentSubscriptionQueryKey(),
      enabled: Boolean(isLoaded && isSignedIn),
      refetchOnWindowFocus: false,
    },
  });
  const createSubscription = useCreateSubscription();
  const verifyCheckout = useVerifySubscriptionCheckout();
  const cancelSubscription = useCancelCurrentSubscription();
  const config = configQuery.data;
  const subscription = currentQuery.data?.subscription ?? null;
  const checkoutBusy = createSubscription.isPending || verifyCheckout.isPending;
  const canStartCheckout = Boolean(config?.checkoutAvailable && isSignedIn && !checkoutBusy && !subscription?.hasPremiumAccess);

  const refreshStatus = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetCurrentSubscriptionQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetSubscriptionConfigQueryKey() }),
    ]);
  };

  const launchCheckout = async (session: SubscriptionCheckoutSession) => {
    const available = await loadRazorpay();
    if (!available || !window.Razorpay) throw new Error('Checkout is unavailable in this browser. Please try again later.');
    const checkout = new window.Razorpay({
      key: session.keyId,
      subscription_id: session.razorpaySubscriptionId,
      name: 'Bangkok Transit Guide',
      description: session.planDescription || session.planName,
      theme: { color: '#28574f' },
      modal: {
        ondismiss: () => setNotice({ type: 'info', message: 'Checkout was closed. No payment was confirmed.' }),
      },
      handler: async (response) => {
        setNotice({ type: 'info', message: 'Payment received. Confirming the subscription securely…' });
        try {
          const result = await verifyCheckout.mutateAsync({
            data: {
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySubscriptionId: response.razorpay_subscription_id,
              razorpaySignature: response.razorpay_signature,
            },
          });
          await refreshStatus();
          setNotice({
            type: result.verified && result.hasPremiumAccess ? 'success' : 'info',
            message: result.message || (result.hasPremiumAccess ? 'Your subscription is confirmed.' : 'Payment is being confirmed. Check your status again shortly.'),
          });
        } catch (error) {
          setNotice({ type: 'error', message: errorMessage(error, 'We could not verify this checkout. Please retry status refresh.') });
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
      const session = await createSubscription.mutateAsync(undefined);
      await launchCheckout(session);
    } catch (error) {
      setNotice({ type: 'error', message: errorMessage(error, 'Checkout could not be started. Please try again.') });
    }
  };

  const cancelCurrent = async () => {
    if (!subscription) return;
    try {
      await cancelSubscription.mutateAsync({ id: subscription.id });
      setCancelConfirm(false);
      await refreshStatus();
      setNotice({ type: 'success', message: 'Cancellation has been scheduled for the end of the current billing period.' });
    } catch (error) {
      setNotice({ type: 'error', message: errorMessage(error, 'Cancellation could not be scheduled. Please try again.') });
    }
  };

  return (
    <AppShell
      eyebrow="ACCOUNT · SUBSCRIPTION"
      title="Manage your subscription."
      intro="Review the configured plan and your current subscription status."
      className="subscription-checkout-shell"
    >
      <div className="subscription-checkout">
        <Link href="/settings" className="subscription-checkout__back" data-testid="link-back-settings">
          <ArrowLeft size={15} aria-hidden="true" /> Back to settings
        </Link>

        <div className="subscription-checkout__layout">
          <section className="subscription-checkout__offer" aria-labelledby="offer-title">
            <div className="subscription-checkout__offer-top">
              <span className="subscription-checkout__offer-index">01 / MEMBERSHIP</span>
              <span className="subscription-checkout__seal"><ShieldCheck size={17} /> Secure checkout</span>
            </div>

            {configQuery.isLoading ? (
              <div className="subscription-checkout__skeleton" data-testid="status-plan-loading" role="status" aria-label="Loading subscription details">
                <span /><span /><span />
              </div>
            ) : configQuery.isError ? (
              <div className="subscription-checkout__query-error" role="alert" data-testid="status-plan-error">
                <p>{errorMessage(configQuery.error, 'Subscription details could not be loaded.')}</p>
                <button type="button" onClick={() => { void configQuery.refetch(); }} data-testid="button-retry-plan">Try again</button>
              </div>
            ) : (
              <>
                <p className="subscription-checkout__kicker">Bangkok Transit Guide</p>
                <h2 id="offer-title" data-testid="text-plan-name">{config?.planName || 'Subscription'}</h2>
                {config?.planDescription && <p className="subscription-checkout__description" data-testid="text-plan-description">{config.planDescription}</p>}
                {config?.amountMinor != null && config.currency && (
                  <div className="subscription-checkout__price" data-testid="text-plan-price">
                    <strong>{formatMoney(config.amountMinor, config.currency)}</strong>
                    {formatPeriod(config.period, config.interval) && <span>{formatPeriod(config.period, config.interval)}</span>}
                  </div>
                )}
                {formatTerm(config?.totalCycles, config?.period ?? null, config?.interval ?? null) && (
                  <p className="subscription-checkout__term" data-testid="text-plan-term">
                    {formatTerm(config?.totalCycles, config?.period ?? null, config?.interval ?? null)}
                  </p>
                )}
                {config?.amountMinor != null && config.currency && config.totalCycles && (
                  <p className="subscription-checkout__total" data-testid="text-plan-total">
                    {`Total for ${config.totalCycles} charges: ${formatMoney(config.amountMinor * config.totalCycles, config.currency)} before applicable taxes.`}
                  </p>
                )}
                <div className="subscription-checkout__divider" />
                {config?.checkoutAvailable && (
                  <p className="subscription-checkout__fineprint">
                    {config.testModeOnly
                      ? 'Checkout is running in test mode. No live payment will be taken.'
                      : 'Live checkout is enabled. Real payment will be taken by Razorpay if you confirm.'}
                  </p>
                )}
                {!config?.checkoutAvailable && (
                  <div className="subscription-checkout__unavailable" role="status" data-testid="status-checkout-unavailable">
                    <CircleAlert size={18} aria-hidden="true" />
                    <div>
                      <strong>Checkout is unavailable</strong>
                      <p>{config?.unavailableReason || 'The subscription offer cannot be started right now. Please check back later.'}</p>
                    </div>
                  </div>
                )}
                {!isLoaded ? (
                  <div className="subscription-checkout__auth-note" role="status" data-testid="status-auth-loading">Checking your account…</div>
                ) : !isSignedIn ? (
                  <div className="subscription-checkout__auth-note" data-testid="status-sign-in-required">
                    Sign in to manage a subscription.
                    <Link href={`/sign-in?redirect_url=${encodeURIComponent(window.location.pathname)}`} data-testid="link-subscription-sign-in">Sign in</Link>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="subscription-checkout__pay"
                    disabled={!canStartCheckout}
                    onClick={() => void beginCheckout()}
                    data-testid="button-start-checkout"
                  >
                    {checkoutBusy ? <LoaderCircle size={17} className="subscription-checkout__spin" /> : <CreditCard size={17} />}
                    {checkoutBusy ? 'Preparing checkout' : subscription?.hasPremiumAccess ? 'Subscription active' : 'Continue to checkout'}
                  </button>
                )}
              </>
            )}
          </section>

          <aside className="subscription-checkout__side">
            <div className="subscription-checkout__trust">
              <span className="subscription-checkout__trust-icon"><ShieldCheck size={19} /></span>
              <div>
                <h3>Payment handled securely</h3>
                <p>Checkout opens directly with Razorpay. Card details are never stored by this page.</p>
              </div>
            </div>
            <div className="subscription-checkout__side-note">
              <span className="subscription-checkout__side-number">A</span>
              <p>Subscription status is confirmed by our server after checkout. A browser message alone never activates access.</p>
            </div>
            <div className="subscription-checkout__side-note">
              <span className="subscription-checkout__side-number">B</span>
              <p>Keep this page open until verification finishes. You can refresh your status at any time.</p>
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

        <section className="subscription-checkout__status-area" aria-labelledby="subscription-status-title">
          <div className="subscription-checkout__section-heading">
            <div>
              <p className="subscription-checkout__kicker">ACCOUNT STATUS</p>
              <h2 id="subscription-status-title">Subscription details</h2>
            </div>
            <button
              type="button"
              className="subscription-checkout__refresh"
              onClick={() => void currentQuery.refetch()}
              disabled={!isSignedIn || currentQuery.isFetching}
              data-testid="button-refresh-subscription"
            >
              {currentQuery.isFetching ? <LoaderCircle size={15} className="subscription-checkout__spin" /> : <CalendarClock size={15} />}
              Refresh status
            </button>
          </div>
          {!isLoaded || (isSignedIn && currentQuery.isLoading) ? (
            <div className="subscription-checkout__loading-status" role="status" data-testid="status-subscription-loading">
              <span /><span /><small>Loading subscription status</small>
            </div>
          ) : !isSignedIn ? (
            <div className="subscription-checkout__empty" data-testid="status-subscription-sign-in">
              <p>Sign in to see your subscription and payment history.</p>
            </div>
          ) : currentQuery.isError ? (
            <div className="subscription-checkout__query-error" role="alert" data-testid="status-subscription-error">
              <p>{errorMessage(currentQuery.error, 'Your subscription status could not be loaded.')}</p>
              <button type="button" onClick={() => { void currentQuery.refetch(); }} data-testid="button-retry-subscription">Try again</button>
            </div>
          ) : subscription ? (
            <>
              <SubscriptionDetails subscription={subscription} />
              {canCancelSubscription(subscription) && (
                <div className="subscription-checkout__cancel">
                  {cancelConfirm ? (
                    <div className="subscription-checkout__confirm" data-testid="panel-cancel-confirm">
                      <p>Schedule cancellation at the end of the current billing period?</p>
                      <button type="button" className="subscription-checkout__cancel-confirm" onClick={() => void cancelCurrent()} disabled={cancelSubscription.isPending} data-testid="button-confirm-cancel">
                        {cancelSubscription.isPending ? 'Scheduling…' : 'Confirm cancellation'}
                      </button>
                      <button type="button" className="subscription-checkout__cancel-dismiss" onClick={() => setCancelConfirm(false)} data-testid="button-dismiss-cancel">Keep subscription</button>
                    </div>
                  ) : (
                    <button type="button" className="subscription-checkout__cancel-link" onClick={() => setCancelConfirm(true)} data-testid="button-cancel-subscription">
                      Cancel subscription
                    </button>
                  )}
                </div>
              )}
              {subscription.cancelAtCycleEnd && (
                <p className="subscription-checkout__scheduled" role="status" data-testid="status-cancellation-scheduled">Cancellation is scheduled. Your access remains until the current period ends.</p>
              )}
            </>
          ) : (
            <div className="subscription-checkout__empty" data-testid="status-no-subscription">
              <span className="subscription-checkout__empty-line" />
              <div><h3>No subscription yet</h3><p>When you subscribe, its status and payment history will appear here.</p></div>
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
      </div>
    </AppShell>
  );
}
