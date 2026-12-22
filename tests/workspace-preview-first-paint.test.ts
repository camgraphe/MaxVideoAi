import type { Dictionary } from '../frontend/lib/i18n/types';
import assert from 'node:assert/strict';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import { WorkspacePreviewColumn } from '../frontend/components/groups/WorkspacePreviewColumn.tsx';

(globalThis as typeof globalThis & { React: typeof React }).React = React;

test('workspace preview width constraints are present in the first rendered markup', () => {
  const markup = renderToStaticMarkup(
    React.createElement(
      WorkspacePreviewColumn,
      null,
      React.createElement('div', { 'data-preview-child': true })
    )
  );

  assert.match(markup, /data-workspace-preview-column="true"/);
  assert.match(markup, /--workspace-preview-fluid-width/);
  assert.match(markup, /width:min\(100%,max\(1\.778px,var\(--workspace-preview-fluid-width\)\),583\.111px\)/);
  assert.match(markup, /data-preview-child="true"/);
});

test('constrained workspace preview centers its fixed-width first-paint column', () => {
  const markup = renderToStaticMarkup(
    React.createElement(
      WorkspacePreviewColumn,
      null,
      React.createElement('div', { 'data-preview-child': true })
    )
  );

  assert.match(markup, /class="[^"]*\bmx-auto\b[^"]*"/);
});

test('the workspace video poster and image use the column bound, keeping other docks independent', async () => {
  const { CompositePreviewDock } = await import('../frontend/components/groups/CompositePreviewDock');
  const { I18nProvider } = await import('../frontend/lib/i18n/I18nProvider');
  const { JSDOM } = await import('jsdom');
  const render = (density: 'workspace' | 'default', mediaType: 'image' | 'video', thumb = '/examples/poster.webp') => {
    const reader = React.createElement(CompositePreviewDock, {
      density,
      group: {
        id: 'group', layout: 'x1', provider: 'fal', status: 'ready', createdAt: '2026-12-01',
        items: [{ id: 'sample', aspect: '16:9', url: mediaType === 'video' ? '/film.mp4' : thumb, thumb, meta: { mediaType } }],
      },
    });
    const markup = renderToStaticMarkup(React.createElement(I18nProvider, {
      locale: 'en', dictionary: {} as Dictionary, fallback: {} as Dictionary, children: reader,
    }));
    return JSDOM.fragment(markup).querySelector('.app-preview-media img')!;
  };
  for (const kind of ['video', 'image'] as const) {
    const image = render('workspace', kind);
    assert.match(image.getAttribute('sizes')!, /583\.111px/);
    assert.match(image.getAttribute('sizes')!, /56\.888889svh/);
    assert.doesNotMatch(render('default', kind).getAttribute('sizes')!, /583\.111px/);
  }
  const signed = 'https://media.maxvideoai.com/private.webp?X-Amz-Signature=test';
  assert.equal(render('workspace', 'video', signed).getAttribute('src'), signed);
});
