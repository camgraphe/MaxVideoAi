import type {StudioAssistantModel} from '@/lib/studio/assistance-contract';
import {query} from '@/lib/db';
import type {StudioGenerationActor} from '@/server/agent-api/generation-actor';
import {AgentApiError} from '@/server/agent-api/errors';
import {getActiveAccountRestrictionStrict} from '@/server/fraud-cleanup/restrictions';
import {assertStudioTaskExecution, setStudioTaskPhase, type StudioTaskExecution} from '../tasks/execution';
import {sourceIntent,sourceQuestion} from './intent';
import {sourceConfigured} from './policy';
import {sourceJournal, type SourceScope} from './journal';
import {readPage} from './page';
import {searchWeb} from './search';
import {inspectVideo} from './youtube';
import type {Reading, SourceReader, SourceResult} from './types';

const read:SourceReader = (source,signal) => {
  if (source.kind==='page') return readPage(source.url,signal);
  if (source.kind==='search') return searchWeb(source.query,signal);
  return inspectVideo(source,signal);
};

type SourceRequest = {
  actor:StudioGenerationActor;
  turn:SourceScope['turn'];
  execution?:StudioTaskExecution;
  model:StudioAssistantModel;
  replayOnly?:boolean;
  message:string;
};

export async function readSubmittedSource(request:SourceRequest, reader:SourceReader=read):Promise<SourceResult|null>{
  const {message,model,actor,execution} = request;
  const source = sourceIntent(message);
  const unavailable = {issue:'unavailable'} as const;
  if (!source) {
    const help=sourceQuestion(message);
    if (!help || request.replayOnly || execution?.recoveryOnly) return null;
    if (model==='gpt-6-luna' && help!=='page') return {issue:'lite'};
    if (reader===read && !sourceConfigured(help)) return unavailable;
    const enabled=await query('SELECT kind FROM studio_source_settings WHERE kind=$1 AND enabled',[help]).catch(()=>[]);
    return enabled.length ? {help} : unavailable;
  }
  if ('issue' in source) return source;
  const journal = sourceJournal(request,source);
  const replay = () => journal.replay().catch(() => unavailable);
  // Recoveries and budget continuations can reuse observations but cannot
  // initiate an external purchase on behalf of an earlier message.
  if (request.replayOnly || execution?.recoveryOnly ||
      (execution && execution.taskRequestId!==execution.segmentRequestId)) return replay();
  if (model==='gpt-6-luna' && source.kind!=='page') return {issue:'lite'};
  if (reader===read && !sourceConfigured(source.kind)) return unavailable;
  if (execution) await assertStudioTaskExecution(actor,execution);
  if (await getActiveAccountRestrictionStrict(actor.userId))
    throw new AgentApiError('ACCOUNT_RESTRICTED','This account is temporarily restricted. Open MaxVideoAI for help.');
  if (execution) await setStudioTaskPhase(actor,execution,'reading');
  const limit = {page:8000,search:31000,youtube:45000}[source.kind];
  const timeout = execution ? Math.min(limit, execution.deadlineAt.getTime()-Date.now()-12000) : limit;
  if (timeout<1000) return replay();
  try {
    if (!await journal.claim()) return replay();
  } catch {
    // Includes a missing migration or an ambiguous write. Never dispatch
    // without confirming that this worker owns the one durable receipt.
    console.warn('studio.public_source.claim_unavailable',source.kind);
    return unavailable;
  }

  const signal = AbortSignal.timeout(timeout);
  let result:Reading;
  try {
    result = await reader(source,signal);
  } catch {
    result = {issue:signal.aborted?'timeout':'upstream',unknown:source.kind!=='page',
      receipt:source.kind==='page'?{min:0,max:0}:{}};
  }
  // Recording the same receipt is safe to retry. Never retry the external call.
  for (let attempt=0;attempt<2;attempt++) {
    try {
      const completed = await journal.finish(result);
      if (attempt && 'issue' in completed) return replay();
      return completed;
    } catch { /* The admin report flags stale in-flight receipts as unknown. */ }
  }
  console.warn('studio.public_source.receipt_unavailable',source.kind);
  return unavailable;
}
