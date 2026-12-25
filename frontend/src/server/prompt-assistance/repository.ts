import {createHash,randomUUID} from 'node:crypto';
import {promptWorkersEnabled,promptWorkersReady,promptExecutionOwner} from './worker-policy';
import {query,withDbTransaction,type QueryExecutor,type TransactionQueryExecutor} from '@/lib/db';
import {stableJson} from '@/server/agent-api/generation-normalization';
import {promptSessionScope} from '@/lib/prompt-assistance/session';
import {lockAccount,openStudioAssistanceTurn} from '@/server/studio/assistance-ledger';
import type {StudioAssistancePolicy} from '@/server/studio/assistance-policy';
import type {StudioAssistantModel,MiloRuntimePolicy} from '@/lib/studio/assistance-contract';
import type {PromptAssistanceReply,PromptAssistanceRequest} from '@/lib/prompt-assistance/contract';
import type {Response} from 'openai/resources/responses/responses';

export type PromptRequestScope={userId:string;sessionId:string;requestId:string};
export type PromptRequestRow={execution_version?:'legacy-sync-v1'|'durable-v1';execution_deadline_at?:Date|null;execution_owner?:string|null;worker_started_at?:Date|null;worker_attempts?:number;created_at?:Date;user_id:string;session_id:string;request_id:string;input_hash:string;input_json:PromptAssistanceRequest;lease_id:string;lease_expires_at:Date;state:'preparing'|'calling'|'reported'|'complete'|'failed'|'unknown';model:StudioAssistantModel;runtime_policy?:MiloRuntimePolicy;call_id:string|null;context_json:unknown;response_json:Response|null;reply_json:PromptAssistanceReply|null;error:string|null};
const requestProjection="SELECT r.*,t.tariff_snapshot->'runtime' runtime_policy FROM prompt_assistance_requests r JOIN studio_assistance_turns t ON t.user_id=r.user_id AND t.project_id='composer:'||r.session_id::text AND t.request_id=r.request_id";
export const composerScope=(userId:string,sessionId:string)=>({userId,projectId:`composer:${sessionId}`});
export const promptScopeValues=(row:PromptRequestRow)=>[row.user_id,row.session_id,row.request_id];
export async function readPromptRequest(userId:string,sessionId:string,requestId:string,db:QueryExecutor={query}) {
  const row=(await db.query<PromptRequestRow>(requestProjection+' WHERE r.user_id=$1 AND r.session_id=$2 AND r.request_id=$3',[userId,sessionId,requestId]))[0];
  if(!row)throw new Error('REQUEST_NOT_FOUND');
  return row;
}
export type PromptAdmission = {enabled?:boolean;executionOwner?:string} & (
  | {clientSurface?:'mobile'}
  | {clientSurface:'desktop';funding:'included'|'allow_purchased';maxMessageCredits:number}
);
export async function claimPromptRequest(userId:string,input:PromptAssistanceRequest,policy:StudioAssistancePolicy,workers:PromptAdmission={}) {
  if(!userId)throw new Error('UNAUTHORIZED');
  const desktop=workers.clientSurface==='desktop'
    ? {clientSurface:workers.clientSurface,funding:workers.funding,maxMessageCredits:workers.maxMessageCredits}
    : undefined;
  if(desktop && (!policy.credits || !input.assistanceModel || input.assistanceModel==='gpt-6-luna' ||
    !Number.isSafeInteger(desktop.maxMessageCredits) || desktop.maxMessageCredits<1 ||
    input.draft.references.length || input.draft.storyboard || input.referencePicker))
    throw new Error('ASSISTANCE_SELECTION_CHANGED');
  const hash=createHash('sha256').update(stableJson(desktop?{input,desktop}:input)).digest('hex');
  return withDbTransaction(async tx=>{
    await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[`prompt-assistance:${userId}`]);
    if((await tx.query('SELECT 1 FROM prompt_assistance_abandoned_requests WHERE user_id=$1 AND session_id=$2 AND request_id=$3',[userId,input.sessionId,input.requestId])).length)throw new Error('REQUEST_CLOSED');
    const prior=(await tx.query<PromptRequestRow>(requestProjection+' WHERE r.user_id=$1 AND r.session_id=$2 AND r.request_id=$3',[userId,input.sessionId,input.requestId]))[0];
    if(prior){if(prior.input_hash!==hash)throw new Error('REQUEST_CONFLICT');return {row:prior,claimed:false};}
    if(!(workers.enabled??promptWorkersEnabled())||!await promptWorkersReady(tx))throw new Error('WORKER_UNAVAILABLE');
    const executionOwner=workers.executionOwner??promptExecutionOwner();
    // Never redispatch an expired call. Dispatched closeout requires the financial resolution path.
    await tx.query("UPDATE prompt_assistance_requests SET state=CASE WHEN call_id IS NULL THEN 'failed' ELSE 'unknown' END,error=CASE WHEN call_id IS NULL AND execution_version='durable-v1' THEN 'REQUEST_DEADLINE' ELSE 'REQUEST_INTERRUPTED' END,updated_at=clock_timestamp() WHERE user_id=$1 AND state IN ('preparing','calling') AND lease_expires_at<clock_timestamp() AND (execution_version='legacy-sync-v1' OR execution_deadline_at<=clock_timestamp())",[userId]);
    if((await tx.query("SELECT 1 FROM prompt_assistance_requests WHERE user_id=$1 AND state IN ('preparing','calling','reported','unknown') LIMIT 1",[userId])).length)throw new Error('REQUEST_PENDING');
    // Customer waivers cannot recycle purchased credits into unlimited unbilled
    // supplier calls. Manual support decisions do not consume this automatic cap.
    if((await tx.query(`SELECT c.id FROM studio_assistance_calls c JOIN studio_assistance_resolutions r ON r.call_id=c.id
      WHERE c.user_id=$1 AND c.state<>'settled' AND r.action='waive_unknown' AND r.operator_id='system:composer-unanswered'
      LIMIT 1 OFFSET 2`,[userId])).length)throw new Error('ASSISTANCE_RECOVERY_REQUIRED');
    await ensurePromptSession(userId,input.sessionId,input.draft,tx);
    const count=(await tx.query<{n:string}>('SELECT count(*)::text n FROM prompt_assistance_requests WHERE user_id=$1 AND session_id=$2',[userId,input.sessionId]))[0];
    if(Number(count.n)>=100)throw new Error('SESSION_FULL');
    const account=await lockAccount(tx,userId,policy);
    if(input.assistanceModel!==undefined&&((!desktop&&account.selected_model!==input.assistanceModel)||Number(account.revision)!==input.assistanceRevision))throw new Error('ASSISTANCE_SELECTION_CHANGED');
    const turn=await openStudioAssistanceTurn(composerScope(userId,input.sessionId),input.requestId,policy,tx,
      desktop?input.assistanceModel:undefined,undefined,desktop?.funding);
    if(desktop && (turn.model!==input.assistanceModel || turn.mode!==(desktop.funding==='included'?'included_sol':'paid_sol')))
      throw new Error('ASSISTANCE_SELECTION_CHANGED');
    const row=(await tx.query<PromptRequestRow>(`WITH admission AS (SELECT clock_timestamp() admitted_at) INSERT INTO prompt_assistance_requests(user_id,session_id,request_id,input_hash,input_json,lease_id,state,model,created_at,execution_version,execution_deadline_at,execution_owner,lease_expires_at,context_json) SELECT $1,$2,$3,$4,$5::jsonb,$6,'preparing',$7,admitted_at,'durable-v1',admitted_at+interval '600 seconds',$8,admitted_at+interval '630 seconds',$9::jsonb FROM admission RETURNING *`,[userId,input.sessionId,input.requestId,hash,JSON.stringify(input),randomUUID(),turn.model,executionOwner,workers.clientSurface ? JSON.stringify(desktop??{clientSurface:workers.clientSurface}) : null]))[0];
    return {row:{...row,runtime_policy:turn.tariff_snapshot?.runtime},claimed:true};
  });
}
export async function readPromptHistory(row:PromptRequestRow) {
  const previous=await query<Pick<PromptRequestRow,'input_json'|'reply_json'|'state'>>(`SELECT input_json,reply_json,state FROM prompt_assistance_requests WHERE user_id=$1 AND session_id=$2 AND state IN ('complete','failed') AND request_id<>$3 ORDER BY created_at DESC,request_id DESC LIMIT 8`,promptScopeValues(row));
  return previous.reverse().flatMap(item=>item.state==='failed'
    ?[{role:'user' as const,content:JSON.stringify({message:item.input_json.message,replyUnavailable:true})}]
    :[{role:'user' as const,content:item.input_json.message},{role:'assistant' as const,content:JSON.stringify(item.reply_json)}]);
}

