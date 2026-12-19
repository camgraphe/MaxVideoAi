import type { AppLocale } from '@/i18n/locales';
import { ANGLE_ORBIT_ASSETS } from '@/components/tools/angle/landing/angle-landing-assets';
import { academyCopy } from './copy';

const references = {
  en: { shoe: 'Side view of a blue and white sneaker', turned: 'Three-quarter view of the same sneaker', frame: 'Dancer in a saffron skirt on pale tiles', source: 'Source', result: '45° view' },
  fr: { shoe: 'Basket bleue et blanche de profil', turned: 'La même basket vue de trois quarts', frame: 'Danseuse en jupe safran sur un carrelage clair', source: 'Source', result: 'Vue à 45°' },
  es: { shoe: 'Zapatilla azul y blanca de perfil', turned: 'La misma zapatilla en vista de tres cuartos', frame: 'Bailarina con falda azafrán sobre baldosas claras', source: 'Original', result: 'Vista a 45°' },
};

export function academyReferences(id: string, locale: AppLocale) {
  const copy = academyCopy[locale];
  const ref = references[locale];
  const pair = ANGLE_ORBIT_ASSETS.product;
  const dancer = 'https://media.maxvideoai.com/marketing-media/423f6048-9fed-42e6-91f0-643c3322ab05/94927f253522cb903bebbcaaaecaebed3d6de27e235ed1948d8323cd7bbe3b5c.jpg';
  const source = '/academy-media/12/reference.png';
  return {
    '07': [{ src: pair.source, href: pair.source, alt: ref.shoe, label: ref.source }, { src: pair.output, href: pair.output, alt: ref.turned, label: ref.result }],
    '10': [{ src: '/academy-media/10/before.webp', href: dancer, alt: ref.frame, label: copy.reference }],
    '12': [{ src: source, href: source, alt: copy.referenceAlt, label: copy.reference }],
  }[id] ?? [];
}
