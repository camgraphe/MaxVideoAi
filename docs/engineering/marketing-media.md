# Marketing media ownership

The admin library at `/admin/marketing-media` owns independent site copies of generated videos. One publication uses the existing video ID, with any number of gallery/homepage placements. Customer jobs, outputs, assets, billing and quota ownership are unchanged.

## Copy and reuse

`server/marketing-media/snapshot.ts` captures the versioned generation snapshot and a deduplicated manifest of original video, preview, poster, keyframes and reference media. The effective image-output fallback poster is captured and fingerprinted with the source; it remains independent after personal outputs are removed. Model-specific nested media values are included even when their field names do not end in `url`. Complete settings are mandatory; provider interaction dependencies cannot be silently substituted. Prompts and model parameters retain their values. Private owner/asset IDs and billing/provider execution records never enter the public recreation DTO. Source provenance stays in the admin-only database row.

`copy.ts` claims one leased attempt, copies bounded original bytes into `marketing-media/<copy UUID>/<content hash>.<extension>`, verifies public readability, then atomically makes the publication ready after rechecking the exact source. Limits are 64 source files, 256 MiB per file, 512 MiB total and a three-minute preparation deadline. An admin must confirm permission for another owner's video and its references. No generation or charge occurs. Failed preparations are retryable and never replace a public source. Interrupted files remain within the copy's namespace; deletion cleans that namespace, including files from failed attempts.

Readiness uses `server/media/public-http-readiness.ts`, shared with the public-rendition tooling. It requires HEAD size/type plus bounded 206 GETs with exact Content-Range, length and bytes at the beginning and end of the copied file. Redirects, incomplete/oversized ranges, mismatched bytes and timeouts fail preparation. These checks do not transcode or replace full browser/decode qualification. Copy size limits are operation bounds, not public playback budgets; retain originals and explicitly prepare lightweight playback derivatives where needed.

Ready copies are publicly readable storage objects. Publication visibility controls their appearance on the site. Reference grants require exact membership in a ready manifest; private publications allow reuse only for admins. No arbitrary internal storage prefix grants access.

`recreationSnapshot` is separate from the personal job. Normal `/app?from=<original ID>` reuse loads it without a later private-job request overwriting the copied references. Existing comparison links with `remix=1` retain their selected text-to-video settings. Current pricing/availability still applies at generation time. Typed references in older/API snapshots resolve to the active model's input schema when explicit UI slots are absent.

For a verified VideoRouter upload without a personal job, Media can reopen the same public recipe via `/app?from=`. The browse query only looks up matching uploads on the current owner's page. It checks the complete provider digest, owner, original, manifest hash, model, prompt and saved settings against the ready, public, indexable copy. Unpublishing the copy removes that shortcut. External uploads never acquire a job, billing event or native Draft entitlement through this path.

The public recipe retains the explicit video `operation` alongside `inputMode`; the mode alone cannot distinguish Kling Reference/Edit or H3 Recast/Relight. Private source job/output bindings remain excluded, so owned-generation workflows still require the visitor to select an eligible personal source. For older copies that omitted the operation, the server read projection recovers only its known enum from the private source snapshot when the recorded engine and mode match the public publication. Row normalization validates that operation against the model/mode and fills only the missing public operation. Private provenance, references and source IDs never join the public recipe, and no database repair or inference from model/mode is performed.

`public-recreation.ts` removes private job/output/asset/owner bindings recursively from public recipes, including `advanced.extraInputValues.source_job_id` and typed references, in both camelCase and snake_case forms. Publication and public row normalization share this rule so earlier copies are safe on read. Literal text, operation metadata, portable media and creative controls remain intact; private `source_snapshot` and personal `settings_snapshot` are unchanged.

Selected public references are adopted through the measured, account-owned import described in [workspace settings handoff](workspace-settings-handoff.md). A ready public manifest grants only its exact copied URLs and bytes; the original `sourceUrl`, a private publication or a public output’s legacy personal settings cannot grant its inputs.

The shared public example reader displays recorded inputs by matching their URLs and media types against the same ready, public, discoverable copy. The page and the overlay both use this projection. Legacy job references still use the Video SEO approval path. A recorded non-text publication shows its original settings and reuse action without offering a text-to-video estimate as its recorded recipe.

