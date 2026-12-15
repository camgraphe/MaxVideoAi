import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import { build } from 'esbuild';

test('a review reopens the marked variant with fresh access and keeps corrections out of the media queue', { timeout: 60_000 }, async () => {
  const frontend = join(process.cwd(), 'frontend');
  const source = `
    import { useState } from 'react';
    import { createRoot } from 'react-dom/client';
    import { useReviewQuality } from './components/admin/moderation/ReviewQuality.client';
    import { ReviewHistory } from './components/admin/moderation/ReviewHistory.client';
    import { useQualityHistory } from './components/admin/moderation/useQualityHistory';
    function Fixture() {
      const quality = useReviewQuality();
      const history = useQualityHistory();
      const [show, setShow] = useState(false);
      return <main className="admin-workspace">
        <button onClick={()=>{
          for (const id of ['first', 'second']) quality.onMark(id, {
            mark: 'issue', reason: 'artifacts', model: 'Model', surface: 'image',
            cue: {kind: 'image', count: 2, index: 1},
          });
          setShow(true);
        }}>Bilan</button>
        {show && <ReviewHistory history={history} quality={quality} onClose={()=>setShow(false)}/>}
      </main>;
    }
    createRoot(document.getElementById('root')).render(<Fixture/>);
  `;
  const bundle = await build({
    absWorkingDir: frontend, bundle: true, format: 'iife', platform: 'browser', jsx: 'automatic',
    define: { 'process.env': '{"NODE_ENV":"production"}' }, write: false,
    stdin: { contents: source, loader: 'tsx', resolveDir: frontend }, tsconfig: join(frontend, 'tsconfig.json'),
    plugins: [{
      name: 'auth-transport',
      setup(b) {
        b.onResolve({ filter: /^@\/lib\/authFetch$/ }, () => ({ path: 'auth', namespace: 'test' }));
        b.onLoad({ filter: /.*/, namespace: 'test' }, () => ({ contents: 'export const authFetch=(...args)=>fetch(...args)' }));
      },
    }],
  });
  const css = await readFile(join(frontend, 'app/(core)/admin/moderation.css'), 'utf8');
  const browser = await chromium.launch({headless:true});
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(4500);
    const errors: string[] = [];
    const calls: string[] = [];
    let secondAvailable = false;
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const {pathname,searchParams} = new URL(route.request().url());
      if (pathname === '/') return route.fulfill({ contentType:'text/html', body:'<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/review.css"><div id="root"></div><script src="/test.js"></script>' });
      if (pathname === '/review.css') return route.fulfill({ contentType:'text/css', body:css });
      if (pathname === '/test.js') return route.fulfill({ contentType:'text/javascript', body:bundle.outputFiles[0].text });
      if (pathname.endsWith('.svg')) return route.fulfill({ contentType:'image/svg+xml', body:'<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"/>' });
      if (pathname !== '/api/admin/videos/pending') return route.abort();
      const id = searchParams.get('jobId');
      calls.push([route.request().method(),id,searchParams.get('surface'),searchParams.get('bucket'),searchParams.get('limit')].join(':'));
      return route.fulfill({json:{ok:true,surface:'image',videos:[{
        id:id==='second' && !secondAvailable ? 'other' : id,
        createdAt:'2026-03-16T08:00:00Z',status:'completed',engineLabel:'Model',prompt:'private-'+id,
        media:[{kind:'image',url:'/a.svg'},{kind:'image',url:'/b.svg'}],
      }]}});
    });
    await page.goto('http://127.0.0.1/');
    const button = (name:string) => page.getByRole('button',{name,exact:true});
    await button('Bilan').click();
    await button('Examiner · Artefacts · Model · Images').click();
    const photo = page.locator('.review-image img');
    await expect(photo).toHaveAttribute('src','http://127.0.0.1/b.svg');
    await expect(page.locator('.qa-replay')).toContainText('private-first');
    await button('Réussi').click();
    await button('Résultat suivant').click();
    await expect(page.getByRole('alert')).toContainText('indisponible');
    assert.equal(await photo.count(),0);
    assert.doesNotMatch(await page.locator('main').innerText(),/private/);
    secondAvailable = true;
    await button('Réessayer').click();
    await expect(page.locator('.qa-replay')).toContainText('private-second');
    await button('Résultat précédent').click();
    await expect(button('Réussi')).toHaveAttribute('aria-pressed','true');
    await button('Retour au bilan').click();
    await expect(button('Examiner · Réussis · Model · Images')).toContainText('50');
    await expect(button('Examiner · À revoir · Model · Images')).toHaveText('1');
    await button('Conserver ce bilan').click();
    await button('Bilan conservé').waitFor();
    const stored = await page.evaluate(()=>JSON.stringify(localStorage));
    assert.doesNotMatch(stored,/first|second|cue|private|\.svg/);
    await page.getByRole('button',{name:/Historique/}).click();
    await expect(page.locator('.qa-table')).toContainText('Artefacts');
    assert.equal(await page.locator('.qa-inspect').count(),0);
    assert.deepEqual(calls, ['first','second','second','first'].map(id=>'GET:'+id+':image:all:1'));
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
});
