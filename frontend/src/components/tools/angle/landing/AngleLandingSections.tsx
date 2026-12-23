import { ToolDecision } from '@/components/tools/landing/ToolDecision';
import type { AngleLandingContent } from './angle-landing-assets';
import { AngleLandingConversionSections } from './AngleLandingConversionSections';
import { AngleLandingHeroSection, AngleLandingProofWorkflowSections } from './AngleLandingLeadSections';
import { AngleLandingUseCaseSections } from './AngleLandingUseCaseSections';
import styles from './AngleLanding.module.css';

export function AngleLandingSections({ content, locale = 'en' }: { content: AngleLandingContent; locale?: string }) {
  return (
    <div className={styles.page}>
      <AngleLandingHeroSection content={content} locale={locale} />
      <AngleLandingProofWorkflowSections content={content} />
      <div className="container-page"><ToolDecision locale={locale} id="angle" /></div>
      <AngleLandingUseCaseSections content={content} locale={locale} />
      <AngleLandingConversionSections content={content} locale={locale} />
    </div>
  );
}
