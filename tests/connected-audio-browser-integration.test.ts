import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { startStudioIntegrationRuntime } from './helpers/studio-integration-runtime';
import { startStudioConnectedBrowserFixture } from './helpers/studio-connected-browser-fixture';
import { STUDIO_FIXTURE_OWNERS } from './helpers/studio-auth-fixture';
import { STUDIO_PRIVATE_MEDIA_HOST } from './helpers/studio-private-storage-fixture';
import { insertAudioEnginePrice } from './helpers/audio-price-fixture';
import { audioTestSignal } from './helpers/audio-test-signal';
import type { DisposablePostgres } from './helpers/disposable-postgres';

const owner = STUDIO_FIXTURE_OWNERS[0];
const sample = `https://${STUDIO_PRIVATE_MEDIA_HOST}/media-assets/${owner}/speech.wav`;
const alice = 'Xb7hH8MSUJpSbSDYk0k2';

async function initializeDatabase(db: DisposablePostgres) {
  // Called only after the runtime verifies its new socket-only PostgreSQL cluster.
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = db.databaseUrl;
  const { getDb } = await import('../frontend/src/lib/db');
  try {
    const { ensureBillingCoreSchema } = await import('../frontend/src/lib/schema/billing-core-schema');
    const { ensureAssetSchema, ensureMediaLibrarySchema } = await import('../frontend/src/lib/schema');
    await ensureBillingCoreSchema();
    await ensureAssetSchema();
    await ensureMediaLibrarySchema();
  } finally {
    await getDb().end();
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
  }
  for (const migration of [
    '00_create_profiles',
    '01_legal_documents',
    '02_user_consents',
    '04_profiles_timestamps',
    '12_app_settings',
    '26_studio_projects',
    '29_mcp_audit_events',
    '30_mcp_paid_generation',
    '39_mcp_quote_lifetime',
    '41_mcp_client_family',
    '42_studio_connected_montages',
    '47_generation_poll_state',
    '49_studio_generation_scope',
    '50_studio_image_conversation',
    '51_studio_image_model_usage',
    '52_studio_conversation_runs',
    '53_studio_media_generation_scope',
  ]) {
    await db.pool.query(await readFile(`neon/migrations/${migration}.sql`, 'utf8'));
  }
  await db.pool.query(
    `INSERT INTO media_assets(id, public_id, user_id, kind, url, source, metadata)
    VALUES('sample',$1,$2,'audio',$3,'upload','{}')`,
    ['ma_' + 'a'.repeat(32), owner, sample],
  );
  const recording = {
    pack: 'voice_only',
    voiceMode: 'clone',
    voiceModel: 'seed-1.5',
    script: 'An old line.',
    refs: { voiceSampleUrl: sample },
  };
  for (const [id, settings] of [
    ['recorded', recording],
    ['long-read', { pack: 'voice_only', voiceModel: 'seed', script: 'A'.repeat(2048), language: 'english' }],
    ['music', { pack: 'music_only', prompt: 'An old track.' }],
  ] as const) {
    const url = `https://${STUDIO_PRIVATE_MEDIA_HOST}/renders/${owner}/${id}.mp3`;
    await db.pool.query(
      `INSERT INTO app_jobs(job_id,user_id,surface,status,engine_id,engine_label,duration_sec,
        prompt,thumb_url,audio_url,settings_snapshot,progress,visibility)
      VALUES($1,$2,'audio','completed',$3,'Audio',8,'Archive','',$4,$5,100,'private')`,
      [id, owner, id === 'music' ? 'audio-music-only' : 'audio-voice-only', url, settings],
    );
    await db.pool.query(
      `INSERT INTO job_outputs(id,job_id,user_id,kind,url,position)
      VALUES($1,$2,$3,'audio',$4,0)`,
      [id + '-output', id, owner, url],
    );
  }
}

