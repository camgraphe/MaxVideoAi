import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {expect} from '@playwright/test';
import {startStudioConnectedBrowserFixture} from './helpers/studio-connected-browser-fixture';
import {serveStudioPrivateMediaRequest,STUDIO_PRIVATE_MEDIA_HOST,STUDIO_PRIVATE_MEDIA_KEYS} from './helpers/studio-private-storage-fixture';
import {startStudioTrialFixture,offlineStudioResponse,trialAuxiliary,trialImages,trialAudio,trialVoice,trialSound} from './helpers/studio-trial-fixture';
import {answerTrialRequest} from './helpers/studio-trial-replies';
import {finalWords,installSpeechFixture} from './helpers/browser-speech-recognition';

test('Studio trial joins the native chat and persisted timeline on desktop and phone',{timeout:260000},async()=>{
  const fixture=await startStudioTrialFixture();
  const {runtime,session,projectId,run,close}=fixture;
  const proof=process.env.STUDIO_PROOF_DIRECTORY;
  const engine=process.env.STUDIO_BROWSER_ENGINE || 'chromium';
  assert.ok(engine==='chromium'||engine==='webkit'||engine==='firefox');
  let browser:Awaited<ReturnType<typeof startStudioConnectedBrowserFixture<typeof session>>>|undefined;
  try {
    browser=await startStudioConnectedBrowserFixture({runtime,browserName:engine});
    const {page,context}=await browser.newContext(session,{viewport:{width:1440,height:900},locale:'en-US',reducedMotion:'reduce'});
    const errors:string[]=[];
    const requests:string[]=[];
    await installSpeechFixture(page);
    for(const [path,json] of trialAuxiliary)await page.route(runtime.browserOrigin+path,route=>route.fulfill({json}));
    for(const media of [...trialImages,...trialAudio])await page.route(media.url,route=>route.fulfill({path:'frontend/public/'+media.file}));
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
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',req=>{if(req.method()==='POST'&&req.url().includes('/api/studio/'))requests.push(new URL(req.url()).pathname);});
    const button=(name:string)=>page.getByRole('button',{name,exact:true});
    const project='/app/studio/conversation/'+projectId;
    const api='/api/studio/projects/'+projectId;
    const save=async(name:string)=>{
      if(!proof)return;
      await mkdir(proof,{recursive:true});
      await page.screenshot({path:join(proof,name+'.png'),animations:'disabled'});
    };
    const field=page.getByRole('textbox',{name:'Message Milo',exact:true});
    const timeline=page.getByLabel('Film timeline',{exact:true});
    const returnTab=button('View edit for this project');
    const log=page.locator('#milo-conversation [role="log"]');
    const selector=button('Milo settings and credits');
    const choices=page.getByRole('group',{name:'Assistant model',exact:true});
    const checkHeader=async (level:string)=>{
      await expect(selector).toHaveCount(1);
      await expect(selector).toContainText(level);
      await expect(selector).toBeInViewport({ratio:0.99});
      await expect(button('Projects')).toBeInViewport({ratio:0.99});
      await expect(page.getByRole('group',{name:'Milo mode',exact:true})).toHaveCount(0);
      const [milo,projects,prompt]=await Promise.all([selector.boundingBox(),button('Projects').boundingBox(),field.boundingBox()]);
      assert.ok(milo&&projects&&prompt&&milo.x+milo.width<=projects.x&&Math.abs(milo.y-projects.y)<6&&
        milo.y+milo.height<=prompt.y,'Milo stays in the project header above the message');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
    };
    const checkQuiet=async()=>{
      await expect(timeline).not.toBeVisible();
      await expect(timeline.locator('[data-timeline-item], video, audio')).toHaveCount(0);
      await expect(button('Show edit')).toHaveCount(0);
      await expect(page.locator('#milo-conversation form [aria-controls="milo-edit"]')).toHaveCount(0);
      await expect(page.locator('#milo-conversation video')).toHaveCount(0);
      await expect(button('Tools')).toBeInViewport();
    };
    const openEdit=async()=>{
      await button('Tools').click();
      const show=button('Show edit');
      await expect(show).toBeInViewport({ratio:0.96});
      await show.click();
      await expect(button('Hide edit')).toBeInViewport();
    };
    const useMode=async(level:string)=>{
      await selector.click();
      await choices.getByRole('button',{name:level,exact:true}).click();
      await button('Continue with '+level).click();
      await expect(selector).toBeFocused();
      await checkHeader(level);
    };
    const read=async()=> {
      const result=await context.request.get(runtime.browserOrigin+api+'/conversation-timeline');
      assert.equal(result.status(),200);
      return (await result.json()).result.data;
    };
    const revision=async()=>Number(await timeline.getAttribute('data-revision'));
    const saved=async(before:number)=>expect.poll(revision,{timeout:25000}).toBeGreaterThan(before);
    try {
      // This test starts Next from a fresh archive. Compile the real allowance
      // endpoint first, so local compilation doesn't use the client's 20 s network budget.
      const allowance=await context.request.get(runtime.browserOrigin+'/api/studio/assistance',{timeout:90000});
      assert.equal(allowance.status(),200);
      await page.goto(runtime.browserOrigin+project,{timeout:90000,waitUntil:'domcontentloaded'});
      await expect(button('Tools')).toBeVisible({timeout:60000});
      await expect(timeline).toHaveAttribute('data-revision',/^\d+$/,{timeout:60000});
      await expect(button('Send to Milo')).toBeVisible();
      if(await button('Reject all').isVisible())await button('Reject all').click();
      await expect(button('Review the edit')).toHaveCount(0);
      await expect(returnTab).toHaveCount(0);
      await expect(page.getByText('Animate this photo.',{exact:false}).first()).toBeVisible();
      await checkHeader('Max');
      await checkQuiet();
      await save('01-home');
      // A suggestion is an editable draft. Browsing, keyboard activation and closing
      // the dialog must never submit a message or start a generation.
      const ideas=page.getByRole('region',{name:'Prompt ideas',exact:true});
      const visibleIdeas=ideas.locator('button[data-idea]:visible');
      const checkIllustrations=async(cards:typeof visibleIdeas)=>{
        const issues=await cards.evaluateAll(elements=>elements.flatMap(card=>{
          const art=card.querySelector('span[aria-hidden="true"]');
          const copy=art?.nextElementSibling;
          if(!art||!copy||getComputedStyle(art).backgroundImage==='none')return ['missing artwork'];
          const a=art.getBoundingClientRect(),t=copy.getBoundingClientRect(),b=card.getBoundingClientRect();
          const inFrame=a.width>0&&a.height>0&&a.left>=b.left&&a.right<=b.right&&a.top>=b.top&&a.bottom<=b.bottom;
          const separate=a.right<=t.left||t.right<=a.left||a.bottom<=t.top||t.bottom<=a.top;
          return inFrame&&separate?[]:[card.getAttribute('data-idea')];
        }));
        assert.deepEqual(issues,[],'Each photo must stay inside the card and clear of the prompt');
      };
      const beforeIdeas=requests.length;
      await expect(visibleIdeas).toHaveCount(3);
      await checkIllustrations(visibleIdeas);
      await expect(button('Resume suggestions')).toBeVisible();
      await button('Previous ideas').click();
      await expect(button('Write a storyboard for my idea.')).toBeVisible();
      await button('Next ideas').click();
      await expect(button('Animate this photo.')).toBeVisible();
      await button('See all').click();
      const gallery=page.getByRole('dialog',{name:'Prompt ideas'});
      const choicesInDialog=gallery.locator('button[data-idea]');
      await expect(choicesInDialog).toHaveCount(12);
      await checkIllustrations(choicesInDialog);
      const positions=await choicesInDialog.evaluateAll(cards=>cards.map(card=>{
        const art=card.querySelector('span[aria-hidden="true"]');
        if(!art)return '';
        return getComputedStyle(art).backgroundPosition;
      }));
      assert.ok(!positions.includes(''));
      assert.equal(new Set(positions).size,12,'Every visible prompt has a different illustration');
      await page.keyboard.press('Escape');
      await expect(button('See all')).toBeFocused();
      await page.setViewportSize({width:320,height:568});
      await expect(visibleIdeas).toHaveCount(3);
      await checkIllustrations(visibleIdeas);
      await expect(visibleIdeas.last()).toBeInViewport({ratio:0.98});
      await checkHeader('Max');
      await save('01-small-ideas');
      await button('Animate this photo.').press('Enter');
      await expect(field).toBeFocused();
      await expect(field).toHaveValue('Animate this photo.');
      await expect(ideas).toHaveCount(0);
      await page.setViewportSize({width:1440,height:900});
      assert.equal(requests.length,beforeIdeas);
      await field.fill('Keep this idea while I choose Milo');
      const beforeOpen=requests.length;
      await selector.click();
      await expect(choices.getByRole('button')).toHaveCount(3);
      await choices.getByRole('button',{name:'Lite',exact:true}).click();
      await button('Close assistance').click();
      await expect(selector).toBeFocused();
      await checkHeader('Max');
      assert.equal(requests.length,beforeOpen,'Opening and browsing the available modes does not submit a choice');
      await useMode('Standard');
      await page.setViewportSize({width:320,height:680});
      await checkHeader('Standard');
      await save('01-small-header');
      await page.setViewportSize({width:390,height:844});
      await useMode('Lite');
      await useMode('Max');
      await expect(field).toHaveValue('Keep this idea while I choose Milo');
      assert.deepEqual(requests.slice(beforeOpen),Array(3).fill('/api/studio/assistance'));
      await field.fill('');
      await page.setViewportSize({width:1440,height:900});
      await button('Next ideas').click();
      await button('See all').click();
      await expect(gallery).toBeVisible();
      await save('01-all-ideas');
      await gallery.getByText('How much would a 3-minute video cost?',{exact:false}).click();
      await expect(field).toHaveValue('How much would a 3-minute video cost?');
      await expect(field).toBeFocused();
      await expect(gallery).toHaveCount(0);
      assert.deepEqual(requests.slice(beforeOpen),Array(3).fill('/api/studio/assistance'));
      await field.fill('a red boat');
      await button('Tools').click();
      await button('Create an image').click();
      await expect(field).toHaveValue('Create an image of a red boat');
      await expect(page).toHaveURL(runtime.browserOrigin+project);
      await field.fill('');
      const initial=await revision();
      const library=page.getByRole('dialog',{name:'MaxVideoAI library',exact:true});
      await button('Open library').click();
      const image=library.getByRole('row',{name:'Montre',exact:true});
      await expect(image).toBeVisible({timeout:30000});
      await image.locator('label.compact-media-check').click();
      await button('Add to conversation').click();
      // This disposable synthetic test owner has no recorded rights yet.
      const rights=page.getByRole('dialog',{name:'Using references'});
      await rights.getByRole('button',{name:'Agree and continue'}).click({timeout:30000});
      await expect(button('Remove Image 1')).toBeVisible({timeout:30000});
      assert.equal((await read()).revision,initial,'a reference must not insert a new shot');
      await checkQuiet();
      await expect(button('Review the edit')).toHaveCount(0);
      await expect(returnTab).toHaveCount(0);
      await save('01-reference');
      await button('Remove Image 1').click();
      await page.setViewportSize({width:390,height:844});
      await checkQuiet();
      await save('02-home-mobile');
      await openEdit();
      await expect(timeline.locator('[data-timeline-item]').first()).toBeInViewport();
      await expect(button('Add library media to film')).toHaveCount(0);
      await expect(button('Show edit')).toHaveCount(0);
      await expect(timeline.getByRole('button',{name:'Hide edit',exact:true})).toBeInViewport();
      await save('03-mobile-timeline');
      const clips=timeline.locator('[data-timeline-item]');
      // Put the caret in the message in the same frame as the collapse.
      // No deferred focus may jump back to the toggle on the next paint.
      await button('Hide edit').evaluate(async element=>{
        (element as HTMLButtonElement).click();
        document.querySelector<HTMLTextAreaElement>('#milo-conversation textarea')!.focus();
        await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
      });
      await expect(field).toBeFocused();
      await field.fill('Keep this draft');
      await openEdit();
      await clips.nth(1).getByRole('button').first().click();
      await expect(field).toBeInViewport({ratio:0.98});
      await expect(button('Hide edit')).toBeVisible();
      await expect(clips.nth(1).getByRole('button').first()).toHaveAttribute('aria-pressed','true');
      await expect(field).toHaveValue('Keep this draft');
      await expect(button('Clear clip selection')).toBeInViewport();
      // iOS changes the visual viewport without resizing the page. A customer
      // must still see the shot, send a revision and keep the draft in place.
      await field.focus();
      const visualHeight=(height?:number)=>page.evaluate(value=>{
        const area=window.visualViewport!;
        if(value){
          Object.defineProperty(area,'height',{configurable:true,value});
          Object.defineProperty(area,'offsetTop',{configurable:true,value:44});
        }else{
          Reflect.deleteProperty(area,'height');
          Reflect.deleteProperty(area,'offsetTop');
        }
        area.dispatchEvent(new Event('resize'));
      },height);
      const checkTyping=async(withAudio=false)=>{
        for(const control of [field,button('Send to Milo'),button('Hide edit'),button('Clear clip selection'),
          ...(withAudio?[page.getByRole('button',{name:/Remove Audio \d+$/})]:[]),
          button('Dictate'),timeline.getByLabel('Film monitor',{exact:true}),button('Play film')]){
          await expect.poll(()=>control.evaluate(element=>{
            const {left,top,width,height,bottom}=element.getBoundingClientRect();
            const area=window.visualViewport!;
            return width>1 && height>1 && top>=area.offsetTop-1 && bottom<=area.offsetTop+area.height+1 &&
              element.contains(document.elementFromPoint(left+width/2,top+height/2));
          })).toBe(true);
        }
      };
      for(const [width,height,visible] of [[390,844,430],[320,568,294]]){
        await page.setViewportSize({width,height});
        await visualHeight(visible);
        await checkTyping();
        await expect(field).toHaveValue('Keep this draft');
        await save('03-mobile-typing-'+width);
        await visualHeight();
        await expect(clips.nth(1).getByRole('button').first()).toHaveAttribute('aria-pressed','true');
      }
      await page.setViewportSize({width:390,height:844});
      await button('Clear clip selection').click();
      await expect(field).toHaveValue('Keep this draft');
      await field.fill('');
      await page.setViewportSize({width:1440,height:900});
      const scrub=timeline.getByRole('slider',{name:'Playback position',exact:true});
      await expect(scrub).toBeVisible();
      await scrub.press('ArrowRight');
      await expect(scrub).toHaveValue('61');
      await button('Hide edit').click();
      await expect(field).toBeInViewport();
      await expect(timeline).not.toBeVisible();
      await expect(returnTab).toHaveCount(0);
      await openEdit();
      await expect(scrub).toHaveValue('61');
      await scrub.press('Escape');
      await expect(button('Tools')).toBeFocused();
      await checkQuiet();
      await openEdit();
      await expect(scrub).toHaveValue('61');
      await expect(button('Ask Milo')).toHaveCount(0);
      await expect(button('Zoom in')).toHaveCount(0);
      await expect(button('Add library media to film')).toHaveCount(0);
      await expect(button('Film captions')).toHaveCount(0);
      await expect(clips).toHaveCount(2);
      await scrub.press('Home');
      const beforeVoice=requests.length;
      await button('Play film').click();
      await expect(button('Pause film')).toBeVisible();
      await expect(button('Edit this shot · Shot 1')).toHaveCount(0);
      await button('Dictate').click();
      await expect(button('Play film')).toBeVisible();
      const pausedFrame=await scrub.inputValue();
      await finalWords(page,'Shorten the second shot');
      await expect(field).toHaveValue('Shorten the second shot');
      assert.equal(requests.length,beforeVoice);
      await expect(button('Hide edit')).toBeVisible();
      await expect(scrub).toHaveValue(pausedFrame);
      await field.fill('');
      await clips.nth(1).getByRole('button').first().click();
      await expect(button('Clear clip selection')).toBeVisible();
      await expect(button('Clip controls')).toHaveCount(0);
      await expect(button('Replace selected clip')).toHaveCount(0);
      await expect(button('Remove selected clip')).toHaveCount(0);
      await expect(timeline.getByRole('slider')).toHaveCount(1);
      await scrub.press('Home');
      await expect(scrub).toHaveValue('0');
      await expect(clips.nth(1).getByRole('button').first()).toHaveAttribute('aria-pressed','true');
      const bounds=await clips.nth(1).boundingBox();
      assert.ok(bounds);
      await page.mouse.move(bounds.x+30,bounds.y+16);
      await page.mouse.down();
      await page.mouse.move(bounds.x+95,bounds.y+16,{steps:5});
      await page.mouse.up();
      assert.equal((await read()).revision,initial,'a swipe on a shot cannot move it');
      await button('Trim').click();
      await save('04-controls');
      const duration=page.getByLabel('Clip duration in seconds');
      const before=await revision();
      await duration.fill('1');
      await duration.press('Tab');
      await expect(clips.nth(1)).toHaveAttribute('data-timeline-duration','1');
      assert.equal((await read()).revision,before,'preview must not save a trim on blur');
      const marker=timeline.locator('[data-frame]');
      await expect(marker).toHaveAttribute('data-frame','89');
      await button('Start').click();
      await expect(marker).toHaveAttribute('data-frame','60');
      await duration.press('ArrowUp');
      await expect(duration).toHaveValue('1.033');
      await field.fill('Please keep my draft while I trim');
      await expect(button('Send to Milo')).toBeDisabled();
      await field.press('Enter');
      await expect(field).toHaveValue('Please keep my draft while I trim');
      await field.fill('');
      await button('End').click();
      await duration.fill('1.5');
      const handle=await clips.nth(1).locator('[data-edge=end]').boundingBox();
      assert.ok(handle);
      await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);
      await page.mouse.down();
      await page.mouse.move(handle.x-31,handle.y+handle.height/2,{steps:5});
      await page.mouse.up();
      const cut=Number(await duration.inputValue());
      assert.ok(cut>=1&&cut<1.5,'a handle previews a shorter clip');
      assert.equal((await read()).revision,before,'moving a trim handle cannot save until Apply');
      await timeline.getByRole('button',{name:'Cancel',exact:true}).click();
      await expect(clips.nth(1)).toHaveAttribute('data-timeline-duration','2');
      await button('Trim').click();
      await duration.fill('0.5');
      await expect(button('Apply')).toBeDisabled();
      await duration.fill('1');
      await button('Apply').click();
      await saved(before);
      const after=await revision();
      await expect(button('Undo last edit')).toBeVisible();
      await button('Undo last edit').click();
      await saved(after);
      const restored=await revision();
      await expect(clips.nth(1)).toHaveAttribute('data-timeline-duration','2');
      await button('Redo last edit').click();
      await saved(restored);
      await expect(clips.nth(1)).toHaveAttribute('data-timeline-duration','1');
      assert.equal((await read()).clips[1].durationFrames,30);
      const shortened=await revision();
      await button('Undo last edit').click();
      await saved(shortened);
      const data=await read();
      const clip=data.clips[1];
      assert.equal(clip.durationFrames,60);
      await field.fill('Shorten the end of this clip by one second.');
      await clips.nth(1).getByRole('button').first().click();
      await expect(field).toHaveValue('Shorten the end of this clip by one second.');
      await expect(button('Clear clip selection')).toBeVisible();
      await expect(button('Hide edit')).toBeVisible();
      await expect(field).toBeInViewport();
      assert.equal(requests.filter(path=>path.endsWith('/conversation-timeline')).length,4);
      assert.equal(requests.filter(path=>path.includes('/tasks')).length,0);
      await save('05-focus');
      await expect(button('Send to Milo')).toBeEnabled({timeout:30000});
      await button('Send to Milo').click();
      await expect.poll(async()=>Number((await runtime.database.pool.query("SELECT COUNT(*) AS n FROM studio_tasks WHERE state='queued'")).rows[0].n),{timeout:30000}).toBe(1);
      let calls=0;
      const ran=await run(async params=>{
        const text=JSON.stringify(params.input);
        assert.ok(text.includes(clip.id),'The selected ID survives the HTTP request and task queue');
        const step=++calls;
        return offlineStudioResponse(params.model!,step===1 ? {name:'timeline_read',args:{}} :
          step===2 ? {name:'timeline_edit',args:{sequenceId:data.sequenceId,expectedRevision:data.revision,
            edit:{kind:'trim',clipId:clip.id,edge:'end',durationFrames:30}}} : 'I shortened the selected clip by one second.');
      });
      assert.equal(ran,true);
      assert.ok(calls>=2);
      await expect.poll(async()=> (await read()).clips[1].durationFrames,{timeout:12000}).toBe(30);
      await saved(data.revision);
      await expect(button('Revise the text of my last message')).toBeVisible({timeout:30000});
      await expect(button('Review the edit')).toBeVisible();
      await expect(button('Undo last edit')).toBeVisible();
      await save('06-edited');
      await button('Review the edit').click();
      await expect(button('Hide edit')).toBeVisible();
      const receipt=page.getByRole('region',{name:'Studio task',exact:true}).locator('summary');
      await expect(receipt).toBeInViewport({ratio:0.99});
      await save('06-review');
      await page.setViewportSize({width:1280,height:720});
      await expect(page.getByText('I shortened the selected clip by one second.',{exact:true})).toBeInViewport({ratio:0.99});
      await expect(button('Review the edit')).toBeInViewport({ratio:0.99});
      await expect(clips.nth(1)).toHaveAttribute('data-timeline-duration','1');
      await expect(scrub).toHaveValue('60');
      await expect(receipt).toBeInViewport({ratio:0.99});
      await expect(field).toBeInViewport({ratio:0.99});
      await checkHeader('Max');
      await save('06-review-compact');
      await page.setViewportSize({width:1440,height:900});
      await button('Hide edit').click();
      await button('Revise the text of my last message').click();
      await expect(field).toHaveValue('Shorten the end of this clip by one second.');
      await button('Cancel').click();
      await expect(field).toHaveValue('');
      await expect(button('Review the edit')).toBeInViewport({ratio:0.98});
      await expect(returnTab).toHaveCount(0);
      // A question or a draft for a visual board must not retire an unchanged cut.
      await field.fill('Write a storyboard for a short video.');
      await button('Send to Milo').click();
      await expect.poll(async()=>Number((await runtime.database.pool.query("SELECT COUNT(*) AS n FROM studio_tasks WHERE state='queued'")).rows[0].n),{timeout:30000}).toBe(1);
      const storyboard=[
        'Storyboard',
        '1. A train stops at a station. A red leash slips between the closing doors.',
        '2. A dog jumps out and disappears behind a blue suitcase.',
        '3. The suitcase rolls away, revealing a little girl holding the leash.',
        '4. The dog runs back with the missing ticket in its mouth.',
      ].join('\n');
      assert.ok(await run(async params=>offlineStudioResponse(params.model!,storyboard)));
      await expect(button('Storyboard in images')).toBeVisible({timeout:30000});
      const sent=requests.length;
      await button('Storyboard in images').click();
      await expect(field).toHaveValue(/quote for a visual storyboard/i);
      assert.equal(requests.length,sent,'asking about storyboard images is only a draft');
      // When the answer has scrolled away, its small counterpart stays
      // next to the draft. It opens the player without sending the draft.
      await page.setViewportSize({width:390,height:568});
      await log.evaluate(el=>{el.scrollTop=el.scrollHeight;});
      await expect(returnTab).toBeInViewport({ratio:0.98});
      await expect(button('Review the edit')).not.toBeInViewport();
      await expect(returnTab).toHaveAttribute('aria-controls','milo-edit');
      await expect(returnTab).toHaveAccessibleDescription('0:03 · 2 shots');
      await expect(returnTab.locator('[data-tint]')).toHaveCount(0);
      // This fixture has no posters. Keep the two actual shot numbers, and
      // do not fetch original videos to synthesize a replacement image.
      assert.deepEqual(await returnTab.locator('[data-shot]').evaluateAll(nodes=>nodes.map(el=>el.getAttribute('data-shot'))),['1','2']);
      await expect(returnTab.locator('img,video')).toHaveCount(0);
      const [tabBox,draftBox]=await Promise.all([returnTab.boundingBox(),field.boundingBox()]);
      assert.ok(tabBox&&draftBox&&tabBox.y+tabBox.height<=draftBox.y&&tabBox.x>draftBox.x&&
        tabBox.x+tabBox.width<=draftBox.x+draftBox.width,'shortcut fits above the right edge of the message');
      await save('06-return-to-edit');
      await returnTab.press('Enter');
      await expect(returnTab).toHaveCount(0);
      await expect(button('Hide edit')).toBeInViewport();
      await expect(field).toHaveValue(/quote for a visual storyboard/i);
      await scrub.press('ArrowRight');
      await expect(scrub).toHaveValue('61');
      await scrub.press('Escape');
      await expect(returnTab).toBeFocused();
      await returnTab.click();
      await expect(scrub).toHaveValue('61');
      await button('Hide edit').click();
      await expect(field).toHaveValue(/quote for a visual storyboard/i);
      assert.deepEqual(requests.slice(sent).filter(path=>/\/(?:image-conversation|conversation-timeline)$/.test(path)),[]);
      await button('Review the edit').evaluate(card=>{
        const list=card.closest('[role=log]')!;
        list.scrollTop+=card.getBoundingClientRect().top-list.getBoundingClientRect().top-12;
      });
      await expect(button('Review the edit')).toBeInViewport({ratio:0.98});
      await expect(returnTab).toHaveCount(0);
      await expect(field).toBeInViewport();
      await button('Latest message').click();
      await expect(returnTab).toBeInViewport({ratio:0.98});
      await expect.poll(()=>log.evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight)).toBeLessThan(3);
      await field.fill('');
      await page.setViewportSize({width:1440,height:900});
      await checkQuiet();
      await expect(button('Review the edit')).toBeVisible();
      await expect(button('Undo last edit')).toHaveCount(0);
      await page.reload({waitUntil:'domcontentloaded'});
      await expect(timeline).toHaveAttribute('data-revision',String(data.revision+1),{timeout:30000});
      await checkQuiet();
      await expect(button('Review the edit')).toBeVisible();
      await expect(button('Undo last edit')).toHaveCount(0);
      await button('Review the edit').click();
      await expect(button('Undo last edit')).toBeVisible();
      await expect(clips.nth(1)).toHaveAttribute('data-timeline-duration','1');
      assert.equal((await read()).clips[0].durationFrames,60);
      await button('Undo last edit').click();
      await saved(data.revision+1);
      await expect(clips.nth(1)).toHaveAttribute('data-timeline-duration','2');
      await expect(button('Review the edit')).toHaveCount(0);
      assert.equal((await read()).clips[0].durationFrames,60);
      const restoredRevision=await revision();
      // A refused write must have a way back to chat, without retrying the POST.
      const editPath=runtime.browserOrigin+api+'/conversation-timeline';
      const attempts=requests.filter(path=>path.endsWith('/conversation-timeline')).length;
      await page.route(editPath,route=>route.fulfill({status:409,json:{ok:false,error:'STUDIO_REVISION_CONFLICT'}}),{times:1});
      await clips.nth(1).getByRole('button').first().click();
      await button('Trim').click();
      await duration.fill('1');
      await button('Apply').click();
      await expect(button('Reload edit')).toBeVisible();
      await button('Reload edit').click();
      await expect(button('Reload edit')).toHaveCount(0);
      assert.equal((await read()).revision,restoredRevision);
      assert.equal(requests.filter(path=>path.endsWith('/conversation-timeline')).length,attempts+1);
      await clips.nth(1).getByRole('button').first().click();
      await expect(field).toBeInViewport();
      await button('Shorten by 1 s').click();
      await expect(field).toHaveValue('Shorten this clip by one second.');
      await expect(button('Shorten by 1 s')).toHaveCount(0);
      assert.equal((await read()).revision,restoredRevision,'a suggestion only fills a draft');
      await field.fill('Keep my draft when the edit changes.');
      await button('Open library').click();
      await library.getByLabel('Media type').selectOption('audio');
      const audio=library.getByRole('row',{name:'Ambiance',exact:true});
      await expect(audio).toBeVisible({timeout:15000});
      await audio.locator('label.compact-media-check').click();
      await button('Add to conversation').click();
      await expect(button('Add Audio 1 to edit')).toBeVisible();
      assert.equal((await read()).revision,restoredRevision,'a reference is not an edit');
      await button('Add Audio 1 to edit').click();
      await saved(restoredRevision);
      await expect(clips).toHaveCount(3);
      await expect(button('Audio 1 in edit')).toBeDisabled();
      await expect(timeline.getByRole('button',{name:/add.*(?:library|media|edit)/i})).toHaveCount(0);
      await expect(timeline.locator('[data-kind="audio"]')).toHaveCount(1);
      await expect(button('Clear clip selection')).toBeVisible();
      await expect(button('Send to Milo')).toBeDisabled();
      await expect(field).toHaveValue('Keep my draft when the edit changes.');
      await save('07-added-audio');
      await button('Select again').click();
      await expect(timeline.getByText(/^Shot 2 · 2\s*s/)).toBeVisible();
      await expect(button('Clear clip selection')).toBeVisible();
      await expect(button('Select again')).toHaveCount(0);
      await expect(field).toHaveValue('Keep my draft when the edit changes.');
      await expect(button('Send to Milo')).toBeEnabled();
      await button('Clear clip selection').click();
      await expect(button('Send to Milo')).toBeEnabled();
      await expect(field).toHaveValue('Keep my draft when the edit changes.');
      const queued=async()=>expect.poll(async()=>Number((await runtime.database.pool.query("SELECT COUNT(*) AS n FROM studio_tasks WHERE state='queued'")).rows[0].n),{timeout:30000}).toBe(1);
      const sendLocal=async(message:string)=>{
        await field.fill(message);
        await expect(field).toHaveValue(message);
        await expect(button('Send to Milo')).toBeEnabled();
        await button('Send to Milo').click();
        await queued();
        await answerTrialRequest(fixture);
        await expect(page.getByText(message,{exact:true})).toBeVisible({timeout:30000});
        await expect(button('Open library')).toBeEnabled({timeout:30000});
      };
      // "This one" is a click on the visible shot, not a timecode, a source
      // image upload or a side effect of moving the playhead.
      const priorToPointing=await read();
      const shotsBefore=priorToPointing.clips.filter((clip:{kind:string})=>clip.kind!=='audio');
      const secondShot=shotsBefore.find((clip:{startFrame:number})=>clip.startFrame===60);
      assert.ok(secondShot);
      const pickSecond=button('Edit this shot · Shot 2');
      const draftLink=button('Show Shot 2');
      await page.setViewportSize({width:390,height:844});
      await scrub.press('Home');
      await button('Next shot').click();
      await scrub.press('ArrowRight');
      await expect(scrub).toHaveValue('61');
      await expect(draftLink).toHaveCount(0);
      await expect(pickSecond).toBeInViewport();
      await save('07-point-at-picture');
      await pickSecond.click();
      await expect(draftLink).toBeInViewport();
      await expect(scrub).toHaveValue('61');
      await expect(field).toHaveValue('Keep my draft when the edit changes.');
      await expect(field).toHaveAttribute('placeholder','What would you like to change in this shot?');
      // Attaching one decoded frame on mobile must preserve the draft, shot
      // and playhead, even if a failed import has to be retried.
      const capture=button('Attach this frame to your next message');
      const captured=page.getByRole('button',{name:/^Remove Image \d+$/});
      const uploadPath=runtime.browserOrigin+'/api/uploads/image';
      const capturedUploads:Buffer[]=[];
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
        capturedUploads.push(route.request().postDataBuffer()??Buffer.alloc(0));
        if(capturedUploads.length===1)return route.fulfill({status:503,json:{ok:false}});
        await route.fulfill({json:{ok:true,asset:{assetId:'ma_'+'f'.repeat(32),url:trialImages[1].url}}});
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
        assert.match(form.toString('latin1',0,300),/filename="plan-[\d-]+\.jpg"\r\nContent-Type: image\/jpeg/i);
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
      await expect(page.getByText(/^This frame is unavailable/)).toBeVisible();
      await save('07-protected-playback');
      await expect(button('Reload edit')).toHaveCount(0);
      await expect(captured).toHaveCount(0);
      await expect(field).toHaveValue('Keep my draft when the edit changes.');
      assert.equal(capturedUploads.length,2,'a display-only source must never be attached');
      assert.deepEqual(writesAfterCapture(),[]);
      await page.unroute(uploadPath);
      await expect(button('Edit this shot · Shot 1')).toBeVisible();
      await expect(draftLink).toBeVisible();
      await button('Hide edit').click();
      await draftLink.click();
      await expect(scrub).toHaveValue('60');
      await expect(clips.nth(1).getByRole('button').first()).toHaveAttribute('aria-pressed','true');
      assert.deepEqual((await read()).clips,priorToPointing.clips);
      await sendLocal('Enlève une seconde à la fin.');
      await saved(priorToPointing.revision);
      const pointed=await read();
      assert.equal(pointed.clips.find((clip:{id:string})=>clip.id===secondShot.id)?.durationFrames,30);
      const rest=(seq:typeof pointed)=>seq.clips.filter((clip:{id:string})=>clip.id!==secondShot.id);
      assert.deepEqual(rest(pointed),rest(priorToPointing));
      await save('07-answer-on-picture');
      await button('Undo last edit').click();
      await saved(pointed.revision);
      assert.deepEqual((await read()).clips,priorToPointing.clips);
      await page.setViewportSize({width:1280,height:720});
      // The first sound entered via the attachment. The second is placed solely by speaking to Milo.
      const oneSound=await read();
      const visual=(data:typeof oneSound)=>data.clips.filter((clip:{kind:string})=>clip.kind!=='audio');
      await button('Remove Audio 1').click();
      await button('Open library').click();
      await library.getByLabel('Media type').selectOption('audio');
      const voice=library.getByRole('row',{name:'Voix',exact:true});
      await expect(voice).toBeVisible({timeout:15000});
      await voice.locator('label.compact-media-check').click();
      await button('Add to conversation').click();
      await expect(page.getByRole('button',{name:/Add Audio \d+ to edit/})).toBeVisible();
      assert.equal((await read()).revision,oneSound.revision);
      await sendLocal('Ajoute cette voix au montage.');
      await saved(oneSound.revision);
      await expect(timeline.locator('[data-kind="audio"]')).toHaveCount(2);
      await expect(timeline.locator('[data-track]:has([data-kind="audio"])')).toHaveCount(2);
      const mix=await read();
      assert.deepEqual(visual(mix),visual(oneSound));
      const tracks=mix.clips.filter((clip:{kind:string})=>clip.kind==='audio');
      assert.deepEqual(new Set(tracks.map((c:{ref:{assetId:string}})=>c.ref.assetId)),new Set([trialVoice.assetId,trialSound.assetId]));
      assert.ok(tracks.every((c:{startFrame:number;durationFrames:number})=>c.startFrame===0&&c.durationFrames===120));
      await expect(field).toBeInViewport({ratio:0.99});
      await expect(button('Review the edit')).toBeVisible({timeout:30000});
      await expect(button('Undo last edit')).toHaveCount(0);
      await save('08-two-audio-tracks');
      // Placed references remain in the chat for continuity. They must not
      // block a new edit suggestion or be silently detached or placed twice.
      await timeline.locator('[data-kind="audio"]').filter({hasText:'Ambiance'}).getByRole('button').first().click();
      await button('Lower volume to 30%').click();
      await expect(field).toHaveValue('Set the volume to 30%.');
      await expect(page.getByRole('button',{name:/Remove Audio \d+$/})).toHaveCount(1);
      assert.equal((await read()).revision,mix.revision);
      // A phone can cross the desktop breakpoint in landscape. The attached
      // source, selected track and live message still have to fit together.
      for(const [width,height,visible] of [[844,390,261],[667,375,251],[320,568,294]]){
        await page.setViewportSize({width,height});
        await field.fill('Keep the voice, then bring the background up at the end of the last shot.');
        await checkTyping(true);
        await visualHeight(visible);
        await checkTyping(true);
        await save('08-typing-with-audio-'+width);
        await visualHeight();
      }
      await field.fill('');
      await button('Clear clip selection').click();
      for(const size of [{width:390,height:844},{width:320,height:568}]){
        await page.setViewportSize(size);
        await expect(field).toBeInViewport({ratio:0.99});
        await expect(button('Send to Milo')).toBeInViewport({ratio:0.98});
        for(const sound of await timeline.locator('[data-kind="audio"] button').all()){
          await expect(sound).toBeInViewport({ratio:0.98});
        }
      }
      await page.setViewportSize({width:1280,height:720});
      await page.getByRole('button',{name:/Remove Audio \d+$/}).click();
      await button('Hide edit').click();
      await sendLocal('Comment améliorer le rythme du montage ?');
      await expect(page.getByText(/Je testerais une coupe/)).toBeVisible({timeout:30000});
      assert.equal((await read()).revision,mix.revision,'advice makes no changes');
      await checkQuiet();
      await sendLocal('Raccourcis le plan 2 d’une seconde.');
      await saved(mix.revision);
      const shortenedByName=await read();
      assert.equal(visual(shortenedByName)[1].durationFrames,30);
      assert.deepEqual(visual(shortenedByName)[0],visual(mix)[0]);
      await expect(field).toBeVisible();
      await checkQuiet();
      await expect(button('Review the edit')).toBeVisible();
      await button('Review the edit').click();
      await expect(scrub).toHaveValue('60');
      await expect(button('Clear clip selection')).toHaveCount(0);
      await expect(button('Undo last edit')).toBeVisible();
      await expect(timeline.locator('[data-kind="audio"]')).toHaveCount(2);
      await expect(field).toBeInViewport({ratio:0.99});
      const soundTail=timeline.getByText('Picture ends at 0:03. Audio ends at 0:04.',{exact:true});
      await expect(soundTail).toBeInViewport();
      await save('09-edit-by-name');
      // Opening the same card after folding must not rewind to the last edit
      // or attach an earlier change to the client's new draft.
      const music=timeline.locator('[data-kind="audio"]').filter({hasText:'Ambiance'}).getByRole('button').first();
      await music.click();
      await expect(scrub).toHaveValue('0');
      await scrub.press('ArrowRight');
      await field.fill('Quieter, please');
      await button('Hide edit').click();
      await checkQuiet();
      await button('Review the edit').click();
      await expect(scrub).toHaveValue('1');
      await expect(field).toHaveValue('Quieter, please');
      await expect(music).toHaveAttribute('aria-pressed','true');
      await button('Review the edit').click();
      await expect(scrub).toHaveValue('60');
      await expect(music).toHaveAttribute('aria-pressed','true');
      await button('Clear clip selection').click();
      await field.fill('');
      await button('Undo last edit').click();
      await saved(shortenedByName.revision);
      const reset=await read();
      assert.deepEqual(reset.clips,mix.clips);
      await expect(soundTail).toHaveCount(0);
      // A new edit belongs to its answer. Even a confirmed change leaves
      // the space for chat intact until the client opens the preview.
      await page.reload({waitUntil:'domcontentloaded'});
      await expect(timeline).toHaveAttribute('data-revision',String(reset.revision),{timeout:30000});
      await checkQuiet();
      await sendLocal('Raccourcis le deuxième plan d’une seconde.');
      await saved(reset.revision);
      await checkQuiet();
      const entry=button('Review the edit');
      await expect(entry).toBeInViewport({ratio:0.98});
      await expect(entry).toHaveAttribute('aria-expanded','false');
      await expect(entry).toHaveAttribute('aria-controls','milo-edit');
      await expect(entry).toHaveAccessibleDescription('0:04 · 2 shots · 2 sounds');
      assert.ok(await entry.evaluate(el=>!!el.closest('[role=log]')&&!el.closest('form')&&!el.closest('header')));
      await expect(entry.locator('[data-tint]')).toHaveCount(2);
      await expect(returnTab).toHaveCount(0);
      await save('10-chat-with-optional-edit');
      await entry.press('Enter');
      await expect(button('Hide edit')).toBeVisible();
      await expect(scrub).toHaveValue('60');
      await expect(field).toBeInViewport();
      await expect(button('Clear clip selection')).toHaveCount(0);
      const distanceFromEnd=()=>log.evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight);
      await expect.poll(distanceFromEnd).toBeLessThan(3);
      await expect(button('Review the edit')).toBeInViewport({ratio:0.98});
      await expect(button('Latest message')).toHaveCount(0);
      await save('10-inline-result');
      // Keep the spot of someone re-reading an earlier message, even when
      // the monitor changes the width of the thread.
      await log.evaluate(el=>{el.scrollTop=0;});
      await expect(button('Latest message')).toBeVisible();
      await button('Hide edit').press('Escape');
      await expect(returnTab).toBeInViewport({ratio:0.98});
      await expect(returnTab).toBeFocused();
      await expect(returnTab).toHaveAccessibleDescription('0:04 · 2 shots · 2 sounds');
      await expect(returnTab.locator('[data-tint]')).toHaveCount(2);
      await expect(button('Latest message')).toBeInViewport({ratio:0.98});
      await returnTab.press('Enter');
      await expect(button('Hide edit')).toBeVisible();
      await expect.poll(()=>log.evaluate(el=>el.scrollTop)).toBeLessThan(3);
      await button('Latest message').click();
      await expect.poll(distanceFromEnd).toBeLessThan(3);
      await button('Hide edit').press('Escape');
      await expect(returnTab).toHaveCount(0);
      await expect(entry).toBeFocused();
      await expect(entry).toBeInViewport({ratio:0.98});
      await entry.press('Enter');
      // Speak about one sound only. The video and the other layer stay intact.
      const beforeGain=await read();
      const sound=timeline.locator('[data-kind="audio"]').filter({hasText:'Ambiance'});
      await sound.getByRole('button').first().click();
      await sendLocal('Mets le volume à 30 %.');
      await saved(beforeGain.revision);
      const changed=await read();
      const difference=changed.clips.filter((c:{ref:{assetId:string}})=>c.ref.assetId===trialSound.assetId);
      assert.equal(difference.length,1);
      assert.equal(difference[0].volume,30);
      const others=(view:typeof changed)=>view.clips.filter((c:{ref:{assetId:string}})=>c.ref.assetId!==trialSound.assetId);
      assert.deepEqual(others(changed),others(beforeGain));
      await expect(sound.getByText('30%',{exact:true})).toBeVisible();
      await expect.poll(distanceFromEnd).toBeLessThan(3);
      await save('11-one-sound');
      await button('Undo last edit').click();
      await saved(changed.revision);
      assert.deepEqual((await read()).clips,beforeGain.clips);
      // Resolve a slow projects request between pressing and releasing the
      // pointer. Recentering the dialog here can silently swallow the click.
      const projectsPath='/api/studio/conversation-projects';
      const projectsUrl=runtime.browserOrigin+projectsPath;
      const beforeCreate=requests.filter(path=>path===projectsPath).length;
      const projects=Array.from({length:8},(_,index)=>({
        id:'project_'+crypto.randomUUID(),name:'Conversation '+(index+1),
        updatedAt:'2026-01-01T10:00:00Z',persistenceMode:'connected',
      }));
      let release!:()=>void;
      const gate=new Promise<void>(resolve=>{release=resolve;});
      await page.route(projectsUrl,async route=>{
        if(route.request().method()!=='GET')return route.continue();
        await gate;
        await route.fulfill({json:{ok:true,projects}});
      });
      await page.setViewportSize({width:1063,height:900});
      await button('Projects').click();
      const savedProjects=page.getByRole('navigation',{name:'Saved projects'});
      const newConversation=button('New conversation');
      await expect(savedProjects).toHaveAttribute('aria-busy','true');
      await expect(newConversation).toBeInViewport({ratio:0.99});
      await save('12-opening-projects');
      const pending=await newConversation.boundingBox();
      assert.ok(pending);
      await page.mouse.move(pending.x+pending.width/2,pending.y+pending.height/2);
      await page.mouse.down();
      release();
      await expect(savedProjects.getByRole('link')).toHaveCount(projects.length);
      const ready=await newConversation.boundingBox();
      await save('13-loaded-projects');
      await page.mouse.up();
      assert.ok(ready&&Math.abs(ready.y-pending.y)<1,
        `New conversation moved from ${pending.y} to ${ready?.y} while pressed`);
      await expect.poll(()=>requests.filter(path=>path===projectsPath).length).toBe(beforeCreate+1);
      await expect(page).not.toHaveURL(runtime.browserOrigin+project,{timeout:60000});
      await expect(field).toBeVisible({timeout:30000});
      await expect(returnTab).toHaveCount(0);
      assert.equal(requests.filter(path=>path===projectsPath).length,beforeCreate+1);
      await page.setViewportSize({width:320,height:568});
      await button('Projects').click();
      await expect(savedProjects.getByRole('link')).toHaveCount(projects.length);
      const phonePosition=await newConversation.boundingBox();
      const findProject=page.getByRole('searchbox',{name:'Search projects'});
      await findProject.fill('No match');
      await expect(savedProjects.getByRole('link')).toHaveCount(0);
      assert.deepEqual(await newConversation.boundingBox(),phonePosition);
      await findProject.fill('Conversation 8');
      await expect(savedProjects.getByRole('link')).toHaveCount(1);
      await expect(newConversation).toBeInViewport({ratio:0.99});
      await save('14-projects-mobile');
      await button('Close projects').click();
      await expect(button('Projects')).toBeFocused();
      assert.equal(requests.filter(path=>path===projectsPath).length,beforeCreate+1);
      assert.deepEqual(errors,[]);
    }catch(error){
      await save('99-error').catch(()=>undefined);
      console.error('Trial diagnostics', (await page.locator('body').innerText({timeout:1500}).catch(()=>'' )).slice(-1200),errors.slice(-3),
        (await runtime.database.pool.query('SELECT state,phase,error FROM studio_tasks')).rows, runtime.readLogs().slice(-1350));
      throw error;
    }
  }finally{await browser?.close();await close();}
});
