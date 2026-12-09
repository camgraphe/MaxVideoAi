export { isAllowedAssetHost } from './asset-url-policy';
import { StorageUploadError, buildObjectKey, isStorageKeyWithinUserPrefix, getObjectKeySizeBytes, MAX_SAFE_OBJECT_KEY_BYTES } from './storage-keys';
export { StorageUploadError, buildObjectKey, isStorageKeyWithinUserPrefix } from './storage-keys';
import { extractObjectKeyFromUrl } from './storage-read';
export { extractObjectKeyFromUrl, extractStorageKeyFromUrl, createSignedDownloadUrl, isOwnedMediaStorageKey, ownedMediaStorageKeyForUrl } from './storage-read';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createHash, randomUUID } from 'crypto';
import { createReadStream } from 'node:fs';
import { ensureAssetSchema } from '@/lib/schema';
import { query } from '@/lib/db';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { privateMediaStorageLeaf, privateMediaStorageScopeForKey, type PrivateMediaStorageScope } from './private-media-storage';

export type UploadResult = {
  url: string;
  key: string;
  width: number | null;
  height: number | null;
  size: number;
  mime: string;
};

const S3_BUCKET = (process.env.S3_BUCKET || '').trim();
const S3_REGION = (process.env.S3_REGION || '').trim();
const S3_ACCESS_KEY_ID = (process.env.S3_ACCESS_KEY_ID || '').trim();
const S3_SECRET_ACCESS_KEY = (process.env.S3_SECRET_ACCESS_KEY || '').trim();
const S3_PUBLIC_BASE_URL = (process.env.S3_PUBLIC_BASE_URL || '').trim();
const S3_UPLOAD_ACL = (process.env.S3_UPLOAD_ACL || '').trim();
const S3_CACHE_CONTROL = (process.env.S3_CACHE_CONTROL || 'public, max-age=3600').trim();

let s3Client: S3Client | null = null;
export const MCP_REFERENCE_STAGING_STORAGE_PREFIX = 'mcp-reference-staging/';

function getS3Client(): S3Client {
  if (!s3Client) {
    if (!S3_BUCKET) throw new Error('S3_BUCKET is missing');
    if (!S3_REGION) throw new Error('S3_REGION is missing');
    if (!S3_ACCESS_KEY_ID) throw new Error('S3_ACCESS_KEY_ID is missing');
    if (!S3_SECRET_ACCESS_KEY) throw new Error('S3_SECRET_ACCESS_KEY is missing');

    s3Client = new S3Client({
      region: S3_REGION,
      credentials: {
        accessKeyId: S3_ACCESS_KEY_ID,
        secretAccessKey: S3_SECRET_ACCESS_KEY,
      },
    });
  }
  return s3Client;
}

function inferExtension(mime: string, fallback = 'bin'): string {
  // MPEG audio is stored as MP3; the MIME subtype is not its file extension.
  if (mime.split(';', 1)[0]?.trim().toLowerCase() === 'audio/mpeg') return 'mp3';
  const match = mime.match(/^[^/]+\/([^;]+)/);
  if (!match) return fallback;
  return match[1].toLowerCase();
}

function getPngDimensions(data: Buffer): { width: number; height: number } | null {
  if (data.length < 24) return null;
  if (data.readUInt32BE(12) !== 0x49484452) return null;
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  return { width, height };
}

function getJpegDimensions(data: Buffer): { width: number; height: number } | null {
  if (data.length < 4 || data.readUInt16BE(0) !== 0xffd8) return null;
  let offset = 2;
  while (offset + 9 < data.length) {
    const marker = data.readUInt16BE(offset);
    offset += 2;
    const length = data.readUInt16BE(offset);
    if (length < 2) return null;
    if (marker >= 0xffc0 && marker <= 0xffcf && marker !== 0xffc4 && marker !== 0xffc8 && marker !== 0xffcc) {
      if (offset + 5 >= data.length) return null;
      const height = data.readUInt16BE(offset + 3);
      const width = data.readUInt16BE(offset + 5);
      return { width, height };
    }
    offset += length;
  }
  return null;
}

