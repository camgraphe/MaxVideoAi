import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { REVIEWED_HAPPYWAN_EXAMPLE, type MarketingImportPreview } from '@/lib/marketing-media';
import { HAPPYWAN_ENGINE_IDS, happyWanFalEndpoint } from '@/lib/happywan';
import { buildHappyWanFalRequest } from '@/lib/happywan-fal-request';
import { probeExternalImportVideo } from '@/server/external-fal-import/probe';
import { headerValue, openPublicHttpsResponse } from '@/server/public-media-transport';
import { assertMarketingImportAdmin } from './import-admin';
import { importPreparedMarketingCopy, type MarketingImportDependencies, type PreparedMarketingImport } from './import-copy';
import { HAPPYWAN_EXAMPLE_IMPORT_SCHEMA, HAPPYWAN_REVIEWED_EXAMPLE_EVIDENCE_SHA256, MarketingMediaError, marketingSourceFingerprint, prepareMarketingSnapshot } from './snapshot';

const queue = 'https://queue.fal.run/alibaba/happy-wan/requests/';
const publicMedia = 'https://media.maxvideoai.com/editorial/public/model-examples/';
const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const duration = z.number().min(6.9).max(18.1);
const title = z.string().trim().min(1).max(200);
const prompt = z.string().min(1).max(20_000);
const request = z.object({
  prompt, duration: z.union([z.literal(7), z.literal(18)]), resolution: z.literal('720p'),
  aspect_ratio: z.enum(['16:9', '21:9']), audio: z.literal(true),
}).strict();
const file = (maximumBytes: number) => z.object({
  url: z.string().max(512), sha256: hash, size: z.number().int().positive().max(maximumBytes),
}).strict();
const film = { model: z.enum(HAPPYWAN_ENGINE_IDS), endpoint: z.string().max(128), title };
const width = z.union([z.literal(1280), z.literal(1470)]);
const height = z.union([z.literal(630), z.literal(720)]);
const receiptFields = { request_id: z.string().uuid(), response_url: z.string(), status_url: z.string() };
const comparisonProofIds = { happywan: 'happywan-atlantic-stairs', 'happywan-prime': 'happywan-prime-exit-17' } as const;
const timecode = z.string().regex(/^\d{2}:\d{2}:\d{2},\d{3}$/u);
const reviewSchema = z.object({
  proofId: z.enum([comparisonProofIds.happywan, comparisonProofIds['happywan-prime']]),
  author: z.literal('MaxVideoAI'),
  publicDate: z.literal('2026-12-07'),
  language: z.literal('en'),
  transcript: z.array(z.tuple([z.object({ from: timecode, to: timecode }).strict(), z.string().max(512)])).max(20),
}).strict();
const resultSchema = z.object({
  video: z.object({ url: z.string().url().max(2048), content_type: z.literal('video/mp4'), width,
    height, file_size: z.number().int().positive(), duration }).passthrough(),
  duration,
}).passthrough();
const evidenceSchema = z.object({
  schemaVersion: z.literal(HAPPYWAN_EXAMPLE_IMPORT_SCHEMA),
  proof: z.object({ ...film, prompt, settings: request, original: file(32 * 1024 ** 2),
    sourcePoster: file(1024 ** 2), width, height, durationSeconds: duration,
    audio: z.literal(true) }),
  intent: z.object({ ...film, payload: request }),
  submission: z.object({ status: z.literal('IN_QUEUE'), ...receiptFields }),
  completion: z.object({ status: z.literal('COMPLETED'), ...receiptFields }).strict().optional(),
  recordedResult: resultSchema,
  completedAt: z.string().datetime(),
  review: reviewSchema.optional(),
}).strict();

// Admit only the exact archived receipts, public media descriptors and editorial
// evidence for the launch film and the two MaxVideoAI comparison examples.
const reviewedExamples = new Map<string, {
  videoId?: string; videoDurationSec: number; audioDurationSec: number; providerVerifiedAt?: string;
}>([
  [HAPPYWAN_REVIEWED_EXAMPLE_EVIDENCE_SHA256, { videoId: REVIEWED_HAPPYWAN_EXAMPLE.videoId,
    videoDurationSec: 18.041667, audioDurationSec: 18.041, providerVerifiedAt: '2026-12-07T18:32:02.037Z' }],
  ['a8e5f34f2bcb2ffa1326e23fed5ad6ece5699928a1818b5c7483a291a0ac9fa7', { videoDurationSec: 7.041667, audioDurationSec: 7.041 }],
  ['c64db6ae95fffe6c44e06c5995bbf39453912e32cf55f216a736675b1fcea3b6', { videoDurationSec: 7.041667, audioDurationSec: 7.041 }],
]);

