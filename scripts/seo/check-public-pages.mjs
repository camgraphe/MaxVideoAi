#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { inspectDates, sitemapDateAudit } from './public-date-audit.mjs';

const { buildRobotsText } = createRequire(import.meta.url)('../../frontend/lib/seo/robots-text.ts');

const ORIGIN = 'https://maxvideoai.com';
const PAGE_LIMIT = 2500;
const SITEMAP_LIMIT = 20;
const GALLERY = /^\/(?:examples|fr\/galerie|es\/galeria)(?:\/|$)/;

export function matchesPublicRobotsPolicy(text, watchCanonicals = []) {
  const normalize = value => value.split('\n').map(line => line.split('#')[0].trim()).filter(Boolean).join('\n');
  return normalize(text) === normalize(buildRobotsText('public', watchCanonicals));
}

// Network destinations always come from the public origin, never arbitrary hrefs.
export function publicUrl(value, origin = ORIGIN) {
  const url = new URL(value, origin);
  if (url.origin !== origin || url.username || url.password || url.hash) {
    throw new Error(`Non-public audit destination: ${value}`);
  }
  return url.href;
}

export function parseSitemap(xml, origin = ORIGIN, auditEntries) {
  const dom = new JSDOM(xml, {contentType:'application/xml'});
  try {
    const root = dom.window.document.documentElement;
    if (!['sitemapindex', 'urlset'].includes(root.localName)) throw new Error('Invalid sitemap document');
    const entries = [...root.children].map(entry => {
      const fields = name => [...entry.children].filter(node => node.localName === name);
      const loc = fields('loc');
      const revision = fields('lastmod');
      if (loc.length !== 1 || !loc[0].textContent.trim()) throw new Error('Expected one sitemap loc');
      if (revision.length > 1) throw new Error('Duplicate sitemap lastmod');
      return {
        url: publicUrl(loc[0].textContent.trim(), origin),
        lastmod: revision[0]?.textContent.trim(),
        publication: entry.getElementsByTagNameNS('*', 'publication_date')[0]?.textContent.trim(),
      };
    });
    if (!entries.length) throw new Error('Empty sitemap');
    if (auditEntries) auditEntries(root.localName, entries);
    return {kind:root.localName, urls:entries.map(entry => entry.url)};
  } finally { dom.window.close(); }
}

export function inspectPublicPage({url, status, headers, html}) {
  const dom = new JSDOM(html, {url});
  try {
    const document = dom.window.document;
    const errors = [];
    if (status !== 200) errors.push(`http-${status}`);
    const canonicals = [...document.querySelectorAll('link[rel~="canonical"]')].map(node => node.href);
    if (canonicals.length !== 1) errors.push('canonical-count');
    if (canonicals[0] !== url) errors.push('canonical-mismatch');
    const robots = [...document.querySelectorAll('meta[name]')]
      .filter(node => ['robots','googlebot'].includes(node.name.toLowerCase()))
      .map(node => node.content).concat(headers.get('x-robots-tag') || '');
    if (robots.some(value => /\b(noindex|none)\b/i.test(value))) errors.push('indexing-excluded');
    if (!document.title.trim()) errors.push('missing-title');
    if (document.querySelectorAll('h1').length !== 1) errors.push('h1-count');
    const languages = {};
    for (const node of document.querySelectorAll('link[hreflang]')) {
      if (Object.hasOwn(languages,node.hreflang)) errors.push('duplicate-hreflang');
      languages[node.hreflang] = node.href;
    }
    const schemas = [];
    let watchId;
    for (const node of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const schema = JSON.parse(node.textContent);
        schemas.push(schema);
        if (schema?.['@type'] === 'VideoObject' && schema.url === url && /^video-jsonld-[a-zA-Z0-9_-]+$/.test(node.id)) {
          watchId = node.id.slice('video-jsonld-'.length);
        }
      } catch { errors.push('invalid-jsonld'); }
    }
    const dates = inspectDates(document, schemas);
    const mainWatchLinks = new Set();
    const current = new URL(url);
    const gallery = GALLERY.test(current.pathname);
    const links = new Set();
    if (!robots.some(value => /\bnofollow\b/i.test(value))) {
      for (const node of document.querySelectorAll('a[href]')) {
        if (/\bnofollow\b/i.test(node.rel)) continue;
        let target;
        try { target = new URL(node.href); } catch { continue; }
        if (target.origin !== current.origin || target.username || target.password) continue;
        target.hash = '';
        links.add(target.href);
        if (gallery && !target.search && target.pathname.startsWith('/video/') && node.closest('main') && !node.closest('nav')) {
          mainWatchLinks.add(target.href);
        }
      }
    }
    // Only default gallery pagination is eligible here. Sort/filter URLs retain
    // their deliberate noindex policy and are covered by offline route tests.
    const pagination = [...links].filter(href => {
      const target = new URL(href);
      return /^\/(examples|fr\/galerie|es\/galeria)(\/[^/]+)?$/.test(target.pathname)
        && [...target.searchParams.keys()].length === 1
        && /^[2-9]\d*$|^1\d+$/.test(target.searchParams.get('page') || '');
    });
    return {url,status,canonical:canonicals[0],robots,languages,title:document.title,links:[...links],mainWatchLinks:[...mainWatchLinks],pagination,errors,dates,watchId};
  } finally { dom.window.close(); }
}

