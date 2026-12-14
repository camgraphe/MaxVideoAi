import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { startWorkspaceReferenceFixture } from './helpers/workspace-reference-browser-fixture';

const scope = { source: 'composer', userId: 'synthetic-owner', scopeId: 'a1bd8c76-7171-4f53-92f7-b0d7e418f534', requestId: 'a1bd8c76-7171-4f53-92f7-b0d7e418f534' };
const item = { ...scope, createdAt: '2026-10-29T12:00:00Z', state: 'complete', surface: 'video', mediaModel: 'seedance-2-5', assistantModel: 'gpt-6.1-terra', reviewVerdict: 'unreviewed' };
const source = `import {createRoot} from 'react-dom/client';
import {AssistantReviewDetail} from './app/(core)/admin/assistants/_components/AssistantReviewDetail';
import {AssistantReviewList} from './app/(core)/admin/assistants/_components/AssistantReviewList';
const item=globalThis.fixtureConfig;
const total={accounts:3,requests:8,complete:4,partial:1,failed:1,spendingLimits:1,repeatAccounts:2,
  activeCreators:4,creatorsUsingMilo:1,largestAccountRequests:5,proposals:2,useful:1,needsWork:1};
const metrics={status:'available',from:'2026-11-01T23:00:00Z',to:'2026-12-01T14:00:00Z',total,
  composer:{...total,source:'composer',accounts:2,requests:5,complete:3,partial:0},
  studio:{...total,source:'studio',accounts:2,requests:3,complete:1,failed:0,spendingLimits:0},
  studioJobs:null,costs:{total:{minUsd:1.75,maxUsd:1.75,priced:6,unpriced:1},levels:[],
  workspaces:[{workspace:'Create',minUsd:1.5,maxUsd:1.5,included:800,purchased:470,input:2000,cached:500},
    {workspace:'Studio',minUsd:0.25,maxUsd:0.25,included:240,purchased:0,input:0,cached:0}],
  launch:{grossUsd:42.01,limitUsd:60,alert:true,giftCents:205}}};
createRoot(document.getElementById('root')).render(<main style={{maxWidth:1150,margin:'0 auto',padding:16}}><AssistantReviewDetail item={item}/><AssistantReviewList metrics={metrics} filter={{source:'composer',page:1,limit:25,state:'failed',miloRange:'30d'}} data={{status:'available',items:[item],hasMore:true}}/></main>);`;

test('assistant review works on desktop and mobile without revealing or saving content implicitly', { timeout: 90_000 }, async () => {
  const fixture = await startWorkspaceReferenceFixture({ source, config: item });
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [1440, 390, 320]) {
      const page = await browser.newPage({ viewport: { width, height: 1000 } });
      const requests: Record<string, unknown>[] = [];
      const detail = { item, accessId: 'synthetic-access', message: 'Keep the slow camera move and natural lighting.', reply: 'I kept the 8-second shot and Image 1 as the subject reference.', proposal: 'A complete cinematic prompt for an 8-second shot.',
        evidence: [{ title: 'Selected draft, settings and owned references', status: 'available', data: { value: { settings: { durationSec: 8, resolution: '1080p', aspectRatio: '16:9', audio: false }, references: [{ label: 'Image 1', perception: 'provided' }] }, truncated: false, omitted: 0 } }],
        limitations: ['Retained evidence only. No automatic quality score.'], annotations: { status: 'available', items: [], truncated: false } };
      await page.route('**/api/admin/assistants/review', async route => {
        const body = route.request().postDataJSON(); requests.push(body);
        await route.fulfill({ json: body.action === 'reveal' ? { detail } : { annotation: { ...body, actorId: 'reviewer', createdAt: '2026-10-29T12:01:00Z' } } });
      });
      await page.goto(fixture.url);
      await expect(page.getByRole('button', { name: 'Reveal recorded content' })).toBeVisible();
      const period = page.getByRole('navigation', { name: 'Milo reporting period' });
      await expect(period.getByText('30 days')).toHaveAttribute('aria-current', 'page');
      const href = await period.getByText('7 days').getAttribute('href');
      const params = new URL(href!, fixture.url).searchParams;
      assert.equal(params.get('miloRange'), '7d');
      assert.equal(params.get('page'), '1');
      assert.equal(params.get('state'), 'failed');
      await expect(page.getByRole('link', { name: 'Next', exact: true })).toHaveAttribute('href', /miloRange=30d/);
      await expect(page.locator('input[name=miloRange]')).toHaveValue('30d');
      await expect(page.getByText('25%', { exact: true })).toBeVisible();
      await expect(page.getByText('4 full replies out of 6 resolved requests')).toBeVisible();
      await expect(page.getByText('$1.75', { exact: true })).toBeVisible();
      await expect(page.getByText(/Review launch spending.*42\.01.*60\.00.*2\.05/)).toBeVisible();
      await expect(page.getByText('Milo Standard',{exact:true}).first()).toBeVisible();
      await page.getByText('Workspaces, costs and metric definitions').click();
      await expect(page.getByText('470 purchased credits used ($0.47)')).toBeVisible();
      await expect(page.getByText('800 included credits used · 25% of input tokens cached')).toBeVisible();
      await expect(page.getByText('Studio · $0.25 supplier cost')).toBeVisible();
      const overview = page.locator('section').filter({ has: period }).last();
      assert.equal(await overview.evaluate(el => el.scrollWidth <= el.clientWidth + 1),true);
      if (process.env.MILO_JOURNEY_EVIDENCE) {
        await overview.screenshot({path: `${process.env.MILO_JOURNEY_EVIDENCE}/review-${width}.png`});
      }
      await expect(page.getByText(/Linked generation outcomes are unavailable/)).toBeVisible();
      await expect(page.getByText(/1 useful and 1 needing work/)).toBeVisible();
      await expect(width < 1024 ? page.getByText('75% success') : page.getByRole('cell', { name: '75%', exact: true })).toBeVisible();
      assert.equal(requests.length, 0);
      await page.getByRole('button', { name: 'Reveal recorded content' }).click();
      await expect(page.getByText(detail.message, { exact: true })).toBeVisible();
      await page.getByText('Selected draft, settings and owned references', { exact: true }).click();
      await expect(page.locator('pre')).toContainText('1080p');
      await page.getByRole('combobox', { name: 'Assessment', exact: true }).selectOption('needs_work');
      await page.getByRole('checkbox', { name: 'references', exact: true }).check();
      await page.getByRole('textbox', { name: 'Reviewer note' }).fill('Image 1 was understood; verify the lighting instruction.');
      assert.equal(requests.length, 1, 'Editing an evaluation does not save it');
      await page.getByRole('button', { name: 'Save review', exact: true }).click();
      await expect(page.getByRole('status')).toHaveText('Review saved.');
      assert.equal(requests[1].verdict, 'needs_work'); assert.deepEqual(requests[1].issues, ['references']);
      assert.match(String(requests[1].note), /Image 1/);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, 'The document must not overflow on mobile');
      await mkdir('.local/assistant-review', { recursive: true });
      await page.screenshot({ path: `.local/assistant-review/review-${width}.png`, fullPage: true });
      await page.getByRole('button', { name: 'Hide content' }).click();
      await expect(page.getByText(detail.message, { exact: true })).toHaveCount(0);
      await page.close();
    }
  } finally { await browser.close(); await fixture.close(); }
});
