import type { AppLocale } from '@/i18n/locales';
import type { Mode, Resolution } from '@/types/engines';

export type ModelPageTemplateIntent =
  | 'production'
  | 'draft'
  | 'reference-prep'
  | 'specialized'
  | 'prelaunch';

export type ModelPageTemplateIcon =
  | 'app'
  | 'audio'
  | 'compare'
  | 'examples'
  | 'image'
  | 'pricing'
  | 'prompt'
  | 'speed'
  | 'video';

type BaseModelPagePricingPreset = {
  id: string;
  labelKey: string;
  noteKey?: string;
  highlightKey?: string;
};

export type ModelPageVideoPricingPreset = BaseModelPagePricingPreset & {
  takeRole?: 'draft' | 'full';
  seconds: number;
  aspectRatio?: string;
  resolution: Extract<Resolution, '480p' | '512P' | '540p' | '720p' | '768P' | '1080p' | '1440p' | '2K' | '4k' | '4K'>;
  audio?: boolean;
  mode?: Mode;
  referenceImageCount?: number;
  fixedValueKey?: never;
  imageResolution?: never;
};

export type ModelPageFixedPricingPreset = BaseModelPagePricingPreset & {
  fixedValueKey: 'audioExtraValue' | 'maxDurationValue';
  seconds?: never;
  resolution?: never;
  audio?: never;
  mode?: never;
  referenceImageCount?: never;
  imageResolution?: never;
};

export type ModelPageImagePricingPreset = BaseModelPagePricingPreset & {
  imageResolution: string;
  imageQuality?: 'medium' | 'high';
  mode?: 't2i' | 'i2i';
  referenceImageCount?: number;
  quantity?: number;
  fixedValueKey?: never;
  seconds?: never;
  resolution?: never;
  audio?: never;
};

export type ModelPagePricingPreset =
  | ModelPageVideoPricingPreset
  | ModelPageFixedPricingPreset
  | ModelPageImagePricingPreset;

export type ModelPageTemplateQuickLink = {
  labelKey: string;
  href: string;
  icon: ModelPageTemplateIcon;
};

export type ModelPageTemplateConfig = {
  slug: string;
  intent: ModelPageTemplateIntent;
  comparisonLimit?: 1 | 2 | 3;
  hero: {
    eyebrow: string;
    subtitleHighlightTerms: string[];
    primaryCtaHref: string;
    secondaryCtaHref: string;
    quickLinks: ModelPageTemplateQuickLink[];
  };
  pricing: {
    enabled?: boolean;
    showScenarioDetails?: boolean;
    anchorHref: string;
    presets: ModelPagePricingPreset[];
  };
  sections: {
    examples: boolean;
    prompting: boolean;
    tips: boolean;
    compare: boolean;
    specs: boolean;
    safety: boolean;
    faq: boolean;
  };
};

export type LocalizedModelTemplateConfig = ModelPageTemplateConfig & {
  locale: AppLocale;
};
