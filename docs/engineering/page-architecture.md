# Page Architecture Guide

This guide defines the target architecture for large Next.js pages in MaxVideoAI.

For the opt-in image/video model compositions and new-model onboarding, see
[Cinematic model pages](./cinematic-model-pages.md). Legacy models retain their
existing layout until explicitly opted in.

## Target Responsibility Split

A page should answer four questions:

1. Who can view this route?
2. Which canonical route/data does it represent?
3. Which data does the route need?
4. Which sections make up the rendered page?

Everything else should usually live outside `page.tsx`.

### Marketing style ownership

The home, model-detail and comparison-detail pages import their own `marketing-home.css`, `marketing-models.css` and `marketing-compare.css`. The localized `tools/layout.tsx` statically imports `marketing-tools.css` for the tool hub and all tool detail pages. The English entry at `frontend/app/tools/layout.tsx` must compose that same `ToolsLayout` inside its marketing layout: default-language routes do not automatically traverse the localized route tree. Keep these imports out of the shared marketing layout so unrelated routes do not download these stylesheets. Route CSS stays available during server rendering; do not move it into an effect or client-only loader. Shared marketing styling stays in the layout. Moving an import must preserve the cascade and be checked on direct loads and client navigation, including mobile; `tests/marketing-route-styles-contract.test.ts` locks both route entries and the ownership boundary.

`McpPageView` and `IntegrationPageView` synchronously import `marketing-mcp.css`;
English and localized entries reuse these same server views. The shared layout
retains `marketing-navigation.css`, including the MCP badge used on every page.
MCP selectors overlap the shared typography and container rules, so changes to
this ownership also require computed-style and visual parity on direct loads and
SPA navigation, including returning to an unrelated page with retained CSS.
The shared redesign sheet owns container width, heading letter spacing and the
generic h1/h2 line heights. MCP must not redeclare these previously overridden
values: its route sheet can arrive last during SPA navigation. More specific
proof and caption typography remains owned by MCP;
`tests/marketing-mcp-cascade-browser.test.ts` checks both stylesheet orders.

Blog Markdown prose belongs to `blog/blog-prose.css`, imported synchronously by
the localized `blog/[slug]/layout.tsx`. The English article layout composes that
same owner; the blog index does not import it. Keep this sheet as ordinary
`.blog-prose` rules with `@apply`: `globals.css` owns the Tailwind reset and utility
bundle. An isolated `@layer components` needs a corresponding Tailwind directive,
and adding the three global directives here duplicates the site bundle. Preserve
the existing selectors and declarations when changing this boundary, including
the separate `not-prose` exclusions in typography rules and the explicit native
media rules. The newer editorial reader keeps its own `editorial-article.css`.
The 2026-10-09 real PostCSS comparison reduced the unminified blog sheet from
302,911 to 20,603 bytes, retaining all 118 article rules and identical global CSS.
`tests/blog-prose-styles.test.ts` rejects unscoped output and keeps this compiled
sheet below 24 KiB; `tests/blog-prose-cascade-browser.test.ts` checks both shared
stylesheet orders and retained article CSS at mobile and desktop widths. These
byte and cascade checks do not establish field Core Web Vitals gains.
Current rendered Markdown articles have no descendants with utility classes.
If that markup contract changes, recheck equal-specificity font/size utilities:
the article sheet can arrive after the global utilities during navigation, so
the old duplicate bundle's utility ordering is not a contract for future markup.

### Optional Markdown article walkthrough

Markdown frontmatter may provide `topic`, `lead` and `walkthrough` for a practical
article. These fields own visible editorial copy only: existing `title`,
`description`, `image`, canonical and hreflang continue to own search/share
metadata. `blog-post-view.tsx` composes the server `BlogWalkthrough` outside
`.blog-prose` and replaces the decorative hero only when a walkthrough exists.
Articles without these fields keep their existing presentation. Authored media
must have visible captions and alt text; links expose the full reference image.
Use the shared `PublicVideoPlayer` (manual play, `preload="none"`) and reserved
16:9 geometry, not a separate player or autoplay. A walkthrough is an explanatory
sequence, not evidence of a controlled benchmark; distinguish recorded prompts
from suggested prompts in the authored article.

