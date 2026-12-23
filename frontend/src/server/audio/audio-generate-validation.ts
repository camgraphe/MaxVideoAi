import { DEFAULT_ELEVEN_VOICE_ID, findElevenVoice } from '@/lib/audio-eleven-voices';
import {
  AUDIO_MAX_DURATION_SEC,
  voiceMp3Rates, AUDIO_QWEN_VOICES, type AudioSoundModel, isAudioVoiceModel, isElevenVoice, isMinimaxVoice,
  AUDIO_MINIMAX_VOICE_VALUES,
  AUDIO_CINEMATIC_MAX_DURATION_SEC,
  AUDIO_LYRICS_MAX_LENGTH,
  type AudioVoiceModel,
  AUDIO_SFX_MAX_DURATION_SEC,
  AUDIO_MIN_DURATION_SEC,
  AUDIO_PROMPT_MAX_LENGTH,
  AUDIO_SCRIPT_MAX_LENGTH,
  AUDIO_SEED_AUDIO_RANGE_CONSTRAINTS,
  AUDIO_SEED_AUDIO_DECIMAL_PRECISION,
  AUDIO_LYRIA3_CLIP_MAX_DURATION_SEC, AUDIO_SMALL_SFX_MAX_DURATION_SEC, AUDIO_ACE_MIN_DURATION_SEC,
  AUDIO_LYRIA3_BPM_VALUES,
  DEFAULT_AUDIO_LYRIA3_BPM,
  DEFAULT_SEED_AUDIO_OUTPUT_FORMAT,
  DEFAULT_SEED_AUDIO_PITCH,
  DEFAULT_SEED_AUDIO_SAMPLE_RATE,
  DEFAULT_SEED_AUDIO_SPEED,
  DEFAULT_SEED_AUDIO_VOICE,
  DEFAULT_SEED_AUDIO_VOLUME,
  coerceAudioIntensity,
  coerceAudioLanguage,
  coerceAudioLyria3Bpm,
  coerceAudioMusicModel,
  coerceAudioMood,
  coerceAudioPackId,
  coerceAudioVoiceDelivery,
  coerceAudioVoiceGender,
  coerceAudioVoiceProfile,
  coerceSeedAudioOutputFormat,
  coerceSeedAudioSampleRate,
  coerceSeedAudioVoice,
  estimateVoiceScriptDurationSec,
  formatAudioDurationLabel,
  getAudioPackConfig,
  resolveAudioOutputKind,
  resolveAudioVoiceMode,
  type AudioGenerateRequestBody,
  type AudioIntensity,
  type AudioLanguage,
  type AudioLyria3Bpm,
  type AudioMusicModel,
  type AudioMood,
  type AudioOutputKind,
  type AudioPackId,
  type AudioSeedAudioOutputFormat,
  type AudioSeedAudioSampleRate,
  type AudioSeedAudioVoice,
  type AudioVoiceDelivery,
  type AudioVoiceGender,
  type AudioVoiceMode,
  type AudioVoiceProfile,
} from '@/lib/audio-generation';

type NormalizedAudioGenerateInput = {
  voiceBitrateKbps?: number;
  elevenVoiceId?: string;
  elevenStability?: number;
  elevenSimilarityBoost?: number;
  qwenVoice?: string;
  soundModel?: AudioSoundModel;
  voiceModel: AudioVoiceModel | null;
  minimaxVoiceId: string | null;
  lyrics: string | null;
  sourceVideoUrl: string | null;
  sourceJobId: string | null;
  pack: AudioPackId;
  prompt: string | null;
  mood: AudioMood | null;
  intensity: AudioIntensity;
  musicModel: AudioMusicModel | null;
  musicBpm: AudioLyria3Bpm | null;
  script: string | null;
  voiceSampleUrl: string | null;
  voiceGender: AudioVoiceGender | null;
  voiceProfile: AudioVoiceProfile | null;
  voiceDelivery: AudioVoiceDelivery | null;
  language: AudioLanguage | null;
  seedAudioVoice: AudioSeedAudioVoice | null;
  seedAudioOutputFormat: AudioSeedAudioOutputFormat | null;
  seedAudioSampleRate: AudioSeedAudioSampleRate | null;
  seedAudioSpeed: number | null;
  seedAudioVolume: number | null;
  seedAudioPitch: number | null;
  durationSec: number | null;
  musicEnabled: boolean;
  exportAudioFile: boolean;
  locale: string | null;
  voiceMode: AudioVoiceMode | null;
  outputKind: AudioOutputKind;
};

