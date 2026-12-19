import { ideaCopy, type IdeaId, type IdeaLocale } from './conversation-ideas';

// Public links carry only these stable IDs. The localized text remains editable and never sends itself.
type Card = { id: IdeaId; title: string; draft: string };

export function studioStarters(locale: IdeaLocale) {
  const t = ideaCopy(locale);
  return [
    {
      id: 'animate',
      title: t('Animate a photo', 'Animer une photo', 'Animar una foto'),
      draft: t('Animate my photo. Suggest a natural movement that suits the image and keeps the subject recognizable.', 'Anime ma photo. Propose un mouvement naturel qui respecte l’image et garde le sujet reconnaissable.', 'Anima mi foto. Propón un movimiento natural que encaje con la imagen y mantenga reconocible al sujeto.'),
    },
    {
      id: 'ugc',
      title: t('Create a UGC ad', 'Créer une pub UGC', 'Crear un anuncio UGC'),
      draft: t('Make a UGC ad for my product. Start with a hook and show the product in use. Tell me which photos would help.', 'Crée une pub UGC pour mon produit. Trouve une accroche et montre le produit en situation. Dis-moi quelles photos te donner.', 'Crea un anuncio UGC para mi producto. Empieza con un gancho y enseña cómo se usa. Dime qué fotos te vendrían bien.'),
    },
    {
      id: 'modify',
      title: t('Modify a video', 'Modifier une vidéo', 'Modificar un vídeo'),
      draft: t('Help me change one detail in my video. Keep the rest of the shot as close to the original as possible.', 'Aide-moi à modifier un détail de ma vidéo. Garde le reste du plan aussi proche que possible de l’original.', 'Ayúdame a cambiar un detalle de mi vídeo. Mantén el resto del plano lo más fiel posible al original.'),
    },
    {
      id: 'youtube',
      title: t('Plan a YouTube video', 'Préparer une vidéo YouTube', 'Planificar un video de YouTube'),
      draft: t('Help me turn my idea or script into a longer YouTube video. Suggest a length, outline the chapters and storyboard the opening. Estimate the shots I’ll need before we generate anything.', 'Aide-moi à faire une vidéo YouTube à partir de mon idée ou de mon script. Propose une durée, les chapitres et le storyboard de l’ouverture. Estime le nombre de plans à prévoir avant toute génération.', 'Ayúdame a crear un video largo de YouTube a partir de mi idea o guion. Sugiere la duración, los capítulos y un storyboard del inicio. Calcula cuántas tomas necesito antes de generar nada.'),
    },
    {
      id: 'site',
      title: t('Turn a website into an ad', 'Créer une pub à partir d’un site', 'Crear un anuncio desde una web'),
      draft: t('Read my product page and pitch a video ad for its audience. Ask me for the link if I haven’t included it.', 'Consulte ma page produit et propose une idée de publicité vidéo pour son public. Demande-moi le lien si je ne l’ai pas joint.', 'Lee mi página de producto y propón un anuncio en vídeo para su público. Pídeme el enlace si falta.'),
    },
    {
      id: 'music',
      title: t('Make a music video', 'Créer un clip musical', 'Crear un videoclip'),
      draft: t(
        'Help me make a music video. I can share lyrics or a short recording, or we can start by writing a song. Suggest a visual style and storyboard the chorus. Show me the plan before generating anything.',
        'Aide-moi à créer un clip musical. Je peux te donner des paroles ou un court extrait, ou on peut commencer par écrire une chanson. Propose un univers visuel et écris le storyboard du refrain. Montre-moi ta proposition avant de générer quoi que ce soit.',
        'Ayúdame a crear un videoclip. Puedo compartir la letra o un fragmento de audio, o podemos empezar por escribir una canción. Propón un estilo visual y prepara un storyboard del estribillo. Enséñame el plan antes de generar nada.',
      ),
    },
    {
      id: 'photos',
      title: t('Make a film from photos', 'Faire un film avec mes photos', 'Hacer un vídeo con fotos'),
      draft: t('Turn my photos into a film. Suggest a story and an order for the images, then show me which moments to animate.', 'Fais un film à partir de mes photos. Propose une histoire et un ordre pour les images, puis indique les moments à animer.', 'Convierte mis fotos en una película. Propón una historia y un orden para las imágenes. Dime qué momentos animarías.'),
    },
    {
      id: 'series',
      title: t('Develop a miniseries', 'Écrire une mini-série', 'Crear una miniserie'),
      draft: t('Help me develop a miniseries. Suggest a premise, an opening scene and a reason to watch the next episode. Which references will help keep the cast and locations consistent?', 'Aide-moi à préparer une mini-série. Propose une intrigue, une scène d’ouverture et une fin qui donne envie de voir la suite. Quelles références te donner pour retrouver les mêmes personnages et les mêmes lieux ?', 'Ayúdame a crear una miniserie. Propón una trama, la primera escena y un final que invite a ver el siguiente episodio. ¿Qué referencias te ayudarían a mantener los personajes y los escenarios?'),
    },
    {
      id: 'sound',
      title: t('Create a soundtrack', 'Créer une bande-son', 'Crear una banda sonora'),
      draft: t('Create a soundtrack for my video. Suggest where to use music, sound effects or silence so the dialogue stays clear.', 'Crée une bande-son pour ma vidéo. Propose où placer la musique, les bruitages et les silences pour qu’on entende bien les dialogues.', 'Crea una banda sonora para mi vídeo. Sugiere dónde poner música, efectos o silencio para que se entienda el diálogo.'),
    },
    {
      id: 'board',
      title: t('Build a storyboard', 'Préparer un storyboard', 'Crear un storyboard'),
      draft: t('Write a storyboard for my idea, shot by shot. Then offer to turn it into a visual storyboard.', 'Écris un storyboard de mon idée, plan par plan. Propose-moi ensuite de le générer en images.', 'Escribe un storyboard de mi idea, plano a plano. Después, ofréceme la opción de generarlo en imágenes.'),
    },
    {
      id: 'image',
      title: t('Create an image', 'Créer une image', 'Crear una imagen'),
      draft: t('Help me create an image. Ask what I want to show and suggest a composition and style.', 'Aide-moi à créer une image. Demande-moi ce que je veux montrer et propose une composition et un style.', 'Ayúdame a crear una imagen. Pregúntame qué quiero mostrar y sugiere una composición y un estilo.'),
    },
    {
      id: 'prompt',
      title: t('Write a prompt', 'Écrire un prompt', 'Escribir un prompt'),
      draft: t('Help me turn my idea into a video prompt with clear action, framing and camera movement.', 'Aide-moi à transformer mon idée en prompt vidéo en précisant l’action, le cadrage et le mouvement de caméra.', 'Ayúdame a convertir mi idea en un prompt de vídeo con la acción, el encuadre y el movimiento de cámara.'),
    },
    {
      id: 'references',
      title: t('Choose reference images', 'Choisir mes références', 'Elegir imágenes de referencia'),
      draft: t('Which images should I share to keep the same character and style across several shots?', 'Quelles images te donner pour retrouver le même personnage et le même style d’un plan à l’autre ?', '¿Qué imágenes puedo aportar para conservar el mismo personaje y estilo en varios planos?'),
    },
    {
      id: 'estimate',
      title: t('Estimate the cost', 'Estimer le coût', 'Calcular el coste'),
      draft: t('Estimate the cost of making my video before generating anything. If I haven’t chosen a length, suggest one and explain what affects the price.', 'Estime le coût de ma vidéo avant de générer quoi que ce soit. Si je n’ai pas fixé la durée, propose-m’en une et explique ce qui fait varier le prix.', 'Estima el coste de mi vídeo antes de generar nada. Si no he elegido la duración, sugiere una y explica qué influye en el precio.'),
    },
    {
      id: 'idea',
      title: t('Plan a short film', 'Imaginer un court métrage', 'Idear un cortometraje'),
      draft: t('Give me an idea for a short film with a strong opening and an ending worth remembering. Help me plan the key scenes.', 'Propose une idée de court métrage avec une ouverture forte et une fin qui reste en tête. Aide-moi à préparer les scènes clés.', 'Dame una idea para un cortometraje que enganche desde el principio y tenga un final memorable. Ayúdame a preparar las escenas clave.'),
    },
  ] as const satisfies readonly Card[];
}

