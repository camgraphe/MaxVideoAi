import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import { startWorkspaceReferenceFixture } from './helpers/workspace-reference-browser-fixture';

const source = `import './components/admin-system/shell/admin-workspace.css';
import './components/admin-system/shell/admin-controls.css';
import './components/admin-system/shell/admin-register.css';
import './components/admin-system/shell/admin-report.css';
import {createRoot} from 'react-dom/client';
import {OpenAiPluginView} from './app/(core)/admin/mcp/openai/_components/OpenAiPluginView';
const report = { excludeInternal:false, window:{utc:true,period:'utcDay',date:'2026-12-26',maxDate:'2026-12-26',from:'2026-12-26T00:00:00Z',until:'2026-12-27T00:00:00Z'},
  consent:null,production:null,cohort:null,activity:{tools:[],active:3,technical:2,...globalThis.fixtureConfig} };
createRoot(document.getElementById('root')).render(
  <main className="admin-workspace" data-admin-theme="contrast" style={{display:'block',maxWidth:1120,margin:'0 auto',padding:16}}>
    <OpenAiPluginView report={report}/>
  </main>
);`;

test('plugin first-step counts distinguish unknown permission coverage from zero and sort on desktop and mobile', { timeout: 90_000 }, async t => {
  const fixture = await startWorkspaceReferenceFixture({ source, config: {
    firstSteps: [
      { step:'references', accounts:9, checked:null, succeeded:6, blocked:2, other:1 },
      { step:'preparation', accounts:7, checked:0, succeeded:3, blocked:4, other:0 },
    ],
    friction:{ affected:3, recovered:1, unobserved:2, observing:0, repeated:1 },
    zeroBalance:{ affected:4, resumed:1, unobserved:2, observing:1 },
    failures:7, calls:28, internalCalls:8, internalFailures:2, failureDetails:[
      { tool:'compare_generation_prices', code:'PARAMETER_INVALID', calls:2, accounts:2, internal:true, diagnostic:null,model:'happywan',lastAt:'2026-12-26T09:00:00Z' },
      { tool:'prepare_audio_generation', code:'PARAMETER_INVALID', calls:5, accounts:1, internal:false, diagnostic:'audio_mood',model:null,lastAt:'2026-12-26T23:59:00Z' },
    ],
  } });
  t.after(() => fixture.close());
  const browser = await chromium.launch({ headless:true });
  t.after(() => browser.close());
  for (const width of [1440,390,320]) {
    const page = await browser.newPage({ viewport:{ width,height:940 } });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(fixture.url+'#erreurs');
    await expect(page.getByRole('tab',{name:'Essais et erreurs'})).toHaveAttribute('aria-selected','true');
    await expect(page.getByLabel('Jour observé')).toHaveValue('2026-12-26');
    await expect(page.getByRole('link',{name:'Admin inclus',exact:true})).toHaveAttribute('href','?range=utcDay&date=2026-12-26&excludeAdmin=1#erreurs');
    await expect(page.getByRole('link',{name:'Télécharger le relevé JSON'})).toHaveAttribute('href','/admin/mcp/openai/export?range=utcDay&excludeAdmin=0&date=2026-12-26');
    const table = page.getByRole('table', { name:'Vérifications avant le premier essai' });
    await expect(page.getByRole('link',{ name:'Isoler les appels hors admin' })).toHaveAttribute('href','?range=utcDay&excludeAdmin=1&date=2026-12-26#erreurs');
    await expect(page.getByRole('table',{ name:'Causes signalées' })).toContainText('Ambiance ou intensité');
    await expect(page.getByText('5 / 20 · 25 %')).toBeVisible();
    const filter = page.getByLabel('Filtrer par outil, erreur ou modèle');
    await filter.fill('happywan');
    const details = page.getByRole('table',{name:'Causes signalées'});
    await expect(details.locator('tbody tr')).toHaveCount(1);
    await expect(details).toContainText('09:00');
    await filter.fill('');
    const rows = table.locator('tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('td')).toHaveText(['Import ou lien d’envoi','9','—','6','2','1']);
    await expect(rows.nth(1).locator('td')).toHaveText(['Demande de devis','7','0','3','4','0']);
    await table.getByRole('button', { name:'Blocage ciblé' }).click();
    await expect(rows.nth(0).locator('td').first()).toHaveText('Demande de devis');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, String(width));
    await page.getByLabel('Jour observé').fill('2026-12-24');
    await page.getByRole('button',{name:'Afficher', exact:true}).click();
    await expect(page).toHaveURL(/range=utcDay&excludeAdmin=0&date=2026-12-24#erreurs$/);
    assert.deepEqual(errors, []);
    await page.close();
  }
});
