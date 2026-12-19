import type { AppLocale } from '@/i18n/locales';
import { ANGLE_ORBIT_ASSETS } from '@/components/tools/angle/landing/angle-landing-assets';
import frames from '@/config/model-cinematic-start-frames.json';
import { academyCopy } from './copy';

const references = {
  en: { shoe: 'Side view of a blue and white sneaker', turned: 'Three-quarter view of the same sneaker', frame: 'Drummer on a rooftop at dusk', source: 'Source', result: '45° view' },
  fr: { shoe: 'Basket bleue et blanche de profil', turned: 'La même basket vue de trois quarts', frame: 'Batteuse sur un toit au crépuscule', source: 'Source', result: 'Vue à 45°' },
  es: { shoe: 'Zapatilla azul y blanca de perfil', turned: 'La misma zapatilla en vista de tres cuartos', frame: 'Baterista en una azotea al anochecer', source: 'Original', result: 'Vista a 45°' },
};

export function academyReferences(id: string, locale: AppLocale) {
  const copy = academyCopy[locale];
  const ref = references[locale];
  const pair = ANGLE_ORBIT_ASSETS.product;
  const drummer = frames.find(item => item.id === 'after-the-beat');
  const source = '/academy-media/12/reference.png';
  return {
    '07': [{ src: pair.source, href: pair.source, alt: ref.shoe, label: ref.source }, { src: pair.output, href: pair.output, alt: ref.turned, label: ref.result }],
    '10': drummer ? [{ src: drummer.display.url, href: drummer.original.url, alt: ref.frame, label: copy.reference }] : [],
    '12': [{ src: source, href: source, alt: copy.referenceAlt, label: copy.reference }],
  }[id] ?? [];
}
