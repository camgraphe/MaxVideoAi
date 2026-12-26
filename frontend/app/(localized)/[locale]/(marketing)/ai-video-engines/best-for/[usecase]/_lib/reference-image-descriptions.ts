import type { AppLocale } from '@/i18n/locales';
import { text, type LocalizedText } from './best-for-editorial-copy';

// Captions are keyed by the reviewed content digest. An omitted or reordered
// upload must never inherit the caption of another file. These keys grant no
// access. The caller has already checked each public watch reference.
const descriptions: Record<string, LocalizedText> = {
  '7b0243d210025bfb555a4f60a87c7ad8a93c6f20b767b04985c0b677487ffdef': text(
    'Final frame on the beach, with snow still on the traveller’s red cap',
    'Dernière image sur la plage, avec de la neige sur la casquette rouge du voyageur',
    'Fotograma final en la playa con nieve en la gorra roja del viajero',
  ),
  '7878d8fbe398b48352052e7bf3fdc74f3c1a00c3b7349f9eaae66e4ab28d1554': text(
    'Character portrait showing the red cap and blue jacket',
    'Portrait du personnage avec sa casquette rouge et sa veste bleue',
    'Retrato del personaje con gorra roja y chaqueta azul',
  ),
  '7f432623c122720ba710c905d80ac9cf8d1fa5be37f226d448496e72b7fb8436': text(
    'Wide-angle shot of the traveller holding the bag as he falls from the plane',
    'Plan au grand-angle du voyageur accroché au sac à la sortie de l’avion',
    'Plano gran angular del viajero agarrado a la bolsa al caer del avión',
  ),
  '891e7d0ee2d04222360cb34c8cdd2a939768992703fbc7d8c9c099c560f63c88': text(
    'Low camera angle on the traveller riding the bag down a snowy slope',
    'Caméra au ras de la neige face au voyageur qui dévale la pente sur son sac',
    'Cámara a ras de la nieve frente al viajero que baja la pendiente sobre la bolsa',
  ),
  '694c53d1c27f93ab30f725871973ccf60a5545d9d1b50f70157198da5163f117': text(
    'Waitress holding a phone outside the diner at dawn',
    'Serveuse avec son téléphone devant le restaurant à l’aube',
    'Camarera con el teléfono frente al restaurante al amanecer',
  ),
  '1aa841176945e0be2dc529e5a9de53611413420983aaa0ca152cea9f0ae4d7c3': text(
    'Close-up of the receipt printer and its gold sun emblem',
    'Gros plan sur l’imprimante de tickets et son emblème de soleil doré',
    'Primer plano de la impresora de recibos y su emblema de sol dorado',
  ),
  '44828a0805d137f8b7cab5533ee1589a4a70496242a98d52712ff7f044ac4fdb': text(
    'Black-and-white portrait of the singer at the microphone',
    'Portrait en noir et blanc de la chanteuse au micro',
    'Retrato en blanco y negro de la cantante ante el micrófono',
  ),
  'b61e0f61b329440f0255a38f675222e63b63c697925f804c64975f14263beead': text(
    'Wide shot showing the full stage and the audience in silhouette',
    'Plan large de toute la scène avec le public en silhouette',
    'Plano general del escenario con las siluetas del público en primer término',
  ),
};

export function referenceImageDescription(url: string, locale: AppLocale) {
  const digest = url.match(/\/([a-f0-9]{64})\.[a-z0-9]+$/)?.[1];
  return digest ? descriptions[digest]?.[locale] : undefined;
}
