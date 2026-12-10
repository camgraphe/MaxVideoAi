import type { ModelFamilyId } from '@/config/model-families';

export type ExampleFaqItem = {
  question: string;
  answer: string;
};

export type ExampleSectionItem = {
  title: string;
  body: string;
};

export type ExampleHeroLink = {
  label: string;
  href: string;
};

export type ExampleModelLanding = {
  slug: string;
  label: string;
  metaTitle: string;
  metaDescription: string;
  heroTitle: string;
  heroSubtitle: string;
  heroLink?: ExampleHeroLink;
  cover?: { src: string; width: number; height: number; alt: string; caption: string };
  guideTitle?: string;
  intro: string;
  summary?: string;
  sections: ExampleSectionItem[];
  faqTitle: string;
  faqItems: ExampleFaqItem[];
};

export type CanonicalExampleModelSlug = ModelFamilyId;

export type LocalizedModelDescriptor = {
  metaTitle?: string;
  metaDescription?: string;
  heroTitle?: string;
  heroLink?: ExampleHeroLink;
  coverAlt?: string;
  coverCaption?: string;
  guideTitle?: string;
  sectionTitles?: readonly [prompt: string, limits: string, pricing: string];
  summary?: string;
  subtitle: string;
  intro: string;
  promptPatterns: string;
  strengthsLimits: string;
  pricingNotes: string;
  faq: ExampleFaqItem[];
};
