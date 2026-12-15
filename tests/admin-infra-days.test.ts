import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { build } from 'esbuild';
import { fetchInfraCostsReport } from '../frontend/server/infra-costs';
import { costCoverage, costDays, providerStatus } from '../frontend/app/(core)/admin/infra-costs/_lib/cost-days';

test('daily cost rows keep simultaneous projects and charge transfer after the shared allowance', async () => {
  const projects = ['p-a','p-b'];
  const report = await fetchInfraCostsReport({
    now: new Date('2026-06-22T13:00:00Z'),
    env: { NEON_API_KEY:'local', NEON_USAGE_PROJECT_IDS:projects.join(','), NEON_PUBLIC_TRANSFER_INCLUDED_GB:'10', NEON_PUBLIC_TRANSFER_GB_USD:'1' },
    fetchFn: async input => {
      if (String(input).includes('consumption_history')) return Response.json({
        projects: projects.map(id => ({ project_id:id, periods:[{consumption:Array.from({ length:20 }, (_, i) => ({
          timeframe_start: `2026-06-${String(i+1).padStart(2,'0')}T00:00:00Z`,
          metrics: [{metric_name:'public_network_transfer_bytes',value:1024 ** 3}],
        }))}] })),
      });
      return Response.json({ branches: [] });
    },
  });
  const days = costDays(report);
  assert.equal(days.length,22);
  assert.equal(days[4].neon,0);
  assert.equal(days[5].neon,2);
  assert.equal(days[20].neon,null);
  assert.equal(days[2].vercel,null);
  assert.equal(days.reduce((n,p) => n + (p.neon ?? 0), 0),30);
  assert.equal(costCoverage(report).current,30);
  assert.equal(costCoverage(report).known,1);
  assert.equal(providerStatus(report,'neon'),'Estimé');
  assert.equal(providerStatus(report,'vercel'),'Non configuré');
});

test('missing billing providers do not look like a free month', async () => {
  const report = await fetchInfraCostsReport({ env: {} });
  assert.deepEqual(costCoverage(report), {known:0, current:null, projected:null});
  assert.ok(costDays(report).every(day => day.s3 === null && day.vercel === null && day.neon === null));
});

test('daily graph switches provider, exposes credits below zero and keeps missing values in the table', async () => {
  const frontend = join(process.cwd(), 'frontend');
  const bundle = await build({
    absWorkingDir: frontend, bundle:true, platform:'browser', jsx:'automatic', format:'iife', outdir:'out', write:false,
    define: { 'process.env.NODE_ENV':'"production"' }, tsconfig: join(frontend,'tsconfig.json'),
    stdin:{ resolveDir:frontend,loader:'tsx',contents:`
      import { createRoot } from 'react-dom/client';
      import { CostTimeline } from './app/(core)/admin/infra-costs/_components/CostTimeline.client';
      createRoot(document.querySelector('main')).render(<CostTimeline days={[
        {date:'2026-06-01',neon:1,vercel:-2,s3:null,provisional:false},
        {date:'2026-06-02',neon:3,vercel:4,s3:1.75,provisional:true},
      ]}/>);
    `},
  });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport:{width:390,height:844} });
    await page.setContent('<main></main>');
    await page.addStyleTag({ content: bundle.outputFiles.find(file=>file.path.endsWith('.css'))!.text });
    await page.addScriptTag({ content: bundle.outputFiles.find(file=>file.path.endsWith('.js'))!.text });
    const slider = page.getByRole('slider');
    await slider.press('Home');
    await expect(slider).toHaveAttribute('aria-valuetext', /Vercel -2,00/);
    const credit = await page.locator('i[data-cost=vercel]').first().boundingBox();
    const zero = await page.locator('.cost-zero').boundingBox();
    assert.ok(credit && zero && credit.height > 0 && credit.y >= zero.y);
    await slider.press('End');
    await expect(slider).toHaveAttribute('aria-valuetext', /AWS S3 1,75.*\*/);
    await page.getByRole('combobox').selectOption('s3');
    await page.getByRole('button',{name:'Tableau'}).click();
    await expect(page.getByRole('columnheader')).toHaveCount(2);
    await expect(page.locator('tbody tr').first()).toContainText('—');
  } finally { await browser.close(); }
});
