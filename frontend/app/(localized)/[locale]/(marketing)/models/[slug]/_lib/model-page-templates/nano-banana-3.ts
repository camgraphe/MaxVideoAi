import type { ModelPageTemplateConfig } from '../model-page-template-types';

export const nanoBanana3TemplateConfig: ModelPageTemplateConfig = {
  slug: 'nano-banana-3',
  intent: 'production',
  hero: {
    eyebrow: 'GOOGLE IMAGE MODEL',
    subtitleHighlightTerms: [],
    primaryCtaHref: '/app/image?engine=nano-banana-3',
    secondaryCtaHref: '#examples',
    quickLinks: [],
  },
  pricing: {
    enabled: true,
    anchorHref: '#pricing',
    presets: [
      { id: '1k-image', imageResolution: '1k', mode: 't2i', labelKey: 'oneKImage', noteKey: 'singleGeneratedStill' },
      { id: '2k-image', imageResolution: '2k', mode: 't2i', labelKey: 'twoKImage', noteKey: 'singleGeneratedStill' },
      { id: '4k-image', imageResolution: '4k', mode: 't2i', labelKey: 'fourKStill', noteKey: 'singleGeneratedStill' },
    ],
  },
  sections: { examples: true, prompting: false, tips: true, compare: false, specs: true, safety: false, faq: false },
};
