import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { GroupMemberSummary } from '../frontend/types/groups';
import type { VideoGroup } from '../frontend/types/video-groups';

async function mount() {
  process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://maxvideoai-test.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
  const dom = new JSDOM('<div id="root"></div>', { url: 'https://maxvideoai.com/app' });
  const previous = new Map<string, PropertyDescriptor | undefined>();
  const wallet: Array<(response: Response) => void> = [];
  const generated: RequestInit[] = [];
  const generationResponses: Array<(response: Response) => void> = [];
  const walletRequests: RequestInit[] = [];
  for (const [key, value] of Object.entries({ window: dom.window, self: dom.window, document: dom.window.document, navigator: dom.window.navigator, CustomEvent: dom.window.CustomEvent, Event: dom.window.Event, React, IS_REACT_ACT_ENVIRONMENT: true, BroadcastChannel: undefined,
    fetch: (url: string, init: RequestInit) => {
      if (url === '/api/wallet') { walletRequests.push(init); return new Promise<Response>(resolve => wallet.push(resolve)); }
      assert.equal(url, '/api/generate'); generated.push(init); return new Promise<Response>(resolve => generationResponses.push(resolve));
    },
  })) { previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key)); Object.defineProperty(globalThis, key, { configurable: true, writable: true, value }); }
  const { useWorkspaceGenerationRunner } = await import('../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceGenerationRunner');
  const { useWorkspaceRouteFormState } = await import('../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceRouteFormState');
  const { useWorkspaceRenderState } = await import('../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceRenderState');
  const { useWorkspacePreviewState } = await import('../frontend/app/(core)/(workspace)/app/_hooks/useWorkspacePreviewState');
  const { supabase } = await import('../frontend/src/lib/supabaseClient');
  const original = supabase.auth.getSession;
  const sessions: Array<(value: Awaited<ReturnType<typeof original>>) => void> = [];
  supabase.auth.getSession = () => new Promise(resolve => sessions.push(resolve));
  const noOp = () => undefined;
  let authModalOpenCalls = 0;
  const errors: string[] = [];
  const topups: unknown[] = [];
  let options = {
    audioWorkflowUnsupported: false,
    klingO3UnsupportedVideoReason: null,
    form: {
      engineId: 'test-video',
      mode: 't2v' as const,
      durationSec: 5,
      resolution: '720p',
      aspectRatio: '16:9',
      fps: 24,
      iterations: 1,
      audio: false,
      extraInputValues: {},
    },
    activeMode: 't2v' as const,
    submissionMode: 't2v' as const,
    effectivePrompt: 'A cinematic test prompt',
    effectiveDurationSec: 5,
    negativePrompt: '',
    selectedEngine: {
      id: 'test-video',
      label: 'Test Video',
    } as never,
    preflight: { ok: true, total: 125 },
    accessToken: 'fixture-a',
    authChecked: true,
    memberTier: 'Member' as const,
    showComposerError: (message: string) => { errors.push(message); },
    writeScopedStorage: noOp,
    mutateLatestJobs: async () => undefined,
    inputSchemaSummary: { assetFields: [], promptRequired: true } as never,
    extraInputFields: [],
    inputAssets: {},
    setAuthModalOpen: () => {
      authModalOpenCalls += 1;
    },
    setPreflightError: noOp,
    setTopUpModal: (modal: unknown) => { topups.push(modal); },
    setActiveGroupId: noOp,
    setActiveBatchId: noOp,
    setBatchHeroes: noOp,
    setRenders: noOp,
    setSelectedPreview: noOp,
    setViewMode: noOp,
    rendersRef: { current: [] },
    uiLocale: 'en',
    workflowCopy: {
      audioUnsupported: 'Audio unsupported',
      addReferenceMediaBeforeAudio: 'Add reference media',
      addSourceVideo: (modeLabel: string) => `Add source video for ${modeLabel}`,
    },
    workspaceCopy: {
      wallet: {
        insufficient: 'Insufficient funds',
        insufficientWithAmount: 'Insufficient funds by {amount}',
        creatorInsufficient: 'Use the standard generator to spend wallet funds.',
        creatorSettingsUnavailable: 'Select a model and resolution included in Creator mode.',
        creatorBalanceUnavailable: 'Creator balance unavailable.',
      },
    } as never,
    capability: undefined,
    cfgScale: null,
    formatTakeLabel: (current: number, total: number) => `${current}/${total}`,
    primaryAssetFieldLabel: 'Image',
    primaryAssetFieldIds: new Set<string>(),
    referenceAssetFieldIds: new Set<string>(),
    referenceAudioFieldIds: new Set<string>(),
    genericImageFieldIds: new Set<string>(),
    frameAssetFieldIds: new Set<string>(),
    allowsUnifiedVeoFirstLast: false,
    hasLastFrameInput: false,
    supportsAudioToggle: false,
    multiPromptActive: false,
    multiPromptInvalid: false,
    multiPromptError: null,
    multiPromptScenes: [],
    supportsKlingV3Controls: false,
    supportsKlingV3VoiceControl: false,
    isSeedance: false,
    isUnifiedSeedance: false,
    promptLength: 23,
    promptCharLimitExceeded: false,
    promptMaxChars: null,
    voiceIds: [],
    voiceControlEnabled: false,
    shotType: 'customize' as const,
    klingElements: [],
  } as Parameters<typeof useWorkspaceGenerationRunner>[0];

  let generation!: ReturnType<typeof useWorkspaceGenerationRunner>;
  let routeForm!: ReturnType<typeof useWorkspaceRouteFormState>;
  let preview!: ReturnType<typeof useWorkspacePreviewState>;
  const recentJobs: never[] = [];
  const engineIdByLabel = new Map<string, string>();
  function Fixture() {
    routeForm = useWorkspaceRouteFormState('fixture-user');
    const renders = useWorkspaceRenderState({ recentJobs, engineIdByLabel, provider: 'fal',
      storageScope: 'fixture-user', hydratedForScope: 'fixture-user', formIterations: options.form?.iterations,
      compositeOverride: routeForm.compositeOverride, compositeOverrideSummary: routeForm.compositeOverrideSummary,
      writeScopedStorage: noOp, workspaceCopy: options.workspaceCopy });
    generation = useWorkspaceGenerationRunner({ ...options, ...renders,
      onRenderStarted: routeForm.clearCompositePreview });
    preview = useWorkspacePreviewState({ provider: 'fal', recentJobs, selectedPreview: renders.selectedPreview,
      pendingSummaryMap: renders.pendingSummaryMap, compositeOverride: routeForm.compositeOverride,
      activeVideoGroup: renders.activeVideoGroup, initialPreviewGroup: null, effectiveRequestedEngineId: null,
      effectiveRequestedEngineToken: null, requestedJobId: null, fromVideoId: null });
    return null;
  }
  const root = createRoot(dom.window.document.getElementById('root')!);
  let mounted = true;
  let submission: Promise<void> | undefined;
  await act(async () => root.render(React.createElement(Fixture)));
  return {
    wallet, walletRequests, generated, errors, topups,
    get preview() { return preview.displayCompositeGroup; },
    async failGeneration(error: 'INSUFFICIENT_WALLET_FUNDS' | 'CREATOR_FUNDING_UNAVAILABLE') {
      await act(async () => {
        generationResponses[0](Response.json({ error }, { status: error === 'INSUFFICIENT_WALLET_FUNDS' ? 402 : 422 }));
        await new Promise(resolve => setTimeout(resolve, 0));
      });
    },
    async complete() {
      await act(async () => {
        generationResponses[0](new Response(JSON.stringify({ ok: true, jobId: 'job_completed_fixture',
          status: 'completed', videoUrl: 'https://example.com/ready.mp4' })));
        await new Promise(resolve => setTimeout(resolve, 0));
      });
    },
    async selectExisting() {
      const group: VideoGroup = { id: 'previous-job', provider: 'fal', layout: 'x1', status: 'ready',
        createdAt: '2026-09-15T00:00:00Z', items: [{ id: 'previous-job', jobId: 'previous-job',
          url: 'https://example.com/previous.mp4', aspect: '16:9' }] };
      const member: GroupMemberSummary = { id: 'previous-job', jobId: 'previous-job', engineLabel: 'Test Video',
        durationSec: 5, createdAt: group.createdAt, source: 'job', status: 'completed', videoUrl: group.items[0].url };
      await act(async () => {
        routeForm.setCompositeOverride(group);
        routeForm.setCompositeOverrideSummary({ id: group.id, source: 'history', count: 1,
          totalPriceCents: null, createdAt: group.createdAt, hero: member, previews: [], members: [member] });
      });
    },
    sessionHint() { dom.window.sessionStorage.setItem('last-known:user-id', 'fixture-user'); },
    get pendingSessions() { return sessions.length; },
    get options() { return options; },
    async start() { await act(async () => { submission = generation.startRender(); for (let i = 0; i < 20 && !sessions.length; i++) await new Promise(resolve => setTimeout(resolve, 5)); }); },
    async session(token: string | null = 'fixture-a') { await act(async () => { sessions.shift()!({ data: { session: token ? { access_token: token } as never : null }, error: null }); await new Promise(resolve => setTimeout(resolve, 0)); }); },
    async balance(balanceCents = 100000, creatorBalanceCents = 0) { await act(async () => { wallet[0](new Response(JSON.stringify({ balanceCents, creatorBalanceCents }))); await submission; }); },
    async update(patch: Partial<typeof options>) { options = { ...options, ...patch }; await act(async () => root.render(React.createElement(Fixture))); },
    async unmount() { await act(async () => root.unmount()); mounted = false; },
    async dispose() { if (mounted) await act(async () => root.unmount()); supabase.auth.getSession = original; dom.window.close(); for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); } },
  };
}

