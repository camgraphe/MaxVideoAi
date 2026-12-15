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
    ? request.inputVideoSeconds + ' s en entrée + ' + request.durationSec + ' s en sortie'
    : request.durationSec + ' s';
  const settings = [
    seconds,
    request.resolution,
    request.aspectRatio ?? (request.hasStartFrame ? 'format de l’image' : ''),
    request.images > 0 && !request.hasStartFrame ? request.images + (request.images === 1 ? ' référence' : ' références') : '',
    typeof request.audioEnabled === 'boolean' ? (request.audioEnabled ? 'audio activé' : 'sans audio') : '',
    request.h3PromptExpansion === 'disabled' ? 'sans enrichissement' : request.h3PromptExpansion === 'balanced' ? 'enrichissement Balanced' : '',
    request.observedVideoTokens ? request.observedVideoTokens.toLocaleString('fr-FR') + ' jetons observés' : '',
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
      ? 'Avec une remise Alibaba hypothétique de 30 %, coût en USD de ' + (quote.baselineMicros * 0.7 / 1e6).toFixed(2).replace('.',',') + '.'
        + (request.audioEnabled === false ? ' BotSmart requiert un devis en direct qui respecte le réglage audio.' : '')
      : request.engineId === 'minimax-h3' && request.h3PromptExpansion === 'balanced'
        ? 'Le paramètre prompt_extend=true de WaveSpeed donne une approximation du mode Balanced de Fal. Les estimations incluent les frais habituels de VideoRouter.'
        : null,
    strategy: quote.strategy,
    candidates: quote.candidates,
    ceiling: quote.baselineMicros,
  };
}
export type RoutingScenario = ReturnType<typeof scenario>;

