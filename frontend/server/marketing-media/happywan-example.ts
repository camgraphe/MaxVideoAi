import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { REVIEWED_HAPPYWAN_EXAMPLE, type MarketingImportPreview } from '@/lib/marketing-media';
import { buildHappyWanFalRequest } from '@/lib/happywan-fal-request';
import { probeExternalImportVideo } from '@/server/external-fal-import/probe';
import { headerValue, openPublicHttpsResponse } from '@/server/public-media-transport';
import { assertMarketingImportAdmin } from './import-admin';
import { importPreparedMarketingCopy, type MarketingImportDependencies, type PreparedMarketingImport } from './import-copy';
import { HAPPYWAN_EXAMPLE_IMPORT_SCHEMA, HAPPYWAN_REVIEWED_EXAMPLE_EVIDENCE_SHA256, MarketingMediaError, marketingSourceFingerprint, prepareMarketingSnapshot } from './snapshot';

const endpoint = 'alibaba/happy-wan/text-to-video';
const queue = 'https://queue.fal.run/alibaba/happy-wan/requests/';
const publicMedia = 'https://media.maxvideoai.com/editorial/public/model-examples/happywan/';
const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const duration = z.number().min(17.9).max(18.1);
const title = z.string().trim().min(1).max(200);
const prompt = z.string().min(1).max(20_000);
const request = z.object({
  prompt, duration: z.literal(18), resolution: z.literal('720p'), aspect_ratio: z.literal('21:9'), audio: z.literal(true),
}).strict();
const file = (extension: string, maximumBytes: number) => z.object({
  url: z.string().max(512), sha256: hash, size: z.number().int().positive().max(maximumBytes),
}).strict().refine(value => value.url === publicMedia + value.sha256 + '.' + extension);
const film = { model: z.literal('happywan'), endpoint: z.literal(endpoint), title };
const resultSchema = z.object({
  video: z.object({ url: z.string().url().max(2048), content_type: z.literal('video/mp4'), width: z.literal(1470),
    height: z.literal(630), file_size: z.number().int().positive(), duration }).passthrough(),
  duration,
}).passthrough();
const evidenceSchema = z.object({
  schemaVersion: z.literal(HAPPYWAN_EXAMPLE_IMPORT_SCHEMA),
  proof: z.object({ ...film, prompt, settings: request, original: file('mp4', 32 * 1024 ** 2),
    sourcePoster: file('jpg', 1024 ** 2), width: z.literal(1470), height: z.literal(630), durationSeconds: duration,
    audio: z.literal(true) }),
  intent: z.object({ ...film, payload: request }),
  submission: z.object({ status: z.literal('IN_QUEUE'), request_id: z.string().uuid(),
    response_url: z.string(), status_url: z.string() }),
  recordedResult: resultSchema,
  completedAt: z.string().datetime(),
}).strict();

// The launch film was recovered from Fal and its public original and poster
// were verified byte-for-byte before the provider's recovery window closed.
const reviewedExample = {
  providerVerifiedAt: '2026-12-07T18:32:02.037Z',
  videoDurationSec: 18.041667,
  audioDurationSec: 18.041,
} as const;

const verification = new WeakMap<PreparedMarketingImport, string>();
type VerifyOptions = { apiKey: string; fetcher?: typeof fetch; open?: typeof openPublicHttpsResponse; probe?: typeof probeExternalImportVideo };

