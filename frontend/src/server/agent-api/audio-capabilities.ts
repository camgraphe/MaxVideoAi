import { AUDIO_ELEVEN_VOICES, AUDIO_ELEVEN_VOICE_IDS, DEFAULT_ELEVEN_VOICE_ID } from '@/lib/audio-eleven-voices';
import { createHash } from 'node:crypto';
import {
  AUDIO_ACE_MIN_DURATION_SEC, AUDIO_SMALL_SFX_MAX_DURATION_SEC, DEFAULT_MP3_SPEECH_KBPS, voiceMp3Rates, AUDIO_VOICE_MODELS, AUDIO_QWEN_VOICES, acceptsVoiceSample, isElevenVoice, isMinimaxVoice,
  AUDIO_MINIMAX_VOICE_VALUES, AUDIO_PACK_VALUES, AUDIO_MIN_DURATION_SEC, AUDIO_MAX_DURATION_SEC, AUDIO_SFX_MAX_DURATION_SEC,
  AUDIO_CINEMATIC_MAX_DURATION_SEC, AUDIO_LYRIA3_CLIP_MAX_DURATION_SEC, AUDIO_MUSIC_DURATION_OPTIONS_SEC,
  AUDIO_SCRIPT_MAX_LENGTH, AUDIO_LYRICS_MAX_LENGTH, AUDIO_PROMPT_MAX_LENGTH, AUDIO_SFX_MAX_PROMPT_LENGTH,
  AUDIO_SEED_AUDIO_VOICE_VALUES, AUDIO_SEED_AUDIO_OUTPUT_FORMAT_VALUES, AUDIO_SEED_AUDIO_SAMPLE_RATE_VALUES,
  AUDIO_MOOD_VALUES, AUDIO_LYRIA3_BPM_VALUES, AUDIO_MUSIC_MODEL_VALUES, AUDIO_LANGUAGE_VALUES,
  AUDIO_SEED_AUDIO_RANGE_CONSTRAINTS, AUDIO_SEED_AUDIO_DECIMAL_PRECISION, AUDIO_VOICE_GENDER_VALUES, AUDIO_VOICE_PROFILE_VALUES, AUDIO_VOICE_DELIVERY_VALUES, AUDIO_INTENSITY_VALUES,
  buildAudioVendorCostFacts, getAudioPackConfig, type AudioPackId, type AudioGenerateRequestBody,
} from '@/lib/audio-generation';
import { isLyria4Configured } from '@/server/audio/providers/gemini-lyria';
import { assertAudioProviderConfigured } from '@/server/audio/prepare-audio';
import { validateAudioGenerateRequest } from '@/server/audio/audio-generate-validation';
import { LEGACY_SEED_PROMPT_LIMIT, seedVoicePrompt } from '@/lib/audio-seed-prompt';
import { assertFalModelAllowed } from '@/lib/fal-model-policy';
import { AUDIO_PRICING_POLICY_REVISION } from '@/lib/audio-pricing-policy';
import type { ValidatedAudioGenerateRequest } from '@/server/audio/audio-generate-validation';
import type {CanonicalAudioRequest} from './audio-normalization';

export type AudioSettingDetails = {
  key: keyof CanonicalAudioRequest['settings']; type: 'text' | 'enum' | 'number'; required: boolean;
  values: readonly (string | number | boolean)[] | null; min: number | null; max: number | null;
  default: string | number | boolean | null; integer?: boolean; step?: number; maxChars?: number;
  scriptGuide?: { maxPromptChars: number; scriptCharsAtDefaults: number; scriptCharsWithSampleAtDefaults: number };
};
type AudioVariant=ReturnType<typeof listAudioCapabilities>['modes'][number]['variants'][number];
function normalizeCapabilityVariant(mode: AudioPackId,variant: AudioVariant) {
  const {voiceModel, musicModel, soundModel, musicEnabled} = variant.settings;
  return validateAudioGenerateRequest({
    ...capabilityBase(mode),
    ...(voiceModel ? {voiceModel} : {}),
    ...(musicModel ? {musicModel, ...(mode === 'music_only' && musicModel !== 'clip' ? {durationSec:60} : {})} : {}),
    ...(soundModel ? {soundModel, ...(mode === 'song' ? {durationSec:60} : {})} : {}),
    ...(musicEnabled == null ? {} : {musicEnabled}),
  });
}
export function projectAudioVariantFixedOutput(mode: AudioPackId,variant: AudioVariant) {
  const normalized=normalizeCapabilityVariant(mode,variant);
  return mode==='voice_only' && (normalized && (isMinimaxVoice(normalized.voiceModel) || isElevenVoice(normalized.voiceModel)))
    ? {format: normalized.seedAudioOutputFormat,sampleRate: normalized.seedAudioSampleRate} : null;
}

