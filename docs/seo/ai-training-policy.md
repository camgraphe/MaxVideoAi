# Discovery of public pages by AI crawlers

The 23 December 2026 decision expands the October policy. MaxVideoAI welcomes training crawlers on its public marketing, education and published video pages. Search and answer retrieval already have their own permissions. Opening a page establishes eligibility for cooperating crawlers. It cannot establish that the page was fetched, used for training or cited. [OpenAI's crawler roles](https://developers.openai.com/api/docs/bots) describe the separate controls.

## Scope

`frontend/lib/seo/robots-text.ts` builds the host-aware response at `/robots.txt`. The protocol/API host continues to deny all crawlers. The public response retains the existing wildcard, Google-Extended, OAI-AdsBot, search and retrieval groups. Google-Extended also covers some forms of [grounding](https://developers.google.com/crawling/docs/google-extended).

GPTBot, ClaudeBot, anthropic-ai, Claude-Web, CCBot, Bytespider and cohere-ai share these rules.

- Start with `Disallow: /`. Allow each approved URL with a final `$` anchor. This keeps private descendants, tracking variants, tokens, arbitrary queries and filter views outside the inventory.
- Read static pages from `frontend/config/ai-training-public-policy.json`. The page list covers the three public language inventories and models, `/llms.txt` and verified native gallery pagination. Legal texts retain their existing search policy.
- Advertise the seven public sitemap paths and allow those exact files from the same list. No XML prefix or query variant is opened. The examples in `llms.txt` also link to `/sitemap-video-pages.xml` so readers can find the canonical watch pages without following an ID or a media URL.
- Resolve video permissions at request time from the same public, indexable, editorially approved watch data and exact canonical URLs as the video sitemaps. Require a production HTTPS watch slug. Never open `/video/*`, an ID alias, a share token, or a source file. The more specific qualified page rule takes precedence under [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html).
- Cache only the resulting watch URLs for five minutes. A slow or unavailable inventory leaves the static response in place. The admin save and marketing visibility paths invalidate the tagged list after a successful write. Other changes may take a cache refresh to appear. The watch route always enforces access separately. Crawlers may retain their own cached copy.
- Retain the published JS, CSS and font namespace and the exact reviewed rendering targets. Only add an image optimizer URL after checking its actual source, namespace, width and quality. Exclude signed URLs, owner folders, uploads, private media and customer workspaces.

Robots directives express a preference. Authentication and authorization remain the access controls. This policy changes no media host, firewall, account, storage or CDN permissions.

## Maintaining the inventory

Follow [the publishing checklist](public-dates.md) when changing public routes or editorial data. The offline validation compares the real publication projections with the checked-in inventory. A newly added family needs an explicit safety review in `training-crawl-policy.ts`.

After publishing video editorial changes or changing pagination, run `pnpm seo:gallery-links --write` from the repository root, followed by `pnpm seo:discovery --write`. The first command makes anonymous read-only requests to the production origin and requires both video sitemaps to agree. It verifies the HTML, canonical URL, indexability and matching VideoObject identity before updating local gallery links. The snapshot only chooses the outbound URL for an existing card. It grants no video visibility or watch permissions. Gallery responses and JSON-LD resolve these links without extra database calls.

Run the robots and public SEO tests, the exposure check, the normal Git release checks and `pnpm seo:public:check` after release. Review UTF-8 size against the 500,000-byte project limit and retain the other groups' fingerprints. See [Google's robots specification](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec) for crawler limits.
