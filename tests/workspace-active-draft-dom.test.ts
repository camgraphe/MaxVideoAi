import { expect } from '@playwright/test';
import assert from 'node:assert/strict';
import test from 'node:test';
import { mockBrowserSession } from './helpers/browser-session-fixture';
import { JSDOM } from 'jsdom';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { listFalEngines } from '../frontend/src/config/falEngines';
import { isArchivedGenerationModel } from '../frontend/lib/model-generation-policy';
import { useWorkspaceRouteFormState } from '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceRouteFormState';
import { useWorkspaceAssetState } from '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceAssetState';
import { useWorkspaceDraftHydration } from '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceDraftHydration';
import { useWorkspaceInputSchemaState } from '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceInputSchemaState';
import {
  decodeWorkspaceActiveDraft,
  encodeWorkspaceActiveDraft,
  workspaceActiveDraftKey,
} from '../frontend/app/(core)/(workspace)/app/_lib/workspace-active-draft';
import { coerceFormState } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-engine-helpers';
import { serializeWorkspaceModelSetup } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-model-setups';
import { resolveVideoOperationEngine } from '../frontend/lib/video-operation';
import { stageGuestCreation } from '../frontend/lib/guest-creation-continuation';
import { useWorkspaceGalleryActions } from '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceGalleryActions';
import type { LocalRenderGroup } from '../frontend/app/(core)/(workspace)/app/_lib/render-persistence';
import type { GroupSummary } from '../frontend/types/groups';
import {
  resolveWorkspaceComposerFacts,
  resolveWorkspaceWorkflow,
} from '../frontend/app/(core)/(workspace)/app/_lib/workspace-workflow-projection';
const allEngines = listFalEngines()
  .filter((e) => ['seedance-2-0', 'kling-3-pro', 'kling-o3-pro', 'ltx-2-3', 'minimax-h3-max'].includes(e.id))
  .map((e) => e.engine);
