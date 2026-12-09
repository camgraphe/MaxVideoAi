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

The first MaxVideoAI offer prepares one raster per request in 1K, 2K or 4K,
with JPEG for an opaque background and PNG for a transparent background. Edits
accept up to 14 ordered references and three thinking levels. The 8K native
result qualifies provider access. Shipping 8K, layered output, SVG, masks,
custom sizes and persistent sessions requires their own delivery and pricing
review.

## Billing and recovery

The candidate applies the Nano Banana 2.1 pricing method. The proposed USD
customer amounts are $0.07, $0.11 and $0.23 for 1K, 2K and 4K respectively.
They use twice the Standard/global output-image list component, rounded up to
one cent. Reference inputs, text and reasoning are metered separately by
Google. Provider LIST estimates record the known components and leave the
effective invoice cost unknown. The canonical reader requires an active exact
cell for the new model and retains current administrator overrides.
[Google pricing](https://cloud.google.com/model-garden/pricing#nano-banana)

One reserved job sends one Vertex POST. Transport ambiguity or a persistence
failure after receiving a result retains the same paid job for recovery.
Definite failures use the existing settlement flow. A release must verify the
current DB-backed quotes and an authorized MaxVideoAI generation and edit
through final media delivery. The website and MCP each have their own
publication and credentials checks.

## Marketing assets

The EN, FR and ES model pages use the existing cinematic template. Four
recipes load the exact prompt, settings and reviewed source into Image. The
manifest pins the originals and the smaller WebP display copies by SHA-256.
The comparator shows the actual source for the amber recolor. The cutout
preserves the provider PNG and its verified alpha in both asset roles.
Uploaded edit references use the ordinary owned-media checks. The demo
packshot is admitted only at its exact first-party path, with its content hash
checked before submission.
