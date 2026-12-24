import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { sitemapReleaseHeaders } from '../frontend/server/sitemaps/release';
import { waitForPublishedSitemap } from '../scripts/indexnow-release.mjs';

const site = 'https://maxvideoai.com';
const sha = 'a'.repeat(40);
const previous = 'b'.repeat(40);
const maps = ['en', 'fr', 'es', 'models', 'video', 'video-pages'].map(key => `${site}/sitemap-${key}.xml`);
const xml = `<sitemapindex>${maps.map(url => `<sitemap><loc>${url}</loc></sitemap>`).join('')}</sitemapindex>`;
const response = (version: string, body = xml, status = 200) =>
  new Response(body, {
    status,
    headers: { 'Content-Type': 'application/xml; charset=UTF-8', ...sitemapReleaseHeaders(version) },
  });

test('the sitemap release marker is stable, opaque and omitted without a Git revision', () => {
  for (const invalid of ['', 'HEAD', 'main', 'a'.repeat(39), 'z'.repeat(40)]) {
    assert.deepEqual(sitemapReleaseHeaders(invalid), {});
  }
  const header = (id: string) => new Headers(sitemapReleaseHeaders(id)).get('x-sitemap-release');
  assert.ok(header(sha));
  assert.equal(header(sha)?.length, 64);
  assert.notEqual(header(sha), header(previous));
  assert.ok(!header(sha)?.includes(sha));
});

test('the sitemap route sets the release header only on a successful XML response', () => {
  const route = readFileSync('frontend/app/sitemap.xml/route.ts', 'utf8');
  assert.match(route, /status: 200,[\s\S]*?headers: \{[^}]*\.\.\.sitemapReleaseHeaders\(process\.env\.VERCEL_GIT_COMMIT_SHA\)/);
  assert.equal(route.match(/sitemapReleaseHeaders\(/g)?.length, 1);
});

test('IndexNow waits through an old release and transient failures until the public sitemap matches', async () => {
  const cases = [
    response(previous),
    response(''),
    new Error('timeout'),
    response(sha, xml, 503),
    new Response(xml, { headers: { 'Content-Type': 'text/html', ...sitemapReleaseHeaders(sha) } }),
    response(sha, '<html>Hold on</html>'),
    response(sha, xml.replace('sitemap-video-pages', 'sitemap-other')),
    response(sha),
  ];
  const reads: string[] = [];
  let waits = 0;
  await waitForPublishedSitemap({
    site, sha, sitemaps: maps, attempts: cases.length,
    request: async (url: string, options: RequestInit) => {
      reads.push(url);
      assert.equal(options.redirect, 'error');
      assert.ok(options.signal instanceof AbortSignal);
      const item = cases[reads.length - 1];
      if (item instanceof Error) throw item;
      return item;
    },
    pause: async () => { waits++; },
  });
  assert.deepEqual(reads, Array(cases.length).fill(site + '/sitemap.xml'));
  assert.equal(waits, cases.length - 1);
});

test('a later or missing release must never authorize the previous batch', async () => {
  let reads = 0;
  const opts = {
    site, sha, sitemaps: maps, attempts: 2,
    request: async () => { reads++; return response(previous); },
    pause: async () => {},
  };
  await assert.rejects(waitForPublishedSitemap(opts), /not published/i);
  assert.equal(reads, 2);
  for (const bad of ['', 'HEAD', 'x'.repeat(40)]) {
    await assert.rejects(waitForPublishedSitemap({ ...opts, sha: bad }), /Git/i);
  }
  assert.equal(reads, 2);
});

test('the existing GitHub push waits for the release before its first POST and preserves the exact batch', () => {
  const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const script = `
    const site = ${JSON.stringify(site)}, xml = ${JSON.stringify(xml)};
    const events = [];
    globalThis.fetch = async (url, opts = {}) => {
      if (opts.method === 'POST') {
        events.push(['post', url, JSON.parse(opts.body).url]);
        return new Response('{"ok":true}');
      }
      events.push(['read', url]);
      return new Response(xml, { headers: { 'content-type': 'application/xml', ...${JSON.stringify(sitemapReleaseHeaders(commit))} } });
    };
    await import('./scripts/indexnow-submit-changed.mjs');
    console.log(JSON.stringify(events));
  `;
  const env = {
    ...process.env,
    GITHUB_ACTIONS: 'true',
    GITHUB_EVENT_NAME: 'push',
    GITHUB_REF: 'refs/heads/main',
    GITHUB_SHA: commit,
    GITHUB_EVENT_BEFORE: commit,
    SITE: site,
    INDEXNOW_PROXY: '',
  };
  const exec = (dry: boolean) => spawnSync(process.execPath, ['--input-type=module', '--eval', script, '--', ...(dry ? ['--dry-run'] : [])],
    { encoding: 'utf8', env, timeout: 8000 });
  const dry = exec(true);
  assert.equal(dry.status, 0, dry.stderr);
  assert.equal(dry.stdout.trim().split('\n').at(-1), '[]');
  const expected = dry.stdout.split('\n').filter(line => line.startsWith(site));
  assert.deepEqual(expected.slice().sort(), [...maps, site + '/sitemap.xml'].sort());
  const run = exec(false);
  assert.equal(run.status, 0, run.stderr);
  const events = JSON.parse(run.stdout.trim().split('\n').at(-1)!);
  assert.deepEqual(events, [['read', site + '/sitemap.xml'], ...expected.map(url => ['post', site + '/api/indexnow', url])]);
});