const noop = () => {};
const jobs: never[] = [];
async function mount({
  stored = null as string | null,
  unavailable = false,
  initialAuth = 'authed',
  locale = 'en',
  galleryRenderGroups = new Map<string, LocalRenderGroup>(),
  extraEngines = [] as typeof allEngines,
} = {}) {
  let engines = [...allEngines, ...extraEngines];
  let authStatus = initialAuth,
    accountId: string | null = 'a',
    accessToken: string | null = 'token-a';
  let requestedJobId: string | null = null,
    requestedEngineId: string | null = null,
    requestedMode: any = null;
  const renders: any[] = [];
  const requests: Array<{
    url: string;
    resolve: (value: Response) => void;
    reject: (error: Error) => void;
  }> = [];
  const notices: string[] = [];
  let libraryWrites = 0;
  const dom = new JSDOM('<div id="root"></div>', {
    url: 'http://localhost/app',
  });
  if (stored !== null) dom.window.sessionStorage.setItem(workspaceActiveDraftKey('a'), stored);
  const previous = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries({
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    sessionStorage: unavailable
      ? {
          getItem() {
            throw new Error('unavailable');
          },
          setItem() {
            throw new Error('unavailable');
          },
        }
      : dom.window.sessionStorage,
    IS_REACT_ACT_ENVIRONMENT: true,
    fetch: (url: string) => url === '/api/legal/reference-rights'
      ? Promise.resolve(Response.json({ accepted: true, userId: accountId, version: '2026-11-30' }))
      : new Promise<Response>((resolve, reject) => {
        assert.ok(url.startsWith('/api/'), 'no external requests');
        requests.push({ url, resolve, reject });
      }),
  })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value,
    });
  }
  const session = await mockBrowserSession(initialAuth === 'authed' ? accountId : null);
  const { useWorkspaceReferenceAssets } = await import(
    '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceReferenceAssets'
  );
  const { useWorkspaceKlingElementAssets } = await import(
    '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceKlingElementAssets'
  );
  const { useWorkspaceVideoSettings } = await import(
    '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceVideoSettings'
  );
  const showNotice = (notice: string | null) => {
    if (notice) notices.push(notice);
  };
  const setLibrary = () => {
    libraryWrites += 1;
  };
  const engineMap = new Map(engines.map((e) => [e.id, e]));
  const legacy = new Map<string, string>();
  const readStorage = (key: string) => legacy.get(`${accountId ?? 'anon'}:${key}`) ?? null;
  const writeStorage = (key: string, value: string) => {
    legacy.set(`${accountId ?? 'anon'}:${key}`, value);
  };
  let current: any;
  function Fixture() {
    const confirmed = authStatus === 'authed' && accountId && accessToken ? accountId : null;
    const route = useWorkspaceRouteFormState(
      confirmed ?? (authStatus === 'loggedOut' ? 'public' : null),
    );
    const assets = useWorkspaceAssetState(confirmed ?? (authStatus === 'loggedOut' ? 'public' : null));
    const [hydratedForScope, setHydratedForScope] = React.useState<string | null>(null);
    const preserveStoredDraftRef = React.useRef(false),
      hasStoredFormRef = React.useRef(false);
    const hydration = useWorkspaceDraftHydration({
      ...route,
      ...assets,
      engines,
      requestedJobId,
      fromVideoId: null,
      effectiveRequestedEngineId: requestedEngineId,
      effectiveRequestedEngineToken: requestedEngineId ?? '',
      effectiveRequestedMode: requestedMode,
      storageScope: accountId ?? 'anon',
      hydratedForScope,
      setHydratedForScope,
      readStorage,
      readScopedStorage: readStorage,
      writeStorage,
      recentJobs: jobs,
      selectedPreview: null,
      rendersLength: 0,
      preserveStoredDraftRef,
      hasStoredFormRef,
      setSelectedPreview: noop,
      hydratePendingRendersFromStorage: noop,
      resetRenderState: noop,
      authStatus,
      accountId,
      accessToken,
      locale: 'en',
    } as any);
    const baseEngine = engines.find((e) => e.id === route.form?.engineId) ?? null;
    const selectedEngine = baseEngine && route.form?.operation
      ? resolveVideoOperationEngine(baseEngine, route.form.mode, route.form.operation) : baseEngine;
    const workflow = resolveWorkspaceWorkflow({
      engine: selectedEngine,
      form: route.form,
      inputAssets: assets.inputAssets,
      klingElements: route.klingElements,
    });
    useWorkspaceInputSchemaState({
      ...workflow,
      selectedEngine,
      uiLocale: 'en',
      authChecked: true,
      authLoading: false,
      authenticatedUserId: 'a',
      uploadLockedCopy: '',
      setForm: route.setForm,
      setInputAssets: assets.setInputAssets,
      hydrationReady: (hydration as any)?.ready ?? true,
    } as any);
    const referenceHandlers = useWorkspaceReferenceAssets({
      ...assets,
      accountScope: confirmed,
      engineId: route.form?.engineId,
      inputSchema: selectedEngine?.inputSchema,
      preferredMode: workflow.submissionMode,
      workflowCopy: {
        clearReferencesToUseStartEnd: 'clear refs',
        clearStartEndToUseReferences: 'clear frames',
      },
      showNotice,
      assetLibrarySource: 'all',
      resetAssetLibraryForSource: noop,
      setAssetPickerTarget: noop,
      setAssetLibrary: setLibrary,
    });
    const klingHandlers = useWorkspaceKlingElementAssets({
      ...route,
      accountScope: confirmed,
      showNotice,
      assetLibrarySource: 'all',
      resetAssetLibraryForSource: noop,
      setAssetPickerTarget: noop,
    });
    const videoSettings = useWorkspaceVideoSettings({
      ...route,
      ...assets,
      locale,
      accountScope: confirmed ?? (authStatus === 'loggedOut' ? 'public' : null),
      activeDraftReady: hydration.ready,
      hasActiveSetup: hydration.hasActiveSetup,
      draftRevision: hydration.revision,
      engines,
      engineMap,
      provider: 'fal',
      fromVideoId: null,
      requestedJobId,
      searchString: '',
      sharedVideoSettings: null,
      authChecked: Boolean(confirmed),
      hydratedForScope,
      storageScope: accountId ?? 'anon',
      effectiveRequestedEngineId: requestedEngineId,
      effectiveRequestedEngineToken: requestedEngineId,
      rendersLength: 0,
      compositeOverride: null,
      compositeOverrideSummary: null,
      focusComposer: noop,
      readScopedStorage: readStorage,
      writeScopedStorage: writeStorage,
      replaceRoute: noop,
      setSelectedPreview: noop,
      setNotice: showNotice,
    } as any);
    const galleryActions = useWorkspaceGalleryActions({
      provider: 'fal', renderGroups: galleryRenderGroups, batchHeroes: {}, fallbackEngineId: 'seedance-2-0',
      sharedPrompt: null, selectedPreview: null, compositeOverrideSummary: null,
      applyVideoSettingsFromTile: videoSettings.applyVideoSettingsFromTile,
      hydrateVideoSettingsFromJob: videoSettings.hydrateVideoSettingsFromJob,
      focusComposer: noop, showNotice, writeScopedStorage: writeStorage, setPrompt: route.setPrompt,
      setActiveGroupId: noop, setViewMode: noop, setActiveBatchId: noop, setBatchHeroes: noop,
      setSelectedPreview: noop, setCompositeOverride: noop, setCompositeOverrideSummary: noop, setSharedPrompt: noop,
    });
    current = {
      ...route,
      ...assets,
      hydration,
      workflow,
      referenceHandlers,
      klingHandlers,
      videoSettings,
      galleryActions,
    };
    renders.push({
      authStatus,
      accountId,
      prompt: route.prompt,
      form: route.form,
      inputAssets: assets.inputAssets,
      klingElements: route.klingElements,
      ready: hydration.ready,
    });
    return React.createElement('output', null, JSON.stringify(assets.inputAssets));
  }
  const container = dom.window.document.getElementById('root')!;
  let root = createRoot(container);
  await act(async () => root.render(React.createElement(Fixture)));
  return {
    get current() {
      return current;
    },
    renders,
    requests,
    notices,
    get libraryWrites() {
      return libraryWrites;
    },
    storage: dom.window.sessionStorage,
    async auth(
      status: string,
      id: string | null = accountId,
      token: string | null = id ? `token-${id}` : null,
    ) {
      authStatus = status;
      accountId = id;
      accessToken = token;
      session.setUserId(status === 'authed' ? id : null);
      await act(async () => root.render(React.createElement(Fixture)));
    },
    async request(engine: string | null, mode: any = null, job: string | null = null) {
      requestedEngineId = engine;
      requestedMode = mode;
      requestedJobId = job;
      await act(async () => root.render(React.createElement(Fixture)));
    },
    async retireEngine(id: string) {
      await act(async () => root.unmount());
      engines = engines.filter((e) => e.id !== id);
      root = createRoot(container);
      await act(async () => root.render(React.createElement(Fixture)));
    },
    async pauseEngine(id: string) {
      await act(async () => root.unmount());
      engines = engines.map((engine) =>
        engine.id === id ? { ...engine, availability: 'paused' as const } : engine,
      );
      root = createRoot(container);
      await act(async () => root.render(React.createElement(Fixture)));
    },
    async removeEngineField(id: string, fieldId: string) {
      await act(async () => root.unmount());
      engines = engines.map((engine) =>
        engine.id === id
          ? {
              ...engine,
              inputSchema: engine.inputSchema
                ? {
                    ...engine.inputSchema,
                    required: engine.inputSchema.required?.filter((field) => field.id !== fieldId),
                    optional: engine.inputSchema.optional?.filter((field) => field.id !== fieldId),
                  }
                : engine.inputSchema,
            }
          : engine,
      );
      root = createRoot(container);
      await act(async () => root.render(React.createElement(Fixture)));
    },
    async remount() {
      await act(async () => root.unmount());
      root = createRoot(container);
      await act(async () => root.render(React.createElement(Fixture)));
    },
    async close() {
      authStatus = 'loggedOut';
      accountId = null;
      accessToken = null;
      await act(async () => root.render(React.createElement(Fixture)));
      await act(async () => root.unmount());
      await session.restore();
      dom.window.close();
      for (const [key, descriptor] of previous) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else Reflect.deleteProperty(globalThis, key);
      }
    },
  };
}
test('ready Start frame survives attach → route departure → Video remount with exact original role', async () => {
  const view = await mount();
  try {
    const frame = {
      id: 'frame-original',
      fieldId: 'image_url',
      kind: 'image',
      name: 'Original',
      size: 42,
      type: 'image/png',
      status: 'ready',
      url: 'https://assets.test/original.png',
      previewUrl: 'https://assets.test/preview.png',
      assetId: 'owned-image',
      width: 640,
      height: 360,
      durationSec: null,
    };
    await act(async () => {
      view.current.setPrompt('My complete draft');
      view.current.setInputAssets({ image_url: [frame] });
    });
    assert.deepEqual(view.current.inputAssets.image_url, [frame]);
    await view.remount();
    assert.equal(view.current.prompt, 'My complete draft');
    assert.deepEqual(view.current.inputAssets.image_url, [frame]);
  } finally {
    await view.close();
  }
});

