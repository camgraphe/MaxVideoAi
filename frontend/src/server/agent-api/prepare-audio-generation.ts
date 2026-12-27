import { requireAgentReferenceRights } from './reference-rights';
import { usesReferenceMedia } from '@/lib/reference-rights';
import { AUDIO_MOOD_VALUES, AUDIO_LYRIA3_CLIP_MAX_DURATION_SEC, AUDIO_MIN_DURATION_SEC, AUDIO_MAX_DURATION_SEC, getAudioPackConfig, isElevenVoice, isMinimaxVoice } from '@/lib/audio-generation';
import { audioNarrationWarning } from '@/lib/audio-narration-timing';
import { DEFAULT_ELEVEN_VOICE_ID } from '@/lib/audio-eleven-voices';
import { withDbTransaction, type QueryExecutor, type TransactionQueryExecutor } from '@/lib/db';
import { getActiveAccountRestriction } from '@/server/fraud-cleanup';
import { getWalletSummary, type WalletSummary } from '@/server/wallet-summary';
import { prepareAudioRun } from '@/server/audio/prepare-audio';
import { AudioGenerationError } from '@/server/audio/audio-generate-validation';
import type { PreparedAudioRun } from '@/server/audio/audio-run-reservation';

import { isAudioRunCapabilityAvailable, listAudioCapabilities } from './audio-capabilities';
import {
  audioGenerationSettingsSchema,
  hashCanonicalAudioRequest,
  normalizeAudioGenerationRequest,
  audioRequestToGenerationBody,
  type CanonicalAudioRequest,
} from './audio-normalization';
import { audioQuoteRepository, audioQuoteRepositoryForActor } from './audio-quote-repository';
import {
  buildAudioQuotePricingSnapshot,
  type ResolvedAudioReference,
} from './audio-quote-snapshot';
import { resolveOwnedAudioReferenceForActor } from './audio-reference-assets';
import { AgentApiError } from './errors';
import { assertWalletHasCredits } from './zero-credit-balance';
import type { AgentPrincipal } from './principal';
import {requireAudioGenerationActor, quoteMatchesActor, type GenerationActor} from './generation-actor';
import {
  checkMcpSpendingLimits,
  MCP_SPENDING_APPROVAL_PATH,
  type McpSpendingDecision,
} from './spending-limits';
import type { InsertPreparedQuoteInput, McpGenerationQuote } from './quote-repository';

import {customerDisplayPrice,type CustomerDisplayPrice} from '@/lib/customer-price-presentation';

export type PrepareAudioGenerationInput = Omit<CanonicalAudioRequest, 'schemaVersion' | 'settings' | 'references' | 'outputCount'> & {
  schemaVersion?: 1;
  settings?: CanonicalAudioRequest['settings'];
  references?: CanonicalAudioRequest['references'];
  outputCount?: 1;
};

export type PreparedAudioGeneration = {
  quoteId: string;
  expiresAt: string;
  requestHash: string;
  summary: CanonicalAudioRequest;
  narrationWarning?: string;
  price: CustomerDisplayPrice;
  balance: { beforeCents: number; afterCents: number };
  fundingMode: 'wallet';
  confirmationRequired: true;
  topupRequired: boolean;
};

type AccountRestriction = Awaited<ReturnType<typeof getActiveAccountRestriction>>;
type AudioCapabilities = ReturnType<typeof listAudioCapabilities>;

export type PrepareAudioGenerationDependencies = {
  requireReferenceRights?: typeof requireAgentReferenceRights;
  paidGenerationEnabled(): boolean;
  requireExistingCredits?: boolean;
  getAccountRestriction(userId: string): Promise<AccountRestriction>;
  listCapabilities(): AudioCapabilities;
  resolveReference(
    principal: GenerationActor,
    reference: CanonicalAudioRequest['references'][number],
  ): Promise<ResolvedAudioReference>;
  prepareRun(body: ReturnType<typeof audioRequestToGenerationBody>, userId: string): Promise<PreparedAudioRun>;
  getWalletSummary(userId: string): Promise<WalletSummary>;
  withTransaction<TResult>(callback: (executor: TransactionQueryExecutor) => Promise<TResult>): Promise<TResult>;
  checkSpendingLimits(
    input: { userId: string; priceCents: number; currency: string },
    dependencies: { executor: TransactionQueryExecutor },
  ): Promise<McpSpendingDecision>;
  insertPreparedQuote(
    input: InsertPreparedQuoteInput<CanonicalAudioRequest>,
    dependencies: { executor: QueryExecutor; now?: () => Date },
  ): Promise<McpGenerationQuote<CanonicalAudioRequest>>;
  accountUrl: string;
  now(): Date;
};

