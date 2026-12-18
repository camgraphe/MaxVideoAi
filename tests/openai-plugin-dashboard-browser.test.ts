import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import { startWorkspaceReferenceFixture } from './helpers/workspace-reference-browser-fixture';

const source = `import './components/admin-system/shell/admin-workspace.css';
import './components/admin-system/shell/admin-controls.css';
import './components/admin-system/shell/admin-register.css';
import './components/admin-system/shell/admin-report.css';
import {createRoot} from 'react-dom/client';
import {UsageSignals} from './app/(core)/admin/mcp/openai/_components/UsageSignals';
const report = { activity:globalThis.fixtureConfig };
createRoot(document.getElementById('root')).render(
  <main className="admin-workspace" data-admin-theme="contrast" style={{display:'block',maxWidth:1120,margin:'0 auto',padding:16}}>
    <div className="ar-report"><div className="ar-tabs"><section role="tabpanel">
      <UsageSignals report={report}/>
    </section></div></div>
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
    failures:7, calls:28, errors:[{ tool:'import_reference_files', code:'REFERENCE_RIGHTS_REQUIRED', calls:2, accounts:2 }],
  } });
  t.after(() => fixture.close());
  const browser = await chromium.launch({ headless:true });
  t.after(() => browser.close());
  for (const width of [1440,390,320]) {
    const page = await browser.newPage({ viewport:{ width,height:940 } });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(fixture.url);
    const table = page.getByRole('table', { name:'Vérifications avant le premier essai' });
    const rows = table.locator('tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0).locator('td')).toHaveText(['Import ou lien d’envoi','9','—','6','2','1']);
    await expect(rows.nth(1).locator('td')).toHaveText(['Demande de devis','7','0','3','4','0']);
    await table.getByRole('button', { name:'Blocage ciblé' }).click();
    await expect(rows.nth(0).locator('td').first()).toHaveText('Demande de devis');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, String(width));
    assert.deepEqual(errors, []);
    await page.close();
  }
});
