import {referenceRightsResponse} from '@/server/reference-rights';
import {NextResponse,type NextRequest} from 'next/server';
import {z,ZodError} from 'zod';
import {resolveStudioApiAccess,type StudioAccessDecision} from '@/server/studio/access';
import {STUDIO_ANALYSIS_PILOT_HEADER} from '@/lib/studio/media-analysis-contract';
import {studioAnalysisPilotEnabled} from '@/server/studio/media-analysis/pilot-funding';
import {AgentApiError} from '@/server/agent-api/errors';
import {promptAnalysisActionSchema} from '@/lib/prompt-assistance/analysis-contract';
import {createComposerAnalysisService} from '@/server/studio/media-analysis/service';
import {scheduleStudioWorker} from '@/server/studio/worker-host';
import {composerScope} from './repository';
import {preparePromptReferenceAnalysis,startRecommendedPromptAnalysis} from './reference-analysis';
import {boundedPromptJson,type PromptBearerTransport} from './route-handler';
import type {PromptAssistanceRequest} from '@/lib/prompt-assistance/contract';
// Reference-analysis actions retain their original bound; long chat bodies use a separate envelope.
const PROMPT_ANALYSIS_BODY_MAX_BYTES=64*1024;
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store','Vary':'Cookie, Authorization'}});
export async function handlePromptAnalysis(req:NextRequest,deps:{enabled?:boolean;access?:(req:NextRequest)=>Promise<StudioAccessDecision>}={},bearer?:{authenticate:PromptBearerTransport['authenticate'];validateDraft:(draft:PromptAssistanceRequest['draft'])=>Promise<void>}) {
  if(!(deps.enabled??process.env.PROMPT_ASSISTANCE_ENABLED==='true'))return json({ok:false,error:'NOT_FOUND'},404);
  const access=await(bearer?.authenticate??deps.access??(request=>resolveStudioApiAccess(request,{enabled:true,adminOnly:false})))(req);
  if(!access.ok)return json({ok:false,error:access.error},access.status);
  if(!bearer&&req.method==='POST'&&(req.headers.get('origin')!==req.nextUrl.origin||req.headers.get('sec-fetch-site')==='cross-site'))return json({ok:false,error:'SAME_ORIGIN_REQUIRED'},403);
  try {
    if(req.method==='GET'){
      const session=z.string().uuid().parse(req.nextUrl.searchParams.get('sessionId'));
      const service=createComposerAnalysisService(access.userId,session);
      const key=req.nextUrl.searchParams.get('requestId');
      const status=key===null
        ? await service.read(z.string().uuid().parse(req.nextUrl.searchParams.get('analysisId')))
        : await service.readByRequest(z.string().uuid().parse(key));
      return json({ok:true,result:{status,sessionId:session}});
    }
    const input=promptAnalysisActionSchema.parse(await boundedPromptJson(req,PROMPT_ANALYSIS_BODY_MAX_BYTES));
    if(bearer&&input.action==='startRecommended')throw new SyntaxError('Choose the current reference and interval.');
    if(input.action==='prepare')await bearer?.validateDraft(input.draft);
    const required = await referenceRightsResponse(req, access.userId);
    if (required) return required;
    if(input.action!=='confirm'){
      if(input.action==='prepare'&&studioAnalysisPilotEnabled()&&req.headers.get(STUDIO_ANALYSIS_PILOT_HEADER)!=='1'){
        return json({ok:false,error:'ANALYSIS_REFRESH_REQUIRED',message:'Refresh Milo to start an included analysis.'},409);
      }
      const result=input.action==='prepare'
        ?await preparePromptReferenceAnalysis(access.userId,input)
        :await startRecommendedPromptAnalysis(access.userId,input.sessionId,input.requestId);
      if(result.status.state==='queued'){
        scheduleStudioWorker('analysis',{...composerScope(access.userId,result.sessionId),requestId:result.status.quote.analysisId});
      }
      return json({ok:true,result});
    }
    if(process.env.PROMPT_ASSISTANCE_PERCEPTION_ENABLED!=='true')throw new Error('ANALYSIS_UNAVAILABLE');
    const status=await createComposerAnalysisService(access.userId,input.sessionId).confirm(input.confirmation);
    if(status.state==='queued')scheduleStudioWorker('analysis',{...composerScope(access.userId,input.sessionId),requestId:status.quote.analysisId});
    return json({ok:true,result:{status}});
  }catch(error){
    if(error instanceof ZodError||error instanceof SyntaxError)return json({ok:false,error:'INVALID_REQUEST'},400);
    if(error instanceof AgentApiError)return json({ok:false,error:error.code,message:error.message},error.code==='REFERENCE_INVALID'?404:409);
    const code=error instanceof Error&&/^[A-Z_]+$/.test(error.message)?error.message:'ANALYSIS_UNAVAILABLE';
    return json({ok:false,error:code},code==='BODY_TOO_LARGE'?413:503);
  }
}
