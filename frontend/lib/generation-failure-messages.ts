import { imageQueueFailure } from './image-queue-messages';
import { CONTENT_POLICY_VIOLATION, GENERATION_SERVICE_ERROR } from './video-failure-codes';
import { findGenerationIssue, generationIssues } from './generation-issue-guidance';
import { getSeedanceFailureMessage, seedanceFailureCodeFromMessage } from './seedance-failure-messages';
import { getWanImageFailureMessage } from './wan-image-failure-messages';

type Locale = 'en' | 'fr' | 'es';
const copy = {
  en: {
    outputImage: 'A generated image was blocked by safety checks. Change the prompt before trying again.',
    refund: 'Refund',
    duration: 'A reference video exceeds the input limit of 15 seconds. Shorten or replace the reference video before trying again. Changing the output duration does not shorten the reference video.',
    combined: 'The combined duration of the reference videos exceeds the input limit of 15 seconds. Shorten or remove a reference video before trying again.',
    safety: 'This request was blocked by safety checks. The model did not specify which part was flagged. Review the prompt and any reference images, video, or audio before trying again.',
    googleSafety: 'Google blocked this request during safety checks. Review the prompt and reference media before trying again.',
    googleImageOutputBlocked: 'Google blocked the generated image during its moderation checks.',
    googleImageRequestBlocked: 'Google stopped image generation during its moderation checks.',
    googleImageRefunded: 'The amount was returned to your wallet.',
    unverified: 'We could not verify the duration of a reference video. Upload it again before generating.',
    measured: 'Measured duration: {duration} seconds.',
    noCharge: 'No credits were charged.',
    referenceDownload: 'The video model could not download the reference image. Select the image again or upload it before retrying.',
    referenceLink: 'This reference link cannot be used. Import the original file into MaxVideoAI before preparing a new request.',
    imageSmall: 'The reference image is too small. Use an image with each side at least 256 pixels before trying again.',
    imageRatio: 'The reference image is too wide or too tall. Crop or pad it to a width/height ratio between 0.4 and 2.5 before trying again.',
    modeUnavailable: 'This video editing mode is currently unavailable. Choose another model or contact support.',
    start: 'MaxVideoAI could not start this render. Choose another model or contact support with your request ID if the problem continues.',
    generic: 'MaxVideoAI could not complete this render. Contact support with your request ID if the problem continues.',
    promptBlocked: 'The prompt was blocked by safety checks. Change the prompt before trying again.',
    referenceBlocked: 'A reference image was blocked by safety checks. Replace the reference image before trying again.',
    videoBlocked: 'A reference video was blocked by safety checks. Replace the reference video before trying again.',
    audioBlocked: 'A reference audio file was blocked by safety checks. Replace the audio reference before trying again.',
    image: 'image',
    images: 'images',
  },
  fr: {
    outputImage: 'Une image générée a été bloquée par les contrôles de sécurité. Modifiez le prompt avant de réessayer.',
    refund: 'Remboursement',
    duration: 'Une vidéo de référence dépasse la limite d’entrée de 15 secondes. Raccourcissez ou remplacez cette vidéo avant de réessayer. Modifier la durée de sortie ne raccourcit pas la vidéo de référence.',
    combined: 'La durée cumulée des vidéos de référence dépasse la limite d’entrée de 15 secondes. Raccourcissez ou retirez une vidéo de référence avant de réessayer.',
    safety: 'Le modèle a refusé cette demande lors des contrôles de sécurité, sans préciser quel élément a été signalé. Vérifiez le prompt et les images, vidéos ou fichiers audio de référence avant de réessayer.',
    googleSafety: 'Google a refusé cette demande lors de ses contrôles de modération. Vérifiez le prompt et les médias de référence avant de réessayer.',
    googleImageOutputBlocked: 'Google a bloqué l’image générée lors de ses contrôles de modération.',
    googleImageRequestBlocked: 'Google a interrompu la génération lors de ses contrôles de modération.',
    googleImageRefunded: 'Le montant a été recrédité sur votre portefeuille.',
    unverified: 'Nous n’avons pas pu vérifier la durée d’une vidéo de référence. Importez-la à nouveau avant de générer.',
    measured: 'Durée mesurée : {duration} secondes.',
    noCharge: 'Aucun crédit n’a été débité.',
    referenceDownload: 'Le modèle vidéo n’a pas pu télécharger l’image de référence. Sélectionnez-la à nouveau ou importez-la avant de réessayer.',
    referenceLink: 'Ce lien de référence ne peut pas être utilisé. Importez le fichier original dans MaxVideoAI avant de préparer une nouvelle demande.',
    imageSmall: 'L’image de référence est trop petite. Utilisez une image dont chaque côté mesure au moins 256 pixels avant de réessayer.',
    imageRatio: 'L’image de référence est trop large ou trop haute. Recadrez-la ou ajoutez des marges pour obtenir un rapport largeur/hauteur compris entre 0,4 et 2,5 avant de réessayer.',
    modeUnavailable: 'Ce mode de modification vidéo est actuellement indisponible. Choisissez un autre modèle ou contactez le support.',
    start: 'MaxVideoAI n’a pas pu démarrer ce rendu. Choisissez un autre modèle ou contactez le support avec l’identifiant de la demande si le problème persiste.',
    generic: 'MaxVideoAI n’a pas pu terminer ce rendu. Contactez le support avec l’identifiant de la demande si le problème persiste.',
    promptBlocked: 'Le prompt a été bloqué par les contrôles de sécurité. Modifiez le prompt avant de réessayer.',
    referenceBlocked: 'Une image de référence a été bloquée par les contrôles de sécurité. Remplacez cette image avant de réessayer.',
    videoBlocked: 'Une vidéo de référence a été bloquée par les contrôles de sécurité. Remplacez cette vidéo avant de réessayer.',
    audioBlocked: 'Un fichier audio de référence a été bloqué par les contrôles de sécurité. Remplacez ce fichier avant de réessayer.',
    image: 'image',
    images: 'images',
  },
  es: {
    outputImage: 'Una imagen generada ha sido bloqueada por los controles de seguridad. Cambia el prompt antes de intentarlo de nuevo.',
    refund: 'Reembolso',
    duration: 'Un video de referencia supera el límite de entrada de 15 segundos. Recorta o sustituye ese video antes de intentarlo de nuevo. Cambiar la duración de salida no acorta el video de referencia.',
    combined: 'La duración total de los videos de referencia supera el límite de entrada de 15 segundos. Recorta o elimina un video de referencia antes de intentarlo de nuevo.',
    safety: 'El modelo ha rechazado esta solicitud en los controles de seguridad sin indicar qué elemento se ha marcado. Revisa el prompt y las imágenes, los videos o el audio de referencia antes de intentarlo de nuevo.',
    googleSafety: 'Google ha rechazado esta solicitud durante sus controles de moderación. Revisa el prompt y los medios de referencia antes de intentarlo de nuevo.',
    googleImageOutputBlocked: 'Google bloqueó la imagen generada durante sus controles de moderación.',
    googleImageRequestBlocked: 'Google detuvo la generación de la imagen durante sus controles de moderación.',
    googleImageRefunded: 'El monto se ha devuelto a tu billetera.',
    unverified: 'No hemos podido verificar la duración de un video de referencia. Vuelve a subirlo antes de generar.',
    measured: 'Duración medida: {duration} segundos.',
    noCharge: 'No se han descontado créditos.',
    referenceDownload: 'El modelo de video no pudo descargar la imagen de referencia. Vuelve a seleccionarla o súbela antes de intentarlo de nuevo.',
    referenceLink: 'Este enlace de referencia no se puede utilizar. Importa el archivo original en MaxVideoAI antes de preparar una nueva solicitud.',
    imageSmall: 'La imagen de referencia es demasiado pequeña. Utiliza una imagen con al menos 256 píxeles por lado antes de intentarlo de nuevo.',
    imageRatio: 'La imagen de referencia es demasiado ancha o alta. Recórtala o añade márgenes para obtener una relación de ancho/alto entre 0,4 y 2,5 antes de intentarlo de nuevo.',
    modeUnavailable: 'Este modo de edición de video no está disponible actualmente. Elige otro modelo o contacta con soporte.',
    start: 'MaxVideoAI no ha podido iniciar este renderizado. Elige otro modelo o contacta con soporte con el identificador de la solicitud si el problema persiste.',
    generic: 'MaxVideoAI no ha podido completar este renderizado. Contacta con soporte con el identificador de la solicitud si el problema persiste.',
    promptBlocked: 'El prompt ha sido bloqueado por los controles de seguridad. Cambia el prompt antes de intentarlo de nuevo.',
    referenceBlocked: 'Una imagen de referencia ha sido bloqueada por los controles de seguridad. Sustituye esa imagen antes de intentarlo de nuevo.',
    videoBlocked: 'Los controles de seguridad han bloqueado un video de referencia. Sustitúyelo antes de volver a intentarlo.',
    audioBlocked: 'Los controles de seguridad han bloqueado un archivo de audio de referencia. Sustitúyelo antes de volver a intentarlo.',
    image: 'imagen',
    images: 'imágenes',
  },
} satisfies Record<Locale, Record<string, string>>;

