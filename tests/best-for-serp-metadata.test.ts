import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

import {
  buildBestForMetaDescription,
  buildReasonSentence,
} from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/_lib/best-for-detail-presentation.ts';
import type { BestForEntry, RankedPick } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/_lib/best-for-detail-config.ts';

// This metadata test loads the server route in Node; the real route sheet is
// independently compiled and checked by the public-prose style/browser tests.
const requireRoute = createRequire(import.meta.url);
const [generateBestForHubMetadata, generateBestForDetailMetadata] = (() => {
  const previous = requireRoute.extensions['.css'];
  requireRoute.extensions['.css'] = () => {};
  try {
    return [
      (requireRoute('../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/page.tsx') as
        typeof import('../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/page')).generateMetadata,
      (requireRoute('../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/page.tsx') as
      typeof import('../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/page')).generateMetadata,
    ] as const;
  } finally {
    if (previous) requireRoute.extensions['.css'] = previous;
    else delete requireRoute.extensions['.css'];
  }
})();

const BEST_FOR_EXPECTED_SNIPPETS = [
  {
    path: '/ai-video-engines/best-for',
    title: 'Best AI Video Engines by Use Case, Price & Quality',
    description:
      'Choose the right AI video engine for cinematic shots, ads, image-to-video, 4K delivery, fast drafts, product videos and creator-style content.',
  },
  {
    path: '/ai-video-engines/best-for/image-to-video',
    slug: 'image-to-video',
    title: 'Best AI Video Engines for Image-to-Video Prompts',
    description:
      'Compare Wan 3, MAGI-2 and Seedance 2.5 for image-to-video. See how to animate a still, guide the camera and choose a final frame.',
  },
  {
    path: '/ai-video-engines/best-for/cinematic-realism',
    slug: 'cinematic-realism',
    title: 'Best AI Video Engines for Cinematic Realism',
    description:
      'Compare Seedance 2.5, Kling 4.0 and HappyWan for cinematic AI video. Check lighting, camera movement and continuity across cuts.',
  },
  {
    path: '/ai-video-engines/best-for/character-reference',
    slug: 'character-reference',
    title: 'Best AI Video Engines for Character References',
    description:
      'Compare Seedance 2.5, Kling 4.0 and MAGI-2 for consistent AI characters. Use portraits, wardrobe references and video to check a face across shots.',
  },
  {
    path: '/ai-video-engines/best-for/reference-to-video',
    slug: 'reference-to-video',
    title: 'Best Reference-to-Video AI | Seedance 2.6, HappyWan, Kling 4',
    description:
      'Compare Seedance 2.6, HappyWan, Kling 4.0 and three more AI video models. See the reference images, listen to a voice sample and try the prompts.',
  },
  {
    path: '/ai-video-engines/best-for/multi-shot-video',
    slug: 'multi-shot-video',
    title: 'Best AI Video Engines for Multi-Shot Videos',
    description:
      'Compare Kling 4.0, HappyWan and Seedance 2.5 for multi-shot AI videos. Plan cuts, set shot lengths and keep the action consistent across a sequence.',
  },
  {
    path: '/ai-video-engines/best-for/4k-video',
    slug: '4k-video',
    title: 'Best AI Video Engines for 4K with Kling 4.0 and Seedance',
    description:
      'Compare Kling 4.0, Seedance 2.5, MiniMax H3 and Veo for 4K AI video. Check output modes, draft options and pricing before you render.',
  },
  {
    path: '/ai-video-engines/best-for/ads',
    slug: 'ads',
    title: 'Best AI Video Engines for Ads & Product Creative',
    description:
      'Compare MAGI-2, Seedance 2.5 and Kling 4.0 for AI video ads. Test the first seconds, keep the product in focus and plan a clear final shot.',
  },
  {
    path: '/ai-video-engines/best-for/ugc-ads',
    slug: 'ugc-ads',
    title: 'Best AI Video Engines for UGC Ads & Social Videos',
    description:
      'Compare MiniMax H3, HappyWan and MAGI-2 for UGC video ads. Test a line to camera, a handheld product demo and a vertical opening shot.',
  },
  {
    path: '/ai-video-engines/best-for/product-videos',
    slug: 'product-videos',
    title: 'Best AI Video Engines for Product Videos',
    description:
      'Compare MAGI-2, Wan 3 and Seedance 2.5 for AI product videos. Start with a product photo, direct a reveal and check the final packshot.',
  },
  {
    path: '/ai-video-engines/best-for/lipsync-dialogue',
    slug: 'lipsync-dialogue',
    title: 'Best AI Video Engines for Lip Sync & Dialogue',
    description:
      'Compare MiniMax H3, Kling 4.0 and MAGI-2 for AI video with dialogue. Test a spoken line, check lip sync and plan the cut between speakers.',
  },
  {
    path: '/ai-video-engines/best-for/fast-drafts',
    slug: 'fast-drafts',
    title: 'Best AI Video Engines for Fast Drafts & Prompt Tests',
    description:
      'Compare Seedance 2.5 Flash, Wan 3 and HappyWan for quick video tests. See when to use a 480p draft and how to finish a selected take in 4K.',
  },
  {
    path: '/ai-video-engines/best-for/stylized-anime',
    slug: 'stylized-anime',
    title: 'Best AI Video Engines for Anime & Stylized Video',
    description:
      'Compare Seedance 2.5, Kling 4.0 and MAGI-2 for anime and stylized video. Test linework, character movement and color across cuts.',
  },
] as const;