On public image-to-video copies, a saved landscape or portrait label can be the job default. The public reader uses the saved recipe's 9:16 or 16:9 framing only when the measured output agrees exactly, both records describe animation and the model identifiers match. Unknown or conflicting measurements preserve the stored label. This projection leaves the stored copy and personal generation untouched.

The HappyWan launch identities record the display titles and readable watch paths for the reviewed films. Galleries link to those paths, and an eligible public playback redirects the old watch path to the readable one. Keep the native IDs for source ownership, collection membership and recreation. The Video SEO review controls approved canonicals and sitemap eligibility.

`public-pricing.ts` removes complete `lumaSource` and `fluxDraftSource` receipt bindings from new publications and public video projections, including earlier copies. Historical amounts, itemization and pricing metadata remain available; personal receipts are unchanged. Current example prices still derive their scenario from the recorded creative settings and a fresh tariff quote.

Curated signed-in and guest job feeds retain this scalar mode/operation metadata without loading complete recipes for every card. Guest job detail verifies starter membership and current public visibility before reading the selected public `recreationSnapshot`; it never returns the personal `settingsSnapshot`. Signed-in personal job reads retain their existing ownership boundary. These handoffs carry creative settings, not a trusted generation price; current example prices and workspace quotes keep their existing canonical recalculation owners.

## Recorded requests and public watch pages

The workspace saves `inputMode`, `core` and `refs`. Canonical video requests, including MCP jobs, save `mode`, `settings` and `references`. Both formats can have schema version 1. The public watch row mapper uses `server/recorded-video-settings.ts` before applying the existing model projection. It checks the recorded engine and prompt and selects only display fields. Earlier launch imports supply a mode only when the model and source metadata agree. The public reader, Video SEO and the sitemap share the same mode labels and tags. An unshared reference cannot qualify as an approved source image. Existing workspace comparisons keep their prices and links. When the original used a different input mode, the reader labels text-only quotes as suggestions even when all output settings match.

Only the authorized Marketing Media copy path resolves canonical reference IDs. It checks permission first, selects ready, undeleted assets under the source owner and repeats the selection inside the final locked source check. `server/marketing-media/canonical-recipe.ts` validates the request against the recorded settings, maps the supported controls and binds each input to an active model field in request order. The normal copy manifest then replaces source URLs with independently verified media. The original request remains in the private source snapshot.

Direct URLs, missing inputs, unsupported controls, dependent operations and requests changed by normalization block the copy. Never fall back to a prompt-only recipe. Registered playback sources retain their separate migration requirement. An admin copy does not grant Video SEO approval. See `tests/recorded-video-settings.test.ts` and `tests/marketing-media-postgres.test.ts` for regression coverage.

MAGI-2 canonical requests can carry a private `sandAiOutput` checkpoint. The copy checks its task, file and probe facts before validating the request. For Seedance 2.5, the supported hybrid final records a complete 1080p, 24 fps reference-to-video recipe with two images. Promotion checks the completed link to the same owner's 480p Draft, matching controls, ordered media facts and live library assets again under the publication lock. Public reuse starts a new generation from the copied images. The provider receipts, Draft ID and asset bindings stay private. Other dependent canonical requests remain ineligible.

## Importing a public publication

An authenticated admin can import an already public marketing copy from a versioned `maxvideoai-marketing-publication/v1` JSON manifest. The export contains `source` with its public URL and export time, the public `publication` projection, the matching public `recreationSnapshot`, and `files` with only URL, MIME type, byte count and SHA-256. Export the selected publication and confirm it is still public and approved before transfer. The source page URL records provenance, and the destination opens only the selected media URLs. Use credential-free HTTPS content-addressed URLs under `/marketing-media/`. A protected environment can provide a sanitized export without sharing its protection credentials.

The dry run validates the recipe and selected media closure without database or network access. It reports the publication identity, duration, resolution and required file count. Only the selected video, poster, current preview, keyframes and recipe references enter the copy. Unreferenced historical files cannot supply a fallback original or preview. Private bindings, missing required files, unsupported URLs and duplicate declarations fail validation. Import does not carry price receipts, placements or source account IDs.

In the admin library, open **Import publication**, choose the JSON manifest, review the summary, then confirm rights and select **Import private copy**. The authenticated JSON endpoint is `POST /api/admin/marketing-media/import` with `{manifest, permissionConfirmed: true}`; add `?preview=1` for the read-only summary. Both operations cap the request body at 2 MiB. An incomplete import links back to the manifest chooser; original-job copies still use **Retry copy**.

