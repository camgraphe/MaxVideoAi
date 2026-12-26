# MaxVideoAI user guide

The directory at `/academy`, `/fr/academy` and `/es/academy` groups product tutorials by task. Each lesson has a permanent slug and plain HTML instructions that work independently of the film. The existing `/docs` pages own the broader product, account and operating guides.

The reference index, getting started and content policy articles share the guide navigator. The MCP technical manual keeps its specialist contents. Keep the existing documentation slugs and section IDs. Use one canonical page per task in each language. The first lesson now lives at `/academy/text-to-video`; the former `/academy/first-video` path permanently redirects in all three languages with the original query intact. Keep previous journey attribution and incoming bookmarks working.

## Edit a lesson

- Keep the same two-digit ID, group, slug, product destination and localized related IDs in `frontend/content/academy/{en,fr,es}.json`. Use the English path for a public destination. Workspace paths keep their exact query and omit the locale prefix.
- Check every control against the current public UI or a reviewed, isolated demonstration. Use the approved answer, steps, links and troubleshooting items. Give Milo a simple idea after choosing the settings. Supply a separate actionHref when a guide on an integration needs to send the reader straight to an existing job without changing its release dependency.
- Supply a reviewed 1280 × 720 WebP poster in a fresh directory, e.g. `frontend/public/academy-media/guides-20261220-<id>/poster.webp`. The same image supplies the Open Graph preview. A source image intended for reuse must link to the original.
- `lessonPoster` selects the immutable poster independently of the film edition. When changing compression, keep earlier URLs available and compare the same page on a limited mobile connection. The four refreshed tool posters stay within their first editions’ byte sizes. The player, article schema and sharing preview use the same file.
- Update `academyReviewed` in `frontend/lib/academy/catalog.ts` after reviewing the collection. This date appears in the lesson footer, article metadata and sitemap. If review dates diverge, store them per lesson before updating individual dates.
- The catalog requires all three translations and respects the existing tool and MCP visibility controls. It feeds the localized routes, English wrappers and sitemap. Keep the listing, related links, visible questions and JSON-LD synchronized with that catalog.

The public labels are User guide, Mode d’emploi and Guía de uso. Keep the existing `/academy` paths for links and indexing. The directory and each article share `LessonNavigator`. Its native chapter disclosures and localized links are present in the server HTML before JavaScript loads. Supply a matching `GuideMark` icon when adding a topic. The first example describes lesson 12 and must stay specific to that lesson.

The implementation lives in `frontend/app/(localized)/[locale]/(marketing)/academy`. Route-local helpers build metadata, select a film and project the compact browser search index. The directory uses hash links so topics remain navigable without JavaScript. Search input stays in the browser. The public directory links in `/llms.txt` are maintained in `frontend/lib/seo/llms-text.ts`.

## Portable Markdown guides

`/academy/download/en.md`, `/academy/download/fr.md` and `/academy/download/es.md` are static attachments. The server builds them from the same eligible lessons as the directory. All links inside each file point to the official website so they survive downloads and local previews. The steps, evidence captions and troubleshooting answers come from the same localized records as the HTML. No recording paths, draft video URLs or automation instructions are added.

Workspace tool actions in both the lesson and its downloadable guide use `academyAction`. The app reads `lang` even when a shared link has no referrer. Preserve the media selection (`kind=image` or `kind=video`) when building the link and when checking its final destination. Keep the unlocalized action in each lesson record.

Each file carries its own language, an HTTP canonical link to its directory and `X-Robots-Tag: noindex, follow`. Only the HTML routes appear in the sitemap. The directory download link works without JavaScript.

Both the HTML directory and the three Markdown guides use the 17 answers in `frontend/lib/academy/questions.ts`. Preserve the deliberate reading order of each list of lessons. The entire answer disappears if one required lesson is unavailable. The illustrated steps use `frontend/lib/academy/visuals.ts` and the three visuals JSON files. Use the same step numbers, sources and localized captions in the portable guide and the HTML. Never expose a private link.

Give each lesson one short, natural `searchQuestion` in its own language. Include visible subjects or terms a reader might use without knowing the name of the control. This wording is for directory search only. Keep it out of page metadata, transcripts, article copy and structured data. The literal search runs first for controls and lesson numbers. When a phrase has no direct match, the browser can suggest at most four cards using the terms shared with the question and lesson. Treat these as suggestions. Do not send search terms to analytics.

## Film studies and links

Ten lessons include a separate example at `#case-study`. The English watch pages and localized model demonstrations are the primary sources. Keep the study separate from the tutorial film, its transcript and its publication status. A cited example never activates a player. In `frontend/content/academy/studies.json`, record the actual production, model, source path and ordered captions in all three languages. Use one matched 768 × 432 WebP frame per caption. Verify the precise moments against the full source film. Avoid extrapolating performance from an example.

