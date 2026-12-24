import { isHappyWanSourceDuration } from '@/lib/happywan';
import { MOTION_PERFORMANCE, PRODUCT_RETOUCH, isExtendedLipProfile, lipProfile } from '@/lib/toolbox/creator-clip-methods';
import type { CreatorOperationResult } from '@/lib/toolbox/creator-tools';
import { listJobOutputsByJobIds } from '@/server/media-library';
import { createConversationMediaReadAccess } from '@/server/studio/conversation-media-read-access';
import { resolveStudioMedia } from '@/server/studio/media-resolver';
import { downloadCreatorMedia, inspectCreatorBytes, muxCreatorBytes, trimCreatorGeneratedVideoTail, validateCreatorOutputTiming, withCreatorMediaSlot } from './creator-segment-media';
import { persistCreatorMedia } from './creator-sources';
import type { CreatorMediaFacts, PreparedCreatorProfile } from './creator-profiles';

export class CreatorFinalizationError extends Error {}
/** Only the generated video may lose an excess tail. Keep the entire chosen audio. */
export function validateCreatorOutputPolicy(prepared: PreparedCreatorProfile): number | null {
  const wan = ['lip-photo-wan-v1','lip-video-wan-v1'].includes(prepared.profile.id);
  const expected = prepared.expectedDurationSec;
  if (prepared.profile.id === MOTION_PERFORMANCE) {
    const clip = prepared.sources.find(source => source.input.role === 'motion');
    if (prepared.input.toolId !== 'motion-transfer' || prepared.input.profileId !== MOTION_PERFORMANCE
      || prepared.request.surface !== 'video' || prepared.request.engineId !== 'happywan' || prepared.request.mode !== 'ref2v'
      || !isHappyWanSourceDuration(expected) || clip?.facts.durationSec !== expected
      || (prepared.audioPolicy === 'preserve' ? !clip.facts.hasAudio || prepared.audioSourceRole !== 'motion' : prepared.audioSourceRole !== null)
      || prepared.outputTiming?.kind !== 'trim-generated-tail' || prepared.outputTiming.generatedDurationSec !== Math.ceil(expected)
      || prepared.request.settings.durationSec !== prepared.outputTiming.generatedDurationSec) {
      throw new CreatorFinalizationError('The saved performance timing policy is invalid.');
    }
    return prepared.outputTiming.generatedDurationSec;
  }
  if (prepared.profile.id === PRODUCT_RETOUCH) {
    const source = prepared.sources.find(item => item.input.role === 'source');
    if (prepared.input.toolId !== 'product-video-editor' || prepared.input.profileId !== PRODUCT_RETOUCH
      || prepared.request.surface !== 'video' || prepared.request.engineId !== 'happywan' || prepared.request.mode !== 'v2v'
      || prepared.outputTiming || prepared.request.settings.durationSec !== undefined || prepared.request.settings.aspectRatio !== undefined
      || !isHappyWanSourceDuration(expected) || source?.facts.durationSec !== expected
      || (prepared.audioPolicy === 'preserve' ? !source.facts.hasAudio || prepared.audioSourceRole !== 'source' : prepared.audioSourceRole !== null)) {
      throw new CreatorFinalizationError('The saved product edit timing policy is invalid.');
    }
    return null;
  }
  if (isExtendedLipProfile(prepared.profile.id)) {
    const { input, request, profile, outputTiming } = prepared;
    const source = prepared.sources.find(item => item.input.role === 'source');
    const sound = prepared.sources.find(item => item.input.role === 'audio');
    const edit = request.mode === 'v2v';
    const generated = outputTiming?.generatedDurationSec;
    if (input.toolId !== 'lip-sync' || input.profileId !== profile.id || profile.id !== lipProfile(input.settings.mode, true)
      || request.surface !== 'video' || request.engineId !== 'happywan' || request.settings.audio !== true
      || request.mode !== (input.settings.mode === 'photo' ? 'ref2v' : 'v2v')
      || !isHappyWanSourceDuration(expected) || !isHappyWanSourceDuration(generated)
      || outputTiming?.kind !== 'trim-generated-tail' || !sound?.facts.hasAudio || sound.facts.durationSec !== expected
      || prepared.audioPolicy !== 'preserve' || prepared.audioSourceRole !== 'audio' || generated < expected
      || (edit ? request.settings.durationSec !== undefined || request.settings.aspectRatio !== undefined
          || source?.facts.durationSec !== generated || generated - expected > 1 / (source.facts.fps || 24) + 1e-8
        : source?.facts.kind !== 'image' || generated !== Math.ceil(expected) || request.settings.durationSec !== generated)) {
      throw new CreatorFinalizationError('The saved dialogue timing policy is invalid.');
    }
    return generated;
  }
  if (!wan && !prepared.outputTiming) return null;
  const audio = prepared.sources.find(source => source.input.role === 'audio');
  if (!wan || prepared.input.toolId !== 'lip-sync' || prepared.request.surface !== 'video' || prepared.request.engineId !== 'wan-3'
    || prepared.profile.id !== (prepared.input.settings.mode === 'photo' ? 'lip-photo-wan-v1' : 'lip-video-wan-v1')
    || prepared.request.mode !== (prepared.input.settings.mode === 'photo' ? 'ref2v' : 'v2v')
    || expected == null || !Number.isFinite(expected) || expected < 2 || expected > 15
    || prepared.audioPolicy !== 'preserve' || prepared.audioSourceRole !== 'audio' || audio?.facts.durationSec !== expected
    || prepared.outputTiming?.kind !== 'trim-generated-tail' || prepared.outputTiming.generatedDurationSec !== Math.ceil(expected)
    || prepared.request.settings.durationSec !== prepared.outputTiming.generatedDurationSec) {
    throw new CreatorFinalizationError('The saved output timing policy is invalid.');
  }
  return prepared.outputTiming.generatedDurationSec;
}
export function validateCreatorFinalFacts(prepared:PreparedCreatorProfile,facts:CreatorMediaFacts):void {
  if(facts.kind!==prepared.request.surface) throw new CreatorFinalizationError('The generated media kind is invalid.');
  if (facts.kind === 'image' && prepared.input.toolId === 'video-focus-fix') {
    const source = prepared.sources.find(entry => entry.input.role === 'source')?.facts;
    const expected = source?.displayDimensions ?? source;
    if (!expected?.width || !expected.height || (facts.width !== expected.width || facts.height !== expected.height)) {
      throw new CreatorFinalizationError('Focus correction changed the image dimensions.');
    }
    if (facts.mimeType !== 'image/png') throw new CreatorFinalizationError('Focus correction did not return a PNG.');
  }
  if(facts.kind==='video') {
    try {validateCreatorOutputTiming(prepared.expectedDurationSec!,facts.durationSec,facts.fps);} catch {throw new CreatorFinalizationError('Output duration differs from the selected segment. No audio was cut or looped.');}
    if (prepared.input.toolId === 'video-focus-fix') {
      const source = prepared.sources.find(entry => entry.input.role === 'source')?.facts;
      // Topaz rounds dimensions to a multiple of four; never accept an upscale, crop or cadence conversion.
      if (!source?.width || !source.height || !source.fps || !facts.width || !facts.height || !facts.fps
        || Math.abs(facts.width - source.width) > 3 || Math.abs(facts.height - source.height) > 3
        || Math.abs(facts.fps - source.fps) > 0.02) {
        throw new CreatorFinalizationError('Focus correction changed the video geometry or cadence.');
      }
    }
    if(facts.hasAudio!==(prepared.audioPolicy==='preserve')) throw new CreatorFinalizationError('The output audio policy could not be preserved.');
    if(facts.hasAudio) {
      try {validateCreatorOutputTiming(prepared.expectedDurationSec!,facts.audioDurationSec??null,facts.fps);} catch {throw new CreatorFinalizationError('The output audio duration could not be preserved.');}
      if(facts.audioStartSec==null||Math.abs(facts.audioStartSec)>0.025) throw new CreatorFinalizationError('The output audio timing could not be preserved.');
    }
  }
}
const defaults={readAccess:createConversationMediaReadAccess,listOutputs:listJobOutputsByJobIds,resolve:resolveStudioMedia,download:downloadCreatorMedia,inspect:inspectCreatorBytes,mux:muxCreatorBytes,trimVideoTail:trimCreatorGeneratedVideoTail,persist:persistCreatorMedia};
export async function finalizeCreatorOperation(userId:string,jobId:string,prepared:PreparedCreatorProfile,dependencies:Partial<typeof defaults>={}):Promise<CreatorOperationResult> {
  const deps={...defaults,...dependencies};
  const generatedDurationSec=validateCreatorOutputPolicy(prepared);
  return withCreatorMediaSlot(userId,async()=>{
    const outputs=(await deps.listOutputs([jobId],{ensureSchema:false})).get(jobId)??[];
    const eligible=outputs.filter(output=>output.userId===userId&&output.jobId===jobId&&output.kind===prepared.request.surface&&output.status==='ready'&&output.metadata.role!=='last_frame');
    if(eligible.length!==1) throw new Error('The generation output is still being saved.');
    const output=eligible[0];
    const original=await deps.resolve(userId,{type:'job-output',jobId,outputId:output.id,kind:output.kind});
    const access=await deps.readAccess(userId,original);
    const downloaded=await deps.download({file_id:output.id,download_url:access.url});
    let bytes:Uint8Array=downloaded.bytes;
    let facts=await deps.inspect(bytes,prepared.request.surface,downloaded.mimeType);
    if(prepared.request.surface==='video') {
      try {
        validateCreatorOutputTiming(generatedDurationSec ?? prepared.expectedDurationSec!,facts.durationSec,facts.fps);
        if(generatedDurationSec != null && facts.durationSec! < prepared.expectedDurationSec!) throw new Error('Generated video is too short.');
      } catch {throw new CreatorFinalizationError('Output duration differs from the selected segment. No audio was cut or looped.');}
      let audioBytes:Uint8Array|null=null;
      if(prepared.audioPolicy==='preserve') {
        const audio=prepared.sources.find(source=>source.input.role===prepared.audioSourceRole);
        if(!audio) throw new CreatorFinalizationError('The selected audio snapshot is missing.');
        const owned=await deps.resolve(userId,audio.asset);
        if(owned.url!==audio.url) throw new CreatorFinalizationError('The selected audio changed.');
        const audioAccess=await deps.readAccess(userId,owned);
        const file=await deps.download({file_id:audio.asset.assetId,download_url:audioAccess.url});
        const measured=await deps.inspect(file.bytes,audio.facts.kind,file.mimeType);
        if(!measured.hasAudio) throw new CreatorFinalizationError('The selected source no longer contains audio.');
        try {validateCreatorOutputTiming(prepared.expectedDurationSec!,measured.audioDurationSec??null,measured.fps);} catch {throw new CreatorFinalizationError('Selected audio duration is incompatible with the generated output.');}
        if(measured.audioStartSec==null||Math.abs(measured.audioStartSec)>0.025) throw new CreatorFinalizationError('The source audio has an unsupported start offset.');
        audioBytes=file.bytes;
      }
      if(generatedDurationSec != null && facts.durationSec! > prepared.expectedDurationSec!) {
        const trimmed=await deps.trimVideoTail(bytes,facts,prepared.expectedDurationSec!);
        bytes=trimmed.bytes;facts=trimmed.facts;
      }
      // Always map the chosen audio (or remove it). A provider's audio is never assumed identical.
      const muxed=await deps.mux(bytes,audioBytes);bytes=muxed.bytes;facts=muxed.facts;
    }
    validateCreatorFinalFacts(prepared,facts);
    // Revalidate the exact generated output after the slow probe/mux and before publishing a derivative.
    if((await deps.resolve(userId,{type:'job-output',jobId,outputId:output.id,kind:output.kind})).url!==original.url) throw new CreatorFinalizationError('The generation output changed during finalization.');
    const saved=await deps.persist(userId,bytes,facts,{version:1,toolId:prepared.input.toolId,profileId:prepared.profile.id,
      generation:{jobId,outputId:output.id},sourceAssets:prepared.input.inputs.map(entry=>entry.source),segments:prepared.input.inputs.map(entry=>({role:entry.role,segment:entry.segment??null})),audioPolicy:prepared.audioPolicy,...(prepared.outputTiming ? {outputTiming:prepared.outputTiming} : {})});
    return {toolId:prepared.input.toolId,version:1,jobId,sourceAssets:prepared.input.inputs.map(entry=>entry.source),outputs:[{
      asset:saved.asset,kind:prepared.request.surface,originalUrl:saved.url,thumbnailUrl:saved.thumbnailUrl,
      ...(facts.kind==='video'?{durationSec:facts.durationSec!,audioPolicy:prepared.audioPolicy,audioEncoding:'aac' as const}:{})}]};
  });
}
