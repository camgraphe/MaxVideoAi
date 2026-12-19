export type IdeaLocale = 'en' | 'fr' | 'es';
export function ideaCopy(locale: IdeaLocale) {
  return (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
}

// Stable, non-personal IDs so experiments can compare a prompt across positions and languages.
export function conversationIdeas(locale: IdeaLocale, web: boolean, media: boolean) {
  const t = ideaCopy(locale);
  const prompt = {id:'prompt' as const,label:t('Prompt','Prompt','Prompt'),
    message:t('Help me write a prompt for ', 'Aide-moi à écrire un prompt pour ', 'Ayúdame a escribir un prompt para ')};
  const image = {id:'image' as const,label:t('Image','Image','Imagen'),
    message:t('Create an image of ', 'Crée une image de ', 'Crea una imagen de ')};
  const storyboard = {id:'board' as const,label:t('Storyboard','Storyboard','Storyboard'),
    message:t('Write a storyboard for my idea. ', 'Écris un storyboard pour mon idée. ', 'Escribe un storyboard para mi idea. ')};
  const references = {id:'references' as const,label:t('References','Références','Referencias'),
    message:t('What photos should I share to get this look?', 'Quelles photos te donner pour obtenir ce rendu ?', '¿Qué fotos puedo darte para lograr este estilo?')};
  const retouch = {id:'retouch' as const,label:t('Retouch','Retouche','Retoque'),
    message:t('Change the background of this photo.', 'Change le décor de cette photo.', 'Cambia el fondo de esta foto.')};
  const concept = {id:'concept' as const,label:t('Idea','Idée','Idea'),
    message:t('Give me a visual idea for my campaign.', 'Donne-moi une idée visuelle pour ma campagne.', 'Dame una idea visual para mi campaña.')};
  if (!media) return [image, retouch, prompt, references, storyboard, concept] as const;
  return [
    {id:'animate',label:t('Animation','Animation','Animación'),
      message:t('Animate this photo.', 'Anime cette photo.', 'Anima esta foto.')},
    {id:'ugc',label:'UGC',message:t('Make a UGC ad with my product.', 'Fais-moi une pub UGC avec mon produit.', 'Haz un anuncio UGC con mi producto.')},
    {id:'photos',label:t('Film','Film','Película'),message:t('Make a film from my photos.', 'Crée un film à partir de mes photos.', 'Crea una película a partir de mis fotos.')},
    {id:'modify',label:t('Video edit','Vidéo','Vídeo'),message:t('Change just one detail in this video.', 'Modifie un seul détail de cette vidéo.', 'Cambia solo un detalle de este vídeo.')},
    web ? {id:'site' as const,label:t('Website','Site web','Web'),message:t('Read my website and pitch a video idea. ', 'Consulte mon site et propose une idée de vidéo. ', 'Consulta mi web y propón una idea de vídeo. ')} : concept,
    {id:'sound',label:t('Audio','Son','Audio'),message:t('Create a soundtrack for this scene.', 'Crée une bande-son pour cette scène.', 'Crea una banda sonora para esta escena.')},
    {id:'youtube',label:'YouTube',message:t('Plan a longer YouTube video.', 'Prépare une vidéo YouTube en plusieurs chapitres.', 'Prepara un video de YouTube por capítulos.')},
    {id:'music',label:t('Music video','Clip musical','Videoclip'),message:t('Make a music video for my song.', 'Crée un clip pour ma chanson.', 'Haz un videoclip para mi canción.')},
    {id:'series',label:t('Miniseries','Mini-série','Miniserie'),message:t('Help me plan a miniseries.', 'Aide-moi à écrire une mini-série.', 'Ayúdame a escribir una miniserie.')},
    prompt, references, {id:'estimate',label:t('Budget','Devis','Precio'),
      message:t('How much would a 3-minute video cost?', 'Combien coûterait une vidéo de 3 minutes ?', '¿Cuánto costaría un vídeo de 3 minutos?')},
    image, storyboard, {id:'idea',label:t('Direction','Réalisation','Dirección'),
      message:t('Give me an idea for a short film.', 'Donne-moi une idée de court métrage.', 'Dame una idea para un cortometraje.')},
  ] as const;
}

export type IdeaId = ReturnType<typeof conversationIdeas>[number]['id'];
