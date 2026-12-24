# MCP Audio execution on the existing website runtime

The native website and MCP share `executeReservedAudioRun`, canonical Audio pricing,
provider selection, outputs and refunds. MCP adds its exact quote, OAuth-owner and
reservation controls before calling that same executor. It must not call the web
HTTP endpoint with fabricated session credentials or reserve a second charge.

`MCP_AUDIO_EXECUTION_MODE=site` and `MCP_AUDIO_EXTENDED_ENABLED=true` select the
native website execution path for the full catalogue. No external queue consumer
is required by this mode. Existing paid generation and individual provider/model
publication gates still apply. No seven-pack capability or option is removed.

Absent execution mode, or explicit `worker`, retains the previous behaviour:
extended Audio also requires `AUDIO_GENERATION_WORKER_ENABLED=true`, atomically
enqueues migration-100 dispatches and depends on a separately qualified consumer.
Unknown mode values do not enable the extension. Execution mode participates in
catalogue revision so pending quotes cannot cross a mode change. Existing accepted
jobs remain recoverable by ID; switching mode does not drain already queued work.

The selector lives in `agent-api/audio-execution.ts`. It only supplies execution
dependencies to the existing confirmation owner. Replay, locking, exact pricing,
transaction boundaries and source ownership remain unchanged. Site mode does not
require a new cron, an always-on ECS service, or a new supplier tariff.

## Voice rejection triage

The shared Audio executor records a public reason in `providerFailure.failureCode`.
The bounded `providers.failures[].rejection` diagnostic distinguishes a rejected
submission from a terminal queue result. HTTP 400 or 422 alone establishes no
policy reason. A typed `content_policy_violation` can cover voice, language and
text simultaneously. Name the violence category only when every entry explicitly
agrees. Never infer the triggering passage or voice from those paths.