const verification = new WeakMap<PreparedMarketingImport, string>();
type VerifyOptions = { apiKey: string; fetcher?: typeof fetch; open?: typeof openPublicHttpsResponse; probe?: typeof probeExternalImportVideo };

function parseEvidence(value: unknown) {
  const validated = evidenceSchema.safeParse(value);
  if (!validated.success)
    throw new MarketingMediaError('The HappyWan example manifest is incomplete or invalid.');
  const { proof, intent, submission, completion, recordedResult, review } = validated.data;
  const endpoint = happyWanFalEndpoint(proof.model, 't2v');
  const resultUrl = queue + submission.request_id;
  if ([submission, ...(completion ? [completion] : [])].some(receipt => receipt.request_id !== submission.request_id
    || receipt.response_url !== resultUrl || receipt.status_url !== resultUrl + '/status'))
    throw new MarketingMediaError('The recorded Fal receipt does not match the HappyWan queue route.');

  const settings = proof.settings;
  const comparison = settings.duration === 7;
  const expectedAspect = comparison ? '16:9' : '21:9';
  const inDurationRange = (seconds: number) => seconds >= settings.duration - 0.1 && seconds <= settings.duration + 0.1;
  if (comparison ? (!completion || review?.proofId !== comparisonProofIds[proof.model])
    : (proof.model !== 'happywan' || Boolean(review || completion)))
    throw new MarketingMediaError('The HappyWan example is missing its matching review evidence.');
  if (proof.width !== (comparison ? 1280 : 1470) || proof.height !== (comparison ? 720 : 630)
    || !inDurationRange(proof.durationSeconds))
    throw new MarketingMediaError('The HappyWan example does not match its reviewed output format.');
  const mediaRoot = publicMedia + proof.model + '/';
  if (proof.original.url !== mediaRoot + proof.original.sha256 + '.mp4'
    || proof.sourcePoster.url !== mediaRoot + proof.sourcePoster.sha256 + '.jpg')
    throw new MarketingMediaError('The HappyWan example needs its exact published original and poster.');
  const requestBody = buildHappyWanFalRequest({ engineId: proof.model, mode: 't2v', prompt: proof.prompt,
    durationSec: settings.duration, resolution: settings.resolution, aspectRatio: expectedAspect, audio: settings.audio }).requestBody;
  if (proof.title !== intent.title || proof.model !== intent.model || proof.endpoint !== endpoint || intent.endpoint !== endpoint
    || [proof.settings, intent.payload].some(value => marketingSourceFingerprint(value) !== marketingSourceFingerprint(requestBody)))
    throw new MarketingMediaError('The reviewed prompt and settings do not match the Fal request.');
  const providerUrl = new URL(recordedResult.video.url);
  if (providerUrl.protocol !== 'https:' || !providerUrl.hostname.endsWith('.fal.media')
    || providerUrl.port || providerUrl.search || providerUrl.hash || providerUrl.username || providerUrl.password
    || recordedResult.video.file_size !== proof.original.size
    || recordedResult.video.width !== proof.width || recordedResult.video.height !== proof.height
    || [recordedResult.duration, recordedResult.video.duration].some(seconds => !inDurationRange(seconds)
      || Math.abs(seconds - proof.durationSeconds) > 0.05))
    throw new MarketingMediaError('The Fal result does not match the reviewed example.');
  const videoId = 'mfal_' + marketingSourceFingerprint({ provider: 'fal', endpoint, requestId: submission.request_id });
  return { evidence: validated.data, resultUrl, videoId };
}

async function readQueueJson(url: string, options: VerifyOptions, signal: AbortSignal): Promise<unknown> {
  const response = await (options.fetcher ?? fetch)(url, { method: 'GET', redirect: 'error', signal,
    headers: { Authorization: 'Key ' + options.apiKey } });
  if (response.status !== 200 || !response.body || (response.url && response.url !== url)) {
    await response.body?.cancel();
    throw new MarketingMediaError('Fal could not recover the recorded HappyWan request.', 502);
  }
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 1024 ** 2) throw new MarketingMediaError('The Fal result exceeds the verification limit.', 502);
      chunks.push(Buffer.from(value));
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } finally { await reader.cancel(); }
}

