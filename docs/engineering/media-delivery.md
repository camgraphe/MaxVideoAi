# Media Delivery Guide

Read this guide when changing image/video presentation, poster URLs, generated media, thumbnail repairs, or public model examples. Keep model identity in `frontend/config/model-registry.json`; media delivery is not another model registry.

For authenticated organization, collection, Trash and identity ownership, read
[media-library.md](media-library.md).

For sharing generated videos or public examples, also read `docs/engineering/video-sharing.md`.

For Academy lesson posters, screenshots, captions and manual playback, see [academy.md](academy.md).

## Public link previews

Open Graph and Twitter use the same image selected by the route metadata.
`frontend/config/social-preview-images.json` registers the reviewed edition and
model cards. `frontend/lib/seo/social-preview-images.ts` resolves the localized
page captures, language-independent model artwork, localized archive notices
and fallback brand mark. Keep these assets separate from the original hero,
gallery, download and structured-data media. An unregistered model continues
to use its authored SEO or engine artwork.

The 27 November 2026 edition comes from production revision
`0ce28aa9d8b67005b224572d669c8f3b60da81c2`. Page and archive captures
use the public English, French and Spanish routes. Each of the 32 model cards
uses the actual opening image of that model's public detail page. The finished
1200 × 630 JPEGs under `frontend/public/og/2026-11-27` are the approved masters.

For a refresh, capture the public page while signed out. Dismiss consent with
the visible reject action. Wait for fonts and visible media to decode, check
that dialogs are closed, and inspect the final crop in each language. Review
the candidate beside the currently advertised image before switching metadata.
Give changed images a new URL. The legacy screenshot redirects in
`frontend/next.config.js` keep previously shared image links working. Run
`tests/social-visual-assets.test.ts` and verify the rendered tags and actual image
responses in Preview.

The 12 December cinema home edition lives in `frontend/public/og/2026-12-12`.
The English, French and Spanish JPEGs are signed-out captures of the protected
cinema build at `8dda389630387fe9746cd795d3c716dd448a8d70`. Use a 960 × 504
CSS viewport at 1.25 device scale with reduced motion. The first shot of The
Leap should be visible with both calls to action and without the price strip.
The cinema hero switch selects this edition with a localized alternative text
for Open Graph. Turning off that hero restores the November asset and title.
Keep the November files and their historical redirects intact.

## Browser video uploads

Every browser video import uses `frontend/lib/client-video-upload.ts` and its
`uploadVideoFile` entry point, including Studio drops and reference/timeline
pickers, the media library, generation references, Kling elements, audio source
videos, Creator/finishing tools, upscale and background removal. This owner sends
files larger than 4 MiB through the existing multipart relay with 3.5 MiB parts;
posting the whole video to a function would hit Vercel's 4.5 MB body limit.
Small uploads retain the single-request path inside that same owner. This changes
transport, not `ASSET_MAX_VIDEO_MB` or the server's verified media policy.

Pass an abortable request for controls that can close or change selection, and a
separate cleanup request that survives cancellation. Account-scoped imports must
bind every part and cleanup request to their initiating account. Preserve the
returned canonical asset identity, measured media facts and original file name;
only attach or refresh the library after completion. Image and audio transports
keep their own owners. `tests/video-upload-direct.test.ts` guards this shared
boundary, with behavioral coverage for large MOVs in Studio, library and
background-removal tests.

The upload probe in `server/media/detect-has-audio.ts` reports display-oriented
video dimensions: display-matrix rotation takes precedence over legacy rotate
tags, and quarter turns swap width/height. This fixes portrait phone files whose
encoded pixels are landscape. Original bytes are not rotated, transcoded or
trimmed. The shared facts reach library readers and source-inheriting models.
Existing stored metadata is not repaired on reads; older assets need a verified
re-import or a separately bounded metadata repair after deployment.

## Marketing-copy delivery

Marketing-copy delivery and the public-rendition CLI share the bounded HTTP verifier in `server/media/public-http-readiness.ts`. The CLI retains its allowed-source and MP4-prefix checks; copies additionally compare source prefix/suffix bytes. This shared verification does not alter original/download URLs, playback policy or the browser rendition projection. See `marketing-media.md` for the independent-publication and catalog/reuse read boundaries.

## Generated Omni outputs

Generated Omni outputs are selected only from `model_output` steps; the
Interactions GET response also contains `user_input` media. Never publish that
echoed source as a completed render. For an explicit `has_audio=false` request,
the poller passes the downloaded generated output through
`server/media/generated-video-audio.ts` before durable storage. This copies video
packets into an MP4 without audio, using the bundled executable and a 30-second
deadline, and removes temporary files on success or failure. Audio-on/unspecified
outputs retain their original bytes. A preparation failure follows the existing
output-copy retry path and must not publish the audible file. This is delivery
preparation, not a provider audio-disable parameter or an audio price discount.
`tests/generated-video-audio-media.test.ts` checks real audio removal, unchanged
video packet hashes, geometry and timing; the Omni runtime test covers completion
and failure ordering. Phone originals and public display derivatives are untouched.

## Authenticated original downloads

`GET /api/download` authenticates before network work and serves exact original
URLs, including their signed query. `server/media-download.ts` streams the body
with backpressure, a 1 GiB byte ceiling and a 120-second total deadline including
DNS/redirect work; upstream idle timeout remains 30 seconds. Client disconnect,
consumer cancellation, oversize and incomplete responses close the upstream.
Failures after headers have been sent terminate the stream rather than reporting
a successfully completed truncated file. No complete video buffer is retained.

The shared `server/public-media-transport.ts` permits HTTPS on port 443, refuses
embedded credentials/fragments/localhost and non-public resolved addresses,
checks all DNS answers, pins the validated address at socket creation and
revalidates at most three redirects by default. A caller may explicitly select `redirect: error`; FLUX paired-cache availability uses that option with its own DNS-through-body deadline. It sends no user cookie or Authorization
header upstream. Existing MCP and tool media imports reuse this connection
boundary with their own buffered MIME/byte policies. Signed URLs and original
bytes are never replaced by display derivatives; HTTP-only and private-network
sources are deliberately refused. This network gate does not create a new media
ownership grant or issue a storage signature. Logs must not expose signed URLs.

`tests/download-route-security.test.ts` executes the route with synthetic auth
and DNS/socket boundaries, covering public signed media, private/mixed answers,
redirect pivots/loops, byte bounds, truncation, streaming cancellation and late
DNS answers. The existing reference-import suite protects shared compatibility.

Reference selection search currently filters loaded pages. The shared
`ReferenceLibraryPicker` keeps pagination available while searching and explains
in EN/FR/ES that loading more extends the search. It must not conceal later
pages or clear the query to load them. This does not claim server-wide search;
the paginated readers retain their account/type/source scopes.

Reference and Audio video selectors keep a stable 4:3 cover, with stored video
posters contained in full rather than cropped. Posters are absolutely bounded by
that cover so intrinsic portrait dimensions cannot enlarge or offset WebKit's grid
track. This is display-only: keep lazy loading, signed thumbnail access and the
canonical original selection; never fetch the original video to fill a card.
`tests/reference-picker-portrait-browser.test.ts` covers Chromium/WebKit, mobile
and desktop, portrait/landscape/square posters and missing source dimensions.

## Portrait backdrops on examples pages

`ExamplesMainVideoFeature` keeps its blurred portrait backdrop on the same responsive
Next Image source as `ExamplesHeroVideo`. Both use `EXAMPLES_HERO_POSTER_SIZES` from
`components/examples/hero-poster.ts`; only the foreground poster has high priority.
The backdrop must not request the original through a CSS `background-image`: that
extra request was the LCP bottleneck in the D91 mobile production-build fixture.
The original video/source identity, main poster geometry and manual mobile playback
remain unchanged. Verify matching `currentSrc` and one network transfer for both
images when changing either side; `tests/examples-acquisition-journey.test.ts`
covers the server-rendered URL selection contract.

## Comparison detail galleries

The comparison hub prefers reviewed model artwork. For uncovered variants, `compare-hub-examples.ts` selects curated public watch IDs in one `getSeoVideosByIds` batch. Check the original version before adding an ID, especially when a slug spans releases. Only exact normalized engines with eligible public playback and unsigned CDN posters reach the picker and use-case cards. Without a verified match or a working reader the model icon remains available. These illustrations are independent examples, separate from same-prompt evidence.

The hub’s version and use-case artwork uses lazy responsive images inside fixed-size
layers. Only the decorative layers defer rendering. Keep the questions, directory
links and native disclosure in the initial HTML. Keep the opening picker independent
of these layers. Verify the initial image requests and scroll the rails before
checking the loaded artwork on narrow and wide screens.

Comparison detail pages load optional public `examples-<modelSlug>` playlists through the route-local `compare-gallery-loader.ts`. Legacy playlists use the same completed and playable source filter as the public example detail endpoint before applying the limit. `compare-gallery-data.ts` rechecks exact normalized model identity, public watch access, usable poster and original URLs, deduplication and a default three-item limit. The comparison loader can select a fourth eligible poster per model from that same result set, preferring the first remaining 9:16 example for the tall crop. Only the first three enter the opening strip and modal. The score section links the fourth poster directly to its watch page, falling back to the second or first eligible example. The lazy framing simulator uses an independent illustration and does not represent a model output or format availability. Prelaunch models skip media lookup. Missing media leaves the rest of the comparison usable. The historical same-prompt showdown keeps its own configuration.

`CompareGalleryCard.client.tsx` owns card intent and visibility and delegates incidental previews to `useExampleCardPlayback`. Preserve the responsive lazy covers, image quality and fixed geometry. Each card renders a native watch link. When both galleries have media, `CompareModelGalleries` renders the two first covers on the server. Only the first left poster gets priority. The two sets of thumbnails keep their original watch anchors. Selecting another thumbnail replaces just its side’s cover. Activating that cover or the selected thumbnail opens the shared `ExampleReader` on demand and suspends the gallery's previews. If either gallery is empty, the text heading, selectors and available clips remain, with single-click reader activation. Signed and protected posters bypass public optimization.

Keep a single comparison H1 in either layout. Model links use localized model routes. The optional same-prompt jump requires an actual case. Keep editorial summaries, decision links, benchmark disclosures and related comparisons in the server HTML.

`CompareGalleryReader.client.tsx` passes the two displayed strips to `useGalleryReader` as a single bounded list, in document order. Previous and Next replace the reader's history entry at the comparison URL. Close, Escape and Back restore the comparison and the shared modal restores focus. Modified clicks follow the standalone watch link.

The comparison reader starts at Original quality with `preload="none"` and reports the comparison play event for the selected model. The comparison URL keeps that event attributable to its original page. It uses the public example detail endpoint for the prompt, settings, sharing and current quotes. Watch routes own canonical resolution and SEO eligibility. Label these clips as independent examples with their original models.

On the protected HappyWan Preview, the comparison already has the selected
clip's same-origin poster and original. Its modal uses these fields directly
through the shared player. Opening it makes no separate detail or watch-page
request. The existing private media proxy keeps `private, no-store` and byte
range playback. Modified clicks still follow the protected watch link.

## Model detail examples

Model routes retain playlist curation, public validation and the shared
`projectModelPageGallery` ordering policy. Their own examples view model and
`ModelDefaultExamplesSection` / `ModelDecisionExamplesGallery` do not consume card
prices, so the route does not quote those media batches. The pure `toGalleryCard`
still accepts supplied current prices, and the shared `ExampleGalleryCard` keeps
its price display for other readers. Visible model specs, decision scenarios and
the current visible/JSON-LD offer retain their canonical pricing owners.
`tests/model-unused-example-pricing.test.ts` executes the real gallery callback
and checks localized video/image consumers with and without card price labels.

The public model route rechecks playlist media membership with `getPublicVideoIds`
in the server videos owner, projecting only IDs with the same public visibility and
nullable-indexable predicate as `getPublicVideosByIds`. It still builds cards from
the original playlist records and hydrates missing featured/preferred records with
the full reader. The shared projection's optional ID reader leaves transaction-bound
admin previews on their existing full-reader fallback; no fresh validation is cached
or replaced by playlist membership. Source/deletion eligibility remains owned by its
existing readers. `tests/public-video-presence-postgres.test.ts` guards this parity.

When a HappyWan model page has no further examples after its featured proofs,
the cinematic rail reads up to three examples of the sibling from the existing
family playlist. Cards name the generating model and keep the original watch link.
The Train and registered hero proofs retain their own placements. The Preview
uses the gated family selection and its same-origin watch and poster paths.
Published candidates enter through the normal family playlist and visibility check.
The below-fold rail streams independently of the hero and keeps the family link
available while loading.

Cinematic Prompt Lab video cards resolve their authored references through the
same reviewed cinematic asset or capability result as the rest of the model
page. The matched result provides the poster, playback URL and exact prompt.
Unavailable proof is omitted. The cards use the shared manual player with
lazy posters and no video preload. Preview-only results retain their protected
media routes.

The active model input owner starts the canonical unit/spec price projection as
soon as the same request's engine override resolves. That read is its only
asynchronous dependency; gallery, score and spec reads continue independently.
Each input and projection starts once, with the existing one image/two video
quote workers. Hero and gallery selection still consume the complete input
result. Model-only diagnostic completion observes all started siblings before
emitting one timing record; an original loader error rejects the public result
promptly even while another read remains pending. Observers retain late errors
without supplying successful fallbacks. The new `model-pricing` phase measures
the projection, so model `dataDurationMs` now includes work absent from older
records; those historical aggregate durations are not directly comparable.
`tests/model-page-input-overlap.test.ts` covers this dependency and error boundary.

The 2026-10-09 controlled owner check used a 240 ms gallery, 40 ms override and
8 ms per-quote fixture. Across an ABBA sequence, median route-owner duration
changed 296.05→241.80 ms for Veo 3.1 and 402.67→241.42 ms for GPT Image 2, with
identical output and quote counts. An override-limited control showed no
meaningful gain. Exact route/layout/metadata/quote parity covers EN/FR/ES,
including partial and unavailable prices. These are local scheduling
measurements, not HTTP/browser LCP or field CWV gains. Evidence is under
`.reports/cwv-next-phase-2026-10-09/model/`; retain separate browser and deployed
delivery verification before making a user-visible performance claim.

## Paginated discovery gallery

Examples routes read24 items per logical page from the SQL catalog; all24 watch links and posters are rendered on the server. Four optional opening videos belong to the same page and are never reinserted on page2. `examples-discovery-layout.ts` chooses compatible opening formats from the current page only; CSS owns geometry and native continuation ratios. Measured media dimensions take priority over declared ratios. Only the two side previews are cropped. Empty managed destinations stay empty and out-of-range URLs redirect to the last valid page.

Catalog media hydration first materializes the selected raw rows in the
`selected_media` CTE in `videos-catalog-page.ts`. Without this boundary, PostgreSQL
can pull the marketing overlay's union into the outer join and evaluate
media/settings and output-dimension projections for unrelated jobs before
filtering to the page. The overlay joins this selection once, so ready publication
records are decoded once rather than again for every selected card. Membership
and the overlay can still scan unselected records; only the subsequent media
projection is bounded to the selected page. Its correlated `OFFSET 0` fence also
keeps each dimension/settings calculation behind its selected-ID filter instead
of recalculating the entire selected page for each result row.
Keep counts, membership and hydration in the same read-only statement; returning
24 rows alone does not prove that only 24 media were projected.
`tests/examples-catalog-pagination-postgres.test.ts` checks actual dimension
lookup executions and publication decodes with the marketing overlay enabled for
one-item and 24-item page-sized reads. It also retains ordering, pagination and source-deletion
coverage. Database execution reductions are not a measured browser LCP gain.

The protected HappyWan review derives its total and pagination from the complete
private family playlist on the isolated Preview branch. The media endpoint looks
up its exact review ID inside that playlist. An owned native Fal output joins
the family review after a measured original, matched poster and loop, and an
editorial label are available. The watch page and overlay share the reader
projection. Exact recorded prompts and settings come from the playlist member.
Typed references must still match a ready asset owned by the account and are
served under the same protected, same-origin media route. Text draft reuse
requires an authenticated Workspace request and an explicit text remix.

Family metadata uses route-local `selectFamilyMetadataVideo` to read the first
playlist item through `listExampleFamilyPage`, independently of URL sort/page.
An empty result stops there. A nonempty result without a playable original retries
the existing 60-item selection window, preserving SQL normalization and local
snapshot compatibility. A playable item without a thumbnail keeps the brand OG
image; later posters do not replace it. Both reads propagate their original errors.
The rare retry adds a catalog read and can observe a later concurrent update.
The 24-card gallery, other 60-item selectors and cache policy retain their owners.

The opening card owns the one prioritized responsive poster. No separate route hero or competing image preload is rendered. `useGalleryPreviewBudget` allows three visible short previews on desktop or one on mobile, prioritizes hover/focus intent, and supports global pause. Cards delegate playback preferences, visibility, rejection and telemetry to `useExampleCardPlayback`; absent short previews remain posters until manual playback. No original-video fallback is used for incidental gallery animation. The reader suspends this budget while open. The remaining grid follows the guide directly with a 16px gap, without a continuation heading. Family introductions, complete authored guidance, model links and FAQ remain visible and server-rendered below pagination; do not truncate their source text in route data. Canonical, hreflang and existing JSON-LD ownership stay with the route. Test initial loading and first Play separately; this structure alone does not establish a Core Web Vitals gain.

A compact, full-width guide follows all four opening cards in reading order. It tells visitors to open any video for its prompt, settings and current price, and offers a generic app entry point without implying that it will reuse the lead video's prompt. The full prompt, original settings and qualified current estimates remain available in the reader and canonical watch page. Gallery cards receive exact/reference/unavailable current prices from the request-local canonical quote owner through `current-examples-gallery-data.ts`; the pure gallery builder formats the supplied map. Unavailable prices are omitted. Never display a historic charge as a current public price; stored billing history remains unchanged. Per-video reuse links still follow the source engine's app availability rule in the reader.

