// Read the public site, without a database or credentials. Capture only
// published watch identities and the gallery's native pagination.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { fetchDocument, inspectPublicPage, parseSitemap } from './check-public-pages.mjs';

const origin = 'https://maxvideoai.com';
const output = 'frontend/config/gallery-public-links.json';
const gallery = /^\/(?:examples|fr\/galerie|es\/galeria)(?:\/[a-z0-9-]+)?$/;
const watchUrl = /^https:\/\/maxvideoai\.com\/video\/[a-z0-9]+(?:-[a-z0-9]+)*$/;

export async function readGalleryInventory(read = fetchDocument) {
  const end = Date.now() + 8 * 60_000;
  async function sitemap(name) {
    const { html, status } = await read(`${origin}/sitemap-${name}.xml`, end);
    if (status !== 200) throw new Error(`${name} returned ${status}`);
    const {kind,urls} = parseSitemap(html, origin);
    if (kind !== 'urlset' || new Set(urls).size !== urls.length) throw new Error(`Invalid ${name} sitemap`);
    return urls.sort();
  }
  const pages = await sitemap('video-pages');
  if (JSON.stringify(pages) !== JSON.stringify(await sitemap('video')) || !pages.every(url => watchUrl.test(url))) {
    throw new Error('Review the two video sitemap inventories before refreshing links.');
  }
  const pending = new Set(pages);
  for (const locale of ['en','fr','es']) {
    const paths = (await sitemap(locale)).filter(url => gallery.test(url.slice(origin.length)));
    if (!paths.length) throw new Error(`Missing ${locale} galleries`);
    for (const target of paths) pending.add(target);
  }

  const queue = [...pending];
  const watchSlugs = new Map(), pagination = [];
  for (let offset = 0; offset < queue.length;) {
    if (queue.length > 2000) throw new Error('Gallery inventory limit exceeded.');
    const batch = queue.slice(offset,offset+3);
    await Promise.all(batch.map(async url => {
      const page = inspectPublicPage({url,...await read(url,end)});
      if (page.errors.length) throw new Error(`${url} ${page.errors.join(', ')}`);
      if (watchUrl.test(url)) {
        const slug = url.slice(`${origin}/video/`.length);
        if (!page.watchId || !page.dates.upload || watchSlugs.has(page.watchId) || slug.length > 96) {
          throw new Error(`Missing or ambiguous watch identity at ${url}`);
        }
        watchSlugs.set(page.watchId, slug);
        return;
      }
      if (new URL(url).search) pagination.push(url.slice(origin.length));
      for (const next of page.pagination) {
        const target = new URL(next);
        if (pending.has(next) || !gallery.test(target.pathname) || !/^\?page=[1-9]\d{0,2}$/.test(target.search)) continue;
        pending.add(next);
        queue.push(next);
      }
    }));
    offset += batch.length;
  }
  return { watchSlugs: Object.fromEntries([...watchSlugs].sort(([a],[b]) => a < b ? -1 : 1)), pagination: pagination.sort() };
}

async function main() {
  const inventory = await readGalleryInventory();
  const content = JSON.stringify(inventory, null, 2) + '\n';
  if (process.argv.includes('--write')) writeFileSync(output, content);
  else if (readFileSync(output,'utf8') !== content) throw new Error('Run pnpm seo:gallery-links --write, review and refresh pnpm seo:discovery --write.');
  console.log(`${Object.keys(inventory.watchSlugs).length} public videos, ${inventory.pagination.length} indexable pagination links.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
