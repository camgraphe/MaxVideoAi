# Contextual model picker

Reviewed: 2026-12-19. Delivery follows the GitHub/Vercel production contract.

`EngineSelect` keeps its controlled API. A workspace `picker` context enables its lazy dialog; consumers without that context and the comparison's explicit multi-selection browser retain their existing behavior. Video and Image supply route-local preparation adapters. A model row applies in one click (or native Enter/Space activation) and closes on success, through the existing guarded transaction. The generic settings-confirmation step is removed. Comparison controls remain provisional; closing, browsing, search and information views do not write a draft or submit generation. The list has no footer; the information view retains its explicit Use action through the same guarded transaction.

`agent-model-editorial-policy.json.workspaceSelection` owns the reviewed video groups and ordering. `model-picker-policy.ts` intersects them with the supplied current, published, supported catalogue. Model identity and capabilities remain in the registry and generated engine catalogue. Image and operations without reviewed picks open the family catalogue. No default, memory, URL, project or guest-demo hydration priority changes in this preview.

## Create and All models (2026-12-19)

Web and the mobile catalogue use `workspaceSelection.create`. In Quality first, Seedance 2.6 precedes HappyWan and Kling 4. Good balance offers Wan 3 and MAGI-2. The picker displays effective settings such as MAGI-2's 1080p output for a 720p draft. Prices still come from each prepared candidate. Seedance 2.5 and FLUX 3 Max remain available in All models.

Catalogue promotions in `engine-family-priority.ts` place Seedance 2.6 and MAGI-2 above HappyWan and Kling. This display order leaves the saved choice, registry order and fallback unchanged. Keep cold and hydrated family order aligned.

Studio and MCP read `assistantSelection.create` through the assistant audience and keep their own review date. They share the Modify and image groups with the picker. The cinema and multi-shot preference is applied separately to eligible Seedance versions in the recommendation service.

The 2026-10-25 product decision places `seedance-2-0-mini` first in Create's budget group, before MiniMax H3, when admitted by the current catalogue and mode. It does not add a Modify recommendation. Prices still come from each effective scenario's canonical estimate; the ordering does not encode a fixed amount or a quality ranking.

Video uses `prepareWorkspaceModelCandidate` and `buildWorkspacePreflightRequest`, then the existing transactional model-review owner to apply the prepared draft. An explicit other-model choice starts Create and saves the original setup before retiring incompatible active references. The current model retains its operation. Image uses the existing schema helpers and `/api/images/estimate`, retaining reference counts, measured sizes and priced settings. Missing source media leaves an explicit prerequisite on the current source workflow; it does not block other models' Create quotes. An incompatible image mask blocks selection.

`model-picker-estimates.ts` owns a success-only cache (60 seconds, 48 entries), in-flight sharing, three simultaneous requests and leases that cancel queued work when no view needs it. Contexts include the account/auth scope and exact canonical quote inputs. The comparison shares the video queue; errors are not cached. Tariff refresh invalidates caches and rendered results. Each estimate transport has a 15-second timeout. Active work can finish after closing for immediate reopening; queued work is removed. The authoritative generation preflight remains fresh and separate.

The dialog only estimates intersecting rows. Closed family rows are unmounted. Candidate preparation and full video draft serialization run only while the picker is open. The dialog is dynamically imported on demand. The portal carries the app theme scope and uses a scrollable body beneath the fixed header. The list's compact pricing context retains the USD estimate note and an accessible retry button when a quote fails. Its reserved icon geometry avoids shifting the list when retry becomes available. The full final-price explanation and Use action remain in the information view. Information/close controls are 44 pixels; phone text is not reduced below the approved readable sizes.

For preview/local QA, `?pickerDebug=1` emits bounded client timings and queue counters tagged `[model-picker]`. It logs only public model IDs, timing and counters, never credentials, prompt text, media URLs or cache keys. Diagnostics are disabled in production and send no telemetry. Timings measure this browser session, not field p95 or Core Web Vitals.

Focused verification: `model-picker-*.test.ts`, `workspace-model-picker.test.ts`, `image-model-picker.test.ts`, existing model-review/comparison tests, selector architecture and image/workspace contracts. Before release, also verify an authenticated preview on desktop and narrow mobile, actual prices, direct selection/cancel, family search, closed/warm reopen behavior and unchanged prompt/references. No test generation is necessary to verify estimates.

## Integrated price comparison (2026-10-25 follow-up)

The popup has viewport-bounded fixed geometry; only the family/model body scrolls as rows expand. The price-basis section is visually accented. Video supplies compact native-select descriptors through `PickerPriceContext`; Image retains its exact settings summary. The workspace Compare entry is retired in favor of this selector, while `savedOnly` preserves the previous-configuration recovery flow. Public comparison routes remain independent.

