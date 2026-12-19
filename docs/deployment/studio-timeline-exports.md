# Studio MP4 exports

Studio edits the canonical sequence; a separate ECS Fargate task renders the final
H.264 MP4 and publishes its owned library asset. The chat prepares an exact quote,
the user confirms it, and the canonical reservation/idempotency owner launches one
worker for that export ID. Enabling conversation exports alone does not configure
the renderer.

## Worker release

Use a committed, pushed GitHub candidate from a clean isolated worktree. Export
only that commit with `git archive --format=zip`; never package the shared Desktop
checkout, environment files, dependency directories or local build artifacts.

`Dockerfile.timeline-worker` owns Node, offline pnpm, Chromium and FFmpeg.
`buildspec.timeline-worker.yml` builds Linux AMD64, labels the exact source SHA,
checks the installed runtimes and actual entry-point refusal without credentials
or network, then publishes the SHA-tagged image. Supply the 40-character
`TIMELINE_EXPORT_SOURCE_SHA` as a build variable. The existing CodeBuild project
can use the committed buildspec and source archive as per-build overrides; this
does not replace its pilot configuration. Build credentials and temporary role
permissions must be scoped to this project/repository, expire, and be removed
after the build. No database, storage or provider secrets enter the build.

Register the production family `maxvideoai-timeline-export-worker` with the exact
ECR digest, never `latest`. Keep the production cluster
`maxvideoai-timeline-exports`, container `worker`, 2 vCPU / 4 GiB, dedicated
execution/task roles and `/ecs/maxvideoai-timeline-export-worker` logs. Its SSM
references under `/maxvideoai/timeline-export-worker/` select the production Neon
database and dedicated storage identity. Preserve the canonical
`media.maxvideoai.com` storage base; the legacy local environment copy is not
authoritative for that identity. Verify the actual owned sources with the worker
identity before activation. The image uses the configured Chromium executable
for both composition selection and rendering.

The video-frame cache has an explicit 256 MiB budget. Remotion's automatic cache
size can follow host-reported available memory beyond the 4 GiB task budget.
Keep the current two frame workers, encoding policy, PNG intermediates and
BT.709 settings. Forcing sequential encoding would retain all PNG frames before
stitching and needs separate temporary-disk qualification. Changing the cache
requires a new immutable image and a complete multi-clip render, including cuts
and sound; a short frame-range probe cannot establish sustained memory safety.

The storage identity needs GetObject on the application-owned input prefixes
recognized by `frontend/server/storage.ts`, including private `user-assets` and
`media-assets`. Keep writes/deletes limited to `timeline-exports` and
`user-asset-thumbs`; thumbnail publication uses the latter. The dedicated
`MaxVideoAIExportOwnedInputsAndThumbnails` policy complements the existing export
writer without changing its key or other consumers. IAM simulation must retain
write/delete denial on source prefixes. Qualify real source reads and a bounded
thumbnail write/delete with that identity; public legacy sources alone do not
prove access to private inputs. Manifest ownership checks still precede grants.

An initial task targeting a unique nonexistent export ID verifies image pull,
entry point and production database access without claiming any queued export.
Its expected result is “target export … is not queued” and exit 0. This health
probe does not prove a completed video; qualify an actual confirmed export too.

## Sound at cuts

The renderer keeps a clip's embedded voice on its own picture. Remotion 4.0.522
delivers one mixed AAC stream to its MP4 stitcher. Its raw ADTS transport has two
1,024-sample encoder priming packets at 48 kHz. The worker restores the negative
timestamps once on that input and caps its final packet at the composition end.
The video stream, source timecodes, gain, mute and billing stay unchanged.
When the client excludes audio, the worker renders video only. The composition
and all its tracks use the same frame for each millisecond cut. The difference
between consecutive frame numbers determines the visible and audible length.
For instance two 1.011 s clips at 30 fps fill 30 and 31 frames respectively.
A subframe sliver with no frame on the output grid creates no sequence.

When upgrading Remotion, check the intermediate format and encoder delay.
Run the native cut and multitrack render integration tests with the worker's
binaries. Verify the first 25 ms after each cut, the end of the last word,
the frame count and audio duration. Do not apply a second offset if the
renderer starts preserving priming metadata itself.

### Cutover qualified on 2026-12-19

