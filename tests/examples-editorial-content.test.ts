import assert from 'node:assert/strict';
import test from 'node:test';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { getExampleModelLanding } from '../frontend/lib/examples/modelLanding.ts';
import { buildExamplesNextStepLinks, getExamplesEditorialSections, getExamplesModelPageLabels, getGalleryGuidance } from '../frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-page-copy.ts';

test('family guidance retains complete authored paragraphs instead of ellipses', () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    const landing = getExampleModelLanding(locale, 'seedance');
    assert.ok(landing);
    const sections = getExamplesEditorialSections(landing.sections, null);

    for (const [index, section] of landing.sections.entries()) {
      assert.equal(sections[index].body, section.body, `${locale}: ${section.title} must be present in full`);
    }
    assert.ok(sections[0].body.length > 86, `${locale}: long guidance cannot be cut at the old limit`);
  }
});

test('Seedance model navigation invites a choice in each locale', () => {
  const expected = {
    en: 'Choose your Seedance model',
    fr: 'Choisissez votre modèle Seedance',
    es: 'Elige tu modelo Seedance',
  } as const;
  for (const locale of ['en', 'fr', 'es'] as const) {
    const labels = getExamplesModelPageLabels({
      isKlingLanding: false,
      isLtxLanding: false,
      isSeedanceLanding: true,
      locale,
    });
    assert.equal(labels.currentModelPagesLabel, expected[locale]);
  }
});

test('hub next steps identify only model links for their engine logos', () => {
  const links = buildExamplesNextStepLinks({
    appLocale: 'en', locale: 'en', familySlug: '', isKlingLanding: false,
    isLtxLanding: false, isSeedanceLanding: false, isVeoLanding: false,
    pricingPath: '/pricing',
  });
  assert.deepEqual(links.filter(link => link.modelSlug).map(link => [link.href, link.modelSlug]), [
    ['/models/seedance-2-5', 'seedance-2-5'],
    ['/models/minimax-h3', 'minimax-h3'],
    ['/models/wan-3', 'wan-3'],
  ]);
});

test('Wan opening describes the enduring family while version-specific guidance stays available', () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    const landing = getExampleModelLanding(locale, 'wan');
    assert.ok(landing);
    assert.match(landing.metaTitle, /Wan.*[Pp]rompts/);
    assert.match(landing.heroTitle, /Wan.*prompts/);
    assert.match(landing.heroSubtitle, /histor|earlier|anteriores/i);
    assert.match(landing.intro, /earlier|historiques|anteriores?/i);
    assert.match(landing.guideTitle ?? '', /Wan/);
    assert.equal(landing.sections.length, 3);
    assert.ok(landing.sections.every((section) => /Wan/i.test(section.title)));
  }
});

test('other active example families expose their current version in the visible H1', () => {
  const versions = new Map([
    ['happy-horse', '1.1'], ['luma', '3.2'],
    ['grok', '1.5'], ['flux', 'FLUX 3'], ['pika', '2.2'],
  ]);
  for (const locale of ['en', 'fr', 'es'] as const) {
    for (const [slug, version] of versions) {
      const landing = getExampleModelLanding(locale, slug);
      assert.ok(landing);
      assert.ok(landing.heroTitle.includes(version), `${locale}/${slug}: H1 must identify ${version}`);
    }
  }
});

test('Sora archives separate prompt analysis, alternatives and pricing from the shutdown notice', () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    const landing = getExampleModelLanding(locale, 'sora');
    assert.ok(landing);
    assert.match(landing.heroSubtitle, /archiv/i);
    assert.match(landing.guideTitle ?? '', /archiv/i);
    const sections = getExamplesEditorialSections(landing.sections, null);
    const paragraphs = [landing.heroSubtitle, landing.intro, ...sections.map(section => section.body)];
    assert.equal(new Set(paragraphs).size, paragraphs.length);
    assert.match(sections[0].title, /prompt/i);
    assert.match(sections[0].body, /cam[eé]ra|cámara/i);
    assert.match(sections[1].body, /Seedance 2\.5.*MiniMax H3.*Wan 3/);
    assert.match(sections[2].body, /no current generation price|plus de tarif|ya no tienen una tarifa/i);
    assert.equal(landing.faqItems.length, 2);
    assert.match(landing.faqItems[0].answer, /24.*2026/);
    assert.match(landing.faqItems[0].answer, /library|biblioth[eè]que|biblioteca/i);
    assert.match(landing.faqItems[1].answer, /prompt/i);
  }
});

test('LTX examples distinguish recorded audio from voice cloning and match both input limits', () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    const landing = getExampleModelLanding(locale, 'ltx');
    assert.ok(landing?.summary);
    for (const variant of ['Pro', 'Fast']) {
      const engine = getFalEngineById('ltx-2-5-' + variant.toLowerCase())?.engine;
      const audio = engine?.inputSchema?.required?.find(input => input.id === 'audio_url' && input.modes?.includes('a2v'));
      assert.ok(audio?.minDurationSec && audio.maxDurationSec);
      const { minDurationSec: min, maxDurationSec: max } = audio;
      const range = {
        en: min + '–' + max + ' seconds with ',
        fr: min + ' à ' + max + ' secondes avec ',
        es: min + ' a ' + max + ' segundos con ',
      };
      assert.ok(landing.summary.includes(range[locale] + variant), locale + ' ' + variant);
    }
    const voice = landing.faqItems.find(item => /voice|voix|voz/.test(item.question));
    assert.ok(voice);
    assert.match(voice.question, /LTX 2\.5/);
    assert.match(voice.answer, /prompt/i);
    assert.match(voice.answer, /does not clone|ne permet pas de cloner|no permite clonar/);
    assert.match(landing.sections[1].body, /LTX 2\.3.*60.*720p.*1080p/);
    assert.match(landing.sections[2].body, /length of the source recording|durée de l’enregistrement|duración de la grabación/);
  }
});

test('Kling and Grok show a full opening sentence and keep all the guidance available', () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    for (const family of ['kling', 'grok', 'wan', 'seedance']) {
      const landing = getExampleModelLanding(locale, family);
      assert.ok(landing);
      const parts = landing.sections.map(({ body }, i) => {
        const { lead, label, more } = getGalleryGuidance(family, locale, i, body);
        assert.equal([lead, more].filter(Boolean).join(' '), body);
        if (more) {
          assert.ok(label);
          assert.match(lead, /\.$/);
          assert.ok(lead.length < 180);
        }
        return more;
      });
      assert.equal(parts.filter(Boolean).length, family === 'grok' ? 3 : family === 'kling' ? 2 : 0);
    }
  }
});