Each gallery card also renders its bounded `sourcePromptExcerpt` as visible text
inside its native watch link. The route and anonymous examples API derive it from
the public original excerpt or prompt, in every locale; a translated model caption
is not a prompt and a missing source stays absent. Keep full prompts out of the
gallery payload and in the on-demand reader/watch page. The overlay retains the
existing poster geometry and uses at most two lines, one on narrow cards.
Omit the decorative hover/focus action label on cards up to 280px wide so it does
not push the model or price outside the frame during keyboard navigation. The
named native link and opening guide keep the action explicit.
On the two mobile opening side cards at widths up to 200px, omit the visual
excerpt so the original model/settings and reserved price remain readable; the
compact 10px bold model label must fit long names even with fallback fonts. The
named watch link still opens that video's full prompt. Keep the opening and the
remaining video grid consecutive: do not insert duplicated prompt excerpts or
editorial cards between them. Compact version links belong below the complete
gallery and pagination, alongside the family guidance, and explicitly open a video
with its full prompt, without repeating excerpts or settings. First-page family
reads opt into `includeVersionSamples`: the existing catalogue SQL returns one
prompt-bearing public video ID per engine across the complete effective family
membership, including versions beyond the first 24 cards. The optional projection
contains only engine/video IDs, appears on the first result row and hydrates no
additional media. Preserve the exact same curation precedence, exclusions and
public/live-output predicates; neither a registry entry nor an unrelated public
video establishes family membership. Metadata and other readers do not opt in.
`buildExamplesVersionLinks` intersects these samples with published family models
and normalizes historical input aliases; `examples.current` separates current and
earlier versions without borrowing lifecycle or generation availability. A newly
published model with no public prompt-bearing example gets no invented watch link.

Wan, Kling, LTX, MiniMax/Hailuo and Seedance use `family-overview.ts` for concise,
enduring family headings and introductions through their localized descriptors.
Detailed version-specific advice and historical FAQ stay authored. New releases
add real version links without replacing the family URL or relabeling old videos.
`examples-version-continuity`, `examples-catalog-pagination-postgres`,
`examples-version-prompt-links` and `examples-gallery-opening` cover these boundaries.

## Public example comparison handoff

`frontend/lib/example-recreation.ts` owns the explicit text-only comparison URL and its scalar settings contract. Prices never travel as trusted URL inputs. `remix=1` requires engine, mode, duration, resolution, aspect and audio; unsupported settings are rejected rather than silently replaced with another quote scenario. `workspace-example-recreation.ts` checks the actual workspace engine capabilities and form coercion before producing the snapshot. `workspace-example-resolution.ts` maps equivalent public resolution labels to native capability tokens; incompatible coupled LTX Fast duration/resolution/fps settings are refused before hydration. The ordinary public snapshot projection lives in `workspace-shared-video-snapshot.ts`.

`useWorkspaceVideoSettings` captures this intent before removing `from`. After the public video loads, it applies the selected model and full prompt once and skips private/original-job hydration for this comparison. Reference inputs from the source and the visitor's previous form are not carried into this explicitly text-only mode. Ordinary example links retain their existing recreation flow; their derived snapshot now includes public audio and a conventional resolution only when measured dimensions support it. Saved job snapshots remain authoritative on the ordinary path.

The comparison UI shows three distinct executable model proposals, each with its own duration, resolution, aspect and audio. `server/example-comparison-quotes.ts` ranks configurations by duration distance first, then aspect, resolution and audio; exact configurations win. Explicitly highlight every adapted setting. Unknown source settings stay unknown; label those quotes as proposed configurations. Validate each proposal with the workspace handoff owner before quoting it once through the canonical public price owner. Retain historical billing separately without displaying it as the public price, and confirm the final quote in the app before generation. A genuine quote-service failure may leave fewer proposals; never fabricate prices to fill a slot. Preserve the full request through the existing login redirect owner. Tests: `example-recreation`, `workspace-example-recreation-dom`, `workspace-video-settings`, `workspace-shared-video-load-dom`.

## Existing ownership

The homepage example loader owns selection, curation and promotion media, with no
card quote projection: `HomeCreativeWorlds` / `HomeModelDiscovery` do not display
those card prices. Current hero prices and the
guided price demonstration retain their separate canonical reads in
`home-page-data.ts`. The pure `assembleHomepageExampleCards` still accepts supplied
current prices for its explicit callers. `tests/home-unused-example-pricing.test.ts`
checks the real loader and localized rendered consumers; the PostgreSQL curation
fixture preserves the separate selection and SQL-read contract.

The five approved hero items use curated media and exact-locale `imageAlt` fields
in `home.redesign.hero.mockup.engineRecommendations`. Gallery candidates do not
describe those different sources. MiniMax's scene description stays unchanged;
the other four descriptions state the approved model, duration and image-to-video
mode where applicable without inferring a scene from an unrelated gallery image.
Programmed slots still determine the item IDs consumed by playback, and current
hero prices retain their canonical quote read.

`prepareHomePageData` starts all five retained reads once. The initial hero awaits
slots and scores. Canonical hero prices stream into quote-only Suspense slots inside
the existing player; demonstration pricing has its own section boundary. Pending
quotes show a loading label and an em dash, never a numeric estimate. The pending
demonstration reserves its normal surface and disables its controls until exact
server prices arrive. Only four display fields (label, amount, scenario and optional
rate) cross each hero quote boundary; never serialize the whole video item again.
The pending demo derives its three fixed scenario labels locally and does not
receive the engine/workspace props until the canonical prices resolve. If current
quotes are unavailable, retain the reserved walkthrough and show a localized
unavailable status with disabled controls. Discovery awaits the gallery beneath its own Suspense boundary. The four authored CreativeFilms remain
outside that boundary. Its fallback uses the same six authored fallback cards and
reader geometry, with real model/example links; final cards retain the existing
curation, promotion and SQL-read policy. Do not stream a replacement hero or entire
CreativeWorlds section, which could remount an already playing video.

The one bounded timing record waits for every started read to settle, including
when a critical read fails early. Immediate observers prevent unhandled rejections
without converting any returned promise into a successful fallback. The complete
`loadHomePageData` API remains available and propagates the original loader error.
The route's ordinary listing failures retain the existing gallery fallbacks.
Unexpected gallery or pricing failures after shell emission reject their boundary;
React/Next handles that error and may retain its server fallback until error/retry
handling, rather than silently treating fallback cards as final data. Once a shell
has been sent, its HTTP status cannot be replaced by a later gallery error.

`tests/home-streaming.test.ts` uses the React renderer bundled with Next and real
homepage owners to hold gallery and canonical price reads, check early critical
poster/films/JSON-LD, and compare final EN/FR/ES discovery and exact pricing markup. This proves the server composition
boundary. Home entries retain `revalidate = 60`, which alone does not establish
static versus dynamic delivery or cache buffering.

Local production-build verification on 2026-10-09 marks home as dynamic (`ƒ`).
With the same disposable PostgreSQL gallery table held, the reference sent no
bytes or critical poster during a 2,200 ms observation; the candidate delivered
hero HTML at about 87 ms while gallery data remained blocked. Early Play at
EN/390 px retained the same playing video through discovery reveal, advancing
from 0.87 s to 5.13 s. FR/390 px and ES/1440 px reveal checks retained the hero
and all four film nodes; measured section/card box deltas and reveal-only CLS
were zero. Evidence lives under `.reports/cwv-large-phase-2026-10-09/`, including
`candidate-held-active.json`, `baseline-held-active.json` and
`held-gallery-summary.json`. These controlled local checks prove the HTTP
boundary and reveal continuity. They do not establish CDN HIT behavior, a field
LCP reduction or a CrUX gain; retain comparable browser and deployed cache
verification for future performance claims.

The comparable six-run ABBAAB browser check used the same builds and PostgreSQL
fixture with 4× CPU throttling, 40 ms latency and 1.6 Mbit/s bandwidth. Encoded
HTML increased from 57,538 to 63,663 bytes (+6,125 bytes, +10.6%) because both
fallback and final discovery markup are sent; JavaScript increased from 215,470
to 215,567 bytes (+97 bytes). Median LCP was 848 ms versus 840 ms, with overlapping
run ranges, and all six runs had zero CLS. This does not establish a significant
LCP gain. The additional HTML is an explicit accepted cost of removing the proven
gallery wait from critical hero delivery, and remains part of future comparisons.

Homepage mobile composition puts the main video before the comparison and assistant
links. When its thumbnail strip becomes visible, the first thumbnail reuses
`HOME_LCP_MOBILE_DELIVERY_SRC`, already loaded by the critical poster; do not request
the larger desktop asset for that mobile thumbnail. Its observer, lazy scheduling,
fixed geometry and exact original/derivative playback policy remain independent.
`HomeHeroSecondaryLinks` owns comparison and guarantees after the player in mobile
document order; assistant access lives in the following app section. Keep secondary
actions outside the main intro.

Automatic hero transitions retain the previous decoded frame on a local canvas (at most 1280 px wide) until the new video presents a frame. The canvas is never exported or read back, and no next-video prefetch is added. Explicit selection and terminal failure restore the ordinary poster path. Keep current-node/generation guards around frame callbacks.

`useHeroVideoPlayback` advances the selected model on the current video’s natural
`ended` event and wraps after the last playable item. Do not add native `loop` or a
timer: the selected model, price and links must follow the playing source. Automatic
transitions preserve the sound preference, respect user pause and visibility, and
load only the next selected source through the shared playback policy. Late end
events from replaced videos are ignored. Desktop starts at visible idle. The
classic `HeroVideoShowcase` still requires a tap on mobile.

The cinema homepage `HeroPlayer` opts into muted, inline mobile autoplay for its
single film. Request the mobile MP4 only after window load (or an already complete
document), a settled critical poster, and a visible player and tab. A tap may start
earlier. Stream the film and keep the poster until the first `playing` event.
Reduced motion and Save-Data keep the manual start. A denied
play request leaves the poster and Play button available until a tap. Reuse the
same video in the tap handler. Keep the hero text and both action links above the
film through playback, chapter changes and pause. The remaining image area is
part of the existing play/pause button. Cover these paths in
`tests/home-cinema-chapters.test.ts` and `tests/home-cinema-interactions.test.ts`.

The critical homepage poster's authored identity and geometry stay in
`home-lcp-image.ts`. `pnpm --prefix frontend media:home-posters:prepare` copies those
two approved WebP files without re-encoding to `public/hero/prepared/<sha256>.webp`
and generates `config/home-posters.generated.json`. Do not hand-edit the projection
or overwrite an existing hash URL. `home-lcp-delivery.ts` exposes only display URLs;
`HomeLcpPoster` and its corresponding thumbnails reuse the same responsive file.
Only this verified hash namespace receives year-long immutable browser caching.
Authored files, originals, other posters and page cache policies are unchanged.

Run `pnpm --prefix frontend media:home-posters:check` after changing either critical
source. The same read-only check runs in `prebuild`: source hashes, manifest, copied
bytes and every retained prepared filename must agree. Preparation keeps older hash
files because cached HTML may still reference them. Updating a critical source means
preparing a new URL, never replacing bytes under a cached URL. Check cold and warm
mobile rendering when changing the hero's visibility: moving the image above the fold
can make it the LCP element even when its weight is unchanged.

| Area | Owner |
| --- | --- |
| Homepage presentation | `frontend/components/marketing/home/HeroVideoShowcase.tsx` |
| Homepage playback lifecycle | `frontend/components/marketing/home/useHeroVideoPlayback.ts` |
| Critical homepage poster | `HomeLcpPoster.tsx` and `home-lcp-image.ts` in the same directory |
| Example gallery presentation / incidental playback | `frontend/components/examples/ExampleGalleryCard.tsx` / `useExampleCardPlayback.ts` |
| Example hero playback | `frontend/components/examples/ExamplesHeroVideo.client.tsx` |
| Model hero playback | `frontend/components/marketing/ModelHeroMedia.client.tsx` |
| Shared public playback policy and observations | `frontend/lib/public-video-playback.ts` |
| Shared browser attempt/fallback lifecycle | `frontend/components/media/usePublicVideoPlayback.ts` |
| App curated demonstration cards / selected preview | `frontend/components/media/AppDemoCardMedia.client.tsx` / `AppDemoVideo.client.tsx` |
| Manual watch/comparison controls | `frontend/components/media/usePublicVideoControls.ts` |
| Watch / native comparison presentation | `frontend/components/watch/WatchVideoPlayer.tsx` / `frontend/components/media/PublicVideoPlayer.client.tsx` |
| Optimized poster URLs | `frontend/lib/media-helpers.ts` and `frontend/config/image-optimizer.json` |
| Angle public orbit display and responsive preparation | `frontend/src/components/tools/angle/landing/AngleOrbitStudio.client.tsx` |
| Generated image thumbnails | `frontend/server/image-thumbnails.ts` |
| Uploaded image/video thumbnails | `frontend/server/upload-thumbnails.ts` |
| Small video previews | `frontend/server/video-preview.ts` |
| Public rendition CLI and stable contracts | `frontend/scripts/public-video-renditions.ts` and `_lib/public-video-renditions.ts` |
| Public rendition media I/O | `frontend/scripts/_lib/public-video-renditions-runtime.ts` |
| Public rendition manifest/activation state | `frontend/scripts/_lib/public-video-rendition-state.ts` |
| Authored public-demo source catalogue | `frontend/config/public-video-sources.json` |
| Rendition profile definition and measured state | `frontend/config/public-video-rendition-profiles.json` and `public-video-renditions.manifest.json` |
| Browser-safe public rendition lookup | `frontend/lib/public-video-renditions.ts` and `frontend/config/public-video-renditions.generated.json` |
| Offline coherence and critical-home coverage | `frontend/scripts/check-public-video-coverage.ts` and `_lib/public-video-coverage.ts` |
| Storage and reusable assets | `frontend/server/storage.ts` and `frontend/server/media-library/` |
| Image thumbnail repair entry | `frontend/scripts/backfill-image-thumbnails.ts` |
| Image repair inventory, references and guarded transactions | `frontend/scripts/_lib/image-thumbnail-projections.ts` |

Playback hooks stay client-side; encoding, storage and database work stay server-side. Pages compose these owners. Do not put provider, pricing, storage or encoding responsibilities in a playback component. Route-specific workspace behavior stays under its existing `_hooks`, `_lib` and `_components` boundaries.

### Assistant-directed film examples

The MCP hub, the Codex guide and the fallback `McpCreationStories` share
the two cuts of *Follow the Red*. The
`McpCutPlayer` component keeps a single shared `PublicVideoPlayer` on screen.
The initial 10-second edit has native controls, manual retry, deferred poster
and `preload="none"`. Its 8-second alternative loads only on request. Cut
changes preserve the audio preferences and happen in the user's play gesture.
An inactive cut never starts or preloads. Without JavaScript, the primary
edit and its prompt remain available through the native no-script fallback.

Check deferred poster behavior on scroll, native playback, switching edits,
copying the selected prompt, and the no-script fallback in a real browser.
The [edit record](../marketing/follow-the-red.md) distinguishes local editing
in Codex from the original generation and from other clients' capabilities.

The ChatGPT and MCP guides serve the reviewed MP4s from immutable,
content-addressed public URLs in
`frontend/components/marketing/mcp/showcase/film-sources.json`. Both versions
of the Blender comparison use the same timeline. The music video reuses its
existing Studio source. Keep posters and subtitle tracks on the site.
The player does not require CORS for the MP4. Loading a track must never
depend on the headers of a cross-origin range response.

Before changing an edit, verify the SHA-256 digest of the complete public
file, the leading and trailing byte ranges, playback after seeking, and the
localized tracks. Check the no-script fallback, both aspect ratios, Back
and Escape, the shared credit notice and the original FIZZ guide link. No
private job links, session parameters or unpublished references are used.

### Demonstration media inside the app

Character Studio's Explore tab and the unfiltered first public examples page use
`CharacterStudioPublicFilms` to stream optional Recast proof from the reviewed
`getCharacterStudioMarketingVideos` playlist reader. Only independent public
marketing copies qualify; private jobs, provider metadata and recreation settings
never enter this presentation. The public placement follows the complete 24-card
gallery and pagination, excludes originals already displayed on that page, and
does not change gallery ordering, counts, JSON-LD or the single prioritized poster.
`CharacterStudioRecastExamples.client` reuses `PublicVideoPlayer` with manual
controls, `preload="none"`, deferred posters and fixed stages. The app's Recast
button changes mode through the existing draft transition, without selecting a
demo as an owned character or motion source. `tests/character-studio-explore.test.ts`
covers locale copy, loading ownership, duplicate suppression and that handoff.

Image and Audio newcomer samples use separate editorial starter collections and a
bundled public fallback; see `app-starter-media.md` for ownership, preparation,
playlist migration, original artwork provenance and validation limits.

Curated workspace examples use `AppDemoCardMedia`: responsive lazy posters remain
visible at rest, and a video element mounts only for visible hover playback intent.
The existing `useExampleCardPlayback` owner applies hidden-tab, reduced-motion and
Save-Data restrictions. A short preview takes precedence over the full source.
Selecting Play in the main preview mounts `AppDemoVideo`, which consumes the shared
public rendition selector and exact-original error fallback. Personal media retain
their existing reader, and download/reuse/edit URLs remain originals.

The central preview loads a completed, selected personal video in pause when its
poster is missing, is a local placeholder, or fails to load. This exposes the first
decoded frame without automatic playback or audio. A valid poster still keeps the
idle reader unmounted; curated demonstrations and gallery cards retain their own
loading policy. Use the full `playbackVideoUrl` when available, otherwise the exact
original, never the short rail preview. A native playback error reports preview
unavailability without relabeling a completed generation or restarting job polling.
`workspace-generation-preview-dom` covers local submission, accepted server identity,
completion/history transfer, manual selection, poster/media failure and original
download separation. `workspace-generation-preview-browser` additionally checks the
real dock with a local H264 fixture in Chromium and WebKit: the first frame is
decoded and painted in pause, and Play then Pause retains the video node and frame.
This does not qualify physical Safari/iOS or live storage delivery; retain those
checks for rollout.

For a direct guest entry into `/app`, the server-selected first Starter playlist
video remains selected when the gallery hydrates, even if its chronological sort
puts another video first. The gallery action hook applies that same video's prompt
and settings without autoplay. Explicit example/job/model links, restored drafts
and prompts already edited by the visitor take precedence over automatic Starter
selection. `workspace-guest-starter-*.test.ts` and
`workspace-initial-preview-hydration.test.ts` cover these entry paths.
For a fresh guest only, initial form hydration uses that server-selected model as
its last default before the gallery arrives. Keep stored forms, prepared prompts
and explicit entries ahead of this preference; do not briefly render another
model's controls while waiting for the sample feed.

The empty preview's mobile guidance reserves three lines while the app font loads.
Keep that minimum expandable: the French hint otherwise loses a line during the
font swap and moves the following composer. Verify initial loading in EN/FR/ES at
320px and 390px when changing its copy, typography or geometry; do not clip longer
text or change global font loading to compensate.

Replacing an app demonstration automatically retains these loading rules, but does
not automatically encode the replacement. Verify the exact original selected by the
app reader, register that source in `public-video-sources.json`, then use the explicit
asset-scoped prepare/review/publish/HTTP-check/activate lifecycle below. Unknown or
unprepared sources use the exact original. Do not infer app rendition coverage from
the homepage coverage gate. Keep posters versioned when their bytes change.

