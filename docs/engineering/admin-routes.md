# Admin Route Architecture

This guide defines the preferred split for admin pages in MaxVideoAI.

## Target Shape

Admin route files should stay small and server/client boundaries should be obvious.

For server admin routes:

```tsx
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminFeaturePage(props: PageProps) {
  const params = await props.params;
  const data = await fetchAdminFeatureData(params);

  return <AdminFeatureView data={data} />;
}
```

For client admin routes:

```tsx
'use client';

export default function AdminFeaturePage() {
  const controller = useAdminFeatureController();

  return <AdminFeatureView {...controller} />;
}
```

## Route-Local Modules

Prefer route-local folders for admin feature code that is not shared:

```txt
frontend/app/(core)/admin/example/
  page.tsx
  _components/
    AdminExampleView.tsx
    AdminExampleTable.tsx
    AdminExampleInspector.tsx
  _hooks/
    useAdminExampleController.ts
  _lib/
    admin-example-data.ts
    admin-example-format.ts
    admin-example-metrics.ts
```

Use shared admin-system components for shell and surfaces:

- `AdminPageHeader`
- `AdminSection`
- `AdminSectionMeta`
- `AdminInspectorPanel`
- `AdminMetricGrid`
- `AdminDataTable`
- `AdminStatTable`
- `AdminNotice`
- `AdminEmptyState`
- `AdminPricingChangePreviewDialog`
- `AdminPricingHistory`

## Commercial Pricing Domains

Wan 3/Prime video-to-video and extend variants expose a numeric source-duration control accepting decimals. Its range comes from the factual duration validator (positive input, at most 15 seconds, input plus output at most 30 seconds). Changing it reloads the exact canonical quote and supplier evidence and invalidates approval; invalid input stays correctable but cannot be confirmed. The inline editor separates output USD/s and source USD/s, with a current-rounding preservation action and a linear-unit preview. Continuous changes apply to every valid source duration for the selected output options; exact point exceptions keep precedence. The server validates the entire range before preparation, retains immutable versions/history, and permits rollback from any source duration in that class. Original sampled cells and global activation remain unchanged pending complete seed/parity evidence.

Commercial services retain three domain owners behind a shared category-based Pricing workspace:

- `/admin/pricing` is an authenticated cockpit with one **Pricing** view, **Pricing rules**, and policy **History**. Pricing includes app-published models from the current registry, including app-sellable models hidden from public Pricing. Compact rows lead with supplier/customer USD per second or image, scenario totals and estimated gross margin. Opening a row loads its authoritative exact quote, supplier evidence, unit-price editor and server `preview → confirm` in place. Supported model-specific variants and extras are collapsed above that editor; sources, prepared-price history, delete and rollback remain expandable. `useCustomerTariffEditor` owns tariff requests, cancellation epochs and scenario/revision binding. Pristine inputs follow refreshed current quotes; closed previously opened scenarios remain subscribed for global Refresh. Bounded priced reference counts use the canonical manual selector owner, including distinct 0/1 counts where they affect price. Manual tariffs remain inactive, and a missing database disables writes. The separate pricing-rule editor still changes the current margin rules. `/admin/engines` shows read-only model activity;
- `/admin/membership` owns read-only historical membership thresholds, discounts, and audit events;
- `/admin/billing-products` retains the fixed-product service and compatibility view; the same controls are also available in the Tools category of `/admin/pricing`.

