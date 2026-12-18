/** Explicit public-only provider smoke check. No database or customer project. */
import { readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { searchWeb } from '../src/server/studio/public-sources/search';
import { inspectVideo } from '../src/server/studio/public-sources/youtube';
import { readPage } from '../src/server/studio/public-sources/page';
import { postJSON, type ExternalPost } from '../src/server/studio/public-sources/provider';

async function main(){
  const [kind,confirmation,path]=process.argv.slice(2);
  if(!['page','search','youtube'].includes(kind)||confirmation!=='--confirm-provider-cost')throw Error('Explicit source and cost confirmation required');
  const config=path?parse(readFileSync(path)):process.env;
  const env={NODE_ENV:'production',OPENAI_API_KEY:config.OPENAI_API_KEY,
    GOOGLE_VERTEX_PROJECT_ID:config.GOOGLE_VERTEX_PROJECT_ID,
    GOOGLE_VERTEX_SERVICE_ACCOUNT_JSON:config.GOOGLE_VERTEX_SERVICE_ACCOUNT_JSON} as NodeJS.ProcessEnv;
  const post:ExternalPost=async(...args)=>{
    const data=await postJSON(...args);
    if(data){
      const picks=Array.isArray(data.candidates)?data.candidates:[];
      const usage=data.usageMetadata??data.usage;
      console.log(JSON.stringify({model:data.modelVersion??data.model,usage,finish:picks[0]?.finishReason??data.status,
        tools:Array.isArray(data.output)?data.output.map(item=>[item.type,item.status,item.action?.type]):undefined}));
    }
    return data;
  };
  const signal=AbortSignal.timeout(44000);
  const started=Date.now();
  const result=kind==='youtube'?await inspectVideo({kind:'youtube',url:'https://www.youtube.com/watch?v=kC8Wne5pxxA',start:0},signal,post,env):
    kind==='search'?await searchWeb('Cherche sur le web quels types de médias je peux créer avec le Studio sur le site officiel de MaxVideoAI.',signal,post,env):
    await readPage('https://maxvideoai.com/studio',signal);
  const {requestId,...cost}=result.receipt;
  console.log(JSON.stringify({source:kind,elapsedMs:Date.now()-started,cost,providerReceipt:!!requestId,
    ...('notes' in result?{sources:result.notes.links.map(link=>link.url),description:result.notes.summary.slice(0,470)}:{failure:result.issue})}));
  if(!('notes' in result)||result.receipt.min===undefined)process.exitCode=1;
}
main().catch((error:unknown)=>{console.error('Source check failed',error instanceof Error?error.name:'unknown');process.exitCode=1;});
