import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectPublicPage, parseSitemap, checkHreflang, publicUrl, matchesPublicRobotsPolicy, auditPublicPages, checkWatchDiscovery, checkInternalPaths } from '../scripts/seo/check-public-pages.mjs';
import { readGalleryInventory } from '../scripts/seo/gallery-links.mjs';
import { sitemapDateAudit } from '../scripts/seo/public-date-audit.mjs';
import { buildRobotsText } from '../frontend/lib/seo/robots-text.ts';

const origin = 'https://maxvideoai.com';
const url = `${origin}/examples?page=2`;
const html = `<html><head><title>Examples, page 2</title><link rel="canonical" href="${url}"></head><body><h1>Examples</h1><a href="/examples?page=3">Next</a><script type="application/ld+json">{"@type":"CollectionPage"}</script></body></html>`;

test('live robots policy cannot silently become the protocol-host exclusion', () => {
  assert.equal(matchesPublicRobotsPolicy(buildRobotsText('public')),true);
  assert.equal(matchesPublicRobotsPolicy(buildRobotsText('protocol')),false);
  assert.equal(matchesPublicRobotsPolicy(buildRobotsText('public')+'\nDisallow: /examples\n'),false);
});

test('public audit inspects server HTML and preserves pagination identity', () => {
  const result = inspectPublicPage({url, status:200, headers:new Headers(), html});
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.pagination, [`${origin}/examples?page=3`]);
  assert.equal(result.canonical, url);
});

test('HTTP exclusions and HTML exclusions both fail for submitted pages', () => {
  for (const input of [
    {headers:new Headers({'X-Robots-Tag':'googlebot: noindex, follow'}), html},
    {headers:new Headers(), html:html.replace('</head>','<meta name="robots" content="noindex,follow"></head>')},
    {headers:new Headers(), html:html.replace('</head>','<meta name="googlebot" content="none"></head>')},
  ]) assert.ok(inspectPublicPage({url,status:200,...input}).errors.includes('indexing-excluded'));
});

test('a redirected, collapsed, duplicated or malformed public document fails', () => {
  const cases = [
    {status:307, html, code:'http-307'},
    {status:200, html:html.replace(`href="${url}"`,`href="${origin}/examples"`), code:'canonical-mismatch'},
    {status:200, html:html.replace('</head>',`<link rel="canonical" href="${url}"></head>`), code:'canonical-count'},
    {status:200, html:html.replace('{"@type":"CollectionPage"}','{broken}'), code:'invalid-jsonld'},
    {status:200, html:html.replace('<h1>Examples</h1>',''), code:'h1-count'},
  ];
  for(const {code,...input} of cases) assert.ok(inspectPublicPage({url,headers:new Headers(),...input}).errors.includes(code),code);
});

test('sitemaps keep only page locs, decode entities and reject off-origin targets', () => {
  const result=parseSitemap(`<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1"><url><loc>${origin}/examples?page=2&amp;sort=date-desc</loc><video:video><video:content_loc>https://cdn.example/video.mp4</video:content_loc></video:video></url></urlset>`,origin);
  assert.deepEqual(result,{kind:'urlset',urls:[`${origin}/examples?page=2&sort=date-desc`]});
  assert.throws(()=>parseSitemap('<urlset><url><loc>https://other.example/</loc></url></urlset>',origin));
  assert.throws(()=>parseSitemap('<html>Temporarily unavailable</html>',origin));
  assert.throws(()=>publicUrl('https://maxvideoai.com@evil.example/',origin));
  assert.throws(()=>publicUrl('http://maxvideoai.com/',origin));
});

test('localized alternates must return reciprocal canonical links', () => {
  const en={url:`${origin}/examples`,canonical:`${origin}/examples`,languages:{en:`${origin}/examples`,fr:`${origin}/fr/galerie`}};
  const fr={url:`${origin}/fr/galerie`,canonical:`${origin}/fr/galerie`,languages:{en:en.url,fr:`${origin}/fr/galerie`}};
  assert.deepEqual(checkHreflang([en,fr]),[]);
  assert.ok(checkHreflang([en,{...fr,languages:{fr:fr.url}}]).length>0);
  assert.ok(checkHreflang([en,{...fr,languages:{en:fr.url,fr:en.url}}]).length>0);
  assert.ok(checkHreflang([en]).length>0);
});