function requirePrincipal(principal: AgentPrincipal): void {
  if (!principal
    || principal.authMethod !== 'oauth'
    || typeof principal.userId !== 'string'
    || !principal.userId.trim()
    || principal.userId !== principal.userId.trim()
    || principal.userId.length > 128
    || typeof principal.clientId !== 'string'
    || !principal.clientId.trim()
    || principal.clientId !== principal.clientId.trim()
    || principal.clientId.length > 256) {
    throw new AgentApiError('AUTH_REQUIRED', 'Connect MaxVideoAI before preparing Audio.');
  }
}

function spendingError(dependencies: PrepareAudioGenerationDependencies): AgentApiError {
  let url: string;
  try {
    url = new URL(MCP_SPENDING_APPROVAL_PATH, dependencies.accountUrl).toString();
  } catch {
    throw new AgentApiError('INTERNAL_ERROR', 'The spending approval handoff is unavailable.');
  }
  return new AgentApiError(
    'SPENDING_LIMIT_EXCEEDED',
    'This generation is above the spending controls configured in MaxVideoAI.',
    false,
    { type: 'open_url', url },
  );
}

// These messages cross the MCP boundary. Only expose known public fields
// and fixed guidance, never raw validation messages or provider diagnostics.
const audioCorrections = new Map<string, [string, string]>([
  ['audio_mood_required', ['settings.mood', 'Audio mood is required.']],
  ['audio_duration_required', ['settings.durationSec', 'Set the intended duration in whole seconds using the selected variant’s settingsGuide. Ask for the length if unknown.']],
  ['music_clip_duration_invalid', ['settings.durationSec', `The clip variant only accepts ${AUDIO_LYRIA3_CLIP_MAX_DURATION_SEC} seconds. Keep the requested length. Check list_audio_capabilities for a compatible music variant and ask before switching models.`]],
  ['music_model_invalid', ['settings.musicModel', 'Use a musicModel available for this mode in list_audio_capabilities. Keep the requested layers and duration.']],
  ['audio_engine_mismatch', ['engineId', 'Use the engineId paired with this mode in list_audio_capabilities.']],
  ['duplicate_audio_role', ['references', 'Use each audio reference role only once.']],
  ['audio_role_mismatch', ['references', 'Use an owned video for source_video and audio for voice_sample.']],
  ['audio_source_unsupported', ['references', 'This mode does not accept source_video. Check list_audio_capabilities for a mode that fits the request.']],
  ['source_video_required', ['references', 'Use the owned video as source_video. Reuse its returned asset ID.']],
  ['audio_script_unsupported', ['settings.script', 'Narration requires a voice mode. Keep the script and check list_audio_capabilities.']],
  ['seed_script_too_long', ['settings.script', 'Seed Audio 1.0 counts direction and reference instructions within 2,048 characters. Check scriptGuide. Ask before shortening or splitting the line. Keep the same speaker.']],
  ['audio_script_required', ['settings.script', 'Put the words to speak in settings.script, separate from the sound prompt.']],
  ['voice_duration_unsupported', ['settings.durationSec', 'Voice length follows the narration. Omit durationSec for voice_only. Keep any target length in the brief.']],
  ['voice_sample_invalid', ['references', 'Choose one owned MP3 or WAV with a single voice, 2–30 seconds and at most 10 MB.']],
  ['voice_reference_unsupported', ['settings.voiceModel', 'Check the voice variants that accept voice_sample. Ask before changing the voice model.']],
  ['audio_prompt_required', ['prompt', 'Describe the requested sound in prompt.']],
  ['song_prompt_invalid', ['prompt', 'Describe the song in at least ten characters.']],
  ['song_input_invalid', ['settings.lyrics', 'Provide lyrics without narration. Music 3 requires a maximum duration and section tags on separate lines. Omit duration for Music 2.6.']],
  ['source_video_duration_invalid', ['references', 'Check the source video duration against the selected audio mode.']],
  ['source_video_probe_failed', ['references', 'The source video could not be verified. Select a readable owned video.']],
]);

