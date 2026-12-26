import type { BLOG_SLUGS_BY_CANONICAL } from '@/config/blog-slugs';
import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { isCreatorPublicPathAvailable } from '@/lib/toolbox/creator-availability';
import type { AcademyLesson } from './catalog';

// One editorial relationship feeds the lesson, the source article and the portable guide.
export const articleGuides = {
  'storyboard-to-video-ai': ['33'],
  'change-camera-angle-with-ai': ['07', '10'],
  'multiple-camera-angles-from-one-image': ['07', '11'],
  'ai-character-sheet-generator': ['23', '24'],
  'how-to-create-consistent-ai-characters': ['23', '24', '34'],
  'change-video-background-wan-3-prime': ['18', '19'],
  'ai-product-ads-chatgpt-blender': ['37', '13'],
  'blender-animatic-ai-product-reveal-source-vs-reference': ['13', '17'],
  'website-images-30-second-social-ad-chatgpt-work-maxvideoai': ['46', '37'],
  '30-second-music-promo-two-minimax-h3-clips': ['47', '35'],
  'ai-video-project-cost': ['03', '48'],
  'compare-ai-video-platforms': ['02', '03'],
  'course-visual-kit-claude-desktop-maxvideoai': ['38', '06'],
  'pack-broll-codex-cli-maxvideoai': ['39', '40'],
} satisfies Partial<Record<keyof typeof BLOG_SLUGS_BY_CANONICAL, string[]>>;

export const readingTitle = { en: 'Further reading', fr: 'Pour aller plus loin', es: 'Para saber más' };

const titles: Record<keyof typeof articleGuides, Record<AppLocale, string>> = {
  'storyboard-to-video-ai':
    { en: 'Keep a character consistent and cut between two boards', fr: 'Garder le même personnage et raccorder deux planches', es: 'Mantener al mismo personaje y enlazar dos tableros' },
  'change-camera-angle-with-ai':
    { en: 'Changing the camera angle in one photo', fr: 'Changer l’angle de caméra à partir d’une photo', es: 'Cambiar el ángulo de cámara de una foto' },
  'multiple-camera-angles-from-one-image':
    { en: 'Several views from a single image', fr: 'Obtenir plusieurs vues depuis une seule image', es: 'Crear varias vistas a partir de una imagen' },
  'ai-character-sheet-generator':
    { en: 'Making a character sheet', fr: 'Créer une fiche de personnage', es: 'Crear una ficha de personaje' },
  'how-to-create-consistent-ai-characters':
    { en: 'Keeping a character consistent across scenes', fr: 'Garder le même personnage au fil des scènes', es: 'Mantener el mismo personaje en todas las escenas' },
  'change-video-background-wan-3-prime':
    { en: 'Replacing the background of a video', fr: 'Remplacer le décor d’une vidéo', es: 'Sustituir el fondo de un video' },
  'ai-product-ads-chatgpt-blender':
    { en: 'Inside the FIZZ commercial', fr: 'Les coulisses de la publicité FIZZ', es: 'Cómo se hizo el anuncio de FIZZ' },
  'blender-animatic-ai-product-reveal-source-vs-reference':
    { en: 'Using a Blender animatic as a motion reference', fr: 'Guider le mouvement avec une animatique Blender', es: 'Guiar el movimiento con una animática de Blender' },
  'website-images-30-second-social-ad-chatgpt-work-maxvideoai':
    { en: 'A 30-second ad from website images', fr: 'Des images du site à une pub de 30 secondes', es: 'Un anuncio de 30 segundos con las imágenes de una web' },
  '30-second-music-promo-two-minimax-h3-clips':
    { en: 'Editing a music promo from two clips', fr: 'Monter une bande-annonce musicale avec deux plans', es: 'Montar una promoción musical con dos planos' },
  'ai-video-project-cost':
    { en: 'Estimating the cost of a complete video', fr: 'Estimer le coût d’une vidéo entière', es: 'Estimar el costo de un video completo' },
  'compare-ai-video-platforms':
    { en: 'Comparing AI video platforms', fr: 'Comparer les plateformes de vidéo IA', es: 'Comparar plataformas de video con IA' },
  'course-visual-kit-claude-desktop-maxvideoai':
    { en: 'Preparing course visuals with Claude', fr: 'Préparer des visuels de cours avec Claude', es: 'Preparar imágenes para un curso con Claude' },
  'pack-broll-codex-cli-maxvideoai':
    { en: 'Planning B-roll with Codex', fr: 'Préparer des plans de coupe avec Codex', es: 'Preparar planos de recurso con Codex' },
};

