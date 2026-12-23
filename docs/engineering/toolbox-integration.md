# Toolbox integration

`frontend/src/lib/toolbox/catalogue.ts` owns stable product IDs and actual media eligibility. `contract.ts` owns additive v1 blocks, source references, normalized result and observable run states. These modules have no provider endpoints, prices, auth or network effects. Standalone workbenches remain adapters of existing tool APIs; no generic job migration is introduced.

## Studio agreement, 8 September 2026

Toolbox task owns catalogue/eligibility, standalone and reusable surfaces, existing adapters and settings/source/result contracts. Studio task `01a07e2a-7f4d-7c83-b24d-11b6008f00d9` owns placements, canvas/timeline/project persistence and historical SFX. Shared changes arrive in separate commits.

Store `{ toolId, version: 1, inputs, settings }` in new blocks. Each input is exactly `{ type: 'asset', assetId, kind }` or `{ type: 'job-output', jobId, outputId, kind }`, using canonical IDs returned by the media API. Do not fabricate output IDs from a gallery card/index, convert a preview into an original, or store provider routes. A saved asset is preferable when available. Old projects retain their legacy settings and adapter; do not rewrite unresolved identities during load. Resolve real media under the current account before offering the new block path.

`validateToolBlock` is structural validation, not authorization. Server adapters must resolve account-owned originals, verify metadata and specific implementation support, then call existing canonical quote/execution services. Current quick-tool and Angle schemas are additive; Character Builder and Storyboard still use their existing rich settings owners. No API may treat this validator as proof that a source belongs to a caller or a provider supports arbitrary input.

A result contains the source identities and canonical returned output identities, original URLs and separate thumbnails. No output is returned until known. Preserve originals and original audio/metadata; any explicit conversion or muted output creates a distinct result. Running state has no invented percentage or ETA; job IDs appear only when actually received. Existing synchronous tool calls remain synchronous and cannot claim cancellable background execution.

## MCP

The five creator tools now have separate role-aware, quote-bound adapters and
gated MCP descriptors. See [Creator tools](creator-tools.md) for their ownership,
activation, durable jobs, subtitles and Studio integration. The older quick-tool
statements below describe their existing adapters; they do not grant execution
to a new creator profile.

Existing MCP supports model discovery, prepare/confirm generation, media import/listing and status/presentation. Quick tools are not currently executable through MCP. Catalogue `mcpExecution: false` is explicit. The browser-safe contract can support a future shared prepare/confirm adapter, but no new MCP tool registration or standalone audio generation is included. Montage preparation/persistence belongs to Studio.

## Qualification backlog

Restore Video, Denoise, Fix Blur and Smooth Motion have version-1 definitions and shared `FinishingWorkspace` routes. Their selected Standard and Pro profiles are active under an explicit owner-approved production pilot recorded in `finishing-release.ts`; that record does not claim a completed quality comparison or invoice reconciliation. Smart Reframe and Clean Audio remain later candidates. Unknown profiles stay closed by default.

`finishing-prepare.ts` resolves an owned exact original, probes measured video facts and builds provider input and canonical pricing. New tools are video-only, MP4/MOV/WebM, up to 60s, 4K and 60 source fps. Denoise and Fix Blur preserve size/cadence; Smooth Motion changes only requested cadence (60/120 fps, no slowdown); Restore explicitly chooses 1080p/4K and preserves cadence. Reconstruction is disclosed for Restore Pro. A conservative vendor budget feeds the canonical `toolbox-finishing` rule (target ×2.5), without changing Upscale/Background Removal pricing. Apply `neon/migrations/42_toolbox_finishing_pricing.sql` with the production pilot; it inserts only the new engine rule and preserves existing rules. Preparation refuses a generic database default if this explicit policy is missing. Topaz example-block estimates still require invoice reconciliation during the pilot.

`/api/tools/source` bridges existing library/upload URLs to canonical references by an authenticated ownership lookup; a URL is not ownership proof. `/api/tools/run` validates a current accepted quote and release state before reserving a wallet charge and job in the same transaction. The user/request UUID key makes duplicate requests idempotent. Job surface is `tool`; settings preserve tool block, prepared provider input, price/profile and measured source facts. No migration or change to historical surface values is required.

Submission stores the provider request ID and returns queued. The status endpoint resumes that exact request, never submitting or charging again. Completion is claimed once (15-minute recovery lease), verifies duration/cadence/dimensions and audio presence, stores exact output bytes plus a separate poster, and creates an exact `job-output` lineage. Completion and refund take the same transactional job lock: either completion commits without a refund, or failure commits with the exact single refund; a failed transaction rolls both changes back. Provider transport outages remain pending.

