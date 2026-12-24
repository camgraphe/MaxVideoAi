import { CreatorToolsCollection } from './creator-marketing/CreatorToolsCollection';
import Image from 'next/image';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import type { Dictionary } from '@/lib/i18n/types';
import { resolveLocale, resolveDictionary } from '@/lib/i18n/server';
import { Link } from '@/i18n/navigation';
import { PageUpdate } from '@/components/seo/PageUpdate';
import { ToolGuideGrid } from './landing/ToolGuideGrid';
import { QUICK_TOOL_ART, WORKSHOP_ART } from './toolbox-art';
import { ToolGuideMenu } from './landing/ToolGuideMenu';
import { ToolProof } from './landing/ToolProof.client';
import { toolProof } from './landing/tool-proof';
import { buildToolsCollection } from './landing/tools-collection';
import { serializeJsonLd } from './landing/tool-marketing-json-ld';
import { directoryCopy } from './tool-directory';

type Content = Dictionary['toolMarketing']['hub'];
export async function ToolsMarketingHubPage({ content, backgroundGuide }: {
  content: Content;
  backgroundGuide: { href: string; label: string } | null;
}) {
  const illustrated = process.env.MAXVIDEOAI_PUBLIC_PAGES === 'v3';
  const locale = await resolveLocale();
  const { dictionary } = await resolveDictionary({ locale });
  const c = dictionary.toolMarketing.journey;
  const labels = directoryCopy(locale);
  const schema = buildToolsCollection(locale, content.hero.title, content.hero.body);
  return (
    <div className="tools-hub-redesign tools-directory">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }} />
      <section className="tools-hub-hero">
        <div className="container-page">
          <div className="tools-hub-intro">
            <h1>{content.hero.title}</h1>
            <p>{content.hero.body}</p>
            <div className="tool-actions">
              <a href="#workshops" className="tool-primary-action">
                {c.browse}
                <ArrowDown size={17} />
              </a>
              <Link href={{ pathname: '/app/tools', query: { lang: locale } }} prefetch={false}>
                {c.studio}
                <ArrowUpRight size={17} />
              </Link>
            </div>
          </div>
          {illustrated ? (
            <ToolProof proof={toolProof(locale)} />
          ) : (
            <div className="tools-hub-montage" aria-hidden="true">
              <figure>
                <Image
                  src={WORKSHOP_ART['character-builder']}
                  alt=""
                  width={900}
                  height={502}
                  priority
                  sizes="(max-width: 700px) 90vw, 48vw"
                />
                <figcaption>01 / {c.character}</figcaption>
              </figure>
              <figure>
                <Image
                  src={WORKSHOP_ART.angle}
                  alt=""
                  width={900}
                  height={600}
                  sizes="(max-width: 700px) 42vw, 24vw"
                />
                <figcaption>02 / {c.angle}</figcaption>
              </figure>
              <figure>
                <Image
                  src={QUICK_TOOL_ART['upscale-image']}
                  alt=""
                  width={900}
                  height={600}
                  sizes="(max-width: 700px) 42vw, 24vw"
                />
                <figcaption>03 / {c.upscale}</figcaption>
              </figure>
            </div>
          )}
        </div>
      </section>
      <section id="workshops" className="tools-hub-collection">
        <div className="container-page">
          <header className="tools-collection-top">
            <h2>{labels.planning}</h2>
            <ToolGuideMenu locale={locale} onHub />
          </header>
          <ToolGuideGrid locale={locale} section="planning" />
        </div>
      </section>
      <CreatorToolsCollection locale={locale} />
      <section className="tools-hub-finishing" id="finishing">
        <div className="container-page">
          <header><h2>{labels.finishing}</h2></header>
          <ToolGuideGrid locale={locale} section="finishing" />
          {backgroundGuide ? (
            <a href={backgroundGuide.href} className="mt-6 inline-flex items-center gap-2 text-sm font-medium underline underline-offset-4">
              {backgroundGuide.label}
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          ) : null}
          <div className="mt-6"><PageUpdate locale={locale} day={schema.dateModified} /></div>
        </div>
      </section>
      <section className="tools-hub-start">
        <div className="container-page">
          <div>
            <p className="tool-kicker">MaxVideoAI</p>
            <h2>{c.start}</h2>
            <p>{c.startBody}</p>
            <div className="tool-actions">
              <Link href="/app/image" className="tool-primary-action" prefetch={false}>
                {c.image}
                <ArrowUpRight size={17} />
              </Link>
              <Link href="/app/audio" prefetch={false}>
                {c.audio}
                <ArrowUpRight size={17} />
              </Link>
            </div>
          </div>
          <Image
            src="/assets/tools/redesign/character-portrait-v1.webp"
            alt={c.proof}
            width={900}
            height={1125}
            sizes="(max-width: 700px) 90vw, (min-width: 1348px) 470px, 35vw"
            loading="lazy"
          />
        </div>
      </section>
    </div>
  );
}
