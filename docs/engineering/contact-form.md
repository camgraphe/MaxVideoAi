# Public contact form

The EN, FR and ES contact pages render their fields on the server. The route-local
ContactForm starts the shared Turnstile widget on interaction with the form. It
keeps input in the page until a confirmed success and does not store drafts or
retry delivery in the background. The email link below the form remains
available if verification is unavailable. Shared checkout callers omit the
optional contact action and retain their existing behavior.

Only POST /api/contact consumes attempts. Install the additive migration
`neon/migrations/116_contact_rate_limits.sql` before release. Each 300-second
UTC window allows five attempts per IP across instances, including invalid
submissions. The address comes from Vercel, never from form input. Keys are
window-specific HMACs. The same statement prunes up to 32 old buckets after a
five-minute grace period when traffic continues. Idle buckets may remain until
the next submission. A bounded instance counter short-circuits repeated requests.
If the shared store fails, the instance counter and mandatory Siteverify remain
in force. Investigate `[contact] using instance rate limit` in runtime logs.

The active widget comes from the existing server registry. No key change,
checkout transaction or new DNS setting is needed. Native and JSON requests
must supply a fresh `cf-turnstile-response`. Siteverify must report success,
the request hostname and the exact action `contact`. Verification failure,
expiry or unavailable configuration prevents mail and Slack delivery. JSON
clients receive 403, 429 with Retry-After, or 503. Native posts keep 303
redirects. Do not copy production keys to previews. Unconfigured previews
offer direct email. Use the offline browser fixture for success and retry tests.

Check the three pages and the production counter after a Git deployment.
For rollback revert the contact change through the usual PR path. The standalone
table can stay unused. Leave DNS and payment verification unchanged.
