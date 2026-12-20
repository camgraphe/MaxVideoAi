# Cinema homepage and discovery review

The homepage route orchestrates two independent server selections. The original implementation remains the default. The other switches separate navigation risk from the landing-page experiment.

| Environment variable | Effect of the value `v3` |
| --- | --- |
| `MAXVIDEOAI_HOME_HERO` | Select the cinema hero and its own price slots. |
| `MAXVIDEOAI_HOME_SECTIONS` | Select the sections below the hero and their corresponding FAQ data. |
| `MAXVIDEOAI_SITE_NAV` | Show the editorial dropdowns and their matching mobile submenus. |
| `MAXVIDEOAI_SITE_FOOTER` | Select the new footer independently. |
| `MAXVIDEOAI_PUBLIC_PAGES` | Apply the discovery styles and select the new catalog, comparison previews, tool directory, Studio brief, ChatGPT opening, workflows, pricing, contact and journal layouts. |
| `NEXT_PUBLIC_MAXVIDEOAI_APP_MENU` | Build the workspace menu with Create, Account and Explore views. |

For a local development server, set the flags before starting or restarting. In production, build the exact combination you intend to run. The app menu is compiled into the client. A build that enables both cinema sections also binds the two homepage choices in `next.config.js` and omits the classic home styles. Rolling back that build requires a new build with the intended choices or the previously validated release through the normal delivery process. A runtime variable alone cannot restore those styles.

## Check the menus on a Git Preview

Preview values can be scoped to a single Git branch. Check the six options on the candidate branch before the build. A successful deployment or a matching engine catalogue alone cannot confirm which navigation the server rendered. On a full V3 candidate, verify the following on `/`, `/fr` and `/es`.

1. In the initial HTML, check for `.marketing-site[data-menu="v3"]`, the cinema hero, the directory footer and five `.marketing-mega-menu[data-editorial]` panels. Compare their anchors by destination with the public header in the same locale. The artwork loads only when a panel opens.
2. Open each panel with the pointer and keyboard. Tab into a link and press Escape to return focus to the trigger. On mobile, compare each submenu's destinations with the desktop list, return to the menu and follow a link. Include a 1024 px WebKit viewport with a non-overlay scrollbar. Opening the drawer must keep it open when the page stops scrolling.
3. Check header contrast before and after scrolling, and with a menu open. Check the signed-in creation action and account menu separately from the guest header. The app navigation uses its own build flag.

The Best for pages, gallery recommendations, editorial text, machine-readable discovery links, public files and shared style delivery are source changes. Review those separately from the six switches. Disabling the switches does not remove a public asset or restore previous text.

## Source boundaries

- The localized home route owns metadata and the flags. Its `_components/cinema` directory owns the sections. When both new sections and hero are selected, the route skips the old data pipeline. When a legacy part is displayed, it retains its original loader. The V3 reel opens on Sunrise Selfie. Confirm the first watch link in the initial `.mv-shelf` points to `/video/happywan-sunrise-selfie`. The legacy reel opens on One Hand Free. Each film title links to its own watch page. Keep film duration separate from the five-second cost example.
- `pricing.ts` deduplicates quotes per request and delegates to the existing public scenario quoter. Pass mode, resolution, audio, duration and aspect ratio together. Show a link to check the price when an exact quote is unavailable. The Studio example is scripted and has no generation path.
- `frontend/config/cinema-navigation.ts` projects public destinations. `cinema-dropdowns.ts` groups the published entries and adds the featured links. `EditorialDropdown.tsx` renders this shared projection in the desktop and mobile menus. Keep publication checks in the existing owners. Account and admin links in the workspace still come from the authorized menu items. The grouped view must never create an admin destination or replace the wallet, language controls, theme controls or editor navigation guards.
- `frontend/config/compare-config.json` owns the Best for shortlists. The same eligible order must appear in all three localized articles, the rendered choices and the ItemList. Use the existing model registry to decide eligibility. Keep the date, rationale and limits in the route's `_lib` aligned with each editorial review. A short illustrative clip must match both the task and model. Keep existing related public films accessible with their watch links.
- A guide contains one blockquote with the example prompt. Keep preparation and inspection instructions outside the quote. The shared copy button reads that rendered text. The English, French and Spanish articles have independent examples of the same test and keep the existing comparison paths.

