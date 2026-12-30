# Billing checkout ownership

## Customer flow

`BillingClient.tsx` orchestrates authentication, the selected USD credit amount,
the charge currency, quotes, and the existing hosted-checkout hook.
`WalletTopupPanel` composes the amount picker and one payment summary. The summary
shows the amount before tax separately from wallet credits. Stripe calculates
the final tax and total before payment confirmation.

Eligible signed-in customers see Stripe's native Express Checkout Element below
the quote. Stripe owns wallet availability, branding, button labels, and order.
Do not add static wallet logos or a reveal button: an advertised wallet must be
usable on that customer's device. No eligible wallet is a normal state; the
hosted action remains available. Loading errors provide the same fallback for
cards and eligible local payment methods.

The hosted action keeps its card/other-method label, followed immediately by a
localized secure-payment line and the official Stripe wordmark. The small local
SVG comes from [Stripe's logo kit](https://stripe.com/newsroom/information); its
mask preserves the artwork and uses the approved slate/white colors for light
and dark themes. It adds no external script or competing checkout action.

`WalletAmountPicker` keeps four preset amounts plus a custom amount. USD is
explicit in the section hint; compact currency symbols keep the four presets
readable on small screens. Payment confirmation locks the amount, currency, and
alternative checkout action until it succeeds or fails.

New payments offer EUR and USD through the existing `resolveEnabledCurrencies`
policy (`ENABLED_CURRENCIES` can override it for a deliberate environment policy).
Keep GBP and CHF recognized for historical records; do not rewrite balances,
receipts, refunds, or saved preferences to remove them from the checkout menu.
`GET /api/me/currency` uses the same resolution as the wallet: a supported saved
preference wins, otherwise US customers default to USD and all other countries
default to EUR. Missing geolocation also falls back to EUR. Customers can always
choose either enabled currency manually. Old GBP/CHF preferences are ignored
for new payments without changing the saved historical values.
Quote and payment creation both reject an explicitly disabled currency. This
keeps old clients from obtaining a quote that the payment endpoint cannot use.

## Existing payment boundaries

Both interfaces create Checkout Sessions through `POST /api/wallet` and the
existing `buildWalletTopUpCheckoutSessionParams` owner. The hosted action uses
`useHostedWalletCheckout`; the native wallets use `WalletExpressCheckout` and
Stripe Checkout actions. Do not add a third PaymentIntent payment path here or
replace the legacy generation payment path as part of a billing UI change.

The shared route owns authorization, allowed currencies, FX, top-up amount,
rate limits, CAPTCHA decisions, customer identity, invoice creation, and tax.
Fulfillment remains in the [Stripe webhook owners](stripe-webhook.md). A browser
return or successful UI callback never credits the wallet itself.

On a successful return, show the balance and reconcile the receipt before
offering another payment flow. The receipt is the source of the credited
message. Checking again must never request quotes or prepare a Checkout
Session. Only an explicit new top-up reopens the picker on this screen.
A cancellation keeps the usual picker and selected amount. Return state is
scoped to the current signed-in account, including switches back to it.

Validate USD cents against the INTEGER storage range in the picker and at
the wallet API boundary. Preserve interaction events containing an oversized
amount with a null amount and an amountOutOfRange flag. This technical limit
does not determine Stripe payment eligibility. Regression tests live in
`tests/billing-post-checkout-browser.test.ts` and `tests/checkout-amount-range.test.ts`.

## Merchant routing

Wallet purchases default to the original French Stripe account. When migration
118 is installed and the sales control is enabled, checkout preparation reads
the singleton sales control while acquiring the existing per-user and IP lock.
The cutover pauses French checkout creation 35 minutes before the effective UTC
instant and selects the Spanish account only after explicit approval and an
account check. A live Spanish account must report charges, payouts and the
`card_payments` capability active. A sandbox uses the expected account ID and
country. The pause also withholds server reuse of existing sessions.
Direct generation payments remain unavailable during the pause and under Spanish
routing. Existing direct payment reconciliation continues with the French key.

Each merchant has its own server, published and webhook credentials. Stripe.js
uses the key supplied by the session when present, including on a reused
Express session. Historical French Customer IDs stay on the profile. Spanish
Customer IDs use a row keyed by user, Stripe account and mode. The MaxVideoAI
wallet and authentication stay common to both accounts.

A prior payable or processing session on the other merchant holds new checkout
for the same user and wallet amount. A terminal unpaid session or a matching
recorded credit resolves the hold. Existing payments and invoices remain bound
to their original account, including asynchronously completed French sessions.
See the [operations checklist](../operations/stripe-espagne-preparation.md).

## Session lifecycle

The native element waits for currency and quote loading to finish, then waits
300 ms for the amount selection to settle before requesting a session.

The component's memory-only cache contains at most eight sessions. Its key
includes user, amount, currency, locale, consent, and attribution. The consumed
CAPTCHA credential is not part of a successfully prepared session's identity.
Concurrent requests with the same key share a promise. The API returns the
actual Stripe `expiresAt` value; cached entries expire 30 seconds before that
deadline. Missing expiration disables client caching. The existing server reuse
helper still verifies ownership, attribution, and open/unpaid session state.

Changing account remounts the native component and drops the cache. Late API or
Stripe callbacks from a replaced selection must not change the current UI or
request a stale CAPTCHA. Duplicate confirmation events are ignored. Failed
confirmation allows a deliberate retry on the same session, preserving existing
per-session card-failure limits.

## Fraud and payment-method constraints

As a temporary merchant-approved incident response on 2026-10-14, hosted Checkout
blocks American Express on first and returning top-ups with Stripe's existing
`payment_method_options.card.restrictions.brands_blocked` filter. This also blocks
Amex saved in Link, Apple Pay and Google Pay on the hosted page. Native Elements
buttons remain available with their supported brands, including Amex. The filter
is intentionally not a global Stripe/Radar rule and does not cover native wallets
or legacy direct PaymentIntents. Review after 48 hours, including possible migration
to Visa/Mastercard and client friction; do not automatically re-enable Amex. To
remove the temporary filter and its preparation flag, set
`HOSTED_CHECKOUT_BLOCK_AMEX` to false in the wallet route.
First-purchase metadata still drives the existing shared rate
limits, progressive CAPTCHA, and failed-payment cooldown. Stripe owns card
testing mitigations and required 3DS; no global manual 3DS override is sent.

Dashboard fraud settings are independent of this code. A disabled legacy Radar
rule can have been replaced by newer risk controls: inspect the current controls
before concluding that protection is disabled or changing a rule.
Vercel sensitive environment variables are unreadable in local exports. An empty
export does not prove an absent CAPTCHA secret: check variable metadata and
recent `checkout_attempts` configuration/challenge outcomes before changing it.

Google Pay with Stripe Tax requires shipping-address collection or an existing
customer shipping address ([Stripe Tax](https://docs.stripe.com/tax/checkout/page)).
Native Elements sessions collect the address inside the wallet sheet and save it
with `customer_update.shipping=auto`. Use all Stripe-supported address countries;
there is no shipping fee or physical delivery. Apple Pay and Link may also ask the
customer to confirm an address. Hosted sessions retain billing-only collection
for customers without a saved shipping address. For returning wallet customers,
hosted Checkout exposes the saved address for editing: Stripe Tax prefers it to
billing, so hiding it would prevent a customer from correcting the tax location.
The customer owner returns this flag from its existing retrieval; no extra Stripe
read or customer-address mutation is needed before session creation.

Both native Apple Pay and Google Pay use `always`: Stripe still checks supported
browser/device/currency, but a missing saved card does not suppress the button.
Google sign-in already supplies name/email to the Stripe customer; it grants no
access to Google Pay cards. Do not request additional OAuth scopes or infer wallet
availability from the authentication provider. Stripe owns the payment sheet and
customer confirmation. Validate the actual native flow on supported iPhone and
Android devices; desktop fixtures cannot certify their payment sheet.

Native sessions carry `wallet_express_tax_address=1`. Server reuse requires this
policy so sessions prepared before the fix cannot hide Google Pay again. Existing
failed-card cooldown and ownership checks still run before reuse. CAPTCHA tokens
remain single-use across all wallets and the hosted fallback; session reuse never
reuses a consumed CAPTCHA proof.

New local methods require account eligibility, a supported charge currency,
confirmation and return-flow testing, and webhook fulfillment verification.
Checkout's dynamic methods should handle presentation. A Dashboard toggle alone
does not establish support (for example, BLIK requires PLN, outside the current
EUR/USD billing currencies).

As checked on 2026-09-15, Cartes Bancaires and Bancontact are active on the live
account. Bizum is also active after the owner completed Stripe identity
verification. It uses EUR and hosted Checkout; it is not an Express Checkout
Element button. Payment-method availability remains owned
by Stripe, using currency, location, device, amount, and account eligibility.
The account currently disables custom availability editing; do not claim that
strict country-only rules have been configured. No country-to-method table is
authored in the application. Alma/Klarna remain off; no paid Radar plan was added.

The existing live webhook subscription now also includes
`checkout.session.async_payment_succeeded` and `invoice.paid`. These use the
existing fulfillment/document handlers. Preserve subscription events when
updating the endpoint, and never credit a pending payment on browser return.

## Measurement and verification

`checkout-report.ts` treats a canonical receipt as paid regardless of missing
browser events. No eligible wallet is a passive view, not a technical error.
The Amex metric counts guard attempts flagged for hosted filtering, including
denied preparations that never create a Stripe Session; it is not a count of
restricted Sessions or card declines. Preserve its reader for older records; hosted preparations
again write `amexBlocked: true`, while native preparations record false.
Automatic wallet preparation creates passive sessions: measure confirmation and
paid receipts separately from session creation when comparing conversion.

Run billing, wallet, checkout, and Stripe tests with the frontend tsconfig,
then lint, TypeScript, localization parity, and the production build. The
runtime native-checkout test covers rapid selections, session reuse, duplicate
confirmation, retry, stale responses, and no-wallet availability. Component
fixtures are useful for layout checks but do not prove actual payment success.

## Preparation lifecycle and guard reporting

Only an applied amount feeds `useBillingTopupQuotes`. Draft input and same-account Auth
refreshes do not reload quotes, currency detection or the native Stripe element. A new
amount/currency still retires the previous payable element until its quote is ready.
When the server requires a CAPTCHA, `WalletTopupPanel` pauses automatic wallet
preparation and reserves the proof for hosted checkout by default. Customers
can opt into express checkout before or after verification. Only that choice
lets the native element claim the proof. If Stripe finds no eligible method
after an explicit request, show the hosted fallback message. Passive checks
still hide an empty element.

Claiming a proof rotates the challenge generation. Keep the chosen wallet
mounted through this rotation and show a fresh check only on a deliberate
switch to hosted checkout or a new server challenge. The switch itself makes
no payment request. A fresh verification never confirms a payment. Successful
session cache identity excludes the CAPTCHA credential. Failed and challenged
requests are never cached. See `tests/wallet-captcha-handoff-browser.test.ts`.

Express sessions can be reused by first-time and returning customers. The server lookup
checks owner, amount, currency, journey attribution, UI mode, Stripe open/unpaid status
and expiry. A tab-specific GA4 session is retained on the original Checkout Session for
reporting, but it does not split the payment identity or force another payable session.
Server preparation is serialized by account and hashed IP with transaction advisory locks;
concurrent tabs release their database connection between lock retries, then repeat the
reuse lookup after the first preparation finishes. Unrelated account and IP scopes continue
in parallel.
For every customer it also excludes an active failed-card cooldown before returning a
session. Reuse retains the original attempt and its failed-card history, and creates no
new guard row. New payable Stripe sessions consume the quota even if later expired;
CAPTCHA requests, visual remounts, wallet cancellation and preparation telemetry do not.

`frontend/server/checkout-guard-policy.ts` is the shared source for enforcement and the
read-only admin summary. First top-ups require CAPTCHA after three sessions or for a
custom amount. With CAPTCHA configured the maximum is 12 new sessions per 15 minutes,
allowing the four presets in two currencies plus hosted fallback after verification.
Without CAPTCHA the maximum remains six. Returning-user and IP limits remain unchanged;
five failed card attempts on any wallet top-up expire the unpaid session and impose a 30-minute
cooldown. The temporary hosted-only Amex restriction is described above.

The admin report separates preparation counts from confirmed paid receipts. Unpaid sessions
after 30 minutes include passive wallet preparation, so this is not a customer conversion
or proven-abandonment measure. Guard interventions do not prove fraud. The Amex restriction
metric counts hosted preparations, card-failure telemetry covers first and returning top-ups, and
wallet credits (USD) are displayed separately from payment currency.

Receipt document reads deduplicate in-flight lookups by Stripe client and object identity.
A Stripe `404/resource_missing` is retained in a bounded process-local cache for one hour;
other failures are retried normally and existing document URLs remain valid fallbacks.
This reduces repeated requests for historical objects unavailable in the current account,
without editing financial history or suppressing checkout/payment errors. Cold instances
may still perform the first missing-object lookup; this is not a persistent repair of the
historical reference.

Regression coverage: `billing-express-lifecycle.test.ts`,
`wallet-express-checkout-behavior.test.ts`, `checkout-guard-reuse-postgres.test.ts`,
`checkout-guard.test.ts`, `checkout-report.test.ts`, and `stripe-receipt-documents.test.ts`.


## Transaction audit evidence

For top-ups, Billing separates the USD wallet movement from the actual payment total
(including tax) in the original settlement currency. `/api/receipts` projects
`original_amount_cents` and `original_currency` only for top-ups; absent historical
values stay absent. The Stripe invoice remains the source for the tax breakdown.
Checkout metadata retains `fx_rate`, `fx_source`, `fx_margin_bps` and `rate_timestamp`
on both the Session and PaymentIntent so the existing webhook can persist the quote.
These additions do not reconstruct missing historical FX evidence.

New site video and image wallet charges store the full pricing calculation in private
`app_receipts.metadata.pricing_audit_snapshot`. The existing price-only
`pricing_snapshot` projection remains unchanged. Never expose receipt metadata or
provider cost and margin details through the customer receipts API.

Known MCP submission rejections persist a safe message and `submissionFailure`
(code, HTTP status, origin and safe message) in the job settings. The refund still
uses the existing idempotent wallet mechanism. BytePlus Seedream safety codes map
to explicit prompt, reference-image or generated-image explanations and refund
labels; the raw provider body remains in the internal queue log.

Provider-credit failures appear in the admin incidents list even when Fal fallback
succeeds. This is a report of observed refusals over 24 hours, not a real-time balance
probe. Fal fallback attempts bind the request ID at enqueue; webhook and poll recovery
reconcile the exact attempt with the persisted terminal job state. A late acceptance
cannot change a completed attempt back to accepted. No automatic provider recharge
or historical data repair is included.

Regression coverage: `transaction-audit-persistence-postgres.test.ts`,
`admin-provider-credit-incidents.test.ts`, `billing-read-routes-postgres.test.ts`,
`billing-wallet-presentation.test.ts`, `mcp-confirm-generation.test.ts`,
`image-generation-provider-persistence.test.ts` and `kling-3-turbo-fallback.test.ts`.

### Wallet readiness and compact billing layout

The native wallet loading deadline is a soft ten-second notice, not a cancellation. A late Stripe `ready` event can still reveal usable buttons. Explicit retries remount the widget through the existing session cache or in-flight preparation promise; they do not reset Stripe session failure limits or reuse a CAPTCHA proof. Retired effects (amount, identity, or hosted handoff) still ignore late callbacks. `express_checkout_ready.metadata.recoveredAfterTimeout` distinguishes recovered loads from immediately ready wallets. A rate-limited preparation shows the server's wait message and offers a deliberate retry; the server remains authoritative for the cooldown and CAPTCHA requirements. Explicit retries also ask BillingClient to reload Stripe.js so a failed initial script promise is recoverable, while the native session cache remains mounted.

Billing keeps one visible Add credits heading, a compact balance row and side-by-side payment/credit amounts. The card/hosted fallback stays below the native wallet area regardless of readiness. Keep amount and currency touch targets at least 44 px; preserve visible tax disclosure and error states. `tests/wallet-express-checkout-recovery.test.ts` exercises slow preparation, in-flight and cached retry, late readiness and hosted retirement; the CAPTCHA handoff browser fixture covers Apple Pay, Google Pay and Link switching.

### Checkout request lifetime and account changes

Hosted checkout receives the stable authenticated account ID from Billing and
the workspace pricing gate. Replacing an access token for the same account must
not retire an active checkout. Changing account or checkout configuration,
resetting/closing the workspace modal, or unmounting retires the old attempt.
Every asynchronous continuation must still belong to the current attempt before
it changes UI, writes return storage, reports a result, or redirects. An old
`finally` cannot unlock a newer submission. The reset callback itself remains
stable so the workspace modal does not reset its selected amount on rerenders.

Hosted and native session preparation have a separate thirty-second transport
deadline covering both the request and response body. Abort is paired with a
settled caller promise, so a stalled transport cannot hold the UI lock forever.
Native retries before that deadline still share the in-flight request; after
expiry the pending entry is retired and a deliberate retry can make progress.
An expired response must not replace a newer cache entry or mount a stale wallet.
Successful prepared sessions retain their existing expiry and reuse rules.

These deadlines do not confirm that server-side preparation stopped. They never
trigger an automatic POST, payment, refund, or wallet credit. A deliberate retry
still goes through the existing server authorization, session reuse, CAPTCHA,
rate-limit and failed-card checks. Browser fixtures use synthetic Stripe objects
and local requests; they do not certify real Apple Pay or Google Pay payments.

The hosted transport remains in `frontend/lib/wallet/hosted-checkout.ts`; native
transport lifetime belongs in the route-local `express-checkout-request.ts`.
`hosted-wallet-checkout-lifecycle.test.ts`, `hosted-wallet-checkout-timeout.test.ts`
and `wallet-express-request-recovery.test.ts` cover retirement, stalled bodies,
manual recovery and late responses alongside the existing session/CAPTCHA tests.
