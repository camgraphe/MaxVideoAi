import { ENV } from '@/lib/env';
import type { NormalizedVideoProviderTask } from '@/server/video-providers/types';
import type { Mode } from '@/types/engines';
import {
  BYTEPLUS_SEEDANCE_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_2_5_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_2_5_FLASH_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_2_6_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_2_6_FLASH_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_2_5_DEFAULT_BASE_URL,
  BYTEPLUS_SEEDANCE_FAST_DEFAULT_BASE_URL,
  BYTEPLUS_SEEDANCE_FAST_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_MINI_DEFAULT_MODEL_ID,
  SEEDANCE_2_5_ENGINE_ID,
} from './byteplus-modelark-constants';
import { BytePlusModelArkError } from './byteplus-modelark-error';
import { resolveBytePlusTransport, type BytePlusTransport } from './byteplus-modelark-transport';
export { resolveBytePlusTransport, type BytePlusTransport } from './byteplus-modelark-transport';
import type { BytePlusSeedanceFastPayload } from './byteplus-modelark-payload';
import type { Seedance25FinalRequest } from './byteplus-modelark-draft';
import {
  extractErrorCode,
  normalizeBytePlusTask,
  parseJsonResponse,
  scrubBytePlusError,
} from './byteplus-modelark-response';

export {
  BYTEPLUS_MODELARK_PROVIDER,
  BYTEPLUS_SEEDANCE_2_6_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_2_6_FLASH_DEFAULT_MODEL_ID,
  SEEDANCE_2_6_ENGINE_ID,
  SEEDANCE_2_6_FLASH_ENGINE_ID,
  BYTEPLUS_SEEDANCE_2_5_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_2_5_DEFAULT_BASE_URL,
  BYTEPLUS_SEEDANCE_ASPECT_RATIOS,
  BYTEPLUS_SEEDANCE_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_DURATION_OPTIONS,
  BYTEPLUS_SEEDANCE_FAST_DEFAULT_BASE_URL,
  BYTEPLUS_SEEDANCE_FAST_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_FAST_ENGINE_ID,
  BYTEPLUS_SEEDANCE_FAST_RESOLUTIONS,
  BYTEPLUS_SEEDANCE_MINI_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_MINI_DURATION_OPTIONS,
  BYTEPLUS_SEEDANCE_MINI_RESOLUTIONS,
  BYTEPLUS_SEEDANCE_MODES,
  BYTEPLUS_SEEDANCE_RESOLUTIONS,
  PUBLIC_SEEDANCE_ENGINE_ID,
  PUBLIC_SEEDANCE_FAST_ENGINE_ID,
  PUBLIC_SEEDANCE_MINI_ENGINE_ID,
  SEEDANCE_2_5_ENGINE_ID,
  isPublicSeedanceEngine,
  isPublicSeedanceFastEngine,
  isPublicSeedanceMiniEngine,
} from './byteplus-modelark-constants';
export { BytePlusModelArkError } from './byteplus-modelark-error';
export { getBytePlusSeedanceProfile, requireBytePlusSeedanceProfile } from './byteplus-modelark-profiles';
export type { BytePlusSeedanceModelConfigKey, BytePlusSeedancePricingProfileKey, BytePlusSeedanceProfile } from './byteplus-modelark-profiles';
export {
  assertBytePlusSeedanceSubmissionEnabled,
  applyBytePlusSeedanceRuntimeOptions,
  getBytePlusSeedanceAllowedAspectRatios,
  getBytePlusSeedanceAllowedModes,
  getBytePlusSeedanceAllowedResolutions,
  getBytePlusSeedanceDurationOptions,
  getBytePlusSeedanceGeneratedAudio,
  isBytePlusSeedanceAdminOnly,
  isBytePlusSeedanceFastEngine,
  isBytePlusSeedanceHiddenEngine,
  isBytePlusSeedanceSubmissionEnabled,
  isPublicSeedanceBytePlusEngine,
  isSeedanceBytePlusModeAllowed,
  isSeedanceFastBytePlusModeAllowed,
  isSeedanceMiniBytePlusModeAllowed,
  resolveBytePlusSeedanceModelId,
  resolveBytePlusSeedanceRouteProfile,
  seedanceBytePlusAdminOnly,
  seedanceFastBytePlusAdminOnly,
  seedanceFastProviderOverride,
  seedanceMiniBytePlusAdminOnly,
  seedanceProviderOverride,
  shouldRoutePublicSeedanceFastToBytePlus,
  shouldRoutePublicSeedanceMiniToBytePlus,
  shouldRoutePublicSeedanceToBytePlus,
  shouldRouteSeedanceEngineToBytePlus,
} from './byteplus-modelark-profile-policy';
export {
  buildBytePlusSeedanceFastPayload,
  buildBytePlusSeedancePayload,
} from './byteplus-modelark-payload';
export type { BytePlusSeedanceFastPayload, BytePlusSeedancePayload } from './byteplus-modelark-payload';
export {
  getBytePlusTaskFailureCode,
  getBytePlusUserSafeErrorMessage,
  getBytePlusUserSafeTaskFailureMessage,
  normalizeBytePlusTask,
  scrubBytePlusError,
} from './byteplus-modelark-response';

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

