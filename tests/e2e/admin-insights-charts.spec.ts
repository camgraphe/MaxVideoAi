import { expect,test } from '@playwright/test';
import { assertNoClientErrors,openAdminRoute,trackClientErrors } from './admin-helpers';

test('charts, hourly history, monthly ledgers and receipts share the report cutoff on mobile and desktop',async({page})=>{
  test.skip(!process.env.DATABASE_URL,'Requires an isolated database');
  test.setTimeout(120_000);
  const errors=trackClientErrors(page);
  await page.setViewportSize({width:1486,height:1059});
  await openAdminRoute(page,'/admin/insights');
  await expect(page.getByRole('heading',{level:1,name:'Historique'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Paiements Stripe par devise'})).toBeVisible();
  await expect(page.getByText('Variation du portefeuille',{exact:true})).toBeVisible();
  const receipts=page.getByRole('link',{name:/Justificatifs des recharges/});
  const cutoff=new URL((await receipts.getAttribute('href'))!,page.url()).searchParams.get('to');
  expect(cutoff).toBeTruthy();
  await page.getByRole('link',{name:'24 h',exact:true}).click();
  await expect(page).toHaveURL(/range=24h/);
  expect(new URL(page.url()).searchParams.get('asOf')).toBe(cutoff);
  await page.getByRole('link',{name:'Par heure'}).click();
  await expect(page.getByRole('table',{name:'Relevé de la période'}).locator('tbody tr')).toHaveCount(24);
  await page.getByRole('link',{name:'Courbes'}).click();
  await expect(page).toHaveURL(url => url.pathname === '/admin' && !url.searchParams.has('focus')
    && url.searchParams.get('range') === '24h' && url.searchParams.get('asOf') === cutoff);
  const signups = page.getByRole('button', { name: /^Inscriptions/ });
  const active = page.getByRole('button', { name: /^Comptes actifs/ });
  await expect(signups).toBeVisible();
  // The CI server has a database but no Auth service key. Missing data must never look like zero.
  if ((await signups.innerText()).includes('Indisponible')) {
    await expect(active).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('slider', { name: /Comptes actifs/ })).toHaveAttribute('aria-valuemax', '24');
    await signups.click();
    await expect(page.getByRole('status').filter({ hasText: 'Inscriptions indisponibles' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Réessayer', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Exporter la série en CSV' })).toBeDisabled();
    await expect(page.getByRole('slider')).toHaveCount(0);
  } else {
    await expect(signups).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('slider', { name: /Inscriptions/ })).toHaveAttribute('aria-valuemax', '24');
  }
  await active.click();
  await expect(page.getByRole('slider', { name: /Comptes actifs/ })).toHaveAttribute('aria-valuemax', '24');
  await expect(page.getByRole('button', { name: 'Exporter la série en CSV' })).toBeEnabled();
  await page.getByRole('button',{name:'Période personnalisée'}).click();
  await page.getByLabel('Nombre de jours').fill('45');
  await page.getByRole('button',{name:'Appliquer',exact:true}).click();
  await expect(page).toHaveURL(/range=custom.*days=45/);
  expect(new URL(page.url()).searchParams.get('asOf')).toBe(cutoff);
  await page.getByLabel('Regrouper les valeurs').selectOption('week');
  await page.getByRole('button',{name:'Détails',exact:true}).click();
  await expect(page.getByText(/Premier groupe de 3 j/)).toBeVisible();
  const compare=page.getByRole('button',{name:'Comparer avec la période précédente'});
  await compare.click();
  await expect(compare).toHaveAttribute('aria-pressed','false');
  await page.getByRole('button',{name:/Comptes actifs/}).click();
  await expect(page.getByRole('slider',{name:/Comptes actifs/})).toHaveAttribute('aria-valuemax','7');
  await page.getByRole('button',{name:/Recharges/}).click();
  await expect(page.getByRole('slider',{name:/Recharges/})).toBeVisible();
  await page.getByRole('button',{name:'Tableau',exact:true}).click();
  await expect(page.getByRole('region',{name:'Données de la courbe'}).getByRole('table')).toBeVisible();
  await page.getByRole('button',{name:'Courbes',exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole('link',{name:'Historique et paiements'}).click();
  await expect(page).toHaveURL(/focus=topups.*days=45.*grain=weekly.*compare=0/);
  await page.getByRole('link',{name:'12 mois',exact:true}).click();
  await expect(page.getByRole('table',{name:'Douze derniers mois'}).locator('tbody tr')).toHaveCount(12);
  await page.getByRole('navigation',{name:'Relevés'}).getByRole('link',{name:'Paiements'}).click();
  await receipts.click();
  await expect(page.getByRole('heading',{name:'Transactions',exact:true})).toBeVisible();
  await expect(page.getByRole('combobox',{name:'Période des transactions'})).toHaveValue('report');
  await expect(page.getByLabel('Type de mouvement')).toHaveValue('topup');
  const filters=new URL(page.url()).searchParams;
  expect(filters.get('to')).toBe(cutoff);
  expect(filters.get('excludeAdmin')).toBe('1');
  expect(filters.get('funding')).toBe('wallet');
  assertNoClientErrors(errors);
});
