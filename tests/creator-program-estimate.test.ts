import assert from 'node:assert/strict';
import test from 'node:test';
import { getCreatorRewardPolicy } from '../frontend/lib/creator-rewards-contract';
import { estimateFirstCreation, maximumNetworks } from '../frontend/app/(localized)/[locale]/(marketing)/createurs/_lib/program-estimate';

const pilot = getCreatorRewardPolicy('pilot-draft-v1');

test('public simulation explains each part of the pilot and replaces the previous view tier', () => {
  assert.deepEqual(estimateFirstCreation(pilot, 1, 0), {
    welcome: 300, original: 200, reposts: 0, bonus: 0, total: 500, capped: false,
  });
  assert.equal(estimateFirstCreation(pilot, 2, 1_999).total, 550);
  assert.equal(estimateFirstCreation(pilot, 2, 2_000).total, 1_050);
  assert.equal(estimateFirstCreation(pilot, 2, 10_000).total, 1_250);
  assert.equal(estimateFirstCreation(pilot, 2, 50_000).total, 2_550);
});

test('the first-creation simulation derives networks, monthly slots and rates from the supplied policy', () => {
  const alternate = { ...pilot, welcomeCents: 150, originalCents: 250, crosspostCents: 75,
    viewTiers: [{ minViews: 123, bonusCents: 120 }], monthlyPostLimit: 2 };
  assert.equal(maximumNetworks(alternate), 2);
  assert.equal(estimateFirstCreation(alternate, 10, 123).total, 595);
  assert.equal(estimateFirstCreation({ ...alternate, eligiblePlatforms: ['youtube'] }, 2, 123).total, 520);
  assert.deepEqual(estimateFirstCreation({ ...alternate, monthlyPostLimit: 0 }, 3, 10_000),
    { welcome: 150, original: 0, reposts: 0, bonus: 0, total: 150, capped: false });
});

test('the simulation skips whole components outside either cap and requires a funded or zero-rate original', () => {
  const personal = { ...pilot, lifetimeCents: 525 };
  assert.deepEqual(estimateFirstCreation(personal, 2, 50_000),
    { welcome: 300, original: 200, reposts: 0, bonus: 0, total: 500, capped: true });
  assert.deepEqual(estimateFirstCreation({ ...pilot, budgetCents: 350 }, 2, 50_000),
    { welcome: 300, original: 0, reposts: 0, bonus: 0, total: 300, capped: true });
  assert.equal(estimateFirstCreation({ ...pilot, originalCents: 0 }, 2, 2_000).total, 850);
});
