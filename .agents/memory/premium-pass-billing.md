---
name: Premium pass billing
description: User-chosen price, duration, renewal, and refund rules for Premium access.
---

PayPal is active in the Razorpay merchant account and Production international checkout is configured. The user wants the payment region to be selected automatically from the visitor's detected country; do not show a manual region selector. Keep the PayPal tile visible on the payment-method card regardless of detected region. The development preview remains test-only.

**Why:** The user confirmed PayPal activation in the Razorpay merchant account, asked to restore automatic country-based payment-region selection, and asked to keep the PayPal card visible.

**How to apply:** Treat Production PayPal checkout as active, but explain that the development preview can remain unavailable because it is test-only.

The Premium pass base prices are ₹99 for seven days and ₹149 for fourteen days. India orders use INR; other visitors are priced and charged in their detected local currency using server-side exchange rates. India users selecting PayPal use the USD equivalent because Razorpay PayPal does not display for INR orders. PayPal remains visible in every region, but Razorpay must support and enable the order currency for checkout to succeed. All passes expire automatically and never renew; successful Premium pass payments are non-refundable. 100 hotel listings and 200 restaurant listings are free. Free accounts get 10 Metro route/fare calculations and 10 bus searches each Bangkok day; additional listings and searches require Premium. Configured admin accounts bypass all Premium feature limits and do not need a pass, but they can still view the full subscription page and optionally purchase one.

**Why:** The user set the same ₹99/₹149 base prices for all regions and chose each visitor's local currency for the actual charge, superseding the earlier fixed $1.99 international offer. The user also explicitly chose the cheaper seven-day pass as the default. Premium applies to regular users while configured admin accounts receive all features unlocked; the user also wants admins to retain optional access to checkout. The user set 100 free hotels, then updated the restaurant allowance to 200 and Metro/bus allowances to 10 each day.

**How to apply:** Use server-priced one-time Razorpay orders. Convert the INR base offers on the server, format the resulting local amounts in the UI, and fail checkout rather than silently charging a different currency when rates or merchant currency support are unavailable. India users can still use INR for UPI, cards, and Net Banking; if they select PayPal, use the USD equivalent. Do not show a manual region selector. On desktop, preselect the lower-cost ₹99/7-day pass; do not preselect the ₹149/14-day pass. Keep PayPal visible regardless of region; international checkout still requires the linked merchant account and Razorpay currency support. Verify captured payments before enabling access and enforce expiry on every Premium entitlement check. Grant configured admins verified server-side Premium access without checkout or usage limits, but do not hide the subscription page or block optional admin pass purchases solely because of admin status. Keep 100 hotel listings free for regular users and require Premium for the rest. State that successful pass payments are non-refundable. Do not create Razorpay recurring subscriptions for these offers.

For public pricing cards, describe only currently available user features: map/public-guide access, 100 free hotel listings, 200 free restaurant listings, 10 Metro route/fare checks and 10 bus searches per Bangkok day. State “No ads” on Free, Plus, and Pro. Do not mention attractions or markets in these pricing cards.

**Why:** The user asked that the cards match the site's current traveler access and explicitly excluded attractions and markets from pricing copy.

**How to apply:** Check the current public access limits before changing tier copy; keep card claims aligned with those limits and avoid adding excluded guide categories.

**Why:** The user changed the free restaurant allowance to 200 and requested 10 Metro and 10 bus searches per Bangkok day.

**How to apply:** Keep public pricing copy and access-policy text aligned with these daily limits while retaining the user's exclusion of attractions and markets from the cards.