### Discovery and examples

The V3 comparison illustration and its unordered JSON-LD ItemList read the same localized labels, order and public destinations from `_components/cinema/model-orbit-data.ts`. If a mark has no public model destination, omit its URL in the schema. Keep the legacy providers list on the legacy route. The rendered FAQ and its JSON-LD must also use the same questions and answers in each locale.

The example gallery keeps its 24 server-rendered opening cards. The film strip and guide artwork under `examples/_components` belong below the cards. Reuse an approved matching poster when one is available and fall back to the model mark for the remaining links. Keep comparison links and prompt actions available before images load. Preserve the difference between a film's recorded settings and the current estimate for a new generation.

Milo's localized prompt study and the cinema gallery use the two public references for *The Last Second* from `frontend/config/magi-watch-example.ts`. The copy action uses the abbreviated exercise. The watch page exposes the original film and prompt. Verify the watch destination, both references, keyboard interaction and copy behavior in English, French and Latin American Spanish when updating this example.

For release checks compare status, canonicals, language alternates and reciprocal links against the live public routes. Separately compare the two revisions with identical input data. Without a local pricing database or live examples, product offers and dynamically selected films can differ from production. Replay pricing with an isolated database and verify the actual service before sign-off. An indexable HTTP response or inclusion in a sitemap does not establish that a search engine has indexed the page.

## Local review and publication boundary

The presentation profile is optional. Only in local development, set `MAXVIDEOAI_CINEMA_PREVIEW_PORT` to an approved loopback media server port. With no database, `MAXVIDEOAI_CINEMA_SAMPLE_CENTS` can supply comma-separated `model/mode/resolution/audioFlag=cents` examples for the five-second estimator. The Studio key includes two further dimensions, `model/mode/resolution/audioFlag/seconds/referenceImageCount=cents`. A sample is marked as such. Keep those values in a local ignored environment file. A manually captured anonymous gallery can be used via the existing `MAXVIDEOAI_PUBLIC_EXAMPLES_SNAPSHOT` option. It cannot provide authenticated jobs, cookie-policy records, current prices or the full watch-page database.

A hosted build cannot use the review origin. A local review can still use alternate teasers for the four returning films, editorial thumbnails and the gallery with reference files. Always check both versions. Only the server’s approved video lookup can replace gallery posters with the matching public MAGI-2 films. Vesper must use the corrected edit. An unavailable lookup keeps the watch link.

### Opening film and first paint

Sunny Side Up plays as one continuous 24 fps edit. `CINEMA_OPENING` registers its immutable source and frame count. The shared player still owns poster loading, profile choice, autoplay, fallback and replay. The cinema reader uses the media clock to change the model, watch link and existing five-second quote together. Model clicks seek in the same file. Check both the mobile and desktop profiles at these frame boundaries.

| First frame | Model | Original watch page | Original length |
| ---: | --- | --- | ---: |
| 0 | HappyWan | /video/happywan-sunrise-selfie | 11 s |
| 253 | MAGI-2 | /video/magi-2-golden-egg | 11 s |
| 453 | Wan 3 | /video/wan-3-night-serve | 10 s |
| 572 | Seedance 2.5 | /video/seedance-2-5-under-glass | 14 s |
| 855 | Kling 4.0 | /video/kling-4-0-first-light | 7 s |

The loop ends at frame 1179 (exclusive), 49.125 seconds. Both Kling shots run under one selection for 13.5 seconds. The watch page describes the final shot and its own recipe. Marketing Media retains each original and its reference images independently of the homepage edit. Keep the four previous directory links and the Featured link to The Leap when replacing the reel. The prebuild gate still checks both hero selections.

The two `cinema` poster profiles are drawn from frame zero of that original. They use the same content-addressed preparation as the legacy poster pair. The desktop shot sits to the right of the copy. The poster, video and retained transition frame share the same framing until the next moving frame is ready. Mobile displays the entire shot below the primary actions. Never ship a loopback teaser as a full video. Social cards use separate localized 1200 × 630 artwork when the cinema hero is enabled. Keep the default cards and existing share URLs available for the classic opening.

### Manual demonstrations and Studio