export const GOOGLE_IMAGE_MODERATION_MESSAGES = {
  output: copy.en.googleImageOutputBlocked,
  request: copy.en.googleImageRequestBlocked,
};

function localeKey(locale = 'en'): Locale {
  return locale.startsWith('fr') ? 'fr' : locale.startsWith('es') ? 'es' : 'en';
}

export function localizeGoogleImageModerationMessage(
  message: string | null | undefined,
  locale = 'en',
  refundRecorded = false,
): string | null {
  const normalized = message?.trim() ?? '';
  // Agent status can append recovery instructions. Match the fixed first sentence.
  const sentenceEnd = normalized.indexOf('. ');
  const reason = sentenceEnd < 0 ? normalized : normalized.slice(0, sentenceEnd + 1);
  const key = reason === GOOGLE_IMAGE_MODERATION_MESSAGES.output ? 'googleImageOutputBlocked'
    : reason === GOOGLE_IMAGE_MODERATION_MESSAGES.request ? 'googleImageRequestBlocked' : null;
  if (!key) return null;
  const includesRefund = normalized === `${reason} ${copy.en.googleImageRefunded}`;
  const text = copy[localeKey(locale)];
  return includesRefund || refundRecorded ? `${text[key]} ${text.googleImageRefunded}` : text[key];
}

