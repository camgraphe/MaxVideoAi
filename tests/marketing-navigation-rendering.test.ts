import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {chromium} from '@playwright/test';
import {cinemaHeader} from '../frontend/config/cinema-navigation';
import {MARKETING_NAV_DROPDOWNS,MARKETING_SITE_NAV_LINKS,type MarketingNavDropdown} from '../frontend/config/navigation';
import {marketingHeaderNavigation} from '../frontend/config/public-marketing-navigation';
import {createMarketingNavigationBrowserFixture} from './helpers/marketing-navigation-browser-fixture';

test('closed desktop panels keep their complete SSR link roster and render decorations on opening', async () => {
  const dictionary=JSON.parse(readFileSync('frontend/messages/en.json','utf8'));
  const translate=(key:string,fallback:string)=>key.split('.').reduce((value,part)=>value?.[part],dictionary)??fallback;
  const href=(value:any)=>typeof value==='string'?value:Object.entries(value.params??{}).reduce((path,[key,param])=>path.replace(`[${key}]`,String(param)),value.pathname);
  const expected=MARKETING_SITE_NAV_LINKS.flatMap(item=>{
    const source=MARKETING_NAV_DROPDOWNS[item.key];
    if(!source)return [];
    const dropdown=marketingHeaderNavigation.dropdowns[item.key];
    assert.ok(dropdown);
    // Launches can move a model between the two columns and the additional section.
    // Keep an independent check of every authored destination, including duplicates.
    const destinations=(menu:MarketingNavDropdown)=>[
      href(menu.allHref), ...menu.items.map(entry=>href(entry.href)),
      ...(menu.sections??[]).flatMap(section=>section.items.map(entry=>href(entry.href))),
    ].sort();
    assert.deepEqual(destinations(dropdown),destinations(source),item.key+' must preserve the full directory');
    return [{id:`marketing-${item.key}-dropdown`,links:[
      ...(!dropdown.allLinkInItems ? [{href:href(dropdown.allHref),label:translate(dropdown.allLabelKey,dropdown.allLabelFallback),badge:null,description:null}] : []),
      ...dropdown.items.map(entry=>({href:href(entry.href),label:translate(`nav.dropdown.${item.key}.items.${entry.key}`,entry.label),badge:entry.badge?translate(`nav.badges.${entry.badge}`,entry.badge):null,description:entry.description?translate(`nav.dropdown.${item.key}.descriptions.${entry.key}`,entry.description):null})),
      ...(dropdown.sections??[]).flatMap(section=>section.items.map(entry=>({href:href(entry.href),label:translate(`nav.dropdown.${item.key}.sections.${section.key}.items.${entry.key}`,entry.label),badge:null,description:null}))),
    ]}];
  });
  const fixture=await createMarketingNavigationBrowserFixture();
  const browser=await chromium.launch({headless:true});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:900}});
    const errors:string[]=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(fixture.url,{waitUntil:'commit'});
    const panels=page.locator('.marketing-mega-menu');
    const roster=()=>panels.evaluateAll(nodes=>nodes.map(node=>({id:node.id,links:Array.from(node.querySelectorAll('a')).map(link=>({
      href:link.getAttribute('href'),
      label:(link.querySelector('.marketing-entry-content > span:not([aria-hidden]):not(.marketing-new-badge)')?.textContent??link.childNodes[0]?.textContent??'').trim(),
      badge:link.querySelector('.marketing-new-badge')?.textContent?.trim()??null,
      description:link.querySelector('small')?.textContent?.trim()??null,
    }))})));
    assert.deepEqual(await roster(),expected,'all destinations, translated labels, badges and descriptions must exist before JS');
    const before=await panels.evaluateAll(nodes=>({
      bytes:nodes.reduce((sum,node)=>sum+new TextEncoder().encode(node.outerHTML).length,0),
      elements:nodes.reduce((sum,node)=>sum+node.querySelectorAll('*').length,0),
      decorations:nodes.reduce((sum,node)=>sum+node.querySelectorAll('img, svg, [role="img"], .marketing-entry-picto, .marketing-entry-pair').length,0),
    }));
    const ssr=await page.evaluate(()=>({bytes:(window as any).__fixtureSSRBytes,gzipBytes:(window as any).__fixtureSSRGzipBytes,hydrated:!!(window as any).__fixtureHydrated}));
    assert.equal(ssr.hydrated,false,'the roster and decoration budget must be measured before hydration');
    assert.equal(before.decorations,0,'closed SSR desktop panels must omit their invisible decorative DOM');
    assert.equal(await page.locator('.marketing-nav-trigger > svg').count(),expected.length,'visible main triggers retain their native arrows');
    fixture.releaseHydration();
    await page.waitForFunction(()=>!!(window as any).__fixtureHydrated);
    for(const {id} of expected) {
      const trigger=page.locator(`button[aria-controls="${id}"]`);
      const panel=page.locator(`#${id}`);
      await trigger.focus();
      await page.keyboard.press('ArrowDown');
      await panel.waitFor({state:'visible'});
      if (id === 'marketing-examples-dropdown') {
        assert.equal(await panel.locator('a[href="/examples"]').count(), 1, 'one clear entry opens the main gallery');
        assert.equal(await panel.locator('.marketing-mega-links a').first().getAttribute('href'), '/examples');
        assert.equal(await panel.locator('header a[href="/examples"]').count(), 0);
      }
      assert.ok(await panel.locator('.marketing-entry-content img, .marketing-entry-content svg, .marketing-entry-content [role="img"]').count()>0,'visible panels render their original entry decoration');
      assert.ok(await panel.locator('.lucide-arrow-up-right').count()>0,'panel action arrows appear with the panel');
      assert.deepEqual(await roster(),expected,'enhancement must preserve the complete link roster');
      await page.keyboard.press('Tab');
      assert.equal(await panel.evaluate(node=>node.contains(document.activeElement)),true,'Tab enters the open panel');
      await page.keyboard.press('Escape');
      await panel.waitFor({state:'hidden'});
      assert.equal(await trigger.evaluate(node=>node===document.activeElement),true,'Escape restores trigger focus');
      assert.equal(await panel.locator('img, svg, [role="img"], .marketing-entry-picto, .marketing-entry-pair').count(),0);
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(await page.evaluate(()=>(window as any).__fixtureHydrationErrors),[]);
    if(process.env.MARKETING_NAV_EVIDENCE_DIR) {
      const {mkdir,writeFile}=await import('node:fs/promises');
      await mkdir(process.env.MARKETING_NAV_EVIDENCE_DIR,{recursive:true});
      await writeFile(join(process.env.MARKETING_NAV_EVIDENCE_DIR,'desktop-decoration.json'),JSON.stringify({before,ssr,cssBytes:fixture.cssBytes,links:expected.reduce((sum,panel)=>sum+panel.links.length,0),panels:expected.length},null,2));
    }
  } finally {await browser.close();await fixture.close()}
});

