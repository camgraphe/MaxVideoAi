# Creator tools

Reviewed 2026-11-12. This guide covers Subtitles, Lip Sync, Product Photo Editor,
Product Video Editor and Motion Transfer. It complements the existing
[Toolbox guide](toolbox-integration.md); it does not change the older tools' runners.

## Ownership

| Concern | Owner |
| --- | --- |
| Product identities and media eligibility | `src/lib/toolbox/catalogue.ts` |
| Public discovery | `src/lib/toolbox/creator-availability.ts` |
| Role-aware image/video requests | `src/lib/toolbox/creator-tools.ts` |
| Operation preparation, measured sources, segments and final outputs | `src/server/tools/creator-*.ts` |
| Transcript, timing, revisions and presentation | `src/lib/subtitles/` |
| Transcription, rendering and durable subtitle jobs | `src/server/subtitles/` |
| Authenticated HTTP adapters | `app/api/tools/creator/`, `app/api/tools/subtitles/` |
| Shared app workbenches | `src/components/tools/creator/` |
| Localized public pages | `src/components/tools/creator-marketing/` |
| MCP descriptors and account adapter | `src/server/mcp/tools/creator-tools.ts`, `src/server/agent-api/creator-tools.ts` |

Paths in this table are relative to `frontend/`. Provider endpoints belong in
server profiles. An operation profile is not a new authored model identity.
Do not add a fake model-registry entry to route a specialized tool.

## Activation and recovery

`CREATOR_TOOLS_ENABLED=1` opens authenticated preparation and confirmation.
`MCP_CREATOR_TOOLS_ENABLED=1` additionally opens the MCP tools, which also require
the independent paid-generation and reference-upload capabilities. Specialized
profiles retain their own gates. Public marketing routes, navigation, sitemap,
Tools cards and library continuation actions use the explicit public release
record. The five canonical tools are released in the candidate authorized on
2026-10-20; this does not enable specialist profiles or remove the runtime gate.
Never turn on public discovery merely to make a test pass.

Execution and recovery are different operations. Account-owned status,
document editing and caption downloads remain readable after execution closes.
The app supports explicit operation/document recovery links. MCP discovery,
status and document access also remain available when purchase gates close.
Creator status renews original source read access and restores the selected
settings/segments without another preparation or supplier request. A stopped provider
or a refund does not authorize a new attempt.

Migrations are explicit deployment ownership, never request-time bootstrap:

- 69: immutable `toolbox-session` generation-quote scope.
- 70: subtitle documents and immutable revisions.
- 71: creator operation snapshots and versioned finalization leases.
- 72: explicit `toolbox-subtitles` transcription pricing policy.
- 73: durable subtitle operations and scoped wallet jobs.
- Specialized tool pricing migrations are applied with their corresponding
  gated profile; they never overwrite a configured commercial override.

Missing explicit pricing policy fails preparation instead of inheriting a generic
database rule. Applying migrations alone does not activate a tool.

Deploy the compatible web admin policy validator before inserting the three billing
identities from migrations 72, 74 and 75 (`toolbox-subtitles`, `toolbox-lip-sync`,
`toolbox-motion-control`). Older web versions validate the complete stored policy
against their known identities, so these rows can block unrelated admin pricing
previews before any creator operation runs. Schema preparation can precede the web
release, but defer these policy inserts until the compatible web deployment is
ready; if already deferred, restore the exact preserved rows then. Keep the tools
gated until their required policy rows are present. This ordering never resets
configured commercial values or removes rows used by accepted operations.

## Sources and exact quotes

Inputs contain exact owned asset IDs or exact job/output IDs returned by the media
owner, with explicit roles. A URL, gallery-card index or thumbnail is not identity.
Source selection is account-keyed. Library kind filtering occurs before pagination.
Library handoffs are single-use, account-bound and require destination confirmation.

Preparation resolves ownership, downloads through the existing bounded media
transport, and measures actual duration, dimensions, cadence and audio presence.
An explicit segment creates a distinct owned derivative. Never ceil a source
duration to silently trim, repeat or stretch content. Canonical transport defaults
do not override the provider's measured input pricing.

