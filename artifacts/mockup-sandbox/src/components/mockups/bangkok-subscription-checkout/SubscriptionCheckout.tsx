import { useState } from "react";

type PlanId = "7" | "14";

function CheckMark() {
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m2.5 8.5 3.7 3.6 7.3-8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function TrainMark() {
  return (
    <svg className="btg-train" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect x="6" y="3.5" width="24" height="23.5" rx="6" fill="#081E3E" />
      <rect x="13" y="5.2" width="10" height="1.5" rx=".75" fill="#EFF5FD" />
      <rect x="9.5" y="8" width="17" height="9.5" rx="2.3" fill="#EFF5FD" />
      <circle cx="12.5" cy="22.1" r="2.1" fill="#EFF5FD" /><circle cx="23.5" cy="22.1" r="2.1" fill="#EFF5FD" />
      <path d="m12.5 27.5-4 5m15-5 4 5M10.5 30.2h15.1" stroke="#081E3E" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function LockMark({ small = false }: { small?: boolean }) {
  return (
    <svg width={small ? 17 : 18} height={small ? 17 : 18} viewBox="0 0 18 18" fill="none" aria-hidden="true">
      <path d="M5.5 7.5V5.3C5.5 3.4 7.1 2 9 2s3.5 1.4 3.5 3.3v2.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="3" y="7.5" width="12" height="8.5" rx="2" fill="currentColor" />
      <circle cx="9" cy="11.6" r="1.15" fill="#EFF5FD" />
    </svg>
  );
}

function CrownMark() {
  return (
    <svg className="btg-crown" viewBox="0 0 32 26" fill="none" aria-hidden="true">
      <path d="m4.5 20.5-1.9-12.3 7.7 5.2L16 4.8l5.7 8.6 7.7-5.2-1.9 12.3H4.5Z" fill="#F5B934" stroke="#CC8314" strokeWidth="1" strokeLinejoin="round" />
      <rect x="4.5" y="20.5" width="23" height="3.1" rx="1.4" fill="#DC8F15" />
      <circle cx="2.7" cy="7.3" r="1.8" fill="#FFD95E" /><circle cx="16" cy="3.8" r="2" fill="#FFE680" /><circle cx="29.3" cy="7.3" r="1.8" fill="#FFD95E" />
    </svg>
  );
}

function UpiLogo() {
  return (
    <svg viewBox="0 0 100 32" className="btg-logo-upi" role="img" aria-label="UPI">
      <text x="2" y="25" fontFamily="Arial, sans-serif" fontSize="25" fontWeight="800" fontStyle="italic" fill="#45556d">UPI</text>
      <path d="M76 6 88 16 76 26" fill="none" stroke="#ee6c24" strokeWidth="5" />
      <path d="M84 6 96 16 84 26" fill="none" stroke="#4c9b67" strokeWidth="5" />
    </svg>
  );
}

function CardsLogo() {
  return (
    <svg viewBox="0 0 130 36" className="btg-logo-cards" role="img" aria-label="Visa and Mastercard">
      <text x="2" y="25" fontFamily="Arial, sans-serif" fontSize="21" fontWeight="800" fontStyle="italic" fill="#173f86">VISA</text>
      <circle cx="89" cy="18" r="14" fill="#e53935" />
      <circle cx="107" cy="18" r="14" fill="#f2a900" fillOpacity=".95" />
      <path d="M98 7.2a14 14 0 0 1 0 21.6 14 14 0 0 1 0-21.6Z" fill="#ed6b2c" />
    </svg>
  );
}

function BankLogo() {
  return (
    <svg viewBox="0 0 44 44" className="btg-logo-bank" role="img" aria-label="Bank transfer">
      <path d="M4 15 22 5l18 10v3H4v-3Z" fill="#3677c8" />
      <path d="M7 21h4v13H7zm9 0h4v13h-4zm9 0h4v13h-4zm9 0h4v13h-4zM4 36h36v3H4z" fill="#3677c8" />
    </svg>
  );
}

function PaypalLogo() {
  return (
    <svg viewBox="0 0 42 42" className="btg-logo-paypal" role="img" aria-label="PayPal, unavailable">
      <path d="M13 7h14c7 0 10 4 8 10-1.4 5-5 7-11 7h-5l-2 11H8L13 7Z" fill="#173f83" />
      <path d="M10 11h13c6 0 9 4 7.5 9.5-1.2 4.3-4.2 6.5-9.7 6.5h-4l-2 10H5l5-26Z" fill="#1689d4" />
    </svg>
  );
}

function Skyline() {
  return (
    <div className="btg-skyline" aria-hidden="true">
      <svg className="btg-skyline-left" viewBox="0 0 220 110" fill="none">
        <g fill="#c5d9f1" opacity=".62">
          <rect x="0" y="66" width="18" height="44" /><rect x="20" y="54" width="22" height="56" /><rect x="26" y="46" width="10" height="8" />
          <rect x="44" y="62" width="16" height="48" /><path d="m71 36 3 20h-6l3-20Zm0 16 7 24H64l7-24Z" /><rect x="63" y="76" width="16" height="34" /><rect x="82" y="74" width="14" height="36" opacity=".72" /><rect x="98" y="84" width="18" height="26" opacity=".52" />
        </g>
        <path d="M0 110V86l24-4 24 6 36 6 66 10v6H0Z" fill="#dceaf8" opacity=".74" />
      </svg>
      <svg className="btg-skyline-right" viewBox="0 0 260 150" fill="none">
        <g fill="#c8dcf4" opacity=".42"><rect x="18" y="128" width="26" height="22" /><rect x="46" y="114" width="20" height="36" /><rect x="68" y="120" width="18" height="30" /><rect x="88" y="102" width="22" height="48" /></g>
        <g fill="#b5ceec" opacity=".78">
          <path d="m150 52 3 22h-6l3-22Zm0 18 8 26h-16l8-26Zm0 22 14 34h-28l14-34Z" />
          <path d="M205 8v18m0-10 5 28h-10l5-28Zm0 22 11 32h-22l11-32Zm-13 28h26l6 28h-38l6-28Zm-8 26h42l8 34h-58l8-34Z" />
          <path d="m244 68 3 24h-6l3-24Zm0 20 10 30h-20l10-30Z" />
          <rect x="172" y="126" width="66" height="24" />
        </g>
        <path d="M0 150v-10l72-6 70-4 68-6 50 4v22H0Z" fill="#d5e6f8" opacity=".65" />
      </svg>
    </div>
  );
}

export function SubscriptionCheckout() {
  const [plan, setPlan] = useState<PlanId>("14");
  const selected = plan === "7";
  return (
    <main className="btg-checkout">
      <style>{`
        .btg-checkout{--navy:#071b38;--ink:#253852;--muted:#5a6d85;--blue:#0b62db;--line:#dbe5f2;--sky:#eff5fd;position:relative;isolation:isolate;box-sizing:border-box;width:100%;min-height:100dvh;overflow:hidden;display:flex;justify-content:center;align-items:center;padding:0;background:#e2ecf8;color:var(--navy);font-family:"Plus Jakarta Sans","Trebuchet MS",ui-sans-serif,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
        .btg-checkout *{box-sizing:border-box}
        .btg-frame{position:relative;isolation:isolate;overflow:hidden;z-index:1;width:min(837px,100%);min-height:min(1014px,100dvh);padding:28px 50px 28px;border:3px solid #102548;border-radius:7px;background:radial-gradient(circle at 50% 26%,#f8fbff 0,#f3f7fd 50%,#e9f2fc 100%);box-shadow:0 16px 38px rgba(13,35,70,.1);display:flex;flex-direction:column}
        .btg-frame>:not(.btg-skyline){position:relative;z-index:1}
        .btg-header{display:flex;align-items:center;justify-content:space-between;gap:14px}
        .btg-brand{display:flex;align-items:center;gap:10px;font-size:16px;font-weight:800;letter-spacing:-.035em;white-space:nowrap}.btg-train{width:38px;height:38px;flex:none}
        .btg-secure{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700;white-space:nowrap;color:#0e2240}
        .btg-hero{text-align:center;margin:18px auto 0}
        .btg-hero h1{margin:0;color:var(--navy);font-size:clamp(31px,4.2vw,40px);font-weight:850;line-height:1.13;letter-spacing:-.045em}
        .btg-hero h1 span{display:block}
        .btg-hero p{margin:12px 0 0;color:var(--ink);font-size:18px;line-height:1.45;font-weight:500}
        .btg-steps{list-style:none;display:flex;align-items:center;justify-content:center;gap:0;padding:0;margin:30px auto 34px;width:min(545px,100%)}
        .btg-step{display:flex;align-items:center;gap:9px;white-space:nowrap;color:var(--muted);font-size:15px;font-weight:600}
        .btg-step-circle{width:36px;height:36px;display:grid;place-items:center;flex:none;border-radius:50%;background:#9eb0c6;color:white;font-size:16px;font-weight:800}
        .btg-step.current{color:var(--navy);font-weight:800}.btg-step.current .btg-step-circle{background:var(--blue);box-shadow:0 3px 10px #0b62db40}
        .btg-step-line{height:1px;flex:1;min-width:28px;margin:0 12px;background:#cfdae8}
        .btg-plans{display:grid;grid-template-columns:1fr 1fr;gap:17px}
        .btg-plan{position:relative;min-width:0;min-height:250px;padding:24px 24px 21px;border:1.5px solid var(--line);border-radius:14px;background:rgba(255,255,255,.72);text-align:left;color:var(--navy);font:inherit;cursor:pointer;box-shadow:0 3px 12px #0c224408;transition:border-color .18s ease,box-shadow .18s ease,transform .18s ease}
        .btg-plan:hover{transform:translateY(-2px);background:white}.btg-plan.chosen{border:2px solid #1652aa;background:#fff;box-shadow:0 8px 22px #134c9e18}
        .btg-plan-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px}
        .btg-plan-title{display:flex;align-items:center;gap:9px;font-size:22px;font-weight:850;letter-spacing:-.03em}
        .btg-crown{width:30px;height:25px}
        .btg-radio{width:23px;height:23px;border:1.8px solid #becbd9;border-radius:50%;display:grid;place-items:center;background:white;flex:none}
        .btg-radio i{width:12px;height:12px;border-radius:50%;background:transparent}.chosen .btg-radio{border-color:#1652aa}.chosen .btg-radio i{background:#1652aa}
        .btg-recommended{position:absolute;top:-13px;left:50%;transform:translateX(-50%);padding:7px 17px;border-radius:999px;background:linear-gradient(#1e74e8,#0c58ca);color:white;font-size:11px;font-weight:850;letter-spacing:.06em;white-space:nowrap;box-shadow:0 4px 10px #0c58ca40}
        .btg-price{display:flex;align-items:baseline;gap:8px;margin-bottom:19px}
        .btg-price strong{font-size:39px;line-height:1;font-weight:850;letter-spacing:-.05em;color:#051833}
        .btg-price span{font-size:15px;color:#2f425b;font-weight:600}
        .btg-onetime{display:inline-flex;align-items:center;gap:6px;margin:-7px 0 15px;padding:5px 9px;border-radius:999px;background:#edf5ff;color:#315a87;font-size:11px;font-weight:750}
        .btg-benefits{display:grid;gap:10px;list-style:none;margin:0;padding:0}
        .btg-benefits li{display:flex;align-items:center;gap:9px;font-size:14px;font-weight:650;color:#1c2f48;white-space:nowrap}
        .btg-benefits svg{width:15px;height:15px;color:#2372cc;flex:none}
        .btg-payment-title{display:flex;align-items:center;gap:13px;margin:32px 0 17px}
        .btg-payment-title:before,.btg-payment-title:after{content:"";height:1px;flex:1;background:#d3dfed}
        .btg-payment-title h2{font-size:21px;line-height:1.2;margin:0;font-weight:850;letter-spacing:-.03em;white-space:nowrap}
        .btg-payments{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
        .btg-pay-card{min-height:158px;padding:16px 9px 13px;border:1.3px solid #dee7f3;border-radius:13px;background:rgba(255,255,255,.76);display:flex;flex-direction:column;align-items:center;text-align:center;box-shadow:0 3px 10px #0d234608}
        .btg-logo-slot{width:100%;height:41px;margin-bottom:11px;display:flex;align-items:center;justify-content:center}
        .btg-logo-upi{width:83px;height:31px}.btg-logo-cards{width:112px;height:33px}.btg-logo-bank{width:38px;height:38px}.btg-logo-paypal{width:37px;height:37px}
        .btg-pay-name{font-size:17px;font-weight:850;letter-spacing:-.025em;margin-bottom:5px}
        .btg-pay-detail{font-size:12px;line-height:1.35;color:#3b4e68;font-weight:550}
        .btg-pay-card.unavailable{background:#f6f8fb;border-style:dashed;opacity:.72}
        .btg-unavailable-tag{margin-top:5px;font-size:9px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#6e7b8d}
        .btg-cta-area{position:relative;z-index:1;display:flex;flex-direction:column;align-items:center;margin-top:auto;padding-top:27px}
        .btg-cta{width:min(425px,100%);min-height:58px;border:0;border-radius:999px;background:linear-gradient(180deg,#133156,#0c213d);color:white;display:flex;align-items:center;justify-content:center;gap:11px;font:800 17px inherit;box-shadow:0 8px 20px #0b203c3d}
        .btg-cta-arrow{font-size:23px;font-weight:500;line-height:1}
        .btg-foot{display:flex;align-items:center;justify-content:center;gap:7px;margin-top:16px;color:#2f425b;font-size:13px;font-weight:650}
        .btg-foot svg{color:#31577d}
        .btg-skyline{position:absolute;inset:0;z-index:0;pointer-events:none;overflow:hidden}
        .btg-skyline-left{position:absolute;bottom:0;left:0;width:clamp(130px,28%,220px);height:auto}
        .btg-skyline-right{position:absolute;bottom:0;right:0;width:clamp(150px,31%,260px);height:auto}
        .btg-checkout button:focus-visible{outline:3px solid #6fa1d1;outline-offset:3px}
        @media(max-width:700px){
          .btg-checkout{align-items:stretch;padding:0;background:var(--sky)}
          .btg-frame{width:100%;min-height:100dvh;padding:18px clamp(15px,4.5vw,25px) 21px;border:0;border-radius:0;box-shadow:none}
          .btg-header{gap:8px}.btg-brand{gap:6px;font-size:clamp(11px,3.2vw,15px)}.btg-train{width:30px;height:30px}.btg-secure{gap:5px;font-size:clamp(10px,2.8vw,13px)}
          .btg-hero{margin-top:25px}.btg-hero h1{font-size:clamp(26px,7.4vw,36px)}.btg-hero p{font-size:clamp(12px,3.6vw,15px);margin-top:8px}
          .btg-steps{margin:23px auto 25px;width:100%}.btg-step{gap:6px;font-size:clamp(10px,2.9vw,13px)}.btg-step-circle{width:26px;height:26px;font-size:12px}.btg-step-line{min-width:14px;margin:0 7px}
          .btg-plans{gap:10px}.btg-plan{min-height:220px;padding:19px 13px 15px;border-radius:12px}.btg-plan-head{margin-bottom:11px}.btg-plan-title{gap:5px;font-size:clamp(14px,4.2vw,19px)}.btg-crown{width:21px;height:19px}.btg-radio{width:18px;height:18px}.btg-radio i{width:9px;height:9px}.btg-recommended{top:-10px;padding:5px 10px;font-size:8px}
          .btg-price{gap:4px;margin-bottom:13px}.btg-price strong{font-size:clamp(25px,7vw,33px)}.btg-price span{font-size:clamp(10px,2.9vw,13px)}.btg-onetime{font-size:9px;padding:4px 6px;margin-bottom:11px}
          .btg-benefits{gap:8px}.btg-benefits li{gap:5px;font-size:clamp(9px,2.55vw,12px);white-space:normal}.btg-benefits svg{width:12px;height:12px}
          .btg-payment-title{gap:9px;margin:24px 0 14px}.btg-payment-title h2{font-size:clamp(14px,4.1vw,18px)}
          .btg-payments{gap:7px}.btg-pay-card{min-height:119px;padding:11px 4px 9px;border-radius:10px}.btg-logo-slot{height:29px;margin-bottom:7px}.btg-logo-upi{width:65px;height:25px}.btg-logo-cards{width:83px;height:27px}.btg-logo-bank{width:29px;height:29px}.btg-logo-paypal{width:28px;height:28px}.btg-pay-name{font-size:clamp(11px,3.1vw,14px);margin-bottom:3px}.btg-pay-detail{font-size:clamp(8px,2.35vw,10px)}.btg-unavailable-tag{font-size:7px}
          .btg-cta-area{padding-top:22px}.btg-cta{min-height:49px;font-size:14px}.btg-foot{font-size:clamp(10px,2.8vw,12px);margin-top:12px}
        }
        @media(max-width:360px){.btg-payments{grid-template-columns:repeat(2,minmax(0,1fr))}.btg-pay-card{min-height:105px}.btg-plan{padding-right:9px;padding-left:9px}.btg-step-line{margin:0 4px}}
        @media(prefers-reduced-motion:reduce){.btg-plan{transition:none}}
      `}</style>
      <section className="btg-frame" aria-label="Bangkok Transit Guide secure checkout">
        <Skyline />
        <header className="btg-header">
          <div className="btg-brand"><TrainMark /><span>Bangkok Transit Guide</span></div>
          <div className="btg-secure"><LockMark /><span>Secure Checkout</span></div>
        </header>
        <section className="btg-hero">
          <h1><span>Subscribe to Unlock</span><span>Premium Travel Experience</span></h1>
          <p>Choose your plan and complete your payment securely.</p>
        </section>
        <ol className="btg-steps" aria-label="Checkout steps">
          <li className="btg-step current" aria-current="step"><span className="btg-step-circle">1</span><span>Plan</span></li>
          <li className="btg-step-line" aria-hidden="true" />
          <li className="btg-step"><span className="btg-step-circle">2</span><span>Payment</span></li>
          <li className="btg-step-line" aria-hidden="true" />
          <li className="btg-step"><span className="btg-step-circle">3</span><span>Complete</span></li>
        </ol>
        <section className="btg-plans" aria-label="Choose a one-time pass">
          <button type="button" className={`btg-plan${selected ? " chosen" : ""}`} aria-pressed={selected} onClick={() => setPlan("7")}>
            <div className="btg-plan-head"><span className="btg-plan-title">7-day pass</span><span className="btg-radio"><i /></span></div>
            <div className="btg-price"><strong>₹99</strong><span>one-time</span></div>
            <div className="btg-onetime">7 days of Premium access</div>
            <ul className="btg-benefits">
              <li><CheckMark />Premium routes &amp; maps</li>
              <li><CheckMark />Real-time updates</li>
              <li><CheckMark />No recurring charge</li>
            </ul>
          </button>
          <button type="button" className={`btg-plan${!selected ? " chosen" : ""}`} aria-pressed={!selected} onClick={() => setPlan("14")}>
            <span className="btg-recommended">RECOMMENDED</span>
            <div className="btg-plan-head"><span className="btg-plan-title"><CrownMark />14-day pass</span><span className="btg-radio"><i /></span></div>
            <div className="btg-price"><strong>₹149</strong><span>one-time</span></div>
            <div className="btg-onetime">14 days of Premium access</div>
            <ul className="btg-benefits">
              <li><CheckMark />All Premium routes &amp; maps</li>
              <li><CheckMark />Real-time updates</li>
              <li><CheckMark />No recurring charge</li>
            </ul>
          </button>
        </section>
        <div className="btg-payment-title"><h2>Select Payment Method</h2></div>
        <section className="btg-payments" aria-label="Available payment methods">
          <div className="btg-pay-card"><div className="btg-logo-slot"><UpiLogo /></div><strong className="btg-pay-name">UPI</strong><span className="btg-pay-detail">GPay · PhonePe<br />BHIM</span></div>
          <div className="btg-pay-card"><div className="btg-logo-slot"><CardsLogo /></div><strong className="btg-pay-name">Cards</strong><span className="btg-pay-detail">Visa · Mastercard</span></div>
          <div className="btg-pay-card"><div className="btg-logo-slot"><BankLogo /></div><strong className="btg-pay-name">Net Banking</strong><span className="btg-pay-detail">All Indian Banks</span></div>
          <div className="btg-pay-card unavailable" aria-label="PayPal, currently unavailable"><div className="btg-logo-slot"><PaypalLogo /></div><strong className="btg-pay-name">PayPal</strong><span className="btg-pay-detail">Not available yet</span><span className="btg-unavailable-tag">Unavailable</span></div>
        </section>
        <div className="btg-cta-area">
          <div className="btg-cta" aria-disabled="true" aria-label={`Selected pass: ₹${plan === "7" ? "99" : "149"} one-time. Preview only; no payment is processed`}>
            <span>Proceed to Pay</span><span className="btg-cta-arrow" aria-hidden="true">→</span>
          </div>
          <div className="btg-foot"><LockMark small /><span>Secure &amp; Encrypted Checkout</span></div>
        </div>
      </section>
    </main>
  );
}