/** Discovery facts from the same variant inputs and validator, without changing quote catalog revisions. */
export function projectAudioVariantSettings(mode: AudioPackId,variant: AudioVariant, withSample = false): AudioSettingDetails[] {
  const normalized=normalizeCapabilityVariant(mode,variant);
  if (!normalized) return [];
  const config=getAudioPackConfig(mode);
  const choice=(key: AudioSettingDetails['key'],values: readonly (string | number | boolean)[],required=false): AudioSettingDetails=>({key,type: 'enum',required,values: Object.freeze([...values]),min: null,max: null,
    default: normalized[key as keyof ValidatedAudioGenerateRequest] as string | number | boolean | null});
  if (mode==='music_only') return [
    choice('musicModel',[normalized.musicModel!]),choice('mood',AUDIO_MOOD_VALUES,true),choice('musicBpm',AUDIO_LYRIA3_BPM_VALUES),choice('intensity',AUDIO_INTENSITY_VALUES),
    {key: 'durationSec',type: 'number',required: true,default: normalized.durationSec,integer: true,
      values: normalized.musicModel==='clip' ? [AUDIO_LYRIA3_CLIP_MAX_DURATION_SEC] : null,
      min: normalized.musicModel==='clip' ? AUDIO_LYRIA3_CLIP_MAX_DURATION_SEC : AUDIO_MIN_DURATION_SEC,
      max: normalized.musicModel==='clip' ? AUDIO_LYRIA3_CLIP_MAX_DURATION_SEC : AUDIO_MAX_DURATION_SEC},
  ];
  const fields:AudioSettingDetails[]=[];
  if(normalized.soundModel)fields.push(choice('soundModel',[normalized.soundModel]));
  if(normalized.soundModel==='minimax-music-3'||normalized.soundModel==='ace-step')fields.push({key:'durationSec',type:'number',required:true,values:null,
    min:normalized.soundModel==='ace-step'?AUDIO_ACE_MIN_DURATION_SEC:AUDIO_MIN_DURATION_SEC,max:AUDIO_MAX_DURATION_SEC,default:60,integer:true});
  if(config.requiresMood)fields.push(choice('mood',AUDIO_MOOD_VALUES,true));
  if(config.supportsMusicToggle)fields.push(choice('musicEnabled',[normalized.musicEnabled]));
  if(config.supportsAudioExport)fields.push(choice('exportAudioFile',[false,true]));
  if(config.requiresVideo){
    fields.push(choice('intensity',AUDIO_INTENSITY_VALUES));
    if(normalized.musicEnabled)fields.push(choice('musicModel',variant.settings.musicModel ? [variant.settings.musicModel] : ['clip','pro']),choice('musicBpm',AUDIO_LYRIA3_BPM_VALUES));
  }
  if(mode==='song')fields.push({key:'lyrics',type:'text',required:true,values:null,min:null,max:null,default:null,maxChars:AUDIO_LYRICS_MAX_LENGTH});
  if(mode==='sfx_only'||mode==='ambience_only')fields.push({key:'durationSec',type:'number',required:true,values:null,
    min:AUDIO_MIN_DURATION_SEC,max:mode==='sfx_only'?AUDIO_SFX_MAX_DURATION_SEC:normalized.soundModel==='stable-audio-3-small-sfx'?AUDIO_SMALL_SFX_MAX_DURATION_SEC:AUDIO_MAX_DURATION_SEC,default:normalized.durationSec,integer:true});
  if(!config.includesVoice)return fields;
  if (normalized.voiceModel === 'qwen3-1.7b') return [...fields,
    { key: 'script', type: 'text', required: true, values: null, min: null, max: null, default: null, maxChars: AUDIO_SCRIPT_MAX_LENGTH },
    choice('voiceModel', [normalized.voiceModel]), ...(!withSample ? [choice('qwenVoice', AUDIO_QWEN_VOICES)] : []), choice('language', AUDIO_LANGUAGE_VALUES),
  ];
  const bitrates = voiceMp3Rates(normalized.voiceModel);
  if (mode === 'voice_only' && bitrates.length) fields.push({ ...choice('voiceBitrateKbps', bitrates), default: DEFAULT_MP3_SPEECH_KBPS });
  if (normalized.voiceModel && isElevenVoice(normalized.voiceModel)) return [...fields,
    { key: 'script', type: 'text', required: true, values: null, min: null, max: null, default: null, maxChars: AUDIO_SCRIPT_MAX_LENGTH },
    choice('voiceModel', [normalized.voiceModel]), choice('elevenVoiceId', AUDIO_ELEVEN_VOICE_IDS), choice('language', AUDIO_LANGUAGE_VALUES),
    ...(['elevenStability', 'elevenSimilarityBoost'] as const).map(key => ({ key, type: 'number' as const, required: false,
      min: 0, max: 1, values: null, default: normalized[key] ?? null, step: 0.01 })),
  ];
  const voice: AudioSettingDetails[]=[...fields,
    choice('voiceModel',[normalized.voiceModel!]),choice('language',AUDIO_LANGUAGE_VALUES),

    { key: 'script', type: 'text', required: true, values: null, min: null, max: null, default: null,
      maxChars: AUDIO_SCRIPT_MAX_LENGTH,
      ...(normalized.voiceModel === 'seed' ? { scriptGuide: {
        maxPromptChars: LEGACY_SEED_PROMPT_LIMIT,
        scriptCharsAtDefaults: seedVoicePrompt({ script: '', hasSample: false }).limit,
        scriptCharsWithSampleAtDefaults: seedVoicePrompt({ script: '', hasSample: true }).limit,
      } } : {}),
    },
  ];
  if (isMinimaxVoice(normalized.voiceModel)) voice.push(choice('minimaxVoiceId',AUDIO_MINIMAX_VOICE_VALUES));
  else {
    // Only Seed 1.5 without a sample consumes a speaker type. Legacy Seed uses its preset.
    if (!withSample && normalized.voiceModel === 'seed-1.5') voice.push(choice('voiceGender',AUDIO_VOICE_GENDER_VALUES));
    voice.push(choice('voiceProfile',AUDIO_VOICE_PROFILE_VALUES),choice('voiceDelivery',AUDIO_VOICE_DELIVERY_VALUES));
    if (!withSample && normalized.voiceModel === 'seed') voice.push(choice('seedAudioVoice',AUDIO_SEED_AUDIO_VOICE_VALUES));
    voice.push(choice('seedAudioOutputFormat',AUDIO_SEED_AUDIO_OUTPUT_FORMAT_VALUES.filter(value => normalized.voiceModel !== 'seed-1.5' || value !== 'pcm')),choice('seedAudioSampleRate',AUDIO_SEED_AUDIO_SAMPLE_RATE_VALUES));
  }
  for (const key of ['seedAudioSpeed','seedAudioVolume','seedAudioPitch'] as const) voice.push({key,type: 'number',required: false,values: null,
    default: normalized[key],step: key==='seedAudioPitch' ? 1 : 10**-AUDIO_SEED_AUDIO_DECIMAL_PRECISION,...AUDIO_SEED_AUDIO_RANGE_CONSTRAINTS[key]});
  return voice;
}