function getWebpDimensions(data: Buffer): { width: number; height: number } | null {
  if (data.length < 30) return null;
  if (data.toString('ascii', 0, 4) !== 'RIFF' || data.toString('ascii', 8, 12) !== 'WEBP') {
    return null;
  }
  const chunkType = data.toString('ascii', 12, 16);
  if (chunkType === 'VP8L') {
    const chunk = data.subarray(21);
    if (chunk.length < 5) return null;
    const width = (chunk[1] | ((chunk[2] & 0x3f) << 8)) + 1;
    const height = ((chunk[2] >> 6) | (chunk[3] << 2) | ((chunk[4] & 0x0f) << 10)) + 1;
    return { width, height };
  }
  if (chunkType === 'VP8X') {
    const width = 1 + data.readUIntLE(24, 3);
    const height = 1 + data.readUIntLE(27, 3);
    return { width, height };
  }
  if (chunkType === 'VP8 ') {
    const rawWidth = data.readUInt16LE(26) & 0x3fff;
    const rawHeight = data.readUInt16LE(28) & 0x3fff;
    return { width: rawWidth, height: rawHeight };
  }
  return null;
}

function getImageDimensions(buffer: Buffer, mime: string): { width: number | null; height: number | null } {
  try {
    if (mime === 'image/png') {
      const dims = getPngDimensions(buffer);
      if (dims) return dims;
    } else if (mime === 'image/jpeg' || mime === 'image/jpg') {
      const dims = getJpegDimensions(buffer);
      if (dims) return dims;
    } else if (mime === 'image/webp') {
      const dims = getWebpDimensions(buffer);
      if (dims) return dims;
    }
  } catch {
    // ignore parse errors
  }
  return { width: null, height: null };
}

function buildStorageLeafName(params: { mime: string; fileName?: string | null }): string {
  const safeMime = params.mime || 'application/octet-stream';
  const inferredExtension = inferExtension(safeMime, 'bin');
  const fallbackExtension = (() => {
    const original = params.fileName?.trim();
    if (!original) return inferredExtension;
    const match = original.match(/\.([a-zA-Z0-9]{1,10})$/);
    return match?.[1]?.toLowerCase() || inferredExtension;
  })();
  return `${randomUUID()}.${fallbackExtension}`;
}

function buildPublicUrl(key: string): string {
  if (S3_PUBLIC_BASE_URL) {
    return `${S3_PUBLIC_BASE_URL.replace(/\/+$/, '')}/${key}`;
  }
  const host = S3_REGION ? `${S3_BUCKET}.s3.${S3_REGION}.amazonaws.com` : `${S3_BUCKET}.s3.amazonaws.com`;
  return `https://${host}/${key}`;
}

export function buildPublicStorageUrl(key: string): string {
  return buildPublicUrl(key);
}

export function createStorageFileKey(params: {
  mime: string;
  userId?: string | null;
  fileName?: string | null;
  prefix?: string;
}): string {
  return buildObjectKey({
    prefix: params.prefix ?? 'files',
    userId: params.userId ?? 'anonymous',
    leafName: buildStorageLeafName({ mime: params.mime || 'application/octet-stream', fileName: params.fileName }),
  });
}

