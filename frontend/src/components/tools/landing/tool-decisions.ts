import type { AppLocale } from '@/i18n/locales';
import type { CreatorToolId } from '@/lib/toolbox/creator-availability';

export type DecisionId = CreatorToolId | 'angle' | 'character-builder' | 'background-removal' | 'upscale' | 'video-restoration';

export type Decision = {
  question: string;
  answer: string;
  cases: readonly (readonly [string, string])[];
  related: string;
};
export type Decisions = Record<DecisionId, Decision>;

/** Fragments are stable across translations. The English background example has no translated route. */
export const decisionLinks: Record<DecisionId, { fragment: string; englishPath: string; translatedPath?: string }> = {
  'angle': { fragment: 'photo-to-video', englishPath: '/tools/storyboard' },
  'character-builder': { fragment: 'portrait-or-sheet', englishPath: '/tools/recast' },
  'background-removal': { fragment: 'transparent-video', englishPath: '/tools/video-background-changer', translatedPath: '/tools/product-video-editor' },
  'upscale': { fragment: 'upscale-to-4k', englishPath: '/tools/video-restoration' },
  'video-restoration': { fragment: 'before-you-restore', englishPath: '/tools/video-focus-fix' },
  'motion-transfer': { fragment: 'motion-or-recast', englishPath: '/tools/recast' },
  'product-photo-editor': { fragment: 'product-background', englishPath: '/tools/product-video-editor' },
  'product-video-editor': { fragment: 'shot-continuity', englishPath: '/tools/background-removal' },
  'lip-sync': { fragment: 'voice-timing', englishPath: '/tools/subtitles' },
  'subtitles': { fragment: 'subtitle-formats', englishPath: '/tools/lip-sync' },
  'video-focus-fix': { fragment: 'focus-or-motion', englishPath: '/tools/video-restoration#fix-blur' },
};

export function decisionLanguage(locale: string): AppLocale {
  return locale === 'fr' || locale === 'es' ? locale : 'en';
}