`workspace-picker-scenario.ts` owns provisional common settings and preparation shared by estimates and Apply. `useWorkspaceModelPicker` resets the scenario on close or external source/account changes. `useWorkspaceModelReview.applyPickerScenario` rejects stale sources/accounts and commits the prepared model and settings atomically, including a same-model settings change. Source-managed duration stays read-only, requested Auto duration is selectable, and `keep_audio` is distinct from generated audio. Per-row summaries disclose effective model adaptations. The existing visible-only, bounded, debounced quote queue is unchanged.

## Stable prices while scrolling (2026-10-25 follow-up)

`useModelPickerEstimates` separates the complete current request identities from the visible IDs eligible to start work. Resolved state belongs to the account scope, tariff revision and individual canonical request key, rather than the current viewport batch. `model-picker-estimates.peek` reads a fresh cached quote synchronously without extending its TTL. Rows already priced stay rendered when they leave the viewport; re-entering after cache expiry refreshes their indicative quote, and a refresh error replaces the old value. Scope, tariff and changed-request invalidation remain immediate. Closing releases queued work and real generation still performs its fresh canonical preflight.

The price cell reserves the same width for loading and resolved text so asynchronous results do not change name wrapping or row heights. Stable row keys and the internal scroller remain unchanged. The trigger uses an explicit localized accessible action and a contrasting chevron without the competing muted-text utility. Direct model activation keeps availability, account, upload, storage and stale-context protections; comparison controls and information buttons never select by propagation. Incompatible inputs retire only after the explicit switch's original setup is preserved.

## Reviewed Kling 4 placement (2026-10-27)

Create's Quality First group is `seedance-2-5`, `kling-v4`, `wan-3-prime`, intersected with the same published, present and executable-mode catalogue. Kling Omni remains discoverable and retains its existing contextual Modify placement.

`engine-family-priority.ts` owns the reviewed catalogue promotion of Kling 4. `compareEnginesByCataloguePriority` places it first inside its canonical Kling family, and the family catalogue moves that block first while preserving the remaining families and sibling order. The picker initially opens the promoted family together with the current model's family. Image lists without Kling 4 keep their order; existing mode filters and disabled reasons still apply.

Catalogue presentation is separate from `compareEnginesByDefaultPriority`, which continues to determine the controlled selector's fallback and variant priority. The keyboard's visible engine order follows the displayed family order. This placement does not change source catalogue order, model publication, provider capabilities, saved defaults or prices; it needs no registry edit or generated projection.

## Unified video model changes (2026-10-27)

`preparePickerScenario` asks candidate preparation for `returnToCreate` only on a different engine. `getWorkspaceCreateMode` chooses a real admitted Create mode independently of saved defaults; a model with none is explicitly unavailable, with no substituted engine. Reference compatibility uses the source's known fields, including inactive compatible frames, while a Modify/Extend/Reframe/Retake source is removed before Create inference. Original prompts, scenes and owned media are retained by the existing account-scoped snapshot transaction. Selecting the current model, an explicit saved recovery, and URL/gallery mode handoffs retain their distinct behavior.

The Video picker's recommendation context is Create even when opened from a source workflow. Its header uses `pickerScenarioBasis` for provisional Create controls and labels the other-model transition. Current-model rows still show their actual source operation and effective timing. Each target's prepared mode controls runtime admission, prerequisites and canonical quote inputs; applying uses the identical prepared scenario. Invalid input suppresses the quote without making a different price. Kling4 estimates carry the same owned subject identities as generation; tariff policy is unchanged.

Kling4 exposes the shared Create/Modify controls, never Extend or native technical tabs. `resolveKlingV4CreateMode` infers reference generation from flat references or subject assets, image generation from frames, otherwise text generation. Explicit Modify remains selected before a source arrives. The shared schema presents creation inputs before inference, while both preflight and generation filter through `getWorkspaceKlingV4ActiveAssets` so an inactive ending frame or Modify source cannot leak into another request. Inactive media and exact scene plans remain drafts.

`ComposerPromptHeader` places the Multi-prompt action alongside Clear with a compact localized mobile label and pressed state. Promoted actions retain their existing area. Scene editing never gains a destructive global Clear; switching scenes off restores the authored prompt. Browser checks cover Chromium/WebKit at320/390/1440px, both composer densities and EN/FR/ES, including Clear/undo, focus, overlap and overflow.

`useWorkspaceActiveDraft` updates its save-error notice through one stable, idempotent callback. Re-dispatching an unchanged notice from a layout effect can repeatedly replay a pending model-selection edit. Serialization, envelope failures and hydration reset share this guard; notice changes do not invalidate the setup serialization or add work to unchanged drafts. The assembled browser fixture and active-draft performance/error-recovery contracts cover this boundary.

## Source video edits (2026-11-29)

Modify highlights Wan 3, Wan 3 Prime and Kling 3.0 Omni Pro in that order.
Studio and the MCP use the same first three for a compatible edit. Studio prices
Kling's Edit operation for the original clip. Luma Ray 3.2 stays selectable.
