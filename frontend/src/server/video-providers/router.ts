import { MAGI_2_ID, isMagi2Mode } from '@/lib/magi-2';
import { videoOperationEndpoint } from '@/lib/video-operation';
import type { Mode } from '@/types/engines';
import { isAlibabaDirectEngine, isAlibabaDirectModeSupported, isAlibabaFalFallbackCompatible } from './alibaba-model-studio/model-map';
import { isGoogleVertexOmniEngine, isGoogleVertexOmniModeSupported } from './google-vertex-omni/model-map';
import { isGoogleVertexVeoEngine, isGoogleVertexVeoModeSupported } from './google-vertex-veo/model-map';
import { isKlingDirectEngine, isKlingDirectModeSupported } from './kling-direct/model-map';
import {
  isLumaAgentsVideoEngine,
  isLumaAgentsVideoModeSupported,
} from './luma-agents/model-map';

export type VideoProviderRoutingEnv = Readonly<Partial<Record<
  | 'KLING_DIRECT_ENABLED'
  | 'KLING_DIRECT_V3_FUNDED'
  | 'ALIBABA_MODEL_STUDIO_ENABLED'
  | 'ALIBABA_MODEL_STUDIO_PUBLIC_ROUTING_ENABLED'
  | 'ALIBABA_MODEL_STUDIO_ADMIN_ONLY'
  | 'ALIBABA_MODEL_STUDIO_FALLBACK_TO_FAL_ENABLED'
  | 'KLING_DIRECT_PUBLIC_ROUTING_ENABLED'
  | 'KLING_DIRECT_FALLBACK_TO_FAL_ENABLED'
  | 'KLING_DIRECT_FALLBACK_ON_CREDITS_DEPLETED_ENABLED'
  | 'KLING_DIRECT_ELEMENT_REGISTRATION_ENABLED'
  | 'KLING_DIRECT_ADMIN_ONLY'
  | 'LUMA_AGENTS_ENABLED'
  | 'LUMA_AGENTS_PUBLIC_ROUTING_ENABLED'
  | 'LUMA_AGENTS_ADMIN_ONLY'
  | 'LUMA_AGENTS_FALLBACK_TO_FAL_ENABLED'
  | 'LUMA_AGENTS_ADVANCED_DIRECT_ONLY_ENABLED'
  | 'LUMA_AGENTS_VIDEO_DIRECT_ENABLED'
  | 'GOOGLE_VERTEX_VEO_ENABLED'
  | 'GOOGLE_VERTEX_VEO_PUBLIC_ROUTING_ENABLED'
  | 'GOOGLE_VERTEX_VEO_PUBLIC_EXTEND_ROUTING_ENABLED'
  | 'GOOGLE_VERTEX_VEO_INPUT_GCS_URI'
  | 'GOOGLE_VERTEX_VEO_ADMIN_ONLY'
  | 'GOOGLE_VERTEX_OMNI_ENABLED'
  | 'GOOGLE_VERTEX_OMNI_PUBLIC_ROUTING_ENABLED'
  | 'GOOGLE_VERTEX_OMNI_ADMIN_ONLY'
  | 'SAND_API_KEY'
  | 'SAND_AI_ENABLED',
  string | undefined
>>>;

export type WanPurchaseCanary = 'alibaba-fal' | 'with-apimart' | 'with-videorouter';

export function isWanPilotEnvironment(): boolean {
  return process.env.VERCEL_ENV === 'preview' || (!process.env.VERCEL_ENV && process.env.NODE_ENV !== 'production');
}

export function configuredWanPurchaseCanary(engineId: string, isAdmin = true): WanPurchaseCanary | undefined {
  const audience = engineId === 'wan-3' ? process.env.WAN_STANDARD_VIDEOROUTER_CANARY : process.env.WAN_PRIME_VIDEOROUTER_CANARY;
  if ((engineId === 'wan-3-prime' || engineId === 'wan-3') && process.env.VIDEOROUTER_API_KEY?.trim() &&
      (audience === 'public' || (isAdmin && audience === 'admin'))) return 'with-videorouter';
  if (!isAdmin) return;
  if (!isWanPilotEnvironment()) return;
  if (engineId === 'wan-3') {
    return process.env.WAN_STANDARD_EXISTING_PROVIDERS_ADMIN_CANARY === '1' ? 'alibaba-fal' : undefined;
  }
  if (engineId !== 'wan-3-prime') return;
  if (process.env.WAN_PRIME_EXISTING_PROVIDERS_ADMIN_CANARY === '1') return 'alibaba-fal';
  if (process.env.APIMART_WAN_PRIME_ADMIN_CANARY === '1' && process.env.APIMART_API_KEY?.trim()) return 'with-apimart';
}

