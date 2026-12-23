import { audioDiscoveryChoices } from '@/server/agent-api/audio-discovery-choices';
import { isKlingV4SubjectEngineId } from '@/lib/kling-v4-family';
import { STUDIO_DEFAULT_IMAGE_MODEL_ID } from '@/lib/studio/image-defaults';
import { getPickerRecommendations } from '@/lib/model-picker-policy';
import { currentVideoWorkflowPreferenceRank } from '@/lib/video-workflow-review';
import {STUDIO_CONVERSATION_MAX_ATTACHMENTS} from '@/lib/studio/conversation-creation-contract';
import {getRuntimeModelById} from '@/config/model-runtime';
import type {StudioCapabilityDetails,StudioImageCapability} from '@/lib/studio/conversation-action-contract';
import {projectAgentModelModeDetails} from '@/server/agent-api/model-details';
import {getAgentModelGuidance,getAgentModelEditorialGuidance,getAgentModelEditorialSummary} from '@/server/agent-api/model-guidance';
import {getAgentModelPromptingSources} from '@/server/agent-api/model-prompting-sources';
import type {AgentPublicGenerationEngine} from '@/server/agent-api/model-catalog';
import {projectAudioVariantSettings,projectAudioVariantFixedOutput,type listAudioCapabilities} from '@/server/agent-api/audio-capabilities';
import {studioGenerationReferenceLimit} from './conversation-reference-limits';
import {studioAudioWorkflowFacts,studioAudioVariantVoiceSample} from './conversation-audio-discovery';

/** Called only with the authorized adapter's executable and certified catalog, never a global lookup. */
export function studioVisualCapabilityDetails(candidate: AgentPublicGenerationEngine): StudioCapabilityDetails {
  return {modelId: candidate.engine.id,label: candidate.engine.label,lifecycle: getRuntimeModelById(candidate.engine.id)?.lifecycle ?? null,surface: candidate.surface,
    modes: candidate.publicModes.map(mode => {
      const canonical=projectAgentModelModeDetails(candidate,mode);
      const maxReferences=studioGenerationReferenceLimit(candidate.engine.id,candidate.surface,mode);
      return {...canonical,outputCount: {min: 1,max: 1,default: 1},
        settings: canonical.settings.filter(setting => !['documentUrl','webpageUrl'].includes(setting.key)
          && (setting.type !== 'multi_prompt' || candidate.engine.id === 'kling-v4')),
        references: canonical.references.filter(reference => candidate.surface==='video'||reference.type === 'image').map(reference=>({...reference,
          max: candidate.surface==='video' && (mode==='v2v'||mode==='extend') ? reference.max : Math.min(reference.max ?? maxReferences,maxReferences)}))};
    }),
    ...(isKlingV4SubjectEngineId(candidate.engine.id)?{subjectReferenceAllowance:{attachedPoolLimit:STUDIO_CONVERSATION_MAX_ATTACHMENTS,maxSelectedReferences:candidate.engine.id === 'kling-v4-flash' ? 15 as const : 43 as const,additionalSource:'ready_project_outputs' as const}}:{}),
    referenceIdentity: candidate.surface === 'image' ? 'attached_image_asset' : 'attached_owned_media_or_ready_project_output',
    outputCount: 1,maxReferences: Math.max(...candidate.publicModes.map(mode=>studioGenerationReferenceLimit(candidate.engine.id,candidate.surface,mode))),guidance: getAgentModelGuidance(candidate.engine.id),
    editorialGuidance: getAgentModelEditorialGuidance(candidate.engine.id),
    promptingSources: getAgentModelPromptingSources(candidate.engine.id).flatMap(source => {
      const modes=source.modes.filter(mode=>candidate.publicModes.includes(mode));
      return modes.length ? [{...source,modes}] : [];
    }),
  };
}
export function studioVisualCapabilitySummary(candidate: AgentPublicGenerationEngine): StudioImageCapability {
  const customImageSize=candidate.surface==='image' ? candidate.publicModes.some(mode=>{
    const facts=projectAgentModelModeDetails(candidate,mode);
    return facts.resolutions.includes('custom')&&['imageWidth','imageHeight'].every(key=>facts.settings.some(setting=>setting.key===key));
  }) : undefined;
  return {modelId: candidate.engine.id,label: candidate.engine.label,lifecycle: getRuntimeModelById(candidate.engine.id)?.lifecycle ?? null,modes: candidate.publicModes,formats: candidate.engine.aspectRatios,
    ...(customImageSize===undefined ? {} : {customImageSize}),
    bestFor: getAgentModelGuidance(candidate.engine.id)?.bestFor ?? [],editorialGuidance: getAgentModelEditorialSummary(candidate.engine.id)};
}
/** Rank only certified modes returned by this session. Keep legacy IDs usable for explicit requests. */
export function studioVisualCatalog(candidates: AgentPublicGenerationEngine[]): StudioImageCapability[] {
  const rows = candidates.map(studioVisualCapabilitySummary);
  const byId = new Map(rows.map(row => [row.modelId, row]));
  for (const mode of ['t2i', 'i2i', 't2v', 'i2v', 'fl2v', 'ref2v', 'v2v'] as const) {
    const active = candidates.filter(candidate => {
      const row = byId.get(candidate.engine.id);
      return row?.lifecycle === 'current' && row.modes.includes(mode) && row.editorialGuidance?.level !== 'on_request';
    });
    if (!active.length) continue;
    const picks = getPickerRecommendations(active.map(c => c.engine), mode, 'assistant').flatMap(group => group.ids);
    const edits = mode === 'v2v' ? active.map(c => c.engine.id)
      .filter(id => Number.isFinite(currentVideoWorkflowPreferenceRank(id, mode)))
      .sort((a, b) => currentVideoWorkflowPreferenceRank(a, mode) - currentVideoWorkflowPreferenceRank(b, mode)) : [];
    const imageDefault = active.some(c => c.surface === 'image' && c.engine.id === STUDIO_DEFAULT_IMAGE_MODEL_ID)
      ? [STUDIO_DEFAULT_IMAGE_MODEL_ID] : [];
    const ordered = [...new Set([...imageDefault, ...edits, ...picks])];
    ordered.forEach((id, index) => {
      const row = byId.get(id);
      if (row) row.priorityByMode = { ...row.priorityByMode, [mode]: index + 1 };
    });
  }
  const first = (row: StudioImageCapability) => row.priorityByMode?.t2v ?? row.priorityByMode?.t2i ?? Infinity;
  return rows.sort((a,b) => Number(b.lifecycle === 'current') - Number(a.lifecycle === 'current') || first(a) - first(b));
}