The no-idle-video boundary is covered by `tests/app-demo-media-contract.test.ts`.
Browser smoke confirmed no mounted video on an idle app sample at desktop width;
this is a loading-policy check, not a measured Core Web Vitals improvement. Comparable
production cold/warm measurements and Safari/iOS playback remain rollout checks.

## Original, thumbnail and preview are different contracts

For transparent WebM VP9 cutouts, opt into `decodeVp9Alpha` on
`createUploadVideoThumbnail`. Decode the separate alpha plane with
libvpx and store a WebP poster through the usual thumbnail destination.
Keep the original video for the download. Ordinary uploads and solid
background exports keep the existing JPEG path. See
`tests/background-removal-poster.test.ts`.

- Keep the durable original URL available for downloads, editing and precise inspection. A presentation optimization must not silently substitute a low-resolution derivative in these actions.
- Use a thumbnail sized for a grid or reference slot. A missing thumbnail is a repair condition; do not eagerly fetch a large original for every small tile.
- Angle and Character Builder image pickers request `kind=image` from `/api/media-library/assets` through the shared media-library client. They load 30 items initially and expose a localized load-more control while the response has another cursor page. Upscale uses the same 30-item saved-asset pages and keeps its complementary generated-video jobs request on the initial load; loading another saved-asset page does not refetch those jobs. `LibraryImageThumbnail.client.tsx` displays stored `thumbUrl` directly and lazily, with exact-original fallback for absent or failed thumbnails. It must not proxy private/signed thumbnails through the public image optimizer or replace the original asset passed to selection/generation. `isLibraryImageAsset` supports legacy responses while rejecting explicit video/audio kinds. Both page and modal layouts of `AssetLibraryBrowser` use this reader for stored images and video posters; a poster fallback remains an image and must never load the original video as an image.
- Exact saved-state checks through `/api/media-library/assets?limit=1&originUrl=...` use a bounded origin lookup. It reads canonical `media_assets` first and falls back to `user_assets` for legacy compatibility, with account, kind and source filters applied in each lookup. This path does not run the paginated listing's cross-source window; selected saved audio with a missing duration may use the bounded source-measurement lookup described below. The general paginated listing remains the compatibility owner for merged ordering and deduplication; qualify any rewrite of that query with representative production `EXPLAIN (ANALYZE, BUFFERS)` evidence.
- The canonical `/api/media-library/assets` GET reads already-migrated `media_assets`, `job_outputs`, `app_jobs`, and legacy `user_assets` tables. It passes `ensureSchema: false` for both paginated and exact-origin reads so an authenticated request never waits for request-time DDL. The server listing helpers retain schema setup by default for legacy and mutation-adjacent callers. A new database must use the explicit application bootstrap and ordered Neon migrations before serving Media.
- Existing video grid previews are short, silent and deliberately lower cadence/resolution. They are not suitable evidence of a model's full motion quality or audio.
- Use a representative full-duration rendition for a model demonstration after its derivative has passed the measured media gates, explicit visual/audio review, public HTTP readiness and activation. A profile with a validated savings omission deliberately uses the original.
- Preserve private/signed URL behavior. Public image optimization does not forward a user's authorization headers; do not strip signatures or publish a private source to make optimization work.
- `server/owned-media-read-access.ts` grants 300-second server GET access only to exact owner-prefixed objects in configured storage. The storage ownership helper also recognizes existing content-addressed uploads under approved `prefix/by-content/SHA256(userId)[0:32]/` namespaces, including configured staging prefixes. Library copies and image/video thumbnail creation use this reader and persist only durable originals/derivatives and original provenance. Foreign-owner or unowned internal objects fail closed; external provider sources retain their existing URLs. The operator thumbnail backfill may explicitly opt ownerless rows into an unsigned HTTPS GET for the exact `renders/images/anonymous/` legacy prefix, without query strings, credentials or fragments. This never signs anonymous media or opens private storage; account-facing callers do not receive the exception. `tests/owned-media-read-access.test.ts` covers ownership denial, signing failure, actual content-addressed uploads, library promotion and the legacy backfill/Sharp/upload path using network doubles.
- Private operator imports can use `editorial/drafts/owned-media/by-content/<owner hash>/` for originals and posters. The reader recognizes only this exact subtree and the first 32 lowercase hex characters of SHA-256 for the authenticated owner. Before staging, qualify anonymous denial on the regional storage endpoint and CDN with a disposable probe, then verify the signed read. Store canonical object URLs and issue temporary read grants through the existing library reader.
- Private native HappyWan, HappyWan Prime and Kling 4.5 Preview jobs use that same owner directory for the original, poster, preview loop and keyframes. Both the Fal completion webhook and its polling recovery require a durable owner-scoped original before completion. `private, no-store` complements the bucket and CDN restrictions on that directory. The job and output records keep canonical URLs. The authenticated workspace, library and other generation readers obtain temporary grants for their exact output roles. An approved public example is a separately published Marketing Media copy. Historical files in an older directory require a bounded repair of their stored references and a separate verification of access to the old URLs.
- For an active private HappyWan job, a successful Fal callback or result read records a delivery checkpoint in `settings_snapshot.providerVideoCopy`. The accepted request ID is the recovery identity. The checkpoint stores no source URL. The regular poll and interactive readers leave scheduled delivery to `/api/cron/fal-private-video`. Each invocation selects one due job and takes the shared six-minute poll lease before re-reading the exact Fal request. This keeps one slow transfer from delaying ordinary Fal status checks. Missing output and copy failures use the existing retry budget from the first delivery failure. A later valid output can still recover a refunded job without another charge.
- Private delivery bounds the Fal lookup to 20 seconds, CDN headers to 45 seconds, the body to 120 seconds and an individual storage write to 60 seconds. The logs distinguish headers, body, local validation/remux and storage. Larger or unannounced files stream to disk up to 450 MiB. A failed fast-start remux can use the downloaded original after local MP4 validation. The owner-scoped original is recorded before optional poster, preview and keyframes are prepared. The final update checks that the current Fal request, owner and prior video still match. `tests/happywan-private-fal-delivery-postgres.test.ts` covers the handoff, retry, races and output ordering. `tests/video-faststart.test.ts` covers transport budgets and the real MP4 remux fallback.
- `server/fal-provider-media-access.ts` extends that reader at the server-only Fal submission boundary with grants bounded to one hour for asynchronous input retrieval. Sign only typed media fields in a transport copy and pass the authenticated owner through all fallback adapters. The exact-owner check includes the existing authenticated `inline` upload namespace, including its content-addressed form; anonymous and foreign inline objects are not granted access. Persist canonical inputs and enqueue summaries, never access grants. The provider diagnostic sanitizer covers synchronous submission and asynchronous webhook/poll logs, including up to three URL encoding layers, because validation bodies may echo input URLs. Local ownership/signing denial must occur before a paid provider call; a failed input download must not be reported as a completed render whose output could not be stored. `tests/fal-provider-media-access.test.ts` exercises the real submission/request-body owner with local signing and provider doubles.
- Fal finalization measures video dimensions and prepares the poster, preview and keyframes from the original. If a managed original denies anonymous reads, `server/video-derivative-source.ts` can use a five-minute GET grant for the exact job owner's object. Only canonical URLs are saved. Outputs created from a private read or for an explicitly private job use private cache headers and omit any configured public upload ACL. A completed set is reused; a partially populated keyframe set keeps its existing frames and fills missing slots against the saved snapshot. `tests/private-video-derivatives.test.ts` exercises the storage requests and media tools on loopback.
- Seedance's `src/server/video-providers/byteplus-modelark-media-access.ts` applies the same owner-checked, one-hour GET grants to typed image, video and audio content only after payload validation and before the provider-attempt marker. This includes already stored private prepared audio without changing its ACL or metadata. Draft inputs use the transport copy; Final retains its owned draft-task identity. Saved inputs and workflow recipes remain canonical. BytePlus diagnostics sanitize signed echoes in both submission and polling, including encoded URLs. Inaccessible input resources have a separate localized reference-access failure; generic startup failures do not infer moderation, while explicit real-person rejections retain their image/video safety guidance. `tests/byteplus-private-media-access.test.ts` covers the real builder/client request boundary, exact-owner denial, no grant persistence and accepted Edit replay without another submission.
- Authenticated `GET /api/media-library/assets` projects separate `accessUrl`, `thumbnailAccessUrl`, `previewAccessUrl` and `playbackAccessUrl` grants for stored `upload` sources through `server/media-library/read-access.ts`. This bounded source class covers newly private excerpts and existing private MCP imports, which have no historical ACL marker. The exact storage owner is checked before signing; unrelated generated/public catalog projections stay unchanged. Canonical `url`, `thumbUrl`, `previewUrl`, asset refs and database rows never become grants. Responses use private/no-store caching; signing failure returns `LOAD_FAILED` rather than unsigned private fallback. Grants last 300 seconds. Exact-source renewal, expiry metadata, bounded client attempts and native original/download links are owned by `hooks/useLibraryMediaAccess.ts` and `server/media-library/exact-read-access.ts`; see `docs/engineering/media-library.md`. List refreshes do not reset healthy mounted decoders. Shared library cards, reference pickers and original readers consume the corresponding grants without using video as an image fallback. Workspace selection keeps canonical original URL/ref for generation and puts only the temporary preview in the display field; input assets remain excluded from persisted workspace drafts. Download and native share-file actions pass the original read grant through the existing authenticated `/api/download` transport. Tests `library-private-read-access`, `library-private-read-dom` and `library-owner-cache` cover real local signatures, foreign-owner denial, canonical selection, both dropzones, thumbnail separation and account-scoped projection. No live storage request or production data repair is part of these checks.

- `server/media-library/owned-video-facts.ts` owns missing measured video facts for editing. It validates the ready owned original and provenance, obtains server read access, and uses a dedicated fixed 100 MiB qualification downloader plus local-file FFprobe in `src/server/audio/source-video-probe.ts`. Ready generated originals can exceed private upload limits; this envelope preserves the shared HTTPS, public-address DNS pinning, redirect and 30-second request guards plus the 15-second probe timeout. Private uploads and the global Audio source probe retain their existing limits. `tests/owned-video-facts.test.ts` exercises the canonical inspector with real MP4 bytes above 50 MiB and FFprobe, and verifies declared/streamed sources above 100 MiB stop without persisting facts. Exact owner, current original URL and ready/nonhidden state guard persistence to `job_outputs` and matching promoted assets. Store only measured duration, dimensions and audio presence in `metadata.mediaFacts` with `source: 'probe'`; requested duration remains history and no frame rate is inferred. Library promotion forwards validated facts. The shared conversation edit command releases each failed validation transaction before inspection, then rechecks the receipt, revision, project scope and media ownership in a fresh transaction. Insert/assembly may qualify each distinct selected video reference once, up to the command's 12-clip bound, without another assistant call, generation or paid analysis. Repeated references reuse persisted facts; a source still missing facts after its attempt stops rather than retrying indefinitely. Every resolved video reference retains its exact original URL through subsequent retries, so replacing that original during another source's inspection rejects the edit. The entire timeline edit and receipt remain atomic; independently validated source facts can survive a rejected edit. `tests/studio-conversation-edit-command-postgres.test.ts` covers multiple older sources, the 12-source bound, replay, nonpersisting/failed qualification and concurrent original, ownership and revision changes. `studio/media-resolver.ts` remains read-only and never downloads or repairs a source. Probe errors expose no signed URL or FFprobe command.
- Audio completion passes its measured byte duration to the legacy output mapper, which preserves canonical `metadata.mediaFacts` separately from the historical integer duration. Synchronous Audio confirmation promotes only completed outputs after the exact owned quote is accepted; a promotion outage never fails or refunds the completed paid result. An accepted confirmation replay may retry this bounded promotion without generating or reserving again. Studio's read-only project projection exposes only validated probe durations for video/audio. Library insertion uses those same facts and floors source-limited frames, so an integer duration or a fractional final frame cannot extend a clip past its source. Focused coverage lives in `audio-reserved-execution-postgres`, `mcp-audio-services`, `media-library-contract`, `studio-conversation-media-scope-postgres` and `studio-conversation-timeline` tests.
- Saved audio copies use the existing local-file `probeMediaBuffer` on the downloaded original bytes before upload. `asset-media.ts` records measured duration and detected audio MIME; `assets.ts` discards duration/probe claims for copied audio, and the public ensure handler ignores client audio duration. Upload owners that already measured their bytes retain their existing insertion path. A failed probe leaves duration unknown; it never falls back to requested duration. The reference selector keeps its MP3/WAV, 30-second and 10 MiB limits. For previously saved audio missing duration, `audio-duration-projection.ts` enriches only the selected listing page (at most 100 assets) or exact-origin result with one read-only batch. It requires the same owner, a completed nonhidden job, ready audio output when an output ID is specified, and the exact original/provenance URL. It reads output probe facts or measured-duration metadata, or the exact matching audio URL's completion snapshot. Historical integer/requested durations are not measurements. Existing valid durations, originals, saved metadata and pagination stay unchanged; no network inspection, DDL or repair writes occur while listing. Sources without trusted measured evidence remain unavailable for reference selection. `audio-library-duration` exercises actual WAV bytes through saving and the reference selector; `audio-library-duration-postgres` covers canonical/legacy compatibility, ownership, exact source matching, pagination and read-only batching.
- Audio reference uploads require the selecting user's ID and an operation AbortSignal in `uploadAsset`. The helper checks the captured session owner before dispatch and sends that session's explicit bearer with `credentials: omit`; server JWT authorization remains authoritative. Both audio workspace callers retire the operation on removal, account changes and unmount. The creation workspace also retires it on reference/model/intent/reuse changes; the soundtrack workspace retires it when a pack removes voice or the user selects history. Retired responses cannot restore the reference or reset a newer upload's busy state. Aborting an already dispatched request does not undo a stored asset. `audio-upload-account`, `audio-legacy-upload-account` and `audio-reference-selection` exercise session lookup and selection races without live authentication or uploads.
- Preserve aspect ratio, alpha/transparency when required, orientation, and the distinction between original quality and display quality.

Angle's public orbit prepares the other three views after its existing idle boundary. Derive their `src`, `srcSet` and `sizes` with Next Image's `getImageProps` and the same sizing policy as the displayed image; assign `sizes` and `srcset` before `src`. Loading the authored source URL would warm a different resource and waste a second transfer on selection. Keep the initial view as the only mounted image, preserve scheduled-work cleanup, and check `tests/angle-orbit-responsive-preload.test.ts` when changing this behavior. Future display quality or sizing changes must stay shared with preparation; validate actual browser selection at the relevant viewport and DPR.

The first orbit view uses the still-image style in server HTML and through hydration. Enable the existing entrance transition only after a button, keyboard or drag action changes the view; returning to the initial view remains an interaction. Keep reduced-motion handling and image-error fallback intact. An opacity-zero entrance can defer the LCP observation well beyond the image download, so do not infer render speed from image bytes alone.

### Video continuation from owned media

`MediaDestinationActions` exposes Extend and Modify from the authenticated,
account-scoped `/api/engines` catalog through `useVideoContinuationEngines`.
Degraded or static fallback catalogs must not expose private model modes. Shared
`getVideoContinuationEngine` selects a currently available destination with a
compatible video role and known media constraints. The source generator is a
preference, except for Veo's existing source requirement for extension. This is
navigation eligibility; the destination and server still validate complete source
facts, model-specific rules and the current quote before generation.

`resolveMediaContinuationOriginal` resolves a gallery selection by its exact
ready original URL and job, never by the first output or a playback derivative.
Actions stage the existing account-bound, expiring, single-use media handoff and
open `/app` with `engine` and `mode=v2v` or `mode=extend`. The destination offers
its existing role confirmation before inserting the selected original; this
does not replace a draft or start a paid generation. The Luma custom composer
editor remains active while allowing an incoming video's source role in that
confirmation. Account changes and unmounts retire pending navigation. Reuse
these helpers for additional card shortcuts instead of maintaining another model
list or original resolver.

`GalleryVideoContinuationActions` projects eligible single video renders into the
`gallery` presentation of `MediaDestinationActions`, so card shortcuts and the
popup share the exact same source lookup, catalog and handoff. Multiple-output
cards retain the popup's explicit output picker; unfinished renders, images and
public demo cards do not get video shortcuts. `GalleryActionButton` owns the
compact labeled control for Extend, Modify and the gallery menu, including
Escape-dismissable tooltips. Hover/focus reveals desktop shortcuts; touch and
small screens keep them visible. Feedback changes the fixed button's interior
color, including a contrasting keyboard focus, without an outer ring or scale.
The shortcuts are siblings of the preview figure, never nested interactive
controls. Focused coverage lives in `video-continuation`,
`media-destination-actions-dom`, `gallery-video-continuation-dom`, and
`workspace-recent-media-dom` tests.

### Seedance output artifacts — 14 October 2026

BytePlus completion preserves requested MOV, Seedance 2.5 1080p MP4 and high-resolution
Seedance 2.6 MP4 originals (1080p and standard 4K) byte-for-byte in durable storage.
The 2.6 output path also checkpoints source-locked Edit results before completion.
Only the 2.6 standard 4K browser playback copy is limited to a 1920-pixel long
edge without upscaling. Its 22 Mbit/s cap leaves headroom for audio and the
container within the 100 MiB budget for 30 seconds. Original facts, download
and reference selection preserve the full raster.
BytePlus records the probed width and height with the facts bound to the stored
original. Completion and retries project those same dimensions into the library
so that source reuse and marketing copies do not require a separate probe.
Edit pricing retains its whole-second tariff class. The private card can show
approximate source timing. A public copy substitutes the measured duration only
when the original, owner, audio, dimensions, tariff and probe agree within 100 ms.
The recreation snapshot and the original charge remain intact. The MOV path includes Seedance 2.5 Flash, even
without a last-frame request or an Edit workflow. The recorded engine and output
format select original copying, compatible playback and durable recovery;
`byteplus-output-recovery-postgres.test.ts` exercises both variants through a
projection outage while preserving the original and single charge.
MOV and documented HEVC outputs receive a separate
full-duration H264/yuv420p/AAC `playbackVideoUrl`; the existing four-second silent
`previewVideoUrl` remains an incidental gallery preview. Downloads, reuse, editing
and original links always retain the original URL. Encoding uses the packaged
FFmpeg runtime, a 300 MiB input/100 MiB output disk budget and the 30-second model
duration bound. FFmpeg's output limit and a duration/audio probe reject a clipped
rendition; a preparation failure retains the checkpointed original for retry.