const media = (fieldId: string, kind: 'image' | 'video' | 'audio' = 'image', index = 0) => ({
  id: `${fieldId}-${index}`,
  fieldId,
  kind,
  name: `${kind} original`,
  size: 42,
  type: `${kind}/${kind === 'image' ? 'png' : kind === 'audio' ? 'mpeg' : 'mp4'}`,
  status: 'ready' as const,
  url: `https://assets.test/${fieldId}-${index}`,
  previewUrl: `https://assets.test/preview-${fieldId}-${index}`,
  assetId: `owned-${fieldId}-${index}`,
  width: kind === 'audio' ? null : 640,
  height: kind === 'audio' ? null : 360,
  durationSec: kind === 'image' ? null : 7.25,
});
test('authenticated Kling Modify survives remount with its explicit Edit identity and original source', async () => {
  const view = await mount();
  try {
    const engine = allEngines.find(e => e.id === 'kling-o3-pro')!;
    for (const withSource of [false, true]) {
      const source = { ...media('video_url', 'video'), width: 720, height: 1280 };
      await act(async () => {
        view.current.setForm({ ...coerceFormState(engine, 'v2v', null), operation: 'kling-edit',
          extraInputValues: { keep_audio: false } });
        view.current.setInputAssets(withSource ? { video_url: [source] } : {});
        view.current.setPrompt('Keep the person and change the background');
      });
      await view.remount();
      assert.equal(view.current.form.operation, 'kling-edit');
      assert.equal(view.current.form.extraInputValues.keep_audio, false);
      assert.deepEqual(view.current.inputAssets, withSource ? { video_url: [source] } : {});
      assert.equal(view.current.prompt, 'Keep the person and change the background');
    }
    assert.equal(view.libraryWrites, 0);
  } finally { await view.close(); }
});
test('authenticated H3 Relight restores its own lighting image, resolution and source', async () => {
  const view = await mount();
  try {
    const engine = allEngines.find(e => e.id === 'minimax-h3-max')!;
    const assets = { video_url: [media('video_url', 'video')], reference_image_url: [media('reference_image_url')] };
    await act(async () => {
      view.current.setForm({ ...coerceFormState(engine, 'v2v', null), operation: 'h3-relight', resolution: '480P', aspectRatio: '9:16' });
      view.current.setInputAssets(assets);
      view.current.setPrompt('');
    });
    await view.remount();
    assert.equal(view.current.form.operation, 'h3-relight');
    assert.equal(view.current.form.resolution, '480P');
    assert.equal(view.current.form.aspectRatio, '9:16');
    assert.deepEqual(view.current.inputAssets, assets);
    assert.equal(view.current.prompt, '');
    assert.equal(view.current.hydration.ready, true);
    assert.equal(view.libraryWrites, 0);
  } finally { await view.close(); }
});
const snapshot = (view: Awaited<ReturnType<typeof mount>>) => {
  const {
    form,
    prompt,
    negativePrompt,
    inputAssets,
    klingElements,
    multiPromptEnabled,
    multiPromptScenes,
    shotType,
    voiceIdsInput,
    cfgScale,
  } = view.current;
  return JSON.parse(
    JSON.stringify({
      form,
      prompt,
      negativePrompt,
      inputAssets,
      klingElements,
      multiPromptEnabled,
      multiPromptScenes,
      shotType,
      voiceIdsInput,
      cfgScale,
    }),
  );
};
for (const hasAccountDraft of [false, true]) {
  test(`guest continuation survives post-auth route return ${hasAccountDraft ? 'with' : 'without'} an existing account draft`, async () => {
    const view = await mount({ initialAuth: 'pending' });
    try {
      const base = snapshot(view);
      const engine = allEngines.find((entry) => entry.id === 'kling-o3-pro')!;
      const source = { ...media('video_url', 'video'), width: 720, height: 1280 };
      const serialized = serializeWorkspaceModelSetup({
        ...base,
        form: { ...coerceFormState(engine, 'v2v', null), operation: 'kling-edit', extraInputValues: { keep_audio: false } },
        inputAssets: { video_url: [source] },
        prompt: 'Guest setup retained after sign-in and a billing visit',
        negativePrompt: 'No camera cuts',
      });
      assert.equal(serialized.ok, true);
      if (!serialized.ok) return;
      const previous = { ...serialized.setup, prompt: 'Existing account setup', inputAssets: {} };
      if (hasAccountDraft) {
        const encoded = encodeWorkspaceActiveDraft({
          current: { modelId: engine.id, updatedAt: Date.now(), setup: previous }, recovery: null,
        }, 'a');
        assert.equal(encoded.ok, true);
        if (!encoded.ok) return;
        view.storage.setItem(workspaceActiveDraftKey('a'), encoded.value);
      }
      stageGuestCreation(view.storage, '/app', JSON.stringify(serialized.setup), 'synthetic-continuation');
      window.history.replaceState({}, '', '/app?continueDraft=synthetic-continuation');
      assert.ok(view.storage.getItem('maxvideoai:guest-creation:v1'), 'pending auth has not consumed the setup');
      await view.auth('authed', 'a');
      assert.equal(view.current.hydration.ready, true);
      assert.deepEqual(snapshot(view), serialized.setup, 'the visible post-auth form is exact');
      assert.equal(view.storage.getItem('maxvideoai:guest-creation:v1'), null, 'handoff remains one-use');
      assert.equal(window.location.search, '');
      await view.remount(); // Billing or another route may unmount the workspace.
      assert.deepEqual(snapshot(view), serialized.setup, 'return must not restore the displaced account setup or defaults');
      const stored = decodeWorkspaceActiveDraft(view.storage.getItem(workspaceActiveDraftKey('a')), 'a');
      assert.deepEqual(stored.current?.setup, serialized.setup);
      assert.deepEqual(stored.recovery?.setup ?? null, hasAccountDraft ? previous : null);
      assert.equal(view.libraryWrites, 0);
      assert.equal(view.requests.length, 0, 'no auth, payment, upload or generation service is called');
    } finally { await view.close(); }
  });
}
for (const resolution of ['remove recovery', 'retire account']) {
  test(`guest continuation with an oversized combined record survives remount until ${resolution}`, async () => {
    const view = await mount({ initialAuth: 'pending' });
    try {
      const engine = allEngines.find((entry) => entry.id === 'kling-o3-pro')!;
      const serialized = serializeWorkspaceModelSetup({
        ...snapshot(view), form: { ...coerceFormState(engine, 'v2v', null), operation: 'kling-edit' },
        prompt: 'g'.repeat(99_000), inputAssets: { video_url: [media('video_url', 'video')] },
      });
      assert.equal(serialized.ok, true);
      if (!serialized.ok) return;
      const previous = { ...serialized.setup, prompt: 'a'.repeat(980_000) };
      const encoded = encodeWorkspaceActiveDraft({
        current: { modelId: engine.id, updatedAt: Date.now(), setup: previous }, recovery: null,
      }, 'a');
      assert.equal(encoded.ok, true);
      if (!encoded.ok) return;
      view.storage.setItem(workspaceActiveDraftKey('a'), encoded.value);
      assert.equal(stageGuestCreation(view.storage, '/app', JSON.stringify(serialized.setup), 'synthetic-large-continuation'), true);
      window.history.replaceState({}, '', '/app?continueDraft=synthetic-large-continuation');
      await view.auth('authed', 'a');
      for (const remount of [false, true]) {
        if (remount) await view.remount();
        assert.deepEqual(snapshot(view), serialized.setup);
        assert.deepEqual(view.current.hydration.recoverySetup?.setup, previous);
        assert.equal(view.current.hydration.error, 'oversized', 'a failed envelope save stays visible');
        assert.equal(view.current.hydration.memoryOnly, true);
        assert.equal(view.storage.getItem(workspaceActiveDraftKey('a')), encoded.value, 'the persistent account record and size limit remain intact');
      }
      if (resolution === 'remove recovery') {
        await act(async () => view.current.hydration.removeRecovery());
        assert.equal(view.current.hydration.error, null);
        assert.equal(view.current.hydration.memoryOnly, false);
        const stored = decodeWorkspaceActiveDraft(view.storage.getItem(workspaceActiveDraftKey('a')), 'a');
        assert.deepEqual(stored.current?.setup, serialized.setup);
        assert.equal(stored.recovery, null);
        await view.remount();
        assert.deepEqual(snapshot(view), serialized.setup);
      } else {
        await view.auth('authed', 'b');
        assert.notEqual(view.current.prompt, serialized.setup.prompt);
        assert.equal(view.current.hydration.recoverySetup, null);
        await view.auth('authed', 'a');
        assert.deepEqual(snapshot(view), previous, 'retired document-only continuation must not cross accounts');
      }
      assert.equal(view.libraryWrites, 0);
      assert.equal(view.requests.length, 0);
    } finally { await view.close(); }
  });
}
for (const scenario of [
  {
    name: 'Start and End frame',
    engine: 'seedance-2-0',
    mode: 't2v',
    assets: {
      image_url: [media('image_url')],
      end_image_url: [media('end_image_url')],
    },
  },
  {
    name: 'mixed sparse image, video and audio references',
    engine: 'seedance-2-0',
    mode: 'r2v',
    assets: {
      image_urls: [null, media('image_urls', 'image', 1)],
      video_urls: [media('video_urls', 'video')],
      audio_urls: [null, media('audio_urls', 'audio', 1)],
    },
  },
])
  test(`complete ${scenario.name} and specialized values survive committed departure`, async () => {
    const view = await mount();
    try {
      const engine = allEngines.find((e) => e.id === scenario.engine)!;
      assert.ok(engine, 'real catalog engine required');
      await act(async () => {
        view.current.setForm(coerceFormState(engine, scenario.mode as any, null));
        view.current.setInputAssets(scenario.assets);
        view.current.setPrompt('A retained prompt');
        view.current.setNegativePrompt('No flicker');
        view.current.setVoiceIdsInput('voice-one,voice-two');
        view.current.setCfgScale(0.7);
        view.current.setMultiPromptEnabled(true);
        view.current.setShotType('intelligent');
        view.current.setMultiPromptScenes([
          { id: 'scene-one', prompt: 'Opening', duration: 3 },
          { id: 'scene-two', prompt: 'Ending', duration: 4 },
        ]);
      });
      assert.deepEqual(view.current.inputAssets, scenario.assets);
      const expected = snapshot(view);
      await view.remount();
      assert.deepEqual(snapshot(view), expected);
      assert.equal(view.current.hydration.error, null);
    } finally {
      await view.close();
    }
  });
