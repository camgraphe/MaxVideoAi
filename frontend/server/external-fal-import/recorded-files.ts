import { createHash } from 'node:crypto';
import { z } from 'zod';
import { importDigest, type ExternalFalImport } from './contract';
import { isHappyWanEngineId } from '@/lib/happywan';

const file = z.object({ utf8: z.string().min(1).max(2 * 1024 * 1024), sha256: z.string().regex(/^[a-f0-9]{64}$/) }).strict();
const schema = z.object({ format: z.literal('maxvideoai-recorded-fal-files-v1'), assembledAt: z.string().datetime(),
  files: z.object({ request: file, receipt: file, submission: file, status: file, result: file }).strict(),
}).strict();

const happyWanSchema = z.object({ format: z.literal('maxvideoai-happywan-recorded-files-v1'), assembledAt: z.string().datetime(),
  files: z.object({ intent: file, submission: file, status: file, result: file }).strict(),
}).strict();
type RecordedInput = Pick<ExternalFalImport, 'engineId' | 'endpoint' | 'mode' | 'providerRequestId' | 'providerInput' | 'videoSha256'>;

function readFiles<Key extends string>(files: Record<Key, z.infer<typeof file>>) {
  return Object.fromEntries((Object.keys(files) as Key[]).map(name => {
    const record = files[name];
    if (createHash('sha256').update(record.utf8).digest('hex') !== record.sha256) throw new Error('IMPORT_RECORDED_FILE_HASH');
    const data: unknown = JSON.parse(record.utf8);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('IMPORT_RECORDED_FILE_OBJECT');
    return [name, data];
  })) as Record<Key, Record<string, unknown>>;
}

/** A later envelope of original separate files, never a manufactured contemporaneous event log.
 * The enclosing manifest hashes this envelope; each original UTF-8 file stays byte-identical.
 * Live bound GETs and durable media verification remain mandatory in the evidence owner. */
export function readExternalFalRecordedFiles(input: RecordedInput, serialized: string): string | null {
  let candidate: unknown;
  try { candidate = JSON.parse(serialized); } catch { return null; }
  if (!candidate || typeof candidate !== 'object' || !('format' in candidate)) return null;
  if (candidate.format === 'maxvideoai-kling45-recorded-files-v1') return readPreviewRecordedFiles(input, candidate);
  if (candidate.format === 'maxvideoai-happywan-recorded-files-v1') return readHappyWanRecordedFiles(input, candidate);
  if (candidate.format !== 'maxvideoai-recorded-fal-files-v1') return null;
  if (input.engineId !== 'kling-v4-flash') throw new Error('IMPORT_RECORDED_FILES_ENGINE');
  const bundle = schema.parse(candidate);
  const { request, receipt, submission, status, result } = readFiles(bundle.files);
  const resultUrl = `https://queue.fal.run/kling/v4/requests/${input.providerRequestId}`;
  const started = Date.parse(String(receipt.startedAt)), completed = Date.parse(String(receipt.completedAt));
  if (typeof request.id !== 'string' || !request.id || request.id !== receipt.id
    || request.model !== input.endpoint || receipt.model !== input.endpoint || receipt.mode !== input.mode
    || importDigest(request.payload) !== importDigest(input.providerInput)
    || receipt.attempts !== 1 || receipt.status !== 'completed' || receipt.requestId !== input.providerRequestId
    || receipt.sha256 !== input.videoSha256 || receipt.responseUrl !== resultUrl || receipt.statusUrl !== resultUrl + '/status'
    || !Number.isFinite(started) || !Number.isFinite(completed) || completed < started || Date.parse(bundle.assembledAt) < completed
    || submission.request_id !== input.providerRequestId || submission.response_url !== resultUrl || submission.status_url !== resultUrl + '/status'
    || status.status !== 'COMPLETED' || status.request_id !== input.providerRequestId
    || status.response_url !== resultUrl || status.status_url !== resultUrl + '/status') {
    throw new Error('IMPORT_RECORDED_FILES_BINDING');
  }
  return importDigest(result);
}

function readHappyWanRecordedFiles(input: RecordedInput, candidate: unknown) {
  if (!isHappyWanEngineId(input.engineId)) throw new Error('IMPORT_RECORDED_FILES_ENGINE');
  const { intent, submission, status, result } = readFiles(happyWanSchema.parse(candidate).files);
  const resultUrl = `https://queue.fal.run/alibaba/happy-wan/requests/${input.providerRequestId}`;
  // The cinematic captures used model/payload. The mode canaries used the Fal suffix and input.
  const modeCapture = intent.mode === input.endpoint.split('/').at(-1) && !('payload' in intent) && !('model' in intent);
  const filmCapture = intent.model === input.engineId && !('input' in intent) && !('mode' in intent);
  const body = modeCapture ? intent.input : filmCapture ? intent.payload : undefined;
  const bound = (record: Record<string, unknown>) => record.request_id === input.providerRequestId
    && record.response_url === resultUrl && record.status_url === resultUrl + '/status';
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || intent.endpoint !== input.endpoint || importDigest(body) !== importDigest(input.providerInput)
    || !bound(submission) || !['IN_QUEUE', 'IN_PROGRESS', 'COMPLETED'].some(state => state === submission.status)
    || !bound(status) || status.status !== 'COMPLETED'
    || !result.video || typeof result.video !== 'object' || !('url' in result.video) || typeof result.video.url !== 'string' || !result.video.url) {
    throw new Error('IMPORT_RECORDED_FILES_BINDING');
  }
  return importDigest(result);
}

const previewFiles = z.object({
  format: z.literal('maxvideoai-kling45-recorded-files-v1'), assembledAt: z.string().datetime(),
  files: z.object({ started: file, ack: file, status: file, result: file }).strict(),
}).strict();

/** Four unmodified local receipts. Expiry prevents a conversion, not the adoption of the original. */
function readPreviewRecordedFiles(input: RecordedInput, candidate: unknown) {
  if (input.engineId !== 'kling-v4-5-preview') throw new Error('IMPORT_RECORDED_FILES_ENGINE');
  const bundle = previewFiles.parse(candidate);
  const { started, ack, status, result } = readFiles(bundle.files);
  const url = `https://queue.fal.run/kling/v4.5-preview/requests/${input.providerRequestId}`;
  const bound = (record: Record<string, unknown>) => record.request_id === input.providerRequestId
    && record.response_url === url && record.status_url === url + '/status' && record.cancel_url === url + '/cancel';
  const time = Date.parse(String(started.time));
  const output = z.object({ video: z.object({ url: z.string().url() }),
    draft_id: z.string().min(1).nullish(), draft_expires_at: z.number().int().positive().nullish() }).safeParse(result);
  if (!Number.isFinite(time) || time > Date.parse(bundle.assembledAt)
    || started.endpoint !== input.endpoint || !started.inputs || importDigest(started.inputs) !== importDigest(input.providerInput)
    || !bound(ack) || !['IN_QUEUE', 'IN_PROGRESS', 'COMPLETED'].includes(String(ack.status))
    || !bound(status) || status.status !== 'COMPLETED' || !output.success
    || (input.providerInput.resolution === '480p'
      ? !output.data.draft_id || !output.data.draft_expires_at || output.data.draft_expires_at <= time
      : output.data.draft_id != null || output.data.draft_expires_at != null)) {
    throw new Error('IMPORT_RECORDED_FILES_BINDING');
  }
  return importDigest(result);
}