export type VideoProviderRoutingPlan =
  | {
      kind: 'fal_only';
      primaryProvider: 'fal';
      fallbackEnabled: false;
    }
  | {
      kind: 'alibaba_model_studio_primary';
      purchaseCanary?: WanPurchaseCanary;
      primaryProvider: 'alibaba_model_studio';
      fallbackProvider: 'fal';
      fallbackEnabled: boolean;
    }
  | {
      kind: 'alibaba_model_studio_unavailable';
      reason: 'direct_not_configured' | 'public_routing_disabled' | 'admin_only';
    }
  | {
      kind: 'kling_direct_primary';
      primaryProvider: 'kling_direct';
      fallbackProvider: 'fal';
      fallbackEnabled: boolean;
      fallbackOnCreditsDepletedEnabled: boolean;
      elementRegistrationEnabled: boolean;
    }
  | {
      kind: 'google_vertex_veo_primary';
      primaryProvider: 'google_vertex_veo_direct';
    }
  | {
      kind: 'google_vertex_omni_primary';
      primaryProvider: 'google_vertex_omni_direct';
    }
  | {
      kind: 'google_vertex_unavailable';
      reason: 'vertex_not_configured' | 'public_routing_disabled' | 'admin_only' | 'unsupported_mode';
    }
  | {
      kind: 'luma_agents_unavailable';
      reason: 'direct_not_configured' | 'public_routing_disabled' | 'admin_only';
    }
  | {
      kind: 'luma_agents_direct_primary';
      primaryProvider: 'luma_agents_direct';
      fallbackProvider: 'fal';
      fallbackEnabled: boolean;
      advancedDirectOnlyEnabled: boolean;
    }
  | { kind: 'sand_ai_primary'; primaryProvider: 'sand_ai_direct' }
  | { kind: 'sand_ai_unavailable' };

function flagEnabled(value: string | undefined): boolean {
  return ['1', 'true', 'yes', 'on'].includes((value ?? '').trim().toLowerCase());
}

function readEnv(
  env: VideoProviderRoutingEnv | undefined,
  key: keyof VideoProviderRoutingEnv,
): string | undefined {
  return env?.[key] ?? process.env[key];
}

/** Operator declaration for new V3/O3 purchases. Polling accepted jobs is independent. */
export function isKlingDirectV3Funded(env?: VideoProviderRoutingEnv): boolean {
  return flagEnabled((env ?? process.env).KLING_DIRECT_V3_FUNDED);
}

function isGcsUriConfigured(value: string | undefined): boolean {
  return /^gs:\/\/[^/]+(?:\/.*)?$/i.test((value ?? '').trim());
}

