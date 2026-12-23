import { withToolErrorOutput } from '@/server/mcp/output-schemas/tool-errors';
import type { McpDistributionProfile } from '@/server/mcp/distribution-profile';
import { listAudioCapabilitiesOutputSchema } from '@/server/mcp/output-schemas/audio-montage';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';

import { AUDIO_PACK_VALUES, AUDIO_QWEN_CLONE } from '@/lib/audio-generation';
import { AgentApiError } from '@/server/agent-api/errors';
import { audioDiscoveryChoices } from '@/server/agent-api/audio-discovery-choices';
import { projectAudioVariantSettings } from '@/server/agent-api/audio-capabilities';
import type { AgentPrincipal } from '@/server/agent-api/principal';
import type { MaxVideoAiMcpServices } from '@/server/mcp/server';
import { runAgentTool } from '@/server/mcp/tool-result';

export const listAudioCapabilitiesInputSchema = z.object({
  mode: z.enum(AUDIO_PACK_VALUES).optional().describe('Limit results to the intended Audio workflow.'),
  withVoiceSample: z.boolean().optional().describe('Only show available variants accepting a voice_sample.'),
  voiceJobId: z.string().trim().min(1).max(256).optional().describe('Recover voice settings from an owned completed Audio generation for a new line.'),
}).strict();

export function registerListAudioCapabilitiesTool(
  server: McpServer,
  principal: AgentPrincipal,
  services: MaxVideoAiMcpServices,
  profile: McpDistributionProfile = 'direct',
): void {
  if (!services.listAudioCapabilities) {
    throw new Error('list_audio_capabilities service is required when Audio publication is enabled.');
  }
  server.registerTool(
    'list_audio_capabilities',
    {
      title: 'List MaxVideoAI Audio capabilities',
      description:
        'Find available narration, voice references, music, songs, effects, ambience and video soundtrack settings. Start with mode=voice_only for speech, music_only for instrumental or song for sung lyrics. Economy can cost the same. Compare exact quotes. A scriptGuide reserves space for direction. For a new line with the same speaker, supply voiceJobId for the existing Audio job, or withVoiceSample=true for an authorized recording. Reuse the exact preset or original sample. Direction alone cannot preserve a speaker. Supply the actual target-language script. This does not translate, convert speech, dub video, lip-sync, quote, spend or generate.',
      inputSchema: listAudioCapabilitiesInputSchema,
      ...(profile === 'openai-directory' ? { outputSchema: withToolErrorOutput(listAudioCapabilitiesOutputSchema) } : {}),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async (input) => runAgentTool(async () => {
      const catalog = await services.listAudioCapabilities!(principal);
      const reuse = input.voiceJobId && services.readOwnedVoiceSettings
        ? await services.readOwnedVoiceSettings(principal, input.voiceJobId) : undefined;
      // A saved recording determines its speaker, even if the caller only knows the take ID.
      const withSample = input.withVoiceSample || reuse?.identity === 'original_sample';
      // Enrich discovery only. Never change the revision used to confirm saved quotes.
      const modes = catalog.modes.filter(mode => !input.mode || mode.mode === input.mode).map(mode => {
        const choices = input.voiceJobId ? null : audioDiscoveryChoices(mode, withSample);
        return {
          ...mode,
          ...(choices?.suggestions.length ? { suggestions: choices.suggestions } : {}),
          variants: (choices?.variants ?? mode.variants).filter(v => !withSample || (v.available && v.voiceSample === 'optional')).map(variant => {
            const controls = projectAudioVariantSettings(mode.mode, variant, withSample);
            const scriptGuide = controls.find(field => field.key === 'script')?.scriptGuide;
            const omit = variant.settings.voiceModel === 'qwen3-1.7b' ? ['qwenVoice'] : ['seedAudioVoice','voiceGender'];
            const withoutSource = mode.duration.source === 'requested_or_source_video';
            const settingsGuide = {
              required: controls.filter(field => field.required && !(withoutSource && field.key === 'durationSec')).map(field => field.key),
              optional: controls.filter(field => !field.required).map(field => field.key),
              ...(withoutSource ? { requiredWithoutSource: ['durationSec'] } : {}),
            };
            return { ...variant, settingsGuide, ...(scriptGuide ? { scriptGuide } : {}),
              ...(variant.voiceSample === 'optional' ? { sampleGuide: variant.settings.voiceModel === 'qwen3-1.7b'
                ? { operation: 'encode_then_synthesize', extraModel: AUDIO_QWEN_CLONE, omit, billing: 'Both stages included in one quote.' }
                : { operation: 'reference_guided_synthesis', omit } } : {}),
              ...(variant.settings.soundModel === 'ace-step' ? { durationGuide: '5–184 seconds. Use genre tags as the prompt and put sung words in lyrics.' } : {}),
              ...(variant.settings.soundModel === 'stable-audio-3-small-sfx' && mode.mode === 'ambience_only' ? { durationGuide: '3–120 seconds.' } : {}),
              ...(variant.settings.soundModel === 'minimax-music-3' ? { durationGuide: '3–184 seconds maximum. Put section tags on separate lines.' } : {}),
            };
          }),
        };
      }).filter(mode => mode.variants.length);
      if (input.voiceJobId && (!reuse || !modes.some(m => m.variants.some(v => v.available && v.settings.voiceModel === reuse.settings.voiceModel)))) {
        throw new AgentApiError('ENGINE_UNAVAILABLE', 'The original voice is unavailable for this selection. Do not substitute a different voice.');
      }
      // A video mix has its own encoder. Keep the speaker and the original saved audio settings intact.
      const effectiveReuse = input.mode === 'cinematic_voice' && reuse?.settings.voiceBitrateKbps !== undefined
        ? { ...reuse, settings: Object.fromEntries(Object.entries(reuse.settings).filter(([key]) => key !== 'voiceBitrateKbps')) }
        : reuse;
      return { ...catalog, modes, ...(effectiveReuse ? { reuse: effectiveReuse } : {}),
        ...(modes.some(m => m.variants.some(v => v.voiceSample === 'optional')) ? {
          voiceSampleGuide: 'One authorized speaker per request. Use a clean owned MP3 or WAV, 2–30 seconds, up to 10 MB. Keep separate speakers in separate takes. Reuse the original recording for each line. Similarity is not guaranteed.',
        } : {}) };
    }),
  );
}
