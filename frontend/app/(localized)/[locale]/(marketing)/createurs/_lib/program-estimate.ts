import { getCreatorViewBonus, type CreatorRewardPolicy } from '@/lib/creator-rewards-contract';

export function creditAmount(cents: number) {
  return (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: cents % 100 ? 2 : 0 }) + ' $';
}

export function maximumNetworks(policy: CreatorRewardPolicy) {
  return Math.min(policy.monthlyPostLimit, policy.eligiblePlatforms.length);
}

/** One new member, one original followed by its reposts, then one organic reading on the original. */
export function estimateFirstCreation(policy: CreatorRewardPolicy, requestedNetworks: number, organicViews: number) {
  const max = maximumNetworks(policy);
  const networks = max > 0 ? Math.max(1, Math.min(max, requestedNetworks)) : 0;
  let available = Math.min(policy.lifetimeCents, policy.budgetCents);
  let capped = false;
  function award(cents: number) {
    if (cents > available) {
      capped = true;
      return 0;
    }
    available -= cents;
    return cents;
  }
  const welcome = award(policy.welcomeCents);
  const original = networks > 0 ? award(policy.originalCents) : 0;
  let reposts = 0;
  let bonus = 0;
  if (networks > 0 && original === policy.originalCents) {
    for (let network = 1; network < networks; network++) reposts += award(policy.crosspostCents);
    bonus = award(getCreatorViewBonus(policy, organicViews));
  }
  return { welcome, original, reposts, bonus, total: welcome + original + reposts + bonus, capped };
}