test('Kling frontal, sparse references and source video retain distinct original identities', async () => {
  const view = await mount();
  try {
    const engine = allEngines.find((e) => e.id === 'kling-3-pro')!;
    await act(async () => {
      view.current.setForm(coerceFormState(engine, 't2v', null));
      view.current.setKlingElements([
        {
          id: 'subject-one',
          frontal: media('frontal'),
          references: [null, media('reference', 'image', 1)],
          video: media('video', 'video'),
        },
      ]);
    });
    const serialized = serializeWorkspaceModelSetup(snapshot(view));
    assert.equal(serialized.ok, true);
    await view.remount();
    assert.deepEqual(snapshot(view), serialized.ok ? serialized.setup : null);
  } finally {
    await view.close();
  }
});
test('initial pending auth imports no private assets; A → pending → B → A and logout never flash the previous account', async () => {
  const view = await mount({ initialAuth: 'unknown' });
  try {
    assert.equal(view.current.form, null);
    assert.deepEqual(view.current.inputAssets, {});
    await view.auth('authed', 'a');
    await act(async () => {
      view.current.setPrompt('private-A');
      view.current.setInputAssets({ image_url: [media('image_url')] });
    });
    const a = snapshot(view),
      oldSetPrompt = view.current.setPrompt,
      oldSetAssets = view.current.setInputAssets;
    let start = view.renders.length;
    await view.auth('refreshing', 'a');
    assert.ok(
      view.renders
        .slice(start)
        .every((r) => r.prompt !== 'private-A' && Object.keys(r.inputAssets).length === 0),
    );
    await act(async () => {
      oldSetPrompt('stale-A');
      oldSetAssets({ image_url: [media('foreign')] });
    });
    await view.auth('authed', 'b');
    assert.deepEqual(view.current.inputAssets, {});
    await act(async () => {
      view.current.setPrompt('private-B');
    });
    start = view.renders.length;
    await view.auth('authed', 'a');
    assert.ok(view.renders.slice(start).every((r) => r.prompt !== 'private-B'));
    assert.deepEqual(snapshot(view), a);
    start = view.renders.length;
    await view.auth('loggedOut', null);
    assert.ok(
      view.renders
        .slice(start)
        .every((r) => Object.keys(r.inputAssets).length === 0 && r.prompt !== 'private-A'),
    );
  } finally {
    await view.close();
  }
});
test('incomplete, malformed and oversized edits keep the previous complete record and report status', async () => {
  const view = await mount();
  try {
    await act(async () => {
      view.current.setInputAssets({ image_url: [media('image_url')] });
    });
    const expected = snapshot(view),
      raw = view.storage.getItem(workspaceActiveDraftKey('a'));
    await act(async () =>
      view.current.setInputAssets({
        image_url: [
          {
            ...media('image_url'),
            status: 'uploading',
            url: undefined,
            previewUrl: 'blob:pending',
          },
        ],
      }),
    );
    assert.equal(view.current.hydration.error, 'incomplete');
    assert.equal(view.storage.getItem(workspaceActiveDraftKey('a')), raw);
    await act(async () => {
      view.current.setInputAssets(expected.inputAssets);
      view.current.setCfgScale(NaN);
    });
    assert.equal(view.current.hydration.error, 'invalid');
    assert.equal(view.storage.getItem(workspaceActiveDraftKey('a')), raw);
    await act(async () => {
      view.current.setCfgScale(expected.cfgScale);
      view.current.setPrompt('x'.repeat(1024 * 1024));
    });
    assert.equal(view.current.hydration.error, 'oversized');
    assert.equal(view.storage.getItem(workspaceActiveDraftKey('a')), raw);
    await view.remount();
    assert.deepEqual(snapshot(view), expected);
  } finally {
    await view.close();
  }
});
for (const stored of ['{corrupt', 'x'.repeat(1024 * 1024 + 1)])
  test(`rejected ${stored[0] === '{' ? 'corrupt' : 'oversized'} storage is kept until explicit replacement`, async () => {
    const view = await mount({ stored });
    try {
      assert.ok(view.current.hydration.error);
      assert.equal(view.storage.getItem(workspaceActiveDraftKey('a')), stored);
      await act(async () => view.current.setPrompt('A new edit'));
      assert.equal(view.storage.getItem(workspaceActiveDraftKey('a')), stored);
      await act(async () => view.current.hydration.discardRejected());
      assert.notEqual(view.storage.getItem(workspaceActiveDraftKey('a')), stored);
    } finally {
      await view.close();
    }
  });