export async function uploadImageToStorage(params: {
  data: Buffer;
  mime: string;
  userId?: string | null;
  fileName?: string | null;
  prefix?: string;
  contentAddressed?: boolean;
  resolveContentAddressedKey?: (key: string) => Promise<string>;
  acl?: string | null;
  cacheControl?: string;
  privateStorageScope?: PrivateMediaStorageScope;
  beforeUpload?: (key: string) => Promise<void>;
  signal?: AbortSignal;
}): Promise<UploadResult> {
  const client = getS3Client();
  const safeMime = params.mime && params.mime.startsWith('image/') ? params.mime : 'image/png';
  let key = params.contentAddressed
    ? buildObjectKey({
        prefix: `${params.prefix ?? 'uploads'}/by-content`,
        userId: createHash('sha256').update(params.userId ?? 'anonymous').digest('hex').slice(0, 32),
        leafName: privateMediaStorageLeaf(`${createHash('sha256').update(params.data).digest('hex')}.${inferExtension(safeMime)}`, params.privateStorageScope),
      })
    : buildObjectKey({
        prefix: params.prefix,
        userId: params.userId,
        leafName: privateMediaStorageLeaf(buildStorageLeafName({ mime: safeMime, fileName: params.fileName }), params.privateStorageScope),
      });

  if (params.contentAddressed && params.resolveContentAddressedKey) key = await params.resolveContentAddressedKey(key);

  if (params.privateStorageScope && privateMediaStorageScopeForKey(key) !== params.privateStorageScope) {
    throw new Error('Unsupported private media storage path.');
  }
  const putCommand = new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    Body: params.data,
    ContentType: safeMime,
    CacheControl: params.privateStorageScope ? 'private, no-store' : params.cacheControl ?? S3_CACHE_CONTROL,
  });
  const acl = params.privateStorageScope ? null : params.acl === undefined ? S3_UPLOAD_ACL : params.acl;
  if (acl) {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore - ACL accepts specific string literals; keep runtime flexible via env
    putCommand.input.ACL = acl;
  }

  try {
    await params.beforeUpload?.(key);
    // The explicit importer now holds the producer lease. A purge may have
    // completed since the initial lookup; never PUT to that retired incarnation.
    if (params.contentAddressed && params.resolveContentAddressedKey && await params.resolveContentAddressedKey(key) !== key) {
      throw new Error('Upload source was deleted; retry with its current incarnation.');
    }
  } catch {
    throw new StorageUploadError('Failed to prepare image storage.', {
      stage: 'before-upload',
      key,
      keyBytes: getObjectKeySizeBytes(key),
      prefix: params.prefix,
      userId: params.userId ?? null,
      originalFileName: params.fileName ?? null,
    });
  }

  try {
    await client.send(putCommand, { abortSignal: params.signal });
  } catch {
    throw new StorageUploadError('Failed to upload image to storage.', {
      stage: 'put-object',
      key,
      keyBytes: getObjectKeySizeBytes(key),
      prefix: params.prefix,
      userId: params.userId ?? null,
      originalFileName: params.fileName ?? null,
    });
  }

  const { width, height } = getImageDimensions(params.data, safeMime);

  return {
    url: buildPublicUrl(key),
    key,
    width,
    height,
    size: params.data.length,
    mime: safeMime,
  };
}

const DEFAULT_ALLOWED_HOSTS = new Set([
  'cdn.maxvideoai.com',
  'media.maxvideoai.com',
  'blob.vercel-storage.com',
  'storage.googleapis.com',
  's3.amazonaws.com',
]);

function buildHostAllowList(): Set<string> {
  const hosts = new Set(DEFAULT_ALLOWED_HOSTS);
  if (S3_PUBLIC_BASE_URL) {
    try {
      hosts.add(new URL(S3_PUBLIC_BASE_URL).host);
    } catch {
      // ignore invalid URL
    }
  } else if (S3_BUCKET) {
    const regionalHost = S3_REGION ? `${S3_BUCKET}.s3.${S3_REGION}.amazonaws.com` : `${S3_BUCKET}.s3.amazonaws.com`;
    hosts.add(regionalHost);
  }
  if (process.env.ASSET_HOST_ALLOWLIST) {
    process.env.ASSET_HOST_ALLOWLIST.split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
      .forEach((host) => hosts.add(host));
  }
  return hosts;
}

async function deleteObjectFromStorage(key: string, options?: { abortSignal?: AbortSignal }): Promise<void> {
  if (!S3_BUCKET) return;
  const client = getS3Client();
  const command = new DeleteObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
  });
  await client.send(command, options);
}

export async function deleteStorageObjectKey(key: string, options?: { abortSignal?: AbortSignal }): Promise<void> {
  if (!S3_BUCKET) throw new Error('S3_BUCKET is missing');
  await deleteObjectFromStorage(key, options);
}

async function listStorageObjectKeys(prefix: string, limit: number): Promise<string[]> {
  if (!S3_BUCKET) throw new Error('S3_BUCKET is missing');
  const result = await getS3Client().send(new ListObjectsV2Command({
    Bucket: S3_BUCKET,
    Prefix: prefix,
    MaxKeys: limit,
  }));
  return (result.Contents ?? []).flatMap((entry) => typeof entry.Key === 'string' ? [entry.Key] : []);
}

