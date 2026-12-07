# Alibaba Model Studio video provider

This guide owns the operational contract for the direct Alibaba Model Studio video path. The code remains disabled by default, while the production deployment has been publicly enabled since 2026-09-14 after administrator canaries and the release gates below passed.

The [video purchase routing guide](video-purchase-routing.md) covers the Wan Prime price comparison, isolated administrator canary and admin viewer.

## Supplier cost at completion

Alibaba reports billable seconds and a resolution tier in `usage.SR`. The poller prices that tier
at the stored list rate. If the tier is missing, it uses the request snapshot of the attempt that
owns the remote task, then the saved job settings. The job records this provenance in
`cost_breakdown_usd.resolution_source`. Missing or unpriced tiers leave the USD estimate
unavailable while retaining known usage and allowing delivery. The attempt and job share the
same calculation. VideoRouter uses its reported dollar amount. This accounting runs on active
jobs and leaves historical receipts and customer quotes intact.

## Ownership and model mapping

The integration reuses the shared video-provider boundaries:

| Responsibility | Owner |
| --- | --- |
| Provider identity, model mapping, payload, response, errors, cost, and HTTP client | `frontend/src/server/video-providers/alibaba-model-studio/` |
| Provider selection and fallback policy | `frontend/src/server/video-providers/router.ts` |
| Submission and pre-acceptance Fal fallback | `frontend/app/api/generate/_lib/alibaba-model-studio-submission.ts` |
| Polling, durable output copy, completion, failure, and refund | `frontend/server/alibaba-model-studio-poll.ts` |
| Cron authentication | `frontend/app/api/cron/alibaba-model-studio-poll/route.ts` |
| Attempt lifecycle and sanitized snapshots | `frontend/src/server/video-providers/provider-attempts.ts` |
| Admin aggregate metrics | `frontend/server/admin-mcp-metrics.ts` and `frontend/server/admin-mcp-metrics-queries.ts` |

| MaxVideoAI engine | Direct model | Modes | Fal fallback-compatible modes |
| --- | --- | --- | --- |
| `wan-3` | `wan3.0-video` | T2V, I2V, Ref2V, edit, extend | T2V, I2V, Ref2V |
| `wan-3-prime` | `wan3.0-video-prime` | T2V, I2V, Ref2V, edit, extend | T2V, I2V, Ref2V |
| `happy-horse-1-1` | HappyHorse 1.1 mode-specific T2V/I2V/R2V models | T2V, I2V, Ref2V | all three |

Wan 2.5, Wan 2.6, and HappyHorse 1.0 are intentionally outside this direct route.

HappyWan and HappyWan Prime launch through the Fal queue as their own model
family. Their source/target duration and Prime input pricing contracts differ
from Wan 3. Direct HappyWan routing requires its own regional API payload,
provider usage and account verification before the Model Studio adapter can
serve it. The listed Frankfurt price uses the region's Global deployment
scope and a dedicated workspace host and credential.


### Wan 3 input parity

Wan 3 and Prime require at least 240 pixels on each side of an input image,
including first/last frames and optional references in Modify/Extend. The shared
`WAN_3_INPUT_SCHEMA.constraints.minImageSidePx` drives upload and library checks;
Web preflight and executable agent quotes validate owned original dimensions
before funding. Missing trusted image metadata fails closed for these models;
caller-supplied dimensions cannot qualify an original.
Executable agent requests must import image URLs first so dimensions and file
size can be verified before reservation. Non-executable budget estimates may
still describe an unverified image. Upload and library rejections use the same
localized cause, corrective action and no-debit message as Web preflight.
Live MCP/Studio image-field discovery publishes `assetRequired: true` alongside
`minImageSidePx: 240`, so clients import and measure references before quoting.
Studio preparation and executable MCP quotes preserve this specific image
rejection, including when a valid source video accompanies the image. Other
source-access failures keep their existing neutral message.

`frontend/lib/wan-image-failure-messages.ts` owns the precise resolution-rejection
projection. Only validated integer measurements from the known diagnostic enter
the public English message; provider URLs, JSON and credentials remain private.
That canonical message survives job/refund persistence and is localized for Web
history and Billing. Preflight confirms that no credits were charged for video
generation; Studio assistance has separate accounting. A terminal failure
uses persisted payment state: `refunded_wallet` confirms the amount returned,
while a failed `paid_wallet` job says its wallet refund is not yet confirmed.
This projection does not change refunds or rewrite historical generic messages.
The Wan image validation/guidance and Alibaba poll tests cover these boundaries.