test('unavailable storage preserves a complete draft across same-document navigation and pending auth only', async () => {
  const view = await mount({ unavailable: true });
  try {
    await act(async () => {
      view.current.setInputAssets({ image_url: [media('image_url')] });
      view.current.setPrompt('memory-A');
    });
    const expected = snapshot(view);
    assert.equal(view.current.hydration.memoryOnly, true);
    await view.remount();
    assert.deepEqual(snapshot(view), expected);
    await view.auth('refreshing', 'a');
    await view.auth('authed', 'a');
    assert.deepEqual(snapshot(view), expected);
    await view.auth('authed', 'b');
    await view.auth('authed', 'a');
    assert.deepEqual(view.current.inputAssets, {});
    await act(async () => {
      view.current.setPrompt('temporary');
      view.current.setInputAssets({ image_url: [media('image_url')] });
    });
    await view.auth('loggedOut', null);
    await view.auth('authed', 'a');
    assert.deepEqual(view.current.inputAssets, {});
  } finally {
    await view.close();
  }
});
test('explicit job/model requests retain the previous complete setup for Configurations', async () => {
  const view = await mount();
  try {
    await act(async () => {
      view.current.setInputAssets({ image_url: [media('image_url')] });
      view.current.setPrompt('recover me');
    });
    const previous = snapshot(view);
    await view.request('seedance-2-0');
    assert.deepEqual(view.current.hydration.recoverySetup.setup, previous);
    await view.remount();
    assert.equal(view.current.form.engineId, 'seedance-2-0');
    assert.deepEqual(view.current.inputAssets, {});
    assert.deepEqual(view.current.hydration.recoverySetup.setup, previous);
    await view.request(null, null, 'job_explicit');
    assert.ok(view.current.hydration.recoverySetup);
  } finally {
    await view.close();
  }
});
for (const rejected of ['retired', 'paused', 'inapplicable'] as const)
  test(`${rejected} active model recovery stays removed after remount`, async () => {
    const view = await mount();
    try {
      const engine = allEngines.find((entry) => entry.id === 'seedance-2-0')!;
      await act(async () => {
        view.current.setForm(coerceFormState(engine, 't2v', null));
        view.current.setPrompt(`recover ${rejected}`);
        view.current.setInputAssets({ image_url: [media('image_url')] });
      });
      const expected = snapshot(view);
      if (rejected === 'retired') await view.retireEngine(expected.form.engineId);
      else if (rejected === 'paused') await view.pauseEngine(expected.form.engineId);
      else await view.removeEngineField(expected.form.engineId, 'image_url');
      assert.equal(view.current.hydration.error, rejected === 'inapplicable' ? 'invalid' : 'retired');
      assert.deepEqual(view.current.hydration.recoverySetup.setup, expected);
      assert.deepEqual(view.current.inputAssets, {});
      const fallback = snapshot(view);
      await act(async () => view.current.hydration.removeRecovery());
      assert.equal(view.current.hydration.recoverySetup, null);
      assert.deepEqual(snapshot(view), fallback);
      const removed = decodeWorkspaceActiveDraft(
        view.storage.getItem(workspaceActiveDraftKey('a')),
        'a',
      );
      assert.equal(removed.current, null);
      assert.equal(removed.recovery, null);
      await view.remount();
      assert.equal(view.current.hydration.recoverySetup, null);
      assert.equal(view.current.prompt, fallback.prompt);
      assert.deepEqual(snapshot(view).form, fallback.form);
      assert.deepEqual(view.current.inputAssets, fallback.inputAssets);
      assert.equal(view.current.negativePrompt, fallback.negativePrompt);
    } finally {
      await view.close();
    }
  });

test('explicit request keeps displaced recovery distinct and Remove preserves the new current draft', async () => {
  const view = await mount();
  try {
    await act(async () => {
      view.current.setPrompt('previous active draft');
      view.current.setInputAssets({ image_url: [media('image_url')] });
    });
    const previous = snapshot(view);
    await view.request('seedance-2-0');
    assert.deepEqual(view.current.hydration.recoverySetup.setup, previous);
    await view.remount();
    assert.equal(view.current.form.engineId, 'seedance-2-0');
    assert.deepEqual(view.current.hydration.recoverySetup.setup, previous);
    await act(async () => view.current.setPrompt('new current draft'));
    const next = snapshot(view);
    assert.notDeepEqual(next, previous);
    let stored = decodeWorkspaceActiveDraft(
      view.storage.getItem(workspaceActiveDraftKey('a')),
      'a',
    );
    assert.deepEqual(stored.recovery?.setup, previous);
    assert.deepEqual(stored.current?.setup, next);
    await view.request(null);
    assert.deepEqual(snapshot(view), next);
    await act(async () => view.current.hydration.removeRecovery());
    stored = decodeWorkspaceActiveDraft(
      view.storage.getItem(workspaceActiveDraftKey('a')),
      'a',
    );
    assert.equal(stored.recovery, null);
    assert.deepEqual(stored.current?.setup, next);
    await view.remount();
    assert.deepEqual(snapshot(view), next);
    assert.equal(view.current.hydration.recoverySetup, null);
  } finally {
    await view.close();
  }
});

