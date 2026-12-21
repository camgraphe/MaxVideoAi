# Generation timing and pending state

`frontend/server/generate-metrics.ts` owns two distinct readings:

- `app_generate_metrics` records request lifecycle events. The route logger measures request elapsed milliseconds and tags new payloads `durationSource=request_elapsed`. Acceptance is recorded at reservation; a pending/running provider submission must not emit a second acceptance or a completion event. Historical completion-classified rows include asynchronous submission durations and are not render timing samples. Admin request-event counts retain that legacy history; they are not counts of unique completed jobs.
- Observed generation timing joins completed `app_jobs` to the first exact `completed` or `poll:completed` event in `fal_queue_log`, measured from job creation in milliseconds. It includes queue and delivery time until completion was recorded, not just provider inference. Canonical catalog aliases are joined before aggregation. `poll:result` and `poll:completed:skipped` do not qualify. These reads do not initialize schemas, modify jobs or repair historical metrics.

## Timing on comparison pages

The comparison route opts into `includeMedianOnly` in `frontend/server/benchmark-lab-metrics.ts`. After canonical alias resolution, only valid video deliveries recorded by `job_completion` qualify, with external imports and administrator traffic excluded. The shared benchmark hub continues to request the full tier only.

1. At least 30 completed deliveries and 5 distinct users over 30 rolling days qualify for the median and P90.
2. At least 10 deliveries and 3 users over the same period qualify for a median and sample size. SQL withholds P90. User counts stay private.
3. Otherwise, `compare-delivery-times.ts` reads documented trials, including during a database outage. The trial range requires at least three measured runs of that model version. Trials are dated evidence and can predate the rolling window. They never enter either customer aggregate, the reliability grade or the ranking.

To add trial evidence, record reviewed batches in `frontend/config/compare-generation-trials.json` keyed by public slug. Use the same version, clock, mode, requested clip duration, resolution and UTC date range per batch. Keep all recorded seconds for the selected setting and dates. Prefer a repeated setting. If settings vary, expose separate lines. Exclude ambiguous versions, imports, missing metadata and incomplete runs. No user identifiers, job IDs, private media or prompts belong here.

The initial internal application batches come from the timing ledger on the excluded test account, grouped by settings with seconds rounded to tenths. Default batches use first application delivery. Dated `completion_log` batches use the first completed event recovered by migration 45 and carry their own label. The three original Kling 4.0 Flash B1–B3 launch runs use the distinct `supplier` clock from `data/benchmarks/kling-v4-flash-evidence.v1.json`. HappyWan launch mode timings retain their existing source in `compare-config.json`. Do not reuse technical receipts from older versions under a shared slug. Tests live in `tests/benchmark-lab-metrics-postgres.test.ts` and `tests/compare-observed-latency.test.ts`.

## Adaptive creator estimates

Migration `45_generation_timing_samples.sql` adds an append-once timing ledger and a generic `app_jobs` completion trigger. A video job contributes when it is completed with a nonempty video URL. The trigger also handles delivery of a video URL after status became completed. The unique job key prevents polling/webhook races and migration replays from counting twice. Already completed jobs undergoing media repairs do not acquire invented samples, and their recorded completion timestamps never move. New models/providers use the same trigger automatically; no per-model timing configuration is required.

The migration recovers all available historical successful completion logs (earliest exact `completed` or `poll:completed`), falling back to a completed provider attempt belonging to the job and its final provider. Rows without reliable evidence are left out. It does not change existing jobs, outputs, charges or request metrics. Historical logs/attempts may finish after preview work; `job_completion` records output availability at the job transition. The source is retained so this difference remains auditable. This is observed end-to-end wait, not provider inference latency. Old completed jobs with insufficient metadata may contribute only to an engine mean.

`frontend/server/generation-timing.ts` reads aggregate cells for engine, engine+mode and engine+mode+duration+resolution. Catalog aliases are resolved before aggregation and resolution casing/whitespace is normalized during capture. Provider identity is retained in the ledger for diagnosis; the first estimator pools providers within a model/mode because the client does not know the final provider before submission. Aspect ratio does not select a timing cell. No per-job information, prompts or media URLs are returned to the browser.