export async function ensurePromptSession(userId:string,sessionId:string,draft:{surface:string;mode:string;workflow?:string},tx:TransactionQueryExecutor) {
  const scope=promptSessionScope(draft);
  await tx.query('INSERT INTO prompt_assistance_sessions(user_id,id,scope) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[userId,sessionId,scope]);
  const session=(await tx.query<{scope:string;active:boolean}>('SELECT scope,expires_at>clock_timestamp() active FROM prompt_assistance_sessions WHERE user_id=$1 AND id=$2',[userId,sessionId]))[0];
  if(!session?.active)throw new Error('SESSION_EXPIRED');
  if(session.scope!==scope)throw new Error('SESSION_SCOPE_CHANGED');
}

/** Private blocker identity only: never import an old reply/proposal into a new chat. */
export async function readPendingPromptRequestPointer(userId:string){
  const row=(await query<PromptRequestRow&{scope:string}>(`SELECT r.*,s.scope FROM prompt_assistance_requests r
    JOIN prompt_assistance_sessions s ON s.user_id=r.user_id AND s.id=r.session_id
    WHERE r.user_id=$1 AND r.state IN ('preparing','calling','reported','unknown') ORDER BY r.created_at LIMIT 1`,[userId]))[0];
  if(!row)return undefined;
  return {sessionId:row.session_id,requestId:row.request_id,scope:row.scope,phase:promptRequestPhase(row),
    ...(row.execution_deadline_at?{deadlineAt:new Date(row.execution_deadline_at).toISOString()}:{} )};
}
export function promptRequestPhase(row:PromptRequestRow):'queued'|'preparing'|'calling'|'recovering'|undefined{
  if(row.state==='complete'||row.state==='failed')return undefined;
  return row.state==='unknown'||row.state==='reported'?'recovering':row.call_id?'calling':row.worker_started_at?'preparing':'queued';
}
