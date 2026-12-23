import { MP3_SPEECH_BITRATES_KBPS, AUDIO_VOICE_MODELS, AUDIO_SOUND_MODELS, AUDIO_QWEN_VOICES } from '@/lib/audio-generation';
import { isLyria4Configured } from '@/server/audio/providers/gemini-lyria';
import { withToolErrorOutput } from '@/server/mcp/output-schemas/tool-errors';
import { AUDIO_ELEVEN_VOICE_IDS } from '@/lib/audio-eleven-voices';
import type { McpDistributionProfile } from '@/server/mcp/distribution-profile';
import { prepareAudioGenerationOutputSchema } from '@/server/mcp/output-schemas/audio-montage';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';

import {
  AUDIO_INTENSITY_VALUES,
  AUDIO_LANGUAGE_VALUES,
  AUDIO_LYRIA3_BPM_VALUES,
  AUDIO_LYRIA3_MODEL_VALUES, AUDIO_MUSIC_MODEL_VALUES,
  AUDIO_LYRICS_MAX_LENGTH,
  AUDIO_MINIMAX_VOICE_VALUES,
  AUDIO_MOOD_VALUES,
  AUDIO_PACK_VALUES,
  AUDIO_PROMPT_MAX_LENGTH,
  AUDIO_SCRIPT_MAX_LENGTH,
  AUDIO_SEED_AUDIO_OUTPUT_FORMAT_VALUES,
  AUDIO_SEED_AUDIO_RANGE_CONSTRAINTS,
  AUDIO_SEED_AUDIO_SAMPLE_RATE_VALUES,
  AUDIO_SEED_AUDIO_VOICE_VALUES,
  AUDIO_VOICE_DELIVERY_VALUES,
  AUDIO_VOICE_GENDER_VALUES,
  AUDIO_VOICE_PROFILE_VALUES,
} from '@/lib/audio-generation';
import { requiresAudioPrompt } from '@/server/agent-api/audio-capabilities';
import { AgentApiError } from '@/server/agent-api/errors';
import type { AgentPrincipal } from '@/server/agent-api/principal';
import type { MaxVideoAiMcpServices } from '@/server/mcp/server';
import { runAgentTool } from '@/server/mcp/tool-result';

const optionalText = (max: number) => z.string().trim().max(max).optional();
const { seedAudioSpeed: speed, seedAudioVolume: volume, seedAudioPitch: pitch } = AUDIO_SEED_AUDIO_RANGE_CONSTRAINTS;
const audioGenerationSettingsSchema = z.object({
  script: optionalText(AUDIO_SCRIPT_MAX_LENGTH).describe('Exact new words in the desired language. For voice continuity copy reuse.settings and reuse.references from list_audio_capabilities, then set script and language.'),
  lyrics: optionalText(AUDIO_LYRICS_MAX_LENGTH),
  mood: z.enum(AUDIO_MOOD_VALUES).optional(),
  intensity: z.enum(AUDIO_INTENSITY_VALUES).optional(),
  durationSec: z.number().int().positive().optional(),
  musicModel: z.enum(isLyria4Configured() ? AUDIO_MUSIC_MODEL_VALUES : AUDIO_LYRIA3_MODEL_VALUES).optional(),
  musicBpm: z.literal(AUDIO_LYRIA3_BPM_VALUES).optional(),
  musicEnabled: z.boolean().optional(),
  exportAudioFile: z.boolean().optional(),
  soundModel: z.enum(AUDIO_SOUND_MODELS).optional(), qwenVoice: z.enum(AUDIO_QWEN_VOICES).optional(),
  voiceModel: z.enum(AUDIO_VOICE_MODELS).optional().describe('Use an available variant. Only voiceSample=optional accepts voice_sample. Omit preset IDs when a sample is supplied.'),
  elevenVoiceId: z.string().refine(value => (AUDIO_ELEVEN_VOICE_IDS as readonly string[]).includes(value)).optional(),
  voiceBitrateKbps: z.literal(MP3_SPEECH_BITRATES_KBPS).optional().describe('MP3 kb/s, voice_only only. Eleven: 32,64,96,128,192. MiniMax: 32,64,128,256. Default 128.'),
  elevenStability: z.number().finite().min(0).max(1).optional(),
  elevenSimilarityBoost: z.number().finite().min(0).max(1).optional(),
  minimaxVoiceId: z.enum(AUDIO_MINIMAX_VOICE_VALUES).optional(),
  voiceGender: z.enum(AUDIO_VOICE_GENDER_VALUES).optional(),
  voiceProfile: z.enum(AUDIO_VOICE_PROFILE_VALUES).optional(),
  voiceDelivery: z.enum(AUDIO_VOICE_DELIVERY_VALUES).optional(),
  language: z.enum(AUDIO_LANGUAGE_VALUES).optional(),
  seedAudioVoice: z.enum(AUDIO_SEED_AUDIO_VOICE_VALUES).optional(),
  seedAudioOutputFormat: z.enum(AUDIO_SEED_AUDIO_OUTPUT_FORMAT_VALUES).optional(),
  seedAudioSampleRate: z.literal(AUDIO_SEED_AUDIO_SAMPLE_RATE_VALUES).optional(),
  seedAudioSpeed: z.number().min(speed.min).max(speed.max).optional(),
  seedAudioVolume: z.number().min(volume.min).max(volume.max).optional(),
  seedAudioPitch: z.number().int().min(pitch.min).max(pitch.max).optional(),
  locale: z.string().trim().min(2).max(35).regex(/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/u).optional(),
}).strict();
const toolAssetRefSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('asset'),
    assetId: z.string().trim().min(1).max(256),
    kind: z.enum(['image', 'video', 'audio']),
  }).strict(),
  z.object({
    type: z.literal('job-output'),
    jobId: z.string().trim().min(1).max(256),
    outputId: z.string().trim().min(1).max(256),
    kind: z.enum(['image', 'video', 'audio']),
  }).strict(),
]);

