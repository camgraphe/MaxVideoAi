import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ImageConfigContext } from 'next/dist/shared/lib/image-config-context.shared-runtime';
import { imageConfigDefault } from 'next/dist/shared/lib/image-config';
import { PublicEditorialArticleView } from '../frontend/components/editorial/PublicEditorialArticleView.tsx';
import { publicEditorialArticleSchema } from '../frontend/lib/editorial/public-article.ts';

const slugs = {
  en: 'ai-product-ads-chatgpt-blender',
  fr: 'pub-produit-ia-chatgpt-blender',
  es: 'anuncios-producto-ia-chatgpt-blender',
};

for (const [locale, slug] of Object.entries(slugs)) {
  test(`FIZZ ${locale} shows its only player immediately and keeps the brief, photo and downloads`, () => {
    const data = readFileSync(`content/${locale}/blog/${slug}.article.json`, 'utf8');
    const article = publicEditorialArticleSchema.parse(JSON.parse(data));
    const render = (canonicalSlug: string) => renderToStaticMarkup(
      React.createElement(ImageConfigContext.Provider, {
        value: { ...imageConfigDefault, remotePatterns: [{ protocol: 'https', hostname: 'media.maxvideoai.com' }] },
      }, React.createElement(PublicEditorialArticleView, { article: { ...article, canonicalSlug } }))
    );
    const html = render(article.canonicalSlug);
    const player = html.match(/<iframe[^>]+>/g) ?? [];
    assert.equal(player.length, 1);
    assert.match(player[0], /youtube-nocookie\.com\/embed\/vEkiq94SPqQ\?start=0"/);
    assert.match(player[0], /loading="eager"/);
    assert.match(player[0], /referrerpolicy="strict-origin-when-cross-origin"/i);
    assert.doesNotMatch(player[0], /autoplay/i);
    assert.ok(html.indexOf('<h1') < html.indexOf('<iframe'));
    assert.ok(html.indexOf('<iframe') < html.indexOf('id="the-brief"'));
    assert.ok(html.indexOf('id="the-brief"') < html.indexOf('id="editorial-hero"'));
    assert.ok(html.indexOf('id="editorial-hero"') < html.indexOf('id="working-files"'));
    assert.doesNotMatch(html.slice(0, html.indexOf('<iframe')), /<details/);
    assert.doesNotMatch(html, /fetchpriority="high"/i);
    assert.match(html, /FIZZ-Studio\.zip/);
    assert.match(html, /FIZZ-Move\.zip/);
    assert.match(html, /<details><summary>[^<]+<\/summary><pre>/);
    assert.match(html, /href="https:\/\/www.youtube.com\/watch\?v=vEkiq94SPqQ"/);
    const other = render('another-article');
    assert.match(other, /<details><summary>[^<]+<\/summary><iframe[^>]+loading="lazy"/);
    assert.match(other, /fetchpriority="high"/i);
  });
}