for (const departure of ['route', 'account'] as const) {
  for (const kind of ['field-upload', 'field-mirror', 'kling-upload'] as const)
    test(`late ${kind} after ${departure} departure cannot mutate draft, notice or library cache`, async () => {
      const view = await mount();
      try {
        const field = {
          id: 'image_url',
          type: 'image',
          label: 'Start frame',
          maxCount: 1,
        };
        await act(async () => {
          if (kind === 'field-upload')
            view.current.referenceHandlers.handleAssetAdd(
              field,
              new File(['file'], 'source.bin', {
                type: 'application/octet-stream',
              }),
              0,
            );
          else if (kind === 'field-mirror')
            void view.current.referenceHandlers.handleSelectLibraryAsset(
              field,
              {
                id: 'character',
                url: 'https://fal.media/character.png',
                source: 'character',
                kind: 'image',
              },
              0,
            );
          else
            view.current.klingHandlers.handleKlingElementAssetAdd(
              view.current.klingElements[0].id,
              'frontal',
              new File(['file'], 'source.bin', {
                type: 'application/octet-stream',
              }),
            );
        });
        await expect.poll(() => view.requests.length).toBe(1);
        assert.ok(
          view.requests[0].url ===
            (kind === 'field-mirror' ? '/api/media-library/ensure' : '/api/uploads/image'),
        );
        const retired =
          kind === 'kling-upload' ? view.current.klingHandlers : view.current.referenceHandlers;
        if (departure === 'route') await view.remount();
        else await view.auth('authed', 'b');
        const before = snapshot(view),
          noticeCount = view.notices.length,
          writes = view.libraryWrites;
        await act(async () =>
          view.requests[0].resolve(
            new Response(
              JSON.stringify({
                ok: true,
                asset: { id: 'late', url: 'https://assets.test/late' },
              }),
              { status: 200 },
            ),
          ),
        );
        assert.deepEqual(snapshot(view), before);
        assert.equal(view.notices.length, noticeCount);
        assert.equal(view.libraryWrites, writes);
        await act(async () => {
          if (kind === 'kling-upload') retired.handleKlingElementAdd();
          else
            retired.handleSelectLibraryAsset(
              field,
              {
                id: 'stale-ready',
                url: 'https://assets.test/stale',
                source: 'upload',
                kind: 'image',
              },
              0,
            );
        });
        assert.deepEqual(snapshot(view), before);
      } finally {
        await view.close();
      }
    });
}
test('failed obsolete mirror emits no notice, and settled reservations never replace a newer reference', async () => {
  const view = await mount();
  try {
    const field = { id: 'image_url', type: 'image', maxCount: 1 };
    await act(async () => {
      void view.current.referenceHandlers.handleSelectLibraryAsset(
        field,
        {
          id: 'character',
          url: 'https://fal.media/character.png',
          source: 'character',
          kind: 'image',
        },
        0,
      );
    });
    await act(async () => {
      view.current.setInputAssets({
        image_url: [media('image_url', 'image', 4)],
      });
    });
    await act(async () =>
      view.requests[0].resolve(
        new Response(
          JSON.stringify({
            ok: true,
            asset: { id: 'late', url: 'https://assets.test/late' },
          }),
          { status: 200 },
        ),
      ),
    );
    assert.equal(view.current.inputAssets.image_url[0].id, 'image_url-4');
    assert.equal(view.libraryWrites, 0);
    await act(async () => {
      void view.current.referenceHandlers.handleSelectLibraryAsset(
        field,
        {
          id: 'character',
          url: 'https://fal.media/character.png',
          source: 'character',
          kind: 'image',
        },
        0,
      );
    });
    await view.auth('authed', 'b');
    await act(async () => view.requests[1].reject(new Error('obsolete failed mirror')));
    assert.deepEqual(view.notices, []);
  } finally {
    await view.close();
  }
});
for (const departure of ['edit', 'account', 'route'] as const)
  test(`requested-job response after ${departure} cannot overwrite a newer draft`, async () => {
    const view = await mount();
    try {
      await act(async () => {
        view.current.setPrompt('prior draft');
        view.current.setInputAssets({ image_url: [media('image_url')] });
      });
      const prior = snapshot(view);
      await view.request(null, null, 'job_requested');
      assert.equal(view.requests.length, 1);
      assert.deepEqual(view.current.hydration.recoverySetup.setup, prior);
      if (departure === 'edit') await act(async () => view.current.setPrompt('newer edit'));
      else if (departure === 'account') await view.auth('authed', 'b');
      else await view.remount();
      const expected = snapshot(view);
      await act(async () =>
        view.requests[0].resolve(
          new Response(
            JSON.stringify({
              ok: true,
              settingsSnapshot: {
                schemaVersion: 1,
                surface: 'video',
                engineId: 'seedance-2-0',
                inputMode: 't2v',
                prompt: 'stale response',
                refs: { inputAssets: {} },
              },
            }),
            { status: 200 },
          ),
        ),
      );
      assert.deepEqual(snapshot(view), expected);
      assert.deepEqual(view.notices, []);
    } finally {
      await view.close();
    }
  });
test('successful explicit job applies after active recovery is secured; failed job keeps recovery usable', async () => {
  const view = await mount();
  try {
    await act(async () => {
      view.current.setPrompt('previous');
      view.current.setInputAssets({ image_url: [media('image_url')] });
    });
    const prior = snapshot(view);
    await view.request(null, null, 'job_success');
    assert.deepEqual(view.current.hydration.recoverySetup.setup, prior);
    await act(async () =>
      view.requests[0].resolve(
        new Response(
          JSON.stringify({
            ok: true,
            settingsSnapshot: {
              schemaVersion: 1,
              surface: 'video',
              engineId: 'seedance-2-0',
              inputMode: 't2v',
              prompt: 'Explicit job wins',
              refs: { inputAssets: {} },
            },
          }),
          { status: 200 },
        ),
      ),
    );
    assert.equal(view.current.prompt, 'Explicit job wins');
    assert.equal(view.current.form.engineId, 'seedance-2-0');
    await view.request(null, null, 'job_failed');
    const recovery = view.current.hydration.recoverySetup;
    await act(async () =>
      view.requests[1].resolve(
        new Response(JSON.stringify({ ok: false, error: 'Job unavailable' }), {
          status: 404,
        }),
      ),
    );
    assert.deepEqual(view.current.hydration.recoverySetup, recovery);
    assert.ok(view.notices.includes('Job unavailable'));
  } finally {
    await view.close();
  }
});

test('source audio duration and schema form values survive real schema reconciliation and remount', async () => {
  const view = await mount();
  try {
    const engine = allEngines.find((e) => e.id === 'ltx-2-3')!;
    await act(async () => {
      view.current.setForm({
        ...coerceFormState(engine, 'a2v', null),
        extraInputValues: { guidance_scale: 1.3 },
      });
      view.current.setInputAssets({ audio_url: [media('audio_url', 'audio')] });
      view.current.setCfgScale(0.4);
    });
    assert.equal(view.current.workflow.primaryAudioDurationSec, 7);
    assert.equal(view.current.inputAssets.audio_url[0].durationSec, 7.25);
    assert.equal(view.current.form.extraInputValues.guidance_scale, 1.3);
    const expected = snapshot(view);
    await view.remount();
    assert.deepEqual(snapshot(view), expected);
    const facts = resolveWorkspaceComposerFacts({
      ...snapshot(view),
      engine,
      workflow: view.current.workflow,
    });
    assert.equal(facts.effectiveDurationSec, 7);
  } finally {
    await view.close();
  }
});
test('ready temporary preview is normalized to its valid original, without persisting a blob or File', async () => {
  const view = await mount();
  try {
    await act(async () =>
      view.current.setInputAssets({
        image_url: [
          {
            ...media('image_url'),
            previewUrl: 'blob:temporary',
            file: new File(['bytes'], 'unused.bin'),
          },
        ],
      }),
    );
    const raw = view.storage.getItem(workspaceActiveDraftKey('a'))!;
    assert.ok(!raw.includes('blob:'));
    assert.ok(!raw.includes('unused.bin'));
    await view.remount();
    assert.equal(view.current.inputAssets.image_url[0].url, 'https://assets.test/image_url-0');
    assert.equal(
      view.current.inputAssets.image_url[0].previewUrl,
      'https://assets.test/image_url-0',
    );
  } finally {
    await view.close();
  }
});

for (const initialAuth of ['authed', 'loggedOut']) {
  test(`gallery recall preserves the committed draft until full settings arrive (${initialAuth})`, async () => {
    const view = await mount({ initialAuth });
    try {
      const before = snapshot(view);
      await act(async () => {
        view.current.videoSettings.applyVideoSettingsFromTile({
          id: 'job_gallery', engineId: 'kling-3-pro', prompt: 'Gallery prompt',
          durationSec: 5, aspectRatio: '16:9', iterationCount: 1,
        });
        void view.current.videoSettings.hydrateVideoSettingsFromJob('job_gallery', { requireSnapshot: true });
      });
      assert.deepEqual(snapshot(view), before);
      assert.equal(view.current.videoSettings.recallPending, true);
      await act(async () => view.requests.at(-1)!.resolve(new Response(JSON.stringify({
        ok: true, settingsSnapshot: {
          schemaVersion: 1, surface: 'video', engineId: 'kling-3-pro', inputMode: 't2v',
          prompt: 'Full gallery prompt', core: { durationSec: 10, resolution: '1080p', audio: true },
          refs: { inputs: [{ slotId: 'image_url', url: 'https://assets.test/frame.jpg', kind: 'image' }] },
        },
      }))));
      assert.equal(view.current.videoSettings.recallBlocked, false);
      assert.equal(view.current.prompt, 'Full gallery prompt');
      assert.equal(view.current.form.durationSec, 10);
      assert.equal(view.current.form.resolution, '1080p');
      assert.equal(view.current.form.audio, true);
      assert.ok(view.current.inputAssets.image_url?.length);
    } finally { await view.close(); }
  });
}

