import type { ModelPageTemplateConfig } from '../model-page-template-types';

const happywanTemplate = {
  intent: 'production',
  pricing: {
    enabled: true,
    showScenarioDetails: true,
    anchorHref: '#decision-pricing',
    presets: [
      { id: '4s-480p', seconds: 4, resolution: '480p', mode: 't2v', audio: false, labelKey: 'entryDraft' },
      { id: '12s-720p', seconds: 12, resolution: '720p', mode: 't2v', audio: true, labelKey: 'commonProductionCheck' },
      { id: '30s-1080p', seconds: 30, resolution: '1080p', mode: 't2v', audio: true, labelKey: 'deliveryRender' },
    ],
  },
  sections: { examples: true, prompting: true, tips: true, compare: true, specs: true, safety: true, faq: true },
} satisfies Pick<ModelPageTemplateConfig, 'intent' | 'pricing' | 'sections'>;

export const happywanTemplateConfig: ModelPageTemplateConfig = {
  ...happywanTemplate,
  slug: 'happywan',
  hero: {
    eyebrow: 'Alibaba · HappyWan',
    subtitleHighlightTerms: [],
    primaryCtaHref: '/app?engine=happywan',
    secondaryCtaHref: '/examples/happywan',
    quickLinks: [],
  },
};

export const happywanPrimeTemplateConfig: ModelPageTemplateConfig = {
  ...happywanTemplate,
  slug: 'happywan-prime',
  hero: {
    eyebrow: 'Alibaba · HappyWan Prime',
    subtitleHighlightTerms: [],
    primaryCtaHref: '/app?engine=happywan-prime',
    secondaryCtaHref: '/examples/happywan',
    quickLinks: [],
  },
};
