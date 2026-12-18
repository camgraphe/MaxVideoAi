import { z } from 'zod';
import { readStudioUsage } from '../assistance-provider-facts';
import { providers,type Receipt } from './types';

const count=z.number().int().min(0).max(10_000_000);
const identifier=z.string().regex(/^[A-Za-z0-9._:-]{1,192}$/);
export const providerId=(value:unknown)=>identifier.safeParse(value).data;
export const openAIPrice='openai-web-terra-standard-2026-12-18';
export const vertexPrice='google-vertex-3.1-flash-lite-global-2026-12-18';

export function searchReceipt(response:Record<string,unknown>, searches:number|null):Receipt{
  const fixed:Receipt={model:providerId(response.model),requestId:providerId(response.id),tariff:openAIPrice,searches:searches??undefined};
  const u=readStudioUsage(response.usage,response.model,response.service_tier);
  if(!u||response.model!==providers.search.model||searches===null||searches<1)return fixed;
  // Search content is already in the supplier's reported input. Only the search action adds a fee.
  const fee=searches*10_000_000;
  return {...fixed,input:u.inputTokens,output:u.outputTokens,cached:u.cachedTokens,cacheWrites:u.cacheWriteTokens??undefined,
    min:u.providerMinNanoUsd+fee,max:u.providerMaxNanoUsd+fee};
}
const breakdown=z.array(z.object({modality:z.enum(['TEXT','VIDEO','AUDIO','IMAGE']),tokenCount:count})).max(12);
const googleUsage=z.object({
  promptTokenCount:count,candidatesTokenCount:count.default(0),thoughtsTokenCount:count.default(0),
  totalTokenCount:count,cachedContentTokenCount:count.default(0),toolUsePromptTokenCount:count.default(0),
  promptTokensDetails:breakdown,cacheTokensDetails:breakdown.default([]),
});
export function videoReceipt(data:Record<string,unknown>):Receipt{
  const receipt:Receipt={model:providerId(data.modelVersion),requestId:providerId(data.responseId),tariff:vertexPrice};
  const usage=googleUsage.safeParse(data.usageMetadata);
  if(!usage.success)return receipt;
  const u=usage.data;
  const sum=(rows:z.infer<typeof breakdown>,modality?:string)=>rows.reduce((n,r)=>!modality||r.modality===modality?n+r.tokenCount:n,0);
  const input=u.promptTokenCount,output=u.candidatesTokenCount+u.thoughtsTokenCount;
  const video=sum(u.promptTokensDetails,'VIDEO'),audio=sum(u.promptTokensDetails,'AUDIO');
  Object.assign(receipt,{input,output,video,audio,cached:u.cachedContentTokenCount,cachedAudio:sum(u.cacheTokensDetails,'AUDIO')});
  if(receipt.model!==providers.youtube.model&&receipt.model!==providers.youtube.model+'-001')return receipt;
  if(u.totalTokenCount!==input+output||u.toolUsePromptTokenCount||sum(u.promptTokensDetails)!==input||
    sum(u.cacheTokensDetails)!==u.cachedContentTokenCount)return receipt;
  let amount=output*1500;
  for(const kind of ['TEXT','VIDEO','IMAGE','AUDIO']){
    const total=sum(u.promptTokensDetails,kind),cached=sum(u.cacheTokensDetails,kind);
    if(cached>total)return receipt;
    amount+=((total-cached)*250+cached*25)*(kind==='AUDIO'?2:1);
  }
  return {...receipt,min:amount,max:amount};
}

export type ExternalPost=(url:string,key:string,body:unknown,signal:AbortSignal)=>Promise<Record<string,unknown>|null>;
export const postJSON:ExternalPost=async(url,key,body,signal)=>{
  const response=await fetch(url,{method:'POST',redirect:'error',cache:'no-store',signal,
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!response.ok){
    await response.body?.cancel();
    if(response.status>=500||response.status===408)throw new Error('Unconfirmed upstream status');
    return null;
  }
  return z.record(z.unknown()).parse(await response.json());
};
