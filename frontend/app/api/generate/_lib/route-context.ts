import { isStorageConfigured } from '@/server/storage';
import { isSeedance25EngineId } from '@/lib/seedance-model-variants';
import { resolveVideoOperationEngine } from '@/lib/video-operation';
import { isArchivedGenerationModel } from '@/lib/model-generation-policy';
import { isKlingV4ReleaseBlocked } from '@/server/video-generation/kling-v4-release-policy';
import { randomUUID } from 'crypto';
import type { NextRequest } from 'next/server';
import { isDatabaseConfigured } from '@/lib/db';
import { getBaseEngineIncludingHidden } from '@/lib/engines';
import { ensureBillingSchema } from '@/lib/schema';
import { AdminAuthError, requireAdmin } from '@/server/admin';
import { getConfiguredEngine, getConfiguredEngineIncludingHidden } from '@/server/engines';
import {
  BYTEPLUS_MODELARK_PROVIDER,
  BytePlusModelArkError,
  assertBytePlusSeedanceSubmissionEnabled,
  assertBytePlusTransportConfigured,
  getBytePlusArkConfig,
  getBytePlusSeedanceAllowedModes,
  isBytePlusModelArkEnabled,
  isBytePlusSeedanceAdminOnly,
  isBytePlusSeedanceHiddenEngine,
  resolveBytePlusSeedanceModelId,
  resolveBytePlusSeedanceRouteProfile,
  shouldRouteSeedanceEngineToBytePlus,
  type BytePlusSeedanceProfile,
} from '@/server/video-providers/byteplus-modelark';
import { requiresBytePlusSeedanceEarlyGate } from '@/server/video-providers/byteplus-modelark-profile-policy';
import {
  isKlingDirectV3Funded,
  resolveVideoProviderRoutingPlan,
  shouldRouteKlingDirectSourceElementsToFal,
  type VideoProviderRoutingEnv,
  type VideoProviderRoutingPlan,
} from '@/server/video-providers/router';
import { isGoogleVertexOmniEngine } from '@/server/video-providers/google-vertex-omni/model-map';
import { isAlibabaDirectEngine } from '@/server/video-providers/alibaba-model-studio/model-map';
import { isGoogleVertexVeoEngine } from '@/server/video-providers/google-vertex-veo/model-map';
import { requiresKlingDirectControls } from '@/server/video-providers/kling-direct/capabilities';
import { isKlingDirectEngine } from '@/server/video-providers/kling-direct/model-map';
import { isLumaAgentsVideoEngine } from '@/server/video-providers/luma-agents/model-map';
import { isMinimaxH3MaxEngineId, isMinimaxH3MaxRuntimeModeAvailable } from '@/lib/minimax-h3-max';
import type { EngineCaps, Mode } from '@/types/engines';
import type { PaymentMode } from './initial-video-job';
import { isVideoMode } from './request-options';
import {
  getPrivateRuntimeEngineById,
  isPrivateRuntimeEngineId,
} from '@/server/video-generation/private-engine-registry';
import {
  resolveLaunchCanaryRequestContext,
  type LaunchCanaryRequestContext,
} from '@/server/model-launch-canary-request';
import { resolveAgentGenerationModeExecutability } from '@/server/agent-runtime/model-executability';
import { validateRuntimeRequestSettings } from './runtime-schema-options';
import { resolveRuntimeResolutionPolicy } from '@/server/video-generation/runtime-resolution';
import type { PreparedSeedanceWorkflow } from '@/server/seedance-workflow-request';

export type GenerateRouteContext = {
  engine: EngineCaps;
  isBytePlusV1a: boolean;
  jobId: string;
  mode: Mode;
  payment: { mode?: PaymentMode; paymentIntentId?: string | null };
  providerKey: string;
  providerRoutingPlan: VideoProviderRoutingPlan;
};

export type GenerateRouteContextResult =
  | { ok: true; context: GenerateRouteContext }
  | { ok: false; status: number; body: Record<string, unknown> };

type GenerateRouteContextBoundaries = {
  ensureBillingSchema: typeof ensureBillingSchema;
  getConfiguredEngine: typeof getConfiguredEngine;
  getConfiguredEngineIncludingHidden: typeof getConfiguredEngineIncludingHidden;
  isDatabaseConfigured: typeof isDatabaseConfigured;
  requireAdmin: typeof requireAdmin;
  resolveLaunchCanaryRequestContext: typeof resolveLaunchCanaryRequestContext;
};

