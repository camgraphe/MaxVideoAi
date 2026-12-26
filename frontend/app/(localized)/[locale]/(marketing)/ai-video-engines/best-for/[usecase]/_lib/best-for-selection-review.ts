import { text, type LocalizedText } from './best-for-editorial-copy';

export { BEST_FOR_REVIEWED as SELECTION_REVIEWED_AT, bestForReviewDay as selectionReviewDay } from '@/config/review-days';
export const SELECTION_RATIONALE: Record<string, LocalizedText> = {
  'image-to-video': text(
    'We checked whether you can supply the opening frame, specify the last frame and control the time between them.',
    'Nous avons vérifié si l’on peut fournir les images de début et de fin et choisir la durée du mouvement.',
    'Revisamos si se pueden definir la primera imagen, la última y la duración del movimiento.',
  ),
  'cinematic-realism': text(
    'We looked for control over camera movement, lighting references and how long a shot can last.',
    'Nous avons privilégié les mouvements de caméra, les références de lumière et la durée disponible pour chaque plan.',
    'Revisamos el control de cámara, las referencias de luz y la duración disponible para cada toma.',
  ),
  'character-reference': text(
    'We checked which models take portraits, support additional views and let you change a subject in existing footage.',
    'Nous avons examiné les portraits acceptés, la possibilité de fournir plusieurs angles et le remplacement d’un sujet déjà filmé.',
    'Revisamos el uso de retratos, la posibilidad de agregar otros ángulos y el cambio de un sujeto en un video.',
  ),
  'reference-to-video': text(
    'We considered which files you can combine and whether each can guide a different element of the scene.',
    'Nous avons comparé les combinaisons de fichiers possibles et le rôle de chacun dans la scène.',
    'Comparamos los tipos de archivo que puedes combinar y el papel de cada uno en la escena.',
  ),
  'multi-shot-video': text(
    'We gave priority to separate shot instructions, control over timing and enough room for a reaction after the action.',
    'Nous avons privilégié les consignes par plan, la maîtrise du rythme et le temps disponible pour une réaction après l’action.',
    'Priorizamos las instrucciones por toma, el control del ritmo y el tiempo para mostrar una reacción.',
  ),
  '4k-video': text(
    'Each selection has a 4K output option. We checked which modes support it and whether you can approve a draft first.',
    'Chaque modèle retenu propose une sortie 4K. Nous avons vérifié les modes compatibles et la possibilité de valider un brouillon.',
    'Cada modelo ofrece salida en 4K. Verificamos los modos compatibles y la opción de aprobar un borrador antes del resultado final.',
  ),
  'ads': text(
    'We looked for control over the opening, how the product enters the frame and where the viewer looks at the end.',
    'Nous avons évalué les réglages de l’accroche, l’entrée du produit dans le cadre et la composition du dernier plan.',
    'Revisamos cómo controlar el inicio, la entrada del producto en cuadro y la composición final.',
  ),
  'ugc-ads': text(
    'We considered vertical framing, speech and the time a presenter needs to show a product in use.',
    'Nous avons retenu le cadrage vertical, la parole et le temps nécessaire pour présenter un produit en situation.',
    'Consideramos el encuadre vertical, el habla y el tiempo necesario para mostrar cómo se usa el producto.',
  ),
  'product-videos': text(
    'We checked how to supply a packshot, guide a reveal and set the closing frame.',
    'Nous avons vérifié comment intégrer une photo produit, guider son apparition et définir la dernière image.',
    'Revisamos cómo usar una foto del producto, guiar su aparición y definir la imagen final.',
  ),
  'lipsync-dialogue': text(
    'We distinguish generated speech from audio you supply. Always review the speaker, voice and timing together.',
    'Nous distinguons les voix générées des enregistrements que vous fournissez. Vérifiez ensemble le visage, la voix et le rythme.',
    'Distinguimos las voces generadas del audio que aportas. Revisa el rostro, la voz y el ritmo al mismo tiempo.',
  ),
  'fast-drafts': text(
    'We looked at the shortest tests, available resolutions and options for reusing a take. Actual render times vary.',
    'Nous avons regardé la durée minimale, les résolutions et la possibilité de reprendre un essai. Les temps de calcul varient.',
    'Revisamos la duración mínima, las resoluciones y las opciones para reutilizar una toma. El tiempo de generación puede variar.',
  ),
  'stylized-anime': text(
    'We looked for ways to anchor the style in a drawing and direct how it moves between poses.',
    'Nous avons privilégié les modèles qui acceptent un dessin et permettent de guider le passage d’une pose à l’autre.',
    'Buscamos opciones para definir el estilo con un dibujo y guiar el movimiento entre poses.',
  ),
};
