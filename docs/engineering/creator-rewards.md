# Creator rewards pilot

The French creator section opens on the program at `/fr/createurs`. Its gallery at `/fr/createurs?vue=galerie` combines dated historical observations from MaxVideoAI's own accounts with public posts approved by staff. Each item opens its original publication. The creator's private workspace accepts posts, issues a personal link, shows review decisions and lists credit lots and expiration dates. The review queue lives at `/admin/creator-rewards`.

## Try the complete flow locally

Use an isolated checkout with Node 22, pnpm and PostgreSQL 17 installed. From the repository root run `pnpm install --frozen-lockfile`, then `pnpm preview:creator-rewards`. The process starts the real Next app, a temporary PostgreSQL database and the project's loopback authentication fixture. It binds to the local machine and supplies its own environment. The two test roles share cookies in a browser. Use separate browser profiles to keep both signed in at once.

1. Open `http://127.0.0.1:44620/fr/createurs?vue=programme` for current terms. Open `http://127.0.0.1:44621` and choose the creator to join and copy the personal link.
2. Submit the canonical social post URL or a TikTok share URL. Indicate where the creator mentions MaxVideoAI. For a cross-post, select the previously submitted original. Open the team role from the persona chooser to admit the creator, review their prior posts, open the sources and compare the creative.
3. Record the verified account, brand mention, personal link, commercial disclosure and the dated view evidence. Views eligible for rewards are organic. The public counter can include other views. Reopen the creator's workspace to see the decision, issued lots and expiration times.
4. Submit another network's URL for the same work, or request a new reading. The ledger records a publication once per eligible network and pays only the increase over the highest view bonus previously awarded for that work. Withdrawal takes a community post out of the public gallery. The private audit trail remains available.
5. The administrator's simulator accepts draft rates and thresholds. Open **Paramètres du pilote** to change the number of seats, total budget, credit expirations or observation window. The personal ceiling and overall budget are independent. Compare the sample award and export a proposed version for review. With the preview running, `node scripts/qa/creator-rewards-preview.mjs` checks mobile and desktop navigation, both roles and the simulator download. Ending the preview discards the fixture accounts, database and grants.

## Edit terms before activation

`frontend/config/creator-reward-policies.json` owns the amounts in USD cents, eligible platforms, durations, view tiers and pilot limits. The admin simulator uses the same tier function as the ledger. An exported candidate retains prior policy versions. Review the file, select the new active version and run `pnpm test:creator-rewards`. Admission stores each member’s reward rates, eligibility, personal ceiling and lot durations in a policy snapshot. Every new award checks the active catalog’s overall budget against issuance across all versions. Lowering the overall budget can therefore stop new grants to earlier cohorts.

The initial proposal grants 300 cents on admission (14 days), 200 cents for an original publication and 50 cents on each additional eligible network. The three cumulative organic-view bonuses are 500 cents at 2,000 views, 700 at 10,000 and 2,000 at 50,000. Each observation uses one post's verified organic views during the 30 days following the original submission. Publication and view awards last 30 days. Five admissions, 3,000 cents per creator and 15,000 cents overall are configurable pilot ceilings. A component that would exceed an applicable ceiling is skipped in full. A zero base publication rate still allows an eligible work to earn its view bonus.

## Link and metadata evidence

`/r/<code>` records aggregate daily requests and redirects to a fixed local product destination with campaign parameters. HEAD requests and identified prefetches do not increment the count. The dashboard displays clicks. Unique visitors, new signups and purchases require independent analytics attribution.

Supported public post URLs are normalized to stable network identifiers. Mobile TikTok short links resolve only through TikTok's own limited redirect shapes. Public TikTok and YouTube oEmbed supply titles and author names when available. Set optional server-only `CREATOR_YOUTUBE_DATA_API_KEY` to read public YouTube descriptions, publication dates and view totals. Detection checks brand spellings and exact link hosts in the returned text. Missing metadata, a mention visible only on screen or heard in audio, organic reach, account ownership and cross-network content identity require human review. Reviewers can use the creator's timecode, profile link, and native analytics. The system never downloads the submitted media. Instagram and X currently use manual review. [YouTube video resource](https://developers.google.com/youtube/v3/docs/videos) · [TikTok embed metadata](https://developers.tiktok.com/doc/embed-videos/)

## Ledger and rollout

Apply `neon/migrations/111_creator_wallet.sql` and `112_creator_rewards_program.sql` to the intended migrated database before enabling `CREATOR_REWARDS_ENABLED=1`. No schema is created by a page visit. The flag defaults off. A pilot preview needs its own database and test identities. Publishing these terms, enabling production and admitting actual accounts are separate operational actions.

Grant records carry a unique issue identifier and deadline. Receipt allocations fund eligible USD Seedance 2.0 Mini/Fast generation from the earliest-expiring available lot. The ordinary wallet covers any remaining quoted cost. Refunds return the restricted portion to the original lots with their original deadlines. Creator credit spending eligibility lives in `frontend/lib/creator-credit-engines.ts`; the wallet migration enforces the same engine list. Keep the two in sync when changing engine scope. The lots remain spendable under their financial rules if the program admission surface is later disabled.

Re-run `pnpm test:creator-rewards`, the affected billing and generation suites, frontend TypeScript and the actual two-role preview when changing policy or settlement. Evaluate provider spend separately from the face value of credit issued.