export function checkHreflang(pages) {
  const byUrl = new Map(pages.map(page => [page.url,page]));
  const errors = [];
  for (const page of pages) for (const [language,url] of Object.entries(page.languages || {})) {
    const target = byUrl.get(url);
    if (!target || target.canonical !== url
      || !Object.values(target.languages || {}).includes(page.url)
      || Object.entries(page.languages).some(([key,value]) => target.languages?.[key] !== value)) {
      errors.push({url:page.url,error:'nonreciprocal-hreflang',language,target:url});
    }
  }
  return errors;
}

export function checkWatchDiscovery(pages, watchCanonicals, robots, errors) {
  const sources = pages.filter(page => GALLERY.test(new URL(page.url).pathname));
  const links = new Set(sources.flatMap(page => page.links ?? []));
  const allowed = new Set(robots.split('\n').map(line => line.trim()));
  const byUrl = new Map(pages.map(page => [page.url,page]));
  const aliases = new Map();
  let direct = 0;
  for (const url of watchCanonicals) {
    const id = byUrl.get(url)?.watchId;
    if (links.has(url)) direct++;
    if (!id) {
      errors.push({url,error:'missing-watch-identity'});
    } else {
      const alias = `${ORIGIN}/video/${id}`;
      if (aliases.has(alias)) errors.push({url,error:'duplicate-watch-identity',target:aliases.get(alias)});
      else aliases.set(alias, url);
    }
    if (!allowed.has(`Allow: ${new URL(url).pathname}$`)) errors.push({url,error:'missing-training-watch-rule'});
  }
  // Compare only identifiers confirmed by a live, indexable VideoObject.
  // Never fetch or report raw job links, including their return parameters.
  const galleries = new Set(sources);
  for (const page of pages) {
    const targets = new Set();
    for (const href of page.links ?? []) {
      if (!href.startsWith(`${ORIGIN}/video/`)) continue;
      const path = href.split(/[?#]/, 1)[0];
      const canonical = aliases.get(path);
      if (canonical && canonical !== path) targets.add(canonical);
    }
    for (const target of targets) {
      errors.push(galleries.has(page)
        ? {url:target,error:'gallery-links-to-watch-alias'}
        : {url:page.url,error:'public-page-links-to-watch-alias',target});
    }
  }
  const pagination = sources.filter(({url}) => new URL(url).search);
  for (const {url} of pagination) {
    if (!allowed.has(`Allow: ${url.slice(ORIGIN.length)}$`)) errors.push({url,error:'missing-training-pagination-rule'});
  }
  return {watchPages:watchCanonicals.length,directFromGallery:direct,galleryPages:sources.length,pagination:pagination.length};
}

// Walk only documents already audited, without fetching arbitrary links. A
// watch page is shared by the three locales. No alternate tags or redirects
// can substitute for a direct, reachable card in the body of a gallery.
export function checkInternalPaths(pages, watchCanonicals, errors) {
  const inventory = new Map(pages.map(page => [page.url, page]));
  const watches = new Set(watchCanonicals);
  const localPages = {en: new Set(), fr: new Set(), es: new Set()};
  for (const url of inventory.keys()) {
    if (watches.has(url)) continue;
    const prefix = new URL(url).pathname.split('/')[1];
    localPages[prefix === 'fr' || prefix === 'es' ? prefix : 'en'].add(url);
  }
  const summary = {};
  for (const [locale, local] of Object.entries(localPages)) {
    const home = ORIGIN + (locale === 'en' ? '/' : '/' + locale);
    const seen = new Set(local.has(home) ? [home] : []);
    const cards = new Set();
    // Set iteration includes values appended during the traversal.
    for (const url of seen) {
      const page = inventory.get(url);
      if (!page) continue;
      for (const target of page.links ?? []) {
        if (local.has(target) || watches.has(target)) seen.add(target);
      }
      if (GALLERY.test(new URL(url).pathname)) {
        for (const target of page.mainWatchLinks ?? []) if (watches.has(target)) cards.add(target);
      }
    }
    const missing = [...local].filter(url => !seen.has(url));
    for (const url of missing) errors.push({url, error:'unreachable-from-home', locale});
    for (const url of watches) {
      if (!cards.has(url)) errors.push({url, error:'no-direct-gallery-card', locale});
    }
    summary[locale] = {pages:local.size, reachable:local.size - missing.length, directFromGallery:cards.size};
  }
  return summary;
}

export async function fetchDocument(url, deadline) {
  publicUrl(url);
  for (let attempt = 0; attempt < 3; attempt++) {
    if (Date.now() >= deadline) throw new Error('audit-deadline-exceeded');
    const response = await fetch(url, {
      redirect:'manual', signal:AbortSignal.timeout(Math.max(1,Math.min(30_000,deadline-Date.now()))),
      headers:{'user-agent':'MaxVideoAI-Public-SEO-Audit/1.0','accept':'text/html,application/xml'},
    });
    if ((response.status === 429 || response.status >= 500) && attempt < 2) {
      await response.body?.cancel();
      await new Promise(done => setTimeout(done, 1000 * (attempt + 1)));
      continue;
    }
    let size = 0;
    const chunks = [];
    for await (const chunk of response.body || []) {
      size += chunk.byteLength;
      if (size > 5_000_000) throw new Error('Document exceeds 5 MB audit limit');
      chunks.push(chunk);
    }
    return {status:response.status,headers:response.headers,html:Buffer.concat(chunks).toString('utf8')};
  }
}

export async function auditPublicPages({readDocument, timeLimitMs = 18 * 60_000} = {}) {
  const deadline = Date.now() + timeLimitMs;
  const checkDeadline = () => { if (Date.now() >= deadline) throw new Error('audit-deadline-exceeded'); };
  const read = async url => { checkDeadline(); return readDocument ? readDocument(url) : fetchDocument(url,deadline); };
  const report = {capturedAt:new Date().toISOString(),origin:ORIGIN,sitemaps:[],pages:[],errors:[]};
  const sitemapQueue = [`${ORIGIN}/sitemap.xml`];
  const pageQueue = new Set();
  const dates = sitemapDateAudit(report.errors);
  try {
    const robots = await read(`${ORIGIN}/robots.txt`);
    let watchCanonicals = [];
    for (const url of sitemapQueue) {
      if (sitemapQueue.length > SITEMAP_LIMIT) throw new Error('Sitemap audit limit exceeded');
      const response = await read(url);
      if (response.status !== 200) throw new Error(`Sitemap ${url}: HTTP ${response.status}`);
      let coverage;
      const sitemap = parseSitemap(response.html, ORIGIN, (kind, entries) => {
        coverage = dates.record(url, kind, entries);
      });
      report.sitemaps.push({url,count:sitemap.urls.length,...coverage});
      if (url === `${ORIGIN}/sitemap-video-pages.xml`) watchCanonicals = sitemap.urls;
      for (const entry of sitemap.urls) {
        if (sitemap.kind === 'sitemapindex') { if (!sitemapQueue.includes(entry)) sitemapQueue.push(entry); }
        else pageQueue.add(entry);
      }
    }
    report.robots = {status:robots.status,matchesSourcePolicy:matchesPublicRobotsPolicy(robots.html, watchCanonicals)};
    if (robots.status !== 200 || !report.robots.matchesSourcePolicy) {
      report.errors.push({url:`${ORIGIN}/robots.txt`,error:'public-robots-policy-drift'});
    }
    for (const path of ['/', '/examples', '/models', '/ai-video-engines']) {
      if (!pageQueue.has(ORIGIN + path)) throw new Error(`Missing primary sitemap route: ${path}`);
    }
    const pending = [...pageQueue];
    for (let offset = 0; offset < pending.length;) {
      checkDeadline();
      if (pending.length > PAGE_LIMIT) throw new Error('Public page audit limit exceeded');
      const batch = await Promise.all(pending.slice(offset,offset + 3).map(async url => {
        try { return inspectPublicPage({url,...await read(url)}); }
        catch (error) { return {url,errors:[String(error)]}; }
      }));
      for (const page of batch) {
        dates.checkPage(page);
        report.pages.push(page);
        report.errors.push(...page.errors.map(error => ({url:page.url,error})));
        // Follow only eligible native pagination and declared alternate documents.
        for (const target of [...(page.pagination || []),...Object.values(page.languages || {})]) {
          publicUrl(target);
          if (!pageQueue.has(target)) { pageQueue.add(target); pending.push(target); }
        }
      }
      if (offset % 60 === 0) console.log(`Public SEO: ${report.pages.length}/${pending.length}`);
      offset += batch.length;
    }
    report.errors.push(...checkHreflang(report.pages));
    if (watchCanonicals.length) {
      report.discovery = checkWatchDiscovery(report.pages, watchCanonicals, robots.html, report.errors);
    }
    // A missing document could make an entire downstream branch look orphaned.
    if (!report.errors.length) report.paths = checkInternalPaths(report.pages, watchCanonicals, report.errors);
  } catch (error) { report.errors.push({error:String(error)}); }
  report.completedAt = new Date().toISOString();
  return report;
}

async function main() {
  const output = resolve('.reports/public-seo/report.json');
  const report = await auditPublicPages();
  await mkdir(dirname(output),{recursive:true});
  await writeFile(output,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({pages:report.pages.length,errors:report.errors.length,report:output}));
  for (const error of report.errors.slice(0,30)) console.error(JSON.stringify(error));
  if (report.errors.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
