import assert from 'node:assert/strict';
import test from 'node:test';
import { mapGenerationStatusRecordToWeb, type GenerationStatusRecord } from '../frontend/src/server/generations/generation-status';
import { snapshotReferenceInputs } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-snapshot-reference-inputs';
import { getFalEngineById } from '../frontend/src/config/falEngines';


import {
  RecentGenerationInputError,
  listRecentGenerations,
  mapRecentGenerationRecordToWeb,
  parseRecentGenerationCursor,
  readRecentGenerationRecordsForWeb,
  type RecentGenerationRecord,
} from '../frontend/src/server/generations/recent-generations.ts';

function recentRecord(overrides: Partial<RecentGenerationRecord> = {}): RecentGenerationRecord {
  return {
    id: 10,
    job_id: 'job_10',
    user_id: 'user_1',
    updated_at: '2026-07-16T10:01:00.000Z',
    surface: 'video',
    billing_product_key: 'video_generation',
    settings_snapshot: { schemaVersion: 1, surface: 'video' },
    engine_id: 'seedance-2-0-mini',
    engine_label: 'Seedance 2 Mini',
    duration_sec: 5,
    prompt: 'private route prompt',
    thumb_url: 'https://cdn.maxvideoai.com/thumb.webp',
    video_url: null,
    preview_video_url: null,
    audio_url: null,
    created_at: '2026-07-16T10:00:00.000Z',
    aspect_ratio: '16:9',
    has_audio: true,
    can_upscale: true,
    preview_frame: 'https://cdn.maxvideoai.com/thumb.webp',
    final_price_cents: 18,
    pricing_snapshot: { currency: 'USD', totalCents: 18 } as RecentGenerationRecord['pricing_snapshot'],
    currency: 'USD',
    vendor_account_id: 'acct_private',
    payment_status: 'paid_wallet',
    stripe_payment_intent_id: 'pi_private',
    stripe_charge_id: 'ch_private',
    batch_id: null,
    group_id: null,
    iteration_index: null,
    iteration_count: null,
    render_ids: null,
    hero_render_id: null,
    local_key: 'private-key',
    message: 'Provider queued',
    eta_seconds: 30,
    eta_label: 'Soon',
    visibility: 'public',
    indexable: true,
    status: 'queued',
    progress: 1,
    provider: 'fal',
    provider_job_id: 'provider-private-10',
    ...overrides,
  };
}

test('web history identifies historical output refusals without changing payment state', () => {
  const audio = mapRecentGenerationRecordToWeb(recentRecord({
    status: 'failed', payment_status: 'refunded_wallet',
    message: 'Seedance blocked reference media during its safety checks.',
    settings_snapshot: { providerFailure: {
      provider: 'byteplus_modelark', providerErrorCode: 'OutputAudioSensitiveContentDetected',
      failureCode: 'seedance_reference_media_blocked',
    } },
  }));
  assert.match(audio.message ?? '', /generated audio.*blocked/i);
  assert.doesNotMatch(audio.message ?? '', /reference media/);
  assert.equal(audio.paymentStatus, 'refunded_wallet');
  const wan = mapRecentGenerationRecordToWeb(recentRecord({ status: 'failed', message: 'Green net check rejected image (output)' }));
  assert.match(wan.message ?? '', /generated image.*blocked/i);
  assert.doesNotMatch(wan.message ?? '', /Green net/i);
  assert.equal(mapRecentGenerationRecordToWeb(recentRecord()).message, 'Provider queued');
});