/** Site-owned publication cleanup, including interrupted attempts in the same namespace. */
export async function purgeMarketingStorageObjects(copyId: string): Promise<void> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(copyId)) throw new Error('Invalid marketing copy ID');
  const prefix = `marketing-media/${copyId}/`;
  const keys = await listStorageObjectKeys(prefix, 1000);
  if (keys.some(key => !key.startsWith(prefix))) throw new Error('Unexpected marketing storage key');
  for (const key of keys) await deleteStorageObjectKey(key);
  if ((await listStorageObjectKeys(prefix, 1)).length) throw new Error('Marketing cleanup incomplete; retry deletion');
}

export async function purgeMcpReferenceStagingObjects(
  options: { limit?: number } = {},
  dependencies: {
    listStorageObjectKeys(prefix: string, limit: number): Promise<string[]>;
    deleteStorageObjectKey(key: string): Promise<unknown>;
  } = { listStorageObjectKeys, deleteStorageObjectKey },
): Promise<{ selected: number; deleted: number }> {
  const limit = options.limit ?? 100;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1_000) {
    throw new Error('Invalid staging storage cleanup batch size.');
  }
  const candidates = (await dependencies.listStorageObjectKeys(
    MCP_REFERENCE_STAGING_STORAGE_PREFIX,
    limit,
  )).filter((key) => key.startsWith(MCP_REFERENCE_STAGING_STORAGE_PREFIX)).slice(0, limit);
  const results = await Promise.allSettled(
    candidates.map((key) => dependencies.deleteStorageObjectKey(key)),
  );
  return {
    selected: candidates.length,
    deleted: results.filter((result) => result.status === 'fulfilled').length,
  };
}

export async function deleteStorageObjectByUrl(assetUrl: string): Promise<boolean> {
  const key = extractObjectKeyFromUrl(assetUrl);
  if (!key) return false;
  await deleteObjectFromStorage(key);
  return true;
}

export async function deleteUserAsset(params: { assetId: string; userId: string }): Promise<'deleted' | 'not_found'> {
  const { assetId, userId } = params;
  if (!assetId || !userId) return 'not_found';
  await ensureAssetSchema();
  const rows = await query<{ url: string }>(
    `DELETE FROM user_assets WHERE asset_id = $1 AND user_id = $2 RETURNING url`,
    [assetId, userId]
  );

  if (!rows.length) {
    return 'not_found';
  }

  const [record] = rows;
  const key = extractObjectKeyFromUrl(record.url);
  if (key) {
    try {
      await deleteObjectFromStorage(key);
    } catch (error) {
      console.error('[storage] failed to delete object', key, error);
    }
  }

  return 'deleted';
}

export async function probeImageUrl(
  url: string,
  { timeoutMs = 3500 }: { timeoutMs?: number } = {}
): Promise<{ ok: boolean; mime?: string; size?: number }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch(url, { method: 'HEAD', signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) {
      return { ok: false };
    }
    const mime = response.headers.get('content-type') ?? undefined;
    const sizeHeader = response.headers.get('content-length');
    const size = sizeHeader ? Number(sizeHeader) : undefined;
    return { ok: true, mime, size: Number.isFinite(size) ? size : undefined };
  } catch {
    return { ok: false };
  }
}

export async function recordUserAsset(params: {
  assetId?: string;
  userId?: string | null;
  url: string;
  mime: string;
  width: number | null;
  height: number | null;
  size: number | null;
  source: string;
  metadata?: Record<string, unknown>;
}) {
  const { assetId = randomUUID(), userId, url, mime, width, height, size, source, metadata } = params;
  await ensureAssetSchema();
  await query(
    `INSERT INTO user_assets (asset_id, user_id, url, mime_type, width, height, size_bytes, source, metadata)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
     ON CONFLICT (asset_id) DO NOTHING`,
    [
      assetId,
      userId ?? null,
      url,
      mime,
      width,
      height,
      size ?? null,
      source,
      metadata ? JSON.stringify(metadata) : null,
    ]
  );
  return assetId;
}