function capabilityBase(pack: AudioPackId): AudioGenerateRequestBody {
  const config = getAudioPackConfig(pack);
  return { pack, prompt: 'Audio capability validation',
    ...(config.requiresMood ? { mood: 'dreamy' } : {}),
    ...(config.includesVoice ? { script: 'Audio capability validation' } : {}),
    ...(config.requiresVideo ? { sourceVideoUrl: 'owned-source-video', musicEnabled: false } : {}),
    ...(pack === 'song' ? { lyrics: 'Audio capability validation' } : {}),
    ...(['music_only', 'sfx_only', 'ambience_only'].includes(pack) ? { durationSec: 30 } : {}),
  };
}

function variantRequests(pack: AudioPackId): AudioGenerateRequestBody[] {
  const config = getAudioPackConfig(pack);
  const base = capabilityBase(pack);
  if (pack === 'song') return [base, { ...base, soundModel: 'minimax-music-3', durationSec: 60 }, { ...base, soundModel: 'ace-step', durationSec: 60 }];
  if (pack === 'ambience_only' || pack === 'sfx_only') return [base, { ...base, soundModel: 'stable-audio-3' }, { ...base, soundModel: 'stable-audio-3-small-sfx' }];
  if (pack === 'music_only') return AUDIO_MUSIC_MODEL_VALUES.map(musicModel => ({ ...base, musicModel, durationSec: musicModel === 'clip' ? 30 : 60 }));
  const voices = config.includesVoice ? AUDIO_VOICE_MODELS.map(voiceModel => ({ ...base, voiceModel })) : [base];
  if (config.supportsMusicToggle) return voices.flatMap(voice =>
    [voice, { ...voice, soundModel: 'mirelo-2.1' as const }].flatMap(track => [
      { ...track, musicEnabled: false }, { ...track, musicEnabled: true },
      { ...track, musicEnabled: true, musicModel: 'lyria-3.5' },
    ]));
  return voices;
}

