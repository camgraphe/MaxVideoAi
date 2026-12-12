# Sand AI MAGI-2

MAGI-2 uses the Sand AI-hosted Ark-compatible real-time endpoint. The connector uses the Sand AI organization key and keeps the accepted task ID as a string. The provider documents 4–30 whole seconds, 1080p, six fixed aspect ratios, and optional output audio. Frame requests use explicit first and last frame roles. Multimodal Create and source-video Modify use general image, video and audio references.

- [Sand AI request and status contract](https://platform.sand.ai/docs/ark-generations/)
- [Account quota and retries](https://platform.sand.ai/docs/limits/)
- [Standard supplier pricing](https://platform.sand.ai/docs/model-pricing/)

## Release

`SAND_AI_ENABLED=1` admits new jobs when the deployment has `SAND_API_KEY` and private output storage. Keep the key server-side. The switch applies to new submissions. Polling still settles previously accepted jobs while the credential is configured. The standard supplier cost input is $0.08 per output second, including native audio. A customer quote comes from the existing billing and tariff owners.

The draft includes the localized model and family routes in review. The registry gives the model a noindex route with pricing and sitemap publication off. The family gallery uses the public-noindex stage while reviewed MAGI-2 clips are prepared. Configure and verify the customer tariff, the organization's funded balance, and a measured Sand AI run before activating the commercial surfaces in the model registry.

The launch tariff uses 135 versioned USD cells in `frontend/config/magi-2-customer-tariffs.ts`. All five modes share an output-only rate of 12.8 cents per second, based on the 12 December decision to use 1.6 times standard list. Round the full output up once to the next cent. Neither audio nor input duration adds a charge. An active customer tariff state is still required. The former protected preview trial flag no longer changes prices. Keep supplier identity, wholesale prices and margin out of customer copy and public links.

For protected Preview qualification, the build checks the [Create and Milo settings](../deployment/github-vercel.md#build-guard-and-limits). Before a paid trial, use `pnpm deployment:check --preview` with the exact deployment origin and open its signed-in Create page to verify the current layout and Milo status.

The provider's create request can charge twice when retried after a lost response. One local attempt claims submission, and known task IDs use the existing direct acceptance owner. A lost response with no ID stays eligible for manual review. A terminal failure settles the wallet once. Successful jobs fetch a fresh upstream link as needed and write an owner-scoped original before completion and library projection.

## Marketing assets

The cinematic model page uses the harbor bell illustration. The family gallery uses the paper funicular image in its introduction and as its social fallback. Both were created with ImageGen and identified as illustrations in the three locales. [The asset manifest](../../frontend/config/model-cinematic-magi-illustration.json) records the prompts. The responsive hero AVIFs use the standard preparation script.

```sh
pnpm model:registry:check
node frontend/scripts/prepare-cinematic-hero-images.mjs
pnpm exec tsx --tsconfig frontend/tsconfig.json --test tests/sand-ai-magi-2.test.ts
```
