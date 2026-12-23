import {AUDIO_CINEMATIC_MAX_DURATION_SEC,AUDIO_MIN_DURATION_SEC,getAudioPackConfig} from '@/lib/audio-generation';
import type {listAudioCapabilities} from '@/server/agent-api/audio-capabilities';
import type {StudioImageCapability, StudioCapabilityDetails} from '@/lib/studio/conversation-action-contract';

type AudioMode=ReturnType<typeof listAudioCapabilities>['modes'][number];
type AudioVariant=AudioMode['variants'][number];
export type StudioAudioWorkflowFacts={
  purpose:string;
  output:'audio_file'|'video_with_new_soundtrack';
  references:{sourceVideo:'required'|'optional'|'unsupported';voiceSample:'by_variant'|'unsupported'};
  video?:{
    stream:'copied_without_reencoding';duration:'source_video';sourceAudio:'replaced_by_generated_mix';
    sourceDurationSec:{min:number;max:number};optionalAudioExport:boolean;
  };
  music?:'optional'|'included'|'unavailable';
  narration?:{scriptRequired:true;mayBeTrimmedToSourceDuration:boolean;lipSync:false};
};

export function studioAudioVariantVoiceSample(mode:AudioMode,variant:AudioVariant):'optional'|'unsupported'{
  return mode.references.voiceSample==='by_variant'&&variant.available&&variant.voiceSample==='optional'
    ? 'optional':'unsupported';
}

/** Describes the current audio renderer; it does not add a generation mode or change its canonical contract. */
export function studioAudioWorkflowFacts(mode:AudioMode):StudioAudioWorkflowFacts{
  const config=getAudioPackConfig(mode.mode);
  const variants=mode.variants.filter(variant=>variant.available);
  const musicEnabled=variants.some(variant=>variant.settings.musicEnabled===true);
  const musicDisabled=variants.some(variant=>variant.settings.musicEnabled===false);
  const samples = variants.filter(variant => studioAudioVariantVoiceSample(mode, variant) === 'optional');
  const sampleGuidance = samples.length
    ? ' Reuse an exact preset or a clean owned voice sample per speaker (MP3/WAV, 2–30 seconds, up to 10 MB). Omit presets and voiceGender with a sample.'
    : ' Reuse the exact available preset for each speaker.';
  const encoding = samples.some(variant => variant.settings.voiceModel === 'qwen3-1.7b')
    ? ' Qwen includes temporary encoding in the quote.' : '';
  return {
    purpose:(config.requiresVideo
      ? 'Generate sound effects synchronized to the owned video, with source dialogue and singing excluded from the effects. Music and scripted voice-over are separate layers. Describe the selected layers before quoting.'
      : config.includesVoice?'Generate narration or dialogue as a standalone audio file.':config.description)
      + (config.includesVoice ? ' Supply the new script in the target language.' + sampleGuidance + encoding
        + ' No speech conversion, translation or video dubbing.' : ''),
    output:config.audioOnly?'audio_file':'video_with_new_soundtrack',
    references:{
      sourceVideo:mode.references.sourceVideo==='required'?'required':mode.references.sourceVideo==='optional'?'optional':'unsupported',
      voiceSample:samples.length?'by_variant':'unsupported',
    },
    ...(config.requiresVideo?{
      // mixAudioIntoVideo supplies only generated stems. Its mux copies 0:v:0 and replaces audio with 1:a:0.
      video:{stream:'copied_without_reencoding' as const,duration:'source_video' as const,sourceAudio:'replaced_by_generated_mix' as const,
        sourceDurationSec:{min:AUDIO_MIN_DURATION_SEC,max:AUDIO_CINEMATIC_MAX_DURATION_SEC},optionalAudioExport:config.supportsAudioExport},
      music:musicEnabled?(musicDisabled?'optional' as const:'included' as const):'unavailable' as const,
    }:{}),
    ...(config.includesVoice?{
      // The cinematic mix trims its generated stems to the measured source duration; the video is never lip-synced.
      narration:{scriptRequired:true as const,mayBeTrimmedToSourceDuration:config.requiresVideo,lipSync:false as const},
    }:{}),
  };
}

export function studioAudioCapabilitySummary(mode:AudioMode):StudioImageCapability{
  return {modelId:mode.engineId,label:mode.label,lifecycle:null,modes:[mode.mode],formats:[],audioWorkflow:studioAudioWorkflowFacts(mode)};
}

/** Send repeated ranges and preset lists once per model_details response.
 * The saved action and the public catalog retain the full per-variant contract. */
export function directorAudioDetails(details: Extract<StudioCapabilityDetails, {surface:'audio'}>) {
  return {...details, modes: details.modes.map(mode => {
    if (mode.variants.length < 10) return mode;
    const ids = new Map<string,string>();
    const parameterDefinitions: Record<string,typeof mode.variants[number]['parameters'][number]> = {};
    const variants = mode.variants.map(({parameters,...variant}) => ({
      ...variant,
      parameterRefs: parameters.map(parameter => {
        const signature = JSON.stringify(parameter);
        const previous = ids.get(signature);
        if (previous) return previous;
        const id = parameter.key + '_' + ids.size;
        parameterDefinitions[id] = parameter;
        ids.set(signature,id);
        return id;
      }),
    }));
    return {...mode, parameterDefinitions, variants};
  })};
}
