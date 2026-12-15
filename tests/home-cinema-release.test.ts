import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ImageConfigContext } from 'next/dist/shared/lib/image-config-context.shared-runtime';
import { imageConfigDefault } from 'next/dist/shared/lib/image-config';
import { StoryPoster } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/StoryPoster';
import { previewOrigin, previewEstimate } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/review';
import { buildReel, buildExampleReel } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/reel';
import filmsByTitle from '../frontend/config/magi-2-reviewed-films.json';
import { buildStories } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/stories';
import { questions } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/faq-content';
import { heroCopy } from '../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/locale';
import { CREATOR_TOOLBOX, TOOLBOX } from '../frontend/src/lib/toolbox/catalogue';
import { CINEMA_LCP_DESKTOP_DELIVERY_SRC, CINEMA_LCP_MOBILE_DELIVERY_SRC } from '../frontend/components/marketing/home/home-lcp-delivery';
import { HOME_LCP_POSTER_SRC } from '../frontend/components/marketing/home/home-lcp-image';
import { HERO_ENGINE_MEDIA } from '../frontend/components/marketing/home/home-redesign-visuals';

const root='frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/';
test('the private review origin and sample cents never activate in a build, on Vercel or on malformed input', () => {
  const keys=['NODE_ENV','VERCEL','DATABASE_URL','MAXVIDEOAI_CINEMA_PREVIEW_PORT','MAXVIDEOAI_CINEMA_SAMPLE_CENTS'];
  const old=keys.map(key=>process.env[key]);
  try {
    Reflect.set(process.env,'NODE_ENV','production');
    delete process.env.VERCEL;
    delete process.env.DATABASE_URL;
    process.env.MAXVIDEOAI_CINEMA_PREVIEW_PORT='42000';
    process.env.MAXVIDEOAI_CINEMA_SAMPLE_CENTS='model=66';
    assert.equal(previewOrigin(),null);
    assert.equal(previewEstimate('model'),null);
    Reflect.set(process.env,'NODE_ENV','development');
    process.env.VERCEL='1';
    assert.equal(previewOrigin(),null);
    delete process.env.VERCEL;
    assert.equal(previewOrigin(),'http://127.0.0.1:42000');
    assert.equal(previewEstimate('model'),66);
    process.env.DATABASE_URL='local';
    assert.equal(previewEstimate('model'),null);
    for(const input of ['123/path','example.com','-1','22','99999','42000.5']) {
      process.env.MAXVIDEOAI_CINEMA_PREVIEW_PORT=input;
      assert.equal(previewOrigin(),null);
    }
  } finally {
    keys.forEach((key,i)=>{ if(old[i]===undefined)delete process.env[key];else process.env[key]=old[i]; });
  }
});
test('all supported languages share the same published journeys, release poster and accessible FAQ', () => {
  const routes=questions('en').map(entry=>entry.href);
  for(const locale of ['en','fr','es'] as const){
    const cms=questions(locale);
    assert.equal(new Set(cms.map(item=>item.question)).size,10);
    assert.deepEqual(cms.map(entry=>entry.href),routes);
    assert.ok(cms.every(entry=>entry.answer.length>80 && entry.label));
    const films=buildReel(locale,null);
    assert.equal(films[0].poster,CINEMA_LCP_DESKTOP_DELIVERY_SRC);
    assert.equal(films[0].mobile,CINEMA_LCP_MOBILE_DELIVERY_SRC);
    assert.deepEqual(films.map(f=>f.watch),[
      '/video/happywan-sunrise-selfie', '/video/magi-2-golden-egg', '/video/wan-3-night-serve',
      '/video/seedance-2-5-under-glass', '/video/kling-4-0-first-light',
    ]);
    const directory=buildExampleReel(locale,null);
    assert.equal(directory[0].poster,HOME_LCP_POSTER_SRC);
    assert.deepEqual(films.map(f=>f.id),['happywan','magi-2','wan-3','seedance-2-5','kling-v4']);
    const examples=buildStories(locale,null);
    for (const [key, film] of [['references', filmsByTitle.watch], ['image', filmsByTitle.greenhouse]] as const) {
      const poster = new URL(examples.find(item => item.key === key)!.cover);
      assert.equal(poster.origin, 'https://media.maxvideoai.com');
      assert.equal(poster.pathname.split('/')[2], film.copyId);
      assert.match(poster.pathname, /\/[a-f0-9]{64}\.jpg$/);
      assert.equal(poster.search, '');
    }
    for(const item of [...films,...directory,...examples]) {
      if ('promptPage' in item && item.promptPage) {
        assert.equal(item.key,'audio');
        assert.equal(item.promptPage,'/models/seedance-2-5-flash#prompting');
        assert.ok(item.clip && item.listen);
        assert.equal(item.watch,undefined);
      } else {
        assert.match(item.watch!,/^\/video\/[\w-]+$/);
      }
      assert.doesNotMatch(JSON.stringify(item),/127\.0\.0\.1|localhost|job_|\.html|\.mp4\?/);
    }
    const reviewed=buildReel(locale,'http://127.0.0.1:42000');
    const reviewedDirectory=buildExampleReel(locale,'http://127.0.0.1:42000');
    // The local cut of One Hand Free opens on a close-up. The public poster is the wide shot.
    assert.equal(reviewed[0].alt,films[0].alt);
    assert.notEqual(reviewedDirectory[0].alt,directory[0].alt);
    assert.match(directory[0].alt,/plaza|place/i);
    assert.match(reviewedDirectory[0].alt,/goggles|lunettes|lentes/i);
    assert.equal(reviewed[0].id,'happywan');
    assert.equal(reviewed[0].duration,11);
    assert.equal(reviewed[0].mode,'t2v');
    assert.equal(reviewed[0].mobile,films[0].mobile);
    assert.equal(reviewed[0].videoSrc,films[0].videoSrc);
    assert.equal(reviewed[0].watch,'https://maxvideoai.com'+films[0].watch);
    assert.ok(films.every(f=>f.videoSrc.startsWith('https://media.maxvideoai.com/')));
    assert.equal(directory[0].videoSrc,HERO_ENGINE_MEDIA.happywan.videoSrc);
    assert.match(questions(locale).map(item=>item.answer).join(' '),/ChatGPT[\s\S]*MCP/);
    if(locale==='es')assert.doesNotMatch(JSON.stringify([heroCopy(locale),cms,examples]),/vídeos?|vosotros|vuestro/i);
  }
});
test('cinema uses the public tariff owner, shared reveal and media controls, plus every available tool', () => {
  const read=(file:string)=>readFileSync(root+file,'utf8');
  assert.match(read('pricing.ts'),/createScopedPublicModelQuoter/);
  assert.match(read('pricing.ts'),/price.status === 'exact'/);
  const player = read('HeroPlayer.client.tsx');
  assert.match(player, /useHeroVideoPlayback\(\[films\[0\]\], \{ mobileAutoplay: true \}\)/);
  assert.match(player, /<Image src=\{item.icon\}[^>]*loading="lazy"[^>]*fetchPriority="low"/);
  assert.match(read('ScenePlayer.client.tsx'),/preload="none"/);
  assert.doesNotMatch(read('StudioDemo.client.tsx'),/\bfetch\(|\/api\/|31 s|job_/);
  const component=read('Toolkit.tsx').split('export const toolOrder = [')[1].split('] as const')[0];
  const order=[...component.matchAll(/'([\w-]+)'/g)].map(match=>match[1]);
  assert.deepEqual(order.sort(),[...TOOLBOX,...CREATOR_TOOLBOX].map(tool=>tool.id).sort());
});

test('task thumbnails use smaller responsive variants without proxying signed or preview images', (t) => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'React');
  Object.defineProperty(globalThis, 'React', { value: React, configurable: true });
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, 'React', prior);
    else Reflect.deleteProperty(globalThis, 'React');
  });
  const value = { ...imageConfigDefault, remotePatterns: [{ protocol: 'https' as const, hostname: 'media.maxvideoai.com' }] };
  const render = (src: string, thumbnail: boolean) => renderToStaticMarkup(
    createElement(ImageConfigContext.Provider, { value }, createElement(StoryPoster, { src, alt: '', thumbnail }))
  );
  for (const story of buildStories('en', null)) {
    const thumb = render(story.thumb ?? story.cover, true);
    assert.match(thumb, /loading="lazy"/);
    assert.match(thumb, /srcset=.*\b96w\b/i);
    assert.match(thumb, /sizes="[^"]*calc\(20vw - 12\.8px\)[^"]*110px"/);
    assert.match(render(story.cover, false), /sizes="[^"]*810px"/);
  }
  for (const src of [
    'http://127.0.0.1:48328/review/poster.webp',
    'https://media.maxvideoai.com/renders/test.jpg?signature=test',
    'https://other.invalid/poster.jpg',
  ]) {
    const html = render(src, true);
    assert.ok(html.includes('src="' + src + '"'));
    assert.doesNotMatch(html, /_next\/image|srcset=/i);
  }
});

