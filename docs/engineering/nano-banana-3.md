# Nano Banana 3 release candidate

Google released `gemini-nano-banana-3` on 8 December 2026. MaxVideoAI uses
the existing Vertex AI service account and `generateContent` on
`locations/global`. OAuth uses the existing cloud-platform scope.
[Model reference](https://docs.cloud.google.com/gemini/platform/models/gemini/nano-banana-3)

## Vertex qualification on 9 December 2026

Authenticated requests with the MaxVideoAI project returned HTTP 200 and model
version `gemini-nano-banana-3`. The requests used the real provider with
synthetic product imagery and saved their outputs locally.

| Request | Observed raster | Dimensions |
| --- | --- | --- |
| Generate the campaign packshot | 1K JPEG | 1248 × 832 |
| Recolor the packshot | 1K JPEG | 1248 × 832 |
| Create a French 4:5 ad from the packshot | 2K JPEG | 1817 × 2272 |
| Isolate the product from the packshot | 1K RGBA PNG | 1024 × 1024 |
| Create a wide cover from the packshot | 1K JPEG | 1344 × 756 |
| Isolate the product at 4K | RGBA PNG | 4096 × 4096 |
| Generate a square at 8K | 22.8 MB JPEG | 8192 × 8192 |
| Generate The Remote Gesture from text | 2K JPEG | 2720 × 1530 |

The first MaxVideoAI offer prepares one raster per request in 1K, 2K or 4K,
with JPEG for an opaque background and PNG for a transparent background. Edits
accept up to 14 ordered references and three thinking levels. The 8K native
result qualifies provider access. Shipping 8K, layered output, SVG, masks,
custom sizes and persistent sessions requires their own delivery and pricing
review.

## Billing and recovery

The proposed USD customer amounts are $0.06, $0.09 and $0.19 for 1K, 2K and 4K
respectively. They use 1.6 times the Standard/global output-image list component,
rounded up to one cent. Reference inputs, text and reasoning are metered separately by
Google. Provider LIST estimates record the known components and leave the
effective invoice cost unknown. The canonical reader requires an active exact
cell for the new model and retains current administrator overrides.
[Google pricing](https://cloud.google.com/model-garden/pricing#nano-banana)

The 2K cinematic proof returned 458 input tokens, 1,680 output image tokens
and 3,472 thinking tokens. Its list cost was $0.077127 and its gross margin
against the $0.09 tariff was about 14.3% before payment and infrastructure costs.

One reserved job sends one Vertex POST. Transport ambiguity or a persistence
failure after receiving a result retains the same paid job for recovery.
Definite failures use the existing settlement flow. A release must verify the
current DB-backed quotes and an authorized MaxVideoAI generation and edit
through final media delivery. The website and MCP each have their own
publication and credentials checks.

## Platform capability coverage

The MaxVideoAI launch path offers one image per request, text generation and
edits with one to fourteen ordered references. It exposes 1K, 2K and 4K, all
fourteen documented aspect ratios, Minimal/Medium/High thinking, opaque JPEG
and native transparent PNG. The tested reference upload types are JPEG, PNG
and WebP, with a 7 MB limit per Nano Banana 3 input image. HEIC/HEIF decoding is
runtime-dependent. Product pages distinguish this contract from Google’s
8K, custom dimensions and aspect ratios, source-sized edits, upscaling, masks,
raster layers and layered SVG. Video/PDF inputs, Google Search grounding,
mixed text/image responses and Interactions API sessions also need their own
application integration. [Google developer guide](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-nano-banana-3)

## Marketing assets

The EN, FR and ES model pages place the opening copy and actions before the
cinematic still on mobile. Four standalone Create recipes use different images:
an editorial portrait, a restaurant menu photograph, a children’s cover and a
vertical dance campaign. The proof panels show a native 4K alpha PNG, a
localized poster edit, a product campaign composed from two exact originals
and a trail-running photograph generated from text. The PNG proof switches
backgrounds and links to the original RGBA file. Recipes load their exact
prompt, settings and ordered source originals. The manifest pins master files
and smaller WebP display copies by SHA-256. The mobile AVIF preserves both
subjects in the wide opening frame.

Fourteen editorial outputs passed the authenticated Create route with real
Vertex requests, test billing and local storage. Both sets of composition
inputs were saved through the application and matched their original hashes.
The 4K result had transparent, semitransparent and opaque pixels. The Camgraph
account could quote in the protected Git Preview. The paid attempt stopped
at the Vertex configuration check, before a supplier request or wallet debit.
Live Camgraph generation remains a release verification step.
