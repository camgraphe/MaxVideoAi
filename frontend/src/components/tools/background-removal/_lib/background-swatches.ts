import type { BackgroundRemovalStudioBackgroundColor } from '@/types/tools-background-removal';

export function backgroundSwatch(color: BackgroundRemovalStudioBackgroundColor, tile: number) {
  if (color === 'Transparent') return `conic-gradient(#c2c6c5 25%, #f9f9f9 0 50%, #c2c6c5 0 75%, #f9f9f9 0) 0 0/${tile}px ${tile}px`;
  return color === 'Green' ? '#00c352' : color;
}

export function backgroundColorLabels(locale: string): Record<BackgroundRemovalStudioBackgroundColor, string> {
  const localize = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  return {
    Transparent: localize('Transparent', 'Transparent', 'Transparente'),
    White: localize('White', 'Blanc', 'Blanco'), Black: localize('Black', 'Noir', 'Negro'),
    Gray: localize('Gray', 'Gris', 'Gris'), Red: localize('Red', 'Rouge', 'Rojo'),
    Green: localize('Green', 'Vert', 'Verde'), Blue: localize('Blue', 'Bleu', 'Azul'),
    Yellow: localize('Yellow', 'Jaune', 'Amarillo'), Cyan: localize('Cyan', 'Cyan', 'Cian'),
    Magenta: 'Magenta', Orange: localize('Orange', 'Orange', 'Naranja'),
  };
}