type MediaDescriptor = { url: string; sha256: string; sizeBytes: number; mime: string };

async function readExactMedia(url: string, expected: MediaDescriptor, open: typeof openPublicHttpsResponse,
  signal: AbortSignal, retain = false): Promise<Buffer> {
  const response = await open(url, undefined, { redirect: 'error', signal, timeoutMs: 30_000 });
  const changed = () => new MarketingMediaError('The source media does not match its verified size, type and digest.', 409);
  const digest = createHash('sha256');
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    const length = headerValue(response.headers, 'content-length');
    if (response.statusCode !== 200 || headerValue(response.headers, 'content-type')?.split(';')[0].trim().toLowerCase() !== expected.mime
      || (length !== null && Number(length) !== expected.sizeBytes)) throw changed();
    for await (const chunk of response.body) {
      signal.throwIfAborted();
      size += chunk.byteLength;
      if (size > expected.sizeBytes) throw changed();
      digest.update(chunk);
      if (retain) chunks.push(Buffer.from(chunk));
    }
    if (size !== expected.sizeBytes || digest.digest('hex') !== expected.sha256) throw changed();
    return Buffer.concat(chunks);
  } finally { response.cancel?.(); }
}

/** GET-only verification against the recorded Fal queue request and exact content-addressed public bytes. */
export async function verifyHappyWanExample(value: unknown, options: VerifyOptions) {
  const parsed = parseEvidence(value);
  const { resultUrl, evidence: { proof, submission, recordedResult } } = parsed;
  if (!options.apiKey.trim()) throw new MarketingMediaError('Fal is unavailable to verify this example.', 503);

  const signal = AbortSignal.timeout(60_000);
  const status = z.object({ request_id: z.literal(submission.request_id), status: z.literal('COMPLETED'),
    response_url: z.literal(resultUrl) }).safeParse(await readQueueJson(resultUrl + '/status', options, signal));
  if (!status.success) throw new MarketingMediaError('The recorded HappyWan request did not complete.');
  const providerResultSha256 = marketingSourceFingerprint(recordedResult);
  if (marketingSourceFingerprint(await readQueueJson(resultUrl, options, signal)) !== providerResultSha256)
    throw new MarketingMediaError('Fal returned a different result for the recorded HappyWan request.', 409);

  const { original, poster } = descriptors(proof);
  const open = options.open ?? openPublicHttpsResponse;
  const [, originalBytes, posterBytes] = await Promise.all([
    readExactMedia(recordedResult.video.url, original, open, signal),
    readExactMedia(original.url, original, open, signal, true),
    readExactMedia(poster.url, poster, open, signal, true),
  ]);
  const measured = await (options.probe ?? probeExternalImportVideo)(originalBytes, original);
  if (measured.width !== proof.width || measured.height !== proof.height || measured.hasAudio !== proof.audio
    || Math.abs(measured.mediaFacts.durationSec - proof.durationSeconds) > 0.05)
    throw new MarketingMediaError('The measured HappyWan original does not match the reviewed example.');
  await sharp(posterBytes, { limitInputPixels: 4_000_000 }).raw().toBuffer();
  return prepareVerifiedExample(parsed, measured, providerResultSha256);
}

function descriptors(proof: z.infer<typeof evidenceSchema>['proof']) {
  return {
    original: { url: proof.original.url, sizeBytes: proof.original.size, sha256: proof.original.sha256, mime: 'video/mp4' },
    poster: { url: proof.sourcePoster.url, sizeBytes: proof.sourcePoster.size, sha256: proof.sourcePoster.sha256, mime: 'image/jpeg' },
  };
}