test('crawl follows pages discovered by partial batches and reports a late HTTP exclusion', async () => {
  const visited: string[] = [];
  const report = await auditPublicPages({readDocument:async (target: string) => {
    visited.push(target);
    const parsed = new URL(target);
    let content = '';
    const headers = new Headers();
    if (parsed.pathname === '/robots.txt') content = buildRobotsText('public');
    else if (parsed.pathname === '/sitemap.xml') {
      content = `<urlset>${['/','/models','/ai-video-engines','/examples'].map(path => `<url><loc>${origin}${path}</loc><lastmod>2025-01-02</lastmod></url>`).join('')}</urlset>`;
    } else {
      const current = Number(parsed.searchParams.get('page') || 1);
      const next = parsed.pathname === '/examples' && current < 4 ? `<a href="/examples?page=${current+1}">Next</a>` : '';
      content = `<title>Page</title><link rel="canonical" href="${target}"><h1>Page</h1>${next}
        <time datetime="2025-01-02">Jan 2</time>
        <script type="application/ld+json">{"@type":"WebPage","dateModified":"2025-01-02"}</script>`;
      if (current === 4) headers.set('x-robots-tag','noindex');
    }
    return {status:200,headers,html:content};
  }});
  assert.equal(report.pages.length,7);
  for (const page of [2,3,4]) assert.ok(visited.includes(`${origin}/examples?page=${page}`));
  assert.deepEqual(report.errors,[{url:`${origin}/examples?page=4`,error:'indexing-excluded'}]);
});

test('audit deadline yields an explicit incomplete report before workflow termination', async () => {
  const report = await auditPublicPages({timeLimitMs:0,readDocument:async () => { throw new Error('must not fetch after deadline'); }});
  assert.equal(report.pages.length,0);
  assert.ok(report.completedAt);
  assert.deepEqual(report.errors,[{error:'Error: audit-deadline-exceeded'}]);
});

test('page revision audit rejects malformed dates and a misleading index, even on a standalone urlset', () => {
  const issues: {url: string; error: string}[] = [];
  const audit = sitemapDateAudit(issues);
  const file = origin + '/sitemap-en.xml';
  audit.record(origin + '/sitemap.xml', 'sitemapindex', [{url:file,lastmod:'2025-02-28'}]);
  const coverage = audit.record(file, 'urlset', [
    {url:origin + '/blog/a',lastmod:'2025-03-01'},
    {url:origin + '/blog/b',lastmod:'2025-02-29'},
    {url:origin + '/blog/c'},
    {url:origin + '/blog/d',lastmod:'2999-01-01'},
  ]);
  assert.equal(coverage.dated,1);
  assert.deepEqual(issues.map(issue => issue.error), [
    'invalid-lastmod','missing-lastmod','invalid-lastmod','index-older-than-child',
  ]);
  assert.throws(() => parseSitemap(`<urlset><url><loc>${origin}/</loc><lastmod/><lastmod/></url></urlset>`), /Duplicate/);
  assert.throws(() => parseSitemap('<urlset><url><loc/></url></urlset>'), /one sitemap loc/);
});

