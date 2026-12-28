import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'wouter';
import {
  getGetCurrentPremiumPassQueryKey,
  getGetPremiumPassConfigQueryKey,
  getGetSubscriptionAccessPolicyQueryKey,
  useCreateInternationalPremiumPass,
  useCreatePremiumPass,
  useGetCurrentPremiumPass,
  useGetPremiumPassConfig,
  useGetSubscriptionAccessPolicy,
  useVerifyPremiumPassCheckout,
} from '@workspace/api-client-react';
import type { CurrentPremiumPass, PremiumPassCheckoutSession } from '@workspace/api-client-react';
import { CalendarClock, Check, CircleAlert, CreditCard, Crown, LoaderCircle, LockKeyhole, ShieldCheck } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { TransitBrandLockup } from '../components/TransitBrandMark';
import { useAuth } from '../lib/auth-client';
import { getSafeErrorMessage } from '../lib/connectionStatus';
import { useLocalCurrency } from '../lib/currencyDisplay';
import './SubscriptionCheckout.css';

type RazorpaySuccess = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

type CheckoutPaymentMethod = 'upi' | 'card' | 'netbanking' | 'paypal';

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
  config?: {
    display: {
      blocks: Record<string, {
        name: string;
        instruments: Array<{ method: string; wallets?: string[] }>;
      }>;
      sequence: string[];
      preferences: { show_default_blocks: boolean };
    };
  };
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

