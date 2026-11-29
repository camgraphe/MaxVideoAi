import assert from 'node:assert/strict';
import test from 'node:test';

import { getKnownGenerationFailureMessage, localizeGenerationRefundDescription } from '../frontend/lib/generation-failure-messages';
import { persistFailedImageGeneration } from '../frontend/src/server/images/image-generation-failure.ts';

test('failed direct image jobs persist their actual provider mode', async () => {
  const queries: Array<{ sql: string; params?: readonly unknown[] }> = [];
  const originalDatabaseUrl = process.env.DATABASE_URL;
  process.env.DATABASE_URL = '';
  const originalWarn = console.warn;
  console.warn = () => undefined;

  try {
    await persistFailedImageGeneration({
      characterReferenceCount: 0,
      enableWebSearch: false,
      engineId: 'nano-banana-pro',
      error: new Error('transient provider failure'),
      falModelId: 'gemini-3.1-flash-image',
      jobId: 'job_direct_image',
      limitGenerations: false,
      maskUrl: null,
      mode: 't2i',
      normalizedSeed: null,
      numImages: 1,
      outputFormat: 'png',
      pendingReceipt: { jobId: 'job_direct_image' } as never,
      priceOnlyReceipts: true,
      pricing: { totalCents: 12, currency: 'USD' } as never,
      refundOnFailure: false,
      providerJobId: 'vertex-response-1',
      providerMode: 'google_vertex_image_direct',
      quality: null,
      referenceImageUrls: [],
      refundDescription: 'Refund image',
      resolvedAspectRatio: '1:1',
      resolution: '2K',
      thinkingLevel: null,
    }, {
      queryFn: async (sql: string, params?: readonly unknown[]) => {
        queries.push({ sql, params });
        return [];
      },
    } as never);
  } finally {
    console.warn = originalWarn;
    if (originalDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDatabaseUrl;
  }

  assert.equal(queries.length, 2);
  assert.match(queries[0]?.sql ?? '', /provider\s*=\s*\$5/);
  assert.equal(queries[0]?.params?.[4], 'google_vertex_image_direct');
});

for (const code of ['OutputImageSensitiveContentDetected', 'OutputImageSensitiveContentDetected.PolicyViolation']) {
  test(`Seedream ${code} explains a rejected output on the job and receipt`, async () => {
    const queries: Array<{ sql: string; params?: readonly unknown[] }> = [];
    let refundLabel = '';
    const providerBody = { error: { code, message: 'Sensitive output. Request id: private-id' } };
    const result = await persistFailedImageGeneration({
      characterReferenceCount: 0, enableWebSearch: false, engineId: 'seedream',
      error: Object.assign(new Error('BytePlus Seedream generation failed.'), { status: 400, detail: providerBody }),
      falModelId: 'seedream-5-0', jobId: 'image-moderated', limitGenerations: false,
      maskUrl: null, mode: 't2i', normalizedSeed: null, numImages: 1, outputFormat: 'jpeg',
      pendingReceipt: { jobId: 'image-moderated' } as never, priceOnlyReceipts: true,
      pricing: { totalCents: 6, currency: 'USD' } as never, providerJobId: null,
      providerMode: 'byteplus_modelark', quality: null, referenceImageUrls: [],
      refundDescription: 'Refund Seedream - 1 images', resolvedAspectRatio: 'auto', resolution: '2K', thinkingLevel: null,
    }, {
      queryFn: async (sql, params) => { queries.push({ sql, params }); return []; },
      recordRefundReceiptFn: async (_receipt, label) => { refundLabel = label; },
    });
    assert.match(result.message, /Seedream.*generated image.*safety/i);
    assert.doesNotMatch(result.message, /BytePlus|private-id|Request id/i);
    assert.equal(queries[0].params?.[1], result.message);
    assert.equal(refundLabel, 'Refund Seedream - 1 image - Generated image was blocked by safety checks.');
    const log = JSON.parse(String(queries[1].params?.[5]));
    assert.equal(log.error.body.error.code, code);
    for (const [locale, match] of [['fr', /image générée/i], ['es', /imagen generada/i]] as const) {
      assert.match(getKnownGenerationFailureMessage({ message: result.message, locale }) ?? '', match);
      assert.match(localizeGenerationRefundDescription(refundLabel, locale) ?? '', match);
    }
  });
}

test('an image request with an empty 422 has no evidence of an invalid reference', async () => {
  const result = await persistFailedImageGeneration({
    characterReferenceCount: 0, enableWebSearch: false, engineId: 'seedream',
    error: Object.assign(new Error('Unprocessable Entity'), { status: 422, detail: {} }),
    falModelId: 'seedream', jobId: 'image-without-detail', limitGenerations: false, maskUrl: null,
    mode: 't2i', normalizedSeed: null, numImages: 1, outputFormat: 'jpeg',
    pendingReceipt: { userId: 'fixture', amountCents: 6, currency: 'USD', description: 'Test image',
      jobId: 'image-without-detail', surface: 'image', billingProductKey: null, snapshot: {},
      applicationFeeCents: null, vendorAccountId: null },
    priceOnlyReceipts: true, pricing: { totalCents: 6, currency: 'USD' } as never, providerJobId: null,
    providerMode: 'byteplus_modelark', quality: null, referenceImageUrls: [], refundOnFailure: false,
    refundDescription: 'Refund Seedream', resolvedAspectRatio: 'auto', resolution: '2K', thinkingLevel: null,
  }, { queryFn: async () => [] });
  assert.doesNotMatch(result.message, /reference|URL|safety|moderation|refund|422/i);
  assert.match(result.message, /support/i);
});
