import {studioAnalysisKind} from '@/lib/studio/media-analysis-contract';
import {randomUUID} from 'node:crypto';
import {query,withDbTransaction,type TransactionQueryExecutor} from '@/lib/db';
import {getActiveAccountRestrictionInExecutor} from '@/server/fraud-cleanup/restrictions';
import {analysisScopeParts,analysisRunScope,assertAnalysisScope} from './scope';
import {stableJson} from '@/server/agent-api/generation-normalization';
import {studioAssistancePolicy,type StudioAssistancePolicy} from '../assistance-policy';
import {lockAccount} from '../assistance-ledger';
import {settleStudioCredits} from '../assistance-credit-ledger';
import {studioAnalysisPolicy,priceStudioAnalysis,type StudioAnalysisPolicy} from './policy';
import {analysisSourceFingerprint,extractStudioAnalysisSource} from './source';
import {prepareStudioAnalysisProvider,parseStudioAnalysisObservations,readStudioAnalysisProviderCost} from './provider';
import {resolveAnalysisSource,type AnalysisRun} from './repository';
import {studioAnalysisLeaseExpiredSql} from './lease';
import type {StudioWorkerScope} from '../worker-host';

async function stopBeforeDispatch(tx:TransactionQueryExecutor,run:AnalysisRun){
  const processing=run.quote_json.confirmationRequired===false
    ?priceStudioAnalysis(run.policy_json,run.request_json.endSec-run.request_json.startSec,0).processingNanoUsd:0;
  await settleStudioCredits(tx,run.id,0,processing,'analysis');
  await tx.query("UPDATE studio_media_analysis_runs SET state='failed',charged_credits=0,error='Analysis stopped before provider dispatch. No analysis credits were charged.',settled_at=clock_timestamp() WHERE id=$1",[run.id]);
}