Use `maxvideoai-timeline-export-worker:10` for the sound fix from
[`c99cf20da`](https://github.com/camgraphe/MaxVideoAi/commit/c99cf20daf599f2a2836c621d337aa5de7599b17)
with image digest
`sha256:127a16ad0246c7a05d24b6f4db1c1d024a6f8539884665d146c5414df3ac4d5e`.
Only the image and source revision differ from revision 9. Both revisions use
the same task roles, secret references, CPU, memory and networking.

On Fargate, six synthetic shots at 30 fps rendered 182 frames. All twelve
25 ms audio checks around the five cuts and both ends passed. The silent
render contained no audio track. The candidate read two private test inputs,
wrote and removed its own thumbnail, then exited on an unqueued target ID.
The temporary build permissions and all test objects were removed.

Change only the production `TIMELINE_EXPORT_ECS_TASK_DEFINITION` revision
through the release procedure below. To roll back, restore revision 9 on the
same ARN and deploy through the same Git checks. Leave existing exports alone.
Check the site and API deployment, both MCP endpoints and the Studio export
status before retrying any request. Never reconfirm a prior export to test a
rollback.

## Vercel configuration and activation

Production needs `TIMELINE_EXPORT_ECS_CLUSTER`,
`TIMELINE_EXPORT_ECS_TASK_DEFINITION`, `TIMELINE_EXPORT_ECS_REGION`,
`TIMELINE_EXPORT_ECS_SUBNETS`, `TIMELINE_EXPORT_ECS_SECURITY_GROUP` and
`TIMELINE_EXPORT_ECS_CONTAINER_NAME=worker`. Selected public subnets and the
outbound-only security group must share a VPC. Use a dedicated launcher identity
with RunTask restricted to that task definition/cluster, TagResource for created
tasks and PassRole for only the existing execution/task roles. Its credentials
are encrypted production-only `TIMELINE_EXPORT_ECS_ACCESS_KEY_ID` and
`TIMELINE_EXPORT_ECS_SECRET_ACCESS_KEY` server environment variables. Configure
both together. The launcher passes that pair directly to ECS; when neither is
set, legacy callers retain the SDK default chain. Do not install global AWS
credentials for this service: existing infrastructure readers can use those as
a fallback and must retain their original identity.

Keep `STUDIO_CONVERSATION_EXPORTS_ENABLED=false` until the image, sources, health
probe and source tests are qualified. Activate using the normal GitHub PR,
required Quality CI, merge and Vercel Git deployment documented in
[GitHub and Vercel delivery](github-vercel.md). Configuration changes only reach
functions in a new deployment. Verify both live domains against the merged SHA.

Then prepare a fresh exact quote in the real Studio conversation. Confirmation
consumes the existing free quota or wallet amount shown; preparation, timeline
editing and polling never authorize another export. Verify the same export ID
through queued, rendering and completed, its ECS exit, stored library identity,
H.264 dimensions/frame count, audio, original playback and authenticated MP4
download. Reload must recover that artifact without another task or charge.
AWS build/render/storage costs remain separate from the user export quote.

## Recovery

On qualification failure, disable new conversation exports with the flag and a
Git-backed configuration release; preserve completed delivery, jobs, receipts
and library originals. Retain the prior immutable task definition for rollback.
An accepted RunTask can still fail during image pull or container startup. Inspect
the exact ECS task and export row before resolving such a failure; a queued or
rendering row is not proof of live compute, and repeating confirmation must not
launch another worker or manufacture a successful artifact. The current renderer
releases billing on handled render failure; abrupt ECS termination requires
operator reconciliation. Do not erase financial records or retry unknown work.

### An accepted worker never claims its export

An AWS launch acknowledgement is not a worker-start acknowledgement. For an
incident involving a queued export, correlate its exact `exportId` tag with the
CloudTrail `RunTask` record, original ECS task and its log stream. Record the
immutable task definition and published source revision. A missing old task alone
does not establish that no replacement is running; inspect current tasks for the
same export too.

Only after establishing that no worker is active may an operator resume a still
queued, unstarted export with no completed artifact. Keep its ID, stored manifest,
amount, billing status and receipts intact. Launch the existing qualified worker
with that exact `TIMELINE_EXPORT_TARGET_ID`, the reviewed network configuration
and a stable recovery `clientToken` for this incident. Reuse that token if the
AWS acknowledgement is lost. The worker's atomic exact-ID claim permits only one
queued-to-rendering transition. Do not repeat export confirmation, create another
job, submit a generation or run the unbounded queue worker for this recovery.

Verify the same ID reaches `completed`, has a stored original and library asset,
and retains the original financial amount. If startup or rendering fails, retain
the exact task's failure evidence and use the canonical failure/billing owner;
elapsed time alone does not authorize a refund or another worker. This is an
explicit incident recovery procedure, not automatic retry from a status read.