export function routingScenarios(): RoutingScenario[] {
  return [
    scenario('text', 'Texte vers vidéo', { ...wan, hasSeed: false, promptExpansionEnabled: true }),
    scenario('botSmart-short', 'Texte de 2 s · BotSmart', {
      ...wan, durationSec: 2, hasSeed: false, promptExpansionEnabled: true,
    }),
    scenario('botsmart-720-text', 'Texte 720p · BotSmart', { ...wan, resolution: '720p', durationSec: 30, hasSeed: false, promptExpansionEnabled: true }),
    scenario('reference', 'Une image de référence', {
      ...wan,
      mode: 'ref2v',
      durationSec: 4,
      resolution: '720p',
      hasSeed: false, promptExpansionEnabled: true, ownedReferenceImages: true,
      images: 1,
    }),
    scenario('start-frame', 'Image de départ', { ...ownedWan, firstFrameAspectRatio: '16:9', mode: 'i2v', images: 1, hasStartFrame: true }),
    scenario('frame-pair', 'Images de début et de fin', {
      ...ownedWan, firstFrameAspectRatio: '16:9', mode: 'i2v', images: 1, hasStartFrame: true, hasEndFrame: true,
    }),
    scenario('prime-portrait-frames', 'Hypothèse · début et fin en portrait 1080p', {
      ...ownedWan, mode: 'i2v', images: 1, hasStartFrame: true, hasEndFrame: true,
      durationSec: 8, resolution: '1080p', aspectRatio: '9:16', firstFrameAspectRatio: '9:16',
    }),
    scenario('two-references', 'Deux images de référence', { ...ownedWan, mode: 'ref2v', durationSec: 30, images: 2 }),
    scenario('video', 'Vidéo de référence', {
      referenceVideoSeconds: [5],
      ...wan,
      mode: 'ref2v',
      durationSec: 5,
      resolution: '720p',
      hasVideo: true,
      inputVideoSeconds: 5,
    }),
    scenario('extend', 'Prolonger une vidéo', {
      ...wan,
      mode: 'extend',
      referenceVideoSeconds: [5],
      durationSec: 5,
      resolution: '720p',
      hasVideo: true,
      inputVideoSeconds: 5,
    }),
    scenario('standard-reference', 'Une image de référence · prix publics', {
      ...wan, engineId: 'wan-3', mode: 'ref2v', images: 1, durationSec: 30, aspectRatio: '9:16',
      hasSeed: false, promptExpansionEnabled: true, ownedReferenceImages: true,
    }),
    scenario('standard-1080-reference', 'Une image · 15 s en 1080p', {
      ...ownedWan, engineId: 'wan-3', mode: 'ref2v', images: 1, durationSec: 15, resolution: '1080p',
    }),
    scenario('standard-seven-references', 'Sept images · 27 s en 480p', {
      ...ownedWan, engineId: 'wan-3', mode: 'ref2v', images: 7, durationSec: 27, aspectRatio: '9:16',
    }),
    scenario('standard-image', 'Image de départ · prix publics', {
      ...ownedWan, engineId: 'wan-3', firstFrameAspectRatio: '16:9', mode: 'i2v', images: 1, hasStartFrame: true, durationSec: 5,
      resolution: '720p', audioEnabled: false,
    }),
    scenario('standard-text', 'Texte vers vidéo · prix publics', { ...ownedWan, engineId: 'wan-3', durationSec: 30, aspectRatio: '9:16' }),
    scenario('standard-source', 'Vidéo source de 5 s', {
      ...wan, engineId: 'wan-3', mode: 'ref2v', durationSec: 5, resolution: '720p',
      hasVideo: true, inputVideoSeconds: 5, referenceVideoSeconds: [5],
    }),
    scenario('h3-balanced-wavespeed', 'Deux références du compte · WaveSpeed via VideoRouter', {
      ...h3References, images: 2, durationSec: 15,
    }),
    scenario('h3-two-references-10s', 'Deux images · 10 s en 480p', {
      ...h3References, images: 2, durationSec: 10,
    }),
    scenario('h3-2k', 'Texte vers vidéo 2K', {
      ...wan, engineId: 'minimax-h3', resolution: '2K', durationSec: 5, aspectRatio: '21:9', promptCharacters: 120, h3PromptExpansion: 'disabled',
    }),
    scenario('h3-six-images', 'Six images de référence', {
      ...h3References, resolution: '768p', images: 6, durationSec: 10, h3PromptExpansion: 'disabled',
    }),
    scenario('h3-768-two-references', 'Deux images · 10 s en 768p', {
      ...h3References, resolution: '768p', images: 2, durationSec: 10,
    }),
    scenario('h3-768-nine-references', 'Neuf images · 5 s en 768p', {
      ...h3References, resolution: '768p', images: 9, durationSec: 5,
    }),
    scenario('h3-square-seven', 'Hypothèse · sept images dans un clip carré', {
      ...h3References, images: 7, durationSec: 7, resolution: '768p', aspectRatio: '1:1',
    }),
    scenario('h3-native-frames', 'Images de début et de fin · format natif', {
      ...h3References, mode: 'i2v', images: 1, aspectRatio: null, hasStartFrame: true, hasEndFrame: true, h3PromptExpansion: 'disabled',
    }),
    scenario('h3-max-balanced-references', 'Deux images de référence · SandBase Balanced', {
      ...h3References, engineId: 'minimax-h3-max', durationSec: 10, resolution: '768p', aspectRatio: '16:9',
      images: 2, referenceTokenBudget: 3200,
    }),
    scenario('h3-max-text', 'Texte vers vidéo', {
      ...wan, engineId: 'minimax-h3-max', durationSec: 5, resolution: '768p', promptCharacters: 120, h3PromptExpansion: 'disabled',
    }),
    scenario('h3-max-frame', 'Image de départ', {
      ...wan, engineId: 'minimax-h3-max', mode: 'i2v', hasStartFrame: true, images: 1,
      aspectRatio: null, resolution: '1080p', durationSec: 10, promptCharacters: 120, h3PromptExpansion: 'disabled',
    }),
    scenario('h3-references', 'Trois images de référence', {
      ...h3References, images: 3, durationSec: 10,
    }),
    scenario('h3-text', 'Texte vers vidéo', { ...h3References, mode: 't2v', images: 0 }),
    scenario('seedance-reference', 'Image de référence · usage observé', {
      ...wan, engineId: 'seedance-2-5', mode: 'ref2v', images: 1, durationSec: 22, resolution: '720p', observedVideoTokens: 476100,
    }),
    scenario('seedance-text', 'Texte vers vidéo · usage observé', {
      ...wan, engineId: 'seedance-2-5', durationSec: 7, aspectRatio: 'auto', observedVideoTokens: 67652,
    }),
    scenario('seedance-image', 'Image de départ · usage observé', {
      ...wan, engineId: 'seedance-2-5', mode: 'i2v', images: 1, hasStartFrame: true, durationSec: 4,
      aspectRatio: '3:4', audioEnabled: false, observedVideoTokens: 39927,
    }),
    scenario('omni-reference', 'Deux images de référence', {
      ...kling,
      engineId: 'kling-o3-pro',
      mode: 'ref2v',
      durationSec: 10,
      images: 2,
      aspectRatio: '1:1',
    }),
    scenario('kling-v4-sandbase', 'Trois images de référence · SandBase', {
      ...wan, engineId: 'kling-v4', mode: 'ref2v', images: 3, resolution: '720p', durationSec: 30,
      aspectRatio: '16:9', hasSeed: false, ownedReferenceImages: true,
    }),
    scenario('kling-v4-text', 'Texte vers vidéo en portrait · 1080p', {
      ...wan, engineId: 'kling-v4', durationSec: 10, resolution: '1080p', aspectRatio: '9:16', hasSeed: false,
    }),
    scenario('kling-v4-four-references', 'Quatre images · 10 s en 720p', {
      ...wan, engineId: 'kling-v4', mode: 'ref2v', images: 4, resolution: '720p', durationSec: 10,
      hasSeed: false, ownedReferenceImages: true,
    }),
    scenario('kling-v4-square-text', 'Hypothèse · vidéo carrée sur texte en 1080p', {
      ...wan, engineId: 'kling-v4', durationSec: 6, resolution: '1080p', aspectRatio: '1:1', hasSeed: false,
    }),
    scenario('kling-text', 'Texte vers vidéo', kling),
    scenario('kling-image', 'Image de départ', { ...kling, mode: 'i2v', images: 1, audioEnabled: false }),
    scenario('kling-camera', 'Image de départ et contrôle de la caméra', {
      ...kling,
      mode: 'i2v',
      images: 1,
      requiresDirectControls: true,
    }),
  ];
}
