import type { AppLocale } from '@/i18n/locales';
import { CALIFORNIA_CURSOR_FILM } from '@/config/california-cursor-film';
import { words } from './locale';
import films from '@/config/magi-2-reviewed-films.json';
import { magiWatchExample } from '@/config/magi-watch-example';
import demos from '@/config/home-cinema-demos.json';
import finalMedia from '@/config/model-cinematic-final-media.json';

// The server can stream the gallery before the public video lookup finishes.
// Use the approved film's own poster even if that lookup never completes.
const stills = {
  greenhouse: `https://media.maxvideoai.com/marketing-media/${films.greenhouse.copyId}/eb135b100433f74350701f8cc59a0676d3ccf19795ff56a6a8890e3d29cb0c95.jpg`,
};

export type Story = {
  key: string; tag: string; title: string; intro: string; seconds: number; name: string; engine: string;
  body: string; guide: string; detail: string; action: string; mode: string;
  cover: string; clip?: string; editedPoster?: string; thumb?: string; stills?: string[]; listen?: string;
  promptExcerpt?: { lead: string; rest: string };
} & (
  | { watch: string; promptPage?: never }
  | { watch?: never; promptPage: string; clip: string }
);

// Bind the single-clock comparison to this exact public input and the approved
// corrected output. If either changes the gallery must use the current film.
export const vesperPair = {
  source: '3f0f35226b4e095c90385002beb0b4df5363a83c9b55b13250fcbd02d07ff810',
  result: '44996979bd190a0546af8b9333586ffdede3507ff81e661538220a4165e5f742',
  media: { clip: demos.vesper.clip, cover: demos.vesper.original, editedPoster: demos.vesper.edited, thumb: demos.vesper.edited },
};

