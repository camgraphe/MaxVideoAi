import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../frontend/config/creator-reward-policies.json';
import { getCreatorRewardPolicy, getCreatorViewBonus } from '../frontend/lib/creator-rewards-contract';

test('each selectable policy can fund admission and has strictly increasing organic thresholds', () => {
  assert.ok(catalog.activeVersion in catalog.versions);
  for (const version of Object.keys(catalog.versions)) {
    const policy = getCreatorRewardPolicy(version);
    assert.equal(policy.version, version);
    for (const value of [
      policy.admissions,
      policy.budgetCents,
      policy.lifetimeCents,
      policy.welcomeDays,
      policy.rewardDays,
      policy.observationDays,
    ]) {
      assert.ok(Number.isSafeInteger(value) && value > 0);
    }
    for (const value of [policy.welcomeCents, policy.originalCents, policy.crosspostCents]) {
      assert.ok(Number.isSafeInteger(value) && value >= 0);
    }
    assert.ok(Number.isSafeInteger(policy.monthlyPostLimit) && policy.monthlyPostLimit >= 0);
    assert.ok(policy.welcomeCents <= policy.lifetimeCents);
    assert.ok(policy.admissions * policy.welcomeCents <= policy.budgetCents);
    assert.deepEqual([...new Set(policy.eligiblePlatforms)], policy.eligiblePlatforms);
    assert.ok(policy.eligiblePlatforms.length > 0);
    for (const platform of policy.eligiblePlatforms)
      assert.ok(['tiktok', 'instagram', 'youtube'].includes(platform));
    assert.ok(policy.viewTiers.length > 0);
    let prior = { minViews: 0, bonusCents: 0 };
    for (const tier of policy.viewTiers) {
      assert.ok(Number.isSafeInteger(tier.minViews) && tier.minViews > prior.minViews);
      assert.ok(Number.isSafeInteger(tier.bonusCents) && tier.bonusCents > prior.bonusCents);
      assert.equal(getCreatorViewBonus(policy, tier.minViews - 1), prior.bonusCents);
      assert.equal(getCreatorViewBonus(policy, tier.minViews), tier.bonusCents);
      prior = tier;
    }
  }
  assert.throws(() => getCreatorRewardPolicy('unknown-version'));
});