`import-publication.ts` uses the copy transport and the same size and time limits as promotion. Each anonymous, redirect-free download must match its manifest MIME, byte count and SHA-256 before storage. New copies use their own storage namespace and pass the public HEAD and Range checks before becoming ready. The import starts private and non-indexable. An admin may then review the result and use the existing visibility and placement controls.

Retry an incomplete import with the same manifest. The fingerprint covers the public publication and recipe, its export provenance and required file declarations. Historical entries outside the selected closure and declaration order do not affect retry identity. A matching ready import returns the existing copy. A live lease, a different manifest or copy, and a deleting or retired identity return a conflict. Promotion from a personal job cannot take over an incomplete import.

## Direct BytePlus results

Completed Flash renders already imported as private owned assets use the separate
[BytePlus marketing importer](byteplus-marketing-import.md). It creates a private
independent publication with actual provider provenance, without a native app job,
payment or pre-existing public export. Public imports and private provider adoption
share `import-copy.ts` for copying, leases and readiness while retaining separate
source validation. Existing galleries and placement controls are unchanged.

## Reviewed HappyWan Examples publication

The HappyWan Standard film *Le dernier train vertical* was produced outside
the application. Its authenticated Fal queue result and video bytes matched
the recorded manifest on December 7, 2026. The public original and its JPEG
poster matched their content-addressed SHA-256 values. FFprobe measured
18.041667 seconds at 1470 × 630 with audio. The private evidence includes
the accepted Fal request, exact submitted prompt and settings, and recovered
result. It contains no credentials.

The **Import publication** admin action recognizes reviewed
`maxvideoai-happywan-example/v1` manifests by their fingerprints. It keeps provider
provenance private and rechecks both public files against their declared size,
MIME type and SHA-256 during the copy. This approval remains usable after the
Fal result expires. The normal copy lease, permission check, retry policy and
storage readiness checks apply. The import creates one private independent
publication and leaves personal jobs, receipts, and placements untouched.

After reviewing the copy, use **Publish on site** to enable public visibility
and catalog discovery. In **Galleries → Collection maintenance**, create
**HappyWan Examples** with slug `family-happywan` if an unmanaged public
collection does not exist. The collection creator defaults to public.
Return to **Marketing media** and choose **Add to HappyWan Examples**
on the published film. The action appends to the existing public collection
and preserves its position on retry. The managed family editor requires
four opening videos, so keep this single-entry collection unmanaged.

The same import accepts the reviewed *Encore une marche* (HappyWan) and
*Sortie 17* (HappyWan Prime) manifests. Add the published copies to the
`examples-happywan` and `examples-happywan-prime` collections, respectively,
in **Galleries → Collection maintenance**. Comparison pages read each model's
collection, and the family gallery inherits both clips below the train. The
model template uses the reviewed publication IDs to omit copies of films
already featured on the page, preserving direct playback of the original.

Canonical watch indexing needs its own editorial approval. The gallery
uses the copied cover and the full original for manual playback. The
recorded settings control current pricing and prompt reuse.

### Wide gallery clip

A new copy or import can prepare a silent wide gallery clip from the same
verified original bytes. The step has its own time and byte limits.
It uses a content-addressed object in the copy's `hover-v1` directory and
checks the public bytes and Range responses before recording its URL.
The publication stores the exact copied original alongside the clip.
Its file inventory includes the clip for storage accounting and cleanup.
Older, unsupported or failed preparations can use the short clip and poster.
A repeated request for a ready publication reuses that publication.

## Public compatibility

`marketingVideoReader` is used only by public/editorial read owners. It overlays ready publications over the existing `app_jobs` identity in the same SQL request. Personal activity, billing, job reads and private share tokens keep their own owners. No public page route, video ID, redirect, canonical slug, hreflang, editorial approval or sitemap publication rule changes. Output dimensions are retained independently of personal output rows.

`marketingCatalogReader` gives the catalog a narrow `catalog_jobs` relation for membership, eligibility, counts and ordering. It unions independent ready publications by `video_id`, including after personal-source removal, and excludes retired identities. The normal overlay hydrates only the selected page in that same database snapshot. Deserialize each publication once through a lateral record projection, not repeated composite expansion. `BASE_SELECT` omits the complete recreation recipe; the single-video app reader uses `BASE_SELECT_FOR_REUSE`, while SEO detail readers retain their settings projection. Do not remove recipe availability from reuse to reduce list payloads.

