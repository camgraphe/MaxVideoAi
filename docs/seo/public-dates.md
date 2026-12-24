# Public page dates and sitemap maintenance

A revision is the day of a significant change to content, evidence, an important link or structured information. Keep the original publication time. A build, deployment, price read, translation in a different language or template-only change must leave existing dates alone. [Google's sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) and [publication date guidance](https://developers.google.com/search/docs/appearance/publication-dates) explain which dates are useful.

## Where dates come from

| Surface | Owning source | Publishing rule |
| --- | --- | --- |
| Blog and docs | The localized MDX entry | Keep `date`. Set `updatedAt` on the changed translation. Use the same fallback as the page if a docs translation is absent. |
| Models, duels and galleries | `frontend/config/public-content-revisions.json` | A canonical English key maps each published locale to a reviewed day and an input fingerprint. Review fingerprint changes before publishing. |
| Academy and best-for selections | `frontend/config/review-days.ts` | Move a shared date only after reviewing the whole collection. A scoped manual revision can advance one route. |
| Public model launches, tools, pricing, policy and other stable pages | `frontend/config/sitemap-timestamps.ts` | Use an evidenced route day for shared changes. Keep effective dates of legal texts separate from release days. |
| Benchmarks | Page revision in `sitemap-timestamps.ts`, methodology date in its own source | A substantial score release may change the page while leaving the methodology unchanged. Live latency samples never refresh it. |
| Watch pages | `listEligibleSeoWatchVideos` and `resolveVideoSitemapDates` | Keep the original published or creation instant in `uploadDate` and `video:publication_date`. A later valid editorial revision supplies the HTML and both sitemap days. |

`frontend/lib/seo/public-dates.ts` selects the latest applicable day. `iso-date.ts` accepts ISO calendar days or timezone-qualified instants, rejects future or rolled-over dates and compares in UTC. The video adapter also handles the database timestamp format and rejects the legacy epoch placeholder. Watch pages use the public revision described below. An older `updated_at` value can include an administrative save. Check the original revision history when assessing a specific historical change.

The localized model inputs include the historical comparison links on
`deep_legacy` model pages. These are native disclosure sections on archive
owners only. Only published and locally indexable comparisons qualify.
The English tools hub also tracks its link to the approved background
change demonstration. A change to links on the source page does not advance
the destinations' dates.

Tool guides use the day already shown by `ToolCitation` on the canonical
`WebPage`. The answer link may include a fragment. Keep that fragment out of
the page URL. The public tools directory uses the same day for its visible
label and `CollectionPage`. The public audit checks both surfaces in each
published language. A service, tutorial step or example keeps its own metadata.

The published index has six child files. Its entries must be at least as recent as their latest dated child. Both video files cover the same canonical URLs. Count each URL once. The Next route handlers own the public XML. The auxiliary build artifact from `next-sitemap` has automatic build dates disabled. No route needs Git history or source mtimes at runtime.

Comparisons display a revision separately from price and score snapshots. Only authored recommendations qualify for the extra `Article` entity. Leave an unknown first publication date unset. Commercial and legal pages can expose a genuine `lastmod` without an artificial byline. The crawler audit checks visible dates and JSON-LD on the editorial collections and pages that declare a revision.

## Links to published watch pages

Gallery cards, comparisons and exports, best-for guides, model examples and
the pay-as-you-go showcase share the published watch snapshot. A previously
redirected link now uses the same final URL as its 308, which dropped the
return parameter. Direct links that already carried a return context keep it.
Playback and recreation still use the original identifiers. Editorial watch
slugs take precedence. The snapshot grants no playback or indexing rights.

Avoid changing the revision day when replacing an internal redirect with
its identical final destination. Adding or removing an example, changing its
destination or revising its explanation calls for a separate editorial review.

## IndexNow delivery

The existing push job waits for `/sitemap.xml` to serve the expected revision before notifying IndexNow. Its `X-Sitemap-Release` header is the SHA-256 digest of `VERCEL_GIT_COMMIT_SHA`. The job compares it with the digest of the push SHA, checks the child URLs and refuses redirects. The header only identifies a release. It does not enter the sitemap or change a page date. The dry run remains local and the URL selection is unchanged.

## Watch page revisions

Migration [114](../../neon/migrations/114_video_seo_public_revision.sql) adds a nullable
`video_seo_pages.public_updated_at`. Keep `updated_at` for optimistic admin edits.
A private note or an unchanged save retains the public timestamp, including when a
legacy canonical slug is implicit or the original is a code-only watch entry.
Changes to the public fields, editorial approval or canonical path advance the public clock.
Both XML feeds, the index, the visible date, the WebPage schema and the audit use it.
Original upload timestamps are independent. Existing dates are retained because a
historical save alone does not identify which fields changed.

Apply only the reviewed migration in one transaction on a direct connection,
after testing it on a branch. It performs no backfill. The reader and editor work
with an older schema during rollout. The editorial trigger must be installed for
the separate clocks to take effect. Check the two sitemaps and their index before
and after deployment. To roll back the reader, leave the additive column in place.
Successful admin edits refresh both feeds, the sitemap index, watch page routes
and the robots inventory. A validation error or a stale writer leaves them intact.

## Publishing checklist

1. Run `pnpm seo:discovery` from the repository root. This offline check reads the source routes, localized model roster, public comparisons and gallery content. It ignores stale `.next` artifacts and temporary measurements.
2. Update MDX or route dates for a substantive change. For changed model, gallery or comparison inputs, run `pnpm seo:discovery --write --date YYYY-MM-DD` using the actual revision day. Inspect the paths in the diff. Handle distinct days in separate passes. The command keeps unchanged days and rejects a backdated revision. A non-editorial adjustment to existing inputs can be acknowledged with `pnpm seo:discovery --write --preserve`. New pages require a real date.
3. For an inventory-only change run `pnpm seo:discovery --write`. After watch approvals or pagination changes, first refresh the [gallery snapshot](ai-training-policy.md) with `pnpm seo:gallery-links --write`. This reads the public production site. It never writes to the site. Review the exact published paths, then run the offline check again.
4. Review shared content and template changes manually. Fingerprints cover localized model copy, family content, authored comparison overrides, benchmark scores, specifications and launch reviews. They cannot infer significance or detect every shared dependency. Do not refresh unrelated pages.
5. Run the tests below, the public exposure guard and the [normal delivery checks](../deployment/github-vercel.md). After production reaches READY, run `pnpm seo:public:check`. The [public audit](../engineering/ci-validation.md#public-seo) checks the XML and anonymous server response. Verify browser presentation separately when a component changes.

```sh
pnpm seo:discovery
pnpm exec tsx --tsconfig frontend/tsconfig.json --test tests/{public-discovery-dates,sitemap-index-dates,ai-training-robots,public-seo-audit,video-sitemap-lastmod}.test.ts
pnpm seo:machine:check
node scripts/run-postgres-tests.mjs pnpm exec tsx --tsconfig frontend/tsconfig.json --test tests/{video-seo-revision-postgres,admin-seo-optimistic-postgres,admin-video-seo-revalidation}.test.ts
pnpm lint:exposure
```

## Initial reconciliation on 23 December 2026

The public site at `89bb448a4` served dates on 424 of 1,662 distinct URLs. Its 871 duel URLs had none. The dated sitemap index masked these gaps. Local Git history was inconsistent across builds, and some route generators did not project any day.

- For existing comparisons, `739f6057a` introduced the decision, sources and score presentation on 21 December. The 23 December additions use `861964e51` and `3083554c1`. The shared revision does not imply a fresh generation test of every pair.
- Model pages were reconciled against substantive changes to their individual translations. Gallery changes include the prompt links in `c1e6fd165`, Seedance in `9b0aa91f8` and Kling in `861964e51`. Retain later verified manual release dates.
- The six Sora and Veo translations keep 3 November 2025 as publication day. Their source and FAQ revisions shipped in `228b67789`. The MCP docs update follows the tutorial changes in `1ea310882` and the related integration release.
- The English refund policy supplies its own 2 June 2026 date. It has no translated counterparts. Other legal pages retain their document dates or the last evidenced text release.
- Tool and product pages use dated releases for actual content changes, including `c99cf20da` for the tool and Milo revisions, and `89bb448a4` for the audio pricing release. The expiry of an offer is never a revision day.
