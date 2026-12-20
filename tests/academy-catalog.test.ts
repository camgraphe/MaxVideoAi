import assert from 'node:assert/strict';
import test from 'node:test';
import { locales } from '../frontend/i18n/locales';
import { academyLessons, academyPath, academyTopics, lessonPoster, lessonPlainText } from '../frontend/lib/academy/catalog';
import { getLocalizedUrl } from '../frontend/lib/metadataUrls';
import { academyCopy } from '../frontend/lib/academy/copy';
import { featuredLesson, lessonCard } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/cards';
import { searchLessons } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/search';
import { academyMetadata, directorySchemas, lessonSchemas } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/seo';
import en from '../frontend/content/academy/en.json';
import fr from '../frontend/content/academy/fr.json';
import es from '../frontend/content/academy/es.json';

const localized = { en, fr, es };
type Identity = Pick<(typeof en)[number], 'id' | 'group' | 'slug' | 'href' | 'related'> & { actionHref?: string };
const identity = ({ id, group, slug, href, actionHref, related }: Identity) =>
  ({ id, group, slug, href, actionHref, related });

test('all 48 guides share a single identity, real product destination and at least one relevant cross-link', () => {
  const ids = en.map(item => item.id);
  assert.deepEqual(ids, Array.from({ length: 48 }, (_, index) => String(index + 1).padStart(2, '0')));
  assert.equal(new Set(en.map(item => item.slug)).size, en.length);
  assert.deepEqual([...new Set(en.map(item => item.group))], academyTopics);
  for (const locale of locales) {
    const rows = localized[locale];
    assert.deepEqual(rows.map(identity), en.map(identity));
    assert.equal(rows.reduce((n, item) => n + item.steps.length, 0), 168);
    assert.equal(rows.reduce((n, item) => n + item.help.length, 0), 98);
    assert.deepEqual(rows.filter(item => item.actionHref).map(item => [item.id, item.href, item.actionHref]),
      [['40', '/docs/mcp', '/jobs']]);
    for (const [index, item] of rows.entries()) {
      // The first field is part of the public #help-... fragment, even when it looks like a word.
      assert.deepEqual(item.help.map(([key]) => key), en[index].help.map(([key]) => key), item.slug);
      assert.match(item.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      assert.match(item.href, /^\/(?:app(?:[/?]|$)|billing$|pricing$|models(?:\/|$)|integrations\/|ai-video-engines\/|docs\/)/);
      assert.doesNotMatch(item.href, /(?:token|secret|signature|jobId|email|https?:|@)/i);
      assert.ok(item.steps.length >= 3, item.slug);
      assert.equal(item.steps.length, en.find(entry => entry.id === item.id)?.steps.length);
      assert.ok(item.related.length > 0 && item.related.length <= 3);
      assert.equal(new Set([...item.related, item.id]).size, item.related.length + 1);
      assert.ok(item.related.every(id => ids.includes(id)));
      assert.ok(item.help.length > 0);
      assert.equal(new Set(item.help.map(([key]) => key)).size, item.help.length);
      for (const [index, step] of item.steps.entries()) {
        assert.ok(step.body.trim() || ('choices' in step && Array.isArray(step.choices) && step.choices.length), item.id + '/' + index);
      }
      const text = [item.title, item.answer, item.cta, item.helpTitle, ...item.help.flat(),
        ...item.steps.map(step => step.title)];
      assert.ok(text.every(value => typeof value === 'string' && value.trim()), `${locale}/${item.id} missing copy`);
    }
  }
});

test('the related links on each guide lead to the whole collection', () => {
  const links = new Map(en.map(lesson => [lesson.id, lesson.related]));
  for (const id of links.keys()) {
    const reachable = new Set([id]);
    for (const current of reachable) {
      for (const related of links.get(current) ?? []) reachable.add(related);
    }
    assert.equal(reachable.size, links.size, id);
  }
});

for (const locale of locales) {
  test(`${locale} publishes crawlable URLs, honest article metadata and a compact search catalog`, () => {
    const lessons = academyLessons(locale);
    assert.deepEqual(lessons.map(identity), academyLessons('en').map(identity));
    const recovery = lessons.find(item => item.id === '40');
    if (recovery) assert.equal(recovery.href, '/jobs');
    assert.equal(lessons.find(item => item.id === '43')?.href, '/app/studio?panel=credits');
    const targets = new Set(lessons.map(item => getLocalizedUrl(locale, academyPath(item))));
    for (const lesson of lessons) {
      assert.equal(lesson.summary, lessonPlainText(lesson.answer));
      assert.doesNotMatch(lesson.summary, /\*\*|\]\(/);
      const content = [lesson.answer, ...lesson.steps.map(step => step.body), ...lesson.help.flat()];
      const urls = content.flatMap(text => [...text.matchAll(/\]\(([^)]+)\)/g)].map(match => match[1]));
      for (const step of lesson.steps) if (step.link) urls.push(step.link[0]);
      for (const href of urls) {
        assert.match(href, /^(?:\/(?!\/)|https:\/\/(?:chatgpt\.com|learn\.chatgpt\.com|help\.openai\.com|support\.claude\.com)\/)/);
        if (href.includes('/academy/')) assert.ok(targets.has('https://maxvideoai.com' + href), href);
      }
    }
    const featured = featuredLesson(lessons);
    assert.equal(featured.id, '12');
    const cards = lessons.map(lessonCard);
    assert.equal(searchLessons(cards, '', '', academyCopy[locale].groups).length, lessons.length);
    assert.ok(searchLessons(cards, 'HappyWan', 'video', academyCopy[locale].groups).some(item => item.id === '12'));
    assert.equal(searchLessons(cards, 'not-a-real-lesson-zz', '', academyCopy[locale].groups).length, 0);
    for (const record of cards) {
      assert.ok(!('example' in record || 'transcripts' in record || 'steps' in record));
      assert.equal(record.poster, lessonPoster(record.id));
    }
    const schemas = JSON.stringify(directorySchemas(locale, lessons));
    assert.match(schemas, /"@type":"CollectionPage"/);
    assert.match(schemas, /"@type":"ItemList"/);
    const descriptions = new Set<string>();
    for (const lesson of [undefined, ...lessons]) {
      const metadata = academyMetadata(locale, lesson ?? featured, Boolean(lesson));
      const path = academyPath(lesson);
      const url = getLocalizedUrl(locale, path);
      assert.equal(metadata.alternates?.canonical, url);
      assert.equal(metadata.openGraph?.url, url);
      assert.ok(metadata.description && metadata.description.length <= 160 && !metadata.description.endsWith('…'), path);
      for (const lang of locales) assert.equal(metadata.alternates?.languages?.[lang], getLocalizedUrl(lang, path));
      assert.equal(metadata.alternates?.languages?.['x-default'], getLocalizedUrl('en', path));
      if (!lesson) continue;
      assert.notEqual(metadata.description, lesson.title, path);
      assert.ok(!descriptions.has(metadata.description), path);
      descriptions.add(metadata.description);
      assert.ok(schemas.includes(url));
      const article = JSON.stringify(lessonSchemas(locale, lesson, null));
      assert.match(article, /"@type":"TechArticle"/);
      assert.match(article, /"@type":"BreadcrumbList"/);
      assert.doesNotMatch(article, /VideoObject|uploadDate|contentUrl|HowTo|FAQPage/);
      assert.ok(article.includes(url));
    }
  });
}

test('accent-insensitive search matches the requested lesson and keeps the selected topic', () => {
  const cards = academyLessons('fr').map(lessonCard);
  const search = (topic: string) => searchLessons(cards, 'VIDEO    reference', topic, academyCopy.fr.groups);
  assert.ok(search('video').some(item => item.id === '12'));
  assert.ok(!search('image').some(item => item.id === '12'));
});

test('search finds the exact product controls, localized model versions and episode numbers', () => {
  const cases = [
    ['Nano Banana 3', '05'], ['Nano Banana 3', '06'], ['Seedance 2,6', '10'],
    ['Eleven v4', '27'], ['Lyria 3 Clip', '29'], ['Use prompt', '31'],
  ];
  for (const locale of locales) {
    const cards = academyLessons(locale).map(lessonCard);
    const find = (input: string) => searchLessons(cards, input, '', academyCopy[locale].groups).map(item => item.id);
    for (const [needle, id] of cases) assert.ok(find(needle).includes(id), locale + ' ' + needle);
    assert.deepEqual(find('07'), ['07']);
    assert.ok(!find('2.6').includes('26'));
  }
});