Existing admin visibility, thumbnail and removal endpoints target the marketing publication when present. An unfinished preparation returns a conflict in those moderation actions; finish or remove it in the marketing library first. Cleaning up an attempt that never became ready deletes only its copy namespace and attempt row, preserving the original's visibility and placements even during cleanup. Customer indexing preferences must not remove marketing playlist membership. A deleted, previously ready marketing identity remains a tombstone so the old public personal job cannot reappear accidentally. Its authenticated owner can still reuse their surviving personal original; guests and other accounts cannot bypass the retired publication through that fallback.

When an admin clicks **Publish on site** on their own completed protected video in
Modération, the existing visibility route prepares the site copy through
`promoteMarketingVideo` and publishes it after readiness. A retry reuses a ready
copy or resumes preparation through the same lease and validation rules. For
another owner's video, confirm permission in Marketing media before publishing.
The legacy direct action still applies to eligible sources on the existing CDN.

Changes to the reviewed Character publications or to the Character Recast playlist's membership, slug or visibility refresh the localized home, Character Builder, Examples and two Character articles. Deleting the playlist refreshes the same pages. The marketing media revalidation owner keeps these exact paths separate from watch and sitemap invalidation.

The placement indicator inventories saved playlists/curations, homepage sections, editorial watch records, public catalog eligibility and registered authored demo sources. It is conservative: a saved but temporarily hidden explicit placement still blocks deletion. Remove placements and unpublish before deleting. Placement guards reject stale writes that reference deleting/deleted publications, including editorial approvals, while allowing an editorial record to be disabled. Curation saves lock the marketing projection alongside their existing source locks.

Promotion of an original registered in `config/public-video-sources.json` is rejected until an explicit migration preserves its prepared playback renditions. Authored URLs in that registry, homepage assets and model/family configurations are not rewritten. Those original sources and their prepared renditions must be retained until a separate explicit migration verifies the exact reader, immutable derivative policy, HTTP/Range behavior and performance. This feature does not introduce customer physical purging or a bulk migration of existing site content.

The guard compares both URLs through the existing `normalizeMediaUrl` contract, including the configured bucket's global/regional S3 aliases. Do not compare raw strings or match paths across arbitrary hosts. Signed queries retain their identity; do not strip credentials or change source URLs in the stored recipe.

## Activation and rollback

1. Follow `docs/deployment/github-vercel.md`: isolated branch, reviewed PR, required Quality CI, current main and normal Git deployment. This implementation does not apply production schema or deploy production.
2. Apply `neon/migrations/78_marketing_media.sql` explicitly to the application Neon database after existing playlist/homepage migrations. It adds the independent table and non-mutating placement guards; it copies no customer media. Replaying it installs guards on optional placement tables added later.
3. Set server-side `MARKETING_MEDIA_ENABLED=1` only after schema installation. The default is disabled; disabled public reads need no new table. Test an admin-owned video first, including reference reuse and public reader identity.
4. Before broad use, verify both production domains against the merged source, storage public GET/HEAD/Range behavior for this namespace, admin authorization and the existing SEO audit. Qualify a real copied publication in the public reader at mobile/desktop widths, including poster optimization, zero original-video requests before Play, first frame, seeking and comparable loading measurements. Do not hide build/CI failures or bypass the deployment policy.

Disabling the flag returns to legacy reads. After a personal source has been removed, disabling the projection cannot preserve that marketing publication; restore the source or keep the projection active while rolling back the admin UI. Do not drop the table or delete copied files as a rollback shortcut. Deleted identity tombstones and completed publications are durable site data.

## Verification

Focused tests cover byte preservation and bounds, exact prompt/settings/reference capture, permission, concurrent attempts, failed-copy retry, source changes/deletion, enabled/disabled public reads, placement-protected deletion and stale writes. Disposable PostgreSQL tests exercise the real catalog and approved watch slug after source deletion. Browser fixtures mount the real admin component at mobile/desktop widths and check retry, reuse links, placement controls and zero original-video requests before Play. Existing watch/SEO, share, curation, workspace and owned-media contracts remain part of validation.

Tests using PostgreSQL may be run with `--test-concurrency=1` on local macOS to avoid exhausting its shared-memory IDs. Use the repository PG17 resolver; do not override version checks. Browser fixtures and offline tests are not a production rollout or live Google Search Console verification.
