# Public watch prompts · prepared 15 December 2026

This is a release checklist. The code and the 36 reviewed editorial corrections are independent parts of the same planned release. Neither the application nor the normal migration runner executes this batch. The automatic title rule covers any eligible video with an actual prompt, including future releases.

## Local review

Inspect `scripts/seo/watch-prompts-2026-12-15.json`. Its before and after values describe 36 search titles, 13 descriptions, one H1 and two explanations. The published prompts, slugs, robots, selected inventory, media and pricing remain under their existing owners.

Generate both directions for inspection only. The script has no database connection.

```sh
frontend/node_modules/.bin/tsx --tsconfig frontend/tsconfig.json scripts/seo/watch-prompts-2026-12-15.ts --forward
frontend/node_modules/.bin/tsx --tsconfig frontend/tsconfig.json scripts/seo/watch-prompts-2026-12-15.ts --reverse
node scripts/run-postgres-tests.mjs frontend/node_modules/.bin/tsx --tsconfig frontend/tsconfig.json --test tests/watch-prompt-rollout-postgres.test.ts
```

## Joint release

1. Follow [GitHub and Vercel](../deployment/github-vercel.md) for the application. Check the branch against current main, run the deployment check and verify Quality CI. Confirm the intended public environment and database branch. Preserve a restricted snapshot of the 36 current rows including timestamps and authorship. Keep it outside Git.
2. Confirm the watch URLs still resolve to their public films, including any shortcut in `frontend/lib/examples/gallery-watch-path.ts`. Check the approved rows against the before values and verify the actual prompt and new explanation on Soft Capture and Hard Bounce. Check the references on the FPV and greenhouse films. Stop on any mismatch.
3. At the agreed release, execute the reviewed forward SQL once as one transaction in the verified database. Its guards require the unique canonical slug, matching model, approved status, inclusion in rollout and unchanged edited fields. A mismatch cancels the batch. Roll back the failed transaction before investigating. Never bypass these guards. External edits outside the targeted fields are preserved. Both directions advance updated_at and clear updated_by to avoid attributing a batch to an earlier editor.
4. A direct SQL update bypasses the admin revalidation hook. Refresh the affected watch URLs, their ID forms and video sitemaps using the production cache procedure or verify after ISR renewal (watch revalidation interval 1,800 seconds). Check rendered HTML again after regeneration. Confirm the title, canonical, robots, original prompt, visible notes, VideoObject, poster, playback, copy action and Studio handoff. Compare the public gallery dialog with the direct page. Check EN/FR/ES galleries, comparisons and Milo. Verify three direct film links in llms.txt. Follow the [ongoing checklist](../engineering/media-delivery.md#watch-seo-and-ai-discovery).
5. If reverting the content, inspect and execute the reverse transaction only when all targeted values still match the approved after state. It restores the edited copy. Historical audit fields remain in the private snapshot. Recheck caches. If reverting application behavior, revert the release commit through the usual delivery path. Either step alone leaves the other part in place.
