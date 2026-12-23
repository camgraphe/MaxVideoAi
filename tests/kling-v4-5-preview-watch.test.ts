import assert from 'node:assert/strict';
import test from 'node:test';
import editorial from '../docs/model-launch/kling-v4-5-preview/watch.json';
import identities from '../frontend/config/kling-v4-5-preview-public-watch-identities.json';
import films from '../frontend/config/kling-v4-5-preview-reviewed-films.json';
import { toGalleryCard } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-media';
import { klingFilmRegistry } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-kling-v45-films';
import { galleryCaptionTitle, getPublicWatchIdentity, resolvePublicWatchAlias } from '../frontend/lib/public-watch-identities';
import { buildExpectedVideoCanonicalUrl } from '../frontend/lib/video-seo-canonical';
import { resolveExampleCanonicalSlug } from '../frontend/lib/examples-links';
import { validateVideoSeoEditorialUpdatePayload } from '../frontend/server/video-seo-editorial';

const modelSlug = 'kling-v4-5-preview';
const examplesSlug = resolveExampleCanonicalSlug(modelSlug);

test('Kling 4.5 articles, watch links and reviewed gallery assets form one selection', () => {
  const validated = klingFilmRegistry.parse(films);
  assert.deepEqual(Object.keys(validated).sort(), Object.keys(editorial).sort());
  assert.deepEqual(identities.map(x => x.id).sort(), Object.values(films).map(x => x.id).sort());
  assert.equal(new Set(identities.map(x => x.slug)).size, identities.length);
  assert.equal(new Set(Object.values(films).map(x => x.copyId)).size, identities.length);
  assert.equal(examplesSlug, 'kling');
  assert.ok(!Object.hasOwn(validated, 'freefall'));
  assert.doesNotMatch(JSON.stringify([editorial, identities, films]),
    /draft_id|draft_expires_at|provider_job_id|fal\.media|X-Amz-Signature|data:image|\/Users\/|https?:\/\//i);
});

for (const [slot, film] of Object.entries(films)) {
  test('Kling 4.5 watch metadata passes the editorial gate for ' + slot, () => {
    const identity = getPublicWatchIdentity(film.id);
    assert.ok(identity);
    assert.equal(resolvePublicWatchAlias(identity.slug), film.id);
    const card = toGalleryCard({ id: film.id, prompt: film.prompt } as Parameters<typeof toGalleryCard>[0],
      'kling', 'Kling 4.5 Preview', modelSlug, modelSlug, '/models/' + modelSlug);
    assert.equal(card.href, '/video/' + identity.slug + '?from=%2Fmodels%2F' + modelSlug);
    assert.equal(galleryCaptionTitle(film.id, film.prompt.slice(0, 60)), undefined);
    assert.equal(film.resolution, '480p');
    assert.ok(Math.abs(film.duration - film.durationSec) <= 0.1);
    // Create uses thumbnails.ts's 720:-2 or 1280:-2 filter. Imported stills keep the MP4 dimensions.
    const native = slot === 'photo-finish' || slot === 'crooked-kiss';
    const width = native ? (film.aspectRatio === '9:16' ? 720 : 1280) : film.width;
    assert.equal(film.posterWidth, width);
    assert.equal(film.posterHeight, Math.round(film.height * width / film.width / 2) * 2);
    if (native) {
      assert.equal(film.inputs.length, 1);
      const [source] = film.inputs;
      assert.equal(source.ext, slot === 'photo-finish' ? 'png' : 'webp');
      assert.ok(Math.abs(source.width / source.height - film.width / film.height) < 0.02);
    }
    const canonicalUrl = buildExpectedVideoCanonicalUrl(film.id, identity.slug);
    const payload = {
      ...editorial[slot as keyof typeof editorial], modelSlug, examplesSlug, seoStatus: 'approved',
      canonicalSlug: identity.slug, videoObjectName: identity.title, showSourceImages: film.inputs.length > 0,
    };
    const result = validateVideoSeoEditorialUpdatePayload({
      videoId: film.id, payload, otherEntries: [], qaContext: {
        hasStableVideoAsset: true, hasStableThumbnailAsset: true, promptText: film.prompt, hasVideoAsset: true,
        hasThumbnailAsset: true, technicallyIndexable: true, hasInternalLinkTargets: examplesSlug === 'kling',
        canonicalUrl, expectedCanonicalUrl: canonicalUrl, canonicalConflictIds: [], canonicalTargetIndexable: true,
      },
    });
    if (!result.ok) assert.fail(result.error);
    assert.equal(result.qa.passed, true);
    assert.equal(result.entry.canonicalSlug, identity.slug);
    assert.equal(result.entry.showSourceImages, film.inputs.length > 0);
  });
}