Requested supplier last-frame JPEGs are validated and copied without reencoding.
Their SHA, dimensions and size are recorded on a distinct owned image output with
`metadata.role='last_frame'` and source-video provenance. `lastFrameUrl` is separate
from the poster, thumbnail and incidental keyframes. The video, full playback and
JPEG checkpoints precede output projection and terminal completion. Projection
replay preserves artifacts without another provider submission or debit. Artifact
retries use the existing attempt/window limit; exhaustion retains copied
outputs, enters manual review and stops automatic provider lookups and artifact work.
BytePlus uses a bounded ten-minute poll lease for this preparation and releases it normally;
other providers retain the shared two-minute default. Local FFprobe fixtures verify
MOV/PCM and ten-bit HEVC conversion; physical Safari/iOS remains separate browser
qualification and is not established by these checks.

## Finishing output verification

`src/server/tools/toolbox-video-metadata.ts` owns bounded local-file FFprobe reads for tool sources and already downloaded finishing outputs. Source URL reads retain the configured upload limit (50 MiB by default), pinned transport, account-scoped cache and concurrency guard. Provider output downloads remain bounded at 500 MiB; `finishing-output.ts` probes their existing bytes before uploading or publishing, so a larger valid result is never fetched again through the source-import limit. Temporary local probe files are removed on success and failure.

`lib/video-display-dimensions.ts` resolves display axes from the FFprobe display matrix, with legacy rotate tags as a fallback. Quoting and output integrity compare displayed dimensions; do not accept arbitrary swapped dimensions without rotation evidence. Duration, cadence, audio and requested resolution checks remain enforced.

Video target-mode upscale eligibility is checked by `resolveUpscalePricingContext` before pricing reads or wallet reservation, shared by the quote and execution paths. The source short edge must be below the target. Factor-mode processing and recovery of an already accepted job retain their existing semantics.

Finishing failures store a safe `toolFailureCode` in the existing settings snapshot and an English customer message in `app_jobs.message`. Public reads expose the allowlisted cause and a separate settled-refund boolean. EN/FR/ES clients translate the cause and announce a refund only when payment state is `refunded_wallet`. Never expose raw provider diagnostics or signed media URLs. Historical refunded jobs are not resubmitted or rewritten by these fixes.

Coverage: `toolbox-finishing-output`, `toolbox-video-metadata`, `upscale-preflight`, `toolbox-finishing-terminal-postgres` and `toolbox-failure-messages-dom`.

## Playback and Core Web Vitals

The public FIZZ tutorial opts into a leading YouTube player in `PublicEditorialArticleView` by canonical slug and video block ID. The server renders a single fixed-ratio, eager, privacy-enhanced embed with manual playback. The original cover moves to the former video position and loads lazily. Other editorial videos, prompts, and private previews keep their disclosure controls. The published localized artifacts and their digests stay unchanged. See `tests/editorial-fizz-video.test.ts`.

The homepage poster must remain discoverable in server-rendered HTML with its existing responsive source, dimensions and critical priority. Do not make it depend on hydration, a video download or an idle callback. Initial media scheduling and an explicit Play action have different priorities.

The examples routes prioritize only the first visible gallery poster. Other surfaces that use `ExamplesHeroVideo` keep its existing responsive poster priority, without competing gallery hints. Validate scheduling changes with comparable browser measurements; the HTML contract alone does not establish a performance gain.

The examples hero waits for the first IntersectionObserver result before automatic
playback. Each new automatic reader keeps `preload="none"` while visibility is
unknown; a confirmed offscreen result must not trigger `play()`. No extra timer or
new threshold is introduced: the existing 0.55 observer controls visibility.
Native/manual playback and explicit retry do not wait for this initial automatic
gate. Preserve environment resume, user pauses, source fallback and observer
cleanup; `tests/examples-hero-visibility.test.ts` covers those transitions with
controlled browser APIs. Only real network/first-Play checks establish transferred
bytes or loading gains.

Character Builder's initial reference sheet uses the shared Next Image responsive optimizer and explicit high fetch priority. Preserve its authored source and fixed stage geometry; mount the alternate portrait only after selection. Do not restore `unoptimized` for this public static sheet. `McpStoryVisual` gives high fetch priority only to its `priority` hero instances; secondary instances stay lazy. `tests/marketing-critical-image-delivery.test.ts` checks both SSR boundaries. D95's comparable production-build measurements are recorded in `docs/redesign/performance-optimization-2026-09-15.md`.

- Automatic video loading remains deferred and subject to device/motion/data-saving preferences and visibility. Never mount or preload every video to make selection appear faster.
- Below-fold manual demonstrations, including Character Builder's workflow video, use `preload="none"` with their existing poster and fixed geometry. Native `metadata` is a loading hint, not a byte budget: browsers can transfer a large part of a file before any playback. Verify actual cold/warm mobile and desktop requests plus the first native Play when adding these surfaces; keep the original source and controls available.
- The integration conversation demo follows this native manual contract in Claude, ChatGPT and Codex pages, with its poster built by `buildPublicVideoPosterUrl`.
- The PAYG strip keeps its cards, copy and watch links server-rendered. Its route-local `PayAsYouGoPreview.client.tsx` always renders a responsive lazy cover, without prioritizing below-fold posters. It delegates playback to `useExampleCardPlayback` only when at least 25% of a desktop card is visible, including horizontal clipping. Narrow mobile keeps the cover and existing watch link. Reduced motion, Save-Data and hidden-document handling remain in the shared lifecycle. Do not restore unconditional autoplay or mount all seven video sources during SSR. Tests in `secondary-media-readers.test.ts` cover this boundary and the image picker selection contract.
- A user Play action may load immediately. Show loading until actual playback; keep a stable cover through buffering and failures. Do not interpret the `play` event as proof that frames are being presented.
- Pause offscreen/hidden playback; respect a user pause when visibility returns. Cancel pending callbacks and ignore stale media events/play promises after source changes.
- Preserve fixed media geometry and control layout through idle/loading/playing/paused/error states. Avoid an extra native poster download when an optimized image already provides the cover.
- Keep playback behavior independent of model IDs. A new item should receive the same policy through data, not a new conditional in the hook.

Shared public playback chooses one profile when an attempt begins and keeps it for that attempt: `mobile` below 768 px, `desktop` otherwise, with an explicit user start allowed to prefer `mobile` when the browser reports Save-Data. Unknown, private or signed inputs pass through the exact original URL. If a known derivative fails, the attempt falls back to the original at most once while retaining play intent, mute state and startup timing. Original download, edit and schema URLs never change to derivative URLs.

Homepage mobile loading remains lazy, and the critical poster and fixed geometry remain present before hydration. Model, examples and homepage readers share rendition/fallback mechanics while retaining their surface-specific controls, autoplay eligibility, visibility rules and posters. Do not add per-model playback branches.

Watch pages use Auto by default; prepared sources expose Auto/Original. Comparisons default to Original, including under Save-Data, so judging model fidelity does not silently use a smaller rendition. Auto is offered only for a source present in the active projection. Unknown and signed videos keep their exact URL and have no misleading quality selector. Profile omissions can make Auto and Original resolve to the same URL; changing the label then must not reload or restart playback.

The same-prompt section uses the audited ID pairs in `frontend/config/compare-same-prompt.json`. One public watch-source read retrieves the clips, then the comparison verifies their model IDs and exact prompt fingerprints. A withdrawn clip removes its pair. One verified pair is sufficient. The section follows the scorecard and uses the same manual player with deferred posters. Prompts, recorded settings, source links and direct example anchors are part of the server-rendered page.

`ComparePairPlayer.client.tsx` groups only the two native players for one example. A visitor can start them muted together, pause them or restart from zero. The group aligns the earlier position on startup, without promising frame-accurate sync. The individual controls remain independent. Keep the shared player in charge of each source, poster, playback attempt, visibility pause and quality selection. Verify both requests on first play, no idle transfers and separate controls on mobile and desktop.

`usePublicVideoControls` owns manual play intent, visibility pauses, native/custom events, quality changes and original fallback. It changes only the live video source, synchronously before a requested play, while the original remains in SSR/React props and in separate schema/download/edit data. Quality changes and fallback retain the same native video element, time, mute and volume; a different original remounts it. Guard stale events/promises, seek after metadata, and never resume a manually paused or hidden reader automatically. All manual readers use `preload="none"`.

Gallery cards retain their responsive optimized image underneath the video until actual `playing`, and show it again when waiting, paused or failed. A visible idle card has no video element. The examples gallery requests short previews through its bounded controller (three desktop, one mobile); `useExampleCardPlayback` applies hidden-tab, reduced-motion and Save-Data restrictions. Missing or failed previews keep the poster and watch link. Examples never fall back to full originals for incidental animation. Other users of this shared hook retain their own intent and mobile policies. No native raw poster duplicates the optimized image request.

On mobile, the gallery initially keeps incidental previews idle. A deliberate scroll gesture or the “Animate previews” control enables the one-video budget. Desktop starts one visible preview and expands to up to three after a card receives hover or keyboard focus. This preserves the server-rendered posters and watch links during first load while allowing visitors to animate the gallery as they explore it. Pausing stays explicit until the visitor resumes it.

The opening and continuation layouts use one server-rendered page of 24 videos. Only the first poster receives high priority; side posters and narrow continuation portraits request image widths matched to their rendered columns. Later pages contain distinct entries and no repeated opening. `tests/examples-gallery-opening.test.ts` and `tests/examples-lcp-performance.test.ts` own this HTML boundary.

### Wide previews on desktop

The short clip remains the default gallery animation. After 140 ms of
sustained desktop intent, a card can select a prepared wide clip once its
poster request settles. The card's measured long edge must reach 320 device
pixels, using up to 2× pixel density. Medium cards and high-density displays
can benefit. Only the selected card qualifies in the gallery budget. Compare and
Pay-as-you-go cards qualify on mouse hover within their existing visibility
rules. The browser chooses the source when a preview starts and keeps the
same video element while that preview remains active. Pointer movement and
resizing apply to the next start. Reduced motion, data saving, visibility and
gallery pause continue to control playback. A failed wide clip returns to the
available short clip or poster.

`gallery-hover-preview.ts` defines the display profile. It is a silent H.264
MP4, up to 768 px on the long edge, 24 frames per second, five seconds and
300,000 bytes. Busy clips can use a smaller or lower-cadence rendition to
fit the same budget. It is a separate file from the poster, short loop and full
video. The generated index binds each prepared clip to its exact public
source URL on the media CDN. New Marketing Media publications carry the
verified clip for their exact copied original. Media processing happens
during publication preparation. Public requests only read the published
URL. A legacy source can use the existing short loop immediately and gain
a wide clip through an explicit reviewed preparation.

For the existing catalog, `media:gallery-hover` captures the public hub and
every public family across playlist and date ordering. It also checks the
listed legacy comparison watches through the anonymous video API, using only
public, indexable results. It deduplicates exact original URLs across routes
and locales. Preparation stays local and records
each result in a resumable work directory. Before publishing, review sample
clips and keep a fresh public inventory. The publisher uses immutable keys
in the approved public storage and qualifies the MP4 and its Range responses.
Marketing originals use the same copy namespace as their automatic
renditions. The generated index merges new verified entries with existing
public entries and drops withdrawn sources from the projection.

```sh
pnpm --dir frontend media:gallery-hover inventory --work-dir=/absolute/review-dir
pnpm --dir frontend media:gallery-hover prepare --work-dir=/absolute/review-dir --limit=50
pnpm --dir frontend media:gallery-hover publish --work-dir=/absolute/review-dir --limit=50
pnpm --dir frontend media:gallery-hover project --work-dir=/absolute/review-dir
pnpm --dir frontend media:gallery-hover check
```

The publishing command needs the approved MaxVideoAI public storage
credentials in its process. Publish and project are separate, explicit
steps. A rerun reuses completed records. Use `--retry-omitted` when revisiting
omitted sources after a profile or source change. Commit only the generated
projection and any accompanying code. Work directories contain the review
inventory, checks and temporary files.

Verify poster discovery and loading before any wide request. Compare the
initial LCP, CLS and media requests with comparable mobile and desktop runs.
Check the time from sustained hover to the first presented frame, the
bounded byte transfer and the fallback if the clip fails.

### One reader for gallery and direct watch URLs

`ExampleReaderContent` is the shared video, prompt, commercial actions and editorial view. `VideoWatchContent` renders it with an H1 on direct `/video/[id]` or canonical-slug requests and keeps metadata, JSON-LD, breadcrumbs and related links on the server. From the gallery, `ExampleReader.client` wraps the same content in an accessible dialog. `useGalleryReader` creates one browser-history entry at the actual watch URL and replaces it for next/previous navigation. Closing or Back returns to the original gallery URL, filter, page and scroll; refreshing the video URL loads the standalone page. Modified clicks remain ordinary watch links. No second video identity or separate popup content is authored.

`example-watch-detail-loader` rechecks public eligibility and reads the selected editorial entry only. Curation and direct SEO watch readers share `PUBLIC_VIDEO_SOURCE_ELIGIBILITY` from `videos-query.ts`, excluding incomplete jobs and deleted output/asset sources before hydration. Gallery discovery keeps its explicit indexable flag, while direct SEO readers retain the existing legacy null-indexability policy. Both modes use the watch signals owner for title, introductory copy, approved references and contextual details. `ExampleReaderContext` preserves secondary editorial information in a native disclosure. Original download, schema and recreation URLs stay intact. Gallery cards show qualified current price labels when available. The reader shows current prompt-only estimates with their explicit priced settings and no-reference basis; adapted or suggested settings are identified beside the headline and each proposal. Missing current estimates never fall back to stored charges.

Only `approved` video SEO entries may supply public editorial titles, descriptions,
introductory copy or visual workflow context. `candidate`, `draft`, `needs_edits`
and `disabled` entries retain their review status and routing/eligibility contracts,
but public watch and gallery readers derive their copy from the recorded video and
prompt. This also applies to metadata and schema fields and to entry copy projected
from the same draft row. Admin review and QA still receive the complete editorial
entry. Missing editorial entries keep the existing factual fallback behavior.

`example-watch-detail-loader` loads the read-only configured video catalog used by the
app once per response. Both the proposal selector and the workspace handoff validator
consume that same catalog, including disabled models and administrator capability
limits. The public projection receives it explicitly; offline tests supply their
own authored catalog fixture. Historical render costs remain independent of current
canonical quotes. A disabled source model keeps its public video readable, but has
no direct recreation action or comparison proposal.

`ExampleReaderContext` omits empty disclosures, headings and lists. Its intro remains
visible even when there is no additional context. `ExampleReaderDisclosure.client`
keeps populated children in the initial server HTML and owns only the native toggle
interaction. Opening near the bottom of the viewport brings the summary and first
content below the sticky toolbar; mounting, closing and already-visible content do
not move the reading position. An empty keyframe URL object does not create a
keyframe section. Tests: `example-reader-context-dom` and `video-page-architecture`.

Admin SEO writes revalidate the affected ID and canonical-slug routes after persistence, including the previous slug when changed, plus the video sitemap routes. Failed validation or persistence does not invalidate. SEO status and existing quality gates still govern robots, redirect and sitemap eligibility; opening a public gallery video does not approve it for indexing.

Standalone watch metadata and the initial reader use `getVideoWatchPageDataById`
with `includeRelated: false`. The request-scoped editorial context still evaluates
rollout membership and duplicate-name QA, but only the selected public video is
hydrated. Related examples retain the complete public/SEO eligibility and ranking
owner and stream in a server Suspense boundary after the reader. Do not make
metadata, the critical poster or current quotes wait for that catalogue, move
recommendations above the reader, or weaken the selected video's deletion gate.
The default complete data projection remains available to existing consumers.
`video-seo-no-unused-price`, `video-page-quote-context-route` and the real PostgreSQL
`examples-catalog-pagination-postgres` tests protect parity and bounded hydration.

The HappyWan review uses the same gallery reader and standalone `/video/<id>`
page. Only its exact `hwr_` identifiers, deployment host, preview environment
and review playlist membership authorize this reader. The standard detail DTO
carries the same-origin poster and original through the preview media proxy.
Only the selected video's detail reader loads its recorded prompt, mode and
resolution. The gallery and media stream do not project those values.
The private detail excludes export, recreation and price actions as well as
public metadata, schema and play analytics. The legacy review route redirects
only after the same access check.

### Video audience analytics

From the public-video analytics release, Vercel **Pages** separates approved,
indexable watch videos by canonical `/video/<slug>`. `public_video_play` in
**Events** records an actual manual playback start with `video_slug` and
`surface` (`watch` or `gallery`). These are new observations; the historical
`/video/:video` group cannot be backfilled. Plays require analytics consent, so
play counts and Vercel page views do not share the same population.

`projectExampleWatchDetail` alone projects `analyticsPath` from approved,
indexable watch signals. Publishing through admin SEO enables it automatically;
existing revalidation owns freshness. Draft/disabled/unapproved videos keep an
anonymous aggregate path and emit no identified play. No prompt, owner/job ID,
query, signed URL or media source enters this audience payload.

`PublicVideoAnalytics.client.tsx` marks each rendered standalone/gallery reader
and requests its page view. The Vercel `beforeSend` owner waits for this marker on
watch routes and deduplicates automatic/explicit views per mounted reader. This
uses `pageview({})` to avoid the SDK's persistent pathname override and
avoids counting a loading placeholder and then the resolved video; failed or
unavailable readers do not count as successful opens. Legacy ID links may resolve
to an approved slug in measurement only, without changing navigation or SEO.

Manual controls notify `DiscoveryVideoPlayer` only on accepted, visible, intended
`playing`; the reader emits at most one play per opening. Pauses, resumes,
rebuffering and quality retries do not add plays. Incidental card previews and
autoplay are outside this measure. API-host browser analytics and administrators
remain excluded. Client filtering does not prevent forged direct HTTP analytics
submissions and cannot prove bot or training attribution.

The marker adds no fetch, video preload, schema, visible content or layout.
Canonical, redirects, robots, VideoObject, sitemap and media delivery owners stay
unchanged. Coverage: `public-video-audience-analytics`,
`public-video-audience-browser`, existing watch editorial/SEO and playback tests.

### Playback observations

The shared observer emits only `public_video_startup`, `public_video_rebuffer` and `public_video_error` through the existing consented analytics dispatcher. Common fields are allowlisted `asset_id`, `playback_profile` (`original`, `mobile`, `desktop`), `playback_surface` (`home`, `model`, `examples`, `watch`, `comparison`, `examples-card`) and `playback_trigger` (`user`, `automatic`). Startup adds `measurement_method` (`video_frame_callback` or explicitly labelled `playing_fallback`) and `duration_ms` from 0 to 120,000. Rebuffer adds `duration_ms` from 0 to 120,000 and `rebuffer_count` from 1 to 5. Error may add the native `media_error_code` from 1 to 4 and emits at most twice per observer.

The first-frame callback is armed when the video node attaches. `playing` is used for startup only when that callback API is unavailable; otherwise it completes a valid post-presentation rebuffer. Rebuffer timing starts only after first presentation while playback is intended and visible. Pausing, hiding, source replacement and disposal cancel pending observations. The payload does not admit URLs, private media, prompts, queries, user/job IDs or arbitrary model labels.

