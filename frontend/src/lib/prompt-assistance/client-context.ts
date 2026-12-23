import type {PromptAssistanceDraftContext} from './contract';
import {buildAudioCreationRequest,AUDIO_INTENT_PACK,type AudioCreationDraft,type AudioCreationIntent} from '@/lib/audio-creation';
import {findElevenVoice} from '@/lib/audio-eleven-voices';
import {getAudioPackConfig, isElevenVoice, type AudioLyria3Model, type AudioVoiceModel} from '@/lib/audio-generation';
import type {AssetFieldConfig,ComposerAttachment} from '@/components/composer/composer-types';
import type {EngineCaps,EngineInputField,Mode} from '@/types/engines';
import {buildReferenceMentions,selectedReferenceLabel} from '@/components/composer/workspace-reference-mentions';
import {assistanceSettings} from './settings';
import {assistanceReferenceRole} from './reference-role';
export {assistanceSettings,composerAssistanceSettings} from './settings';

export function composerAssistanceReferenceField(engine:EngineCaps,field:EngineInputField,mode?:Mode) {
  return field.id==='reference_images'&&(mode==='t2i'||mode==='i2i')
    ?[...engine.inputSchema?.required??[],...engine.inputSchema?.optional??[]].find(candidate=>candidate.type==='image'
      &&(!candidate.modes?.length||candidate.modes.includes(mode))&&assistanceReferenceRole(engine,candidate,mode)!=='mask')??field
    :field;
}

function activeReferenceFields(fields:AssetFieldConfig[],mode?:Mode) {
  return fields.filter(({field,disabled})=>!disabled&&(!mode||!field.modes?.length||field.modes.includes(mode)));
}

export function hasResolvingAssistanceReferences(fields:AssetFieldConfig[],assets:Record<string,(ComposerAttachment|null)[]>,mode?:Mode):boolean {
  return activeReferenceFields(fields,mode).some(({field})=>(assets[field.id]??[]).some(asset=>asset?.identityResolving&&asset.status==='ready'));
}

/** Use the current, prepared owned reference identity; private media URLs stay local. */
export function composerAssistanceReferences(engine:EngineCaps,fields:AssetFieldConfig[],assets:Record<string,(ComposerAttachment|null)[]>,mode?:Mode):PromptAssistanceDraftContext['references'] {
  fields=activeReferenceFields(fields,mode);
  const mentions=buildReferenceMentions(engine,fields,assets);
  return fields.flatMap(({field})=>(assets[field.id]??[]).flatMap((asset,slot)=>{
    if(!asset)return [];
    const mention=mentions.find(item=>item.fieldId===field.id&&item.slotIndex===slot);
    const sequence=mention?Number(mention.token.match(/\d+/)?.[0]??1)+(mention.token.startsWith('<IMAGE_')?1:0):(assets[field.id]??[]).slice(0,slot+1).filter(Boolean).length;
    // The dedicated Image composer has one UI reference list; Milo uses the model's native field.
    const nativeField=composerAssistanceReferenceField(engine,field,mode);
    const role=assistanceReferenceRole(engine,nativeField??field,mode);
    return [{fieldId:nativeField?.id??field.id,slot,label:role==='start'?'Start image':role==='end'?'End image':selectedReferenceLabel(engine,field,asset.kind,sequence,'en',role==='source'),
      ref:asset.status==='uploading'||asset.status==='error'||asset.excerptEditing?null:asset.ref??(asset.assetId?{type:'asset' as const,assetId:asset.assetId,kind:asset.kind}:null)}];
  }));
}
export function audioAssistanceContext(
  intent: AudioCreationIntent, draft: AudioCreationDraft, target: 'script' | 'prompt' | 'lyrics' = 'prompt',
): PromptAssistanceDraftContext {
  const request=buildAudioCreationRequest(intent,draft,'en');
  const writingLyrics = intent === 'song' && target === 'lyrics';
  // Early uploads can play through Media but have no tool reference Milo can attach.
  const legacySample = intent === 'voice' && draft.reference?.readAccessRef?.type === 'legacy';
  return {
    surface:'audio', workflow: writingLyrics ? 'song-lyrics' : intent,
    engineId:getAudioPackConfig(AUDIO_INTENT_PACK[intent]).engineId, mode:AUDIO_INTENT_PACK[intent],
    settings:assistanceSettings({ ...request,
      ...(request.elevenVoiceId ? {voiceName:findElevenVoice(request.elevenVoiceId)?.name} : {}),
      ...(legacySample ? {hasVoiceSample:true} : {}),
      ...(intent === 'voice' && draft.referenceRequired && !draft.reference ? {awaitingVoiceSample:true} : {}),
    }),
    ...(intent === 'song' ? { readOnlyText:writingLyrics ? { musicalDirection:draft.prompt } : { lyrics:draft.lyrics } } : {}),
    references:intent === 'voice' && !legacySample && draft.reference
      ? [{fieldId:'voice_sample',slot:0,label:'Audio 1',ref:draft.reference.ref??null}] : [],
  };
}

/** Soundtrack writing only needs the chosen layers and the time budget.
 * Speaker labels can help with line delivery. Never send source files, storage keys, voice samples or a hidden script to chat. */
export function soundtrackAssistanceContext(input: {
  voice: boolean; stereo: boolean; musicEnabled: boolean; musicModel: AudioLyria3Model;
  voiceModel: AudioVoiceModel; durationSec?: number | null;
  mood?: string; intensity?: string; language?: string; musicBpm?: number;
  voiceGender?: string; voiceDelivery?: string; voiceProfile?: string; elevenVoiceId?: string; hasVoiceSample?: boolean; awaitingVoiceSample?: boolean;
}): PromptAssistanceDraftContext {
  const mode = input.voice ? 'cinematic_voice' : 'cinematic';
  return {
    surface: 'audio', workflow: input.voice ? 'soundtrack-voice' : 'soundtrack',
    mode, engineId: getAudioPackConfig(mode).engineId, references: [],
    settings: assistanceSettings({
      durationSec: input.durationSec, mood: input.mood, intensity: input.intensity,
      ...(input.stereo ? { soundModel:'mirelo-2.1' } : {}),
      ...(input.voice ? {
        voiceModel:input.voiceModel, language:input.language,
        ...(input.hasVoiceSample ? {hasVoiceSample:true} : input.awaitingVoiceSample ? {awaitingVoiceSample:true} :
          isElevenVoice(input.voiceModel) ? {voiceName:findElevenVoice(input.elevenVoiceId)?.name} :
          input.voiceModel === 'seed-1.5' ? {voiceGender:input.voiceGender} : {}),
        ...(input.voiceModel === 'seed-1.5' || input.voiceModel === 'seed'
          ? {voiceProfile:input.voiceProfile,voiceDelivery:input.voiceDelivery} : {}),
      } : {}),
      musicEnabled: input.musicEnabled,
      ...(input.musicEnabled ? { musicModel:input.musicModel, musicBpm:input.musicBpm } : {}),
    }),
  };
}
