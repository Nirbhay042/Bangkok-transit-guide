import { CircleAlert, Check, CreditCard, Crown, ShieldCheck } from 'lucide-react';
import logoUrl from './bangkok-transit-guide-symbol.png';
import './_group.css';

const offers = [
  { days: 7, price: '₹99' },
  { days: 14, price: '₹149' },
];

export function Current() {
  return (
    <div className="planner-shell subscription-checkout-shell" style={{ fontFamily: '"Plus Jakarta Sans", "Inter", "Noto Sans", system-ui, sans-serif' }}>
      <main className="planner-main" id="main-content">
        <style>{`
          .planner-shell.subscription-checkout-shell { --pass-ink:#071b38; --pass-copy:#253852; --pass-muted:#5a6d85; --pass-line:#dbe5f2; --pass-blue:#0b62db; background:radial-gradient(circle at 50% 24%,#f6faff 0%,rgba(242,247,254,.92) 48%,#e9f2fc 100%) !important; font-family:"Plus Jakarta Sans","Inter","Noto Sans",system-ui,-apple-system,sans-serif; color:#071b38; }
          .subscription-checkout-shell .planner-main { width: 100%; max-width: none; min-height: 100dvh; margin: 0; padding: 0; background: transparent; }
          .subscription-checkout { width: 100%; max-width: none; margin: 0; }
          .subscription-checkout__checkout-card { width: 100%; max-width: none; min-height: 100dvh; margin: 0; padding: 18px clamp(32px, 7vw, 112px) 24px; border: 0; border-radius: 0; background: transparent; box-shadow: none; }
          .subscription-checkout__checkout-topline { min-height:26px; padding-bottom:3px; }
          .subscription-checkout__hero { padding:8px 0 0; }
          .subscription-checkout__checkout-brand { gap:9px; font-size:16px; font-weight:800; }
          .subscription-checkout__brand-logo { width:24px; height:24px; }
          .subscription-checkout__secure-label { color: #0e2240; font-size: 14px; font-weight: 700; }
          .subscription-checkout__checkout-intro h2 { color:#071b38; font-family:"Plus Jakarta Sans","Inter","Noto Sans",system-ui,sans-serif; font-size:clamp(31px,4.2vw,40px); font-weight:800; line-height:1.13; letter-spacing:-.045em; }
          .subscription-checkout__headline-accent { color:#0b62db; }
          .subscription-checkout__description { color:#253852; font-size:18px; font-weight:500; line-height:1.45; }
          .subscription-checkout__steps { color:#5a6d85; font-size:15px; }
          .subscription-checkout__steps i { width:36px; height:36px; font-size:16px; }
          .subscription-checkout__plan-copy strong { color:#071b38; font-size:22px; font-weight:800; letter-spacing:-.03em; }
          .subscription-checkout__plan-amount { font-size:39px; font-weight:850; letter-spacing:-.05em; }
          .subscription-checkout__plan-amount small { color:#2f425b; font-size:15px; font-weight:600; }
          .subscription-checkout__plan-option { display:block; min-height:250px; padding:24px 24px 21px; border:1.5px solid #dbe5f2; border-radius:14px; background:rgba(249,251,255,.86); }
          .subscription-checkout__plan-option.is-selected { border:2px solid #1652aa; background:#fff; box-shadow:0 8px 22px #134c9e18; }
          .subscription-checkout__plan-radio { top:24px; right:24px; width:23px; height:23px; }
          .subscription-checkout__plan-copy { display:flex; flex-direction:column; gap:0; padding:0 8px 0 0; }
          .subscription-checkout__plan-title-row { display:flex; min-height:32px; align-items:center; gap:9px; margin-bottom:14px; padding-right:32px; }
          .subscription-checkout__plan-icon--14 { display:grid; width:30px; height:25px; flex:none; place-items:center; color:#d28b15; }
          .subscription-checkout__plan-amount { display:flex; align-items:baseline; gap:8px; margin:0 0 12px; line-height:1; }
          .subscription-checkout__plan-access { display:inline-flex; align-self:flex-start; align-items:center; margin:-7px 0 15px; padding:5px 9px; border-radius:999px; background:#edf5ff; color:#315a87; font-size:11px; font-weight:750; line-height:1.3; }
          .subscription-checkout__plan-benefits { gap:10px; margin:0; }
          .subscription-checkout__plan-benefits > span { gap:9px; line-height:1.25; white-space:nowrap; }
          .subscription-checkout__plan-options { width:min(680px,100%); margin-inline:auto; }
          .subscription-checkout__plan-benefits > span { color:#1c2f48; font-size:14px; font-weight:600; }
          .subscription-checkout__payment-method-heading h3 { color:#071b38; font-size:21px; font-weight:800; letter-spacing:-.03em; }
          .subscription-checkout__method-options { width:min(640px,100%); gap:12px; margin-inline:auto; }
          .subscription-checkout__method-options > span { min-height:128px; grid-template-rows:30px auto auto; gap:5px; padding:12px 8px 10px; border-radius:12px; }
          .subscription-checkout__method-options > span strong { color:#071b38; font-size:17px; font-weight:800; }
          .subscription-checkout__method-options > span small { color:#3b4e68; font-size:12px; font-weight:500; }
          .subscription-checkout__checkout-foot { color:#2f425b; font-size:13px; font-weight:600; }
          .subscription-checkout__method-options .subscription-checkout__method-mark { display: flex; min-height: 30px; align-items: center; justify-content: center; padding: 0; border: 0; border-radius: 0; background: transparent; }
          .subscription-checkout__method-mark img { display: block; width: auto; max-width: 70px; height: 25px; object-fit: contain; }
          .subscription-checkout__method-mark.is-card img { width: 90px; max-width: 90px; height: 26px; }
          .subscription-checkout__method-mark.is-bank img { width: 30px; height: 30px; }
          .subscription-checkout__method-mark.is-paypal img { width: 29px; height: 29px; }
          @media (max-width: 700px) {
            .subscription-checkout-shell .planner-main { padding: 0; }
            .subscription-checkout__checkout-card { padding: 12px clamp(18px,5.5vw,28px) 22px; }
            .subscription-checkout__hero { padding-top:7px; }
            .subscription-checkout__checkout-topline { min-height:22px; padding-bottom:3px; }
            .subscription-checkout__checkout-brand { gap:5px; font-size:clamp(11px,3.2vw,15px); }
            .subscription-checkout__brand-logo { width:20px; height:20px; }
            .subscription-checkout__secure-label { font-size:clamp(10px,2.8vw,13px); }
            .subscription-checkout__checkout-intro h2 { font-size:clamp(26px,7.4vw,36px); line-height:1.13; }
            .subscription-checkout__description { font-size:clamp(12px,3.6vw,15px); line-height:1.45; }
            .subscription-checkout__steps { font-size:clamp(10px,2.9vw,13px); }
            .subscription-checkout__steps i { width:26px; height:26px; font-size:12px; }
            .subscription-checkout__plan-copy strong { font-size:clamp(14px,4.2vw,19px); }
            .subscription-checkout__plan-option { min-height:220px; padding:19px 13px 15px; border-radius:12px; }
            .subscription-checkout__plan-radio { top:19px; right:13px; width:18px; height:18px; }
            .subscription-checkout__plan-title-row { min-height:26px; gap:5px; margin-bottom:11px; padding-right:26px; }
            .subscription-checkout__plan-icon--14 { width:21px; height:19px; }
            .subscription-checkout__plan-icon--14 svg { width:21px; height:19px; }
            .subscription-checkout__plan-amount { font-size:clamp(25px,7vw,33px); }
            .subscription-checkout__plan-amount small { font-size:clamp(10px,2.9vw,13px); }
            .subscription-checkout__plan-access { margin:-5px 0 11px; padding:4px 7px; font-size:9px; }
            .subscription-checkout__plan-benefits { gap:8px; }
            .subscription-checkout__plan-benefits > span { gap:5px; white-space:normal; }
            .subscription-checkout__plan-benefits > span { font-size:clamp(9px,2.55vw,12px); }
            .subscription-checkout__payment-method-heading h3 { font-size:clamp(14px,4.1vw,18px); }
            .subscription-checkout__method-options > span strong { font-size:clamp(11px,3.1vw,14px); }
            .subscription-checkout__method-options > span small { font-size:clamp(8px,2.35vw,10px); }
            .subscription-checkout__method-options { width:100%; gap:4px; }
            .subscription-checkout__method-options > span { min-height:88px; grid-template-rows:20px auto auto; gap:3px; padding:7px 2px 6px; border-radius:9px; }
            .subscription-checkout__method-options .subscription-checkout__method-mark { min-height:20px; }
            .subscription-checkout__checkout-foot { font-size:clamp(10px,2.8vw,12px); }
            .subscription-checkout__method-mark img { max-width: 54px; height: 20px; }
            .subscription-checkout__method-mark.is-card img { width: 70px; max-width: 70px; height: 21px; }
            .subscription-checkout__method-mark.is-bank img { width: 23px; height: 23px; }
            .subscription-checkout__method-mark.is-paypal img { width: 22px; height: 22px; }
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
                {offers.map(({ days, price }) => {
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
                        <span className="subscription-checkout__plan-title-row">
                          {days === 14 && <span className="subscription-checkout__plan-icon--14" aria-hidden="true"><Crown size={26} strokeWidth={2.1} /></span>}
                          <strong>{days}-day pass</strong>
                        </span>
                        <span className="subscription-checkout__plan-amount">{price}<small>one-time</small></span>
                        <span className="subscription-checkout__plan-access">{days} days of Premium access</span>
                        <span className="subscription-checkout__plan-benefits" role="list" aria-label="Included with Premium">
                          <span role="listitem"><Check size={15} aria-hidden="true" /> {days === 14 ? 'All Premium routes & maps' : 'Premium routes & maps'}</span>
                          <span role="listitem"><Check size={15} aria-hidden="true" /> Real-time updates</span>
                          <span role="listitem"><Check size={15} aria-hidden="true" /> No recurring charge</span>
                        </span>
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
