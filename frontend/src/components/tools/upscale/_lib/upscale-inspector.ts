import type { UpscaleMediaType, UpscaleMode, UpscaleTargetResolution } from '@/types/tools-upscale';
import { getTargetResolutionHeight } from '@/lib/tools-upscale';

export function upscaleInspectorCopy(locale: string) {
  if (locale === 'fr') return {
    image: 'Image', video: 'Vidéo', kind: 'Type de fichier', factor: 'Facteur d’agrandissement',
    startImage: 'Agrandir mon image', startVideo: 'Agrandir ma vidéo',
    sample: 'Exemple', input: 'Source', output: 'Taille visée', simulation: 'Exemple de taille',
    label: 'Loupe sur l’illustration', reset: 'Recentrer', zoom: 'Déplacer la loupe',
    help: 'Touchez un détail, faites glisser la loupe ou utilisez les flèches. Cette loupe agrandit l’original.',
    imageAlt: 'En gros plan, les yeux d’une coursière sous la pluie.',
    videoAlt: 'Une coursière en imperméable jaune court sur un quai inondé.',
  };
  if (locale === 'es') return {
    image: 'Imagen', video: 'Video', kind: 'Tipo de archivo', factor: 'Factor de ampliación',
    startImage: 'Ampliar mi imagen', startVideo: 'Ampliar mi video',
    sample: 'Ejemplo', input: 'Original', output: 'Tamaño previsto', simulation: 'Ejemplo de tamaño',
    label: 'Lupa en la ilustración', reset: 'Centrar', zoom: 'Mover la lupa',
    help: 'Toca un detalle, arrastra la lupa o usa las flechas. La lupa amplía el original.',
    imageAlt: 'Primer plano de los ojos de una mensajera bajo la lluvia.',
    videoAlt: 'Una mensajera con un impermeable amarillo corre por un andén inundado.',
  };
  return {
    image: 'Image', video: 'Video', kind: 'File type', factor: 'Scale factor',
    startImage: 'Upscale my image', startVideo: 'Upscale my video',
    sample: 'Example', input: 'Source', output: 'Target size', simulation: 'Example size',
    label: 'Magnifier on illustration', reset: 'Recenter', zoom: 'Move the magnifier',
    help: 'Tap a detail, drag the lens or use the arrow keys. This magnifies the original illustration.',
    imageAlt: 'Close-up on the eyes of a courier in the rain.',
    videoAlt: 'A courier in a yellow raincoat runs across a flooded train platform.',
  };
}

export function sampleUpscaleSize(mode: UpscaleMode, factor: number, target?: UpscaleTargetResolution) {
  const height = mode === 'target' && target ? getTargetResolutionHeight(target) : 540 * factor;
  return { sourceWidth: 960, sourceHeight: 540, width: Math.round(height * 16 / 9), height };
}

export function upscaleGuideHref(locale: string, mediaType: UpscaleMediaType, factor: 2 | 4) {
  const params = new URLSearchParams({ lang: locale, kind: mediaType, factor: String(factor) });
  return `/app/tools/upscale?${params}`;
}

export function upscaleEntryFactor(value?: string | null) {
  return value === '4' ? 4 : value === '2' ? 2 : undefined;
}
