# Milo Astra pilot

The optional pilot covers Create and Studio conversations. The default policy remains
[Shared Milo levels](milo-levels.md). A production release and a pilot activation
are independent operations.

## Admission

1. Confirm the billed organization, project, effective API rates and expiration of
   any usable grants. Check exact returned model ID, token counts, cache accounting,
   service tier, tool round trips, cancellation and recovery on approved synthetic
   requests before opening access. The synthetic text and pricing checks use the project credential.
   Recovery and accounting use disposable fixtures.
   A grant on a different organization provides no budget here.
2. Follow the [deployment guide](../deployment/github-vercel.md). With the pilot
   off, apply `neon/migrations/111_milo_launch.sql` once in a transaction after
   migration 96 and its prerequisites. It adds checks, indexes and route enforcement.
   It creates no grants and changes no balances. Verify that every server, worker and
   settlement reader supports the new version before admitting any pilot requests.
3. Production requires the global endpoint, `STUDIO_ASSISTANCE_ENABLED=true` and
   `STUDIO_ASSISTANCE_APPROVED_POLICY=studio-credits-2026-10-05-v2`.
   Additional pilot settings are `MILO_LAUNCH_APPROVED=milo-launch-2026-12-14-v1`
   and `MILO_LAUNCH_START_UTC` in exact `YYYY-MM-DDTHH:mm:ssZ` form. Keep this
   instant fixed and identical across workers and servers. Changing it would
   restart accounting. The window ends exactly 30 days later. The switch is global
   within the environment. Qualify it in isolation first.
4. Disable by removing the pilot approval. Keep the compatible schema and readers.
   Existing reservations reconcile using frozen tariffs and usage. New dispatch
   cannot resume a stale pilot turn under another window. Previously granted
   launch lots expire with their UTC month. Purchased lots persist. Recheck
   budget and paid-credit consent after any change of tariff family.

## Selection and calls

`assistance-contract.ts` keeps existing client selection keys. A new account
starts on Standard during the pilot. `milo-launch.ts` freezes the provider under the
account lock. Use the actual provider on the call and the selected level on
the turn. Never reconstruct historical routing from a current account choice.

| Selection | During pilot | Reasoning | Output bound per call |
| --- | --- | --- | ---: |
| Lite | Terra in Create and the first ten admitted Studio Lite turns per user per UTC month, then Luna in Studio | high | 6,000 on Terra, 32,000 on Luna |
| Standard | GPT-6.3 Astra | medium | 6,000 |
| Max | GPT-6.3 Astra | high | 6,000 |

Existing task, deadline, tool and fallback limits still apply. The authenticated
Studio comparison uses verified entry resolutions for open requests and preserves
explicit model, audio and resolution choices. Generation still requires its own
quote and confirmation. No MCP host model is selected, no private reference is
automatically imported and no new mobile purchase action is exposed.

Studio's catalog derives priorityByMode from the available, certified modes and
the reviewed picker and Modify orders. Exact selections and references win.
For open recommendations, MCP considers the current workspace quality and
balanced groups for eligible IDs. An explicit task match wins over a general
editorial label. Modify has its separate reviewed order. A cost request still
goes to live budgeting. The host chooses its own assistant and keeps its
existing permissions, schemas and generation confirmation rules.
Use the workspace order when pricing, then select the lowest verified price within
each model. Do not copy model lists into permanent instructions. Open direct
video preparations test native preview tiers against canonical settings and
constraints. Preserve explicit resolutions, operations, shot plans, source edits,
renewals and historical intents. Only the exact prepared quote can be confirmed.

The mobile model catalog also offers a lower initial video preset to clients
requesting model settings. This change is independent of the pilot. For new
creation modes, `previewDefaults` in `server/mobile/catalog.ts` considers native
tiers from 480p up to but excluding 1080p. Keep the requested duration, available
creative controls and spelling of the provider's tier. For example, 540p removes
HDR from Luma Ray 3.2, so the 720p preset remains. Preserve source edits, Draft,
finalization and explicit settings. A starting resolution is not a price
guarantee. The existing quote service still determines the actual amount.
Cover default settings and explicit selections in `mobile-generation-catalog`
and verify end-to-end parameter preservation in `mobile-generation-postgres`.

The existing bounded media analysis path remains in use. The pilot can retime
the visual sample toward likely scene changes within its frame budget and
fall back to uniform sampling. No hosted video tool is enabled. Qualify
[video_read](https://developers.openai.com/api/docs/guides/tools-video-understanding)
independently for privacy, time coverage, costs and recovery before changing this.

## Accounting and monitoring

- Global standard [Astra pricing](https://developers.openai.com/api/docs/pricing/)
  as checked on 14 December 2026 uses USD 8 input, 0.40 cached input, 10 short
  cache write and 40 output per million tokens. Reasoning is included in output.
  Reject unexpected cache lifetimes and inconsistent detail totals.
  Missing write counts use the lower basis for the customer and the upper bound
  for supplier exposure. Unknown models, tiers, inconsistent counts and input
  above 272,000 cannot settle at these rates.
- `quote-studio-assistance.ts` applies zero markup to aggregate Astra chat usage,
  rounding down to whole cents. Charge only the incremental amount up to the
  lower of the task limit and 250 credits per message. One USD equals 1,000
  credits. Keep provider reservations independent of this retail ceiling.
- The monthly lot remains 500 credits. A separate 2,500-credit launch lot
  brings the total to 3,000 across both workspaces per UTC month. A window
  spanning a month boundary can include two allowances. Spend included lots,
  then a collective USD 5 sponsorship for Astra overflow, then purchased credits
  with matching permission. A purchase always requires separate confirmation.
- The transaction lock in `launchBudget` serializes chat and analysis reservations.
  The USD 60 gross threshold covers all users including administrators, reserved
  or settled chat and conservatively counted analysis. The existing discovery
  and media pilot caps apply independently. Generation and export have separate
  billing. The budget is an application admission limit, never an invoice forecast.
- Check [Assistant Review](assistant-review.md) for a USD 40 warning, remaining
  sponsorship, unpriced calls, usage concentration, cache share and consumed
  credits. Compare completion and linked generation outcomes to the prelaunch
  period. Stop admission for mismatched quotes, duplicate charges, unexpected
  routing, unresolved usage or stale edits. Preserve pending reconciliation.

## Local verification

Use disposable PostgreSQL 17 for `studio-milo-launch-postgres` and
`admin-assistant-metrics-postgres`. Run `studio-assistance-pricing`, the Studio,
composer, mobile and MCP contract suites and the browser journeys. Use WebKit
as well as Chromium for `studio-mobile-chat-browser`. Confirm a real signed iOS
build and the installed MCP host independently before announcing client support.
