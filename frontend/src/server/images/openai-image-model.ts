import { isGptImage25EngineId } from '@/lib/image/gptImage2';
import { isGptImage26EngineId } from '@/lib/image/gptImage26';
import type { EngineCaps } from '@/types/engines';

/** Match both identities. A provider label alone never authorizes an arbitrary model. */
export function directOpenAIImageModel(engine: Pick<EngineCaps, 'id' | 'providerMeta'>): string | null {
  if (engine.providerMeta?.provider !== 'openai_images') return null;
  const expected = isGptImage25EngineId(engine.id) ? engine.id.replace('2-5', '2.5')
    : isGptImage26EngineId(engine.id) ? engine.id.replace('2-6', '2.6') : null;
  return expected && expected === engine.providerMeta.modelSlug ? expected : null;
}
