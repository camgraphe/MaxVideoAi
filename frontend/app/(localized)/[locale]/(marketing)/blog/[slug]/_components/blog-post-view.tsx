import { AcademyGuides } from '@/components/marketing/AcademyGuides';
import Image from 'next/image';
import '@/components/editorial/editorial-article.css';
import '@/components/editorial/storyboard/study.css';
import '@/components/editorial/storyboard/continuity.css';
import '@/components/editorial/storyboard/prompt.css';
import '@/components/editorial/storyboard/edits.css';
import '@/components/editorial/storyboard/planner.css';
import { PublicEditorialArticleView } from '@/components/editorial/PublicEditorialArticleView';
import { Link } from '@/i18n/navigation';
import { TextLink } from '@/components/ui/TextLink';
import type { ContentEntry } from '@/lib/content/markdown';
import type { AppLocale } from '@/i18n/locales';
import type { ResolvedEditorialProfile } from '@/lib/editorial/profile';
import {
  getBlogLinkProps,
  getCanonicalBlogSlug,
  localeDateMap,
  type ArticleNextStep,
  type BlogArticleCopy,
} from '../_lib/blog-post-data';
import type { BlogEditorialCopy } from '../_lib/blog-editorial-copy';
import { BlogAuthorByline, BlogAuthorCard } from './blog-author-byline';
import { BlogPostJsonLdScripts } from './blog-post-jsonld-scripts';
import { BlogWalkthrough } from './blog-walkthrough';
import { BlogCharacterStudioActions, BlogCharacterStudioPortraits, BlogCharacterStudioProof, isCharacterStudioArticle } from './blog-character-studio-proof';
import { BlogProjectBudget } from './blog-project-budget';
import { CharacterGuide } from './character-guide/character-guide';
import { BlogPlatformGuide } from './blog-platform-guide';
import acquisitionStyles from './blog-acquisition-shell.module.css';

const budgetCoverAlt = {
  en: 'Three camera angles on the same red car along the coast.',
  fr: 'Trois angles de vue sur la même voiture rouge au bord de la mer.',
  es: 'Tres ángulos del mismo auto rojo en una carretera costera.',
};

type BlogPostViewProps = {
  articleCopy: BlogArticleCopy;
  articleSchema: unknown;
  breadcrumbJsonLd: unknown;
  demotedContent: string;
  editorialCopy: BlogEditorialCopy;
  editorialProfile: ResolvedEditorialProfile;
  locale: AppLocale;
  modifiedLabel: string | null;
  nextStep: ArticleNextStep | null;
  post: ContentEntry;
  publishedLabel: string;
  relatedPosts: ContentEntry[];
};