test('the public model list follows the visible orbit in every language and omits app URLs', async () => {
  const { modelOrbit } = await import('../frontend/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/model-orbit-data');
  const { buildModelListSchema, buildSoftwareSchema, buildItemListSchema } = await import('../frontend/app/(localized)/[locale]/(marketing)/(home)/_lib/home-jsonld');
  const { SITE_ORIGIN } = await import('../frontend/lib/siteOrigin');
  const roots = { en: '/models/', fr: '/fr/modeles/', es: '/es/modelos/' };
  const rendered = readFileSync(root + 'CinemaHome.tsx', 'utf8');
  assert.match(rendered, /buildModelListSchema\(modelOrbit\(locale\)\)/);
  assert.match(rendered, /originalHero \? undefined : heroCopy\(locale\).intro/);
  const old = { hero: { subtitle: 'Classic' }, providers: { title: 'Providers' } } as never;
  for (const locale of ['en', 'fr', 'es'] as const) {
    const orbit = modelOrbit(locale);
    const schema = buildModelListSchema(orbit);
    assert.equal(schema.name, orbit.label);
    assert.deepEqual(schema.itemListElement.map(item => item.name), orbit.items.map(item => item.name));
    for (const { id } of buildReel(locale, null)) {
      assert.ok(schema.itemListElement.some(item => item.url === SITE_ORIGIN + roots[locale] + id), id);
    }
    schema.itemListElement.forEach((item, index) => {
      assert.equal(item.position, index + 1);
      const { publicHref, slug } = orbit.items[index];
      if (slug === 'audio') assert.equal('url' in item, false);
      else assert.equal(item.url, SITE_ORIGIN + publicHref!);
    });
    const copy = heroCopy(locale);
    assert.equal(buildSoftwareSchema(old, locale).description, 'Classic');
    assert.equal(buildSoftwareSchema(old, locale, copy.intro).description, copy.intro);
  }
  const classic = buildItemListSchema(old, [{ provider: 'Wan', model: 'Wan 3' }, { provider: 'Luma', model: 'Luma' }] as never);
  assert.deepEqual(classic.itemListElement.map(item => item.name), ['Wan 3', 'Luma']);
});
