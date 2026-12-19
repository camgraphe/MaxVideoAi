import type { ModelPageTemplateConfig } from '../model-page-template-types';

function seedance26Template(flash: boolean): ModelPageTemplateConfig {
  const slug = flash ? 'seedance-2-6-flash' : 'seedance-2-6';
  const delivery = flash ? '1080p' : '4k';
  return {
    slug,
    intent: 'production',
    hero: {
      eyebrow: flash ? 'ByteDance · 720p / 1080p · 4–30 s' : 'ByteDance · 720p / 1080p / 4K · 4–30 s',
      subtitleHighlightTerms: [],
      primaryCtaHref: '/app?engine=' + slug,
      secondaryCtaHref: '/examples/seedance',
      quickLinks: [
        { labelKey: 'viewPricing', href: '#pricing', icon: 'pricing' },
        { labelKey: 'promptExamples', href: '#prompting', icon: 'prompt' },
      ],
    },
    pricing: {
      enabled: true, showScenarioDetails: true, anchorHref: '#pricing',
      presets: [
        { id: '5s-720p', seconds: 5, resolution: '720p', audio: true, labelKey: 'standardPreview' },
        { id: '5s-1080p', seconds: 5, resolution: '1080p', audio: true, labelKey: 'commonProductionCheck' },
        { id: '10s-' + delivery, seconds: 10, resolution: delivery, audio: true, labelKey: 'longPreview' },
      ],
    },
    sections: { examples: true, prompting: true, tips: true, compare: false, specs: true, safety: true, faq: true },
  };
}

export const seedance26TemplateConfig = seedance26Template(false);
export const seedance26FlashTemplateConfig = seedance26Template(true);