test('HappyWan browser job readers retain replay settings and customer data while hiding old transport diagnostics', () => {
  const guide = 'https://media.maxvideoai.com/approved-guide.mp4';
  const original = 'https://media.maxvideoai.com/approved-source.mp4';
  const inputs = [
    { kind: 'video', slotId: 'video_url', url: original, assetId: 'source' },
    { kind: 'video', slotId: 'reference_video_urls', url: guide, assetId: 'guide' },
  ];
  const settings = {
    schemaVersion: 1, surface: 'video', inputMode: 'extend',
    core: { durationSec: 5, resolution: '720p', audio: true },
    refs: { inputs },
    advanced: { extraInputValues: { reference_video_urls: [guide], transportHint: 'fal.ai' } },
  };
  for (const engineId of ['happywan', 'happywan-prime']) {
    const record = recentRecord({
      engine_id: engineId, status: 'running', message: 'Fal queued the upstream task.', provider: 'fal',
      pricing_snapshot: { totalCents: 180, currency: 'USD', meta: { provider_cost_source: 'fal_happywan_catalog_test' } } as RecentGenerationRecord['pricing_snapshot'],
      settings_snapshot: { ...settings, falQueueReceipt: { provider: 'fal', statusUrl: 'https://queue.fal.run/mock' } },
    });
    const observation = {
      stage: 'processing', providerPercent: { value: 31, source: 'provider', provider: 'fal' },
      checkedAt: 10_000, degraded: false,
    } as const;
    const listed = mapRecentGenerationRecordToWeb(record);
    const detailed = mapGenerationStatusRecordToWeb(record as GenerationStatusRecord, { observation });
    assert.equal(listed.jobId, record.job_id);
    assert.equal(listed.paymentStatus, 'paid_wallet');
    assert.deepEqual(listed.pricingSnapshot, { totalCents: 180, currency: 'USD' });
    assert.deepEqual(detailed.pricing, listed.pricingSnapshot);
    assert.deepEqual(detailed.observation, { ...observation, providerPercent: { value: 31, source: 'provider' } });
    assert.deepEqual(listed.settingsSnapshot, {
      ...settings,
      advanced: { extraInputValues: { reference_video_urls: [guide] } },
    });
    assert.deepEqual(detailed.settingsSnapshot, listed.settingsSnapshot);
    const replay = detailed.settingsSnapshot as typeof settings;
    assert.deepEqual(snapshotReferenceInputs(replay.refs, getFalEngineById(engineId)!.engine, 'extend'), inputs);

    const failedRecord = { ...record, status: 'failed', message: 'Fal task returned diagnostics for an upstream account.' };
    for (const projected of [
      listed, detailed, mapRecentGenerationRecordToWeb(failedRecord),
      mapGenerationStatusRecordToWeb(failedRecord as GenerationStatusRecord),
    ]) {
      assert.doesNotMatch(JSON.stringify(projected), /\bfal(?:[._-]|\b)|falQueueReceipt|acct_private|provider-private/i);
      assert.ok(projected.message);
    }
  }
});

test('recent agent reads are user-scoped, filtered, and capped to fifty items', async () => {
  const calls: Array<{ sql: string; params?: ReadonlyArray<unknown> }> = [];
  const result = await listRecentGenerations({
    userId: 'user_1',
    surface: 'video',
    status: 'running',
    limit: 999,
    queryFn: async (sql, params) => {
      calls.push({ sql, params });
      return [recentRecord({ status: 'processing' })];
    },
  });

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]?.status, 'running');
  assert.equal(result.items[0]?.retryAfterSeconds, 5);
  assert.equal(calls.length, 1);
  assert.match(calls[0]?.sql ?? '', /WHERE j\.user_id = \$1/);
  assert.match(calls[0]?.sql ?? '', /LOWER\(COALESCE\(j\.status, ''\)\)/);
  assert.match(calls[0]?.sql ?? '', /tool_background_removal_/);
  assert.ok(calls[0]?.params?.includes('user_1'));
  assert.equal(calls[0]?.params?.at(-1), 51);
});

test('recent agent reads retain failed jobs instead of applying the web feed expiration window', async () => {
  let querySql = '';
  await listRecentGenerations({
    userId: 'user_1',
    status: 'failed',
    queryFn: async (sql) => {
      querySql = sql;
      return [recentRecord({ status: 'failed', payment_status: 'refunded_wallet' })];
    },
  });
  assert.doesNotMatch(querySql, /INTERVAL '150 seconds'/);
  assert.match(querySql, /LOWER\(COALESCE\(j\.status, ''\)\)/);
});

