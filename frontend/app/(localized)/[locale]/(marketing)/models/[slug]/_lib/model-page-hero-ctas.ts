import type { LocalizedLinkHref } from '@/i18n/navigation';
import type { EngineLocalizedContent } from '@/lib/models/i18n';
import {
  getDefaultSecondaryModelHref,
  resolveExamplesHrefFromRaw,
  resolveNonLocalizedHref,
} from './model-page-links';
import { normalizeSecondaryCta } from './model-page-spec-sections';
import type { SoraCopy } from './model-page-specs-types';

const HERO_QUICK_LINK_MODELS = new Set([
  'seedance-1-5-pro',
  'seedance-2-0',
  'seedance-2-0-fast',
  'seedance-2-5',
  'kling-3-pro',
  'kling-3-standard',
  'kling-2-6-pro',
  'kling-2-5-turbo',
  'veo-3-1',
  'veo-3-1-fast',
  'veo-3-1-lite',
  'ltx-2-3-pro',
  'ltx-2-3-fast',
  'ltx-2',
  'ltx-2-fast',
]);

export function resolveModelHeroCtas({
  modelSlug,
  hero,
  copy,
  localizeModelsPath,
}: {
  modelSlug: string;
  hero: EngineLocalizedContent['hero'];
  copy: Pick<SoraCopy, 'primaryCta' | 'primaryCtaHref' | 'secondaryCta' | 'secondaryCtaHref'>;
  localizeModelsPath: (targetSlug: string) => string;
}) {
  const resolvedPrimaryCta = copy.primaryCta ?? hero?.ctaPrimary?.label ?? 'Start generating';
  const primaryCtaHref = copy.primaryCtaHref ?? hero?.ctaPrimary?.href ?? '/app?engine=seedance-2-0';
  const secondaryCta = normalizeSecondaryCta(copy.secondaryCta);
  const secondaryCtaHref = copy.secondaryCtaHref ?? getDefaultSecondaryModelHref(modelSlug);

  const normalizeCtaHref = (href?: string | null): LocalizedLinkHref | null => {
    if (!href) return null;
    const examplesHref = resolveExamplesHrefFromRaw(href);
    if (examplesHref) return examplesHref;
    const nonLocalizedHref = resolveNonLocalizedHref(href);
    if (nonLocalizedHref) return nonLocalizedHref;
    if (href.startsWith('/models')) {
      return localizeModelsPath(href.replace(/^\/models\/?/, ''));
    }
    return href;
  };

  const heroQuickLinks = HERO_QUICK_LINK_MODELS.has(modelSlug)
    ? (hero?.secondaryLinks ?? [])
        .slice(1)
        .flatMap((link) => {
          const label = typeof link?.label === 'string' ? link.label : null;
          const href = typeof link?.href === 'string' ? normalizeCtaHref(link.href) : null;
          return label && href ? [{ label, href }] : [];
        })
    : [];

  return {
    resolvedPrimaryCta,
    normalizedPrimaryCtaHref: normalizeCtaHref(primaryCtaHref) ?? primaryCtaHref,
    secondaryCta,
    localizedSecondaryCtaHref: normalizeCtaHref(secondaryCtaHref),
    heroQuickLinks,
  };
}
