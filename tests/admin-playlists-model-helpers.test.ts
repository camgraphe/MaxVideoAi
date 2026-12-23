import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildModelHelpers,
  buildHelperFallbackLabel,
} from '../frontend/components/admin/playlists/playlist-helpers.ts';
import { galleryModelOptions } from '../frontend/server/admin-model-options';
import { getFamilyFeedSourceSlugs } from '../frontend/server/playlists/slugs.ts';

const KLING_O3_MODEL_SLUGS = ['kling-o3-pro', 'kling-o3-standard', 'kling-o3-4k'] as const;

test('admin playlist helpers expose missing Kling O3 model playlists', () => {
  const helpers = buildModelHelpers([], galleryModelOptions());
  const bySlug = new Map(helpers.map((helper) => [helper.modelSlug, helper]));

  for (const modelSlug of KLING_O3_MODEL_SLUGS) {
    const helper = bySlug.get(modelSlug);
    assert.ok(helper, `${modelSlug} should have an admin model playlist helper`);
    assert.equal(helper.slug, buildHelperFallbackLabel(modelSlug));
    assert.equal(helper.route, `/models/${modelSlug}`);
    assert.equal(helper.familyId, 'kling');
    assert.equal(helper.familyRoute, '/examples/kling');
    assert.equal(helper.status, 'missing');
    assert.match(helper.label, /Kling 3\.0 Omni/);
    assert.match(helper.helperText, /Alimente \/models\/kling-o3-/);
    assert.match(helper.helperText, /\/examples\/kling/);
  }
});

test('Kling family fallback adds ready 4.5 and V4 ahead of Turbo and O3 without reordering their playlists', () => {
  assert.deepEqual(getFamilyFeedSourceSlugs('kling').slice(0, 8), [
    'family-kling',
    'examples-kling-v4-5-preview',
    'examples-kling-v4',
    'examples-kling-v4-flash',
    'examples-kling-3-turbo-pro',
    'examples-kling-3-turbo-standard',
    'examples-kling-o3-pro',
    'examples-kling-o3-standard',
  ]);
});
