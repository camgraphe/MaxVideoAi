# LLM Working Guide

This guide is for Codex and other AI coding agents working on MaxVideoAI.

## Start Here

Read these files before changing architecture or route structure:

- `AGENTS.md`
- `docs/engineering/project-structure.md`
- `docs/engineering/page-architecture.md`
- `docs/engineering/media-delivery.md` when changing images, videos, posters, media repair scripts or model examples
- `docs/engineering/admin-routes.md` when touching admin pages
- `docs/engineering/refactor-roadmap.md`
- `docs/engineering/model-registry.md` when changing model identity, aliases, family membership, publication, replacement, or redirects
- `docs/engineering/mcp-client-experience.md` when changing MCP discovery, instruction ownership, skills, or client release checks
- `docs/engineering/mcp-integration-registry.md` when changing MCP integration identity, host evidence, publication, acquisition, installation, or store state
- `docs/engineering/mcp-client-experience.md` and the nested MCP/plugin `AGENTS.md` files when changing instructions, tool metadata, discovery or reconnection behavior
- `docs/engineering/pricing-engine.md` when changing provider cost inputs, commercial policy, billing quotes, displayed prices, estimators, JSON-LD offers, or pricing admin behavior

Then run the large-file audit when choosing a cleanup target:

```bash
npm run architecture:audit -- --min-lines 500
```

Use JSON when another tool or agent needs to rank candidates:

```bash
npm run architecture:audit -- --json --min-lines 500
```

For a focused task, inspect the nearest route-local `AGENTS.md` if one exists.

## Working Rules

- Treat `frontend/app` route files as orchestration files.
- Keep route-only code in route-local `_components` and `_lib` folders.
- Promote code to `frontend/components`, `frontend/lib`, or `frontend/server` only when reuse or boundary clarity is real.
- Preserve public URLs, localized slugs, metadata, canonical URLs, hreflang, and JSON-LD behavior during SEO page refactors.
- Do not introduce Zustand, TanStack Query, Redux, or another state library as part of a cleanup unless the task explicitly targets client state architecture.
- The current server-data client cache is SWR. Prefer standardizing existing SWR hooks before considering a data-layer migration.
- Author model policy only in `frontend/config/model-registry.json`, follow `docs/engineering/model-registry.md`, and run `pnpm model:registry:check` after any model policy change.
- Never edit `frontend/config/model-runtime.json`, `frontend/config/engine-catalog.json`, `frontend/config/model-roster.json`, or the roster files under `docs/` directly; they are generated projections.
- Author public-demo source identity only in `frontend/config/public-video-sources.json`. Do not hand-edit measured rendition entries or the generated browser projection. Follow `docs/engineering/media-delivery.md` and run `pnpm --prefix frontend run media:public-renditions:check` when a selected homepage video or rendition state changes.

## Server And Client Boundaries

- Default to Server Components in App Router routes.
- Add `'use client'` only for hooks, browser APIs, event handlers, or client-only libraries.
- Never import database access, secrets, Node APIs, or admin-only helpers into client files.
- Put privileged or database-backed logic in `frontend/server` or route handlers.
- Keep public-video playback policy in `frontend/lib/public-video-playback.ts`, React attempt state in `frontend/components/media/usePublicVideoPlayback.ts`, and rendition commands under `frontend/scripts`. Browser code may consume only the generated public projection, not the measured manifest or script helpers.
- Manual watch/comparison controls use `usePublicVideoControls.ts`; comparisons default to Original, watch to Auto. Gallery previews use `useExampleCardPlayback.ts` only for visible playback intent and prefer existing short previews. Keep original schema/action URLs and the critical poster separate from live playback sources.

## Refactor Order

For large pages, extract in this order:

1. Static copy, constants, and localization fallback maps.
2. Pure builders for metadata, schema, pricing, specs, and derived route data.
3. Self-contained sections into named components.
4. Client-only panels and browser storage helpers.
5. Shared components only after reuse is clear.

## Verification

Run focused checks after route or helper refactors:

```bash
npm --prefix frontend run lint
npm run lint:exposure
git diff --check
```

For public marketing/model pages, also smoke-test representative localized routes:

```txt
/models/seedance-2-0
/fr/modeles/seedance-2-0
/es/modelos/seedance-2-0
```

Before merge or PR, run a full build when feasible:

```bash
npm --prefix frontend run build
```

Before production delivery, follow `docs/deployment/github-vercel.md` and the root
AGENTS production policy, including `pnpm deployment:check`.

Intermediate pushes can proceed while CI runs. Use the focused suites in
`docs/engineering/ci-validation.md`; wait for the required `Quality CI` on the
latest candidate before merging. CI selects expensive coverage conservatively and
runs every lane nightly and on manual dispatch.

Frontend `prebuild` first validates the model registry, checks production Git provenance, and then runs the offline public-rendition coherence and critical-home coverage gate. This gate does not make network, storage or database calls; use the explicit rendition command and its documented review/HTTP activation sequence for operational changes.

## Current Architecture Notes

- The comparison detail route, jobs route, blog post route, examples route, admin users list, admin user detail, admin insights route, admin SEO routes, and billing route have route-local architecture contract tests.
- The workspace app now has many route-local hooks and shell modules, but `AppClient.tsx` is still a priority cleanup target because it owns a large prop surface.
- `BillingClient.tsx` and `LibraryPageClient.tsx` pass current contracts but remain good candidates for deeper controller/mutation splits.
- Before proposing a new architecture PR, run `npm run architecture:audit -- --min-lines 500` and use the roadmap to separate low-risk route splits from high-blast-radius provider/API work.
- Root-level browser screenshots and `.playwright-mcp/` files are local QA artifacts and should stay untracked.

## Workspace Boundaries

