import type { ModelPageTemplateConfig } from '../model-page-template-types';

export const klingV45PreviewTemplateConfig: ModelPageTemplateConfig = {
  slug: 'kling-v4-5-preview',
  intent: 'production',
  hero: {
    eyebrow: 'Kling 4.5 Preview · 3–45 s',
    subtitleHighlightTerms: [],
    primaryCtaHref: '/app?engine=kling-v4-5-preview&resolution=480p',
    secondaryCtaHref: '/examples/kling',
    quickLinks: [
      { labelKey: 'viewPricing', href: '#decision-pricing', icon: 'pricing' },
      { labelKey: 'promptExamples', href: '#prompting', icon: 'prompt' },
    ],
  },
  pricing: {
    enabled: true,
    showScenarioDetails: true,
    anchorHref: '/pricing#kling-v4-5-preview-pricing',
    presets: [
      { id: '10s-480p', takeRole: 'draft', seconds: 10, resolution: '480p', aspectRatio: '16:9', mode: 't2v', audio: true, labelKey: 'entryDraft' },
      { id: '10s-1080p', takeRole: 'full', seconds: 10, resolution: '1080p', aspectRatio: '16:9', mode: 't2v', audio: true, labelKey: 'deliveryRender' },
    ],
  },
  comparisonLimit: 2,
  sections: { examples: true, prompting: true, tips: true, compare: true, specs: true, safety: true, faq: true },
};
