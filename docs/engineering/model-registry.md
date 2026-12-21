# Model Registry Guide

`frontend/config/model-registry.json` is the only authored source for model identity, authoritative marketing label, aliases, family, category, lifecycle, successor, publication, replacement, and model-shaped tombstones.

Editorial recommendation preference is separate: `frontend/config/agent-model-editorial-policy.json` records exact reviewed engine IDs, reference/alternative/on_request levels, rationale, provenance and review date. It cannot publish a model, create identity, certify execution or establish a measured quality score. `src/server/agent-api/model-editorial-policy.ts` validates entries against this registry; a new version is unreviewed until explicitly added. Current reference entries have strong recommendation weight after explicit user choices and factual requirements. Pika is archived on MaxVideoAI as of the 12 November 2026 registry alignment. Its earlier on-request editorial record is historical and cannot override lifecycle/publication closure; current discovery, comparisons, prices and execution exclude it. Historical jobs and the localized archive page retain their original identity. A review older than the configured 90 days stops boosting ranking. Update version/date/provenance when re-reviewing; tests cover freshness, exact-version scope and exclusion/eligibility. Studio projects compact facts into its catalog and full facts into model details; MCP uses the same policy for details and recommendations. An exact entry can supply its own version, review date and provenance when a launch adds a preference outside the shared review. Image workspace recommendations use `workspaceSelection.image` for text-to-image and reference edits.

The following files are generated projections and must not be edited directly:

- `frontend/config/model-runtime.json`
- `frontend/config/engine-catalog.json`
- `frontend/config/model-roster.json`
- `docs/model-roster.json`
- `docs/model-roster.csv`

`pnpm model:registry:check` validates the authored registry and then compares every generated projection exactly: runtime JSON, engine catalog, frontend roster, docs roster JSON, and docs roster CSV. Check mode is read-only; it never regenerates files or changes timestamps.

The browser-safe runtime projection omits the replacement graph. A retired replacement identity contains only an optional flattened `publicTargetId` for the final active model; active models need no extra field and resolve to themselves. Public-slug resolution uses that flattened target so middleware can send `/fr/models/*` and `/es/models/*` compatibility paths directly to the localized active canonical slug. Engine/input aliases still resolve to their original canonical product ID.

Lifecycle successors are separate from retirement replacements. `legacy` and `deep_legacy` records may point directly to a same-category `current` model with `successorId`; generated projections derive `successorSlug` from that canonical target. A successor never changes engine-input ownership, public-slug resolution, redirects, or `publicTargetId`.

## Change lifecycle

- `current`: recommended by default.
- `legacy`: still executable and public according to its publication fields, but not recommended by default.
- `deep_legacy`: may keep its historical model page, examples, and comparison identity, but must disable app publication, pricing publication, and current-example membership.
- `retired`: fully unpublished and governed by the existing direct `replacement` contract.

Always author `successorId` explicitly, using `null` when there is no successor. Do not infer lifecycle from engine definitions or author `successorSlug`; the runtime, engine catalog, and rosters derive those fields from the registry.

## Add a model

1. Add the provider/execution definition with its canonical `id` only. Keep provider-specific IDs in the adapter or mode definition.
2. Add one registry entry with canonical slug, family, category, empty alias arrays, and every publication field set explicitly.
3. Add `content/models/{en,fr,es}/{slug}.json` before publishing the model page. Review all
   three strict top-level `decision` blocks before publication, including the localized copy and
   hrefs, and verify that every `decision.modelSlug` exactly matches the new canonical slug.
4. Run `pnpm model:registry:generate`, `pnpm engine:catalog`, and `pnpm model:generate:write` to refresh the generated projections.
5. Run `pnpm model:registry:check` and the focused model/page tests.

For a newly published model page in an examples family, verify that admin Gallery
lists its `examples-<model-slug>` collection. The registry and route do not create
database playlists. After deployment, an admin must explicitly create missing
model collections in the gallery selector, then review their media order before
adopting Manual or Featured + Automatic curation. Creating an empty collection
does not replace the route's existing editorial media; saving a managed curation
does, so preview its effective gallery before saving.

When a model becomes visible in a family gallery, review the family introduction, examples guidance and FAQ in `frontend/lib/examples/modelLandingData.{en,fr,es}.ts` as part of the same launch. Registry-derived model links do not update authored prose. Keep the gallery's existing canonical owner and metadata unless a separate SEO change is intended; distinguish different models grouped in one gallery. Route-local onward links live in `examples/_lib/examples-page-copy.ts` and must use the existing localized model/comparison href builders. Link to the example detail page for its settings, current price estimate and recreation action; distinguish any recorded historical cost from the current quote, which remains owned by the workspace. Verify the new comparison destinations and FAQ/JSON-LD consistency in all three locales. `tests/examples-family-journeys.test.ts` covers the Veo/Omni and Hailuo/H3 entry paths.

