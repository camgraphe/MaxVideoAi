import type {AssistanceNextAction, StudioAssistanceStatus} from './assistance-contract';

export function availableMiloCredits(status: StudioAssistanceStatus | null) {
  if (!status?.credits) return null;
  return status.credits.included.remaining + (status.paid.enabled ? status.credits.purchased.remaining : 0);
}

export function isMiloFundingRejection(action?: AssistanceNextAction | null) {
  return Boolean(action?.safeToStartNewRequest && (action.reason === 'included_exhausted' || action.reason === 'paid_budget_exhausted'));
}

/** The server reserves the maximum cost before dispatch, so a positive balance can still be insufficient. */
export function needsMiloCredits(status:StudioAssistanceStatus|null, action?:AssistanceNextAction|null) {
  if(!status?.enabled || status.selectedModel==='gpt-6-luna' || status.unresolvedCalls)return false;
  if (isMiloFundingRejection(action)) return true;
  const available = availableMiloCredits(status);
  if (available !== null) return available <= 0 && !status.launch?.giftAvailable;
  return ['included_exhausted','paid_budget_exhausted'].includes(status.blockedReason??'');
}
export function canUseMiloLite(status:StudioAssistanceStatus|null) {
  return !!status?.enabled && !status.unresolvedCalls && status.sponsoredAvailable!==false && !['campaign_exhausted','luna_exhausted'].includes(status.blockedReason??'');
}