Wan 3 Standard and Prime share the same authored capability schema. Reference mode accepts image, video, audio, one public HTTPS document URL, or one public HTTPS webpage URL. Document and webpage references are mutually exclusive and require prompt expansion. The direct adapter maps them to Alibaba `file` and `link` media; the Fal pre-acceptance fallback adds Fal's required `enable_thinking=true` internally, so that transport-specific switch is not exposed as a MaxVideoAI product control.

Reference audio is limited to MP3 and WAV. Keep the authored field formats aligned with the direct adapter so M4A and other unsupported uploads fail with a clear format message before wallet reservation. The adapter retains a specific MP3/WAV message for requests that bypass that early check.

The workspace prompt-expansion control maps to Alibaba `prompt_extend`. Wan 3 and Prime default this control to off in Modify (`v2v`) so editing uses the authored prompt without automatic rewriting. Explicit on/off choices remain authoritative; creation, reference generation and extension retain their existing on default. The direct adapter applies the same Modify default when a caller omits the control. Fal's `enable_safety_checker` has no documented direct Alibaba equivalent and remains transport-specific rather than a public cross-provider option.

Alibaba's smart duration (`duration=-1`) is deliberately not exposed. MaxVideoAI quotes and reserves an exact customer amount before submission, while smart duration makes the billed output length unknown at quote time. Keep the explicit 2–30 second duration until a separately reviewed estimate-and-reconciliation billing contract exists.

### Private Wan source delivery

Wan 3 and Prime resolve owned image/video/audio inputs in the validated Alibaba payload through `media-access.ts` immediately before submission. This transport reuses `createOwnedMediaReadUrl` with the authenticated owner and a one-hour GET grant. It clones the payload, deduplicates reads, and leaves canonical library, reuse and fallback inputs intact. No object ACL, storage policy, pricing, duration or capability changes are involved. Public document/webpage references and HappyHorse transport remain unchanged.

An ownership refusal or signing failure stops before any provider call or Fal fallback. Submission snapshots and polled Wan diagnostics remove temporary grants, including URLs embedded in error messages. Signed provider output URLs remain intact until the durable output copy. Wan `InvalidParameter` / `Failed to download` failures are reported as unreadable reference media, not as a completed render with an output-copy failure. The grant supports initial provider access; it is not a guarantee against an indefinitely queued provider task.

Regression coverage lives in `wan-private-media-transport.test.ts`, the Alibaba submission/poll suites, and the shared owned-media, Fal and Luma private transport suites. A no-spend qualification may read an existing owned source through the transport grant and confirm anonymous 403; it must not submit a generation.

## Environment contract

All routing switches are server-only. Never create `NEXT_PUBLIC_` aliases for them.

