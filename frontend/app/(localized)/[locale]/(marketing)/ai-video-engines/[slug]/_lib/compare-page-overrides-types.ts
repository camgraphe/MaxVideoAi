export type ComparePageOverride = {
  meta?: {
    title?: string;
    description?: string;
    titleBranding?: 'auto' | 'none';
  };
  heroIntro?: string;
  capabilityScoreboard?: {
    title: string;
    scoreNote: string;
  };
  decisionSummary?: string;
  showReferencePrice?: boolean;
  decisionLinks?: Array<{ href: string; label: string }>;
  pricingCreditLink?: {
    href: '/pay-as-you-go-ai-video-generator';
    label: string;
  };
  quickVerdict?: {
    title: string;
    body: string;
  };
  scoreExample?: { videoId: string; title: string };
  topCards?: Array<{
    title: string;
    body: string;
  }>;
  primaryLinksTitle?: string;
  primaryLinks?: Array<{
    href: string;
    label: string;
  }>;
  faq?: {
    title?: string;
    subtitle?: string;
    items: Array<{
      question: string;
      answer: string | string[];
      referencePromptLabel?: string;
    }>;
  };
};

// Only derived at render time. Availability must never come from the editorial JSON.
export type ComparePagePresentation = ComparePageOverride & { generationNotice?: string };

export type ComparePageContentDocument = {
  slug: string;
  en: ComparePageOverride;
  fr: ComparePageOverride;
  es: ComparePageOverride;
};