function mapPreparationError(error: unknown, input: PrepareAudioGenerationInput): never {
  if (error instanceof AgentApiError) throw error;
  if (error instanceof AudioGenerationError && error.status === 400) {
    const correction = audioCorrections.get(error.code);
    const field = correction?.[0] ?? (error.field === 'prompt' ? 'prompt'
      : error.field && Object.hasOwn(audioGenerationSettingsSchema.shape, error.field) ? 'settings.' + error.field : null);
    if (field) {
      const message = correction?.[1] ?? 'Check ' + field + ' against the selected variant in list_audio_capabilities. Keep the other settings.';
      const guidance = { type: 'revise_request', field };
      if (error.code === 'audio_mood_required') {
        // The assistant may carry over a stated mood. Never invent one or discard a requested length.
        const standalone = input.mode === 'music_only' && !input.references?.some(r => r.role === 'source_video');
        const fixed = input.settings?.musicModel === 'clip';
        throw new AgentApiError('PARAMETER_INVALID', message, false, {
          ...guidance, allowedValues: [...AUDIO_MOOD_VALUES],
          guidance: 'Keep the other settings. Use the mood from the brief if clear, otherwise ask.',
          ...(standalone && (input.settings?.durationSec == null || (fixed && input.settings.durationSec !== AUDIO_LYRIA3_CLIP_MAX_DURATION_SEC))
            ? { durationGuidance: fixed
              ? `Clip requires exactly ${AUDIO_LYRIA3_CLIP_MAX_DURATION_SEC} seconds. Ask before changing model or length.`
              : `Supply settings.durationSec from the brief (${AUDIO_MIN_DURATION_SEC}–${AUDIO_MAX_DURATION_SEC} whole seconds), or ask for it together with mood.` } : {}),
        });
      }
      throw new AgentApiError('PARAMETER_INVALID', message, false, guidance);
    }
  }
  const status = error && typeof error === 'object' && 'status' in error
    ? Number((error as { status?: unknown }).status)
    : 0;
  if (status === 503) {
    throw new AgentApiError('ENGINE_UNAVAILABLE', 'The selected Audio mode is unavailable.');
  }
  throw new AgentApiError('PARAMETER_INVALID', 'The Audio generation request is invalid.');
}

const defaultDependencies: PrepareAudioGenerationDependencies = {
  paidGenerationEnabled: () => false,
  getAccountRestriction: getActiveAccountRestriction,
  listCapabilities: () => listAudioCapabilities(),
  resolveReference: (principal, reference) => resolveOwnedAudioReferenceForActor(principal, reference),
  prepareRun: (body, userId) => prepareAudioRun(body, userId),
  getWalletSummary,
  withTransaction: callback => withDbTransaction(executor => callback(executor)),
  checkSpendingLimits: checkMcpSpendingLimits,
  insertPreparedQuote: audioQuoteRepository.insertPreparedQuote,
  accountUrl: 'https://maxvideoai.com',
  now: () => new Date(),
};

export async function prepareAudioGeneration(
  input: PrepareAudioGenerationInput,
  principal: AgentPrincipal,
  dependencies: PrepareAudioGenerationDependencies = defaultDependencies,
): Promise<PreparedAudioGeneration> {
  requirePrincipal(principal);
  return prepareAudioGenerationForActor(input, principal, dependencies);
}