export function getGeneratedImageFailureMessage(message: string | null | undefined, locale = 'en'): string | null {
  if (message?.trim() === 'Seedream blocked the generated image during safety checks. Review the prompt and any reference images before trying again.') {
    return copy[localeKey(locale)].outputImage;
  }
  return /^(?:Green net check rejected image \(output\)|(?:A )?generated image was blocked by safety checks\.(?: Change the prompt before trying again\.)?)$/i.test(message?.trim() ?? '')
    ? copy[localeKey(locale)].outputImage : null;
}

/** Project known refund reasons without changing any ledger fields or inventing a refund. */
export function localizeGenerationRefundDescription(description: string | null, locale: string, failureCode?: string | null): string | null {
  if (!description) return description;
  if (description === 'Voice Over refund' && failureCode) {
    const reason = getKnownGenerationFailureMessage({ failureCode });
    if (reason) description = `Refund Voice Over - ${reason}`;
  }
  const match = description.match(/^Refund (.+?)(?: - (\d+)s| - (\d+) images?)? - (.+)$/);
  if (!match) return description;
  // A field-level refusal does not establish why a model blocked the reference.
  const input = !failureCode ? getInputFailureMessage({ message: match[4], locale }) : null;
  // Short legacy Seedance reasons need the model context.
  const reason = input ?? getSeedanceFailureMessage({ failureCode, message: `${match[1]} ${match[4]}`, locale })
    ?? getKnownGenerationFailureMessage({ failureCode, message: match[4], locale })
    ?? getGenerationFailureFallbackMessage(locale);
  const language = localeKey(locale);
  const quantity = match[3] ? `${match[3]} ${copy[language][match[3] === '1' ? 'image' : 'images']}` : null;
  return language === 'en'
    ? `Refund ${match[1]}${match[2] ? ` - ${match[2]}s` : quantity ? ` - ${quantity}` : ''} - ${reason}`
    : `${copy[language].refund} ${match[1]}${match[2] ? ` · ${match[2]} s` : quantity ? ` · ${quantity}` : ''} — ${reason}`;
}

export function getGenerationFailureFallbackMessage(locale = 'en'): string {
  return copy[localeKey(locale)].generic;
}