// The native mobile owner must not cause the CSS-hidden desktop model roster to
// render again. Real browser behavior also covers details/popover, absent in JSDOM.
test('mobile actions skip unchanged desktop menus while desktop state and locale still update', async () => {
  const fixture=await createMarketingNavigationBrowserFixture();
  const browser=await chromium.launch({headless:true});
  try {
    fixture.releaseHydration();
    const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const errors:string[]=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(fixture.url);
    await page.waitForFunction(()=>!!(window as any).__fixtureHydrated);
    const countReads=()=>page.evaluate(()=>(window as any).__fixtureModelLabelReads);
    const before=await countReads();
    assert.ok(before>0,'desktop model links must be rendered initially while their panel is closed');
    await page.getByRole('button',{name:'Open menu',exact:true}).tap();
    await page.locator('[role="dialog"][aria-modal="true"]').waitFor();
    assert.equal(await countReads(),before,'opening mobile navigation must not rebuild the hidden desktop model links');
    await page.locator('summary[aria-controls="mobile-examples-panel"]').tap();
    await page.locator('#mobile-examples-panel a[href="/examples/veo"]').waitFor();
    assert.ok(await page.locator('#mobile-examples-panel a[href="/examples"]').isVisible());
    assert.equal(await page.locator('#mobile-examples-panel a[href="/examples"]').count(), 1);
    assert.equal(await page.locator('#mobile-examples-panel > a').first().getAttribute('href'), '/examples');
    assert.ok(await page.locator('#mobile-examples-panel > a').first().locator('.marketing-entry-content').count() > 0, 'the main gallery has the same entry presentation as model galleries');
    assert.ok(await page.locator('#mobile-examples-panel .marketing-entry-content img').count()>0,'mobile entries retain their decoration by default');
    assert.equal(await countReads(),before,'expanding a mobile section must leave desktop model links untouched');
    await page.getByRole('button',{name:'Close menu',exact:true}).tap();
    await page.locator('.marketing-menu-overlay').waitFor({state:'hidden'});
    assert.equal(await countReads(),before);

    await page.setViewportSize({width:1280,height:900});
    await page.locator('button[aria-controls="marketing-models-dropdown"]').click();
    assert.equal(await page.locator('#marketing-models-dropdown').getAttribute('hidden'),null);
    assert.ok(await countReads()>before,'desktop state still invalidates its own menu');
    await page.locator('#marketing-models-dropdown a[href="/models"]').first().click();
    await page.locator('#marketing-models-dropdown').waitFor({state:'hidden'});
    await page.evaluate(()=>(window as any).__fixtureSetLocale('fr'));
    await page.waitForFunction(()=>document.documentElement.lang==='fr');
    assert.match(await page.locator('button[aria-controls="marketing-models-dropdown"]').textContent()??'',/Modèles/);
    assert.ok(await page.locator('button[aria-controls="marketing-models-dropdown"]').evaluate(node=>node.classList.contains('is-active')));
    assert.deepEqual(errors,[]);
    assert.deepEqual(await page.evaluate(()=>(window as any).__fixtureHydrationErrors),[]);
  } finally {await browser.close();await fixture.close()}
});

