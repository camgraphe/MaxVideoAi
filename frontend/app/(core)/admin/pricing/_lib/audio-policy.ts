import {
  buildPricingPolicyProposal,
  createPricingPolicyDraft,
  type PricingPolicyInventory,
  type PricingPolicyProposal,
  type PricingPolicyRuleView,
} from './pricing-cockpit-view-model';

export type AudioPolicyAction =
  | { kind: 'preview'; proposal: PricingPolicyProposal }
  | { kind: 'current' }
  | { kind: 'exception'; ruleId: string };

const ENGINE = 'audio-generation';

/** Stage only the Audio engine selector. Preserve the active add-on fields and any pack-specific rules. */
export function audioPolicyAction(inventory: Pick<PricingPolicyInventory, 'databaseStatus' | 'rows'> | null): AudioPolicyAction | null {
  if (inventory?.databaseStatus !== 'loaded') return null;
  const rows = inventory.rows.filter(({ selector }) => selector.engineId === ENGINE);
  const base = rows.find(({ selector }) => !selector.mode && !selector.resolution);
  const target = base?.versionedRule;
  if (!base || target?.engineId !== ENGINE || target.mode || target.resolution ||
      target.marginPercent !== 2 || target.marginFlatCents !== 0 || target.currency !== 'USD' ||
      target.compatibilityProfile !== 'audio-tripled-rounded') return null;

  const matches = (rule: PricingPolicyRuleView) =>
    rule.marginPercent === target.marginPercent && rule.marginFlatCents === target.marginFlatCents &&
    rule.currency === target.currency && (rule.compatibilityProfile ?? target.compatibilityProfile) === target.compatibilityProfile;
  for (const { databaseOverride: rule } of rows) {
    if (rule?.engineId === ENGINE && (rule.mode || rule.resolution) && !matches(rule)) {
      return { kind: 'exception', ruleId: rule.id };
    }
  }
  if (!base.databaseOverride || (base.databaseOverride.engineId === ENGINE && matches(base.databaseOverride))) {
    return { kind: 'current' };
  }

  const scoped = createPricingPolicyDraft(base, true);
  // A generated ID can already be in use under an unrelated selector.
  if (base.databaseOverride.engineId !== ENGINE &&
      inventory.rows.some(row => row.databaseOverride?.id === scoped.id)) {
    return { kind: 'exception', ruleId: scoped.id };
  }
  const authored = createPricingPolicyDraft({ ...base, databaseOverride: null });
  const proposal = buildPricingPolicyProposal(base, {
    ...scoped,
    marginPercent: authored.marginPercent,
    marginFlatCents: authored.marginFlatCents,
    currency: authored.currency,
    compatibilityProfile: authored.compatibilityProfile,
  });
  return { kind: 'preview', proposal };
}
