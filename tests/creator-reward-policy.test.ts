import test from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../frontend/config/creator-reward-policies.json';
import { getCreatorRewardPolicy, getCreatorViewBonus } from '../frontend/lib/creator-rewards-contract';
import { creatorPreviewLabel, isLocalCreatorPreview } from '../frontend/config/creator-rewards';
import { previewYouTubeDraft } from '../frontend/app/(localized)/[locale]/(marketing)/createurs/_lib/youtube-preview';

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


test('publication preparation stays limited to the local development preview', (t) => {
  const saved = { ...process.env };
  t.after(() => {
    for (const key of ['NODE_ENV', 'NEXT_PUBLIC_SITE_URL', 'NEXT_PUBLIC_ENV_LABEL']) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });
  const env = process.env as Record<string, string | undefined>;
  env.NODE_ENV = 'development';
  env.NEXT_PUBLIC_ENV_LABEL = creatorPreviewLabel;
  env.NEXT_PUBLIC_SITE_URL = 'http://127.0.0.1:44620';
  assert.equal(isLocalCreatorPreview(), true);
  env.NEXT_PUBLIC_SITE_URL = 'https://maxvideoai.example';
  assert.equal(isLocalCreatorPreview(), false);
  env.NODE_ENV = 'production';
  env.NEXT_PUBLIC_SITE_URL = 'http://127.0.0.1:44620';
  assert.equal(isLocalCreatorPreview(), false);
});

test('YouTube preview keeps an absolute future instant and rejects expired or invalid dates', () => {
  const now = new Date('2031-07-14T20:45').getTime();
  const draft = { title: ' Mon Short ', description: 'Créé avec MaxVideoAI', synthetic: true, commercial: true };
  const planned = previewYouTubeDraft({ ...draft, publishAt: '2031-07-15T12:15' }, now);
  assert.ok(planned.ok && planned.video.status.privacyStatus === 'private');
  assert.equal(planned.video.status.publishAt, new Date('2031-07-15T12:15').toISOString());
  assert.equal(planned.video.status.privacyStatus, 'private');
  assert.equal(planned.video.status.containsSyntheticMedia, true);
  assert.equal(planned.video.snippet.title, 'Mon Short');
  assert.equal(planned.commercial, true);
  const immediate = previewYouTubeDraft({ ...draft, publishAt: null }, now);
  assert.ok(immediate.ok && immediate.video.status.privacyStatus === 'public');
  assert.ok(previewYouTubeDraft({ ...draft, publishAt: '2031-07-14T20:45' }, now).ok === false);
  assert.ok(previewYouTubeDraft({ ...draft, publishAt: '2032-02-31T13:00' }, now).ok === false);
  assert.ok(previewYouTubeDraft({ ...draft, publishAt: null, description: 'é'.repeat(2501) }, now).ok === false);
});
