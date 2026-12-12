# Sand AI MAGI-2

MAGI-2 uses the Sand AI-hosted Ark-compatible real-time endpoint. The connector uses the Sand AI organization key and keeps the accepted task ID as a string. The provider documents 4–30 whole seconds, 1080p, six fixed aspect ratios, and optional output audio. Frame requests use explicit first and last frame roles. Multimodal Create and source-video Modify use general image, video and audio references.

- [Sand AI request and status contract](https://platform.sand.ai/docs/ark-generations/)
- [Account quota and retries](https://platform.sand.ai/docs/limits/)
- [Standard supplier pricing](https://platform.sand.ai/docs/model-pricing/)

## Release

`SAND_AI_ENABLED=1` admits new jobs when the deployment has `SAND_API_KEY` and private output storage. Keep the key server-side. The switch applies to new submissions. Polling still settles previously accepted jobs while the credential is configured. The standard supplier cost input is $0.08 per output second, including native audio. A customer quote comes from the existing billing and tariff owners.

The registry enables the model, pricing, sitemap, navigation and New badge. The family gallery uses the indexed stage in English, French and Spanish. Both published comparisons use a common 5 s, 1080p, 16:9 text scenario with audio. Recheck that both quotes are available before release.

Production requires the server-only key, admission switch and existing Marketing Media read flag. Keep the trial switch scoped to Preview. Review the committed candidate against current main with `pnpm deployment:check` and use the [Git release process](../deployment/github-vercel.md). Verify both site and API domains after deployment.

The launch tariff uses 135 versioned USD cells in `frontend/config/magi-2-customer-tariffs.ts`. All five modes share an output-only rate of 12.8 cents per second, based on the 12 December decision to use 1.6 times standard list. Round the full output up once to the next cent. Neither audio nor input duration adds a charge. An active customer tariff state is still required. The former protected preview trial flag no longer changes prices. Keep supplier identity, wholesale prices and margin out of customer copy and public links.

For protected Preview qualification, the build checks the [Create and Milo settings](../deployment/github-vercel.md#build-guard-and-limits). Before a paid trial, use `pnpm deployment:check --preview` with the exact deployment origin and open its signed-in Create page to verify the current layout and Milo status.

The provider's create request can charge twice when retried after a lost response. One local attempt claims submission, and known task IDs use the existing direct acceptance owner. A lost response with no ID stays eligible for manual review. A terminal failure settles the wallet once. Successful jobs fetch a fresh upstream link as needed and write an owner-scoped original before completion and library projection.

## Marketing media at release

The [nine reviewed publications](../../frontend/config/magi-2-reviewed-films.json) and their [watch aliases](../../frontend/config/magi-2-public-watch-identities.json) belong to the same Camgraph jobs across environments. Use **Marketing media** on the main database. The launch copies are already ready and private. Their S3 objects are accessible to anyone with the direct link. A deployment alone does not publish a copy.

1. Match the existing record for each job by video ID, copy ID and original MP4 digest. Verify its ready state, thumbnail, preview, references and audio. If a copy changed, recheck its provenance before releasing it. Reuse the matching copy. Leave the private source, generation receipt and personal library unchanged.
2. With publication approval, use **Publish on site** on each of the nine existing copies. This changes visibility and discovery settings of the copies. Confirm each `/video/` route resolves to the same job. Individual watch indexing follows the separate Video SEO process.
3. In **Galleries → Collection maintenance**, reuse or create the model collection `examples-magi-2` and the family collection `family-magi`. Select the existing jobs once per destination. Use the first four items below as the family opening. Keep this order for the full selection. The model page reads its own public collection and shows the films in the hero, four modes and workshop. The model gallery pairs the portrait short and landscape short. Both have a player, a prompt, and a public watch link.
4. The global `examples` destination uses manual curation. Read its latest revision, append only missing IDs, keep its opening and exclusions and save through the editor. If a revision changes, reload the current order before applying the additions. Reopen each destination and confirm each ID appears once.
5. Check the three language versions and the two comparisons. Open all nine watch pages with the audio control. Check input counts, current estimates, prompt handoff and playback after a seek. Never submit a billable generation as part of this verification.

| Order | Watch slug | Placement | Input files | Output seconds |
| --- | --- | --- | ---: | ---: |
| 1 | magi-2-santa-cruz | Text | 0 | 21 |
| 2 | magi-2-coffee | Vertical animation (9:16) | 0 | 10 |
| 3 | magi-2-cinema-wave | Hero, first frame | 1 | 12 |
| 4 | magi-2-boutonniere-vesper | Video edit | 2 | 12 |
| 5 | magi-2-desert-watch | Watch and character | 2 | 30 |
| 6 | magi-2-a-toi-flamenco | Prompt workshop | 0 | 12 |
| 7 | magi-2-greenhouse | First and last frames | 2 | 6 |
| 8 | magi-2-boutonniere-original | Source performance | 0 | 12 |
| 9 | magi-2-le-dernier-depart | Paper funicular, first frame | 1 | 8 |

Vesper uses the corrected market shot from `magi-2-vesper-edit` in the [public video source inventory](../../frontend/config/public-video-sources.json). Playback requires the matching published job and original copy. Prompt reuse keeps the native recipe and its two inputs. The edited master has no second watch identity, playlist entry or generation charge. The browser can receive the CDN URL while the authorization check still uses the stored publication URL.

To withdraw a film, remove its placements through the editor and make its marketing copy private. Recheck the gallery, model page, watch URL and related comparisons. For a service incident, pause new admissions without disrupting settlement of accepted tasks. Keep the storage and the source jobs intact. Follow [Marketing Media](marketing-media.md) for withdrawal or a separate storage purge.

## Artwork

[The MAGI-2 model card](https://huggingface.co/sand-ai/MAGI-2-preview) points to the [original Magi logo](https://raw.githubusercontent.com/SandAI-org/MAGI-1/main/figures/logo_black.png). The local wordmark displays that PNG, SHA-256 `b06ed34579bf1f4bb1917c75321fe37dd4673f5a49c31d5381acb504f19d386a`. The two compact SVGs reproduce its three-panel symbol in light and dark tones. Use the shared [brand registry](../../frontend/src/lib/brand-partners.ts) for all placements.

The harbor bell is a fallback. The paper funicular is the input frame for Le dernier départ. Its published clip and input come from the same authorized marketing copy. The static family image is reserved for social metadata when no gallery poster is available. The [illustration manifest](../../frontend/config/model-cinematic-magi-illustration.json) records the prompts. If a reviewed video is missing or withdrawn, the model page can show its fallback illustration. Only public, rechecked films enter the demonstrations.

```sh
pnpm model:registry:check
pnpm model:launch-assets:check
pnpm exec tsx --tsconfig frontend/tsconfig.json --test tests/{magi-2-launch,magi-2-benchmark,sand-ai-magi-2,sand-ai-poll-postgres,marketing-media-postgres,compare-page-pricing-display}.test.ts
```