function BangkokNightScene() {
  return (
    <svg className="subscription-checkout__scene-svg" viewBox="0 0 513 420" preserveAspectRatio="xMaxYMid slice" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="subscription-pass-sky-grad" x1="0%" y1="0%" x2="100%" y2="75%">
          <stop offset="0%" stopColor="#041c44" />
          <stop offset="42%" stopColor="#193b71" />
          <stop offset="72%" stopColor="#4e6a9c" />
          <stop offset="100%" stopColor="#6e86b2" />
        </linearGradient>
        <radialGradient id="subscription-pass-sunset-glow" cx="76%" cy="38%" r="42%">
          <stop offset="0%" stopColor="#f2b272" stopOpacity=".72" />
          <stop offset="38%" stopColor="#b87e6e" stopOpacity=".45" />
          <stop offset="74%" stopColor="#3c5280" stopOpacity=".18" />
          <stop offset="100%" stopColor="#0a244f" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="subscription-pass-gold-temple" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffe089" />
          <stop offset="38%" stopColor="#f3a938" />
          <stop offset="78%" stopColor="#b86b1a" />
          <stop offset="100%" stopColor="#5e3310" />
        </linearGradient>
        <radialGradient id="subscription-pass-spire-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffba52" stopOpacity=".38" />
          <stop offset="100%" stopColor="#ffba52" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="subscription-pass-train-white" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e5edf7" />
          <stop offset="55%" stopColor="#cdd8e8" />
          <stop offset="100%" stopColor="#9fb1c9" />
        </linearGradient>
        <linearGradient id="subscription-pass-train-side" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#17335c" />
          <stop offset="40%" stopColor="#7c93b5" />
          <stop offset="100%" stopColor="#d8e3f0" />
        </linearGradient>
        <linearGradient id="subscription-pass-windshield" x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="#223e66" />
          <stop offset="30%" stopColor="#0b1729" />
          <stop offset="70%" stopColor="#040a16" />
          <stop offset="100%" stopColor="#162947" />
        </linearGradient>
        <radialGradient id="subscription-pass-headlight-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff8d6" stopOpacity="1" />
          <stop offset="28%" stopColor="#ffc973" stopOpacity=".82" />
          <stop offset="65%" stopColor="#f28c38" stopOpacity=".28" />
          <stop offset="100%" stopColor="#f28c38" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="subscription-pass-track-deck" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#294066" />
          <stop offset="35%" stopColor="#132544" />
          <stop offset="100%" stopColor="#071630" />
        </linearGradient>
      </defs>
      <rect width="513" height="420" fill="url(#subscription-pass-sky-grad)" />
      <rect width="513" height="310" fill="url(#subscription-pass-sunset-glow)" />
      <g fill="#89a1c9" opacity=".14">
        <ellipse cx="420" cy="64" rx="140" ry="22" />
        <ellipse cx="320" cy="118" rx="135" ry="18" fill="#d9a690" opacity=".13" />
        <ellipse cx="475" cy="128" rx="95" ry="14" fill="#c79586" opacity=".16" />
      </g>
      <g fill="#212f4a" opacity=".88">
        <rect x="262" y="176" width="16" height="58" rx="1" />
        <rect x="282" y="162" width="14" height="72" />
        <rect x="301" y="148" width="22" height="86" />
        <rect x="305" y="142" width="14" height="8" />
        <rect x="328" y="170" width="18" height="64" />
        <rect x="448" y="142" width="26" height="90" opacity=".65" />
        <rect x="478" y="114" width="20" height="118" opacity=".52" />
      </g>
      <g fill="#f7c873" opacity=".45">
        <rect x="306" y="156" width="2" height="2" /><rect x="313" y="156" width="2" height="2" />
        <rect x="306" y="164" width="2" height="2" /><rect x="316" y="168" width="2" height="2" />
        <rect x="286" y="172" width="2" height="2" /><rect x="332" y="180" width="2" height="2" />
      </g>
      <circle cx="398" cy="156" r="88" fill="url(#subscription-pass-spire-halo)" />
      <g transform="translate(345 134)">
        <polygon points="10,0 13,22 7,22" fill="url(#subscription-pass-gold-temple)" />
        <polygon points="10,18 16,42 4,42" fill="url(#subscription-pass-gold-temple)" />
        <polygon points="10,36 20,76 0,76" fill="url(#subscription-pass-gold-temple)" />
        <line x1="10" y1="0" x2="10" y2="76" stroke="#fff2b8" strokeWidth=".6" opacity=".55" />
      </g>
      <g transform="translate(454 118)" opacity=".9">
        <polygon points="11,0 14,24 8,24" fill="url(#subscription-pass-gold-temple)" />
        <polygon points="11,20 19,52 3,52" fill="url(#subscription-pass-gold-temple)" />
        <polygon points="11,44 24,95 -2,95" fill="#2c2a3a" />
        <polygon points="11,46 18,90 4,90" fill="url(#subscription-pass-gold-temple)" opacity=".55" />
      </g>
      <g transform="translate(364 62)">
        <line x1="35" y1="0" x2="35" y2="18" stroke="#ffe599" strokeWidth="2" />
        <polygon points="35,12 40,36 30,36" fill="url(#subscription-pass-gold-temple)" />
        <polygon points="35,30 46,60 24,60" fill="url(#subscription-pass-gold-temple)" />
        <path d="M22 58h26l6 30H16z" fill="url(#subscription-pass-gold-temple)" />
        <path d="M18 86h34l10 40H8z" fill="url(#subscription-pass-gold-temple)" />
        <path d="M10 122h50l12 36H-2z" fill="url(#subscription-pass-gold-temple)" />
        <rect x="25" y="57" width="20" height="3" fill="#6b3e12" opacity=".65" />
        <rect x="19" y="84" width="32" height="4" fill="#5e320c" opacity=".7" />
        <rect x="12" y="120" width="46" height="4.5" fill="#522a08" opacity=".72" />
        <path d="M35 18v134M29 60l-4 92M41 60l4 92" fill="none" stroke="#ffebae" strokeWidth=".8" opacity=".48" />
        <rect x="33" y="96" width="4" height="10" rx="2" fill="#fff2be" opacity=".85" />
        <rect x="22" y="132" width="4" height="11" rx="2" fill="#ffdf8d" opacity=".75" />
        <rect x="44" y="132" width="4" height="11" rx="2" fill="#ffdf8d" opacity=".75" />
      </g>
      <path d="M180 224q70-18 130-8 70-14 203 2v37H180z" fill="#0d1e3b" opacity=".92" />
      <path d="m185 222 328 18v105H170z" fill="url(#subscription-pass-track-deck)" />
      <path d="M185 222q150 10 328 30" stroke="#6d86ad" strokeWidth="2" fill="none" opacity=".55" />
      <path d="M185 226q155 12 328 36" stroke="#2f4970" strokeWidth="3" fill="none" opacity=".7" />
      <path d="M275 244q120 12 238 32" stroke="#85a2cc" strokeWidth="1.2" fill="none" opacity=".35" />
      <g id="subscription-pass-train-cars">
        <path d="m192 216 226-72 6 84-232-4z" fill="url(#subscription-pass-train-side)" />
        <path d="m192 216 230-76v10l-230 68z" fill="#dbe6f5" />
        <path d="m195 217 224-65v34l-224 34z" fill="#0c1c36" />
        <polygon points="396,159 415,154 415,184 396,187" fill="#1b3357" />
        <polygon points="368,167 390,161 390,188 368,191" fill="#182f50" />
        <polygon points="342,175 362,169 362,192 342,195" fill="#1d3559" />
        <polygon points="320,181 337,176 337,196 320,198" fill="#172c4d" />
        <polygon points="298,187 315,183 315,199 298,201" fill="#182e4e" />
        <polygon points="274,194 292,189 292,202 274,204" fill="#142744" />
        <polygon points="374,175 384,172 384,183 374,185" fill="#f7b96b" opacity=".28" />
        <polygon points="348,180 356,178 356,188 348,190" fill="#f7b96b" opacity=".22" />
        <polygon points="304,191 311,189 311,196 304,197" fill="#f7b96b" opacity=".25" />
        <path d="m192 220 229-34v14l-229 22z" fill="#174494" />
        <path d="m192 222 229-23v9l-229 15z" fill="#b82c3a" />
        <path d="m192 223 229-15v11l-229 5z" fill="#d3deee" />
        <line x1="392" y1="154" x2="392" y2="220" stroke="#0c1d38" strokeWidth="1.3" opacity=".7" />
        <line x1="364" y1="163" x2="364" y2="221" stroke="#0c1d38" strokeWidth="1.2" opacity=".65" />
        <line x1="339" y1="170" x2="339" y2="222" stroke="#0c1d38" strokeWidth="1" opacity=".6" />
        <line x1="316" y1="177" x2="316" y2="222" stroke="#0c1d38" strokeWidth=".9" opacity=".55" />
      </g>
      <ellipse cx="458" cy="240" rx="68" ry="12" fill="#030d1e" opacity=".92" />
      <g id="subscription-pass-train-front">
        <path d="M413 152Q415 137 438 136h40Q497 138 502 158l6 56q1 15-16 17h-64q-15-2-17-17z" fill="url(#subscription-pass-train-white)" stroke="#eff5fc" strokeWidth=".8" />
        <path d="M424 142Q458 138 489 142" stroke="#fff" strokeWidth="2" fill="none" opacity=".65" />
        <path d="M424 151Q458 147 492 151Q497 153 498 162l4 40q0 7-10 8h-64q-10-1-10-8l3-41q0-8 3-10z" fill="url(#subscription-pass-windshield)" stroke="#162947" strokeWidth="1.2" />
        <rect x="435" y="153" width="46" height="5.5" rx="2" fill="#050b16" />
        <line x1="441" y1="155.8" x2="475" y2="155.8" stroke="#f0ab55" strokeWidth="1.4" strokeDasharray="2 2" opacity=".8" />
        <path d="M426 161h27l-17 35h-14z" fill="#638bc2" opacity=".16" />
        <path d="M475 161h16l4 32h-12z" fill="#8cb0e0" opacity=".14" />
        <line x1="458" y1="201" x2="471" y2="177" stroke="#0c1524" strokeWidth="2" strokeLinecap="round" />
        <circle cx="461" cy="186" r="7.5" fill="#1b1408" stroke="#f5b833" strokeWidth="1.3" />
        <path d="M461 180.5 465.2 185.5 461 191.5 456.8 185.5z" fill="#ffd866" />
        <circle cx="461" cy="185.8" r="2.2" fill="#b87114" />
        <path d="M412 212Q458 215 507 212L508 220Q458 223 413 220z" fill="#164a9e" />
        <path d="M413 220Q458 223 508 220L507 225Q458 228 415 225z" fill="#c72f3d" />
        <ellipse cx="430" cy="218" rx="7.5" ry="4.2" fill="#fff7d4" />
        <ellipse cx="494" cy="218" rx="7.5" ry="4.2" fill="#fff7d4" />
        <circle cx="430" cy="218" r="19" fill="url(#subscription-pass-headlight-glow)" />
        <circle cx="494" cy="218" r="19" fill="url(#subscription-pass-headlight-glow)" />
        <path d="M424 230h71l-5 8h-61z" fill="#071326" />
      </g>
      <rect x="336" y="232" width="177" height="5" rx="2" fill="#3a5275" opacity=".82" />
      <rect x="336" y="237" width="177" height="3.5" fill="#112442" />
    </svg>
  );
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
  const [, setLocation] = useLocation();
  const subscriptionPolicy = useGetSubscriptionAccessPolicy({
    query: {
      queryKey: getGetSubscriptionAccessPolicyQueryKey(),
      staleTime: 0,
      refetchInterval: 15_000,
      refetchOnWindowFocus: true,
    },
  });
  const limitsEnabled = subscriptionPolicy.data?.enabled === true && !subscriptionPolicy.isError;
  useEffect(() => {
    if (subscriptionPolicy.data?.enabled === false || subscriptionPolicy.isError) setLocation('/');
  }, [setLocation, subscriptionPolicy.data?.enabled, subscriptionPolicy.isError]);
  const currency = useLocalCurrency();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [awaitingPaymentVerification, setAwaitingPaymentVerification] = useState(false);
  const [selectedIndiaDuration, setSelectedIndiaDuration] = useState<7 | 14>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('plan') === 'pro' || params.get('duration') === '14' ? 14 : 7;
  });
  const configQuery = useGetPremiumPassConfig({ currency: currency.currencyCode }, {
    query: {
      queryKey: getGetPremiumPassConfigQueryKey({ currency: currency.currencyCode }),
      enabled: currency.isReady && limitsEnabled,
      refetchOnWindowFocus: false,
    },
  });
  const currentQuery = useGetCurrentPremiumPass({
    query: {
      queryKey: getGetCurrentPremiumPassQueryKey(),
      enabled: Boolean(isLoaded && isSignedIn && limitsEnabled),
      refetchOnWindowFocus: false,
    },
  });
  const createPass = useCreatePremiumPass();
  const createInternationalPass = useCreateInternationalPremiumPass();
  const verifyCheckout = useVerifyPremiumPassCheckout();
  const config = configQuery.data;
  const premiumPass = currentQuery.data?.pass ?? null;
  const adminAccess = currentQuery.data?.adminAccess === true;
  const paymentRegion = currency.countryCode === 'IN' || currency.currencyCode === 'INR'
    ? 'india'
    : 'international';
  const indiaOffers = config?.offers ?? [];
  const selectedIndiaOffer = indiaOffers.find((offer) => offer.durationDays === selectedIndiaDuration) ?? indiaOffers[0];
  const internationalOffers = config?.internationalOffers ?? [];
  const selectedInternationalOffer = internationalOffers.find((offer) => offer.durationDays === selectedIndiaDuration);
  const paypalUsdOffers = config?.paypalUsdOffers ?? [];
  const selectedPaypalUsdOffer = paypalUsdOffers.find((offer) => offer.durationDays === selectedIndiaDuration);
  const indiaAmount = selectedIndiaOffer
    ? amountFromMinor(selectedIndiaOffer.amountMinor, selectedIndiaOffer.currency)
    : null;
  const indiaAmountInLocal = indiaAmount === null || !selectedIndiaOffer
    ? null
    : currency.convert(indiaAmount, selectedIndiaOffer.currency);
  const indiaUsdEquivalent = indiaAmountInLocal === null
    ? null
    : currency.formatInCurrency(indiaAmountInLocal, 'USD');
  const passDurationDays = paymentRegion === 'india'
    ? selectedIndiaOffer?.durationDays ?? selectedIndiaDuration
    : selectedInternationalOffer?.durationDays ?? selectedIndiaDuration;
  const passPrice = paymentRegion === 'india'
    ? selectedIndiaOffer
      ? `${formatMoney(selectedIndiaOffer.amountMinor, selectedIndiaOffer.currency)} ${selectedIndiaOffer.currency}`
      : null
    : selectedInternationalOffer
      ? `${formatMoney(selectedInternationalOffer.amountMinor, selectedInternationalOffer.currency)} ${selectedInternationalOffer.currency}`
      : null;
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
    selectedCheckoutReady
    && limitsEnabled
    && (paymentRegion === 'india' ? Boolean(selectedIndiaOffer) : Boolean(selectedInternationalOffer))
    && isSignedIn
    && !checkoutBusy
    && (!premiumPass?.hasPremiumAccess || adminAccess),
  );

  const refreshStatus = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: getGetCurrentPremiumPassQueryKey() }),
      queryClient.invalidateQueries({ queryKey: getGetPremiumPassConfigQueryKey() }),
    ]);
  };

  const launchCheckout = async (
    session: PremiumPassCheckoutSession,
    paymentMethod?: CheckoutPaymentMethod,
  ) => {
    const available = await loadRazorpay();
    if (!available || !window.Razorpay) throw new Error('Checkout is unavailable in this browser. Please try again later.');
    const methodNames: Record<Exclude<CheckoutPaymentMethod, 'paypal'>, string> = {
      upi: 'Pay via UPI',
      card: 'Pay via Cards',
      netbanking: 'Pay via Net Banking',
    };
    const instruments: Record<Exclude<CheckoutPaymentMethod, 'paypal'>, { method: string; wallets?: string[] }> = {
      upi: { method: 'upi' },
      card: { method: 'card' },
      netbanking: { method: 'netbanking' },
    };
    // Razorpay Standard Checkout lists PayPal automatically when enabled for
    // the merchant and selected currency. Filtering to a wallet instrument can
    // make Checkout report that no appropriate payment method is available.
    const displayConfiguration = paymentMethod && paymentMethod !== 'paypal'
      ? {
          display: {
            blocks: {
              selected_method: {
                name: methodNames[paymentMethod],
                instruments: [instruments[paymentMethod]],
              },
            },
            sequence: ['block.selected_method'],
            preferences: { show_default_blocks: false },
          },
        }
      : undefined;
    const checkout = new window.Razorpay({
      key: session.keyId,
      order_id: session.orderId,
      amount: session.amountMinor,
      currency: session.currency,
      name: 'Bangkok Transit Guide',
      image: new URL(`${import.meta.env.BASE_URL}bangkok-transit-guide-symbol.png`, window.location.origin).toString(),
      description: session.planDescription || session.planName,
      theme: { color: '#234d73' },
      ...(displayConfiguration ? { config: displayConfiguration } : {}),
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
              message: `Your payment is confirmed and Premium access is active for ${session.durationDays} days.`,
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

  const beginCheckout = async (
    duration: 7 | 14 = selectedIndiaDuration,
    paymentMethod?: CheckoutPaymentMethod,
  ) => {
    setSelectedIndiaDuration(duration);
    setNotice(null);
    if (!limitsEnabled) {
      setLocation('/');
      return;
    }
    if (!isLoaded) return;
    if (!isSignedIn) {
      setLocation(`/sign-in?redirect_url=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    if (premiumPass?.hasPremiumAccess && !adminAccess) {
      setNotice({ type: 'info', message: 'Your Premium pass is already active.' });
      return;
    }
    if (!checkoutReady) {
      setNotice({ type: 'error', message: selectedCheckoutUnavailableReason });
      return;
    }
    if (checkoutBusy) return;
    const offer = indiaOffers.find((item) => item.durationDays === duration);
    try {
      if (!offer || (offer.durationDays !== 7 && offer.durationDays !== 14)) {
        throw new Error('The selected India offer is unavailable. Please choose an available plan.');
      }
      const session = await createPass.mutateAsync({ data: { durationDays: offer.durationDays } });
      await launchCheckout(session, paymentMethod);
    } catch (error) {
      setNotice({ type: 'error', message: errorMessage(error, 'Checkout could not be started. Please try again.') });
    }
  };

  const beginInternationalCheckout = async (
    paymentMethod?: CheckoutPaymentMethod,
    duration: 7 | 14 = selectedIndiaDuration,
    targetCurrency = paymentRegion === 'india' ? 'USD' : currency.currencyCode,
  ) => {
    setSelectedIndiaDuration(duration);
    setNotice(null);
    if (!limitsEnabled) {
      setLocation('/');
      return;
    }
    try {
      const session = await createInternationalPass.mutateAsync({
        data: { durationDays: duration, currency: targetCurrency },
      });
      await launchCheckout(session, paymentMethod);
    } catch (error) {
      setNotice({ type: 'error', message: errorMessage(error, 'International checkout could not be started. Please try again.') });
    }
  };

  const beginSelectedPaymentMethod = async (paymentMethod: CheckoutPaymentMethod) => {
    setNotice(null);
    if (!limitsEnabled) {
      setLocation('/');
      return;
    }
    if (!isLoaded) return;
    if (!isSignedIn) {
      setLocation(`/sign-in?redirect_url=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    if (premiumPass?.hasPremiumAccess && !adminAccess) {
      setNotice({ type: 'info', message: 'Your Premium pass is already active.' });
      return;
    }
    if (checkoutBusy) return;

    const usesInternationalOrder = paymentMethod === 'paypal' || paymentRegion !== 'india';
    const methodCheckoutReady = usesInternationalOrder ? internationalCheckoutReady : checkoutReady;
    if (!methodCheckoutReady) {
      setNotice({
        type: 'error',
        message: usesInternationalOrder
          ? config?.internationalUnavailableReason || 'International checkout is not available yet.'
          : selectedCheckoutUnavailableReason,
      });
      return;
    }

    if (usesInternationalOrder) {
      await beginInternationalCheckout(
        paymentMethod,
        selectedIndiaOffer?.durationDays === 14 ? 14 : selectedIndiaDuration,
        paymentRegion === 'india' ? 'USD' : currency.currencyCode,
      );
      return;
    }
    await beginCheckout(selectedIndiaOffer?.durationDays === 14 ? 14 : 7, paymentMethod);
  };

  if (!limitsEnabled) return null;

  return (
    <AppShell
      eyebrow="SECURE CHECKOUT"
      title="Subscribe to unlock your Premium travel experience."
      intro="Choose your plan and complete your payment securely."
      hideHeading
      className="subscription-checkout-shell"
    >
      <div className="subscription-checkout">
        <div className="subscription-checkout__layout">
          {isSignedIn && currentQuery.isPending ? (
          <section className="subscription-checkout__international" role="status" data-testid="status-access-loading">
            Checking your account access…
          </section>
          ) : currency.isLoading ? (
          <section className="subscription-checkout__checkout-card" role="status" data-testid="status-currency-loading">
            Detecting your country and local currency…
          </section>
          ) : (
          <section className="subscription-checkout__checkout-card" aria-labelledby="offer-title" data-testid={paymentRegion === 'india' ? 'panel-india-offer' : 'panel-international-offer'}>
            <div className="subscription-checkout__skyline" aria-hidden="true">
              <svg className="subscription-checkout__skyline-left" viewBox="0 0 220 110" fill="none" preserveAspectRatio="xMinYMax slice">
                <g fill="#c9dcf3" opacity=".48">
                  <rect x="0" y="66" width="18" height="44" />
                  <rect x="20" y="54" width="22" height="56" />
                  <rect x="26" y="46" width="10" height="8" />
                  <rect x="44" y="62" width="16" height="48" />
                  <polygon points="71,36 74,56 68,56" />
                  <polygon points="71,52 78,76 64,76" />
                  <rect x="63" y="76" width="16" height="34" />
                  <rect x="82" y="74" width="14" height="36" opacity=".72" />
                  <rect x="98" y="84" width="18" height="26" opacity=".52" />
                  <rect x="118" y="92" width="26" height="18" opacity=".34" />
                </g>
                <path d="M0 110V86L24 82L48 88L84 94L150 104V110H0Z" fill="#dceaf8" opacity=".55" />
              </svg>
              <svg className="subscription-checkout__skyline-right" viewBox="0 0 260 150" fill="none" preserveAspectRatio="xMaxYMax slice">
                <g fill="#c8dcf4" opacity=".38">
                  <rect x="18" y="128" width="26" height="22" />
                  <rect x="46" y="114" width="20" height="36" />
                  <rect x="68" y="120" width="18" height="30" />
                  <rect x="88" y="102" width="22" height="48" />
                  <rect x="94" y="94" width="10" height="8" />
                  <rect x="114" y="112" width="24" height="38" />
                </g>
                <g fill="#bdd4ef" opacity=".62">
                  <polygon points="150,52 153,74 147,74" />
                  <polygon points="150,70 158,96 142,96" />
                  <polygon points="150,92 164,126 136,126" />
                  <rect x="132" y="124" width="36" height="26" />
                </g>
                <g fill="#b5ceec" opacity=".68">
                  <line x1="205" y1="8" x2="205" y2="26" stroke="#b5ceec" strokeWidth="2" />
                  <polygon points="205,16 210,44 200,44" />
                  <polygon points="205,38 216,70 194,70" />
                  <path d="M192 68h26l6 28h-38z" />
                  <path d="M184 94h42l8 34h-58z" />
                  <rect x="172" y="126" width="66" height="24" />
                </g>
                <g fill="#c2d7f0" opacity=".58">
                  <polygon points="244,68 247,92 241,92" />
                  <polygon points="244,88 254,118 234,118" />
                  <rect x="232" y="116" width="28" height="34" />
                </g>
                <path d="M0 150V140L72 134L142 130L210 124L260 128V150H0Z" fill="#d5e6f8" opacity=".45" />
              </svg>
            </div>
            <div className="subscription-checkout__hero">
              <div className="subscription-checkout__scene" aria-hidden="true"><BangkokNightScene /></div>
              <div className="subscription-checkout__checkout-topline">
                <Link href="/" className="subscription-checkout__checkout-brand subscription-checkout__home-link" aria-label="Bangkok Transit Guide home" data-testid="link-subscription-home">
                  <TransitBrandLockup siteName="Bangkok Transit Guide" />
                </Link>
                <span className="subscription-checkout__secure-label"><LockKeyhole size={16} /> Secure Checkout</span>
              </div>

              <div className="subscription-checkout__checkout-intro">
                <h2 id="offer-title" data-testid="text-checkout-headline">
                  <span>Subscribe to Unlock</span>
                  <span className="subscription-checkout__headline-accent">Premium Travel Experience</span>
                </h2>
                <p className="subscription-checkout__description" data-testid="text-plan-description">
                  Choose your plan and complete your payment securely.
                </p>
              </div>

              <ul className="subscription-checkout__benefits" aria-label="Premium benefits">
                <li><Check size={15} aria-hidden="true" /> Advanced route planning</li>
                <li><Check size={15} aria-hidden="true" /> Ad-free experience</li>
                <li><Check size={15} aria-hidden="true" /> Exclusive travel tips</li>
              </ul>

              <div className="subscription-checkout__steps" aria-label="Checkout steps">
                <span className="is-current"><i>1</i> Plan</span><b />
                <span><i>2</i> Payment</span><b />
                <span><i>3</i> Complete</span>
              </div>
            </div>

            {adminAccess && (
              <section className="subscription-checkout__admin-access" role="status" data-testid="status-admin-premium-access">
                <ShieldCheck size={20} aria-hidden="true" />
                <div>
                  <strong>Admin Premium access stays unlocked</strong>
                  <p>All Premium features remain available without payment. You can still review or purchase a pass below.</p>
                </div>
              </section>
            )}

            {configQuery.isLoading || !currency.isReady ? (
              <div className="subscription-checkout__skeleton" data-testid="status-plan-loading" role="status" aria-label="Loading Premium pass details">
                <span /><span /><span />
              </div>
            ) : configQuery.isError ? (
              <div className="subscription-checkout__query-error" role="alert" data-testid="status-plan-error">
                <p>{errorMessage(configQuery.error, 'Premium pass details could not be loaded.')}</p>
                <button type="button" onClick={() => { void configQuery.refetch(); }} data-testid="button-retry-plan">Try again</button>
              </div>
            ) : paymentRegion === 'india' ? (
              <>
                <div className="subscription-checkout__plan-heading">
                  <h3>Choose your plan</h3>
                  <span>One-time access</span>
                </div>
                <div className="subscription-checkout__plan-options" role="radiogroup" aria-label="Choose Premium pass duration">
                  {([7, 14] as const).map((duration) => {
                    const offer = indiaOffers.find((item) => item.durationDays === duration);
                    const selected = selectedIndiaOffer?.durationDays === duration;
                    return (
                      <button
                        type="button"
                        className={`subscription-checkout__plan-option${selected ? ' is-selected' : ''}`}
                        role="radio"
                        aria-checked={selected}
                        disabled={!offer || checkoutBusy}
                        onClick={() => {
                          setSelectedIndiaDuration(duration);
                        }}
                        key={duration}
                        data-testid={`button-select-india-plan-${duration}`}
                      >
                        <span className="subscription-checkout__plan-radio" aria-hidden="true">{selected && <span />}</span>
                        <span className="subscription-checkout__plan-copy">
                          <span className="subscription-checkout__plan-title-row">
                            {duration === 14 && (
                              <span className="subscription-checkout__plan-icon subscription-checkout__plan-icon--14" aria-hidden="true">
                                <Crown size={26} strokeWidth={2.1} />
                              </span>
                            )}
                            <strong data-testid={selected ? 'text-plan-name' : `text-plan-name-${duration}`}>{duration}-day pass</strong>
                          </span>
                          <span className="subscription-checkout__plan-amount">
                            {offer ? formatMoney(offer.amountMinor, offer.currency) : 'Unavailable'}
                            {offer && <small>one-time</small>}
                          </span>
                          {offer && <span className="subscription-checkout__plan-access">{duration} days of Premium access</span>}
                          <span className="subscription-checkout__plan-benefits" role="list" aria-label="Included with Premium">
                            <span role="listitem"><Check size={15} aria-hidden="true" /> {duration === 14 ? 'All Premium routes & maps' : 'Premium routes & maps'}</span>
                            <span role="listitem"><Check size={15} aria-hidden="true" /> Real-time updates</span>
                            <span role="listitem"><Check size={15} aria-hidden="true" /> No recurring charge</span>
                          </span>
                        </span>
                        <span className="subscription-checkout__plan-action">
                          Choose {duration} days
                        </span>
                        {offer && duration === 14 && (() => {
                          const weekOffer = indiaOffers.find((item) => item.durationDays === 7);
                          const betterDailyValue = weekOffer
                            && offer.amountMinor / offer.durationDays < weekOffer.amountMinor / weekOffer.durationDays;
                          return betterDailyValue
                            ? <span className="subscription-checkout__popular">Best value</span>
                            : null;
                        })()}
                      </button>
                    );
                  })}
                </div>
                {selectedIndiaOffer && (
                  <>
                    <p className="subscription-checkout__price" data-testid="text-plan-price">
                      <strong>{formatMoney(selectedIndiaOffer.amountMinor, selectedIndiaOffer.currency)} {selectedIndiaOffer.currency}</strong>
                      <span>one-time · {selectedIndiaOffer.durationDays} days</span>
                    </p>
                    <p className="subscription-checkout__currency-equivalent" data-testid="text-india-price-equivalent">
                      {indiaUsdEquivalent ? `Approx. ${indiaUsdEquivalent} USD equivalent.` : 'USD equivalent is temporarily unavailable.'}
                      {' '}Checkout charges {formatMoney(selectedIndiaOffer.amountMinor, selectedIndiaOffer.currency)} {selectedIndiaOffer.currency}.
                    </p>
                    <p className="subscription-checkout__term" data-testid="text-plan-term">
                      One-time payment. Access ends automatically after {selectedIndiaOffer.durationDays} days. No automatic renewal.
                    </p>
                  </>
                )}
                {!selectedIndiaOffer && !configQuery.isLoading && (
                  <div className="subscription-checkout__unavailable" role="status" data-testid="status-checkout-unavailable">
                    <CircleAlert size={18} aria-hidden="true" /><div><strong>India offers are unavailable</strong><p>We could not load an available India plan. Please try again later.</p></div>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="subscription-checkout__plan-heading">
                  <h3>Choose your plan</h3>
                  <span>One-time access</span>
                </div>
                <div className="subscription-checkout__plan-options" role="radiogroup" aria-label="Choose Premium pass duration">
                  {([7, 14] as const).map((duration) => {
                    const offer = internationalOffers.find((item) => item.durationDays === duration);
                    const selected = selectedInternationalOffer?.durationDays === duration;
                    return (
                      <button
                        type="button"
                        className={`subscription-checkout__plan-option${selected ? ' is-selected' : ''}`}
                        role="radio"
                        aria-checked={selected}
                        disabled={!offer || checkoutBusy}
                        onClick={() => setSelectedIndiaDuration(duration)}
                        key={duration}
                        data-testid={`button-select-international-plan-${duration}`}
                      >
                        <span className="subscription-checkout__plan-radio" aria-hidden="true">{selected && <span />}</span>
                        <span className="subscription-checkout__plan-copy">
                          <span className="subscription-checkout__plan-title-row">
                            {duration === 14 && (
                              <span className="subscription-checkout__plan-icon subscription-checkout__plan-icon--14" aria-hidden="true">
                                <Crown size={26} strokeWidth={2.1} />
                              </span>
                            )}
                            <strong data-testid={selected ? 'text-plan-name' : `text-plan-name-${duration}`}>{duration}-day pass</strong>
                          </span>
                          <span className="subscription-checkout__plan-amount">
                            {offer ? `${formatMoney(offer.amountMinor, offer.currency)} ${offer.currency}` : 'Unavailable'}
                            {offer && <small>one-time</small>}
                          </span>
                          {offer && <span className="subscription-checkout__plan-access">{duration} days of Premium access</span>}
                          <span className="subscription-checkout__plan-benefits" role="list" aria-label="Included with Premium">
                            <span role="listitem"><Check size={15} aria-hidden="true" /> Premium routes & maps</span>
                            <span role="listitem"><Check size={15} aria-hidden="true" /> Real-time updates</span>
                            <span role="listitem"><Check size={15} aria-hidden="true" /> No recurring charge</span>
                          </span>
                        </span>
                        <span className="subscription-checkout__plan-action">
                          Choose {duration} days
                        </span>
                        {offer && duration === 14 && (() => {
                          const weekOffer = internationalOffers.find((item) => item.durationDays === 7);
                          const betterDailyValue = weekOffer
                            && offer.amountMinor / offer.durationDays < weekOffer.amountMinor / weekOffer.durationDays;
                          return betterDailyValue
                            ? <span className="subscription-checkout__popular">Best value</span>
                            : null;
                        })()}
                      </button>
                    );
                  })}
                </div>
                {selectedInternationalOffer && (
                  <>
                    <p className="subscription-checkout__price" data-testid="text-plan-price">
                      <strong>{formatMoney(selectedInternationalOffer.amountMinor, selectedInternationalOffer.currency)} {selectedInternationalOffer.currency}</strong>
                      <span>one-time · {selectedInternationalOffer.durationDays} days</span>
                    </p>
                    <p className="subscription-checkout__currency-equivalent" data-testid="text-international-price-equivalent">
                      Checkout charges in {selectedInternationalOffer.currency}. The local price is based on the ₹{selectedIndiaDuration === 14 ? '149' : '99'} pass price and the current exchange rate.
                    </p>
                    <p className="subscription-checkout__term" data-testid="text-plan-term">
                      One-time payment. Access ends automatically after {selectedInternationalOffer.durationDays} days. No automatic renewal.
                    </p>
                  </>
                )}
                {!selectedInternationalOffer && (
                  <div className="subscription-checkout__unavailable" role="status" data-testid="status-checkout-unavailable">
                    <CircleAlert size={18} aria-hidden="true" />
                    <div><strong>Local-currency pricing is unavailable</strong><p>We could not load a current rate for {currency.currencyCode}. Please try again later.</p></div>
                  </div>
                )}
              </>
            )}

            <div className="subscription-checkout__payment-choice">
              <div className="subscription-checkout__payment-method-heading"><h3>Available payment methods</h3></div>
              <div className="subscription-checkout__payment-choice-head">
                <span className="subscription-checkout__payment-choice-icon"><CreditCard size={18} /></span>
                <span><strong>Razorpay checkout</strong><small>See eligible options after you continue</small></span>
                <ShieldCheck size={17} aria-hidden="true" />
              </div>
              <div className={`subscription-checkout__method-options subscription-checkout__method-options--${paymentRegion}`} aria-label="Choose a payment method">
                {paymentRegion === 'india' && <button type="button" onClick={() => void beginSelectedPaymentMethod('upi')} disabled={checkoutBusy} aria-label="Pay with UPI">
                  <span className="subscription-checkout__method-mark is-upi" aria-hidden="true">
                    <img src={`${import.meta.env.BASE_URL}payment-logos/upi.svg`} alt="" />
                  </span>
                  <strong>UPI</strong><small>GPay · PhonePe · BHIM</small>
                </button>}
                <button type="button" onClick={() => void beginSelectedPaymentMethod('card')} disabled={checkoutBusy} aria-label="Pay with Visa or Mastercard">
                  <span className="subscription-checkout__method-mark is-card" aria-hidden="true">
                    <img src={`${import.meta.env.BASE_URL}payment-logos/cards.svg`} alt="" />
                  </span>
                  <strong>Cards</strong><small>Visa · Mastercard</small>
                </button>
                {paymentRegion === 'india' && <button type="button" onClick={() => void beginSelectedPaymentMethod('netbanking')} disabled={checkoutBusy} aria-label="Pay with Net Banking">
                  <span className="subscription-checkout__method-mark is-bank" aria-hidden="true">
                    <img src={`${import.meta.env.BASE_URL}payment-logos/net-banking.svg`} alt="" />
                  </span>
                  <strong>Net Banking</strong><small>Indian banks</small>
                </button>}
                <button type="button" onClick={() => void beginSelectedPaymentMethod('paypal')} disabled={checkoutBusy} aria-label="Pay with PayPal">
                  <span className="subscription-checkout__method-mark is-paypal" aria-hidden="true">
                    <img src={`${import.meta.env.BASE_URL}payment-logos/paypal.svg`} alt="" />
                  </span>
                  <strong>PayPal</strong>
                  <small>International</small>
                </button>
              </div>
            </div>

            <p className="subscription-checkout__fineprint">Choose a method to open its Razorpay checkout. Premium access starts only after our server verifies payment.</p>

            <>
                <button
                  type="button"
                  className="subscription-checkout__pay"
                  disabled={!isLoaded || (isSignedIn && !canStartCheckout)}
                  onClick={() => {
                    if (!isSignedIn) {
                      setLocation(`/sign-in?redirect_url=${encodeURIComponent(window.location.pathname)}`);
                      return;
                    }
                    if (paymentRegion === 'india') {
                      void beginCheckout(selectedIndiaOffer?.durationDays === 14 ? 14 : 7);
                    } else {
                      void beginInternationalCheckout(undefined, selectedIndiaDuration, currency.currencyCode);
                    }
                  }}
                  data-testid="button-start-checkout"
                  aria-label={isSignedIn && canStartCheckout ? 'Continue to Razorpay checkout' : 'Proceed to Pay'}
                >
                  {!isLoaded || checkoutBusy
                    ? <LoaderCircle size={17} className="subscription-checkout__spin" />
                    : <CreditCard size={17} />}
                  {!isLoaded
                    ? 'Checking your account'
                    : checkoutBusy
                      ? 'Preparing secure checkout'
                      : premiumPass?.hasPremiumAccess && !adminAccess
                        ? 'Premium pass active'
                        : 'Proceed to Pay'}
                </button>
                {!isSignedIn && isLoaded && (
                  <p className="subscription-checkout__availability-hint" role="status" data-testid="status-sign-in-required">
                    Sign in is required before payment. Continue to sign in, then return here to proceed.
                  </p>
                )}
                {isSignedIn && !selectedCheckoutReady && (
                  <p className="subscription-checkout__availability-hint" role="status" data-testid="status-checkout-unavailable">
                    {selectedCheckoutUnavailableReason}
                  </p>
                )}
            </>
            <div className="subscription-checkout__checkout-foot"><ShieldCheck size={14} /> Secure &amp; Encrypted Checkout</div>
          </section>
          )}

          <aside className="subscription-checkout__side">
            <div
              className="subscription-checkout__side-art"
              aria-hidden="true"
              style={{
                backgroundImage: `linear-gradient(180deg, #13314b20, #102c4930), url("${import.meta.env.BASE_URL}media/bangkok-signin-poster.jpg")`,
              }}
            />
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
                {passDurationDays != null
                  ? `One payment gives ${passDurationDays} days of access, with no automatic renewal.`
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
              <p>{`The pass is a one-time ${passDurationDays}-day purchase; it does not renew automatically.`}</p>
            </details>
            <details className="subscription-checkout__faq-item" data-testid="faq-premium-features">
              <summary>What does the pass unlock?</summary>
              <p>The Map stays free. Free allowances are 100 hotels, 200 restaurant listings, 10 attractions, 50 markets, 10 Metro route/fare calculations, and 10 bus searches each Bangkok day. A valid Premium pass unlocks the rest for its selected duration.</p>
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
