import type { ModelPageTemplateConfig } from '../model-page-template-types';

export const magi2TemplateConfig: ModelPageTemplateConfig = {
  slug: 'magi-2',
  intent: 'production',
  hero: {
    eyebrow: 'AI video · Sand AI',
    subtitleHighlightTerms: ['1080p', 'native audio'],
    primaryCtaHref: '/app?engine=magi-2',
    secondaryCtaHref: '/examples/magi',
    quickLinks: [{ labelKey: 'promptExamples', href: '#prompting', icon: 'prompt' }],
  },
  pricing: { enabled: false, anchorHref: '/pricing', presets: [] },
  sections: { examples: true, prompting: true, tips: true, compare: true, specs: true, safety: true, faq: true },
};
