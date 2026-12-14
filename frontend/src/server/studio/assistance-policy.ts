import {STUDIO_ASSISTANCE_POLICY_VERSION,STUDIO_ASSISTANCE_LEGACY_POLICY_VERSION,MILO_LAUNCH_VERSION} from '@/lib/studio/assistance-contract';
export type MiloLaunch = {startedAt:string;endsAt:string};
export function miloLaunchWindow(env:Readonly<Record<string,string|undefined>>,now=Date.now()):MiloLaunch|undefined {
  const startedAt=env.MILO_LAUNCH_START_UTC;
  if(env.MILO_LAUNCH_APPROVED!==MILO_LAUNCH_VERSION||!startedAt||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(startedAt))return;
  const start=Date.parse(startedAt),end=start+30*86400000;
  if(!Number.isFinite(start)||new Date(start).toISOString()!==startedAt.replace('Z','.000Z')||now<start||now>=end)return;
  return {startedAt,endsAt:new Date(end).toISOString()};
}
export const STUDIO_ASSISTANCE_CAMPAIGN_ID='studio-discovery-2026-10';
export type StudioAssistancePolicy = {launch?:MiloLaunch;enabled: boolean;solAllowanceNanoUsd: number;lunaAllowanceNanoUsd: number;campaignNanoUsd: number;maxAdditionalBudgetCents: number;credits?:boolean;lunaMaxInputTokens?:number;version?:typeof STUDIO_ASSISTANCE_POLICY_VERSION|typeof STUDIO_ASSISTANCE_LEGACY_POLICY_VERSION};
/** Injected legacy policies omit credits; identity always follows the selected funding regime. */
export function studioAssistancePolicyVersion(policy:Pick<StudioAssistancePolicy,'credits'>) {
  return policy.credits===true?STUDIO_ASSISTANCE_POLICY_VERSION:STUDIO_ASSISTANCE_LEGACY_POLICY_VERSION;
}
export function studioAssistancePolicy(env: Readonly<Record<string,string|undefined>> = process.env): StudioAssistancePolicy {
  const globalEndpoint = !env.OPENAI_BASE_URL || env.OPENAI_BASE_URL.replace(/\/$/,'') === 'https://api.openai.com/v1';
  const credits=env.NODE_ENV!=='production'||env.STUDIO_ASSISTANCE_APPROVED_POLICY===STUDIO_ASSISTANCE_POLICY_VERSION;
  const version=studioAssistancePolicyVersion({credits});
  const enabled=globalEndpoint && env.STUDIO_ASSISTANCE_ENABLED === 'true' && (env.NODE_ENV !== 'production' || env.STUDIO_ASSISTANCE_APPROVED_POLICY === version);
  const launch=enabled&&credits?miloLaunchWindow(env):undefined;
  return {enabled,...(launch?{launch}:{}),
    solAllowanceNanoUsd: 1_000_000_000,lunaAllowanceNanoUsd: 250_000_000,campaignNanoUsd: 100_000_000_000,maxAdditionalBudgetCents: 2000,credits,version,lunaMaxInputTokens:128_000};
}
