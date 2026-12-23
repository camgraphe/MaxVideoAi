import {coerceAudioVoiceDelivery,coerceAudioVoiceGender,coerceAudioVoiceProfile} from '@/lib/audio-generation';
import {recordedGenerationSourceVideoOutput} from '@/lib/generation-output-duration';
import type {StudioConversationProject,StudioConversationQuoteFacts,StudioConversationQuoteSettings} from '@/lib/studio/conversation-action-contract';
import {customerDisplayPrice} from '@/lib/customer-price-presentation';
import {parseFlux3MaxKeyframeIndexes} from '@/lib/flux-3-max';
import {getKnownGenerationFailureMessage,getGenerationFailureFallbackMessage} from '@/lib/generation-failure-messages';
import {getVideoFailureCodeFromSettingsSnapshot} from '@/lib/video-failure-codes';

const settingTypes: Record<keyof StudioConversationQuoteSettings,'boolean'|'number'|'string'> = {
  audio:'boolean',durationSec:'number',resolution:'string',aspectRatio:'string',quality:'string',
  imageWidth:'number',imageHeight:'number',outputFormat:'string',fps:'number',loop:'boolean',
  hdr:'boolean',exrExport:'boolean',enableWebSearch:'boolean',voiceModel:'string',musicModel:'string',
  qwenVoice:'string',minimaxVoiceId:'string',seedAudioVoice:'string',soundModel:'string',
  voiceGender:'string',voiceProfile:'string',voiceDelivery:'string',
  voiceBitrateKbps:'number',seedAudioOutputFormat:'string',seedAudioSampleRate:'number',elevenVoiceId:'string',elevenStability:'number',elevenSimilarityBoost:'number',
  musicEnabled:'boolean',exportAudioFile:'boolean',language:'string',startTimeSec:'number',retakeMode:'string',extendPosition:'string',
  keyframeIndexes:'string',reasoningLevel:'string',seed:'number',
};
export const STUDIO_QUOTE_SETTING_KEYS = Object.freeze(Object.keys(settingTypes));
const referenceRoles = new Set<StudioConversationQuoteFacts['referenceRoles'][number]>([
  'source','reference','first_frame','last_frame','mask','source_video','voice_sample',
]);
const MAX_QUOTE_FACTS = 8;

export type StudioConversationQuoteRow = {
  quoteId: string; surface: string; quoteState: string; jobId: string | null; status: string | null;
  amountCents: unknown; currency: unknown; expiresAt: Date | string; databaseNow: Date | string;
  modelId: unknown; mode: unknown; settings: unknown; outputCount: unknown;
  referenceCount: unknown; referenceRoles: unknown;
  outputDurationSec?: unknown;
  sourceVideoOutput?: unknown;
  failureMessage?: string | null;
  failureSettings?: unknown;
  refundAmountCents?: unknown;
  refundCurrency?: unknown;
};

function positiveDuration(value:unknown):number|undefined {
  return typeof value==='number'&&Number.isFinite(value)&&value>0?value:undefined;
}

export {recordedGenerationOutputDuration as recordedStudioOutputDuration, recordedGenerationSourceVideoOutput as recordedStudioSourceVideoOutput} from '@/lib/generation-output-duration';

function boundedToken(value: unknown,maxLength: number): value is string {
  return typeof value === 'string' && value.length <= maxLength && /^[A-Za-z0-9][A-Za-z0-9_.:-]*$/.test(value);
}

export function projectStudioQuoteSettings(value:unknown, hasVoiceSample = false):StudioConversationQuoteSettings {
  const storedSettings = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string,unknown> : {};
  const seeded = storedSettings.voiceModel === 'seed-1.5' || storedSettings.voiceModel === 'seed';
  return Object.fromEntries(Object.entries(settingTypes).flatMap(([key,type]) => {
    const value = storedSettings[key];
    if (key === 'voiceGender' || key === 'voiceProfile' || key === 'voiceDelivery') {
      if (!seeded || (key === 'voiceGender' && (hasVoiceSample || storedSettings.voiceModel !== 'seed-1.5'))) return [];
      const direction = key === 'voiceGender' ? coerceAudioVoiceGender(value)
        : key === 'voiceProfile' ? coerceAudioVoiceProfile(value) : coerceAudioVoiceDelivery(value);
      return direction ? [[key,direction]] : [];
    }
    if (key === 'keyframeIndexes') {
      const indexes = typeof value === 'string' && value.length <= 128 ? parseFlux3MaxKeyframeIndexes(value) : null;
      return indexes && indexes.length <= 10 && new Set(indexes).size === indexes.length && indexes.every(index => index <= 480) ? [[key,value]] : [];
    }
    if (key === 'reasoningLevel') return value === 'low' || value === 'high' ? [[key,value]] : [];
    if (key === 'seed') return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 2_147_483_647 ? [[key,value]] : [];
    const safe = type === 'string' ? boundedToken(value,64)
      : type === 'number' ? typeof value === 'number' && Number.isFinite(value) && (['startTimeSec','elevenStability','elevenSimilarityBoost'].includes(key)?value>=0:value>0)
      : typeof value === 'boolean';
    return safe ? [[key,value]] : [];
  })) as StudioConversationQuoteSettings;
}

