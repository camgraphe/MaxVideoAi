import assert from 'node:assert/strict';
import {expect, type Locator, type Page} from '@playwright/test';
import {serveStudioPrivateMediaRequest, STUDIO_PRIVATE_MEDIA_HOST, STUDIO_PRIVATE_MEDIA_KEYS} from './studio-private-storage-fixture';

export async function installPlaybackOnlyShot(page: Page) {
  // The first private clip permits playback only. The second permits
  // pixel access. Both still require valid, scoped media signatures.
  await page.route(url=>url.host===STUDIO_PRIVATE_MEDIA_HOST && url.pathname==='/'+STUDIO_PRIVATE_MEDIA_KEYS.b,
    async route=>{
      const request=route.request();
      const response=await serveStudioPrivateMediaRequest({
        url:request.url(),method:request.method(),range:request.headers()['range']??null,
      });
      // Omitting this header makes Playwright add the request origin.
      response.headers['access-control-allow-origin']='https://another-origin.invalid';
      await route.fulfill(response);
    });
}

type Probe = {
  page: Page;
  origin: string;
  preview: string;
  requests: readonly string[];
  save: (name:string)=>Promise<void>;
  field: Locator;
  timeline: Locator;
  scrub: Locator;
  draftLink: Locator;
};

/** Starts on shot two at frame 61 and returns to the start, preserving selection. */
export async function checkTrialFrame({page, origin, preview, requests, save, field, timeline, scrub, draftLink}: Probe) {
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  // Attaching one decoded frame on mobile must preserve the draft, shot
  // and playhead, even if a failed import has to be retried.
  const capture=button('Attach this frame to your next message');
  const captured=page.getByRole('button',{name:/^Remove Image \d+$/});
  const uploadPath=origin+'/api/uploads/image';
  const capturedUploads:string[]=[];
  // WebKit's intercepted multipart request omits File contents. Check the
  // actual JPEG passed to fetch in all engines as well as the HTTP attempt.
  const probe=await page.evaluateHandle(path=>{
    const original=window.fetch;
    const files:File[]=[];
    window.fetch=(input,init)=>{
      const url=input instanceof Request?input.url:new URL(String(input),location.href).href;
      if(url===path && init?.body instanceof FormData){
        const file=init.body.get('file');
        if(file instanceof File)files.push(file);
      }
      return original.call(window,input,init);
    };
    return {original,files};
  },uploadPath);
  const postsBeforeCapture=requests.length;
  const writesAfterCapture=()=>requests.slice(postsBeforeCapture).filter(path=>!path.endsWith('/reference-previews'));
  await page.route(uploadPath,async route=>{
    capturedUploads.push(route.request().postDataBuffer()?.toString('latin1',0,300)??'');
    if(capturedUploads.length===1)return route.fulfill({status:503,json:{ok:false}});
    await route.fulfill({json:{ok:true,asset:{assetId:'ma_'+'f'.repeat(32),url:preview}}});
  });
  const stablePreview=async()=>{
    await expect(timeline.getByLabel('Film monitor',{exact:true})).toBeInViewport();
    await expect(scrub).toHaveValue('61');
    await expect(draftLink).toBeInViewport();
    await expect(field).toHaveValue('Keep my draft when the edit changes.');
    await expect(button('Play film')).toBeVisible();
    await expect(capture).toBeInViewport();
    assert.deepEqual(writesAfterCapture(),[],'a frame is only a reference until the message is sent');
  };
  const decoded=async (clip:'a'|'b',readable:boolean)=>{
    const video=timeline.locator('video[src*="pattern-'+clip+'.mp4"]');
    await expect.poll(()=>video.evaluate(node=>node instanceof HTMLVideoElement && ({
      decoded:node.readyState>=2 && !node.seeking && node.paused && node.videoWidth>0,
      readable:node.crossOrigin==='anonymous',
    })),{timeout:15000}).toEqual({decoded:true,readable});
  };
  await decoded('a',true);
  await capture.click();
  const retry=page.getByText(/^This import did not finish/);
  await expect(retry).toBeVisible();
  await save('07-retry-capture');
  await expect(captured).toHaveCount(0);
  await stablePreview();
  await capture.click();
  await expect(captured).toBeInViewport();
  await expect(retry).toHaveCount(0);
  await stablePreview();
  assert.equal(capturedUploads.length,2);
  for(const form of capturedUploads){
    assert.match(form,/filename="plan-[\d-]+\.jpg"\r\nContent-Type: image\/jpeg/i);
  }
  const photos=await probe.evaluate(async ({original,files})=>{
    window.fetch=original;
    return Promise.all(files.map(async file=>{
      const bytes=new Uint8Array(await file.arrayBuffer());
      const bitmap=await createImageBitmap(file);
      const size=[bitmap.width,bitmap.height];
      bitmap.close();
      return {type:file.type,size,magic:Array.from(bytes.subarray(0,3)),end:Array.from(bytes.subarray(-2))};
    }));
  });
  await probe.dispose();
  const jpeg={type:'image/jpeg',size:[960,540],magic:[255,216,255],end:[255,217]};
  assert.deepEqual(photos,[jpeg,jpeg]);
  await save('07-captured-frame');
  await captured.click();
  await stablePreview();
  await scrub.press('Home');
  await decoded('b',false);
  await capture.click();
  await expect(page.getByText('This frame is unavailable. Select the shot or attach a photo.',{exact:true})).toBeVisible();
  await save('07-protected-playback');
  await expect(button('Reload edit')).toHaveCount(0);
  await expect(captured).toHaveCount(0);
  await expect(field).toHaveValue('Keep my draft when the edit changes.');
  assert.equal(capturedUploads.length,2,'a display-only source must never be attached');
  assert.deepEqual(writesAfterCapture(),[]);
  await page.unroute(uploadPath);
}