export function buildStories(locale: AppLocale, preview: string | null, includeDemos = true): Story[] {
  const t = words(locale);
  const local = preview + '/the-last-elevator/';
  const magi = local + 'story-sources/magi-2/';
  const watch = (preview ? 'https://maxvideoai.com' : '') + '/video/';
  const common = { engine: 'magi-2', name: 'MAGI-2' };
  const assets = '/assets/model-examples/magi-2/';
  const stories: Story[] = [
    { ...common, key: 'references', mode: 'ref2v', seconds: magiWatchExample.duration, watch: (preview ? 'https://maxvideoai.com' : '') + magiWatchExample.watch,
      title: magiWatchExample.title, tag: t('References', 'Références', 'Referencias'),
      intro: t('Use a product and a portrait', 'Associez un objet et un portrait', 'Combina un producto y un retrato'),
      name: common.name, detail: t('Reference-to-video', 'Références en vidéo', 'Referencias a video'),
      body: t('Two photos, one deal in the desert. A product shot sets the watch. A portrait casts the driver.',
        'Deux photos pour une rencontre dans le désert. L’une donne le modèle de la montre, l’autre le visage de la conductrice.',
        'Dos fotos para un trato en el desierto. Una define el reloj y la otra, el rostro de la conductora.'),
      action: t('Use my references', 'Utiliser mes références', 'Usar mis referencias'),
      guide: '/ai-video-engines/best-for/reference-to-video',
      cover: preview ? magi + 'driver-shot.webp' : magiWatchExample.poster,
      ...(preview && { clip: magi + 'mojave.mp4', stills: [magi + 'watch.webp', magi + 'driver.webp'], thumb: magi + 'watch-sm.webp' }) },
    { ...common, key: 'image', mode: 'fl2v', seconds: 6, watch: watch + 'magi-2-greenhouse',
      title: 'La serre', tag: t('Image', 'Image', 'Imagen'), detail: t('Image-to-video', 'Image en vidéo', 'Imagen a video'),
      intro: t('Set the first and last frames', 'Fixez le début et la fin', 'Define el inicio y el final'),
      body: t('Start with a closed door. End with it open. MAGI-2 creates the movement between the two images.',
        'La porte est fermée sur la première image et ouverte sur la dernière. MAGI-2 crée le mouvement entre les deux.',
        'La puerta está cerrada en la primera imagen y abierta en la última. MAGI-2 crea el movimiento entre las dos.'),
      guide: '/ai-video-engines/best-for/image-to-video', action: t('Animate my image', 'Animer mon image', 'Animar mi imagen'),
      cover: preview ? magi + 'greenhouse.webp' : stills.greenhouse,
      ...(preview && { clip: magi + 'greenhouse.mp4', stills: [magi + 'door-start.webp', magi + 'door-end.webp'] }) },
    { key: 'text', mode: 't2v', engine: CALIFORNIA_CURSOR_FILM.modelSlug, seconds: 30,
      watch: (preview ? 'https://maxvideoai.com' : '') + CALIFORNIA_CURSOR_FILM.watchHref,
      title: 'California Pop', tag: t('Text', 'Texte', 'Texto'), name: CALIFORNIA_CURSOR_FILM.model,
      detail: t('Text-to-video', 'Texte en vidéo', 'Texto a video'),
      intro: t('Direct a product ad', 'Réalisez un spot produit', 'Dirige un anuncio'),
      promptExcerpt: { lead: 'A mischievous giant DESKTOP MOUSE CURSOR', rest: 'edits the real world around a young woman.' },
      body: t('One prompt directs nine comic beats on a California street, from a towering ice cream cone to a new pink hairdo.',
        'Un seul prompt enchaîne neuf gags dans une rue de Californie, du cornet de glace géant aux cheveux roses.',
        'Un solo prompt encadena nueve escenas cómicas en una calle de California, desde un helado gigante hasta un cambio de look con el pelo rosa.'),
      action: t('Start from text', 'Partir d’un texte', 'Empezar con texto'), guide: '/ai-video-prompt-generator',
      clip: preview ? local + 'clips/reel/california-pop.mp4' : CALIFORNIA_CURSOR_FILM.video,
      cover: preview ? local + 'clips/reel/california-pop.webp' : CALIFORNIA_CURSOR_FILM.poster },
    { ...common, key: 'video', mode: 'v2v', seconds: 12, watch: watch + 'magi-2-boutonniere-vesper',
      title: 'La boutonnière · Vesper', tag: t('Video', 'Vidéo', 'Video'),
      intro: t('Keep the cut, swap the driver', 'Changez le conducteur', 'Cambia al conductor'),
      detail: t('Video-to-video', 'Vidéo à vidéo', 'Video a video'),
      body: t('Vesper takes the wheel. The chase keeps its original cuts and camera moves.',
        'Vesper prend le volant. Le montage et les mouvements de caméra de la poursuite restent les mêmes.',
        'Vesper toma el volante. La persecución conserva los cortes y los movimientos de cámara originales.'),
      action: t('Edit my video', 'Modifier ma vidéo', 'Editar mi video'), guide: '/models/magi-2',
      cover: preview ? magi + 'wipe.webp' : assets + 'vesper-market-v2.webp',
      ...(preview && includeDemos && { ...vesperPair.media, stills: [magi + 'mantis.webp'] }) },
  ];
  // The dialogue is extracted from the same film presented in the model's prompt guide.
  const diner = finalMedia.clips['the-blue-hour'];
  if (includeDemos) stories.push({
    key: 'audio', mode: 't2v', seconds: Math.round(diner.durationSeconds), promptPage: '/models/seedance-2-5-flash#prompting',
    name: 'Seedance 2.5 Flash', engine: 'seedance-2-5-flash', title: t('The Last Train', 'Le dernier train', 'El último tren'),
    tag: t('Audio', 'Son', 'Audio'), detail: t('Dialogue & sound', 'Dialogue et son', 'Diálogo y sonido'),
    intro: t('Hear the generated dialogue', 'Écoutez les voix générées', 'Escucha las voces generadas'),
    body: t('Listen to the exchange, then watch the scene. The model created the voices and picture together. To start from your own recording, try LTX.',
      'Écoutez la réplique, puis regardez la scène. Les voix et l’image ont été créées ensemble. Pour partir de votre propre enregistrement, essayez LTX.',
      'Escucha el diálogo y después mira la escena. El modelo creó las voces y la imagen a la vez. Para usar tu propia grabación, prueba LTX.'),
    action: t('Create with sound', 'Créer avec du son', 'Crear con audio'), guide: '/models/ltx-2-5-pro',
    cover: diner.poster, clip: diner.src, listen: demos.dialogue,
  });
  return stories;
}
