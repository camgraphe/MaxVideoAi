# Workspace App Route Guide

This route is the main signed-in video generation workspace.

For links, examples and Gallery Rail settings restoration, read
`docs/engineering/workspace-settings-handoff.md`, including the separate current-price ownership.

## Responsibilities

- `WorkspaceEntry.tsx`: starts the auth-scoped bootstrap and renders the first workspace surface. Keep the initial server poster and geometry stable while the editor and private history load. Render a single `WorkspaceFrame` above the editor's `Suspense` boundary. The frame in `WorkspaceChrome.tsx` keeps `HeaderBar` and its open dialogs mounted as the boot surface gives way to the editor.
- `AppClient.tsx`: top-level orchestration only; it wires route-local hooks into route-local surfaces.
- `_components`: route-local chrome, boot surfaces, gallery/preview surfaces, runtime modals, panels, skeletons, wallet/auth modals, and presentational UI.
- `_hooks`: route-local stateful workflow hooks for bounded client concerns such as draft storage/hydration, asset library, upload orchestration, composer mode/settings orchestration, gallery action orchestration, pricing/auth gate orchestration, generation runner orchestration, render state and polling, and video settings application.
- `_lib`: route-local pure helpers for previews, render grouping, render status reconciliation, generation input preparation, generation guards, local render preparation, generation payloads, accepted results, generation polling projections, video settings hydration, workspace boot hydration, storage, copy fallback, client constants, asset normalization, asset selection, payload builders, input normalization, and workflow mapping.
- Tool-specific workspaces should stay in their own route folders unless code is clearly shared.
- The image workspace has its own `image/AGENTS.md`; keep still-image helpers, copy, library modal UI, and route-specific hooks under `image/_lib`, `image/_components`, and `image/_hooks`.

## Refactor Rules

- Extract stable UI and pure helpers before moving generation state.
- Keep schema summarization, asset-library normalization, and copy merging in `_lib`; `AppClient.tsx` should consume those results instead of rebuilding them inline.
- Keep workspace input-schema state in `_hooks/useWorkspaceInputSchemaState.ts`; `AppClient.tsx` should not derive promoted fields, asset field ids, upload lock reasons, or asset-pruning effects inline.
- Keep render grouping and preview tile mapping in `_lib`; `AppClient.tsx` should decide state transitions, not rebuild group summary objects inline.
- Keep job-to-render conversion, status polling projections, and recent-job reconciliation in `_lib`; route-local hooks should own render state, timers, and bounded network polling.
- Keep generation attachment ordering, derived input URLs, Kling element payloads, and multi-prompt payloads in `_lib`; `AppClient.tsx` should consume prepared inputs instead of deriving attachment URLs inline.
- Keep generation validation guards and `runGenerate` payload assembly in `_lib`; route-local hooks should own generation network orchestration while `AppClient.tsx` wires UI state.
- Keep composer mode inference, engine switching, multi-prompt derived state, voice-control derived state, and settings handlers in route-local hooks; `AppClient.tsx` should wire returned values into composer, settings bars, and generation runner props.
- Keep Omni image/reference/video inputs in the shared composer reference controls and recent-media availability helper. Its route-local Omni panel owns only provider-specific directives; preserve media compatibility and previous-interaction restrictions in the shared availability projection.
- Keep Luma Ray 3.2 Modify source video and single guide frame in the shared composer reference controls. The editor below Generate owns only timed keyframes; shared availability prevents adding a guide when keyframes exist, and the timeline prevents adding keyframes when a guide exists. Source excerpts remain with the shared composer and route upload hooks.
- Owned-generation operations (Luma Extend and Flux Draft Enhance) use a compact source control in the composer. Keep source qualification mounted when its dialog is closed; preserve account/operation isolation, explicit Draft preparation, and source revalidation. Never substitute a raw upload for the required owned-generation identity.
- Keep the composer and settings JSX in `_components/WorkspaceComposerSurface.tsx`; `AppClient.tsx` should not import `Composer`, `SettingsControls`, `CoreSettingsBar`, or Kling builder UI directly.
- Keep gallery action orchestration, guided sample navigation, and preview open/continue/refine/copy behavior in route-local hooks; `AppClient.tsx` should pass returned handlers into rails, cards, and preview surfaces.
- Keep preflight pricing, member-status refresh, wallet top-up modal state, and auth gate modal state in route-local hooks/components; `AppClient.tsx` should wire returned state into composer and generation runner props.
- Keep local pending-render and selected-preview preparation in `_lib`; `AppClient.tsx` should apply returned state objects and own timers.
- Keep accepted `runGenerate` response projection and immediate render/preview patches in `_lib`; `AppClient.tsx` should dispatch events and start polling.
- Keep generation polling projections and poll-delay decisions in `_lib`; `AppClient.tsx` should own `getJobStatus`, timers, and React setters.
- Keep video settings snapshot parsing and job media patch mapping in `_lib`; route-local hooks should wire those results into React state and own settings hydration requests.
- Keep measured framing matching in `workspace-derived-aspect-ratio.ts`: match only a supported mode ratio within 2%. `workspace-video-settings.ts` uses it for derived snapshots; `workspace-modify-source-defaults.ts` uses it for newly selected Modify sources. Saved generation snapshots remain authoritative; do not change original media dimensions or the general engine fallback to fix recreation. Apply new-source defaults through `useWorkspaceModifySourceDefaults.ts`, using the explicit asset mutation revision to distinguish imports/selections/excerpts from draft and full-generation restoration. Never reset an explicit choice on a signed-URL refresh or excerpt editor cancellation.
- Keep workspace request parsing and boot hydration decisions in `_lib`; route-local draft hooks should apply the resolved state and keep browser storage reads/writes out of `AppClient.tsx`.
- Keep route shell UI in `_components`; `AppClient.tsx` should render named surfaces instead of owning gallery cards, preview dock internals, boot skeleton composition, or runtime modal JSX inline.
- Keep asset-library selection, reference slot insertion, and Kling library asset mapping in `_lib`; route-local hooks should own bounded asset library state, upload orchestration, and network calls.
- Keep generation, polling, wallet, preflight, and upload behavior unchanged unless the task explicitly targets those flows.
- Keep browser storage keys and pending-render serialization backward compatible.
- Do not introduce a global state library until repeated state sharing across workspace surfaces justifies it.
- Use existing SWR hooks and `frontend/lib/api.ts` contracts before adding a new data layer.
- Keep dynamic imports for heavy browser-only panels and modals.

## Media Delivery

Read `docs/engineering/media-delivery.md` for media changes. Preserve thumbnail/preview/original roles: gallery cards should use existing preview/thumbnail fields, while download and reuse actions keep the original. Keep media lifecycle ownership in focused hooks/components and AppClient as the orchestrator. Reuse shared optimizer settings, preserve stable cover geometry, and include before/after evidence for initial-load changes; moving code alone is not a Core Web Vitals improvement.

## Checks

For small route-local extractions:

```bash
npm --prefix frontend run lint
cd frontend && ./node_modules/.bin/tsc --noEmit
```

For generation, polling, or persistence changes, also run:

```bash
pnpm run test:validate
```