function parseEvidence(value: unknown) {
  const validated = evidenceSchema.safeParse(value);
  if (!validated.success)
    throw new MarketingMediaError('The HappyWan example manifest is incomplete or invalid.');
  const { proof, intent, submission, recordedResult, completedAt } = validated.data;
  const resultUrl = queue + submission.request_id;
  if (submission.response_url !== resultUrl || submission.status_url !== resultUrl + '/status')
    throw new MarketingMediaError('The recorded Fal receipt does not match the HappyWan queue route.');
  const requestBody = buildHappyWanFalRequest({ engineId: 'happywan', mode: 't2v', prompt: proof.prompt,
    durationSec: 18, resolution: '720p', aspectRatio: '21:9', audio: true }).requestBody;
  if (proof.title !== intent.title
    || [proof.settings, intent.payload].some(value => marketingSourceFingerprint(value) !== marketingSourceFingerprint(requestBody)))
    throw new MarketingMediaError('The reviewed prompt and settings do not match the Fal request.');
  const providerUrl = new URL(recordedResult.video.url);
  if (providerUrl.protocol !== 'https:' || !providerUrl.hostname.endsWith('.fal.media')
    || providerUrl.port || providerUrl.search || providerUrl.hash || providerUrl.username || providerUrl.password
    || recordedResult.video.file_size !== proof.original.size
    || Math.abs(recordedResult.duration - proof.durationSeconds) > 0.05)
    throw new MarketingMediaError('The Fal result does not match the reviewed example.');
  const videoId = 'mfal_' + marketingSourceFingerprint({ provider: 'fal', endpoint, requestId: submission.request_id });
  return { proof, intent, submission, recordedResult, completedAt, resultUrl, videoId };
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
  const { proof, submission, recordedResult, resultUrl } = parsed;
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

function descriptors(proof: ReturnType<typeof parseEvidence>['proof']) {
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
  const { proof, videoId, intent, submission, recordedResult, completedAt } = parsed;
  const { original, poster } = descriptors(proof);
  const recipe = { schemaVersion: 1, surface: 'video', engineId: 'happywan', engineLabel: 'HappyWan', inputMode: 't2v',
    prompt: proof.prompt, core: { durationSec: 18, durationOption: '18', resolution: '720p', aspectRatio: '21:9',
      audio: true, iterationCount: 1 }, refs: { inputs: [] } };
  const source = {
    job: { job_id: videoId, engine_id: 'happywan', engine_label: 'HappyWan', prompt: proof.prompt,
      settings_snapshot: recipe, status: 'completed', surface: 'video', created_at: completedAt,
      duration_sec: Math.round(measured.mediaFacts.durationSec), aspect_ratio: '21:9', has_audio: true,
      video_url: original.url, thumb_url: poster.url, visibility: 'private', indexable: false, featured: false, featured_order: 0 },
    output: { width: measured.width, height: measured.height },
  };
  const plan = prepareMarketingSnapshot(source, { requireConsistentMediaKinds: true });
  const sourceRecord = { ...source, schemaVersion: HAPPYWAN_EXAMPLE_IMPORT_SCHEMA, provider: 'fal', endpoint,
    providerRequestId: submission.request_id, providerResultSha256, title: proof.title, providerSettings: proof.settings,
    observedCompletedAt: completedAt, ...(providerVerifiedAt ? { providerVerifiedAt } : {}),
    billing: 'external-no-maxvideoai-charge', measured, original, poster };
  const files = plan.media.map(media => {
    const expected = media.sourceUrl === original.url ? original : media.sourceUrl === poster.url ? poster : null;
    if (!expected) throw new MarketingMediaError('The selected files do not match the verified example.', 409);
    return { media, expected };
  });
  const fingerprint = marketingSourceFingerprint({
    schemaVersion: HAPPYWAN_EXAMPLE_IMPORT_SCHEMA, proof, intent, submission, recordedResult, completedAt,
  });
  const verified = { plan, sourceRecord, files, fingerprint };
  verification.set(verified, marketingSourceFingerprint(verified));
  return verified;
}

/** Recover only the one independently verified launch example after Fal's result expires. */
export function prepareReviewedHappyWanExample(value: unknown) {
  if (marketingSourceFingerprint(value) !== HAPPYWAN_REVIEWED_EXAMPLE_EVIDENCE_SHA256)
    throw new MarketingMediaError('Select the verified HappyWan launch manifest.', 409);
  const parsed = parseEvidence(value);
  if (parsed.videoId !== REVIEWED_HAPPYWAN_EXAMPLE.videoId)
    throw new MarketingMediaError('The reviewed HappyWan publication identity does not match.', 409);
  const { proof } = parsed;
  const original = { url: proof.original.url, sizeBytes: proof.original.size, sha256: proof.original.sha256 };
  const measured = { width: proof.width, height: proof.height, hasAudio: proof.audio, mediaFacts: {
    source: 'probe' as const, probe: 'ffprobe' as const, version: 1 as const, original,
    durationSec: reviewedExample.videoDurationSec, videoDurationSec: reviewedExample.videoDurationSec,
    containerDurationSec: reviewedExample.videoDurationSec, audioDurationSec: reviewedExample.audioDurationSec, hasAudio: true,
  } };
  const prepared = prepareVerifiedExample(parsed, measured, marketingSourceFingerprint(parsed.recordedResult), reviewedExample.providerVerifiedAt);
  const preview: MarketingImportPreview = { videoId: parsed.videoId, name: proof.title, durationSec: 18,
    resolution: '720p', width: measured.width, height: measured.height, fileCount: prepared.files.length };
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