export type ValidatedAudioGenerateRequest = NormalizedAudioGenerateInput;

type AudioGenerationErrorOptions = {
  status?: number;
  code?: string;
  field?: string;
  providerFailures?: Array<{ providerKey: string; model: string; message: string }>;
};

export class AudioGenerationError extends Error {
  status: number;
  code: string;
  field?: string;
  providerFailures?: Array<{ providerKey: string; model: string; message: string }>;

  constructor(message: string, options: AudioGenerationErrorOptions = {}) {
    super(message);
    this.name = 'AudioGenerationError';
    this.status = options.status ?? 500;
    this.code = options.code ?? 'audio_generation_failed';
    this.field = options.field;
    this.providerFailures = options.providerFailures;
  }
}

function normalizeString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

function normalizeOptionalInteger(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value);
  if (typeof value === 'string' && value.trim().length) {
    const parsed = Number.parseInt(value.trim(), 10);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizeOptionalNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length) {
    const parsed = Number.parseFloat(value.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function normalizeOptionalBoolean(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return null;
}

function validateTextLength(value: string | null, maxLength: number, field: string, label: string): void {
  if (value && value.length > maxLength) {
    throw new AudioGenerationError(`${label} must be ${maxLength} characters or fewer.`, {
      status: 400,
      code: `${field}_too_long`,
      field,
    });
  }
}

function validateAudioDurationInRange(
  durationSec: number,
  options: { field: string; code: string; label: string }
): number {
  if (!Number.isFinite(durationSec) || durationSec < AUDIO_MIN_DURATION_SEC || durationSec > AUDIO_MAX_DURATION_SEC) {
    throw new AudioGenerationError(
      `${options.label} must be between ${formatAudioDurationLabel(AUDIO_MIN_DURATION_SEC)} and ${formatAudioDurationLabel(AUDIO_MAX_DURATION_SEC)}.`,
      {
        status: 400,
        code: options.code,
        field: options.field,
      }
    );
  }
  return Math.round(durationSec);
}

function rejectSeedAudioOptionOnNonVoice(
  packIncludesVoice: boolean,
  value: unknown,
  field: string,
  code: string
): void {
  const hasValue = typeof value === 'string' ? value.trim().length > 0 : value !== null && value !== undefined;
  if (!packIncludesVoice && hasValue) {
    throw new AudioGenerationError('Seed Audio options are only supported on voice modes.', {
      status: 400,
      code,
      field,
    });
  }
}

function rejectMusicOptionOnNonMusic(
  packSupportsMusic: boolean,
  value: unknown,
  field: string,
  code: string
): void {
  const hasValue = typeof value === 'string' ? value.trim().length > 0 : value !== null && value !== undefined;
  if (!packSupportsMusic && hasValue) {
    throw new AudioGenerationError('Music options are only supported on music-generating modes.', {
      status: 400,
      code,
      field,
    });
  }
}

function normalizeSeedAudioRangeValue(params: {
  value: unknown;
  fallback: number;
  min: number;
  max: number;
  integer?: boolean;
  field: string;
  code: string;
  label: string;
}): number {
  const normalized = normalizeOptionalNumber(params.value);
  const value = normalized ?? params.fallback;
  const resolved = params.integer ? Math.round(value) : value;
  if (!Number.isFinite(resolved) || resolved < params.min || resolved > params.max) {
    throw new AudioGenerationError(`${params.label} is invalid.`, {
      status: 400,
      code: params.code,
      field: params.field,
    });
  }
  return Number(resolved.toFixed(AUDIO_SEED_AUDIO_DECIMAL_PRECISION));
}

export function validateAudioGenerateRequest(body: AudioGenerateRequestBody): ValidatedAudioGenerateRequest {
  const pack = coerceAudioPackId(body.pack);
  if (!pack) {
    throw new AudioGenerationError('Audio mode is required.', {
      status: 400,
      code: 'audio_pack_required',
      field: 'pack',
    });
  }

  const packConfig = getAudioPackConfig(pack);
  const voiceModel = packConfig.includesVoice ? body.voiceModel ?? 'seed' : null;
  if ((body.voiceModel && !packConfig.includesVoice) || (packConfig.includesVoice && !isAudioVoiceModel(voiceModel))) {
    throw new AudioGenerationError('Voice model is unsupported.', { status: 400, code: 'voice_model_invalid', field: 'voiceModel' });
  }
  const soundModel = body.soundModel;
  if (soundModel !== undefined && !(
    ((soundModel === 'minimax-music-3' || soundModel === 'ace-step') && pack === 'song') ||
    ((soundModel === 'stable-audio-3' || soundModel === 'stable-audio-3-small-sfx') && (pack === 'ambience_only' || pack === 'sfx_only')) ||
    (soundModel === 'mirelo-2.1' && packConfig.requiresVideo)
  )) throw new AudioGenerationError('Unsupported sound model for this mode.', { status: 400, code: 'sound_model_invalid', field: 'soundModel' });
  if (body.voiceBitrateKbps !== undefined && (pack !== 'voice_only' || !voiceMp3Rates(voiceModel).includes(body.voiceBitrateKbps))) {
    throw new AudioGenerationError('Choose an MP3 bitrate supported by this standalone voice model.', {
      status: 400, code: 'voice_bitrate_invalid', field: 'voiceBitrateKbps',
    });
  }
  const qwen = voiceModel === 'qwen3-1.7b';
  if (body.qwenVoice !== undefined && (!qwen || body.voiceSampleUrl || !AUDIO_QWEN_VOICES.some(v => v === body.qwenVoice))) {
    throw new AudioGenerationError('Choose a Qwen preset or a reference.', { status: 400, code: 'voice_preset_invalid', field: 'qwenVoice' });
  }
  if (voiceModel === 'seed-1.5' && body.seedAudioVoice != null) {
    throw new AudioGenerationError('Seed 1.5 uses direction or a reference.', { status: 400, code: 'voice_preset_invalid', field: 'seedAudioVoice' });
  }
  if (qwen || voiceModel === 'minimax-2.8-hd' || voiceModel === 'minimax-2.8-turbo') {
    const unsupported = ['voiceGender', 'voiceDelivery', 'voiceProfile'] as const;
    const keys = qwen ? [...unsupported, 'seedAudioVoice', 'seedAudioSpeed', 'seedAudioVolume', 'seedAudioPitch', 'seedAudioOutputFormat', 'seedAudioSampleRate'] as const : unsupported;
    for (const field of keys) if (body[field] != null) throw new AudioGenerationError('Unsupported voice control.', { status: 400, code: 'voice_option_unsupported', field });
  }
  const elevenVoiceId = isElevenVoice(voiceModel) ? (body.elevenVoiceId === undefined ? DEFAULT_ELEVEN_VOICE_ID : body.elevenVoiceId) : null;
  if (isElevenVoice(voiceModel) && (typeof elevenVoiceId !== 'string' || !findElevenVoice(elevenVoiceId))) {
    throw new AudioGenerationError('ElevenLabs voice is unavailable.', { status: 400, code: 'voice_preset_invalid', field: 'elevenVoiceId' });
  }
  for (const field of ['elevenVoiceId', 'elevenStability', 'elevenSimilarityBoost'] as const) {
    if (body[field] != null && !isElevenVoice(voiceModel)) throw new AudioGenerationError('ElevenLabs settings require Eleven v4.', { status: 400, code: 'eleven_option_unsupported', field });
  }
  const elevenRange = (field: 'elevenStability' | 'elevenSimilarityBoost', fallback: number) => {
    const value = body[field] === undefined ? fallback : body[field];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
      throw new AudioGenerationError('ElevenLabs voice setting must be between 0 and 1.', { status: 400, code: 'eleven_setting_invalid', field });
    }
    return value;
  };
  const elevenStability = isElevenVoice(voiceModel) ? elevenRange('elevenStability', 0.5) : null;
  const elevenSimilarityBoost = isElevenVoice(voiceModel) ? elevenRange('elevenSimilarityBoost', 0.75) : null;
  if (isElevenVoice(voiceModel)) {
    if (body.voiceSampleUrl != null) throw new AudioGenerationError('Select a voice variant that supports an audio reference.', { status: 400, code: 'voice_reference_unsupported', field: 'voiceSampleUrl' });
    for (const field of ['minimaxVoiceId', 'seedAudioVoice', 'seedAudioOutputFormat', 'seedAudioSampleRate',
      'seedAudioSpeed', 'seedAudioVolume', 'seedAudioPitch', 'voiceGender', 'voiceProfile', 'voiceDelivery'] as const) {
      if (body[field] != null) throw new AudioGenerationError('This setting is not supported by Eleven v4.', { status: 400, code: 'eleven_option_unsupported', field });
    }
  }
  const minimaxVoiceId = isMinimaxVoice(voiceModel) ? normalizeString(body.minimaxVoiceId) ?? 'English_FriendlyPerson' : null;
  if (body.minimaxVoiceId != null && (!isMinimaxVoice(voiceModel) || !(AUDIO_MINIMAX_VOICE_VALUES as readonly string[]).includes(body.minimaxVoiceId))) {
    throw new AudioGenerationError('Voice preset is unsupported.', { status: 400, code: 'voice_preset_invalid', field: 'minimaxVoiceId' });
  }
  if (isMinimaxVoice(voiceModel) && body.voiceSampleUrl) {
    throw new AudioGenerationError('Select a voice variant that supports an audio reference.', { status: 400, code: 'voice_reference_unsupported', field: 'voiceSampleUrl' });
  }
  if (isMinimaxVoice(voiceModel) && (body.seedAudioVoice != null || body.seedAudioOutputFormat != null || body.seedAudioSampleRate != null)) {
    throw new AudioGenerationError('This voice uses MP3 at 44100 Hz and its own voice preset.', { status: 400, code: 'voice_format_unsupported', field: 'voiceModel' });
  }
  const lyrics = normalizeString(body.lyrics);
  if (pack === 'song') {
    if (!lyrics || lyrics.length > AUDIO_LYRICS_MAX_LENGTH || body.script || (!soundModel && body.durationSec != null)) {
      throw new AudioGenerationError('A song needs lyrics (up to 3500 characters); narration and exact duration are unsupported.', { status: 400, code: 'song_input_invalid', field: 'lyrics' });
    }
  } else if (lyrics) {
    throw new AudioGenerationError('Lyrics require song mode.', { status: 400, code: 'lyrics_unsupported', field: 'lyrics' });
  }
  const prompt = normalizeString(body.prompt);
  validateTextLength(prompt, AUDIO_PROMPT_MAX_LENGTH, 'prompt', 'Audio prompt');
  if (pack === 'song' && (!prompt || prompt.length < 10)) throw new AudioGenerationError('Describe the song in at least 10 characters.', { status: 400, code: 'song_prompt_invalid', field: 'prompt' });

  const sourceVideoUrl = normalizeString(body.sourceVideoUrl);
  const sourceJobId = normalizeString(body.sourceJobId);
  if (['sfx_only', 'ambience_only', 'song'].includes(pack) && (sourceVideoUrl || sourceJobId)) {
    throw new AudioGenerationError('Standalone SFX accepts a text prompt, not a source video.', {
      status: 400,
      code: 'audio_source_unsupported',
      field: 'sourceVideoUrl',
    });
  }
  if (packConfig.requiresVideo && !sourceVideoUrl && !sourceJobId) {
    throw new AudioGenerationError('A source video is required.', {
      status: 400,
      code: 'source_video_required',
      field: 'sourceVideoUrl',
    });
  }
  if ((pack === 'music_only' || pack === 'sfx_only' || pack === 'cinematic' || pack === 'song' || pack === 'ambience_only') && !prompt) {
    throw new AudioGenerationError('An audio prompt is required for this mode.', {
      status: 400,
      code: 'audio_prompt_required',
      field: 'prompt',
    });
  }

  const moodValue = normalizeString(body.mood);
  const mood = moodValue ? coerceAudioMood(moodValue) : null;
  if (packConfig.requiresMood && !mood) {
    throw new AudioGenerationError('Audio mood is required.', {
      status: 400,
      code: 'audio_mood_required',
      field: 'mood',
    });
  }
  if (moodValue && !mood) {
    throw new AudioGenerationError('Audio mood is invalid.', {
      status: 400,
      code: 'audio_mood_invalid',
      field: 'mood',
    });
  }

  const intensityValue = normalizeString(body.intensity);
  const intensity = intensityValue ? coerceAudioIntensity(intensityValue) : 'standard';
  if (intensityValue && !intensity) {
    throw new AudioGenerationError('Intensity is invalid.', {
      status: 400,
      code: 'audio_intensity_invalid',
      field: 'intensity',
    });
  }

  const musicEnabledInput = normalizeOptionalBoolean(body.musicEnabled);
  if (!packConfig.supportsMusicToggle && musicEnabledInput !== null) {
    throw new AudioGenerationError('Music toggle is not supported for this mode.', {
      status: 400,
      code: 'music_toggle_not_supported',
      field: 'musicEnabled',
    });
  }
  const packSupportsMusic = pack === 'music_only' || packConfig.supportsMusicToggle;
  const shouldGenerateMusic = pack === 'music_only' || (packConfig.supportsMusicToggle && (musicEnabledInput ?? packConfig.defaultMusicEnabled));
  rejectMusicOptionOnNonMusic(packSupportsMusic, body.musicModel, 'musicModel', 'music_model_not_supported');
  rejectMusicOptionOnNonMusic(packSupportsMusic, body.musicBpm, 'musicBpm', 'music_bpm_not_supported');

  const musicModelValue = normalizeString(body.musicModel);
  const musicModel = musicModelValue ? coerceAudioMusicModel(musicModelValue) : null;
  if ((musicModelValue && !musicModel) || (musicModel === 'lyria-3.5' && !shouldGenerateMusic)
    || (musicModel === 'lyria-4' && pack !== 'music_only')) {
    throw new AudioGenerationError('Lyria music model is invalid.', {
      status: 400,
      code: 'music_model_invalid',
      field: 'musicModel',
    });
  }

  const musicBpm = shouldGenerateMusic
    ? body.musicBpm == null
      ? DEFAULT_AUDIO_LYRIA3_BPM
      : coerceAudioLyria3Bpm(body.musicBpm)
    : null;
  if (shouldGenerateMusic && body.musicBpm != null && !musicBpm) {
    throw new AudioGenerationError(`Music BPM must be one of ${AUDIO_LYRIA3_BPM_VALUES.join(', ')}.`, {
      status: 400,
      code: 'music_bpm_invalid',
      field: 'musicBpm',
    });
  }

  const script = normalizeString(body.script);
  validateTextLength(script, AUDIO_SCRIPT_MAX_LENGTH, 'script', 'Narration script');
  if (packConfig.requiresScript && !script) {
    throw new AudioGenerationError('A narration script is required for this mode.', {
      status: 400,
      code: 'audio_script_required',
      field: 'script',
    });
  }

  const voiceSampleUrl = normalizeString(body.voiceSampleUrl);
  if (body.voiceSampleUrl != null && !voiceSampleUrl) {
    throw new AudioGenerationError('Choose a valid sample.', { status: 400, code: 'voice_sample_invalid', field: 'voiceSampleUrl' });
  }
  if (voiceSampleUrl && !packConfig.includesVoice) {
    throw new AudioGenerationError('Voice samples are only supported on voice modes.', {
      status: 400,
      code: 'voice_sample_not_supported',
      field: 'voiceSampleUrl',
    });
  }

  const voiceGenderValue = normalizeString(body.voiceGender);
  const voiceGender = voiceGenderValue ? coerceAudioVoiceGender(voiceGenderValue) : packConfig.includesVoice ? 'female' : null;
  if (voiceGenderValue && !voiceGender) {
    throw new AudioGenerationError('Voice type is invalid.', {
      status: 400,
      code: 'audio_voice_gender_invalid',
      field: 'voiceGender',
    });
  }
  if (!packConfig.includesVoice && voiceGenderValue) {
    throw new AudioGenerationError('Voice type is only supported on voice modes.', {
      status: 400,
      code: 'audio_voice_gender_not_supported',
      field: 'voiceGender',
    });
  }

  const voiceProfileValue = normalizeString(body.voiceProfile);
  const voiceProfile = voiceProfileValue ? coerceAudioVoiceProfile(voiceProfileValue) : packConfig.includesVoice ? 'balanced' : null;
  if (voiceProfileValue && !voiceProfile) {
    throw new AudioGenerationError('Voice option is invalid.', {
      status: 400,
      code: 'audio_voice_profile_invalid',
      field: 'voiceProfile',
    });
  }
  if (!packConfig.includesVoice && voiceProfileValue) {
    throw new AudioGenerationError('Voice options are only supported on voice modes.', {
      status: 400,
      code: 'audio_voice_profile_not_supported',
      field: 'voiceProfile',
    });
  }

  const voiceDeliveryValue = normalizeString(body.voiceDelivery);
  const voiceDelivery = voiceDeliveryValue
    ? coerceAudioVoiceDelivery(voiceDeliveryValue)
    : packConfig.includesVoice
      ? 'cinematic'
      : null;
  if (voiceDeliveryValue && !voiceDelivery) {
    throw new AudioGenerationError('Voice delivery is invalid.', {
      status: 400,
      code: 'audio_voice_delivery_invalid',
      field: 'voiceDelivery',
    });
  }
  if (!packConfig.includesVoice && voiceDeliveryValue) {
    throw new AudioGenerationError('Voice delivery is only supported on voice modes.', {
      status: 400,
      code: 'audio_voice_delivery_not_supported',
      field: 'voiceDelivery',
    });
  }

  const languageValue = normalizeString(body.language);
  const language = languageValue ? coerceAudioLanguage(languageValue) : packConfig.includesVoice ? 'auto' : null;
  if (languageValue && !language) {
    throw new AudioGenerationError('Voice language is invalid.', {
      status: 400,
      code: 'audio_language_invalid',
      field: 'language',
    });
  }
  if (!packConfig.includesVoice && languageValue) {
    throw new AudioGenerationError('Voice language is only supported on voice modes.', {
      status: 400,
      code: 'audio_language_not_supported',
      field: 'language',
    });
  }

  rejectSeedAudioOptionOnNonVoice(
    packConfig.includesVoice,
    body.seedAudioVoice,
    'seedAudioVoice',
    'seed_audio_voice_not_supported'
  );
  rejectSeedAudioOptionOnNonVoice(
    packConfig.includesVoice,
    body.seedAudioOutputFormat,
    'seedAudioOutputFormat',
    'seed_audio_output_format_not_supported'
  );
  rejectSeedAudioOptionOnNonVoice(
    packConfig.includesVoice,
    body.seedAudioSampleRate,
    'seedAudioSampleRate',
    'seed_audio_sample_rate_not_supported'
  );
  rejectSeedAudioOptionOnNonVoice(
    packConfig.includesVoice,
    body.seedAudioSpeed,
    'seedAudioSpeed',
    'seed_audio_speed_not_supported'
  );
  rejectSeedAudioOptionOnNonVoice(
    packConfig.includesVoice,
    body.seedAudioVolume,
    'seedAudioVolume',
    'seed_audio_volume_not_supported'
  );
  rejectSeedAudioOptionOnNonVoice(
    packConfig.includesVoice,
    body.seedAudioPitch,
    'seedAudioPitch',
    'seed_audio_pitch_not_supported'
  );

  const seedAudioVoiceValue = normalizeString(body.seedAudioVoice);
  const seedAudioVoice = packConfig.includesVoice
    ? seedAudioVoiceValue
      ? coerceSeedAudioVoice(seedAudioVoiceValue)
      : DEFAULT_SEED_AUDIO_VOICE
    : null;
  if (seedAudioVoiceValue && !seedAudioVoice) {
    throw new AudioGenerationError('Seed Audio voice is invalid.', {
      status: 400,
      code: 'seed_audio_voice_invalid',
      field: 'seedAudioVoice',
    });
  }

  const seedAudioOutputFormatValue = normalizeString(body.seedAudioOutputFormat);
  const seedAudioOutputFormat = packConfig.includesVoice
    ? seedAudioOutputFormatValue
      ? coerceSeedAudioOutputFormat(seedAudioOutputFormatValue)
      : DEFAULT_SEED_AUDIO_OUTPUT_FORMAT
    : null;
  if (seedAudioOutputFormatValue && !seedAudioOutputFormat) {
    throw new AudioGenerationError('Seed Audio output format is invalid.', {
      status: 400,
      code: 'seed_audio_output_format_invalid',
      field: 'seedAudioOutputFormat',
    });
  }

  const seedAudioSampleRate = packConfig.includesVoice
    ? body.seedAudioSampleRate == null
      ? isMinimaxVoice(voiceModel) || isElevenVoice(voiceModel) ? 44100 : DEFAULT_SEED_AUDIO_SAMPLE_RATE
      : coerceSeedAudioSampleRate(body.seedAudioSampleRate)
    : null;
  if (packConfig.includesVoice && body.seedAudioSampleRate != null && !seedAudioSampleRate) {
    throw new AudioGenerationError('Seed Audio sample rate is invalid.', {
      status: 400,
      code: 'seed_audio_sample_rate_invalid',
      field: 'seedAudioSampleRate',
    });
  }

  const seedAudioSpeed = packConfig.includesVoice
    ? normalizeSeedAudioRangeValue({
        value: body.seedAudioSpeed,
        fallback: DEFAULT_SEED_AUDIO_SPEED,
        ...AUDIO_SEED_AUDIO_RANGE_CONSTRAINTS.seedAudioSpeed,
        field: 'seedAudioSpeed',
        code: 'seed_audio_speed_invalid',
        label: 'Seed Audio speed',
      })
    : null;
  const seedAudioVolume = packConfig.includesVoice
    ? normalizeSeedAudioRangeValue({
        value: body.seedAudioVolume,
        fallback: DEFAULT_SEED_AUDIO_VOLUME,
        ...AUDIO_SEED_AUDIO_RANGE_CONSTRAINTS.seedAudioVolume,
        field: 'seedAudioVolume',
        code: 'seed_audio_volume_invalid',
        label: 'Seed Audio volume',
      })
    : null;
  const seedAudioPitch = packConfig.includesVoice
    ? normalizeSeedAudioRangeValue({
        value: body.seedAudioPitch,
        fallback: DEFAULT_SEED_AUDIO_PITCH,
        ...AUDIO_SEED_AUDIO_RANGE_CONSTRAINTS.seedAudioPitch,
        field: 'seedAudioPitch',
        code: 'seed_audio_pitch_invalid',
        label: 'Seed Audio pitch',
      })
    : null;

  const exportAudioFileInput = normalizeOptionalBoolean(body.exportAudioFile);
  if (!packConfig.supportsAudioExport && exportAudioFileInput !== null) {
    throw new AudioGenerationError('Audio export is not supported for this mode.', {
      status: 400,
      code: 'audio_export_not_supported',
      field: 'exportAudioFile',
    });
  }

  if (soundModel === 'minimax-music-3' && (!Number.isInteger(body.durationSec) || /^\s*\[[^\]\n]+\][ \t]+\S/m.test(lyrics!))) {
    throw new AudioGenerationError('Set a whole-second maximum and put each section tag on its own line.', { status: 400, code: 'song_input_invalid', field: 'lyrics' });
  }
  if (voiceModel === 'seed-1.5' && seedAudioOutputFormat === 'pcm') {
    throw new AudioGenerationError('Select a playable audio format.', { status: 400, code: 'voice_format_unsupported', field: 'seedAudioOutputFormat' });
  }
  if (voiceModel === 'seed-1.5' && seedAudioOutputFormat === 'ogg_opus' && seedAudioSampleRate !== 48000) {
    throw new AudioGenerationError('Opus requires 48000 Hz.', { status: 400, code: 'voice_format_unsupported', field: 'seedAudioSampleRate' });
  }
  if (soundModel === 'ace-step' && (!Number.isInteger(body.durationSec) || Number(body.durationSec) < AUDIO_ACE_MIN_DURATION_SEC)) {
    throw new AudioGenerationError('Choose a whole number of seconds, at least 5.', { status: 400, code: 'audio_duration_invalid', field: 'durationSec' });
  }
  if (soundModel === 'stable-audio-3-small-sfx' && (!Number.isInteger(body.durationSec) || Number(body.durationSec) > AUDIO_SMALL_SFX_MAX_DURATION_SEC)) {
    throw new AudioGenerationError('Choose a whole number of seconds, at most 120.', { status: 400, code: 'audio_duration_invalid', field: 'durationSec' });
  }
  const durationInput = normalizeOptionalInteger(body.durationSec);
  if (pack === 'sfx_only' && durationInput != null && durationInput > AUDIO_SFX_MAX_DURATION_SEC) {
    throw new AudioGenerationError('Standalone SFX supports at most 30 seconds.', {
      status: 400, code: 'audio_duration_invalid', field: 'durationSec',
    });
  }
  const requestedDurationSec =
    durationInput == null
      ? null
      : validateAudioDurationInRange(durationInput, {
          field: 'durationSec',
          code: 'audio_duration_invalid',
          label: 'Duration',
        });
  if ((pack === 'music_only' || pack === 'sfx_only' || pack === 'ambience_only') && !sourceVideoUrl && !sourceJobId && durationInput == null) {
    throw new AudioGenerationError('Duration is required when generating standalone audio without a video.', {
      status: 400,
      code: 'audio_duration_required',
      field: 'durationSec',
    });
  }
  if (pack === 'music_only' && !sourceVideoUrl && !sourceJobId && musicModel === 'clip' && requestedDurationSec !== AUDIO_LYRIA3_CLIP_MAX_DURATION_SEC) {
    throw new AudioGenerationError('Lyria 3 Clip supports a fixed 30s standalone clip. Use Lyria 3 Pro for longer songs.', {
      status: 400,
      code: 'music_clip_duration_invalid',
      field: 'durationSec',
    });
  }

  const locale = normalizeString(body.locale);

  return {
    ...(body.voiceBitrateKbps != null ? { voiceBitrateKbps: body.voiceBitrateKbps } : {}),
    ...(isElevenVoice(voiceModel) ? { elevenVoiceId: elevenVoiceId!, elevenStability: elevenStability!, elevenSimilarityBoost: elevenSimilarityBoost! } : {}),
    voiceModel,
    ...(soundModel ? { soundModel } : {}),
    ...(qwen && !voiceSampleUrl ? { qwenVoice: body.qwenVoice ?? AUDIO_QWEN_VOICES[0] } : {}),
    minimaxVoiceId,
    lyrics,
    sourceVideoUrl,
    sourceJobId,
    pack,
    prompt,
    mood,
    intensity: intensity ?? 'standard',
    musicModel,
    musicBpm,
    script,
    voiceSampleUrl,
    voiceGender,
    voiceProfile,
    voiceDelivery,
    language,
    seedAudioVoice: qwen || voiceModel === 'seed-1.5' ? null : seedAudioVoice,
    seedAudioOutputFormat: qwen ? null : seedAudioOutputFormat,
    seedAudioSampleRate: qwen ? null : seedAudioSampleRate,
    seedAudioSpeed: qwen ? null : seedAudioSpeed,
    seedAudioVolume: qwen ? null : seedAudioVolume,
    seedAudioPitch: qwen ? null : seedAudioPitch,
    durationSec: requestedDurationSec,
    musicEnabled: packConfig.supportsMusicToggle ? musicEnabledInput ?? packConfig.defaultMusicEnabled : false,
    exportAudioFile: packConfig.supportsAudioExport ? exportAudioFileInput ?? false : false,
    locale,
    voiceMode: resolveAudioVoiceMode({ pack, voiceSampleUrl }),
    outputKind: resolveAudioOutputKind({ pack, exportAudioFile: packConfig.supportsAudioExport ? exportAudioFileInput ?? false : false }),
  };
}

