/** Run against a fresh disposable creator preview: node scripts/qa/creator-rewards-claim.mjs PORT [--built] */
import assert from 'node:assert/strict';
import { chromium, expect as browserExpect } from '@playwright/test';

const port = Number(process.argv[2]);
assert.ok(Number.isInteger(port) && port > 1023 && port < 65534, 'Pass the port of a fresh local creator preview');
const host = process.argv.includes('--built') ? 'localhost' : '127.0.0.1';
const site = `http://${host}:${port}`;
const chooser = `http://${host}:${port + 1}`;
const ownerRoute = '/api/creator-rewards';
const adminRoute = '/api/admin/creator-rewards';
const expect = browserExpect.configure({ timeout: 60_000 });
const browser = await chromium.launch();

async function signIn(role) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce' });
  // OAuth, the role chooser and Next each use a local port. A test never needs a live social website.
  await page.context().route('**/*', route =>
    ['127.0.0.1', 'localhost'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort(),
  );
  const response = await page.request.post(chooser + '/' + role, {
    headers: { Origin: chooser }, maxRedirects: 0,
  });
  assert.equal(response.status(), 303, 'Expected the disposable preview role chooser');
  return page;
}

async function action(page, path, body, expectedStatus = 200) {
  const response = await page.request.post(site + path, { data: body, headers: { Origin: site } });
  const result = await response.json();
  assert.equal(response.status(), expectedStatus, result.error);
  return result;
}

async function dashboard(page, path = ownerRoute) {
  const response = await page.request.get(site + path);
  assert.equal(response.status(), 200);
  return response.json();
}

function assertWallet(data, balanceCents, monthlyPosts) {
  assert.equal(data.lots.reduce((sum, lot) => sum + lot.remainingCents, 0), balanceCents);
  assert.equal(data.member.issuedCents, balanceCents);
  assert.equal(data.member.monthlyUsage.used, monthlyPosts);
}