// The editing link lives by the comparison. Keep the 15 illustrated ideas in full rows.
function editStarter(locale: IdeaLocale) {
  const t = ideaCopy(locale);
  return {
    id: 'edit',
    title: t('Edit my clips', 'Monter mes plans', 'Montar mis clips'),
    draft: t(
      'Help me edit a video from several shots. Suggest the order, where to cut and how to use the sound. Tell me which clips to share or create first.',
      'Aide-moi à monter une vidéo en plusieurs plans. Propose un ordre, des coupes et une idée pour le son. Dis-moi quels plans joindre ou créer en premier.',
      'Ayúdame a montar un video con varias tomas. Propón un orden, los cortes y cómo usar el sonido. Dime qué clips compartir o crear primero.',
    ),
  } as const;
}

export type StudioStarterCard = ReturnType<typeof studioStarters>[number];
type StudioEntry = StudioStarterCard | ReturnType<typeof editStarter>;
export type StudioEntryId = StudioEntry['id'];
export type IdeaStarter = `idea-${StudioEntryId}`;

export function studioStarterId(id: StudioEntryId): IdeaStarter {
  return `idea-${id}`;
}

export function studioStarterCard(value: unknown, locale: IdeaLocale): StudioEntry | null {
  if (typeof value !== 'string' || !value.startsWith('idea-')) return null;
  if (value === studioStarterId('edit')) return editStarter(locale);
  return studioStarters(locale).find(card => studioStarterId(card.id) === value) ?? null;
}