Canonical image/video generation reuses the existing prepare/confirm services,
wallet reservations and provider jobs. Tool sessions have a separate immutable
quote origin; OAuth client scope and Studio project scope remain separate.
The operation is inserted in the quote transaction. Confirmation locks both
records, rechecks the saved request/profile and original source identity, and
claims one charge and one submission. An ordinary generation quote cannot be
confirmed as a creator operation.

`server/pricing/quote-creator.ts` owns the server-selected commercial policies.
The 2026-11-12 subtitle-only candidate selects
`creator-subtitles:provider-plus-200:v1`: 200% markup on exact supplier cost
(cost × 3 before standard rounding). Lip Sync, Product Photo Editor, Product Video
Editor and Motion Transfer retain `creator-tools:provider-plus-120:v1` and 120%
markup (cost × 2.20). The policies feed provider facts directly to the canonical
calculator, with no model retail margin, flat fee or reference-image retail floor
layered on top. Specialized Scribe, LatentSync and Kling profiles keep their
existing list-reference costs, explicit configuration and release gates.
Provider input-video seconds, reference-image costs, vendor routing and standard
rounding remain authoritative. No ordinary image/video/MCP quote, model tariff
cell, wallet FX, tax or Stripe settlement rule changes. The immutable creator
snapshot carries the tool policy and exact provider basis; confirmation recomputes
it and rejects stale prepared prices. Accepted history is never repriced.

The browser invalidates unaccepted quotes on source/settings edits. Confirmation
requires the current web pricing-policy header. HTTP authenticates, checks origin,
checks account restrictions and bounds streamed JSON before executing a paid
action. Ownership is rechecked server-side; browser settings are never authority.

## Performance and retouch profiles (23 December 2026)

`src/lib/toolbox/creator-clip-methods.ts` selects options by tool ID and open
profile. The fresh standalone Motion Transfer and Product Video workspaces
prefer Follow the performance and Retouch. Lip Sync keeps Short take first.
Existing operations keep their profile and revision. A request without an
explicit new profile keeps the previous server selection. The server still
owns eligibility and canonical requests.

`src/server/tools/creator-profiles-happywan.ts` owns four HappyWan profiles.
Video passages must measure 2–45 s at 24–60 fps with a 100 MiB limit. Voice
input uses MP3 or WAV up to 15 MiB. The selected asset, real media facts and
accepted quote are rechecked before a paid start.

| Profile | Mode | Timing and sound |
| --- | --- | --- |
| `motion-happywan-reference-v1` | ref2v | Generate whole seconds rounded up, trim only the extra video tail, then keep the selected source sound or mute. |
| `product-video-happywan-v1` | v2v | Inherit the source duration and frame. Send no duration or aspect override. Preserve or mute source sound. |
| `lip-photo-happywan-v1` | ref2v | Round up for generation and mux the complete selected voice over the matching video interval. |
| `lip-video-happywan-v1` | v2v | Inherit the selected video timing. Require equal voice and picture lengths, with one frame of tolerance for explicit cuts. |

The estimate accounts for the generated duration and any charged video input.
For a 7.5 s movement, the reference method requests 8 s and delivers 7.5 s.
An edit instead uses 7.5 s of input and 7.5 s of output. `quote-creator.ts`
checks the engine, mode and durations before applying the existing scoped
creator policy. `creator-finalize.ts` validates the saved timing contract.
`tests/creator-tools-performance-postgres.test.ts` uses real reservations and
mock provider/probe boundaries. Local FFmpeg tests exercise the selected
media and long audio without charging a customer.

Product Photo Editor maps Balanced to direct Flare 2.5 and Fine detail to
direct Sunburst 2.5. Creative variation retains Nano Banana 2. Products with
their own 2.6 pricing policy remain independent. Saved operations, provenance
on filmed demonstrations and the dedicated Studio profiles keep their original
identities.

## Results and audio

An accepted provider job is not a finished tool result. Status passes through
generation, finalization and measured-output validation. Finalization has a
versioned lease so a stale worker cannot settle another worker's result.
Preserved audio is explicitly composed from the selected source; muted output is
explicit. AAC re-encoding is disclosed. No hidden loop, stretch or `-shortest`
repairs a duration mismatch. Selected source audio is never truncated.

