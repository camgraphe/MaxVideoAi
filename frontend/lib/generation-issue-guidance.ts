// Match only known diagnostics and messages we emit. Never interpolate provider text into public copy.
type Guidance = { en: string; fr: string; es: string; receipt?: string; diagnostic?: RegExp; code?: string };

export const generationIssues = {
  voiceViolence: {
    code: 'voice_violence_flagged',
    en: 'The safety check blocked this voice request under the violence category. It did not identify a specific passage. Review the script before requesting a new take.',
    fr: 'Le contrôle de sécurité a bloqué cette voix off dans la catégorie « violence », sans préciser de passage. Relisez le texte avant de demander une nouvelle prise.',
    es: 'El control de seguridad bloqueó esta solicitud de voz en off en la categoría «violencia», sin señalar un pasaje concreto. Revisa el texto antes de solicitar otra toma.',
  },
  voicePolicy: {
    code: 'voice_content_blocked',
    en: 'The safety check blocked this voice request. Review the script before requesting a new take.',
    fr: 'Le contrôle de sécurité a bloqué cette voix off. Relisez le texte avant de demander une nouvelle prise.',
    es: 'El control de seguridad bloqueó esta solicitud de voz en off. Revisa el texto antes de solicitar otra toma.',
  },
  voice: {
    code: 'voice_request_rejected',
    en: 'The voice request was rejected. Check the script and voice settings. If the problem persists, contact support with the job ID.',
    fr: 'La demande de voix off a été refusée. Vérifiez le texte et les réglages de la voix. Si le problème persiste, transmettez l’identifiant de la génération au support.',
    es: 'Se rechazó la solicitud de voz en off. Revisa el texto y los ajustes de voz. Si el problema persiste, envía el identificador de la generación a soporte.',
  },
  service: {
    code: 'generation_service_error',
    diagnostic: /^(?:(?:safety|moderation|generation) (?:service|checker) (?:is )?(?:temporarily )?(?:unavailable|timed out|failed|error)|MAGI-2 is temporarily unavailable\. Please try again later)\.?$/i,
    receipt: 'Generation service error.',
    en: 'A service error interrupted generation. Try again later or contact support with your request ID.',
    fr: 'Une erreur du service a interrompu la génération. Réessayez plus tard ou transmettez l’identifiant de la demande au support.',
    es: 'Un error del servicio interrumpió la generación. Inténtalo más tarde o envía el identificador de la solicitud a soporte.',
  },
  unspecified: {
    diagnostic: /^(?:MAGI-2 could not complete this generation\.|Unavailable)$/i,
    en: 'Generation failed. No specific reason was provided. Contact support with your request ID.',
    fr: 'La génération a échoué. Aucun motif précis n’a été communiqué. Transmettez l’identifiant de la demande au support.',
    es: 'La generación ha fallado. No se indicó ningún motivo concreto. Envía el identificador de la solicitud a soporte.',
  },
  outputVideo: {
    diagnostic: /^Green net check rejected video \(output\)\.?$/i,
    receipt: 'Generated video was blocked by safety checks.',
    en: 'The generated video was blocked by safety checks. Change the scene described in the prompt before trying again.',
    fr: 'La vidéo générée a été bloquée par les contrôles de sécurité. Modifiez la scène décrite dans le prompt avant de réessayer.',
    es: 'Los controles de seguridad han bloqueado el video generado. Cambia la escena que describes en el prompt antes de volver a intentarlo.',
  },
  copyright: {
    receipt: 'Request was blocked for possible copyright-restricted content.',
    en: 'This request was blocked for possible copyright-restricted content. Check the rights to the content in your request before trying again.',
    fr: 'La demande a été bloquée en raison de possibles restrictions de droits d’auteur. Vérifiez les droits sur le contenu utilisé avant de réessayer.',
    es: 'La solicitud se ha bloqueado por posibles restricciones de derechos de autor. Comprueba los derechos del contenido utilizado antes de volver a intentarlo.',
  },
  outputCopyright: {
    receipt: 'Output was blocked for possible copyright-restricted content.',
    en: 'The output checks detected possible copyright-restricted content. Review the scene and your reference media before trying again.',
    fr: 'Les contrôles du résultat ont signalé un contenu potentiellement soumis à des restrictions de droits d’auteur. Vérifiez la scène et vos médias de référence avant de réessayer.',
    es: 'La revisión del resultado detectó contenido posiblemente sujeto a restricciones de derechos de autor. Revisa la escena y los archivos de referencia antes de volver a intentarlo.',
  },
  differentFrames: {
    code: 'identical_keyframes',
    diagnostic: /^First and last frames must be different images\.?$/i,
    en: 'Choose two different images for the first and last frames.',
    fr: 'Choisissez deux images différentes pour le début et la fin du clip.',
    es: 'Elige dos imágenes distintas para el primer y el último fotograma.',
  },
  h3MaxFrameOnly: {
    code: 'H3_MAX_REFERENCE_REQUIRED',
    en: 'Use Image → Video to animate start or end images on their own. To stay in Reference mode, add an image, video or audio reference.',
    fr: 'Pour animer vos images de début ou de fin seules, passez en mode Image → vidéo. En mode Références, ajoutez une image, une vidéo ou un audio de référence.',
    es: 'Para animar solo los fotogramas de inicio o fin, elige Imagen → video. En modo Referencias, añade una imagen, un video o un audio de referencia.',
  },
  middleFrame: {
    code: 'invalid_middle_frame_time',
    diagnostic: /^Middle frame time must round strictly between the first and last requested frames at 24 fps\.$/,
    en: 'Move the middle frame away from the start or end of the clip, for example to the midpoint.',
    fr: 'Décalez l’image intermédiaire pour qu’elle soit distincte du début et de la fin du clip, par exemple à mi-durée.',
    es: 'Aleja el fotograma intermedio del inicio o del final del clip. Por ejemplo, colócalo a mitad de la duración.',
  },
  referenceIndex: {
    code: 'missing_image_reference',
    diagnostic: /^Invalid reference index \d{1,4} for image\. Only \d{1,4} images? provided\.$/i,
    en: 'An image reference points to an image that is missing. Update the reference number or attach the missing image.',
    fr: 'Une référence pointe vers une image manquante. Corrigez son numéro ou joignez l’image correspondante.',
    es: 'Una referencia apunta a una imagen que falta. Corrige su número o adjunta la imagen correspondiente.',
  },
  upscale: {
    diagnostic: /^The video is already at or larger than the target resolution\. If you wish to upscale it further, please use a higher target resolution or use factor-based upscale mode\.$/,
    en: 'Your video already meets or exceeds the selected resolution. Choose a higher output resolution to upscale it.',
    fr: 'Votre vidéo atteint ou dépasse déjà la résolution choisie. Sélectionnez une résolution de sortie supérieure pour l’agrandir.',
    es: 'El video ya alcanza o supera la resolución elegida. Selecciona una resolución de salida superior para ampliarlo.',
  },
  reference: {
    diagnostic: /^(?:(?:input\.)?(?:image_urls?|start_image_url|end_image_url|reference_image_urls)(?:\.\d+)?:\s*)?Failed to download the file\. Please check if the URL is accessible and try again\.$/i,
    receipt: 'Reference media could not be read.',
    en: 'MaxVideoAI could not read the reference media for this render. Select the reference again or upload a new file before trying again.',
    fr: 'MaxVideoAI n’a pas pu lire le fichier de référence. Sélectionnez-le à nouveau ou importez une nouvelle copie avant de réessayer.',
    es: 'MaxVideoAI no ha podido leer el archivo de referencia. Vuelve a seleccionarlo o sube una nueva copia antes de intentarlo de nuevo.',
  },
  promptTooLong: {
    code: 'prompt_too_long',
    receipt: 'Prompt exceeded the supported length.',
    en: 'The prompt is too long for this request. Shorten it before submitting again.',
    fr: 'Le prompt est trop long pour cette demande. Raccourcissez-le avant de la renvoyer.',
    es: 'El texto es demasiado largo para esta solicitud. Acórtalo antes de volver a enviarla.',
  },
  declined: {
    receipt: 'Request declined before rendering. Reason unconfirmed.',
    en: 'The request was declined before rendering. We could not verify the reason. Contact support with your request ID for help.',
    fr: 'La demande a été refusée avant le rendu. Nous n’avons pas pu vérifier le motif. Transmettez l’identifiant de la demande au support.',
    es: 'La solicitud se rechazó antes de generar el video. No hemos podido verificar el motivo. Contacta con soporte con el identificador de la solicitud.',
  },
  submissionUnavailable: {
    receipt: 'Render submission was unavailable.',
    en: 'We could not submit this render. Contact support with your request ID for help.',
    fr: 'Nous n’avons pas pu lancer ce rendu. Transmettez l’identifiant de la demande au support.',
    es: 'No hemos podido enviar esta solicitud de generación. Contacta con soporte con el identificador de la solicitud.',
  },
  quotedPriceUnavailable: {
    receipt: 'Render unavailable at the quoted price.',
    en: 'This render is unavailable at the quoted price.',
    fr: 'Ce rendu est indisponible au prix annoncé.',
    es: 'Esta generación no está disponible al precio indicado.',
  },
  busy: {
    receipt: 'Render queue was temporarily busy.',
    en: 'The render queue is temporarily busy. Please retry in a few moments.',
    fr: 'La file de rendu est temporairement saturée. Réessayez dans quelques instants.',
    es: 'La cola de generación está temporalmente saturada. Vuelve a intentarlo en unos instantes.',
  },
  timeout: {
    diagnostic: /^Provider timed out\.?$/i,
    receipt: 'Render exceeded the expected processing window.',
    en: 'This render exceeded the expected processing window. Please retry in a few moments.',
    fr: 'Le rendu a dépassé le délai de traitement prévu. Réessayez dans quelques instants.',
    es: 'La generación ha superado el tiempo de procesamiento previsto. Vuelve a intentarlo en unos instantes.',
  },
  no_output: {
    receipt: 'Render finished without a usable output.',
    en: 'The render finished without a usable output. Please retry or contact support with your request ID if it happens again.',
    fr: 'Le rendu s’est terminé sans livrer de fichier utilisable. Réessayez. Si le problème se reproduit, transmettez l’identifiant de la demande au support.',
    es: 'La generación terminó sin entregar un archivo utilizable. Vuelve a intentarlo. Si el problema se repite, envía el identificador de la solicitud a soporte.',
  },
  storage: {
    receipt: 'Output could not be prepared for download.',
    en: 'The render finished, but MaxVideoAI could not prepare the output for download. Please retry.',
    fr: 'Le rendu est terminé. MaxVideoAI n’a pas pu préparer le fichier pour le téléchargement.',
    es: 'La generación ha terminado. MaxVideoAI no ha podido preparar el archivo para la descarga.',
  },
  unsupported: {
    receipt: 'Request was not supported with the selected inputs.',
    en: 'This request is not supported with the selected inputs. Adjust the prompt, media, or settings and try again.',
    fr: 'Ce modèle ne prend pas en charge cette combinaison de paramètres et de médias. Modifiez les options ou les références avant de réessayer.',
    es: 'Este modelo no admite esta combinación de ajustes y archivos. Cambia las opciones o las referencias antes de volver a intentarlo.',
  },
} satisfies Record<string, Guidance>;

const issues: Guidance[] = Object.values(generationIssues);

export function findGenerationIssue(message?: string | null, failureCode?: string | null): Guidance | undefined {
  const coded = failureCode ? issues.find(issue => issue.code === failureCode) : undefined;
  if (coded) return coded;
  const normalized = message?.trim();
  if (!normalized) return undefined;
  return issues.find(issue => issue.en === normalized || issue.receipt === normalized || issue.diagnostic?.test(normalized));
}
