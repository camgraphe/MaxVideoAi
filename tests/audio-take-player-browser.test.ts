import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium, webkit, expect } from '@playwright/test';
import { startWorkspaceReferenceFixture } from './helpers/workspace-reference-browser-fixture';
import { audioTestSignal } from './helpers/audio-test-signal';

const source = `
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AudioTakePlayer } from './app/(core)/(workspace)/app/audio/_components/AudioTakePlayer.client';
import { audioCreationCopy } from './app/(core)/(workspace)/app/audio/_lib/audio-creation-copy';
function Fixture(){
 const [take,setTake]=useState('first');
 const peaks = take === 'first' ? Array.from({length:240},(_,i)=>i % 101) : take === 'invalid' ? [999] : undefined;
 return <main>
   {take === 'inline' || take === 'unknown'
    ? <AudioTakePlayer compact label="Second take" seconds={take === 'inline' ? 2 : undefined} locale="en" copy={audioCreationCopy('en')} source={'/'+take+'.wav'}/>
    : <AudioTakePlayer label="Alice" line="We meet in the morning." seconds={2} locale="en" copy={audioCreationCopy('en')} peaks={peaks} source={'/'+take+'.wav'}/> }
   {['first','legacy','invalid','broken','inline','unknown'].map(value=><button key={value} onClick={()=>setTake(value)}>{value}</button>)}
 </main>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);`;

test('measured player waits for Play, keeps a pending seek, loops and stops when the take changes', {timeout: 100_000}, async () => {
  const fixture = await startWorkspaceReferenceFixture({ source, config: {} });
  const bytes = audioTestSignal();
  try {
    for (const browserType of [chromium,webkit]) {
      const browser = await browserType.launch({headless:true});
      try {
        const page = await browser.newPage({ viewport: {width:320,height:680} });
        page.setDefaultTimeout(5500);
        const errors: string[] = [];
        const requests: string[] = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('**/*.wav', async route => {
          const path = new URL(route.request().url()).pathname;
          requests.push(path);
          if(path.endsWith('/broken.wav')) return route.fulfill({ status:404 });
          const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range || '');
          const start = range ? Number(range[1]) : 0;
          const end = range?.[2] ? Math.min(Number(range[2]),bytes.length - 1) : bytes.length - 1;
          const body = bytes.subarray(start, end + 1);
          await route.fulfill({ status: range ? 206 : 200, contentType:'audio/wav', body,
            headers:{ 'accept-ranges':'bytes','content-length':String(body.length),
              ...(range ? {'content-range':`bytes ${start}-${end}/${bytes.length}`} : {}) } });
        });
        await page.goto(fixture.url);
        const button = (name:string) => page.getByRole('button',{name,exact:true});
        const slider = page.getByRole('slider',{name:'Playback position'});
        const player = page.locator('audio');
        const wave = page.locator('svg[viewBox="0 0 720 100"]');
        await expect(slider).toBeVisible();
        await expect(player).toHaveAttribute('preload','none');
        assert.equal(await wave.count(),2);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
        assert.deepEqual(requests,[]);
        await slider.press('Home');
        for(let i=0;i<5;i++) await slider.press('PageUp');
        await expect(slider).toHaveAttribute('aria-valuetext','00:01');
        assert.deepEqual(requests,[], 'scrubbing before playback must not transfer the original');
        await button('Loop').click();
        await button('Playback volume').click();
        await button('Listen').click();
        await expect(button('Pause')).toBeVisible();
        await page.waitForFunction(()=>document.querySelector('audio')!.readyState >= 2);
        const sample = await player.evaluate(audio=>({time:audio.currentTime,loop:audio.loop,muted:audio.muted}));
        assert.ok(sample.time >= .97, `${browserType.name()} starts from selected point, got ${sample.time}`);
        assert.equal(sample.loop,true);
        assert.equal(sample.muted,true);
        await button('Pause').click();
        await button('Back to start').click();
        await expect(slider).toHaveAttribute('aria-valuetext','00:00');
        assert.equal(await player.evaluate(audio=>audio.paused && audio.currentTime===0),true);
        await button('Listen').click();
        await page.waitForFunction(()=>document.querySelector('audio')!.currentTime > .1);
        await player.evaluate(el=>{ (globalThis as any).firstTake=el; });
        await button('legacy').click();
        assert.equal(await page.evaluate(()=>(globalThis as any).firstTake.paused),true);
        await expect(slider).toHaveValue('0');
        await expect(button('Loop')).toHaveAttribute('aria-pressed','false');
        assert.equal(await wave.count(),0);
        assert.ok(requests.length && requests.every(path=>path==='/first.wav'));
        await page.setViewportSize({width:1280,height:840});
        await button('invalid').click();
        assert.equal(await wave.count(),0);
        await button('broken').click();
        await button('Listen').click();
        await expect(page.getByRole('status')).toBeVisible();
        await button('first').click();
        assert.equal(await page.getByRole('status').count(),0);
        await button('inline').click();
        await expect(button('Listen · Second take')).toBeVisible();
        await expect(page.locator('time')).toHaveText('00:02');
        await expect(player).toHaveAttribute('preload','none');
        assert.equal(requests.includes('/inline.wav'),false);
        await button('Listen · Second take').click();
        await expect(button('Pause · Second take')).toBeVisible();
        await page.waitForFunction(()=>document.querySelector('audio')!.readyState >= 2);
        await button('Pause · Second take').click();
        await button('unknown').click();
        assert.equal(await page.locator('time').count(),0, 'a missing measurement is never presented as zero');
        assert.equal(requests.includes('/unknown.wav'),false);
        await button('Listen · Second take').click();
        await expect(page.locator('time')).toContainText('00:02');
        assert.deepEqual(errors,[]);
      } finally { await browser.close(); }
    }
  } finally { await fixture.close(); }
});