type WorkerDependencies={policy?:StudioAnalysisPolicy|null;assistancePolicy?:StudioAssistancePolicy;extract?:typeof extractStudioAnalysisSource;provider?:typeof prepareStudioAnalysisProvider;scope?:StudioWorkerScope};
/** Worker-only entry. No generation callback, API GET or chat poll calls this function. */
export async function runStudioAnalysisWorkerOnce(dependencies:WorkerDependencies={}):Promise<boolean> {
  const assistance=dependencies.assistancePolicy??studioAssistancePolicy();
  // Read candidates first; every mutation locks campaign -> account -> run.
  const scopeFilter=dependencies.scope;
  const scopeParts=scopeFilter?analysisScopeParts(scopeFilter):null;
  const candidate=(await query<AnalysisRun>(`SELECT * FROM studio_media_analysis_runs WHERE (state='queued'
    OR (provider_snapshot IS NOT NULL AND (state='running' OR (state='unknown' AND error='ANALYSIS_SETTLEMENT_PENDING')))
    OR (state='running' AND ${studioAnalysisLeaseExpiredSql()}))
    ${scopeFilter?`AND user_id=$1 AND ${scopeParts?.sessionId?'composer_session_id':'project_id'}=$2 AND id=$3`:''} ORDER BY created_at LIMIT 1`,scopeFilter?[scopeFilter.userId,scopeParts?.sessionId??scopeFilter.projectId,scopeFilter.requestId]:[]))[0];
  if(!candidate)return false;
  const workerId=randomUUID();
  const run=await withDbTransaction(async tx=>{
    await lockAccount(tx,candidate.user_id,assistance);
    const current=(await tx.query<AnalysisRun>(`SELECT * FROM studio_media_analysis_runs WHERE id=$1 AND
      (state='queued' OR (provider_snapshot IS NOT NULL AND (state='running' OR (state='unknown' AND error='ANALYSIS_SETTLEMENT_PENDING'))) OR (state='running' AND ${studioAnalysisLeaseExpiredSql()})) FOR UPDATE SKIP LOCKED`,[candidate.id]))[0];
    if(!current)return null;
    // An expired sponsored extraction might already have consumed compute.
    // Settle that allowance once and fence the old worker.
    if(current.state==='running'&&current.quote_json.confirmationRequired===false&&!current.dispatched_at){
      await stopBeforeDispatch(tx,current);
      return null;
    }
    if(current.dispatched_at&&!current.provider_snapshot){await tx.query("UPDATE studio_media_analysis_runs SET state='unknown',error='Provider usage remains unresolved.' WHERE id=$1",[current.id]);return null;}
    await tx.query("UPDATE studio_media_analysis_runs SET state='running',worker_id=$2,started_at=clock_timestamp() WHERE id=$1",[current.id,workerId]);
    return {...current,state:'running' as const,worker_id:workerId};
  });
  if(!run)return false;
  const sponsored=run.quote_json.confirmationRequired===false;
  let dispatched=!!run.dispatched_at;
  let settlementPending=false;
  const actor=analysisRunScope(run);
  try {
    let snapshot=run.provider_snapshot;
    if(!snapshot){
      const active=dependencies.policy===undefined?studioAnalysisPolicy():dependencies.policy;
      if(!active||stableJson(active)!==stableJson(run.policy_json)||!assistance.enabled||!assistance.credits)throw new Error('ANALYSIS_PROFILE_UNAVAILABLE');
      await assertAnalysisScope({query},actor);
      const media=await resolveAnalysisSource(actor,run.request_json);
      if(analysisSourceFingerprint(media)!==run.source_fingerprint)throw new Error('ANALYSIS_SOURCE_CHANGED');
      const source=await (dependencies.extract??extractStudioAnalysisSource)(media,run.request_json,AbortSignal.timeout(120_000),{preferScenes:!!assistance.launch});
      const prepared=await (dependencies.provider??prepareStudioAnalysisProvider)(run.policy_json,run.request_json,source,run.quote_json.model);
      await withDbTransaction(async tx=>{
        await lockAccount(tx,run.user_id,assistance);
        if(await getActiveAccountRestrictionInExecutor(run.user_id,tx))throw new Error('ANALYSIS_ACCOUNT_RESTRICTED');
        await assertAnalysisScope(tx,actor,true);
        const retained=(await resolveAnalysisSource(actor,run.request_json,tx,true));
        if(analysisSourceFingerprint(retained)!==run.source_fingerprint)throw new Error('ANALYSIS_SOURCE_CHANGED');
        const saved=await tx.query(`UPDATE studio_media_analysis_runs SET dispatched_at=clock_timestamp(),source_hash=$3 WHERE id=$1 AND worker_id=$2 AND state='running' AND dispatched_at IS NULL RETURNING id`,[run.id,workerId,source.sourceHash]);
        if(!saved.length)throw new Error('ANALYSIS_WORKER_SUPERSEDED');
      });
      dispatched=true;
      snapshot={...await prepared.dispatch(),sampledAtSec:source.frames.map(frame=>frame.atSec)};
      // Persist known output/usage first. A later failure replays this snapshot only.
      const saved=await query(`UPDATE studio_media_analysis_runs SET provider_snapshot=$3::jsonb,
        error=CASE WHEN state='unknown' THEN 'ANALYSIS_SETTLEMENT_PENDING' ELSE error END
        WHERE id=$1 AND worker_id=$2 AND state IN ('running','unknown') AND dispatched_at IS NOT NULL AND settled_at IS NULL AND provider_snapshot IS NULL RETURNING id`,[run.id,workerId,JSON.stringify(snapshot)]);
      if(!saved.length)throw new Error('ANALYSIS_SNAPSHOT_UNAVAILABLE');
    }
    const providerNanoUsd=readStudioAnalysisProviderCost(snapshot,studioAnalysisKind(run.request_json),run.policy_json,run.quote_json.model);
    if(providerNanoUsd===null)throw new Error('ANALYSIS_USAGE_UNKNOWN');
    const price=priceStudioAnalysis(run.policy_json,run.request_json.endSec-run.request_json.startSec,providerNanoUsd);
    const customerCents=sponsored?0:price.cents;
    const customerCredits=sponsored?0:price.credits;
    if(customerCredits>run.quote_json.maxCredits||price.supplierNanoUsd>Number(run.reserved_supplier_nano_usd))throw new Error('ANALYSIS_USAGE_UNKNOWN');
    let result:AnalysisRun['result_json']=null;
    try{result=parseStudioAnalysisObservations(snapshot.outputText,run.request_json,snapshot.sampledAtSec??[]);}catch{/* Known paid usage, but no reliable artistic observation. */}
    settlementPending=true;
    await withDbTransaction(async tx=>{
      await lockAccount(tx,run.user_id,assistance);
      const state=(await tx.query<AnalysisRun>('SELECT * FROM studio_media_analysis_runs WHERE id=$1 FOR UPDATE',[run.id]))[0];
      if(state.settled_at)return;
      if(state.worker_id!==workerId)throw new Error('ANALYSIS_WORKER_SUPERSEDED');
      await settleStudioCredits(tx,run.id,customerCents,price.supplierNanoUsd,'analysis');
      await tx.query(`UPDATE studio_media_analysis_runs SET state=$2,result_json=$3::jsonb,charged_credits=$4,error=$5,settled_at=clock_timestamp() WHERE id=$1`,[run.id,result?'completed':'failed',JSON.stringify(result),customerCredits,result?null:'The analysis returned no reliable observations. Known usage has been settled.']);
    });
    return true;
  } catch {
    await withDbTransaction(async tx=>{
      await lockAccount(tx,run.user_id,assistance);
      const current=(await tx.query<AnalysisRun>('SELECT * FROM studio_media_analysis_runs WHERE id=$1 FOR UPDATE',[run.id]))[0];
      if(current.settled_at||current.worker_id!==workerId)return;
      if(dispatched||current.dispatched_at){await tx.query("UPDATE studio_media_analysis_runs SET state='unknown',error=$2 WHERE id=$1",[run.id,settlementPending?'ANALYSIS_SETTLEMENT_PENDING':sponsored?'Provider usage is unresolved. Check this analysis before trying again.':'Provider usage is unresolved. Credits remain reserved; do not repeat this analysis.']);}
      else await stopBeforeDispatch(tx,current);
    });
    return true;
  }
}
