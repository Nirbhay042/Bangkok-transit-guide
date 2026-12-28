---
name: Premium pass billing
description: User-chosen price, duration, renewal, and refund rules for Premium access.
---

PayPal is active in the Razorpay merchant account and Production international checkout is configured. The user wants Indian visitors to be able to manually select International/USD checkout to pay with PayPal, instead of relying only on country auto-detection. The development preview remains test-only.

**Why:** The user confirmed PayPal activation in the Razorpay merchant account and clarified that visitors need an explicit way to choose international USD checkout from India.

**How to apply:** Treat Production PayPal checkout as active, but explain that the development preview can remain unavailable because it is test-only.

The India Premium pass offers one-time ₹99 INR access for seven days or ₹149 INR access for fourteen days. The separate international offer remains $1.99 USD for seven days through Razorpay PayPal, only after PayPal is activated for the merchant account. All passes expire automatically and never renew; successful Premium pass payments are non-refundable. The first 100 hotel listings are free and the remaining listings require Premium. Configured admin accounts bypass all Premium feature limits and do not need a pass.

**Why:** The user updated India pricing to ₹99 for seven days and ₹149 for fourteen days while preserving one-time, non-renewing passes, and explicitly chose the cheaper seven-day pass as the default. The international offer remains unchanged. Premium applies to regular users while configured admin accounts receive all features unlocked. The hotel access split uses the existing 100-listing free limit.

**How to apply:** Use server-priced one-time Razorpay orders. On desktop, show the India offers and preselect the lower-cost ₹99/7-day pass; do not preselect the ₹149/14-day pass. On mobile, retain the international offer with an explicit region switch. The currency is fixed when the Razorpay order is created, so require the visitor to choose Indian payment before opening checkout; do not imply the gateway can switch currencies after the visitor selects a bank. Keep international checkout disabled until the linked PayPal merchant account is activated; verify captured payments before enabling access and enforce expiry on every Premium entitlement check. Grant configured admins verified server-side Premium access without checkout or usage limits. Keep 100 hotel listings free for regular users and require Premium for the rest. State that successful pass payments are non-refundable. Do not create Razorpay recurring subscriptions for these offers.