`pnpm model:setup -- --from <source-slug> --slug <target-slug> --name "<Marketing Name>" --family <family-id>` can scaffold the localized content, provider/execution stub, registry entry skeleton, and optional presentation-only family stub.
The scaffold retargets `decision.modelSlug`, but its generated English, French, and Spanish
decision content still requires the manual review in the checklist above before publication.

## Launch comparisons for a new video model

Choose a few distinct production questions, such as a version upgrade, a different
shot control workflow or a delivery format. Check demand for established pages
separately. A new pair can be useful before Search Console has data for it.

The video packet from `pnpm model:setup` includes the following review. After
regenerating projections, run `pnpm model:comparisons --model <canonical-slug>`.
The registry check summarizes coverage offline. The plan prefers existing eligible
pairs, then ordered `suggestedOpponentIds`, featured pairs and family rank. Review
one version in the same family where applicable and one current competitor. Check
the actual version lineage, especially in families with multiple product lines.
Use demand on the active versions to set editorial order. A proposal does not
publish a pair or change a legacy URL. A missing sibling is normal for a new family.

For a separate read-only media check, supply a read-only DATABASE_URL and the same
MARKETING_MEDIA_ENABLED setting as the public reader. Run
`pnpm --silent model:comparisons --model <slug> --public-videos --json` or repeat
`--pair <canonical-pair-slug>` instead of `--model`. Keep that output local.
Configured selections are unverified until this check. Review the watch links and
source inputs. The page selector checks the two distinct public originals, model
identities, recorded text and multi-shot instructions. A match does not establish
identical reference files or settings. Review those separately and label differences.
If a take is missing, plan only the missing side using the approved original prompt
and compatible settings. Leave generation and private publication for explicit approval.

After playback and rights review, add only the two public video IDs and prompt hash
to `frontend/config/compare-same-prompt.json`, then rerun the public check. Confirm
the anchor, both players and the two watch links in each locale. Withdrawn or
changed sources must disappear. The legacy scoreboard flag suppresses the older
automatic showdowns and is independent of these verified selections. Review
Web and Google AI results per URL after 28 full days and Bing citations over a
separate full reporting window. Keep launch cohorts separate from older pages.

1. Publish only reviewed pairs through `publication.compare`. Either endpoint can
   own the pair. Both endpoints must be public and eligible. Regenerate and check
   the registry projections. Leave unreviewed variants closed.
2. Use the canonical sorted slug once in `content/comparisons`. Review the title,
   description, decision and FAQ against actual settings in each language.
   Use `scoreboardOnlyComparisons` until there are verified paired examples.
   A gallery of independent clips is never proof of a shared prompt.
3. Set hub order in `compare-hub.json`. Cinematic model pages can show up to two
   additional featured current pairs, excluding links already present. Preserve
   previous version links. Add deliberate upgrade paths to `relatedComparisons`
   and update selected comparisons in `llms-text.ts` when appropriate.
   Without curated links the comparison route selects published neighbors sharing
   a model, filtered by locale. Check the actual hub, model and comparison HTML.
4. Use the benchmark key specifications for source URLs. Check the final
   destination for version drift. The visible sources and WebPage citations use
   the same vetted external documents. A model profile identifies the subject.
   Editorial assessments and third-party measurements must remain distinguishable.
5. Run `tests/comparison-discovery.test.ts`, the comparison SEO and inventory
   contracts and `pnpm --prefix frontend run seo:check`. Check the analytics
   allowlist for a newly selectable ID. Inspect canonical URLs, alternates,
   robots, sitemap, inverse redirects and links in each language. Compare
   query-to-page distributions before and after the launch. Multiple ranking
   URLs alone do not justify a redirect or deindexing.

## Preserve accumulated discovery when launching a successor

A new model is not an instruction to replace the existing family's search intent.
Before changing lifecycle or family copy, compare the affected public URLs and
version-specific queries with the latest dated GSC exports. Preserve useful
historical prompts, examples, model labels, canonical URLs and native links unless
the registry explicitly changes their publication/retirement policy. Keep current
recommendations distinct from historical access; never relabel an old video as a
new model or transfer its settings and claims to a successor.