These bounded observations describe browser startup, rebuffer and errors for known public assets. They do not establish physical display, comparable Core Web Vitals or field performance by themselves.

Do not assume a lighter file or a higher Lighthouse score proves improvement. Before merging a performance-sensitive lot, compare the reference and candidate production builds on the same routes, media and conditions. Record the commit, environment, individual runs and variability. Include mobile/desktop and cold/warm cache scenarios; identify browser versus server cache explicitly. Check LCP/CLS, blocking work, critical requests and time until the form is usable. Exercise the actual interactions for INP diagnosis: Lighthouse TBT is not field INP.

Block a reproducible regression beyond baseline variability even if a metric remains in the green range. Inconclusive measurements are not evidence of a gain. Target field p75 LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1 per device; confirm with route-level real-user samples after deployment and keep the old code/media references available for rollback. Functional and architecture tests do not certify field Core Web Vitals.

## Images and URL configuration

Decorative animated audio equalizer overlays have been removed from public and
workspace media cards. Keep the existing localized screen-reader availability
labels and the actual player controls. Audio metadata still belongs to the media
and generation contracts; removing decoration must not change tracks, mute state,
playback policy, poster geometry or resource priority.

Use `buildExamplePosterProjection` for the shared API/gallery poster fields, or the shared poster builder and its named presets when an explicit optimized URL is needed. `next/image` should normally receive the original allowed source plus responsive `sizes`; do not optimize an already optimized URL again. Widths and qualities in emitted `/_next/image` requests must be admitted by the actual Next configuration. Do not add per-route quality constants or hand-build optimizer query strings.

Native comparison posters use `buildPublicVideoPosterUrl` and the shared hero preset. It admits only unsigned HTTPS sources on `media.maxvideoai.com`; query strings, credentials, unknown origins, relative and opaque URLs pass through exactly. It never converts private/signed media into a public optimizer request. Image-only comparison sides continue to use responsive `next/image`.

`frontend/config/image-optimizer.json` is the shared source for admitted widths/qualities and fallback values, consumed by `next.config.js` and the URL helper. Use `HERO_POSTER_OPTIONS` (1080/75) or `GALLERY_POSTER_OPTIONS` (640/75). A positive finite width rounds up to the next admitted size and caps at the largest; quality uses the nearest admitted value, preferring the lower on ties. Invalid values fall back to 1080/75. No options preserve the original source; data/blob and already optimized URLs pass through.

Sharp encoding quality and Next's admitted request quality are separate contracts. A source thumbnail encoded at one quality does not authorize that number as a Next request parameter. For public immutable images, source/version and cache lifetime must agree; replacing bytes beneath a long-lived immutable URL is not an update mechanism.

### Cinematic mode demonstrations

The shared Create composition owns the lead film, its action and the mode
switcher. The switcher keeps the active demonstration mounted and uses reviewed
inputs and results. Moving comparisons use the existing reveal player and
continuations use the existing filmstrip controls with frames from the submitted
source and the returned segment. Each result keeps the
verified audio track, original cadence, prompt and exact model/mode destination.
Gallery and watch registration keep their existing permissions.

The HappyWan storyboards record the approved original hash and frame indexes.
The gallery, prompt guide and detail panels take their own reviewed assets from
the editorial manifest. The model's localized copy owns the captions and panel
placement.

The HappyWan review uses content-addressed, encrypted display files in the review
prefix. Only the scoped Vercel Preview key can open them. The review route
verifies the asset hash and grants no storage URL. Players retain lazy posters
and fetch media on explicit playback. Before release, replace those review paths
with approved stable display assets and verify the dedicated placements.

### Editorial image galleries on model pages

The route-local `model-page-editorial-images.ts` adapts approved public image
records to one gallery/viewer shape. Model-specific titles belong in localized
`content/models/{locale}/{slug}.json#examples.editorialImages`, validated by the
Examples parser; the adapter owns runtime model identity, source lineage,
metadata and workspace destinations. Never add a model-specific CTA or story
copy inside the shared gallery/viewer.

GPT Image 2.6 records live in `frontend/config/gpt26-editorial-images.json`, with
strict validation in `frontend/lib/gpt26-editorial-images.ts`. Each variant keeps
its own generation hero and edit, the exact PNG original, immutable WebP display,
provider identity and hashes. Both launch edits use the same Flare original;
Sunburst's generation is not their source. Cards load responsive display images;
only an opened viewer loads the exact original and, for an edit, its source.
External examples have editorial IDs, not fabricated application jobs. Registry
publication gates the page/gallery selection. Nano21 retains its existing
records and destinations through the same adapter.

Seedream's accepted examples live in `frontend/config/seedream-editorial-images.json`,
validated by `frontend/lib/seedream-editorial-images.ts` and selected through the
same adapter. Each entry preserves its exact prompt, requested settings, original
JPEG and hash-addressed WebP display derivative. Direct BytePlus examples record
the returned provider model and response hash. Examples recovered through a
completed MaxVideoAI MCP generation record a receipt hash and request hash instead;
do not invent a raw provider model response that MCP did not expose. Account/job
identifiers, signed URLs and private receipts stay outside public content.
The selected manifest hero supplies the catalog display image, while the viewer
opens the original. Independent text-to-image scenes must never be presented as
reference-consistency or editing demonstrations.

Gallery cards show their localized editorial title beside the factual model and
settings label. Preserve lazy display loading, original deferral, fixed geometry
and the existing image optimizer policy. Image-example anchor spacing must clear
both the site header and the sticky section navigation. Seedream's media and
content tests cover accepted provenance, hashes, original/display lineage,
localized ownership and unchanged historical SEO fields.

`tests/model-editorial-gallery-browser.test.ts` checks original deferral, source
identity, narrow layouts and modal focus with the real components. Its standalone
route context and image optimizer redirect are fixtures, not evidence of complete
production-page performance.

### Watch SEO and AI discovery

Use this checklist for each public example, new model and version update.

1. Watch the public cut. Confirm model and version, duration, sound, aspect ratio and original generation mode against the record. Distinguish the role of the prompt from the reference frames, video and subsequent editing. Never reconstruct a missing prompt or publish an unapproved reference.
2. In Video SEO, replace working titles. Lead with the model and a concrete visual question, such as a camera move or how two characters exchange lines. Name the scene in a distinct H1. Use the actual film name for VideoObject. Keep the existing canonical slug and approval gates. The title preview uses the same helper as search, Open Graph and Twitter. Eligible pages with a nonempty prompt get a single mention even when the editor omits it.
3. In the description say what the reader can watch and reuse. In the prompt explanation connect one instruction to a visible moment, state which input controls it and suggest one change to try. Keep it distinct from the introduction. The shared reader shows approved explanations under the original prompt, independently of reference display permissions. Check the original text, copy action, price basis, mobile player, Studio and reference requirements.
4. Verify the watch URL returns the correct public film, canonical and robots in server HTML. Check the page and video sitemaps, VideoObject, poster, playback URL and gallery links. Include a relevant example in the model gallery and, where useful, a comparison or Milo lesson. Verify the EN, FR and ES link text and localized gallery paths. Use the same unprefixed watch URL across languages. Keep any reviewed ID-to-slug shortcuts in frontend/lib/examples/gallery-watch-path.ts aligned with the live canonical, especially after renames. Review frontend/lib/examples/prompt-films.ts when rotating selections. Remove stale examples from comparisons, Milo and llms.txt if withdrawn. Keep older editions searchable under their actual versions.
5. Record the release time and URL inventory. Check live rendering immediately, then recent discovery and crawling. Keep Web impressions and clicks, AI citations by source URL, referrals, successful prompt copies and Studio clicks separate. A click does not establish a generation. Revisit as data arrives without delaying the next launch.

## Adding a public model example or replacing a media file

1. Resolve the canonical model identity through the registry/runtime. Do not edit generated runtime/catalog/roster projections directly.
2. Record a durable original and a valid poster. Check the actual content type, dimensions, duration/cadence and audio when relevant; labels alone do not prove these properties.
3. Select the appropriate existing display path: small grid preview, responsive image, full demonstration, or original action. New media must not increase eager requests across all items.
4. Verify poster URLs against allowed optimizer settings and HTTP responses in the intended environment. Check loading/error, mobile single-click playback, visibility and reduced-motion/data-saving behavior when touching a reader.
5. For a new selected homepage hero source, add it to `public-video-sources.json`, prepare and content-review its derivatives, publish, HTTP-check and activate them, then run `pnpm --prefix frontend run media:public-renditions:check`. Pending profiles and retryable failures are not ready; every desktop/mobile profile needs an active rendition or validated omission.
6. Run the relevant tests and `pnpm model:launch-assets:check`. Run `pnpm model:registry:check` for any model policy change, along with the model guide's generation commands when needed.
7. Check public canonical/hreflang/JSON-LD and localized links if the owning page changes. Update this guide and relevant AGENTS ownership rules with any new implemented responsibility.

The model launch-asset validator does not enforce rendition readiness. The public rendition command below owns measured byte, metadata, review, and HTTP activation gates. Historical grids and model pages outside the selected homepage set keep exact-original fallback until prepared; the critical-home build check is intentionally not a claim that every historical public video has been transcoded.

Authored launch waves live in `frontend/config/model-launch-waves.ts`. A missing
source manifest leaves that wave unready while preserving earlier validated
waves. FLUX 3 Max has its own wave, separate from P0/P1; its
[media readiness contract](../model-launch/flux-3-max-media-readiness.md) keeps
private preparation apart from actual adopted jobs, accepted public originals
and completed playlist memberships. Generated launch projections are offline
evidence checks and never perform or establish publication by themselves.

For additional public sources, prioritize the exact media observed in the rendered page using recent page exposure and measured file size. A model's fallback demo in configuration may differ from its selected gallery hero. Page views are not video plays or CDN transfer counts. Add each verified original to the same authored catalogue and run the lifecycle with explicit `--asset-id` selections; the default five-asset limit can otherwise leave later entries unprocessed. Confirm the generated URL is actually selected by the owning reader before calling that surface optimized. Watch and full-video card fallback consume the shared projection; comparison readers deliberately retain Original by default. Short card previews remain a separate display role. An integrated reader does not mean all historical source files have been prepared. Do not replace full-quality download, editing or schema sources when extending display coverage.

### Public full-duration rendition command

The public rendition command defaults to a read-only offline coherence check. Preparation is local and resumable; publishing requires explicit review evidence; activation independently requires current public MP4 and Range readiness. The generated projection is the only rendition data imported by browser-safe code.

```sh
pnpm --prefix frontend run media:public-renditions check
pnpm --prefix frontend run media:public-renditions check --http
pnpm --prefix frontend run media:public-renditions prepare --work-dir=/absolute/path --asset-id=elevator-reunion
pnpm --prefix frontend run media:public-renditions publish --work-dir=/absolute/path --asset-id=elevator-reunion --review-evidence="review record"
pnpm --prefix frontend run media:public-renditions activate --asset-id=elevator-reunion
# Full offline coherence plus selected-homepage coverage; also runs during frontend prebuild:
pnpm --prefix frontend run media:public-renditions:check
```

Run the lifecycle in order: `prepare`, content review, `publish`, `check --http`, then `activate`. Preparation and publishing process at most five authored assets by default and twenty when explicitly raised. The implementation accepts one square-pixel, unrotated SDR video stream (H.264/yuv420p or, for originals only, HEVC/yuv420p10le with explicit BT.709 primaries, transfer and matrix). Delivery remains H.264/yuv420p. The original can be up to 16,384×16,384 and 60 seconds, at constant 24, 25 or 30 fps, with zero or one AAC audio stream. Frame evidence is bounded to 2–3,600 frames. Desktop output is bounded to 1920×1080 at CRF 20; mobile to 1280×720 at CRF 22. Outputs must avoid upscale, preserve aspect ratio, complete frame timeline and cadence, video timing, and AAC packet payload/timing, decode successfully, use faststart, and save at least 15% of original bytes.

A source can opt into `public-reel-v1` on mobile via `mobileReelFrames` in
`public-video-sources.json`. List the zero-based chapter starts, including zero.
The profile inherits the mobile H.264, CRF, GOP, faststart and AAC settings with a
960 × 540 ceiling, 1,100 kb/s video cap and 1,100 kbit buffer. FFmpeg forces an
additional keyframe at each cut. Preparation and publication measure the sync
frames again, and the offline check compares them with the authored cuts.
The manifest and projection retain their base `public-demo-v1` format. Each
derivative's own version determines its immutable path. The current mobile
file stays active during preparation and HTTP checks. Desktop, other films,
watch pages, structured data and sitemaps keep their existing sources.

The command checks FFmpeg scale-filter support before using an encoder. Some platform binaries from `@ffmpeg-installer/ffmpeg` are too old for `force_divisible_by`; if the bundled binary is incompatible, the command tries `ffmpeg` on PATH. Install a current FFmpeg with libx264, or explicitly select it with `PUBLIC_VIDEO_FFMPEG_PATH`. An incompatible explicit choice fails instead of silently selecting another binary. Quality CI installs and selects the system FFmpeg for the real encoding fixture. This selection belongs in `frontend/scripts/_lib/public-video-ffmpeg.ts`; it does not change the authored profile settings or already published media, and does not alter server-side generation/thumbnail binaries.

The two profiles are independent. Insufficient savings records an explicit omission and keeps the exact original for that profile. An operational encode/probe failure is retryable and does not erase a sibling success. Publishing a replacement preserves an already active rendition until the new pending candidate passes current HTTP/Range verification and activation. Pending-only candidates and failures without an active rendition or omission do not satisfy critical-home coverage.

`public-video-sources.json` is the authored source catalogue. `public-video-renditions.manifest.json` is the full measured and reviewed state, including immutable storage identity, hashes, bytes, probes, omissions, failures, pending candidates and active HTTP evidence. `public-video-renditions.generated.json` is a browser-only projection of active display URLs and must not be edited by hand. The offline check validates source/manifest/projection coherence and fails on a stale projection. Activation writes the manifest before the projection, so an interrupted projection write can leave a recoverable stale projection; rerun the explicit `activate` command after verifying the intended manifest state and current public object to regenerate it.

Derivative URLs are content- and profile-version-addressed immutable objects. Do not change profile settings under a profile version that has already been published. A future profile change needs a new version and a reviewed migration of preparation, manifest and projection state; this migration is not automatic.

Review evidence records explicit visual and audio content acceptance. It is separate from deployment readiness: HTTP/Range verification and activation establish public object readiness, while Safari/iOS, other supported browsers, comparable Core Web Vitals and actual interactions still gate rollout. Keep original files and rollback references; this work does not authorize original or broad storage deletion.

## Repair and cleanup

Thumbnail repair must start with a truly read-only inventory: SELECTs are allowed; schema creation, original downloads, encoding, uploads and UPDATEs are not. Use the repair command's explicit apply mode only for an authorized bounded repair. Test against controlled fixtures before touching live data. Schema changes belong to application migrations, not to a simulation entry point.

Keep scan order stable when repairs update rows. Preserve valid originals and thumbnails; report candidate, successful, failed and skipped work separately. Do not equate attempted uploads with completed repair. Bound total work, batches and retries, and avoid overwriting concurrent edits.

### Image thumbnail repair command

`frontend/scripts/backfill-image-thumbnails.ts` owns the CLI and deferred I/O imports; `frontend/scripts/_lib/image-thumbnail-backfill.ts` owns option validation and the injected scan/update orchestration. `image-thumbnail-projections.ts` in the same directory owns the stored-reader inventory, conservative matching, and reference transaction. The CLI always wires it: a healthy `app_jobs` row can still be a candidate when its API/library references need repair. The default is a read-only inventory. With pnpm, pass flags directly, without a separating `--`:

```sh
pnpm --prefix frontend run thumbs:image-backfill --dry-run --after-id=0 --max=100 --batch-size=25
# Apply the SAME inventoried range, starting from its original cursor:
pnpm --prefix frontend run thumbs:image-backfill --apply --after-id=0 --max=100 --batch-size=25
```

Apply requires an authorized bounded repair. Batch size is 1–100 (default 25 or `IMAGE_THUMB_BACKFILL_BATCH`); maximum scanned rows per invocation is 1–10,000 (default 100 or `IMAGE_THUMB_BACKFILL_MAX`). `--after-id` accepts 0 through PostgreSQL's signed bigint maximum, defaults to 0, and is retained as a string. Unknown/conflicting flags fail before database/encoding modules load.

An explicitly supplied environment variable, including `DATABASE_URL`, takes precedence over `.env.local`, then `.env`. Keep connection strings outside logs and command arguments. The inventory performs SELECTs only and can run with PostgreSQL `default_transaction_read_only=on`; it never creates missing tables. Install the application's normal migrations before using the repair tool.

For each eligible job, the adapter inventories image `job_outputs`, undeleted image `media_assets` linked to the job or one of its outputs, and image `user_assets` linked by legacy job metadata. Ownership must match, including a null owner. Each table is capped at 1,000 references per job; an oversized inventory fails explicitly rather than silently omitting references. Hidden/video jobs, deleted records, foreign owners and other jobs remain outside the repair scope.

Match output positions and original URLs before copying a thumbnail. A saved asset with an explicit output link must agree with that output; other saved assets need an unambiguous original-to-thumbnail match. Valid existing thumbnails win and are not replaced, even when they differ from the job thumbnail. A saved asset's existing valid column/metadata thumbnail can fill its own missing counterpart. Unknown or ambiguous originals fail the reference phase and remain operator-review items; never guess a match from a model name or generate another original.

After thumbnail creation, the runner first durably updates the job with its optimistic predicate. The adapter then uses a separate, short transaction for the references: lock and validate the current job source, reread the references, and guard every UPDATE with the exact `to_jsonb(record)::text` snapshot. This preserves timestamp and numeric precision. Change only missing thumbnail fields and the relevant update timestamp; metadata updates use `jsonb_set` in PostgreSQL so unrelated fields remain intact. No upserts, record creation, originals, status/payment changes or storage deletion belong in this phase. A conflict rolls back all reference writes for that job. Transaction statement and lock waits are limited to 15 seconds and 2 seconds respectively.

The summary reports actual `lastScannedId` and a separate conservative `resumeAfterId`. Use the latter to continue a run in the **same mode**: it freezes before the first failed or partially failed apply row. A dry-run cursor only continues inventory; switching to apply must use that inventory range's original starting cursor, or candidates would be skipped. Existing repaired rows are reread and skipped without regenerating their thumbnails.

An apply row can increment both `updated` and `failed` after a partial repair; remaining missing thumbnails remain retryable. Apply exits nonzero if any row failed, and conflicts never overwrite a newer row. The optimistic predicate uses exact `updated_at::text`, prior JSONB renders and the previous hero URL, preserving PostgreSQL timestamp precision.