export function BlogPostView({
  articleCopy,
  articleSchema,
  breadcrumbJsonLd,
  demotedContent,
  editorialCopy,
  editorialProfile,
  locale,
  modifiedLabel,
  nextStep,
  post,
  publishedLabel,
  relatedPosts,
}: BlogPostViewProps) {
  const canonicalSlug = getCanonicalBlogSlug(post);
  const characterArticle = isCharacterStudioArticle(canonicalSlug);
  const consistencyGuide = canonicalSlug === 'how-to-create-consistent-ai-characters' && Boolean(post.walkthrough);
  const byline = (
    <BlogAuthorByline
      publishedAt={post.date}
      updatedAt={post.updatedAt}
      copy={editorialCopy}
      locale={locale}
      modifiedLabel={modifiedLabel}
      profile={editorialProfile}
      publishedLabel={publishedLabel}
    />
  );
  const budgetCover = process.env.MAXVIDEOAI_PUBLIC_PAGES === 'v3' && canonicalSlug === 'ai-video-project-cost' && post.image;
  const acquisitionArticle = ['compare-ai-video-platforms', 'ai-video-project-cost'].includes(canonicalSlug);
  return (
    <div className={post.editorial ? (canonicalSlug === 'storyboard-to-video-ai' ? 'editorial-blog-page section storyboard-edition' : 'editorial-blog-page section') : `container-page section ${consistencyGuide ? 'max-w-[1240px]' : acquisitionArticle ? acquisitionStyles.shell : 'max-w-5xl'}${characterArticle ? ' !pt-6 sm:!pt-10' : ''}`}>
      <div className="stack-gap-lg">
        <TextLink href="/blog" className="text-sm" linkComponent={Link}>
          {articleCopy.backLink}
        </TextLink>

        {post.editorial ? <PublicEditorialArticleView article={post.editorial} byline={byline} /> :
          consistencyGuide ? <CharacterGuide key={locale} locale={locale} post={post} byline={byline} content={demotedContent} /> :
          <article className={acquisitionArticle ? acquisitionStyles.article : 'blog-editorial-article overflow-hidden rounded-[28px] border border-hairline bg-surface/90 shadow-card backdrop-blur'}>
          <header className={acquisitionArticle ? acquisitionStyles.header : 'relative border-b border-hairline bg-gradient-to-br from-surface to-bg/60'}>
            {post.walkthrough || acquisitionArticle ? null : post.image ? (
              <div className="relative h-64 w-full overflow-hidden bg-bg sm:h-80">
                <Image
                  src={post.image}
                  alt={post.title}
                  fill
                  priority
                  fetchPriority="high"
                  sizes="(min-width: 1024px) 960px, 100vw"
                  className="object-cover"
                  style={{ objectPosition: post.imagePosition ?? 'center' }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/90 via-60% to-surface/10" />
              </div>
            ) : (
              <div className="h-24 w-full bg-gradient-to-r from-surface-2 via-surface-3 to-surface-2 sm:h-28" />
            )}
            <div className="relative z-10 stack-gap-lg px-6 pb-10 pt-8 sm:px-10">
              <div className="flex flex-wrap items-center gap-4 text-xs uppercase tracking-micro text-text-muted">
                <div className="flex flex-wrap gap-2">
                  {(post.topic ? [post.topic] : post.keywords)?.map((keyword) => (
                    <span key={keyword} className="rounded-pill bg-surface-2 px-3 py-1 font-semibold text-brand">
                      {keyword}
                    </span>
                  ))}
                </div>
              </div>
              <div className={budgetCover ? acquisitionStyles.lead : characterArticle ? 'grid items-center gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(260px,1fr)]' : ''}>
              <div className="max-w-3xl stack-gap-sm">
                <h1 className="text-3xl font-semibold tracking-tight text-text-primary sm:text-5xl">{post.title}</h1>
                <p className="text-base leading-relaxed text-text-secondary sm:text-lg">{post.lead ?? post.description}</p>
                <BlogCharacterStudioActions canonicalSlug={getCanonicalBlogSlug(post)} locale={locale} />
                {byline}
              </div>
              {budgetCover ? (
                <Image
                  src={budgetCover}
                  width={1440}
                  height={810}
                  alt={budgetCoverAlt[locale]}
                  sizes="(min-width: 1336px) 530px, (min-width: 960px) 40vw, 92vw"
                  fetchPriority="high"
                  priority
                />
              ) : null}
              {characterArticle ? <BlogCharacterStudioPortraits locale={locale} /> : null}
              </div>
            </div>
          </header>

          {post.walkthrough ? <BlogWalkthrough content={post.walkthrough} locale={locale} /> : null}
          <BlogCharacterStudioProof canonicalSlug={getCanonicalBlogSlug(post)} locale={locale} />
          {canonicalSlug === 'compare-ai-video-platforms' ? <BlogPlatformGuide locale={locale} /> : null}
          {canonicalSlug === 'ai-video-project-cost' ? <BlogProjectBudget locale={locale} /> : null}

          <div className={acquisitionArticle ? `blog-prose ${acquisitionStyles.prose}` : 'blog-prose px-6 py-10 sm:px-10'} dangerouslySetInnerHTML={{ __html: demotedContent }} />
        </article>}

        <AcademyGuides source="article" slug={canonicalSlug} locale={locale} />

        <BlogAuthorCard copy={editorialCopy} locale={locale} profile={editorialProfile} />

        {nextStep && !consistencyGuide ? <ArticleNextStepSection nextStep={nextStep} /> : null}

        {relatedPosts.length ? (
          <RelatedPostsSection articleCopy={articleCopy} locale={locale} relatedPosts={relatedPosts} />
        ) : null}
      </div>

      <BlogPostJsonLdScripts
        locale={locale}
        slug={post.slug}
        breadcrumb={breadcrumbJsonLd}
        article={articleSchema}
        structuredData={post.structuredData}
      />
    </div>
  );
}

function ArticleNextStepSection({ nextStep }: { nextStep: ArticleNextStep }) {
  return (
    <section className="rounded-[28px] border border-hairline bg-surface/90 p-6 shadow-card sm:p-8">
      <div className="max-w-3xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-text-muted">{nextStep.eyebrow}</p>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">{nextStep.title}</h2>
        <p className="mt-3 text-sm leading-7 text-text-secondary sm:text-base">{nextStep.body}</p>
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        {nextStep.links.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="inline-flex items-center rounded-full border border-hairline bg-bg px-4 py-2 text-sm font-semibold text-text-primary transition hover:border-border-hover hover:bg-surface-hover"
          >
            {item.label}
          </Link>
        ))}
      </div>
    </section>
  );
}

function RelatedPostsSection({
  articleCopy,
  locale,
  relatedPosts,
}: {
  articleCopy: BlogArticleCopy;
  locale: AppLocale;
  relatedPosts: ContentEntry[];
}) {
  return (
    <section className="stack-gap">
      <div>
        <h2 className="text-2xl font-semibold text-text-primary sm:text-3xl">{articleCopy.relatedTitle}</h2>
        <p className="text-sm text-text-secondary">{articleCopy.relatedBody}</p>
      </div>
      <div className="grid grid-gap-sm md:grid-cols-3">
        {relatedPosts.map((related) => {
          const relatedLinkProps = getBlogLinkProps(locale, related);
          return (
            <article
              key={getCanonicalBlogSlug(related)}
              className="rounded-2xl border border-hairline bg-surface/90 p-5 shadow-card"
            >
              <p className="text-xs font-semibold uppercase tracking-micro text-text-muted">
                {new Date(related.date).toLocaleDateString(localeDateMap[locale], {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  timeZone: 'UTC',
                })}
              </p>
              <h3 className="mt-2 text-base font-semibold text-text-primary">{related.title}</h3>
              <p className="mt-2 text-sm text-text-secondary">{related.description}</p>
              <Link
                {...relatedLinkProps}
                className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-link transition hover:text-link-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                {articleCopy.relatedCta} <span aria-hidden>→</span>
              </Link>
            </article>
          );
        })}
      </div>
    </section>
  );
}