test('draft change during deferred session rejects captured quote before wallet fetch', async () => {
  const f = await mount();
  try {
    await f.start(); await f.update({ preflight: null, form: { ...f.options.form!, durationSec: 10 } });
    await f.session('fixture-b'); assert.equal(f.wallet.length, 0); assert.equal(f.generated.length, 0);
  } finally { await f.dispose(); }
});

test('unavailable Edit rejects a cached quote before session, wallet or provider submission', async () => {
  const f = await mount();
  try {
    await f.update({ selectedEngine: { id: 'seedance-2-5', label: 'Seedance 2.5', modeAvailability: { v2v: { available: false, reason: 'provider_disabled' } } } as never,
      activeMode: 'v2v' as never, submissionMode: 'v2v' as never });
    await f.start();
    assert.equal(f.pendingSessions, 0);
    assert.equal(f.walletRequests.length, 0);
    assert.equal(f.generated.length, 0);
    assert.match(f.errors[0] ?? '', /unavailable/);
  } finally { await f.dispose(); }
});

for (const boundary of ['session', 'wallet'] as const) {
  for (const change of ['draft', 'account', 'iterations', 'auth', 'quote', 'prompt', 'creator mode', 'unmount'] as const) {
    test(`${change} change during ${boundary} wait cancels submission`, async () => {
      const f = await mount();
      try {
        await f.start();
        if (boundary === 'wallet') { await f.session(); assert.equal(f.wallet.length, 1); }
        if (change === 'creator mode') await f.update({ creatorCreditsOnly: true });
        if (change === 'draft') await f.update({ form: { ...f.options.form!, durationSec: 10 } });
        if (change === 'account') await f.update({ accessToken: 'fixture-b' });
        if (change === 'iterations') await f.update({ form: { ...f.options.form!, iterations: 3 } });
        if (change === 'auth') await f.update({ authChecked: false });
        if (change === 'quote') await f.update({ preflight: null });
        if (change === 'prompt') await f.update({ effectivePrompt: 'A changed prompt' });
        if (change === 'unmount') await f.unmount();
        if (boundary === 'session') { await f.session(); assert.equal(f.wallet.length, 0); }
        else await f.balance(0);
        assert.equal(f.generated.length, 0);
        assert.deepEqual(f.errors, []); assert.deepEqual(f.topups, []);
      } finally { await f.dispose(); }
    });
  }
}