The consistency article (`how-to-create-consistent-ai-characters`) uses the
route-local `_components/character-guide` view. Its localized MDX owns the SEO
fields, saved-look images and troubleshooting copy. The server view combines
these with the three localized tutorials and the normal byline. Keep the same
English audio in all locales. Each spoken film in `public/assets/blog/sol` has
English captions and matching French and Latin American Spanish subtitle cues.
The two silent comparisons use paired frames from a single video so both halves
stay in sync. Model filters describe the specific Create mode linked in each row.

### Platform acquisition pages and budget articles

`higgsfield-alternative` and `openart-alternative` keep localized offer copy,
dated public evidence, schema builders and visual sections in their own route
folders. Keep Web subscriptions, external assistant access and developer API
billing distinct; a missing public price is not a zero price. Each claim should
link to its applicable official source. `PlatformComparisonLinks` provides
shared, localized navigation between the comparisons and their supporting guides.
These are MaxVideoAI acquisition pages: primary and contextual actions stay on
MaxVideoAI. Competitor URLs remain verifiable source citations, not promotional
calls to try another service. Lead with the supported customer benefit; keep
material purchase conditions alongside the claim and consolidate repeated caveats
in the methodology/FAQ. Maintain visible-copy and structured-data parity.

The canonical blog slugs `compare-ai-video-platforms` and
`ai-video-project-cost` opt into the scoped acquisition shell in
`blog-post-view.tsx`. Their MDX frontmatter still owns the title, canonical,
hreflang and Article schema; their route-local server components own the rich
guide and static budget table. Only the attempt selector is a Client Component.
Other articles retain their existing presentation. Register translated slugs in
`frontend/config/blog-slugs.ts` for the browser language selector as well as MDX.
The existing Compare navigation exposes a separate platform section. Its blog
destination uses `localizeMarketingNavHref` before the localized Link, since
dynamic blog slugs are not translated by the route compiler. Footer and Pricing
use the same underlying locale-path resolver for their guide and budget links.

`frontend/lib/marketing/project-cost-example.ts` owns the dated editorial
scenario reused by the Higgsfield page and both articles. It is arithmetic from
one published tariff, not a live quote, a production receipt or a cross-platform
price benchmark. Changing the model, settings or price requires rechecking the
public tariff and updating its verification date. Keep the first payment,
consumed media balance and remaining balance visibly separate.

Discovery checks live in `competitive-acquisition-discovery.test.ts`,
`higgsfield-alternative-discovery.test.ts` and
`openart-alternative-content.test.ts`; bounded CTA attribution is checked in
`analytics-page-privacy.test.ts`. Public routes must also be connected to locale
routing, safe-query handling and explicit crawler policy. New content must not
open private app routes to crawlers or analytics URLs.

## Server Page Pattern

Use this for marketing, SEO, model, comparison, docs, examples, legal, and admin server pages.

```tsx
export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  return buildFeatureMetadata(params);
}

export default async function Page(props: PageProps) {
  const params = await props.params;
  const model = await resolveFeaturePageData(params);

  if (!model) {
    notFound();
  }

  return <FeaturePageShell model={model} />;
}
```

Move these out of `page.tsx` when they grow:

- JSON-LD builders
- SEO title/description mapping
- pricing/spec calculations
- localized label maps
- repeated JSX sections
- example/gallery transformation
- comparison/scoring helpers

## Client Page Pattern

Use this for dashboard, workspace, app, billing, login, settings, and library pages.

Prefer:

```tsx
export default function DashboardPage() {
  const dashboard = useDashboardPage();

  return (
    <DashboardShell>
      <CreateHero {...dashboard.createHero} />
      <InProgressPanel {...dashboard.inProgress} />
      <RecentGrid {...dashboard.recent} />
    </DashboardShell>
  );
}
```

Extract client pages in this order:

1. constants and copy defaults
2. browser storage helpers
3. data/state hooks
4. self-contained panels/cards
5. heavy optional UI with `next/dynamic`

### Image gallery settings hydration