The same study appears in the HTML, portable guide and article data. A model demonstration opens the exact localized tab with `#capability-<mode>`. A watch page keeps its canonical English link in all locales. Check each link and the indexability of the destination before replacing it. The optional reading links in `frontend/lib/academy/reading.ts` point to related material. `AcademyGuides` selects relevant lessons on documentation, article, gallery and comparison pages. It observes the same eligibility checks as the directory. Use ordinary internal links without campaign tags.

The eligible watch page or the matching demo tab links back to the localized `#case-study` through `frontend/lib/academy/entry-links.ts`. Check the actual result shown in that tab and its original film before changing the source. Keep a single study per canonical source path unless the lookup also distinguishes individual clips. List each case study once in the film studies section of `llms.txt`. A related tutorial, a product action and a film cited as evidence serve different purposes. Only the film belongs in the article's `citation` field.

Studio links to the relevant tutorial alongside each example. In the reverse direction, check the section IDs on both public Studio layouts before adding a fragment. Preserve the general Studio URL where an older layout has no corresponding section.

## Prepare illustrations

Keep the immutable public prefix for each set of reviewed examples in sync with its release. The 2026-12-20 publication uses 414 distinct CDN assets for screenshots, comparisons and audio. The standalone illustrated examples use manual controls and no media preload. Verify hashes, media types, byte ranges, cache headers and caption CORS for each release. Confirm native and assistive links in every locale. Always use new poster URLs to avoid stale optimized images.

The visual indexes can mix editions within one step. Unprefixed files belong to `guides-20261220`. For replacements, store the complete relative path `guides-YYYYMMDD/<id>/medias/<filename>` in each locale’s index. Preserve the old paths for retained comparisons. Pass the current locale to `stepImage` so article data uses the same screenshot as the reader.

For a private review, stage versioned illustrations under `frontend/public/academy-media/guides-YYYYMMDD/<id>/medias/` on the local development server. Keep the originals in the external media project. The staged copies are excluded from Git and Vercel. Only development with `ACADEMY_VIDEO_MODE=local` uses these files. Before release, publish and check all new illustrations at the matching paths on the media origin. Keep the lightweight lesson posters in Git under the separate `guides-YYYYMMDD-<id>` directories. Set the date only for the guides actually reviewed in `frontend/config/review-days.ts`.

### Archived single-capture workflow

The old screens index is retained to verify historical assets. It no longer selects the current step images. The following instructions cover that earlier format.

Use reviewed PNGs from the capture team. A source directory contains `manifest.json` indexed by lesson ID and one `<id>/<step>.png` file for each step with matching `.json` sidecars per lesson. The manifest and sidecars must agree on `file`, `label` and the pixel rectangle `focus`. Check the visible image for account identifiers and other private material before importing. A metadata filter cannot remove text from pixels.

Run a dry check from the repository root. Add `--write` to update the selected WebPs and `frontend/content/academy/screens.json`. Omit `--only` to process the whole reviewed manifest.

```sh
pnpm --dir frontend exec tsx --tsconfig tsconfig.scripts.json scripts/academy/prepare-evidence.ts --source="$CAPTURE_DIRECTORY" --only=07,12,31
```

The importer preserves the full frame, strips image metadata and projects the source category, permitted label, dimensions and focus percentages. The viewer highlights the control in CSS. The links still open the image directly without JavaScript. Omit capture logs, URLs, source sidecars and raw archives from the repository.

## Film activation

`frontend/content/academy/media.json` holds measured width, height, duration, chapter start times in seconds and one transcript paragraph per chapter in each language. The introduction starts at zero. The film owns the chapter boundaries and labels. Do not infer its timing from the number of written steps. The edition-specific source SHA-256 must match the registered public original. The step-moments record contains the reviewed times of the gestures, including a separate assistant path in the first guide. The transcript is available as server-rendered text when the film is playable. The player uses native controls, `preload="none"`, English audio and local-language captions. Opening a page never starts playback.

| Mode | Additional condition | Result |
| --- | --- | --- |
| Unset or invalid | None | Poster and complete written guide |
| `ACADEMY_VIDEO_MODE=local` | Development only, with complete metadata and four nonempty local files | Manual playback, timed transcript and step links |
| `ACADEMY_VIDEO_MODE=published` | Complete metadata and verified release record | Public playback and a nested `VideoObject` on the article |

For a local preview, place or link `film.mp4`, `en.vtt`, `fr.vtt` and `es.vtt` under `frontend/public/academy-media/<id>/`. These four files are excluded from Git and Vercel uploads. A local Next server serves public files directly even if a player is hidden. Keep the server on loopback and exclude the files from build inputs.

```sh
ACADEMY_VIDEO_MODE=local pnpm --dir frontend exec next dev -H 127.0.0.1 -p 4789
```

