import { SeedanceLaunchLink } from '@/components/marketing/SeedanceLaunchLink';
import { Suspense, type ReactNode } from 'react';
import { PublicScenes } from './PublicScenes';
import { Studio } from './Studio';
import '@/components/marketing/mcp/chatgpt-plugin.css';
import { Connections } from './Connections';
import { Toolkit } from './Toolkit';
import { MotionPair } from './MotionPair.client';
import { motionClips } from './motion-clips';
import { Questions } from './Questions';
import { questions } from './faq-content';
import './conversation.css';
import './details.css';
import { buildFaqSchema, buildModelListSchema, buildSoftwareSchema, serializeJsonLd } from '../../_lib/home-jsonld';
import type { RedesignContent } from '../../_lib/home-route-data';
import { modelOrbit } from './model-orbit-data';
import { CinemaHero } from './CinemaHero';
import { Triptych } from './Triptych.client';
import { FilmGallery, loadStoryMedia } from './FilmGallery';
import { Compare } from './Compare';
import { heroCopy, type Language } from './locale';
import type { CinemaPrices } from './pricing';
import './scenes.css';
import './gallery.css';
import './comparison.css';

type Props = Language & { preview: string | null; prices: CinemaPrices; content: RedesignContent; originalHero?: ReactNode; credit: string };

async function PublicGallery({ locale, demos }: Language & { demos: boolean }) {
  const media = await loadStoryMedia(demos);
  return <FilmGallery locale={locale} preview={null} media={media} demos={demos} />;
}

export function CinemaHome({ locale, preview, prices, content, originalHero, credit }: Props) {
  const faq = questions(locale);
  const demos = process.env.MAXVIDEOAI_HOME_DEMOS !== 'posters';
  const gallery = <FilmGallery preview={preview} locale={locale} demos={demos} />;
  const sections = (
    <div className="mv-home">
      {!originalHero && <CinemaHero locale={locale} preview={preview} prices={prices} />}
      <SeedanceLaunchLink locale={locale} placement="home" />
      {demos ? <Triptych locale={locale} /> : <PublicScenes locale={locale} />}
      {preview ? gallery : <Suspense fallback={gallery}><PublicGallery locale={locale} demos={demos} /></Suspense>}
      <Compare prices={prices} locale={locale} />
      <Studio locale={locale} prices={prices} showDemo={demos} />
      <Connections locale={locale} />
      <Toolkit locale={locale} preview={preview} />
      <MotionPair locale={locale} clips={motionClips} />
      <Questions locale={locale} faq={faq} credit={credit} />
      <script id="home-webapp-jsonld" type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildSoftwareSchema(content, locale, originalHero ? undefined : heroCopy(locale).intro)) }} />
      <script id="home-faq-jsonld" type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildFaqSchema(faq)) }} />
      <script id="home-provider-itemlist-jsonld" type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildModelListSchema(modelOrbit(locale))) }} />
    </div>
  );

  // Keep the classic hero's inherited styles and its model strip outside the cinematic resets.
  if (!originalHero) return sections;
  return (
    <>
      <div className="home-monochrome home-cinema">{originalHero}</div>
      {sections}
    </>
  );
}