export function resolveBytePlusPollTransport(input: {
  providerJobId: string | null | undefined;
  settingsSnapshot: unknown;
}): BytePlusTransport {
  if (
    input.settingsSnapshot
    && typeof input.settingsSnapshot === 'object'
    && !Array.isArray(input.settingsSnapshot)
  ) {
    const stored = (input.settingsSnapshot as Record<string, unknown>).byteplusTransport;
    if (stored === 'modelark' || stored === 'las') return stored;
  }
  return input.providerJobId?.trim().toLowerCase().startsWith('lsd-') ? 'las' : 'modelark';
}

export function isBytePlusModelArkEnabled(): boolean {
  return ['1', 'true', 'yes', 'on'].includes(
    (ENV.BYTEPLUS_ARK_ENABLED ?? '').trim().toLowerCase()
  );
}

export function isBytePlusLasExecutionEnabled(): boolean {
  return ['1', 'true', 'yes', 'on'].includes(
    (ENV.SEEDANCE_2_5_LAS_ENABLED ?? '').trim().toLowerCase()
  );
}

export function isBytePlusModelArkEditExecutionEnabled(): boolean {
  return ['1', 'true', 'yes', 'on'].includes(
    (ENV.SEEDANCE_2_5_MODELARK_EDIT_ENABLED ?? 'false').trim().toLowerCase()
  );
}

export function getBytePlusArkConfig() {
  return {
    apiKey: ENV.BYTEPLUS_ARK_API_KEY,
    lasApiKey: ENV.BYTEPLUS_LAS_API_KEY,
    region: ENV.BYTEPLUS_ARK_REGION ?? 'ap-southeast-1',
    baseUrl: trimTrailingSlash(ENV.BYTEPLUS_ARK_BASE_URL ?? BYTEPLUS_SEEDANCE_FAST_DEFAULT_BASE_URL),
    lasBaseUrl: trimTrailingSlash(ENV.BYTEPLUS_LAS_BASE_URL ?? BYTEPLUS_SEEDANCE_2_5_DEFAULT_BASE_URL),
    seedanceModelId: ENV.BYTEPLUS_ARK_SEEDANCE_MODEL_ID ?? BYTEPLUS_SEEDANCE_DEFAULT_MODEL_ID,
    seedance15ModelId: ENV.BYTEPLUS_ARK_SEEDANCE_1_5_MODEL_ID ?? '',
    seedanceFastModelId: ENV.BYTEPLUS_ARK_SEEDANCE_FAST_MODEL_ID ?? BYTEPLUS_SEEDANCE_FAST_DEFAULT_MODEL_ID,
    seedanceMiniModelId: ENV.BYTEPLUS_ARK_SEEDANCE_MINI_MODEL_ID ?? BYTEPLUS_SEEDANCE_MINI_DEFAULT_MODEL_ID,
    seedance25FlashModelId: ENV.BYTEPLUS_ARK_SEEDANCE_2_5_FLASH_MODEL_ID ?? BYTEPLUS_SEEDANCE_2_5_FLASH_DEFAULT_MODEL_ID,
    seedance25ModelId: ENV.BYTEPLUS_ARK_SEEDANCE_2_5_MODEL_ID ?? BYTEPLUS_SEEDANCE_2_5_DEFAULT_MODEL_ID,
    seedance26ModelId: ENV.BYTEPLUS_ARK_SEEDANCE_2_6_MODEL_ID ?? BYTEPLUS_SEEDANCE_2_6_DEFAULT_MODEL_ID,
    seedance26FlashModelId: ENV.BYTEPLUS_ARK_SEEDANCE_2_6_FLASH_MODEL_ID ?? BYTEPLUS_SEEDANCE_2_6_FLASH_DEFAULT_MODEL_ID,
  };
}