`frontend/lib/generation-timing.ts` selects a matching cell. With five recent completions (30 days), the recent median supplies the typical wait. If a cell has at least five observations overall but fewer than five recent completions, the prior and recent medians are blended by count, with at most five observations of prior weight. Sparse cells and older payloads use the guarded mean. The guard rejects a mean whose standard error exceeds one quarter of that mean. All observations remain in the ledger.

For a requested duration with fewer than five recent completions, the selector looks for observations from nearby durations of the same model, mode and resolution. A neighbor needs five completions in the last 30 days. The longer duration must be at most 1.5 times the shorter. Two bracketing durations allow linear interpolation between their median waits. A single neighbor supplies its own median. Each recent exact observation adds one fifth of the weight toward the exact recent median. Without eligible neighbors, the selector uses the engine, mode and exact cells in order, blending sparse children with the parent. A model with no measurements starts with its existing heuristic. The engine picker's labeled average uses the guarded arithmetic mean. The video workspace, MCP and Studio share the wait estimator. The pending status calls the observed estimate “Typical wait”.

`/api/engines/averages` returns this matrix plus compatible engine-level averages/counts and `source=completion_event`. If the migration is not installed, it falls back to the legacy log-based means. The optional principal-scoped SWR request remains independent of catalog loading, refreshes every five minutes while active, and revalidates on a new `jobs:status` completion event. Duplicate completion events are coalesced by job, and listeners are removed on scope change/unmount. The selected submission mode and resolution now accompany duration into local render preparation. Running jobs retain their original estimate; new estimates never postpone playable output.

Admin timing averages/P95 in `generate-metrics.ts` remain the separate legacy log-based reading. Public benchmarks and their minimum-job/distinct-user privacy thresholds remain separate and unchanged. Neither estimates nor more observations guarantee that each successive prediction is more accurate; provider congestion and model updates can still change waiting times.

MCP and Studio video confirmations resolve the same matrix and `getRenderEta` policy in `agent-api/video-generation-timing.ts` through the existing reservation transaction. Paid and included-trial jobs persist their estimate at creation and carry that exact value into provider continuation, so the final job update cannot erase it. Optional observation reads use a savepoint: an unavailable timing schema falls back to the existing approximate estimate without aborting the quote/wallet transaction. Images retain their existing behavior. This does not backfill estimates for earlier jobs or add estimates to the public MCP response contract.

### Rollout and verification

Apply migration 45 explicitly through the Neon migration workflow before deploying the new reader. There is no schema bootstrap or historical repair in GET requests. The migration can be replayed safely; deploy rollback can leave the collector in place without changing existing job readers. Test a production branch copy before promoting schema changes. The repository change alone does not install a migration or deploy production code.

`tests/generation-timing-postgres.test.ts` uses disposable PostgreSQL to verify historical logs, provider-attempt recovery, duplicate logs, replay, delayed media, immutable capture, a new model/provider, an updated eleven-render median and its separate raw mean, and SELECT-only aggregate reads. `tests/generation-timing-matrix.test.ts` verifies exact matching, sparse fallback, resolution normalization and recent/historical weighting. `tests/engine-averages-client.test.ts` verifies optional catalog loading, matrix delivery and completion-driven refresh without duplicate refreshes.

Production read-only audit on 2026-09-15 identified 3,150 recoverable completion-log samples and 449 additional provider-completion samples; reliable log evidence starts on 2026-01-21. These are pre-migration coverage counts, not a claim that the migration was applied or prediction error improved. The earliest jobs date to October 2025 but lack trustworthy timing evidence.

`frontend/lib/generation-observation.ts` defines optional browser observation metadata. `app_jobs.progress` remains a legacy internal field and is never enough to display a provider percentage. A finite percentage must carry explicit provider provenance; zero is retained and values are bounded. `/api/jobs/[jobId]` can project a finite `progress`/`percent` field directly from a Fal status response, but Fal's queue API has no universal percent contract. Absent percentages stay absent. No percent is inferred from brand/model identity, elapsed time, logs, BytePlus/Kling progress floors or copy progress 90.