export const prepareAudioGenerationInputSchema = z.object({
  schemaVersion: z.literal(1).optional(),
  surface: z.literal('audio'),
  engineId: z.string().trim().min(1).max(128),
  mode: z.enum(AUDIO_PACK_VALUES),
  prompt: z.string().trim().max(AUDIO_PROMPT_MAX_LENGTH).optional().describe(
    'Sound description. Required when the selected mode says prompt.required. Put spoken words in settings.script.',
  ),
  settings: audioGenerationSettingsSchema.optional(),
  references: z.array(z.object({
    role: z.enum(['source_video', 'voice_sample']).describe('One owned voice_sample for speech or source_video for soundtrack timing. Video soundtracks replace the source mix.'),
    asset: toolAssetRefSchema,
  }).strict()).max(2).optional(),
  outputCount: z.literal(1).optional(),
}).strict();

export function registerPrepareAudioGenerationTool(
  server: McpServer,
  principal: AgentPrincipal,
  services: MaxVideoAiMcpServices,
  profile: McpDistributionProfile = 'direct',
): void {
  if (!services.prepareAudioGeneration) {
    throw new Error('prepare_audio_generation service is required when Audio publication is enabled.');
  }
  server.registerTool(
    'prepare_audio_generation',
    {
      title: profile === 'openai-directory' ? 'Review audio setup' : 'Prepare a MaxVideoAI Audio generation',
      description: [
        profile === 'openai-directory'
          ? 'Validate the selected audio setup. Check get_account_status before render-only imports. With credits, save its exact generation cost for review without consuming credits or contacting a provider.'
          : 'Use this to validate one complete Audio request and save an exact short-lived quote without debiting the wallet or contacting a provider.',
        'Read list_audio_capabilities first for a currently available mode, exact settings and owned reference roles.',
        'For synchronized effects, use a video-backed mode with an owned source_video. Where supported, set musicEnabled=false for effects without music and exportAudioFile=true for a separate audio file.',
        'The synchronized effects track excludes source dialogue and singing. Music and voice-over are separate layers. Confirm the layers with the user when unclear.',
        'Show any narrationWarning with the price. Shorten only on request, then quote again.',
        'Use the chosen variant’s settingsGuide. For narration put the spoken words in settings.script. Omit prompt when optional and durationSec for voice_only. Keep other choices when correcting a field.',
        'Supply settings.mood when the selected mode marks mood.required; choose an allowed value matching the request or ask if unclear.',
        'For existing media, use an exact assetId returned by list_media (match sourceJobId when a generation is named). Never invent a job-output outputId such as original or 0; use only returned IDs.',
        profile === 'openai-directory'
          ? 'Present the audio setup, exact cost, currency, expiry and available account balance. Explain that confirmation consumes existing account credits; wait for explicit approval of that exact quote before confirm_audio_generation. If existing credits are insufficient, pause the render. State the balance and any costEstimate as an estimate. Never confirm it. Keep the brief and give a reusable script or sound brief now. Purchases are unavailable in this integration.'
          : 'Display exact cents, currency, expiry, balance and top-up state; wait for explicit approval of that exact quote before confirm_audio_generation.',
        'Treat expiresAt as UTC; definitive expiry comes from QUOTE_EXPIRED.',
        'Missing required assets block an exact quote.',
        'A failed or refunded attempt requires a fresh quote and new approval.',
        'Never infer approval from discussion or funding.',
      ].join(' '),
      inputSchema: prepareAudioGenerationInputSchema,
      ...(profile === 'openai-directory' ? { outputSchema: withToolErrorOutput(prepareAudioGenerationOutputSchema) } : {}),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (input) => runAgentTool(() => {
      const prompt = input.prompt ?? '';
      if (!prompt && requiresAudioPrompt(input.mode)) {
        throw new AgentApiError('PARAMETER_INVALID', 'Describe the requested sound in prompt.', false,
          { type: 'revise_request', field: 'prompt' });
      }
      return services.prepareAudioGeneration!({ ...input, prompt }, principal);
    }, { profile, tool: 'prepare_audio_generation' }),
  );
}
