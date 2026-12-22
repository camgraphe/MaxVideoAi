# Adopt a real external Fal result

The operator CLI is `frontend/scripts/import-external-fal-results.ts`. Its strict
manifest supports FLUX 3 Max, Kling V4, Kling V4 Flash, Kling 4.5 Preview, HappyWan and HappyWan
Prime through their respective native mode contracts. It recovers an already
accepted Fal request and adopts an already owned durable Camgraph upload. The
provider request, storage preparation and billing each keep their existing owner.

Use the infrastructure release in `external-fal-provenance.md` first. The
application's existing gallery, playlists, visibility and SEO rules remain the
publication owners. Import is private and non-indexable by default. Publishing
accepted media is part of the authorized editorial delivery, subject to the
repository's deployment and curation steps; this tool adds no separate content
approval step.

## Manifest and read-only verification

Keep manifests and reports in a private ignored local directory. A manifest binds
owner UUID, engine/mode, endpoint and real provider request ID, exact submitted
provider input, uploaded video public asset ID, original video SHA256, raw attempt
journal SHA256 and ordered reference URL/asset/digest mappings. Requested duration,
resolution and aspect belong to the creative settings. Measured dimensions,
container/video/audio duration and original bytes belong to media facts. Preserve
requested and resolved provider seeds separately. Do not insert a supplier estimate
as an observed bill or customer price.

A JSONL journal must contain exactly one `submission_started` and one `accepted`
entry matching the input, endpoint and request ID, plus recorded `recovered`
`COMPLETED` results with identical model output data. Verification requires live
Fal GET status `COMPLETED` with `request_id` strictly equal to the accepted ID.
Recovery permits only the exact owner/app/request-ID status and result GET URLs,
with redirects disabled. A provided `response_url` must match the exact result URL;
its observed null value does not replace transport verification. The SDK result's
nonempty `requestId` must also match. SDK 1.7.0 derives this field only from the
`x-fal-request-id` response header and returns an empty string when absent. That
absence is admitted only with the verified status identity, bound GET and output
data exactly matching every completed result in the original hashed journal.