/** Only fields with an unambiguous input role can identify a rejected reference. */
export function contentCheckInputCode(field: string) {
  const key = field.replace(/^input\./, '').replace(/(_urls)\.\d+$/, '$1');
  if (key === 'prompt') return 'prompt_blocked';
  if (/^(?:image_urls?|start_image_url|end_image_url|reference_image_urls?)$/.test(key)) return 'reference_image_blocked';
  if (/^(?:video_urls?|reference_video_urls?)$/.test(key)) return 'reference_video_blocked';
  if (/^(?:audio_urls?|reference_audio_urls?)$/.test(key)) return 'reference_audio_blocked';
  return null;
}

export function contentCheckCodeFromMessage(message: string) {
  const match = /^(?:((?:input\.)?[a-z_]+(?:\.\d+)?):\s*)?The content could not be processed because it contained material flagged by a content checker\.$/i.exec(message);
  return match ? contentCheckInputCode(match[1]?.toLowerCase() ?? '') ?? 'moderation' : null;
}

type GenerationFailureInput = {
  failureCode?: string | null;
  message?: string | null;
  locale?: string;
};

export function getInputFailureMessage(params: GenerationFailureInput): string | null {
  return resolveInputFailure(params)?.message ?? null;
}

function resolveInputFailure(params: GenerationFailureInput) {
  const message = params.message?.trim() ?? '';
  const text = copy[localeKey(params.locale)];
  if (params.failureCode === 'prompt_blocked' || /^Green net check rejected text \(input\)$/i.test(message)
    || /^(?:Seedream blocked the prompt during safety checks\.|Prompt was blocked by safety checks\.|The prompt was blocked by safety checks\.)/i.test(message)) {
    return { code: 'prompt_blocked', message: text.promptBlocked };
  }
  if (params.failureCode === 'reference_image_blocked' || /^Green net check rejected image \(input\)$/i.test(message)
    || /^(?:Seedream blocked the reference image during safety checks\.|Reference image was blocked by safety checks\.|A reference image was blocked by safety checks\.)/i.test(message)) {
    return { code: 'reference_image_blocked', message: text.referenceBlocked };
  }
  if (params.failureCode === 'reference_video_blocked' || message === copy.en.videoBlocked) {
    return { code: 'reference_video_blocked', message: text.videoBlocked };
  }
  if (params.failureCode === 'reference_audio_blocked' || message === copy.en.audioBlocked) {
    return { code: 'reference_audio_blocked', message: text.audioBlocked };
  }
  if (params.failureCode === 'reference_download_failed' || message === copy.en.referenceDownload) {
    return { code: 'reference_download_failed', message: text.referenceDownload };
  }
  return null;
}

export function getKnownGenerationFailureMessage(params: GenerationFailureInput): string | null {
  return getKnownGenerationFailure(params)?.message ?? null;
}

/** Preserve a public reason when the matcher has one. Never parse the translated text. */
export function getKnownGenerationFailure(params: GenerationFailureInput): { message: string; code?: string } | null {
  const known = resolveGenerationFailure(params);
  return typeof known === 'string' ? { message: known } : known;
}