test('mismatched session token cannot use an otherwise current quote', async () => {
  const f = await mount();
  try { await f.start(); await f.session('fixture-b'); assert.equal(f.wallet.length, 0); assert.equal(f.generated.length, 0); }
  finally { await f.dispose(); }
});

for (const total of [125, 0]) {
  test(`matching submission with a ${total}-cent quote reaches generation`, async () => {
    const f = await mount();
    try {
      await f.update({ preflight: { ok: true, total } });
      await f.start(); await f.session();
      if (total) { assert.equal(f.wallet.length, 1); await f.balance(); }
      else assert.equal(f.wallet.length, 0);
      assert.equal(f.generated.length, 1);
      const payload = JSON.parse(f.generated[0].body as string);
      assert.equal(payload.durationSec, 5);
      assert.equal(payload.creatorCreditsOnly, undefined);
      assert.equal(new Headers(f.generated[0].headers).get('Authorization'), 'Bearer fixture-a');
    } finally { await f.dispose(); }
  });
}

test('Creator mode sends the exclusive funding request and never substitutes paid funds', async () => {
  for (const creatorBalance of [124, 125]) {
    const f = await mount();
    try {
      const engineId = 'seedance-2-0-mini';
      await f.update({
        creatorCreditsOnly: true,
        selectedEngine: { ...f.options.selectedEngine!, id: engineId },
        form: { ...f.options.form!, engineId, resolution: '720p' },
      });
      await f.start();
      await f.session();
      await f.balance(10_000, creatorBalance);
      assert.deepEqual(f.topups, []);
      if (creatorBalance === 124) {
        assert.equal(f.generated.length, 0);
        assert.match(f.errors[0], /standard generator/);
      } else {
        const payload = JSON.parse(String(f.generated[0].body));
        assert.equal(payload.creatorCreditsOnly, true);
        assert.equal(payload.resolution, '720p');
      }
    } finally { await f.dispose(); }
  }
});