The approved 2026-09-30 workspace adds Video, Image, Audio, Tools and Storyboard category buttons to `/admin/pricing`. `ProductPricingTable.client.tsx` reads the authenticated, no-store `/api/admin/pricing/products` inventory. Audio and Storyboard rows reuse their canonical billing owners; Tools reuse the existing fixed-product and dynamic-tool services. Compact unit/total/margin boxes retain explicit supplier provenance, unknown costs and unavailable current quotes. Audio/Storyboard policy controls appear inline beneath the selected product, with scope/extras collapsed; editing does not switch to the full rule inventory. Individual Audio rows scope edits to the selected pack with resolution `audio`. The separate **Prévisualiser Audio ×3** control targets the `audio-generation` engine without a mode or resolution and preserves existing matching pack-specific overrides. It uses the same server preview, locked confirmation, event and rollback path. See the [Audio pricing runbook](pricing-engine.md#one-audio-engine-rule-23-december-2026). Preview scenarios use live Audio facts and all six Storyboard operation/tier combinations; historical audit fixtures remain separate. Finishing candidates without a current qualified quote cannot be edited as executable prices. Dynamic video minimum edits are labeled as minima, with authored multipliers separate.

Membership remains read-only and outside Pricing. Do not add direct-save commercial routes. Pricing and billing products use authorized inventory/history reads and a server-owned `preview → explicit confirmation → immediate apply` mutation protocol. Confirmation recomputes the preview fingerprint inside the transaction boundary before persistence. Membership is retired for mutation: inventory/history remain readable and preview, confirmation, and rollback fail with `410 membership_retired`.

The 2026-10-01 finishing correction scopes each of the seven released quality
profiles by `engineId=toolbox-finishing`, `mode=toolId:quality` and
`resolution=video`. Their previews reuse the billed conservative supplier budget
for 720p/1080p/4K sources, 30/60 fps, duration block boundaries and priced output
options (1080p/4K or 60/120 fps). These are representative scenarios, not exhaustive
continuous coverage. Missing qualified policy keeps the current quote and editing
unavailable; the global default is rejected. Sandbox migration 42 restores the
existing tool-specific rule without overwriting a configured price.

The server rejects a stale preview fingerprint without persistence or cache invalidation. Every successful mutation and its immutable event commit in one transaction. Rollback is a new mutation: callbacks send only `targetId` and `eventId`, historical state is resolved server-side, and restoration enters the same fresh preview and confirmation flow. History is never updated or deleted.

The customer-tariff service lives in `frontend/server/pricing-admin/customer-tariff-service.ts`; its API routes under `/api/admin/pricing/tariffs/` require `requireAdmin` before reading inventory, scenarios, preview, confirmation or history. The scenario endpoint returns only the selected model's valid cascading options and exact current quote. An inactive cell edit increments the tariff revision and writes an immutable pricing event in one transaction. Migration 55 adds immutable closed cell versions: an active edit uses a server-owned effective instant, preserves the stable selector/currency, appends the previous version and increments the revision atomically. Rollback creates another version. Active deletion is forbidden. Confirmation revalidates public Pricing, model, home, examples and watch pages; refresh failure is reported after commit. Active-edit behavior is tested only on disposable local databases; global activation remains off pending complete coverage, revision binding and settlement provenance.

Pricing proposals exclude settlement routing. `vendorAccountId` may appear only as read-only operational context; policy updates preserve its stored value and creates cannot set it. Offline quote adapters retain versioned fallback policy for historical fixtures. Production readers claiming current public prices require a successful effective-policy read; When the database is unavailable, commercial admin inventory must show the outage and every mutation must fail explicitly.

The retained commercial views share `AdminPricingHistory`; the membership view locks rollback controls. The pricing cockpit is linked from Settings navigation. The old `/api/admin/membership-tiers` and `/api/admin/pricing/rules` endpoints are intentionally absent and must not be recreated as compatibility shims. The detailed operating procedure and verification commands live in `docs/engineering/pricing-engine.md` under **Safe price-change runbook**.

### Dynamic video tool coefficients (2026-09-30 continuation)

The Tools editor also exposes the customer coefficient for all three video upscalers and background removal. It shares `AdminDynamicToolPriceField`, the billing-products controller and the existing transactional preview/confirmation/history owner. Only `dynamicPriceMultiplier` is an editable metadata field; source rates and unrelated operational metadata remain separate. Product minimum plus coefficient edits project several real duration/resolution totals in the confirmation dialog. Rollback restores the commercial coefficient, preserving current operational metadata and paid snapshots. Defaults retain prior prices until explicitly edited. See `billing-product-dynamic-preview.ts` and the dated all-product pricing audit.

## What Belongs Where

GPT Image tariffs use six **Billing size tier** choices from the actual billing owner. Preset aliases, automatic dimensions and custom sizes share their mapped tier; aspect ratio is not a separate priced control. Quality, output count and priced edit references remain distinct. Public estimates require valid known dimensions for auto/custom sizes. Requested pixels remain quote metadata. See [dated coverage evidence](2026-09-30-bounded-tariff-coverage.md#gpt-size-tier-continuation); manual activation stays off.

Keep in `page.tsx`:

- route params
- auth/redirect/notFound gates
- server data fetch orchestration
- dynamic/runtime exports
- rendering the route view

Move out of `page.tsx`:

- metric builders
- table rendering
- status badges
- detail panels
- formatters
- filter normalization
- href builders
- support/action rails
- SWR or URL state hooks

## Moderation tool filters

Moderation keeps Video, Image and Audio on the primary line. A collapsed Tools
control exposes Upscale, Background removal, Character, Storyboard, Angle,
Restore video, Denoise, Fix blur, Smooth motion, Subtitles, Lip Sync, Product Photo
Editor, Product Video Editor, Fix Video Focus and Motion Transfer. The selected tool stays in
the context label when the panel is collapsed; publication buckets and paging
retain that filter. Selecting a primary media type closes the panel.

`frontend/lib/admin/moderation-filters.ts` owns the shared filter identities and
labels. `frontend/server/admin-moderation-filters.ts` owns the SQL projection,
including legacy tool prefixes and the individual `settings_snapshot.toolId`
values in settings or the canonical pricing snapshot. Creator operations may
retain an Image/Video job surface; they are selected by their persisted tool ID.
Subtitles includes rendered exports, rather than transcription-only documents.
`admin-moderation-creator-results.ts` overlays finalized creator results through
their exact operation/quote/job owner join, rather than showing the intermediate
model render. It uses the existing owned-media access projection with four
concurrent reads and never falls back to inaccessible private originals.
The authenticated pending-media route
retains publication buckets, hidden/failure exclusions, pagination and response
mapping. The filters do not publish media or change customer visibility.
Creator filters reject failed finalizations before pagination, even when the
underlying model job is completed. Their finalized-file views are read-only:
publishing the intermediate `app_jobs` media must not be offered as publishing
the reviewed final asset. Subtitles projects its saved export reference through
the same owned-media access owner, including the real export thumbnail.
Tool GIF exports stored in `video_url` render as unoptimized animated images in
the wall, inspector and table. The inspector retains an original-file link for
formats the browser cannot decode; originals and stored thumbnails are unchanged.

Native job originals and posters in the protected editorial S3 directory use the
same owner-checked `createOwnedMediaReadUrl` as the authenticated library. The
existing queue and thumbnail responses present temporary, private/no-store
grants using the job's owner after admin authorization. A signed poster bypasses
the public image optimizer. Stored URLs, visibility and the public copy workflow
are unchanged; legacy CDN media continues to use its original read path.

`tests/admin-moderation-filters-postgres.test.ts` exercises real stored job
shapes on disposable PostgreSQL; `tests/admin-moderation-tools-browser.test.ts`
checks the actual header's selection, keyboard disclosure, pending state and
mobile layout. Publication failures and incidents remain in Jobs.
The catalog coverage guard includes both `TOOLBOX` and `CREATOR_TOOLBOX` so a
released tool cannot silently lose its moderation filter. Creator-result tests
exercise final/private output presentation separately from stored source jobs.

### Media inspection and quality review

Both the page and `/api/admin/videos/pending` authorize first, then call
`admin-moderation-queue.ts`. Focus the viewer on one result, keep its variants
together, and load full files only in the inspector. Use the same guarded read
for the Jobs drawer. Hidden items, deleted outputs and mismatched owners must
never be recovered by guessing a media URL. Signed links can be renewed without
changing publication status. Preserve read-only creator results and keep editorial
copies separate from private sources. Keep the decoded photo and its source
stable while switching between a single view and a comparison.

Moderation checks SEO inventory membership only for the current video IDs.
A draft can be opened even when it cannot be indexed. An archived candidate
can be restored with its original copy. If the inventory is unavailable, link
to the SEO workspace and make no creation assumptions. A concurrent creation
returns 409 and leads to the existing record. Keep the public eligibility
calculation in the watch page and SEO reporting paths.

Audio always has native controls. Waveforms are optional and bounded to 12 MiB
and five minutes. Seeking may reuse a local blob when the host lacks Range support.
Release that URL on unmount. If a browser cannot decode an audio track or CORS
blocks analysis, retain the native player. Keep playback chaining opt-in.

`Bilan par modèle` reports technical outcomes from jobs. `Suivi qualité`
reports the operator’s reviewed sample. Only the latest mark per creation counts in the
active sample. Marking never changes visibility or starts a job.
In the active sample, click a score or reason to inspect those creations.
The per-creation key, selected output index and playback cue live in memory only.
Pause the main player, fetch the exact job again with the same admin endpoint and
reject missing or mismatched results. Restore a compatible variant and seek when
the source supports it. Keep the sequence stable through corrections and leave
the underlying search and selection intact. Saved history has no drill-down.
Only an explicit save writes browser-local aggregate counts by model, medium and
reason. No account, job, prompt or file identifier belongs in that storage or
its CSV. Replace the same saved batch when correcting it. Independent batches
can include the same creation. Expire records outside the latest 90 UTC dates on
read and provide deletion. A local sample is neither shared across devices nor a
representative estimate of all customers.

## Detail Pages

`DELETE /api/admin/videos/[videoId]` retains its admin authorization and mutation
bootstrap. Its job lock, playlist removal, homepage reference removal and job
publication/media update run through one `withDbTransaction` executor. A missing
job returns 404 before changing references; a failed write rolls back the complete
operation. The empty thumbnail uses `''` because the canonical baseline's
`app_jobs.thumb_url` is NOT NULL. Jobs, receipts and unrelated media remain intact.
`tests/admin-video-delete-postgres.test.ts` qualifies success on the initialized
PG17 schema, a competing pool consumer, failure at every mutation step, unchanged
billing, authorization and 404 behavior. The current moderation UI's Make private
action uses the distinct `/visibility` route; this correction does not change that
action or introduce a new deletion control.

Generation-spend aggregates use `frontend/server/wallet-receipt-classification.ts`.
Charges with `fraud_credit_reversal` or `customer_payment_refund_credit_reversal`
as their metadata reason are payment-credit reversals, not render spending.
Keep them in wallet balances and receipt history; exclude them from render totals,
timeseries, customer lifetime spending and engine usage. The member wallet section
shows their separate total only when present. Comparison windows carry their own
`creditReversalsDaily` series so wallet deltas retain these debits while net render
spend stays separate. `tests/admin-credit-reversal-postgres.test.ts`
verifies the real aggregate queries against a disposable database.

For pages such as `admin/users/[userId]`, prefer these sections:

- identity/access section
- usage/spend section
- wallet/ledger section
- support actions inspector
- route-local format and metric helpers

Do not type detail components with `Awaited<ReturnType<typeof fetcher>>[...]` when the server module already exports named DTO types. Import named types with `import type`.

## Contract Tests

Every refactored admin route should have an architecture test that checks:

- route file line cap
- route imports its view/controller
- route still owns data fetch orchestration when server-rendered
- tables and badges are not in `page.tsx`
- helpers are exported from `_lib`
- major sections are exported from `_components`

Use existing tests as templates:

```txt
tests/admin-users-architecture.test.ts
tests/admin-user-detail-architecture.test.ts
tests/admin-video-seo-architecture.test.ts
tests/admin-retired-gsc-contract.test.ts
```

## MCP Acquisition Measurements

`/admin/mcp` loads operational audit metrics and account/generation outcomes independently.
`frontend/server/admin-mcp-outcomes.ts` and `admin-mcp-outcomes-queries.ts` own the latter;
the route-local `McpGenerationOverview` leads with eight cards: completed videos, completed
images, tool calls, active tool users, MCP accounts, MCP signups and the two creator counts.
Tool-call totals include status polling calls and are separate from generation counts; the
lower activity sections retain the detailed tool, success and failure breakdowns.

- MCP accounts are distinct authenticated accounts observed in the audit or quote ledger
  before the reporting end. This is cumulative usage, not installation or signup attribution.
  Only quotes with the persisted `auth_origin = 'oauth'` contribute to these accounts,
  generation totals and the recent generation feed. Studio and Toolbox quotes remain
  excluded even when they share a user, OAuth client ID or job with an MCP quote.
  The notice reports excluded Studio, Toolbox and unknown-origin quote counts before
  the reporting end, matching the cumulative account scope (not a count of jobs in the
  selected window). Null or unrecognized origins never become MCP or client `other`.
  If the quote-origin column is absent, this outcomes reader explicitly reports
  unavailable totals and feed; it does not infer historical origins or install schema.
- New signups using MCP match those accounts to synchronized `profiles.created_at` within
  the UTC window. A bounded server-only Auth lookup fills missing/unsynchronized profiles
  in memory; unresolved dates make this measure unavailable. It does
  not prove MCP caused the signup, and signups that never use MCP are outside this cohort.
- Video outcome totals are scoped by `app_jobs.created_at` in UTC `[from, to)`, joined to a
  canonical MCP quote on both job and user ownership, and restricted to `surface = 'video'`.
  Current completed status counts as a generated video job; failed/cancelled and pending jobs
  are shown separately. Image outcome totals use the same contract with `surface = 'image'`.
  Quote retries are deduplicated by job, while polling, quote-only rows and unrelated website
  jobs do not count.
- `McpGenerationOverview` also renders a bounded recent generation feed (maximum 30 jobs) from
  both surfaces. Each row exposes only job ID, image/video surface, public engine ID/label,
  current status, UTC creation time and coarse application attribution; its job link targets
  `/admin/jobs?jobId=...`. Prompts, signed/private media URLs and payment details stay out of
  this DTO. The feed uses the same UTC half-open window and quote/job ownership join, and
  deduplicates quote retries by job before attribution.
- Global users are deduplicated across applications. Application rows may overlap for users,
  while each deduplicated video or image job has one application. Account application uses the
  latest observed activity for its user/OAuth-client pair; generation attribution uses evidence
  at submission time.
- Migration 41 and the audit bootstrap add nullable `client_family`; migration 42 widens its
  database constraint for the complete ecosystem. Successful MCP initialization stores only
  a normalized family from self-reported
  `clientInfo.name`; raw metadata is discarded. The admin application breakdown covers the
  nine integration-registry families, the separate Glama MCP-client family, and
  `Other / unidentified`. Glama is an analytics label for a client identifying itself
  as Glama, not a first-party host integration or proof that a directory listing
  sent the user. Ambiguous names stay unidentified. This field must never authorize access.
  Recorded connection-link attribution is the fallback for the same user/OAuth-client pair.
  A bounded server-only lookup of current registered OAuth client names supplies an
  indicative historical fallback when event-time evidence is missing.
  Null client IDs and missing evidence remain unidentified; later observations never relabel
  an earlier generation through event-time evidence; the current OAuth registry fallback is
  explicitly labeled as indicative. Schemas missing client-family attribution continue
  to use available evidence; quote-origin availability is checked independently.
- Migration 48 admits `glama` in the Neon audit constraint without rewriting historical
  rows. Apply it before deploying runtime code that records this family; old `other`
  entries are not force-reclassified.
- The separate acquisition-source split remains limited to acquisition-enabled landing-page
  clients. Direct, preview, hidden, and unidentified hosts remain in its `Other / unidentified`
  row until their acquisition gate is deliberately enabled; this does not prevent their
  self-reported family from appearing in the application breakdown.

The commercial funnel capability flags must not be flipped merely because tables exist.
Paid preparation/acceptance/completion funnel events are not yet fully produced, so the
legacy conversion, receipt-attribution and provider-cost panels retain their unavailable
states. The public `trial` flag controls a separate free-trial rollout, not analytics; this
change does not enable that offer. The new outcomes read the existing quote/job producers
and work while the commercial funnel is disabled.

Validation: `tests/admin-mcp-metrics-postgres.test.ts` exercises real PostgreSQL outcomes,
window boundaries, multiple clients, ownership, missing profiles and legacy schemas;
`tests/admin-mcp-outcomes.test.ts` covers failure handling and client-family normalization.
`tests/admin-mcp-quote-origins-postgres.test.ts` covers mixed origins on the same account,
quote-only accounts, conflicting newer quotes, exact ownership and missing-origin schemas.

Auth metadata fallbacks use the existing Supabase admin client in
`frontend/server/admin-mcp-auth-metadata.ts`: at most 100 requested identities per page,
four concurrent reads, only missing dates and unidentified applications. No synchronization
writes occur; raw names, account records and credentials never enter the page DTO.
The outcome query returns bounded internal ID arrays solely for this server-side lookup.
See the [Auth account lookup](https://supabase.com/docs/reference/javascript/auth-admin-getuserbyid)
and [OAuth client lookup](https://supabase.com/docs/reference/javascript/oauth-admin-getclient) contracts.

## Internal activity filter

`/admin` and `/admin/insights` exclude the Camgraph Admin account and manual admin wallet credits by default. The filter preserves the Today/24h and Insights range selections; `excludeAdmin=0` restores the full view. It applies to overview registrations, receipt totals and recent activity, unresolved job failures, and Insights top-up, conversion and usage metrics. It changes reporting only, never receipts or wallet balances. Camgraph's account ID is owned by `frontend/lib/admin/exclusions.ts`; manual wallet grants are marked by `app_receipts.metadata.reason = 'manual_admin_topup'`.

## Admin navigation and overview

The French sidebar, task directory, command palette, tabs and favorites share
`frontend/lib/admin/navigation.ts`. Keep daily tasks in the sidebar and use
`parent` for linked views. All ten daily entries stay one click away.

| Area | Daily entries | Other paths |
| --- | --- | --- |
| Pilotage | Vue d’ensemble, Modèles, Assistants et MCP | Historique, Fournisseurs, Routage, Plugin ChatGPT, Milo et Studio, Revue Studio, App mobile |
| Suivi client | Utilisateurs, Générations, Transactions | Paiements, account and receipt details |
| Publication | Pages exemples, Médiathèque, Modération, Site et articles | Accueil du site, SEO vidéo, Search Console |

`/admin/settings` groups specialist tools by task. Historical membership remains
read-only. Keep disabled diagnostics out of every entry point, including pins.
Use `commands.ts` to add searchable aliases or direct actions. The command palette
accepts user, generation and receipt identifiers without changing their case.
Preferences are local to the browser. The admin palette, rail width, density and
favorites do not update public brand settings or customer data. Preserve historical
links when consolidating views.

Use `lib/admin/timestamp.ts` for French timestamps with short month names and
an explicit time zone. Rendering the date and clock separately prevents the
connector from varying between Node and WebKit during hydration. For an hourly
comparison across the autumn clock change, use the `day-offset` style.


The former in-app GSC cockpit, reports and URL inspection routes redirect to
`/admin/seo`, which links to Google Search Console and the separate video publishing
workspace. Their three authenticated action endpoints return `410` and do not call
Google. The GSC runtime client, OAuth configuration and cache writers have been
removed; existing historical cache rows are left intact. No scheduled GSC job was
found in the repository. Public SEO, publication and video SEO services are separate
and remain active. The pure SEO analysis helpers and historical snapshots remain for
offline research; they have no live admin reader.

`/admin/theme` redirects to Settings and the authenticated theme-token API returns
`410` for reads and writes. This removes the obsolete editing surface without
deleting stored overrides. `app/layout.tsx` still applies the existing theme
setting, and the pricing runtime and database override precedence are unchanged.

Scope UI colors and spacing to `.admin-workspace`. Reuse the shell, registers,
drawers and `frontend/components/admin/reports`. Desktop data tables scroll
inside a single register with sticky headers and explicit pagination. Provide
a route to each record from the keyboard. Mobile navigation restores focus on
close. No polling is required to render the sidebar.

`/admin` authorizes before `fetchAdminOverview` starts independent reads for
registration, comparison, gallery, model usage, failed jobs and recent receipts.
Auth has a five-second deadline and the comparison has a 6.5-second budget.
The other reports stream behind separate suspense boundaries. Surface unavailable
data separately from zero. Auth scans at most 100 pages of 1,000 accounts,
using the account creation time. An incomplete scan makes registrations
unavailable. The USD wallet series excludes manual admin top-ups by default.
Keep Stripe receipts by currency, wallet funding, reversals and gross generation
charges distinct. Transactions searches the full ledger before paging and
resolves individual receipts with their original PostgreSQL bigint identifiers.

Registration links carry the exact half-open time window and internal account filter.
Overview links to the same Insights cutoff; a daily or grouped signup point links to
the matching Users directory. Users calculates totals before search and status filters,
and shows the exact filtered result count before pagination. Auth confirmation and
Neon profile synchronization describe the current state of those accounts. A failed
Neon lookup preserves Auth totals and makes profile filters unavailable. Users uses
Madrid calendar days for 7- and 30-day presets. Signup-to-top-up conversion follows
the selected registration cohort through its first eligible wallet load within 30 days
and labels a cohort that still has time to convert.

Playlist order is an explicit draft. Movement is available by drag or keyboard buttons;
Cancel restores the last confirmed snapshot. Loading another destination commits its ID
and items together after a successful fetch. Async actions remain locked until completion.
Maintenance is disabled with a dirty order. After a successful PUT, the local snapshot is
confirmed before a refresh, so a failed refresh cannot resurrect the old order. Backend
replacement is transactional. Migrated destinations use the opt-in curation workflow
below; unsupported unconfigured collections retain this manual editor.

Contracts: admin-dashboard-architecture, admin-navigation, admin-reporting-window,
admin-overview-read, admin-playlist-selection and admin-playlist-order-postgres tests.


Advanced job filters stay mounted and open for active parameters. Moderation
distinguishes an initial read error from an empty collection. The editorial
inventory joins the exact version and digest for publishing status, separately
reporting the latest verified publication. An earlier publication provides no
evidence of publication for a newer draft.

`DashboardActivity.client.tsx` owns the metric, comparison and chart/table
controls. `OverviewPlot.client.tsx` provides mouse, keyboard and touch inspection.
Today uses the Madrid calendar with 23 or 25 hours at DST transitions. The last
24 hours always span 24 elapsed hours. Custom ranges cover 2–90 days. Daily and
weekly charts preserve time bounds and partial intervals. Distinct accounts are
counted over the requested interval, never by summing daily unique counts.
For multi-day reports, `ActiveAccountSummary` uses `activeAccountStats` on the
original daily series, including zero days and the partial final day. Divide the
sum of daily counts by calendar days for daily average, or by distinct accounts
for mean active days per account (undefined with no accounts). Weekly grouping
affects only the plot. Compare unrounded values across the same report windows.
Export and detail links use the same period, cutoff and internal activity selection.

`/admin/insights` owns historical reports and loads only the requested view.
Daily and wallet tables use the comparison reader. Monthly totals, activation
cohorts and dictation each have a separate loader. Keep links to the chart with
their original focus and cutoff. Tests include `admin-insights-reporting-postgres`,
`admin-insights-chart-options`, `admin-insights-architecture` and
`e2e/admin-insights-charts.spec.ts`.

### Assistants, plugin and native app

`/admin/mcp` keeps OAuth clients, Studio, Toolbox and native confirmations
separate. Generation attribution requires matching the job and owner. Include
audio alongside image and video. The recent generation sample is bounded and
must not be used as the denominator for period metrics. Live refresh is optional.
Loading the report does not apply trial controls or reveal request content.

The two MCP report queries collapse repeated client observations into half-open
intervals per account and OAuth client. Include evidence from before the start of
the report. A self-reported family takes precedence over landing attribution from
its first observation onward. Ties at a single instant use the first family in
lexical order. A later change applies to the new interval only. The shared
transaction lookup still uses the original evidence source. The PostgreSQL
quote-origin test checks attribution boundaries and guards against reading the
full audit log separately for each item.

The coverage disclosure groups missing measures by producer capability. Disabled
producers, revocations and pre-authentication errors are outside reporting
coverage. Failures for enabled measures open the disclosure and leave values
unavailable. Neither case supplies a zero or exposes internal errors.
On narrow screens the generation summary shows one column per medium. Its
figures come from the same counts as on desktop. The timestamp in the first
column of the recent list opens the job and remains visible when scrolling.

`/admin/mcp/openai` shows the plugin journey and recovery after errors.
`/admin/assistants` groups Milo costs, usage and quality review. Its Studio
journal preserves the reviewed access path and audit records. `/admin/mobile`
groups confirmed quote activity by the recorded platform. A mobile session with
missing platform stays under “Non précisée”. Missing telemetry is unavailable,
and platform counts do not measure app installs or app versions.

## Opt-in public curation

Migration `52_playlist_curations.sql` adds separate per-destination state and performs no data migration. Apply it through the normal Neon migration process before enabling the new editor. Missing schema preserves legacy public readers and the existing manual editor. Homepage and starter destinations keep their existing workflows.

`server/playlists/curation-service.ts` owns eligibility, preview fingerprints and transactional saves. `curation-store.ts` owns revision snapshots and the advisory lock shared with legacy playlist mutations. Existing feeds are unchanged until an operator previews and saves Manual or Featured + Automatic. Automatic order uses creation date descending and job ID because publication timestamps are not reliable. Public candidates must be completed video jobs, explicitly public/indexable, have a playable source, match canonical destination aliases and have no matching deleted output/asset. Exclusions precede ordering and limits. Every public read rechecks eligibility. Configured empty results are authoritative, including model fallback routes.

`server/videos-playlists.ts` preserves the legacy SQL and delegates configured destinations to the same resolver as preview. Media normalization, originals, preview URLs, output dimensions and public playback hooks retain their owners. A concurrent revision or changed preview is rejected without persistence. No pricing or production data is migrated by this feature.

### Generation failures in jobs and transactions

A missing customer quote or unverified supplier estimate describes pricing evidence only.
Show the settled failure separately. For MAGI-2 and Fal, read the public code from
`settings_snapshot.providerFailure.failureCode` and use the shared generation guidance.
Only a verified input diagnostic identifies text, image, video or audio. A generic
safety message cannot identify the field. Never copy raw provider text into the reason.
Refund status comes from payment evidence independently of the reason.

For historical MAGI-2 jobs, `server/legacy-generation-failures.ts` enriches only an
already authorized page in memory using a single failed, non-fallback attempt on the
same job, owner, provider and task. Missing or ambiguous evidence leaves the reason
unspecified. A legacy Fal job may carry a safety message without an attempt.
These reads are shared with the web and agent status and history projections.
Exercise the three cases with `tests/generation-refusal-evidence-postgres.test.ts`.

### Full transaction history

The transaction workspace reads through `server/admin-transactions/history.ts`.
Search, type/review and Madrid Today/24h/all-time filters apply before the page
limit. A cursor preserves the initial time window and the exact PostgreSQL
microsecond timestamp plus receipt ID; it is bound to the selected filters.
Receipt deep links resolve independently of the visible page. Filter state is
in the URL and navigation uses a pending Next router transition, without a
second client-side copy of the query results. The table never sorts a page again.

Email lookup remains in Users (Supabase Auth owns that data); each user detail
links to their all-time transaction history. The ledger searches receipt/account
IDs, generation IDs, description, model and status. These reads perform no schema
bootstrap. The existing anomaly scan and refund command retain their owners.

Generation badges use the owned quote's immutable `auth_origin`, rather than its
presence in `mcp_generation_quotes`: `studio-session` displays **Studio**, while
`oauth` displays **MCP**. Toolbox and unknown origins receive neither badge.
Attribution requires matching both the receipt's job and account, including refunds.
The shared transaction projection also serves historical receipts: absent quote
storage yields no badge, and pre-origin quote schemas retain their OAuth/MCP meaning.

First family adoption fingerprints inherited playlists, selections and curation states. Selection writers share an advisory transaction lock; first adoption additionally holds source tables against uncoordinated creation/deletion while revalidating. Configured model galleries bypass static reinsertion and aspect-ratio sorting. Unsupported unconfigured collections retain manual controls; retired configured collections stay closed.

### Four-video gallery opening

Migration `53_playlist_opening.sql` adds optional `opening_ids` without rewriting existing destinations. The admin exposes this feature only after that column exists; old schemas still support ordinary curation saves. Read paths use optional JSON field projection and never install schema.

The [video discovery release runbook](../deployment/video-discovery-release.md)
covers schema preflight, bounded migration, missing model collection reconciliation
and rollback. `tests/gallery-release-rehearsal-postgres.test.ts` replays the migration
and the actual collection helper in disposable PostgreSQL, verifying unchanged public
projections and stored authoring, membership, media and SEO records.

`lib/admin/playlist-curation.ts` owns the four-slot contract: landscape 16:9, portrait 9:16, then two landscape 16:9 originals. Measured output dimensions take priority over declared aspect ratios, with 2.5% tolerance for encoded sizes. Slots must be complete, unique, eligible and not excluded. They precede the remaining selection, count as normal page entries, and are deduplicated against it. Other catalog sort orders remain authoritative.

`PlacementOpeningEditor` filters candidates by format, previews desktop/mobile placement, and links directly to `/admin/video-seo?video=…`. Existing SEO entries open their editorial detail; new entries prefill the candidate form and still require explicit draft creation and approval. The inventory describes sitemap eligibility, never assumes Google has indexed a page. Preview/save fingerprints include the media dimensions and opening state, so format or eligibility changes invalidate stale saves. Fixtures cover pre-migration behavior, migration replay, stale formats, private media and paginated ordering.

The public popup and direct watch reader share the same editorial projection. Successful SEO create/save/removal APIs call `revalidateVideoSeoPages` after persistence, invalidating the affected watch identifiers and sitemap routes. Rejected writes leave caches intact. A deep link to a disabled video opens its archive section as well as its editor. `tests/admin-video-seo-revalidation.test.ts` and the persisted editorial parity case in `tests/examples-catalog-pagination-postgres.test.ts` cover the connection.

### Paged destination curation editor

`PlacementCandidatePicker` searches the authenticated curation candidates endpoint in
48-item pages. Family, model, measured format, prompt and exact-ID filters run before
server pagination; family and all other filters are bound into the cursor fingerprint.
Family/model aliases are intersected with destination eligibility. Hub and family
candidate reads expand historical registry aliases exactly as the public catalog does;
search, selected windows, complete-ID adoption and preview/save share that scope.
Direct model candidate semantics stay unchanged. Cursor fingerprints still bind the
resolved aliases and filters; changing eligibility requires restarting an old cursor.
A filter change restarts at page one. Opening selection uses that same picker with the slot's format.

First adoption of the active examples hub seeds its draft from the complete effective
catalog, including independent family/model sources, in 500-ID read windows. Family
adoption uses the same membership reader for its scope. Saved manual or hybrid
selections remain authoritative and are never expanded by opening the editor.
Removing or excluding an opening video in its inspector clears that slot and removes
any duplicate from the continuation. Preview stays disabled until the four slots are
complete again; exclusions cannot leave an excluded ID in the opening.

`usePlacementEditor` retains the complete ordered-ID draft and hydrates selected media
in windows of at most 48. `PlacementMediaList` receives the complete tail ID order so
keyboard moves at a window boundary preserve every other ID. Dropping on a selected
page navigation button moves the video to that adjacent page's first position.
The explicit automatic-to-manual policy switch still reads IDs in 500-ID pages.
New family adoption requires four unique, correctly formatted slots. If optional
opening storage is unavailable, adoption returns 503; existing saved legacy family
configurations and model curation remain editable.
Rejected saves retain the draft and invalidate its preview; destination-switch and
before-unload guards retain their existing ownership.

`gallery-presentation.ts` displays the source ratio even for videos outside
the two opening formats. The assisted cover reads only the ordered selection
with loaded media, skips exclusions and preserves any manually filled slots.
It produces an undoable draft only if it can fill every remaining slot.

`PlacementFirstPage` follows `buildGalleryOpening` on the first 24 effective
items of an examples hub or family (`catalogLayout`). This can promote a
portrait from later in the first page. Keep the public order independent from
the editable ID list and leave model pages in their own order. Use the same
opening proportions as `examples-masonry.module.css` at desktop and mobile
widths. If a public thumbnail record is missing, display the known order and
label the limitation. See `tests/admin-gallery-presentation.test.ts`.

The gallery workbench keeps the complete ID draft in `usePlacementEditor` and
renders only the current 48-item selected window. `DestinationPicker` is the one
compact destination control before the editor; it groups hub, starter, families,
models, image/audio and maintenance entries, with search by name, slug and path.
Missing entries offer explicit creation where supported. Historical entries link
to collection maintenance. Browsing them never creates or reconciles a collection. The legacy
`PlaylistsSidebar` remains only when no destination projection is available.
`PlacementOpeningEditor` displays the four measured source slots as a visual board;
its portrait slot requires a 9:16 source, and the opening IDs are omitted from the
continuation grid. When opening storage is absent, the editor states that the four-slot
layout is unavailable and keeps the ordered selection usable; it does not attempt a
schema write. `PlacementMediaList` presents selected cards and moves an ID to
a one-based position in the complete order, including unloaded windows.

`PlacementExplorerDialog` mounts `PlacementCandidatePicker` only when Add videos
or an opening slot is chosen. It reuses the authenticated 48-item cursor endpoint,
resets cursors on filter/slot change and drops late responses after closing.
The opening-enabled browser fixture records zero candidate-page requests and zero
MP4 requests on initial load; opening the explorer starts a candidate-page request,
and explicit Play starts an MP4 request. The earlier editor requested its first
candidate page during initial load. This is an admin request-path check, not a
measured public Core Web Vitals improvement.
`PlacementMediaInspector` loads no original video until Play; opening it performs
one authenticated read at `/api/admin/video-seo/[videoId]/status`. That GET derives
editorial state and actual video-sitemap eligibility from the existing watch-row
owner, returns no prompt or media URL, and links to the Video SEO editor. Gallery
selection and Video SEO approval are displayed as separate states. No SEO write is
performed from the workbench.

`PlacementDraftActions` keeps the current mode, cancel, preview and save in view.
The focused preview dialog shows effective current/proposed totals, first 24 IDs,
removals, suppressed sources, opening formats and warnings. Save still requires the
current preview token and revision through the existing transactional service.
A failed or 409 save keeps the draft, clears the preview token and requires a new
preview. A successful save confirms the local snapshot before any inventory refresh.
The workbench changes admin composition only; it does not alter public pagination,
watch URLs, SEO publication gates, model registry or media-delivery owners.


### Direct placement and starter media

`?view=targets` returns a light authenticated destination list for the
moderation and marketing selectors. Fetch this projection on demand. A selected
page does not write anything. A curated page opens the editor with `playlistId`
and `videoId`. A missing model, family or starter audio/image selection can be created
individually through the explicit action in the switcher. Keep bulk maintenance separate.

Place one or more items at the beginning of the continuation by default. Allow
an explicit end, before or after a chosen item, or drag and drop. Preserve the
four opening slots and the relative order of a batch. Keep undo/redo scoped to
the draft. Compact first-page previews use the same complete revision and token
as the full preview.

For legacy collections, `insertLegacyPlacement` serializes explicit first or last
inserts with the curation writers. Duplicate adds do not move existing items.
Image and audio starter readers sort ascending, legacy videos descending. Use
`sortItemsForDisplay` and `serializePlaylistOrder` together. Apply the same active
selection and public-file checks as `listStarterMedia`. The first 12 eligible
rows are examined for supported public URLs. Bundled samples are the fallback
when none qualify. Test both directions, privacy, retries and pins with
`tests/admin-playlist-starters-postgres.test.ts`.

### Gallery destinations and reconciliation

`server/playlists/destinations.ts` projects the authored registry and current public
reader helpers into the inventory. `connected` means the expected runtime slug has a
row; `missing` means that row does not exist; `historical` marks an inactive reserved
hub/starter slug; `unconnected` is an unrelated collection. Direct membership and
effective public counts are distinct. Empty family membership can inherit public
videos from model playlists and the hub. A saved family curation suppresses those
inherited sources; a saved hub curation is authoritative for the hub. Model counts use
the shared final model-gallery projection, including filtering, LTX fallback and
unmanaged preferred/featured additions. At most four model projections run
concurrently; each reads at most 200 playlist videos plus the finite authored
addition IDs. Counts retain legacy behavior when optional curation storage is absent.

Admin model destinations use the same discoverability rule as curation, including
published app/examples identities before their launch media are ready. They retain
the public family ordering where available and append eligible launch identities.
This permits preparation of the exact model collection without changing public
readiness, visibility, indexability or membership. Retired, deep-legacy and
unpublished identities do not become model destinations; inactive reserved
hub/starter collections retain their historical diagnostics.

Existing family selections can retain historical clips still admitted by the public
family reader. The selected-ID/window readers and preview/save share this bounded
exception: the clip must already belong to the saved order or opening and still pass
public media eligibility. Candidate search remains limited to discoverable models;
new historical clips, private media and non-indexable media are not admitted. Preview
fingerprints include retained media facts and saves recheck them under the same locks.

The picker opens the connected hub, otherwise the first connected family. Its
menu separates Examples & starters, Families, and Models; model submenus are
grouped by family. Search reveals matching destinations across all sections,
and reopening a selected model expands its family. It precedes the opening board
and selected cards at narrow and desktop widths. Missing/historical
entries are diagnostics, not aliases for active readers. Reserved `examples`,
`marketing-examples`, `welcome`, and `starter` cannot be renamed or deleted, independent
of configuration. Historical mismatches reject ordering and curation writes too.
Reconcile deployment settings deliberately; never rename rows to conceal a mismatch.

Collection maintenance contains legacy creation/seeding/raw collection controls.
Opening it or selecting a destination does not create, migrate, rename, delete or
republish anything. Missing expected collections require a separate explicit operator
decision. Maintenance and destination changes respect dirty-draft/busy guards.

### Effective preview and explicit save

Authenticated GET inventory, snapshot and candidate routes are read-only. Schema
installation belongs to deployment operations. POST preview runs in a read-only,
repeatable-read transaction. PUT is the curation write boundary and requires the
current revision and preview token. Manual retains the authored order; hybrid appends
eligible new videos automatically. Changing the policy is explicit.

Preview shows effective first-page IDs, total, additions/removals, suppressed sources,
opening formats and empty/large-removal warnings. Hub/family projection shares the
public catalog's source precedence and deduplication; opening entries count within
its 24 cards. Model preview shares the final model-gallery projector, including
engine/editorial/public filtering and unmanaged preferred/featured additions. The
model reader takes at most 200 playlist videos before these rules; that is not a
200-card final render cap. Preview does not change Video SEO or publication state.

Save rechecks draft, revision, eligible media, source snapshots and effective output.
A changed source, visibility, format or media URL rejects the stale token. The draft
survives a 409 and Save stays disabled until a fresh preview. Save uses NOWAIT SHARE
locks on six source tables with a two-second SQL deadline; writer contention returns
a retryable 409. Never retry automatically with an old token. Existing optional-schema
fallback remains for public reads; first family adoption needs opening storage.

Snapshot reads combine schema flags and row projections into two round-trips (plus
inherited sources for an unconfigured family). Reconstruct fingerprint objects in
their historical property order and keep native PostgreSQL timestamps and textual
revisions; JSONB key order must not alter an existing preview token. After the save
guard successfully locks the curation table, its existence is established and the
snapshot needs only one query; opening-column availability is still read under that
lock. A preview shares
its source facts, candidates and public-media lookups only within that transaction.
Its proposed gallery is hydrated first so the current preferred cards can reuse it;
both complete projections still enter the fingerprint. Ordinary inventory reads do
not reuse this cache. Hub/family previews batch the unchanged current and proposed
public catalog CTEs in one parameterized `UNION ALL`, explicitly ordered by variant
and page ordinal. Both sides retain their own totals and suppressed sources and
continue in 500-ID pages until both complete. Save returns the actual `INSERT ... RETURNING` curation row
combined with the freshly locked playlist/membership facts, avoiding another
snapshot read while holding the source locks. Curation writes must not introduce
triggers that mutate those playlist/membership facts without updating this contract.
Tests compare the returned snapshot to a fresh committed read, preserve legacy schema
behavior, and prove timeout rollback and lock release. The two-second deadline and
NOWAIT behavior remain authoritative when network latency or larger catalogs exceed
the budget.

### Read-only gallery release checklist

- Record the exact candidate SHA and verify the local server's checkout. Read the
  production values of `EXAMPLES_PLAYLIST_SLUG`, `INDEXABLE_PLAYLIST_SLUGS`, and
  `STARTER_PLAYLIST_SLUG`, then compare active slugs with live playlist rows and the
  hub/starter readers. Record unset values and the deployed source defaults explicitly.
  Never infer production settings from local diagnostics. If settings, rows or deployed
  reader evidence is inaccessible, leave this release gate unresolved.
- Keep environment and database unchanged during the audit. Check schema availability
  through catalog reads. Use disposable PostgreSQL for opening-enabled browser fixtures;
  do not migrate a shared local database just to show four slots.
- At 688 × 900, approximately 960 pixels, desktop 1440 × 1000 and mobile, confirm the
  compact picker and opening media precede the candidate explorer, mismatch diagnostics
  are reachable, and no horizontal overflow occurs. Check search, candidate page 3, selected-window paging, keyboard and
  pointer ordering, dirty destination guard, preview summary and rejected-save draft
  retention. Validate 16:9 / 9:16 / 16:9 / 16:9 slot geometry on the disposable fixture.
- Open `/examples`, a family route, and a model route. Follow available pagination,
  inspect the first 24 hub/family IDs for duplicates, and exercise first Play plus watch
  navigation. Model pages retain their existing gallery behavior, not hub pagination.
  Verify canonical, localized hreflang/paths, JSON-LD watch URLs, redirects, and sitemap
  eligibility through their existing owners. Curation must not take ownership of SEO.
- Run Tasks 1–6 focused tests with disposable PostgreSQL available, frontend TypeScript,
  frontend lint, exposure lint, and `git diff --check`. Preserve server-rendered poster
  discovery, single priority image, media originals and shared playback owners.
  Attach comparable before/after Core Web Vitals only when initial public loading changes.
- Record screenshots/observations and precise limitations in the release report; a
  passing source contract is not a browser or production check. Review the committed
  branch before any separate production merge/deployment procedure.

### Optional exact tariff batches

The gated Tariff batches section shares the existing pricing cockpit and canonical
customer tariff store. Durable server previews, one atomic confirmation, per-cell
history and fenced recovery are specified in [pricing-admin-batches.md](pricing-admin-batches.md).
Migration 81 and the admission flags default off; this feature does not publish a
model, enable generation or change a runtime pricing policy.

### Native generation platform in Transactions

The icon beside Studio or Create records the app that confirmed an ordinary generation. Native Studio
and Create confirmation handlers pass the optional `x-maxvideoai-client-platform` header
(`ios` or `android`) through `withNativeConfirmationPlatform` after bearer authentication.
Web confirmation, Expo web, quote preparation and price renewal omit this metadata. A project can
be prepared on one device and confirmed on another.

Apply Neon migration `106_generation_confirmation_platform.sql` before enabling the new server
writer. The first successful quote claim stores the platform with the job ID inside the same
reservation transaction. Replays, dispatch and refunds reuse that record. The admin projection
matches the receipt's owner and job to a single quote. Old clients and historical receipts have
no platform icon unless that confirmation recorded a platform. Login provider and payment method
are independent. Mobile Create routes are delivered separately from the Studio routes.

### Analytics du plugin OpenAI

`/admin/mcp/openai` et son export JSON exigent le même accès admin. Le serveur
utilise l'identifiant OAuth du paquet publié pour attribuer les appels et les devis.
La période est bornée à 30 jours et commence au plus tôt au relevé de publication.
Le registre des transactions couvre aussi les connexions ChatGPT personnalisées.
Le filtre interne partagé de `frontend/lib/admin/exclusions.ts` s’applique par défaut
aux consentements, aux appels, aux devis et aux rendus. `excludeAdmin=0` inclut
les comptes internes dans la page et dans l’export JSON. Les lectures de Neon et
de Supabase restent indépendantes en cas de panne.

Les filtres `utcDay` et `utcWeek` couvrent un ou sept jours UTC terminés.
Le paramètre `date` au format `YYYY-MM-DD` désigne le dernier jour inclus.
La borne supérieure est le minuit UTC suivant, exclu. Une date absente, invalide
ou non terminée sélectionne hier. Les périodes glissantes restent en heure de
Madrid pour l’affichage. Pour le rapprochement avec OpenAI, utiliser
`?range=utcDay&excludeAdmin=0#erreurs` et choisir la date du portail.
Les compteurs portent sur les appels authentifiés et identifiés reçus par MCP.
Le portail peut compter des interruptions absentes du journal serveur.
Un échec de préparation ou de comparaison ne prouve aucun échec de rendu.

La table distingue les essais internes, le code, la catégorie, le modèle
identifié et le dernier appel en échec. La comparaison attribue un modèle
seulement si la demande en désigne un seul sans autre modèle de base.
Le JSON garde le regroupement historique `errors` et ajoute `failureDetails`.
Ne pas additionner les comptes par ligne pour obtenir un total distinct.

La migration Neon `117_mcp_failure_diagnostic.sql` ajoute la colonne facultative
`diagnostic_code` aux seuls échecs d’outils. L’appliquer explicitement avant
la livraison pour conserver les nouvelles catégories. Les lectures acceptent
l’ancien schéma et l’écriture historique reste disponible en cas de colonne
absente. Les catégories sont limitées par `audit-diagnostics.ts` et la base.
Aucun texte fourni, identifiant de média, lien ou contenu brut ne doit servir
de catégorie. Les données passées restent inchangées.

Appliquer la fonction Auth de `supabase/auth/openai_plugin_consent_window.sql`
au projet Supabase du client avant le déploiement du rapport. Le fichier ajoute
la signature avec les exclusions et conserve l’appel historique à deux arguments. Le service reçoit temporairement des empreintes de
comptes et leurs dates de consentement pour joindre les événements dans Neon.
Seuls les agrégats sont transmis au navigateur. Au-delà de 10 000 consentements
sur la période, la cohorte reste indisponible et les totaux indépendants restent visibles.

Une connexion MCP est observée après le consentement au premier appel d'outil
authentifié (y compris un appel en échec), à la découverte des outils ou à
l'initialisation réussie. La session OAuth seule ne suffit pas. L'activation suit
le premier outil utile réussi, même sans réinitialisation du client. Les appels
de statut, la vérification des droits et la réponse à la demande de droits restent exclus. Une préparation peut écrire son devis après consentement
mais avant l'enregistrement du succès de son outil. L'export garde les compteurs
d'initialisation historiques et ajoute les compteurs de connexion observée.
Pour les autorisations sans trace MCP, une session OAuth retrouvée indique qu'une
session du client existe encore et a été créée après consentement dans la fenêtre.
Une absence peut refléter la rétention Auth. Les jobs sont joints au devis et à
son propriétaire.
La rétention en deuxième semaine exige 14 jours d'observation. L'export horodaté
sert aux comparaisons ultérieures, car le statut des devis, des jobs et des
consentements peut évoluer. Tester avec `tests/openai-plugin-dashboard-postgres.test.ts`.

L’encart de livraison compte les jobs lancés dans la fenêtre avec un devis OAuth
du même client et propriétaire, même si ce devis est antérieur. Une seconde
création sur un autre jour de Madrid exige deux jours comportant des jobs livrés.
Pour les frictions, le dernier échec d’outil utile de chaque compte le classe
dans une seule des trois issues à 30 minutes. Une réussite sur un autre outil
ne résout pas cet échec. Le compteur d’erreurs répétées est indépendant.

Le compteur « Comptes avec solde à zéro signalé » part du premier
signal serveur de chaque compte sur la période. Il rapproche un appel utile réussi
dans les 30 minutes suivantes, quel que soit l’outil. Les lectures de statut et
de compte, de droits et de suivi de l’export sont exclues. Les signaux de solde figurent dans les appels bloqués et
sont suivis séparément de la reprise après une erreur. La mesure commence avec
les nouveaux signaux. Elle ne reconstitue ni les anciens devis ni la lecture du
message dans ChatGPT.

### Vérifications avant le premier essai · 18 décembre 2026

Le rapport et son export regroupent le premier appel de chaque compte pour
chacune des deux étapes sur la période. L’étape de transfert comprend import et
création de lien. Celle du devis inclut la préparation image, vidéo ou audio.
`activity.firstSteps` mesure une consultation réussie des droits ou du compte
dans les 30 minutes précédentes, dans la fenêtre et pour le même compte et le
même client. À temps égal, l’identifiant d’événement fixe l’ordre. Le contrôle
est un indicateur séparé du résultat. Réussites, blocages ciblés et autres
échecs se partagent les comptes de chaque étape. Un refus pour droits manquants
ou pour solde nul constitue le blocage ciblé de l’étape correspondante.

Les événements de consultation et d’enregistrement des droits ainsi que les
cinq outils de montage et d’export Studio sont visibles à partir de la mise en
service du journal élargi. Quand aucune consultation des droits n’apparaît
dans la période, le nombre de contrôles avant transfert reste inconnu (`null`).
Une consultation ne prouve pas l’accord, un lien ne prouve pas l’envoi et
une lecture du solde seule ne prouve pas une tentative de création. Le rapport
ne conserve aucune nouvelle donnée de portefeuille ou de contenu.