Lip Sync defaults to Wan 3: `lip-photo-wan-v1` uses image/audio references and
`lip-video-wan-v1` uses a selected source video plus audio reference. The default
resolution is 480p, with 720p and 1080p available. Audio is measured MP3/WAV,
2–15 seconds and at most 15 MB. The video passage must cover the same selected
audio duration; explicit cuts can account for at most one video frame of rounding.
The interface shows selected audio, requested whole-second generation and final
duration before quotation. Wan generates `ceil(audioSeconds)`; only the extra
generated video tail may be trimmed before muxing the complete selected audio.
The immutable timing policy is validated against the profile, request and sources
at preparation, confirmation and finalization. Short or unexpected-duration
provider output fails instead of repeating, stretching or cutting the source.
Audio references guide the performance; matching duration alone does not certify
word-level articulation. Human review remains necessary for the public example.
Accepted legacy LTX operations retain their strict historical finalizer; stale
unaccepted LTX preparations cannot start a new attempt. The specialist LatentSync
profile remains separately gated.

Final outputs create distinct owned media assets with source and operation
lineage. Original provider outputs remain identifiable. Permanent finalization
failure settles the tool failure and exact wallet refund transactionally and
idempotently, while preserving the supplier job and cost evidence.

Stored `originalUrl` remains distinct from transient `readUrl` and
`thumbnailReadUrl`. Presentation renews private read access after ownership
resolution. Signing downtime does not turn a completed operation into a new
generation or refund. Private images and signed posters never enter the public
image optimizer.

## Subtitles

A document is normalized text with timed words, editable segments, style,
source fingerprint and a monotonically increasing revision. The source contains
an exact media reference, not a signed URL. A corrected segment loses word-level
alignment; unchanged aligned words may retain active-word presentation.
Text/timing/style edits, SRT and VTT export do not call the transcription provider.
Optimistic revision checks and request receipts make edits conflict-aware and
idempotent.

Scribe v2 uses its documented endpoint with an explicit language when supplied
and optional keyterms. The recorded list reference is USD 0.008/minute with a 30%
keyterms surcharge, checked 2026-10-19; this is not an account invoice claim.
The 2026-11-12 subtitle policy feeds the canonical pricing kernel with a 200%
markup (provider cost × 3 before rounding), preserving standard fractional-cent
and customer rounding. The four other creator products remain at 120%.
MP4 burn-in, including later text/style revisions, and sequence mix preparation
are included in the transcription price. Internal processing costs are absorbed;
a zero additional customer charge does not assert zero infrastructure cost.
The initial transcription quote exposes export as included. A later zero-price
export preparation still pins the exact document revision, validates owned source
identity, and requires confirmation before dispatching its durable worker.
Included exports have platform-funded jobs and create neither wallet receipts nor
purchase-ledger entries. Their failure creates no financial refund. Already accepted
paid exports retain their original charge and refund behavior; stale unaccepted
paid export quotes must be prepared again. General Studio timeline export pricing
is unchanged.

Current candidate examples from the native subtitle quote owner:

| Duration | Supplier LIST USD | Customer USD | Supplier LIST with keyterms USD | Customer with keyterms USD |
| --- | ---: | ---: | ---: | ---: |
| 10 s | 0.001333… | 0.01 | 0.001733… | 0.01 |
| 30 s | 0.004 | 0.01 | 0.0052 | 0.03 |
| 1 min | 0.008 | 0.03 | 0.0104 | 0.04 |
| 4 min | 0.032 | 0.10 | 0.0416 | 0.13 |
| 10 min | 0.08 | 0.24 | 0.104 | 0.31 |
| 30 min | 0.24 | 0.72 | 0.312 | 0.94 |

These use the recorded USD 0.008/minute LIST reference and its 30% keyterms
surcharge, not an account invoice. Exact fractional supplier cents enter the
unchanged standard kernel once: markup cents round upward, then the final total
rounds to the nearest cent. No CPU, worker, storage or other infrastructure cost
has been invented in this tariff. Commercial markup is not verified profit after
infrastructure. Corrections, SRT/VTT, sequence mix preparation and revision-bound
MP4 export remain included in the paid transcription price.

Old prepared transcription/mix snapshots must be re-prepared, including when the
rounded amount happens to remain equal: the policy identity is part of locked
revalidation. Already accepted operations, jobs, receipts and exact refunds keep
their stored policy and amount. This candidate makes no remote pricing write or
migration and does not enable execution gates.

