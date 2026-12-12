import assert from 'node:assert/strict';
import test from 'node:test';
import { getComparePageOverride } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-overrides';

const seedance = 'seedance-2-0-vs-seedance-2-0-fast';
const comparisons = [
  seedance,
  'seedance-2-5-vs-seedance-2-5-flash',
  'wan-3-vs-wan-3-prime',
  'happywan-vs-seedance-2-5',
  'gemini-omni-flash-vs-veo-3-1',
  'gemini-omni-flash-vs-veo-3-1-fast',
  'veo-3-1-fast-vs-veo-3-1-lite',
];

test('the Spanish comparisons use complete questions and localized video and cost wording', () => {
  for (const slug of comparisons) {
    const entry = getComparePageOverride('es', slug);
    assert.ok(entry, slug);
    const { heroIntro, decisionSummary, quickVerdict, topCards, faq, primaryLinks } = entry;
    for (const { question } of faq?.items ?? []) assert.match(question, /^¿.+\?$/u, slug);
    const content = JSON.stringify([heroIntro, decisionSummary, quickVerdict, topCards, faq, primaryLinks?.map(link => link.label)]);
    assert.doesNotMatch(content, /\b(?:vídeos?|costes?|pagina|estandar|opcion|workflows?|checks de timing)\b/iu, slug);
  }
});

test('the Fast vs normal answer distinguishes preview and delivery resolutions in all three languages', () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    const faq = getComparePageOverride(locale, seedance)?.faq;
    const comparison = faq?.items.find(item => /Seedance 2\.0 Fast vs normal/i.test(item.question));
    assert.ok(comparison, locale);
    const answer = String(comparison.answer);
    assert.match(answer, locale === 'es' ? /estándar/i : /standard/i);
    for (const resolution of ['480p', '720p', '1080p', '4K']) assert.ok(answer.includes(resolution), locale);
  }
});