test('the first examples entry opens the complete localized gallery on desktop and mobile', async () => {
  const fixture = await createMarketingNavigationBrowserFixture();
  const browser = await chromium.launch({ headless: true });
  try {
    fixture.releaseHydration();
    for (const [locale, label, destination] of [
      ['en', 'All examples', '/examples'],
      ['fr', 'Tous les exemples', '/fr/galerie'],
      ['es', 'Todos los ejemplos', '/es/galeria'],
    ]) {
      for (const mobile of [false, true]) {
        const page = await browser.newPage({ viewport: { width: mobile ? 390 : 1440, height: 900 }, isMobile: mobile, hasTouch: mobile });
        try {
          await page.goto(fixture.url + (locale === 'en' ? '/' : `/${locale}`));
          await page.waitForFunction(() => !!(window as any).__fixtureHydrated);
          if (mobile) {
            await page.locator('.marketing-menu-invoker[aria-haspopup="dialog"]').click();
            await page.locator('summary[aria-controls="mobile-examples-panel"]').click();
          } else {
            await page.locator('button[aria-controls="marketing-examples-dropdown"]').click();
          }
          const panel = page.locator(mobile ? '#mobile-examples-panel' : '#marketing-examples-dropdown');
          const entry = panel.locator(mobile ? ':scope > a' : '.marketing-mega-links a').first();
          assert.equal(await entry.getAttribute('href'), destination, `${locale}/${mobile}: main gallery comes first`);
          assert.equal(await entry.getByText(label, { exact: true }).count(), 1);
          assert.equal(await panel.locator(`a[href="${destination}"]`).count(), 1, 'no duplicate small heading action');
          await entry.click();
          assert.equal(new URL(page.url()).pathname, destination);
          assert.equal(await page.locator(mobile ? '.marketing-menu-overlay' : '#marketing-examples-dropdown').isVisible(), false);
          assert.deepEqual(await page.evaluate(() => (window as any).__fixtureHydrationErrors), []);
        } finally { await page.close(); }
      }
    }
  } finally { await browser.close(); await fixture.close(); }
});

test('Tools opens with four direct creation links including Studio on desktop and mobile in each language', async () => {
  const browser = await chromium.launch();
  const targets = ['/app', '/app/image', '/app/audio', '/app/studio'];
  try {
    for (const [locale, labels] of [
      ['en', ['Create a video', 'Create an image', 'Create audio']],
      ['fr', ['Créer une vidéo', 'Créer une image', 'Créer de l’audio']],
      ['es', ['Crear un video', 'Crear una imagen', 'Crear audio']],
    ] as const) {
      const fixture = await createMarketingNavigationBrowserFixture({ navigation: cinemaHeader(locale) });
      const page = await browser.newPage({ reducedMotion: 'reduce' });
      try {
        fixture.releaseHydration();
        for (const width of [1280, 390, 320]) {
          const mobile = width < 600;
          await page.setViewportSize({ width, height: width === 320 ? 568 : 800 });
          await page.goto(fixture.url + (locale === 'en' ? '/' : '/' + locale));
          await page.waitForFunction(() => !!(window as any).__fixtureHydrated);
          if (mobile) {
            await page.locator('header .marketing-menu-invoker').click();
            assert.deepEqual(await page.locator('.marketing-menu-create a').evaluateAll(nodes => nodes.map(n => n.getAttribute('href'))), targets);
            const quick = page.locator('.marketing-menu-create');
            assert.ok(await quick.locator('a').evaluateAll(nodes => nodes.every(node =>
              node.scrollWidth <= node.clientWidth + 1 && node.getBoundingClientRect().right <= innerWidth
            )), locale + ' quick links fit on a ' + width + 'px screen');
            if (width === 320) {
              await quick.getByRole('link', {name:'Studio', exact:true}).click();
              assert.equal(new URL(page.url()).pathname, '/app/studio');
              await quick.waitFor({state:'hidden'});
              assert.deepEqual(await page.evaluate(() => (window as any).__fixtureHydrationErrors), []);
              continue;
            }
            await page.locator('summary[aria-controls="mobile-tools-panel"]').click();
          } else {
            await page.locator('button[aria-controls="marketing-tools-dropdown"]').press('ArrowDown');
            await page.keyboard.press('Tab');
            assert.equal(await page.locator(':focus').getAttribute('href'), '/app');
          }
          const panel = page.locator(mobile ? '#mobile-tools-panel .fly-panel' : '#marketing-tools-dropdown .fly-panel');
          await panel.waitFor();
          const links = await panel.locator('a').evaluateAll(nodes => nodes.map(n => [n.textContent, n.getAttribute('href')]));
          assert.deepEqual(links.slice(0, 4), [...labels, 'Studio'].map((label, i) => [label, targets[i]]));
          assert.equal(await panel.locator('a[href^="/app"]').count(), 4);
          const editor = panel.locator('a[href="/app/studio"]');
          assert.equal(await editor.getAttribute('data-entry'), 'studio');
          assert.equal(await editor.evaluate(el=>getComputedStyle(el).fontWeight),
            await panel.locator('a[href="/app/audio"]').evaluate(el=>getComputedStyle(el).fontWeight));
          const destination = mobile ? '/app' : '/app/studio';
          await panel.locator('a[href="'+destination+'"]').click();
          assert.equal(new URL(page.url()).pathname, destination);
          await panel.waitFor({ state: 'hidden' });
          assert.deepEqual(await page.evaluate(() => (window as any).__fixtureHydrationErrors), []);
        }
      } finally { await page.close(); await fixture.close(); }
    }
  } finally { await browser.close(); }
});

