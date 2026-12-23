import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from '../frontend/lib/i18n/I18nProvider';
import type { Dictionary } from '../frontend/lib/i18n/types';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { CoreSettingsBar } from '../frontend/components/CoreSettingsBar';
import { KlingTakeSettingsNotice } from '../frontend/app/(core)/(workspace)/app/_components/KlingTakeSettingsNotice.client';
import { summarizeWorkspaceInputSchema } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-input-schema';
import { klingTakeCopy } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-kling-v45';

test('Kling takes switch price settings without submitting and image framing replaces the text aspect selector', async () => {
  const require = createRequire(import.meta.url);
  const css = require.extensions['.css'];
  require.extensions['.css'] = () => {};
  const { Composer } = await import('../frontend/components/Composer');
  if (css) require.extensions['.css'] = css; else delete require.extensions['.css'];
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/app', pretendToBeVisual: true });
  dom.window.HTMLElement.prototype.scrollIntoView = () => {};
  const globals = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement, React, IS_REACT_ACT_ENVIRONMENT: true };
  const saved = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  const doc = dom.window.document;
  const root = createRoot(doc.getElementById('root')!);
  const engine = getFalEngineById('kling-v4-5-preview')!.engine;
  const noop = () => {};
  const render = async (mode: 't2v' | 'i2v', locale: 'en' | 'fr' | 'es') => {
    const caps = engine.modeCaps![mode]!;
    const summary = summarizeWorkspaceInputSchema({ selectedEngine: engine, activeMode: mode,
      allowsUnifiedVeoFirstLast: false, isUnifiedHappyHorse: false, isUnifiedSeedance: false, isUnifiedGeminiOmni: false, uiLocale: locale });
    function Controls() {
      const [resolution, setResolution] = React.useState('480p');
      return React.createElement(Composer, { density: 'workspace', engine, caps, activeManualMode: null,
        prompt: 'A cyclist accelerates. Cut to the cheering crowd.', onPromptChange: noop,
        price: null, currency: 'USD', isLoading: false, promptRequired: true, assetFields: summary.assetFields, assets: {},
        onGenerate: () => assert.fail('choosing a resolution is not an order'), onAssetRemove: noop, onOpenLibrary: noop,
        settingsBar: React.createElement(CoreSettingsBar, { density: 'workspace', engine, mode, caps, durationSec: 10,
          onDurationChange: noop, resolution, onResolutionChange: setResolution, aspectRatio: '16:9', onAspectRatioChange: noop,
          fps: 24, onFpsChange: noop, showAudioControl: false, audioEnabled: true, onAudioChange: noop }),
        settingsNotice: React.createElement(KlingTakeSettingsNotice, { locale, resolution, onChange: setResolution }),
      });
    }
    await act(async () => root.render(React.createElement(I18nProvider, { locale, dictionary: {} as Dictionary,
      fallback: {} as Dictionary, children: React.createElement(Controls) })));
  };
  const settings = () => [...doc.querySelectorAll<HTMLButtonElement>('[data-settings-density] button')];
  const click = async (label: string) => {
    const button = [...doc.querySelectorAll<HTMLButtonElement>('button')].find(item => item.textContent?.trim() === label);
    assert.ok(button, label);
    await act(async () => button.click());
  };
  try {
    for (const locale of ['en', 'fr', 'es'] as const) {
      await render('t2v', locale);
      const copy = klingTakeCopy(locale);
      assert.ok(doc.body.textContent?.includes(copy.draft));
      assert.deepEqual([...doc.querySelectorAll('[data-reference-command]')].map(button => button.getAttribute('data-reference-command')),
        ['image_url', 'end_image_url']);
      assert.equal(settings().length, 3, 'duration, resolution and aspect only');
      assert.ok(settings().some(button => button.textContent?.includes('16:9')));
      const [draftLabel, directLabel] = {
        en: ['Draft 480p', 'Direct 1080p'],
        fr: ['Brouillon 480p', '1080p direct'],
        es: ['Borrador 480p', '1080p directo'],
      }[locale];
      assert.ok(settings().some(button => button.textContent?.includes(draftLabel)), draftLabel);
      await click(copy.useDirect);
      assert.ok(doc.body.textContent?.includes(copy.direct));
      const resolution = settings().find(button => button.textContent?.includes(directLabel));
      assert.ok(resolution, directLabel);
      await act(async () => resolution.click());
      const options = [...doc.querySelectorAll<HTMLElement>('[role="option"]')];
      assert.equal(options.length, 2);
      assert.ok(options[0].textContent?.includes(draftLabel), 'Draft stays clear when the direct option is selected');
      assert.ok(options[1].textContent?.includes(directLabel));
      await act(async () => resolution.click());
      await click(copy.tryDraft);
      assert.ok(settings().some(button => button.textContent?.includes('480p')));
      await render('i2v', locale);
      assert.equal(settings().length, 2, 'the opening image determines the aspect');
      assert.equal(doc.querySelector<HTMLButtonElement>('.app-generation-action')!.disabled, true, 'explicit image mode needs a first image');
    }
  } finally {
    await act(async () => root.unmount());
    dom.window.close();
    for (const [key, old] of saved) {
      if (old) Object.defineProperty(globalThis, key, old);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