async function isolateShell(page: Page, origin: string) {
  const unrelated = new Map<string, object>([
    ['/api/member-status', { tier: 'Member' }],
    ['/api/wallet', { balance: 0, balanceCents: 0, currency: 'USD' }],
    ['/api/admin/access', { ok: false }],
    ['/api/legal/reconsent', { ok: true, needsReconsent: false, documents: [] }],
    ['/api/legal/cookies/version', { ok: true, version: 'offline' }],
    ['/api/jobs', { ok: true, jobs: [], items: [], nextCursor: null, hasMore: false }],
  ]);
  await page.route(
    (url) => url.origin === origin && unrelated.has(url.pathname),
    (route) => route.fulfill({ json: unrelated.get(new URL(route.request().url()).pathname) }),
  );
  await page.route('https://va.vercel-scripts.com/**', (r) => r.fulfill({ body: '', contentType: 'text/javascript' }));
}

test(
  'Audio in authenticated Next restores Media, auditions an original and reprices the same speaker without submitting',
  { timeout: 420000 },
  async (t) => {
    const runtime = await startStudioIntegrationRuntime({
      mcp: {},
      privateStorage: true,
      audioQuotesOnly: true,
      initializeDatabase,
    });
    let browser: Awaited<ReturnType<typeof startStudioConnectedBrowserFixture>> | undefined;
    t.after(async () => {
      try {
        await browser?.close();
      } finally {
        await runtime.close();
      }
    });
    browser = await startStudioConnectedBrowserFixture({ runtime });
    const session = runtime.auth.createSession(owner, { clientId: 'audio-browser' });
    const { page } = await browser.newContext(session, {
      viewport: { width: 390, height: 844 },
      locale: 'en-US',
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(45000);
    page.setDefaultNavigationTimeout(180000);
    const errors: string[] = [];
    const takePath = '/api/audio/media/recorded?kind=audio';
    let plays = 0;
    let samples = 0;
    let quotes = 0;
    await isolateShell(page, runtime.browserOrigin);
    page.on('pageerror', (err) => errors.push(err.name));
    await page.route('**/api/audio/**', async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      // No real uploads, media probes, provider calls, previews or paid submissions.
      if (
        path === '/api/audio/quote' &&
        !request.postDataJSON().voiceSampleUrl &&
        !request.postDataJSON().sourceVideoUrl
      ) {
        quotes++;
        return route.fallback();
      }
      if (request.method() === 'GET' && request.url() === runtime.browserOrigin + takePath) {
        // Verify the authenticated route and its exact, temporary grant without
        // following the redirect. Play a local WAV in place of its private bytes.
        const response = await route.fetch({ maxRedirects: 0 });
        const location = new URL(response.headers().location ?? '/', runtime.browserOrigin);
        if (
          response.status() === 307 &&
          response.headers()['cache-control'] === 'private, no-store' &&
          location.origin + location.pathname === `https://${STUDIO_PRIVATE_MEDIA_HOST}/renders/${owner}/recorded.mp3` &&
          location.searchParams.has('X-Amz-Signature')
        ) {
          plays++;
          return route.fulfill({ body: audioTestSignal(), contentType: 'audio/wav' });
        }
      }
      errors.push(path);
      return route.abort();
    });
    await page.route(
      (url) => url.origin + url.pathname === sample,
      (route) => {
        const url = new URL(route.request().url());
        if (!url.searchParams.has('X-Amz-Signature')) errors.push('unsigned original');
        samples++;
        return route.fulfill({ body: audioTestSignal(), contentType: 'audio/wav' });
      },
    );
    const button = (name: string) => page.getByRole('button', { name, exact: true });
    const tab = (name: string) =>
      page.getByRole('navigation', { name: 'Audio', exact: true }).getByRole('button', { name, exact: true });
    const generate = page.locator('button.app-generation-action');
    const prompt = page.locator('#audio-creation-text');
    const open = (query: string) => page.goto('/app/audio?' + query, { waitUntil: 'domcontentloaded' });
    const checkQuote = async (change: () => Promise<unknown>, pack: string, cents: number, alternate: number) => {
      const [response] = await Promise.all([
        page.waitForResponse(
          (r) => new URL(r.url()).pathname === '/api/audio/quote' && r.request().postDataJSON().pack === pack,
        ),
        change(),
      ]);
      assert.equal(response.status(), 200);
      const { pricing, comparison, inputKey } = await response.json();
      assert.equal(pricing.totalCents, cents);
      assert.equal(comparison.totalCents, alternate);
      assert.equal(comparison.inputKey, undefined);
      assert.ok(inputKey);
      await expect(generate, { timeout: 15000 }).toBeEnabled();
      await expect(generate).toContainText((cents / 100).toFixed(2));
      const choices = page.getByRole('group', { name: 'Rendering' });
      if (cents === alternate) {
        await expect(choices).toContainText('Same price');
        await expect(choices.getByRole('button', { name: 'Alternative' })).toBeEnabled();
        await expect(choices).not.toContainText('Economy');
        await expect(choices).not.toContainText((cents / 100).toFixed(2));
      } else {
        await expect(choices).toContainText((alternate / 100).toFixed(2));
      }
      return { inputKey, body: response.request().postDataJSON() };
    };

    const [detail] = await Promise.all([
      page.waitForResponse((r) => new URL(r.url()).pathname === '/api/jobs/recorded', { timeout: 180000 }),
      open('job=recorded'),
    ]);
    assert.equal(detail.status(), 200);
    assert.equal((await detail.json()).voiceSampleAccess?.readAccessRef?.kind, 'audio');
    await button('New line with this voice').waitFor();
    if (await button('Reject all').isVisible()) await button('Reject all').click();
    await button('New line with this voice').click();
    await expect(prompt).toHaveValue('');
    await expect(generate).toBeDisabled();
    const play = page.locator('#audio-voice-reference button[aria-label*=" · "]').first();
    await play.waitFor();
    assert.equal(samples, 0);
    await play.click();
    await page.waitForFunction(() => Array.from(document.querySelectorAll('audio')).some((el) => el.currentTime > 0));
    assert.ok(samples > 0);
    assert.equal(quotes, 0);
    assert.doesNotMatch(await page.evaluate(() => JSON.stringify(localStorage)), /X-Amz-Signature/);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await play.waitFor();
    await page.locator('#audio-voice-reference').getByRole('button', { name: 'Remove', exact: true }).click();
    await button('Voice · Brian').waitFor();
    await page
      .getByRole('group', { name: 'Compare voices', exact: true })
      .getByRole('button', { name: 'Feminine' })
      .click();
    const dialog = page.getByRole('dialog', { name: 'Compare voices' });
    await expect(dialog.getByRole('listitem')).toHaveCount(6);
    assert.equal(quotes, 0);
    await dialog.getByRole('button', { name: 'Select Alice' }).click();
    await button('Voice · Alice').waitFor();
    const line = 'The last train is still here. We can make it if we run. '.repeat(20).slice(0, 1000);
    // A fresh install has its own Audio policy. Recreate an older installation
    // in the same disposable database, keeping the exact speaker and script.
    const installed = await checkQuote(() => prompt.fill(line), 'voice_only', 25, 15);
    assert.equal(installed.body.elevenVoiceId, alice);
    await prompt.clear();
    await expect(generate).toBeDisabled();
    const removed = await runtime.database.pool.query(
      "DELETE FROM app_pricing_rules WHERE id='admin-audio-generation' AND engine_id='audio-generation'",
    );
    assert.equal(removed.rowCount, 1);
    const inherited = await checkQuote(() => prompt.fill(line), 'voice_only', 10, 5);
    assert.equal(inherited.body.elevenVoiceId, alice);
    await prompt.clear();
    await expect(generate).toBeDisabled();
    await runtime.database.pool.query("UPDATE app_pricing_rules SET margin_percent=0.3 WHERE id='default'");
    await runtime.database.pool.query(`INSERT INTO app_pricing_rules
      (id,engine_id,mode,resolution,compatibility_profile,margin_percent,margin_flat_cents,currency,effective_from)
      VALUES ('browser-voice','audio-generation','voice_only','audio','audio-tripled-rounded',2,0,'USD',now())`);
    const quality = await checkQuote(() => prompt.fill(line), 'voice_only', 25, 15);
    const economy = await checkQuote(() => page.getByRole('button', { name: /^Economy/ }).click(), 'voice_only', 15, 25);
    assert.notEqual(quality.inputKey, economy.inputKey);
    for (const quote of [quality, economy]) {
      assert.equal(quote.body.elevenVoiceId, alice);
      assert.equal(quote.body.voiceGender, undefined);
      assert.equal(quote.body.script, line.trim());
    }
    assert.equal(economy.body.voiceModel, 'eleven-v4-turbo');
    await page.locator('[role=tab][id$="-milo-tab"]').first().click();
    await page.locator('[role=tab][id$="-prompt-tab"]').first().click();
    await expect(prompt).toHaveValue(line);
    await button('My voice').click();
    await expect(generate).toBeDisabled();
    await button('Back to voices').click();
    await button('Voice · Alice').waitFor();
    await button('Voice · Alice').click();
    await dialog.getByRole('button', { name: 'Masculine', exact: true }).click();
    const [directed] = await Promise.all([
      page.waitForResponse(r => new URL(r.url()).pathname === '/api/audio/quote' && r.request().postDataJSON().voiceModel === 'seed-1.5'),
      dialog.getByRole('button', { name: 'Shape a masculine voice' }).click(),
    ]);
    assert.equal(directed.status(), 200);
    const input = directed.request().postDataJSON();
    assert.equal(input.voiceGender, 'male');
    assert.equal(input.elevenVoiceId, undefined);
    assert.equal(input.script, line.trim());
    assert.equal(input.voiceSampleUrl, undefined);
    const directedQuote = await directed.json();
    assert.ok(directedQuote.inputKey);
    await expect(generate).toContainText((directedQuote.pricing.totalCents / 100).toFixed(2));
    await expect(page.getByRole('group', {name:'Voice type'}).getByRole('button', {name:'Masculine'})).toHaveAttribute('aria-pressed','true');
    await button('Choose a voice').click();
    await expect(dialog.getByRole('listitem')).toHaveCount(18);
    const restoredAlice = await checkQuote(() => dialog.getByRole('button', {name:'Select Alice'}).click(), 'voice_only', 15, 25);
    assert.equal(restoredAlice.body.elevenVoiceId, alice);
    assert.equal(restoredAlice.body.voiceModel, 'eleven-v4-turbo');
    assert.equal(restoredAlice.body.voiceGender, undefined);
    await expect(prompt).toHaveValue(line);
    await open('job=music&context=library');
    await page.locator('[data-audio-creation=music]').waitFor();
    assert.equal(new URL(page.url()).searchParams.get('context'), 'library');
    await expect(prompt).toHaveValue('');
    await page.setViewportSize({ width: 1280, height: 800 });
    await checkQuote(() => button('Pop').click(), 'music_only', 15, 10);
    const style = await prompt.inputValue();
    await button('With vocals').click();
    await expect(prompt).toHaveValue(style);
    const lyrics = page.locator('#audio-creation-lyrics');
    await checkQuote(() => lyrics.fill('Turn around, turn around, the last train is here.'), 'song', 10, 5);
    await button('Instrumental').click();
    await expect(prompt).toHaveValue(style);
    await button('With vocals').click();
    await expect(lyrics).toHaveValue('Turn around, turn around, the last train is here.');
    await tab('Sound effects').click();
    const impact = await checkQuote(() => button('Impact').click(), 'sfx_only', 5, 5);
    assert.equal(impact.body.durationSec, 8);
    assert.match(impact.body.prompt, /impact/i);
    const alternateImpact = await checkQuote(() => button('Alternative').click(), 'sfx_only', 5, 5);
    assert.notEqual(alternateImpact.inputKey, impact.inputKey);
    assert.notEqual(alternateImpact.body.soundModel, impact.body.soundModel);
    assert.equal(alternateImpact.body.prompt, impact.body.prompt);
    await tab('Ambiences').click();
    const forest = await checkQuote(() => button('Forest').click(), 'ambience_only', 5, 5);
    assert.equal(forest.body.durationSec, 60);
    assert.match(forest.body.prompt, /trees/i);

    // Reopen the very same drafts after the scoped price change. The old
    // equal-priced effect now has a cheaper choice, already selected.
    await insertAudioEnginePrice(runtime.database);
    await checkQuote(() => tab('Music').click(), 'song', 20, 5);
    await expect(lyrics).toHaveValue('Turn around, turn around, the last train is here.');
    await checkQuote(() => button('Instrumental').click(), 'music_only', 30, 15);
    await expect(prompt).toHaveValue(style);
    const cheaper = await checkQuote(() => tab('Sound effects').click(), 'sfx_only', 5, 15);
    assert.equal(cheaper.body.soundModel, alternateImpact.body.soundModel);
    assert.equal(cheaper.body.prompt, impact.body.prompt);
    await expect(page.getByRole('button', { name: /^Economy/ })).toHaveAttribute('aria-pressed', 'true');
    await checkQuote(() => page.getByRole('button', { name: /^Quality/ }).click(), 'sfx_only', 15, 5);
    const repriced = await checkQuote(() => tab('Ambiences').click(), 'ambience_only', 15, 10);
    assert.equal(repriced.body.prompt, forest.body.prompt);
    await checkQuote(() => tab('Voice over').click(), 'voice_only', 15, 25);
    await button('Voice · Alice').waitFor();
    await expect(prompt).toHaveValue(line);

    // The recorded take is still playable if its original speaker was removed.
    // Never quote its text with a replacement speaker until the user chooses one.
    await runtime.database.pool.query("UPDATE media_assets SET deleted_at=now() WHERE id='sample'");
    const [unavailable] = await Promise.all([
      page.waitForResponse((r) => new URL(r.url()).pathname === '/api/jobs/recorded'),
      open('job=recorded&reuse=1'),
    ]);
    assert.equal(unavailable.status(), 200);
    assert.equal((await unavailable.json()).voiceSampleAccess, null);
    await expect(prompt, { timeout: 30000 }).toHaveValue('An old line.');
    await expect(generate).toBeDisabled();
    await expect(generate).toContainText('Add a sample');
    await expect(button('New line with this voice')).toHaveCount(0);
    assert.equal(new URL(page.url()).searchParams.has('reuse'), false);
    assert.equal(plays, 0);
    const oldTake = page.locator('aside[aria-label="Listen"]');
    await oldTake.getByRole('button', { name: 'Listen', exact: true }).click();
    await page.waitForFunction(
      () => document.querySelector<HTMLAudioElement>('aside audio[aria-label="Original audio"]')!.currentTime > 0,
    );
    assert.ok(plays > 0);
    await button('Back to voices').click();
    await button('Voice · Alice').waitFor();
    await expect(prompt).toHaveValue('An old line.');
    // An old take can exceed the remaining space after applying the direction.
    // Keep every word and the original voice, then quote only after the user edits.
    await expect(generate).toBeEnabled();
    const beforeLongRead = quotes;
    await open('job=long-read&reuse=1');
    await expect(prompt, { timeout: 30000 }).toHaveValue('A'.repeat(2048));
    await expect(prompt).toHaveAttribute('aria-invalid', 'true');
    await expect(generate).toBeDisabled();
    await expect(generate).toContainText('Shorten the script');
    const limit = Number((await page.locator('[data-composer-prompt-count]').textContent())?.split('/')[1]);
    assert.ok(limit > 1700 && limit < 2048);
    assert.equal(quotes, beforeLongRead);
    const [recovered] = await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname === '/api/audio/quote'),
      prompt.fill('A'.repeat(limit)),
    ]);
    assert.equal(recovered.status(), 200);
    assert.equal(recovered.request().postDataJSON().voiceModel, 'seed');
    assert.equal(recovered.request().postDataJSON().script.length, limit);
    await expect(generate).toBeEnabled();
    assert.equal(quotes, beforeLongRead + 1);
    const otherSession = runtime.auth.createSession(STUDIO_FIXTURE_OWNERS[1], { clientId: 'audio-browser-other' });
    const other = await browser.newContext(otherSession);
    const denied = await other.page.request.get(takePath, { maxRedirects: 0 });
    assert.equal(denied.status(), 404);
    assert.equal(denied.headers().location, undefined);
    assert.deepEqual(errors, []);
    assert.doesNotMatch(runtime.readLogs(), /pricing_rules_query_failed/);
    assert.equal((await runtime.database.pool.query('SELECT count(*)::int AS n FROM app_jobs')).rows[0].n, 3);
  },
);