After its ordinary video phase, the existing Fal cron now delegates at most ten paid finishing jobs per run to `finishing-poll.ts`, using the stored account and profile. Generic endpoint lookup, provisional expiry and durable Fal-video repair exclude `toolbox-finishing`. A submission interrupted before a durable provider ID is refunded after 15 minutes, even if its history row was hidden or the user left the page. Paid failed rows left by the older generic poller are also reconciled. Hidden rows remain inaccessible to ordinary user status reads; only the server reconciliation owner opts into hidden rows. Unfinished rows rotate through a separate `lastFinishingPollAt` metadata cursor, without renewing `updated_at` or its existing finalization lease. Each finishing observation passes a real five-second AbortSignal through Fal status and result, awaited before moving to the next row; a deadline does not refund a running provider job. No finalization is claimed after that signal expires. Once claimed, storage and terminal persistence are awaited by the existing owner, so this is an observation budget, not an absolute cap on finalization or the full cron duration. No request is detached with Promise.race. The ordinary video phase runs first and cannot be delayed by finishing storage work. There is no new scheduler, webhook or automatic resubmission; deployment must retain the existing authenticated cron schedule. SessionStorage polling still provides immediate UI updates on return.

Restore validates the chosen output pixel budget (1080p: 1920×1080; 4K: 3840×2160), allowing a conservative 1% rounding envelope and retaining the existing 1% source aspect-ratio guard. It checks measured output facts, never just successful provider status. This handles orientation and rejects an unchanged 720p result for a 4K request. The [Fal API](https://fal.ai/models/fal-ai/bytedance-upscaler/upscale/video/api) exposes target resolution and explicitly defines 4K by total pixels in its scale-ratio limit. Its schema does not guarantee exact rounding for every aspect. The [BytePlus super-resolution guide](https://docs.byteplus.com/zh-TW/docs/Byteplus_LAS/Video_super-resolution) supplies examples of area-equivalent landscape, portrait, square and rounded dimensions; that is contextual evidence from a related service, not proof of this Fal endpoint. The 1% envelope is MaxVideoAI's acceptance policy and must be checked against the first production outputs; the pilot record does not qualify provider fidelity.

Studio and MCP may consume the portable contracts later; new MCP execution permission and Studio persistence are not enabled by this increment.

## Standalone surface and quote adapter

`ToolWorkbench` owns the responsive frame and accepts source, settings, preview and recent slots; `embedded` omits app chrome. `ToolSourceInput` owns compact import/library/URL actions. The default UI exposes one primary adjustment, puts implementation/mode/export controls in Options and shows the current price on the run button. Empty history, promotional text and repeated source/result explanations are omitted. Desktop uses a narrow control rail and media stage; mobile follows source → media → adjustments. All controls keep 44px targets and keyboard focus.

`UpscaleWorkspace` and `BackgroundRemovalWorkspace` retain their existing API runners. Account-keyed sessions discard prior account selections, results and requests. Source/library changes clear the previous comparison; current requests lock source/settings and recent selection. `useToolQuote` posts an account/input/settings-scoped request to `/api/tools/quote`; render-time invalidation and cancellation prevent stale responses or account round trips from enabling submission. It debounces 250ms, expires a pending request after 60s and exposes explicit retry. The legacy API request's optional `acceptedQuote: {totalCents,currency}` is checked after canonical pricing and before job/debit; a changed amount returns `quote_changed`. Old callers remain supported and no pricing policy is changed.

The read-only server quote adapter calls the existing Upscale/Background Removal pricing owners. Video Upscale metadata uses the bounded HTTPS reference downloader with pinned public DNS/redirect validation, with an explicit MP4/MOV/WebM policy (the MCP import policy is unchanged), then probes a temporary local file with network protocols disabled. Missing cadence is rejected rather than guessed as 30 fps; average cadence and audio presence are measured. Temporary bytes are removed; only metadata is cached for 60s in a bounded account-scoped map. At most one probe per account and two per process run concurrently; a busy preparation can be retried. Private-network URLs and unsupported download inputs cannot receive a video quote. Background Removal shares that metadata owner. `prepareBackgroundRemoval` checks the measured duration against 60 seconds before rounding up to a whole second for pricing. It forces a new probe on submission. A cached browser duration cannot authorize the charge. The settings schema accepts transparent WebM VP9, requires a solid background for MP4 and MOV, excludes AVI on new submissions and requires silent GIFs.

### Source checks and retirement (23 December 2026)

`projectUpscaleSize` owns proportional targets by short edge and explicit scale factors. It rejects non-enlarging targets and video targets above 4× for Topaz. Both the quote and submit path inspect the original image with the bounded image reader for resolution targets and the PNG-only Recraft profile. The optional projected size goes to the display, never to the accepted price fingerprint. The sample magnifier uses an illustration with a stated input size. A source replaces that example.

The retired FlashVSR video record stays in `UPSCALE_TOOL_ENGINES` for historical slug resolution, receipts and reconciliation. The public list, Studio certification, proxy allowlist and default model map exclude it. New quotes and new submissions reject a retired selection before download or debit. A replay of an already accepted job reads the existing receipt. Keep `tests/upscale-retirement-postgres.test.ts` and `tests/upscale-preflight.test.ts` with any change to this boundary.

### Catalogue and guest settings

`tool-directory.ts` supplies both the search grid and the public links. A Recast card enters Character Studio in Recast mode. Upscale offers separate image and video entries. The restoration guide uses four fragment links for four distinct problems. `i18n/tool-pathnames.ts` owns the matching EN/FR/ES routes. The English-only scene-change study keeps its existing language exception. `tools-collection.ts` and `lib/seo/tool-guide-discovery.ts` project public cards and canonical guide links, respecting the creator publication gate independently of execution flags.

Guest surfaces never request private job history. Explicit login can carry small validated settings via `useToolGuestSettings` and `guest-creation-continuation.ts`. The one-time token identifies a short-lived session entry. It never contains an asset URL, an operation, a quote or a request to start a job. Authentication continues to protect links that name private work. See `tests/guest-creative-tools.test.ts` and `tests/tools-public-answers.test.ts`.

`normalizeQuickToolResult` is an additive bridge for canonical returned asset IDs. Missing job/asset IDs return null instead of a guessed output identity. Long legacy `url:<owner>:<kind>:<URL>` IDs must be resolved to canonical public IDs by the media owner before using the v1 schema; they must not be truncated. Studio's existing adapters and project persistence remain separate; this branch does not claim to wire every new surface into Studio.

### Public answers and dated links

`ToolDecision` renders an answer, three cases and a complementary workflow
in the first HTML response. Storyboard Maker, Recast and the English background
change guide instead show their own worked examples. `ToolCitation` reads
the evidenced editorial day with `publicPageDate` and builds a localized
canonical URL with a stable fragment. The native anchor works without
JavaScript. `ToolAnswerLink` copies the canonical URL without campaign
parameters or private state, with a manual selection fallback. Keep public
navigation and `toolGuideDiscovery` aligned with publication flags. See
[public dates](../seo/public-dates.md) when changing a published guide.

## Standalone account and selection lifetimes

Angle mounts its editable workspace only after an account or guest is resolved,
and keys that workspace by account ID. Drafts use
`maxvideoai.tools.angle.v1:<userId>`; unowned legacy drafts are discarded rather
than assigned to the next account. Guests keep only an in-memory example.
Token refresh for the same account must preserve the draft. The key boundary
also prevents late results from being persisted into another account's state.

Angle source selection cancels the previous upload on library choice, URL paste,
removal, replacement or unmount. Check cancellation after file preparation and
before upload dispatch, and ignore superseded success, error and loading updates.
Release discarded blob previews. This cancels client upload work, not a provider
generation that has already been accepted.

Upscale history hydration applies only the latest requested selection. Source
edits, uploads, library choices, engine/media changes, generation and session
unmount invalidate pending history reads. A historical output with no recovered
source clears the current input and shows the result alone; a current unrelated
image must never be used as its before/after source.

`tests/angle-account-selection.test.ts` and
`tests/upscale-recent-selection.test.ts` exercise the real React owners with
controlled authentication, storage and delayed network responses. They cover
same-account restoration, account changes, superseded work and missing sources.

## Local review

Background Removal history currently has no verified source projection. Opening
an older result therefore clears the current input and disables Original; it must
never pair that result with an unrelated current video. Explicit source selection
clears the historical result as before. Source uploads carry an AbortSignal and
an operation identity: another upload, library/URL selection or account unmount
invalidates their success, error and loading effects. An already-open library may
accept a newer choice during upload; that choice wins even if aborting the HTTP
request does not prevent its late completion. This does not cancel accepted paid
generations or delete an already-stored upload. Behavioral coverage lives in
`tests/background-media-selection.test.ts`.

The normal isolated preview uses `/app/tools`, `/app/tools/upscale?kind=image`, `/app/tools/upscale?kind=video` and `/app/tools/background-removal`. A logged-out preview displays sign-in and does not execute jobs.

For a no-cost UI review, run `node scripts/toolbox-review.mjs --prepare`, then open `/app/tools/upscale?review=local` on a localhost **development** server. The explicit banner identifies simulated auth, quote/job/library/save responses and sample results. The template blocks external fetches; its sample clip is generated locally with ffmpeg. This verifies UI state/transport, not provider quality, live billing or real account authentication. Run `node scripts/toolbox-review.mjs --clean` before build or commit. The installer saves the original page and refuses to overwrite an unexpected route; the cleaner refuses to discard subsequent edits. No fixture route is included in the committed app.
