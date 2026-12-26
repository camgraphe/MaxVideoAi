import { PageUpdate } from '@/components/seo/PageUpdate';
import { publicPageDate } from '@/lib/seo/public-dates';
import Image from 'next/image';
import { ArrowUpRight, ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import type { AppLocale } from '@/i18n/locales';
import { EngineIcon } from '@/components/ui/EngineIcon';
import { filterPublicCurrentModelSlugs } from '@/config/model-runtime';
import { chapters } from './guide-chapters';
import { text } from '../[usecase]/_lib/best-for-editorial-copy';
import { ENGINE_BY_SLUG, type RelatedGuideEntry } from '../[usecase]/_lib/best-for-detail-config';
import './guide-directory.css';

const intro = text(
  'Pick a task. See which models fit, what to try first and what to check before you pay.',
  'Choisissez ce que vous voulez faire. Pour chaque projet, retrouvez les modèles adaptés, un premier essai et les points à vérifier avant de payer.',
  'Elige qué quieres hacer. Encuentra los modelos adecuados, una primera prueba y los detalles que conviene revisar antes de pagar.'
);
const directory = ['seedance-2-6', 'happywan', 'kling-v4', 'seedance-2-5', 'magi-2', 'wan-3', 'minimax-h3', 'veo-3-1',
  'seedance-2-5-flash', 'kling-o3-pro', 'flux-3', 'luma-ray-3-2'];

export function GuideDirectory({ locale, guides, copy }: {
  locale: AppLocale;
  guides: RelatedGuideEntry[];
  copy: { title: string; chooseCta: string; featured: string; viewModels: string; empty: string };
}) {
  const available = filterPublicCurrentModelSlugs(directory);
  return (
    <div className="container-page bf-directory">
      <header>
        <h1>{copy.title}</h1>
        <div>
          <p>{intro[locale]}</p>
          <div><PageUpdate subject="guide" day={publicPageDate('/ai-video-engines/best-for', locale)} locale={locale} /></div>
          <Link href="/ai-video-engines" prefetch={false}>{copy.chooseCta} <ArrowRight size={17} aria-hidden /></Link>
        </div>
      </header>
      <div className="bf-chapters">
        {guides.length ? guides.map(({ slug, topPicks, displayTitle }, index) => {
          const chapter = chapters[slug];
          const models = (topPicks ?? []).slice(0, 3).map(id => ENGINE_BY_SLUG.get(id)?.marketingName).filter(Boolean);
          return (
            <Link key={slug} href={{ pathname: '/ai-video-engines/best-for/[usecase]', params: { usecase: slug } }}
              className="bf-chapter" prefetch={false}>
              {chapter && <div className="bf-illustration">
                <Image src={chapter.cover} alt="" aria-hidden="true" fill sizes="(max-width: 639px) 28vw, (max-width: 979px) 48vw, 390px"
                  priority={index === 0} />
              </div>}
              <div>
                <h2>{chapter?.label[locale] ?? displayTitle}<ArrowUpRight size={17} aria-hidden /></h2>
                <p>{models.join(' · ')}</p>
              </div>
            </Link>
          );
        }) : <p>{copy.empty}</p>}
      </div>
      <section>
        <header><h2>{copy.featured}</h2><Link href="/models" prefetch={false}>{copy.viewModels}<ArrowRight size={17} aria-hidden /></Link></header>
        <div className="bf-model-list">
          {available.map(slug => {
            const engine = ENGINE_BY_SLUG.get(slug);
            return engine ? (
              <Link key={slug} prefetch={false} href={{ pathname: '/models/[slug]', params: { slug } }}>
                <EngineIcon engine={{ id: slug, label: engine.marketingName, brandId: engine.brandId }} size={24} rounded="xl" />
                {engine.marketingName}
              </Link>
            ) : null;
          })}
        </div>
      </section>
    </div>
  );
}
