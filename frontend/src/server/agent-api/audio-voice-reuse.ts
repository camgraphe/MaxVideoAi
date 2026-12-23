import { readOwnedVoiceRecord } from '@/server/audio/owned-voice-record';
import { query, type QueryExecutor } from '@/lib/db';
import { isAudioVoiceModel, isElevenVoice, isMinimaxVoice, acceptsVoiceSample } from '@/lib/audio-generation';
import { audioGenerationSettingsSchema } from './audio-normalization';
import { AgentApiError } from './errors';
import type { AgentPrincipal } from './principal';

/** Read the original voice recipe only. Never return the old script, media URLs or provider identifiers. */
export async function readOwnedVoiceSettings(principal: AgentPrincipal, jobId: string, executor: QueryExecutor = { query }) {
  if (principal.authMethod !== 'oauth' || !principal.userId || !principal.clientId) throw new AgentApiError('AUTH_REQUIRED', 'Connect MaxVideoAI.');
  const record = await readOwnedVoiceRecord(principal.userId, jobId, executor);
  const s = record?.settings;
  const asset = record?.asset;
  if (!s || !isAudioVoiceModel(s.voiceModel)) throw new AgentApiError('REFERENCE_NOT_FOUND', 'No reusable voice was found for this Audio job.');
  const sample = s.voiceMode === 'clone' || Boolean((s.refs as {voiceSampleUrl?: unknown} | null)?.voiceSampleUrl);
  if (sample && (!asset || !acceptsVoiceSample(s.voiceModel))) throw new AgentApiError('REFERENCE_INVALID', 'The original sample is unavailable. Select an authorized voice sample.');
  const controls = ['seedAudioSpeed', 'seedAudioVolume', 'seedAudioPitch'];
  const keys = isElevenVoice(s.voiceModel) ? ['elevenVoiceId','elevenStability','elevenSimilarityBoost']
    : isMinimaxVoice(s.voiceModel) ? ['minimaxVoiceId', ...controls]
    : s.voiceModel === 'qwen3-1.7b' ? sample ? [] : ['qwenVoice']
    : [...controls, 'voiceProfile','voiceDelivery','seedAudioOutputFormat','seedAudioSampleRate',
      ...(s.voiceModel === 'seed-1.5' && !sample ? ['voiceGender'] : []),
      ...(s.voiceModel === 'seed' && !sample ? ['seedAudioVoice'] : [])];
  if (s.pack === 'voice_only' && (isElevenVoice(s.voiceModel) || isMinimaxVoice(s.voiceModel))) keys.push('voiceBitrateKbps');
  const parsed = audioGenerationSettingsSchema.safeParse(Object.fromEntries(['voiceModel','language',...keys]
    .filter(key => s[key] != null).map(key => [key, s[key]])));
  if (!parsed.success || (!sample && keys[0]?.endsWith('Id') && !s[keys[0]]) || (!sample && s.voiceModel === 'qwen3-1.7b' && !s.qwenVoice))
    throw new AgentApiError('REFERENCE_INVALID', 'The saved voice settings are no longer supported.');
  return { settings: parsed.data, references: sample && asset ? [{role: 'voice_sample', asset}] : [],
    identity: sample ? 'original_sample' : s.voiceModel === 'seed-1.5' || (s.voiceModel === 'seed' && (!s.seedAudioVoice || s.seedAudioVoice === 'default'))
      ? 'direction_only' : 'preset' };
}