const defaultGenerateRouteContextBoundaries: GenerateRouteContextBoundaries = {
  ensureBillingSchema,
  getConfiguredEngine,
  getConfiguredEngineIncludingHidden,
  isDatabaseConfigured,
  requireAdmin,
  resolveLaunchCanaryRequestContext,
};

function resolveGenerateProviderPlan(params: {
  engineId: string;
  mode: Mode;
  body: Record<string, unknown>;
  isBytePlusV1a: boolean;
  isAdmin: boolean;
  env?: VideoProviderRoutingEnv;
}): { ok: true; providerRoutingPlan: VideoProviderRoutingPlan } | Extract<GenerateRouteContextResult, { ok: false }> {
  const { body, engineId, mode, isAdmin, env } = params;
  const falOnly = { kind: 'fal_only', primaryProvider: 'fal', fallbackEnabled: false } as const;
  let providerRoutingPlan = params.isBytePlusV1a ? falOnly
    : resolveVideoProviderRoutingPlan({ engineId, mode, operation: body.operation, isAdmin, env });
  if (providerRoutingPlan.kind === 'sand_ai_primary' && !isStorageConfigured()) {
    return { ok: false, status: 503, body: { ok: false, error: 'Engine unavailable' } };
  }
  if (shouldRouteKlingDirectSourceElementsToFal({
    providerRoutingPlan,
    elementCount: Array.isArray(body.elements) ? body.elements.length : 0,
  })) providerRoutingPlan = falOnly;
  if (providerRoutingPlan.kind === 'fal_only' && isKlingDirectEngine(engineId)
    && requiresKlingDirectControls(body.extraInputValues)) {
    return { ok: false, status: 503, body: {
      ok: false,
      error: 'KLING_DIRECT_CONTROLS_UNAVAILABLE',
      message: 'The selected controls are currently unavailable. Remove them to generate this video.',
    } };
  }
  return { ok: true, providerRoutingPlan };
}

export function resolveTrustedPaidGenerateRouteContext(params: {
  body: Record<string, unknown>;
  engine: EngineCaps;
  jobId: string;
  mode: Mode;
  providerEnv?: VideoProviderRoutingEnv;
  seedanceWorkflow?: PreparedSeedanceWorkflow;
}): GenerateRouteContextResult {
  const { body, jobId, mode, providerEnv } = params;
  let engine = params.engine;
  try { engine = resolveVideoOperationEngine(engine, mode, body.operation); }
  catch { return { ok: false, status: 400, body: { ok: false, error: 'Invalid operation' } }; }
  if (isKlingV4ReleaseBlocked(engine.id)) {
    return { ok: false, status: 503, body: { ok: false, error: 'KLING_V4_NOT_QUALIFIED' } };
  }
  if (isArchivedGenerationModel(engine.id)) {
    return { ok: false, status: 410, body: { ok: false, error: 'ENGINE_RETIRED' } };
  }
  if (isMinimaxH3MaxEngineId(engine.id) && !isMinimaxH3MaxRuntimeModeAvailable(mode)) {
    return { ok: false, status: 503, body: { ok: false, error: 'Engine unavailable' } };
  }
  let bytePlusProfile: BytePlusSeedanceProfile | null;

  try {
    bytePlusProfile = resolveBytePlusSeedanceRouteProfile(
      engine.id,
      engine.providerMeta?.provider
    );
    if (bytePlusProfile) {
      if (isBytePlusSeedanceAdminOnly(engine.id)) {
        return { ok: false, status: 400, body: { ok: false, error: 'Engine unavailable' } };
      }
      assertBytePlusSeedanceSubmissionEnabled(engine.id);
      resolveBytePlusSeedanceModelId(engine.id, getBytePlusArkConfig());
      assertBytePlusTransportConfigured(engine.id, params.seedanceWorkflow && engine.id === 'seedance-2-5' ? 't2v' : mode);
    }
  } catch (error) {
    if (error instanceof BytePlusModelArkError) {
      const unavailable = error.code === 'BYTEPLUS_ENGINE_DISABLED';
      return {
        ok: false,
        status: unavailable ? 404 : error.code === 'BYTEPLUS_ENGINE_PROFILE_MISSING' ? 400 : 503,
        body: {
          ok: false,
          error: unavailable ? 'Engine unavailable' : error.code ?? 'BYTEPLUS_PROFILE_PREFLIGHT_FAILED',
        },
      };
    }
    throw error;
  }

  const isBytePlusV1a = bytePlusProfile !== null;
  if (
    (isBytePlusV1a && !isBytePlusModelArkEnabled())
    || (isBytePlusV1a && !getBytePlusSeedanceAllowedModes(engine.id).includes(mode))
  ) {
    return { ok: false, status: 400, body: { ok: false, error: 'Engine unavailable' } };
  }

  const routing = resolveGenerateProviderPlan({ engineId: engine.id, mode, body, isBytePlusV1a, isAdmin: false, env: providerEnv });
  if (!routing.ok) return routing;
  const { providerRoutingPlan } = routing;
  if (
    providerRoutingPlan.kind === 'google_vertex_unavailable'
    || providerRoutingPlan.kind === 'luma_agents_unavailable'
    || providerRoutingPlan.kind === 'alibaba_model_studio_unavailable'
    || providerRoutingPlan.kind === 'sand_ai_unavailable'
  ) {
    return { ok: false, status: 503, body: { ok: false,
      error: providerRoutingPlan.kind === 'luma_agents_unavailable' ? 'LUMA_MODE_UNAVAILABLE' : 'Engine unavailable',
      ...(providerRoutingPlan.kind === 'luma_agents_unavailable'
        ? { message: 'This video editing mode is currently unavailable. Choose another model.' } : {}),
    } };
  }

  return {
    ok: true,
    context: {
      engine,
      isBytePlusV1a,
      jobId,
      mode,
      payment: { mode: 'wallet' },
      providerKey: isBytePlusV1a ? BYTEPLUS_MODELARK_PROVIDER : providerRoutingPlan.primaryProvider,
      providerRoutingPlan,
    },
  };
}

