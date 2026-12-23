import { query, type QueryExecutor } from '@/lib/db';
import { isAudioVoiceModel, isElevenVoice, isMinimaxVoice, acceptsVoiceSample } from '@/lib/audio-generation';
import { audioGenerationSettingsSchema } from './audio-normalization';
import { AgentApiError } from './errors';
import type { AgentPrincipal } from './principal';

type Row = { settings_snapshot: Record<string, unknown>; sample_id: string | null; sample_job: string | null; sample_output: string | null };

/** Read the original voice recipe only. Never return the old script, media URLs or provider identifiers. */
export async function readOwnedVoiceSettings(principal: AgentPrincipal, jobId: string, executor: QueryExecutor = { query }) {
  if (principal.authMethod !== 'oauth' || !principal.userId || !principal.clientId) throw new AgentApiError('AUTH_REQUIRED', 'Connect MaxVideoAI.');
  const [row] = await executor.query<Row>(`
    SELECT j.settings_snapshot, output.job_id AS sample_job, output.id AS sample_output,
      (SELECT a.public_id FROM media_assets a
       WHERE a.user_id = $1 AND a.kind = 'audio' AND a.status = 'ready' AND a.deleted_at IS NULL
         AND a.url = j.settings_snapshot #>> '{refs,voiceSampleUrl}'
         AND (a.source_job_id IS NULL OR EXISTS (SELECT 1 FROM app_jobs src WHERE src.job_id = a.source_job_id
           AND src.user_id = $1 AND src.status = 'completed' AND src.hidden IS NOT TRUE))
       ORDER BY a.public_id LIMIT 1) AS sample_id
    FROM app_jobs j
    LEFT JOIN LATERAL (
      SELECT o.id, o.job_id FROM job_outputs o JOIN app_jobs source ON source.job_id = o.job_id
      WHERE o.user_id = $1 AND source.user_id = $1 AND o.kind = 'audio' AND o.status = 'ready'
        AND source.status = 'completed' AND source.hidden IS NOT TRUE
        AND COALESCE(o.storage_url, o.url) = j.settings_snapshot #>> '{refs,voiceSampleUrl}'
        AND NOT EXISTS (SELECT 1 FROM media_assets blocked WHERE blocked.user_id = $1
          AND blocked.url = COALESCE(o.storage_url, o.url) AND blocked.deleted_at IS NOT NULL)
      ORDER BY o.id LIMIT 1
    ) output ON TRUE
    WHERE j.user_id = $1 AND j.job_id = $2 AND j.surface = 'audio'
      AND j.hidden IS NOT TRUE AND j.status = 'completed'
      AND j.settings_snapshot->>'pack' IN ('voice_only','cinematic_voice') LIMIT 1`, [principal.userId, jobId]);
  const s = row?.settings_snapshot;
  if (!s || !isAudioVoiceModel(s.voiceModel)) throw new AgentApiError('REFERENCE_NOT_FOUND', 'No reusable voice was found for this Audio job.');
  const sample = s.voiceMode === 'clone' || Boolean((s.refs as {voiceSampleUrl?: unknown} | null)?.voiceSampleUrl);
  const asset = row.sample_id ? { type: 'asset', kind: 'audio', assetId: row.sample_id }
    : row.sample_job && row.sample_output ? { type: 'job-output', kind: 'audio', jobId: row.sample_job, outputId: row.sample_output } : null;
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