export function resolveVideoProviderRoutingPlan(params: {
  operation?: unknown;
  engineId: string;
  mode: Mode | string;
  isAdmin: boolean;
  env?: VideoProviderRoutingEnv;
}): VideoProviderRoutingPlan {
  const falOnly: VideoProviderRoutingPlan = { kind: 'fal_only', primaryProvider: 'fal', fallbackEnabled: false };
  if (params.engineId === MAGI_2_ID) {
    const ready = isMagi2Mode(params.mode) && !params.operation
      && flagEnabled(readEnv(params.env, 'SAND_AI_ENABLED'))
      && Boolean(readEnv(params.env, 'SAND_API_KEY')?.trim());
    return ready ? { kind: 'sand_ai_primary', primaryProvider: 'sand_ai_direct' } : { kind: 'sand_ai_unavailable' };
  }
  if (videoOperationEndpoint(params.engineId, params.mode, params.operation)) return falOnly;
  if (isAlibabaDirectEngine(params.engineId)) {
    if (!isAlibabaDirectModeSupported(params.engineId, params.mode)) return falOnly;
    const fallbackCompatible = isAlibabaFalFallbackCompatible(params.engineId, params.mode);
    if (!flagEnabled(readEnv(params.env, 'ALIBABA_MODEL_STUDIO_ENABLED'))) {
      return fallbackCompatible
        ? falOnly
        : { kind: 'alibaba_model_studio_unavailable', reason: 'direct_not_configured' };
    }

    const publicRoutingEnabled = flagEnabled(readEnv(params.env, 'ALIBABA_MODEL_STUDIO_PUBLIC_ROUTING_ENABLED'));
    const adminOnly = flagEnabled(readEnv(params.env, 'ALIBABA_MODEL_STUDIO_ADMIN_ONLY') ?? 'true');
    if (adminOnly && !params.isAdmin) {
      return fallbackCompatible
        ? falOnly
        : { kind: 'alibaba_model_studio_unavailable', reason: 'admin_only' };
    }
    if (!publicRoutingEnabled && !params.isAdmin) {
      return fallbackCompatible
        ? falOnly
        : { kind: 'alibaba_model_studio_unavailable', reason: 'public_routing_disabled' };
    }

    const canary = configuredWanPurchaseCanary(params.engineId, params.isAdmin);
    return {
      kind: 'alibaba_model_studio_primary',
      ...(canary ? { purchaseCanary: canary } : {}),
      primaryProvider: 'alibaba_model_studio',
      fallbackProvider: 'fal',
      fallbackEnabled:
        fallbackCompatible
        && flagEnabled(readEnv(params.env, 'ALIBABA_MODEL_STUDIO_FALLBACK_TO_FAL_ENABLED')),
    };
  }

  if (isGoogleVertexOmniEngine(params.engineId)) {
    if (!isGoogleVertexOmniModeSupported(params.engineId, params.mode)) {
      return { kind: 'google_vertex_unavailable', reason: 'unsupported_mode' };
    }
    if (!flagEnabled(readEnv(params.env, 'GOOGLE_VERTEX_OMNI_ENABLED'))) {
      return { kind: 'google_vertex_unavailable', reason: 'vertex_not_configured' };
    }

    const publicRoutingEnabled = flagEnabled(readEnv(params.env, 'GOOGLE_VERTEX_OMNI_PUBLIC_ROUTING_ENABLED'));
    const adminOnly = flagEnabled(readEnv(params.env, 'GOOGLE_VERTEX_OMNI_ADMIN_ONLY') ?? 'false');
    if (adminOnly && !params.isAdmin) return { kind: 'google_vertex_unavailable', reason: 'admin_only' };
    if (!publicRoutingEnabled && !params.isAdmin) {
      return { kind: 'google_vertex_unavailable', reason: 'public_routing_disabled' };
    }

    return {
      kind: 'google_vertex_omni_primary',
      primaryProvider: 'google_vertex_omni_direct',
    };
  }

  if (isGoogleVertexVeoEngine(params.engineId)) {
    if (!isGoogleVertexVeoModeSupported(params.engineId, params.mode)) {
      return { kind: 'google_vertex_unavailable', reason: 'unsupported_mode' };
    }
    if (!flagEnabled(readEnv(params.env, 'GOOGLE_VERTEX_VEO_ENABLED'))) {
      return { kind: 'google_vertex_unavailable', reason: 'vertex_not_configured' };
    }

    const publicRoutingEnabled = flagEnabled(readEnv(params.env, 'GOOGLE_VERTEX_VEO_PUBLIC_ROUTING_ENABLED'));
    const publicExtendRoutingEnabled = flagEnabled(
      readEnv(params.env, 'GOOGLE_VERTEX_VEO_PUBLIC_EXTEND_ROUTING_ENABLED')
    );
    const publicExtendInputStagingConfigured = isGcsUriConfigured(
      readEnv(params.env, 'GOOGLE_VERTEX_VEO_INPUT_GCS_URI')
    );
    const publicExtendRouteReady =
      params.mode === 'extend' && publicExtendRoutingEnabled && publicExtendInputStagingConfigured;
    const publicRoutingReadyForMode =
      params.mode === 'extend'
        ? (publicRoutingEnabled || publicExtendRoutingEnabled) && publicExtendInputStagingConfigured
        : publicRoutingEnabled;
    const adminOnly = flagEnabled(readEnv(params.env, 'GOOGLE_VERTEX_VEO_ADMIN_ONLY') ?? 'true');
    if (adminOnly && !params.isAdmin && !publicExtendRouteReady) {
      return { kind: 'google_vertex_unavailable', reason: 'admin_only' };
    }
    if (!publicRoutingReadyForMode && !params.isAdmin) {
      return { kind: 'google_vertex_unavailable', reason: 'public_routing_disabled' };
    }

    return {
      kind: 'google_vertex_veo_primary',
      primaryProvider: 'google_vertex_veo_direct',
    };
  }

  if (isKlingDirectEngine(params.engineId)) {
    if (!isKlingDirectModeSupported(params.engineId, params.mode)) return falOnly;
    if (!isKlingDirectV3Funded(params.env) || !flagEnabled(readEnv(params.env, 'KLING_DIRECT_ENABLED'))) return falOnly;

    const publicRoutingEnabled = flagEnabled(readEnv(params.env, 'KLING_DIRECT_PUBLIC_ROUTING_ENABLED'));
    const adminOnly = flagEnabled(readEnv(params.env, 'KLING_DIRECT_ADMIN_ONLY') ?? 'true');
    if (adminOnly && !params.isAdmin) return falOnly;
    if (!publicRoutingEnabled && !params.isAdmin) return falOnly;

    return {
      kind: 'kling_direct_primary',
      primaryProvider: 'kling_direct',
      fallbackProvider: 'fal',
      fallbackEnabled: flagEnabled(readEnv(params.env, 'KLING_DIRECT_FALLBACK_TO_FAL_ENABLED')),
      fallbackOnCreditsDepletedEnabled: flagEnabled(
        readEnv(params.env, 'KLING_DIRECT_FALLBACK_ON_CREDITS_DEPLETED_ENABLED')
      ),
      elementRegistrationEnabled: flagEnabled(readEnv(params.env, 'KLING_DIRECT_ELEMENT_REGISTRATION_ENABLED')),
    };
  }

  if (isLumaAgentsVideoEngine(params.engineId)) {
    const unavailable = (reason: 'direct_not_configured' | 'public_routing_disabled' | 'admin_only'): VideoProviderRoutingPlan =>
      params.mode === 'v2v' || params.mode === 'reframe' || params.mode === 'extend'
        ? { kind: 'luma_agents_unavailable', reason }
        : falOnly;
    const advancedDirectOnlyEnabled = flagEnabled(
      readEnv(params.env, 'LUMA_AGENTS_ADVANCED_DIRECT_ONLY_ENABLED')
    );
    if (!isLumaAgentsVideoModeSupported(params.mode)) {
      return falOnly;
    }
    if (!flagEnabled(readEnv(params.env, 'LUMA_AGENTS_ENABLED'))) return unavailable('direct_not_configured');
    if (!flagEnabled(readEnv(params.env, 'LUMA_AGENTS_VIDEO_DIRECT_ENABLED'))) return unavailable('direct_not_configured');

    const publicRoutingEnabled = flagEnabled(readEnv(params.env, 'LUMA_AGENTS_PUBLIC_ROUTING_ENABLED'));
    const adminOnly = flagEnabled(readEnv(params.env, 'LUMA_AGENTS_ADMIN_ONLY') ?? 'true');
    if (adminOnly && !params.isAdmin) return unavailable('admin_only');
    if (!publicRoutingEnabled && !params.isAdmin) return unavailable('public_routing_disabled');

    return {
      kind: 'luma_agents_direct_primary',
      primaryProvider: 'luma_agents_direct',
      fallbackProvider: 'fal',
      fallbackEnabled:
        (params.mode === 't2v' || params.mode === 'i2v') &&
        flagEnabled(readEnv(params.env, 'LUMA_AGENTS_FALLBACK_TO_FAL_ENABLED')),
      advancedDirectOnlyEnabled,
    };
  }

  return falOnly;
}

export function shouldRouteKlingDirectSourceElementsToFal(params: {
  providerRoutingPlan: VideoProviderRoutingPlan;
  elementCount: number;
}): boolean {
  return (
    params.providerRoutingPlan.kind === 'kling_direct_primary' &&
    params.elementCount > 0 &&
    !params.providerRoutingPlan.elementRegistrationEnabled
  );
}