For each authorized release, use a unique immutable path at `https://media.maxvideoai.com/academy-media/<edition>/<id>/` for the original MP4 and all three VTT files. Check the actual MP4 content type, a byte-range GET returning 206 with the expected total length, `text/vtt` responses and anonymous CORS for playback and captions from the site. Check playback and seeking on mobile and desktop. Preserve earlier editions.

The media distribution applies the existing `maxvideoai-public-guide-playback-v1` response headers policy per public edition. Check the exact `academy-media/<edition>/*` behavior and public object inventory. Keep previous editions, the default behavior and unrelated media unchanged. After propagation, test with a browser and with both compressed and identity requests. A hit for one encoding can mask a missing cross-origin header in another cache entry. Check the actual VTT cues, a range request on each video profile and playback after a seek.

Only after verifying the published files, add the lesson ID to `frontend/content/academy/published.json` with `edition` and `uploadedAt`. The edition starts with a lowercase ASCII letter or digit and contains at most 63 lowercase letters, digits or hyphens. Use the actual UTC upload timestamp with seconds and optional three-digit milliseconds. A missing, invalid or future timestamp keeps the player and video markup off. Enabling the published mode requires an explicit build setting. Local or draft movies never receive a public video schema.

For these public films the shared rendition tool accepts up to 120 seconds on exact, versioned guide URLs. The default 60-second limit is unchanged for other media. Staged guide originals can be rechecked locally up to 80 MiB. The existing network and rendition limits stay at 64 MiB. Register each 1080p source and its hash in `public-video-sources.json`. Use the usual per-asset prepare, review, publish, HTTP verification and activation steps in the media guide. Keep the two delivery variants below the same edition and lesson path under `renditions/` so anonymous cross-origin reads work for all player sources and text tracks. Verify CORS on cache hits and misses before enabling each edition. The public guide player starts in Auto, with Original available on demand. A page visit without a requested timestamp must not download MP4 bytes. Keep original media URLs in metadata.

Chapter links share a single whole-second `t` parameter between the public query filter, the player and the structured clips. Only individual guide paths preserve it. Check the duration in the reader, keep the canonical URL free of timestamps and never autoplay a shared link.

The directory exposes a `CollectionPage` and an `ItemList`. Each guide has a `TechArticle` and a breadcrumb trail. Only a verified public movie adds an English-language `VideoObject`. Use the [media guide](media-delivery.md) and [delivery workflow](../deployment/github-vercel.md) for future public changes.

## Reading consented clicks

The existing GA4 bridge handles two Academy placements with the normal analytics consent and exclusion checks. In a report with event-scoped dimensions, filter on `cta_click` and group by `cta_location` and `cta_name`.

| Location | Name | Action |
| --- | --- | --- |
| `academy_lesson` | `open_workspace` | Click on a lesson action leading to `/app` or one of its tools |
| `academy_directory` | `academy_download_markdown` | Click on the directory download link |

The public comparison, pricing and documentation links stay outside the workspace count. The Academy tags add no lesson ID, search term, prompt, URL or model. They measure clicks only. Successful downloads, workspace use and completed generations require separate evidence. See [analytics report setup](../analytics/ga4-topups.md#report-setup) for limitations.

## Reading traffic from the videos

Filter the existing campaign dimensions by `youtube`, `organic_video` and `academy_s01`. The content identifies the **link language** and the two-digit lesson number. For example, `film_12_fr` belongs only to `https://maxvideoai.com/fr/academy/reference-image`. A copied link can carry the same labels. This identifies a tagged arrival, without establishing that the visitor watched the film or that YouTube referred them directly.

The approved links have exactly four UTM parameters. Their names and values are case-sensitive. Duplicate or additional UTM fields, a different locale, a different lesson or a hidden release invalidate this campaign. Unrelated query fields and fragments never enter the page dimensions. Other approved campaigns and ordinary referral or direct traffic follow the existing rules.

`page_path` identifies the current localized page. For a consented journey, `landing_surface` keeps the first public path without the locale prefix and `journey_locale` keeps its language. Compare `first_touch_content` and `last_touch_content` only within the journey scope. The [browser transport](../analytics/browser-page-context.md) keeps the cookie-free Vercel population separate from GA4.

The small projection in `frontend/lib/analytics/academy.ts` contains season IDs, slugs and release dependencies. Keep it aligned with each translation and the tool and assistant release gates. This avoids bundling lesson bodies or transcripts into the global analytics client. Re-run `tests/academy-attribution.test.ts` after any change.

## Checks

```sh
pnpm exec tsx --tsconfig frontend/tsconfig.json --test --test-concurrency=1 tests/academy-*.test.ts
pnpm seo:machine:check
pnpm --dir frontend run i18n:check
pnpm --dir frontend run seo:check
```

Inspect each locale's directory and a lesson with and without a film. Check language switching, canonical and alternate links, sitemaps, article text, screenshot zoom, keyboard navigation, captions and the first play request. Confirm that a closed screenshot viewer and an idle player do not fetch full images or MP4 bytes. Verify the default build with local media and activation settings absent.