`frontend/config/home-cinema-demos.json` lists fifteen reviewed display copies hosted at `https://media.maxvideoai.com/marketing/home-cinema/`. These five clips, nine pictures and one audio track are public independently of the website build, including when a display switch is off. Each filename is its SHA-256 digest. Keep media binaries, private jobs, uncut footage, other casting tests, access credentials and signed locations outside Git. Keep the originals in the creator’s history.

For a replacement, confirm distribution rights, prepare only the reviewed display copy and use `uploadFileBufferToKey` with conditional creation and immutable caching. Check the full digest against the approved file and run `verifyPublicMediaHttp` with its exact size, MIME and first and last 32 bytes. Verify all three requests, including both 206 responses, before changing the mapping. Update the ordered digest in `tests/home-cinema-media.test.ts` only after review. Test user-initiated playback and the edit cue against the CDN on the protected Git Preview.

- The HappyWan triptych has three click-to-play movies with audio and six distinct stills. The edited still is also its cover. The paired movie carries both pictures on one timebase, using the chase soundtrack because the native gorilla edit was silent. The continuation follows the gorilla. Its first 86 frames at 24 fps belong to the edit, followed by 168 frames of new action. Recheck the cue whenever the excerpt is recut.
- Studio uses one reference and a 14-second excerpt from Strictly Live. This scripted conversation neither runs a model nor reserves credit. The public pricing owner quotes an illustrative 14-second HappyWan Prime reference-to-video request in 720p with one image, 16:9 and sound. An unavailable quote shows a price check in Studio. The clip is distinct from the original generation and its cost.
- The Last Train uses the existing 18-second Seedance 2.5 Flash film and its isolated listening track. It is generated dialogue from a text request. Its title and prompt link point to the matching localized model prompt section. The separate audio-input guide offers a different workflow.
- In the gallery, load the small Product and Portrait or First and Last frame buttons with the selected example. Opening a reference pauses playback. Request the full display image only in the dialog and restore keyboard focus on close. The English excerpt for California Pop links directly to the prompt on its watch page. Keep film titles linked to their public watch pages.
- The Vesper slider uses two WebP posters from frame 3 and a single 1920 × 540 comparison movie (306 frames at 25 fps, 8,469,676 bytes). Draw each 960 × 540 half at the same timestamp and retain the corrected edit’s audio. Do not fetch the movie until playback intent. Verify the source hash against the approved driver input and the result hash against the corrected public cut. Changed media or disabled demos must not inherit the slider. The approved single edit remains playable when available. Use the watch link alone if the lookup fails.
- To fall back to the public model demonstrations and Studio screenshot, set `MAXVIDEOAI_HOME_DEMOS=posters` before building. This also omits the listening example. It does not change the hero or the navigation switches.

The two Motion Transfer videos and both posters match the reviewed assets used by the Seedance 2.5 Flash model page. The home route projects only the public paths and geometry from `model-cinematic-create-media.json`. Both videos use `preload="none"`. A single user gesture starts the pair, holds the faster video until its partner can play and keeps both posters visible during startup. Leaving the viewport stops both. Test delayed first responses on both videos independently.

## Style delivery

The cinema layout defers offscreen sections only in browsers with scroll anchoring. Verify that a direct jump from Extend to the first FAQ question opens that question on the first click in WebKit. When the V3 workspace menu is enabled, its server-rendered trigger stays disabled until the dialog handlers are ready. Keep it independent of the lazy editor, account lookup and wallet response.

The marketing layout imports shared rules from `marketing-public.css`. The catalog, pricing, comparison and workflow openings import their own rules. Keep selectors that compete at the same specificity in their owning file. On a direct English request the route CSS can precede layout CSS, even when client navigation loaded the layout first. Test both entry paths and localized wrappers.

In production, `frontend/config/marketing-styles.cjs` runs after Tailwind. It partitions the existing utility output using the local import graph in `marketing-utilities.cjs`. Unrecognized or multi-surface selectors stay in globals. The model detail page and the workspace load the two supplemental sheets. The legacy composer demonstration loads the workspace styles on demand. Conditional shared utilities are repeated after private base rules so desktop variants such as `sm:gap-2` still override local spacing. Development keeps the full global set.

Run `tests/marketing-utility-split.test.ts` after changing loaders, Tailwind roots, route ownership, app aliases or production flags. Check responsive headings, app menus and the legacy fallback in a production build. Keep raw author styles, shared class coverage, declaration order inside conditional blocks and desktop overrides under test.

