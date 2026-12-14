import {z} from 'zod';

export const STUDIO_ASSISTANCE_POLICY_VERSION = 'studio-credits-2026-10-05-v2';
export const STUDIO_ASSISTANCE_LEGACY_POLICY_VERSION = 'studio-beta-2026-10-03-v1';
/** Retained for immutable settlements and the earlier budget-only policy. */
export const STUDIO_ASSISTANCE_TARIFF = {
  version: 'studio-sol-usd-2026-10-03-v1', effectiveAt: '2026-10-03T00:00:00.000Z', currency: 'USD' as const,
  noncachedInputUsdPerMillion: 7.5, cachedInputUsdPerMillion: 0.3, outputUsdPerMillion: 30,
  rounding: 'Aggregate all model calls in a client message, then round up to the next USD cent.',
  maxCallsPerMessage: 4, automaticRecharge: false as const,
};
export const STUDIO_ASSISTANCE_CREDIT_TARIFF = {
  ...STUDIO_ASSISTANCE_TARIFF,
  version: 'studio-sol-usd-2026-10-05-v2', effectiveAt: '2026-10-05T00:00:00.000Z',
  noncachedInputUsdPerMillion: 5, cachedInputUsdPerMillion: 0.2, outputUsdPerMillion: 20,
};
export const STUDIO_ASSISTANCE_TERRA_TARIFF = {
  ...STUDIO_ASSISTANCE_CREDIT_TARIFF,
  version: 'studio-terra-usd-2026-10-29-v1', effectiveAt: '2026-10-29T00:00:00.000Z',
  noncachedInputUsdPerMillion: 2.5, cachedInputUsdPerMillion: 0.1, outputUsdPerMillion: 10,
};
// Selection keys are also persisted by older mobile clients. Only the frozen
// request route determines the provider, never the current account preference.
export const MILO_ASTRA = 'gpt-6.3-astra';
export const MILO_LAUNCH_VERSION = 'milo-launch-2026-12-14-v1';
export const MILO_LAUNCH_MAX_CREDITS = 250;
export const MILO_LAUNCH_BONUS = 2500;
const astraTariff = {
  ...STUDIO_ASSISTANCE_CREDIT_TARIFF, effectiveAt:'2026-12-14T00:00:00.000Z',
  noncachedInputUsdPerMillion:8, cachedInputUsdPerMillion:0.4, cacheWriteUsdPerMillion:10,
  outputUsdPerMillion:40, rounding:'Aggregate per message, round down to whole cents and cap at 250 credits.',
};
export const MILO_ASTRA_STANDARD = {...astraTariff,version:'milo-astra-standard-2026-12-14-v1'};
export const MILO_ASTRA_MAX = {...astraTariff,version:'milo-astra-max-2026-12-14-v1'};
export const isAstraTariff = (version:string) => version===MILO_ASTRA_STANDARD.version || version===MILO_ASTRA_MAX.version;
export const studioAssistantModelSchema = z.enum(['gpt-6-luna','gpt-6.1-terra','gpt-6.1-sol']);
export const MILO_LEVELS = {
  lite: {label:'Lite',model:'gpt-6-luna',reasoning:'high'},
  standard: {label:'Standard',model:'gpt-6.1-terra',reasoning:'high'},
  max: {label:'Max',model:'gpt-6.1-sol',reasoning:'xhigh'},
} as const;
export type MiloLevel = keyof typeof MILO_LEVELS;
export function miloLevelForModel(model:StudioAssistantModel):MiloLevel {
  return model==='gpt-6-luna'?'lite':model==='gpt-6.1-terra'?'standard':'max';
}
export const MILO_RUNTIME_LEGACY_VERSION='milo-levels-2026-10-29-v1';
export const MILO_RUNTIME_VERSION='milo-levels-2026-11-08-v2';
export const MILO_LITE_MAX_OUTPUT_TOKENS=32000;
export function studioMiloRuntime(model:StudioAssistantModel) {
  return {version:MILO_RUNTIME_VERSION,reasoning:MILO_LEVELS[miloLevelForModel(model)].reasoning,maxOutputTokens:model==='gpt-6-luna'?MILO_LITE_MAX_OUTPUT_TOKENS:6000} as const;
}
export type MiloProviderModel = StudioAssistantModel | typeof MILO_ASTRA;
export type MiloLaunchRuntime = {
  version:typeof MILO_LAUNCH_VERSION;
  provider:MiloProviderModel;
  reasoning:'medium'|'high';
  maxOutputTokens:6000|typeof MILO_LITE_MAX_OUTPUT_TOKENS;
  startedAt:string;
};
export type MiloRuntimePolicy=(Omit<ReturnType<typeof studioMiloRuntime>,'version'>&{version:typeof MILO_RUNTIME_VERSION|typeof MILO_RUNTIME_LEGACY_VERSION})|MiloLaunchRuntime;
export function studioCreditTariffForModel(model:StudioAssistantModel, launch=false) {
  if(launch && model!=='gpt-6-luna')return model==='gpt-6.1-terra'?MILO_ASTRA_STANDARD:MILO_ASTRA_MAX;
  return model==='gpt-6.1-terra'?STUDIO_ASSISTANCE_TERRA_TARIFF:STUDIO_ASSISTANCE_CREDIT_TARIFF;
}
export function isStudioCreditTariff(version:string) {
  return isAstraTariff(version)||version===STUDIO_ASSISTANCE_CREDIT_TARIFF.version||version===STUDIO_ASSISTANCE_TERRA_TARIFF.version;
}
export function isStudioCreditCall(call:{model:string;tariff_version:string}) {
  return (call.model===MILO_ASTRA&&isAstraTariff(call.tariff_version))
    ||(call.model==='gpt-6.1-sol'&&call.tariff_version===STUDIO_ASSISTANCE_CREDIT_TARIFF.version)
    ||(call.model==='gpt-6.1-terra'&&call.tariff_version===STUDIO_ASSISTANCE_TERRA_TARIFF.version);
}
export function studioAssistanceTariff(version: string) {
  if(version===MILO_ASTRA_STANDARD.version)return MILO_ASTRA_STANDARD;
  if(version===MILO_ASTRA_MAX.version)return MILO_ASTRA_MAX;
  if(version===STUDIO_ASSISTANCE_TARIFF.version)return STUDIO_ASSISTANCE_TARIFF;
  if(version===STUDIO_ASSISTANCE_CREDIT_TARIFF.version)return STUDIO_ASSISTANCE_CREDIT_TARIFF;
  if(version===STUDIO_ASSISTANCE_TERRA_TARIFF.version)return STUDIO_ASSISTANCE_TERRA_TARIFF;
  return null;
}
export const STUDIO_SOL_CREDITS_PER_DOLLAR = 1000;
export const STUDIO_SOL_MONTHLY_CREDITS = 500;
export const STUDIO_SOL_PACK_CENTS = [200,500,1000] as const;
export type StudioCreditQuantity = {total:number;remaining:number;reserved:number};
export type StudioCreditBalance = {
  creditsPerDollar:number;
  included:StudioCreditQuantity&{period:string;renewsAt:string;priorReserved?:number};
  purchased:StudioCreditQuantity&{packs:Array<StudioCreditQuantity&{id:string;amountCents:number;purchasedAt:string}>};
};
export type StudioAssistantModel = z.infer<typeof studioAssistantModelSchema>;
export type StudioAssistanceMode = 'included_sol' | 'paid_sol' | 'sponsored_luna';
export type StudioAssistanceBlockedReason = 'disabled' | 'included_exhausted' | 'luna_exhausted' | 'paid_budget_exhausted' | 'campaign_exhausted' | null;
export type StudioAssistanceStatus = {
  launch?: {endsAt:string;maxMessageCredits:number;giftAvailable:boolean};
  enabled: boolean; policyVersion: string; revision: number;
  selectedModel: StudioAssistantModel; mode: StudioAssistanceMode;
  tariff: typeof STUDIO_ASSISTANCE_TARIFF;
  includedSol: {remainingPercent: number; renewal: 'one_time'|'monthly'};
  sponsoredLuna: {remainingPercent: number; renewal: 'one_time'|'unlimited'};
  credits?:StudioCreditBalance;
  sponsoredAvailable?:boolean;
  /** maxAdditionalBudgetCents is the current permitted increment to authorizedCents. */
  paid: {enabled: boolean; authorizedCents: number; spentCents: number; reservedCents: number; remainingCents: number; maxAdditionalBudgetCents: number};
  unresolvedCalls: number; canContinue: boolean; blockedReason: StudioAssistanceBlockedReason;
};
export const studioAssistanceChoiceSchema = z.discriminatedUnion('action',[
  z.object({action:z.literal('purchase_pack'),amountCents:z.union([z.literal(200),z.literal(500),z.literal(1000)]),tariffVersion:z.string(),expectedRevision:z.number().int().nonnegative(),purchaseKey:z.string().uuid()}).strict(),
  z.object({action:z.literal('resume_paid'),tariffVersion:z.string(),expectedRevision:z.number().int().nonnegative()}).strict(),
  z.object({action: z.literal('authorize_paid'),budgetCents: z.number().int().nonnegative().max(1_000_000),tariffVersion: z.string(),expectedRevision: z.number().int().nonnegative()}).strict(),
  z.object({action: z.enum(['select_luna','select_terra','select_sol','disable_paid']),expectedRevision: z.number().int().nonnegative()}).strict(),
]);
export type StudioAssistanceChoice = z.infer<typeof studioAssistanceChoiceSchema>;

export const assistanceNextActionSchema=z.object({type:z.literal('studio_assistance'),reason:z.enum(['included_exhausted','luna_exhausted','paid_budget_exhausted','campaign_exhausted','usage_unresolved','wallet_insufficient','call_limit','luna_busy','luna_request_too_large','policy_changed']),safeToStartNewRequest:z.boolean(),canStartFollowup:z.boolean().optional(),completedModelCalls:z.number().int().nonnegative().optional()});
export type AssistanceNextAction=z.infer<typeof assistanceNextActionSchema>;