Rendering uses the same subtitle overlay as preview, pins the saved document
revision, verifies the original fingerprint, preserves source timing and audio,
and publishes a distinct video asset. Standalone burn-in requires a video source.
An audio-only transcript can always be exported as SRT/VTT.

Transcription WAVs normalize the container origin while retaining delayed audio
and internal timestamp gaps as silence. Duration facts keep those presentation
offsets. For MOV/MP4, a separate metadata read caps edit-list spans by the media
track lengths, matching modern FFprobe and avoiding inflated durations in 4.0.2;
it does not disable edit lists during audio extraction or change source bytes.

The three presentation presets keep stable stored identities: `active-word`
(Pop), `clean` (Cinema) and `high-contrast` (Contrast). `presets.ts` and
`SubtitleStylePicker.client.tsx` share their localized choices; the actual
`SubtitleOverlay` owns preview and export. New documents default to Pop at 7%;
saved documents retain their recorded style. Edited text still falls back to
full-line captions instead of inventing word alignment.

Pop's accent is paint-only: changing the highlighted word must not add inline
width, shift glyphs or alter line wraps. Within an aligned caption, retain the
last spoken word's accent through gaps until the next recorded word onset. Keep
the saved segment boundaries exact and never highlight an upcoming word early.
This presentation rule is shared by preview and export; it does not rewrite
transcript timing or invent alignment for edited text.

Media duration uses presented audio/video stream ends when available, with a
container-duration fallback for unknown tracks. The renderer bounds its final
AAC mux to the saved source duration and keeps the strict output check; encoder
padding must not lengthen the result. The 44.1kHz regression and actual demo
cover a source ending between video frames.

The Subtitle marketing demonstration uses three real locally rendered MP4s of
one Wan 3 dialogue scene, with exact hashed assets and provenance under
`public/assets/tools/subtitle-demo`. Its local Whisper transcript is not Scribe
provider qualification. Playback is manual (`preload="none"`), uses the shared
public-video controls, and restores time/play state when changing styles. The
selected exported file is also the download. Final CTA links are shown in the
design view; route admission, navigation, sitemap and JSON-LD still retain their
release ownership. The presentation does not contain a coming-soon CTA.

Photo, Video and Motion presentation examples each show distinct recorded inputs
and provider results under `public/assets/tools/creator-results`, with responsive
image derivatives and manual original-video playback. Lip Sync uses a separate
portrait and an English female recording (10.370612 seconds), followed by the
user-reviewed Wan 3 result. The shared local finalizer trims the generated tail
and preserves the entire selected recording: measured video 10.4 seconds, audio
10.37 seconds. Source voice and result cannot play over one another. A local
signal-envelope check and matching transcripts establish retained dialogue timing;
they are not a general perceptual synchronization score. Exact generation attempts,
rejections, refunded format failure and user review are recorded in
`docs/engineering/evidence/creator-*-2026-10-19.json`. These real examples do not
activate public discovery or replace end-to-end release qualification.

Workers run in the existing media-worker ECS image with the explicit
`SUBTITLE_OPERATION_TARGET_ID` target. Launcher configuration is checked before
reservation. The image must contain this worker release, Chromium and FFmpeg;
shipping only the web deployment is insufficient. The existing Fal cron performs
bounded reconciliation and dispatch; it does not run a long renderer in an HTTP
request. Generic Fal polling, webhook completion and provisional expiry exclude
the specialized subtitle jobs.

The production worker also requires `FAL_KEY` through its existing execution
role's SSM access. Its storage identity writes only export and thumbnail prefixes:
set `VIDEO_RENDER_STORAGE_PREFIX=timeline-exports` in the worker definition to
map subtitle WAV, sequence-mix and MP4 uploads into the existing owned export
namespace. Do not set that override on the web runtime or broaden source-write
permissions. Pin the image by digest, retain its published source SHA, and update
the launcher's exact task-definition ARN allowlist for each new revision.
Health tasks must use an explicit nonexistent target, never claim arbitrary queued
work. Keep a compatible worker for accepted subtitle operations during rollback;
the previous timeline-only worker cannot resume them.

Provider submission is a single transport attempt. An ambiguous acknowledgment
is never resubmitted automatically. Subtitle acceptance left unknown for one hour
is refunded once by reconciliation; the audit is retained. The status exposes
attention-required and stops automatic client polling. Known request IDs are
observed without another purchase. Lease tokens fence worker completion and
refund transactions.