For an accepted request, correlate the job with the queue UUID in the server
warning. Check the serving fal account using the selection order in
[provider attempt lifecycle](provider-attempt-lifecycle.md#fal-account-cutover).
For older failures without an ID, check the exact endpoint and execution window
in the account's request history without expanding payloads. Validate the account
against a known successful request. Stop if the match is ambiguous. Read only the
existing result's technical codes and categories. Never log the body, which can
echo the script, and never submit a new generation for diagnosis.

Confirmation replay and recovery use the same public guidance. A failed
attempt alone does not establish a refund. Keep the existing wallet and
receipt checks separate from the failure reason.

## Qualification and costs

Site and MCP routes both declare `maxDuration=800`. The source Audio execution is
awaited as it is on the website. No detached promise or `after()` lifetime extension
is introduced. Client timeout is not permission to repurchase: use the same quote
and owned job status. Queued legacy work still requires its existing consumer.

Local tests prove selection, catalogue parity and reservation/replay invariants.
They do not prove the duration of a real provider call or ChatGPT host tolerance.
Provider budgets can accumulate beyond the route window (sound design 600 s,
music 600 s, voice 300 s, plus media processing), as with the website. Qualify
representative long packs, provider failures, disconnect/recovery, FFmpeg output
and final library delivery on the isolated test before activating this mode.
Do not claim this selector solves provider timeout/reconciliation behaviour.

Pricing and suppliers are unchanged. Existing Vercel/DB/storage usage may increase
with additional work; this is not a guarantee of zero marginal hosting cost.
The previous estimate for an additional permanent 2-vCPU/4-GiB Audio service is
not a prerequisite of this route. Paid qualification, production configuration
and deployment require the owner's explicit approval. No configuration was changed
by this local implementation.

Tests: `mcp-audio-site-runtime.test.ts`, existing Audio service/reservation tests,
and the durable dispatch/worker suites for backward compatibility.

## Worker qualification for disconnect recovery

The site confirmation waits for the full execution and HTTP response audit. A
host can close its transport while the job continues and is saved. The worker
mode commits the wallet debit, quote claim, job and dispatch together. The
confirmation then returns the job ID and status while the external worker
executes the reservation. After reconnect, use `get_generation_status` with that
ID and follow its retry interval. If the ID was lost, use
`list_recent_generations` with `surface: "audio"` or recover the original job by
replaying the identical already-approved quote with the same OAuth client.

The Fal Audio adapter uses one queue POST for each paid provider stage. It then
reads status and result with the acknowledged request ID. A definitive provider
rejection follows the exact-refund path. A lost or ambiguous acknowledgment, an
inconclusive result read, or an expired Fal wait budget in durable mode leaves
the paid dispatch for reconciliation. The worker never reclaims a processing
dispatch. A crash or an unrecorded Fal acknowledgment can require operator
lookup on the provider account. A client disconnect alone does not require
operator intervention while the worker remains healthy.

Run the local rehearsal from the reviewed checkout. The command provisions
disposable PostgreSQL 17 and uses provider and media fixtures:

```bash
node scripts/run-postgres-tests.mjs pnpm exec tsx --tsconfig frontend/tsconfig.json --test \
  tests/audio-generation-dispatch-postgres.test.ts tests/audio-reserved-execution-postgres.test.ts \
  tests/mcp-audio-services-postgres.test.ts tests/mcp-audio-site-runtime.test.ts
```

The regression covers a 75-second simulated ElevenLabs SFX run and a 60-second
connector cutoff. It sends MCP requests through the directory profile, then
recovers the same job from a fresh connection, including its original Audio
link. It checks a single provider call and a single wallet debit for the test
quote. The Fal 503 case exercises the worker's real provider adapter and checks
one POST, one charge and a dispatch awaiting reconciliation.

For an authorized isolated environment with an existing application schema:

1. Verify the app and consumer point to the same test database. Check the
   installed quote scope and wallet schema, including the unique job ID and
   charge index. Apply only the reviewed pending dispatch migration with the
   test database's direct connection:

   ```bash
   psql --dbname "${AUDIO_TEST_DATABASE_URL:?Set the direct test database URL}" \
     -X --set=ON_ERROR_STOP=1 --single-transaction \
     --file=neon/migrations/100_audio_generation_dispatch.sql
   ```

   Verify `to_regclass('public.audio_generation_dispatch')` and table privileges
   for the app and worker roles. The app needs to insert and read dispatches.
   The worker needs to read and update them. Keep the table private.
2. Verify a known-empty queue with `pnpm audio-generation:worker:once`. Start the
   persistent consumer with `pnpm audio-generation:worker` from the same
   candidate revision using Node 22, FFmpeg and ffprobe. Use the test wallet,
   storage and provider bindings. The timeline worker image can supply the
   runtime with an explicit Audio command. Check the consumer's supervision and
   allow a running job to drain on shutdown.
3. Keep the existing OAuth, paid generation and Audio publication gates. With
   the consumer ready, select `MCP_AUDIO_EXECUTION_MODE=worker`,
   `MCP_AUDIO_EXTENDED_ENABLED=true` and `AUDIO_GENERATION_WORKER_ENABLED=true` on
   the MCP runtime. Prepare and approve a fixture quote in the new catalogue
   revision. Verify prompt receipt of the ID, one queue row, a single charge at
   the quoted amount, and an owned playable result after reconnecting.
4. To suspend directory Audio admission, close its Audio gate while retaining
   paid generation status and recent-job reads. For a return to the site mode,
   keep the consumer running until previously queued work drains. Preserve the
   dispatch table and defer stale processing or ambiguous rows to reconciliation.
   An unused quote from the previous mode requires a fresh quote and approval.

The local rehearsal qualifies the transaction and recovery contract. Hosted
Codex Apps behavior and deployment of the consumer require separate evidence.

## Private source media

Audio preparation signs an owned storage original only for its bounded source probe.
Execution creates fresh temporary read URLs immediately before the sound-design or
voice-reference provider call, then refreshes the video URL for the final mix. This
uses the same `createOwnedMediaReadUrl` owner checks as other native media readers;
external provider URLs keep their existing signatures. Quote hashes, reservations
and job snapshots retain canonical originals, never temporary grants. The source
downloader still enforces its HTTPS, DNS, redirect, size and subprocess boundaries.
`audio-private-input-access.test.ts` covers private inputs, foreign-owner rejection,
external references and canonical persistence across the actual Audio executor.
