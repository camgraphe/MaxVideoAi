import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import { chromium, webkit, expect, type Page } from '@playwright/test';
import { listFalEngines } from '../frontend/src/config/falEngines';
import { startWorkspaceReferenceFixture } from './helpers/workspace-reference-browser-fixture';

// Real /app entry, bootstrap, Create editor, composer, preflight, submission and both status readers.
// Only the Next host, the signed-in identity and the HTTP responses are synthetic.
const source = `
import { createRoot } from 'react-dom/client';
import { PathnameContext, SearchParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { I18nProvider } from './lib/i18n/I18nProvider';
import WorkspaceEntry from './app/(core)/(workspace)/app/WorkspaceEntry';
const locale = new URLSearchParams(location.search).get('lang');
const dictionary = globalThis.fixtureConfig[locale];
document.title = 'Create · MaxVideoAI';
const noop = () => {};
createRoot(document.getElementById('root')).render(
  <I18nProvider locale={locale} dictionary={dictionary} fallback={{}}>
    <PathnameContext.Provider value="/app">
      <SearchParamsContext.Provider value={new URLSearchParams()}>
        <AppRouterContext.Provider value={{prefetch:noop, push:noop, replace:noop, refresh:noop}}>
          <WorkspaceEntry />
        </AppRouterContext.Provider>
      </SearchParamsContext.Provider>
    </PathnameContext.Provider>
  </I18nProvider>
);`;
const session = { user: { id: 'local-create-review' }, access_token: 'fixture-only' };
const hostModules = {
  '@/hooks/useRequireAuth': `const session=${JSON.stringify(session)};
    export const useRequireAuth=()=>({authStatus:'authed',loading:false,user:session.user,userId:session.user.id,session});`,
  '@/lib/supabaseClient': `const session=${JSON.stringify(session)};
    export const supabase={auth:{getSession:async()=>({data:{session}}),
      getUser:async()=>({data:{user:session.user}}),
      onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}};`,
  '@/lib/supabaseClientLoader': `import {supabase} from '@/lib/supabaseClient'; export const loadSupabaseClient=async()=>supabase;`,
};
const evidence = process.env.WORKSPACE_CREATE_REVIEW_DIR;
async function capture(page: Page, name: string) {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.screenshot({ path: join(evidence, name + '.png'), animations: 'disabled' });
}

const scenarios = {
  fr: { initial: 'Un bateau en papier sur le lac', edited: 'Un bateau bleu sur le lac au matin',
    label: /Revoir le prix/i, reason: /erreur du service/i, confirm: /Confirmer.*0[.,]84/i, cancel: /Retour au brouillon/i },
  en: { initial: 'A paper boat on a lake', edited: 'A blue boat in the morning',
    label: /Review price/i, reason: /reason could not be confirmed/i, confirm: /Confirm.*0[.,]84/i, cancel: /Back to draft/i },
  es: { initial: 'Un barco de papel en el lago', edited: 'Un barco azul al amanecer',
    label: /Revisar precio/i, reason: /imagen que falta/i, confirm: /Confirmar.*0[.,]84/i, cancel: /Volver al borrador/i },
};

