import type { AudioGenerateRequestBody } from '@/lib/audio-generation';
import { assertAudioProviderConfigured, prepareAudioRun, priceMeasuredAudio } from './prepare-audio';
import { validateAudioGenerateRequest } from './audio-generate-validation';

type Run = Awaited<ReturnType<typeof prepareAudioRun>>;

/** The comparison is display-only. The selected request must acquire its own fresh approval key.
 * It cannot introduce media, probe a second source or prevent the first quote from being used. */
export async function compareAudioQuote(run: Run, other: AudioGenerateRequestBody, owner: string,
  pricingPolicy?: NonNullable<Parameters<typeof prepareAudioRun>[2]>['pricingPolicy'], env = process.env) {
  try {
    const current = run.normalized;
    const candidate = validateAudioGenerateRequest(other);
    if (candidate.sourceJobId || candidate.sourceVideoUrl || run.sourceVideoUrl || current.pack !== candidate.pack
      || current.voiceSampleUrl !== candidate.voiceSampleUrl || current.durationSec !== candidate.durationSec
      || current.script !== candidate.script || current.prompt !== candidate.prompt || current.lyrics !== candidate.lyrics
      || current.elevenVoiceId !== candidate.elevenVoiceId || current.minimaxVoiceId !== candidate.minimaxVoiceId) return null;
    assertAudioProviderConfigured(candidate,env);
    const comparison = await prepareAudioRun(other,owner,{
      pricingPolicy,
      inspectVoiceSample: async url => {
        if (!run.voiceSampleSeconds || current.voiceSampleUrl !== url) throw new Error('Unmeasured sample');
        return run.voiceSampleSeconds;
      },
    });
    if (comparison.inputKey === run.inputKey || comparison.durationSec !== run.durationSec) return null;
    const {totalCents,currency} = comparison.pricingSnapshot;
    return { totalCents, currency };
  } catch {
    return null;
  }
}

/** Toggle only the video effects model on the validated quote. A browser cannot substitute a video. */
export async function compareSoundtrackQuote(run: Run,
  pricingPolicy?: NonNullable<Parameters<typeof prepareAudioRun>[2]>['pricingPolicy'], env = process.env) {
  if (!run.packConfig.requiresVideo) return null;
  try {
    const alternative = { ...run.normalized,
      soundModel: run.normalized.soundModel === 'mirelo-2.1' ? undefined : 'mirelo-2.1' as const };
    assertAudioProviderConfigured(alternative, env);
    const { totalCents, currency } = await priceMeasuredAudio(alternative, run.durationSec, run.voiceSampleSeconds, pricingPolicy);
    return { totalCents, currency };
  } catch { return null; }
}