Stages reflect stored queued/running status, the provider's explicit IN_PROGRESS state, and evidenced delivery-copy state. Unknown pending remains unknown. A completed status with no available media is displayed as finalizing while the existing poller resolves delivery. Terminal results and newer checks cannot regress to stale pending status. The Fal status update is guarded against racing a terminal webhook, and rereads the owned record if that update loses the race.

`GenerationPendingStatus` is a presentation clock only. Active workspace polling uses a 15-second cadence and stops on completed media or failure, including completed videos with no thumbnail. Concurrent authenticated browser status requests coalesce per principal/job while in flight; successful responses are reused for 15 seconds within the same principal/job scope. Audio polling holds one request in flight and keeps its five-second interval stable across state updates. A failed transport or degraded server check retains the last successful check time; silence over 30 seconds is shown as a stale check. Elapsed time, estimated total, overdue and degraded checks remain separate. Clocks are outside live announcements. Completed media is shown immediately, including saved pending records with legacy `minReadyAt` values.

Validation uses injected query results, mocked HTTP and local browser fixtures only; it does not establish production sample availability, SQL execution plans or provider health. No production database, storage, provider generation or schema setup is required for these tests.

## Waiting presentation

`GenerationPendingStatus` owns the localized stage, display clock and timing labels. `GenerationPendingArtwork` owns only the decorative eight-pose sprite loop. Its transparent 4×2 PNG sheet uses 256px cells with aligned baselines; it never implies provider progress. CSS animation respects reduced motion and stops for terminal observations. Unmounting the status component disposes the display interval.

`ProcessingOverlay` uses the existing app panel, ink and muted tokens for both themes. Named size-container queries scale the waiting layout to the preview tile; very small multi-take tiles prioritize status and timing over decoration and secondary notes. The shared status component stays transparent for audio and lightbox consumers.

Retry copy says “Refreshing the status…” and overdue copy explains that creation time can vary. These presentation changes preserve degraded/stale detection and the last successful check time; actual failures still render the error state. `tests/generation-completion-preview.test.ts` covers the real preview tile switching from pending to playable output (or error) and disposing its clock. No estimate delays completed output.

## Accuracy qualification

The initial exploratory comparison used the 629 samples from the 30-day audit and
471 predictions with at least five earlier engine observations. Splitting by
creation day, the baseline mean absolute error was 241 seconds and the matrix
with its stability guard was 250 seconds; median absolute error was 99 versus
97 seconds. Completion timestamps were unavailable in that export, and the guard
was added after inspecting these data. This is neither an independent backtest nor
evidence of an overall accuracy gain. The implementation supplies the requested
reference cells and automatic collection; any precision claim needs subsequent
predictions evaluated against real completions. Keep this distinction when
communicating “learning” to customers.

### December 2026 chronological replay

The comparison used the 42 video models in the December 8 workspace catalog. A read-only snapshot contained 7,870 eligible ledger records across all engines, including the historical warm-up period. For each launch, the replay admitted only samples whose completion time preceded that launch, recomputed the 30-day window, and called the baseline (`277e6ec7d`) and candidate `getRenderEta` with the same model, mode, duration and resolution. Inputs used the collector's preferred provider duration when recorded. Errors below use the time from job creation to recorded delivery. The replay reconstructs predictions from the ledger and includes only completed jobs. It cannot reconstruct transient client caches or the exact availability time of provider-timing corrections.

Development used September 16 through November 14, UTC (2,593 predictions). The subsequent evaluation used November 15 through December 7, UTC (1,563 predictions). Measures are in seconds unless marked otherwise.

| Evaluation metric | Previous estimator | Median only | Median and neighboring durations |
| --- | ---: | ---: | ---: |
| Mean absolute error | 42.2 | 40.1 | 39.6 |
| Median absolute error | 15.1 | 14.2 | 14.0 |
| 90th percentile absolute error | 113.3 | 97.9 | 96.2 |
| Within 60 seconds | 80.0% | 82.5% | 82.6% |
| Mean absolute error, 450 predictions with fewer than five exact samples | 72.7 | 73.1 | 70.6 |
| Mean absolute error, 180 predictions with zero exact samples | 78.5 | 82.7 | 79.8 |

