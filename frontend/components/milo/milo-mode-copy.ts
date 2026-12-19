import type { AppLocale } from '@/i18n/locales';

type ModeExample = { description: string; request: string };

type ModeCopy = {
  title: string;
  summary: string;
  action: string;
  headings: [string, string, string];
  studio: [ModeExample, ModeExample, ModeExample];
  composer: [ModeExample, ModeExample, ModeExample];
  purpose: [string, string, string];
  scope: [string, string, string];
  checklists: [string[], string[], string[]];
  funding: [string, string, string];
  assistantTitle: string;
  generationTitle: string;
  media: string;
  creditPurpose: string;
  paidAnalysis: string;
  usage: string;
};

export const miloModes: Record<AppLocale, ModeCopy> = {
  fr: {
    title: 'Quel mode de Milo choisir ?',
    summary: 'Les crédits Milo couvrent l’aide au prompt, au scénario et au montage avec Standard et Max. Les réponses de Lite sont incluses.',
    action: 'Comparer les trois modes',
    headings: ['Outils de création', 'Réalisation', 'Analyse avancée'],
    studio: [
      { description: 'Milo vous aide à choisir un outil vidéo, image ou audio, à rédiger votre prompt et à vérifier le prix avant de générer.', request: 'Anime cette photo en gardant l’étiquette bien nette.' },
      { description: 'En plus de Lite, Milo cherche sur le Web et analyse des vidéos. Partez d’une référence, créez un storyboard et montez vos plans dans le chat.', request: 'Regarde le début de cette vidéo YouTube et propose une intro du même style pour mon produit.' },
      { description: 'Max reprend les outils de Standard et prend plus de temps pour analyser les raccords, le rythme et la continuité entre les scènes.', request: 'Je veux deux fins de six secondes. Dans les deux, raccorde le saut au dernier mot.' },
    ],
    composer: [
      { description: 'Précisez le sujet et le mouvement à donner à votre image.', request: 'Rends ce mouvement de caméra plus naturel.' },
      { description: 'Milo traduit une idée en actions, cadrage et mouvement pour le modèle choisi.', request: 'Utilise ma photo pour écrire un plan qui révèle le produit en mouvement.' },
      { description: 'Travaillez plusieurs contraintes de mise en scène dans le même prompt.', request: 'Garde la lumière du premier plan et fais entrer le personnage par la droite.' },
    ],
    purpose: ['Créer avec les outils IA', 'Réaliser une vidéo par le chat', 'Affiner un montage complexe'],
    scope: ['Pour les demandes courantes', 'Tout Lite, avec en plus', 'Tout Standard, avec une analyse plus poussée'],
    checklists: [
      ['Choisir un outil vidéo, image ou audio', 'Préparer l’animation d’une photo ou la modification d’un clip', 'Préparer un prompt et estimer le coût', 'Partir du lien d’une fiche produit'],
      ['Faire une recherche Web et étudier un extrait YouTube public', 'Analyser vos références vidéo et audio', 'Préparer un storyboard et chiffrer les plans', 'Monter les clips et les corriger dans le chat'],
      ['Comparer deux façons d’ouvrir une scène', 'Suivre les personnages et les décors d’un chapitre à l’autre', 'Travailler les coupes avec la voix et la musique', 'Retravailler la fin sans dépasser la durée prévue'],
    ],
    funding: ['Les réponses de Lite ne consomment aucun crédit Milo.', 'Les réponses utilisent les crédits Milo inclus, puis les packs activés.', 'Même solde Milo que Standard. Une réponse peut utiliser plus de crédits.'],
    assistantTitle: 'Assistance Milo',
    generationTitle: 'Génération de médias',
    media: 'Dans les trois modes, générer une vidéo, une image ou du son est payant. Vous validez le prix avant le débit de votre solde MaxVideoAI.',
    creditPurpose: 'Les crédits Milo paient l’assistance. La génération de vidéos, d’images et de son est facturée séparément dans tous les modes.',
    paidAnalysis: 'Vous validez aussi le prix de toute analyse payante avant de la lancer.',
    usage: 'Standard et Max partagent un solde entre les générateurs et Studio.',
  },
  en: {
    title: 'Which Milo mode should I choose?',
    summary: 'Milo credits pay for help with prompts, scripts and edits in Standard and Max. Lite replies are included.',
    action: 'Compare the three modes',
    headings: ['Creation tools', 'Script and shots', 'Deeper analysis'],
    studio: [
      { description: 'Milo helps you choose from MaxVideoAI’s creation tools, write a prompt and check the price before generating video, images or audio.', request: 'Animate this photo and keep the label sharp.' },
      { description: 'Everything in Lite, plus web search and video analysis. Turn a reference into a storyboard, then edit your shots in chat.', request: 'Watch the opening of this YouTube video and plan a similar intro for my product.' },
      { description: 'Max uses the same tools as Standard and spends more time on complex edits, timing and continuity across scenes.', request: 'Give me two six-second endings. In both, time the jump to the last word.' },
    ],
    composer: [
      { description: 'Clarify the subject and the motion you want in your image.', request: 'Make this camera move feel more natural.' },
      { description: 'Milo turns an idea into action, framing and movement for your chosen model.', request: 'Use my photo to write a shot that shows the product in motion.' },
      { description: 'Work several directing constraints into a single prompt.', request: 'Keep the light from the first shot and bring the character in from the right.' },
    ],
    purpose: ['Create with AI tools', 'Direct a video in chat', 'Fine-tune a complex edit'],
    scope: ['For everyday requests', 'Everything in Lite, plus', 'Everything in Standard, with deeper analysis'],
    checklists: [
      ['Choose a video, image or audio tool', 'Plan how to animate a photo or change a clip', 'Get a prompt and a price estimate', 'Start from a product page link'],
      ['Search the web and review public YouTube clips', 'Analyze your video and audio references', 'Storyboard a script and budget the shots', 'Build a sequence and edit it in chat'],
      ['Weigh two ways to open a scene', 'Track characters and settings across chapters', 'Time cuts to dialogue and music', 'Revise the ending to fit a time limit'],
    ],
    funding: ['Lite replies use no Milo credits.', 'Replies use included Milo credits first, then any packs you enable.', 'Max shares your Standard balance. A reply can use more Milo credits.'],
    assistantTitle: 'Milo assistance',
    generationTitle: 'Media generation',
    media: 'In all three modes, generating video, images or audio costs extra. You approve the price before we charge your MaxVideoAI balance.',
    creditPurpose: 'Milo credits pay for assistance. Video, image and audio generation costs extra in every mode.',
    paidAnalysis: 'You also approve the price before starting any paid media analysis.',
    usage: 'Standard and Max share one balance across the generators and Studio.',
  },
  es: {
    title: '¿Qué modo de Milo elegir?',
    summary: 'Los créditos de Milo cubren la ayuda con prompts, guiones y montaje en Standard y Max. Las respuestas de Lite están incluidas.',
    action: 'Comparar los tres modos',
    headings: ['Herramientas', 'Guion y montaje', 'Análisis avanzado'],
    studio: [
      { description: 'Milo te ayuda a elegir una herramienta, escribir tu prompt y consultar el precio antes de generar videos, imágenes o audio.', request: 'Anima esta foto y mantén la etiqueta bien definida.' },
      { description: 'Todo lo de Lite, además de búsqueda web y análisis de vídeo. Crea un storyboard a partir de una referencia y edita los planos en el chat.', request: 'Mira el inicio de este vídeo de YouTube y propón una introducción similar para mi producto.' },
      { description: 'Max usa las herramientas de Standard y dedica más tiempo a analizar el ritmo, los cortes y la continuidad entre escenas.', request: 'Dame dos finales de seis segundos. Haz que el salto coincida con la última palabra en ambos.' },
    ],
    composer: [
      { description: 'Define el sujeto y el movimiento que quieres dar a la imagen.', request: 'Haz que este movimiento de cámara sea más natural.' },
      { description: 'Milo convierte una idea en acciones, encuadre y movimiento para el modelo elegido.', request: 'Usa mi foto para escribir un plano que muestre el producto en movimiento.' },
      { description: 'Combina varios requisitos de dirección en un mismo prompt.', request: 'Conserva la luz del primer plano y haz que el personaje entre por la derecha.' },
    ],
    purpose: ['Crear con las herramientas de IA', 'Dirigir un vídeo en el chat', 'Afinar un montaje complejo'],
    scope: ['Para el día a día', 'Todo lo de Lite, más', 'Todo lo de Standard, con un análisis más profundo'],
    checklists: [
      ['Elegir una herramienta de video, imagen o audio', 'Planear cómo animar una foto o modificar un clip', 'Preparar un prompt y estimar el coste', 'Partir del enlace de un producto'],
      ['Buscar en la web y estudiar clips públicos de YouTube', 'Analizar referencias de vídeo y audio', 'Preparar el storyboard y estimar el coste de los planos', 'Montar clips y pedir cambios en el chat'],
      ['Comparar dos formas de abrir una escena', 'Cuidar la continuidad entre capítulos', 'Ajustar cortes al diálogo y a la música', 'Reescribir el final sin superar la duración prevista'],
    ],
    funding: ['Las respuestas de Lite no consumen créditos de Milo.', 'Las respuestas usan primero los créditos incluidos y luego los paquetes que actives.', 'Max comparte el saldo de Standard. Una respuesta puede consumir más créditos de Milo.'],
    assistantTitle: 'Asistencia de Milo',
    generationTitle: 'Generación de contenido',
    media: 'En los tres modos, generar videos, imágenes o audio se cobra por separado. Apruebas el precio antes de que se descuente de tu saldo MaxVideoAI.',
    creditPurpose: 'Los créditos de Milo cubren la asistencia. Generar videos, imágenes o audio se cobra aparte en todos los modos.',
    paidAnalysis: 'También apruebas el precio de los análisis de pago antes de iniciarlos.',
    usage: 'Standard y Max comparten saldo en los generadores y en Studio.',
  },
};