export async function resolveGenerateRouteContext(params: {
  seedanceWorkflow?: PreparedSeedanceWorkflow;
  boundaryOverrides?: Partial<GenerateRouteContextBoundaries>;
  body: Record<string, unknown>;
  req: NextRequest;
}): Promise<GenerateRouteContextResult> {
  const { body, req } = params;
  const boundaries = {
    ...defaultGenerateRouteContextBoundaries,
    ...params.boundaryOverrides,
  };
  const requestedEngineId = String(body.engineId || '');
  if (isKlingV4ReleaseBlocked(requestedEngineId)) {
    return { ok: false, status: 503, body: { ok: false, error: 'KLING_V4_NOT_QUALIFIED' } };
  }
  if (isArchivedGenerationModel(requestedEngineId)) {
    return { ok: false, status: 410, body: { ok: false, error: 'ENGINE_RETIRED' } };
  }
  let launchCanaryContext: LaunchCanaryRequestContext | null = null;
  if (isPrivateRuntimeEngineId(requestedEngineId)) {
    launchCanaryContext = await boundaries.resolveLaunchCanaryRequestContext(req);
    if (!launchCanaryContext?.access.allowedModelIds.has(requestedEngineId)) {
      return { ok: false, status: 404, body: { ok: false, error: 'Engine unavailable' } };
    }
  }
  if (requiresBytePlusSeedanceEarlyGate(requestedEngineId)) {
    try {
      assertBytePlusSeedanceSubmissionEnabled(requestedEngineId);
    } catch (error) {
      if (
        error instanceof BytePlusModelArkError &&
        error.code === 'BYTEPLUS_ENGINE_DISABLED'
      ) {
        return {
          ok: false,
          status: 404,
          body: { ok: false, error: 'Engine unavailable' },
        };
      }
      throw error;
    }
  }
  const registeredBaseEngine =
    getBaseEngineIncludingHidden(requestedEngineId)
    ?? getPrivateRuntimeEngineById(requestedEngineId);
  if (!registeredBaseEngine) {
    return { ok: false, status: 400, body: { ok: false, error: 'Unknown engine' } };
  }
  const bytePlusRequiresEarlyAdmin =
    shouldRouteSeedanceEngineToBytePlus(requestedEngineId) &&
    isBytePlusSeedanceAdminOnly(requestedEngineId);
  if (bytePlusRequiresEarlyAdmin) {
    try {
      await boundaries.requireAdmin(req);
    } catch (error) {
      if (error instanceof AdminAuthError) {
        return { ok: false, status: error.status, body: { ok: false, error: error.message } };
      }
      console.error('[api/generate] failed to check BytePlus admin access', error);
      return { ok: false, status: 500, body: { ok: false, error: 'Server error' } };
    }
  }

  const publicEngine = await boundaries.getConfiguredEngine(requestedEngineId);
  let engine =
    publicEngine ??
    (isBytePlusSeedanceHiddenEngine(requestedEngineId) || isPrivateRuntimeEngineId(requestedEngineId)
      ? await boundaries.getConfiguredEngineIncludingHidden(requestedEngineId)
      : undefined);
  if (!engine) {
    const disabledEngine = await boundaries.getConfiguredEngine(requestedEngineId, true);
    if (disabledEngine) {
      console.info('[api/generate] runtime lock active; generation blocked', { engineId: requestedEngineId });
      return { ok: false, status: 400, body: { ok: false, error: 'Engine unavailable' } };
    }
    return { ok: false, status: 400, body: { ok: false, error: 'Unknown engine' } };
  }

  let bytePlusProfile: BytePlusSeedanceProfile | null;
  try {
    bytePlusProfile = resolveBytePlusSeedanceRouteProfile(
      engine.id,
      engine.providerMeta?.provider
    );
    if (bytePlusProfile) {
      assertBytePlusSeedanceSubmissionEnabled(engine.id);
      resolveBytePlusSeedanceModelId(engine.id, getBytePlusArkConfig());
    }
  } catch (error) {
    if (error instanceof BytePlusModelArkError) {
      if (error.code === 'BYTEPLUS_ENGINE_DISABLED') {
        return {
          ok: false,
          status: 404,
          body: { ok: false, error: 'Engine unavailable' },
        };
      }
      return {
        ok: false,
        status: error.code === 'BYTEPLUS_ENGINE_PROFILE_MISSING' ? 400 : 503,
        body: {
          ok: false,
          error: error.code ?? 'BYTEPLUS_PROFILE_PREFLIGHT_FAILED',
          message:
            error.code === 'BYTEPLUS_ENGINE_PROFILE_MISSING'
              ? 'This engine is not configured for BytePlus.'
              : 'This engine is temporarily unavailable.',
        },
      };
    }
    throw error;
  }
  const isBytePlusV1a = bytePlusProfile !== null;

  const requestedJobId = typeof body.jobId === 'string' && body.jobId.trim() ? String(body.jobId).trim() : null;
  const jobId = requestedJobId ?? `job_${randomUUID()}`;
  const hasExplicitMode = Object.prototype.hasOwnProperty.call(body, 'mode');
  const rawMode = typeof body.mode === 'string' ? body.mode.trim().toLowerCase() : '';
  if (hasExplicitMode && !isVideoMode(rawMode)) {
    return { ok: false, status: 400, body: { ok: false, error: 'Invalid mode' } };
  }
  const mode: Mode = isVideoMode(rawMode)
    ? rawMode
    : engine.modes.includes('t2v')
      ? 't2v'
      : engine.modes[0] ?? 't2v';

  try { engine = resolveVideoOperationEngine(engine, mode, body.operation); }
  catch { return { ok: false, status: 400, body: { ok: false, error: 'Invalid operation' } }; }

  if (isMinimaxH3MaxEngineId(engine.id) && !isMinimaxH3MaxRuntimeModeAvailable(mode)) {
    return { ok: false, status: 503, body: { ok: false, error: 'Engine unavailable' } };
  }

  if (
    launchCanaryContext
    && !resolveAgentGenerationModeExecutability(
      engine,
      mode,
      launchCanaryContext.generationEnvironment,
    ).executable
  ) {
    return { ok: false, status: 503, body: { ok: false, error: 'Engine unavailable' } };
  }
  if (launchCanaryContext || resolveRuntimeResolutionPolicy(engine, mode).usesSchemaDefaults) {
    const settingsValidation = validateRuntimeRequestSettings({
      engine,
      mode,
      durationSec: body.durationSec ?? body.duration,
      resolution: body.resolution,
      aspectRatio: body.aspectRatio,
      fps: body.fps,
    });
    if (!settingsValidation.ok) {
      return {
        ok: false,
        status: 400,
        body: {
          ok: false,
          error: settingsValidation.error.code,
          message: settingsValidation.error.message,
        },
      };
    }
  }

  if (isBytePlusV1a && !isBytePlusModelArkEnabled()) {
    return { ok: false, status: 404, body: { ok: false, error: 'Engine unavailable' } };
  }

  if (isBytePlusV1a) {
    try {
      assertBytePlusTransportConfigured(engine.id, params.seedanceWorkflow && engine.id === 'seedance-2-5' ? 't2v' : mode);
    } catch (error) {
      if (error instanceof BytePlusModelArkError) {
        return {
          ok: false,
          status: 503,
          body: {
            ok: false,
            error: error.code ?? 'BYTEPLUS_PROFILE_PREFLIGHT_FAILED',
            message: 'This engine is temporarily unavailable.',
          },
        };
      }
      throw error;
    }
  }

  if (isSeedance25EngineId(engine.id) && mode === 'v2v'
    && body.payment && typeof body.payment === 'object'
    && 'mode' in body.payment && body.payment.mode !== undefined && body.payment.mode !== 'wallet') {
    return { ok: false, status: 400, body: { ok: false, error: 'BYTEPLUS_LAS_WALLET_REQUIRED',
      message: 'Edit requires wallet payment.' } };
  }

  if (!boundaries.isDatabaseConfigured()) {
    return { ok: false, status: 503, body: { ok: false, error: 'Database unavailable' } };
  }

  try {
    await boundaries.ensureBillingSchema();
  } catch {
    return { ok: false, status: 503, body: { ok: false, error: 'Database unavailable' } };
  }

  let isAdminForDirectProvider = false;
  if (
    !isBytePlusV1a &&
    (isAlibabaDirectEngine(engine.id) ||
      (isKlingDirectEngine(engine.id) && isKlingDirectV3Funded()) ||
      isGoogleVertexVeoEngine(engine.id) ||
      isGoogleVertexOmniEngine(engine.id) ||
      isLumaAgentsVideoEngine(engine.id))
  ) {
    try {
      await boundaries.requireAdmin(req);
      isAdminForDirectProvider = true;
    } catch {
      isAdminForDirectProvider = false;
    }
  }
  const routing = resolveGenerateProviderPlan({ engineId: engine.id, mode, body, isBytePlusV1a, isAdmin: isAdminForDirectProvider });
  if (!routing.ok) return routing;
  const { providerRoutingPlan } = routing;
  if (
    providerRoutingPlan.kind === 'google_vertex_unavailable'
    || providerRoutingPlan.kind === 'luma_agents_unavailable'
    || providerRoutingPlan.kind === 'alibaba_model_studio_unavailable'
    || providerRoutingPlan.kind === 'sand_ai_unavailable'
  ) {
    return { ok: false, status: 503, body: { ok: false,
      error: providerRoutingPlan.kind === 'luma_agents_unavailable' ? 'LUMA_MODE_UNAVAILABLE' : 'Engine unavailable',
      ...(providerRoutingPlan.kind === 'luma_agents_unavailable'
        ? { message: 'This video editing mode is currently unavailable. Choose another model.' } : {}),
    } };
  }
  const providerKey = isBytePlusV1a ? BYTEPLUS_MODELARK_PROVIDER : providerRoutingPlan.primaryProvider;

  if (
    isBytePlusV1a &&
    !getBytePlusSeedanceAllowedModes(engine.id).includes(mode)
  ) {
    return {
      ok: false,
      status: 400,
      body: { ok: false, error: 'This Seedance route only supports the configured modes.' },
    };
  }

  const payment: { mode?: PaymentMode; paymentIntentId?: string | null } =
    typeof body.payment === 'object' && body.payment
      ? {
          mode: (body.payment as { mode?: PaymentMode }).mode,
          paymentIntentId: (body.payment as { paymentIntentId?: string | null }).paymentIntentId,
        }
      : {};

  return {
    ok: true,
    context: {
      engine,
      isBytePlusV1a,
      jobId,
      mode,
      payment,
      providerKey,
      providerRoutingPlan,
    },
  };
}