export function requiresAudioPrompt(mode: AudioPackId): boolean {
  return ['music_only', 'sfx_only', 'song', 'ambience_only', 'cinematic'].includes(mode);
}

/** Projects the same packs, validation, configured providers and factual pricing models as web Audio. */
export function listAudioCapabilities(env: NodeJS.ProcessEnv = process.env) {
  const modes = AUDIO_PACK_VALUES.map(mode => {
    const config = getAudioPackConfig(mode);
    const variants = variantRequests(mode).filter(body => body.musicModel !== 'lyria-4' || isLyria4Configured(env)).map(body => {
      const normalized = validateAudioGenerateRequest(body);
      const durationSec = config.requiresVideo ? AUDIO_CINEMATIC_MAX_DURATION_SEC : normalized.durationSec ?? AUDIO_MIN_DURATION_SEC;
      const models = buildAudioVendorCostFacts({ ...normalized, durationSec }).components.map(component => ({ id: component.model, name: component.label }));
      let available = true;
      try {
        assertAudioProviderConfigured(normalized, env);
        for (const model of models) if (!model.id.startsWith('lyria-')) assertFalModelAllowed(model.id);
      } catch { available = false; }
      return { settings: { ...(config.includesVoice ? { voiceModel: normalized.voiceModel } : {}),
        ...(config.supportsMusicToggle ? { musicEnabled: normalized.musicEnabled } : {}),
        ...(normalized.soundModel ? { soundModel: normalized.soundModel } : {}),
        ...(mode === 'music_only' || normalized.musicModel === 'lyria-3.5' ? { musicModel: normalized.musicModel } : {}) },
        voiceSample: available && acceptsVoiceSample(normalized.voiceModel) ? 'optional' as const : 'unsupported' as const,
        models, available, unavailableReason: available ? null : 'The configured provider route is currently unavailable.' };
    });
    return { mode, engineId: config.engineId, label: config.label, output: config.audioOnly ? 'audio' : 'video_or_both',
      available: variants.some(variant => variant.available), variants,
      prompt: { required: requiresAudioPrompt(mode), maxChars: mode === 'sfx_only' ? AUDIO_SFX_MAX_PROMPT_LENGTH : AUDIO_PROMPT_MAX_LENGTH },
      mood: { required: config.requiresMood, values: config.requiresMood ? [...AUDIO_MOOD_VALUES] : [] },
      narration: config.includesVoice ? { required: true, maxChars: AUDIO_SCRIPT_MAX_LENGTH } : null,
      lyrics: mode === 'song' ? { required: true, maxChars: AUDIO_LYRICS_MAX_LENGTH } : null,
      duration: mode === 'song' ? { source: 'generated_output' } : mode === 'voice_only' ? { source: 'narration' }
        : { source: config.requiresVideo ? 'source_video' : mode === 'music_only' ? 'requested_or_source_video' : 'requested',
          minSeconds: AUDIO_MIN_DURATION_SEC, maxSeconds: config.requiresVideo ? AUDIO_CINEMATIC_MAX_DURATION_SEC : mode === 'sfx_only' ? AUDIO_SFX_MAX_DURATION_SEC : AUDIO_MAX_DURATION_SEC,
          ...(mode === 'music_only' ? { clipSeconds: AUDIO_LYRIA3_CLIP_MAX_DURATION_SEC, suggestedSeconds: AUDIO_MUSIC_DURATION_OPTIONS_SEC } : {}) },
      references: { sourceVideo: config.requiresVideo ? 'required' : mode === 'music_only' ? 'optional' : 'unsupported',
        voiceSample: variants.some(v => v.voiceSample === 'optional') ? 'by_variant' : 'unsupported', identity: 'owned_asset_or_exact_job_output' },
    };
  });
  const contract = { schemaVersion: 1, surface: 'audio', modes, quality: { standard: true, high: false },
    defaults: { referenceVoiceModel: 'seed-1.5' as string | null, voiceModel: 'eleven-v4' as const, elevenVoiceId: DEFAULT_ELEVEN_VOICE_ID, elevenStability: 0.5, elevenSimilarityBoost: 0.75 },
    options: { qwenVoices: [...AUDIO_QWEN_VOICES], elevenVoices: AUDIO_ELEVEN_VOICES.map(voice => ({ ...voice, previewUrl: `https://maxvideoai.com/api/audio/voices/${voice.id}/preview` })), minimaxVoices: [...AUDIO_MINIMAX_VOICE_VALUES], seedVoices: [...AUDIO_SEED_AUDIO_VOICE_VALUES], seedFormats: [...AUDIO_SEED_AUDIO_OUTPUT_FORMAT_VALUES],
      seedSampleRates: [...AUDIO_SEED_AUDIO_SAMPLE_RATE_VALUES], languages: AUDIO_LANGUAGE_VALUES, moods: [...AUDIO_MOOD_VALUES], musicBpm: [...AUDIO_LYRIA3_BPM_VALUES] },
    confirmation: { required: true, prepareTool: 'prepare_audio_generation', confirmTool: 'confirm_audio_generation', automaticRetry: false },
    pricingPolicyRevision: AUDIO_PRICING_POLICY_REVISION };
  return { ...contract, revision: createHash('sha256').update(JSON.stringify(contract)).digest('hex') };
}

