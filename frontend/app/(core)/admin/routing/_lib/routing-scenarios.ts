import { falBackedInputExamples } from './fal-backed-input-examples';
import { wanInputExamples } from './wan-input-examples';
import { type ComparisonRequest, quoteComparisonRequest } from './comparison-offers';
import { getBaseEngineIncludingHidden } from '@/lib/engines';

const wan: ComparisonRequest = {
  promptCharacters: 'Example prompt'.length,
  engineId: 'wan-3-prime',
  mode: 't2v',
  durationSec: 15,
  resolution: '480p',
  aspectRatio: '16:9',
  images: 0,
  hasStartFrame: false,
  hasEndFrame: false,
  hasUnpricedOptions: false,
  requiresDirectControls: false,
  hasVideo: false,
  hasAudioReference: false,
  hasDocument: false,
  inputVideoSeconds: 0,
  audioEnabled: true,
};
const ownedWan = { ...wan, ownedReferenceImages: true, hasSeed: false, promptExpansionEnabled: true };
const h3References = { ...wan, engineId: 'minimax-h3', mode: 'ref2v', resolution: '480p', aspectRatio: '21:9',
  h3PromptExpansion: 'balanced', hasSeed: false, ownedReferenceImages: true };
const kling = { ...wan, engineId: 'kling-3-pro', durationSec: 5, resolution: '1080p' };

function scenario(id: string, label: string, request: ComparisonRequest) {
  const quote = quoteComparisonRequest(request);
  if (!quote || quote.baselineMicros < 0)
    throw new Error('Missing purchase policy or baseline for scenario ' + id);
  const seconds = request.hasVideo
    ? request.inputVideoSeconds + ' s input + ' + request.durationSec + ' s output'
    : request.durationSec + ' s';
  const settings = [
    seconds,
    request.resolution,
    request.aspectRatio ?? (request.hasStartFrame ? 'frame aspect' : ''),
    request.images > 0 && !request.hasStartFrame ? request.images + (request.images === 1 ? ' reference' : ' references') : '',
    typeof request.audioEnabled === 'boolean' ? (request.audioEnabled ? 'audio on' : 'audio off') : '',
    request.h3PromptExpansion === 'disabled' ? 'prompt expansion off' : request.h3PromptExpansion === 'balanced' ? 'Balanced expansion' : '',
    request.observedVideoTokens ? request.observedVideoTokens.toLocaleString('en-US') + ' observed tokens' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    id,
    label,
    settings,
    inputExamples: [...wanInputExamples(request), ...falBackedInputExamples(request, quote.candidates)],
    engineId: request.engineId,
    engineLabel: getBaseEngineIncludingHidden(request.engineId)?.label ?? request.engineId,
    priceAssumption: request.engineId === 'wan-3'
      ? 'With the assumed 30% Alibaba discount this request would cost $' + (quote.baselineMicros * 0.7 / 1e6).toFixed(2) + '.'
        + (request.audioEnabled === false ? ' BotSmart requires a live host estimate that honors the mute switch.' : '')
      : request.engineId === 'minimax-h3' && request.h3PromptExpansion === 'balanced'
        ? 'WaveSpeed uses prompt_extend=true as an approximation of Fal’s Balanced mode. Estimates use the standard VideoRouter fee.'
        : null,
    strategy: quote.strategy,
    candidates: quote.candidates,
    ceiling: quote.baselineMicros,
  };
}
export type RoutingScenario = ReturnType<typeof scenario>;

