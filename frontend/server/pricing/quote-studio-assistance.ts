import {quoteCanonicalPricing} from '@maxvideoai/pricing';
import {STUDIO_ASSISTANCE_CREDIT_TARIFF,studioAssistanceTariff,isStudioCreditTariff,isAstraTariff} from '@/lib/studio/assistance-contract';

/** One client message, including its tool loops/retries. The canonical kernel owns all retail math. */
export function quoteStudioAssistance(tariffBasisNanoUsd: number,tariffVersion=STUDIO_ASSISTANCE_CREDIT_TARIFF.version) {
  if (!Number.isSafeInteger(tariffBasisNanoUsd) || tariffBasisNanoUsd < 0) throw new Error('Invalid assistance tariff basis');
  const tariff=studioAssistanceTariff(tariffVersion);
  if(!tariff)throw new Error('Unknown assistance tariff');
  const id = tariff.version;
  const astra=isAstraTariff(id);
  const engineId = astra?'milo-astra':id.startsWith('studio-terra-')?'studio-assistance-terra':'studio-assistance-sol';
  return quoteCanonicalPricing({
    facts: {engineId,currency: 'USD',vendorSubtotalExactCents: tariffBasisNanoUsd / 10_000_000,unit: 'client_message',quantity: 1},
    scenario: {id,engineId,membershipTier: 'member',discountPercent: 0},
    policy: {source: 'versioned',matchedBy: 'engine',sourceRuleId: id,rule: {id,engineId,marginPercent: astra?0:isStudioCreditTariff(id)?1:2,marginFlatCents: 0,surchargeAudioPercent: 0,surchargeUpscalePercent: 0,currency: 'USD'}},
    compatibilityProfile: {id: astra?'milo-cost-floor-v1':'studio-message-aggregate-v1',vendorSubtotalRounding: 'preserve',marginRounding: 'down',surchargeRounding: 'down',discountRounding: 'down',subtotalRounding: astra?'down':'up',totalRounding: astra?'down':'up'},
  });
}