`app/image/_hooks/useImageGallerySelection.ts` owns gallery selection defaults and
the asynchronous job settings lookup. Each selection replaces and aborts the
previous lookup. Check request identity after JSON parsing as well as abort state;
an already received response can finish parsing after a newer selection. Account
changes and unmount invalidate the active request in layout cleanup.

`ImageWorkspace.tsx` wraps composer user actions with `guardComposerActions`,
including settings, reference insertion/removal, character references, starter
selection and generation submission. These actions cancel pending gallery
hydration before changing the form. Keep internal setters used by selection
defaults, snapshot application, persistence and schema normalization unwrapped:
an effect watching all composer state would cancel valid hydration itself.
`tests/image-gallery-selection-dom.test.ts` exercises real React lifecycle and
delayed transport responses; `tests/image-workspace-split-contract.test.ts` keeps
the user-action wiring at the route boundary.

## Data Builder Pattern

When a route has many derived props, create a builder:

```txt
_lib/
  build-model-page-data.ts
```

The builder should return plain data. It should not return JSX.

This makes the route easier to inspect and makes unit testing possible.

## Section Component Pattern

Large JSX blocks should become named components with narrow props:

```tsx
export function ModelPricingSection({ pricing, labels }: ModelPricingSectionProps) {
  return <section>{/* rendering only */}</section>;
}
```

Avoid passing the entire dictionary or entire engine object unless the section truly needs it.

## JSON-LD Pattern

MaxVideoAI's organization identity and profiles belong in `frontend/lib/seo/site-organization-schema.ts`.
Both `LocaleRuntime` and the shared `AppRuntime` render its shared builder; retain `/#organization`
when adding a profile, and keep profile-only schema changes independent of visible social links.

Core and direct public watch pages use the same server `app/_components/AppRuntime.tsx`
under the existing HTML root. Core calls it without a namespace selection and keeps full
messages; `(public-watch)/layout.tsx` selects the existing `nav`/`footer` namespaces.
The runtime selects valid cookies in `mvid_locale`, then `NEXT_LOCALE`, then default
order through the pure `resolveCookieLocale` selector and filters both the
dictionary and its English fallback before the client
provider. If the resolver shares its EN dictionary/fallback object, keep that identity
after selection. `LocaleRuntime` has separate public locale/fallback semantics and
must not substitute for this runtime.

The shared runtime retains the existing provider/effect order, app styles, Geist font,
analytics, consent and organization/WebSite schemas. Both sibling layouts re-export
metadata/viewport from `app/_lib/app-runtime-metadata.ts`; neither imports the other's
layout. Only `video/**` lives in `(public-watch)`, preserving `/video/[id]` URLs and
the unchanged marketing auth snapshot, reader copy, data, redirects and SEO owners.
Group transitions remount these lower layouts. The runtime behavior and remount tests
cover dictionary props, fallback, effect cleanup, cache and theme; production browser
navigation and comparable loading measurements remain required for performance work.

The direct watch reader uses that same cookie selector per request, outside its
shared public data/quote and SEO builders. Its UI and related-gallery links follow
the active preference; the prompt, editorial text, canonical URL and JSON-LD stay
shared. Localize model/comparison and breadcrumb destinations at presentation with
the browser-safe `localizeMarketingPathname` mapping. Complete comparison links use
`localizeMarketingHref` to retain their exact query (including selected-model
`order`) and fragment. Neither adds the `lang` command used for deliberate language
switches. Studio retains its explicit locale handoff;
the direct App action retains its existing cookie-based handoff. Never infer a
watch locale from `from` or cache a visitor's cookies in the public video DTO.
The marketing language control also displays that runtime preference on `/video`
and its child paths; ordinary marketing URLs retain their URL-authoritative
language indicator and switching behavior.

Build schema payloads in pure helpers, then render them at the route/shell level:

```tsx
const schemas = buildModelSchemas(modelPageData);

return schemas.map((schema, index) => (
  <script
    key={index}
    type="application/ld+json"
    dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
  />
));
```

Keep serialization centralized to avoid inconsistent escaping.

## Pay-as-you-go Route Content

The localized Pay-as-you-go route keeps authored copy strict and runtime pricing derived:

```text
locale -> strict route content -> runtime page-data builder -> focused sections
                         \-> metadata / JSON-LD / showcase copy
```

`_content/{en,fr,es}.ts` owns the complete exact-locale editorial documents. The page-data
builder owns pricing-hub projection, row selection, price fallback formatting, runtime links,
hero quote preparation, and example costs. Route components render those projections; they do
not select locales or calculate prices. Metadata, JSON-LD, and showcase helpers receive their
authored projections explicitly.

## Localized Comparison Content

Enriched comparison editorial content, including slug-specific metadata, is owned by
`content/comparisons/<canonical-slug>.json`. Each document contains one `slug` plus complete
`en`, `fr`, and `es` projections. Keep those locale projections structurally aligned and edit
them together; do not add locale-specific TypeScript maps, an English fallback, a generated
registry, or direct JSON imports in routes.

Routes and metadata builders consume document-backed content through:

```ts
getComparePageOverride(locale, canonicalSlug)
```

The optional `pricingCreditLink` belongs to each document's three locale
projections. Its href is restricted to `/pay-as-you-go-ai-video-generator`;
the renderer localizes it and places it beside the existing pricing link.
Keep this navigation in the pricing footer instead of adding another explanation
paragraph or a separate callout.

The optional `decisionSummary` is a visible opening answer capped at 240 characters.
`decisionLinks` adds at most two contextual public links beside that answer; it follows
the same locale and route validation as `primaryLinks`. Keep longer context in the
existing disclosure. Author all three locales together and prefer their canonical
localized destinations for contextual links.

Comparison price scenarios belong in route-local `compare-pricing-scenarios.ts`.
Choose an admitted text-to-video duration from mode capabilities, prefer a duration
shared by the pair, and quote through `computeCurrentPublicSnapshot` with explicit
mode, resolution, aspect and audio. Project the exact video total and per-second
rate without a catalogue fallback. Avoid initializing the complete tariff audit
coverage on the request path; the public quote API remains a parity check in tests.

Examples pagination keeps its path and page number in the canonical, Open Graph URL
and every hreflang alternate. The route-local `examples-pagination-seo.ts` owns
strict decimal page parsing and the distinction between the default series and
sort/filter variants. Localize the base path before appending the page query.
Page 1 and invalid values redirect to a normalized destination; out-of-range
requests retain the existing last-page redirect. Normalize legacy `engine` links
to their family before discarding invalid query values. Preserve intentional
`public_noindex` families. Pagination hrefs are already localized strings because
the shared navigation renderer uses `next/link`, not the locale-aware wrapper.

The model catalogue exposes scope navigation and a text-only server directory in
`ModelsCatalogDirectory.tsx`, using the same price-free selection as the hero.
Keep all admitted catalogue model links available without clicking tabs or scrolling,
including image models and separately labelled legacy versions. Do not expand the
interactive six-card initial batch, fetch extra media, or wait for current prices
to render these links. Deep archives remain accessible through their existing
family/history routes, not current-model promotion. Tests in
`examples-pagination-seo`, `examples-price-streaming`, `examples-family-metadata`
and `models-catalog-streaming` cover these boundaries.

The comparison hub's directory includes every published, locale-indexable pair
among its available, limited and waitlist engines. Executable selectors keep their
own narrower availability policy; archives retain their separate historical routes.
Render all directory anchors in the initial HTML, with the first 24 outside a native
`details` disclosure and the remainder inside it. Search can filter the list after
hydration, but discovery must never depend on a load-more handler. Keep prefetch off
and the directory free of media. `comparisons-directory-discovery.test.ts` exercises
the actual component, localized links and publication selection.

LTX and Seedance gallery prompt shortcuts use only examples already present on the
current first SSR page, after its four opening cards. Select distinct exact versions
and project bounded source prompt excerpts on the server; localized card captions
are not prompts. Keep full prompts in the existing on-demand reader and historical
example settings separate from current generation quotes. The gallery opening
contract retains 24 posters and a single prioritized image.