test('published editorial menus keep the same destinations before hydration, on desktop and in the mobile submenus', async () => {
  const navigation = cinemaHeader('en');
  const fixture = await createMarketingNavigationBrowserFixture({ navigation });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    await page.route('https://**/*', route => route.abort());
    await page.goto(fixture.url, { waitUntil: 'commit' });
    const panels = page.locator('.marketing-mega-menu[data-editorial]');
    await panels.last().waitFor({ state: 'attached' });
    assert.equal(await panels.count(), 5);
    assert.equal(await panels.locator('img,svg,.marketing-entry-picto').count(), 0);
    const before = await panels.evaluateAll(nodes => nodes.map(node =>
      [...node.querySelectorAll('a')].map(link => link.getAttribute('href')).sort()));
    fixture.releaseHydration();
    await page.waitForFunction(() => !!(window as any).__fixtureHydrated);
    const keys = ['models', 'examples', 'compare', 'tools', 'connect'];
    for (const [index, key] of keys.entries()) {
      const trigger = page.locator(`button[aria-controls="marketing-${key}-dropdown"]`);
      const panel = panels.nth(index);
      await trigger.focus();
      await page.keyboard.press('ArrowDown');
      await panel.waitFor({ state: 'visible' });
      assert.equal(await panel.locator('.fly-list').count(), key === 'connect' ? 2 : 3);
      assert.equal(await panel.locator('.fly-feature img').count(), key === 'connect' ? 2 : 1);
      assert.equal(await panel.locator('.fly-feature img[alt=""][aria-hidden="true"]').count(), key === 'connect' ? 2 : 1);
      assert.equal(await panel.locator('.fly-all').count(), 1);
      assert.deepEqual(await panel.locator('a').evaluateAll(nodes => nodes.map(n => n.getAttribute('href')).sort()), before[index]);
      assert.equal(await panel.evaluate(n => n.scrollWidth - n.clientWidth), 0);
      await page.keyboard.press('Tab');
      assert.ok(await panel.evaluate(n => n.contains(document.activeElement)));
      await page.keyboard.press('Escape');
      assert.equal(await trigger.evaluate(n => n === document.activeElement), true);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('header .marketing-menu-invoker').click();
    for (const [index, key] of keys.entries()) {
      const section = page.locator(`details[data-menu-section="${key}"]`);
      await section.locator('summary').click();
      await section.locator('.fly-panel').waitFor();
      assert.equal(await section.locator('.fly-back').isVisible(), true);
      assert.deepEqual(await section.locator('a').evaluateAll(nodes => nodes.map(n => n.getAttribute('href')).sort()), before[index]);
      await section.locator('.fly-back').click();
      await section.locator('.fly-panel').waitFor({ state: 'detached' });
    }
    assert.deepEqual(await page.evaluate(() => (window as any).__fixtureHydrationErrors), []);
  } finally { await browser.close(); await fixture.close(); }
});
