import type {ResponseInputContent} from 'openai/resources/responses/responses';
import type {PromptAssistanceRequest} from '@/lib/prompt-assistance/contract';
import type {StudioAssistantModel} from '@/lib/studio/assistance-contract';
import type {resolveStudioMedia,StudioResolvedMedia} from '@/server/studio/media-resolver';
import type {buildPromptAssistanceContext} from './context';
import {resolvePromptReference} from './reference-resolution';
import { readStoryboardIllustration } from './storyboard-illustration';
import {loadVisionReferenceImage} from '@/server/studio/media-analysis/reference-image';
import {readPromptReferenceAnalyses} from './reference-analysis';
import {studioAnalysisPolicy} from '@/server/studio/media-analysis/policy';
import {studioAnalysisPilotEnabled} from '@/server/studio/media-analysis/pilot-funding';

type Context=Awaited<ReturnType<typeof buildPromptAssistanceContext>>;
type Perception={image?:'provided';analyses?:Awaited<ReturnType<typeof readPromptReferenceAnalyses>>};
export type PerceivedContext=Omit<Context,'references'|'referencePerception'>&{
  references:Array<Context['references'][number]&{perception?:Perception}>;
  storyboardIllustration?: 'provided' | 'unavailable';
  linkedIllustrations?: Array<{ number:number; image:'provided' | 'unavailable' }>;
  referencePerception:'metadata_only'|'provided_content';
  analysisAvailability?:{visual:boolean;audio:boolean;requiresUpgrade:boolean;sponsored?:true};
};
export async function preparePromptPerception(userId:string,input:PromptAssistanceRequest,model:StudioAssistantModel,context:Context,
  deps:{enabled?:boolean;resolve?:typeof resolveStudioMedia;image?:(media:StudioResolvedMedia,signal:AbortSignal)=>Promise<string>;analyses?:typeof readPromptReferenceAnalyses;analysisPolicy?:typeof studioAnalysisPolicy}={}) {
  const content:ResponseInputContent[]=[];
  const enriched:PerceivedContext={...context,references:context.references.map(ref=>({...ref}))};
  const policy=(deps.analysisPolicy??studioAnalysisPolicy)();
  const enabled=deps.enabled??process.env.PROMPT_ASSISTANCE_PERCEPTION_ENABLED==='true';
  const sponsored=enabled&&!!policy&&studioAnalysisPilotEnabled();
  enriched.analysisAvailability={visual:enabled&&!!policy?.video,audio:enabled&&!!policy?.audio,requiresUpgrade:model==='gpt-6-luna'&&!sponsored,...(sponsored?{sponsored:true}:{})};
  const scene=input.draft.storyboard;
  const illustration=scene?.editor?.illustration;
  if(illustration)enriched.storyboardIllustration='unavailable';
  const linked = scene?.editor?.linkedBoards?.filter(row => row.illustration) ?? [];
  if (linked.length) enriched.linkedIllustrations = linked.map(row => ({ number:row.number, image:'unavailable' }));
  if(!enabled)return {context:enriched,content};
  const deadline=AbortSignal.timeout(45_000);let size=0;
  if(scene && illustration && scene.editor?.state==='example'){
    const data=await readStoryboardIllustration(scene.count,scene.orientation==='portrait',illustration);
    if(data){
      size=data.length;
      content.push({type:'input_text',text:'Current example board (read panels left to right, then top to bottom)'},
        {type:'input_image',image_url:data,detail:'auto'});
      enriched.storyboardIllustration='provided';
      enriched.referencePerception='provided_content';
    }
  }
  if (scene?.editor?.state === 'example' && enriched.linkedIllustrations) {
    for (const [index, row] of linked.entries()) {
      if (!row.illustration) continue;
      const data = await readStoryboardIllustration(6, row.aspectRatio === '9:16', row.illustration);
      if (!data) continue;
      size += data.length;
      if (size > 16 * 1024 * 1024) throw new Error('REFERENCE_IMAGES_TOO_LARGE');
      content.push({type:'input_text',text:`Example board ${row.number} for continuity`},
        {type:'input_image',image_url:data,detail:'auto'});
      enriched.linkedIllustrations[index].image = 'provided';
      enriched.referencePerception = 'provided_content';
    }
  }
  for(const reference of enriched.references){
    const selected=input.draft.references.find(item=>item.fieldId===reference.field&&item.slot===reference.slot);
    if(!selected)throw new Error('REFERENCE_REATTACH_REQUIRED');
    // Re-resolve ownership at use time; an earlier context or paid analysis grants no new access.
    const media=await resolvePromptReference(userId,selected,deps.resolve);
    if(media.kind==='image'){
      const image=await(deps.image??loadVisionReferenceImage)(media,deadline);size+=image.length;
      if(size>16*1024*1024)throw new Error('REFERENCE_IMAGES_TOO_LARGE');
      content.push({type:'input_text',text:`${reference.label} (${reference.purpose ?? reference.role})`},{type:'input_image',image_url:image,detail:'auto'});
      reference.perception={image:'provided'};
    }else if(model!=='gpt-6-luna'||sponsored) {
      const analyses=await(deps.analyses??readPromptReferenceAnalyses)(userId,input.sessionId,media);
      if(analyses.length)reference.perception={analyses};
    }
  }
  if(enriched.references.some(ref=>ref.perception))enriched.referencePerception='provided_content';
  return {context:enriched,content};
}