Keep these boundaries stable when continuing workspace cleanup:

- `frontend/app/(core)/(workspace)/app/AppClient.tsx` should remain the route-level orchestrator, not the owner of every prop transformation.
- `WorkspaceAppShell` owns route shell rendering.
- `WorkspaceRuntimeModals` owns shared modal wiring.
- `useWorkspaceEngineModeState` owns engine/mode orchestration.
- Explicit engine/mode navigation is applied once after draft hydration, including when the engine is already selected. The request parser retains the `media` handoff token so another gallery action reapplies the requested mode without locking subsequent manual choices. `tests/workspace-requested-workflow-dom.test.ts` covers same-model Extend/Modify navigation and source preparation.
- Every video model exposes supported Modify/Extend actions through runtime capabilities, including Gemini, Happy Horse and Flux 3. Unified Seedance, Kling Omni and Gemini keep Create inferred from its image/reference inputs, while explicit source workflows remain selected before a source arrives or after it is removed. Kling Omni Modify distinguishes legacy Reference from explicit Edit; 4K Reference/Edit use verified fal endpoints. Never add Kling Extend or infer direct 4K support. New operations require separate reviewed tariffs and remain unavailable for spending until those exist, equally for admins and ordinary users. Storyboard is a creation action, absent from Modify/Extend. Seedance 2.5 native Draft retains its separate quote and recovery flow in Create, Modify and Extend. `tests/workspace-source-workflow-coverage.test.ts` audits the entire public video catalog for mode entry and compatible controls without dropping supported optional references.
- `useWorkspaceSourceModeAssets` parks complete ready references and mode settings in bounded, account/model-scoped session records through `workspace-parked-source.ts`. Keep source slots private to Create/Modify/Extend/Reframe/Retake, preserve original excerpt identity and ranges, and apply storage commits before changing active assets. Shared reference edits remain authoritative when returning to another workflow. Uploads and active excerpt work must settle or be cancelled before leaving their context. Both mode handlers and manual engine switching use this owner; authenticated model review captures the departing context after its own persistence succeeds and before any prepared-setup setter. The picker scenario and its explicit settings stay authoritative; returning to Modify restores its parked source/settings, while a previous full Create recipe is restored through saved setups rather than silently overriding the displayed picker scenario. `tests/workspace-source-picker-lifecycle-dom.test.ts` and `tests/workspace-modify-source-defaults-dom.test.ts` cover these paths.
- `useWorkspaceComposerState` owns prompt/input field state.
- `useWorkspaceWalletPreflight` owns wallet balance preflight.
- Explicit video extension exposes only fields declared for `extend`, even for unified composers. `lib/video-source-workflow.ts` resolves the actual source field and upload state for Extend, Modify and Reframe; `lib/video-extension.ts` keeps its existing facade. The workspace pricing gate waits for that source before requesting a quote. Modify retains the existing unified composer and availability rules, including model-specific optional references. Shared composer presentation puts that source before optional references and explains the pending price without an alert. Core settings label generated duration and omit controls absent from the mode capabilities; fixed values are informational. Do not imply that every provider returns an assembled original plus continuation (see the Studio `extensionOutput` contract). This does not replace server duration/ownership validation or permit generation without a fresh quote. `tests/workspace-extend-*.test.ts` and `tests/workspace-pricing-lifecycle-dom.test.ts` cover this boundary.
- `useWorkspaceGenerationRunner` owns generation submission, accepted results, and polling.
- `useWorkspaceRenderState` polls the latest render snapshot on a stable interval, with at most one outstanding request per job. Status/feed updates must not restart that interval. Completed jobs already in history must not be reinserted into local renders. The video rail keeps a single chronological order across active and historical groups; `tests/workspace-render-polling-behavior.test.ts` and `tests/gallery-rail-order-behavior.test.ts` cover these transitions.
- `GalleryRail` keeps both image and video cards in chronological order across local completion and history handoff. Show pagination placeholders only while the requested SWR page is missing; background revalidation of loaded pages must not add cards or change rail geometry. Image generation refreshes history every three seconds while pending, even for a single render. `tests/gallery-rail-loading-behavior.test.ts`, `tests/gallery-rail-order-behavior.test.ts` and `tests/gallery-rail-loading-browser.test.ts` cover these transitions, including mobile Chromium/WebKit geometry.
- `useWorkspaceAssetLibrary`, `useWorkspaceReferenceAssets`, and `useWorkspaceKlingElementAssets` own their specific asset concerns.
- Shared `Composer` retains quote eligibility, currency formatting and Generate disabling. `ComposerModeSwitch` owns mode button presentation for both densities, forwarding the existing mode callback; mode availability and transitions remain with the callers. `ComposerGenerationQuote` owns only the workspace quote/status presentation inside the action: its localized, accessibility-hidden sizing labels keep toolbar geometry stable while the current quote or truthful status remains in an exposed polite live region. The default composer presentation and video/image pricing callers retain their existing contracts. `tests/composer-quote-layout-browser.test.ts` checks the real shared composer and CSS across asynchronous quote states; it does not replace smoke checks of the route-specific pricing readers.

## Image composer state

`app/image/_hooks/useImageComposerValues.ts` owns the initial composer values and
stable React setters. Schema-derived controls/default resets remain in
`useImageSettingsFields`, and account-scoped reads/debounced lifecycle writes
remain in `useImageComposerPersistence`. New fields must survive both snapshot
hydration and the writer; the DOM lifecycle tests exercise that round trip.

`src/server/images/image-generation-normalization.ts` owns schema-based output
format, quality, background and style normalization, including transparent PNG
validation. The image execution orchestrator delegates these controls before
pricing and wallet reservation. Preserve typed errors, engine response identity
and caller-owned defaults when changing this boundary.