Comparisons without a content document intentionally use the generic renderer and may keep
slug-specific SEO fallback metadata in `compareCopy.meta.slugOverrides` in the locale message
files. A canonical slug must never exist in both a comparison document and `slugOverrides`.
New or edited documents must pass `tests/comparison-content-contract.test.ts`, including the
dynamic generic-fallback inventory, empty-intersection, identity, schema, locale parity, link,
and path-safety contracts. The complementary `tests/compare-page-architecture.test.ts` owns
route isolation, obsolete-source absence, and Next output-tracing contracts.

## Localized Model Decision Content

`content/models/{locale}/{slug}.json` is the only localized editorial owner for model pages.
Every template-configured model requires a strict top-level `decision` block in English,
French, and Spanish.

`getEngineLocalized` selects `decision` only from the requested locale; it never falls back to
English. `model-page-decision-content.ts` validates the editorial copy and hrefs, while
`model-page-decision-data.ts` adds scenarios backed by live pricing.

Do not add TypeScript copy maps, a second filesystem loader, direct JSON imports, or numeric
prices to decision content.

## Localized Model Examples Content

Model-specific Examples editorial copy lives only in
`content/models/{locale}/{slug}.json#examples`. The model loader selects the exact requested
locale and never falls back to English for this block. The strict parser, pure view-model
builder, and focused server/client renderers must remain model-neutral; do not add slug-specific
editorial branches or reads from `custom` gallery fields.

Every strict `examples` block owns a required `showWhenEmpty` boolean. Keep it aligned across
EN, FR, and ES. The view-model stays visible when final real/fallback items exist, or when
`showWhenEmpty` is true for authored empty-state copy; it must not infer this from model identity.

Runtime gallery media, engine capabilities, route destinations, and poster selection remain
runtime policy. They are not localized editorial content and do not belong in the `examples`
document block.

## Media In Public Pages

Use the owners and validation rules in `docs/engineering/media-delivery.md`. Routes select data and compose media surfaces; they do not own an encoding pipeline or construct independent image optimizer settings. Preserve discovery of the critical poster in server HTML and stable media dimensions through hydration and playback. A route cleanup must not trade a faster preview for a slower LCP or interactive form.

`loadModelPageInputs` owns active-model read scheduling. Its optional pricing
callback waits only for the current request's override read; engine, locale and
pricing presentation options are already available. Gallery, score and spec
reads start once and continue independently. Keep canonical pricing and gallery
policy in their existing owners, and await the complete input result before
composing hero, curation and spec props. The original two-argument API retains
its output shape. The public result preserves the first original rejection
promptly; model-only diagnostic completion waits for all started siblings,
including late errors, without changing the global timing helper. The new
`model-pricing` phase covers the price projection, which is now included in model
`dataDurationMs`; older model aggregates are not directly comparable. See the
controlled evidence and delivery limits in the media guide and
`tests/model-page-input-overlap.test.ts` for the scheduling/error contract.

The homepage data owner exposes `prepareHomePageData` with independently awaitable
critical and example reads plus eventual timing completion. Start the request's
reads once, await only critical data in the route, and pass the example promise to
route-local `HomeDiscovery`. Its Suspense boundary belongs in the discovery slot
of `HomeCreativeWorlds`; the hero and four authored films remain stable siblings.
Authored fallback discovery cards reserve the existing card geometry and preserve
crawlable links. The complete `loadHomePageData` API still awaits the same reads for
callers that require all data. Keep completion diagnostics and error observation in
the data owner. Home retains `revalidate = 60`; that directive alone does not
establish static/dynamic delivery or how production cache generation flushes the
HTTP response. The 2026-10-09 production build marks home dynamic (`ƒ`), and the
local held-gallery check confirms early hero HTML delivery with unchanged reveal
geometry and playback. See the dated evidence and delivery limits in the media
guide; this does not establish CDN HIT or field Core Web Vitals gains.
The fallback plus final discovery also increases encoded HTML; the comparable
local browser runs showed overlapping LCP ranges rather than an established LCP
gain. Keep that measured delivery cost visible in the media guide.

