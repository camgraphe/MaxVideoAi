import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { assertNoClientErrors, openAdminRoute, trackClientErrors } from './admin-helpers';

const evidenceDir = 'docs/redesign/qa';

test('insights charts keep period, granularity and display choices usable', async ({ page }) => {
  test.skip(!process.env.DATABASE_URL, 'Insights browser review requires an isolated database branch');
  test.setTimeout(120_000);
  const errors = trackClientErrors(page);
  await page.setViewportSize({ width: 1486, height: 1059 });
  await openAdminRoute(page, '/admin/insights');
  await expect(page.getByRole('heading', { level: 1, name: 'Insights' })).toBeVisible();
  await expect(page.getByRole('img', { name: /Signups per day/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Stripe payments by currency' })).toBeVisible();
  await expect(page.getByText('Wallet balance change', { exact: true })).toBeVisible();
  const receiptsLink = page.getByRole('link', { name: 'View top-up receipts' });
  const reportCutoff = new URL((await receiptsLink.getAttribute('href'))!, page.url()).searchParams.get('to');
  expect(reportCutoff).toBeTruthy();

  await mkdir(evidenceDir, { recursive: true });
  await page.screenshot({ path: `${evidenceDir}/admin-insights-desktop.png` });

  await page.getByRole('link', { name: 'Last 24 hours', exact: true }).click();
  await expect(page).toHaveURL(/range=24h/);
  expect(new URL(page.url()).searchParams.get('asOf')).toBe(reportCutoff);
  await expect(page.getByText(/\d{2}:\d{2} – .*\d{2}:\d{2} · Europe\/Madrid/)).toBeVisible();
  await expect(page.getByRole('img', { name: /Signups over the last 24 hours/ })).toBeVisible();
  await expect(page.getByText('The chart labels each 24-hour window by its end time.', { exact: false })).toBeVisible();

  await page.getByRole('button', { name: 'Custom days' }).click();
  await page.getByLabel('Last number of days').fill('45');
  await page.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(page).toHaveURL(/range=custom.*days=45/);
  expect(new URL(page.url()).searchParams.get('asOf')).toBe(reportCutoff);
  await expect(page.getByText('Across 45 days', { exact: true })).toBeVisible();
  await page.waitForLoadState('networkidle');

  await page.getByRole('button', { name: 'Daily', exact: true }).click();
  await expect(page.getByRole('link', { name: '7-day totals' })).toBeVisible();
  await page.getByRole('link', { name: '7-day totals' }).click();
  await expect(page).toHaveURL(/grain=weekly/);
  await expect(page.getByText('The first bucket covers 3 days.', { exact: false })).toBeVisible();

  await page.getByRole('switch', { name: 'Compare previous period on chart' }).click();
  await expect(page.getByRole('switch', { name: 'Compare previous period on chart' })).toHaveAttribute('aria-checked', 'false');
  const chartCutoff = new URL(page.url()).searchParams.get('asOf');
  expect(chartCutoff).toBeTruthy();
  await page.getByRole('navigation', { name: 'Chart metric' }).getByRole('link', { name: 'Active', exact: true }).click();
  await expect(page.getByRole('img', { name: 'Active accounts over the last 45 days' })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('asOf')).toBe(chartCutoff);
  await page.getByRole('navigation', { name: 'Chart metric' }).getByRole('link', { name: 'Top-ups' }).click();
  await expect(page.getByRole('img', { name: /Wallet top-ups/ })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('asOf')).toBe(chartCutoff);

  await page.getByRole('button', { name: 'Customize' }).click();
  await page.getByRole('checkbox', { name: 'Show data table' }).check();
  await expect(page.getByRole('table', { name: /Wallet top-ups.*data/ })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Show data table' }).uncheck();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Customize' }).click();
  await page.screenshot({ path: `${evidenceDir}/admin-insights-mobile.png`, fullPage: true });
  const width = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, content: document.documentElement.scrollWidth }));
  expect(width.content).toBeLessThanOrEqual(width.viewport);
  await receiptsLink.click();
  await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Transaction period' })).toHaveValue('report');
  await expect(page.getByRole('button', { name: 'Top-ups', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const transactionFilters = new URL(page.url()).searchParams;
  expect(transactionFilters.get('to')).toBe(chartCutoff);
  expect(transactionFilters.get('excludeAdmin')).toBe('1');
  expect(transactionFilters.get('funding')).toBe('wallet');
  assertNoClientErrors(errors);
});
