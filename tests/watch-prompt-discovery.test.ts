import assert from 'node:assert/strict';
import test from 'node:test';
import { watchSearchTitle, hasPromptTitle, watchEditorialAdvice, distinctPromptNote } from '../frontend/lib/seo/watch-prompt';
import { validateVideoSeoEditorialEntry } from '../frontend/lib/video-seo-editorial-qa';
import { getExampleModelLanding } from '../frontend/lib/examples/modelLanding';
import { galleryWatchPath } from '../frontend/lib/examples/gallery-watch-path';
import { comparisonPromptLinks, galleryPromptLinks, promptStudyLinks } from '../frontend/lib/examples/prompt-films';
import { readerCopy } from '../frontend/components/examples/example-reader-copy';
import { buildVideoWatchMetadata } from '../frontend/app/(public-watch)/video/[id]/_lib/video-watch-metadata';
import type { WatchPageData } from '../frontend/app/(public-watch)/video/[id]/_lib/video-watch-page-utils';
import { edits } from '../scripts/seo/watch-prompts-2026-12-15';

test('enhance once, leaving existing search terms and unqualified pages alone', () => {
  assert.equal(watchSearchTitle('Orbit Example', true), 'Orbit Example & Prompt — MaxVideoAI');
  assert.equal(watchSearchTitle('FPV Video | First Flight', true), 'FPV Video & Prompt | First Flight — MaxVideoAI');
  assert.equal(watchSearchTitle('Dialogue Example: Bus', true), 'Dialogue Example & Prompt: Bus — MaxVideoAI');
  assert.equal(watchSearchTitle('Orbit Example', false), 'Orbit Example — MaxVideoAI');
  assert.equal(watchSearchTitle('Orbit Prompts — MaxVideoAI — MaxVideoAI', true), 'Orbit Prompts — MaxVideoAI');
  const canonical = 'https://maxvideoai.com/video/orbit';
  const page = (isEligible: boolean, promptText: string, visibility = 'public') => ({
    video: { id: 'one', visibility, indexable: true, videoUrl: 'https://media.maxvideoai.com/orbit.mp4' },
    signals: { metaTitle: 'Camera orbit', canonicalUrl: canonical, promptText, metaDescription: 'One scene' },
    isEligible,
  } as WatchPageData);
  const meta = buildVideoWatchMetadata(page(true, 'Steady shot'), 'one');
  const title = 'Camera orbit | Prompt — MaxVideoAI';
  assert.deepEqual(meta.title, { absolute: title });
  assert.equal(meta.openGraph?.title, title);
  assert.equal(meta.twitter?.title, title);
  assert.equal(meta.alternates?.canonical, canonical);
  assert.deepEqual(meta.robots, { index: true, follow: true });
  for (const data of [page(true, ' '), page(false, 'Steady shot'), page(false, 'Hidden', 'private')]) {
    const other = buildVideoWatchMetadata(data, 'one');
    assert.doesNotMatch(JSON.stringify(other.title), /prompt/i);
    assert.deepEqual(other.robots, { index: data.isEligible, follow: true });
  }
});

test('the proposed copy satisfies the watch editorial checks for changed fields', () => {
  const titles = new Set<string>();
  for (const { slug, model, after } of edits) {
    const title = watchSearchTitle(after.seo_title, true);
    assert.ok(hasPromptTitle(after.seo_title));
    assert.equal(watchSearchTitle(title, true), title);
    assert.ok(!titles.has(title));
    titles.add(title);
    const result = validateVideoSeoEditorialEntry({
      id: slug, canonicalSlug: slug, modelSlug: model, examplesSlug: model, seoStatus: 'approved', intent: 'prompt-example',
      targetKeyword: 'video prompt', videoObjectName: slug, seoTitle: after.seo_title, h1: after.h1 ?? 'A test video showing a precise camera movement',
      shortDescription: 'Watch the camera move from the street towards the entrance as the actor opens the door and turns around.',
      metaDescription: after.meta_description ?? 'A street scene with a continuous camera movement that follows the actor from the entrance of the house.',
      editorialPromptBreakdown: after.editorial_prompt_breakdown,
    });
    assert.deepEqual(result.errors, [], slug + ' ' + result.errors.join(', '));
  }
  assert.equal(titles.size, 36);
});