function getAbsoluteTitle(metadataTitle: Awaited<ReturnType<typeof generateBestForHubMetadata>>['title']) {
  return typeof metadataTitle === 'object' && metadataTitle && 'absolute' in metadataTitle
    ? metadataTitle.absolute
    : metadataTitle;
}

test('best-for hub and detail pages expose SERP-focused English snippets without site-name suffixes', async () => {
  for (const expected of BEST_FOR_EXPECTED_SNIPPETS) {
    const metadata = expected.slug
      ? await generateBestForDetailMetadata({
          params: Promise.resolve({ locale: 'en', usecase: expected.slug }),
        })
      : await generateBestForHubMetadata({ params: Promise.resolve({ locale: 'en' }) });

    const title = getAbsoluteTitle(metadata.title);

    assert.equal(title, expected.title, `${expected.path} title`);
    assert.equal(metadata.description, expected.description, `${expected.path} meta description`);
    assert.doesNotMatch(title ?? '', /MaxVideoAI|—/);
    assert.ok((title ?? '').length <= 60, `${expected.path} title should stay within 60 chars`);
    assert.ok((metadata.description ?? '').length <= 160, `${expected.path} meta description should stay within 160 chars`);
    assert.doesNotMatch(metadata.description ?? '', /\.\./);
    assert.equal(metadata.alternates?.canonical, `https://maxvideoai.com${expected.path}`);
    assert.notEqual(typeof metadata.robots === 'object' ? metadata.robots?.index : metadata.robots, false);
  }
});

test('best-for meta builder strips duplicate punctuation before fallback compare copy', () => {
  const description = buildBestForMetaDescription(
    'en',
    {
      slug: 'custom-use',
      title: 'Best custom AI video generator',
      description: 'Custom video finishing.',
      tier: 1,
      topPicks: [],
    } satisfies BestForEntry,
    'Custom video finishing.'
  );

  assert.doesNotMatch(description, /\.\./);
  assert.equal(description, 'Custom video finishing. Compare leading AI video engines by quality, control, consistency, cost, and workflow fit.');
});

test('best-for visible reason sentences avoid mechanical ranking snippets', () => {
  const sentence = buildReasonSentence('en', '4k-video', {
    criterion: 'Delivery-ready upscale path',
    slug: 'ltx-2-3-fast',
  } as RankedPick);

  assert.doesNotMatch(sentence, /ranks here because|gives MaxVideoAI users a practical route/i);
  assert.match(sentence, /useful|works best|Use/i);
});