## Studio and saved documents

Final creator files preserve their own immutable asset identity and carry their
generation job as provenance. The existing Media reader therefore classifies
them as saved creations of the measured image/video kind; prepared reference
segments do not acquire that provenance. Do not attach the provider's
`sourceOutputId` to a finalized derivative. Result links open the saved Media
view with the matching `kind`; subtitle MP4 exports open Videos. The complete
app menu uses the same released-tool record as the catalogue and contextual
actions, with EN/FR/ES labels. The five interfaces inherit the shared app theme
and its persisted Menu → Appearance preference.

Creator result actions offer a connected Studio film picker with explicit add
or replace commands. Replacement preserves the selected clip timing, requires
enough source media and uses the existing revision/ownership/locked-track owner.
Clip identity, position, duration, track, transforms, audio mix and transitions
remain unchanged. Source-bound captions detach; historical montage provenance
remains immutable. Replacing back restores media/timing, while restoring detached
captions requires their original document revision explicitly.
It never starts paid generation. Product Video comparison uses manual synchronized
readers, with the selected source offset and refreshed private URLs.

Completed transcription operations return `result.documentId` and
`result.revision`. The transcription job and document have different IDs.
Web document GET, sidecar downloads, MCP document reads and text exports opt
into `document-or-job` lookup. The repository uses the stored
`(user_id, transcription_job_id)` mapping. It selects the exact owned document
first and then checks the requested revision. Callers must use the returned
canonical ID for edits, rendering and pinned Studio references. Those operations
retain exact lookup. Recovery needs no provider call or new charge.

The transcript library is `/app/library/subtitles`, with an account-filtered
cursor list and exact-revision edit/download links. Source removal does not erase
saved text. Studio uses the conversational shelf/timeline and reversible commands;
the retired canvas is not revived.

Clip-attached captions pin a document revision and project through trim, move and
split in source time. Current playback rate is exactly 1; unsupported speeds must
be rejected instead of pretending to have remapped them. Preview and export share
the projection and overlay. The source fingerprint is revalidated at attachment
and export.

Full-sequence transcription has a separate saved-revision mix operation. Its
quote exposes transcription and included mix preparation as separate line items;
only transcription contributes to the total. It does not consume Studio free quota. The mix source records sequence revision and audio-manifest hash.
Changing the underlying audio invalidates that binding. Studio MP4 export
availability remains an independent gate.

## Video Background Remover and photo cutouts

The public guide stays on the existing localized `/tools/background-removal`
URLs. Video is the default in the guide and the workspace. Both show an
interactive comparison, media switch and background choices before sign-in.
Guest settings carry only the media kind and export choices through login.
The photo form accepts a single owned JPEG, PNG or WebP. The video form also
accepts a public HTTPS URL and limits the measured clip to 60 seconds.

`BackgroundRemovalWorkspace.tsx` owns the session keyed by account. Source,
quote, submission and library actions have separate hooks. Display the server
total at import and on the confirmation button. Invalidate the previous quote
on file, export, audio or account changes. Uploading never starts a paid job.
Keep an already completed export available without another paid button for
the same settings. The local example does not call either paid endpoint.

- `POST /api/tools/quote` resolves the original as the authenticated owner.
  `background-removal-prepare.ts` uses bounded probing for video.
  `background-image-source.ts` reads the original dimensions, orientation
  and digest. Concurrent color previews may share a pending inspection for
  that exact account and input. Read URLs can rotate independently.
- `POST /api/tools/background-removal` checks rights, account and web pricing
  policy. It repeats source and price validation before charging. A changed
  source, export, owner or price requires another confirmation. The quote ID
  selects a single job. Transactional reservation, completion and compensation
  live in `background-removal-job-persistence.ts` and
  `background-removal-complete.ts`. Failed compensation leaves a pending job
  for reconciliation. Check the exact job, output and ledger before retrying.
- The default video price uses the queued Bria v3 rate of USD 0.05 per started
  second, the configured multiplier (default 2) and the existing product floor.
  Apply migration `115_background_removal_image.sql` before exposing photos.
  It seeds the independent `background-removal-image-v3` price at USD 0.05 per
  image and preserves administrator overrides on subsequent runs.