for (const departure of ['edit', 'selection', 'account'] as const) {
  test(`gallery detail response cannot overwrite newer ${departure}`, async () => {
    const view = await mount();
    try {
      const tile = { id: 'job_old', engineId: 'kling-3-pro', prompt: 'Old tile', durationSec: 5, aspectRatio: '16:9', iterationCount: 1 };
      await act(async () => {
        view.current.videoSettings.applyVideoSettingsFromTile(tile);
        void view.current.videoSettings.hydrateVideoSettingsFromJob(tile.id);
      });
      const oldRequest = view.requests.at(-1)!;
      if (departure === 'edit') await act(async () => view.current.setPrompt('My new edit'));
      if (departure === 'account') await view.auth('authed', 'b');
      if (departure === 'selection') await act(async () => {
        view.current.videoSettings.applyVideoSettingsFromTile({ ...tile, id: 'job_new', prompt: 'New selection' });
        void view.current.videoSettings.hydrateVideoSettingsFromJob('job_new');
      });
      const expected = view.current.prompt;
      await act(async () => oldRequest.resolve(new Response(JSON.stringify({
        ok: true, settingsSnapshot: { schemaVersion: 1, surface: 'video', engineId: 'kling-3-pro', inputMode: 't2v', prompt: 'Stale details' },
      }))));
      assert.equal(view.current.prompt, expected);
    } finally { await view.close(); }
  });
}


for (const [locale, notice] of [
  ['en', 'This model is currently unavailable. Your settings have not been changed. Choose another model to continue.'],
  ['fr', 'Ce modèle est actuellement indisponible. Vos paramètres n’ont pas été modifiés. Choisissez un autre modèle pour continuer.'],
  ['es', 'Este modelo no está disponible actualmente. Tus ajustes no se han cambiado. Elige otro modelo para continuar.'],
]) {
  test(`unavailable recall leaves the complete draft untouched and explains the refusal in ${locale}`, async () => {
    const view = await mount({ locale });
    try {
      await act(async () => {
        view.current.setForm(coerceFormState(allEngines.find(engine => engine.id === 'kling-3-pro')!, 't2v', null));
        view.current.setPrompt('My current prompt');
        view.current.setNegativePrompt('My negative prompt');
        view.current.setInputAssets({ image_url: [media('image_url')] });
      });
      const before = snapshot(view);
      const storedBefore = view.storage.getItem(workspaceActiveDraftKey('a'));
      const firstRecallRender = view.renders.length;
      for (const engineId of ['wan-3', 'wan-3-prime']) {
        await act(async () => view.current.videoSettings.applyVideoSettingsSnapshot({
          schemaVersion: 1, surface: 'video', engineId, inputMode: 'i2v',
          prompt: 'Do not copy this prompt', negativePrompt: 'Do not copy this either',
          core: { durationSec: 5, resolution: '1080p' },
          refs: { inputs: [] },
        }));
        assert.deepEqual(snapshot(view), before);
        assert.equal(view.storage.getItem(workspaceActiveDraftKey('a')), storedBefore);
        assert.equal(view.notices.at(-1), notice);
      }
      await act(async () => view.current.videoSettings.applyVideoSettingsFromTile({
        id: 'legacy-wan', engineId: 'wan-3', prompt: 'Legacy unavailable prompt',
        durationSec: 5, aspectRatio: '16:9', iterationCount: 1,
      }));
      assert.deepEqual(snapshot(view), before);
      assert.equal(view.notices.at(-1), notice);
      assert.ok(view.renders.slice(firstRecallRender).every(render => render.prompt === before.prompt && render.form.engineId === before.form.engineId));
      // A human may still deliberately recall an available model afterward.
      await act(async () => view.current.videoSettings.applyVideoSettingsFromTile({
        id: 'available', engineId: 'kling-3-pro', prompt: 'My explicit new choice',
        settingsSnapshot: { schemaVersion: 1, surface: 'video', engineId: 'kling-3-pro', inputMode: 't2v', prompt: 'My explicit new choice' },
        durationSec: 5, aspectRatio: '16:9', iterationCount: 1,
      }));
      assert.equal(view.current.form.engineId, 'kling-3-pro');
      assert.equal(view.current.prompt, 'My explicit new choice');
    } finally { await view.close(); }
  });
}

for (const archived of [false, true]) {
  test(`authenticated legacy job ${archived ? 'restores archived Pika without enabling generation' : 'rejects unavailable current model before changing the draft'}`, async () => {
    const view = await mount();
    const engineId = archived ? 'pika-image-to-video' : 'wan-3';
    const jobId = archived ? 'job_legacy_pika' : 'job_unavailable_wan';
    try {
      await act(async () => {
        view.current.setForm(coerceFormState(allEngines.find(engine => engine.id === 'kling-3-pro')!, 't2v', null));
        view.current.setPrompt('Keep my draft');
      });
      const before = snapshot(view);
      const requestsBefore = view.requests.length;
      // The real server mapper derives this snapshot when a legacy job has none stored.
      const { mapGenerationStatusRecordToWeb } = await import('../frontend/src/server/generations/generation-status');
      const payload = mapGenerationStatusRecordToWeb({
        job_id: jobId, engine_id: engineId, engine_label: archived ? 'Pika' : 'Wan 3',
        surface: 'video', settings_snapshot: null, prompt: 'Legacy job prompt', duration_sec: 5,
        status: 'completed', video_url: 'https://assets.test/legacy.mp4',
      } as Parameters<typeof mapGenerationStatusRecordToWeb>[0]);
      await act(async () => { void view.current.videoSettings.hydrateVideoSettingsFromJob(jobId); });
      const request = view.requests.at(-1)!;
      assert.equal(request.url, '/api/jobs/' + jobId);
      await act(async () => request.resolve(new Response(JSON.stringify(payload))));
      assert.equal(view.requests.length, requestsBefore + 1, 'history recall performs one owned job read only');
      if (archived) {
        assert.equal(view.current.form.engineId, 'pika-text-to-video');
        assert.equal(view.current.prompt, 'Legacy job prompt');
        assert.equal(isArchivedGenerationModel(view.current.form.engineId), true);
        assert.equal(allEngines.some(engine => engine.id === view.current.form.engineId), false);
      } else {
        assert.deepEqual(snapshot(view), before);
        assert.match(view.notices.at(-1)!, /currently unavailable/);
      }
    } finally { await view.close(); }
  });
}