For the touched family, inspect initial HTML in EN/FR/ES: the new model and the
still-published historical versions must remain reachable, valid pagination keeps
its own canonical and localized hrefs, and eligible comparison-directory links
exist without a click. Run the catalogue/comparison SSR, gallery pagination and
family-journey contracts alongside registry checks. Keep each public video's real
prompt excerpt associated with its original model and native watch link; localized
model captions are not prompt substitutes. Run the prompt-starter, gallery-opening
and prompt-layout browser contracts, including narrow cards with current price
labels, so a successor launch preserves both prompt access and model identity.
Keep family headings stable across launches and use the existing compact version
navigation below the gallery. It intersects registry publication with real
prompt-bearing membership across the full catalogue; older versions must not
disappear merely because they move beyond the first 24 cards. Current/earlier
groups follow `publication.examples.current`, never generation availability or a
fallback to the first two models. When an unversioned engine upgrades in place,
preserve the stored `engine_label` in API cards, galleries, watch pages, JSON-LD
and compact version samples; a recorded older numeric version also stays in the
earlier-version group. Current catalog labels describe generation choices, not
the provenance of already-created media. Archive old benchmark rows separately
under `historicalScores` with `modelVersion`; current score readers must not
inherit them. Verify both a new published model without an
example and a historical example beyond page one with
`tests/examples-version-continuity.test.ts` and
`tests/examples-catalog-pagination-postgres.test.ts`. Update version-specific
advice when new evidence warrants it; do not generate capability claims from a
model name or transfer older claims automatically to a successor.
After the Git-backed release
is READY, run `pnpm seo:public:check`; the daily Public SEO workflow catches live
drift between releases. See [CI ownership](ci-validation.md#public-seo).

Measure query/page cohorts on complete comparable GSC windows after recrawl.
Separate impressions, average position and CTR; a launch or technical fix alone
does not establish the cause of a traffic change. Add useful proof to existing
pages before creating overlapping pages for keyword variants.

## Add a presentation-only model page

Use `presentationOnly: true` only for a factual public model identity whose
provider execution contract is not yet available. This is a route state, not a
hidden engine.

A presentation-only entry must:

- publish only the model page with `indexable: false`
- keep app, pricing, examples, comparison, and sitemap publication disabled
- have no ranks, variant labels, comparison relationships, replacement, or
  executable aliases
- stay absent from raw engine definitions and `engine-catalog.json`
- use a dedicated `prelaunch` template and localized content that contains no
  generation or pricing destination

The validator rejects any presentation-only entry that enables an executable
or discovery surface. Its public slug resolves for the canonical page, but it
is deliberately absent from engine-input resolution. Promote it only in the
same reviewed change that adds a factual raw engine and removes
`presentationOnly`; keep public execution surfaces disabled until their
separate launch gates pass.

## Rename a public slug

Keep the old slug in `aliases.publicSlugs`, change `slug`, regenerate the projections, and verify the generated English, French, and Spanish 301 matrix. Never replace an old slug with a hand-authored redirect in Next.js config, middleware, or a route.

## Retire a model

Set `replacement` to the canonical ID of the active destination model. A replacement entry is a retained URL identity, not a published model: turn off every publication surface, clear comparison relationships and publication ranks/variant labels, and keep its canonical slug plus all historical public aliases in the entry. The replacement target must be `current`, publish a model page, and cannot itself have a replacement. Chains, cycles, missing targets, and source collisions fail validation.

An engine-catalog row remains mandatory for every `current`, `legacy`, and
`deep_legacy` identity. Only a fully unpublished `retired` replacement may omit
that executable owner. Every `retired` identity must author a non-empty
marketing `label` in the registry, whether or not its engine-catalog row still
exists. Document validation enforces this identity contract before repository
catalog checks. The label remains optional for non-retired identities. Do not
use or loosen `presentationOnly` for retirement: that contract remains a
public noindex prelaunch route with no replacement.

The runtime projection carries the authoritative label together with the
canonical ID, slug, category, lifecycle, and flattened `publicTargetId`; it
does not recreate provider capabilities, endpoints, prices, or public URLs.

The Next.js redirect projection sends both the retired canonical slug and all of its historical public aliases directly to the replacement's canonical localized slug in English, French, and Spanish. The middleware applies the same flattened destination to wrong-English localized compatibility paths such as `/fr/models/*` and `/es/models/*`, including dotted historical aliases, while preserving the query string. Every generated rule is an explicit HTTP 301 and is one hop. Use a registry tombstone with `destination: "models-index"` only when the final destination is the localized catalogue. A tombstone is for a retired model-shaped URL, not a general redirect.

## Seedance 2.6 release sequence

[The local launch guide](../model-launch/seedance-2-6/README.md) covers the standard-only and combined registry projections, offline checks, and authenticated Camgraph handoff. The local authoring command writes only the two publication policies and rebuilds generated projections. Provider enablement, real media review, curation and deployment are separate actions.

## Change publication

Change only the registry `publication` object. Do not add surface overrides to engine modules, family configs, pricing code, sitemap code, middleware, or route files. Regenerate projections and run `pnpm model:registry:check` so content and cross-surface invariants are validated.

`publication.model.published` controls whether the model route renders. `publication.model.indexable` controls robots metadata, and `publication.sitemap.published` controls sitemap inclusion. A published model may intentionally be noindex and absent from the sitemap; it must still render. An unpublished model returns the hidden/not-found route decision.

## Provider identifiers

Provider IDs stay in provider adapters and mode definitions. Do not add them to registry aliases merely to make provider routing work. Registry `aliases.internal` are historical MaxVideoAI engine/app inputs; `aliases.publicSlugs` are historical public URL slugs, and the two namespaces may intentionally resolve the same token differently.

## Publish Or Replace Example Media

Follow `docs/engineering/media-delivery.md` when adding an example or replacing a model's hero media. Resolve canonical model identity from this registry and use the shared media presentation/optimizer contracts; public-video `assetId`, role and rendition profile are media-delivery identities and must not be added here as aliases or publication policy.

Verify the durable original, actual poster response, representative playback and localized links, then run `pnpm model:launch-assets:check` alongside the applicable registry checks. If the source becomes one of `HERO_VIDEO_ORDER`'s selected homepage videos, also register the source, prepare, review, publish, HTTP-check and activate its profiles, then run `pnpm --prefix frontend run media:public-renditions:check`. A model-page or historical example that is not a selected critical homepage hero may continue to use its exact original until it is prepared. The launch-asset check, rendition coverage check and browser/Core Web Vitals rollout evidence certify different contracts.

## Required commands

Run these commands after an authored registry change:

```bash
pnpm model:registry:generate
pnpm engine:catalog
pnpm model:generate:write
pnpm model:registry:check
```

Commit the authored registry change and every refreshed generated projection together. If `pnpm model:registry:check` reports drift, regenerate instead of editing a projection by hand.

### Workspace quote input coverage

When publishing new output resolutions, check both the engine runtime schema and the bounded request vocabulary in `frontend/app/api/preflight/_lib/preflight-request.ts`. A workspace option can otherwise be rejected before model validation and pricing (as happened with Omni 360p and H3 Max 480P). Keep model-specific resolution validation downstream; do not accept arbitrary resolution strings. Keep the Resolution type aligned instead of casting unsupported literals into it. The catalog-wide preflight test guards every declared output resolution. Exercise the configured quote path and rejection of an unknown resolution value in `tests/preflight-media-pricing.test.ts`, then smoke-test example recreation through the displayed current quote. This does not change pricing rules or authorize a paid generation.

## Generation closure and archive pages

`frontend/lib/model-generation-policy.ts` resolves historical input identity without following public-route replacement redirects. Generate (including trusted submissions) and preflight reject archived models before settings, billing, or provider calls. MCP uses its existing registry publication and lifecycle gates, including revalidation of pending quotes at confirmation. Preserve provider mappings for polling and accepted-job retries.

The main workspace keeps saved historical capabilities and asks for an explicit model choice; Studio returns no executable capability for an archived model instead of borrowing its first available model. Never rewrite saved jobs or media identities to the alternative. Historical watch pages retain their prompt and original model identity, omit same-model recreation, and offer current executable alternatives with explicit model and settings in each handoff.

A `deep_legacy` model may supply an explicit localized `archive` object in every model-content locale. The model route then renders `ModelArchivePage` with WebPage metadata, current published alternatives, library and canonical family-example links, without a Product offer or generation CTA. Archive content has no English fallback. Optional external source attribution is an authored strict HTTPS `source: {label, href}` object in each locale; do not hardcode a provider announcement into the generic renderer. Historical comparison URLs remain published; executable discovery and generation controls exclude archives.

See [the Sora sunset audit](sora-sunset-audit-2026-09-21.md) for the September 2026 retirement and verification scope.

### Archive discovery boundaries

A published historical route is not a recommendation. Family `currentModelSlugs` must preserve an empty registry projection; never fall back to all published members. Families with no current examples remain routable/indexable but leave navigation. Example filters use discoverable families, adding an explicitly selected historical family only on its own archive route.

`frontend/lib/examples/discovery.ts` derives eligible example identities and their input/provider aliases from the registry. The public hub applies that allowlist in the playlist SQL query before its limit; local review snapshots apply the same policy before sorting/pagination. Dedicated family/model playlists and watch pages retain historical media. Homepage fallback cards use the same discovery policy. Homepage engine/provider availability counts use app publication; authored provider cards must not name an archived model merely because another active model shares its provider. Do not delete playlist membership, media or historical URLs to change promotion.

`tests/sora-discovery.test.ts` and `tests/sora-discovery-postgres.test.ts` cover navigation, empty-current families, archive selection, fallback/provider cards, localized alternatives, SQL limits and preserved historical readers. See [the published-baseline reconciliation](../operations/studio-published-baseline-validation-2026-10-04.md) for source provenance and release verification boundaries.