- The video export contract lives in `toolbox/quick-formats.ts`. Only WebM VP9
  offers transparency here. Its solid-color choice uses the same codec with a
  selected color. MP4, MOV, MKV and GIF require a solid background. GIF is
  silent. Verify the returned container, codec, alpha declaration, duration and
  sound before publishing. Retain the legacy ProRes cleanup rules.
- For a transparent WebM, create the still with the libvpx VP9 decoder and
  retain its alpha in a WebP thumbnail. A native VP9 decode or JPEG can
  show the original scene. Never substitute the provider's opaque poster.
  The original WebM is a compositing asset. Players ignoring alpha may
  show the underlying video, so explain this before confirmation.
  When viewing a transparent result, `useVp9AlphaPreview` checks the
  browser with a 597-byte silent sample, never the user's media. Only
  enable native playback if the transparent and opaque halves decode
  correctly. Otherwise keep the WebP still and the original download.
  A solid WebM, the source tab and the guest example skip this check.
- The photo result uses the Bria mask on the oriented original. Reject masks
  with mismatched dimensions or missing alpha, preserve source transparency and
  clear RGB under fully transparent pixels. Save only the processed PNG and
  its derived display assets. Use the resulting job output for library handoff.

The signed-out example under `public/assets/tools/cutout` uses a poster and a
manual two-second clip. `CutoutMotion.client.tsx` decodes three synchronized
854 × 480 bands (original, foreground and matte) from one muted display copy.
Only mount it on Play. The original demonstration and its masked photo are
separate from customer outputs. When changing the example, use a new
content-hashed path and recheck initial requests, first play, pause, replay
and removal on mode change in Chromium and WebKit.

Run `tests/background-removal-*.test.ts`, the toolbox quote and metadata
contracts and the tool journey tests. Use the disposable PostgreSQL 17 runner
for payment and billing product coverage. Check the three canonical guides,
their localized alternates, visible FAQ and JSON-LD after copy changes.

## Product presentation and workspace journeys

`CreatorWorkbench.client.tsx` owns the five creator-specific layouts and reuses
`HeaderBar`/`AppSidebar`; older `ToolWorkbench` readers keep their presentation.
DOM and responsive reading order are source, preview, then settings. Three visible
stages describe the current task, without implying that an unpaid step succeeded.
`creator-experience-copy.ts` owns task-specific roles, first-action instructions,
missing-input reasons and artistic inspiration labels in EN/FR/ES.

Creative intent precedes technical controls. Optional reference images and
advanced model/resolution fields use native disclosures. Source changes keep the
existing exact-reference/quote invalidation behavior. Completed operations select
the actual result; inspiration art disappears as soon as owned source media is
available. Source previews never convert private originals into public images.

`CreatorSegmentPreview.client.tsx` keeps the reference playable inside the passage
selector, independently of the main preview. Native video
and audio controls use exact owned read URLs with `preload="none"`. Playhead marks
update the existing segment draft and invalidate its quote; playback alone never
does. Passage playback seeks to the selected start, pauses at the end and stops
when its bounds or source change. Removing or collapsing the selector releases
its player. Numeric fields remain available for precise edits.

Subtitle editing groups transcript, save status, SRT/VTT downloads and the
included MP4 export. Source replacement and revision conflict behavior
remain with their existing controller. Native details, buttons and fields retain
keyboard focus, reduced-motion support and explicit disabled reasons.

Marketing uses a large artwork-led opening, concise input/action/result summary,
editable presentation examples, a Media/Studio continuation section, limitations
and FAQ. `CreatorMarketingLayout` loads the existing local Geist font. The public
release gate still owns availability, service schema and executable CTAs. Art
presence alone never opens a page, publishes a model or qualifies a provider.

## Verification and publication evidence

Behavioral tests exercise real source validation, segmented FFmpeg output,
PostgreSQL reservations/refunds/revisions, worker leases, subtitle rendering,
MCP transport and responsive interfaces. Provider transport doubles demonstrate
our state machine, not supplier quality or live availability.