test('Creator mode handles a changed server balance or eligibility without a paid top-up', async () => {
  for (const [error, message] of [
    ['INSUFFICIENT_WALLET_FUNDS', /standard generator/],
    ['CREATOR_FUNDING_UNAVAILABLE', /model and resolution/],
  ] as const) {
    const f = await mount();
    try {
      const engineId = 'seedance-2-0-fast';
      await f.update({
        creatorCreditsOnly: true,
        selectedEngine: { ...f.options.selectedEngine!, id: engineId },
        form: { ...f.options.form!, engineId, resolution: '480p' },
      });
      await f.start();
      await f.session();
      await f.balance(10_000, 125);
      await f.failGeneration(error);
      assert.match(f.errors[0], message);
      assert.deepEqual(f.topups, []);
      assert.equal(f.generated.length, 1);
    } finally { await f.dispose(); }
  }
});

test('Creator mode rejects an ineligible resolution even on a free quote', async () => {
  const f = await mount();
  try {
    const engineId = 'seedance-2-0-fast';
    await f.update({
      creatorCreditsOnly: true,
      selectedEngine: { ...f.options.selectedEngine!, id: engineId },
      form: { ...f.options.form!, engineId, resolution: '1080p' },
      preflight: { ok: true, total: 0 },
    });
    await f.start();
    await f.session();
    assert.equal(f.wallet.length, 0);
    assert.equal(f.generated.length, 0);
    assert.deepEqual(f.topups, []);
    assert.match(f.errors[0], /model and resolution/);
  } finally { await f.dispose(); }
});