function safeQuoteFacts(row: StudioConversationQuoteRow): StudioConversationQuoteFacts | null {
  const expiresAt = new Date(row.expiresAt), now = new Date(row.databaseNow);
  if (!Number.isFinite(expiresAt.getTime()) || !Number.isFinite(now.getTime())
    || typeof row.amountCents !== 'number' || !Number.isSafeInteger(row.amountCents) || row.amountCents < 0
    || typeof row.currency !== 'string' || !/^[A-Z]{3}$/.test(row.currency)
    || !boundedToken(row.modelId,128) || !boundedToken(row.mode,64)
    || typeof row.outputCount !== 'number' || !Number.isSafeInteger(row.outputCount) || row.outputCount < 1 || row.outputCount > 15
    || typeof row.referenceCount !== 'number' || !Number.isSafeInteger(row.referenceCount) || row.referenceCount < 0 || row.referenceCount > 50) return null;
  const roles = Array.isArray(row.referenceRoles) ? row.referenceRoles.filter((role): role is StudioConversationQuoteFacts['referenceRoles'][number] =>
    typeof role === 'string' && referenceRoles.has(role as StudioConversationQuoteFacts['referenceRoles'][number])) : [];
  const settings = projectStudioQuoteSettings(row.settings,roles.includes('voice_sample'));
  const outputDurationSec=row.surface==='video'?positiveDuration(row.outputDurationSec):undefined;
  const sourceVideoOutput=row.surface==='video'?recordedGenerationSourceVideoOutput({canonicalPricing:{meta:{seedanceEditSource:row.sourceVideoOutput}}}):undefined;
  return {price:customerDisplayPrice(row.amountCents,row.currency),expiresAt:expiresAt.toISOString(),
    expiredUnconfirmedQuote:row.quoteState === 'expired' || (row.quoteState === 'prepared' && expiresAt.getTime() <= now.getTime()),
    modelId:row.modelId,mode:row.mode,settings,outputCount:row.outputCount,
    ...(outputDurationSec===undefined?{}:{outputDurationSec}),
    ...(sourceVideoOutput?{sourceVideoOutput}:{}),
    referenceCount:row.referenceCount,referenceRoles:[...new Set(roles)]};
}

/** Recorded customer facts only. Scope is enforced by the reader; no pricing or purchase authority lives here. */
export function projectStudioConversationQuotes(rows: readonly StudioConversationQuoteRow[]): NonNullable<StudioConversationProject['generations']> {
  return rows.map((row,index) => {
    const summary = {quoteId:row.quoteId,surface:row.surface,quoteState:row.quoteState,jobId:row.jobId,status:row.status};
    const quote = index < MAX_QUOTE_FACTS ? safeQuoteFacts(row) : null;
    const failed = ['failed','error','errored','aborted','cancelled','canceled','timed_out','timeout','provider_polling_stalled'].includes(row.status??'');
    const failure = failed ? {message:getKnownGenerationFailureMessage({message:row.failureMessage,
      failureCode:getVideoFailureCodeFromSettingsSnapshot(row.failureSettings)})??getGenerationFailureFallbackMessage()} : undefined;
    const walletRefund = typeof row.refundAmountCents==='number'&&Number.isSafeInteger(row.refundAmountCents)&&row.refundAmountCents>0
      &&typeof row.refundCurrency==='string'&&/^[A-Z]{3}$/.test(row.refundCurrency)
      ? customerDisplayPrice(row.refundAmountCents,row.refundCurrency) : undefined;
    return {...summary,...(quote?{quote}:{}),...(failure?{failure}:{}),...(walletRefund?{walletRefund}:{})};
  });
}
