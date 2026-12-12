import type { ModelPageTemplateConfig } from '../model-page-template-types';

export const magi2TemplateConfig: ModelPageTemplateConfig = {
  slug: 'magi-2',
  intent: 'production',
  hero: {
    eyebrow: 'AI video · MAGI',
    subtitleHighlightTerms: ['1080p', 'native audio'],
    primaryCtaHref: '/app?engine=magi-2',
    secondaryCtaHref: '/examples/magi',
    quickLinks: [{ labelKey: 'promptExamples', href: '#prompting', icon: 'prompt' }],
  },
  pricing: {
    enabled: true,
    showScenarioDetails: true,
    anchorHref: '#decision-pricing',
    presets: [
      { id: '4s-1080p', seconds: 4, resolution: '1080p', aspectRatio: '16:9', mode: 't2v', audio: true, labelKey: 'entryDraft' },
      { id: '12s-1080p', seconds: 12, resolution: '1080p', aspectRatio: '16:9', mode: 't2v', audio: true, labelKey: 'commonProductionCheck' },
      { id: '30s-1080p', seconds: 30, resolution: '1080p', aspectRatio: '16:9', mode: 't2v', audio: true, labelKey: 'deliveryRender' },
    ],
  },
  sections: { examples: true, prompting: true, tips: true, compare: true, specs: true, safety: true, faq: true },
};