export async function prepareAudioGenerationForActor(
  input: PrepareAudioGenerationInput,
  principal: GenerationActor,
  dependencies: PrepareAudioGenerationDependencies = defaultDependencies,
): Promise<PreparedAudioGeneration> {
  requireAudioGenerationActor(principal);
  if (!dependencies.paidGenerationEnabled()) {
    throw new AgentApiError('ENGINE_UNAVAILABLE', 'Paid Audio generation is not available.');
  }
  if (await dependencies.getAccountRestriction(principal.userId)) {
    throw new AgentApiError('ACCOUNT_RESTRICTED', 'This account is temporarily restricted. Open MaxVideoAI for help.');
  }

  let request: CanonicalAudioRequest;
  try {
    const voice = getAudioPackConfig(input.mode).includesVoice;
    const referenceVoice = input.references?.some(reference => reference.role === 'voice_sample');
    const settings = input.settings ?? {};
    const voiceModel = settings.voiceModel ?? (referenceVoice ? 'seed-1.5' : 'eleven-v4');
    request = normalizeAudioGenerationRequest({
      schemaVersion: 1, references: [], outputCount: 1, ...input,
      settings: !voice ? settings : isElevenVoice(voiceModel)
        ? { elevenVoiceId: DEFAULT_ELEVEN_VOICE_ID, elevenStability: 0.5, elevenSimilarityBoost: 0.75, ...settings, voiceModel }
        : { ...(isMinimaxVoice(voiceModel) ? { minimaxVoiceId: 'English_FriendlyPerson' } : {}),
            ...(voiceModel === 'qwen3-1.7b' && !referenceVoice ? { qwenVoice: 'Ryan' } : {}), ...settings, voiceModel },
    });
  } catch (error) {
    mapPreparationError(error, input);
  }

  const capabilities = dependencies.listCapabilities();
  const capability = capabilities.modes.find(mode => mode.mode === request.mode && mode.engineId === request.engineId);
  if (!capability?.available || !capability.variants.some(variant => variant.available
    && Object.entries(variant.settings).every(([key, value]) =>
      request.settings[key as keyof typeof request.settings] === undefined
      || request.settings[key as keyof typeof request.settings] === value))) {
    throw new AgentApiError('ENGINE_UNAVAILABLE', 'The selected Audio mode is unavailable.');
  }

  if (usesReferenceMedia(request)) {
    await (dependencies.requireReferenceRights ?? requireAgentReferenceRights)(principal.userId, dependencies.accountUrl);
  }

  let references: ResolvedAudioReference[];
  try {
    references = await Promise.all(request.references.map(reference => dependencies.resolveReference(principal, reference)));
  } catch (error) {
    if (error instanceof AgentApiError) throw error;
    throw new AgentApiError('REFERENCE_INVALID', 'Reference media is not usable.');
  }
  const resolvedUrls = Object.fromEntries(references.map(reference => [
    reference.role === 'source_video' ? 'sourceVideoUrl' : 'voiceSampleUrl',
    reference.originalUrl,
  ]));

  let prepared: PreparedAudioRun;
  try {
    prepared = await dependencies.prepareRun(audioRequestToGenerationBody(request, resolvedUrls), principal.userId);
  } catch (error) {
    mapPreparationError(error, input);
  }
  if (!isAudioRunCapabilityAvailable(capabilities, prepared.normalized)) {
    throw new AgentApiError('ENGINE_UNAVAILABLE', 'The selected Audio configuration is unavailable.');
  }
  const requestHash = hashCanonicalAudioRequest(request);
  const pricingSnapshot = buildAudioQuotePricingSnapshot({ requestHash, references, prepared });
  const priceCents = prepared.pricingSnapshot.totalCents;
  const currency = prepared.pricingSnapshot.currency;
  if (!Number.isSafeInteger(priceCents) || priceCents <= 0 || typeof currency !== 'string' || !/^[A-Z]{3}$/u.test(currency)) {
    throw new AgentApiError('INTERNAL_ERROR', 'The current Audio price is unavailable.');
  }

  const wallet = await dependencies.getWalletSummary(principal.userId);
  if (wallet.currency.toUpperCase() !== currency) {
    throw new AgentApiError('PARAMETER_INVALID', 'The wallet currency does not match this Audio quote.');
  }
  if (dependencies.requireExistingCredits) assertWalletHasCredits(wallet.balanceCents, priceCents, currency);
  const quote = await dependencies.withTransaction(async executor => {
    const spending = await dependencies.checkSpendingLimits(
      { userId: principal.userId, priceCents, currency },
      { executor },
    );
    if (!spending.allowed) throw spendingError(dependencies);
    const inserted = await dependencies.insertPreparedQuote({
      userId: principal.userId,
      oauthClientId: principal.clientId,
      request,
      requestHash,
      catalogRevision: capabilities.revision,
      pricingSnapshot,
      priceCents,
      currency,
      fundingMode: 'wallet',
    }, { executor, now: dependencies.now });
    if (!quoteMatchesActor(inserted, principal)) throw new AgentApiError('INTERNAL_ERROR', 'The Audio quote scope is inconsistent.');
    return inserted;
  });

  const narrationWarning = request.mode === 'cinematic_voice'
    ? audioNarrationWarning(prepared.normalized.script, prepared.durationSec, prepared.normalized.locale ?? 'en')
    : null;
  return {
    quoteId: quote.quoteId,
    expiresAt: quote.expiresAt.toISOString(),
    requestHash,
    summary: request,
    ...(narrationWarning ? { narrationWarning } : {}),
    price: customerDisplayPrice(priceCents,currency),
    balance: {
      beforeCents: wallet.balanceCents,
      afterCents: Math.max(0, wallet.balanceCents - priceCents),
    },
    fundingMode: 'wallet',
    confirmationRequired: true,
    topupRequired: wallet.balanceCents < priceCents,
  };
}

export function createPrepareAudioGenerationService(
  accountUrl: string,
  dependencies: Partial<PrepareAudioGenerationDependencies> = {},
) {
  const resolved: PrepareAudioGenerationDependencies = {
    ...defaultDependencies,
    ...dependencies,
    accountUrl,
  };
  return (input: PrepareAudioGenerationInput, principal: AgentPrincipal) =>
    prepareAudioGeneration(input, principal, resolved);
}

export function createPrepareAudioGenerationForActorService(accountUrl: string, dependencies: Partial<PrepareAudioGenerationDependencies> = {}) {
  return (input: PrepareAudioGenerationInput, actor: GenerationActor) => {
    requireAudioGenerationActor(actor);
    const quotes = audioQuoteRepositoryForActor(actor);
    return prepareAudioGenerationForActor(input, actor, {...defaultDependencies, insertPreparedQuote: quotes.insertPreparedQuote, ...dependencies, accountUrl});
  };
}