The public visuals and app inspiration states use authored Image Gen artwork
under `public/assets/tools/creator-art/`, with per-asset provenance and responsive
640/960/1536 WebP variants. `CreatorArtwork` owns their fixed 3:2 geometry. Only
the first visible artwork is eager; later demonstrations are lazy. These images
are labelled presentation art, never before/after provider samples. They are not
selectable owned inputs and never replace an operation output. No paid provider call, invoice reconciliation or host-selection
claim follows from an offline test. Before publication, retain the exact approved
canary quotes, input/output identities, measured duration/audio results and
human fidelity review for each profile. Record actual MCP host/version separately
from descriptor tests.

Run focused `creator-*`, `subtitles-*` and relevant existing Toolbox/Studio tests,
`pnpm mcp:client:check`, frontend lint, exposure lint and `git diff --check`.
The new runtime, migration and pricing owners select all required Quality CI lanes.
Use the normal GitHub delivery and domain-alignment procedure; never deploy the
shared Desktop checkout.

## Video blur correction

The shared marketing page explains optical defocus and motion blur and links to
both tools. Focus Fix uses the same workspace shell as Upscale and accepts one
owned photo or video. The video mode reuses the reference timeline to select an
explicit 1–30 second passage before the quote. It uses Proteus `prob-4` with
`Normal` or `Strong` Focus Fix. The photo mode uses Topaz Lens Blur V2 via fal
and returns a PNG at the source dimensions. Motion blur still uses its own
finishing profile. `VideoFocusIllustration` reuses the same responsive WebP
for both halves and labels the simulated blur. `ToolImageComparison` owns
the range input, clip and draggable handle shared with `CutoutIllustration`.
It never imports private media. The workbench compares the original and the
saved result, using the selected source times for video and a draggable
divider for photos.

The public Focus Fix, Lip Sync and Subtitles guides share
`CREATOR_HERO_SIZES` in `CreatorArtwork.tsx`. A 12px scrollbar moves a
768px WebKit viewport across the 760px layout breakpoint after the preload
scanner has made its choice. A continuous length based on viewport units
gives both passes the same source. The hint covers the larger layout in
that narrow interval and returns to a smaller two-column slot at tablet
widths. `tests/creator-marketing-browser.test.ts` exercises the 768px and
820px requests at both pixel densities, the disclosure and the full slider
range. When changing the grids, check the selected URL and transferred bytes.
A browser can report two entries for a preload used from cache.

The specialist uses the documented Topaz Video Express API. After the wallet
quote is claimed, it sends one request with a short-lived URL for the prepared
owned video. The creator worker observes that request, saves its video and
remuxes the selected source sound when present. A result with unexpected
resolution, frame rate or duration fails finalization. A lost acknowledgement
never starts a replacement render. The web and MCP paths reuse the same scoped
creator operation, and MCP purchase remains subject to its own capability gate.

Apply `110_creator_video_focus_fix.sql` before enabling the tool. Confirm that
the Topaz agreement covers live processing for MaxVideoAI customers, as required
by [Topaz's API license](https://docs.topazlabs.com/sales-account-licensing/end-user-license-agreements). Set `TOPAZ_API_KEY` on
the server for the direct API. Configure the account's cost per Topaz credit in USD cents with
`CREATOR_FOCUS_FIX_CREDIT_COST_CENTS`. The video supplier estimate uses the
measured frame count, source dimensions, a bounded output bitrate and Topaz's
published Proteus credit formula. The customer quote uses Upscale Video's
default 4× multiplier and the focus-specific supplier estimate. The photo
quote uses fal's published Lens Blur V2 pricing of $0.08 per started 24 MP and
the creator photo policy. Photo readiness requires the server-side fal key and
the separate `CREATOR_PHOTO_FOCUS_FIX_ENABLED=1` gate. Record
the direct Topaz video and audio data transfer in the subprocessor inventory
before introducing it to customers.
Set `CREATOR_FOCUS_FIX_PILOT_USER_ID` to the verified account ID of the internal
operator for a private production test on MaxVideoAI-owned media. This takes
precedence over the public flag. The signed-in workbench, quote, confirmation and
provider submission all use the same account restriction. Public capability
discovery reports the video profile as closed during the pilot.

Capture an owned before/after and confirm supplier spend, cadence, sound and
wallet settlement before enabling `CREATOR_FOCUS_FIX_ENABLED=1` for customers.
Remove the pilot ID only after completing the public rollout requirements. For photo,
verify the Lens Blur V2 output dimensions, focus improvement, price and receipt
on a representative owned photo before opening the photo gate.
