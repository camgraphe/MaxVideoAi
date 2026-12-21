import type { AppLocale } from '@/i18n/locales';

// Exact capability phrases only: unknown values keep their original meaning.
const CAPABILITY_COPY: Record<string, { fr: string; es: string }> = {
  'up to 10 image references': { fr: 'Jusqu’à 10 images de référence', es: 'Hasta 10 imágenes de referencia' },
  'up to 5 video references': { fr: 'Jusqu’à 5 vidéos de référence', es: 'Hasta 5 videos de referencia' },
  'up to 5 audio references; visual input required': { fr: 'Jusqu’à 5 références audio ; entrée visuelle nécessaire', es: 'Hasta 5 referencias de audio; se requiere una entrada visual' },
  "up to 10 images total, including the opening image": { fr: "Jusqu’à 10 images au total, image de départ comprise", es: "Hasta 10 imágenes en total, incluida la imagen inicial" },
  "up to 5 reference videos; 30s combined with video elements": { fr: "Jusqu’à 5 vidéos de référence ; 30 s au total avec les éléments vidéo", es: "Hasta 5 videos de referencia; 30 s en total con los elementos de video" },
  "provider-set; no fps selector": { fr: "Cadence définie par le fournisseur ; aucun sélecteur FPS", es: "Cadencia definida por el proveedor; sin selector de FPS" },
  "native audio directed by prompt; no audio switch": { fr: "Audio natif guidé par le prompt ; aucun interrupteur audio", es: "Audio nativo guiado por el prompt; sin interruptor de audio" },
  "provider-selected image format": { fr: "Format d’image choisi par le fournisseur", es: "Formato de imagen elegido por el proveedor" },
  "video editing": { fr: "modification vidéo", es: "edición de video" },
  "optional generated audio": { fr: "Audio généré facultatif", es: "Audio generado opcional" },
  "optional": { fr: "Facultatif", es: "Opcional" },
  'optional ending image in image-to-video': { fr: 'image de fin facultative pour animer une image', es: 'imagen final opcional al animar una imagen' },
  'optional (enabled by default)': { fr: 'Facultatif (activé par défaut)', es: 'Opcional (activado de forma predeterminada)' },
  'prompted dialogue; no dedicated lip-sync control': { fr: 'Dialogue indiqué dans le prompt, sans réglage distinct de synchronisation labiale', es: 'Diálogo indicado en el prompt, sin ajuste independiente de sincronización labial' },
  'prompt-based; no dedicated camera-motion control': { fr: 'Mouvements de caméra décrits dans le prompt, sans réglage distinct', es: 'Movimientos de cámara descritos en el prompt, sin ajuste independiente' },
  'provider watermark policy not specified in endpoint documentation': { fr: 'La documentation du fournisseur ne précise pas si un filigrane est ajouté', es: 'La documentación del proveedor no indica si se agrega una marca de agua' },
  'no separate lip-sync control': { fr: 'Aucun réglage distinct de synchronisation labiale', es: 'Sin ajuste independiente de sincronización labial' },
  'recast / relight; specialized source tools': { fr: 'Recast / Relight ; outils spécialisés sur vidéo source', es: 'Recast / Relight; herramientas especializadas sobre video de origen' },
  'fast edit; source timing and framing': { fr: 'FAST Edit ; durée et cadrage de la source', es: 'FAST Edit; duración y encuadre del origen' },
  'enhance draft; owned paired draft cache': { fr: 'Enhance Draft ; cache apparié d’un Draft de votre compte', es: 'Enhance Draft; caché emparejada de un Draft de tu cuenta' },
  'reference / edit; source timing and framing for edit': { fr: 'Reference / Edit ; durée et cadrage hérités pour Edit', es: 'Reference / Edit; duración y encuadre heredados para Edit' },
  'modify / reframe / owned-generation extend': { fr: 'Modify / Reframe / Extend depuis une génération de votre compte', es: 'Modify / Reframe / Extend desde una generación propia' },
  'generate 5s/10s; modify source up to 18s; reframe source up to 10s; extend five new seconds': { fr: 'Génération 5s/10s ; source Modify jusqu’à 18s ; source Reframe jusqu’à 10s ; Extend : cinq nouvelles secondes', es: 'Generación 5s/10s; origen Modify hasta 18s; origen Reframe hasta 10s; Extend: cinco segundos nuevos' },
  'start image, first/last frames, or 1–10 indexed keyframe images': { fr: 'Image de départ, première/dernière image ou 1–10 images clés indexées', es: 'Imagen inicial, primera/última imagen o 1–10 fotogramas clave indexados' },
  'native extend; fast edit': { fr: 'Extend natif ; FAST Edit', es: 'Extend nativo; FAST Edit' },
  'native draft extend; enhance requires an owned paired draft cache': { fr: 'Extend natif de Draft ; Enhance exige un cache Draft apparié de votre compte', es: 'Extend nativo de Draft; Enhance exige una caché Draft emparejada propia' },
  '720p native draft; 1080p paired-cache enhance': { fr: 'Draft natif 720p ; Enhance avec cache apparié 1080p', es: 'Draft nativo 720p; Enhance con caché emparejada 1080p' },
  'extend / retake / reframe': { fr: 'Extend / Retake / Reframe', es: 'Extend / Retake / Reframe' },
  'generate 6–10s; audio/extend/retake up to 20s; reframe source up to 60s': { fr: 'Génération 6–10s ; Audio/Extend/Retake jusqu’à 20s ; source Reframe jusqu’à 60s', es: 'Generación 6–10s; Audio/Extend/Retake hasta 20s; origen Reframe hasta 60s' },
  '4k on t2v/i2v generate; reframe 720p/1080p; other workflow-specific limits': { fr: '4K en génération texte/image ; Reframe 720p/1080p ; autres limites selon le workflow', es: '4K en generación de texto/imagen; Reframe 720p/1080p; otros límites según el flujo' },
  'edit, extend, and conversational refine': { fr: 'modification, extension et retouches par conversation', es: 'edición, extensión y refinamiento mediante conversación' },
  'extend from one source video': { fr: 'extension à partir d’une vidéo source', es: 'extensión a partir de un video de origen' },
  'short source video for edit; previous interaction id for refine': { fr: 'courte vidéo source pour la modification ; interaction précédente pour les retouches par conversation', es: 'video de origen corto para editar; interacción anterior para refinar mediante conversación' },
  'one source clip for extend': { fr: 'un clip source pour l’extension', es: 'un clip de origen para la extensión' },
  'image-to-video: 1 start image; reference-to-video: 1-3 stills': { fr: 'Image vers vidéo : 1 image de départ ; génération avec références : 1 à 3 images', es: 'Imagen a video: 1 imagen inicial; generación con referencias: de 1 a 3 imágenes' },
  'supported in current omni 1.2 route': { fr: 'Pris en charge avec Omni 1.2 dans MaxVideoAI', es: 'Compatible con Omni 1.2 en MaxVideoAI' },
  'supported through native dialogue and audio generation': { fr: 'Pris en charge via le dialogue et l’audio natifs', es: 'Compatible mediante diálogo y audio nativos' },
  'prompt-based sound, camera and edit directions': { fr: 'Son, caméra et modifications guidés par le prompt', es: 'Sonido, cámara y edición guiados por el prompt' },
  'no visible maxvideoai watermark; provider/model provenance markers may apply': { fr: 'Aucun filigrane MaxVideoAI visible ; des marqueurs de provenance du fournisseur ou du modèle peuvent être présents', es: 'Sin marca de agua visible de MaxVideoAI; puede haber marcadores de procedencia del proveedor o del modelo' },
  'optional end frame': { fr: 'image de fin facultative', es: 'imagen final opcional' },
  'opening image only; no end frame': { fr: 'Image de départ uniquement', es: 'Solo imagen inicial' },
  'single start image plus optional end frame': { fr: 'Une image de départ et une image de fin facultative', es: 'Una imagen inicial y una imagen final opcional' },
  'supported through synchronized audio and audio-to-video workflows': { fr: 'Via l’audio synchronisé et la génération audio-vers-vidéo', es: 'Mediante audio sincronizado y generación de audio a video' },
  'dolly, jib, static and focus-shift presets': { fr: 'Préréglages : travelling, grue, plan fixe et changement de mise au point', es: 'Preajustes: travelling, grúa, plano fijo y cambio de enfoque' },
  'no visible maxvideoai watermark': { fr: 'Aucun filigrane MaxVideoAI visible', es: 'Sin marca de agua visible de MaxVideoAI' },
  'no visible maxvideoai watermark; provider provenance markers may apply': { fr: 'Aucun filigrane MaxVideoAI visible ; des marqueurs de provenance du fournisseur peuvent être présents', es: 'Sin marca de agua visible de MaxVideoAI; puede haber marcadores de procedencia del proveedor' },
  'prompt-directed native dialogue': { fr: 'Dialogue natif guidé par le prompt', es: 'Diálogo nativo guiado por el prompt' },
  'prompt-based; native multi-shot storyboard support': { fr: 'Guidage par prompt et storyboard de plusieurs plans', es: 'Guía por prompt y storyboard de varias tomas' },
  'supported by provider for editing and extension through reference video': { fr: 'Le fournisseur permet la modification et l’extension à partir d’une vidéo de référence', es: 'El proveedor permite editar y extender a partir de un video de referencia' },
  'native stereo audio': { fr: 'Audio stéréo natif', es: 'Audio estéreo nativo' },
  'native audio': { fr: 'Audio natif', es: 'Audio nativo' },
  'optional native audio': { fr: 'Audio natif en option', es: 'Audio nativo opcional' },
  'supported as a reference-to-video input': { fr: 'Vidéo acceptée comme référence pour la génération', es: 'Video aceptado como referencia para la generación' },
  'start image + optional end image': { fr: 'image de départ et image de fin facultative', es: 'imagen inicial e imagen final opcional' },
  'start image, end image, or both': { fr: 'image de début, image de fin ou les deux', es: 'imagen inicial, imagen final o ambas' },
  'video editing and extension': { fr: 'modification et extension vidéo', es: 'edición y extensión de video' },
  'prompt-based camera and multi-shot control': { fr: 'Caméra et séquence de plans guidées par le prompt', es: 'Cámara y secuencia de tomas guiadas por el prompt' },
  'prompt-based camera and cuts; no structured shot fields': { fr: 'Caméra et coupes guidées par le prompt', es: 'Cámara y cortes guiados por el prompt' },
  'up to 5 reference videos; 20s combined with video subjects': { fr: 'Jusqu’à 5 vidéos de référence, 20 s au total avec les sujets vidéo', es: 'Hasta 5 videos de referencia, 20 s en total con los sujetos de video' },
  'prompt-based camera control': { fr: 'Caméra guidée par le prompt', es: 'Cámara guiada por el prompt' },
  "related image-start workflow": { fr: "Mode associé à une image de départ", es: "Modo relacionado con una imagen inicial" },
  "single still only; no reference-style stack": { fr: "Une seule image, sans combinaison de références de style", es: "Una sola imagen, sin combinar referencias de estilo" },
  "basic": { fr: "Simple", es: "Básico" },
  "image-to-video: 1 start image; reference mode: 1-3 stills": { fr: "Une image de départ pour animer une image, une à trois images en mode Référence", es: "Una imagen inicial para animar una imagen, de una a tres imágenes en modo Referencia" },
  "one start image + one last frame": { fr: "une image de départ et une image de fin", es: "una imagen inicial y una final" },
  "start image only; no multi-reference stills": { fr: "Image de départ uniquement, sans références multiples", es: "Solo imagen inicial, sin referencias múltiples" },
  "i2v end frame plus modify guide/keyframes up to 64 anchors": { fr: "Image de fin en I2V et jusqu’à 64 repères pour les images guides ou clés de Modify", es: "Imagen final en I2V y hasta 64 puntos para imágenes guía o fotogramas clave de Modify" },
  "supported through guide frames and indexed modify keyframes": { fr: "Via les images guides et les images clés indexées de Modify", es: "Mediante imágenes guía y fotogramas clave indexados de Modify" },
  "prompt, source-video preservation, guide frames and modify keyframes": { fr: "Prompt, conservation de la vidéo source, images guides et images clés de Modify", es: "Prompt, conservación del video de origen, imágenes guía y fotogramas clave de Modify" },
  "single start image; no style-reference stack": { fr: "une seule image de départ, sans combinaison de références de style", es: "una sola imagen inicial, sin combinar referencias de estilo" },
  "720p (1280×720 landscape; 720×1280 portrait)": { fr: "720p (1280×720 en paysage, 720×1280 en portrait)", es: "720p (1280×720 en horizontal, 720×1280 en vertical)" },
  "advanced": { fr: "Avancé", es: "Avanzado" },
  "no video input on this maxvideoai route": { fr: "aucune entrée vidéo pour ce mode sur MaxVideoAI", es: "sin entrada de video en este modo de MaxVideoAI" },
  "image-to-video: 1 source image; optional end frame; kling elements in prompt": { fr: "Une image source, une image de fin facultative et des éléments Kling dans le prompt en mode image vers vidéo", es: "Una imagen de origen, una imagen final opcional y elementos de Kling en el prompt al animar una imagen" },
  "image-to-video: 1 source image; optional end frame": { fr: "Une image source et une image de fin facultative en mode image vers vidéo", es: "Una imagen de origen y una imagen final opcional al animar una imagen" },
  "i2v start image + optional end frame; optional start/end frames in reference mode": { fr: "Image de départ et image de fin facultative en I2V, images de début et de fin facultatives en mode Référence", es: "Imagen inicial e imagen final opcional en I2V, imágenes inicial y final opcionales en modo Referencia" },
  "reference-to-video and v2v: @image references plus kling elements; i2v: one start image": { fr: "Références @Image et Kling Elements en modes Référence et V2V, une image de départ en I2V", es: "Referencias @Image y Kling Elements en los modos Referencia y V2V, una imagen inicial en I2V" },
  "native audio/dialogue supported; element voice control not exposed yet": { fr: "Son et dialogues natifs, sans réglage de la voix par élément pour le moment", es: "Audio y diálogos nativos, aún sin control de voz por elemento" },
  "shot type + multi-shot prompt structure + prompt-based camera control": { fr: "Type de plan, découpage et caméra dirigés dans le prompt", es: "Tipo de plano, secuencia de tomas y cámara dirigidos en el prompt" },
  "reference-to-video: @image references plus kling elements; i2v: one start image": { fr: "Références @Image et Kling Elements en mode Référence, une image de départ en I2V", es: "Referencias @Image y Kling Elements en modo Referencia, una imagen inicial en I2V" },
  "one start image in image-to-video mode": { fr: "une image de départ en mode image vers vidéo", es: "una imagen inicial en el modo de imagen a video" },
  "prompt-based camera direction": { fr: "Caméra dirigée par le prompt", es: "Cámara dirigida por el prompt" },
  "not supported in the current happy horse 1.1 route": { fr: "Non pris en charge actuellement avec Happy Horse 1.1", es: "No compatible actualmente con Happy Horse 1.1" },
  "first frame supported via image-to-video; last frame not supported": { fr: "Image de départ acceptée en mode image vers vidéo, sans image de fin", es: "Se admite una imagen inicial al animar una imagen, sin imagen final" },
  "1-9 reference stills": { fr: "1 à 9 images de référence", es: "De 1 a 9 imágenes de referencia" },
  "video edit": { fr: "modification vidéo", es: "edición de video" },
  "source clip for video edit": { fr: "clip source à modifier", es: "clip de origen para editar" },
  "i2v start image + optional end frame": { fr: "image de départ et image de fin facultative en I2V", es: "imagen inicial e imagen final opcional en I2V" },
  "single start image; optional end frame in i2v": { fr: "Une image de départ et une image de fin facultative en I2V", es: "Una imagen inicial y una imagen final opcional en I2V" },
  "camera_fixed + prompt-based controls": { fr: "camera_fixed et réglages par prompt", es: "camera_fixed y ajustes por prompt" },
  "video edit and extend": { fr: "modification et prolongation de vidéo", es: "edición y extensión de video" },
  "1 start image + optional end image in i2v": { fr: "une image de départ et une image de fin facultative en I2V", es: "una imagen inicial y una imagen final opcional en I2V" },
  "ref2v: up to 9 image references; i2v: 1 start image": { fr: "Jusqu’à 9 images de référence en Ref2V, une image de départ en I2V", es: "Hasta 9 imágenes de referencia en Ref2V, una imagen inicial en I2V" },
  "up to 3 video references, video edit, or extension clips": { fr: "jusqu’à 3 vidéos de référence, clips à modifier ou à prolonger", es: "hasta 3 videos de referencia o clips para editar o extender" },
  "4k on the standard dreamina seedance 2.0 route": { fr: "4K avec la version standard de Dreamina Seedance 2.0", es: "4K con la versión estándar de Dreamina Seedance 2.0" },
  "reference-video guidance": { fr: "Guidage par vidéo de référence", es: "Guía mediante video de referencia" },
  "text/image modes only; off in reference mode": { fr: "Modes Texte et Image uniquement, désactivé en mode Référence", es: "Solo en los modos Texto e Imagen, desactivado en el modo Referencia" },
  "4k on 6-10s generate modes; workflow-specific limits for audio/extend/retake": { fr: "4K en génération de 6 à 10 s, limites propres aux modes Audio, Extend et Retake", es: "4K al generar de 6 a 10 s, con límites propios de los modos Audio, Extend y Retake" },
  "single start image; no separate style-reference stack": { fr: "une seule image de départ, sans références de style distinctes", es: "una sola imagen inicial, sin referencias de estilo independientes" },
  "4k (6–10s); 1080p for >10s routing": { fr: "4K de 6 à 10 s, 1080p au-delà de 10 s", es: "4K de 6 a 10 s, 1080p para más de 10 s" },
  "24 fps generate / 25 fps generate / 48 fps generate / 50 fps generate": { fr: "Génération à 24, 25, 48 ou 50 fps", es: "Generación a 24, 25, 48 o 50 fps" },
  "supported by xai for video editing; not exposed in current maxvideoai route": { fr: "Modification vidéo proposée par xAI, actuellement absente de MaxVideoAI", es: "xAI ofrece edición de video, actualmente sin acceso en MaxVideoAI" },
  "1-7 reference images": { fr: "1 à 7 images de référence", es: "De 1 a 7 imágenes de referencia" },
  "provider video-edit input is not exposed in current maxvideoai route": { fr: "La vidéo source pour la modification chez le fournisseur n’est pas proposée dans ce mode de MaxVideoAI", es: "Este modo de MaxVideoAI no admite la entrada de video para edición del proveedor" },
  "1080p (720p for reference-to-video)": { fr: "1080p (720p en mode Référence)", es: "1080p (720p en modo Referencia)" },
  "provider-managed": { fr: "Géré par le fournisseur", es: "Gestionado por el proveedor" },
  "supported through generated and preset-voice workflows": { fr: "Avec les voix générées ou prédéfinies", es: "Con voces generadas o predefinidas" },
  "prompt-based": { fr: "Par prompt", es: "Mediante el prompt" },
  "supported for multilingual dialogue": { fr: "Dialogues multilingues pris en charge", es: "Diálogos multilingües compatibles" },
  "prompt-based; native multi-shot support": { fr: "Par prompt, avec prise en charge native de plusieurs plans", es: "Mediante el prompt, con soporte nativo para varias tomas" },
  "opening image and optional ending image, or 1-10 keyframes at specified frame positions": { fr: "Image de départ et image de fin facultative, ou 1 à 10 images clés à des positions précises", es: "Imagen inicial e imagen final opcional, o de 1 a 10 fotogramas clave en posiciones específicas" },
  "1080p (upscaled from 720p)": { fr: "1080p (mise à l’échelle depuis le 720p)", es: "1080p (reescalado desde 720p)" },
  "24 fps keyframe timeline; no fps control": { fr: "Images clés à 24 fps, sans réglage de cadence", es: "Fotogramas clave a 24 fps, sin ajuste de velocidad de fotogramas" },
  "prompt-directed dialogue in the flux 3 draft endpoint family": { fr: "Dialogue dirigé par le prompt avec la famille FLUX 3 Draft", es: "Diálogo dirigido por el prompt con la familia FLUX 3 Draft" },
};

