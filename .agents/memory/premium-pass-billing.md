---
name: Premium pass billing
description: User-chosen price, duration, renewal, and refund rules for Premium access.
---

The India Premium pass is a one-time ₹199 INR payment for exactly seven days of access. The separate international offer is $1.99 USD for seven days through Razorpay PayPal, only after PayPal is activated for the merchant account. Both passes expire automatically and never renew; successful Premium pass payments are non-refundable.

**Why:** The user chose ₹199 INR for Indian payment methods and $1.99 USD for a separate international PayPal checkout, both one-time seven-day passes, with no automatic renewal and no refunds. Razorpay orders carry a fixed currency before checkout opens.

**How to apply:** Use server-priced one-time Razorpay orders with the India pass in INR and the international pass in USD. Show only the international $1.99 USD price by default; reveal ₹199 INR only after the visitor selects India payment. The currency is fixed when the Razorpay order is created, so require the visitor to choose Indian payment before opening checkout; do not imply the gateway can switch currencies after the visitor selects a bank. Keep international checkout disabled until the linked PayPal merchant account is activated; verify captured payments before enabling access and enforce expiry on every Premium entitlement check. State that successful pass payments are non-refundable. Do not create Razorpay recurring subscriptions for these offers.
