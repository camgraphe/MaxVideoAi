import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { BEST_FOR_PAGES } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/_lib/best-for-detail-config.ts';

const EXPECTED_SHORTLISTS: Record<string, string[]> = {
  "image-to-video": [
    "wan-3",
    "magi-2",
    "seedance-2-5",
    "happywan",
    "luma-ray-3-2",
    "seedance-2-5-flash"
  ],
  "cinematic-realism": [
    "seedance-2-5",
    "kling-v4",
    "happywan",
    "minimax-h3",
    "veo-3-1",
    "luma-ray-3-2"
  ],
  "character-reference": [
    "seedance-2-5",
    "kling-v4",
    "magi-2",
    "happywan",
    "minimax-h3",
    "seedance-2-5-flash"
  ],
  "reference-to-video": [
    "seedance-2-5",
    "magi-2",
    "wan-3",
    "kling-v4",
    "minimax-h3",
    "seedance-2-5-flash"
  ],
  "multi-shot-video": [
    "kling-v4",
    "happywan",
    "seedance-2-5",
    "magi-2",
    "minimax-h3",
    "seedance-2-5-flash"
  ],
  "4k-video": [
    "kling-v4",
    "seedance-2-5",
    "minimax-h3",
    "veo-3-1",
    "kling-o3-4k",
    "seedance-2-0"
  ],
  "ads": [
    "magi-2",
    "seedance-2-5",
    "kling-v4",
    "happywan",
    "wan-3-prime",
    "seedance-2-5-flash"
  ],
  "ugc-ads": [
    "minimax-h3",
    "happywan",
    "magi-2",
    "seedance-2-5",
    "happy-horse-1-1",
    "seedance-2-5-flash"
  ],
  "product-videos": [
    "magi-2",
    "wan-3",
    "seedance-2-5",
    "kling-v4",
    "flux-3",
    "seedance-2-5-flash"
  ],
  "lipsync-dialogue": [
    "minimax-h3",
    "kling-v4",
    "magi-2",
    "seedance-2-5",
    "happy-horse-1-1",
    "ltx-2-5-pro"
  ],
  "fast-drafts": [
    "seedance-2-5-flash",
    "wan-3",
    "happywan",
    "seedance-2-5",
    "flux-3-draft",
    "veo-3-1-lite"
  ],
  "stylized-anime": [
    "seedance-2-5",
    "kling-v4",
    "magi-2",
    "happywan",
    "luma-ray-3-2",
    "flux-3"
  ]
};

const OBSOLETE_RECOMMENDATIONS = new Set([
  'pika-text-to-video',
  'minimax-hailuo-02-text',
  'happy-horse-1-0',
  'dreamina-seedance-2-0-mini',
  'ltx-2-3-fast',
  'ltx-2-3-pro',
]);

const LOCALE_MODEL_PREFIX = {
  en: '/models/',
  fr: '/fr/modeles/',
  es: '/es/modelos/',
} as const;

function extractRankedModelSlugs(source: string, prefix: string): string[] {
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^\\d+\\.\\s+\\*\\*\\[[^\\]]+\\]\\(${escapedPrefix}([^)]+)\\)\\*\\*`, 'gm');
  return Array.from(source.matchAll(pattern), (match) => match[1]);
}

test('best-for rankings match the reviewed order by task and omit superseded recommendations', () => {
  const bySlug = new Map(BEST_FOR_PAGES.map((entry) => [entry.slug, entry.topPicks ?? []]));

  assert.equal(bySlug.size, 12);
  for (const [usecase, expected] of Object.entries(EXPECTED_SHORTLISTS)) {
    assert.deepEqual(bySlug.get(usecase), expected, `${usecase} should expose the approved current shortlist`);
  }

  for (const [usecase, shortlist] of bySlug) {
    assert.equal(
      shortlist.some((slug) => OBSOLETE_RECOMMENDATIONS.has(slug)),
      false,
      `${usecase} should not recommend a replaced model`,
    );
  }
});

test('localized editorial rankings stay aligned with the shortlist cards', () => {
  for (const [usecase, expected] of Object.entries(EXPECTED_SHORTLISTS)) {
    for (const [locale, prefix] of Object.entries(LOCALE_MODEL_PREFIX)) {
      const source = readFileSync(path.join(process.cwd(), `content/${locale}/best-for/${usecase}.mdx`), 'utf8');
      assert.deepEqual(
        extractRankedModelSlugs(source, prefix),
        expected,
        `${locale}/${usecase} should describe the same ranked models as the UI cards`,
      );
    }
  }
});