/** Only public templates or vetted codes may cross the diagnostics boundary. */
function resolveGenerationFailure(params: GenerationFailureInput) {
  const language = localeKey(params.locale);
  const safety = { code: CONTENT_POLICY_VIOLATION, message: copy[language].safety };
  if (params.failureCode === CONTENT_POLICY_VIOLATION) return safety;
  if (params.failureCode === GENERATION_SERVICE_ERROR) {
    return { code: GENERATION_SERVICE_ERROR, message: generationIssues.service[language] };
  }
  const typedInput = resolveInputFailure({ failureCode: params.failureCode, locale: params.locale });
  if (typedInput) return typedInput;
  const seedance = getSeedanceFailureMessage(params);
  if (seedance) {
    const code = params.failureCode && getSeedanceFailureMessage({ failureCode: params.failureCode })
      ? params.failureCode : seedanceFailureCodeFromMessage(params.message);
    return { code: code ?? undefined, message: seedance };
  }
  const wanImage = getWanImageFailureMessage(params.message, params.locale);
  if (wanImage) return wanImage;
  const queueFailure = imageQueueFailure(params.message, params.locale);
  if (queueFailure) return queueFailure;
  const googleImage = localizeGoogleImageModerationMessage(params.message, params.locale);
  if (googleImage) return googleImage;
  const outputImage = getGeneratedImageFailureMessage(params.message, params.locale);
  if (outputImage) return { code: 'output_image_blocked', message: outputImage };
  const text = copy[localeKey(params.locale)];
  const message = params.message?.trim() ?? '';
  if (params.failureCode === 'moderation' || message === CONTENT_POLICY_VIOLATION) return safety;
  const inputFailure = resolveInputFailure(params);
  if (inputFailure) return inputFailure;
  if (params.failureCode === 'output_video_blocked') return { code: params.failureCode, message: generationIssues.outputVideo[language] };
  if (params.failureCode === 'output_image_blocked') return { code: params.failureCode, message: text.outputImage };
  const issue = findGenerationIssue(message, params.failureCode);
  if (issue) return { code: issue.code, message: issue[language] };
  const contentCode = contentCheckCodeFromMessage(message);
  if (contentCode) return resolveInputFailure({ failureCode: contentCode, locale: params.locale }) ?? safety;
  if (['reference_link_unsupported', 'IMAGE_HOST_NOT_ALLOWED'].includes(params.failureCode ?? '')
    || /^This reference link cannot be used\./i.test(message)) {
    return { code: 'reference_link_unsupported', message: text.referenceLink };
  }
  if (params.failureCode === 'LUMA_MODE_UNAVAILABLE'
    || /^This video editing mode is currently unavailable\./i.test(message)) {
    return { code: 'LUMA_MODE_UNAVAILABLE', message: text.modeUnavailable };
  }
  if (/^Image dimensions are too small\. Minimum dimensions are 256x256 pixels\.$/i.test(message)
    || /^The reference image is too small\./i.test(message)) return text.imageSmall;
  if (/^The aspect ratio of the image should be between 0\.4 and 2\.5\.$/i.test(message)
    || /^The reference image is too wide or too tall\./i.test(message)) return text.imageRatio;
  if (/^(?:MaxVideoAI could not start this render\.|Render could not start\.)/i.test(message)) return text.start;
  if (/^(?:MaxVideoAI could not complete this render\.|Render could not be completed\.)/i.test(message)) return text.generic;
  // Known historical H3 input rejection; no conclusion about a stored clip's actual duration.
  if (/^Video duration exceeds the maximum allowed\. Maximum is 15(?:\.0+)? seconds\.$/i.test(message)) return text.duration;
  if (/^Google blocked this request during safety checks\./i.test(message)) return text.googleSafety;
  if (/responsible ai|sensitive words|content policy|policy violation|safety|moderation|prohibited|blocked/i.test(message)) return safety;
  return null;
}

export function getMinimaxReferenceValidationMessage(params: {
  engineId: string;
  error?: unknown;
  field?: unknown;
  durationSec?: unknown;
  locale: string;
}): string | null {
  if (params.engineId !== 'minimax-h3') return null;
  const locale = localeKey(params.locale);
  const text = copy[locale];
  if (['image_url', 'end_image_url', 'reference_image_urls'].includes(String(params.field))) {
    if (params.error === 'MEDIA_DIMENSIONS_TOO_SMALL') return `${text.imageSmall} ${text.noCharge}`;
    if (params.error === 'MEDIA_ASPECT_RATIO_UNSUPPORTED') return `${text.imageRatio} ${text.noCharge}`;
  }
  if (params.field !== 'reference_video_urls') return null;
  if (params.error === 'MEDIA_DURATION_UNVERIFIED') return `${text.unverified} ${text.noCharge}`;
  if (!['MEDIA_DURATION_UNSUPPORTED', 'MEDIA_COMBINED_DURATION_EXCEEDED'].includes(String(params.error))
    || typeof params.durationSec !== 'number' || !Number.isFinite(params.durationSec) || params.durationSec <= 15) return null;
  const reason = params.error === 'MEDIA_COMBINED_DURATION_EXCEEDED' ? text.combined : text.duration;
  const measured = text.measured.replace('{duration}', new Intl.NumberFormat(locale, { maximumFractionDigits: 6 }).format(params.durationSec));
  return `${reason} ${measured} ${text.noCharge}`;
}
