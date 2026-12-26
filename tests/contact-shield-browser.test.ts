import assert from 'node:assert/strict';
import test from 'node:test';
import { resolve } from 'node:path';
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';

test('contact checks only after interaction, preserves drafts and sends once in all locales', {timeout: 60_000}, async t => {
  const bundle = await build({
    stdin: { resolveDir: resolve('frontend'), loader: 'tsx', contents: `
      import {createRoot} from 'react-dom/client';
      import {ContactForm} from './app/(localized)/[locale]/(marketing)/contact/_components/ContactForm.client';
      createRoot(document.querySelector('main')).render(
        <ContactForm locale={location.pathname.slice(1,3)} siteKey="public-B" title="Contact" submit="Send" success="Done" sendError="Error">
          <textarea name="message" required />
        </ContactForm>);
    ` },
    write: false, bundle: true, platform: 'browser', jsx: 'automatic', tsconfig: 'frontend/tsconfig.json',
    define: { 'process.env': '{}', 'process.env.NODE_ENV': '"production"' },
  });
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const [locale, text] of [['fr','Trop de tentatives'],['en','Too many attempts'],['es','Demasiados intentos']]) {
    const page = await browser.newPage({viewport:{width:360,height:720}});
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    let posts = 0;
    let scripts = 0;
    let unavailable = true;
    await page.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.pathname === '/' + locale) return route.fulfill({ contentType:'text/html', body:'<main></main>' });
      if (url.pathname === '/api/turnstile/config') return route.fulfill({
        status: unavailable ? 503 : 200, json:{ activeSiteKey:'public-B', acceptedSiteKeys:['public-B'] },
      });
      if (url.hostname === 'challenges.cloudflare.com') {
        scripts++;
        return route.fulfill({contentType:'text/javascript',body:`
          window.turnstile = {render(el,options) {
            window.challenge = options;
            options.callback('approved-' + options.action);
            return 'test';
          }, remove() {}};
        `});
      }
      if (url.pathname === '/api/contact') {
        posts++;
        assert.ok(req.postData()?.includes('approved-contact'));
        assert.ok(req.postData()?.includes('keep my draft'));
        return posts === 1 ? route.fulfill({status:429,json:{ok:false,error:'rate_limited'}})
          : route.fulfill({json:{ok:true}});
      }
      return route.abort();
    });
    await page.goto('https://maxvideoai.test/' + locale);
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    const button = page.locator('button[type=submit]');
    const message = page.locator('textarea');
    await expect(button).toBeDisabled();
    assert.equal(scripts,0);
    await message.fill('keep my draft');
    await expect(button).toBeDisabled();
    unavailable = false;
    await page.locator('button[type=button]').click();
    await expect(button).toBeEnabled();
    await page.evaluate(() => (window as any).challenge['expired-callback']());
    await expect(button).toBeDisabled();
    await page.evaluate(() => (window as any).challenge.callback('approved-contact'));
    await button.click();
    await expect(page.getByRole('alert')).toContainText(text);
    await expect(message).toHaveValue('keep my draft');
    await expect(button).toBeEnabled();
    await page.locator('form').evaluate((form: HTMLFormElement) => {form.requestSubmit(); form.requestSubmit();});
    await expect(page.getByRole('status')).toHaveText('Done');
    await expect(message).toHaveValue('');
    assert.equal(posts,2);
    assert.equal(scripts,1);
    assert.deepEqual(errors,[]);
    await page.close();
  }
});