test('localized tool directories and public guides require a matching visible and structured revision', () => {
  for (const path of ['/tools', '/fr/outils', '/es/herramientas', '/tools/recast', '/fr/outils/restauration-video', '/es/herramientas/storyboard']) {
    const url = origin + path;
    const day = '2025-03-07';
    const issueCodes = (schemaDay?: string, visibleDay?: string) => {
      const issues: {url: string; error: string}[] = [];
      const audit = sitemapDateAudit(issues);
      const language = path.match(/^\/(fr|es)\//)?.[1] ?? 'en';
      audit.record(`${origin}/sitemap-${language}.xml`, 'urlset', [{url, lastmod: day}]);
      const directory = ['/tools', '/fr/outils', '/es/herramientas'].includes(path);
      const schema = { '@type': directory ? 'CollectionPage' : 'WebPage', url, dateModified: schemaDay };
      const html = `<script type="application/ld+json">${JSON.stringify(schema)}</script>
        <span data-page-update><time datetime="${visibleDay}">Updated</time></span>`;
      audit.checkPage(inspectPublicPage({url, status: 200, headers: new Headers(), html}));
      return issues.map(issue => issue.error);
    };
    assert.deepEqual(issueCodes(undefined, day), ['missing-page-revision'], path);
    assert.deepEqual(issueCodes(day, '2025-03-06'), ['missing-visible-revision'], path);
    assert.ok(issueCodes('2025-03-06', day).includes('page-lastmod-mismatch'), path);
    assert.deepEqual(issueCodes(day, day), [], path);
  }
});

test('public audit checks visible revision, article metadata and XML independently of other dates', () => {
  const target = origin + '/fr/comparatif/example-vs-other';
  function auditWith(markup: string) {
    const issues: {url: string; error: string}[] = [];
    const audit = sitemapDateAudit(issues);
    audit.record(origin + '/sitemap-fr.xml','urlset',[{url:target,lastmod:'2025-03-07'}]);
    const page = inspectPublicPage({url:target,status:200,headers:new Headers(),html:markup});
    audit.checkPage(page);
    return issues.map(issue => issue.error);
  }
  const doc = `<title>Test</title><link rel="canonical" href="${target}">
    <meta property="article:modified_time" content="2025-03-07T01:00:00Z"><h1>Example</h1>
    <time datetime="2025-03-07">Score</time><time datetime="2030-01-01">Offer expires</time>
    <span data-page-update><time datetime="2025-03-07">7 mars</time></span>
    <script type="application/ld+json">{"@type":"WebPage","dateModified":"2025-03-07",
      "mainEntity":{"@type":"Article","datePublished":"2025-01-01","dateModified":"2025-03-07"}}</script>`;
  assert.deepEqual(auditWith(doc),[]);
  assert.deepEqual(auditWith(doc.replace('data-page-update','data-page-update hidden')),['missing-visible-revision']);
  const streamed = doc.replace('<span data-page-update>', '<template id="B:7"></template><div id="S:7" hidden><span data-page-update>') +
    '</div><script>window.someData = 1</script><script>$RC("B:7","S:7")</script>';
  assert.deepEqual(auditWith(streamed), []);
  assert.deepEqual(auditWith(streamed.replace('$RC','incomplete')), ['missing-visible-revision']);
  assert.deepEqual(auditWith(doc.replace('2025-01-01','2025-03-09')),['publication-date-mismatch']);
  assert.deepEqual(auditWith(doc.replace('2025-03-07T','2025-03-08T')),['page-lastmod-mismatch']);
  assert.deepEqual(auditWith(doc.replace('"dateModified":"2025-03-07"','"dateModified":"2025-03-06"')),['page-lastmod-mismatch']);
  assert.deepEqual(auditWith('<h1>Comparison</h1>'),['missing-page-revision']);
});

test('the two video maps must agree and uploadDate must describe the original video', () => {
  const target = origin + '/video/example-film';
  const publication = '2025-01-01T10:00:00Z';
  function auditVideo(modified?: string, upload = publication) {
    const issues: {url: string; error: string}[] = [];
    const audit = sitemapDateAudit(issues);
    if (modified) audit.record(origin + '/sitemap-video-pages.xml','urlset',[{url:target,lastmod:modified}]);
    audit.record(origin + '/sitemap-video.xml','urlset',[{url:target,lastmod:'2025-01-05',publication}]);
    audit.checkPage({url:target,dates:{upload,published:[],modified:['2025-01-05'],times:['2025-01-05']}});
    return issues.map(issue => issue.error);
  }
  assert.deepEqual(auditVideo('2025-01-05'),[]);
  assert.deepEqual(auditVideo('2025-01-04'),['disagreeing-video-lastmod']);
  assert.deepEqual(auditVideo(),['missing-video-counterpart']);
  assert.deepEqual(auditVideo('2025-01-05','2025-01-05T00:00:00Z'),['upload-date-mismatch']);
  const robots = buildRobotsText('public',[target]);
  assert.ok(matchesPublicRobotsPolicy(robots,[target]));
  assert.equal(matchesPublicRobotsPolicy(robots,[]),false);
});

test('gallery synchronization accepts only unique public identities with matching sitemap and page URLs', async () => {
  const film = origin + '/video/example-film';
  const pageTwo = origin + '/examples?page=2';
  const read = async (target: string) => {
    const headers = new Headers();
    if (target.includes('/sitemap-')) {
      const loc = target.includes('/sitemap-video') ? film : origin + '/examples';
      return {headers,status:200,html:`<urlset><url><loc>${loc}</loc></url></urlset>`};
    }
    const video = `<script type="application/ld+json" id="video-jsonld-film-id">{"@type":"VideoObject","url":"${film}","uploadDate":"2025-01-07"}</script>`;
    const cards = `<a href="${pageTwo}">Next</a><a href="/examples?page=2&sort=date-asc">Filter</a>`;
    return {headers,status:200,html:`<title>Film</title><link rel="canonical" href="${target}"><h1>Film</h1>${target === film ? video : cards}`};
  };
  assert.deepEqual(await readGalleryInventory(read), {watchSlugs:{'film-id':'example-film'},pagination:['/examples?page=2']});
  for (const bad of ['noindex','redirect','missing-video','mismatch']) {
    await assert.rejects(readGalleryInventory(async (target: string) => {
      const response = await read(target);
      if (target === film && bad === 'noindex') response.headers.set('x-robots-tag','noindex');
      if (target === pageTwo && bad === 'redirect') response.status = 308;
      if (target === film && bad === 'missing-video') response.html = response.html.replace('VideoObject','WebPage');
      if (target.endsWith('/sitemap-video.xml') && bad === 'mismatch') response.html = response.html.replace('example-film','other');
      return response;
    }));
  }
});

test('public watch delivery catches gallery aliases even when the sitemap is correct', () => {
  const film = origin + '/video/example-film';
  const pages = [{url:film,watchId:'film-id'},{url:origin + '/examples',links:[origin + '/video/film-id']}];
  const errors: {url:string;error:string}[] = [];
  const stats = checkWatchDiscovery(pages,[film],buildRobotsText('public',[film]),errors);
  assert.equal(stats.directFromGallery,0);
  assert.deepEqual(errors,[{url:film,error:'gallery-links-to-watch-alias'}]);
  pages[1].links = [film];
  assert.equal(checkWatchDiscovery(pages,[film],buildRobotsText('public',[film]),[]).directFromGallery,1);
});

test('the live audit checks watch aliases outside galleries even with return parameters', () => {
  const film = origin + '/video/example-film';
  const landing = origin + '/fr/modeles/one';
  const paths = [
    {url:film,watchId:'film-id'},
    {url:origin + '/examples',links:[film]},
    {url:landing,links:[origin + '/video/film-id?from=%2Ffr%2Fmodeles%2Fone',origin + '/video/film-id',film]},
    {url:origin + '/models/two',links:[film + '?from=%2Fmodels%2Ftwo',origin + '/video/not-indexed']},
  ];
  const errors: unknown[] = [];
  const stats = checkWatchDiscovery(paths,[film],buildRobotsText('public',[film]),errors);
  assert.equal(stats.directFromGallery,1);
  assert.deepEqual(errors,[{url:landing,error:'public-page-links-to-watch-alias',target:film}]);
});

test('the watch alias check reports missing or conflicting identities without exposing IDs', () => {
  const urls = ['one','two','three'].map(slug => origin + '/video/' + slug);
  const errors: unknown[] = [];
  const pages = urls.map((url,i) => ({ url, watchId: i ? 'shared-private-id' : undefined }));
  checkWatchDiscovery(pages, urls, buildRobotsText('public',urls), errors);
  assert.deepEqual(errors,[
    {url:urls[0],error:'missing-watch-identity'},
    {url:urls[2],error:'duplicate-watch-identity',target:urls[1]},
  ]);
});

test('gallery discovery separates editorial links from menus, nofollow and tracking variants', () => {
  const film = origin + '/video/example-film';
  const markup = html.replace('</body>', `<nav><a href="/video/menu">From the menu</a></nav>
    <main>
      <a href="/video/private" rel="NOFOLLOW noreferrer">Hidden</a>
      <a href="/video/other?campaign=foo">Alternate</a>
      <a href="/video/example-film">Card</a>
      <a href="/video/example-film#details">Details</a>
    </main></body>`);
  const page = inspectPublicPage({url, status:200, headers:new Headers(), html:markup});
  assert.deepEqual(page.mainWatchLinks, [film]);
  assert.ok(page.links.includes(origin + '/video/menu'));
  assert.ok(!page.links.includes(origin + '/video/private'));
});

test('paths must start at the matching home and reach gallery cards without a language jump or an isolated cycle', () => {
  const film = origin + '/video/example-film';
  const paths = (list: string[]) => list.map(path => origin + path);
  const page = (path: string, links: string[], cards: string[] = []) => ({
    url:origin + path, links:paths(links), mainWatchLinks:paths(cards),
  });
  const pages = [
    page('/', ['/examples','/fr/galerie']), page('/examples', ['/examples?page=2']),
    page('/examples?page=2', ['/video/example-film'], ['/video/example-film']),
    page('/fr', ['/fr/modeles']), page('/fr/modeles', ['/fr/galerie']), page('/fr/galerie', ['/video/example-film']),
    page('/es', ['/es/galeria']), page('/es/galeria', ['/video/example-film'], ['/video/example-film']),
    page('/video/example-film', []),
  ];
  const errors: {url:string; error:string; locale?:string}[] = [];
  const result = checkInternalPaths(pages, [film], errors);
  assert.equal(result.en.directFromGallery, 1);
  assert.equal(result.es.directFromGallery, 1);
  assert.equal(result.fr.directFromGallery, 0);
  assert.deepEqual(errors, [{url:film, error:'no-direct-gallery-card', locale:'fr'}]);
  pages[5].mainWatchLinks = [film];
  const clean: unknown[] = [];
  checkInternalPaths(pages, [film], clean);
  assert.deepEqual(clean, []);
  pages[4].links = [];
  pages[5].links.push(pages[5].url);
  const broken: typeof errors = [];
  checkInternalPaths(pages, [film], broken);
  assert.ok(broken.some(x => x.url === pages[5].url && x.error === 'unreachable-from-home' && x.locale === 'fr'));
  assert.ok(broken.some(x => x.url === film && x.error === 'no-direct-gallery-card' && x.locale === 'fr'));
});