/** Shared exact capability translation for model and comparison pages. */
export function localizeCapabilityDetail(value: string, locale: AppLocale): string | null {
  const normalized = value.trim();
  const lower = normalized.toLowerCase();
  if (locale !== 'en') {
    const exact = CAPABILITY_COPY[lower];
    if (exact) return exact[locale];
    const unavailable = normalized.match(/^Not exposed in current (.+) endpoint set$/i);
    if (unavailable) return locale === 'fr' ? `Non disponible actuellement avec ${unavailable[1]}` : `No disponible actualmente con ${unavailable[1]}`;
    const clips = lower.match(/^up to (\d+) clips, (\d+)s total$/);
    if (clips) return locale === 'fr' ? `Jusqu’à ${clips[1]} clips, ${clips[2]} s au total` : `Hasta ${clips[1]} clips, ${clips[2]} s en total`;
    const images = lower.match(/^up to (\d+) (?:image references|reference images)$/);
    if (images) return locale === 'fr' ? `Jusqu’à ${images[1]} images de référence` : `Hasta ${images[1]} imágenes de referencia`;
    const videoReferences = lower.match(/^up to (\d+) (?:video references|reference videos)$/);
    if (videoReferences) return locale === 'fr' ? `Jusqu’à ${videoReferences[1]} vidéos de référence` : `Hasta ${videoReferences[1]} videos de referencia`;
    const videos = lower.match(/^up to (\d+) video references; (\d+)-(\d+)s each and (\d+)s combined$/);
    if (videos) return locale === 'fr'
      ? `Jusqu’à ${videos[1]} vidéos de référence ; ${videos[2]}–${videos[3]} s chacune, ${videos[4]} s au total`
      : `Hasta ${videos[1]} videos de referencia; ${videos[2]}–${videos[3]} s cada uno, ${videos[4]} s en total`;
  }
  return null;
}
