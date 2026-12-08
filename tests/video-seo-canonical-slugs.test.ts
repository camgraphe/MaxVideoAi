import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDefaultVideoSeoCanonicalSlug,
  buildExpectedVideoCanonicalUrl,
  buildVideoWatchPath,
  getVideoCanonicalRedirectPath,
  normalizeVideoSeoCanonicalSlug,
} from '../frontend/lib/video-seo-canonical.ts';
import { VIDEO_SEO_EDITORIAL_ENTRIES } from '../frontend/config/video-seo-editorial.ts';
import happyWanIdentities from '../frontend/config/happywan-public-watch-identities.json';
import { validateVideoSeoEditorialUpdatePayload } from '../frontend/server/video-seo-editorial.ts';

const videoId = 'job_55bfb245-ea0f-44e1-a3d8-7a24039b3a9e';
const canonicalSlug = 'google-veo-3-1-fast-product-ad-example-futuristic-street-dancer';
const slugWithShortId = `${canonicalSlug}-55bfb245`;

const completeApprovedPayload = {
  seoStatus: 'approved',
  seoTitle: 'Google Veo 3.1 Fast product ad example: futuristic street dancer — MaxVideoAI',
  metaDescription:
    'Watch a complete Google Veo 3.1 Fast product ad example with public assets, prompt details and related video examples.',
  h1: 'Google Veo 3.1 Fast product ad example: futuristic street dancer',
  videoObjectName: 'Google Veo 3.1 Fast product ad example: futuristic street dancer',
  shortDescription:
    'This watch page shows a Google Veo 3.1 Fast product ad render with a neon street dancer, prompt details and related Veo examples.',
  targetKeyword: 'Veo 3.1 Fast product ad example',
  intent: 'product-ad',
  modelSlug: 'google-veo-3-1-fast',
  examplesSlug: 'veo',
  canonicalSlug,
};

const qaContext = {
  promptText:
    'A detailed cinematic product ad prompt with subject, neon lighting, camera movement, timing, audio cues, output format, commercial intent, scene continuity, pacing, visual style and final framing for a complete SEO validation fixture.',
  hasVideoAsset: true,
  hasThumbnailAsset: true,
  hasStableVideoAsset: true,
  hasStableThumbnailAsset: true,
  hasInternalLinkTargets: true,
  canonicalUrl: `https://maxvideoai.com/video/${canonicalSlug}`,
  expectedCanonicalUrl: `https://maxvideoai.com/video/${canonicalSlug}`,
  canonicalTargetIndexable: true,
  technicallyIndexable: true,
  duplicateVideoObjectNames: new Set<string>(),
};

test('video SEO canonical slugs normalize titles and strip redundant branding', () => {
  assert.equal(
    normalizeVideoSeoCanonicalSlug('  Google Veo 3.1 Fast: Futuristic Street Dancer — MaxVideoAI!! '),
    'google-veo-3-1-fast-futuristic-street-dancer'
  );
  assert.equal(
    buildDefaultVideoSeoCanonicalSlug({
      videoId,
      title: 'Google Veo 3.1 Fast product ad example: futuristic street dancer — MaxVideoAI',
    }),
    slugWithShortId
  );
});

test('video SEO canonical URL builder prefers the approved readable slug', () => {
  assert.equal(buildExpectedVideoCanonicalUrl(videoId, canonicalSlug), `https://maxvideoai.com/video/${canonicalSlug}`);
  assert.equal(buildExpectedVideoCanonicalUrl(videoId), `https://maxvideoai.com/video/${videoId}`);
});

test('video watch routing redirects legacy job URLs only after the slugged page is indexable', () => {
  assert.equal(
    getVideoCanonicalRedirectPath({
      requestedIdentifier: videoId,
      videoId,
      canonicalSlug,
      isEligible: true,
    }),
    `/video/${canonicalSlug}`
  );
  assert.equal(
    getVideoCanonicalRedirectPath({
      requestedIdentifier: canonicalSlug,
      videoId,
      canonicalSlug,
      isEligible: true,
    }),
    null
  );
  assert.equal(
    getVideoCanonicalRedirectPath({
      requestedIdentifier: videoId,
      videoId,
      canonicalSlug,
      isEligible: false,
    }),
    null
  );
});

test('approved HappyWan release aliases use public playback separately from Video SEO', () => {
  assert.equal(happyWanIdentities.length, 31);
  assert.equal(new Set(happyWanIdentities.map(({ id }) => id)).size, 31);
  assert.equal(new Set(happyWanIdentities.map(({ slug }) => slug)).size, 31);
  for (const { id, slug, title } of happyWanIdentities) {
    assert.match(slug, /^happywan-[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.doesNotMatch(`${title} ${slug}`, /\bfal\b/i);
    assert.equal(buildVideoWatchPath(id), `/video/${slug}`);
    const request = { requestedIdentifier: id, videoId: id, isEligible: false };
    assert.equal(getVideoCanonicalRedirectPath(request), null);
    assert.equal(getVideoCanonicalRedirectPath({ ...request, hasPublicPlayback: true }), `/video/${slug}`);
    assert.equal(getVideoCanonicalRedirectPath({ ...request, hasPublicPlayback: true, requestedIdentifier: slug }), null);
  }
  assert.equal(buildVideoWatchPath('job_unlisted_happywan'), '/video/job_unlisted_happywan');
  const { id, slug } = happyWanIdentities[0];
  const approved = { videoId: id, canonicalSlug: 'existing-approved-film', hasPublicPlayback: true, isEligible: true };
  assert.equal(buildVideoWatchPath(id, approved.canonicalSlug), '/video/existing-approved-film');
  assert.equal(getVideoCanonicalRedirectPath({ ...approved, requestedIdentifier: slug }), '/video/existing-approved-film');
  assert.equal(getVideoCanonicalRedirectPath({ ...approved, requestedIdentifier: approved.canonicalSlug }), null);
});

test('video SEO editorial validation protects existing canonical slugs from accidental changes', () => {
  const existing = { ...completeApprovedPayload, id: videoId, canonicalSlug: 'existing-veo-canonical-slug' };

  const blocked = validateVideoSeoEditorialUpdatePayload({
    videoId,
    fallback: existing,
    payload: completeApprovedPayload,
    qaContext,
  });
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /Canonical slug is locked/i);

  const unchanged = validateVideoSeoEditorialUpdatePayload({
    videoId,
    fallback: existing,
    payload: { ...completeApprovedPayload, canonicalSlug: existing.canonicalSlug },
    qaContext: {
      ...qaContext,
      canonicalUrl: 'https://maxvideoai.com/video/existing-veo-canonical-slug',
      expectedCanonicalUrl: 'https://maxvideoai.com/video/existing-veo-canonical-slug',
    },
  });
  assert.equal(unchanged.ok, true);

  const confirmed = validateVideoSeoEditorialUpdatePayload({
    videoId,
    fallback: existing,
    payload: { ...completeApprovedPayload, allowCanonicalSlugChange: true },
    qaContext,
  });
  assert.equal(confirmed.ok, true);
  assert.equal(confirmed.entry.canonicalSlug, canonicalSlug);
});

test('P0 video models do not receive static canonical slugs before admin SEO review', () => {
  for (const modelSlug of [
    'wan-3',
    'wan-3-prime',
    'ltx-2-5-fast',
    'ltx-2-5-pro',
    'grok-imagine-video-1-5',
    'flux-3',
    'flux-3-draft',
  ]) {
    const entries = VIDEO_SEO_EDITORIAL_ENTRIES.filter((entry) => entry.modelSlug === modelSlug);
    assert.equal(entries.length, 0, modelSlug);
  }
});