`updated` counts jobs changed in either phase, once per job; it is not an upload or reference-row count. If references fail after the job thumbnail was committed, that job is both updated and failed. Retry the saved range: the existing thumbnail is reused and only the remaining references are repaired. A repair affecting references alone does not rewrite the healthy job or its timestamp. A successful retry becomes a zero-candidate inventory once all eligible representations are healthy.

`tests/image-thumbnail-projections-postgres.test.ts` exercises the actual CLI and SQL against disposable PostgreSQL, including read-only inventory, healthy-job/stale-library detection, environment target precedence, reference rollback, retry without duplicate encoding, concurrent edits, bounded scope and metadata preservation. Quality CI installs PostgreSQL binaries for these checks. These operational tests do not measure page speed or alter public routes, metadata, canonicals, hreflang, sitemaps, or browser loading behavior.

No checkpoint file is written. A hard process kill can prevent the final summary from printing; restart from the prior saved starting cursor. Tests simulate rejected operations/lost acknowledgments before upload, after upload and after database update, rather than OS signal handling. An uncertain upload can leave an unreferenced derivative and a retry can upload again. Do not claim exactly-once processing or delete originals/other assets to compensate. A lost database acknowledgment is treated as failure; retry rereads stored state before deciding whether repair is still needed.

Remove obsolete code/configuration in the lot that replaces it. Keep compatibility adapters only while known consumers still need them. For storage deletion, first inventory references from jobs, the library, public examples, watch pages and localized content. Distinguish temporary files, replaced derivatives and user originals; never delete a broad set simply because it is old.

## Validation checklist

- Behavioral tests for the edited playback or URL/repair boundary, including the bug's reproduction.
- Existing relevant performance, media, architecture and localized-route contracts.
- `npm --prefix frontend run lint`, `npm run lint:exposure`, `git diff --check`.
- Production build and browser smoke for changed public surfaces; explicit before/after performance evidence for initial-load changes.
- Supported browser checks for media behavior, including Safari/iOS before broad rollout; record any untested environment rather than claiming coverage.
- Documentation describes shipped code without treating incomplete browser, device or field-performance validation as finished.

### Model editorial hero framing (redesign D81)

The cinematic model-page pilots opt in through exact-locale `cinematic` content and return through `ModelCinematicPage` before the legacy section assembly. This renderer owns its hero, section navigation, examples, prompting, specifications, pricing and FAQ composition; it shares commercial promises, capability projections, localized content and schema builders, not the old visual sections. Header adaptation is scoped through `:has(.model-cinematic-page)` and must disappear when navigating to an older model. They use a single priority image hero with fixed geometry; its original remains a separate link. Their scoped stylesheet is imported synchronously by the model route. Below-fold proofs use lazy responsive images and native prompt disclosures. Only the edit comparator, alpha-background inspector and existing copy button require client state.

`model-cinematic-hero-displays.json` records a reviewed AVIF display profile for the two pilot heroes. Its ten hash-named files are generated from the exact original hashes with `node frontend/scripts/prepare-cinematic-hero-images.mjs --write --source=first-light=/absolute/original.jpg --source=midnight-run=/absolute/original.png`. The default command is read-only and validates geometry, hashes and bytes. The image-page mobile hero uses an authored portrait crop; the video-page mobile hero keeps its landscape scene beneath the title so the driver and car remain visible. These are display derivatives, never generation/editing references. The source originals and existing WebP fallback stay unchanged. The server emits mutually exclusive desktop/mobile AVIF preloads matching `<picture>` sources; do not add Next `priority` to the fallback and download a second hero. This profile does not change the global image optimizer. Check actual network selection, visible quality and before/after loading on both viewport sizes after preparing new derivatives.

Seedream cinematic proofs extend `seedream-editorial-images.json` to exact i2i reference IDs/hashes, portrait geometry and native transparent PNG. Both original and display alpha are verified. The second edit refers to the wardrobe result, never silently to the first source. `reviewed_byteplus_output` provenance identifies the reviewed generation manifest; it does not invent a raw provider receipt.

`model-cinematic-start-frames.json` is a separate illustration manifest. Its Sunburst images do not enter the public video registry or become Flash videos/VideoObjects. Original image URLs and display WebPs remain separate. Each visual has one page placement; comparison reuse is confined to the source-dependent edit control. Text-only Prompt Lab recipes may share the exact prompt with a proof; render that photograph only once and expose its original/prompt in that placement. `tests/model-page-cinematic.test.ts` validates the source lineage, alpha, geometry, locale isolation and placement rule. Before replacing a start frame with a real video, use the existing public-video ownership and playback contracts and retain the actual generating model's provenance.

`ModelDecisionMediaCard` declares `data-media-kind` from the resolved playable source. Model heroes use a 16:9 frame at desktop and mobile widths; video and poster use `object-fit: cover`, while image-only heroes use `contain` to preserve typography and composition. For galleries without admin curation, prefer a reviewed landscape video; preserve the order of admin-curated galleries. Video hero badges describe the selected render's audio, duration and aspect ratio; capability claims belong in the specs section. The full-render link preserves access to the original. Keep `ModelHeroMedia` priority and public playback policy unchanged. Compare equivalent production builds before claiming initial-loading gains.


### Tools illustrations and workspace captures (redesign D84)

`src/components/tools/toolbox-art.ts` owns the shared curated illustrations used by `ToolboxScene`, the marketing hub and tool cards. Empty app states keep their Illustration label. Character Builder’s generated fictional portrait and eight-view sheet are illustrations, not recorded app outputs; real workflow demos retain their existing sources and manual playback.

`src/components/tools/landing/tool-workspace-assets.ts` owns versioned WebP captures of the current local tool UI. Capture the actual interface, preserve visible settings, state the locale and visitor/authenticated context, and do not fabricate outputs. Replace captures with new versioned files after UI changes. `ToolWorkspacePreview` preserves intrinsic geometry and lazy loading with a full-size link. Angle keeps its route-local frame; its interactive orbit assets and responsive preparation policy remain separate. New direct WebP captures are bounded below 150 KB; validate loading and production-build performance before rollout, without inferring CWV improvements from byte size alone.

The version 3 captures (23 December 2026) show the actual signed-out English
workspaces in dark mode on a local production build at 1316 × 820. Reproduce
from the main element at a 1488 × 888 viewport, after fonts and above-fold
images finish loading. Preserve controls, guest sign-in actions and example
labels. The four images are approximately 90 to 104 KB each.

The input thumbnail and orbit texture in Angle share a display URL from
Next Image for the single bundled guest source. Keep the full source for
selection. Library and upload paths keep their existing display leases.
Upscale's public illustration and lens share responsive assets sized for
twofold magnification. Moving the lens or changing scale requires no new
image transfer. The linked full-size interface capture remains the exact
original even when its lazy inline preview is smaller.

### Storyboard and tool illustrations