For 1,012 evaluation jobs with a persisted positive ETA, the replayed baseline matched the stored prediction to within one second on 1,011 jobs. On this paired subset, the stored ETA had a mean absolute error of 60.6 seconds and 70.0% were within one minute. The candidate yielded 56.6 seconds and 74.0%. This subset has a different mix of jobs than the full ledger.

Neighboring durations changed 131 predictions compared with medians alone. Their mean absolute error was 53.6 seconds with the previous estimator, 55.3 with medians alone, and 49.5 with neighbors. Seedance 2.5 Flash contributed 39 predictions (43.5 to 40.9 seconds). Wan 3 Prime improved (77.6 to 63.6 seconds across 306 predictions) and Wan 3 regressed (54.3 to 57.7 seconds across 253). The high-volume models influence the overall result. HappyWan launched after the evaluation window.

## Active job reconciliation (September 2026 correction)

The seven provider cron fallbacks run once a minute. An empty queue makes no provider calls.
Authenticated `/api/jobs/[jobId]` reads also refresh the single active direct job through
`refresh-direct-generation.ts`, which reuses the same six direct provider poll owners.
Fal retains its existing status owner. The dispatcher exhaustively covers `VideoProviderKey`.

Migration 47 and `generation-poll-state.ts` provide a shared per-job 15-second throttle
and lease across browser tabs, request workers and cron. Completed/cancelled jobs cannot
acquire it. Success records `checked_at`; database rereads and failed lookups do not
advance it. The lease is released in `finally`; a crashed worker expires after two
minutes. Browser clocks use this provider evidence. Browser request coalescing/cache
prevents duplicate panel requests, and the iteration loop stops when its scope or
tracked job is gone. Closing the browser leaves the one-minute cron recovery active.
This is an operating cadence, not a guaranteed latency bound during provider failures,
worker crashes, large backlogs or durable media-copy retries. Existing quota/batch
limits remain; no second submission or paid generation is made by this mechanism.

Launching a valid local render clears both prior composite selection overrides through
`useWorkspaceRouteFormState.clearCompositePreview`, called by the iteration runner
before selecting the new batch. This selects the new waiting screen in the main
player on desktop and mobile without a rail click. Validation or wallet rejection
preserves the previous selection. Later completion updates do not clear a manual
selection made while the render is running. The submission/preview integration is
covered in `tests/workspace-generation-quote-boundary.test.ts` using simulated API
responses; no paid render is needed.

When a feed refresh completes a local render before its status poll, the render-state
cleanup transfers that row's final media into the selected preview before pruning
it. An explicit selection resolves only its matching active group; other pending
jobs cannot take over when that group moves to history. Automatic active-group
fallback is reserved for the absence of a selected preview. The history-first and
poll-first completion paths, with and without another active job, are covered by
`tests/workspace-render-polling-behavior.test.ts` composed with the preview hook.

Selected previews keep their selected layout/identity but refresh their items from
live pending groups and recent history. Completion cannot revert to an older pending
snapshot. The same rule applies in the expanded viewer, including after active rows
are removed on synchronization into history.

Migration 46 retains original app completion timestamps and adds optional
`provider_duration_ms`. Alibaba's explicit submit/end timestamps are subtracted in
their common timezone (no guessed timezone conversion). This includes its queue and
generation, but excludes app detection/copy delay. The estimator prefers this evidence
where available; other providers keep the existing delivery-time sample. These are
approximate estimates with different measurement coverage, not an SLA. Original
end-to-end delivery evidence is preserved for auditing delay. Malformed/missing provider
timestamps fall back to the original sample. Existing data is backfilled and both
completion orderings (provider attempt first or app completion first) are supported.
Older `settings.resolution` snapshots are recovered without changing any job or media.

The WAN 3 Prime incident was caused by two historical 38-minute app reconciliation
records for provider jobs lasting 209.530 and 167.981 seconds. Their engine-wide mean
was accepted without the child-cell stability guard. That guard now also covers the
root cell, and rejected matrix means cannot return through the legacy average fallback.
