import { isKlingExternalFalImport } from './kling-v4';
import { isHappyWanExternalFalImport } from './happywan';
import { externalFalImportPlan, parseExternalFalImport } from './contract';

/** Offline candidate inventory only. No database, provider, curation or publication authority. */
export function externalFalImportInventory(value: unknown) {
  const input = parseExternalFalImport(value);
  const plan = externalFalImportPlan(input);
  const family = isHappyWanExternalFalImport(input) ? 'happywan' : isKlingExternalFalImport(input) ? 'kling' : null;
  return { ...plan, verified: false, externalWrites: 0, currentCuration: null,
    engineId: input.engineId, mode: input.mode, endpoint: input.endpoint,
    promptAndSettings: input.providerInput,
    media: [{ role: 'original', assetId: input.videoAssetId, sha256: input.videoSha256 },
      ...(isKlingExternalFalImport(input) ? [
        { role: 'poster', ...input.media.poster }, { role: 'short-preview', ...input.media.preview },
      ] : [])],
    references: input.references,
    placements: family ? [
      { destination: `examples-${input.engineId}`, path: `/models/${input.engineId}`, admin: '/admin/playlists', status: 'pending-review' },
      { destination: `family-${family}`, path: `/examples/${family}`, admin: '/admin/playlists', status: 'pending-review' },
      { destination: 'selected-video-seo', path: null, admin: '/admin/video-seo', status: 'pending-review' },
    ] : [],
    prerequisites: ['real accepted provider journal', 'live GET completion and byte verification', 'owned media and admin checks',
      'reviewed apply plan and ready import runtime', 'complete visual/audio review', 'current admin curation revision and preview',
      'separate publication and selected SEO approval'],
  };
}
