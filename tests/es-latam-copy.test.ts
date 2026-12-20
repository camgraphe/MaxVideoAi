import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { currencyLocale } from '../frontend/i18n/currency-locale';
import { localeRegions } from '../frontend/i18n/locales';
import lessons from '../frontend/content/academy/es.json';
import media from '../frontend/content/academy/media.json';
import messages from '../frontend/messages/es.json';

function checkCopy(source: string, value: unknown) {
  // Search aliases and historic slugs intentionally retain regional variants.
  const text = typeof value === 'string' ? value : JSON.stringify(value, (key, entry) =>
    ['aliases', 'slug', 'href', 'url', 'canonical', 'en', 'fr'].includes(key) ? undefined : entry);
  const match = /(?<![\p{L}/-])(?:vídeos?|costes?|monederos?|ordenador(?:es)?|vosotr[oa]s|vuestr[oa]s?)(?![\p{L}-])/iu.exec(text);
  assert.ok(!match, source + ' contains ' + match?.[0]);
}

test('Spanish product and documentation copy follows the Latin American glossary', () => {
  assert.equal(localeRegions.es, 'es-419');
  checkCopy('workspace and public pages', messages);
  for (const lesson of lessons) {
    checkCopy(lesson.slug, lesson);
    const film = media[lesson.id as keyof typeof media];
    checkCopy(lesson.slug + ' transcript', film.transcripts.es);
    checkCopy(lesson.slug + ' chapters', film.chapterLabels.es);
  }
  for (const file of ['frontend/content/academy/visuals-es.json', 'frontend/components/marketing/mcp/showcase/copy/es.json']) {
    checkCopy(file, JSON.parse(readFileSync(file, 'utf8')));
  }
  for (const directory of ['content/es', 'content/models/es', 'content/comparisons', 'frontend/public/media/mcp/showcase/captions']) {
    for (const name of readdirSync(directory, { recursive: true })) {
      if (!/(\.json|\.mdx|-es\.vtt)$/.test(name)) continue;
      const file = join(directory, name);
      const text = readFileSync(file, 'utf8');
      if (directory === 'content/comparisons') {
        checkCopy(file, JSON.parse(text).es ?? {});
      } else {
        checkCopy(file, name.endsWith('.json') ? JSON.parse(text) : text);
      }
    }
  }
});

test('Spanish billing guides use the labels displayed in the wallet and receipts', () => {
  const { wallet, receipts } = messages.workspace.billing;
  const verify = (slug: string, labels: string[]) => {
    const lesson = lessons.find(entry => entry.slug === slug)!;
    const steps = lesson.steps.map(step => step.body).join('\n');
    for (const label of labels) assert.ok(steps.includes('**' + label + '**'), slug + ' missing ' + label);
  };
  verify('top-up', [
    wallet.balanceLabel, wallet.refreshBalance, wallet.stepChoose, wallet.customPresetLabel, wallet.customLabel,
    wallet.customCta, wallet.stepReview, wallet.currencyLabel, wallet.paymentAmount, wallet.creditsReceived, wallet.checkoutCta,
  ]);
  verify('receipts-invoices', [receipts.tabs.documents, receipts.fields.walletMovement, receipts.fields.paymentAmount]);
  verify('pending-top-up', [receipts.title, receipts.tabs.activity, receipts.typeLabels.topup]);
});

test('Spanish price labels use the regional format without changing the amount or other locales', () => {
  const format = (locale: string) => new Intl.NumberFormat(currencyLocale(locale), { style: 'currency', currency: 'USD' });
  assert.match(format('es').format(4.34), /USD\s*4\.34/);
  for (const locale of ['en', 'fr', 'es-CO', 'es-MX', 'es-AR', undefined]) {
    assert.equal(currencyLocale(locale), locale);
  }
});