for (const source of ['history', 'active'] as const) {
  for (const action of ['continue', 'refine'] as const) {
    for (const availability of ['available', 'unavailable', 'archived'] as const) {
      const available = availability !== 'unavailable';
      const archived = availability === 'archived';
      test(`${source} gallery ${action} ${archived ? 'restores archived settings once' : available ? 'applies available settings once' : 'preserves the draft after refusal'}`, async () => {
        const engineId = archived ? 'pika-image-to-video' : available ? 'kling-3-pro' : 'wan-3';
        const hero: GroupSummary['hero'] = {
          id: 'recall-output', jobId: 'job_recall', engineId, engineLabel: engineId,
          prompt: 'Gallery recall prompt', durationSec: 5, createdAt: '2026-10-01',
          source: 'job', status: 'completed', videoUrl: 'https://assets.test/output.mp4',
        };
        const group: GroupSummary = {
          id: 'recall-group', source, count: 1, totalPriceCents: null, createdAt: hero.createdAt,
          hero, members: [hero], previews: [],
        };
        const render = {
          ...hero, id: 'job_recall', localKey: 'local-recall', batchId: group.id,
          iterationIndex: 0, iterationCount: 1, aspectRatio: '16:9',
        };
        const renderGroups = new Map([[group.id, {
          id: group.id, items: [render], iterationCount: 1, readyCount: 1,
          totalPriceCents: null, currency: 'USD', groupId: group.id,
        }]]) as Map<string, LocalRenderGroup>;
        const view = await mount({ galleryRenderGroups: renderGroups });
        try {
          await act(async () => {
            view.current.setForm(coerceFormState(allEngines.find(engine => engine.id === 'kling-3-pro')!, 't2v', null));
            view.current.setPrompt('Keep my existing prompt');
            view.current.setInputAssets({ image_url: [media('image_url')] });
          });
          const before = snapshot(view);
          const storedBefore = view.storage.getItem(workspaceActiveDraftKey('a'));
          const initialRequests = view.requests.length;
          await act(async () => view.current.galleryActions.handleGalleryGroupAction(group, action));
          if (!available) {
            assert.deepEqual(snapshot(view), before);
            assert.equal(view.storage.getItem(workspaceActiveDraftKey('a')), storedBefore);
            assert.match(view.notices.at(-1)!, /currently unavailable/);
            assert.equal(view.requests.length, initialRequests, 'no detail hydration may follow a refused recall');
          } else {
            assert.deepEqual(snapshot(view), before, 'incomplete tile metadata cannot replace the committed draft');
            assert.equal(view.current.videoSettings.recallPending, true);
            assert.equal(view.requests.length, initialRequests + 1, 'hydrate a successful recall only once');
            await act(async () => view.requests.at(-1)!.resolve(new Response(JSON.stringify({
              ok: true, settingsSnapshot: { schemaVersion: 1, surface: 'video', engineId, inputMode: 't2v', prompt: 'Gallery recall prompt' },
            }))));
            assert.equal(view.current.videoSettings.recallBlocked, false);
            assert.equal(view.current.form.engineId, archived ? 'pika-text-to-video' : engineId);
            if (archived) {
              assert.equal(isArchivedGenerationModel(view.current.form.engineId), true);
              assert.equal(allEngines.some(engine => engine.id === view.current.form.engineId), false);
            }
            assert.equal(view.current.prompt, 'Gallery recall prompt' + (action === 'refine' ? '\n\n// refine here' : ''));
          }
        } finally { await view.close(); }
      });
    }
  }
}

test('inactive Create references and core preferences survive remount within the owning account', async () => {
  const view = await mount();
  try {
    await act(async () => {
      view.current.setParkedCreateReferences([{
        fieldId: 'video_urls', index: 0, role: 'reference',
        asset: { id: 'parked-clip', fieldId: 'video_urls', kind: 'video', name: 'motion.mp4', status: 'ready',
          type: 'video/mp4', size: 900, durationSec: 4, url: 'https://owned.test/motion.mp4', previewUrl: 'blob:temporary' },
      }]);
      view.current.setForm((form: any) => ({ ...form, createPreferences: { durationSec: 8, aspectRatio: '9:16' } }));
    });
    await view.remount();
    assert.equal(view.current.inputAssets.video_urls, undefined);
    assert.equal(view.current.parkedCreateReferences[0]?.asset.previewUrl, 'https://owned.test/motion.mp4');
    assert.deepEqual(view.current.form.createPreferences, { durationSec: 8, aspectRatio: '9:16' });

    await view.auth('authed', 'other-account');
    assert.deepEqual(view.current.parkedCreateReferences, []);
    assert.equal(view.current.form.createPreferences, undefined);
    await view.auth('authed', 'a');
    assert.equal(view.current.parkedCreateReferences[0]?.asset.id, 'parked-clip');
    await act(async () => view.current.removeParkedCreateReference(view.current.parkedCreateReferences[0]));
    await view.remount();
    assert.deepEqual(view.current.parkedCreateReferences, []);
  } finally {
    await view.close();
  }
});

for (const status of ['uploading', 'error'] as const) {
  test(`explicit reference removals survive reload with another upload ${status}`, async () => {
    const view = await mount();
    try {
      const seedance = allEngines.find(engine => engine.id === 'seedance-2-0')!;
      const field = seedance.inputSchema!.optional!.find(value => value.id === 'image_urls')!;
      const kept = media(field.id, 'image', 0);
      const removed = media(field.id, 'image', 1);
      const parked = { fieldId: 'video_urls', index: 0, role: 'reference', asset: media('video_urls', 'video') };
      await act(async () => {
        view.current.setForm(coerceFormState(seedance, 'ref2v', null));
        view.current.setInputAssets({ [field.id]: [kept, removed] });
        view.current.setParkedCreateReferences([parked]);
      });
      await act(async () => {
        view.current.setInputAssets({ [field.id]: [kept, removed, {
          ...media(field.id, 'image', 2), status, url: undefined, previewUrl: 'blob:incomplete',
        }] });
      });
      assert.equal(view.current.hydration.error, 'incomplete');
      await act(async () => {
        view.current.referenceHandlers.handleAssetRemove(field, 1);
        view.current.removeParkedCreateReference(view.current.parkedCreateReferences[0]);
      });
      await view.remount();
      assert.deepEqual(view.current.inputAssets[field.id]?.map((asset: { id: string } | null) => asset?.id), [kept.id, undefined]);
      assert.deepEqual(view.current.parkedCreateReferences, []);
    } finally {
      await view.close();
    }
  });
}

test('FLUX keyframe timing metadata survives the live schema pruner and remount', async () => {
  const flux = listFalEngines().find(config => config.id === 'flux-3-max')!.engine;
  const view = await mount({ extraEngines: [flux] });
  try {
    const fieldId = 'reference_image_urls';
    await act(async () => {
      view.current.setForm({
        ...coerceFormState(flux, 'ref2v', null),
        extraInputValues: { keyframe_indexes: '0, 59', keyframe_slot_indexes: '0:0, 1:60, 2:59' },
      });
      view.current.setInputAssets({ [fieldId]: [media(fieldId), null, media(fieldId, 'image', 2)] });
    });
    assert.equal(view.current.form.extraInputValues.keyframe_slot_indexes, '0:0, 1:60, 2:59');
    await view.remount();
    assert.equal(view.current.form.extraInputValues.keyframe_slot_indexes, '0:0, 1:60, 2:59');
    assert.equal(view.current.inputAssets[fieldId][2].id, 'reference_image_urls-2');
  } finally {
    await view.close();
  }
});