/** Explicit site hosting reuses the native executor; absence preserves the existing worker contract. */
export function getMcpAudioExecutionMode(env: NodeJS.ProcessEnv = process.env): 'site' | 'worker' | null {
  if (env.MCP_AUDIO_EXECUTION_MODE === 'site') return 'site';
  if (env.MCP_AUDIO_EXECUTION_MODE === undefined || env.MCP_AUDIO_EXECUTION_MODE === 'worker') return 'worker';
  return null;
}

/** Publication and the selected execution path are independent of provider availability. */
export function isMcpExtendedAudioEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  const execution = getMcpAudioExecutionMode(env);
  return env.MCP_AUDIO_EXTENDED_ENABLED === 'true'
    && (execution === 'site' || (execution === 'worker' && env.AUDIO_GENERATION_WORKER_ENABLED === 'true'));
}

/** Preserve bounded Eleven until an extended execution path is explicitly enabled. */
export function listMcpAudioCapabilities(env: NodeJS.ProcessEnv = process.env): ReturnType<typeof listAudioCapabilities> {
  const full = listAudioCapabilities(env);
  if (isMcpExtendedAudioEnabled(env)) {
    const { revision: _revision, ...capabilities } = full;
    void _revision;
    const execution = getMcpAudioExecutionMode(env) === 'site' ? 'native-site-audio-v1' : 'durable-audio-worker-v1';
    const revision = createHash('sha256').update(JSON.stringify({ ...capabilities, execution })).digest('hex');
    return { ...capabilities, revision };
  }
  const { revision: _revision, ...base } = full;
  void _revision;
  const modes = full.modes.filter(mode => mode.mode === 'voice_only').map(mode => {
    const variants = mode.variants.filter(variant => variant.settings.voiceModel === 'eleven-v4');
    return { ...mode, variants, available: variants.some(variant => variant.available),
      references: { ...mode.references, voiceSample: 'unsupported' } };
  });
  const contract = { ...base, modes, defaults: { ...base.defaults, referenceVoiceModel: null }, options: { ...full.options, qwenVoices: [],
    minimaxVoices: [], seedVoices: [], seedFormats: [], seedSampleRates: [], moods: [], musicBpm: [] } };
  return { ...contract, revision: createHash('sha256').update(JSON.stringify(contract)).digest('hex') };
}

export function isAudioRunCapabilityAvailable(
  capabilities: ReturnType<typeof listAudioCapabilities>,
  run: ValidatedAudioGenerateRequest,
): boolean {
  const mode = capabilities.modes.find(candidate =>
    candidate.mode === run.pack && candidate.engineId === getAudioPackConfig(run.pack).engineId);
  return Boolean(mode?.variants.some(variant => variant.available
    && variant.settings.soundModel === run.soundModel
    && (variant.settings.musicModel === 'lyria-3.5') === (run.musicModel === 'lyria-3.5')
    && (!run.voiceSampleUrl || variant.voiceSample === 'optional')
    && Object.entries(variant.settings).every(([key, value]) =>
      run[key as keyof ValidatedAudioGenerateRequest] === value)));
}
