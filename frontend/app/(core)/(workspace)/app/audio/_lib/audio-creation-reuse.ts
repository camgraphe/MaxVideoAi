import { acceptsVoiceSample, AUDIO_MINIMAX_VOICE_VALUES, AUDIO_QWEN_VOICES, AUDIO_SEED_AUDIO_VOICE_VALUES, isElevenVoice, isMinimaxVoice, isAudioVoiceModel, coerceAudioMusicModel, AUDIO_SOUND_MODELS } from '@/lib/audio-generation';
import { DEFAULT_ELEVEN_VOICE_ID, findElevenVoice } from '@/lib/audio-eleven-voices';
import type { AudioCreationDraft } from '@/lib/audio-creation';
import type { MediaReadAccess } from '@/lib/media-read-access';
import type { AudioJobSettingsSnapshot } from './audio-workspace-types';

export function presetVoiceName(id: string) {
  if (id === 'English_FriendlyPerson') return 'Friendly Person · EN';
  return id.split(/_(?:mixed|en|zh|es)(?:_|$)/)[0].split('_').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

/** The active model alone identifies the speaker, including in old multi-provider snapshots. */
export function reusableSpeakerName(snapshot: AudioJobSettingsSnapshot | null | undefined, referenceLabel: string) {
  if (!snapshot || !isAudioVoiceModel(snapshot.voiceModel)) return null;
  const model = snapshot.voiceModel;
  if (snapshot.refs?.voiceSampleUrl?.trim()) return acceptsVoiceSample(model) ? referenceLabel : null;
  if (snapshot.voiceMode === 'clone') return null;
  if (isElevenVoice(model)) return findElevenVoice(snapshot.elevenVoiceId)?.name ?? null;
  const id = isMinimaxVoice(model) ? AUDIO_MINIMAX_VOICE_VALUES.find(v => v === snapshot.minimaxVoiceId)
    : model === 'qwen3-1.7b' ? AUDIO_QWEN_VOICES.find(v => v === snapshot.qwenVoice)
    : model === 'seed' ? AUDIO_SEED_AUDIO_VOICE_VALUES.find(v => v !== 'default' && v === snapshot.seedAudioVoice)
    : null;
  return id ? presetVoiceName(id) : null;
}

/** Historical snapshots are the source of truth for recreation, including advanced voice settings. */
export function audioCreationReusePatch(
  snapshot: AudioJobSettingsSnapshot, draft: AudioCreationDraft, referenceLabel: string, access?: MediaReadAccess | null,
): Partial<AudioCreationDraft> {
  const original = snapshot.refs?.voiceSampleUrl?.trim() || null;
  const referenceRequired = Boolean(original) || snapshot.voiceMode === 'clone';
  const url = access === null ? null : original;
  const ref = access?.readAccessRef;
  const reference = !url ? null : ref
    ? { url, name:referenceLabel, ...access, ref:ref.type === 'legacy' ? undefined : ref }
    : draft.reference?.url === url ? draft.reference : { url, name:referenceLabel };
  const model = isAudioVoiceModel(snapshot.voiceModel) ? snapshot.voiceModel : 'seed';
  // Older drafts could retain a preset model alongside an overriding Seed sample.
  const voiceModel = referenceRequired && !acceptsVoiceSample(model) ? (url ? 'seed' : 'seed-1.5') : model;
  // A sample has no catalogue identity. Park the selected speaker and its settings
  // until the user explicitly returns to the catalogue, even if the file is gone.
  const speaker = referenceRequired ? {
    catalogVoiceModel: draft.referenceRequired || draft.reference ? draft.catalogVoiceModel : draft.voiceModel,
  } : {
    catalogVoiceModel: voiceModel,
    qwenVoice: snapshot.qwenVoice ?? 'Ryan',
    voiceBitrateKbps: snapshot.voiceBitrateKbps ?? 128,
    elevenVoiceId: snapshot.elevenVoiceId ?? DEFAULT_ELEVEN_VOICE_ID,
    elevenStability: snapshot.elevenStability ?? 0.5,
    elevenSimilarityBoost: snapshot.elevenSimilarityBoost ?? 0.75,
    minimaxVoiceId: snapshot.minimaxVoiceId ?? 'English_FriendlyPerson',
    voice: snapshot.seedAudioVoice ?? 'default',
    voiceGender: snapshot.voiceGender ?? 'female',
  };
  return {
    ...speaker, voiceModel, referenceRequired,
    reference,
    prompt: snapshot.prompt ?? '', script: snapshot.script ?? '', lyrics: snapshot.lyrics ?? '',
    soundModel: AUDIO_SOUND_MODELS.find(model => model === snapshot.soundModel),
    speed: snapshot.seedAudioSpeed ?? 1, volume: snapshot.seedAudioVolume ?? 1, pitch: snapshot.seedAudioPitch ?? 0,
    outputFormat: snapshot.seedAudioOutputFormat ?? 'mp3', sampleRate: snapshot.seedAudioSampleRate ?? 24000,
    voiceDelivery: snapshot.voiceDelivery ?? 'cinematic', voiceProfile: snapshot.voiceProfile ?? 'balanced',
    language: snapshot.language ?? 'auto', mood: snapshot.mood ?? 'dreamy', intensity: snapshot.intensity ?? 'standard',
    qualityMusicModel: snapshot.musicModel === 'lyria-4' || snapshot.musicModel === 'lyria-3.5' ? snapshot.musicModel : draft.qualityMusicModel,
    durationSec: snapshot.requestedDurationSec ?? snapshot.durationSec ?? draft.durationSec, musicModel: coerceAudioMusicModel(snapshot.musicModel) ?? 'clip', bpm: snapshot.musicBpm ?? 110,
  };
}