try {
  const creator = await signIn('creator');
  const team = await signIn('team');
  const initial = await dashboard(creator);
  assert.equal(initial.member, null, 'Start with a fresh disposable preview before running this scenario');
  assert.equal(initial.claims.length, 0);

  const joined = await action(creator, ownerRoute, { action: 'join' });
  await action(team, adminRoute, { action: 'admit', userId: joined.member.userId });
  const admitted = await dashboard(creator);
  const policy = admitted.member.policy;
  assert.ok(policy.eligiblePlatforms.includes('instagram') && policy.viewTiers.length >= 2,
    'This scenario exercises a manual Instagram claim with at least two configured tiers');
  const [first, second] = policy.viewTiers;
  const initialPaid = policy.welcomeCents + policy.originalCents + first.bonusCents;
  const supplement = second.bonusCents - first.bonusCents;
  assert.ok(supplement > 0);
  assertWallet(admitted, policy.welcomeCents, 0);

  // Instagram uses the team's manual evidence path and makes no external metadata request.
  const postUrl = 'https://www.instagram.com/reel/LocalClaimFixture/';
  await creator.goto(site + '/fr/createurs?vue=relier', { waitUntil: 'domcontentloaded' });
  const linkField = creator.getByRole('textbox', { name: 'Lien du post' });
  await linkField.fill(postUrl);
  const submission = creator.waitForResponse(r => r.url() === site + ownerRoute && r.request().method() === 'POST');
  await creator.getByRole('button', { name: 'Envoyer le lien' }).click();
  const submitted = await submission;
  assert.equal(submitted.status(), 200);
  await expect(creator.getByRole('status').filter({ hasText: 'Lien enregistré' })).toBeVisible();
  await expect(linkField).toHaveValue('');
  const posted = await submitted.json();
  const claimId = posted.claims[0].id;
  const approve = (organicViews) => action(team, adminRoute, {
    action: 'review', decision: 'approve', claimId, originalClaimId: null,
    author: '@exemple', verifiedViews: second.minViews + 100, organicViews,
    organicEvidence: 'Relevé organique simulé pour le test local',
    ownershipVerified: true, brandVerified: true, linkVerified: true, disclosureVerified: true, note: '',
  });
  await team.goto(site + '/admin/creator-rewards', { waitUntil: 'domcontentloaded' });
  const card = team.locator('article').filter({ has: team.locator(`a[href="${postUrl}"]`) });
  await card.getByText('Examiner le dépôt', { exact: true }).click();
  await card.getByLabel('Création vérifiée').selectOption({ label: 'Première publication de cette création' });
  const [from, until] = await card.locator('time[datetime]').evaluateAll(times => times.map(time => Date.parse(time.dateTime)));
  assert.equal(from, Date.parse(posted.claims[0].submittedAt));
  assert.equal(until - from, policy.observationDays * 86_400_000);
  await card.getByLabel('Compte auteur public').fill('@exemple');
  await card.getByLabel('Vues publiques vérifiées').fill(String(second.minViews + 100));
  await card.getByLabel('Vues organiques vérifiées').fill(String(first.minViews));
  await card.getByLabel('Justificatif organique privé').fill('Relevé organique simulé pour le test local');
  for (const label of [/cette personne contrôle le compte auteur/, /J’ai contrôlé la présence/, /J’ai vérifié le lien/, /La collaboration était signalée/]) {
    await card.getByLabel(label).check();
  }
  const [review] = await Promise.all([
    team.waitForResponse(r => new URL(r.url()).pathname === adminRoute && r.request().method() === 'POST'),
    card.getByRole('button', { name: 'Valider ce relevé' }).click(),
  ]);
  assert.equal(review.status(), 200);
  assertWallet(await dashboard(creator), initialPaid, 1);

  await creator.goto(site + '/fr/createurs?vue=credits', { waitUntil: 'domcontentloaded' });
  const claimButton = creator.getByRole('button', { name: 'Vérifier mon bonus' });
  const ask = async (control = claimButton) => {
    const response = creator.waitForResponse(r => r.url() === site + ownerRoute && r.request().method() === 'POST');
    await control.click();
    const result = await response;
    assert.equal(result.status(), 200);
    return result.json();
  };
  const pending = await ask();
  assert.ok(pending.claims[0].recheckAt);
  assertWallet(pending, initialPaid, 1);
  assert.ok((await dashboard(team, adminRoute)).claims.find(claim => claim.id === claimId)?.recheckAt);
  await expect(creator.getByText('Vérification demandée', { exact: true })).toBeVisible();
  const duplicate = await action(creator, ownerRoute, { action: 'requestRecheck', claimId }, 409);
  assert.equal(duplicate.code, 'recheck_pending');

  await approve(second.minViews);
  const paid = await dashboard(creator);
  assert.equal(paid.claims[0].recheckAt, null);
  assertWallet(paid, initialPaid + supplement, 1);
  assert.deepEqual(paid.lots.filter(lot => lot.kind === 'bonus').map(lot => lot.amountCents).sort((a, b) => a - b),
    [first.bonusCents, supplement].sort((a, b) => a - b));

  await creator.reload({ waitUntil: 'domcontentloaded' });
  await expect(creator.getByText(/Dernière demande vérifiée le/)).toBeVisible();
  const repeat = creator.getByRole('button', { name: /^(Vérifier mon bonus|Actualiser mes vues)$/ });
  await expect(repeat).toBeVisible();
  await ask(repeat);
  await approve(second.minViews);
  const unchanged = await dashboard(creator);
  assert.equal(unchanged.claims[0].recheckAt, null);
  assertWallet(unchanged, initialPaid + supplement, 1);
  assert.equal(unchanged.lots.length, paid.lots.length);
  assert.equal(unchanged.claims[0].history.length, paid.claims[0].history.length + 1);

  await creator.reload({ waitUntil: 'domcontentloaded' });
  await expect(creator.getByText(/Aucun nouveau palier confirmé sur ce post/)).toBeVisible();

  console.log('Creator claim passed: %d → %d verified organic views, +%d cents, balance %d cents, one monthly post.',
    first.minViews, second.minViews, supplement, unchanged.member.issuedCents);
} finally {
  await browser.close();
}