export function routingScenarios(): RoutingScenario[] {
  return [
    scenario('text', 'Text to video', { ...wan, hasSeed: false, promptExpansionEnabled: true }),
    scenario('botSmart-short', 'Two-second text pilot · BotSmart', {
      ...wan, durationSec: 2, hasSeed: false, promptExpansionEnabled: true,
    }),
    scenario('botsmart-720-text', '720p text · BotSmart', { ...wan, resolution: '720p', durationSec: 30, hasSeed: false, promptExpansionEnabled: true }),
    scenario('reference', 'One reference image', {
      ...wan,
      mode: 'ref2v',
      durationSec: 4,
      resolution: '720p',
      hasSeed: false, promptExpansionEnabled: true, ownedReferenceImages: true,
      images: 1,
    }),
    scenario('start-frame', 'Start image', { ...ownedWan, firstFrameAspectRatio: '16:9', mode: 'i2v', images: 1, hasStartFrame: true }),
    scenario('frame-pair', 'First and last frames', {
      ...ownedWan, firstFrameAspectRatio: '16:9', mode: 'i2v', images: 1, hasStartFrame: true, hasEndFrame: true,
    }),
    scenario('prime-portrait-frames', 'What if · portrait first and last frames at 1080p', {
      ...ownedWan, mode: 'i2v', images: 1, hasStartFrame: true, hasEndFrame: true,
      durationSec: 8, resolution: '1080p', aspectRatio: '9:16', firstFrameAspectRatio: '9:16',
    }),
    scenario('two-references', 'Two reference images', { ...ownedWan, mode: 'ref2v', durationSec: 30, images: 2 }),
    scenario('video', 'Reference video', {
      referenceVideoSeconds: [5],
      ...wan,
      mode: 'ref2v',
      durationSec: 5,
      resolution: '720p',
      hasVideo: true,
      inputVideoSeconds: 5,
    }),
    scenario('extend', 'Extend video', {
      ...wan,
      mode: 'extend',
      referenceVideoSeconds: [5],
      durationSec: 5,
      resolution: '720p',
      hasVideo: true,
      inputVideoSeconds: 5,
    }),
    scenario('standard-reference', 'One reference image · list prices', {
      ...wan, engineId: 'wan-3', mode: 'ref2v', images: 1, durationSec: 30, aspectRatio: '9:16',
      hasSeed: false, promptExpansionEnabled: true, ownedReferenceImages: true,
    }),
    scenario('standard-1080-reference', 'One image · 15 seconds at 1080p', {
      ...ownedWan, engineId: 'wan-3', mode: 'ref2v', images: 1, durationSec: 15, resolution: '1080p',
    }),
    scenario('standard-seven-references', 'Seven images · 27 seconds at 480p', {
      ...ownedWan, engineId: 'wan-3', mode: 'ref2v', images: 7, durationSec: 27, aspectRatio: '9:16',
    }),
    scenario('standard-image', 'Start image · list prices', {
      ...ownedWan, engineId: 'wan-3', firstFrameAspectRatio: '16:9', mode: 'i2v', images: 1, hasStartFrame: true, durationSec: 5,
      resolution: '720p', audioEnabled: false,
    }),
    scenario('standard-text', 'Text to video · list prices', { ...ownedWan, engineId: 'wan-3', durationSec: 30, aspectRatio: '9:16' }),
    scenario('standard-source', 'Five-second source video', {
      ...wan, engineId: 'wan-3', mode: 'ref2v', durationSec: 5, resolution: '720p',
      hasVideo: true, inputVideoSeconds: 5, referenceVideoSeconds: [5],
    }),
    scenario('h3-balanced-wavespeed', 'Two owned references · WaveSpeed via VideoRouter', {
      ...h3References, images: 2, durationSec: 15,
    }),
    scenario('h3-two-references-10s', 'Two images · 10 seconds at 480p', {
      ...h3References, images: 2, durationSec: 10,
    }),
    scenario('h3-2k', '2K text to video', {
      ...wan, engineId: 'minimax-h3', resolution: '2K', durationSec: 5, aspectRatio: '21:9', promptCharacters: 120, h3PromptExpansion: 'disabled',
    }),
    scenario('h3-six-images', 'Six reference images', {
      ...h3References, resolution: '768p', images: 6, durationSec: 10, h3PromptExpansion: 'disabled',
    }),
    scenario('h3-768-two-references', 'Two images · 10 seconds at 768p', {
      ...h3References, resolution: '768p', images: 2, durationSec: 10,
    }),
    scenario('h3-768-nine-references', 'Nine images · 5 seconds at 768p', {
      ...h3References, resolution: '768p', images: 9, durationSec: 5,
    }),
    scenario('h3-square-seven', 'What if · seven images in a square clip', {
      ...h3References, images: 7, durationSec: 7, resolution: '768p', aspectRatio: '1:1',
    }),
    scenario('h3-native-frames', 'Start and end frames · native framing', {
      ...h3References, mode: 'i2v', images: 1, aspectRatio: null, hasStartFrame: true, hasEndFrame: true, h3PromptExpansion: 'disabled',
    }),
    scenario('h3-max-balanced-references', 'Two image references · SandBase Balanced default', {
      ...h3References, engineId: 'minimax-h3-max', durationSec: 10, resolution: '768p', aspectRatio: '16:9',
      images: 2, referenceTokenBudget: 3200,
    }),
    scenario('h3-max-text', 'Text to video', {
      ...wan, engineId: 'minimax-h3-max', durationSec: 5, resolution: '768p', promptCharacters: 120, h3PromptExpansion: 'disabled',
    }),
    scenario('h3-max-frame', 'Start frame', {
      ...wan, engineId: 'minimax-h3-max', mode: 'i2v', hasStartFrame: true, images: 1,
      aspectRatio: null, resolution: '1080p', durationSec: 10, promptCharacters: 120, h3PromptExpansion: 'disabled',
    }),
    scenario('h3-references', 'Three reference images', {
      ...h3References, images: 3, durationSec: 10,
    }),
    scenario('h3-text', 'Text to video', { ...h3References, mode: 't2v', images: 0 }),
    scenario('seedance-reference', 'Image reference · observed usage', {
      ...wan, engineId: 'seedance-2-5', mode: 'ref2v', images: 1, durationSec: 22, resolution: '720p', observedVideoTokens: 476100,
    }),
    scenario('seedance-text', 'Text to video · observed usage', {
      ...wan, engineId: 'seedance-2-5', durationSec: 7, aspectRatio: 'auto', observedVideoTokens: 67652,
    }),
    scenario('seedance-image', 'Start image · observed usage', {
      ...wan, engineId: 'seedance-2-5', mode: 'i2v', images: 1, hasStartFrame: true, durationSec: 4,
      aspectRatio: '3:4', audioEnabled: false, observedVideoTokens: 39927,
    }),
    scenario('omni-reference', 'Two reference images', {
      ...kling,
      engineId: 'kling-o3-pro',
      mode: 'ref2v',
      durationSec: 10,
      images: 2,
      aspectRatio: '1:1',
    }),
    scenario('kling-v4-sandbase', 'Three reference images · SandBase', {
      ...wan, engineId: 'kling-v4', mode: 'ref2v', images: 3, resolution: '720p', durationSec: 30,
      aspectRatio: '16:9', hasSeed: false, ownedReferenceImages: true,
    }),
    scenario('kling-v4-text', 'Portrait text to video · 1080p', {
      ...wan, engineId: 'kling-v4', durationSec: 10, resolution: '1080p', aspectRatio: '9:16', hasSeed: false,
    }),
    scenario('kling-v4-four-references', 'Four images · 10 seconds at 720p', {
      ...wan, engineId: 'kling-v4', mode: 'ref2v', images: 4, resolution: '720p', durationSec: 10,
      hasSeed: false, ownedReferenceImages: true,
    }),
    scenario('kling-v4-square-text', 'What if · square text to video at 1080p', {
      ...wan, engineId: 'kling-v4', durationSec: 6, resolution: '1080p', aspectRatio: '1:1', hasSeed: false,
    }),
    scenario('kling-text', 'Text to video', kling),
    scenario('kling-image', 'Start image', { ...kling, mode: 'i2v', images: 1, audioEnabled: false }),
    scenario('kling-camera', 'Start image with camera control', {
      ...kling,
      mode: 'i2v',
      images: 1,
      requiresDirectControls: true,
    }),
  ];
}