export function isStorageConfigured(): boolean {
  return Boolean(S3_BUCKET && S3_REGION && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY);
}

/** Optional server-authored preparation identity keeps derivatives disjoint from original byte keys. */
export function buildContentAddressedFileLeaf(data: Buffer, mime: string, namespace?: string): string {
  if (namespace !== undefined && !/^[a-zA-Z0-9_-]{1,128}$/u.test(namespace)) throw new Error('Invalid media identity namespace.');
  const prefix = namespace ? `prepared-${createHash('sha256').update(namespace).digest('hex')}-` : '';
  return `${prefix}${createHash('sha256').update(data).digest('hex')}.${inferExtension(mime)}`;
}

export async function uploadFileBuffer(params: {
  data: Buffer;
  mime: string;
  userId?: string | null;
  fileName?: string | null;
  prefix?: string;
  cacheControl?: string;
  acl?: string | null;
  contentAddressed?: boolean;
  contentAddressedNamespace?: string;
  resolveContentAddressedKey?: (key: string) => Promise<string>;
  privateStorageScope?: PrivateMediaStorageScope;
  beforeUpload?: (key: string) => Promise<void>;
  signal?: AbortSignal;
}): Promise<{ key: string; url: string }> {
  const client = getS3Client();
  let key = params.contentAddressed
    ? buildObjectKey({
        prefix: `${params.prefix ?? 'files'}/by-content`,
        userId: createHash('sha256').update(params.userId ?? 'anonymous').digest('hex').slice(0, 32),
        leafName: privateMediaStorageLeaf(buildContentAddressedFileLeaf(params.data,params.mime,params.contentAddressedNamespace), params.privateStorageScope),
      })
    : buildObjectKey({
        prefix: params.prefix ?? 'files',
        userId: params.userId ?? 'anonymous',
        leafName: privateMediaStorageLeaf(buildStorageLeafName({ mime: params.mime || 'application/octet-stream', fileName: params.fileName }), params.privateStorageScope),
      });

  if (params.contentAddressed && params.resolveContentAddressedKey) key = await params.resolveContentAddressedKey(key);

  if (params.privateStorageScope && privateMediaStorageScopeForKey(key) !== params.privateStorageScope) {
    throw new Error('Unsupported private media storage path.');
  }
  const command = new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    Body: params.data,
    ContentType: params.mime || 'application/octet-stream',
    CacheControl: params.privateStorageScope ? 'private, no-store' : params.cacheControl ?? S3_CACHE_CONTROL,
  });

  const acl = params.privateStorageScope ? null : params.acl === undefined ? S3_UPLOAD_ACL : params.acl;
  if (acl) {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore - ACL accepts specific string literals; keep runtime flexible via env
    command.input.ACL = acl;
  }

  try {
    await params.beforeUpload?.(key);
    if (params.contentAddressed && params.resolveContentAddressedKey && await params.resolveContentAddressedKey(key) !== key) {
      throw new Error('Upload source was deleted; retry with its current incarnation.');
    }
    await client.send(command, { abortSignal: params.signal });
  } catch {
    throw new StorageUploadError('Failed to upload file to storage.', {
      key,
      keyBytes: getObjectKeySizeBytes(key),
      prefix: params.prefix ?? 'files',
      userId: params.userId ?? 'anonymous',
      originalFileName: params.fileName ?? null,
    });
  }

  return { key, url: buildPublicUrl(key) };
}

export async function uploadFileBufferToKey(params: {
  key: string;
  data: Buffer;
  mime: string;
  cacheControl?: string;
  acl?: string | null;
  conditionalCreate?: boolean;
  signal?: AbortSignal;
}): Promise<{ key: string; url: string }> {
  const client = getS3Client();
  const keyBytes = getObjectKeySizeBytes(params.key);
  if (keyBytes > MAX_SAFE_OBJECT_KEY_BYTES) {
    throw new StorageUploadError('Storage object key is too long.', {
      key: params.key,
      keyBytes,
    });
  }

  const command = new PutObjectCommand(buildFileBufferToKeyPutInput(params));

  try {
    await client.send(command, { abortSignal: params.signal });
  } catch (error) {
    throw createFileBufferUploadError({ key: params.key, conditionalCreate: params.conditionalCreate, keyBytes }, error);
  }

  return { key: params.key, url: buildPublicUrl(params.key) };
}

