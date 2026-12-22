import type { PaygSubscriptionComparison } from './subscription-comparison';

export const PAYG_ICON_IDS = [
  'model', 'engine', 'preview', 'video', 'refund', 'duration', 'resolution', 'audio', 'credits',
] as const;
export type PaygIconId = (typeof PAYG_ICON_IDS)[number];

export const PAYG_PRICE_LOOKUP_IDS = [
  'flux-3-max', 'minimax-h3', 'seedance-2-5', 'seedance-2-5-flash',
  'kling-v4-5-preview', 'kling-v4',
  'gemini-omni-flash', 'kling-3-turbo-pro', 'kling-3-turbo-standard', 'minimax-h3-max',
  'ltx-2-5-pro', 'ltx-2-5-fast',
  'wan-3-prime', 'wan-3',
  'grok-imagine-video-1-5',
  'flux-3', 'flux-3-draft',
  'seedance-2-0',
  'kling-3-pro',
  'veo-3-1',
  'happy-horse-1-1',
  'seedance-2-0-mini',
  'ltx-2-3-fast',
] as const;
export type PaygPriceLookupId = (typeof PAYG_PRICE_LOOKUP_IDS)[number];

export const PAYG_EXAMPLE_COST_IDS = [
  'flux-3-max', 'minimax-h3', 'seedance-2-5', 'seedance-2-5-flash',
  'kling-v4-5-preview', 'kling-v4',
  'gemini-omni-flash', 'kling-3-turbo-pro', 'kling-3-turbo-standard', 'minimax-h3-max',
  'ltx-2-5-pro',
  'wan-3-prime',
  'grok-imagine-video-1-5',
  'flux-3',
  'seedance-2-0',
  'kling-3-pro',
  'veo-3-1-fast',
  'happy-horse-1-1',
  'seedance-2-0-mini',
  'ltx-2-3-fast',
] as const;
export type PaygExampleCostId = (typeof PAYG_EXAMPLE_COST_IDS)[number];

export const PAYG_SUPPORTED_MODEL_IDS = [
  'flux-3-max', 'minimax-h3',
  'kling-v4-5-preview', 'kling-v4',
  'gemini-omni-flash', 'kling-3-turbo-pro', 'kling-3-turbo-standard', 'minimax-h3-max',
  'seedance-2-5', 'seedance-2-5-flash', 'seedance-2-0',
  'kling-3-pro',
  'veo-3-1',
  'happy-horse-1-1',
  'seedance-2-0-mini',
  'ltx-2-5-pro', 'ltx-2-5-fast',
  'wan-3-prime', 'wan-3',
  'grok-imagine-video-1-5',
  'flux-3', 'flux-3-draft',
  'ltx-2-3-fast',
  'wan-2-6',
] as const;
export type PaygSupportedModelId = (typeof PAYG_SUPPORTED_MODEL_IDS)[number];

export const PAYG_SHOWCASE_TITLE_IDS = [
  'rooftop',
  'museum',
  'smooth-image',
  'guided-image',
  'racer',
  'ugc',
  'warrior',
  'product-image',
  'product-reveal',
] as const;
export type PaygShowcaseTitleId = (typeof PAYG_SHOWCASE_TITLE_IDS)[number];
export type PaygHeaderCopy = { eyebrow?: string; title: string; intro?: string };
export type PaygQuestion = { question: string; answer: string };
export type PaygCard = { title: string; body: string };
export type PayAsYouGoContent = {
  metadata: { title: string; description: string; imageAlt: string; keywords: string[] };
  common: { chapters: Record<'label' | 'workspace' | 'films' | 'models' | 'prices' | 'questions', string>; aiVideoModelAlt: string; liveQuote: string; audioOff: string; audioIncluded: string; examplePrefix: string };
  hero: Required<PaygHeaderCopy> & {
    primaryCta: string;
    secondaryCta: string;
    trustItems: string[];
    film: { title: string; watch: string; posterAlt: string };
    quote: {
      consoleLabel: string;
      detailsLabel: string;
      title: string;
      promptLabel: string;
      prompt: string;
      modelLabel: string;
      chooseModel: string;
      exampleCostLabel: string;
      chargeRuleLabel: string;
      chargeRuleValue: string;
    };
  };
  naturalQuestions: {
    settingsLabel: string;
    header: PaygHeaderCopy;
    items: PaygQuestion[];
  };
  modelTesting: {
    contactIntro: string; intents: [string, string, string];
    header: PaygHeaderCopy;
    disclosure: string;
    footer: string;
    models: Record<PaygSupportedModelId, { family: string; title: string; body: string }>;
  };
  meaning: { compare: string; title: string; body: string; bullets: string[] };
  noSubscription: { title: string; body: string; cards: PaygCard[] };
  audienceFit: { cards: Array<PaygCard & { bullets: string[] }> };
  subscriptionComparison: PaygSubscriptionComparison;
  workflow: { workspace: { capture: string; phoneHeight: number; alt: string; caption: string; open: string }; header: PaygHeaderCopy; items: Array<PaygCard & { icon: PaygIconId }>; assistance: { milo: PaygCard; studio: PaygCard } };
  mcpPlanning: { title: string; body: string };
  quoteFactors: { header: PaygHeaderCopy; items: Array<PaygCard & { icon: PaygIconId }> };
  pricing: {
    header: PaygHeaderCopy;
    fullMatrixLabel: string;
    columns: { model: string; bestFor: string; links: string };
    modelLinkLabel: string;
    compareLinkLabel: string;
    bestFor: Record<
      'seedanceMini' | 'seedance' | 'happyHorse' | 'kling' | 'veo' | 'gemini' | 'hailuo' | 'ltx' | 'wan' | 'grok' | 'flux' | 'fallback',
      string
    >;
  };
  priceLookups: {
    header: PaygHeaderCopy;
    disclosure: string;
    openRowLabel: string;
    items: Record<PaygPriceLookupId, { query: string; title: string; body: string }>;
  };
  exampleCosts: {
    header: PaygHeaderCopy;
    settingsLabel: string;
    quoteReminder: string;
    budgetTemplate: string;
    budgetContext: string;
    budgetCaveat: string;
    studioAssistance: string;
    studioLinkLabel: string;
    creditNotes: { title: string; items: Array<{ title: string; body: string }>; links: { termsHref: string; terms: string; refunds: string; support: string; studio: string } };
    labels: Record<PaygExampleCostId, string>;
  };
  refundPolicy: { short: string; disclosure: string; header: PaygHeaderCopy; bullets: Array<{ icon: PaygIconId; body: string }> };
  faq: { title: string; items: PaygQuestion[] };
  showcase: {
    section: {
      more: string;
      eyebrow: string;
      title: string;
      intro: string;
      preview: string;
      result: string;
      cta: string;
      mediaPhrase: string;
      engineImageAltSuffix: string;
    };
    runtime: {
      videoOverrides?: Record<string, { title: string; useCase: string }>;
      defaultEngineLabel: string;
      defaultTitleEngineLabel: string;
      defaultTitleTemplate: string;
      titles: Record<PaygShowcaseTitleId, string>;
      fallbackTitles: { image: string; character: string; prompt: string };
      useCases: Record<
        'seedanceMini' | 'seedance' | 'kling' | 'veo' | 'happyHorseEarlier' | 'happyHorse11' | 'happyHorse' | 'ltx' | 'wan' | 'fallback',
        string
      >;
    };
  };
  jsonLd: {
    breadcrumbName: string;
    service: { name: string; description: string; serviceType: string; category: string; offer: string };
    webApplication: { description: string; offer: string; features: string[] };
  };
};