test('editorial preview flags placeholders and repeated headings without repeating notes or blocking review', () => {
  const row = { id: '2', seoTitle: 'Video SEO candidate', h1: 'The Flight', shortDescription: 'Fly low', editorialPromptBreakdown: 'Fly  low ' };
  const duplicate = { id: '1', title: 'Video SEO candidate', h1: 'The flight!', status: 'approved' };
  const preview = watchEditorialAdvice(row, true, [duplicate]);
  assert.equal(preview.title, 'Video SEO candidate | Prompt — MaxVideoAI');
  assert.equal(preview.note, null);
  assert.equal(preview.warnings.length, 5);
  assert.equal(watchEditorialAdvice(row, false, []).title, 'Video SEO candidate — MaxVideoAI');
  const ready = { ...row, seoTitle: 'FPV Flight Prompt', editorialPromptBreakdown: 'Keep the camera near the ground.' };
  assert.deepEqual(watchEditorialAdvice(ready, true, [{ ...duplicate, id: '2' }, { ...duplicate, status: 'draft' }]).warnings, []);
  assert.equal(distinctPromptNote('  Fly low ', 'Other', 'fly\nlow'), null);
});

test('localized prompt links stay on canonical watch URLs and do not borrow missing or unrelated gallery examples', () => {
  const film = { href: '/video/happywan-soft-capture', sourcePromptExcerpt: 'Docking' };
  const alias = { href: '/video/c474084a-6b30-4d6c-a48d-4615e0e8b36d', sourcePromptExcerpt: 'Flight' };
  for (const locale of ['en', 'fr', 'es'] as const) {
    assert.deepEqual(structuredClone(readerCopy(locale)), readerCopy(locale));
    const guide = promptStudyLinks(locale);
    assert.deepEqual(guide.map(l => l.topic), ['timing', 'camera', 'dialogue']);
    assert.equal(galleryWatchPath(alias.href.slice(7)), guide[1].href);
    assert.equal(galleryWatchPath('other'), '/video/other');
    assert.ok(guide.every(l => edits.some(row => '/video/' + row.slug === l.href)));
    const links = galleryPromptLinks('happywan', locale, [film, film, alias]);
    assert.deepEqual(links.map(l => l.href), [film.href]);
    assert.match(links[0].label, /prompt/i);
    assert.deepEqual(galleryPromptLinks('happywan', locale, [{ ...film, sourcePromptExcerpt: ' ' }]), []);
    assert.deepEqual(galleryPromptLinks('magi', locale, [alias, film]), []);
    assert.equal(galleryPromptLinks('seedance', locale, [{ ...alias, href: galleryWatchPath(alias.href.slice(7)) }])[0]?.href, '/video/seedance-2-5-fpv-camera-path-landmark-city');
    for (const other of ['magi-2', 'wan-3', 'kling-v4', 'seedance-2-5']) {
      const pair = comparisonPromptLinks(other, 'happywan', locale);
      assert.equal(pair.length, 2);
      assert.ok(pair.every(l => edits.some(row => '/video/' + row.slug === l.href)));
    }
    assert.deepEqual(comparisonPromptLinks('seedance-2-5', 'magi-2', locale), []);
    assert.equal(comparisonPromptLinks('happywan', 'seedance-2-5', locale)[0].href, film.href);
  }
});

test('Wan, Kling and Grok link to the matching films only when their prompts are on this page', () => {
  const selected = [
    ['wan', 'job_ca709075-e1a2-46a3-88b3-672ffd94443d', 'wan-3-prime-ai-match-cut-transitions'],
    ['wan', 'job_ff871126-fd52-430d-af68-aa75b2c3bd0a', 'wan-3-city-instrument-ai-music-video'],
    ['kling', 'job_external_fal_fa631c836a5a7905ab77206bc87be7f16721d99e', 'kling-4-2d-animation-nilo-drum'],
    ['kling', 'job_external_fal_7ba203855713484c19652a8a3ef9412b6eac98fe', 'kling-4-character-reference-the-next-one'],
    ['grok', 'cf38a49a-e3fe-4f41-981c-cea5f8408d61', 'grok-imagine-video-1-5-outdoor-cinema'],
  ] as const;
  const cards = selected.map(([, id]) => ({ href: galleryWatchPath(id), sourcePromptExcerpt: 'Scene' }));
  for (const locale of ['en', 'fr', 'es'] as const) {
    for (const family of ['wan', 'kling', 'grok']) {
      assert.match(getExampleModelLanding(locale, family)?.heroTitle ?? '', /prompts/i);
      const expected = selected.filter(([name]) => name === family).map(([, , slug]) => '/video/' + slug);
      const links = galleryPromptLinks(family, locale, cards);
      assert.deepEqual(links.map(link => link.href), expected);
      assert.ok(links.every(link => /prompt/i.test(link.label)));
      const withoutFirst = cards.map(card => card.href === expected[0] ? { ...card, sourcePromptExcerpt: ' ' } : card);
      assert.deepEqual(galleryPromptLinks(family, locale, withoutFirst), links.slice(1));
      assert.deepEqual(galleryPromptLinks(family, locale, []), []);
    }
  }
});