`public/assets/tools/atelier-v1` holds original illustrations and isolated
editorial assets for the tool picker, empty states and public guides. They
are distinct from submitted media, provider examples and job results. The
public storyboard uses one responsive poster for all six cells. Viewer
interaction loads the original sheet for the enlarged frames. Its playback
follows the same cut boundaries as the prompt without mounting a video player.
The editor shares shot coordinates with the image templates and the selective
PNG patcher. Verify both the panel boundaries and unchanged pixels using the
[Storyboard checks](storyboard-workspace.md#verification).

### Private image references and library previews

`images/image-generation-references.ts` checks storage ownership for every engine and character reference before normalization or provider access. External public URLs retain their existing behavior; the marketing namespace requires the exact manifest permission in `marketing-media/access.ts`. Nano Banana 2.1 retains its additional library-membership requirement. `image-reference-normalization.ts` obtains its transient read through `createOwnedMediaReadUrl`; an unowned source must never be copied into the caller's namespace.

Library-row ownership does not authorize every URL stored on that row. `agent-api/media-library.ts` checks each thumbnail, preview and original against the row owner's storage namespace before issuing a private MCP preview grant. Foreign candidates are skipped, allowing an owned fallback or no preview. `tests/image-reference-ownership.test.ts` and `tests/media-library-preview-ownership-postgres.test.ts` cover two-account denial and valid owned reads without live storage or provider calls.

### Private timeline export transport

Export manifests, estimate hashes, reservations and stored artifacts retain canonical unsigned URLs. After canonical Project/Sequence and storage-owner validation, `timeline-exports/media-security.ts` uses a method-specific 300-second HEAD grant for private source metadata. Its validation result stays canonical. The worker validates again using `job.user_id`, then builds a separate GET-only render copy with one-hour access, covering the bounded 45-minute render; it never saves that copy. Public allowlisted originals retain their existing validation, content-type/size limits, redirect refusal and timeouts. Worker diagnostics redact signed URLs before logging bounded browser warnings/errors and the original caught render error/stack; ordinary browser console output is discarded. Progress updates apply only while the job is rendering, preserving a terminal error or completed artifact against late callbacks.

`timeline-exports/media-access.ts` projects completed artifacts with a stable authenticated `/api/studio/timeline-exports/{id}/media` delivery URL and a separate `canonicalOriginalUrl`. Individual reads, POST replay and owned Project history share this projection, so polling never resets playback with a new signature. Delivery performs a read-only exact-owner completed-job lookup and redirects with a fresh method-specific 300-second GET/HEAD grant; its 307 preserves Range and uses private/no-store caching. Reopening a saved download renews access without a new job. The owned projection resolves legacy internal `output_asset_id` values to `media_assets.public_id` through an exact owner/source lookup and the Studio media resolver; it leaves the stored job unchanged. Canvas assets persist the canonical original and public asset ref; their playback uses the existing ephemeral media-access mechanism, stripped from workspace snapshots. A signing failure never returns an inaccessible private original as a fallback. Offline tests cover real method-specific signatures, exact-owner denial, canonical manifest preservation and actual route/renderer orchestration with network/storage doubles. These checks do not qualify remote ECS dispatch or live storage delivery; the deployed worker must include this transport correction before the isolated pilot renders private sources.


New timeline exports record provenance in `media_assets.metadata.timelineExportId`; `source_job_id` remains reserved for `app_jobs` and is unset by this writer. Some legacy exports incorrectly stored their `tlx_*` ID in `source_job_id`. They remain subject to all normal Studio resolver guards: do not add a read-time exemption or silently repair them while listing. An explicit, separately authorized repair must match one completed `app_timeline_exports` row to its exact owner, `output_asset_id` and `output_url`, require the same `source_job_id` and a null `source_output_id`, verify there is no corresponding `app_jobs` record, then preserve provenance in metadata while clearing only the incorrect `source_job_id`. Preserve public identity, original URL, payment/job state and unrelated metadata. Missing measured facts are handled by the existing `hydrateOwnedVideoMediaFacts` insertion path, outside editor locks, followed by full mutation revalidation; export duration/settings are never relabeled as probe results.

### Conversational timeline thumbnails

`studio/conversation-preview-media.ts` resolves each owned media reference and grants thumbnail access separately from original playback. Canonical `thumbnailUrl` stays unsigned; `thumbnailAccessUrl` belongs only to the preview response. The conversation timeline uses that access field for private thumbnails, an image original may supply the fallback, and video bytes must never be sent to an image element. Both client snapshot serialization and the server workspace writer strip thumbnail access alongside original grants. Export manifests retain only canonical source/thumbnail URLs.

## Video discovery gallery and reader

The examples route now renders 24 unique cards per URL page. `videos-catalog-page.ts`
counts, orders, deduplicates and selects eligible IDs in one SQL snapshot before
hydrating only the selected page. There is no catalog-wide 120/400 limit. Homepage
request-scoped readers retain their separate batching contract. Without an explicit global
curation, the general catalog combines the hub plus public family/model destinations.
Family curations suppress their inherited model destinations; an explicit global
manual/hybrid curation remains authoritative. Membership already authored in the hub
stays independent of a family's inherited selection; family exclusions are not a
catalog-wide deletion. Resolve stored engine IDs and aliases
through the registry and apply discovery policy before count and pagination. The four optional
opening slots count within page one: 16:9, 9:16, 16:9, 16:9. Only the two small
landscape preview frames crop; original watch media stays unchanged. Other sorts
and later pages use native-ratio rows. Incomplete opening sets fall back to those rows.

`useGalleryPreviewBudget` permits up to three visible short previews on desktop and
one on mobile, with hover/focus priority, a global pause and suspension while the
reader is open. Cards still delegate reduced-motion, data-saver, hidden-document,
autoplay rejection and source fallback to `useExampleCardPlayback`. Only the first
visible poster is prioritized; the other three opening posters are eager with
normal (`auto`) fetch priority. Do not demote these visible posters to `low`:
Chrome can promote nearby lazy continuation images ahead of them, leaving opening
cards blank after the lead has painted. They add no preload or explicit high-priority
hint. The continuation remains lazy. There is no competing separate
hero. Update root LCP guidance accordingly when changing this surface again.

Every card retains its real standalone watch link. An ordinary click dynamically
loads `ExampleReader.client.tsx`. `useGalleryReader` preserves gallery page/filter
and scroll, uses one history entry, and fetches adjacent 24-card windows only at a
reader boundary. Back closes and Forward can reopen the last selection.

The server `ExamplesGalleryGrid` boundary sends card summaries without the unused
`promptFull` field. Prompt excerpts, accessible labels, sources and links stay the
same; opening the reader or continuing in the app still loads the full approved
prompt from the existing detail endpoint. Do not duplicate every complete prompt
in the initial gallery's RSC client props.

The initial examples route prepares those summaries without awaiting current
prices. `prepareCurrentExamplesGalleryData` starts one observed canonical-price
promise; `examples-gallery-prices.tsx` projects only localized price-label server
slots through the existing grid/card boundary. Keep the poster and gallery in
the initial server response, including family and paginated routes. Pending or
unavailable prices must never use historical generation costs. Reserve caption
space for wrapped reference labels before revealing them, and keep the reader's
independent fresh detail quote. `tests/examples-price-streaming.test.ts` exercises
the held-price stream, per-card identity, localized labels and failure paths.

Narrow opening side cards let their caption contribute its minimum content height;
do not absolutely position that text into a row shorter than its model, settings and
price. Keep the lead poster's fixed ratio and full-card native watch links. The browser
layout contract covers classic scrollbar width as well as overlay scrollbars, real
French price spacing, fallback fonts, and stable reserved space before prices resolve.

Source playback uses `usePublicVideoControls` with Auto/Original policy and `preload="none"`.
The existing standalone watch page remains the authority for canonical, metadata,
VideoObject, redirects and sitemap eligibility; the dialog is not a new SEO route.

`ExampleReaderContent` is shared by both presentations. A direct request renders
its H1, primary video, editorial context and structured data on the server. A gallery
entry uses an H2 in the dialog and the existing watch URL in browser history; closing
restores the gallery rather than fetching a second record page. Share resolves the
canonical URL, while direct legacy ID requests keep the existing slug redirect.

`components/examples/VideoWatchShare.client.tsx` owns `VideoWatchShare` for both
the gallery reader and direct watch route. It presents a persistent compact row, with a
canonical-link copy action and an announced confirmation. Clipboard failures expose
the same URL in a selectable read-only field, and the clipboard fallback returns
focus to the reader action. Feedback belongs to its watch URL, so navigation cannot
show another video's copied state. The public reader does not mount the owned-video
social publishing panel or prepare a video file for this link action. Its six visible
link destinations (X, WhatsApp, Telegram, LinkedIn, Facebook and e-mail) reuse the
library's pure `buildVideoShareIntent` owner, always using the current canonical
watch URL. Existing local brand icons are lazy images; no platform SDK is loaded.
TikTok, Reels and Shorts in the owned-video panel are file-publication workflows,
not canonical-link destinations. Reader settings are plain text with separators;
only actions retain outlined buttons. Adapted quote values keep their gold dotted
underline without a button-like border.

`example-reader-styles.tsx` owns the reader's scoped class mapping and CSS. The
synchronous `/video` route layout emits `ExampleReaderStyles` before page data
resolves; the dialog portal emits it including loading/error states. The small
stylesheet is inline only on watch routes or with the dialog; do not
import it from the initial gallery or add it to site-wide CSS. This avoids an extra
blocking stylesheet request before the watch poster. Every class uses the
`video-reader-` prefix; descendant integration styles remain scoped beneath it.
On mobile, comparisons follow prompt/reference/share content in DOM order. Do not
move a later streamed comparison block ahead of an already painted prompt with CSS
`order`: warm-cache navigation can shift that prompt by the full quote block height.
The poster keeps its existing optimized URL and single matching preload. Verify
response headers and the network trace: moving a hint earlier in HTML alone does
not change style hints that Next has already sent in the response headers.

`GET /api/examples/[id]` is an uncached read-only detail projection. It rechecks the
same public/completed/indexable/live-output eligibility as the catalog, returns an
explicit public DTO and never exposes ownership, raw snapshots or private references.
Source images use the existing approved-editorial/public-stable-media gate. The
editorial single-video lookup is bounded to one row. No schema bootstrap belongs
on this read path.

On a standalone portrait watch page the existing reader container breakpoint
separates the two presentations. Above 960px of inner width, the film and its
transport stay together at left while the heading, settings and compact creation
actions share the right column. Navigation, breadcrumbs and controls reserve
224px of viewport height. The stage inherits its aspect ratio from the player
and fullscreen uses a centered control strip. At 960px or less, retain the
existing stacked layout and its 64dvh sizing rule (52dvh and a 280px width cap
on phones). These wide-screen adjustments do not apply to the gallery dialog.
`tests/example-reader-layout-browser.test.ts` covers both sides of the breakpoint.

The reader uses a landscape media/tools layout and a portrait media column with
tools and comparison offers alongside it. Container queries collapse these into
document order on narrower surfaces; small screens show compact offer rows with
44px generation controls. The media frame keeps its exact ratio and transport
controls sit outside it. The gallery toolbar keeps Previous/Next/Close available
while scrolling, including loading/error close behavior and the existing focus trap.
Historical render cost belongs with the original media settings; each new-generation
estimate belongs to its own settings and app handoff. Unknown original settings are
labelled as incomplete, without claiming that a proposed configuration is identical.
The comparison heading states that these are prices for this prompt and one new
video per estimate. Each model action opens the prompt and its displayed settings
in the app; it does not launch or charge a generation. Explain adapted settings only
when a proposal differs, and keep the prompt-only reference exclusion and final
price confirmation visible below the offers.
Persistent sharing reuses the library's link intents with the canonical link only. Prompt
copy uses the shared clipboard fallback and retains a manual full-text fallback.
The public detail DTO normalizes database dates into ISO strings for identical RSC
and JSON output, avoiding server/client differences in the editorial time attribute.

Direct watch pages start the configured engine and price-policy reads alongside
their watch-data lookup with `prepareExampleWatchDetailContext`. Both context reads
run concurrently, and every comparison reuses that one request-scoped policy and
configured catalog. The context remains server-only; only the explicit public
detail DTO reaches the reader. There is no cross-request quote cache or streamed
replacement that changes the reader geometry. Verify measured loading before
claiming that this overlap improves Core Web Vitals.

Concurrent comparison quotes also share selected tariff reads through
`createScopedCustomerTariffQuoteLoader` in `server/pricing/customer-tariff-store.ts`.
The canonical billing kernel still resolves every exact/continuous selector and
price. Each microtask batch reads the state revision, selected current cells and
ordered history in one `REPEATABLE READ READ ONLY` transaction, without maintenance
locks. A malformed selected cell fails only its selector; a database failure stays
unavailable. Later batches read fresh state, including when the same context is
reused. This is neither an HTML cache nor a price cache across requests. Preserve
the original single-reader/transaction executor paths for charging and operational
validation. `customer-tariff-public-batch-postgres.test.ts` verifies reader and
complete watch quote parity, subsequent edits, snapshot consistency and SQL count.

Direct watch pages pass their already prepared signals to `buildExampleWatchDetail`.
That path reuses the validated editorial/source-image projection from
`getVideoWatchPageDataById`, without reading editorial entries or resolving source
images again. API opens still perform their fresh lookup and source-image checks.

Stored example charges remain historical and immutable; public readers do not show
them as current prices. Comparison estimates use explicit executable text-to-video
proposals with no references. Measured source settings guide the proposal ranking;
unknown settings remain unknown and each proposed configuration is labelled. The
headline identifies the original model's priced settings and any adaptation, rather
than claiming to price the historical render. `computeCurrentPublicSnapshot` owns
current prices and shares one DB policy read across the response; an unavailable
policy yields no price, never a legacy or historical fallback. Up to three model
proposals are selected by duration, format, resolution, audio and distinct price,
without claiming equal quality.
`buildExampleRecreationHref` passes the full scalar scenario through login; generation
always requotes. Ordinary `/app?from=…` continues the original reuse flow.
That flow waits for the selected example to commit before exposing the composer or
clearing `from`; startup draft reconciliation cannot discard the import. Source,
route and account guards reject stale responses. The public video read projects only
the validated `requestedResolution` scalar from the stored settings, without returning
the raw snapshot or private inputs. Measured output dimensions take precedence;
the recorded resolution fills missing dimensions rather than selecting the engine default.

Regression coverage: `examples-catalog-pagination-postgres`, `examples-discovery-layout`,
`gallery-reader-navigation-dom`, `example-watch-detail`, `example-recreation`,
`workspace-example-recreation-dom`, and existing public-video/watch/SEO contracts.

### Local public gallery review data

Run `pnpm --dir frontend exec tsx --tsconfig tsconfig.json scripts/capture-public-examples-review.ts`
to capture JSON from each public family independently, paging until the API reports a complete
feed. The opt-in development snapshot unions real public hub/family media for the general
catalog, retaining current discovery policy and deduplicating IDs. Historical archive feeds
remain separate. Never derive families from the first 120 hub videos. The deployed hub API
can report its loaded window as the total; this local union reviews the new default catalog,
not the production admin's private configuration. Captured prompts and original media URLs
come only from public APIs; no production database or publication writes occur. The server
caches this file in process, so restart the opted-in dev server after recapturing it.

### Homepage visual refresh, 2026-10-18

The curated hero selects MiniMax H3, Seedance 2.5 and Wan 3 through the authored
`*-home` source registrations; Kling 3 Pro and LTX 2.5 Pro remain unchanged.
The workspace proof uses real light-theme captures, and the conversation chapter
reuses Studio's reviewed static capture. See [preview evidence](../qa/home-visual-refresh-2026-10-18.md)
for source identity, rendition checks, before/after loading measurements and
validation limits. Originals, public reader ownership and mobile loading intent
remain unchanged.

The 2026-10-21 FLUX 3 Max selection replaces the first hero with film 16,
The Uncrowned, and moves the exact MiniMax H3 flight scene to fifth. Seedance 2.5,
Wan 3 and Kling 3 Pro retain their positions. The authored source registration,
canonical rendition activation and new immutable first-poster evidence are in
[the selected-media review](../qa/flux-3-max-selected-media-2026-10-21.md).

### Private uploaded media names

Image uploads retain the original filename in the canonical library mirror as well
as the legacy upload record. Authenticated library search includes `originalName`
in both stored sources. The private assets API supplies a display name with
`label`, `fileName`, `filename`, then `originalName` priority; cards and inspectors
retain that name without deriving public titles from it. Publication readers are
unchanged. A canonical row missing a usable original name can read that one field
from a legacy row with the exact owner, media kind and logical origin. The newest
matching legacy row wins, then its ID breaks timestamp ties; other legacy metadata
never overwrites the canonical row. Search matches the logical group and keeps its
canonical winner, custom label, identity and pagination. Legacy-only media remains
readable. No stored asset is mutated or backfilled; rows with no surviving name
remain unnamed.

### Library import account lifetime

`LibraryPageClient` keeps its account-keyed subtree. `useLibraryImportQueue`
owns a serial Uppy queue for the account/context; its lifetime is independent of
the open import presentation. Adding another file appends it. Pause completes the
current transfer and waits before the next file. Close/reopen retains pending
work and confirmed results; owner change or unmount retires and aborts the queue.
`library-file-import.ts` uses existing image/audio FormData and video
FormData/application-chunk transports through `ownedAuthFetch`. The owner is
checked after preparation and session lookup, before dispatch; server upload
authorization remains authoritative. Late results cannot enter a new owner's UI.
Cancellation cannot undo a server-accepted original. Confirmed originals publish
cache invalidation for their initiating owner even if final visibility fails.

Canonical lookup and explicit Restore are a separate completion step. Failure
retains the accepted asset and retries that step without uploading its bytes
again. Re-adding the same successful immutable File object repeats completion/Restore
without transfer. Queue selection IDs use object identity, because equal name, MIME,
size and lastModified do not prove equal bytes. A fresh File always uses the existing
server content-deduplication owner, including genuine same-content reimports; no
whole-file client buffering or hash is added to decide queue identity. Background upserts never restore
Trash. `library-import-account` and `library-import-queue` test actual adapters,
partial success, pause, close/reopen, completion retry and retirement.

### Image references and library read ownership

The account-keyed image workspace passes its owner to `useImageReferenceSlots`.
`useImageReferenceSlotLifecycle` synchronizes reference state with per-slot upload
cancellation, including direct draft hydration, library/character selection and
model pruning. Replacing one slot leaves other uploads active. Unmount retires all
operations and releases blob previews; late preparation, session lookup, response
parsing and errors cannot overwrite or clear a replacement.

`ownedAuthFetch` binds image reference uploads, the character reference fetcher and the shared saved/recent media
readers to the supplied owner. It checks the session after refresh, rejects a
missing or different owner, forwards cancellation and dispatches exactly that
bearer with cookies omitted. For reads, the owner comes from the SWR key; a
different account's response must never enter that cache entry. Server JWT
validation remains authoritative. Cancellation does not undo a server-accepted
upload. This is an operation ownership guard, not a replacement for server auth.

`image-reference-upload-account`, `library-owner-cache` and `owned-auth-fetch`
test the actual hooks, SWR cache and transport with synthetic sessions and files.
They cover delayed session/decoding/body work, A→B→A remounts, selection races,
independent slots, saved and recent media, and preserved pagination.

Successful image/audio/video uploads, including direct and multipart completion,
add read-access fields through `server/media-library/upload-read-access.ts` after
persistence. It reuses the exact stored-source/fence lookup and descriptor/signing
owner; request URLs, revisions and metadata never define a lease. A replaced source
cannot mix a new lease with the response's original URL. If read preparation fails,
the acquired upload stays successful with a private marker; a resolved descriptor
is retained with expired access for later renewal, while an unresolved row never
gets an invented revision. Responses are private/no-store. The client video parser,
Image/Video reference adapters and tool source adapters retain these fields without
rewriting canonical URLs used by generation. Draft serializers retain stable
owner/ref/revision only, never transient grants; restoration requests fresh access.
Private readers must not fall back to canonical originals or posters while a lease
is missing or retired. Local blobs and genuinely public sources retain exact display
behavior. `upload-read-access-postgres`, `workspace-private-source-dom` and the
private tool-source DOM suites cover this producer/consumer boundary.

### Video workspace reference upload ownership

`useWorkspaceReferenceAssets` and `useWorkspaceKlingElementAssets` share
`useWorkspaceUploadOperation`. Each upload captures the confirmed account and
uses `ownedAuthFetch` for every request. Account changes (including A→B→A) and
unmount abort pending operations; preparation and late responses retain the
existing account-generation guards. No request may fall back to ambient cookies
or a newly selected account after session lookup.

Video upload completion must measure the complete original before recording a
ready library asset. Both direct and multipart completion use
`video-upload-metadata.ts`, which delegates to the shared buffer probe and honors
MOV display rotation. Persist duration, dimensions and `mediaFacts` in both
`user_assets` and `media_assets`, and return those facts and the canonical asset
reference to the client. Preserve the uploaded bytes, original URL and MIME type.
Unreadable media returns `METADATA_UNVERIFIED` rather than a successful import
whose Modify quote cannot resolve. `tests/video-upload-completion-metadata.test.ts`
exercises both routes with real media, including portrait MOV and large payloads.

The completion routes also pass those same measured bytes to
`video-upload-poster.ts` before recording the library entries. They keep a
single private poster on the legacy upload and the canonical asset and return
the selected durable thumbnail with separate read grants. An encoder failure
keeps the validated video usable. Avoid a second download of a large upload
just to produce a frame. The immediate picker needs the original, canonical
ID, thumbnail, measured facts and response-only access fields together.
`library-picker-upload-dom` covers both image and video selections and retires
delayed results when the initiating account changes.

Both video inputs use `uploadVideoFile`, including Kling element videos. Files
above 4 MiB use its existing multipart protocol instead of one oversized function
request. Each part and finalization recheck the initiating owner. Server limits,
validation, original URLs and error messages remain authoritative. Cancellation
cannot undo uploads already accepted for that owner. A separate abort transport
uses a ten-second signal and the initiating owner to clean acknowledged temporary
parts even after unmount; it must never use a different account. Existing callers
without a separate abort transport retain their current cleanup behavior.

`tests/workspace-upload-owner.test.ts` exercises the actual hooks, Kling file
input, SWR and transport with synthetic sessions/HTTP boundaries. It covers
session races, unmount, in-flight parts, character cache isolation, and measured
multipart bodies for 1, 8 and 20 MiB files. These are browser-DOM/transport tests,
not paid generations or a claim of live storage validation.

### Video workspace input eligibility and prompt mentions

`lib/media-input-eligibility.ts` projects known media facts against the exact
resolved model, mode, operation and field. The full library, recent-media picker
and reference upload owner share this projection. Missing metadata remains
selectable for authoritative verification; it is not evidence of compatibility
or incompatibility. Long sources remain selectable when the existing private
passage preparer can handle them. Too-short sources require replacement, since
trimming cannot make them longer. Keep strict provider geometry/duration checks
in their existing pure validators rather than duplicating provider policy.

Library Import routes through the workspace's owned uploader, with account,
model/mode and target-slot guards around asynchronous decoding. Image imports
retain their existing normalization: apply the slot's byte ceiling to the
prepared image, not the raw image before compression. Stored images do not
receive that assumption. Server ownership, measured source facts and pricing
remain authoritative; browser eligibility never creates a quote or new mode.

`ReferenceThumbnail.client.tsx` uses a stored poster separately from the original
video/audio URL. Missing temporal posters use a media glyph, without eager
decoding or public optimization of private grants. `workspace-reference-mentions`
projects only authored provider tokens using the submitted canonical URL order.
`useComposerReferenceMentions` inserts them at the prompt cursor and requires an
explicit review if a used token changes its asset association. Both retained
single and multi-prompt text, and supported Kling token aliases, participate in
that guard. Generic role labels (such as H3 portraits) are not prompt bindings.

The specialized Kling element picker uses `kling-element-media-constraints.ts`
for the same existing image minimum as server element validation. Its uploader
retires model/mode or replaced-slot work and removes only pending initiating
asset IDs; account changes cannot mutate another owner’s retained elements.

The workspace References menu offers subject references only where the existing
Kling capability/mode allows them. Its empty default builder appears after an
explicit choice; retained subject assets (or multiple explicitly added subject
rows) render immediately. This is presentation state in the reference owner:
opening/closing References never clears elements, prompt tokens or regular
references. The route still owns the unchanged builder callbacks and limits.
`tests/workspace-subject-references-dom.test.ts` covers opt-in and retention;
`tests/seedance-draft-composer-dom.test.ts` covers the route's initial projection,
and `tests/workspace-subject-references-browser.test.ts` checks the real shared
components/CSS at mobile and desktop widths, with synthetic media and no renders.

`media-input-eligibility`, `workspace-upload-owner`, `reference-picker-dom` and
`workspace-reference-mentions*` cover these boundaries. The model/slot matrix is
a known-facts audit, not certification of every provider render or file codec.

The prompt heading is owned by `ComposerPromptHeader.client.tsx`. Its localized
clear action keeps a one-step undo in `ComposerPromptClear.client.tsx` memory only;
new text invalidates that backup. Clearing/restoring uses the existing prompt
callback and synchronously focuses the same textarea for mobile keyboards. The
shared action never clears multi-prompt scenes or media references. Character and
Kling subject actions remain in References, not the prompt heading. Browser tests
exercise Chromium and WebKit at touch and desktop widths, including rapid edits.

### Milo Studio preview

`studio-milo-preview.webp` is a real isolated connected-task capture from
`connected-studio-task-browser-integration.test.ts`, cropped to the workspace.
It replaces the displayed old capture on home and the Studio landing without
changing their 1354 × 832 geometry, responsive sizes, lazy home loading or Studio
priority. The WebP is 25,310 bytes versus 48,132 for the previous image; this is
asset-transfer evidence, not a claim about production Core Web Vitals. The
original image remains available for historical review. Reference behavior and
media originals are unchanged.

### Workspace video and audio passage selection

`VideoExcerptSelector.client.tsx` is the shared, lazy manual range dialog for
Modify, Extend and Reframe sources, plus supported video/audio reference slots in
Create. `VideoExcerptControl.client.tsx` owns its
presentation session; both workspace and default composer reference surfaces use
it. Opening, moving a control and cancelling create no media. The dialog keeps
the latest requested position while the media element is seeking. Flush that
position on `seeked` so rapid range changes and Play cannot issue overlapping
seeks during first-frame decoding. Exact numeric ends
retain measured fractional duration; an unchanged full range is a no-op.
Returning an excerpt to the legal full original restores its retained canonical
identity, URL, filename, MIME, size and measured facts without another preparation.
The ordinary quote lifecycle still invalidates and requotes that source change.
The selected slot's trigger survives URL replacement so modal cleanup can restore
keyboard focus after Apply. Its dialog session remains keyed by source URL, with
model/mode/slot keys on the control; retired async callbacks cannot close a newer
session or steal its focus.

`useWorkspaceVideoExcerpt` owns account/model/mode/source fencing, explicit abort,
atomic upload reservation and rollback/settlement. It composes the existing owned
upload operation, never ambient-cookie authorization. Apply calls the trusted
`/api/uploads/video/excerpt` or `/api/uploads/audio/excerpt` endpoint (by actual
media kind), passing the declared `fieldId`, and replaces only that slot with the
actual measured owned result. Original/range lineage supports subsequent edits
against the original. Blob previews needed by that lineage survive replacement
and are released when no selected lineage uses them, on account change or unmount.
Temporary signed previews remain distinct from canonical URL/ref identity.

Prepared excerpts carry `videoExcerpt.version: 3` and `storageAccess: 'private'`.
The internal `privateStorageScope: 'video-excerpt'` uses reserved file leaves
starting with `video-excerpts-private-v3-`, with `storageAcl: null` and
`Cache-Control: private, no-store` for the original and generated thumbnail.
The `video-excerpt-private-v3` content-addressed namespace also creates a fresh
legacy asset identity even when a v1/v2 excerpt has identical bytes and provenance;
preparation never changes or silently reuses that old object. The existing
`user-assets/by-content/<owner hash>/` and `user-asset-thumbs/<owner>/` roots keep
their ownership, producer-fence and SQL reference contracts without a migration.
Missing thumbnails are not retried during persistence. Later library thumbnail
recovery and `scripts/backfill-upload-thumbnails.ts` recognize the reserved original
leaf, authorize a temporary owned read and keep the same private thumbnail scope.
Scoped uploads reject paths outside the four protected patterns before writing,
including an unrecognized staging prefix; ordinary uploads keep their existing rules.

**Storage prerequisite:** ACL omission and cache headers do not override a public
bucket policy, and `BucketOwnerEnforced` disables object ACLs. Before deploying this
writer, preserve existing policies and deny anonymous `s3:GetObject` and
`s3:GetObjectVersion` on exactly these four key patterns, retaining access for the
application signing principal:

- `user-assets/by-content/*/video-excerpts-private-v3-*`
- `user-asset-thumbs/*/video-excerpts-private-v3-*`
- `mcp-reference-staging/user-assets/by-content/*/video-excerpts-private-v3-*`
- `mcp-reference-staging/user-asset-thumbs/*/video-excerpts-private-v3-*`

Verify both global and regional origins: unsigned GET/Range is denied, signed
GET/Range succeeds, and existing public media stays readable. A fresh synthetic
canary establishes policy behavior; deployed excerpt qualification must also prove
the actual original and thumbnail keys match these patterns. This change does not
alter older objects or the separate privacy rollout of existing MCP imports.
The response retains the canonical original URL and returns temporary signed
playback and thumbnail URLs. Luma direct submission signs all URL references in
its validated provider payload (source, start/end frames and edit keyframes)
through owned-media access, as Fal already does at its transport boundary.
Provider grants never replace stored identities or survive in attempt diagnostics.

`getVideoExcerptLimits` remains the model source-policy owner. `getMediaExcerptLimits`
resolves any temporal reference against its exact engine, active mode and declared
field, retaining its MIME, size and duration policy. It never borrows another mode’s
references or uses requested output duration to shorten a reference. Only slots
accepting the prepared format (MP4 video or WAV audio) offer preparation.
`getMediaExcerptImportMode` lets unified Create import a declared reference before
its presence selects `ref2v`/`a2v`; Modify/Extend cannot borrow creation-only slots.
`workspace-input-schema.ts` filters source workflows before unified creation
expansion. Wan 3/Prime present Create, Modify and Extend; restored `ref2v` inputs
still select Create and submit `ref2v`. Their document/web URL options remain
available from empty Create and select `ref2v` when filled; an empty Create without
references uses `t2v`. Model schema, provider modes and legitimate
optional image/audio references remain authoritative.

New Modify selections initialize supported requested output timing and framing from
measured source metadata. Source-inheriting models retain their existing policies;
Extend retains an independently chosen continuation length. This is a UI default,
not a new tariff or provider policy. Fractional source timing is retained for input
billing while requested integer output timing rounds up when supported. Full saved
job/draft settings, manual changes during upload, and signed playback URL refreshes
remain authoritative. The source mutation revision and pending upload identity
separate explicit selection from restoration.

Create parks ready Modify/Extend/Reframe source inputs in account/engine-scoped,
per-mode memory; parked clips are absent from both quotes and submissions. Returning
to the source mode restores its selection, while ordinary Create references (including
Kling Reference) retain their normal behavior. No library media is deleted. Unfinished
uploads leave the composer when switching; their late completion cannot reinsert a
removed slot. Imposed controls are plain information rather than editable buttons in
both Modify and Extend. Generated audio controls remain distinct from provider-specific
source-audio preservation options.


Import relaxation is explicit and restricted to the selected temporal field, within
preparation duration and existing byte/upload bounds. Audio multipart uploads pass
`prepareExcerpt=1` only from a range-enabled slot and use a mode actually declaring
that slot, even before Create infers it. No model generation limits are raised. A long uncut source stays selectable but cannot
receive a quote or generate outside its model limits. Editor state also masks
quotes/Generate immediately. Prepared facts flow through ordinary preflight inputs
and existing inherited/requested duration projection; output settings and tariffs
have no excerpt-specific calculation. Input assets and transient editor state are
not persisted by the workspace's form/prompt draft-storage owner.


Excerpt preview access resolves the owned original through
`server/video-excerpts/source-access.ts` and the authenticated, same-origin
`/api/uploads/video/excerpt/source` or `/api/uploads/audio/excerpt/source` adapter,
with exact media-kind validation. The request accepts an asset/job-output
reference, never a URL to sign. `createConversationMediaReadAccess` provides the
short-lived full-timeline URL. Gallery previews remain unchanged and may be shorter
than the source; they are not valid excerpt timelines. The workspace's initiating
account operation fences read responses as well as preparation responses. Local
upload blobs already contain the whole original and need no access request. Opening
still fetches no video bytes until explicit Play or scrubbing; access failure is localized and
Cancel remains available. Canonical source identity never becomes a signed URL.

The excerpt encoder fits a complete frame count to the chosen interval at a
rational CFR cadence no higher than the measured source rate. Its output interval
is rounded down to milliseconds (under 1 ms), with an exact matching MP4 video
track timescale, so a final fractional-rate frame cannot cross an integer tariff
boundary. Exact integer model minima and maxima remain exact. Intervals shorter
than one complete source frame fail explicitly. The output bytes, stream facts and
upload container facts are independently measured; declared metadata is never
clamped. Audio is encoded as 48 kHz AAC with one 1024-sample priming interval
(21.34 ms) reserved at the selected end. The bundled Linux muxer otherwise includes
that delay in container duration and can turn an exact 18-second selection into
18.006 seconds. The time bound finishes both encoders; a video frame-count stop
can prematurely flush the audio. Decoded audio is checked within one AAC frame of
the selected length on both bundled macOS and Linux binaries. `h264-aac-v4` lineage
separates these bytes from earlier encodings.
Canonical duration projection, tariff ceilings and strict model source policy are
unchanged. Fractional-rate, VFR, 120 fps, tiny-clip, minimum and maximum checks live
in `tests/video-excerpt-{fractional-boundary,media}.test.ts`.

`useComposerVideoSourceWorkflow` owns the shared excerpt presentation mask and
source-workflow notices. The route hook retains account, reservation, request and
media ownership. Chromium excerpt coverage verifies keyboard focus restoration,
manual loading and independently reachable controls for long library filenames.


The selector delegates its single time axis to
`components/media/VideoExcerptTimeline.client.tsx`: two stable, focusable slider
thumbs resize the retained interval; its selected body moves the interval without
changing its length; the upper time ruler scrubs the paused preview. Arrow keys
move by 0.1 s, Shift by 1 s, and Home/End use the legal bounds. Thumb ARIA bounds
track the opposite thumb. Numeric controls retain exact typed fractions and serve
as the alternate precise/touch-assistive input. Pointer movement uses centiseconds;
source-end and Whole video reset preserve the exact measured source duration.
Focus selection/Full view changes the viewport only. Model validation remains in
`validateVideoExcerptRange`; the timeline must never silently cut an oversized
initial source to satisfy it. The primary duration is localized presentation only.

`useVideoExcerptFilmstrip.ts` owns optional local frame capture, activated only
by explicit playback or scrubbing (including a range edit that seeks its frame).
Opening and viewport zoom do not activate it. Capture uses one temporary decoder,
at most ten JPEG data URLs with neither dimension above 160 px, and a 12-second
overall deadline. Source changes/unmount abort pending waits and release its source.
Only that optional decoder requests anonymous CORS; the main player retains its
ordinary source access. Decoder/canvas/CORS failure leaves the time ruler and
selection usable, without retrying on every Play or reporting a preparation error.
Frames never become owned assets, persisted thumbnails or optimizer requests.
The selector-local style owner fixes stage geometry for portrait and landscape
sources and lets the dialog scroll in short viewports. Its dependencies remain
inside the existing lazy selector boundary; no backend or quote owner moves here.

`tests/video-excerpt-selector-dom.test.ts` exercises exact reset, model-invalid
ranges, keyboard/pointer moves, capture failure and cleanup. The real Chromium
fixture in `tests/video-excerpt-browser.test.ts` verifies decoded frames, mouse and
touch interaction, paused seeking, zoom, source geometry, short mobile viewports,
no initial media request, and shared modal focus/session fencing. This does not
certify physical-device VoiceOver/TalkBack behavior or provider CORS availability.


Audio preparation lives in `server/video-excerpts/audio-media.ts` and
`prepare-audio.ts`. It uses the same owned resolver, signed reads, bounded downloader,
concurrency slot, account fencing and private storage scope as video. Real bytes
must contain mono/stereo audio, with no video stream except an attached cover, and
fit the 100 MiB / 180-second preparation envelope. FFmpeg emits a distinct 48 kHz
PCM WAV up to 60 seconds, preserving channels and checking output timing within
one sample. These worker budgets do not restrict untrimmed generation accepted by
a model. The stored `audioExcerpt` lineage retains original identity, range,
source/output facts and hashes, never a signed URL. The distinct
`audio-excerpt-private-v3` identity uses the already protected
`video-excerpts-private-v3-` storage leaves; no bucket policy expansion or existing
asset mutation is needed. Reauthorization checks source and active input policy
before and after persistence. Full-original reset remains a no-op or identity
restoration, not a second encode.

Audio uses the same range handles, numeric inputs and manual playback, with no
video filmstrip decoding. `mediaExcerptNeedsSelection` masks quotes and Generate
while any eligible slot is being edited or exceeds that field’s duration policy.
Prepared measured facts enter the normal quote/request flow. All localized errors
refer to the correct media kind.

Coverage: `workspace-modify-inputs` and `workspace-extend-inputs` iterate the actual
model/mode schema; `media-reference-excerpt` covers per-slot/import policy;
`workspace-reference-excerpt-dom` runs the shared control and real workspace hook
for audio/video reference apply/cancel; `audio-excerpt-media` exercises real FFmpeg
samples and unchanged originals; `audio-excerpt-prepare` verifies ownership,
reauthorization, distinct private persistence and lineage. Browser review must
include mobile and desktop range controls and ensure no frame selectors leak into
source modes. Existing video keyboard/touch, preview and cancellation tests remain.

Audio’s existing upload endpoint still uses multipart through the application
server; range preparation does not add chunked transport or increase the hosting
request-body ceiling. Large audio imports require a separate transport change.
Before public delivery of the new audio route, qualify its deployed FFmpeg bundle,
authenticated read/prepare flow and private Range responses on the Git preview;
local encoder/adapter tests alone are not deployment qualification.


### Saved library thumbnails

The library treats empty frame artwork as an absent thumbnail. The shared
`isPlaceholderThumbnail` and `hasStoredLibraryThumbnail` guards keep browser
and server decisions aligned. Saved outputs first use a real thumbnail, then
the exact ready output matching owner, source, kind and supplied IDs. When
neither provides a poster, `copyRemoteMedia` uses the bytes already being
saved. A short video may produce no frame at 750 ms, so the extractor also
tries its first frame. Uploads and prepared excerpts retain their existing
storage policies. New saved-copy derivatives and thumbnails of owned Angle
and imported images use the protected owner-hashed storage namespace.
`prepareOwnedImageThumbnail` accepts only a managed key for that owner and
bounds reads to 32 MiB and ten seconds. These derivatives use renewable,
account-scoped display grants. For older ready video outputs with a Fal
original, a stored, owner-verified poster and an exact job-output reference
allow renewable reads of owned variants. The provider URL stays unchanged.
Selection and download use the original.

For older rows, the authenticated library explicitly supplies the media role to
the owned read helper. Flat keys under `user-assetsthumbs` and `rendersthumbs`
qualify only as thumbnails. Flat keys under `rendersimages` and `library`
qualify as image originals. Only an owned, saved video can use
`library/<owner>/<filename>.mp4` as its original. These historical spellings
are intentional. Each key must match the configured storage host, exact account
segment and a single filename of the appropriate type. Query strings, additional path segments, foreign owners and
role substitutions do not qualify. This limited compatibility keeps a valid
older thumbnail from failing an entire results page. It does not change general
storage ownership, upload paths or the behavior of an unauthorized original.

When the completed poster arrives later, `adoptFinalOutputPoster` can replace
a blank saved poster and the matching legacy mirror in one SQL statement.
Replayed provisional video callbacks preserve a stored poster only for the
same original. The browse path performs no storage writes or media extraction.
For historical repair, first inventory read-only, scope changes to a bounded
set of owned, active rows, and verify any persisted derivative with an
authorized read and decode before linking it. Check exact stored snapshots
and matching originals inside the transaction. Skip changed, foreign,
deleted, external or ambiguous sources. Never modify job or payment status.
The image-job projection workflow above remains separate.

### Prepared private/library image displays

`server/image-renditions.ts`, re-exported by `image-thumbnails.ts`, prepares the
additive `image-display-v1` profile at existing upload/generation/tool completion
boundaries. It rotates, fits inside 1920×1920 without enlargement and encodes
WebP82 with alpha. The paired thumbnail is 640×640/WebP72. Uploaded thumbnails
keep their existing separate WebP76 owner. Animation/multipage, unhelpful output
(encoded bytes at least as large as original), and optional failures omit display
facts; originals and successful thumbnails remain authoritative.

`prepareImageRenditions` accepts available original bytes or performs one owned
read for the pair. Processing is limited to two concurrent jobs, sources to
100 MiB/100 million input pixels, fetch to ten seconds and each encoding to twelve
seconds. Existing copy owners bound concurrent original buffers to two. The old
`createImageThumbnailBatch` remains thumbnail-only, including its injected
string/null return contract. Explicit old-only thumbnail dependencies do not
silently opt callers into extra preparation I/O.

`imageDisplay` is measured `{version:1, profile:'image-display-v1', sourceUrl,
sourceSha256, url, mimeType:'image/webp', width, height, sizeBytes}`. Canonical URLs
contain no read grants. Browser-safe `image-display.ts` requires exact original
source, preview URL, supported profile and valid measured fields. Original
width/height/MIME/size are never replaced. Structured renders, exact outputs,
legacy/canonical records, recent/status/history responses and saved handoffs carry
the optional facts. Output enrichment carries the exact `sourceOutputId` through
sparse output positions; array position is not substituted for a recorded ID.
Copied saved originals retain facts only when their actual bytes have the same
SHA-256, then rebind `sourceUrl` to the saved original.

Image uploads reuse normalized bytes and private ACL/cache/cancellation options.
Each display uses the approved `user-asset-thumbs` ancillary root and existing
`thumbnail` cleanup role with a `-display-v1-<digest>.webp` leaf. Register before
PUT and retain after recording, independently from the ordinary thumbnail. No new
cleanup role/root or public ACL default is introduced. OpenAI recovery checkpoints
successful derivative facts beside stored originals and matches receipt bytes by
original index on resume. Preparation never owns payment, provider submission,
receipt leases or refunds. No GET encoding/probing or legacy bulk repair occurs.

The common viewer keeps the thumbnail until active image decode, then uses only a
qualified display and its private preview grant. Missing/unusable display falls
back to the exact authorized original. Private failures use bounded read renewal
and explicit Retry; actual owner retirement removes all readers and original
links. Neighbors are thumbnail-only. Native active audio/video controls exist
before first Play, with preload none and no autoplay. Inline YARL adds contain/zoom
without a second modal/focus host. Functional Sharp/JSDOM fixtures establish these
contracts; they do not establish transferred-byte, decode-time, CWV or visual
quality gains. Comparable connected-browser qualification remains separate.

`createSignedUploadUrl` uses a signing-only S3 client with checksum calculation
`WHEN_REQUIRED`: a bodyless grant cannot bind a later nonempty upload to the
empty-body CRC32. An explicitly supplied CRC32 stays signed. Ordinary bodyful
storage clients retain SDK integrity defaults; no global checksum setting or
upload transport changes. The installed SDK's offline request test checks both.

## Agent private generation results

`src/server/generations/generation-media-access.ts` owns temporary presentation
grants shared by Studio and the authenticated agent API. Status/recent reads
first retain their existing account-scoped records and bounded result projection.
Configured storage originals are signed for five minutes only after the storage
key matches that account. Preserve original URLs in jobs, quotes and timeline
records. Playback and last-frame fields receive the same ownership checks as
original image/video/audio and thumbnails. The Studio module re-exports the
shared owner for compatibility. `tests/agent-private-generation-delivery.test.ts`
and `tests/studio-generation-media-access.test.ts` exercise these contracts.

Quote-scoped Character Builder and Recast recovery compose these same owners in
`src/server/agent-api/quote-generation-recovery.ts`. The caller supplies the
already verified owned status; presentation adds no database or trial read.
Retain the original quote ID and status tool for polling, including `no_job` and
`needsAttention` with a null retry. Completed Builder images return `saveSource`
with the canonical job ID and original image URL required by `save_character`;
temporary signed presentation URLs must not replace that stored identity.
`tests/character-quote-private-media.test.ts` checks signing, immutable originals,
foreign-key rejection and first-party handoff behavior without provider calls.

### MCP Markdown handoff — 12 November 2026

Model-visible generation, Studio export and Creator media responses may also carry
`openUrl`. Use that first-party link for Markdown; keep the original signed
`videoUrl`, `outputUrl`, `readUrl` and widget download descriptor for native media.
Hosts can append UTM parameters to Markdown links, which invalidates an S3
signature if exposed directly. `src/server/mcp/media-link.ts` creates a separate
read capability using domain-separated HMAC with the existing
`MCP_ACQUISITION_SIGNING_SECRET`. No new secret, table or persistent token is used.
An absent/invalid secret omits `openUrl` and preserves the existing native result.

The capability binds audience origin, owner, issuing OAuth client, exact source
reference, storage-key hash and an expiry of at most five minutes, capped by the
existing read grant. `GET/HEAD /api/mcp/media` needs no web-session cookie. It
re-reads the owned available asset/completed job/export, rejects changed storage
identity, and redirects with a method-specific 307 and private/no-store headers.
Only bounded outer `utm_*` parameters are ignored; no incoming query or arbitrary
target URL reaches S3. A fixed signing date and remaining TTL prevent redemption
from extending the capability deadline. Original bytes and stored URLs are unchanged.

This is a short-lived bearer capability, like the S3 URL already issued: possession
authorizes the exact read until expiry. The issuing client is integrity-bound;
the route does not claim immediate OAuth-client revocation or authenticate the
browser as that client. Renewal requires another authenticated MCP read. Tests
cover UTM, tampering, expiry, foreign/removed/replaced media, the actual route with
an offline database boundary, and all three additive projections. Local tests do
not establish deployed host delivery.

### Audio website handoff — 14 November 2026

`GET /api/audio/media/[jobId]?kind=video|audio|source` is the authenticated,
read-only browser handoff for Audio results. The thin route delegates to
`src/server/audio/audio-web-media-access.ts`, reads the exact owned Audio job,
and grants a five-minute read through `createOwnedMediaReadUrl`. It accepts no
caller-supplied URL. Results must be completed; a stored source may be restored
while a job is pending. Legacy source job lookup is also account-scoped. Both
redirects and errors are private/no-store. Native players and File links resolve
fresh access on navigation rather than retaining an expiring S3 URL.

`lib/audio-job-media.ts` constructs display links only. Canonical result URLs,
source input URLs, snapshots, quotes and receipts remain unchanged. Restored
sources keep their original `url` and a separate account-bound `accessUrl`.
Audio restoration depends on the account ID rather than a volatile session
object, reuses its first job read, and publishes completed output before awaiting
source metadata. Retired effects/manual edits cannot restore a late source.

`tests/audio-web-handoff.test.ts`, `tests/audio-web-media-access.test.ts` and
`tests/audio-web-media-route.test.ts` cover session refresh, account retirement,
private signing, exact public fallback, legacy source ownership, authentication,
uncached renewal and rejected arbitrary targets. The real workspace DOM test
checks that completed history and results use this authenticated display route.

### Academy opening screenshots and workspace posters

In the Academy reader, the three-column layout starts at 1041 CSS pixels.
`LessonText` can preload the first capture from the first two steps in that layout.
The viewport must be at least 900 px high for step one or 1100 px for step two.
Leave sources wider than 1920 px lazy. Prioritizing the 3840 px capture on the
French text-to-video guide delayed its visible video poster in paired testing.
Keep the link URL identical to the initially selected view and keep the rendered
images lazy. Narrow layouts put the player before
the written steps and receive no active preload. Preserve zoom, alternative
views and the on-demand film. The SSR contract lives in `academy-render.test.ts`.
At desktop widths the introduction has a content-sized grid row. While the
steps stream in, spanning rails can otherwise stretch that row and move the
text. Keep theater mode independent. `academy-reader-browser.test.ts` checks
the intermediate and complete layouts in Chromium and WebKit.

For the constrained workspace dock, `WorkspacePreviewColumn` owns the responsive
image sizes alongside the CSS width. The server boot reader and hydrated reader
share both. At 640 px and wider, the 56.888889 svh calculation and 583.111 px
cap determine the upper bound. Narrow screens retain 100vw. A tile in a group
can be smaller. The unconstrained reader keeps its independent size hint and
signed thumbnails still bypass optimization. Check the actual request at both
1x and 2x, including the preload, before changing these constraints.