The homepage conversation chapter is owned by `HomeConversationSection`, after the
tools section. It presents Studio first and composes `HomeAssistantStrip` for
external MCP assistants in the same server-rendered group. `HomeCreationSection`
keeps the workspace screenshots and video/image/audio links. Do not duplicate the
assistant strip or import Studio's authenticated runtime into marketing: the
chapter uses a lazy, fixed-dimension screenshot and localized `/studio` link.
`tests/home-redesign-sections-architecture.test.ts` locks this ownership.

## Models catalogue initial rendering

`prepareModelsCatalogCards` retains one set of current marketing range reads and
exposes only model identity, localized label, score and href before those reads
settle. The full `buildModelsCatalogCards` API still waits for the exact same
price-bearing cards. `buildModelsCatalogHeroData` uses only that narrow metadata,
so the complete hero, top picks and use-case strip keep their existing geometry.
The catalogue route streams the remaining recommended cards, gallery filters,
comparison/FAQ sections and native JSON-LD together after exact cards resolve.
No provisional card prices or cross-request quote cache are introduced.

A viewport-height fallback keeps the footer out of the initial viewport while
those sections wait. `ModelsCatalogAnchorRestore.client.tsx` handles the two
route-local delayed anchors (`models-grid`, `recommended`) and cancels restoration
when the visitor changes navigation or scroll intent. The model-detail restorer
remains separately owned. Held-price SSR tests cover all/video/image in EN/FR/ES,
complete final output, unavailable quotes and original rejected errors; DOM tests
cover anchor restoration and cancellation. These tests establish composition,
not measured HTTP/cache or browser Core Web Vitals gains. Comparable browser
geometry, anchor and performance checks are required before accepting a release.
Once the shell is sent, a later quote rejection cannot change its HTTP status;
React/Next may retain the pending boundary until its error/retry handling.

## Refactor Checklist

Before moving code:

- run `npm run architecture:audit -- --min-lines 500` if you are choosing the next cleanup target
- identify behavior that must not change
- find route params, redirects, and metadata coupling
- check whether the file is server or client
- check whether imported modules are safe for the target boundary
- move one responsibility at a time

After moving code:

- run TypeScript/lint checks
- smoke-test the route
- compare important generated metadata/JSON-LD if the route is public
- confirm localized paths still resolve

## Current Line Caps

Use tighter caps once a route has been split:

- server `page.tsx` wrappers: usually 30-120 lines depending on metadata and redirects
- client route wrappers: usually below 40 lines
- route views: usually below 250-450 lines
- focused section components: usually below 150-250 lines
- large helper modules: allowed when they are pure and covered by contract tests, but still split when responsibilities diverge

## Marketing and workspace appearance

The marketing layout imports `marketing-navigation.css`; public pages keep their fixed light art direction and do not expose a theme control. The static `theme-bootstrap.ts` script in the root layout resolves the first paint without cookies or personalized server rendering. `AppExperienceRoot` owns root theme application: its layout effect clears the dark attribute on public navigation and applies/subscribes to the app preference on app routes using `app-experience-path.ts`. Theme hooks observe preference without mutating the document, so mounted consumers and preference events cannot darken public pages.

`useThemePreference` owns `mv-app-theme`, defaulting to light even on a dark OS or with unavailable storage. The bootstrap and hook leave this initial preference unwritten. Saved light, dark or system choices remain authoritative. Only an explicit system choice follows OS changes, with a light fallback when `matchMedia` is unavailable. The hook synchronizes manual choices within a tab and storage changes/clears across tabs, and preserves a tab-local manual choice when writes are blocked even if reads still succeed. The bootstrap and hook must resolve the same default and migration rules.

A valid existing app preference wins over Studio history. Only a valid `maxvideoai.studio.theme.v1` accompanied by `maxvideoai.studio.theme.userOverride.v1=true` can migrate when there is no valid app preference. Old automatic Studio defaults and the historical public `mv-theme` key are ignored; old keys are left intact for compatibility. Public visits never rewrite the app choice. Classic Studio's `useStudioThemeMode` adapts the shared preference to its existing `data-studio-theme` shell/portal contract and has no independent storage or system listener. Its scoped shell CSS reads the bootstrap root theme so a server-rendered light attribute cannot flash light surfaces before dark-mode hydration.

