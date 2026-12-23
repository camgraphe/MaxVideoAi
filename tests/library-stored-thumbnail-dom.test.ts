import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { hasStoredLibraryThumbnail } from '../frontend/lib/library-image';
import { LibraryImageThumbnail } from '../frontend/components/library/LibraryImageThumbnail.client';

test('inline image posters are display-only and cannot stand in for the original or a stored derivative', () => {
  const url = '/clip.mp4';
  for (const thumbUrl of ['data:image/svg+xml,%3Csvg%20%2F%3E', 'data:image/png;base64,AAAA', 'data:image/webp;base64,AAAA']) {
    assert.equal(hasStoredLibraryThumbnail({ url, thumbUrl }), true);
    assert.equal(hasStoredLibraryThumbnail({ url, thumbUrl }, 'persist'), false);
    assert.equal(hasStoredLibraryThumbnail({ url: thumbUrl, thumbUrl: thumbUrl + '#same' }), false);
  }
  for (const thumbUrl of ['data:video/mp4;base64,AAAA', 'data:audio/mp4;base64,AAAA', 'data:text/html,test',
    'data:image/svg+xml-invalid,abc', 'data:image/png,', 'file:///private/cover.jpg']) {
    assert.equal(hasStoredLibraryThumbnail({ url, thumbUrl }), false);
  }
  assert.equal(hasStoredLibraryThumbnail({ url, thumbUrl: '/thumb.webp' }, 'persist'), true);
});

test('stored signed and unknown-host thumbnails retain exact URLs, lazy loading and original fallback in both library layouts', async () => {
  const browserSource = readFileSync('frontend/components/library/AssetLibraryBrowser.tsx', 'utf8');
  assert.doesNotMatch(browserSource, /from 'next\/image'/);
  assert.match(browserSource, /<LibraryImageThumbnail asset=\{asset\}/);
  assert.match(browserSource, /asset=\{asset\} posterOnly/, 'video poster fallback must remain an image');
  const dom = new JSDOM('<div id="root"></div>');
  const globals = { window: dom.window, document: dom.window.document, React, IS_REACT_ACT_ENVIRONMENT: true };
  const saved = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, value });
  const root = createRoot(dom.window.document.getElementById('root')!);
  try {
    for (const thumbUrl of ['https://unknown.example/thumb.webp', 'https://private.example/thumb.webp?signature=keep%2Bexact&expires=123', 'http://localhost:3036/thumb.webp']) {
      const asset = Object.freeze({ url: 'https://private.example/original.png?signature=original', thumbUrl });
      await act(async () => root.render(React.createElement(LibraryImageThumbnail, { asset })));
      const img = dom.window.document.querySelector('img')!;
      assert.equal(img.getAttribute('src'), thumbUrl);
      assert.equal(img.getAttribute('srcset'), null);
      assert.equal(img.getAttribute('loading'), 'lazy');
      assert.equal(img.getAttribute('decoding'), 'async');
      await act(async () => img.dispatchEvent(new dom.window.Event('error')));
      assert.equal(img.getAttribute('src'), asset.url);
      assert.equal(asset.thumbUrl, thumbUrl, 'display fallback must not change selection identity');
    }
    for (const invalid of ['https://cdn.example/assets/frames/thumb-16x9.svg?size=640', '/assets/frames/thumb-9x16.svg', '/clip.mp4', '/same.mp4?variant=poster']) {
      const asset = { url: '/same.mp4', thumbUrl: invalid };
      await act(async () => root.render(React.createElement(LibraryImageThumbnail, {asset, posterOnly:true})));
      assert.equal(dom.window.document.querySelectorAll('img').length, 0);
    }
    const poster = { url: 'https://private.example/full-video.mp4', thumbUrl: 'https://private.example/missing-poster.jpg' };
    await act(async () => root.render(React.createElement(LibraryImageThumbnail, { asset: poster, posterOnly: true, fallback: "Video" })));
    await act(async () => dom.window.document.querySelector('img')!.dispatchEvent(new dom.window.Event('error')));
    assert.equal(dom.window.document.querySelectorAll('img').length, 0, 'a failed poster disappears without fetching the full video as an image');
    const cover = dom.window.document.getElementById('root')!;
    assert.equal(cover.textContent, 'Video', 'a failed poster retains the picker icon');
    const bad = { kind: 'image' as const, url: 'https://private.example/missing.png', thumbUrl: '/missing.webp' };
    await act(async () => root.render(React.createElement(LibraryImageThumbnail, { asset: bad, fallback: 'Image' })));
    for (const src of [bad.thumbUrl, bad.url]) {
      const current = cover.querySelector('img')!;
      assert.equal(current.getAttribute('src'), src);
      await act(async () => current.dispatchEvent(new dom.window.Event('error')));
    }
    assert.equal(cover.querySelector('img'), null);
    assert.equal(cover.textContent, 'Image', 'an unavailable image never leaves a broken browser icon');
    await act(async () => root.render(React.createElement(LibraryImageThumbnail, { asset: { ...bad, thumbUrl: '/repaired.webp' } })));
    assert.equal(cover.querySelector('img')?.getAttribute('src'), '/repaired.webp', 'a repaired source is retried');
    for (const kind of ['video', 'audio'] as const) {
      await act(async () => root.render(React.createElement(LibraryImageThumbnail, { asset: { kind, url: '/original.mp4' }, fallback: kind })));
      assert.equal(cover.querySelector('img'), null);
      assert.equal(cover.textContent, kind);
    }
  } finally {
    await act(async () => root.unmount()); dom.window.close();
    for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); }
  }
});