function prepareVerifiedExample(
  parsed: ReturnType<typeof parseEvidence>,
  measured: Awaited<ReturnType<typeof probeExternalImportVideo>>,
  providerResultSha256: string,
  providerVerifiedAt?: string,
) {
  const { videoId, evidence: { proof, submission, completion, completedAt, review } } = parsed;
  const { original, poster } = descriptors(proof);
  const { model: engineId, endpoint, settings } = proof;
  const engineLabel = engineId === 'happywan-prime' ? 'HappyWan Prime' : 'HappyWan';
  const recipe = { schemaVersion: 1, surface: 'video', engineId, engineLabel, inputMode: 't2v',
    prompt: proof.prompt, core: { durationSec: settings.duration, durationOption: String(settings.duration),
      resolution: settings.resolution, aspectRatio: settings.aspect_ratio, audio: settings.audio, iterationCount: 1 }, refs: { inputs: [] } };
  const source = {
    job: { job_id: videoId, engine_id: engineId, engine_label: engineLabel, prompt: proof.prompt,
      settings_snapshot: recipe, status: 'completed', surface: 'video', created_at: completedAt,
      duration_sec: Math.round(measured.mediaFacts.durationSec), aspect_ratio: settings.aspect_ratio, has_audio: settings.audio,
      video_url: original.url, thumb_url: poster.url, visibility: 'private', indexable: false, featured: false, featured_order: 0 },
    output: { width: measured.width, height: measured.height },
  };
  const plan = prepareMarketingSnapshot(source, { requireConsistentMediaKinds: true });
  const sourceRecord = { ...source, schemaVersion: HAPPYWAN_EXAMPLE_IMPORT_SCHEMA, provider: 'fal', endpoint,
    providerRequestId: submission.request_id, providerResultSha256, title: proof.title, providerSettings: proof.settings,
    observedCompletedAt: completedAt, ...(providerVerifiedAt ? { providerVerifiedAt } : {}),
    ...(review && completion ? { editorialReview: review, providerStatus: completion.status } : {}),
    billing: 'external-no-maxvideoai-charge', measured, original, poster };
  const files = plan.media.map(media => {
    const expected = media.sourceUrl === original.url ? original : media.sourceUrl === poster.url ? poster : null;
    if (!expected) throw new MarketingMediaError('The selected files do not match the verified example.', 409);
    return { media, expected };
  });
  const fingerprint = marketingSourceFingerprint(parsed.evidence);
  const verified = { plan, sourceRecord, files, fingerprint };
  verification.set(verified, marketingSourceFingerprint(verified));
  return verified;
}

/** Recover only the specifically reviewed examples after Fal's result expires. */
export function prepareReviewedHappyWanExample(value: unknown) {
  const reviewedExample = reviewedExamples.get(marketingSourceFingerprint(value));
  if (!reviewedExample)
    throw new MarketingMediaError('Select the verified HappyWan launch manifest.', 409);
  const parsed = parseEvidence(value);
  if (reviewedExample.videoId && parsed.videoId !== reviewedExample.videoId)
    throw new MarketingMediaError('The reviewed HappyWan publication identity does not match.', 409);
  const { proof, recordedResult } = parsed.evidence;
  const original = { url: proof.original.url, sizeBytes: proof.original.size, sha256: proof.original.sha256 };
  const measured = { width: proof.width, height: proof.height, hasAudio: proof.audio, mediaFacts: {
    source: 'probe' as const, probe: 'ffprobe' as const, version: 1 as const, original,
    durationSec: reviewedExample.videoDurationSec, videoDurationSec: reviewedExample.videoDurationSec,
    containerDurationSec: reviewedExample.videoDurationSec, audioDurationSec: reviewedExample.audioDurationSec, hasAudio: true,
  } };
  const prepared = prepareVerifiedExample(parsed, measured, marketingSourceFingerprint(recordedResult), reviewedExample.providerVerifiedAt);
  const preview: MarketingImportPreview = { videoId: parsed.videoId, name: proof.title, durationSec: proof.settings.duration,
    resolution: proof.settings.resolution, width: measured.width, height: measured.height, fileCount: prepared.files.length };
  return { prepared, preview };
}

/** Publishes no placements and creates no generation, customer assets or financial records. */
export async function importHappyWanExample(
  verified: PreparedMarketingImport,
  input: { actorId: string; permissionConfirmed: boolean; approvedPlanSha256: string },
  dependencies?: MarketingImportDependencies,
) {
  if (verification.get(verified) !== marketingSourceFingerprint(verified) || input.approvedPlanSha256 !== verified.fingerprint)
    throw new MarketingMediaError('Verify the exact HappyWan import plan before copying.', 409);
  return importPreparedMarketingCopy({ ...input, prepared: verified, validateSource: db =>
    assertMarketingImportAdmin(db, input.actorId, true) }, dependencies);
}
