import type { toolPathnames } from '@/i18n/tool-pathnames';
import { isCreatorPublicPathAvailable } from '@/lib/toolbox/creator-availability';
import { CANONICAL_PRODUCTION_ORIGIN } from '@/lib/siteOrigin';

type Guide = keyof typeof toolPathnames | '/tools/video-background-changer';

const publicGuides = {
  '/tools/storyboard': 'Plan shots with Milo, create a storyboard and a timed video prompt, check the price for selected retouches and link three boards for up to 45 seconds',
  '/tools/character-builder': 'Character Studio for portraits, character sheets and reusable looks',
  '/tools/recast': 'Recast a video with a new character or direct a new take from a portrait',
  '/tools/angle': 'Change the camera angle of a still image and check the new viewpoint',
  '/tools/motion-transfer': 'Transfer a filmed movement to a character image',
  '/tools/lip-sync': 'Match a face in a photo or video to a voice recording',
  '/tools/product-photo-editor': 'Change the light and background of a product photo',
  '/tools/product-video-editor': 'Edit a product video and compare the result with the original shot',
  '/tools/video-background-changer': 'Change a video setting and compare the original take with a generated scene',
  '/tools/background-removal': 'Remove a video background for a transparent WebM or a solid-color export',
  '/tools/video-restoration': 'Choose a video repair for grain, jerky movement, motion blur or compression artifacts',
  '/tools/video-focus-fix': 'Check an out-of-focus video and review the limits of deblurring',
  '/tools/upscale': 'Calculate image and video dimensions before upscaling',
  '/tools/subtitles': 'Edit captions and choose between SRT, VTT and a subtitled MP4',
} satisfies Record<Guide, string>;

/** One English canonical per published guide. Never link to an editor or a saved draft. */
export function toolGuideDiscovery() {
  const links = Object.entries(publicGuides)
    .filter(([path]) => isCreatorPublicPathAvailable(path))
    .map(([path, label]) => `* [${label}](${CANONICAL_PRODUCTION_ORIGIN}${path})`);
  return ['## Creative tools and worked examples', '', ...links].join('\n');
}
