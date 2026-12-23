import { AUDIO_SOUND_ROUTES, type AudioMood, type AudioIntensity } from '@/lib/audio-generation';
import { buildInstrumentalPrompt } from './prompts';
import { extractLyriaAudioDataUrl } from './lyria-output';
import type { AudioProviderResult } from './types';

type Environment = Readonly<Record<string, string | undefined>>;
export type Lyria4Dependencies = { env?: Environment; fetchFn?: typeof fetch };

/** A dedicated paid Gemini project is opt-in. Studio chat credentials do not enable music. */
export function isLyria4Configured(env: Environment = process.env) {
  return Boolean(env.GOOGLE_LYRIA_API_KEY?.trim());
}

/** The model supports more operations. This route accepts text for one instrumental only. */
export async function generateLyria4Instrumental(input: {
  durationSec: number; mood: AudioMood; intensity: AudioIntensity; musicBpm?: number | null; prompt?: string | null;
}, deps: Lyria4Dependencies = {}): Promise<AudioProviderResult> {
  const key = (deps.env ?? process.env).GOOGLE_LYRIA_API_KEY?.trim();
  if (!key) throw new Error('Google Lyria 4 is unavailable.');
  const route = AUDIO_SOUND_ROUTES['lyria-4'];
  // Lyria 4 starts around 45 s. The music mixer retains the user's requested edit length.
  const brief = buildInstrumentalPrompt({ ...input, durationSec: Math.max(input.durationSec,45) });
  const direction = input.durationSec < 45
    ? brief + ' Give the first ' + input.durationSec + ' seconds a complete musical phrase with a clear ending before the cut.'
    : brief;
  const response = await (deps.fetchFn ?? fetch)('https://generativelanguage.googleapis.com/v1beta/interactions', {
    method: 'POST',
    redirect: 'error',
    headers: { 'x-goog-api-key': key, 'Api-Revision': '2026-05-20', 'Content-Type': 'application/json' },
    body: JSON.stringify({ model:route.model, input:direction, store:false }),
    signal: AbortSignal.timeout(300_000),
  });
  if (!response.ok) throw new Error('Google Lyria 4 request failed (' + response.status + ').');
  const json: unknown = await response.json().catch(() => null);
  const record = json && typeof json === 'object' && !Array.isArray(json) ? json as Record<string,unknown> : null;
  const url = extractLyriaAudioDataUrl(json);
  if (!url || record?.status !== 'completed' || (record.model && record.model !== route.model)) {
    throw new Error('Google Lyria 4 did not return the requested recording.');
  }
  return {
    url, providerKey:route.key, providerLabel:route.label, model:route.model,
    requestId:typeof record.id === 'string' ? record.id : null,
  };
}
