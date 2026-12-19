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
  media: string;
  usage: string;
};

export const miloModes: Record<AppLocale, ModeCopy> = {
  fr: {
    title: 'Quel mode de Milo choisir ?',
    summary: 'Commencez avec Standard pour préparer un projet en plusieurs plans. Vous pouvez changer de mode dans la même conversation.',
    action: 'Comparer les trois modes',
    headings: ['Outils de création', 'Réalisation', 'Analyse avancée'],
    studio: [
      { description: 'Utilisez les outils pour animer une photo, modifier une vidéo ou générer des images, des clips et du son.', request: 'Anime cette photo en gardant l’étiquette bien nette.' },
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
      ['Créer une image, une vidéo ou du son', 'Animer une photo ou modifier un clip', 'Préparer un prompt et estimer le coût', 'Partir du lien d’une fiche produit'],
      ['Faire une recherche Web et étudier un extrait YouTube public', 'Analyser vos références vidéo et audio', 'Préparer un storyboard et chiffrer les plans', 'Monter les clips et les corriger dans le chat'],
      ['Comparer deux façons d’ouvrir une scène', 'Suivre les personnages et les décors d’un chapitre à l’autre', 'Travailler les coupes avec la voix et la musique', 'Retravailler la fin sans dépasser la durée prévue'],
    ],
    funding: ['Assistance incluse, sans décompte de crédits Milo.', 'Crédits Milo inclus, puis packs activés.', 'Même solde que Standard. Une demande peut utiliser plus de crédits.'],
    media: 'Vous confirmez un devis séparé pour générer une image, une vidéo ou du son. Si une analyse est payante, vous voyez son prix avant de la lancer.',
    usage: 'Standard et Max partagent un solde entre les générateurs et Studio.',
  },
  en: {
    title: 'Which Milo mode should I choose?',
    summary: 'Start with Lite to generate a clip. Choose Standard to plan and assemble a sequence, or Max to work through the details. Switch modes in the same conversation.',
    action: 'Compare the three modes',
    headings: ['Creation tools', 'Script and shots', 'Deeper analysis'],
    studio: [
      { description: 'Use the creation tools to animate photos, modify videos or generate images, clips and sound.', request: 'Animate this photo and keep the label sharp.' },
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
      ['Generate video, images and audio', 'Animate a photo or modify a clip', 'Get a prompt and a price estimate', 'Start from a product page link'],
      ['Search the web and review public YouTube clips', 'Analyze your video and audio references', 'Storyboard a script and budget the shots', 'Build a sequence and edit it in chat'],
      ['Weigh two ways to open a scene', 'Track characters and settings across chapters', 'Time cuts to dialogue and music', 'Revise the ending to fit a time limit'],
    ],
    funding: ['Included. No Milo credits needed.', 'Uses included Milo credits first, then packs you enable.', 'Same balance as Standard. A request may use more credits.'],
    media: 'Media generation has a separate quote for you to approve. You’ll also see the price before starting any paid media analysis.',
    usage: 'Standard and Max share one balance across the generators and Studio.',
  },
  es: {
    title: '¿Qué modo de Milo elegir?',
    summary: 'Empieza con Standard para crear un vídeo con varias escenas. Puedes cambiar de modo en la misma conversación.',
    action: 'Comparar los tres modos',
    headings: ['Herramientas', 'Guion y montaje', 'Análisis avanzado'],
    studio: [
      { description: 'Usa las herramientas para animar fotos, modificar vídeos o generar imágenes, clips y sonido.', request: 'Anima esta foto y mantén la etiqueta bien definida.' },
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
      ['Generar vídeo, imágenes y audio', 'Animar una foto o modificar un clip', 'Preparar un prompt y estimar el coste', 'Partir del enlace de un producto'],
      ['Buscar en la web y estudiar clips públicos de YouTube', 'Analizar referencias de vídeo y audio', 'Preparar el storyboard y estimar el coste de los planos', 'Montar clips y pedir cambios en el chat'],
      ['Comparar dos formas de abrir una escena', 'Cuidar la continuidad entre capítulos', 'Ajustar cortes al diálogo y a la música', 'Reescribir el final sin superar la duración prevista'],
    ],
    funding: ['Asistencia incluida, sin gastar créditos de Milo.', 'Usa primero los créditos incluidos y luego los packs que actives.', 'Mismo saldo que Standard. Una petición puede consumir más créditos.'],
    media: 'Antes de generar imágenes, vídeo o audio, confirmas un presupuesto aparte. Verás el precio de cualquier análisis de pago antes de iniciarlo.',
    usage: 'Standard y Max comparten saldo en los generadores y en Studio.',
  },
};
