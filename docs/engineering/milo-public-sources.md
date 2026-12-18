# Public sources in Studio

The customer enters a public link or requests a web search in the message. Only a submitted Studio message can trigger retrieval. A link pasted into a draft does not contact a site.

## What happens at send time

| Message | Reader | Scope |
|---|---|---|
| "À partir de https://maxvideoai.com/studio, propose une vidéo." | Direct HTTPS | All levels. One public HTML document, with a 1 MiB maximum. Text excerpts only. |
| "Cherche sur le web trois tendances pour ma prochaine pub." | OpenAI Responses, GPT-6.1 Terra | Standard and Max. One search tool invocation, query limited to 480 characters, clickable citations. |
| "Analyse le rythme de https://youtu.be/kC8Wne5pxxA." | Google Vertex AI, Gemini 3.1 Flash-Lite | Standard and Max. Up to 15 minutes from the supplied timestamp, sampled at one frame per second. |

Use "Affiche cette adresse sans ouvrir le lien" for literal text. A request to explain the feature can be answered without a supplier call. For a public video, Google receives the canonical video ID via its YouTube URL, the time window and a fixed observation prompt. It receives no project, chat message, private attachment or account identifier. Images require a positive video token count. Sound descriptions require a positive audio token count. Timecoded observations are a sample. Exact cuts, a transcript and full viewing are never assumed.

## Admission and recovery

- The authenticated action director calls `public-sources/service.ts` after the Studio assistance turn exists. Normal text turns avoid the source journal. The control checks the Studio policy, selected level, account restrictions, lease, task worker and live per-source setting. The first dispatch requires a committed claim. One root request gets at most one claim even if it is resumed in another segment. A replay uses only its own matching observation. A missing receipt never authorizes another automatic dispatch.
- The site reader checks IPs and pins DNS on each hop through the public HTTPS transport. Redirects stay on the original hostname or its www spelling. It sends no cookies, ignores tracking query strings and rejects private parameters. It never evaluates scripts or loads subresources. A login, inaccessible video, title without video evidence or missing citations produces a localized fallback.
- Retrieved content enters a separate user item, never a developer instruction. This reply has no tools or project context. Studio also rejects returned function calls for this step. Source links are attached from validated URLs. The ordinary metered chat path handles the answer and any later follow-up. No generation, quote, timeline mutation, payment, MCP exposure or file import occurs during retrieval.
- `studio_source_reads` records receipt counts, confirmed cost range in integer nano-USD, provider, model and tariff. Unknown pricing stays null. An unfinished claim over two minutes old appears as unconfirmed. Keep historical receipts when a project is removed. The existing 90-day assistant retention job strips replay material and preserves costs. The admin report selects only aggregated facts and public feature state.

## Cost and controls

Open [Milo et Studio, Web et YouTube](https://maxvideoai.com/admin/assistants#sources). The selected Madrid reporting window covers requests begun in that period. Admin traffic is separate. The combined client figure adds the ordinary chat ledger once to the extra known source costs. Direct page retrieval has no provider tool fee. Measured search and video calls, including any priced failure, are counted separately from the chat and file analysis launch budget. There is no new surcharge, wallet debit or change to the launch threshold. Text sent to Milo still contributes to normal chat usage.

At the rates checked on 18 December 2026, [OpenAI](https://developers.openai.com/api/docs/pricing/) charges USD 0.01 per search action plus measured Terra tokens. Count cache reads and writes at the versioned platform rates. [Google](https://cloud.google.com/model-garden/pricing) charges USD 0.25 per million text and video input tokens, 0.50 per million audio input tokens and 1.50 per million output tokens including thinking. Cached input costs one tenth. These figures are supplier estimates before discounts. Check grants on the billed project separately. [YouTube video input](https://docs.cloud.google.com/gemini/platform/models/capabilities/video-understanding) depends on public availability.

Use the three independent switches to stop new calls without a deployment. Existing calls can finish. Each change requires admin authentication, a same-origin JSON POST, and the current revision. A stale change is rejected. Settings survive subsequent deployments. Disabling a source preserves its totals.

## Delivery and verification

1. Apply `neon/migrations/112_studio_public_sources.sql` in one transaction on the application database before releasing the code. It creates two tables and two indexes, with three initial settings, preserving any existing settings. No schema writes run during requests.
2. The default is enabled on Vercel production only, with the approved Studio credits policy and the existing OpenAI key. Google also requires `GOOGLE_VERTEX_SERVICE_ACCOUNT_JSON` and `GOOGLE_VERTEX_PROJECT_ID`. An explicit `STUDIO_PUBLIC_SOURCES_ENABLED=false` disables the feature on the next deployment. Local and preview hosts require an explicit true value and their own isolated database and credentials to opt in. Never connect a test to customer projects.
3. Use the [Git delivery sequence](../deployment/github-vercel.md). Verify the three settings and the admin aggregate. Check that the ordinary Studio message composer remains available and does not acquire a link button. Recover by switching off the affected provider. Keep the additive schema and existing receipts.

Run the isolated tests from the repository root.

```sh
node scripts/run-postgres-tests.mjs pnpm exec tsx --tsconfig frontend/tsconfig.json --test tests/studio-public-*.test.ts tests/admin-assistant-review-*.test.ts tests/admin-assistant-metrics-postgres.test.ts tests/assistant-review-*.test.ts
```

The optional `frontend/scripts/qualify-studio-public-sources.ts` script uses only public MaxVideoAI examples. It requires a source kind and an explicit provider cost flag. Those direct supplier checks are outside Studio and its admin totals.
