import { CreatorToolsCollection } from './creator-marketing/CreatorToolsCollection';
import Image from 'next/image';
import { ArrowDown, ArrowUpRight } from 'lucide-react';
import type { Dictionary } from '@/lib/i18n/types';
import { resolveLocale, resolveDictionary } from '@/lib/i18n/server';
import { Link } from '@/i18n/navigation';
import { getToolDefinition } from '@/lib/toolbox/catalogue';
import { isCreatorToolPublic } from '@/lib/toolbox/creator-availability';
import { QUICK_TOOL_ART, WORKSHOP_ART } from './toolbox-art';
import { ToolGuideMenu } from './landing/ToolGuideMenu';
import { ToolProof } from './landing/ToolProof.client';
import { toolProof } from './landing/tool-proof';
import { toolboxCopy } from './toolbox-copy';

type Content = Dictionary['toolMarketing']['hub'];
export async function ToolsMarketingHubPage({ content, backgroundGuide }: {
  content: Content;
  backgroundGuide: { href: string; label: string } | null;
}) {
  const illustrated = process.env.MAXVIDEOAI_PUBLIC_PAGES === 'v3';
  const locale = await resolveLocale();
  const { dictionary } = await resolveDictionary({ locale });
  const c = dictionary.toolMarketing.journey;
  const labels = toolboxCopy(locale);
  const preparation = { en: 'Pre-production', fr: 'Préproduction', es: 'Preproducción' }[locale];
  const workshops = [
    { id: 'character-builder', href: '/tools/character-builder', src: WORKSHOP_ART['character-builder'] },
    { id: 'angle', href: '/tools/angle', src: WORKSHOP_ART.angle },
    { id: 'storyboard', href: getToolDefinition('storyboard')!.href, src: WORKSHOP_ART.storyboard },
  ] as const;
  const blurPagePublished = isCreatorToolPublic('video-focus-fix');
  const finishing = Object.entries(QUICK_TOOL_ART)
    .filter(([id]) => id !== 'video-focus-fix' || blurPagePublished)
    .map(([id, src]) => ({
      id,
      src,
      href: id.startsWith('upscale')
        ? '/tools/upscale'
        : id === 'background-removal'
          ? '/tools/background-removal'
          : id === 'video-focus-fix' || (id === 'fix-blur' && blurPagePublished)
            ? '/tools/video-focus-fix'
            : getToolDefinition(id)!.href,
    }));
  return (
    <div className="tools-hub-redesign">
      <section className="tools-hub-hero">
        <div className="container-page">
          <div className="tools-hub-intro">
            <p className="tool-kicker">{content.hero.badge}</p>
            <h1>{content.hero.title}</h1>
            <p>{content.hero.body}</p>
            <div className="tool-actions">
              <a href="#workshops" className="tool-primary-action">
                {c.browse}
                <ArrowDown size={17} />
              </a>
              <Link href="/app/tools" prefetch={false}>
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
            <div>
              <p className="tool-kicker">{illustrated ? preparation : labels.workshops}</p>
              <h2>{c.workshops}</h2>
            </div>
            {illustrated && <ToolGuideMenu locale={locale} onHub />}
          </header>
          <div className="tools-hub-workshops">
            {workshops.map((tool) => {
              const t = labels.tools[tool.id];
              return (
                <article key={tool.id}>
                  <Link
                    href={tool.href}
                    prefetch={false}
                    className="tools-hub-card"
                    data-analytics-event="tool_cta_click"
                    data-analytics-tool-name={tool.id}
                    data-analytics-tool-surface="public"
                    data-analytics-cta-location="tools_hub_workshops"
                  >
                    <div>
                      <Image
                        src={tool.src}
                        alt={t.title}
                        fill
                        sizes="(max-width: 700px) 90vw, (min-width: 1348px) 408px, 30vw"
                        loading="lazy"
                        className={tool.id === 'character-builder' ? 'object-contain' : 'object-cover'}
                      />
                    </div>
                    <small>{t.tag}</small>
                    <h3>
                      {t.title}
                      <ArrowUpRight size={19} />
                    </h3>
                    <p>{t.body}</p>
                    <span>
                      {tool.href.startsWith('/app') ? c.open : c.learn}
                      <ArrowUpRight size={15} />
                    </span>
                  </Link>
                </article>
              );
            })}
          </div>
        </div>
      </section>
      <CreatorToolsCollection locale={locale} />
      <section className="tools-hub-finishing" id="finishing">
        <div className="container-page">
          <header>
            <p className="tool-kicker">{labels.quick}</p>
            <h2>{c.finishing}</h2>
          </header>
          <div className="tools-hub-quick">
            {finishing.map((tool) => {
              const t = labels.tools[tool.id as keyof typeof labels.tools];
              return (
                <Link
                  key={tool.id}
                  href={tool.href}
                  prefetch={false}
                  className="tools-hub-quick-card"
                  data-analytics-event="tool_cta_click"
                  data-analytics-tool-name={tool.id}
                  data-analytics-tool-surface="public"
                  data-analytics-cta-location="tools_hub_finishing"
                >
                  <Image
                    src={tool.src}
                    alt=""
                    width={240}
                    height={160}
                    sizes="(max-width: 700px) 95px, 130px"
                    loading="lazy"
                  />
                  <div>
                    <small>{t.tag}</small>
                    <h3>{t.title}</h3>
                    <p>{t.body}</p>
                  </div>
                  <ArrowUpRight size={17} />
                </Link>
              );
            })}
          </div>
          {backgroundGuide ? (
            <a href={backgroundGuide.href} className="mt-6 inline-flex items-center gap-2 text-sm font-medium underline underline-offset-4">
              {backgroundGuide.label}
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
          ) : null}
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