test('Create failure recovery through /app', { timeout: 120_000 }, async t => {
  const dictionaries = Object.fromEntries(await Promise.all(Object.keys(scenarios).map(async locale =>
    [locale, JSON.parse(await readFile('frontend/messages/' + locale + '.json', 'utf8'))])));
  const engine = listFalEngines().find(row => row.id === 'wan-3')!.engine;
  const fixture = await startWorkspaceReferenceFixture({ source, config: dictionaries, hostModules, assistanceLive: true, appMenu: 'v3' });
  const engineUnderTest = process.env.WORKSPACE_CREATE_REVIEW_BROWSER === 'webkit' ? webkit : chromium;
  const browser = await engineUnderTest.launch();
  t.diagnostic(engineUnderTest.name() + ' ' + browser.version());
  t.after(async () => { await browser.close(); await fixture.close(); });

  for (const scenario of ['fr', 'en', 'es', 'policy-fr', 'policy-en', 'policy-es', 'policy-refund-fr', 'policy-refund-en', 'policy-refund-es', 'unsettled', 'manual', 'unrelated', 'immediate', 'not-charged', 'platform', 'unknown-request'] as const) {
    await t.test(scenario, async child => {
      const refusal = scenario.startsWith('policy-');
      const policyRefund = scenario.startsWith('policy-refund-');
      const locale = scenario === 'immediate' || scenario.endsWith('-fr') || scenario === 'fr' ? 'fr'
        : scenario === 'es' || scenario.endsWith('-es') ? 'es' : 'en';
      const copy = scenarios[locale];
      const mobile = locale === 'es';
      const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 };
      const page = await browser.newPage({ viewport, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
      child.after(() => page.close());
      const errors: string[] = [], calls: string[] = [], prompts: string[] = [], revisions: string[] = [];
      let quotes = 0, terminal = false, quoteError = false, ttlSec = 60;
      let release!: () => void;
      const firstStatus = new Promise<void>(resolve => { release = resolve; });
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', msg => {
        if (['warning', 'error'].includes(msg.type()) && !/409|422/.test(msg.text())) errors.push(msg.text().slice(0,150));
      });
      const result = {
        ok: true, jobId: scenario === 'unrelated' ? 'job_unrelated' : 'job_local_1', status: scenario === 'manual' ? 'pending' : 'failed',
        paymentStatus: scenario === 'platform' ? 'platform' : (refusal && !policyRefund) || ['unsettled', 'manual'].includes(scenario) ? 'paid_wallet' : 'refunded_wallet',
        ...(scenario === 'manual' ? { outputPreparationState: 'manual_review' } : { message: refusal
          ? 'This request was blocked by safety checks. PRIVATE_PROVIDER_DETAIL' : 'PRIVATE_PROVIDER_DETAIL' }),
        settingsSnapshot: refusal && locale === 'es' ? { providerFailure: { failureCode: 'PRIVATE_PROVIDER_CODE' } }
          : locale === 'en' || refusal ? {} : { providerFailure: {
          failureCode: locale === 'es' ? 'missing_image_reference' : 'generation_service_error' } },
      };
      await page.route('**/*', async route => {
        const request = route.request();
        const url = new URL(request.url());
        if (url.origin !== fixture.url) { errors.push('external ' + url.origin); return route.abort(); }
        const path = url.pathname;
        if (!path.startsWith('/api/')) return route.continue();
        calls.push(request.method() + ' ' + path);
        const reply = (json: unknown) => route.fulfill({ json });
        if (path === '/api/engines') return reply({ engines: [engine] });
        if (path === '/api/engines/averages') return reply({ averages: {} });
        if (path === '/api/jobs') return reply({ jobs: [], nextCursor: null });
        if (path === '/api/wallet') return reply({ balanceCents: 1200, currency: 'USD' });
        if (path === '/api/preflight') {
          quotes++;
          if (quoteError) return reply({ ok: false, error: { code: 'PRICING_ERROR', message: 'Pricing unavailable' } });
          const total = terminal ? 84 : 57;
          return reply({ ok: true, total, currency: 'USD', ttlSec, pricing: { totalCents: total, currency: 'USD',
            meta: { pricingMode: 'manual_tariff', customerTariffRevision: terminal ? 12 : 11 } } });
        }
        if (path === '/api/generate') {
          prompts.push(request.postDataJSON().prompt);
          revisions.push(request.headers()['x-maxvideoai-customer-tariff']);
          if (prompts.length === 1 && (scenario === 'not-charged' || scenario === 'unknown-request')) {
            terminal = true;
            return route.fulfill({ status: 422, headers: scenario === 'not-charged'
              ? { 'x-maxvideoai-wallet-disposition': 'not-charged' } : {},
              json: { error: 'MEDIA_METADATA_UNVERIFIED', rejectedBeforeWalletReservation: true } });
          }
          if (scenario === 'immediate') { terminal = true; return reply({ ...result, failureCode: 'generation_service_error' }); }
          if (scenario === 'en' && prompts.length === 2) {
            return route.fulfill({ status: 409, json: { error: 'PRICING_REFRESH_REQUIRED' } });
          }
          return reply({ ok: true, jobId: 'job_local_' + prompts.length, status: 'pending', paymentStatus: 'paid_wallet' });
        }
        if (path === '/api/jobs/job_local_1') { await firstStatus; terminal = true; return reply(result); }
        if (path === '/api/media-library/recent-outputs') return reply({ ok: true, outputs: [], nextCursor: null });
        if (path === '/api/service-notice') return reply({ enabled: false });
        return reply({ ok: true, items: [], jobs: [], results: [], outputs: [] });
      });

      try {
        await page.goto(fixture.url + '/app?lang=' + locale);
        await expect(page).toHaveTitle('Create · MaxVideoAI');
        const editor = page.locator('textarea:visible').first();
        const generate = page.locator('button.app-generation-action');
        const modal = page.getByRole('dialog');

        const reason = page.locator('details:has(> summary > span):has(> p)');
        const summary = reason.locator('summary');
        await expect(editor).toBeVisible({ timeout: 10000 });
        await expect(page.getByRole('tab').filter({ hasText: /assistant|asistente/i }).first()).toBeVisible();
        await editor.fill(copy.initial);
        await expect(generate).toBeEnabled();
        await expect(generate).toContainText(/0[.,]57/);
        await generate.click();
        await expect.poll(() => prompts.length).toBe(1);
        if (!['immediate','not-charged','unknown-request'].includes(scenario)) {
          await expect(page.locator('button.app-generation-count')).toHaveText('1');
          if (locale === 'en' && scenario === 'en') await capture(page,'en-01-generation-en-cours');
        }
        release();
        // Changing text while a job is in flight also exercises the slower status reader.
        if (scenario === 'fr') await editor.fill(copy.edited);
        await expect.poll(() => terminal, { timeout: 18000 }).toBe(true);
        await expect(page.locator('body')).not.toContainText('PRIVATE_PROVIDER_DETAIL');
        if (scenario === 'manual' || scenario === 'unrelated') {
          await expect(page.getByText(/awaiting status|creation is on its way/i).first()).toBeVisible();
          await expect(editor).toHaveValue(copy.initial);
          await expect(reason).toHaveCount(0);
          await expect(generate).not.toContainText(copy.label);
        } else if (refusal) {
          const approved = {
            fr: 'Crédits remboursés · Votre brouillon est conservé.',
            en: 'Credits refunded · Your draft is still here.',
            es: 'Créditos reembolsados · Tu borrador sigue aquí.',
          }[locale];
          if (policyRefund) {
            await expect(generate).toBeEnabled();
            await expect(generate).toContainText(/0[.,]84/);
            await expect(summary).toHaveText(approved);
          } else {
            await expect(generate).toBeDisabled();
            await expect(summary).toContainText(/remboursement n’est pas encore confirmé|refund hasn’t been confirmed|reembolso aún no está confirmado/i);
            await expect(summary).not.toContainText(/crédits remboursés|credits refunded|créditos reembolsados|aucun crédit débité/i);
          }
          await expect(summary).not.toContainText(/transaction|transacción|portefeuille|wallet|billetera/i);
          const preview = page.getByText({
            fr: 'Le modèle a refusé cette demande lors des contrôles de sécurité.',
            en: 'The model declined this request during safety checks.',
            es: 'El modelo rechazó esta solicitud durante los controles de seguridad.',
          }[locale], { exact: true });
          await expect(preview).toBeVisible();
          await capture(page, scenario + '-summary');
          await summary.click();
          const explanation = await reason.locator('p').innerText();
          assert.match(explanation, /sans préciser|The model did not specify|sin indicar/);
          await expect(preview).toBeVisible();
          await expect(page.locator('body')).not.toContainText('PRIVATE_PROVIDER_CODE');
          await expect(editor).toHaveValue(copy.initial);
          await capture(page, scenario + '-details');
        } else if (['unsettled','platform','unknown-request'].includes(scenario)) {
          await expect(generate).toBeDisabled();
          await expect(summary).toContainText(/can’t retry yet/i);
          await expect(summary).not.toContainText(/check the previous|credits refunded|no credits charged/i);
          if (scenario !== 'unsettled') await expect(summary).not.toContainText(/refund/i);
          await generate.scrollIntoViewIfNeeded();
          await capture(page, scenario);
        } else {
          await expect(generate.locator('.app-generation-quote')).toBeVisible();
          await expect(generate).toContainText(/0[.,]84/);
          await expect(generate).toBeEnabled();
          await expect(modal).toHaveCount(0);
          await expect(editor).toHaveValue(scenario === 'fr' ? copy.edited : copy.initial);
          await expect(reason).toContainText(scenario === 'not-charged' ? /did not use wallet credits/i : copy.reason);
          if (scenario === 'not-charged') {
            await expect(summary).toHaveText('No credits charged · Your draft is still here.');
          }
          if (scenario !== 'fr') await editor.fill(copy.edited);
          await expect(generate).toBeEnabled();
          await generate.scrollIntoViewIfNeeded();
          await capture(page, scenario + '-02-prix-dans-generer');
          if (scenario === 'fr') {
            quoteError = true;
            await editor.fill(copy.initial);
            const refresh = page.getByRole('button',{name:'Actualiser le prix'});
            await expect(refresh).toBeVisible();
            await expect(generate).toBeDisabled();
            await expect(generate).not.toContainText(/0[.,]84/);
            quoteError = false;
            ttlSec = 1;
            await refresh.click();
            await expect(generate).toBeEnabled();
            await expect(refresh).toBeVisible();
            await expect(generate).toBeDisabled();
            ttlSec = 60;
            await editor.fill(copy.edited);
            await page.getByText('1x', { exact: true }).first().click();
            await page.getByRole('option').filter({ hasText: '2x' }).click();
            await expect(generate).toContainText(/1[.,]68/);
            await page.getByText('2x', { exact: true }).first().click();
            await page.getByRole('option').filter({ hasText: '1x' }).click();
          }
          await expect(generate).toBeEnabled();
          await expect(generate).toContainText(/0[.,]84/);
          assert.equal(prompts.length, 1);
          if (scenario === 'en') await generate.evaluate(el=>{(el as HTMLButtonElement).click(); (el as HTMLButtonElement).click();});
          else if (mobile) await generate.tap();
          else await generate.click();
          await expect.poll(() => prompts.length).toBe(2);
          await expect(modal).toHaveCount(0);
          assert.deepEqual(prompts, [copy.initial, copy.edited]);
          assert.deepEqual(revisions, ['11', '12']);
          if (scenario === 'en') {
            // A second rejection lacking first-party financial evidence cannot reopen the editor action.
            await expect(generate).toBeDisabled();
            await expect(reason).toContainText(/previous request/i);
          }
        }
        assert.equal(prompts.length, ['fr','es','en','immediate','not-charged'].includes(scenario) ? 2 : 1);
        assert.deepEqual(calls.filter(call => !call.startsWith('GET ') && !['POST /api/preflight','POST /api/generate'].includes(call)), []);
        await expect(page.locator('body')).not.toContainText('PRIVATE_PROVIDER_DETAIL');
        await expect(page.locator('nextjs-portal')).toHaveCount(0);
        assert.deepEqual(errors, []);
        child.diagnostic('preflights=' + quotes + ' | /api/generate=' + prompts.length + ' | tariff=' + revisions.join('→'));
      } catch (error) {
        console.log(scenario, calls.slice(0,40), errors.slice(0,5));
        await capture(page, scenario + '-debug');
        throw error;
      }
    });
  }
});
