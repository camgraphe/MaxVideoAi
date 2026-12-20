import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import { locales } from '../frontend/i18n/locales';
import { middleware } from '../frontend/middleware';
import { academyLessons, academyPath } from '../frontend/lib/academy/catalog';
import { buildAcademyMarkdown } from '../frontend/lib/academy/markdown';
import { buildAnalyticsPageContext } from '../frontend/lib/analytics/page-context';
import { projectAnalyticsTouch } from '../frontend/lib/analytics/journey';
import { academyMetadata } from '../frontend/app/(localized)/[locale]/(marketing)/academy/_lib/seo';

const { NextRequest } = createRequire(resolve('frontend/package.json'))('next/server') as typeof import('next/server');
const origin = 'https://maxvideoai.com';
const oldPath = '/academy/first-video';
const newPath = '/academy/text-to-video';
const request = (url: string, method = 'GET') => middleware(new NextRequest(url, { method, headers: { host: 'maxvideoai.com' } }));

for (const locale of locales) {
  const prefix = locale === 'en' ? '' : '/' + locale;
  const oldUrl = origin + prefix + oldPath;
  const newUrl = origin + prefix + newPath;
  const content = 'film_01_' + locale;

  test(locale + ' guide 01 redirects once with its chapter time and exact campaign', async () => {
    const query = '?t=12&utm_source=youtube&utm_medium=organic_video&utm_campaign=academy_s01&utm_content=' + content;
    for (const method of ['GET', 'HEAD']) {
      const result = await request(oldUrl + query, method);
      assert.equal(result.status, 308);
      const target = result.headers.get('location');
      assert.equal(target, newUrl + query);
      const next = await request(target, method);
      assert.equal(next.status, 200);
      assert.equal(next.headers.get('location'), null);
      const page = buildAnalyticsPageContext(target);
      assert.equal(page?.page_location, newUrl);
      assert.equal(page?.campaign_content, content);
    }
    const duplicate = query + '&utm_source=wrong&extra=keep%20this%2Fvalue';
    const target = (await request(oldUrl + duplicate)).headers.get('location');
    assert.equal(target, newUrl + duplicate);
    assert.equal(buildAnalyticsPageContext(target)?.campaign_content, undefined);
  });

  test(locale + ' guide 01 keeps valid stored touches without broadening the campaign allowlist', () => {
    const saved = {
      source: 'youtube', medium: 'organic_video', campaign: 'academy_s01', content,
      landingRouteFamily: 'marketing', landingSurface: oldPath, locale,
    };
    assert.deepEqual(projectAnalyticsTouch(saved), { ...saved, landingSurface: newPath });
    assert.equal(projectAnalyticsTouch({ ...saved, content: 'film_02_' + locale }), null);
    assert.equal(projectAnalyticsTouch({ ...saved, landingSurface: '/fr' + oldPath }), null);
    assert.equal(projectAnalyticsTouch({ ...saved, landingSurface: oldPath + ' ' }), null);
  });

  test(locale + ' guide 01 has a single localized canonical and three reciprocal alternates', () => {
    const lessons = academyLessons(locale);
    const lesson = lessons.find(entry => entry.id === '01')!;
    assert.equal(academyPath(lesson), newPath);
    assert.equal(lessons.filter(entry => entry.slug === 'text-to-video').length, 1);
    assert.ok(!lessons.some(entry => entry.slug === 'first-video'));
    const metadata = academyMetadata(locale, lesson, true);
    assert.deepEqual(metadata.alternates, {
      canonical: newUrl,
      languages: { en: origin + newPath, fr: origin + '/fr' + newPath, es: origin + '/es' + newPath, 'x-default': origin + newPath },
    });
    assert.equal(metadata.openGraph?.url, newUrl);
    const markdown = buildAcademyMarkdown(locale, lessons);
    assert.ok(markdown.includes(newUrl) && !markdown.includes(oldPath));
  });
}