test('recent agent Audio filter uses the exact surface and returns Audio only', async () => {
  let querySql = '';
  const result = await listRecentGenerations({
    userId: 'user_1',
    surface: 'audio',
    queryFn: async (sql) => {
      querySql = sql;
      return [recentRecord({
        job_id: 'audio_job_1',
        surface: 'audio',
        settings_snapshot: { surface: 'audio', measuredDurationSec: 8.25, audioMimeType: 'audio/mp4' },
        status: 'completed',
        progress: 100,
        video_url: null,
        audio_url: 'https://cdn.maxvideoai.com/generated/audio_job_1.m4a',
      })];
    },
  });

  assert.match(querySql, /= 'audio'/);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0]?.surface, 'audio');
  assert.equal(result.items[0]?.result?.surface, 'audio');
});

test('recent failed filter includes provider polling stalled as a terminal state', async () => {
  let statusValues: unknown;
  const result = await listRecentGenerations({
    userId: 'user_1',
    status: 'failed',
    queryFn: async (_sql, params) => {
      statusValues = params?.find((value) => Array.isArray(value) && value.includes('failed'));
      return [recentRecord({ status: 'provider_polling_stalled', message: 'secret provider body' })];
    },
  });
  assert.ok(Array.isArray(statusValues));
  assert.ok(statusValues.includes('provider_polling_stalled'));
  assert.equal(result.items[0]?.status, 'failed');
  assert.equal(result.items[0]?.retryAfterSeconds, null);
  assert.equal(
    result.items[0]?.message,
    'This render needs manual review. Contact MaxVideoAI support with your request ID before preparing another attempt. No new generation was started after this failure. A refund or recredit does not restore the previous authorization. To try again, prepare a fresh exact quote and wait for explicit user approval.'
  );
});

test('recent agent reads reject oversized and malformed cursors', async () => {
  const queryFn = async () => [] as RecentGenerationRecord[];
  await assert.rejects(
    listRecentGenerations({ userId: 'user_1', cursor: 'x'.repeat(257), queryFn }),
    (error: unknown) => error instanceof RecentGenerationInputError && error.field === 'cursor'
  );
  await assert.rejects(
    listRecentGenerations({
      userId: 'user_1',
      cursor: '2026-07-16T12:00:00+02:00|7',
      queryFn,
    }),
    (error: unknown) => error instanceof RecentGenerationInputError && error.field === 'cursor'
  );
  await assert.rejects(
    listRecentGenerations({ userId: 'user_1', cursor: 'not-a-cursor', queryFn }),
    (error: unknown) => error instanceof RecentGenerationInputError && error.field === 'cursor'
  );
  await assert.rejects(
    listRecentGenerations({
      userId: 'user_1',
      cursor: '2026-07-16T10:00:00.000Z|7junk',
      queryFn,
    }),
    (error: unknown) => error instanceof RecentGenerationInputError && error.field === 'cursor'
  );
});

test('recent agent reads replace non-finite limits with the bounded default', async () => {
  let queryParams: ReadonlyArray<unknown> | undefined;
  await listRecentGenerations({
    userId: 'user_1',
    limit: Number.NaN,
    queryFn: async (_sql, params) => {
      queryParams = params;
      return [];
    },
  });
  assert.equal(queryParams?.at(-1), 21);
});

test('web cursor parsing retains legacy partial timestamp and numeric-prefix behavior', () => {
  assert.deepEqual(parseRecentGenerationCursor('2026-07-16T10:00:00.000Z|bad'), {
    createdAt: new Date('2026-07-16T10:00:00.000Z'),
    id: null,
  });
  assert.deepEqual(parseRecentGenerationCursor('bad|9'), { createdAt: null, id: 9 });
  assert.deepEqual(parseRecentGenerationCursor('12legacy'), { createdAt: null, id: 12 });
  assert.deepEqual(parseRecentGenerationCursor('2026-07-16T12:00:00+02:00|7'), {
    createdAt: new Date('2026-07-16T10:00:00.000Z'),
    id: 7,
  });
});