export function studioAudioCapabilityDetails(capabilities: ReturnType<typeof listAudioCapabilities>,modelId: string): StudioCapabilityDetails | null {
  const modes=capabilities.modes.filter(mode => mode.engineId === modelId && mode.variants.some(variant=>variant.available));
  if (!modes.length) return null;
  const variants=modes.flatMap(mode=>mode.variants.filter(variant=>variant.available));
  const seed=variants.some(variant=>variant.settings.voiceModel==='seed');
  const eleven=variants.some(variant=>variant.settings.voiceModel?.startsWith('eleven-'));
  const minimax=variants.some(variant=>variant.settings.voiceModel?.startsWith('minimax'));
  const music=modes.some(mode=>mode.mode==='music_only'||mode.mode==='cinematic'||mode.mode==='cinematic_voice');
  const parameters=modes.flatMap(mode=>mode.variants.filter(variant=>variant.available).flatMap(variant=>projectAudioVariantSettings(mode.mode,variant)));
  const permits=(key: 'seedAudioOutputFormat' | 'seedAudioSampleRate',value: string | number)=>parameters.some(parameter=>parameter.key===key && parameter.values?.includes(value));
  const options={...capabilities.options,
    qwenVoices: variants.some(v=>v.settings.voiceModel==='qwen3-1.7b') ? capabilities.options.qwenVoices : [],
    elevenVoices: eleven ? capabilities.options.elevenVoices : [],
    seedVoices: seed ? capabilities.options.seedVoices : [],minimaxVoices: minimax ? capabilities.options.minimaxVoices : [],
    seedFormats: capabilities.options.seedFormats.filter(format=>permits('seedAudioOutputFormat',format)),
    seedSampleRates: capabilities.options.seedSampleRates.filter(rate=>permits('seedAudioSampleRate',rate)),
    languages: variants.some(v=>v.settings.voiceModel) ? capabilities.options.languages : [],moods: music ? capabilities.options.moods : [],musicBpm: music ? capabilities.options.musicBpm : [],
  };
  const references:('source_video'|'voice_sample')[]=[];
  if(modes.some(mode=>mode.references.sourceVideo!=='unsupported'))references.push('source_video');
  if(modes.some(mode=>mode.variants.some(variant=>studioAudioVariantVoiceSample(mode,variant)==='optional')))references.push('voice_sample');
  return {modelId,label: modes[0].label,surface: 'audio',defaults: capabilities.defaults,options,references,outputCount: 1,
    modes: modes.map(mode=>{
      const audioWorkflow=studioAudioWorkflowFacts(mode);
      const choices = audioDiscoveryChoices(mode);
      return {...mode,audioWorkflow,suggestions:choices.suggestions,references:{...mode.references,voiceSample:audioWorkflow.references.voiceSample},
        variants:choices.variants.filter(variant=>variant.available).map(variant=>({...variant,voiceSample:studioAudioVariantVoiceSample(mode,variant),
          parameters:projectAudioVariantSettings(mode.mode,variant),fixedOutput:projectAudioVariantFixedOutput(mode.mode,variant)}))};
    }),
  };
}
