import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRight, Clapperboard, ReceiptText } from 'lucide-react';
import { HERO_ENGINE_MEDIA } from '@/components/marketing/home/home-redesign-visuals';
import { EngineIcon } from '@/components/ui/EngineIcon';
import flashMedia from '@/config/model-cinematic-create-media.json';
import type { AppLocale } from '@/i18n/locales';
import { getMcpInternalLink } from '@/lib/mcp-internal-links';
import { isOptimizablePublicMediaUrl } from '@/lib/media-helpers';
import type { ExamplesNextStepLink } from '../_lib/examples-page-copy';
import { ENGINE_META } from '../_lib/examples-route-utils';
import styles from './examples-film-strip.module.css';

type Model = { href: string; label: string; slug: string; poster?: string | null };

function selectedPoster({ slug, poster }: Model) {
  // Gallery URLs can include private review media. Only reuse unsigned public
  // posters or an existing, model-specific showcase for this decorative strip.
  if (poster && isOptimizablePublicMediaUrl(poster)) return poster;
  // The model page’s public wing shot stays sharp at thumbnail size.
  if (slug === 'minimax-h3') return '/assets/model-examples/minimax-h3/8faa476af43165998ede409240b2c589ca515acb1babdc650c3c4554031c76f2.webp';
  if (slug === flashMedia.create.modelId) return flashMedia.create.poster;
  const showcase = HERO_ENGINE_MEDIA[slug]?.posterSrc;
  return showcase && (showcase.startsWith('/hero/') || isOptimizablePublicMediaUrl(showcase))
    ? showcase
    : null;
}

function Brand({ slug, label }: { slug: string; label?: string }) {
  const engine = ENGINE_META.get(slug);
  return (
    <span className={styles.mark} aria-hidden="true">
      <EngineIcon engine={{ id: engine?.id ?? slug, label: engine?.label ?? label ?? slug, brandId: engine?.brandId }} size={28} framed={false} />
    </span>
  );
}

function ComparedBrands({ pair: [left, right] }: { pair: readonly [string, string] }) {
  const brand = ENGINE_META.get(left)?.brandId;
  return (
    <span className={styles.brands} aria-hidden="true">
      <Brand slug={left} />
      {brand && brand === ENGINE_META.get(right)?.brandId ? null : <Brand slug={right} />}
    </span>
  );
}

export function ExamplesFilmStrip({ models, wide = false }: { models: Model[]; wide?: boolean }) {
  if (!models.length) return null;
  const single = models.length === 1;
  const sizes = single
    ? '(max-width: 899px) 94vw, (max-width: 1500px) 48vw, 680px'
    : wide
      ? '(max-width: 649px) 40vw, (max-width: 1500px) 31vw, 420px'
      : '(max-width: 899px) 45vw, (max-width: 1500px) 23vw, 340px';
  return (
    <ul className={wide ? styles.scenes : styles.models}>
      {models.map((model) => {
        const poster = selectedPoster(model);
        return (
          <li key={model.slug}>
            <Link href={model.href} prefetch={false} className={styles.film}>
              <span className={styles.frame} aria-hidden="true">
                {poster ? (
                  <Image src={poster} alt="" aria-hidden="true" fill sizes={sizes} loading="lazy" fetchPriority="low" />
                ) : (
                  <Brand slug={model.slug} label={model.label} />
                )}
              </span>
              <span className={styles.caption}>
                {model.label}
                <ArrowUpRight aria-hidden="true" size={18} />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function ExamplesGalleryResources({
  locale,
  links,
  intro,
}: {
  locale: AppLocale;
  links: ExamplesNextStepLink[];
  intro?: string;
}) {
  const models = links.flatMap(({ href, label, modelSlug }) => modelSlug ? [{ href, label, slug: modelSlug }] : []);
  const assistant = getMcpInternalLink(locale, 'examples');
  const title = models.length
    ? locale === 'fr' ? 'Quel modèle pour votre prochain plan ?' : locale === 'es' ? '¿Qué modelo usar para tu próxima toma?' : 'Which model fits your next shot?'
    : locale === 'fr' ? 'Comparer les modèles vidéo' : locale === 'es' ? 'Compara modelos de video' : 'Compare video models';

  return (
    <section className={styles.resources} aria-labelledby="examples-resources-title">
      <header>
        <h2 id="examples-resources-title">{title}</h2>
        {intro ? <p>{intro}</p> : null}
      </header>
      <ExamplesFilmStrip models={models} wide />
      <ul className={styles.directory}>
        {links.filter((item) => !item.modelSlug).map(({ href, comparison, label }) => (
          <li key={href}>
            <Link href={href} prefetch={false}>
              {comparison ? (
                <ComparedBrands pair={comparison} />
              ) : <ReceiptText aria-hidden="true" size={22} strokeWidth={1.6} />}
              <span>{label}</span>
              <ArrowUpRight aria-hidden="true" size={18} />
            </Link>
          </li>
        ))}
        {assistant ? (
          <li>
            <Link href={assistant.href} prefetch={false}>
              <Clapperboard aria-hidden="true" size={22} strokeWidth={1.6} />
              <span>{assistant.label}</span>
              <ArrowUpRight aria-hidden="true" size={18} />
            </Link>
          </li>
        ) : null}
      </ul>
    </section>
  );
}