export function resolveAudioRenderDuration(params: {
  pack: AudioPackId;
  sourceVideoUrl: string | null;
  requiresVideo: boolean;
  probedDurationSec: number | null;
  requestedDurationSec: number | null;
  script: string | null;
}): number {
  if (params.requiresVideo) {
    if (!params.probedDurationSec) {
      throw new AudioGenerationError('Unable to inspect the source video duration.', {
        status: 422,
        code: 'source_video_probe_failed',
        field: 'sourceVideoUrl',
      });
    }
    if (params.probedDurationSec > AUDIO_CINEMATIC_MAX_DURATION_SEC) {
      throw new AudioGenerationError('Video sound design currently supports videos up to 10 seconds.', {
        status: 400, code: 'source_video_duration_invalid', field: 'sourceVideoUrl',
      });
    }
    validateAudioDurationInRange(params.probedDurationSec, {
      field: 'sourceVideoUrl',
      code: 'source_video_duration_invalid',
      label: 'Source video',
    });
  } else if (params.sourceVideoUrl && params.probedDurationSec) {
    validateAudioDurationInRange(params.probedDurationSec, {
      field: 'sourceVideoUrl',
      code: 'source_video_duration_invalid',
      label: 'Source video',
    });
  }

  if (params.pack === 'song') return params.requestedDurationSec ?? AUDIO_MIN_DURATION_SEC; // Fixed per-song billing; measured output duration is stored on completion.

  if (params.pack === 'voice_only') {
    return estimateVoiceScriptDurationSec(params.script ?? '');
  }

  if (params.pack === 'music_only' || params.pack === 'sfx_only' || params.pack === 'ambience_only') {
    return validateAudioDurationInRange(params.probedDurationSec ?? params.requestedDurationSec ?? AUDIO_MIN_DURATION_SEC, {
      field: 'durationSec',
      code: 'audio_duration_invalid',
      label: 'Duration',
    });
  }

  return validateAudioDurationInRange(params.probedDurationSec ?? AUDIO_MIN_DURATION_SEC, {
    field: 'sourceVideoUrl',
    code: 'source_video_duration_invalid',
    label: 'Source video',
  });
}