export function buildFileBufferToKeyPutInput(params: {
  key: string;
  data: Buffer;
  mime: string;
  cacheControl?: string;
  acl?: string | null;
  conditionalCreate?: boolean;
}) {
  const input: ConstructorParameters<typeof PutObjectCommand>[0] = {
    Bucket: S3_BUCKET,
    Key: params.key,
    Body: params.data,
    ContentType: params.mime || 'application/octet-stream',
    CacheControl: params.cacheControl ?? S3_CACHE_CONTROL,
    ...(params.conditionalCreate ? { IfNoneMatch: '*' } : {}),
  };
  const acl = params.acl === undefined ? S3_UPLOAD_ACL : params.acl;
  if (acl) input.ACL = acl as typeof input.ACL;
  return input;
}

export function createFileBufferUploadError(
  input: { key: string; conditionalCreate?: boolean; keyBytes?: number },
  cause: unknown
): StorageUploadError {
  const candidate = cause as { name?: unknown; $metadata?: { httpStatusCode?: unknown } } | null;
  const preconditionConflict = input.conditionalCreate === true && (
    candidate?.name === 'PreconditionFailed' || candidate?.$metadata?.httpStatusCode === 412
  );
  return new StorageUploadError(
    preconditionConflict
      ? 'Storage object already exists; conditional create was not applied.'
      : 'Failed to upload file to storage.',
    {
      ...(preconditionConflict ? { code: 'precondition-conflict' as const } : {}),
      key: input.key,
      keyBytes: input.keyBytes ?? getObjectKeySizeBytes(input.key),
    }
  );
}

export async function createSignedUploadUrl(params: {
  mime: string;
  userId?: string | null;
  fileName?: string | null;
  prefix?: string;
  expiresInSeconds?: number;
  cacheControl?: string;
  acl?: string | null;
  checksumCRC32?: string;
}): Promise<{ key: string; url: string; publicUrl: string; headers: Record<string, string> }> {
  // No bytes exist at presign time. Default WHEN_SUPPORTED would hash an empty
  // body. Scope WHEN_REQUIRED to this signing client; bodyful PUTs keep integrity.
  getS3Client(); // Validate the same storage configuration as ordinary uploads.
  const client = new S3Client({ region: S3_REGION, credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY }, requestChecksumCalculation: 'WHEN_REQUIRED' });
  const contentType = params.mime || 'application/octet-stream';
  const cacheControl = params.cacheControl ?? S3_CACHE_CONTROL;
  const key = buildObjectKey({
    prefix: params.prefix ?? 'files',
    userId: params.userId ?? 'anonymous',
    leafName: buildStorageLeafName({ mime: contentType, fileName: params.fileName }),
  });

  const command = new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    ContentType: contentType,
    CacheControl: cacheControl,
    ...(params.checksumCRC32 ? { ChecksumCRC32: params.checksumCRC32 } : {}),
  });

  const acl = params.acl === undefined ? S3_UPLOAD_ACL : params.acl;
  const headers: Record<string, string> = {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
  };
  if (acl) {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore - ACL accepts specific string literals; keep runtime flexible via env
    command.input.ACL = acl;
    headers['x-amz-acl'] = acl;
  }

  try { return {
    key,
    url: await getSignedUrl(client, command, { expiresIn: params.expiresInSeconds ?? 600 }),
    publicUrl: buildPublicUrl(key),
    headers,
  }; } finally { client.destroy(); }
}

export async function getStorageObjectMetadata(key: string, signal?: AbortSignal, includeMetadata = false): Promise<{
  size: number | null; mime: string | null; metadata?: Record<string, string>;
}> {
  const client = getS3Client();
  const response = await client.send(
    new HeadObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
    }),
    { abortSignal: signal }
  );
  return {
    size: typeof response.ContentLength === 'number' ? response.ContentLength : null,
    mime: response.ContentType ?? null,
    ...(includeMetadata ? { metadata: response.Metadata } : {}),
  };
}