test('returning to the original draft does not revive an in-flight attempt', async () => {
  const f = await mount();
  try {
    const form = f.options.form;
    await f.start(); await f.update({ form: { ...form!, iterations: 3 } }); await f.update({ form });
    await f.session(); assert.equal(f.wallet.length, 0); assert.equal(f.generated.length, 0);
  } finally { await f.dispose(); }
});


test('explicit workspace token dispatches wallet and generation without an intervening session await', async () => {
  const f = await mount();
  try {
    f.sessionHint(); await f.start(); await f.session();
    assert.equal(f.pendingSessions, 0); assert.equal(f.wallet.length, 1);
    await f.balance(); assert.equal(f.pendingSessions, 0); assert.equal(f.generated.length, 1);
  } finally { await f.dispose(); }
});


test('implicit authFetch callers still resolve session and attach its token', async () => {
  const f = await mount();
  try {
    f.sessionHint();
    const { authFetch } = await import('../frontend/src/lib/authFetch');
    let response!: Promise<Response>;
    await act(async () => {
      response = authFetch('/api/wallet');
      for (let attempt = 0; attempt < 100 && f.pendingSessions === 0; attempt += 1) {
        await new Promise(resolve => setTimeout(resolve, 1));
      }
    });
    assert.equal(f.pendingSessions, 1); assert.equal(f.wallet.length, 0);
    await f.session(); assert.equal(f.wallet.length, 1);
    assert.equal(new Headers(f.walletRequests[0].headers).get('Authorization'), 'Bearer fixture-a');
    await f.balance(); await response;
  } finally { await f.dispose(); }
});


test('a launched render replaces the previous rail preview and displays its completed video without a click', async () => {
  const f = await mount();
  try {
    await f.selectExisting();
    assert.equal(f.preview?.items[0].id, 'previous-job');
    await f.start(); await f.session();
    assert.equal(f.preview?.items[0].id, 'previous-job', 'preflight does not clear the preview');
    await f.balance();
    assert.equal(f.generated.length, 1);
    assert.equal(f.preview?.status, 'loading');
    assert.notEqual(f.preview?.items[0].id, 'previous-job');
    assert.equal(f.preview?.items[0].meta?.observation?.stage, 'submitting');
    await f.complete();
    assert.equal(f.preview?.status, 'ready');
    assert.equal(f.preview?.items[0].url, 'https://example.com/ready.mp4');
    await f.selectExisting();
    assert.equal(f.preview?.items[0].id, 'previous-job', 'manual selection remains possible while rendering');
  } finally { await f.dispose(); }
});

test('an insufficient balance keeps the selected preview', async () => {
  const f = await mount();
  try {
    await f.selectExisting(); await f.start(); await f.session(); await f.balance(0);
    assert.equal(f.generated.length, 0);
    assert.equal(f.preview?.items[0].id, 'previous-job');
  } finally { await f.dispose(); }
});


test('choosing a previous video during generation is not overridden by completion', async () => {
  const f = await mount();
  try {
    await f.start(); await f.session(); await f.balance();
    assert.equal(f.preview?.status, 'loading');
    await f.selectExisting(); await f.complete();
    assert.equal(f.preview?.items[0].id, 'previous-job');
  } finally { await f.dispose(); }
});


test('launching several takes selects the whole new batch in the main preview', async () => {
  const f = await mount();
  try {
    await f.selectExisting();
    await f.update({ form: { ...f.options.form!, iterations: 3 } });
    await f.start(); await f.session(); await f.balance();
    assert.equal(f.generated.length, 3);
    assert.equal(f.preview?.status, 'loading');
    assert.equal(f.preview?.items.length, 3);
    assert.ok(f.preview?.items.every(item => item.id !== 'previous-job'));
  } finally { await f.dispose(); }
});