`providerResultSha256` hashes canonical `result.data`, not the SDK wrapper or
variable recovery headers. The import plan separately binds endpoint, accepted
generation ID and original journal. This digest definition changed before any
adoption; regenerate and review dry-run plan fingerprints before applying. Local
reports preserve the raw status, SDK request ID, raw SDK-result digest and each
actual GET URL/status/header value/raw HTTP-body digest. They never manufacture
a provider header or rewrite the original journal. This follows the official
[queue recovery contract](https://fal.ai/docs/documentation/model-apis/inference/queue)
and [SDK response handler](https://github.com/fal-ai/fal-js/blob/main/libs/client/src/response.ts).

Verification also requires identical SHA256 for the provider video and owned
durable copy, a readable durable poster, and matching
provider/durable bytes for every reference. If the official image-upload owner
re-encoded a PNG, the manifest must explicitly bind its separate durable SHA256
and `canonical-png-normalization-v1`. Verification then requires the exact current
`decodeImageUpload` PNG output and exact decoded RGBA dimensions/channels/pixels
on both copies. It performs no resize or similarity comparison. Both byte hashes,
the transform and the decoded pixel digest remain in immutable provenance; the
historical Fal input stays unchanged while replay uses the durable same-content
image. A changed pixel is rejected. It probes the durable video bytes with
`ffprobe` from PATH. Media downloads have size/time bounds and reject redirects.
The database transaction is explicitly `BEGIN READ ONLY`; no schema bootstrap runs.

```sh
pnpm exec tsx --tsconfig frontend/tsconfig.json frontend/scripts/import-external-fal-results.ts \
  --mode plan --manifest /absolute/private/film.json

pnpm exec tsx --tsconfig frontend/tsconfig.json frontend/scripts/import-external-fal-results.ts \
  --mode dry-run --manifest /absolute/private/film.json \
  --journal /absolute/private/film.jsonl \
  --env-file /absolute/explicit-target.env \
  --actor-user-id ADMIN_UUID --out /absolute/private/dry-run.json
```

The explicit target file supplies DATABASE_URL and required S3 configuration.
Fal credentials may come from that file or from an explicit `--fal-env-file`
(reading only FAL_API_KEY/FAL_KEY). Nearby env files are never loaded implicitly.
Reports include stable database/plan fingerprints, durable original URLs (never
signed access grants), measured facts and resolved seed; protect stdout as well
as the mode0600 create-only `--out` file. This command is an operator CLI with
explicit database access, not a public user authentication endpoint. The actor
must be in the canonical admin roster: `user_roles` has precedence, with legacy
`app_admins` used only when no role admins exist.

Dry-run can verify media before migration 76. `migrationReady: false` is
informative and does not alter the plan fingerprint. The write path still refuses
an unready database. Migration readiness alone does not attest that the deployed
runtime includes the required readers, audit labels and resync guards.

## Kling V4 offline preparation

The Kling contract lives in `frontend/server/external-fal-import/kling-v4.ts`.
It accepts only `engineId: kling-v4` and exact `kling/v4` endpoints for `t2v`,
`i2v`, `ref2v` and `v2v`. It preserves the exact submitted provider input,
including multi-shot prompts and omitted edit duration; it adds no FLUX controls,
FPS, audio switch, seed or billing defaults. Omitted generation duration/resolution/framing use the documented defaults for validation and replay without modifying the journal-bound raw input; Edit may inherit source duration. Request validation is offline and
never establishes account access or provider execution readiness.

Kling references additionally require `kind` (`image`/`video`) and an exact
`slotId`. Manifest order is: `start_image_url`, `end_image_url`, `video_url`,
`image_urls.N`, `video_urls.N`, then each `elements.N.frontal_image_url`,
`elements.N.reference_image_urls.N`, `elements.N.video_url` in authored order.
Every used URL must have its own mapping occurrence, even when an asset is reused.
The same owned originals populate reusable settings and elements; immutable
provenance keeps the historical provider URLs. Video references are hash-checked
byte for byte and locally probed, with a combined measured duration ceiling of
30 seconds in reference generation. An Edit source uses the documented individual 30.05-second media tolerance; output settings still require integer 3–30 seconds. PNG normalization is admitted only for image references.

External voiced elements fail closed with
`IMPORT_KLING_OWNED_VOICE_EVIDENCE_REQUIRED`: this operator importer has no
owner-certified provider voice resolver and must not convert a raw voice ID into
an ownership claim. Use the certified native workflow when that capability is
available, or extend this contract with independently verified binding evidence
before adopting a voiced external request. Direct Kling results are unsupported.

Kling also requires `media.poster` and `media.preview`, each with a canonical
owned durable URL and SHA256. They must match the video's existing owned
`media_assets.thumb_url` / `preview_url`, and all three role URLs must differ.
The poster must fully decode as one JPEG/PNG/WebP image. The preview is probed
from verified bytes, must have no audio stream, last at most six seconds and be
no longer than the original (100 ms container tolerance). Bounds are 300 MiB for
Kling originals/video references, 30 MiB for image references, 8 MiB for posters
and 20 MiB for previews. These are importer safety bounds, not a model promise.
Full content acceptance, cadence/codec review and browser playback remain operator
qualification steps. No derivative is generated or uploaded by this importer.

Plan and inventory need only a real manifest and have no database/provider access:

```sh
pnpm exec tsx --tsconfig frontend/tsconfig.json frontend/scripts/import-external-fal-results.ts \
  --mode inventory --manifest /absolute/private/real-kling-result.json
```

Inventory lists candidate roles, exact prompt/settings, pending model/family/SEO
destinations and prerequisites. `verified:false` and `currentCuration:null` are
intentional: it does not invent media readiness or an order snapshot. The existing
`dry-run` mode is a separate read-only **live** check and still requires real
accepted/completed provider evidence, owned uploads, admin credentials and the
explicit target env. Nothing in a fixture or offline inventory substitutes for it.

Kling apply uses the same migration/admin/owner/advisory-lock/manifest/payment
boundary as FLUX and stores the short preview in `app_jobs.preview_video_url` and
`job_outputs.preview_url` while preserving the owned upload's preview. Replay
also rechecks output original, poster and preview identities. Original and display
hashes remain immutable provenance. Imports stay private/non-indexable and do not
change curation. See the dated [qualification and placement handoff](../launch/kling-v4/media-qualification.md).

### Kling V4 Flash and separately recorded evidence

Flash uses `engineId: kling-v4-flash` and only the exact `kling/v4/flash`
text/image/reference endpoints. Replay defaults to 5 seconds and 720p. The strict
Flash generation validator rejects V4-only controls, structured shots, Edit,
final frames, voice bindings and 1080p. Plain prompts may describe several cuts.
Reference order, subject views and repeated occurrences remain explicit; each
measured flat video is 3–20.05 seconds, a subject video is 3–8.05 seconds, and
their combined duration must be at most 20 seconds with no aggregate tolerance.
The shared Flash contract limits this launch to 15 actual originals.

Flash supports an additional evidence envelope for runs that originally saved
separate JSON files rather than JSONL events. `maxvideoai-recorded-fal-files-v1`
contains `assembledAt` and five `files`: `request`, `receipt`, `submission`,
`status`, `result`. Each contains the untouched original `utf8` and its SHA256.
The enclosing manifest's `evidenceSha256` hashes the complete envelope. Assembly
is explicitly later than generation; do not manufacture a contemporaneous event
journal or alter the source files to fit this format.

The recorded-file reader binds exact endpoint, prompt/settings, one attempt,
mode, completed receipt, original video hash, chronology, accepted request ID and
the exact queue status/result URLs across all records. It returns the recorded
model-output digest; the existing evidence owner must still verify a fresh bound
GET completion/result, unchanged output data and the owned media bytes. This
format does not authorize generation, upload, billing, publication or a different
account's assets. Flash imports retain their own model label and pending
`examples-kling-v4-flash` placement, never a Kling 4 identity or curation slot.

### Kling 4.5 Preview and Draft receipts

Use `kling-v4-5-preview` for direct fal text or image generation. The original
request includes a single prompt, a 3–45 second duration and 480p or 1080p.
Text generation records the aspect ratio. For images, bind `start_image_url`
and any `end_image_url` to the owned originals, in order. The reusable MaxVideoAI
slots are `image_url` and `end_image_url`. Keep the audio track, measured duration,
poster and short preview. Check the original file against the result before apply.

For separately saved receipts, `maxvideoai-kling45-recorded-files-v1` binds the
original `started`, `ack`, `status` and `result` files, their hashes and the time
the envelope was assembled. The queue reader checks the versioned URL, both
receipt identities, the input digest, completion and the live result. A 480p
receipt must have a draft ID and an expiry later than the start. Only an ordinary
direct 1080p generation may omit both. Keep all evidence in private storage.
A third-party router receipt cannot establish a direct fal job.

An imported job remains private and externally paid. Public reuse receives an
independent marketing copy of the creative settings and source images. A new
in-app Draft with its own eligible purchase is required for in-app finalization.
See the [launch guide](../model-launch/kling-v4-5-preview/README.md).

## HappyWan and HappyWan Prime preparation

Use `happywan` or `happywan-prime` with the exact native Fal endpoint for
`t2v`, `i2v`, `ref2v`, `v2v` or `extend`. The two variants share the Fal
queue owner and application, `alibaba/happy-wan`. Use the original submitted
JSON as `providerInput`. It includes the requested audio toggle and resolution.
If the I2V submission omits `aspect_ratio`, keep it absent in `providerInput`.
Fal uses its adaptive default, which appears as Auto when reusing the settings.
Edit inherits the source duration and omits the Fal `duration` field. Extend
sets the new segment duration. Both omit the aspect ratio.

For these external runs, use `maxvideoai-happywan-recorded-files-v1` with
`assembledAt` and a `files` object. The assembly date records when the four
existing files were packaged. Record each file's untouched contents as
`utf8` and its byte digest as `sha256`.

| Envelope field | Existing capture |
| --- | --- |
| `intent` | `*-intent.json` with the native endpoint and `input` or `payload` |
| `submission` | `*-submitted.json` with the accepted request ID and queue URLs |
| `status` | `*-status.json` with `COMPLETED` and the same ID and URLs |
| `result` | `*-response.json` with the original provider output object |

Hash the finished envelope into `evidenceSha256`. Pass the private envelope
path to `--journal` and keep all four source files intact. Dry-run still
requires exact Fal GET completion and result, plus matching provider and owned
media bytes. If a provider URL expires before verification, preserve the
evidence and reconcile access to that exact original with Fal.

In `references`, use one mapping for each provider input position with its
`slotId`, `kind`, `providerUrl`, owned `assetId` and original `sha256`.
List `start_image_url`, `end_image_url` and `video_url` when present, then
`reference_image_urls.N`, `reference_video_urls.N` and
`reference_audio_urls.N` in their original array order, starting at index
zero. A closing-frame-only request has just `end_image_url`. Each occurrence,
including repeated URLs, remains part of the recipe and of the relevant media
budget. The importer measures videos at 24–60 fps and videos and WAV/MP3 audio
at 2–45 seconds each, with separate 45-second totals for video and audio.

Resolve every `assetId` to a ready Camgraph library original. In particular,
stage the two launch JPEGs as exact bytes through the owned storage flow. The
standard image uploader re-encodes JPEGs, so its outputs cannot fulfill the
recorded reference hash. A canonical lossless PNG representation can use the
same explicit transform proof as the other imports. Verify the actual access
policy and readback of private objects, including the poster. Keep all URLs,
receipts and master files outside the public repository.

Inventory lists the matching model playlist, the HappyWan family and Video SEO
as pending placement. The import creates private media history for the account.
For a reviewed placement, use the separate [marketing-media workflow](marketing-media.md).

The saved video links to its private job detail. That owned read signs the
ready original and cover for playback without rewriting the stored URLs or
re-entering the application generation repair path.

## Transactional adoption

After the runtime guards and migration are released, use the exact fingerprints
from a successful dry-run. The CLI redoes live read-only verification before the
write transaction, then rechecks the admin roster, migration, asset ownership,
asset facts and conflicts under a provider-request advisory lock:

```sh
pnpm exec tsx --tsconfig frontend/tsconfig.json frontend/scripts/import-external-fal-results.ts \
  --mode apply --manifest /absolute/private/film.json \
  --journal /absolute/private/film.jsonl --env-file /absolute/explicit-target.env \
  --actor-user-id ADMIN_UUID --expect-database-sha256 DATABASE_SHA256 \
  --approve-plan-sha256 PLAN_SHA256 --out /absolute/private/apply.json
```

It inserts one deterministic completed app job and one ready output, preserving
the existing upload asset's ID, owner, source and URL. The asset links to that
output; default library readers show one card. The immutable provenance retains
the original Fal input and request while the reusable snapshot refers to owned
durable media. No queue, provider-attempt, lifecycle event, receipt, price or
wallet state is fabricated. The database timing trigger skips this origin.

An exact replay returns `created:false`. A different owner, request binding,
manifest, asset state, output or existing native job fails closed. A failed
transaction rolls back all adoption changes. The CLI does not publish visibility,
change playlists, enroll watch pages or modify generation tariffs.

Tests use disposable PostgreSQL and a local real MP4 fixture; read-only production
checks are operator evidence, never a substitute for transaction regression tests.
