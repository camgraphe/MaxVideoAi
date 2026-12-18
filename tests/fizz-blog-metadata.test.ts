import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { parseMarkdownFile } from '../frontend/lib/content/markdown';
import { BLOG_SLUGS_BY_CANONICAL } from '../frontend/config/blog-slugs';
import { buildBlogPostLocalization, buildBlogPostMetadata } from '../frontend/app/(localized)/[locale]/(marketing)/blog/[slug]/_lib/blog-post-seo';

const canonicalSlug = 'ai-product-ads-chatgpt-blender';
const localizedSlugs = BLOG_SLUGS_BY_CANONICAL[canonicalSlug];

for (const locale of ['en', 'fr', 'es'] as const) {
  test(`FIZZ ${locale} keeps a complete search and social description`, async () => {
    const slug = localizedSlugs[locale];
    const post = await parseMarkdownFile(path.resolve('content', locale, 'blog', `${slug}.mdx`));
    const localization = buildBlogPostLocalization({ canonicalSlug, locale, localizedSlugs });
    const metadata = buildBlogPostMetadata({ post, locale, localization });
    const description = String(metadata.description ?? '');
    assert.equal(metadata.alternates?.canonical, post.canonical);
    assert.equal(metadata.openGraph?.description, description);
    assert.equal(metadata.twitter?.description, description);
    assert.ok(description.length <= 160);
    assert.doesNotMatch(description, /…/);
    if (locale === 'fr') {
      assert.match(description, /coût par plan sur MaxVideoAI\.$/);
      assert.equal(post.description, post.editorial?.article.description);
    } else {
      assert.equal(description, post.description);
    }
  });
}
