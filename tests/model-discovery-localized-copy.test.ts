import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getDefaultVideoTroubleshooting } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-default-copy';
import { getHubCopy } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_lib/ai-video-engines-copy';
import { getModelGuidance } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/_lib/best-for-model-guidance';

const locales = ['en', 'fr', 'es'] as const;
const model = (locale: typeof locales[number], slug: string) =>
  JSON.parse(readFileSync(`content/models/${locale}/${slug}.json`, 'utf8'));

test('the comparison FAQ explains how the default pair handles a sequence in each language', () => {
  for (const locale of locales) {
    const { faq, sections } = getHubCopy(locale);
    const pair = faq.slice(0, 5).find(({ question }) => question.includes('Seedance 2.5') && question.includes('Kling 4.0'));
    assert.ok(pair, locale);
    assert.match(pair.answer, /Kling 4\.0.*(?:prompt|duración|durée)/, locale);
    assert.match(pair.answer, /Seedance 2\.5.*480p.*1080p.*4K/, locale);
    assert.doesNotMatch(JSON.stringify(sections), /canonical catalog|crawlable|plain HTML/i);
  }
  assert.equal(getHubCopy('es').catalogLabels.options.statusLive, 'Disponible');
});

test('Flash guidance accepts audio alone and distinguishes the 720p limit from a standard Seedance Draft', () => {
  const audio = { en: /audio-only/i, fr: /audio seule/i, es: /solo audio/i };
  for (const locale of locales) {
    const flash = getModelGuidance('seedance-2-5-flash', locale, 'fast-drafts');
    assert.ok(flash, locale);
    assert.match(flash.limit, audio[locale], locale);
    for (const term of ['720p', '1080p', '4K', 'Seedance 2.5']) assert.ok(flash.limit.includes(term), locale);
    const draft = model(locale, 'seedance-2-5').cinematic.specialty;
    for (const resolution of ['480p', '1080p', '4K']) assert.ok(draft.note.includes(resolution), locale);
    const guide = readFileSync(`content/${locale}/best-for/fast-drafts.mdx`, 'utf8');
    assert.match(guide, /### .*Seedance 2\.5 Flash.*4K.*\n(?:No|Non)\./, locale);
  }
});

test('localized model instructions follow the workspace actions and keep the filmed prompts intact', () => {
  const actions = { fr: ['Créer', 'Modifier', 'Prolonger'], es: ['Crear', 'Modificar', 'Extender'] };
  for (const locale of ['fr', 'es'] as const) {
    const standard = model(locale, 'seedance-2-5');
    const flash = model(locale, 'seedance-2-5-flash');
    assert.deepEqual(standard.cinematic.capabilities.items.map((item: { label: string }) => item.label), actions[locale]);
    assert.deepEqual(flash.cinematic.workflows.items.map((item: { title: string }) => item.title), actions[locale]);
    assert.notEqual(flash.prompting.demo.summary.style, model('en', 'seedance-2-5-flash').prompting.demo.summary.style);
    for (const slug of ['seedance-2-5', 'seedance-2-5-flash']) {
      const original = model('en', slug).prompting.demo.prompt;
      assert.ok(original);
      assert.equal(model(locale, slug).prompting.demo.prompt, original);
    }
  }
});

test('Wan 3 and Prime explain shared input limits without exposing prelaunch instructions', () => {
  for (const locale of locales) {
    for (const slug of ['wan-3', 'wan-3-prime']) {
      const { decision, examples } = model(locale, slug);
      assert.doesNotMatch(JSON.stringify([decision.media, decision.features, examples.section]),
        /launch review|revue de lancement|revisión de lanzamiento|canonical pricing|calcul tarifaire canonique|cálculo canónico/i);
      const mixed = decision.features.find((item: { body: string }) => /10.*5.*5.*15.*15.*30/.test(item.body));
      assert.ok(mixed, locale + '/' + slug);
      assert.match(decision.referenceWorkflows[3].body, /15.*10.*20.*30/);
    }
  }
});

test('video advice includes dialogue only when the model supports sound', () => {
  for (const locale of locales) {
    const withSound = getDefaultVideoTroubleshooting(locale, true);
    const silent = getDefaultVideoTroubleshooting(locale, false);
    const dialogue = /dialogue|diálogo/i;
    assert.ok(withSound.some(item => dialogue.test(item)), locale);
    assert.deepEqual(silent, withSound.filter(item => !dialogue.test(item)));
    assert.doesNotMatch(silent.join(' '), /micro.labels|move caméra|menos props/i);
  }
});

test('Kling shot prompts and MAGI-2 time cues explain different ways to plan a sequence', () => {
  for (const locale of locales) {
    const kling = model(locale, 'kling-v4').faqs.map((item: { a: string }) => item.a).join(' ');
    const magi = model(locale, 'magi-2').faqs.map((item: { answer: string }) => item.answer).join(' ');
    assert.match(kling, /512.*30.*12/, locale);
    assert.doesNotMatch(kling, /provider contract|ce contrat|contrato del proveedor/i);
    assert.match(magi, /prompt.*30.*6, 3, 8, 3/, locale);
  }
});