The public Singapore base URL is `https://dashscope-intl.aliyuncs.com`, as listed in
[Alibaba's regional endpoint documentation](https://www.alibabacloud.com/help/en/model-studio/singapore-regional-access-information).
Workspace-specific hosts under `.ap-southeast-1.maas.aliyuncs.com` remain supported.
Do not insert the region into the public DashScope hostname: the former
`dashscope-intl.ap-southeast-1.aliyuncs.com` default did not resolve in the
2026-11-04 Character Studio preview canary and prevented submission. Explicit
environment overrides using that hostname must also be updated before redeployment.

| Variable | Default | Purpose |
| --- | --- | --- |
| `ALIBABA_MODEL_STUDIO_API_KEY` | unset | Singapore-scoped credential; secret |
| `ALIBABA_MODEL_STUDIO_BASE_URL` | Singapore international endpoint | Optional public endpoint or private workspace host; treat a workspace hostname as private configuration |
| `ALIBABA_MODEL_STUDIO_REGION` | `ap-southeast-1` | Required region coupling |
| `ALIBABA_MODEL_STUDIO_ENABLED` | `false` | Master direct-provider switch |
| `ALIBABA_MODEL_STUDIO_PUBLIC_ROUTING_ENABLED` | `false` | Allows non-admin routing only after a separate launch decision |
| `ALIBABA_MODEL_STUDIO_ADMIN_ONLY` | `true` | Keeps the enabled route restricted to administrators |
| `ALIBABA_MODEL_STUDIO_FALLBACK_TO_FAL_ENABLED` | `false` | Enables eligible pre-acceptance fallback |
| `ALIBABA_MODEL_STUDIO_SUBMIT_TIMEOUT_MS` | `30000` | Submission timeout |
| `ALIBABA_MODEL_STUDIO_POLL_TIMEOUT_MS` | `30000` | Individual poll timeout |
| `ALIBABA_MODEL_STUDIO_POLL_MAX_MINUTES` | `185` | Local manual-review threshold |
| `ALIBABA_MODEL_STUDIO_POLL_TOKEN` | unset | Optional local cron token; secret |
| `CRON_SECRET` | unset | Shared production cron authorization; secret |

The API key, region, and base URL must belong to the same Singapore deployment. The client rejects non-HTTPS, non-Singapore, credential-bearing, path-bearing, query-bearing, or fragment-bearing base URLs. Do not copy a private workspace hostname into logs, tickets, tests, or documentation.

## Routing and fallback invariants

With the master switch off, existing Fal-compatible modes continue through Fal. Direct-only Wan edit and extend fail closed because no equivalent Fal route exists.

With the master switch on, an administrator may use the direct route while public routing remains off. A non-admin remains on Fal for compatible modes and cannot use direct-only modes.

Fallback is permitted only when all of these are true:

- the fallback flag is enabled;
- the mode has an equivalent Fal contract;
- submission failed with a transient, timeout, rate-limit, or invalid-response classification;
- Alibaba has not returned a provider task ID.

Once a provider task ID has been accepted, Alibaba remains authoritative. Never submit the same paid job to Fal after acceptance; polling must reconcile the accepted task instead.

Local snapshot, persistence or metric errors after that acknowledgement do not
turn it into a failed submission. The video owner uses the shared
`direct-provider-acceptance.ts` boundary outside its rejection catch, with
independent identity writes and a durable read preserving terminal winners. A
failed diagnostic sanitizer omits the snapshot rather than saving raw grants.
Polling requires the ID in `app_jobs`; an ID retained only in a response or attempt
record is not an automatic recovery guarantee. See the [acceptance contract](fal-job-failures.md#direct-acknowledgements-and-fallback-outcome-projection-30-october-2026).

## Capacity, polling, and output ownership

Treat 5 requests per second and 5 concurrent tasks as the current account safety ceiling. Verify the actual account quota before any later enablement and throttle below the lower of the documented and account-specific limits.

Alibaba task results are retained by the provider for approximately 24 hours. The application poller must therefore run continuously while direct routing is active. It polls only Alibaba-owned active jobs, records progress in the shared attempt ledger, and marks locally over-age jobs `polling_stalled` for manual review instead of blindly refunding them.

Batch ordering uses `app_jobs.updated_at`, so failed retrievals advance that
timestamp conditionally on the job still being active. This allows newer jobs
through after a full failing batch. Successful observation freshness remains
in `generation_poll_state.checked_at`; `created_at` still controls maximum age.
The shared claim, individual-job selection and concurrent terminal states are
preserved. The [shared direct-poller contract](luma-agents-provider.md#polling-and-output-copy)
and `tests/provider-poll-fairness-postgres.test.ts` cover Alibaba, Luma, Kling
and Veo together.

A provider success is not an application completion. The output video is first copied through the shared durable media path. The job becomes complete only after the owned video URL is stored and the shared media-library projection is updated. A failed copy remains retryable and must not publish an expiring provider URL as the completed asset.

## Pricing and observability

Customer quotes come from the canonical MaxVideoAI pricing pipeline. For Wan 3 and Prime, `wan3-pricing.ts` adds verified input-video seconds to output cost at the same resolved per-second rate, before the existing commercial policy applies. This follows [Alibaba's input-plus-output billing rule](https://www.alibabacloud.com/help/en/model-studio/model-pricing), including video-bearing reference mode, editing and extension. Owned metadata supplies input duration; repeated URLs count once, using the largest persisted duration when aliases disagree. Missing video duration fails closed. The output base remains the requested output duration and an `input_video_duration` addon itemizes the source cost. Explicit provider-rate overrides remain authoritative.

The [Wan API duration contract](https://www.alibabacloud.com/help/en/model-studio/wan3-video-generation-api-reference) caps input videos at 15 seconds combined and input plus output at 30 seconds whenever videos are supplied, including reference mode. Quotes and generation enforce that contract before billing. Images, audio, document and webpage references add no video-duration charge.

The attempt ledger separately stores a catalog-rate provider-cost estimate for margin and operational reporting:

- Wan 3 and Wan 3 Prime count source-video plus generated duration where applicable;
- HappyHorse 1.1 counts generated output duration;
- returned provider usage units replace estimated units when available.

This estimate uses the dated Singapore catalog rates encoded in the adapter. It does not know the Alibaba account's remaining free quota, temporary promotions, negotiated discounts, credits, taxes, or final invoice adjustments. Alibaba billing is therefore authoritative for cash cost and reconciliation; do not present `provider_cost_usd` as an invoiced amount when one of those account-level adjustments applies.

October 1 verification: Singapore LIST remains $0.05/$0.10/$0.20 per second for
Wan 3 at 480p/720p/1080p, and $0.068/$0.14/$0.28 for Prime. Both input and output
consume seconds. The private active manual grid quotes a 10-second source plus a
5-second 720p output at $1.95/$2.73 customer, against $1.50/$2.10 LIST estimates.
This is a price/quote check, not a new paid generation or invoice reconciliation.

`server/alibaba-job-accounting.ts` owns polling cost projection. A complete
provider-reported duration replaces the forecast. If provider usage is partial,
it combines reported output duration (or requested output) with the source
duration stored in the server's immutable pricing snapshot. Unknown source
duration leaves full cost unavailable. The poller stores input/output seconds,
the aggregate units and estimate status; it never marks the dated LIST rate as
account-effective cost. Customer receipts are not repriced at completion.

The [savings-plan guide](https://www.alibabacloud.com/help/en/model-studio/savings-plan-and-resource-package)
distinguishes eligible video usage under the AI General-purpose plan from the
LLM-only plan, which does not cover Wan. Plan coverage, remaining quota and
settlement must be confirmed for the actual account before applying a discount.
No assumed plan discount is included in these LIST estimates.

Admin metrics group the shared attempt ledger by provider and report only aggregate attempts, acceptances, completions, failures, fallbacks, stalled polls, cost coverage, and latency. They never select raw request/response snapshots, task IDs, URLs, prompts, or user identities.

Snapshots written by the common helper redact credential-like keys, workspace identifiers, signed URLs, oversized strings, and inline binary data. Provider errors shown to customers must stay provider-neutral.

## Production launch evidence

The public launch completed on 2026-09-14 with the Singapore account supplied for the Alibaba PoC:

- four Wan 3 calls completed successfully: two Wan 3 Prime and two Wan 3 Standard renders, each 15 seconds at 1080p;
- all four outputs were copied into durable MaxVideoAI storage and appeared in the Camgraph Admin library;
- the Alibaba console reported four HTTP 200 calls and no failure;
- MaxVideoAI charged $18.72 in total, moving the test wallet from $78.13 to $59.41;
- the Alibaba billing console showed $0 total, pre-tax, and bill cost because the calls consumed the Singapore free PoC quotas;
- the catalog-rate supplier value was $12.60 with the then-current Wan 3 Standard promotion, so the observed customer sale represented $6.12 nominal gross profit, or 32.7%, before taxes and other costs.

Happy Horse 1.1 is part of the same Alibaba direct adapter. Its public T2V contract was revalidated without spending: 3 seconds at 720p quoted successfully at $0.55, and 5 seconds at 480p quoted successfully at $0.46. A paid Happy Horse provider canary remains a separately approved spend.

## Post-deploy operating checklist

1. Run the provider, routing, polling, MCP, Studio, architecture, registry, pricing, lint, type, build, and diff checks under Node 22. Direct `tsx` test commands must include `--tsconfig frontend/tsconfig.json` so `@/` aliases resolve.
2. Open the authenticated `/admin/engines` surface once after deploying changed engine capabilities. Its existing seed owner refreshes system-owned `engine_settings` rows; administrator-owned rows remain authoritative.
3. Re-read each affected model through the public MCP catalog and prepare one zero-spend quote at the capability boundary. A published option that cannot be quoted is not launch-ready.
4. Verify production storage and the Alibaba cron independently, then keep monitoring accepted jobs until they reach a durable local terminal state.
5. Reconcile attempt-ledger estimates with Alibaba billing. Record free quota, promotion, discount, credit, and invoice differences outside `provider_cost_usd`.
6. Keep the fallback flag explicit and verify Fal credentials before deployment. Production enables only the eligible pre-acceptance path; do not broaden the compatible modes or error classes without a separate review.

Production currently uses the master switch, public routing, and the narrowly scoped Fal fallback described above. The defaults stay fail-closed for every unconfigured environment. The fallback was enabled on 2026-09-14 after the focused routing, submission, polling, refund, and architecture suite passed; no synthetic provider outage was introduced on the public route to force a live fallback.

## Rollback and release gates

The immediate rollback is to set `ALIBABA_MODEL_STUDIO_ENABLED=false`. Also keep `ALIBABA_MODEL_STUDIO_PUBLIC_ROUTING_ENABLED=false` and `ALIBABA_MODEL_STUDIO_FALLBACK_TO_FAL_ENABLED=false`. Continue polling already accepted Alibaba task IDs until they reach a durable local terminal state; disabling new routing does not cancel accepted work.

Before any later deployment or routing change, require:

- `pnpm model:registry:check`;
- the focused Alibaba provider, routing, submission, polling, storage-copy, refund, MCP, Studio, admin-metrics, and architecture tests;
- frontend TypeScript and lint checks plus `git diff --check`;
- a secret scan confirming that no key, workspace identifier, signed URL, or raw provider payload entered the branch;
- explicit approval for new provider spend and any materially broader routing or fallback change.

### Wan Prime reference download recovery

An owned Wan image handed to BotSmart gets an expiring MaxVideoAI read link. The link authorizes one object and signs the storage redirect for the actual HTTP method. An HTTP 307 preserves HEAD, GET and byte-range requests. Each attempt records the image ordinal, method, presence of Range, time and response status for its latest 32 observed accesses. A redirect confirms the handoff to storage. The provider's final GET result is outside this log. Preparing and reading links writes no media objects or library entries. The route requires the existing MCP acquisition signing secret for its purpose-specific encryption key. Qualifying a Preview requires its provider-facing URL to be reachable from outside Vercel's login.

The exception to the pre-acceptance fallback rule is a wallet-funded Wan 3 Prime reference-image request whose recorded purchase decision selected BotSmart followed by Alibaba. Before the first send, the attempt receives a hash of the complete validated payload with its canonical references. Recovery reconstructs this payload from the job. It verifies the hash, original route, current direct routing permission and purchase ceiling. A historical attempt without the hash follows its existing settlement path.

A terminal VideoRouter reference-download error with no output and an explicit zero-dollar supplier cost can reserve exactly one Alibaba submission. When cost is still pending, free status reads can wait up to 60 seconds for a zero cost. Concurrent workers serialize the handoff with wallet failure settlement, verify the charge, owner and currency, and check for an existing output or refund. The original quote and wallet charge stay attached to the job. A contradictory result or an ambiguous Alibaba acceptance needs reconciliation. The cron can project a saved acceptance or complete a proven refusal refund after a database outage. It never resubmits the purchase.

The normal success path copies one MP4 into owned storage, commits the library output and job completion together, then runs the existing derivative and MCP media promotion paths. Recovered copies have a per-job reservation and a stable conditional-create storage key. A retry after an interrupted upload can reuse a matching stored original. The original failed attempt creates no media. The admin's recent routing history shows the failed attempt, its read-link events and the disposition of the next attempt.

Run `pnpm test:routing:provider` for disposable PostgreSQL, local HTTP and storage-double coverage. No production database or supplier credential is needed. For an optional live check, use one owned reference on Wan 3 Prime, 2 seconds, 480p, 16:9. Check the actual quote before purchase, then reconcile the attempt, one wallet charge, video output and owned MP4. A successful primary smoke test exercises transport and delivery. Forced recovery remains covered by the offline suite.
