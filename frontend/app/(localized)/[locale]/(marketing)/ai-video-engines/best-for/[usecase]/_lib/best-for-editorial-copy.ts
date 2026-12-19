import type { AppLocale } from '@/i18n/locales';

export type LocalizedText = Record<AppLocale, string>;
export const text = (en: string, fr: string, es: string): LocalizedText => ({ en, fr, es });

export const EDITORIAL_COPY = {
  reviewed: text('Selection reviewed', 'Sélection revue le', 'Selección revisada el'),
  watch: text('Start with a scene.', 'Tout commence par une scène.', 'Todo empieza con una escena.'),
  watchNote: text('Each clip was made with a different prompt. Watch the scene, then read the instructions that shaped it.', 'Chaque vidéo a été créée avec un prompt différent. Regardez la scène, puis lisez les consignes qui ont guidé le modèle.', 'Cada video se creó con un prompt diferente. Mira la escena y luego lee las instrucciones que recibió el modelo.'),
  play: text('Watch the scene', 'Voir la scène', 'Ver la escena'),
  prompt: text('See the prompt & create', 'Voir le prompt et créer', 'Ver el prompt y crear'),
  look: text('Look for', 'À observer', 'Fíjate en'),
  shortlist: text('Find your starting point.', 'Trouvez votre point de départ.', 'Encuentra tu punto de partida.'),
  shortlistNote: text('Start with our first pick, then compare the other models if you need different inputs, a longer shot or a higher resolution.', 'Commencez par notre premier choix. Si vous avez besoin d’autres fichiers de référence, d’un plan plus long ou d’une résolution supérieure, comparez les autres modèles.', 'Empieza con nuestra primera recomendación. Compara los demás modelos si necesitas usar otros archivos, alargar la toma o aumentar la resolución.'),
  limitation: text('Keep in mind', 'À garder en tête', 'Ten en cuenta'),
  method: text('How we choose', 'Comment nous choisissons', 'Cómo elegimos'),
  methodNote: text(
    'Our editors suggest which model to try first based on its inputs, clip length, audio and output options. Each example uses a different prompt and settings, so the clips cannot establish an overall quality ranking.',
    'Pour vous orienter, nous tenons compte des fichiers acceptés, de la durée, du son et des formats de sortie. Chaque exemple utilise un prompt et des réglages différents. Ces films ne suffisent donc pas à établir un classement de qualité.',
    'Para elegir qué modelo probar primero, revisamos los archivos que admite, la duración, el audio y los formatos de salida. Como cada ejemplo usa un prompt y ajustes distintos, estos videos no bastan para determinar qué modelo ofrece la mejor calidad.'
  ),
  createTitle: text('Your idea. Your way in.', 'Votre idée. À vous de jouer.', 'Tu idea. Tu forma de crear.'),
  create: text('Choose your own settings', 'Choisir mes réglages', 'Elegir mis ajustes'),
  createBody: text('Pick a model, add your prompt or reference, then check the quote.', 'Choisissez un modèle, ajoutez votre prompt ou votre référence, puis vérifiez le devis.', 'Elige un modelo, añade un prompt o referencia y revisa el presupuesto.'),
  studio: text('Shape it in Studio', 'Développer mon idée dans Studio', 'Dar forma a mi idea en Studio'),
  editShots: text('Edit your shots in Studio', 'Monter vos plans dans Studio', 'Monta tus tomas en Studio'),
  editShotsBody: text(
    'Ask Milo to put your clips in order, trim a shot or change the music. Preview the edit on the timeline.',
    'Demandez à Milo d’ordonner vos plans, de raccourcir une scène ou de changer la musique. Visionnez le montage sur la timeline.',
    'Pídele a Milo que ordene tus clips, acorte una toma o cambie la música. Revisa el montaje en la línea de tiempo.'
  ),
  studioBody: text('Describe a scene, refine the camera move or timing in the chat and check the price before each generation.', 'Décrivez la scène, ajustez le cadrage ou le rythme au fil de la conversation et vérifiez le prix avant chaque génération.', 'Describe la escena, ajusta el encuadre o el ritmo en el chat y revisa el precio antes de generar cada video.'),
  assistant: text('Stay with your assistant', 'Rester avec mon assistant', 'Seguir con mi asistente'),
  assistantBody: text('See how to connect your assistant through MCP and which tasks it can handle.', 'Découvrez les connexions MCP, leur installation et les possibilités de chaque assistant.', 'Explora las conexiones MCP, su instalación y las opciones de cada asistente.'),
  costs: text('Studio assistance and media generation have separate costs. Always review the current generation quote.', 'L’assistance Studio et la génération de médias ont des coûts distincts. Vérifiez toujours le devis de génération.', 'La asistencia de Studio y la generación de contenido se cobran por separado. Revisa el precio antes de generar.'),
  details: text('A prompt to try and common questions', 'Un prompt à tester et vos questions', 'Un prompt para probar y preguntas frecuentes'),
  choose: text('Explore the models', 'Explorer les modèles', 'Explorar los modelos'),
  noVideo: text('Explore all public examples', 'Explorer les exemples publics', 'Explorar los ejemplos públicos'),
} as const;
