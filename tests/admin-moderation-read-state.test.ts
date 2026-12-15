import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ModerationTable } from '../frontend/components/admin/ModerationTable';

Object.assign(globalThis, { React });

test('an unavailable moderation read shows an error rather than claiming an empty queue', () => {
  const html = renderToStaticMarkup(React.createElement(ModerationTable, {
    videos: [], initialCursor: null, initialError: 'Unable to load the moderation queue.', embedded: true,
  }));
  assert.match(html, /Unable to load the moderation queue/);
  assert.doesNotMatch(html, /Aucune création pour ces filtres/);
});

test('separately finalized tool results are inspectable without publishing their intermediate job', () => {
  for (const canPublish of [false, true]) {
    const html = renderToStaticMarkup(React.createElement(ModerationTable, {
      initialCursor: null, embedded: true, initialSurface: canPublish ? 'video' : 'lip-sync',
      videos: [{ id: 'creator-job', userId: 'owner', engineId: 'wan-3', engineLabel: 'Lip Sync', durationSec: 5,
        prompt: '', createdAt: '2026-10-22T00:00:00Z', status: 'completed', visibility: 'private', indexable: false,
        seoWatch: false, publicationState: 'private', isPublishedOnSite: false, hasLegacyMismatch: false, canPublish }],
    }));
    if (canPublish) assert.match(html, /Publier sur le site/);
    else {
      assert.doesNotMatch(html, /Publier sur le site/);
      assert.match(html, /Consultation seule/);
    }
  }
});

test('an unfinished item cannot be published or rated while awaiting a result', () => {
  const html = renderToStaticMarkup(React.createElement(ModerationTable, {
    initialCursor: null, embedded: true, initialSurface: 'image',
    videos: [{ id: 'queued', userId: 'owner', engineId: 'img', engineLabel: 'Photo', durationSec: 0,
      prompt: '', createdAt: '2026-10-22T00:00:00Z', status: 'processing', visibility: 'private', indexable: false,
      seoWatch: false, publicationState: 'private', isPublishedOnSite: false, hasLegacyMismatch: false, canPublish: true }],
  }));
  assert.match(html, /Création en cours/);
  assert.doesNotMatch(html, /Publier sur le site|Mon avis sur la création/);
});