## Shared visual elements

- The home orbit animates the logo faces. Keep the link hit areas fixed. Pointer proximity, keyboard focus and reduced motion are tested in `tests/home-cinema-interactions.test.ts`.
- `StoryPoster` uses responsive images for public gallery posters, with separate sizes for the small workflow buttons and the selected film. Preserve exact URLs for loopback, signed and unknown images. Keep the hero poster and the original video source independent of this sizing policy.
- The home toolkit and the ten public guides use the same accessible guide dialog. Keep all destinations in server-rendered links. Only the first opening requests the menu pictures. Use `getToolArtwork` for tool thumbnails and retain the separate authorized application destinations.
- The home listing and the localized ChatGPT guide share the official install destination through the integration registry and `McpDirectoryInstallLink`. The guide pairs the install action with three copyable prompts, an account and credit check, and manual playback. The full ChatGPT and MCP guides require the V3 public pages, the reviewed integration entries and live generation and reference support. Preserve the setup-only fallback when these prerequisites change. Only the site layout renders the footer and language switcher.
- The model comparison index and benchmarks reuse public artwork through `modelCover`. If a model lacks approved matching artwork, the picker keeps its logo. Maintain real scores, estimation labels, unavailable states and published paths when changing presentation.
- Pricing uses the existing server-owned quotes. The V3 placeholders and mixed-availability behavior are documented in [pricing-engine.md](pricing-engine.md#public-authority).

For future films, review rights and the destination of every public watch link before integration. Follow [media delivery](media-delivery.md) for registered public sources, measured and reviewed renditions, HTTP and Range checks and activation. Prepare immutable first-paint copies when the public poster changes. Never send a local review server, private identifiers, sample quotes or signed media to the public renderer.

## First-display evidence · 12 December 2026

Compare the same public routes, viewport, network and browser before release. Local production-mode Next.js fixtures used the same 42 entrypoints from `5f6daa908` and `cb880acc3`. The follow-up workspace menu fix changes the editor header lifetime on `/app`, outside these marketing fixtures. Each production server was warmed. The alternating samples below used fresh Chromium contexts, reduced motion and a single responsive home image. Mobile measured 390 × 844, DPR 2, 1.6 Mbps, 90 ms and 3× CPU throttling. Desktop measured 1240 × 880, DPR 1, either 10 Mbps with 40 ms and 2× CPU throttling or no artificial limits. The data excludes the production database, tag managers, remote media and CDN behavior.

| Page | Runs per build | Reference LCP in ms, median (range) | Cinema LCP in ms, median (range) | Worst reference CLS | Worst cinema CLS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Home EN, phone | 7 | 860 (856–860) | 812 (808–820) | 0 | 0 |
| Home FR, phone | 5 | 860 (856–864) | 812 (808–816) | 0 | 0 |
| Home ES, phone | 5 | 860 (860–864) | 812 (804–816) | 0 | 0 |
| Home EN, desktop 10 Mbps | 9 | 244 (244–248) | 248 (248–252) | 0 | 0 |
| Home FR, desktop 10 Mbps | 3 | 244 (244–248) | 256 (252–256) | 0 | 0 |
| Home ES, desktop 10 Mbps | 3 | 244 (244–244) | 252 (252–252) | 0 | 0 |
| Home EN, desktop unrestricted | 9 | 76 (76–80) | 84 (80–84) | 0 | 0 |
| Motion Transfer EN, phone | 3 | 1060 (1060–1064) | 904 (888–908) | 0 | 0 |
| Tools EN, phone | 3 | 800 (796–800) | 716 (716–720) | 0 | 0 |
| Pricing EN, phone | 3 | 784 (780–788) | 640 (640–644) | 0 | 0 |
| Pricing EN, desktop unrestricted | 3 | 148 (148–160) | 152 (148–156) | 0.08459 | 0 |

The early seven-route prototype measured 860 ms against 1,028 ms on mobile. Repeated traces showed extra render-blocking CSS and unnecessary work below the fold. The revised home now serves route-owned styles and preserves space for streamed prices. The cold phone runs for EN measured 860, 860, 856, 860, 860, 860, 860 ms on the reference and 812, 820, 808, 816, 812, 808, 808 ms with cinema. With all six switches off, the same browser fetched the original poster and measured 792, 792, 792, 796, 792, 792, 788 ms. No movie was fetched for the initial reduced-motion view.

CSS transfers on mobile fell from 57,987 to 47,875 bytes. Script transfers increased from 215,158 to 228,304 bytes. Total transferred images, including lazy artwork after the poster, increased from 45,123 to 132,188 bytes. The previous mobile poster was 19,714 bytes. The Sunny Side Up mobile poster is 15,754 bytes. Run the existing poster preparation and coverage checks before changing it.

A separate English interaction series covered five cold visits and five returns in each build and device profile. On return the poster used zero network bytes in every run. Mobile median LCP went from 200 to 180 ms. Desktop at 10 Mbps went from 116 to 128 ms. The menu check measured the interval between pointer contact and a painted menu, 19 to 18 ms on mobile and 40 to 40 ms for the desktop language selector. This is a lab interaction check. Recheck field INP separately.

**Hold public rollout for desktop confirmation.** The cold English desktop runs at 10 Mbps measured 248, 248, 244, 248, 244, 244, 244, 248, 244 ms and 248, 248, 248, 248, 252, 252, 248, 252, 248 ms. A second series found equal cold medians and a small but repeatable return-visit cost. Desktop traces show extra layout work before the first paint. Changing the decoder, preloading the desktop poster or reducing it to 1280 pixels gave inconsistent gains. Keep the existing art. Validate the complete candidate and the reference under identical conditions with automatic playback, cache reuse, actual pricing and normal network paths. Block a persistent regression outside baseline variability as required by the [media guide](media-delivery.md). These numbers alone cannot establish production performance.

On desktop, initial tool catalog image transfers fell from 1,641 to 367 kB. For Sunny Side Up, verify all five chapters and the return to frame zero in one continuous resource. The following measurements covered the earlier player with five separate sources. In Chromium and WebKit the complete cycle used a held frame at all ten transitions, with no switch back to a poster. The HappyWan to Seedance handoff took 145 and 183 ms respectively. The longest observed hold was 765 ms.

The six-switch rehearsal included a full rollback, each home half separately, public pages alone, all cinema pages with classic navigation and the full candidate. Rebuild the previous release to restore shared content or styling. Check `/billing` directly when validating the ChatGPT link. The isolated fixture excluded billing and returned an error on prefetch. The protected preview served the anonymous route successfully.

## Verification and release

1. Check both the review profile and a profile with no private media settings. Inspect the returned HTML on `/`, `/fr` and `/es` for one H1, canonical, hreflang, matching FAQ, analytics names, existing navigation destinations and the primary actions before the mobile poster. Check the fallback profile for loopback URLs.
2. Exercise motion preferences, slow media, the five-second price selector, native video controls, keyboard navigation, dialogs and FAQ disclosure. Compare repeated cold-browser traces with the original on the same host and network. Recheck the production build on a mobile connection.
3. Check all twelve guide paths in each locale, including the three directory pages. Confirm the top choices are eligible and old gallery paths still resolve. Keep comparison indexation, watch-page approval and family publication decisions separate.
4. Verify authenticated and anonymous behavior in a provisioned test environment, including roles, balance, settings, access, legal consent and draft continuity. Never use a simulated session as proof of production access.
5. For an authorized release follow [GitHub and Vercel delivery](../deployment/github-vercel.md) and [quality lanes](ci-validation.md). Stage guide changes, hero, lower sections, public menus, footer and workspace menu separately. Compare the rate of first successful creation and the existing hero events by language and device. Keep search clicks, AI-surface clicks and measured assistant citations separate.

Focused checks supplement the repository's required quality lanes.

```sh
pnpm exec tsx --tsconfig frontend/tsconfig.json --test --test-concurrency=2 tests/home-cinema-release.test.ts tests/home-cinema-media.test.ts tests/home-cinema-interactions.test.ts tests/marketing-visual-refresh.test.ts tests/home-streaming.test.ts tests/best-for*.test.ts tests/cinema-navigation.test.ts tests/app-menu-directory.test.ts tests/models-catalog*.test.ts
pnpm --prefix frontend run media:home-posters:check
pnpm --prefix frontend run media:public-renditions:check
npm --prefix frontend run lint
npm run lint:exposure
git diff --check
```