type Reference = { path: string; lessons: string[]; label: Record<AppLocale, string> };
const pages: Reference[] = [
  { path: '/ai-video-engines/happywan-vs-magi-2', lessons: ['02'],
    label: { en: 'HappyWan or MAGI-2 for a long scene?', fr: 'HappyWan ou MAGI-2 pour une scène longue ?', es: '¿HappyWan o MAGI-2 para una escena larga?' } },
  { path: '/ai-video-engines/happywan-vs-wan-3', lessons: ['13'],
    label: { en: 'Video references in HappyWan and Wan 3', fr: 'Les références vidéo dans HappyWan et Wan 3', es: 'Referencias de video en HappyWan y Wan 3' } },
  { path: '/ai-video-engines/happywan-vs-happywan-prime', lessons: ['24'],
    label: { en: 'Compare how HappyWan and HappyWan Prime use references', fr: 'Comparer les références de HappyWan et de HappyWan Prime', es: 'Comparar las referencias de HappyWan y HappyWan Prime' } },
  { path: '/examples/happywan', lessons: ['12', '16'],
    label: { en: 'HappyWan examples with the original prompts', fr: 'Voir les vidéos HappyWan et leurs prompts d’origine', es: 'Ver videos de HappyWan con sus prompts originales' } },
  { path: '/examples/magi', lessons: ['11', '14'],
    label: { en: 'MAGI-2 films with dialogue and frame controls', fr: 'Explorer les dialogues et les cadrages des films MAGI-2', es: 'Explorar diálogos y encuadres de videos con MAGI-2' } },
  { path: '/models/seedance-2-6#capability-create', lessons: ['01', '15'],
    label: { en: 'See how a scene starts from text in Seedance 2.6', fr: 'Voir une scène créée à partir de texte avec Seedance 2.6', es: 'Ver una escena creada a partir de texto con Seedance 2.6' } },
  { path: '/models/seedance-2-6#capability-image', lessons: ['10'],
    label: { en: 'Compare the starting photo and animation in Seedance 2.6', fr: 'Comparer la photo et son animation avec Seedance 2.6', es: 'Comparar la foto y su animación con Seedance 2.6' } },
  { path: '/models/seedance-2-6#capability-modify', lessons: ['17'],
    label: { en: 'Compare the original and edited clips in Seedance 2.6', fr: 'Comparer le plan original et sa version modifiée avec Seedance 2.6', es: 'Comparar la toma original y la editada con Seedance 2.6' } },
  { path: '/ai-video-engines', lessons: ['03'],
    label: { en: 'Compare video models side by side', fr: 'Comparer deux modèles vidéo côte à côte', es: 'Comparar dos modelos de video lado a lado' } },
  { path: '/examples/seedance', lessons: ['01', '10', '15', '17'],
    label: { en: 'Explore shots and their original prompts', fr: 'Explorer les plans et leurs prompts d’origine', es: 'Ver los planos y sus prompts originales' } },
  { path: '/tools/background-removal', lessons: ['08'],
    label: { en: 'See how a transparent PNG looks on different backgrounds', fr: 'Voir un PNG transparent sur différents fonds', es: 'Ver un PNG transparente sobre distintos fondos' } },
  { path: '/models/image', lessons: ['05', '08'],
    label: { en: 'Browse the image models', fr: 'Voir les modèles d’image', es: 'Explorar los modelos de imagen' } },
  { path: '/models/video', lessons: ['14'],
    label: { en: 'Check the video models and their capabilities', fr: 'Vérifier les capacités des modèles vidéo', es: 'Consultar las funciones de los modelos de video' } },
  { path: '/docs#library', lessons: ['04'],
    label: { en: 'Find a generation in your media library', fr: 'Retrouver une création dans sa bibliothèque', es: 'Buscar una creación en tu biblioteca' } },
  { path: '/docs/get-started', lessons: ['27', '28', '29', '30'],
    label: { en: 'Get started with standalone audio', fr: 'Créer un son sans générer de vidéo', es: 'Crear audio sin generar un video' } },
  { path: '/docs#pricing', lessons: ['44', '45'],
    label: { en: 'Where to check your payment history', fr: 'Où consulter l’historique des paiements', es: 'Dónde consultar el historial de pagos' } },
  { path: '/docs/get-started', lessons: ['31'],
    label: { en: 'Start with an idea and let Milo write the prompt', fr: 'Donner une idée à Milo et le laisser rédiger le prompt', es: 'Dar una idea a Milo para que escriba el prompt' } },
  { path: '/tools/upscale', lessons: ['09', '20'],
    label: { en: 'Check supported upscaling options', fr: 'Vérifier les options d’agrandissement', es: 'Consultar las opciones de ampliación' } },
  { path: '/tools/background-removal', lessons: ['19'],
    label: { en: 'Review background removal and export options', fr: 'Vérifier les options de détourage et d’export', es: 'Consultar las opciones para quitar el fondo y exportar' } },
  { path: '/tools/video-focus-fix', lessons: ['21'],
    label: { en: 'Explore the video focus tool', fr: 'Découvrir l’outil de correction de mise au point', es: 'Explorar la herramienta de enfoque de video' } },
  { path: '/tools/subtitles', lessons: ['22'],
    label: { en: 'Compare subtitle formats', fr: 'Comparer les formats de sous-titres', es: 'Comparar formatos de subtítulos' } },
  { path: '/tools/motion-transfer', lessons: ['25'],
    label: { en: 'Check motion transfer inputs', fr: 'Voir les sources à préparer pour un transfert de mouvement', es: 'Preparar los archivos para transferir movimiento' } },
  { path: '/tools/lip-sync', lessons: ['26'],
    label: { en: 'Prepare a voice and face for lip sync', fr: 'Préparer un visage et une voix pour la synchronisation', es: 'Preparar una cara y una voz para la sincronización labial' } },
  { path: '/tools/storyboard', lessons: ['33'],
    label: { en: 'See an example of a storyboard and timed prompt', fr: 'Voir un exemple de storyboard avec son prompt minuté', es: 'Ver un ejemplo de guion gráfico con su prompt y tiempos' } },
  { path: '/studio#workflow', lessons: ['48'],
    label: { en: 'Plan a longer video in Studio', fr: 'Préparer un format long dans Studio', es: 'Planificar un video largo en Studio' } },
  { path: '/studio', lessons: ['31', '32', '34', '35', '46', '47'],
    label: { en: 'See how Milo helps you edit in Studio', fr: 'Voir comment Milo vous aide à monter dans Studio', es: 'Descubrir cómo te ayuda Milo a montar en Studio' } },
  { path: '/docs/mcp', lessons: ['36', '38', '39'],
    label: { en: 'Read the connected assistants guide', fr: 'Lire le guide des assistants connectés', es: 'Leer la guía de asistentes conectados' } },
  { path: '/mcp', lessons: ['36', '40'],
    label: { en: 'Compare ways to connect an assistant', fr: 'Comparer les options de connexion des assistants', es: 'Comparar las formas de conectar un asistente' } },
  { path: '/pay-as-you-go-ai-video-generator', lessons: ['41', '42'],
    label: { en: 'Understand pay-as-you-go generation', fr: 'Comprendre le paiement à l’usage', es: 'Entender el pago por uso' } },
  { path: '/pricing', lessons: ['41', '42', '43'],
    label: { en: 'See current prices and Milo credit terms', fr: 'Consulter les tarifs et les conditions des crédits Milo', es: 'Consultar precios y condiciones de los créditos de Milo' } },
  { path: '/docs/get-started', lessons: ['45'],
    label: { en: 'Check how the wallet works', fr: 'Comprendre le fonctionnement du portefeuille', es: 'Consultar cómo funciona el saldo' } },
];

const studioSections: Record<string, string> = {
  '32': 'ideas', '35': 'change-a-shot', '46': 'website-to-video', '47': 'music-video',
};

export function lessonReading(locale: AppLocale, lesson: Pick<AcademyLesson, 'id' | 'href'>) {
  function item(path: string, label: string) {
    const studioSection = path === '/studio' && process.env.MAXVIDEOAI_PUBLIC_PAGES === 'v3'
      ? studioSections[lesson.id] : undefined;
    const [base, anchor] = path.split('#');
    const fragment = studioSection ?? anchor;
    return { label, href: localizePathFromEnglish(locale, base) + (fragment ? '#' + fragment : '') };
  }
  const articles = (Object.keys(articleGuides) as Array<keyof typeof articleGuides>)
    .filter(slug => articleGuides[slug].includes(lesson.id))
    .map(slug => item('/blog/' + slug, titles[slug][locale]));
  const references = pages.filter(page =>
    page.lessons.includes(lesson.id) && page.path !== lesson.href && isCreatorPublicPathAvailable(page.path)
  ).map(page => item(page.path, page.label[locale]));
  return [...articles, ...references].slice(0, 2);
}
