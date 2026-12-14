import type {QueryExecutor, TransactionQueryExecutor} from '@/lib/db';
import {
  MILO_ASTRA, MILO_LAUNCH_MAX_CREDITS, MILO_LAUNCH_VERSION, MILO_LITE_MAX_OUTPUT_TOKENS,
  type MiloLaunchRuntime, type StudioAssistantModel, type StudioCreditBalance,
} from '@/lib/studio/assistance-contract';
import {AgentApiError} from '@/server/agent-api/errors';
import type {MiloLaunch} from './assistance-policy';

const grossLimitNanoUsd = 60_000_000_000;
const sharedGiftCents = 500;
const giftPerMessageCents = MILO_LAUNCH_MAX_CREDITS / 10;
const liteStudioTurns = 10;

// Under the account lock. Count distinct admissions, never the number of tool calls.
export async function launchRuntime(tx:TransactionQueryExecutor, userId:string, projectId:string,
  model:StudioAssistantModel, launch:MiloLaunch): Promise<MiloLaunchRuntime> {
  const identity = {version:MILO_LAUNCH_VERSION,startedAt:launch.startedAt} as const;
  if (model!=='gpt-6-luna') {
    return {...identity, provider:MILO_ASTRA, reasoning:model==='gpt-6.1-sol'?'high':'medium', maxOutputTokens:6000};
  }
  const upgraded = projectId.startsWith('composer:') || !(await tx.query(
    `SELECT 1 FROM studio_assistance_turns WHERE user_id=$1 AND project_id NOT LIKE 'composer:%'
      AND created_at>=date_trunc('month',transaction_timestamp() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
      AND model='gpt-6-luna' AND tariff_snapshot->'runtime'->>'provider'='gpt-6.1-terra'
      LIMIT 1 OFFSET $2`,[userId,liteStudioTurns-1])).length;
  return upgraded
    ? {...identity, provider:'gpt-6.1-terra', reasoning:'high', maxOutputTokens:6000}
    : {...identity, provider:'gpt-6-luna', reasoning:'high', maxOutputTokens:MILO_LITE_MAX_OUTPUT_TOKENS};
}

// Serialize chat and media admission. A settled reservation only decreases gross exposure.
// The existing discovery and media caps are independent and continue to apply.
export async function launchBudget(db:QueryExecutor, launch:MiloLaunch, lock=false) {
  if(lock) await db.query("SELECT pg_advisory_xact_lock(hashtextextended('milo-launch-budget-v1',0))");
  const [chat] = await db.query<{gross:string;gifts:string;media:boolean;ready:boolean}>(`
    SELECT COALESCE(sum(COALESCE(provider_max_nano_usd,reserved_nano_usd)),0)::text gross,
      COALESCE(sum((pricing_snapshot->'launch'->>'giftCents')::integer),0)::text gifts,
      to_regclass('public.studio_analysis_credit_funding') IS NOT NULL media,
      to_regprocedure('public.enforce_milo_launch_route()') IS NOT NULL ready
    FROM studio_assistance_calls WHERE created_at >= $1::timestamptz`,[launch.startedAt]);
  if(!chat.ready) throw new AgentApiError('ENGINE_UNAVAILABLE','Milo launch accounting is not installed.');
  let gross = Number(chat.gross);
  if(chat.media) {
    const [media]=await db.query<{gross:string}>(`SELECT COALESCE(sum(CASE WHEN f.reserved_sponsored_nano_usd>0
      THEN COALESCE(f.charged_sponsored_nano_usd,f.reserved_sponsored_nano_usd) ELSE r.reserved_supplier_nano_usd END),0)::text gross
      FROM studio_media_analysis_runs r JOIN studio_analysis_credit_funding f ON f.call_id=r.id
      WHERE r.confirmed_at >= $1::timestamptz`,[launch.startedAt]);
    gross+=Number(media.gross);
  }
  return {grossUsd:gross/1e9,limitUsd:grossLimitNanoUsd/1e9,remainingNanoUsd:Math.max(0,grossLimitNanoUsd-gross),giftCents:Math.max(0,sharedGiftCents-Number(chat.gifts)),alert:gross>=40_000_000_000};
}

export async function checkLaunchMedia(tx:TransactionQueryExecutor,launch:MiloLaunch|undefined,amount:number) {
  if(launch && amount>(await launchBudget(tx,launch,true)).remainingNanoUsd)
    throw new AgentApiError('SPENDING_LIMIT_EXCEEDED','Milo analysis is temporarily unavailable. Your balance is unchanged.');
}

type LaunchHold={includedCents:number;giftCents:number;quotedCents:number;ceilingCents:number};
export function launchHold(credits:StudioCreditBalance, paid:boolean, giftRemaining:number, requested:number):LaunchHold|null {
  const includedCents=Math.min(requested,credits.included.remaining/10);
  const giftCents=Math.min(requested-includedCents,giftRemaining);
  const quotedCents=requested-giftCents;
  if(quotedCents>includedCents+(paid?credits.purchased.remaining/10:0))return null;
  return {includedCents,giftCents,quotedCents,ceilingCents:requested};
}
export function cappedLaunchCost(aggregateCents:number,taskMaxCredits?:number) {
  return Math.min(aggregateCents, giftPerMessageCents, (taskMaxCredits??MILO_LAUNCH_MAX_CREDITS)/10);
}
// Reserve gift exposure before dispatch, spend only after included credits and before purchased ones.
export function settleLaunchHold(snapshot:unknown,quotedCents:number,actualIncrease:number){
  const hold=(snapshot as {launch?:LaunchHold}|null)?.launch;
  if(!hold || [hold.includedCents,hold.giftCents,hold.ceilingCents,actualIncrease,quotedCents].some(n=>!Number.isSafeInteger(n)||n<0)
    ||hold.quotedCents!==quotedCents||hold.includedCents>quotedCents
    ||hold.giftCents+quotedCents!==hold.ceilingCents||hold.ceilingCents>giftPerMessageCents)
    throw new Error('Invalid Milo launch reservation');
  const increment=Math.min(actualIncrease,hold.ceilingCents);
  const giftCents=Math.min(Math.max(0,increment-hold.includedCents),hold.giftCents);
  return {...hold,giftCents,chargedCents:increment-giftCents};
}