test('agent pagination deduplicates provider jobs in SQL before limit and keeps a stable keyset cursor', async () => {
  const rawRows = [
    recentRecord(),
    recentRecord({
      id: 9,
      job_id: 'job_duplicate',
      created_at: '2026-07-16T09:30:00.000Z',
      provider_job_id: 'provider-private-10',
    }),
    recentRecord({
      id: 8,
      job_id: 'job_image_8',
      created_at: '2026-07-16T09:00:00.000Z',
      surface: 'image',
      status: 'completed',
      progress: 100,
      provider_job_id: 'provider-private-8',
      render_ids: ['https://cdn.maxvideoai.com/image.png'],
    }),
  ];
  const queryFn = async (sql: string, params?: ReadonlyArray<unknown>) => {
    assert.match(sql, /ROW_NUMBER\(\)[\s\S]*PARTITION BY[\s\S]*provider_job_id/);
    assert.ok(sql.indexOf('provider_rank = 1') < sql.indexOf('(created_at, id) <') || !sql.includes('(created_at, id) <'));
    const deduped = rawRows.filter(
      (row, index, rows) =>
        rows.findIndex((candidate) => candidate.provider_job_id === row.provider_job_id) === index
    );
    const cursorDate = params?.find((value) => value instanceof Date) as Date | undefined;
    const cursorIndex = cursorDate ? params?.indexOf(cursorDate) ?? -1 : -1;
    const cursorId = cursorIndex >= 0 ? Number(params?.[cursorIndex + 1]) : null;
    const filtered = cursorDate
      ? deduped.filter((row) => {
          const createdAt = new Date(row.created_at);
          return createdAt < cursorDate || (createdAt.getTime() === cursorDate.getTime() && row.id < (cursorId ?? 0));
        })
      : deduped;
    return filtered.slice(0, Number(params?.at(-1)));
  };

  const first = await listRecentGenerations({ userId: 'user_1', limit: 1, queryFn });
  const second = await listRecentGenerations({
    userId: 'user_1',
    limit: 1,
    cursor: first.nextCursor,
    queryFn,
  });

  assert.deepEqual(first.items.map((item) => item.jobId), ['job_10']);
  assert.equal(first.nextCursor, '2026-07-16T10:00:00.000Z|10');
  assert.deepEqual(second.items.map((item) => item.jobId), ['job_image_8']);
  assert.equal(second.nextCursor, null);
  const serialized = JSON.stringify({ first, second });
  assert.doesNotMatch(serialized, /provider-private|private route prompt|acct_private|pi_private|private-key/);
});

