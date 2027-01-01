# Pricing Engine

## Public estimates for native model controls

The public preview endpoint accepts the same price dimensions that Create sends from its
model picker. A Draft response carries `workflowStep: "draft"` only when the server
enables that workflow and the returned pricing snapshot confirms the stage. An ordinary
480p estimate cannot stand in for a Draft. A supported web search add-on or GPT image
complexity returns `modelSettingsVersion: 1` after the selected option reaches the
pricing scenario. Older clients may omit these optional fields.

Seedance multi-reference inputs with no image require a supported media source. For
Seedance 2.5 a positive, bounded `referenceAudioCount` can establish that source.
The image count stays at zero in the priced scenario. LTX 2.3 keeps the measured audio
or extension duration in its label even when the approved tariff uses a quantity bracket.
Kling V4 Flash follows the Kling V4 source-duration selector.

These are anonymous estimates. The account quote still checks ownership, media facts,
availability and price before confirmation. Run `tests/mobile-public-source-prices.test.ts`
and `tests/mobile-advanced-price-preview.test.ts` with the public price route tests when
changing this contract.

## Kling 4.5 Preview launch tariffs (2026-12-22)

The fal [text-to-video](https://fal.ai/models/kling/v4.5-preview/text-to-video)
and [image-to-video](https://fal.ai/models/kling/v4.5-preview/image-to-video)
pages list the same output-second rates. The supplier facts in
`frontend/src/lib/kling-v4-5-preview-pricing.ts` preserve tenths of a cent and
the source for each mode. They estimate LIST cost. An actual account charge
requires separate settlement evidence.

| Resolution | fal LIST per second | 5 s retail | 10 s retail | 45 s retail |
| --- | ---: | ---: | ---: | ---: |
| 480p | $0.066 | $0.50 | $0.99 | $4.46 |
| 1080p | $0.246 | $1.85 | $3.69 | $16.61 |

`frontend/config/kling-v4-5-preview-customer-tariffs.ts` freezes 172 fixed USD
amounts across two modes, two resolutions and every whole duration from 3 to
45 seconds. The approved 50% markup yields 99 or 369 tenths of a cent per
second. Each cell rounds the full video up once. Native sound is included.
Adding a closing frame uses the same image-to-video cell. Each 480p draft
has its own quote. To finalize an owned draft, the server uses its original
mode and duration to request a fresh 1080p quote before the expiry recorded
on that specific draft. This uses the same cell
as direct 1080p generation. At the launch rates three 10 s drafts and one
10 s finalization cost $6.66 in total. The public pricing endpoint accepts
direct settings only. It cannot select a draft for conversion.

Billing, public quotes and Admin Pricing read the same active tariff revision
and exact database overrides. An inactive state, missing cell or unsupported
setting leaves the quote unavailable. New cells stay outside historical
percentage-policy replay. The estimator starts at 10 s in 480p and uses
the current quote API. Catalogue labels use the current 10 s text scenario
so rounding a shorter clip cannot inflate the displayed per-second rate.
The Pricing matrix shows the 480p entry route beside
the 1080p presets. `tests/kling-v4-5-preview-tariffs.test.ts` checks all 172
amounts, supplier evidence, estimator controls and localized matrix results.

## Kling 4.0 native 4K tariffs (2026-11-23)

Kling 4.0 sends `resolution: "4k"` for native SDR output on its four existing fal
endpoints. For text-to-video, image-to-video and reference without video input,
fal lists $0.549 per output second. Reference with video inputs or video elements
and Edit use $0.329 per billable second, where billable seconds are
`max(input + output, 2 × output)`. The standard owned-media timing checks also
apply to 4K. [Text](https://fal.ai/models/kling/v4/text-to-video),
[image](https://fal.ai/models/kling/v4/image-to-video),
[reference](https://fal.ai/models/kling/v4/reference-to-video),
[edit](https://fal.ai/models/kling/v4/video-to-video/edit).

The canonical tariff reader requires a current active literal 4K cell.
The approved ×1.50 recipe supplies 113 versioned cells in
`frontend/config/kling-v4-customer-tariffs.json`, scoped to native SDR 4K. It
compiles output-only rows to fixed USD cents and source-video rows to a
literal 49.35¢/billable-second term with upward final cent rounding.
The launch adds the new resolution without updating existing database
cells. Future edits follow the [native batch workflow](pricing-admin-batches.md#kling-40-native-4k).

## Seedance 2.6 release tariffs (2026-12-18)

The [release guide](../model-launch/seedance-2-6/README.md) records the dated LIST, account checks and required receipts. The 1,620 literal selectors in `frontend/config/seedance-26-customer-tariffs.ts` cover text, image, references without or with video, edit and extend. The standard cells use LIST ×2 and Flash uses LIST ×1.6. A two-frame shot uses the same i2v selector as an opening image. On standard 2.6, the verified first image selects the 16:9 or 9:16 tariff. The provider receives adaptive framing regardless of the requested orientation or the last image. There is no Draft, final or 480p tariff.

Use verified owned media for the source duration and inherited frame. Editing prices the actual input duration and a whole-second output class rounded up from that input. Extension prices the requested new segment and the source. The short-input floor in `frontend/lib/seedance-26-input-estimate.ts` is provisional beyond the published five-second examples. The standard launch review reconciled the three video-input paths with existing 720p ModelArk tasks and their settled wallet quotes. A 16.064 s source and 10 s output used 562,500 completion tokens. A 14.08 s source used 605,700 for Edit and 475,200 for an 8 s extension. All three sources exceed the minimum. The retail quote stays fixed at admission. Use reported completion tokens for the supplier estimate, including any fractional frame difference. Reconcile shorter sources at other durations when ordinary traffic supplies those receipts. Keep each variant gated independently.

Like HappyWan and MAGI-2, both 2.6 variants use new launch tariffs outside the historical cutover replay. The live catalogue audit still checks all published selectors. For selected quotes the versioned reader checks the engine, mode and resolution before comparing complete selector keys. Each request still reads database state, historical versions and overrides through the existing transaction.

## Seedance 2.5 / Flash commercial candidate (2026-11-13)

The approved authoring inputs are public BytePlus LIST ×2 for every standard 2.5
class (normal, Draft and final), and ×1.6 for Flash. The offline
`prepare-seedance25-commercial-tariffs.ts` command freezes those amounts into
31 bounded JSON imports for the existing Admin Pricing batch workflow. There is
no runtime multiplier and no separate mutation route. The Seedance batch adapter
retains exact aspect/stage selectors, the source-video minimum and proportional
rate, and validates the whole fractional-second range against LIST. Standard
editing must use the reviewed ModelArk transport; Flash has no Draft or 1080p.

Native preview/confirm, version history, receipts, reconciliation, rollback and
post-commit surface revalidation remain authoritative. The complete PG17 test
checks all 6,804 proposed classes, paid-snapshot immutability, current public
quotes and retrying a failed page refresh without repricing. Code and prepared
imports do not activate production tariffs. See the
[integration and release record](../model-launch/seedance-2-5-flash.md).

Public Flash discovery also excludes the legacy percentage-policy fallback:
static public quotes and admin margin/surcharge previews cannot create a Flash
price. The estimator keeps its resolution and duration controls, leaves the old
unit-rate hint empty, and displays only `/api/pricing/quote` results. Model cards,
comparisons and Product offers retain their current native quote owners. The
additive offline projection matrix has twelve unavailable Flash rows without an
active tariff; historical fixtures remain frozen. The exhaustive initial-cutover
replay excludes later native-tariff launches, while the dedicated Seedance test
qualifies all 6,804 current proposed classes.

## GPT Image 2.6 raster tariffs (2026-11-07 candidate)

The 2,040 exact launch cells retain their original identities and precedence.
`lib/image/gptImage26Tariff.ts` projects any validated raster dimensions, 1–10
outputs and 0/1–16 sources into factual output-token, output and reference-output
quantities. The selected database reader fetches the exact selector plus one
reviewed raster alternative. Missing or malformed tariffs fail closed; GPT 2.5
tiers and percentage policy never supply a replacement amount.

The native admin batch owner adds 48 literal classes: two models, two modes, six
qualities and explicit/automatic size domains. Twenty are explicit-quality raster
classes; 28 use automatic size or quality and require deliberate conservative-price
review. Runtime reads stored absolute rates only. The prepared rates encode the
approved output LIST estimate plus USD 0.01/output and USD 0.02/reference/output,
then ×1.50 with a single final upward cent rounding. Existing exact prices can
remain different and still win. The preparation command writes local proposals
only; see [native batches](pricing-admin-batches.md).

Automatic provider settings remain automatic in request/snapshot metadata.
Pricing bounds output tokens with `max` quality and/or the 2880² maximum square,
as applicable. The owner reports `conservative-list-output-bound`, keeps exact
output tokens null, and records `providerConservativeOutputImageTokens` separately.
Text and reference token costs stay unknown. Commercial reserves establish neither
a total supplier bound nor a margin. The offline domain check covers all 29,146
valid ordered dimension pairs and proves automatic output/quality bounds; literal
price regression uses independent integer arithmetic throughout token/output-count
boundaries. Public scenario admission validates this same domain without pretending
the finite launch audit is exhaustive. The historical collector reports a separate
continuous-raster coverage requirement.

Real PG17/native-browser tests apply the additions only in disposable databases,
verify all original exact rows and paid snapshots unchanged, exercise repeat
confirmation/resume and quote through the selected database reader. These tests do
not establish production activation or generation qualification.

## Kling 4 tariff preparation (2026-10-25)

The V4 candidate remains closed to spending for every actor. Its factual supplier
owner, `src/lib/kling-v4-pricing.ts`, distinguishes output-only usage from verified
aggregate video usage. The latter bills `max(input + output, 2 * output)`; exact
fractional seconds remain quantities. The admin-only V4 inventory uses the same
canonical selectors and revisioned cells as billing, including continuous
`billable_seconds` authoring. No-video and video-input selectors cannot alias.
Inactive or missing V4 cells refuse a quote; no legacy policy can supply a retail
amount. No cell is seeded or activated by this integration. See the
[current release and QA boundary](../launch/kling-v4/INTEGRATION-2026-10-25.md).

## Kling Image 4.0 launch qualification (2026-11-23)

Kling Image uses Fal's exact 2K, 4K and 8K choices. A request for one output sends
`result_type: "single"`. Counts 2–10 send `result_type: "series"` and an explicit
`series_amount`. The ordered input list accepts 1–10 owned originals in Edit
and zero references in Text to Image. Auto series counts and standalone batch
variants are outside the launch. Studio's certified image workflows keep their
single-output contract.

Fal lists USD 0.063 per 2K output, USD 0.094 per 4K output, and USD 0.157
per 8K output for both modes. Image to Image adds USD 0.003 per input
reference, counted once for the request. The published schedule agrees
with the measured quantities of the 2K single and series, 4K single and
2K one-reference editorial requests. It is used as a LIST estimate.
The measured requests do not establish the account invoice or 8K execution.

The approved customer rates are 9.45¢, 14.10¢ and 23.55¢ per output,
with 0.45¢ per reference in Edit and one upward rounding at the end.
The six literal quantity cells in `frontend/config/kling-v4-customer-tariffs.json`
use `durationSec: "continuous"` per mode and resolution and
`inputImageCount: "continuous"` for Edit. An exact fixed-quantity cell
remains reviewable in Admin. The Quote database must be active. Each
quote binds the requested output quantity and the total ordered input
count. Missing active cells make quotation unavailable across workspace,
Studio, MCP, and the public pages.

Kling Image submits once and records its accepted Fal queue receipt for
webhook and polling recovery. A signed callback can recover a lost
acknowledgement. Completion persists the ordered images and responsive copies
in MaxVideoAI storage. An incomplete result follows the wallet failure
settlement path. No Fal generation was required for the disposable PostgreSQL
and payload/response contract tests.

[Text to Image pricing](https://fal.ai/models/kling/v4/text-to-image) and
[Image to Image pricing](https://fal.ai/models/kling/v4/image-to-image) were checked on 2026-11-23.

## Fixed image tool product reservations

New Character Studio work uses the native Nano Banana 2.1 image tariff for the
selected resolution and the same customer tariff revision at estimate and reservation.
Historical Character Builder Draft/Final receipts retain the original fixed products. `image-initial-job.ts` skips the
model tariff revision lock only for a fixed `billing-product` snapshot whose
product key and surface match the internal reservation context. Manual model
tariff snapshots retain their revision lock, including when they carry product
labels. Wallet funding, atomic reservation and existing-job recovery still apply.
`tests/character-builder-pricing-postgres.test.ts` covers Draft/Final quantities,
receipt preservation, replay, insufficient funds and mismatched pricing contexts.
Static Character Studio marketing rows contain no historical fixed amounts.
`character-studio-public-pricing-transition-2026-11-05.json` records precisely
the four retired static projections while the original baseline remains frozen.
Current rows use the native image estimator; EN/FR/ES public prices, estimates
and reserved receipts are checked together in
`tests/character-studio-nano21-price-postgres.test.ts`. Missing native pricing
cannot fall back to an admin-edited legacy Character product.

## Character Studio Recast product policy (2026-11-05)

Recast uses `server/pricing/quote-recast.ts` for its public estimate, prepared
quote and transaction-locked confirmation. The exact database selector is
`character-recast / recast / video`. It requires USD, standard rounding, zero
flat/audio/upscale extras, and a supplier coefficient between ×1 and ×10
(`marginPercent = coefficient - 1`). Missing or unavailable scoped policy closes
quoting; neither a generic Wan tariff nor a global/versioned policy substitutes
for it. New take uses Wan 3 Prime with the exact trimmed video input and
generated seconds. Match the take, added 23 December, requires HappyWan V2V.
Its measured source duration also determines the output duration, including
fractions. Both durations contribute to the price. Audio never adds video
seconds. The matched snapshot records the exact route in `meta.recastEngineId`.
Legacy snapshots keep their historical Wan 3 Prime identity. The locked
reservation checks engine, mode, native facts and the same scoped revision.
Standard cent rounding is unchanged.

Authored admin scenarios use the pure standard-definition projection in `buildPublicPricingFacts`, sharing the native Wan duration facts without importing live quote/policy readers; every scenario is checked against the public Recast reader for exact supplier cost, currency, unit and quantity parity.

Only the trusted Recast service selects `billingProduct: 'character-recast'`.
The initial wallet reservation validates that choice against the locked scoped
rule and matching snapshot provenance, instead of requiring the ordinary model
customer-tariff revision. Raw request settings cannot select this owner. Full
quote repricing, reference ownership, wallet locking, single reservation and
provider recovery remain in the existing generation service. Unaccepted legacy
quotes must be refreshed; accepted jobs and refunds retain their stored amounts.

Admin Pricing → Tools exposes the supplier coefficient with canonical examples,
supplier cost, customer price and gross margin. It uses the existing preview,
fingerprint confirmation, immutable history and rollback protocol. First
configuration has an unavailable baseline, never a fabricated zero price.
Deletion or rollback to a missing rule is refused. Public EN/FR/ES pricing
examples use the same owner and fail to a live-quote label if unavailable.
No product rule is installed by code or schema bootstrap; activation is an
explicit environment-specific admin action. Image tariffs and creator-tool commercial policies are separate; the later
subtitle-only 200% policy is documented below, while the other four retain ×2.2. Financial and admin regression coverage lives in
`character-studio-recast-*.test.ts`, `admin-recast-pricing*.test.ts` and
`recast-pricing-page.test.ts`.

## Seedance 2.5 LAS Edit

Current new-work classification follows `SEEDANCE_2_5_EDIT_TRANSPORT`. The
ModelArk alternative documented on 2026-10-13 reads existing reviewed token
curves and preserves the source's exact timing/framing. Its provider duration
`-1` never enters pricing: the positive integer output tariff class rounds up,
while exact source seconds remain continuous and both values are disclosed in
`seedanceEditSource`. Quotes and terminal jobs bind their selected transport;
current flags cannot reinterpret paid history. LAS authoring refuses a ModelArk
selection. See the [ModelArk Edit qualification](../model-launch/seedance-2-5-modelark-edit.md).

LAS V2V uses the separate factual `server/byteplus-las-tariff.ts` input-plus-output
duration rate. Runtime customer quotes require an active reviewed literal tariff
with no ModelArk token minimum; ModelArk discount and token costs cannot fill a
LAS quote. The four ModelArk modes retain their current owners. The focused
`pricing-admin/seedance-las-tariff-release.ts` preview/confirmation replaces only
the 324 supported Edit classes through the normal append-only store and an atomic
release event. Exact exceptions, stale review and partial writes fail closed.
It does not activate execution. See the [LAS release procedure](../model-launch/seedance-2-5-las-edit.md).

## Workspace gallery rail prices

`GalleryRailCards` hides recorded amounts on curated starter samples: their old
charge and incomplete public settings do not establish the price of recreating
them. Owned renders retain their stored final amount (or stored quote fallback),
labeled as the original cost on a separate caption line so narrow cards retain
the model name. Group totals still count each job once, including
multi-output image jobs. Selecting/reusing a render obtains the current price
through the composer's existing preflight; the rail adds no pricing requests and
never rewrites paid history. `gallery-rail-render-performance.test.ts` covers
sample suppression, localized cost labels, final-amount precedence, batch totals
and the existing prompt-input render budget. `gallery-rail-price-layout-browser.test.ts`
checks real caption geometry with production CSS at mobile and tablet widths.

## Studio conversational estimates

Studio whole-film estimates compose this same canonical read seam through
`conversation-film-pricing.ts`; see [Studio task budgets](studio-task-budgets.md).
The shared/MCP single-output comparison contract remains a per-clip price.
Studio's optional `filmDurationSec` returns fully summed cut variants, never a
linear extrapolation of one clip or a generation approval.

`src/server/agent-api/generation-pricing-read.ts` is the shared read-only normalization-adjacent validation and canonical pricing seam used by preparation and Studio estimates. It checks current executable model/mode facts, references, settings, membership projection and pricing snapshots. It never persists a quote, checks/reserves a wallet or submits a provider request. Preparation retains those responsibilities in its existing owner.

`pricing_read` exposes one exact image/video scenario through Studio's existing director loop. `image-generation-service.ts` additionally applies current Studio authority and certification. Saved media references must be explicitly attached, carry their exact supported kinds and roles, and resolve to the current owner. Estimates return amount/currency, settings, reference count, `estimatedAt` and `quoteRequired`; the client still confirms a fresh canonical quote before spending. Audio and unsaved project-output estimates are unsupported. Advice and comparisons must leave existing prepared/accepted quotes intact. Behavioral coverage lives in `studio-conversation-pricing*.test.ts` and the existing MCP preparation/budget tests.

`generation-price-comparison.ts` owns the shared single-output comparison for
Studio `pricing_compare` and MCP `compare_generation_prices`. It reads the live
eligible catalog once, resolves owned reference metadata once, then validates
each exact mode/scenario through `generation-pricing-read`. Studio additionally
retains certification, project ownership and explicit attachment checks. Explicit
settings never change to fill a shortlist; unspecified presets are disclosed.
Fixed audio is checked as a requirement without inventing an audio toggle.
Normally three options retain different verified prices, the lowest price and
an exact requested baseline/editorial preference; price does not prove quality.
Fewer matches return fewer options. No quote, wallet, provider job or reservation
is created. Selection still requires live model details and a fresh exact quote.

As of 2026-12-27 the candidate checks in `comparison-reference-checks.ts`
share only measurements valid for the same originals within a single call.
HappyWan and Prime use the same video and audio inspection. Kling tiers apply
their own limits to the exact probe. H3 and Flux/LTX inspect the specified
operation separately. An invalid original disqualifies the affected candidate.
Ownership failure stops the comparison before pricing. For a requested-length
OAuth edit with no specified duration, the comparison discloses a compatible
output length based on the source. Kling 4 retains its optional source timing.
The video comparison fingerprint advances to v4 so Studio can retry a
previously rejected comparison under the new validation rules.

A valid scenario with no matching model retains the existing fail-closed error,
with `nextAction.type=generation_comparison` and `reason=no_matching_scenario`.
It supplies bounded live mode facts from the authorized catalog. Discrete durations
and ranges remain distinct; `durationMismatch` is true only when every candidate's
requested-duration policy demonstrably rejects the requested single-clip duration.
Other setting, audio, source-derived timing and pricing failures do not become a
duration diagnosis. This is still a single-output comparison: a film's total length
must not be silently substituted into a component clip quote, or shortened to obtain
a price. Studio can use these facts to plan and price supported components while
preserving the full film, then assemble ready owned media through its timeline tools.
When the film exceeds every single-clip duration, the eight-model diagnostic keeps
the longest supported component choices first (`modelsOrder=longest_supported_clip`),
so twenty/thirty-second variants remain visible. This is a duration ordering, not
an artistic or price ranking; current component prices still require comparison.

`baselineModelId` reprices the comparison baseline, and `baselineSettings`
preserves its original configuration when changing resolution or duration.
Savings use current integer customer cents in the same currency and disclose
configuration differences. Shortlists use the baseline currency (otherwise the
largest currency group) and disclose other currencies without ranking their amounts.
Output timing comes from canonical pricing receipts, including fractional source timing. Historical estimates never supply current savings.

Studio's explicit new-message intake qualifies selected saved videos whose
duration or dimensions are missing, before computing the reference fingerprint
or starting metered assistant work. `conversation-attachment-facts.ts` authorizes
the complete selection, then calls the existing bounded
`hydrateOwnedVideoMediaFacts` owner for at most twelve distinct missing videos.
It rereads persisted facts and original identities afterward. Qualification does
not generate media, fabricate filenames, alter original bytes or run from a GET,
pricing read or recorded-response/draft recovery. An unverifiable original fails
before an assistant/model, quote or generation charge.

Supplementary video references use the same authored V2V capability fields and
aggregate per-type budgets as provider submission. Comparison failure facts
contain at most eight canonical model/field/reason records, with no raw error
messages, media identities or URLs. The comparison fingerprint includes the
validation policy so a repaired capability path can reconsider old negative
evidence instead of repeatedly suppressing the same valid request.
The conversation journal projects at most three options from each of the two
latest completed owned pricing actions, with private settings removed, marked
historical and requiring a quote. Behavioral tests cover fresh prices, strict
constraints, combined references, savings, ownership and unchanged quote rows.

`src/server/agent-api/generation-omni-pricing-facts.ts` supplies Gemini Omni source
image counts and measured input-video duration to the shared preparation/estimate
price path. Video edits also inherit the measured source timing. Measurements
come from exact server-resolved owned references; missing duration fails closed.
The server preflight carries those trusted facts separately from caller settings.
The helper reuses the existing Omni factual contract and canonical calculator;
it owns no tariff or pricing formula. Confirmation revalidates reference facts
before spending. `mcp-omni-owned-pricing.test.ts` and the Studio workflow PostgreSQL
matrix cover these inputs and shared quote parity.

## Approved production reader (2026-10-02)

The approved release sets `config/customer-tariffs.json` to `active: true`.
This authored switch enables the default database reader only when
`NODE_ENV=production`, including Vercel production and preview builds. A migrated
database with inactive tariff state still quotes the existing legacy policy;
atomic initial activation installs the reviewed grid separately. Missing schema,
unavailable database, or a missing active cell refuses a quote rather than
silently falling back. Standalone production quote audits must explicitly select
`NODE_ENV=production`; older baseline collectors do not select it automatically.

Selected active quote reads retain the state read, then fetch historical and
current cells together with `UNION ALL`: two data commands, or four commands
including the existing repeatable-read/read-only transaction. Exact selectors
and reviewed continuous alternatives retain every row, with history ordered by
tariff ID/revision before current cells by ID. Inactive reads, full admin inventory
and the locked maintenance batch retain their separate read paths. Caller-owned
transactions still expose their uncommitted candidate; new requests read fresh
state. Validation, fail-closed errors and canonical quote ownership are unchanged.
This reduces SQL round trips; it does not establish a production latency gain.

Public snapshot scopes share the first successfully loaded complete effective
policy, including routing provenance, through the lazy loader in
`server/pricing/scoped-public-policy.ts`. The contextual-only
`createScopedCurrentPublicSnapshot` factory belongs to `quote-public.ts`;
`createScopedPublicPricingReaders` in the model-scenario owner reuses that loader
for its contextual and exact readers. Constructing either scope starts no I/O.
Failed attempts are shared by their concurrent callers and released for later
work in the same scope; successful empty policies are retained. No tariff state,
cell, transaction or complete quote is cached by a policy scope.

`buildCompareRouteData` owns one contextual scope per invocation and supplies the
same `quotePoints` callback to both pricing sides. The optional fourth reader
argument of `computeComparePricingPoints` preserves its existing third quote
callback and all comparison context fields, including variant pricing, t2v,
member tier, video flags and audio addons. The route imports no model admission
or complete tariff coverage owner. For six admitted scenarios, the real PG17
contract measures six policy SELECTs reduced to one, with six individual
BEGIN/state/selected-cell/COMMIT sequences retained (30 to 25 pricing commands).
The Veo/Lite fixture has five scenarios (25 to 21 commands); cardinality depends
on each pair's supported modes/resolutions. Missing active cells and unavailable
policy remain unavailable without catalogue-price fallback.

Comparison failure consistency changes within that invocation: one transient
shared policy attempt can make all six concurrent quotes unavailable, where six
independent baseline reads could produce mixed success. No automatic retry is
added to refill those points. Later work in the same scope retries after failure;
a new invocation reads its own policy. A successful first policy stays fixed
within a scope, while a subsequent quote still observes a committed tariff
revision. `compare-policy-postgres.test.ts`, contextual-only and mixed scoped
reader tests own these boundaries. See the CWV guide for measurement limits.

Development still requires `PRICING_SANDBOX=1` and the exact local Unix-socket
database gate. The production switch does not enable arbitrary development or
test databases. This code change does not itself apply migrations or activate
production prices. Follow the [cutover runbook](../deployment/customer-tariff-cutover.md).

## Current local preproduction checkpoint (2026-10-02)

The [preproduction acceptance](2026-10-02-pricing-preproduction.md) owns the latest
validation, active-grid and browser evidence. Production remains inactive and
requires its own current capture, reviewed activation path and deployment decision.
BytePlus account discount activation is non-blocking for the unchanged customer
grid verified above undiscounted LIST. Customer tariff cells remain independent
of signed supplier discounts; effective cost/invoice reconciliation follows
activation. Any later price reduction that relies on a discount needs effective
supplier-cost verification before approval.
The [cutover runbook](../deployment/customer-tariff-cutover.md) owns preparation
and recovery. `pricing:cutover:schema` is an explicitly targeted read-only catalog
inventory with exact migration digests; it neither applies DDL nor certifies
production quote parity or activation readiness.

The separate initial cutover owner, `server/pricing/customer-tariff-cutover.ts`,
uses an explicitly selected pool and a branded maintenance transaction. Canonical
quotes can receive `customerTariffExecutor` to use the normal selector database
reader on that same uncommitted transaction. Default request readers and quote
algorithms are unchanged. No application route invokes the maintenance writer.
The production reader switch is described above. Migration 61 adds immutable
initial-activation/recovery evidence without activating any price.
The owner requires fresh complete source-bound evidence, empty inactive initial
state, a current admin actor and locked commercial inputs. Recovery preserves
cells, versions and paid snapshots; it is one component of a coordinated code,
configuration and database rollback. See the runbook for exact release guards.

The [October 2 deployed comparison](2026-10-02-pricing-deployed-comparison.md)
records a fresh read-only commercial snapshot and offline reconstruction using
the actual deployed Git source, including disclosed model and tool corrections.
Adrien reports the BytePlus contract validated. That comparison still requires
publication-time freshness and a separately reviewed production activation path.

Seedream's factual source count is shared by actual image charging, image
estimates, MCP settlement and provider comparison. `lib/image/seedream.ts` includes
the main edit source and every additional reference; Pro's ten allowed totals
have distinct guarded tariff selectors while retaining the original one-source
identity and customer amount. Admin labels the count **Total source images**.

Seedream 5.5 and 5.0 Flash use separate versioned new-offer cells, never the
legacy percentage fallback or the older signed account discount. The 5.5
supplier table charges every input image, including the first; Flash inputs are
free. `lib/image/seedream-pricing.ts` owns their dated exact LIST facts and
supported domain. Their fixed customer selectors, public adapters and 39-cell
launch table are documented in [the November 13 pricing note](seedream-55-flash-pricing-2026-11-13.md).
An active customer tariff database state is still required.

Both media-aware and media-free preflight paths must forward the server-resolved
`seedanceWorkflowStep` into the canonical quote. Ordinary 480p/1080p never implies
a Draft/final step; client-declared workflow requests first resolve authorization,
the local gate and owned Draft facts. `seedance-workflow-preflight-postgres.test.ts`
locks this boundary using intentionally different normal and workflow amounts.

## Signed BytePlus contract in the local pricing admin (2026-10-01)

`server/seedance25-output-dimensions.ts` owns the published Seedance 2.5 output
rasters for supplier accounting, manual supplier facts and admin comparisons.
The resolution names are provider tiers: square 480p is 640×640 and square 1080p
is 1440×1440; 16:9 is 854×480 and 1920×1080. Do not infer a fixed short side
or reuse the historical retail dimension table as factual supplier usage.
Duration estimates use 24 fps; provider-reported tokens take precedence at
completion. The minimum 4s square Draft/final canary reported 97 frames, so its
actual LIST-based estimate slightly exceeds the 96-frame preflight estimate.
The correction preserves authored customer cents and historical receipts.
See [the dated canary evidence](2026-10-01-seedance-draft-lifecycle.md#minimum-cost-provider-canary).

`server/byteplus-accounting.ts` also owns the published Seedance 1.5/2.0
rasters and the shared supported-output token estimator. Mini and Fast use the
2.0 rasters at their supported 480p/720p tiers; Standard also permits 1080p/4K.
For example, 2.0 480p 16:9 is 864×496 and 720p square is 960×960.
Direct BytePlus accounting, manual supplier guards and admin comparisons use
these dimensions. They do not rewrite historical retail calculations or authored
customer prices. Another execution provider retains its own reference facts.

For 2.0/2.5 video-input tasks, supplier tokens include **input plus output video
duration** and the published minimum consumption. `estimateBytePlusBillableTokens`
owns this estimate. The minimum expression
`round((outputSeconds + ceil(2 × outputSeconds / 3)) × width × height × 24 / 1024)`
is inferred from and matches all 531 rows of the [supplier's linked minimum
tables](https://bytedance.larkoffice.com/wiki/H0fUwHPxtiHayOk6CVpcZzKqnHJ), captured
on October 1, 2026. The provider does not publish that expression as its billing
algorithm. Keep estimation within those published duration/resolution domains;
reported completion/total tokens remain authoritative for completed usage.

Preflight and generation derive source duration from server-resolved owned media;
MCP uses resolved reference records. Generation persists that duration for the
poller's fallback. Missing input duration means unavailable supplier cost/margin,
not output-only cost. Active proportional tariffs require trusted source duration;
an unresolved MCP HTTPS reference cannot expose a numeric current tariff by using
caller-declared metadata. The generation path rechecks actual media and the
canonical cost guard.

### MCP native Draft/final quotes — 2026-10-18 source candidate

The canonical agent request retains `seedanceWorkflow` in its normalized hash.
The MCP adapter resolves the existing owned workflow request before preparation
and again during confirmation. Only that server-validated step reaches
`seedanceWorkflowStep` in preflight options or `workflowStep` in transactional
billing. Ordinary resolutions never acquire a workflow selector. The final uses
stored verified media facts, including original video timing/framing, without
reimporting deleted original references. Immutable parent facts are bound to the
quote and checked again under the initial reservation lock.

Optional workflow price presentation uses the same canonical pricing owner for a
future final estimate and returns the sum only for known same-currency amounts.
Each paid step still needs its own exact quote/approval; a final estimate does
not reserve its tariff. The stored paid Draft charge and new final quote remain
separate. See the [MCP mode contract](mcp-mode-coverage.md).

### Proportional normal Seedance video-input tariffs (2026-10-02)

`server/pricing/seedance-input-tariff.ts` owns authoring and whole-domain validation
for 2.0 Standard/Mini/Fast and normal 2.5 video-input variants. Existing positive
minimum prices remain unchanged. An unprofitable minimum instead uses the positive
margin of the same options without video as its anchor, rounding the new minimum
up to a cent. Edit/extend variants without a no-video counterpart use the same
text-generation output options; the preparation report records this anchor mode.
This is a one-time reviewed authoring operation, not a global markup.

The persisted literal price is `rate × max(minimumBillableSeconds, outputSeconds +
inputSeconds)`, rounded up once at the end. Its equivalent authored component has
the minimum flat amount and one source-second term above the included input
threshold. The same proportional shape is required for edits and rollback.
Quotes never recalculate retail amounts from a future supplier rate or discount.

For example, Standard 480p/16:9/4s output has a seven-second minimum: $0.68 for up
to three source seconds, then $1.85 for fifteen source seconds. Estimated gross
margin is approximately 55.5% in both cases, excluding payment and operating fees.
Admin exposes one customer rate per billable second, the minimum, actual source
and output seconds, and the proposed total. Preview, stale-review checks,
confirmation and immutable history reuse the shared admin mutation path.

Coverage uses a two-second input representative and a continuous selector; it is
not an exact-price exception for that duration. Billing, MCP confirmation and
public scenario quotes resolve the same authored cell for fractional input lengths,
up to fifteen seconds for 2.0 and thirty for 2.5. Draft/final workflow tariffs and
all variants without video input remain independent.

`seed-local-seedance-input-tariffs.ts` previews a fingerprint-bound initialization.
`apply-local-seedance-input-tariffs.ts` requires a branded transaction, development
sandbox code flags and an actual matching Unix-socket connection. It locks and
reproduces the reviewed state before appending new continuous cells and a batch
audit event. It preserves all existing cells. Production activation remains a
separate release decision.

Fresh all-model preparation also requires the explicit
`PRICING_RELEASE_SEEDANCE_MARGIN_POLICY=preserve_positive_variant_margin` policy.
It authors the same literal rates from the captured customer cents, records any
minimum increases separately from the approved GPT cent floors, and binds both
to the release fingerprint. Locked local activation reproduces that policy and
all candidate quotes before writing. Another declared provider retains its own
captured customer amounts and factual cost guard. Preparation and activation
share an explicit factual environment allowlist for Luma rates and Seedance
route, region, mode and availability settings; credentials are excluded.

The [October 2 local acceptance](2026-10-02-seedance-proportional-pricing.md)
records 3,186 new continuous cells, 273 corrected minima and the actual private
sandbox quote audit. This does not certify production state or observed invoices.

Adrien accepted order form `CT20260925128931` and explicitly requested using its
commercial terms now. The October 2 decision makes account activation a
non-blocking cost follow-up for the unchanged, LIST-validated customer grid.
`server/byteplus-account-contract.ts` applies the signed discount to
the independent LIST estimate for the same Johor route, billing SKU and validity
period. Mini pays 40% of LIST, Fast 50%, and Seedream Lite/Pro 90%. Standard 2.0
and normal 2.5 480p/720p have no discount. This is a contract-based cost estimate;
it is not proof of console activation or an observed invoice.

Both summary inventory and selected variants use the same server projection.
The admin compares the contract cost with the unchanged canonical customer price,
keeps LIST visible, and derives unit cost, gross margin and price simulations from
that contract cost. Dates use the console's UTC+8 calendar (Oct 1 through Aug 26,
2027, inclusive). Public promotions do not stack or determine this account rate.
Other providers/regions, ordinary 2.5 1080p, Draft/final, 2.0 4K and disabled 1.5
do not inherit a signed rate. Observed invoice evidence remains independent.
`server/byteplus-normal-cost.ts` shares normal-task LIST facts between the admin
and the active manual quote. The latter replaces Seedance's padded legacy retail
basis with factual LIST/contract cost for its below-cost guard, vendor share and
gross difference. Its snapshot base and source metadata use that same estimate,
including image references. This does not change authored customer cents. The
inactive legacy quote and stored historical snapshots remain intact. Expired or
unmatched contract SKUs use LIST without inventing a discount; another execution
provider keeps its existing facts. The production reader requires its own runtime
and database activation as described above.
See [the contract checkpoint](2026-10-01-byteplus-contract-pricing.md).

## ByteDance supplier facts migration (2026-09-28)

`frontend/server/byteplus-list-tariff.ts` owns a dated, published ModelArk list-rate projection for Seedance 2.0/2.5, Seedance 1.5 audio and Draft, and Seedream 5.0 Lite/Pro. It records Fast and Mini's time-limited public promotion separately. The promotion is not an account-specific effective rate. Until the BytePlus contract and invoice are confirmed, effective and observed costs stay `null`; the BytePlus poller records a list-price estimate from reported tokens (or dimensions when tokens are missing), with its provenance. Draft and final are separate paid provider tasks.

The Seedance 2.5 Draft request builders and owned-link reservation table now connect to the local generation and preflight paths behind `SEEDANCE_2_5_DRAFT_ENABLED=1`, development, loopback and sandbox guards. They emit a 480p text-to-video Draft and a separate 1080p final from an owned, completed Draft job. The final inherits the stored creative facts before quotation and reserves the parent inside the wallet debit/job transaction. Each step requires a distinct active manual tariff selector; ordinary 480p/1080p prices are never a billing fallback. Polling makes a Draft ready only after its durable output completes, and can recover an accepted link from server-persisted submission provenance. A final can be released for a fresh paid attempt only after its own full refund is present; the Draft and historical receipts stay intact. Uncertain submission retains payment and requires reconciliation. No public Draft launch or paid canary is implied. See [the local lifecycle checkpoint](2026-10-01-seedance-draft-lifecycle.md).

Seedance 2.x's existing customer quote still uses the historical padded basis in `frontend/src/lib/seedance-2-pricing.ts`. The value and new quote metadata are named `legacyRetailBasis` so they cannot be mistaken for supplier cost. Its current pricing rule and customer totals are preserved during this preparatory slice. The authored commercial formula in `launch-config.ts` remains pending a complete, verified manual-tariff cutover. See the [dated path audit](bytedance-pricing-path-audit-2026-09-28.md) and [implementation plan](../superpowers/plans/2026-09-28-family-manual-pricing-grid.md).

`packages/pricing/src/manual-tariff.ts` provides an inactive canonical manual-tariff primitive. It resolves only complete, exact selectors within a half-open effective period, chooses a precise database cell over its versioned counterpart, and rejects missing or overlapping cells. The customer amount comes from authored retail units or a fixed exception; the supplier subtotal is a separate factual input. A below-cost amount fails until settlement policy is designed. Its read-only parity audit flags missing cells, duplicate scenario IDs, invalid baselines, and any customer-cent delta in the supplied matrix. `frontend/server/pricing/quote-billing.ts` now contains an inactive manual branch, and migration 54 plus `/admin/pricing` can prepare cells without changing live quotes. Neither code nor database activates that branch in this preparatory state.

The [ByteDance baseline record](bytedance-pricing-baseline-2026-09-28.md) includes the earlier 202-scenario report. The newer [all-model baseline](2026-09-29-customer-tariff-baseline.md) matched the local database identity to the configured production deployment without exposing credentials, and read 66,549 effective scenario quotes under a repeatable-read transaction. Its four effective rules and 122 unresolved capability gaps are recorded separately. The report is evidence for sampled current customer cents, not a complete tariff seed or permission to activate manual prices.

The public read-only `/api/pricing/quote` route accepts bounded, catalog-supported model scenarios and returns the current database-aware billing quote with a price-sensitive revision. It requires a successful pricing-rule database read, so an outage cannot relabel a versioned fallback as the current price. The Pricing video and image tables, model decision cards, visible model offer/Product JSON-LD, browser estimator/chip and the homepage Wan 3 price demo now consume that quote; scenarios that cannot be matched exactly omit the numeric price. This does not make the inactive manual tariff cells live. Bounded image-output counts reuse the image charging convention (`durationSec` is output count); `quantity` remains 1 and labels show images, not seconds. Unreviewed bundles and open/media-dependent scenarios remain outside the exact public route. Marketing pages still use ISR; the existing admin policy confirmation revalidates the affected paths.

`frontend/server/pricing-admin/provider-cost-comparison.ts` prepares read-only comparison rows from independent supplier evidence and an already-computed canonical customer quote. `/admin/pricing` now lists representative scenarios for every app-published model, grouped into 15 registry families, and the same Pricing view navigates exact supported variants and previews a unit-price edit in place. It separates published list estimates, dated public promotions, verified account-effective costs, and observed invoice amounts; a missing figure stays unknown. An unavailable tariff database disables customer-tariff editing. The existing margin-rule editor remains live until a separately gated manual-tariff cutover. This branch change is not a production deployment. Follow [supplier-rate reconciliation](byteplus-contract-rate-verification.md) for account costs and invoices. Pending account discount activation does not block unchanged customer tariffs validated above LIST; the separate production parity and delivery gates still apply.

### Admin decision arithmetic (2026-09-30)

The route-local `pricing-decision.ts` derives decision metrics from already quoted supplier/customer totals; it never resolves or persists a commercial tariff. Video rates divide the selected total by its duration, and image rates divide it by output quantity. These are comparable scenario rates, not a replacement for the provider's token or task billing terms. Unknown quantities/costs remain unavailable. A confirmed current account cost takes precedence over LIST/catalogue evidence; a historical observed invoice is not treated as a current supplier tariff. Cross-provider references remain explicitly marked.

Gross margin is `(customer − cost) / customer`; markup is `(customer − cost) / cost`. The simulator optionally includes entered extra costs per generation and projects 100 identical generations, excluding all other fees and operating costs. Mathematical 30/50/60% targets are proposals only. Decimal coefficients are multiplied before half-up scenario-cent rounding; margin targets round up to meet the target. Non-finite derived results are rejected.

`tariff-editor-selection.ts` transfers every encoded option from the compared canonical scenario ID. A proposed unit rate is converted into explicit total cents in the same model row, then requires the existing server preview and explicit confirmation. The scenario API projects that selected variant’s canonical quote and policy provenance into its supplier comparison. Changing an input/variant, closing a row or refreshing its quote/revision cancels prior approval; a cancellation epoch also discards late responses after reopening the same row. Neither this editor nor the simulator changes activation, the live quote, or historical paid amounts.

### Model-specific extras in the unified editor (2026-09-30)

Wan 3 and Prime `v2v`/`extend` accept a positive decimal source duration in the read-only public quote and exact admin editor, within the factual owner's 15-second input and 30-second combined limits. `wan3-tariff-scenario.ts` rebuilds identities through the same facts and selector owner as charging. Admin preview reconstructs only a supported canonical identity; extra, duplicate and unsupported dimensions are rejected. Charging continues to obtain source durations from owned media. A prepared fixed price applies precisely to that source/output duration; neighboring durations do not inherit it. The source control preserves draft digits, blocks approval during unavailable/invalid quotes, and discards approval on changes.

This does **not** close continuous manual coverage. The current standard rule rounds its margin separately before the final customer total: Wan 720p, 5 output seconds and 3.25 input seconds has supplier basis 82.5 cents and customer total 108 cents; a nearest-rounded linear 13-cent/second price would produce 107 cents. A future continuous seed must preserve the effective policy's rounding for all source durations or obtain an explicitly approved price delta. The four fractional-input capability gaps, original staged seed and inactive activation state remain intact. Comparison totals include source plus output, while the displayed comparable `/s` rate is divided by output seconds and labeled accordingly.

The continuous continuation adds authored `unit_components` to the canonical kernel: independent absolute rates/flats, frozen quantity precision, component rounding and final rounding. No quote-time component reads supplier amounts or a percentage rule. The migration-only Wan compiler freezes the effective standard policy into those amounts; unsupported profiles fail instead of approximating. Exact point exceptions retain precedence; a reviewed Wan 3/Prime `v2v`/`extend` lookup can then resolve the exact output/options class with `inputVideoDurationSec=continuous`, charging its trusted `input_video_seconds` quantity. Database reads fetch only these two selectors and their historical versions, never the entire grid.

The inline Wan editor now distinguishes output USD/s and source USD/s. **Preserve current prices** previews the effective live rounding (or the current authored tariff after activation); **Preview unit prices** proposes an explicit output amount plus source-second rate with nearest cent rounding. Both require the shared confirmation transaction and immutable history. Changing source duration or a rate invalidates approval. Before preparation or an active edit, the server checks the entire positive source range through 15 seconds / the combined 30-second cap: nonnegative customer components are monotone, so checking the first representable duration of every supplier-ceil-cent interval proves the below-reference guard between examples as well. Unknown account costs remain unknown; this guard uses factual reference amounts and does not establish an actual contract margin.

This continuation prepares continuous cells without changing the original sampled seed or activation. The four coverage boundaries remain open until the complete effective seed and its parity evidence include every affected output/options class. The local browser verified preservation at 1.08 USD and the explicit linear alternative at 1.07 USD, without confirming or writing a tariff.

`frontend/lib/pricing-audit/manual-tariff-dimensions.ts` owns schema-bounded references, image-output counts and the legacy Ray 2 loop variants. The shared coverage collector expands them once; admin no longer authors a separate expansion. GPT Image 2.5 uses total submitted edit sources; Luma edit uses additional references beyond the mandatory main source; H3 keeps its included-reference threshold and its mixed-media gap. Image-only reference modes use their schema bounds; mixed video/audio references remain incomplete. Audio, quality and trusted media/token variants continue to use the existing scenario context and quote owner. No universal addon percentage or retail arithmetic is introduced.

All collected selectors and quantities reuse `buildManualTariffScenario`. For priced references that owner explicitly distinguishes counts 0 and 1: omitting them would alias commercially different Luma variants. Video references carry both submitted image counts as generation does; fixed GPT sizes carry the parsed pixel size as image generation does. The admin narrows references before their derived input count and hides that duplicate video control. This changes inactive manual identity only, not the legacy live quote formula. The captured 66,549-scenario baseline and staged seed remain historical evidence, not a complete current activation seed. The [bounded local continuation](2026-09-30-bounded-tariff-coverage.md) quotes 118,007 scenarios and reconciles all original 66,549 to identical customer cents after 1,380 selector identities are normalized. It is local evidence, with 119 unresolved boundaries and activation off. Open media, auto/custom sizes and unbounded references remain release gates; Ray 3.2 HDR/EXR still requires an explicit generation-to-pricing projection.

### Exact supplier comparison and catalogue references (2026-09-30)

`tariff-provider-comparison.ts` shares the selected exact scenario between the inventory and scenario-detail API. It retains the complete pricing context (quality, references, media durations and addons), uses the generation route policies, and supplies image dimensions through the existing Seedream payload-size owner. Changing a control recalculates supplier evidence on the server; it no longer discards the supplier column when leaving the representative scenario. The isolated sandbox selects the intended BytePlus route for Standard/Fast while retaining blank credentials and disabled submissions.

`catalog-supplier-reference.ts` projects the existing provider-fact owners without calling the customer quote or applying a margin. Its `catalog_reference_estimate` status is distinct from a verified published LIST estimate. It keeps sub-cent precision, source label, reference provider, rate breakdown and the catalogue model version. That version is **not** a supplier verification date. Cross-provider references, including Luma's Fal reference and Alibaba rates shown beside a Fal route, are labeled explicitly. Seedance's padded historical retail basis is excluded entirely.

The H3 Max documented rate concerns its Fal endpoint; MiniMax is the model author, not a distinct execution route in this projection. Its admin catalogue reference retains the Fal endpoint URL without claiming fresh LIST or account verification. The sandbox explicitly selects Alibaba for Wan 3/Prime in admin and public routing, with Fal fallback off; MiniMax retains Fal. Clearing credentials must not erase this intended provider selection. `generationDisabledReason=local_sandbox` explicitly identifies deliberate local isolation; an unavailable configured route has a separate reason. Neither establishes production availability.

GPT edit sources are normalized from coverage's input count into the factual owner's total reference count, without double-counting aliases or changing Luma's different reference semantics. Its output/reference itemization uses exact factual components, never rounded presentation addons. Other catalogue totals remain one all-in exact reference when no exact component split is available. Standard/Fast/Lite Veo catalogue facts retain Google Vertex provenance, independently from the reviewed Fal LIST records. Known Seedance reference contexts use `hasVideoInput`; unknown reference inputs stay unavailable. BytePlus readiness reuses allowed modes, model selectors and the selected Ark/LAS transport guards.

`frontend/config/published-supplier-rates.json` owns the independently reviewed published rates for exact provider/mode/options. Its initial Fal records cover Veo 3.1 and Fast text-to-video, Kling 2.6 Pro text-to-video and Ray 2 text-to-video; each record links its primary source and UTC verification instant. Unreviewed modes stay catalogue references. These data feed admin comparison only: neither updated supplier rates nor public promotions reprice customer quotes, historical charges or settlement. BytePlus LIST remains owned by `byteplus-list-tariff.ts`. Account contracts and invoices remain unknown until evidence is supplied.

The supplier view formats server amounts and itemized units in a blue box, the current customer total in purple, and catalogue/cross-provider uncertainty in amber. Missing evidence has a specific reason; it is never displayed as zero or as an unconfirmed contract. Tests compare exact duration/audio/image scenarios, an independently reviewed Fal rate, cross-provider references and unchanged customer cents after staged edits.

The customer editor locks model and scenario controls while preview/confirmation is pending. It binds late preview responses and confirmation to the selected scenario; changing options discards the prior preview. A real panel DOM regression test verifies this behavior without a price write.

Seedance 1.5 comparison uses its published output dimensions and schema defaults for representative supplier-list estimates. Its admin row reports whether direct execution is configured. New 1.5 generation is direct-only and remains disabled while account activation is unverified; the [direct bridge guide](byteplus-seedance-1-5-direct.md) records the 2026-09-29 canary failure. The unchanged customer quote is displayed independently from the supplier estimate.

## Isolated local continuation (2026-09-29)

`pnpm pricing:sandbox` starts PostgreSQL on a private Unix socket and the branch's Next.js app on `localhost:3106`. It clears all inherited/env-file credentials, points Auth and API configuration at loopback, and disables analytics. It never connects to the configured production database or calls a provider, payment, storage or email service. It also writes the sanitized configuration to the ignored `frontend/.env.local` so subsequent direct local starts and builds keep the same isolation. The previous file is retained as `original.env.local` with mode 0600 inside the printed temporary runtime directory; stopping the sandbox does not restore production credentials. The database stops with the sandbox; its files remain available for inspection.

The fixture preserves intended provider selection independently of access:
Alibaba master/public routing are on, admin-only and Fal fallback are off, while
Alibaba/Fal credentials stay blank and the result provider remains `mock`.
These routing flags are persisted for subsequent local restarts. The production
router's fail-closed defaults remain unchanged.

An optional `PRICING_SANDBOX_BASELINE=/absolute/path/to/reviewed-baseline.json` stages exact customer cents from the reviewed read-only baseline. Registry mismatch, duplicate/missing scenarios, invalid amounts or unknown database provenance reject the entire seed. The earlier September 29 local acceptance staged all 66,549 sampled scenarios across 48 sellable models, with 122 unresolved capability boundaries and activation false. The [October 1 local completion](2026-10-01-pricing-local-completion.md) supersedes this inactive checkpoint. Neither capture is a production activation authorization.

Migration 55 preserves closed customer cell versions. Active update/rollback behavior is tested on disposable databases, and billing reads only the requested exact selector rather than the whole grid. A separate development gate enables this path for an isolated sandbox only; the authored production switch requires `NODE_ENV=production`. Local continuation does not change a production schema, tariff or deployment.

The sandbox migration list also includes migration 42 for the existing qualified
finishing rule. Its conflict handling preserves configured customer prices.
Restoring this omitted local fixture changes the effective policy hash; any older
release preparation artifact requires a fresh capture and approval-binding check.

The first active database override of a fixed versioned-only cell records its original versioned cell in immutable event history. Rolling it back appends a new database version at the original price, preserving continuous live coverage and the prior closed version. It does not delete the active cell or rewrite its event provenance. This case is accepted on disposable PostgreSQL with an in-memory versioned fixture; authored cells remain empty, with the reviewed production grid installed separately in the database.

### Displayed revision, new charges and paid recovery

Manual snapshots carry `meta.customerTariffRevision`. Web, image, Studio and Storyboard submissions forward the displayed revision in `x-maxvideoai-customer-tariff`; MCP confirmation compares its persisted prepared snapshot with the transactional current quote. A manual web request with a missing or outdated revision returns `409 PRICING_REFRESH_REQUIRED` before preparing a new payment. The initial wallet reservation also takes a shared lock on the tariff state inside the charge transaction, rejecting an edit that occurred after preflight. The lock lasts through the debit commit.

Browser consumers invalidate their displayed estimates on the refresh response. They request a fresh quote but never automatically resubmit generation. The customer must confirm the next request. Image estimates account for the selected aspect ratio and complete reference count; partial reference-size metadata cannot undercount the references.

An existing owned paid job or recovered charge keeps its stored snapshot and amount. Image execution resolves an owned persisted image/storyboard job before current-price validation, reference access or provider submission. Included Kling first frames use the separately validated owned paid parent bundle and do not create another charge. Tests exercise a paid revision-7 image recovery while the current tariff state is revision 8, and new video/image reservations that reject stale revisions without changing the wallet or inserting a job.

This is an inactive integration. Global activation still requires complete capability coverage, a reviewed versioned seed and real supplier/settlement provenance. The new direct-payment quote contract is implemented and tested locally; pre-existing unbound PaymentIntents still require inventory/reconciliation before any production cutover.

### Captured direct payments and immutable original quotes (2026-09-30)

Migration 56 adds `app_direct_payment_quotes`. The complete server-owned customer snapshot, exact normalized generation scenario, owner/job and original settlement cents/currency/FX are inserted before exposing a Stripe client secret. Update and delete are rejected in PostgreSQL. Creation holds the shared job reservation lock and tariff revision lock; the current tariff must match when a new quote is persisted.

`wallet-direct-checkout.ts` reuses the generation options normalizer and the canonical billing owner. It currently accepts text-to-video only: image/reference/video/audio-input modes require trusted media facts from generation preflight, so the legacy direct checkout refuses them before payment creation. Audio retains three states (unspecified, off, on); provider-default audio cannot alias a paid audio-off scenario. The normalized loop is bound for all engines.

A retry of an unconsumed quote within 23 hours reuses the original quote and the stable Stripe idempotency key, including its original settlement parameters. A different owner/scenario, expired creation attempt, existing paid job or receipt is refused. This time bound applies to new intent creation retries only; an already captured payment continues from its stored quote without expiry or a current-price/FX read.

Paid preflight verifies Stripe `kind`, owner, job, immutable quote ID, exact scenario, captured amount and currency. The expanded latest charge must not report a partial/full refund. Those refund fields follow the [Stripe Charge object contract](https://docs.stripe.com/api/charges/object). Current tariff, membership, geo currency and FX changes do not reprice the paid request. The initial job transaction validates the original quote/receipt and rejects previously refunded jobs; an existing job tied to a different captured intent returns a conflict for the incoming payment rollback.

Refund snapshots and USD ledger cents retain the original paid quote. Receipt charge/payment-intent columns are globally unique in the application schema, so refund rows retain the original Stripe references in `metadata.original_stripe_payment_intent_id` and `metadata.original_stripe_charge_id`; the dedicated `stripe_refund_id` remains on the refund row. This permits both charged and refunded receipts without weakening existing payment uniqueness constraints. Disposable PostgreSQL acceptance includes those real uniqueness indexes.

`WALLET_FUNDED_RECEIPT_SQL` owns receipt funding classification for wallet balance, reservation, summary, Timeline export billing and fraud-cleanup balance reads. Topups fund the wallet even when Stripe references are present. Direct card charges and their refunds (including original references retained in refund metadata) never debit or credit the wallet. Ordinary wallet charge/refund rows still affect its balance. Business spend/history can include both payment methods; it must not be reused as a wallet balance.

This work does not migrate production or activate model tariffs. Existing captured intents without `direct_quote_id` fail closed with `DIRECT_PAYMENT_QUOTE_UNAVAILABLE`; no price is reconstructed from today's tariff. Deployment requires migration 56 and an explicit reconciliation decision for such legacy payments.

See the [local acceptance record](2026-09-29-pricing-local-acceptance.md) for the tested scope and remaining work.

## Current status

The current five-category admin and complete private model cutover are documented
in the [October 1 local completion](2026-10-01-pricing-local-completion.md).
Production activation remains off. The foundation audit figures below describe
the preserved compatibility fixtures, rather than the complete retail-cell grid.

The pricing parity foundation, billing migration, and public projection migration are complete. The legacy pricing facade and specialized commercial snapshot layer are deleted, and an architecture contract now enforces one commercial formula owner. The three-domain admin cockpit is also complete, repository-verified, and operationally accepted against a configured isolated PostgreSQL database. The deterministic audit reports **178 scenarios, 178 matches, 0 mismatches, and 4 compatibility profiles in use**. The exhaustive public contract reports **492 unchanged rows**. Wallet/direct generation, image, audio, storyboard, tool charges, public pricing pages, model pages, estimators, chips, JSON-LD, workspace preflight, and image estimates are canonical-authoritative.

## Membership discount retirement

Membership discounts are retired for all new live quotes. The browser-safe policy in `frontend/src/lib/membership-policy.ts` projects every live membership input to the legacy wire tier `member`, with a zero threshold and zero discount. Billing, public, fixed-product, image, storyboard, agent, and MCP quote adapters enforce that policy even when a caller supplies a stale Plus/Pro tier, a historical percentage, or an injected tier map. Account status still reports receipt-ledger spend because other account views use it, but spend no longer changes the price of a new generation.

The canonical package remains able to interpret historical membership discounts. Persisted quote snapshots, receipts, refunds, and already-paid continuation amounts must retain their original tier and discount itemization. Agent/MCP confirmation compares a stored pending quote against the current standard quote and uses the existing price-change/reconfirmation response when they differ. First-party web charge requests additionally bind the displayed policy revision through `x-maxvideoai-pricing-policy`; a missing or old revision returns `409 PRICING_REFRESH_REQUIRED` before charging so an old browser tab cannot submit a price it displayed under the former policy.

The membership admin route is now read-only. Inventory and immutable audit history remain available for historical analysis, while preview, confirmation, and rollback mutations return `410 membership_retired`. Do not edit stored tiers or migrate historical rows to express this retirement; live adapters own the current product policy.

The original pricing-foundation migration preserved every then-current commercial value. The later membership retirement intentionally removes membership discounts from new quotes while leaving margins, surcharges, currency, rounding, stored settlements, and historical evidence unchanged. Active pricing-policy and billing-product mutations use a server-owned `preview → explicit confirmation → transactional apply` protocol.

## Ownership model

The target flow is:

```text
provider facts → resolved commercial policy → @maxvideoai/pricing → presentation
```

Provider facts include vendor rates, units, duration, resolution, provider tiers, and factual addons. Commercial policy includes MaxVideoAI margins, flat fees, surcharges, membership effects, currency, and compatibility profiles. Consumers may format a canonical quote but may not recalculate it.

## Current consumer inventory

| Owner | Current responsibility | Foundation status | Intended destination |
| --- | --- | --- | --- |
| `packages/pricing/src/canonical.ts` | The only margin, surcharge, discount, total, platform-fee, and vendor-share formulas | Canonical-authoritative | Sole pure commercial calculator |
| `packages/pricing/src/facts.ts` | Provider subtotal facts derived from standard engine definitions | Factual only | Stable pure factual adapter |
| `packages/pricing` | Definition catalog, canonical policy, provenance, scaling, and snapshot projection | Canonical-authoritative | Stable package boundary |
| `frontend/server/pricing/quote-billing.ts` | Server billing orchestration for video, image, audio, and storyboard | Canonical-authoritative | Stable billing owner |
| `frontend/src/lib/pricing-context.ts` | Narrow shared input contract for billing/public quote orchestration | Canonical input | Stable context contract |
| `frontend/src/lib/pricing-billing-facts.ts` | Billing provider facts and descriptive snapshot metadata | Canonical billing input | Stable factual adapter layer |
| `frontend/src/lib/pricing-public-facts.ts` | Browser-safe provider and fixed-product facts | Canonical public input | Stable factual adapter layer |
| `frontend/src/lib/pricing-public-quote.ts` | Browser-safe policy selection, canonical quote, and projection | Canonical-authoritative for deterministic public projections | Stable public quote owner |
| `frontend/server/pricing/quote-public.ts` | DB-aware public and live-preview orchestration | Canonical-authoritative | Stable server public quote owner |
| `frontend/server/pricing/quote-public-model-scenario.ts` | Supported exact public scenarios and price-sensitive revisions | Current canonical public consumer | Public HTTP and marketing quote input |
| `frontend/app/(localized)/[locale]/(marketing)/pricing/_lib/currentPricingHubData.ts` | Effective video/image/audio/tool rows and featured cards | Current canonical public consumer | Server-rendered Pricing projection |
| `frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-cards.ts` | Catalogue and recommendation card prices | Current canonical public consumer | Quoted range and unit display only |
| `frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/current-model-public-offer.ts` | One current offer for visible model pricing and Product JSON-LD | Current canonical public consumer | No authored-price fallback |
| `frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-spec-values.ts` | Capability specs plus supplied current quote labels | Presentation only | Authored capabilities cannot override customer prices |
| `frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-pricing.ts` | Comparison price display, comparable pricing score and specs input | Current canonical public consumer | Unavailable if no current pricing engine/quote |
| `frontend/server/current-example-price.ts` | Current recreation/reference quote for public examples and home | Current canonical public consumer | Original paid snapshot remains immutable |
| `frontend/server/example-watch-detail-loader.ts` | Prepared current policy/catalog context and detail quotes for public watch readers | Current canonical public consumer | Quote functions remain on the server |
| `frontend/src/server/agent-api/generation-pricing.ts` | MCP preparation and executor-bound confirmation pricing | Shared live preflight/canonical billing consumer | Same effective customer quote |
| `frontend/server/pricing-admin/revalidation.ts` | Confirmed price-change invalidation across actual English/localized routes | Refresh only | No commercial arithmetic |
| `frontend/lib/pricing-unit-display.ts` | Currency formatting of a quoted total divided by quantity | Presentation only | Shared admin/public unit precision |
| `frontend/src/lib/pricing-rule-store.ts` | DB rule persistence, fallback, routing metadata, and cache | Canonical override input | One resolver and admin-service input |
| `frontend/src/lib/audio-generation.ts` | Audio provider facts and presentation metadata | Factual only | Stable factual adapter |
| `frontend/src/lib/storyboard-pricing.ts` | Storyboard facts, metadata, and composition of already-canonical bundle/included projections | No commercial formulas | Stable storyboard adapter |
| `frontend/src/lib/billing-products.ts` | Fixed-product loading and tool quote projection | Canonical-authoritative for tools | Stable fixed-product billing owner |
| `frontend/app/(localized)/[locale]/(marketing)/pricing/_lib/pricingHubData.ts` | Scenario selection, notes, sorting, links, and formatting | Canonical public consumer | Presentation only |
| `frontend/components/marketing/PriceEstimator.tsx` | Interactive browser quote presentation | Canonical public consumer | Presentation only |
| `frontend/components/marketing/PriceChip.tsx` | Compact browser quote presentation | Canonical public consumer | Presentation only |
| `frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-pricing.ts` | Server model-page scenarios and labels | Canonical public consumer | Presentation only |
| `frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-decision-pricing.ts` | Model decision-card scenario selection | Canonical public consumer | Presentation only |
| `frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-schema.ts` | Product Offer mapping | Canonical public consumer | JSON-LD projection only |
| `frontend/src/server/tools/angle.ts` | Angle tool billing | Canonical fixed-product quote | Stable consumer |
| `frontend/src/server/tools/background-removal.ts` | Background-removal billing | Canonical fixed-product and dynamic quote | Stable consumer |
| `frontend/src/server/tools/upscale.ts` | Upscale billing | Canonical fixed-product and dynamic quote | Stable consumer |
| `frontend/app/(core)/admin/pricing` | Canonical engine-policy inventory, preview, confirmation, history, and rollback | Operationally accepted on isolated DB | Stable policy-domain owner |
| `frontend/app/(core)/admin/membership` | Read-only historical membership thresholds, discounts, and immutable events | Retired for mutation | Stable historical owner |
| `frontend/app/(core)/admin/billing-products` | Referenced fixed-product preview, confirmation, history, and rollback | Operationally accepted on isolated DB | Stable billing-product-domain owner |
| `frontend/app/api/admin/pricing`, `membership`, `billing-products` | Authorized inventory/history reads; pricing and billing-product preview/confirm mutations; explicit membership-retired errors | Operationally accepted on isolated DB | Stable thin route adapters |

Direct watch data in `server/video-seo.ts` owns public selection, eligibility,
canonical signals, source images and related links. It does not prepare a price.
The watch route prepares its current catalog/policy context separately through
`example-watch-detail-loader.ts`; the detail builder supplies the reader's
displayed quotes. Keep the shared `current-example-price.ts` helper for gallery,
model and homepage callers. `video-seo-no-unused-price.test.ts` checks this owner
boundary; the quote-context and detail tests retain actual reader price coverage.
Removing an unused quote dependency alone does not establish a latency or CWV gain.

Both paths use `frontend/server/reviewed-example-pricing.ts` for reviewed inputs.
Kling 4.5 examples match the exact public copy and its submitted controls before
quoting the requested seconds at the current tariff. The 480p setting survives
portrait and widescreen encodes. The watch reader keeps image-to-video separate
from text-only comparisons. This match grants no access to source images or draft
receipts and does not change historical prices.

## Pricing route initial rendering

The Pricing route starts `buildCurrentPricingHubData(locale)` once per render.
Its static hero and existing SEO scripts render before the complete quote matrix
settles. `PricingCurrentContent` consumes the same promise in two server Suspense
boundaries: the hero's quick-start cards and the lower price sections. Keep current
video, image, audio, tool and popular-check projections on that one complete hub;
neither boundary owns another quote, persisted cache or commercial fallback.
An early rejection is observed without changing the original promise: failures
still reach the server boundaries rather than producing stale amounts.

`PricingPendingContent` reserves the quick-start grid with the same localized
scenario labels and no guessed model, price or row destination. On mobile, both
pending and resolved cards reserve at least 8.5rem for the price/arrow column, so
localized USD prices do not narrow the scenario label only after reveal. The
reservation resets at the existing desktop breakpoint; larger amounts and longer
names remain free to grow without truncation. The lower pending
surface retains the hero's `#video-pricing` target and at least a viewport of space
so the footer does not enter the initial viewport while prices are pending. The
resolved components retain their existing markup and order. The large lower
matrices are not duplicated as loading tables. Validate reveal geometry and early
anchor navigation in a browser, particularly French mobile and unavailable quote
results; renderer tests cannot establish layout stability.

`PricingAnchorRestore` restores missed local section, model/product row and FAQ
fragments after both price boundaries' readiness markers are revealed, including
when the matrix arrives before the quick-start grid. It excludes
pending duplicates and hidden React transport payloads, accepts an early local
link or an arrival at zero scroll, and never rewrites history. A nonzero arrival
keeps its position because document Navigation Timing cannot distinguish a fresh
SPA entry from a history return; explicit local clicks still restore from any
position. The three new streamed public readers share the browser-safe
`anchor-history-arrival.ts` observer. Its single passive document listener records
Back/Forward before a route remount, including a restored zero position; mounted
same-route handlers consume the signal so local hash history cannot suppress a
later fresh arrival. It never patches or writes browser history. User input, changed navigation, completion without a
matching target, unmount or a 30-second deadline cancels the wait. Initial document
and back/forward restored scroll positions retain their existing authority.
`tests/pricing-anchor-restore.test.ts` covers this route-local contract.

`tests/pricing-streaming.test.ts` holds canonical quote I/O through the real hub
and Next's bundled server renderer. It checks early hero/SEO, one hub read, final
localized markup, unavailable amounts and original-error propagation. This is
composition evidence only: `revalidate = 600`, CDN headers and price invalidation
remain unchanged, and a production build/CDN can buffer output. Comparable HTTP
and browser evidence is required before claiming TTFB or Core Web Vitals gains.

## Homepage guided pricing demonstration

`(home)/_lib/home-price-demo-data.ts` selects three exact Wan 3 text-to-video scenarios through Pricing's `getPresetQuote`: 5 s / 720p, 15 s / 720p, 15 s / 1080p, audio enabled. If any scenario is not exact, it omits the demonstration. `HomePriceDemo.client.tsx` selects these server-projected quotes without computing commercial prices; `HomePriceAppSurface.client.tsx` presents them with the shared workspace Composer and CoreSettingsBar in an inert, lazy-loaded surface. Only a bounded display projection of the engine reaches the browser: shared control facts and t2v capabilities, without input schemas, supplier metadata or catalog pricing. Server quote calculation still uses the full catalog entry, and the current public quote reader retains canonical ownership. The generation handler is a no-op and the real studio is a separate link. Preserve this boundary: the homepage is neither a live quote endpoint nor a generation client. `tests/home-price-demo.test.ts` verifies the public quote projection in EN, FR and ES, control parity and its serialization budget.

## Policy precedence

Canonical server quotes use this deterministic precedence:

```text
precise DB override
→ engine-level DB override
→ global DB override
→ precise versioned rule
→ engine-level versioned rule
→ global versioned rule
```

The canonical result always carries the source, match specificity, source rule ID, and compatibility profile. Database unavailability falls back to validated versioned policy and emits a structured operational warning.

Storyboard generation and editing are explicit `storyboarder` rules with margins of `2` and `1`, preserving the existing customer totals of exactly 3× and 2× provider cost. Migration 28 and the runtime schema seed create matching database overrides with `ON CONFLICT DO NOTHING`, so deployment preserves current prices while later admin edits remain simple and auditable.

## Audit workflow

The committed billing and public baselines remain frozen pre-migration references and contain no database or timestamp data. The audits compare canonical outputs against those references; neither fixture nor collector is a production pricing owner.

```bash
pnpm pricing:baseline
pnpm pricing:public-baseline
pnpm pricing:audit
pnpm --silent pricing:audit -- --json
```

The 178-row pre-canonical billing baseline and public baseline are immutable historical evidence. The legacy `pricing:public-baseline:generate` entry point now refuses to write; changing either fixture requires a separately designed migration rather than an operating command. The commands above do not mutate pricing policy or application state.

The historical canonical collector selects `buildPricingAuditScenarios({ scope: 'historical' })`.
Its frozen public representatives are Pika for video and Luma Uni 1 for image;
current catalogue order and publication retirement cannot replace those identities.
The 270-row billing replay (178 original plus 92 reviewed additions) keeps all
14 Pika checkpoints without changing publication flags or live admin selection.
The actual audit and shadow-addition CLI commands run against this scope without
mutating test helpers. Public projection checks apply the reviewed archive sunset:
Pika leaves estimator, hub and workspace preflight and has no Product offer;
its 13-row original public evidence stays frozen. The remaining model-page row
is historical offline evidence, not a current purchasable quote.

Reviewed post-baseline price changes are recorded as exact scenario and field deltas in `frontend/src/lib/pricing-audit/approved-changes.ts`. The audit reports those rows separately as approved changes and still fails for any unlisted or altered delta. Gemini Omni 1.1's exact token price is the first such change: the historical 10-second 720p projection remains $1.30 while the reviewed canonical price is $1.32.

The approved 10-second video background removal scenario keeps its original $0.09 fixture and now quotes $1.00. The fixed-product profile projects the sale price into both `vendorSubtotalCents` and `customerTotalCents`. Use `providerEstimateUsd` for the separate supplier estimate of $0.50. The dedicated image product is priced independently.

Every current cross-surface difference is preserved and identified by a compatibility profile. Updating `frontend/config/pricing-policy.json` is a commercial change after this foundation batch and requires an intentional matrix review; it must never be bundled into an unrelated refactor.

## Foundation compatibility profiles

- `standard`: preserves fractional provider cents for commercial math and rounds the margin upward.
- `provider-reference-current`: preserves the existing Luma and Seedance behavior that rounds the provider share and the commercial subtotal upward before deriving the margin component.
- `audio-current`: preserves the existing 150% audio margin and integer vendor components.
- `schema-current`: preserves structured-data offers that currently use an already-authored offer amount without adding another margin.
- `public-rounded-vendor-current`: preserves public surfaces that historically rounded vendor cents before applying the standard commercial rule.
- `fixed-product-current`: preserves seeded billing-product totals without a second margin or surcharge and retains the historical zero platform/vendor allocation fields.

These profiles document existing behavior only. They cannot be added implicitly by the audit command and they do not authorize new cross-surface differences.

## Billing authority

New charges enter through `frontend/server/pricing/quote-billing.ts` or the canonical fixed-product functions in `frontend/src/lib/billing-products.ts`. API routes and tool runners do not call the pure kernel directly. Wallet and receipt persistence consume the projected snapshot without recalculating it, and refunds use stored charged amounts.

## Public authority

The pricing landing page promotes three exact, eligible matrix highlights into
`PricingQuickStart`: 5s 720p, 10s 1080p and 10s 1080p with audio. The existing
`buildVideoHighlights` owner supplies each formatted price, engine and row anchor.
The hero never recalculates prices or loads a browser estimator. Featured highlights
are removed from the supporting strip to avoid duplicate choices. When
`MAXVIDEOAI_PUBLIC_PAGES=v3`, an unavailable scenario keeps its reserved place
after streaming. It shows the preset duration, resolution, audio setting and a
localized in-app quote notice. It has no price, model, link or analytics event.
The legacy view keeps unavailable scenarios in the supporting strip. Neither
view changes how the matrix handles missing quotes. The locale messages explain
the USD prices and the in-app check. `tests/pricing-quick-start.test.ts` and
`tests/marketing-visual-refresh.test.ts` cover parity and partial availability.
`buildCurrentPricingHubData` groups identical authored video/image quote inputs
within each hub construction before its eight-worker queue starts. One current
canonical result updates every matching matrix cell, retaining each cell's note,
localized formatting and existing sorting/highlight ownership. Every construction
creates fresh groups; unavailable results and unexpected quote rejections cannot
be cached into a later request. The hub starts independent audio and fixed-product
reads with four workers in `buildCurrentOtherPricing` alongside the eight model
workers, keeping the combined budget at twelve. Only after every model worker
settles does it release eight extra workers to the same audio/product queue, so
slow remaining other reads can use all twelve places. A model rejection still
rejects the hub promptly with the original error; it never releases the budget
while surviving model workers remain active. All started promises are observed,
including later rejections. Failed model requests can now have already-started
audio/product reads; siblings continue without cancellation within the same
budget, so error-branch work counts can differ from the preceding serial path.
Successful hubs await both queues, so their shared
image rows are finalized before returning the complete server-rendered data.
The default hub constructs a new `createScopedPublicModelQuoter` in
`frontend/server/pricing/quote-public-model-scenario.ts` for every render. It lazily
shares concurrent effective-policy loads and retains the complete first successful
result, including routing provenance, until that render ends. Unsupported scenarios
do no policy I/O; unavailable or rejected attempts are cleared and later work may
retry. An injected public quoter performs no default policy I/O. An admin policy
change after the first successful read appears in the next render. This is a policy
observation boundary, not an atomic snapshot of all prices: every scenario retains
its independent tariff-state/cell transaction and can observe a later tariff update.
Single-quote APIs and audio/product readers retain their current fresh-read behavior.
Standalone `buildCurrentOtherPricing` callers retain twelve workers immediately.
This preserves exact inputs, family input order, Character Builder quantities,
validation and truthful localized live-quote fallbacks, without retaining any
quote results across requests. Controlled owner scheduling checks establish the
overlap and work budgets; they do not measure production TTFB or browser LCP.
`tests/current-other-pricing-queue.test.ts` covers this boundary.
`tests/current-pricing-hub-queue.test.ts` covers complete input
coverage, bounded overlap, worker settlement on failure, finalized image rows,
duplicate projection and fresh-request recovery.
Scenario clicks reuse the consent-controlled `cta_click` bridge with the explicitly
allowed `pricing_scenario` / `pricing_hero` values. These are aggregate card clicks;
they do not prove a paid conversion or distinguish the three scenarios.

Deterministic browser and marketing projections enter through `frontend/src/lib/pricing-public-quote.ts`. DB-aware model projections and live estimates enter through `frontend/server/pricing/quote-public.ts`. Provider adapters provide facts only; consumers choose scenarios and format canonical results. Browser modules may receive validated serialized overrides but cannot import the database resolver, server modules, environment secrets, or admin owners.

The pricing hub, model decision cards, estimator, chip, model price rows, Product Offer JSON-LD, workspace preflight, and image estimate routes are protected by `tests/pricing-public-authority.test.ts`. The exhaustive 492-row fixture protects the cent-level output of every migrated public surface.

## Historical launch examples

`frontend/server/launch-example-pricing-records.json` preserves the original
customer totals for 14 accepted P0 demo generations whose production import omitted
pricing. The amounts were recovered on 2026-09-04 from the same job IDs in
`preview/mcp-staging`; each `final_price_cents` matched the saved canonical
`pricing_snapshot.totalCents`, model, duration and currency. These are archived
generation receipts, not current rate definitions or newly calculated quotes.

`videos-normalization.ts` uses a matching receipt only when the job has no
stored price. An existing price, including zero, wins; a model, duration or
currency mismatch rejects the receipt. This changes the gallery/marketing
projection only. Production billing columns, wallet transactions and refund
snapshots are never backfilled with staging charges.

For future demo imports, preserve the verified historical display receipt at
import time. Never estimate a past charge from today's rates or generalize one
example's amount to another job. When no receipt exists, a new reproduction
estimate must go through `quote-public.ts` and be labeled as an estimate.

## Final one-owner state

`quoteCanonicalPricing` is the sole commercial formula. Definition catalogs and provider adapters can derive factual vendor subtotals, units, durations, resolutions, and addons, but they cannot apply margins, membership discounts, customer-total rounding, or settlement allocation. Storyboard and audio use the same canonical quote as every other live surface. The removed compatibility facade, specialized commercial snapshots, legacy audit collector, dead client preflight, and old kernel quote method must not be reintroduced.

Two non-quote projections remain intentionally narrow: storyboard bundle code adds already-canonical snapshots and the included first-frame path zeroes an already-canonical snapshot. Settlement getters may infer missing allocation fields when reading historical stored snapshots; they never create a customer quote or change its total.

`tests/pricing-architecture.test.ts` locks this boundary semantically. The immutable 178-row fixture proves parity with the removed implementation, while the canonical 492-row public fixture protects current public behavior.

## Admin commercial mutation workflow

The admin redesign exposes `Model pricing` and `Billing products` under Settings. `/admin/pricing` presents supplier/customer comparisons and the existing margin-rule editor; engine settings remain read-only, and historical membership remains accessible by its direct URL. The pricing service, inventory/history APIs, DB overrides and cache retain their behavior. Pricing-policy and billing-product mutations follow `preview → explicit confirmation → immediate transactional apply`; confirmation recomputes the preview and rejects a stale fingerprint. Membership is historical and read-only, and its mutation endpoints return `membership_retired`.

Routing fields are excluded from commercial proposals: `vendorAccountId` is read-only context, an update preserves the stored routing value, and a new policy rule cannot create a routing override. Rollback creates a new immutable event and is a new mutation, never a history rewrite. Clients send only the target and immutable event identifiers. The server reads the event, derives the historical state, computes a fresh canonical preview, and requires the normal explicit confirmation. Event history renders actor, timestamp, operation, target, and the server-recorded scenario delta range. The former direct membership-tier and raw pricing-rule mutation routes have been removed.

Legacy rule resolution may fall back to validated versioned policy when its rule database is unavailable. An enabled production customer-tariff reader refuses a quote when its database is unavailable; it never treats that failure as inactive state. Admin inventory surfaces must show the outage, while every database-unavailable admin mutation fails explicitly and leaves policy, history, and caches unchanged.

## Operational acceptance record

Historically, on 2026-07-13, the three commercial domains were exercised through authenticated localhost admin routes against a disposable PostgreSQL database containing migration 27. Inventory loaded 49 policy selectors, the three canonical membership tiers, and all 13 referenced active billing products with no missing product key. Those membership mutation results predate retirement and are retained only as an acceptance record.

Each domain then completed a controlled `preview → confirmation → history → rollback` cycle. This records the former workflow; current membership preview, confirmation, and rollback return HTTP 410. The acceptance database was local and disposable. No production database, authored pricing policy, frozen parity fixture, or applied commercial value was changed.

## Safe price-change runbook

Use only the owner for the value being changed:

1. `/admin/pricing` compares representative provider/customer amounts for all app-published models. The **Pricing rules** tab edits the current margin-based rules. The unified **Pricing** view navigates exact supported scenarios and stages fixed customer-tariff cells inline with preview, confirmation, history and rollback after migration 54; those cells are not charged until the separate all-model activation gate passes. Inventory the effective DB rules first: a code fallback change does not replace a more specific DB override. Migration 55 preserves active-cell history; production requires both the authored runtime switch and active database state. An active cell cannot be deleted or silently fall through to the margin rule.
2. `/admin/membership` to inspect historical `member`, `plus`, and `pro` thresholds, discounts, and immutable events. It cannot apply or roll back changes.
3. `/admin/pricing` → **Tools** (or the retained `/admin/billing-products` view) for active fixed products referenced by production billing consumers. Audio and Storyboard categories show their canonical effective policies and representative quotes in the same workspace.

For the retained pricing policy service or the billing-products UI, inspect the current source and provenance, prepare the proposed value, request the canonical server preview, review every affected row and warning, then either cancel or explicitly confirm. Confirmation applies immediately. If the server reports `preview_stale`, discard the preview, refresh current state, and preview again. To undo a committed change in either active domain, select its immutable history event and run the same preview-confirm flow; rollback never edits or deletes history. Membership history has no active rollback control.

Before confirming a real change, work in a configured environment with an authenticated admin and a database containing the current migrations. Record the intended policy diff, then run the read-only guards:

```bash
pnpm pricing:baseline
pnpm pricing:public-baseline
pnpm pricing:audit
pnpm --silent pricing:audit -- --json
```

The billing and public baseline commands are read-only; the former public baseline writer refuses to rewrite the frozen fixture. After the previewed change is confirmed, verify the affected billing/public scenarios and run:

```bash
pnpm test:validate
pnpm --prefix frontend run lint
pnpm lint:exposure
pnpm --prefix frontend exec tsc --noEmit --pretty false
pnpm --prefix frontend run build
git diff --check
```

Keep the admin event ID with the operational change record. If any parity difference is intended, review it as a separate commercial decision and update frozen fixtures only with explicit approval.


## Audio policy change — 2026-09-08

The approved versioned Audio rule now uses a 200% markup (provider cost ×3), zero flat fee, and the `audio-tripled-rounded` profile. `subtotalRoundingIncrementCents: 5` applies upward rounding once to the combined exact provider subtotal plus commercial components. The canonical kernel owns this generic increment; UI, billing and MCP consume its result. Fractional Seed costs are no longer rounded before live commercial math. Database overrides keep the existing precedence; this code change does not mutate production policy rows.

The historical `audio-current` profile remains available. Historical audit reproduction explicitly retains the former 150% markup and whole-cent Seed estimate; active admin previews use the current policy. Immutable public/billing fixtures remain untouched. The 15 approved Audio public-price changes are recorded separately in `tests/fixtures/audio-pricing-change-2026-09-08.json`, including their previous totals; the read-only public baseline checks every other field and row unchanged. The current full public baseline contains 592 rows.

## One Audio engine rule, 23 December 2026

A database-wide rule overrides the versioned Audio rule. A separate
`voice_only` entry covers narration alone. For example, with a 30% global
markup and a 200% voice markup, six Audio packs still inherit 30%. The
requested engine policy is `audio-generation` without mode or resolution,
200% markup, no fixed fee, USD and profile `audio-tripled-rounded`. The
canonical kernel applies one upward five-cent increment to the exact total
for the whole request. At 3.76 cents for a sound effect the customer pays
15 cents. A mix including sound design, music, voice and reference encoding
uses a single combined subtotal. This decision covers all seven Audio packs,
including both video soundtracks. It leaves video-model sound options,
image models, transcription, lip sync, tools and historical receipts alone.

For a new empty pricing table the initial default and scoped Audio rule
are installed together. The schema check never adds this rule to a
populated table or recreates it after rollback. For an existing installation
use the authenticated pricing workflow above. There is no implicit
production price activation from an application deployment.

1. Open **Tarifs → Prix et marges → Audio → Prévisualiser Audio ×3**.
   The draft uses the authored Audio rule and preserves the add-on fields of
   the effective rule. The global selector is never the target. An existing
   engine override keeps its ID. A differing pack-level override takes
   precedence and is flagged for separate review.
2. Check the supplier inputs and current versus proposed amounts. Existing
   matching pack overrides need no change. The preview may include unchanged
   totals when the source rule changes. Check for new exceptions immediately
   before approval. A changed fingerprint requires a new preview.
3. Only an authorized explicit confirmation applies the new rule. Record the
   event ID and compare fresh web, Studio, MCP and localized public prices.
   An expired or changed customer quote requires new approval. Keep accepted
   jobs on their original settlement snapshot. For a reversal use the event
   in **Historique** and the same preview and confirmation process.

`tests/audio-engine-pricing-postgres.test.ts` checks installation, precedence,
canonical preview, one confirmed change, localization invalidation, stale web
quotes, all pack prices and rollback. `tests/mcp-audio-services-postgres.test.ts`
checks that the earlier five-cent SFX approval cannot become a fifteen-cent
charge and that replaying a fresh confirmation returns the existing job.

For a new video soundtrack with a spoken line, both Seed versions use the
estimated length of the entire line, even when the final mix cuts it short.
The source length still controls the video and synchronized effects.
Character-based voices count the full script. A duration-only illustration
has no script, so its original duration still applies. Never feed an invented
sentence to a duration-based audit. Frozen audits and accepted jobs keep
their original amounts. Changing the line requires a fresh quote.

## GPT Image 2.5 edit-reference policy — 2026-09-16

Flare and Sunburst image edits account for every source image in provider facts while including the first source image in the customer price. Each additional source image adds exactly 1 cent at standard output sizes or 2 cents at 4K. A one-output low-quality edit has a 2-cent customer minimum at standard sizes and a 3-cent minimum at 4K.

The billing adapter supplies the output-only pricing basis, minimum, and fixed additional-reference amount as a canonical commercial adjustment. `quoteCanonicalPricing` remains the only owner of customer-total and settlement-allocation math. The provider subtotal and snapshot metadata continue to expose all source-image costs, including the commercially included first source. Text-to-image quotes and deterministic marketing/model-card projections are unchanged.

## Product schema offer repair — 2026-09-10

Indexed legacy model pages resolve Product offers independently from pricing-estimator publication. This lets Luma Ray 2, Luma Ray 2 Flash, Wan 2.5, LTX 2 Fast, and LTX 2 reuse their existing canonical or authored prices in JSON-LD without republishing those models in the estimator or changing billing. The two Luma rows that previously had no structured-data amount are recorded in `tests/fixtures/product-schema-offer-fix-2026-09-10.json`; the frozen historical fixture remains unchanged.

The September 2026 machine-readable audit adds an execution-publication guard:
the Product schema builder requires the registry-derived `surfaces.app.enabled`.
Deep-legacy LTX 2, LTX 2 Fast and Wan 2.5 retain their historical WebPage,
FAQ and breadcrumb identity, but emit no purchasable Product/Offer while app
publication is disabled. The canonical pricing functions and historical
fixtures are unchanged; executable legacy models such as Luma Ray 2 still
qualify independently of estimator publication.


## Customer-facing Product offer correction — 2026-09-21

The machine-readable audit found 41 incorrect customer Offer amounts across
32 video and 9 image entries. Some were provider costs (for example H3
10s / 2K: 130 → 169 cents); others were stale hints in either direction.
The default executable video/image schema now obtains its amount from the
existing public scenario owner (`getPresetQuote` / `getImagePresetQuote`).
Hints may select duration and resolution, but do not supply customer amounts.
Video scenarios explicitly use text-to-video, native/default audio and no
references. Image scenarios use one high-quality output and no references.
Unavailable exact quotes omit the offer rather than falling back to a stale hint.

The 41 reviewed schema-only differences are recorded in
`tests/fixtures/product-schema-customer-price-fix-2026-09-21.json`. The public
baseline guard checks every exact previous amount against the immutable
historical or launch fixture and changes only the two listed schema price
fields. All 610 projection rows are still checked. Neither historical fixture
is rewritten. Billing, commercial policy, customer quote calculations, DB
overrides and stored receipts are unchanged.

`tests/product-schema-customer-price.test.ts` verifies video and per-image
scenarios in all locales. Explicit Luma offer scenarios and Seedance token
compatibility profiles remain in their existing owners. In particular, Luma
Ray 3.2's 5s / 540p offer must not be compared with a 720p preview, and Seedance
2.0's one-cent provider-reference versus public-rounded-vendor difference is
not treated as a missing margin. Disabled app entries still cannot emit a
purchasable Product. Correcting historical Sora page prices does not repromote
those models in discovery or change their lifecycle.

The model layout computes a single typed `ModelPublicOffer` result and passes it
to both the localized visible generation example and Product/Offer. The amount-only
resolver remains the offline baseline interface. The offer name states the same
scenario as the visible line; it is not labeled a minimum price. Physical return
destinations are omitted for digital generations; sales-country applicability and
the existing consumed-generation policy are unchanged.

## Archived Sora and Seedance 1.5 audit projections

Sora 2, Sora 2 Pro and Seedance 1.5 Pro remain in the frozen pricing evidence after retirement.
The historical canonical audit still reproduces their twelve billing and estimator
scenarios, including the former membership tiers. It does not enable live quotes.
The public baseline now checks 577 rows: it removes their estimator, pricing-hub
and workspace-preflight entries and requires their Product offers to be unavailable.
The original fixtures and reviewed customer-price correction amounts remain intact.

Workspace-preflight audit sampling keeps the original eight model identities and
then applies current publication. Removing Sora therefore leaves six sampled
models; it must not silently backfill other models and report their new scenario
IDs as price changes. No commercial rates or stored receipts change in this
retirement projection.

## Gated Studio assistance product

Studio assistant usage has a separate dated customer tariff and provider-cost ledger.
`frontend/server/pricing/quote-studio-assistance.ts` delegates the cumulative
`client_message` quote to `quoteCanonicalPricing`; it does not change any media or
MCP quote. Account/campaign reservation, explicit wallet-budget consent and unknown
usage recovery are documented in [Studio assistance economics](studio-assistance-economics.md).
The customer tariff is fixed per token category, and all internal calls in a message
share one upward cent rounding. Provider cache-write uncertainty remains separately
inspectable. Production activation stays off pending commercial and live qualification.

## Multimodal reference cost budgets

Wan 3 and Prime use actual owned input-video duration plus requested output duration as the provider cost basis. The browser-safe `wan3-pricing.ts` owner augments both public and billing facts using the existing resolved provider rate; canonical commercial policy remains the only margin owner. It preserves output duration in `base.seconds`, itemizes input video separately, and records input/output/billable duration metadata. Site preflight, generation, MCP preparation and confirmation derive these facts from owned media, never client duration claims. Source videos are deduplicated by URL and missing durations reject the quote. At 720p, a 10-second source plus 5-second output gives provider facts of $1.50/$2.10 and current standard customer quotes of $1.95/$2.73 for Wan 3/Prime. No-video scenarios retain their existing prices. See [Alibaba pricing ownership](alibaba-model-studio-provider.md#pricing-and-observability).

H3 Max reference generation uses a versioned conservative supplier-cost budget from verified owned media, then the existing canonical commercial policy. The fixed customer quote is authoritative; estimated supplier tokens are never presented as an invoice. See [multimodal reference parity](multimodal-reference-parity.md) for the dated authorization, formula, examples and limitations.

The same provider review adds H3 480P and H3 Max 1080P. Seven exact public projection changes are recorded in `tests/fixtures/h3-capability-pricing-change-2026-09-22.json`, preserving the historical fixture. H3's 10-second estimator entry is now $0.65 at 480P, its 768P pricing-hub entry is $0.78, and H3 Max's newly available 1080P scenarios are $1.67 for eight seconds or $2.08 for ten seconds. These apply the existing 30% markup to reviewed regular supplier rates; reference surcharges are additional and quoted from the selected media. The baseline guard validates each previous row and every field of each replacement.


## Unified commercial workspace and current display — 2026-09-30

`/admin/pricing` has Video, Image, Audio, Tools and Storyboard categories. Identity
stays in the model registry; amounts stay in effective policy, tariff cells and
billing products with their existing mutation services. The shared UI reads
`product-pricing-inventory.ts` for non-model rows and never owns pricing math.
Supplier references, current customer amounts and estimated gross margins are
separate. Missing supplier evidence means unknown margin; catalogue/budget costs
are not negotiated contracts or invoices. Song uses a per-song unit, MiniMax a
1,000-character scenario, and other per-second amounts explicitly normalize a
reference scenario. Dynamic video tools show their fixed minimum and current
source-dependent quote; changing that minimum does not change their authored
multiplier. The seven released finishing quality profiles reuse their canonical
tool-specific billing snapshot with the same captured policy read as the other
admin products. Their inline editor scopes a change to one tool/quality and
previews actual budgets across priced options and 300-frame block boundaries.
A missing qualified rule keeps the current quote unavailable; a global default
cannot silently replace it in either billing or the preview.

Historical Character Builder fixed-product reference rows retain their original Nano Banana supplier mapping. They do not price current Character Studio runs. Angle rows use the authored Fal
megapixel estimate at an explicit 1 MP source and the runner's one/four provider
calls; retail remains fixed per run. These are repository catalogue estimates,
not newly verified LIST or account prices. Storyboard supplier rows project the
underlying GPT Image 2 base used by its canonical bundle owner, even when current
commercial policy cannot be loaded. Notes identify the model, provider, dimensions
and quality. Non-USD fixed prices do not reuse USD costs as converted evidence.
No supplier comparison is reverse-engineered from customer totals or markup.

Audio rows select a pack-specific `audio-generation` policy with resolution
`audio`; inherited global rules produce a new scoped draft. This policy covers
variants within that pack. Active previews use `product-policy-scenarios.ts`,
shared with inventory inputs, and canonical factual Audio/Storyboard bases.
Cloning, MiniMax characters, Lyria duration normalization and source-backed
limits remain with the factual billing owner. Historical audit scenarios stay
unchanged. Storyboard operation previews cover HD, 4K and Ultra generation/edit.

Live model range/catalogue/compare and current example readers now opt into
`computeCurrentPublicSnapshot`, which requires loaded effective policy and
captures it once per quote. Failed current quotes omit numbers; historical
fixtures retain the offline adapter. Public Pricing Audio uses
`computeCurrentAudioSnapshot`; fixed Tools use current billing-product snapshots
with actual quantity/format normalization. Unsupported source-backed Audio
reference durations omit prices. No paid-history amount is recalculated.

GPT Image manual identity projects requested pixels through the existing six-size
factual tier owner and normalizes omitted quality to its `high` default. Quality,
output count and priced edit sources remain distinct; orientation and raw pixels
do not create another authored tariff. The collector retains a supported
mode-scoped fixed preset as its quote context for the matching default tier,
preserving precise legacy policy resolution. Public quotes retain the caller's
validated size context; automatic estimates without known pixels omit the price.
Delegated GPT 2.5 confirmation uses the same source count as preparation and web
execution. Before any no-change cutover, re-quote equivalent aliases under the
current effective policy and reject conflicting totals; a past default-rule
capture cannot certify a newly added alias override. See [coverage evidence](2026-09-30-bounded-tariff-coverage.md#gpt-size-tier-continuation).

Studio Audio obtains a server quote from the same normalized request used for
submission. Its debounced hook binds responses to that request, drops superseded
responses and submits the expected quote key, currency, total and expiry.
`audio_quote_stale` dispatches the existing pricing refresh event. Server
acceptance remains responsible for checking the quote before charging.

Confirmed changes revalidate Pricing for model/audio/tool surfaces, localized
model indexes, model details, current examples/home/watch and public tool routes.
Billing-product reads require migrated schema and do not perform global bootstrap
or seeding. The complete local audit, verification evidence and outstanding model
activation/dynamic-rate/provider-evidence gates are recorded in
[the all-product pricing acceptance](2026-09-30-all-product-pricing-audit.md).

### Priced aspect projection (2026-09-30)

Billing facts explicitly identify whether orientation changes the retail basis. Standard/image/per-second owners omit orientation from manual selectors; the quote retains the requested orientation for generation and supplier comparison. Seedance token dimensions remain distinct. An automatic Seedance aspect aliases its configured default only when both factual pixel dimensions match; inherited 2.5 i2v timing/aspect retains the current factual default. The public route validates requested catalog aspects before resolving their price class. Synthetic facts without the projection retain their previous exact-selector behavior.

The private read-only capture has 28,144 unique cells and 54 unresolved capability boundaries. All 79,991 preceding local rows map with identical cents, currency and policy provenance; 53 automatic-aspect boundaries close. Existing prepared data and global activation remain unchanged. This capture is local evidence, not fresh production parity or a complete seed.

### Priced media and generation parity (2026-09-30)

`pricing-manual-media.ts` projects only the media quantities consumed by the factual owner. Zero/unused video metadata and unpriced image counts no longer create missing cells for real generation requests. H3, GPT 2.5, Luma Uni and configured definition reference-image surcharges retain their counted units, including zero where valid. H3 Max budget and verified tokens share the same priced quantity while keeping original provenance in the snapshot. Omni keeps its actual input-image and inherited-duration quantities. Seedance's video/no-video retail input tiers remain separate, with both mixed-reference tiers covered.

Audio identities come from actual definition addon flags, matching `buildEngineAddonInput`; special factual owners that ignore generic audio flags share one price class. Kling voice control is a distinct priced extra, and its reviewed audio-on combinations are available in admin and public quotes. Public reference bounds remain catalog validated; raw requested counts/audio are retained in quote contexts.

Billing facts now apply the same idempotent mode-specific engine rate projection as generation. A private read-only comparison of all 28,144 preceding cells against 18,127 current cells finds no missing identities, alias-price conflicts or differences from the generation-normalized quote. Four old collector amounts were incorrect: Happy Horse 1.0 v2v 720p/1080p 5s (91/182→182/364 cents), and Kling 2.5 Turbo i2i 5/10s (46/91→28/55 cents). Existing generation already used those mode-specific rates; stored quotes and historical fixtures are unchanged. This is a collector/comparison correction, not evidence that the old staged seed is ready. There are 44 remaining capability gates; production/manual activation stays off.

### Billed timing and Ray effects (2026-09-30)

Manual duration and `output_seconds` now project the factual billed quantity, retaining requested/automatic/inherited timing in the context. Reviewed automatic Flux, LTX 2.5 and Seedance modes cover their normalized integer classes. Source-timed Ray Reframe, Happy Horse edit and LTX 2.3 audio modes use their existing factual bounds; unbounded Luma Ray 2 Modify timing remains a unit-tariff gate. Explicit public durations still respect numeric catalog choices; `durationOption: auto` selects automatic billing classes without publishing unsupported explicit durations.

The October 22 Ray 3.2 correction restricts new Reframe outputs to explicit 5s/10s,
independent of its verified source (at most 10s). Studio preserves the selected or
default output duration. The audit collector retains all historical 1..30s Reframe
tariff classes for complete cutover/replay coverage; the public quote resolver
rejects those historical durations outside 5s/10s. This does not remove tariff
cells, rewrite paid snapshots, or reduce the exhaustive financial matrix.

Ray 3.2 SDR, HDR and HDR + EXR are separate supported tariff variants. Validated generation extras now feed the same priced-effect projection as preflight and direct checkout. Captured direct payments bind HDR/EXR, with missing historical flags retaining SDR semantics. This fixes an existing advanced-effect final-billing omission: at 5s/720p, SDR stays 130 cents, HDR is 260 and HDR + EXR is 390 under the current default rule. Historical paid snapshots are unchanged; this correction is explicitly separate from a zero-delta manual cutover. Unsupported 540p/10s HDR and EXR without HDR remain unavailable.

The private timing capture contains 18,287 quotes with zero quote gaps and 14 remaining capability gates. Global activation and existing prepared data remain unchanged. Production parity is still a distinct release gate.
# Wan mixed-reference continuous source continuation (2026-09-30)

The reviewed Wan source-second class also covers `ref2v`, including zero video input. Image references remain unpriced dimensions. Admin and public decimal-duration readers reconstruct the same factual identity as charging; exact exceptions retain precedence. Output at 30 seconds remains covered, including source subnormals admitted by the existing floating-point sum validator. Authoring guards review each supplier-cent boundary over the whole bounded source domain. This extends the compiler/editor; it does not certify or activate a complete seed. The six Wan continuous modes remain explicit coverage gates until a complete effective-policy seed is checked. Existing private staged data and historical paid snapshots are untouched.

### LTX 2.5 source-audio continuous tariffs (2026-09-30)

The reviewed LTX Fast/Pro a2v class bills verified audio seconds, including decimals, within the generation catalog limits (2–20s Fast, 2–10s Pro). Its selector varies neither independently requested output timing nor unpriced aspect. Public, admin and charging identities agree; a numeric public duration can be fractional for this source-timed mode. Admin compares costs per factual billed second and offers one audio-second rate, preserving old component rounding or previewing a new linear amount. The migration compiler freezes effective absolute rates and flat cents; the monotone-domain guard checks every supplier-cent boundary. Preview, locked confirmation, versions and rollback share the continuous input service; original Wan exports remain stable. These eight continuous Wan/LTX modes still require a complete seed certificate before global activation. No existing staged or paid data was rewritten.

### Omni owned-media continuous tariffs (2026-09-30)

Omni edit pricing projects literal output/input token quantities. Its bounded migration compiler captures every first representable customer-cent transition as authored `unit_bands`; quote-time evaluation reads neither supplier cost nor a percentage. A subsequent admin change uses independent absolute output/source-second rates. The entire reachable cost interval, including rounding boundaries, must pass the authoring guard before confirmation. Exact exceptions retain precedence and historical versions remain append-only.

Read-only admin/public controls follow generation ownership: v2v output inherits the source clip duration (3–10 seconds); retake inherits a previous interaction's output and submits no new source clip; extend keeps its chosen output and a positive source up to 10 seconds. These controls are estimates, never substitutes for charging's trusted owned metadata. Retake exposes only the inherited-output rate. The public HTTP parser now admits reviewed fractional source-timed durations, including LTX audio, while other explicit durations remain integers.

The private read-only capture contains 20,113 quotes with zero quote gaps. All 18,167 unchanged preceding identities retain amounts and policy provenance. It removes 120 impossible Omni combinations, adds 56 owned Omni identities and the 1,890 Wan mixed-reference identities introduced by the preceding compiler work. No existing staged data or paid snapshot was rewritten. Eleven continuous Wan/LTX/Omni modes now have compiler/editor/domain checks; a complete seed certificate and the three unbounded pricing domains remain open gates. Global activation stays off.

#### Omni 1.2 supplier refresh (2026-11-05)

New media estimates and newly compiled token bands use $12/million output video
tokens. Existing 1.1 bands retain their authored $17.50 token-cost coordinate and
literal customer amounts; validation accepts both reviewed versions and checks
their reachable domain against current supplier costs. Polling uses the model
recorded with the submitted attempt, never today's catalog identity. This changes
neither active authored tariffs nor historical paid snapshots. Inactive legacy
percentage projections do change: four canonical audit deltas and thirteen public
projection deltas are explicit in `approved-changes.ts` and
`omni-1-2-public-pricing-change-2026-11-05.json`; frozen older fixtures are preserved.
These development/audit amounts are not a production retail-price promise. The
sellable duration remains 3–10 seconds pending reviewed 11–15-second coverage.

The later approved retail decision is independent of that supplier refresh:
`omni-12-tariff-release.ts` prepares all 456 saved Omni classes at 150% of their
1.1 customer amounts, rounding up once per fixed amount or token band. Token
coordinates and thresholds stay exact. An explicit maintenance release appends
versions and one immutable event atomically, refuses stale review and a second
application, and never rewrites paid snapshots. No quote-time multiplier or
build-time write is added. See the [release procedure](../model-launch/gemini-omni-flash-1-2-tariffs.md).

### Dynamic video tool coefficients (2026-09-30)

`tools-dynamic-pricing.ts` owns the reviewed defaults and validated billing-product `dynamicPriceMultiplier` projection. The optional persisted coefficient applies to three video upscalers and background removal; existing missing overrides retain ×4/×2 respectively. `computeBillingProductSnapshot` binds its effective coefficient in quote metadata. Actual Tool/Studio quotes, charging and admin comparisons use that projection; pure preview helpers receive the same coefficient and preserve existing source/unit rounding. The public Pricing entries continue to label the fixed minimum and request a source-specific live quote.

Admin changes reuse billing-products preview, locked confirmation, immutable event history and rollback. The preview includes source-processing examples and hashes their actual totals with complete current state. Only the coefficient is editable within metadata; rollback preserves unrelated current operational values. New events record an effective default explicitly so later default changes cannot reprice a rollback. The compact editor also shows indicative margin before rounding, minimum and fees. Existing paid job snapshots are never rewritten. This product-price work does not activate staged model tariffs.

### Reviewed local seed audit and rounding correction (2026-09-30)

`customer-tariff-reviewed-seed.ts` constructs an in-memory candidate from the recorded effective policy and registry hashes. Admin and migration auditing share `compile-current-continuous-tariff.ts`; neither the audit nor the compiler writes or activates tariffs. The private candidate has 14,691 cells, including 552 reviewed continuous classes across eleven model/mode pairs. It checks 20,113 recorded scenarios: 20,089 pass the actual manual quote and 24 retain their recorded fixed customer amount but fail its settlement guard. Those 24 are existing GPT Image 2.5 Flare/Sunburst i2i reference estimates above the current retail amount; they require a separate settlement/provenance decision. The audit reports them without zeroing supplier facts or repricing customers.

The remaining unsupported domains are H3 Max's unbounded reference-token budget and legacy Ray 2/Flash Modify's unbounded output timing. No new generation limit was invented to conceal them. The local candidate remains incomplete and `activationReady: false`; the original staged database is unchanged.

The user subsequently approved raising exactly those 24 GPT Image 2.5 fixed
amounts by one cent to the supplier-reference ceiling. The optional
`approvedGptImage25ReferenceFloor` audit input binds the original capture,
database identity, policy/registry hashes and explicit before/after amounts. It
accepts only those models' reference edits, an exact one-cent increase and the
current reference ceiling; duplicates, stale evidence and unrelated scenarios
fail. The settlement guard remains intact. The separate local candidate now
accepts all 20,113 sampled quotes, with 24 disclosed changes and 20,089 unchanged
quotes. It remains read-only and globally inactive; three open domains and the
complete versioned seed/certificate and fresh production evidence remain gates.

Billing-product confirmation previews lead with readable product/scenario names,
current/proposed totals and deltas. Only nonzero deltas count as changed prices.
Stable scenario IDs and full quote provenance remain available in collapsed
audit details and in the server fingerprint. First versioned-only active
overrides and rollback also have real PostgreSQL historical quote checks at both
effective instants and immediately before them; historical paid snapshots are
unchanged.

### Upscale mode parity correction (2026-09-30)

Provider and price estimation share supported target/factor normalization.
As of 23 December 2026, FlashVSR is retired from new quotes, submissions,
catalogue choices and Studio certification. Keep its saved receipts, historical
price lookups and callback identifiers resolvable. A new Topaz video target
above 4× now fails before any reservation. Inspect the actual source for image
resolution targets and PNG-only Recraft submissions before quoting.

For historical reconciliation, explicit `factor` is honored for SeedVR2 as well as FlashVSR; a target is ignored
for factor processing. The server context forwards the requested mode, and the
pure/admin previews use the same calculator. Target-mode Topaz/SeedVR2 quotes
retain their preceding totals. FlashVSR factor scenario IDs carry `2x`/`4x` and
preview both variants. Paid snapshots retain their captured prices; stale
accepted amounts must refresh. This corrects a preceding source-estimation
mismatch and has explicit cent-impact evidence in the dated all-product audit;
it does not change product minima/coefficients or activate staged model tariffs.

Independent review found that decomposing Wan source rounding into multiplied unit components can move a cent at a valid decimal boundary. Wan preservation therefore uses authored source-second bands captured from the original operation order, including each first representable transition. For the default 5s/480p ref2v quote, source 3.4999 retains 56 cents and 5.0001 retains 65 cents. The full-domain guard uses the same floating-point input+output endpoint as the existing duration validator. New linear unit prices remain a distinct, explicitly confirmed price decision.

### Reproducible inactive local release artifacts (2026-10-01)

`pnpm pricing:release:local` prepares a new private artifact directory from the
existing sandbox. Set `PRICING_RELEASE_OUTPUT` to a new ignored path; optionally
set `PRICING_RELEASE_APPROVED_FLOORS` to the recorded, approved GPT Image 2.5
proposal. It accepts only `.env.local` with `PRICING_SANDBOX=1` and one local Unix
socket, verifies a repeatable-read/read-only transaction and requires committed
code. It never installs the candidate, edits the database or activates a switch.

Artifacts include the fresh effective baseline, an **inactive** versioned seed,
the full preparation report and the approval-source manifest. Hashes bind every
candidate amount, scenario/context, baseline, registry, effective policy, source
tariff state/revision, factual environment and code revision. The integrity and
local-readiness helper refuses changed evidence, unresolved coverage or rejected
settlement quotes. This is preparation evidence, **not** a trusted activation API
or production certificate; `activationReady` is always false.

The approved 24 one-cent floors can be carried across the main rebase into a
fresh local capture only when the database/policy hashes and the exact original
amounts still agree. The existing reviewed-seed owner then checks IDs, model/mode,
uniqueness, exact +1 cent and the current supplier ceiling again. Other prices
must retain exact parity. The original approval remains unchanged and its source
hash is saved in the manifest.

Three domains remain unreviewed: Ray 2 and Flash Modify round source timing to
billed integer seconds but have no authored generation duration cap; their 9s
generation hint is not an input-video limit. H3 Max reference pricing includes
4,096 tokens and adds priced excess tokens from trusted media; 4,097 is a boundary
sample, not the entire budget domain. The bounded source-band compiler cannot
certify either open domain. An independent retail-unit representation with exact
legacy rounding and full-domain evidence is still required. Do not copy sampled
fixed amounts across those domains or impose new generation limits to certify
them. A complete seed, fresh effective production parity and a locked atomic
activation/event path remain release gates.

### Current price propagation audit (2026-10-01)

For an identical supported scenario, the effective server quote is the retail
authority. Admin confirmation changes its persisted inputs; the rendered admin
page is not a calculator or an independent source. Live generation, MCP, Studio
and marketing retain their domain adapters around that same effective quote.
Prepared inactive model cells are explicitly distinct from active retail prices.

Model specs accept only current server price labels. Authored historical prices
and catalogue-plus-margin amounts cannot fill an unavailable commercial value.
Comparison pricing also requires a current pricing engine and a successful
current-policy quote; its spec row and price score reuse that result.

`pricing-marketing.ts` selects an explicit supported `t2i` mode for engines whose
modes are all image modes. This lets image catalogue ranges and model labels/rows
match the same active exact cells as public image scenarios. Video and mixed-mode
contexts retain their existing mode behavior. Marketing owns no source images;
edit-only engines or text-image modes requiring a source stay unavailable rather
than inventing a reference-free quote. Current-policy admission and canonical
billing defaults remain unchanged. The model route's `buildModelPagePriceProjection`
resolves one image grid per response for both the minimum label and spec rows.
The model route supplies a scoped `imageGridSnapshot` for pure text-to-image
price grids. It submits up to 30 points at once (the current six sizes by five
qualities) to the same selected read-only tariff reader used by comparisons.
Each point still uses the canonical current quote with its own inputs and selector.
The returned list preserves the original resolution and quality order, including
ties. An unavailable point is omitted consistently from both projections. A failed
transaction leaves its group unavailable. Independent offers and a fresh render
can recover. No amount or error is retained between requests. Single-reader
callers stay sequential. Standalone labels and rows keep independent reads.
Hiding spec prices does not add quotes. Video labels and rows start together, as do the layout's independent
decision pricing and public offer; their formatting, fallbacks and quote errors
retain their existing owners. `tests/model-page-price-projection.test.ts` locks
the quote counts, admission, fresh-render recovery and deferred-start behavior.

An active model render creates `createScopedPublicPricingReaders` once and passes
its contextual snapshot reader to that projection and its exact scenario reader
to the server layout's existing decision/public-offer owners. Construction is
lazy. Overlapping callers share the current policy attempt; the first successful
complete result (both rules and routing rules, including empty rules) remains
the policy observation for that render. Rejected or unavailable attempts remain
retryable; another render reads its own policy. Functions stay between Server
Components. The compatibility quoter used by Pricing delegates to this factory.
The scope stores no amounts or tariff states. Simultaneous image table cells
share one selected tariff revision per batch. A later batch reads the current
revision again. Video quotes and exact layout offers keep independent tariff
transactions. Contextual overrides and exact catalog inputs keep their owners.
`tests/model-page-policy-postgres.test.ts` measures actual SQL through the active
route and real server layout, including full localized output and failure parity.

Model loading separates critical media/spec inputs from the same current pricing
projection through `prepareModelPageInputs`. Video pages with a decision template
render their existing hero first. `ModelCurrentDetails` waits for the exact price
projection and shared commercial result before emitting the complete details,
including the pricing card, variable-height specs and native JSON-LD. Its neutral
viewport-height placeholder keeps the footer out of the initial viewport; do not
replace it with independently expanding price cells. The template's authored
numeric prices are never a loading fallback. Image and legacy pages retain their
awaited render, including legacy hero prices. Keep the existing
`loadModelPageInputs` awaited API and complete timing/error observation for its
other callers; this scheduling split must not add a price cache or quote requests.
`ModelDetailsAnchorRestore.client.tsx` restores a direct section hash missed while
those details were suspended. Keep it scoped to the page's existing section IDs,
cancel it on interaction/navigation, and preserve browser history restoration.

Public scenario admission builds finite catalogue combinations only for the
requested model and mode. `quote-public-model-scenario.ts` retains those immutable
combinations per model/mode in process memory; it does not cache customer quotes
or effective database policy across renders. Preparing the complete catalogue on the first
public quote blocked unrelated parallel page reads during cold execution.
`collectSellableManualTariffCoverage()` without a scope still captures the full
maintenance/financial matrix. `public-quote-scenario-coverage.test.ts` checks every
published model/mode against that full audit, including contexts, quantities,
selectors and explicit gaps. Keep filtering before scenario construction.

Video marketing rates divide the actual quoted scenario total by billed seconds
without first rounding to whole cents. Admin, Pricing, catalogue cards, model
specs and comparisons share `formatPricePerUnit` (two to six decimal places).
For example, a 26-cent five-second quote displays $0.052/s, not $0.05/s. This is
display normalization and does not alter billed totals or provider facts.

Both manual and policy confirmation invalidate comparisons, model details,
category catalogue cards, Pricing, home and current examples. Include the actual
`/[locale]/...` route patterns behind translated external URLs, and use the real
localized watch parameter `[videoId]`. Representative preview rows cannot be
treated as an exhaustive cache invalidation inventory.

`tests/current-price-consumer-parity-postgres.test.ts` uses real canonical owners
and admin preview/confirmation against disposable Unix-socket PostgreSQL. Its
temporary activation cannot touch the review sandbox or production. It checks
before/after totals, unit labels, price revisions, offers, specs, examples and
homepage steps while preserving an original paid amount. Global model tariff
activation still requires the separately documented complete-domain and release
gates.

### Complete local model cutover (2026-10-01)

The open Ray 2/Flash Modify and MiniMax H3 Max reference domains now use authored
unit components. Their normalization records preserve the original decimal and
cent operation order, with literal customer rates captured independently in each
cell. Quote evaluation reads trusted quantities and the cell only; it never reads
a supplier tariff or a commercial percentage. Normalization is price data until
an explicit admin preview replaces it. Simple linear edits use literal USD/second
or USD/1k excess tokens, retain 4,096 included reference tokens, and round the final
total upward. Structural domain guards reject below-reference rates across the
entire trusted integer domain. No generation cap is introduced.

`pricing:activate:local` accepts only a committed, clean code revision and the
fingerprint of a complete prepared local release. It verifies the actual Unix
socket, locks the tariff revision/cells/policies, reproduces every effective quote
and candidate, and then archives the complete previous staged grid, inserts the
new grid and records immutable activation evidence in one transaction. Migration
58 uses one interval lock for the grid; one lock per selector exhausted default
PostgreSQL lock memory during the real full-matrix acceptance test.

At this local checkpoint the production code switch remained false. Neither the command nor its artifacts
can authorize production activation. A later production release requires a fresh
effective production capture and review. After local activation, model/global
percentage edits are rejected by preview and confirmation; Pricing Rules describes
the former formula and remains readable. Product policies remain scoped to Audio,
Tools and Storyboard. Historical payments keep their original stored quotes.

The actual persistent private sandbox cutover is recorded in the
[local completion report](2026-10-01-pricing-local-completion.md): revision 4,
14,658 active cells, 591 reviewed continuous classes, 20,113 exact manual quotes,
0 remaining supported-domain gaps, 20,089 unchanged amounts and 24 separately
approved one-cent GPT reference floors. The previous 66,549 staged cells are archived
in the immutable activation event. Production code activation remains false.
Preparation and locked reproduction share the same baseline provenance serializer.
The public HTTP parser uses the same open-quantity classifier as the canonical
owner; it does not impose the former 120-second/10,000-token transport limits on
Luma Modify/H3 reference quotes. Safe-integer and unrelated input limits remain.

### Included MCP trial funding after the raster correction

The Mini 5s 480p trial still charges the customer zero. Its private supplier LIST
budget now uses the published 2.0 dimensions: 18 cents wide/portrait and 17 cents
square, rounded upward. `quote-repository.ts` permits the known earlier 17/10-cent
snapshots only when reading persisted quotes. New insertion and fresh confirmation
require the current authoritative estimate. Accepted quote recovery preserves its
stored funding; old prepared quotes must be prepared again. Migration 60 expands
the database CHECK for historical/current tuples and migration 31 preserves that
upgrade on replay. Do not substitute padded retail cents for this supplier budget.

## Public page loading scopes (2026-10-12)

`createScopedCurrentPublicSnapshot` retains one successful effective policy per
invocation and batches concurrent selected customer tariffs through
`createScopedCustomerTariffQuoteLoader` when customer tariffs are enabled. This
uses the same canonical calculator and selected exact/continuous tariff reader
as watch quotes. One batch shares a read-only repeatable-read snapshot; a later
batch rereads current prices and revision. No result or tariff state is cached
across batches or requests. A failed shared read makes its concurrent group
unavailable, while later work can retry. The comparison PG17 contract checks
complete EN/FR/ES output parity, partial/zero/missing prices, failures, overlapping
scopes and committed tariff edits with the same existing scope.

`buildCurrentPricingHubData` keeps the complete Pricing-page projection. Its
request-local canonical worker queue and shared policy scope remain unchanged.
`buildCurrentVideoPricingData` reuses that same owner but exposes only `video`:
PAYG does not consume image, audio or tool prices and must not start those reads.
The narrow return type prevents unrefreshed base amounts from escaping as current
prices. PAYG's pure projection accepts `Pick<PricingHubData, 'video'>`.

The full hub deduplicates model requests and starts 12 audio and 12 tool quotes,
plus the four scoped Recast examples. PAYG only starts its video quotes, through
at most eight workers. These counts describe quote calls, independently of SQL
commands.
`tests/payg-current-video-pricing.test.ts` compares the entire EN/FR/ES PAYG output
against the full hub for exact and unavailable results. Existing hub queue tests
retain full-surface limits, failure observation and next-request freshness. No
cross-request quote cache or tariff arithmetic is introduced.


## Subtitle-only commercial policy (2026-11-12 candidate)

`server/pricing/quote-creator.ts` now selects
`creator-subtitles:provider-plus-200:v1` only for `toolId=subtitles`. It passes the
existing exact supplier LIST facts directly to `quoteCanonicalPricing` with
`marginPercent=2` (200% markup, cost × 3 before existing standard rounding).
It does not multiply a 120%-marked-up customer quote. Lip Sync, Product Photo
Editor, Product Video Editor and Motion Transfer retain the original
`creator-tools:provider-plus-120:v1`, margin 1.2 and cost multiplier 2.2.
The standard fractional-cent, margin and customer rounding owners are unchanged.

The immutable subtitle snapshot records the new policy/rule ID and multiplier.
Standalone and saved-sequence transcription share that owner. Locked confirmation
rebuilds the complete current snapshot, so an old unaccepted 120% quote is rejected
even if its customer cents happen to match. There is no silent repricing. Already
accepted work skips fresh preparation/repricing; its jobs, ledger entries and
failure refunds retain the exact stored old policy and amount.

Corrections, SRT/VTT, sequence mix preparation and revision-bound MP4 burn-in remain
included in the paid transcription price. Included renders still require explicit
confirmation and platform-funded durable jobs, without another wallet charge or
refund. The recorded supplier reference remains USD 0.008/minute, plus 30% for
keyterms; it is not a verified account invoice or a full infrastructure-cost
model. No CPU/storage cost is inserted into tariff arithmetic. See
[creator tools](creator-tools.md#subtitles) for exact native-quote examples.

`creator-commercial-pricing.test.ts` and `creator-subtitle-pricing.test.ts` cover
all five products, fractional rounding and the duration/keyterms matrix.
`subtitles-commercial-policy-postgres.test.ts` uses real disposable PostgreSQL to
exercise stale standalone/mix quotes, equal-cent policy changes, accepted-history
replay/refunds, new paid/mix quotes and included exports. Existing billing coverage
retains account restrictions, locked repricing, concurrent aggregate limits and
exact refunds. This local source change performs no remote price write/migration
and enables no gate.

## Five creator tools commercial policy (2026-10-19)

This dated section records the former policy. The current subtitle exception is
specified in the 2026-11-12 section above; its original values remain historical.

The server-only `server/pricing/quote-creator.ts` owner selects
`creator-tools:provider-plus-120:v1` for Subtitles, Lip Sync, Product Photo Editor,
Product Video Editor and Motion Transfer. It passes existing exact provider facts
to the canonical calculator with a 120% markup (provider cost × 2.20), zero flat
fee/surcharges and the existing standard rounding profile. It does not multiply
an already marked-up quote. Generic model customer tariff cells, model policies,
ordinary generations and MCP generations retain their current prices. Creator
operations reached through MCP receive the same tool product as web operations.

`generation-pricing.ts` shares trusted-media context normalization between ordinary
confirmation and creator preparation/confirmation. Only validated creator snapshots
select the creator billing owner. Quotes persist their tool policy and exact cost
basis; fresh confirmation compares the complete current quote before reservation.
Accepted job recovery and refunds keep their original snapshots and amounts.
Vendor routing, wallet conversion, tax and Stripe settlement owners are unchanged.

Subtitle transcription includes sequence mix preparation and MP4 burn-in, including
exports after text/style revisions. Their internal processing cost is absorbed;
zero additional customer price is not a zero provider-cost claim. Export still
requires an exact owned document/source preparation and durable job confirmation.
Included exports do not debit the wallet or create charge/refund receipts. Earlier
accepted paid exports retain historical billing; earlier unaccepted paid quotes
expire on confirmation. General Studio timeline export prices and quotas are unchanged.


### Luma Modify source timing — 2026-10-22 candidate

Modify accepts verified owned sources up to 18s, including fractional phone
recordings. Web preflight, canonical estimates, locked repricing and execution
all derive the same proposed customer tariff quantity: `max(5, ceil(source))`.
The 5s minimum and existing 5s/10s reference amounts remain stable. The candidate
extends the commercial reference proportionally to classes 6–9 and 11–18; this
is not a verified provider charging formula. Provider payloads omit duration so
that rounding changes no source bytes or timing. The collector enumerates these
classes for review; no production tariff cell or activation state is changed.
An active manual grid without the selected class still fails closed.

Published direct supplier estimates stay limited to documented 5s/10s scenarios.
Other lengths retain unknown supplier cost. Observed qualification invoices
(5.558s at 720p: $1.08; 8.4s and 17.52s at 360p: $0.54 each) are dated evidence
only. Live qualification, complete tariff review and the production lifecycle
canary remain distinct release requirements. Reframe is unchanged by this slice.

### Bounded Modify tariff initialization — 2026-10-23 proposal

`server/pricing/modify-tariffs.ts` prepares exactly 49 missing SDR cells. It reuses
the Kling resolution preparation owner to copy the 13 current 1080p Modify
amounts into distinct 720p selectors. The original selectors remain untouched.
Luma's 36 missing source classes use the existing canonical commercial reference
projection and effective database policy, frozen as literal customer cents. Its
six current 5s/10s anchors must still be 94/188 (540p), 141/281 (720p), and
281/562 (1080p), and the canonical projection must reproduce each anchor.
Intermediate Luma supplier cost remains **unknown**; this authoring operation
does not establish provider billing or margin. Existing HDR/EXR cells, anchors,
historical prices, paid jobs and receipts remain unchanged.

Proposed Luma customer cents from the existing canonical policy:

| Source tariff class | 540p | 720p | 1080p |
| --- | ---: | ---: | ---: |
| 6s | 113 | 169 | 337 |
| 7s | 132 | 197 | 394 |
| 8s | 150 | 225 | 450 |
| 9s | 169 | 253 | 506 |
| 11s | 206 | 309 | 618 |
| 12s | 225 | 337 | 674 |
| 13s | 244 | 366 | 731 |
| 14s | 263 | 394 | 787 |
| 15s | 281 | 422 | 843 |
| 16s | 300 | 450 | 899 |
| 17s | 319 | 478 | 955 |
| 18s | 337 | 506 | 1011 |

The reviewed Kling 3–15s source amounts are respectively 50, 66, 82, 99, 115,
132, 148, 164, 181, 197, 214, 229 and 246 cents. The fresh receipt must show the
actual current source amounts; this table does not override the active database.

The standalone maintenance CLI requires a clean committed candidate published on
the explicitly named `--release-branch codex/marketing-media`. A clean detached
worktree at that exact candidate is supported; unrelated untracked files never
qualify for a cleanliness exception. The CLI compares remote `main` to fetched
`origin/main` and requires that commit to be an ancestor of the candidate. Fetch
`origin main` before preparing a release and follow `docs/deployment/github-vercel.md`.
Keep the explicitly selected environment file and receipt outside the checkout.
These are operational examples, not evidence that prices were activated:

```bash
pnpm exec tsx --tsconfig frontend/tsconfig.json frontend/scripts/initialize-modify-tariffs.ts preview --environment /private/release.env --actor ADMIN_UUID --candidate FULL_40_CHARACTER_SHA --release-branch codex/marketing-media --review /private/modify-review.json
pnpm exec tsx --tsconfig frontend/tsconfig.json frontend/scripts/initialize-modify-tariffs.ts apply --environment /private/release.env --actor ADMIN_UUID --candidate FULL_40_CHARACTER_SHA --release-branch codex/marketing-media --review /private/modify-review.json --pr PR_NUMBER --approve-fingerprint REVIEWED_64_CHARACTER_FINGERPRINT
```

Preview uses a repeatable-read, read-only transaction and exclusively creates a
0600 receipt containing all prices, unknown-cost disclosure, target identity,
actor, candidate, named release branch, complete source-state/policy hash, revision and fingerprint.
Apply requires review of that exact proposal, operational authorization and
an open PR in `camgraphe/MaxVideoAi` on the named branch with successful
`Quality CI` on the exact candidate. Git and PR fences run again before commit.
It locks the administrator,
tariff state, cells/history and policy tables, reproduces the fingerprint, inserts
only missing cells through the canonical store, verifies all 49 persisted quotes
and unchanged old rows, and appends one pricing event in the same transaction.
Any failure rolls the transaction back. A changed source, policy, revision,
candidate, existing target selector or candidate ID blocks the operation.

The event target is `modify:bounded-source-class-initialization`; inspect it
before retrying an interrupted command. A completed initialization cannot be
repeated. Subsequent price changes use reviewed admin operations; never delete
active cells or deactivate the entire grid to undo this bounded addition. No
route, build or deployment invokes the writer. The quote reader continues to fail
closed until the required cells exist. The PG17 integration contract exercises
stale review, administrator checks, concurrent-write locks, partial-insert/audit
failure rollback, persisted quotes and preservation of the anchors and HDR/EXR.


### Video operation tariff ownership — 2026-10-24

The operation inventory is additive: 26,982 historical monetary checkpoints remain,
with 89 separately classified new offers (76 fixed cells and 13 continuous classes).
New-offer proposals carry `beforeCents: null`; they are never described as preserved
historical charges. `video-operation-tariff-inventory.ts` owns enumeration;
`video-operation-continuous-tariff.ts` compiles exact canonical cent transitions;
`video-operation-tariffs.ts` owns missing-only transactional maintenance.
See [the operation maintenance guide](video-operation-tariffs.md) for scope,
reference settlement precision, release fences and rollback.

Only the new source-operation identities use the canonical standard nearest
reference subtotal for settlement. The raw published reference estimate and its
unverified-invoice metadata remain intact. Existing manual tariffs retain their
upward normalization and historical amounts. This is not a provider invoice claim
or a new retail markup. Runtime reads literal cells/bands. MCP/Studio reservation
keeps exact source seconds in the canonical snapshot and projects only the legacy
integer job display column; caller duration cannot replace a trusted source quantity.

### Current marketing availability (2026-10-29)

Pricing and PAYG read the configured enabled catalog once per render before
requesting prices. Failed availability reads fail the render instead of reviving
static rows. The canonical quote remains the price authority. A supported preset
without a legacy catalogue amount still requests a current quote; unsupported
settings never do. Kling 4.0 pricing publication is authored in the registry.
PAYG model cards also require a current row, so an editorial fallback URL cannot
reintroduce a disabled model. Entry-route/4K durations remain explicit; only
matching preset settings receive a lowest-quoted highlight. Historical media and
model URLs keep their original identity.

The duration projection intersects the selected mode's choices with configured
input values and effective maximum duration; another mode or stale pricing
metadata cannot reopen a disabled duration.

Publishing Kling 4 on Pricing does not give it a historical percentage-policy
baseline. Like Nano21, its native customer tariffs are qualified separately.
The original billing/public fixtures and the October 27 discovery evidence stay
unchanged. `kling-v4-pricing-discovery-projections-2026-10-29.json` adds exactly ten
**unavailable offline** rows (three estimator tiers, seven Pricing presets), with
no monetary values. The read-only public audit now covers 610 rows; live current
quotes and configured availability remain covered by the pricing-policy tests.


### HappyWan launch tariffs

HappyWan and HappyWan Prime use the same release prices across Web preflight,
Studio, Milo, MCP and the public quote route. The versioned launch cells use
bounded output-second rates and, for Reference, Edit and Extend, a separate
input-second rate. Counts come from verified owned media, including every
submitted video slot and the primary source in Edit and Extend. Edit bills the
exact source length as output, including fractions. Extend bills the selected
length of the new segment. The input-video total and output duration have
independent 45-second limits. Image and audio references do not add charges.

For a project estimate only, `priceProjectBudgetLine` accepts 1–50 declared
stills in HappyWan or HappyWan Prime Reference mode. The pricing basis has
zero video input seconds and an explicit `images_only` assumption. This path
does not measure files, persist a quote or authorize generation. General
references and mixtures cannot establish that assumption. Leave the line
unpriced when timing is unknown. All actual quotes use the owned-media path.

Fal catalog rates at 480p/720p/1080p are USD 0.05/0.10/0.20 per second for
both Standard quantities. Prime output is USD 0.068/0.14/0.28 and Prime input
is USD 0.0408/0.084/0.168. The initial customer cells apply a multiplier of 1.6
to these list rates for both variants and round the total up to the cent. This
is a 60% markup and a 37.5% gross margin before rounding, fees and operating
costs. Fal's temporary promotion affects supplier settlement. The current
quote locks the authored customer cell and its revision. If the active tariff
is unavailable, the generation preflight fails before provider submission or
wallet reservation.

Pricing Admin supports distinct output and input quantities and guards changes
against both supplier rate components. Public pricing simulates settings only.
Executable quotes measure owned inputs before selecting the continuous cell.
See `tests/happywan-pricing-contract.test.ts` for the minimum and maximum
scenarios, fractional Edit and the inactive-tariff path.

## Audio variants, 22 December 2026

[Audio route contracts](audio-variants.md) describe the local candidate.
The customer total comes from the canonical server quote. The Audio policy
revision invalidates stale web clients. Web submission requires the current
quote and a stable submission UUID. MCP and Studio reprice the stored request
before claiming it. Qwen reference synthesis combines measured sample minutes
and script characters in a single quote and reservation. Seed speech uses a
duration estimate. Music 3 uses the requested maximum, while playback uses
measured output duration. These vendor estimates are separate from invoices.
Never collect a second payment for a longer result or retry a failed stage
on another model. Admin reference scenarios append variants to preserve
the existing scenario identifiers.

### Guided Audio comparison, 23 December 2026

Quality and Economy select concrete variants in `audio-quality-options.ts`.
No tier coefficient changes the customer total. The quote route can return
a second currency and amount for display. It reuses the measured sample or
video duration, cannot introduce another media input and gives only the
selected request an approval key. Changing selection always requires a
new quote. A failed comparison leaves the selected quote usable. Equal
amounts get a single equal-price indication in the composer and public table.
Compare the final rounded cents in the same currency. For equal, higher or
cross-currency amounts, label the second rendering as an alternative. An
active pack-specific rule can coexist with a different global rule. Never
infer a component's price from the voice pack or from the versioned fallback.

The standalone speech bitrate is part of request identity. It has no price
multiplier. Music 3 duration is a cap, ACE-Step uses requested seconds and
Lyria 4 uses one generated instrumental. The Stable Audio 3 routes bill per
output. Keep reference pricing, provider availability and admin scenarios
consistent with the executable variant. Measured playback duration does
not trigger a further debit. See `tests/audio-quality-options.test.ts`
and `tests/audio-lyria4.test.ts`.

## Current Audio examples on Pricing (2026-12-23)

The server-rendered pricing page uses `_lib/current-audio-pricing.ts` with
`newAudioDraft` and `audioQualityOptions`. Each standalone example compares
the same input in Quality and Economy. Voice uses the same 400-character,
75-word script for both recipes, estimated at 30 s. Reference speech adds a
10 s authorized sample as a billing fact only. Instrumental music, songs,
sound effects and ambience take the current editor defaults. A song's
maximum duration does not promise that exact output length. Both video
rows always require a measured source. Existing section anchors are stable.

`createCurrentOtherPricingDependencies` checks provider configuration before
quoting and shares a render-local successful policy read between Audio and
Recast. A missing provider shows the localized unavailable label. Unknown
prices and source-backed video use the live-quote label. The popular 30 s card takes the exact same Quality row, including its
unavailable state. Only the composer can issue the user-specific approval
key. The public page never inspects media or launches a job. Three audio
tasks per product slot retain the shared twelve-worker limit, including
four simultaneous non-model reads while model work is outstanding.

`buildPricingHubData` retains the historical 30/60/120 s projection for the
frozen public pricing audit. The current hub replaces that matrix with the
typed comparisons before rendering. Keep `tests/audio-pricing-examples.test.ts`
and the PostgreSQL pricing and queue contracts in sync with recipe changes.
