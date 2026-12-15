import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import tailwindConfig from '../frontend/tailwind.config';

const frontend = join(process.cwd(), 'frontend');
const requireFrontend = createRequire(join(frontend, 'package.json'));
const toolLabels = ['Upscale', 'Background removal', 'Character', 'Storyboard', 'Angle', 'Restore video', 'Denoise', 'Fix blur', 'Smooth motion', 'Subtitles', 'Lip Sync', 'Product Photo Editor', 'Product Video Editor', 'Fix Video Focus', 'Motion Transfer'];
const toolIds = ['upscale', 'background-removal', 'character', 'storyboard', 'angle', 'restore-video', 'denoise', 'fix-blur', 'smooth-motion', 'subtitles', 'lip-sync', 'product-photo-editor', 'product-video-editor', 'video-focus-fix', 'motion-transfer'];

function fixtureAudio() {
  const wav = Buffer.alloc(16044);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  for (let i = 0; i < 8000; i++) wav.writeInt16LE(Math.round(600 * Math.sin(i / 8000 * 440 * Math.PI * 2)), 44 + i*2);
  return wav;
}

test('moderation exposes each tool through one collapsible control without losing the active filter', { timeout: 120_000 }, async () => {
  const source = `
    import React, { useState } from 'react';
    import { createRoot } from 'react-dom/client';
    import { ModerationTableHeader } from './components/admin/moderation/ModerationTableHeader';
    import { ReviewViewer } from './components/admin/moderation/ReviewViewer.client';
    import { ModerationPlaylistControls } from './components/admin/moderation/ModerationPlaylistControls';
    function Placement() {
      const [action, setAction] = useState('untouched');
      const [error, setError] = useState('Indisponible');
      const options = [
        {id:'catalogue', name:'Galerie principale', slug:'examples', supportsCuration:true},
        {id:'list', name:'Collection', slug:'list'},
        ...Array.from({length:10},(_,i)=>({id:String(i), name:'Essai '+i,slug:'demo-'+i})),
      ];
      return <main className="admin-workspace">
        <ModerationPlaylistControls assignedPlaylists={[]} video={{id:'a & b',isPublishedOnSite:true}}
          orderedPlaylists={options} isLoadingPlaylists={false}
          fetchError={error} onRetry={()=>setError(null)}
          onAssign={(video,id,where)=>setAction(id+' '+where)} onRemove={()=>setAction('removed')}/>
        <output aria-label="Placement">{action}</output>
      </main>;
    }
    function Viewer() {
      const [id, setId] = useState('a');
      const items = [
        { id:'a', engineLabel:'Image', media: [{kind:'image', url:'/a.svg'}, {kind:'image', url:'/b.svg'}] },
        { id:'b', engineLabel:'Audio', audioUrl:'/sound.wav' },
        { id:'c', engineLabel:'Audio suivant', audioUrl:'/sound.wav' },
      ];
      return <main className="admin-workspace p-4">
        <ReviewViewer surface={id === 'a' ? 'image' : 'audio'} items={items} video={items.find(item=>item.id===id)} onSelect={setId} />
      </main>;
    }
    function Fixture() {
      const [surface, setSurface] = useState('video');
      const [bucket, setBucket] = useState('not-published');
      const [loading, setLoading] = useState(false);
      return <main className="admin-workspace p-4">
        <ModerationTableHeader embedded bucket={bucket} surface={surface} isLoadingBucket={loading} viewMode="wall"
          stats={{total: 1, publishedCount: 0, legacyMismatchCount: 0, notPublishedCount: 1, seoWatchCount: 0}}
          onSetViewMode={() => {}} onLoadBucket={(nextBucket, options) => {setBucket(nextBucket); if(options?.surface) setSurface(options.surface);}}
        />
        <output aria-label="Current filter">{surface}:{bucket}</output>
        <button onClick={() => setLoading(value => !value)}>Toggle loading</button>
      </main>;
    }
    createRoot(document.getElementById('root')).render(location.search === '?placement' ? <Placement/> : location.search ? <Viewer/> : <Fixture />);
  `;
  const bundle = await build({
    absWorkingDir: frontend, bundle: true, format: 'iife', platform: 'browser', jsx: 'automatic',
    define: { 'process.env': '{"NODE_ENV":"production"}' }, write: false,
    stdin: { contents: source, loader: 'tsx', resolveDir: frontend }, tsconfig: join(frontend, 'tsconfig.json'),
  });
  const styles = await Promise.all([
    readFile(join(frontend, 'app/globals.css'), 'utf8'),
    readFile(join(frontend, 'app/(core)/admin/moderation.css'), 'utf8'),
    readFile(join(frontend, 'src/styles/tokens.css'), 'utf8'),
    readFile(join(frontend, 'components/admin-system/shell/admin-workspace.css'), 'utf8'),
  ]);
  const css = await requireFrontend('postcss')([requireFrontend('tailwindcss')({ ...tailwindConfig,
    content: [...tailwindConfig.content.map((pattern: string) => join(frontend, pattern)), { raw: source, extension: 'tsx' }],
  })]).process(styles.join('\n').replace(/@(import|config)[^;]+;/g, ''), { from: join(frontend, 'app/globals.css') });
  const server = createServer((request, response) => {
    if (request.url?.startsWith('/api/admin/videos/pending?') && request.url.includes('report=models')) {
      response.setHeader('Content-Type', 'application/json');
      response.end(JSON.stringify({ok:true, rows:[{
        engineId:'sample', label:'Example', total:9, completed:7, failed:2, canceled:0, latestFailure:'failed & sample',
      }]}));
      return;
    }
    if (request.url === '/sound.wav') {
      response.setHeader('Content-Type', 'audio/wav');
      response.end(fixtureAudio());
      return;
    }
    if (request.url?.endsWith('.svg')) {
      response.setHeader('Content-Type','image/svg+xml');
      response.end(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="${request.url === '/a.svg' ? '#375977' : '#008676'}"/></svg>`);
      return;
    }
    const isScript = request.url === '/fixture.js';
    const isCss = request.url === '/fixture.css';
    response.setHeader('Content-Type', isScript ? 'text/javascript' : isCss ? 'text/css' : 'text/html');
    response.end(isScript ? bundle.outputFiles[0].text : isCss ? css.css : '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fixture.css"><div id="root"></div><script src="/fixture.js"></script>');
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    for (const width of [320, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`http://127.0.0.1:${address.port}`);
      const tools = page.getByRole('button', { name: 'Outils', exact: true });
      await tools.waitFor({ timeout: 3000 }).catch(error => { throw new Error(`${error.message}; page errors: ${pageErrors.join('; ')}`); });
      assert.equal(await tools.getAttribute('aria-expanded'), 'false');
      assert.equal(await page.getByRole('button', { name: 'Character', exact: true }).count(), 0);
      await tools.focus();
      await page.keyboard.press('Enter');
      assert.equal(await tools.getAttribute('aria-expanded'), 'true');
      for (let index = 0; index < toolLabels.length; index++) {
        await page.getByRole('button', { name: toolLabels[index], exact: true }).click();
        assert.equal(await page.getByLabel('Current filter').textContent(), `${toolIds[index]}:not-published`);
      }
      await page.getByRole('button', { name: 'Tout', exact: true }).click();
      assert.equal(await page.getByLabel('Current filter').textContent(), 'motion-transfer:all');
      await tools.click();
      assert.equal(await tools.getAttribute('aria-expanded'), 'false');
      assert.equal(await page.getByRole('button', { name: 'Motion Transfer', exact: true }).count(), 0);
      assert.match(await page.locator('header').innerText(), /Motion Transfer/);
      await tools.click();
      await page.getByRole('button', { name: 'Toggle loading' }).click();
      assert.equal(await page.getByRole('button', { name: 'Upscale', exact: true }).isDisabled(), true);
      await page.getByRole('button', { name: 'Toggle loading' }).click();
      await page.getByRole('button', { name: 'Vidéos', exact: true }).click();
      assert.equal(await page.getByLabel('Current filter').textContent(), 'video:all');
      assert.equal(await tools.getAttribute('aria-expanded'), 'false');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `no overflow at ${width}px`);
      if (process.env.MODERATION_EVIDENCE_DIR) {
        await mkdir(process.env.MODERATION_EVIDENCE_DIR, { recursive: true });
        await tools.click();
        await page.getByRole('button', { name: 'Upscale', exact: true }).click();
        await page.locator('header').screenshot({ path: join(process.env.MODERATION_EVIDENCE_DIR, `tools-${width}.png`) });
        await tools.click();
        await page.locator('header').screenshot({ path: join(process.env.MODERATION_EVIDENCE_DIR, `collapsed-${width}.png`) });
      }
    }
    await page.goto(`http://127.0.0.1:${address.port}`);
    await page.getByRole('button', {name:'Bilan par modèle'}).click({ timeout: 5000 });
    const incident = page.getByTitle('Ouvrir l’échec le plus récent');
    await incident.waitFor({ timeout: 5000 });
    assert.equal(await incident.getAttribute('target'), '_blank', 'opening an incident must preserve the temporary review');
    assert.equal(await incident.getAttribute('rel'), 'noopener');
    assert.equal(new URL(await incident.getAttribute('href') ?? '', page.url()).searchParams.get('jobId'), 'failed & sample');
    for (const width of [320, 1028, 1440]) {
      await page.setViewportSize({ width, height: 840 });
      await page.goto(`http://127.0.0.1:${address.port}/?viewer`);
      const firstImage = await page.locator('.review-stage img').elementHandle({ timeout: 5000 });
      await firstImage.evaluate(img => {
        const observer = new MutationObserver(() => { img.setAttribute('data-src-changed', 'true'); });
        observer.observe(img, { attributes: true, attributeFilter: ['src'] });
      });
      await page.getByLabel('Épingler cette image pour comparer').click({ timeout: 5000 });
      await page.getByLabel('Variante 2 sur 2').click();
      assert.equal(await page.locator('.review-stage img').count(), 2);
      assert.equal(await firstImage.evaluate(img => img === document.querySelector('.review-stage img')), true,
        'the pinned picture must remain mounted when switching to side-by-side comparison');
      await page.getByLabel('Agrandir', { exact: true }).click();
      assert.equal(await page.getByText('150 %', {exact: true}).count(), 1);
      await page.getByLabel('Grand aperçu', { exact: true }).click();
      await page.getByRole('dialog').waitFor();
      const panels = page.locator('.review-image');
      const positions = () => panels.evaluateAll(nodes => nodes.map(node => ({
        x: node.scrollLeft, y: node.scrollTop, maxX: node.scrollWidth - node.clientWidth,
        maxY: node.scrollHeight - node.clientHeight, width: node.clientWidth,
      })));
      await page.waitForFunction(() => Array.from(document.querySelectorAll('.review-image')).every(el =>
        el.scrollWidth > el.clientWidth && Math.abs(2 * el.scrollLeft - el.scrollWidth + el.clientWidth) <= 2),
        undefined, {timeout: 3000});
      const box = await panels.first().boundingBox();
      assert.ok(box);
      const centerX = box.x + box.width / 2;
      const centerY = box.y + box.height / 2;
      await page.mouse.move(centerX, centerY);
      await page.mouse.down();
      await page.mouse.move(centerX - 28, centerY, { steps: 5 });
      await page.mouse.up();
      await page.waitForFunction(() => {
        const [a, b] = Array.from(document.querySelectorAll('.review-image'));
        return a.scrollLeft > (a.scrollWidth - a.clientWidth)/2 + 22 && Math.abs(a.scrollLeft - b.scrollLeft) < 2;
      }, undefined, { timeout: 3000 });
      await page.keyboard.press('=');
      assert.equal(await page.getByText('200 %',{exact:true}).count(),1);
      const magnified = await positions();
      assert.ok(magnified[0].x > magnified[0].maxX / 2);
      assert.ok(Math.abs(magnified[0].x - magnified[1].x) <= 1);
      await page.keyboard.press('0');
      assert.ok((await positions()).every(item=>item.x === 0 && item.y === 0 && item.maxX === 0 && item.maxY === 0));
      await panels.first().dblclick({position:{x:box.width*.65,y:box.height/2}});
      const focused = await positions();
      assert.ok(focused.every(item=>Math.abs(item.x - item.width * .8) <= 2), 'double-click centers the chosen detail');
      await page.keyboard.press('Escape');
      assert.equal(await page.getByRole('dialog').count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      assert.equal(await firstImage.getAttribute('data-src-changed'), null,
        'keep the signed source intact while zooming and comparing a full-resolution image');
      const secondImage = await page.locator('.review-stage img').nth(1).elementHandle();
      await page.getByLabel('Arrêter la comparaison').click();
      assert.equal(await page.locator('.review-stage img').count(), 1);
      assert.equal(await secondImage.evaluate(img => img === document.querySelector('.review-stage img')), true,
        'the current picture must remain mounted when the reference is released');
      await page.keyboard.press('ArrowRight');
      const audio = page.locator('audio');
      await audio.waitFor({ timeout: 4000 });
      assert.equal(await audio.evaluate((el: HTMLAudioElement) => el.paused && el.controls), true);
      const wave=page.getByRole('slider',{name:'Se déplacer dans la forme d’onde'});
      assert.equal(await wave.count(),0,'no waveform is requested by default');
      await page.getByRole('button',{name:'Forme d’onde'}).click();
      await wave.waitFor({timeout:5000});
      assert.equal(await page.locator('.qa-wave rect').count(),160);
      await wave.focus();
      await wave.press('ArrowRight');
      await page.waitForFunction(()=>document.querySelector('audio')!.currentTime>.05,undefined,{timeout:2500});
      assert.equal(await audio.evaluate((el:HTMLAudioElement)=>el.paused),true,'seeking must not start playback');
      await page.getByText('En boucle').click();
      await audio.evaluate(async (el: HTMLAudioElement) => { el.muted = true; await el.play(); });
      await page.waitForFunction(() => document.querySelector('audio')!.currentTime > .1, undefined, {timeout: 3000});
      assert.equal(await audio.evaluate((el: HTMLAudioElement) => el.loop && el.duration === 1), true);
      await page.getByLabel('Vitesse de lecture').selectOption('1.5');
      await page.getByRole('button', { name: 'Enchaîner' }).click();
      assert.equal(await audio.evaluate((el: HTMLAudioElement) => el.loop), false);
      await page.getByLabel('Écouter · Audio suivant').waitFor({ timeout: 5000 });
      await page.waitForFunction(() => document.querySelector('audio')!.currentTime > .1, undefined, {timeout: 3000});
      assert.equal(await audio.evaluate((el: HTMLAudioElement) => el.playbackRate), 1.5);
      assert.equal(await audio.evaluate((el: HTMLAudioElement) => el.muted), true);
      await page.getByLabel('Création précédente').click();
      assert.equal(await audio.evaluate((el: HTMLAudioElement) => el.paused), true);
      await page.getByLabel('Création précédente').click();
      assert.equal(await audio.count(), 0, 'leaving the selected item disposes of its player');
    }
    await page.goto(`http://127.0.0.1:${address.port}/?placement`);
    await page.getByRole('button', {name:'Réessayer'}).click({ timeout: 5000 });
    const filter = page.getByLabel('Filtrer les pages');
    const result = page.getByLabel('Placement', { exact:true });
    await filter.fill('principale');
    const editor = page.getByRole('link',{name:'Choisir l’emplacement'});
    const url = new URL(await editor.getAttribute('href') ?? '', page.url());
    assert.equal(url.pathname, '/admin/playlists');
    assert.equal(url.searchParams.get('playlistId'), 'catalogue');
    assert.equal(url.searchParams.get('videoId'), 'a & b');
    assert.equal(await editor.getAttribute('target'), '_blank');
    await filter.fill('collect');
    assert.equal(await result.textContent(), 'untouched');
    page.once('dialog', dialog=>dialog.dismiss());
    await page.getByRole('button',{name:'Au début'}).click();
    assert.equal(await result.textContent(), 'untouched');
    for (const [label, expected] of [['Au début','list first'],['À la fin','list last']]) {
      page.once('dialog', dialog=>dialog.accept());
      await page.getByRole('button',{name:label}).click();
      assert.equal(await result.textContent(), expected);
    }
    assert.deepEqual(pageErrors, []);
  } finally {
    await browser.close();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
