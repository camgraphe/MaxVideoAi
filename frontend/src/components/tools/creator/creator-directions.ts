import type { CreatorToolId } from '@/lib/toolbox/creator-tools';

const en = {
  use: 'Use example', clear: 'Remove example',
  studio: ['Black glass', 'Place the product on polished black glass. Shape the silhouette with an amber rim light and a cool blue reflection. Keep the product color, material, outline and lettering intact.'],
  lifestyle: ['Red canyon', 'Set the product on a wet rock in a red canyon at sunset. Catch the orange sky in a pool below. Match the contact shadow and preserve the original shape and label.'],
  photoLight: ['Last light', 'Keep the camera and backdrop fixed. Cast a narrow band of warm light across the front and a cold blue rim along the far edge. Leave the logo readable.'],
  background: ['Golden columns', 'Replace the set with tall columns of amber glass. Keep their reflections on the floor, behind the product. Preserve the camera path, product shape, packaging and label throughout.'],
  videoLight: ['Light sweep', 'Move one strip of golden light from left to right across the product, then let it fade. Keep the original camera movement and readable lettering in every shot.'],
  style: ['Chrome', 'Give the surroundings a liquid chrome finish with deep blue reflections. Keep the product material, logo, colors, timing and original motion unchanged.'],
  motion: ['Stage performance', 'Follow the weight shifts, pauses and turns from the performance video. Preserve the person and clothes from the photo. Keep hands and feet visible against a red stage wall.'],
  speech: ['Last word', 'The speaker looks into the lens, takes a small breath during the pause and smiles gently on the last word. Hold the close-up and keep the mouth visible.'],
};
const fr: typeof en = {
  use: 'Utiliser l’exemple', clear: 'Retirer l’exemple',
  studio: ['Verre noir', 'Place le produit sur une plaque de verre noir poli. Dessine la silhouette avec un liseré ambré et un reflet bleu froid. Conserve la couleur, la matière, les contours et les inscriptions du produit.'],
  lifestyle: ['Canyon rouge', 'Pose le produit sur une roche mouillée dans un canyon rouge au coucher du soleil. Le ciel orange se reflète dans l’eau à ses pieds. Ajuste l’ombre de contact et conserve la forme et l’étiquette.'],
  photoLight: ['Dernier rayon', 'Garde le cadre et le décor. Fais passer une bande de lumière chaude sur la face avant et dessine le bord opposé en bleu froid. Laisse le logo lisible.'],
  background: ['Colonnes dorées', 'Remplace le décor par de hautes colonnes de verre ambré. Leurs reflets glissent sur le sol derrière le produit. Conserve le mouvement de caméra, la forme, l’emballage et l’étiquette sur tout le plan.'],
  videoLight: ['Balayage lumineux', 'Fais glisser une bande de lumière dorée de gauche à droite sur le produit, puis laisse-la disparaître. Garde la caméra d’origine et les inscriptions lisibles pendant tout le plan.'],
  style: ['Chrome', 'Donne au décor une finition de chrome liquide aux reflets bleu nuit. Conserve la matière du produit, son logo, ses couleurs, son rythme et son mouvement.'],
  motion: ['Jeu de scène', 'Suis les transferts de poids, les pauses et les demi-tours de la vidéo. Garde le visage et la tenue de la photo. Cadre les mains et les pieds devant un mur de scène rouge.'],
  speech: ['Dernier mot', 'Le regard reste dans l’objectif. Une courte inspiration pendant la pause, puis un sourire discret sur le dernier mot. Tiens le gros plan et laisse la bouche bien visible.'],
};
const es: typeof en = {
  use: 'Usar ejemplo', clear: 'Quitar ejemplo',
  studio: ['Vidrio negro', 'Coloca el producto sobre vidrio negro pulido. Perfila la silueta con luz ámbar y un reflejo azul frío. Conserva el color, el material, el contorno y las letras del producto.'],
  lifestyle: ['Cañón rojo', 'Coloca el producto sobre una roca mojada en un cañón rojo al atardecer. El cielo naranja se refleja en un charco. Ajusta la sombra de contacto y conserva la forma y la etiqueta.'],
  photoLight: ['Última luz', 'Mantén el encuadre y el fondo. Proyecta una franja de luz cálida sobre el frente y perfila el lado opuesto con azul frío. Deja el logotipo legible.'],
  background: ['Columnas doradas', 'Cambia el fondo por altas columnas de vidrio ámbar. Sus reflejos se deslizan por el suelo detrás del producto. Conserva el movimiento de cámara, la forma, el envase y la etiqueta en toda la toma.'],
  videoLight: ['Barrido de luz', 'Desplaza una franja de luz dorada de izquierda a derecha por el producto hasta que se desvanezca. Mantén el movimiento de cámara original y las letras legibles durante toda la toma.'],
  style: ['Cromo', 'Da al entorno un acabado de cromo líquido con reflejos azul oscuro. Mantén el material, el logotipo, los colores, el ritmo y el movimiento del producto.'],
  motion: ['En escena', 'Sigue los cambios de peso, las pausas y los giros del video. Conserva la cara y la ropa de la foto. Mantén las manos y los pies en el encuadre sobre una pared roja de escenario.'],
  speech: ['Última palabra', 'La mirada se dirige al objetivo. Una pequeña inspiración durante la pausa y una sonrisa sutil al pronunciar la última palabra. Mantén el primer plano y la boca visible.'],
};

export function creatorDirection(locale: string, tool: CreatorToolId, settings: Record<string, string>) {
  const c = locale.startsWith('fr') ? fr : locale.startsWith('es') ? es : en;
  const sample = tool === 'product-photo-editor'
    ? settings.action === 'lifestyle' ? c.lifestyle : settings.action === 'lighting' ? c.photoLight : c.studio
    : tool === 'product-video-editor'
      ? settings.action === 'style' ? c.style : settings.action === 'lighting' ? c.videoLight : c.background
      : tool === 'motion-transfer' ? c.motion : tool === 'lip-sync' && settings.mode === 'photo' ? c.speech : null;
  if (!sample) return null;
  const [name, instruction] = sample;
  if (settings.instruction && settings.instruction !== instruction) return null;
  return { label: settings.instruction ? c.clear : c.use + ' · ' + name, value: settings.instruction ? '' : instruction };
}
