import { getBaseEngineIncludingHidden } from '@/lib/engines';
import { resolveTrustedPaidGenerateRouteContext } from '@/app/api/generate/_lib/route-context';
import type { VideoProviderKey } from '@/server/video-providers/types';
import { isKlingDirectV3Funded } from '@/server/video-providers/router';
import { klingV4VideoRouterEnabled } from '@/server/video-providers/videorouter/kling-v4';
import { minimaxH3VideoRouterEnabled } from '@/server/video-providers/videorouter/minimax-h3';
import { h3MaxSandBaseEnabled } from '@/server/video-providers/videorouter/minimax-h3-max';
import type { Mode } from '@/types/engines';

// The map shows installed paths for these engine/mode examples. Configured paths use the paid entry point’s resolver.
const EXAMPLES: ReadonlyArray<[VideoProviderKey, string, Mode]> = [
  ['fal', 'minimax-h3', 'ref2v'],
  ['videorouter', 'minimax-h3-max', 'ref2v'],
  ['alibaba_model_studio', 'wan-3-prime', 't2v'],
  ['videorouter', 'wan-3', 'ref2v'],
  ['videorouter', 'kling-v4', 'ref2v'],
  ['byteplus_modelark', 'seedance-2-5', 'ref2v'],
  ['kling_direct', 'kling-o3-pro', 'ref2v'],
  ['luma_agents_direct', 'luma-ray-3-2', 't2v'],
  ['google_vertex_veo_direct', 'veo-3-1', 't2v'],
  ['google_vertex_omni_direct', 'gemini-omni-flash', 't2v'],
];
export function installedRoutes() {
  return EXAMPLES.map(([provider, engineId, mode]) => {
    const engine = getBaseEngineIncludingHidden(engineId);
    const result =
      engine && resolveTrustedPaidGenerateRouteContext({ engine, body: {}, mode, jobId: 'routing-preview' });
    const wan = engineId === 'wan-3' || engineId === 'wan-3-prime';
    const max = engineId === 'minimax-h3-max';
    const sandbase = engineId === 'kling-v4' || max;
    const h3 = engineId === 'minimax-h3';
    const installedTargets = wan ? ['videorouter', 'alibaba_model_studio', 'fal']
      : sandbase || h3 ? ['videorouter', 'fal'] : [provider];
    const profile = max ? 'SandBase · 768p Balanced references' : h3 ? 'WaveSpeed · native audio' : sandbase ? 'SandBase · native audio' : wan ? 'BotSmart' : '';
    const targets: string[] = [];
    if (result?.ok) {
      const { providerRoutingPlan: plan, providerKey } = result.context;
      if (plan.kind === 'alibaba_model_studio_primary' && plan.purchaseCanary === 'with-videorouter' ||
          plan.kind === 'fal_only' && (engineId === 'kling-v4' && klingV4VideoRouterEnabled() ||
            max && h3MaxSandBaseEnabled() || h3 && minimaxH3VideoRouterEnabled())) targets.push('videorouter');
      targets.push(providerKey);
      if ('fallbackEnabled' in plan && plan.fallbackEnabled && providerKey !== 'fal') targets.push('fal');
    }
    const standbyReason = provider === 'kling_direct' && !isKlingDirectV3Funded()
      ? 'Kling 3 API pack declared out of funds'
      : null;
    return { provider, engineId, label: engine?.label ?? engineId, mode, profile, targets, installedTargets, standbyReason };
  });
}
export type InstalledRoute = ReturnType<typeof installedRoutes>[number];
