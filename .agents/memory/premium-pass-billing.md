---
name: Premium pass billing
description: User-chosen price, duration, renewal, and refund rules for Premium access.
---

PayPal is active in the Razorpay merchant account and Production international checkout is configured. The user wants the payment region to be selected automatically from the visitor's detected country; do not show a manual region selector. Keep the PayPal tile visible on the payment-method card regardless of detected region. The development preview remains test-only.

**Why:** The user confirmed PayPal activation in the Razorpay merchant account, asked to restore automatic country-based payment-region selection, and asked to keep the PayPal card visible.

**How to apply:** Treat Production PayPal checkout as active, but explain that the development preview can remain unavailable because it is test-only.

The India Premium pass offers one-time ₹99 INR access for seven days or ₹149 INR access for fourteen days. The separate international offer remains $1.99 USD for seven days through Razorpay PayPal, only after PayPal is activated for the merchant account. All passes expire automatically and never renew; successful Premium pass payments are non-refundable. The first 100 hotel listings are free and the remaining listings require Premium. Configured admin accounts bypass all Premium feature limits and do not need a pass, but they can still view the full subscription page and optionally purchase one.

**Why:** The user updated India pricing to ₹99 for seven days and ₹149 for fourteen days while preserving one-time, non-renewing passes, and explicitly chose the cheaper seven-day pass as the default. The international offer remains unchanged. Premium applies to regular users while configured admin accounts receive all features unlocked; the user also wants admins to retain optional access to checkout. The hotel access split uses the existing 100-listing free limit.

**How to apply:** Use server-priced one-time Razorpay orders. On desktop, show the India offers and preselect the lower-cost ₹99/7-day pass; do not preselect the ₹149/14-day pass. On mobile, detect the payment region automatically and keep the international offer for visitors outside India; do not show a manual region switch. The currency is fixed when the Razorpay order is created; do not imply the gateway can switch currencies after the visitor selects a bank. Keep international checkout disabled until the linked PayPal merchant account is activated; verify captured payments before enabling access and enforce expiry on every Premium entitlement check. Grant configured admins verified server-side Premium access without checkout or usage limits, but do not hide the subscription page or block optional admin pass purchases solely because of admin status. Keep 100 hotel listings free for regular users and require Premium for the rest. State that successful pass payments are non-refundable. Do not create Razorpay recurring subscriptions for these offers.