test('agent surface SQL matches DTO normalization for image-like and background-removal jobs', async () => {
  const sqlBySurface = new Map<string, string>();
  for (const surface of ['image', 'video'] as const) {
    await listRecentGenerations({
      userId: 'user_1',
      surface,
      queryFn: async (sql) => {
        sqlBySurface.set(surface, sql);
        return [];
      },
    });
  }
  assert.match(sqlBySurface.get('image') ?? '', /IN \('image', 'storyboard', 'character', 'character-builder', 'angle', 'upscale'\)/);
  assert.match(sqlBySurface.get('image') ?? '', /storyboard_%/);
  assert.doesNotMatch(sqlBySurface.get('image') ?? '', /j\.surface IN \([^)]*background-removal/);
  assert.match(sqlBySurface.get('video') ?? '', /background-removal/);
  assert.match(sqlBySurface.get('video') ?? '', /tool_background_removal_/);
  assert.match(
    sqlBySurface.get('video') ?? '',
    /CASE[\s\S]*BTRIM\(COALESCE\(j\.surface[\s\S]*j\.settings_snapshot->>'surface'/,
    'agent SQL should apply the same direct-surface-before-snapshot precedence as the DTO mapper'
  );
  assert.match(
    sqlBySurface.get('image') ?? '',
    /jsonb_array_elements\([\s\S]*CASE[\s\S]*jsonb_typeof\(j\.render_ids\) = 'array'[\s\S]*ELSE '\[\]'::jsonb/,
    'non-array legacy JSONB must be converted to an empty array before expansion'
  );
  assert.match(sqlBySurface.get('image') ?? '', /jsonb_typeof\(render_entry\.value\) = 'string'/);
  assert.match(sqlBySurface.get('image') ?? '', /render_entry\.value->>'url'/);
  assert.match(
    sqlBySurface.get('image') ?? '',
    /jsonb_typeof\(render_entry\.value->'url'\) = 'string'/,
    'object URLs must be JSON strings just like parseStoredImageRenders requires'
  );
});

test('agent surface pages return valid render arrays as image and malformed JSONB shapes as video', async () => {
  const fixtures = [
    recentRecord({ id: 20, job_id: 'null', render_ids: null }),
    recentRecord({ id: 19, job_id: 'empty-array', render_ids: [] }),
    recentRecord({ id: 18, job_id: 'object', render_ids: {} }),
    recentRecord({ id: 17, job_id: 'scalar', render_ids: 7 }),
    recentRecord({ id: 16, job_id: 'empty-string-entry', render_ids: [''] }),
    recentRecord({ id: 14, job_id: 'numeric-object-url', render_ids: [{ url: 7 }] }),
    recentRecord({
      id: 15,
      job_id: 'valid',
      render_ids: [{ url: 'https://cdn.maxvideoai.com/valid.png' }],
    }),
  ];
  const hasValidRender = (value: unknown) =>
    Array.isArray(value) &&
    value.some(
      (entry) =>
        (typeof entry === 'string' && entry.trim().length > 0) ||
        (entry !== null &&
          typeof entry === 'object' &&
          typeof (entry as { url?: unknown }).url === 'string' &&
          ((entry as { url: string }).url.trim().length > 0))
    );
  const run = (surface: 'image' | 'video') =>
    listRecentGenerations({
      userId: 'user_1',
      surface,
      limit: 20,
      queryFn: async () =>
        fixtures.filter((fixture) => hasValidRender(fixture.render_ids) === (surface === 'image')),
    });

  const [images, videos] = await Promise.all([run('image'), run('video')]);
  assert.deepEqual(images.items.map((item) => [item.jobId, item.surface]), [['valid', 'image']]);
  assert.deepEqual(
    videos.items.map((item) => [item.jobId, item.surface]),
    [
      ['null', 'video'],
      ['empty-array', 'video'],
      ['object', 'video'],
      ['scalar', 'video'],
      ['empty-string-entry', 'video'],
      ['numeric-object-url', 'video'],
    ]
  );
});

test('web recent lookup preserves lenient cursor behavior and exact list query ownership', async () => {
  const calls: Array<{ sql: string; params?: ReadonlyArray<unknown> }> = [];
  const result = await readRecentGenerationRecordsForWeb({
    userId: 'user_1',
    feedType: 'all',
    requestedSurface: null,
    cursor: 'invalid-legacy-cursor',
    limit: 24,
    queryFn: async (sql, params) => {
      calls.push({ sql, params });
      return [recentRecord()];
    },
  });

  assert.equal(result.length, 1);
  assert.match(calls[0]?.sql ?? '', /WHERE user_id = \$1/);
  assert.deepEqual(calls[0]?.params, ['user_1', 25]);
});

test('web recent lookup drops a mismatched injected row before the route can map it', async () => {
  const result = await readRecentGenerationRecordsForWeb({
    userId: 'user_1',
    feedType: 'all',
    requestedSurface: null,
    limit: 24,
    queryFn: async () => [recentRecord({ user_id: 'user_2' })],
  });
  assert.deepEqual(result, []);
});

test('web recent mapper preserves the authenticated route fixture including prompt and billing fields', () => {
  const payload = mapRecentGenerationRecordToWeb(
    recentRecord({
      surface: 'image',
      render_ids: [{ url: 'https://cdn.maxvideoai.com/image.png', thumb_url: 'https://cdn.maxvideoai.com/image-thumb.webp' }],
      status: 'completed',
      progress: 100,
      payment_status: 'refunded_wallet',
    })
  );

  assert.deepEqual(JSON.parse(JSON.stringify(payload)), {
    jobId: 'job_10',
    surface: 'image',
    billingProductKey: 'video_generation',
    settingsSnapshot: { schemaVersion: 1, surface: 'video' },
    engineLabel: 'Seedance 2 Mini',
    durationSec: 5,
    prompt: 'private route prompt',
    thumbUrl: 'https://cdn.maxvideoai.com/thumb.webp',
    createdAt: '2026-07-16T10:00:00.000Z',
    engineId: 'seedance-2-0-mini',
    aspectRatio: '16:9',
    hasAudio: true,
    canUpscale: true,
    previewFrame: 'https://cdn.maxvideoai.com/thumb.webp',
    finalPriceCents: 18,
    currency: 'USD',
    pricingSnapshot: { currency: 'USD', totalCents: 18 },
    vendorAccountId: 'acct_private',
    paymentStatus: 'refunded_wallet',
    stripePaymentIntentId: 'pi_private',
    stripeChargeId: 'ch_private',
    renderIds: ['https://cdn.maxvideoai.com/image.png'],
    renderThumbUrls: ['https://cdn.maxvideoai.com/image-thumb.webp'],
    imageRenders: [{ url: 'https://cdn.maxvideoai.com/image.png', thumbUrl: 'https://cdn.maxvideoai.com/image-thumb.webp', width: null, height: null, mimeType: null }],
    localKey: 'private-key',
    status: 'completed',
    progress: 100,
    message: 'Provider queued',
    etaSeconds: 30,
    etaLabel: 'Soon',
    visibility: 'public',
    indexable: true,
  });
});

test('web recent mapper reuses a legacy video preview frame as its thumbnail without an output projection', () => {
  const payload = mapRecentGenerationRecordToWeb(
    recentRecord({
      surface: 'video',
      status: 'completed',
      progress: 100,
      thumb_url: '',
      video_url: 'https://cdn.maxvideoai.com/video.mp4',
      preview_frame: 'https://cdn.maxvideoai.com/existing-poster.webp',
      render_ids: null,
    })
  );

  assert.equal(payload.thumbUrl, 'https://cdn.maxvideoai.com/existing-poster.webp');
  assert.equal(payload.previewFrame, 'https://cdn.maxvideoai.com/existing-poster.webp');
  assert.equal(payload.videoUrl, 'https://cdn.maxvideoai.com/video.mp4');
  assert.equal('outputId' in payload, false);
});

test('web recent mapper keeps a stored image render thumbnail ahead of a legacy preview frame', () => {
  const payload = mapRecentGenerationRecordToWeb(
    recentRecord({
      surface: 'image',
      thumb_url: '',
      preview_frame: 'https://cdn.maxvideoai.com/legacy-preview.webp',
      render_ids: [{
        url: 'https://cdn.maxvideoai.com/render.png',
        thumb_url: 'https://cdn.maxvideoai.com/render-thumb.webp',
      }],
    })
  );

  assert.equal(payload.thumbUrl, 'https://cdn.maxvideoai.com/render-thumb.webp');
});


test('routed job list and detail retain the customer quote and a reusable Wan recipe, and hide supplier evidence', () => {
  const ref = 'https://cdn.maxvideoai.com/owned/reference.png';
  const media = {name:'ref.png', type:'image/png', kind:'image', size:120, slotId:'reference_image_urls', url:ref, assetId:'own-asset', segment:{start:1,end:4}};
  const settings = {schemaVersion:1,surface:'video',engineId:'wan-3-prime',inputMode:'ref2v',prompt:'Hold the frame.',
    core:{resolution:'720p',durationSec:4,aspectRatio:'16:9',audio:true,providerAccount:'upstream-account'},
    advanced:{seed:42,extraInputValues:{enable_prompt_expansion:false,strength:0.7,upstreamRate:0.41144}},
    refs:{referenceImages:[ref],inputs:[{...media,providerJobId:'upstream-123'}]},meta:{purchaseRouting:{order:['apimart','fal']}},
    providerFailure:{provider:'apimart',providerErrorCode:'upstream-account'},wanPilotWalletStop:{kind:'terminal_refusal',attemptId:'911'},
    providerVideoCopy:{providerJobId:'upstream-123'},falQueueReceipt:{route:'upstream-route'}};
  const record = recentRecord({engine_id:'wan-3-prime', settings_snapshot:settings, engine_label:'Wan 3 Prime',
    message:'upstream-account apimart returned $0.41144 on upstream-123',status:'failed',
    pricing_snapshot:{totalCents:85,currency:'USD',meta:{purchaseRouting:{order:['apimart']},cost_breakdown_usd:{provider_cost_usd:0.41144}},
      base:{seconds:4,rate:14,amountCents:56},addons:[],subtotalBeforeDiscountCents:85,margin:{amountCents:29}}});
  const collection = mapRecentGenerationRecordToWeb(record);
  const detail = mapGenerationStatusRecordToWeb(record as GenerationStatusRecord, {message:'upstream-account upstream-123'});
  for (const output of [collection,detail]) {
    assert.equal(output.jobId,record.job_id);
    assert.doesNotMatch(JSON.stringify(output), /apimart|upstream-|wanPilotWalletStop|cost_breakdown_usd|purchaseRouting|providerVideoCopy|acct_private|providerAccount|upstreamRate|0\.41144|falQueueReceipt/);
    assert.deepEqual(output.settingsSnapshot, {
      schemaVersion:1,surface:'video',engineId:'wan-3-prime',inputMode:'ref2v',prompt:'Hold the frame.',
      core:{resolution:'720p',durationSec:4,aspectRatio:'16:9',audio:true},
      advanced:{seed:42,extraInputValues:{enable_prompt_expansion:false,strength:0.7}},refs:{referenceImages:[ref],inputs:[media]},meta:{},
    });
    const refs = (output.settingsSnapshot as typeof settings).refs;
    assert.deepEqual(snapshotReferenceInputs(refs,getFalEngineById('wan-3-prime')!.engine,'ref2v'),[media]);
  }
  assert.deepEqual(collection.pricingSnapshot,{totalCents:85,currency:'USD',subtotalBeforeDiscountCents:85});
  assert.deepEqual(detail.pricing,collection.pricingSnapshot);
  assert.ok(settings.providerFailure && settings.wanPilotWalletStop,'private evidence remains available for reconciliation');
});

test('routed history keeps a specific public failure reason and the workspace can identify Seedance drafts',()=>{
  const record = recentRecord({engine_id:'seedance-2-5',status:'failed',settings_snapshot:{
    seedanceWorkflow:{step:'final',draftJobId:'own-draft',mediaFacts:{providerTaskId:'private-task'}},
    providerFailure:{provider:'byteplus_modelark',providerErrorCode:'OutputAudioSensitiveContentDetected'},
  }});
  const detail = mapGenerationStatusRecordToWeb(record as GenerationStatusRecord);
  assert.match(detail.message ?? '', /audio.*blocked/i);
  assert.deepEqual(detail.settingsSnapshot,{seedanceWorkflow:{step:'final',draftJobId:'own-draft'},providerFailure:{failureCode:'seedance_output_audio_blocked'}});
});
