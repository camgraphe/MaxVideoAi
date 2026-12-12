import { localizeMarketingHref } from '@/lib/i18n/marketing-locale-switch';
import { words, type Language } from './locale';
import { icons } from './reel';

export const localModel = (slug: string, locale: Language['locale']) => localizeMarketingHref('/models/' + slug, locale);
const p = '/brand/partners/';
const constellation = [
  ['veo-3-1', 'Veo', p+'google/google-mark-light.svg', '#deebfa', 13,24,-12],
  ['wan-3', 'Wan 3', icons.wan, '#e1d7fe', 31,13,9],
  ['seedance-2-5', 'Seedance 2.5', icons.seedance, '#545fa0', 49,10,-8],
  ['magi-2', 'MAGI-2', p+'magi/magi-mark-light.svg', '#f7e9d8', 67,14,-9],
  ['minimax-h3', 'MiniMax H3', p+'minimax/minimax-mark-light.svg', '#cee4d7', 86,23,9],
  ['luma-ray-3-2', 'Luma', p+'luma/luma-mark-light.png', '#f4f3ef', 7,53,9],
  ['happywan', 'HappyWan', icons.happywan, '#ff7000', 28,48,-10],
  ['kling-v4', 'Kling 4.0', icons.kling, '#050606', 71,47,10],
  ['grok-imagine-video-1-5', 'Grok', p+'xai/grok-app-icon.png', '#060708', 92,53,-9],
  ['nano-banana-3', 'Nano Banana', p+'mcp/gemini-mark.svg', '#fbe184', 14,79,-8],
  ['gpt-image-2-6-sunburst', 'GPT Image', p+'openai/openai-mark-light.svg', '#d2e7db', 33,82,7],
  ['seedream-5-5', 'Seedream', p+'bytedance/bytedance-mark-light.svg', '#e3d9f4', 52,88,-7],
  ['audio', 'ElevenLabs', '', '#fffdfa', 70,80,10],
  ['audio', 'MiniMax Music', p+'minimax/minimax-mark-light.svg', '#f8d9b8', 88,80,-7],
] as const;

// Keep display names, order and localized URLs shared by the links and ItemList.
export function modelOrbit(locale: Language['locale']) {
  return {
    label: words(locale)('Video, image and audio models', 'Modèles vidéo, image et audio', 'Modelos de video, imagen y audio'),
    items: constellation.map(([slug, name, icon, color, x, y, tilt]) => ({
      slug, name, icon, color, x, y, tilt,
      publicHref: slug === 'audio' ? null : localModel(slug, locale),
    })),
  };
}