`AppAppearanceControl` owns the compact, localized sun/moon switch in `AppSiteMenu`; legacy public header/mobile surfaces have no theme controls. `tests/theme-preference.test.ts`, `tests/theme-runtime-behavior.test.ts` and `tests/marketing-theme-boundary.test.ts` cover resolution, storage failures, shared Studio state, first paint, and public/client navigation boundaries.

## Sitemap discovery and dates

Runtime sitemap ownership stays in `frontend/lib/sitemapData.ts` and its helpers
under `frontend/lib/sitemap/`. Development discovers the source routes directly:
Next.js's incremental development manifest only contains routes already compiled
and cannot establish complete coverage. Production uses the complete build
manifest, with the existing source fallback when no manifest is available.

Locale and model sitemap entries in the sitemap index use the latest of their
manual timestamp and child dates. A historical launch timestamp must never mask
newer content. Video sitemap availability and dates still require the existing
eligible public-video source; do not substitute empty successful sitemaps when
the database is unavailable. These contracts are covered by
`tests/sitemap-preview-index.test.ts` and `tests/sitemap-index-dates.test.ts`.


## Public example acquisition

`ExamplesMainVideoFeature` offers an explicit workspace continuation (`/app?from=<public video id>`) beside the watch/details link. The linked model name remains the model entry point. Keep the card media lifecycle unchanged and do not prefetch the workspace from public galleries. `example-reuse-copy.ts` describes available settings, user references and the next quote; it must not promise an exact clone. Full family copy remains in the server-rendered disclosure when the hero is condensed. CTA analytics uses the existing bridge and bounded labels, not prompts or video identifiers.

`useWorkspaceVideoSettings` owns failed shared-example loading notices, including locale and stale/account guards. The public video GET enforces visibility before returning data: public shares remain available independently of search indexability; private videos require their owner. Keep its no-store response, original payload boundary and identical missing/unauthorized 404. `tests/examples-acquisition-journey.test.ts`, `tests/workspace-shared-video-load-dom.test.ts` and `tests/video-read-access-route.test.ts` cover these contracts.

The shared watch/dialog reader keeps the existing app reuse link as its primary
action. `ExampleContinuationActions.client.tsx` owns the secondary Studio link,
ChatGPT/Claude draft links, existing partner marks and complete-request clipboard
recovery. `frontend/lib/example-continuation.ts` builds localized requests from
the public `ExampleWatchDetail` projection: original prompt, known settings,
canonical example and original video links, approved public references and an
exact-quote approval reminder. Comparison proposals and historical charges are
not original template settings. Missing configuration stays explicit.

External `q` URLs are best-effort draft handoffs, not verified MCP installation
links; they do not change the integration registry's installation or host-proof
state. An explicit assistant click also copies the full request. URLs over 8,000
characters open the assistant without a query; the full request remains available
through Copy request and a selectable fallback when clipboard access fails. The
request describes connector setup when needed without claiming a connection or
automatic video ingestion. `tests/example-continuation.test.ts` and the real
reader browser fixture cover request identity, languages, logos, touch geometry,
keyboard navigation and clipboard failure.

## Password form submissions and contact returns

`usePasswordAuthSubmission` owns the login form's synchronous single-flight lock,
visible busy state and completion validity. Mode switches are locked until the
password request settles, including a click on the already-selected tab. The login
controller keeps validation, consent submission, auth analytics and redirects. A
dispatched signup must still persist its captured consent after navigation; stale
completions must not change UI, analytics, redirects or sign out another session. Rejected client loads and SDK calls
release the lock and show localized retry feedback. `tests/login-password-submission.test.ts`
exercises the controller and actual form together with controlled identity/network adapters.

Native Contact submissions use a 303 redirect to a GET. The English wrapper forwards
search parameters to the shared localized page. Middleware preserves the contact
result parameters and marks result URLs noindex, while metadata remains canonical
without query parameters. A retry replaces the previous outcome. JSON API responses
retain their status/payload contract. `tests/contact-form-return.test.ts` covers the
route, middleware and rendered EN/FR/ES form with offline mail/Slack adapters.
