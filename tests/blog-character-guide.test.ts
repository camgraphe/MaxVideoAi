import './helpers/server-view-styles';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { CharacterGuide } from '../frontend/app/(localized)/[locale]/(marketing)/blog/[slug]/_components/character-guide/character-guide';
import { parseMarkdownFile } from '../frontend/lib/content/markdown';
import { BLOG_SLUGS_BY_CANONICAL } from '../frontend/config/blog-slugs';

const fromFrontend = createRequire(path.resolve('frontend/package.json'));
const React = fromFrontend('react');
const { renderToStaticMarkup } = fromFrontend('react-dom/server');
Object.assign(globalThis, { React });

const slugs = BLOG_SLUGS_BY_CANONICAL['how-to-create-consistent-ai-characters'];
const languages = ['en', 'fr', 'es'] as const;
for (const locale of languages) {
  test(`character guide renders localized, usable links and original media in ${locale}`, async () => {
    const post = await parseMarkdownFile(path.resolve('content', locale, 'blog', slugs[locale] + '.mdx'));
    const html = renderToStaticMarkup(
      React.createElement(CharacterGuide, { locale, post, byline: null, content: post.content }),
    );
    const doc = JSDOM.fragment(html);
    assert.equal(doc.querySelector('h1')?.textContent, post.title);
    assert.equal(doc.querySelectorAll('h1').length, 1);
    const anchors = [...doc.querySelectorAll('nav a')];
    assert.equal(anchors.length, 8);
    for (const link of anchors) assert.ok(doc.querySelector(link.getAttribute('href')!));
    const links = [...doc.querySelectorAll('tbody a[href^="/app?"]')];
    assert.equal(links.length, 8);
    const models = links.map((link) => new URL(link.getAttribute('href')!, 'https://maxvideoai.com').searchParams);
    assert.equal(new Set(models.map((model) => model.get('engine'))).size, 8);
    assert.ok(models.every((p) => p.get('lang') === locale && ['i2v', 'ref2v'].includes(p.get('mode')!)));
    assert.equal(models.find((p) => p.get('engine') === 'kling-v4-5-preview')?.get('mode'), 'i2v');
    assert.ok(doc.querySelector(`a[href="/app/tools/character-builder?mode=recast&lang=${locale}"]`));
    assert.equal(doc.querySelector('#switch video')?.getAttribute('src'), '/assets/blog/sol/bank.mp4');
    assert.equal(doc.querySelector('#switch [lang="en"]')?.textContent, 'Who are you talking to?');
    assert.equal(doc.querySelectorAll('video[autoplay],audio[autoplay]').length, 0);
    for (const tag of doc.querySelectorAll('video, audio, track')) {
      assert.ok(existsSync('frontend/public' + tag.getAttribute('src')));
      if (tag.tagName !== 'TRACK') assert.equal(tag.getAttribute('preload'), 'none');
    }
    for (const track of doc.querySelectorAll('track[default]')) assert.equal(track.getAttribute('srclang'), locale);
    assert.equal(doc.querySelectorAll('track[default]').length, locale === 'en' ? 0 : 2);
    const stills = [...doc.querySelectorAll('#reuse button img')];
    assert.equal(stills.length, 4);
    const descriptions = stills.map((frame) => frame.getAttribute('alt')?.trim());
    assert.ok(descriptions.every(Boolean));
    assert.equal(new Set(descriptions).size, 4);
    const images = [...doc.querySelectorAll('article img')].map((img) => {
      const url = new URL(img.getAttribute('src')!, 'https://maxvideoai.com');
      return url.searchParams.get('url') || url.pathname;
    });
    assert.ok(images.length > 10);
    assert.equal(new Set(images).size, images.length);
    for (const image of [...images, post.image]) assert.ok(existsSync('frontend/public' + image), image);
  });
}
test('the three spoken excerpts keep the same dialogue timings in each language', () => {
  for (const name of ['bank', 'snow', 'walk']) {
    const files = languages.map((locale) =>
      readFileSync(`frontend/public/assets/blog/sol/${name}.${locale}.vtt`, 'utf8'),
    );
    const times = files.map((file) => file.split('\n').filter((line) => line.includes('-->')));
    assert.ok(times[0].length > 1);
    assert.deepEqual(times[0], times[1]);
    assert.deepEqual(times[0], times[2]);
    for (const file of files) assert.match(file, /^WEBVTT/);
    if (name === 'bank') {
      ['Who are you talking to?', 'À qui tu parles ?', '¿Con quién hablas?'].forEach((line, i) => {
        assert.equal(files[i].split(line).length, 3);
      });
    }
  }
});