async function storageBodyToBuffer(body: unknown, signal?: AbortSignal): Promise<Buffer> {
  signal?.throwIfAborted();
  if (!body) return Buffer.alloc(0);
  if (body instanceof Uint8Array) return Buffer.from(body);
  if (typeof (body as { transformToByteArray?: unknown }).transformToByteArray === 'function') {
    const bytes = await (body as { transformToByteArray: () => Promise<Uint8Array> }).transformToByteArray();
    signal?.throwIfAborted();
    return Buffer.from(bytes);
  }
  if (typeof (body as { arrayBuffer?: unknown }).arrayBuffer === 'function') {
    const arrayBuffer = await (body as { arrayBuffer: () => Promise<ArrayBuffer> }).arrayBuffer();
    signal?.throwIfAborted();
    return Buffer.from(arrayBuffer);
  }
  if (typeof (body as AsyncIterable<Uint8Array | string>)[Symbol.asyncIterator] === 'function') {
    const chunks: Buffer[] = [];
    for await (const chunk of body as AsyncIterable<Uint8Array | string>) {
      signal?.throwIfAborted();
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    signal?.throwIfAborted();
    return Buffer.concat(chunks);
  }
  throw new StorageUploadError('Failed to read storage object body.');
}

export async function getStorageObjectBuffer(key: string, options: { signal?: AbortSignal; maxBytes?: number } = {}): Promise<Buffer> {
  const client = getS3Client();
  const response = await client.send(
    new GetObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
      ...(options.maxBytes ? { Range: `bytes=0-${options.maxBytes}` } : {}),
    }),
    { abortSignal: options.signal },
  );
  const bytes = await storageBodyToBuffer(response.Body, options.signal);
  if (options.maxBytes && bytes.length > options.maxBytes) throw new StorageUploadError('Storage object exceeds the allowed size.');
  return bytes;
}

export async function uploadFilePath(params: {
  path: string;
  sizeBytes: number;
  mime: string;
  userId?: string | null;
  fileName?: string | null;
  prefix?: string;
  cacheControl?: string;
  acl?: string | null;
  signal?: AbortSignal;
}, conditionalCreate?: { key: string; metadata: Record<string, string> }): Promise<{ key: string; url: string }> {
  if (!Number.isSafeInteger(params.sizeBytes) || params.sizeBytes <= 0) {
    throw new StorageUploadError('Cannot upload an empty or invalid file.', {
      prefix: params.prefix ?? 'files',
      userId: params.userId ?? 'anonymous',
      originalFileName: params.fileName ?? null,
    });
  }

  const client = getS3Client();
  const key = conditionalCreate?.key ?? buildObjectKey({
    prefix: params.prefix ?? 'files',
    userId: params.userId ?? 'anonymous',
    leafName: buildStorageLeafName({ mime: params.mime || 'application/octet-stream', fileName: params.fileName }),
  });
  const body = createReadStream(params.path);
  const command = new PutObjectCommand({
    Bucket: S3_BUCKET,
    Key: key,
    Body: body,
    ContentLength: params.sizeBytes,
    ...(conditionalCreate ? { IfNoneMatch: '*', Metadata: conditionalCreate.metadata } : {}),
    ContentType: params.mime || 'application/octet-stream',
    CacheControl: params.cacheControl ?? S3_CACHE_CONTROL,
  });

  const acl = params.acl === undefined ? S3_UPLOAD_ACL : params.acl;
  if (acl) {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore - ACL accepts specific string literals; keep runtime flexible via env
    command.input.ACL = acl;
  }

  try {
    await client.send(command, { abortSignal: params.signal });
  } catch (error) {
    if (conditionalCreate) throw createFileBufferUploadError({ key, conditionalCreate: true }, error);
    throw new StorageUploadError('Failed to upload file to storage.', {
      key,
      keyBytes: getObjectKeySizeBytes(key),
      prefix: params.prefix ?? 'files',
      userId: params.userId ?? 'anonymous',
      originalFileName: params.fileName ?? null,
    });
  } finally {
    body.destroy();
  }

  return { key, url: buildPublicUrl(key) };
}
