import { CircleAlert, Check, CreditCard, ShieldCheck } from 'lucide-react';
import logoUrl from './bangkok-transit-guide-symbol.png';
import './_group.css';

const offers = [
  { days: 7, price: '₹99', detail: 'A week of easier journeys' },
  { days: 14, price: '₹149', detail: 'More time to explore' },
];

export function Current() {
  return (
    <div className="planner-shell subscription-checkout-shell" style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}>
      <main className="planner-main" id="main-content">
        <style>{`
          .planner-shell.subscription-checkout-shell { background: radial-gradient(ellipse at 50% 28%, #fbfdff 0%, #f3f7fd 58%, #eaf2fc 100%) !important; }
          .subscription-checkout-shell .planner-main { width: 100%; max-width: none; min-height: 100dvh; margin: 0; padding: 0; background: transparent; }
          .subscription-checkout { width: 100%; max-width: none; margin: 0; }
          .subscription-checkout__checkout-card { width: 100%; max-width: none; min-height: 100dvh; margin: 0; padding: 30px clamp(24px, 5vw, 80px) 24px; border: 0; border-radius: 0; background: transparent; box-shadow: none; }
          .subscription-checkout__method-options .subscription-checkout__method-mark { display: flex; min-height: 40px; align-items: center; justify-content: center; padding: 0; border: 0; border-radius: 0; background: transparent; }
          .subscription-checkout__method-mark img { display: block; width: auto; max-width: 86px; height: 34px; object-fit: contain; }
          .subscription-checkout__method-mark.is-card img { max-width: 102px; }
          .subscription-checkout__method-mark.is-bank img { width: 38px; height: 38px; }
          .subscription-checkout__method-mark.is-paypal img { width: 34px; height: 38px; }
          @media (max-width: 700px) {
            .subscription-checkout-shell .planner-main { padding: 0; }
            .subscription-checkout__checkout-card { padding: 20px 16px 22px; }
            .subscription-checkout__method-mark img { max-width: 55px; height: 22px; }
            .subscription-checkout__method-mark.is-card img { max-width: 76px; }
            .subscription-checkout__method-mark.is-bank img { width: 25px; height: 25px; }
            .subscription-checkout__method-mark.is-paypal img { width: 22px; height: 25px; }
          }
        `}</style>
        <h1 className="sr-only">Subscribe to unlock your Premium travel experience.</h1>
        <div className="subscription-checkout">
          <div className="subscription-checkout__layout">
            <section className="subscription-checkout__checkout-card" aria-labelledby="offer-title" data-testid="panel-india-offer">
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
                <div className="subscription-checkout__checkout-topline">
                  <div className="subscription-checkout__checkout-brand">
                    <img className="subscription-checkout__brand-logo" src={logoUrl} alt="" />
                    <span>Bangkok Transit Guide</span>
                  </div>
                  <span className="subscription-checkout__secure-label"><ShieldCheck size={16} /> Secure checkout</span>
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
                <div className="subscription-checkout__steps" aria-label="Checkout steps">
                  <span className="is-current"><i>1</i> Plan</span><b />
                  <span><i>2</i> Payment</span><b />
                  <span><i>3</i> Complete</span>
                </div>
              </div>

              <div className="subscription-checkout__plan-heading">
                <h3>Choose your plan</h3>
                <span>One-time access</span>
              </div>
              <div className="subscription-checkout__plan-options" role="radiogroup" aria-label="Choose Premium pass duration">
                {offers.map(({ days, price, detail }) => {
                  const selected = days === 7;
                  return (
                    <button
                      type="button"
                      className={`subscription-checkout__plan-option${selected ? ' is-selected' : ''}`}
                      role="radio"
                      aria-checked={selected}
                      key={days}
                    >
                      <span className="subscription-checkout__plan-radio" aria-hidden="true">{selected && <span />}</span>
                      <span className="subscription-checkout__plan-copy">
                        <strong>{days}-Day Premium Pass</strong>
                        <small>{detail}</small>
                        <span className="subscription-checkout__plan-benefits" role="list" aria-label="Included with Premium">
                          <span role="listitem"><Check size={12} aria-hidden="true" /> Advanced route planning</span>
                          <span role="listitem"><Check size={12} aria-hidden="true" /> Ad-free experience</span>
                          <span role="listitem"><Check size={12} aria-hidden="true" /> Exclusive travel tips</span>
                        </span>
                      </span>
                      <span className="subscription-checkout__plan-amount">
                        {price}<small>/ {days} days</small>
                      </span>
                      <span className="subscription-checkout__plan-action">Choose {days} days</span>
                      {days === 14 && <span className="subscription-checkout__popular">Best value</span>}
                    </button>
                  );
                })}
              </div>

              <details className="subscription-checkout__payment-method-switch">
                <summary>International alternative · $1.99 USD / 7 days</summary>
                <button type="button" className="subscription-checkout__payment-region-switch">
                  Use international checkout
                </button>
              </details>

              <div className="subscription-checkout__payment-choice">
                <div className="subscription-checkout__payment-method-heading"><h3>Select Payment Method</h3></div>
                <div className="subscription-checkout__payment-choice-head">
                  <span className="subscription-checkout__payment-choice-icon"><CreditCard size={18} /></span>
                  <span><strong>Razorpay checkout</strong><small>See eligible options after you continue</small></span>
                  <ShieldCheck size={17} aria-hidden="true" />
                </div>
                <div className="subscription-checkout__method-options" aria-label="Payment methods shown by Razorpay">
                  <span><b className="subscription-checkout__method-mark is-upi"><img src="/__mockup/images/payment-logos/upi.svg" alt="" /></b><strong>UPI</strong><small>GPay · PhonePe · BHIM</small></span>
                  <span><b className="subscription-checkout__method-mark is-card"><img src="/__mockup/images/payment-logos/cards.svg" alt="" /></b><strong>Cards</strong><small>Visa · Mastercard</small></span>
                  <span><b className="subscription-checkout__method-mark is-bank"><img src="/__mockup/images/payment-logos/net-banking.svg" alt="" /></b><strong>Net Banking</strong><small>Indian banks</small></span>
                  <span className="is-unavailable" aria-disabled="true"><b className="subscription-checkout__method-mark is-paypal"><img src="/__mockup/images/payment-logos/paypal.svg" alt="" /></b><strong>PayPal</strong><small>Not available</small></span>
                </div>
                <p>These options are informational only; Razorpay shows supported methods at checkout. PayPal is not available.</p>
              </div>

              <div className="subscription-checkout__unavailable" role="status" data-testid="status-checkout-unavailable">
                <CircleAlert size={18} aria-hidden="true" />
                <div>
                  <strong>Live payment is unavailable in Preview</strong>
                  <p>This environment is in Razorpay test mode. Use the published Production site to make a real payment.</p>
                </div>
              </div>
              <div className="subscription-checkout__auth-note" data-testid="status-sign-in-required">
                <span>Sign in to continue to secure payment.</span>
                <button type="button" className="subscription-checkout__pay subscription-checkout__sign-in-cta">
                  Sign in to proceed
                </button>
              </div>
              <div className="subscription-checkout__checkout-foot"><ShieldCheck size={14} /> Secure payment · verified access · no automatic renewal</div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