export function assertBytePlusTransportConfigured(
  engineId: string | null | undefined,
  mode: Mode | string | null | undefined,
): BytePlusTransport {
  const transport = resolveBytePlusTransport(engineId, mode);
  if (engineId?.trim() === SEEDANCE_2_5_ENGINE_ID && mode?.trim().toLowerCase() === 'v2v'
    && transport === 'modelark' && !isBytePlusModelArkEditExecutionEnabled()) {
    throw new BytePlusModelArkError('ModelArk video editing is not enabled.', {
      code: 'BYTEPLUS_MODELARK_EDIT_EXECUTION_DISABLED',
    });
  }
  if (transport === 'las' && !isBytePlusLasExecutionEnabled()) {
    throw new BytePlusModelArkError('BytePlus LAS execution is not enabled.', {
      code: 'BYTEPLUS_LAS_EXECUTION_DISABLED',
    });
  }
  const config = getBytePlusArkConfig();
  const apiKey = transport === 'las' ? config.lasApiKey : config.apiKey;
  if (!apiKey?.trim()) {
    throw new BytePlusModelArkError('BytePlus video provider API key is not configured.', {
      code: transport === 'las' ? 'BYTEPLUS_LAS_API_KEY_MISSING' : 'BYTEPLUS_API_KEY_MISSING',
    });
  }
  return transport;
}

export class BytePlusModelArkClient {
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(params: { apiKey: string; baseUrl: string }) {
    this.apiKey = params.apiKey;
    this.baseUrl = trimTrailingSlash(params.baseUrl);
  }

  async createSeedanceFastTask(payload: BytePlusSeedanceFastPayload | Seedance25FinalRequest): Promise<NormalizedVideoProviderTask> {
    const response = await fetch(`${this.baseUrl}/contents/generations/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(payload),
      cache: 'no-store',
    });
    const parsed = await parseJsonResponse(response);
    if (!response.ok) {
      throw new BytePlusModelArkError(scrubBytePlusError(parsed), {
        status: response.status,
        code: extractErrorCode(parsed),
        providerMessage: scrubBytePlusError(parsed),
      });
    }
    const normalized = normalizeBytePlusTask(parsed);
    if (!normalized.providerJobId) {
      throw new BytePlusModelArkError('BytePlus task response did not include a task id.', {
        status: response.status,
        code: 'BYTEPLUS_TASK_ID_MISSING',
      });
    }
    return normalized;
  }

  async retrieveTask(taskId: string): Promise<NormalizedVideoProviderTask> {
    const response = await fetch(`${this.baseUrl}/contents/generations/tasks/${encodeURIComponent(taskId)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
      },
      cache: 'no-store',
    });
    const parsed = await parseJsonResponse(response);
    if (!response.ok) {
      throw new BytePlusModelArkError(scrubBytePlusError(parsed), {
        status: response.status,
        code: extractErrorCode(parsed),
        providerMessage: scrubBytePlusError(parsed),
      });
    }
    const normalized = normalizeBytePlusTask(parsed);
    return normalized.providerJobId ? normalized : { ...normalized, providerJobId: taskId };
  }

  async deleteTask(taskId: string): Promise<void> {
    const response = await fetch(`${this.baseUrl}/contents/generations/tasks/${encodeURIComponent(taskId)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
      },
      cache: 'no-store',
    });
    if (!response.ok) {
      const parsed = await parseJsonResponse(response);
      throw new BytePlusModelArkError(scrubBytePlusError(parsed), {
        status: response.status,
        code: extractErrorCode(parsed),
        providerMessage: scrubBytePlusError(parsed),
      });
    }
  }
}

export function getBytePlusModelArkClient(
  transport: BytePlusTransport = 'modelark',
): BytePlusModelArkClient {
  const config = getBytePlusArkConfig();
  const usesLasTransport = transport === 'las';
  const apiKey = usesLasTransport ? config.lasApiKey : config.apiKey;
  const baseUrl = usesLasTransport ? config.lasBaseUrl : config.baseUrl;
  if (!apiKey?.trim()) {
    throw new BytePlusModelArkError('BytePlus video provider API key is not configured.', {
      code: usesLasTransport ? 'BYTEPLUS_LAS_API_KEY_MISSING' : 'BYTEPLUS_API_KEY_MISSING',
    });
  }
  return new BytePlusModelArkClient({ apiKey, baseUrl });
}
