import { readEffectiveModelPageGallery } from './curation-model-preview';
import { getFalEngineBySlug } from '@/config/falEngines';
import { listRuntimeModels, type RuntimeModelEntry } from '@/config/model-runtime';
import { query } from '@/lib/db';
import { isDiscoverableExampleEngine } from '@/lib/examples/discovery';
import { getExampleFamilyIds, getExampleFamilyLabel, getExampleFamilyModelSlugs } from '@/lib/model-families';
import { STARTER_MEDIA_SLUGS } from '@/lib/starter-media';
import { listStarterMedia } from '../starter-media';
import { listCatalogPage } from '../videos-catalog-page';
import { readCurationConfigurations } from './curation-service';
import { curationSchemaAvailable, getCurationAliases } from './curation-store';
import { isInactiveHistoricalCoreSlug } from './destination-protection';
import { getExamplesHubPlaylistSlug, getStarterPlaylistSlug, getFamilyPlaylistSlug, getModelPlaylistSlug, getFamilyFeedSourceSlugs } from './slugs';
import type { PlaylistDestination, PlaylistRecord } from './types';

type DestinationSpec = Pick<PlaylistDestination, 'id' | 'kind' | 'slug' | 'label' | 'path' | 'familyId' | 'modelSlug' | 'sourceSlugs'>;

function destinationSpecs(models: readonly RuntimeModelEntry[] = listRuntimeModels()): DestinationSpec[] {
  const hub = getExamplesHubPlaylistSlug();
  const starter = getStarterPlaylistSlug();
  const families = getExampleFamilyIds();
  // Admin preparation must precede public asset readiness; keep the public ordering where available.
  const modelSlugs = (familyId: string) => [...new Set([
    ...getExampleFamilyModelSlugs(familyId),
    ...models.filter(model => model.family === familyId).map(model => model.slug),
  ])].filter(slug => isDiscoverableExampleEngine(slug, models));
  const spec = (id: string, kind: PlaylistDestination['kind'], slug: string, label: string, path: string): DestinationSpec =>
    ({ id, kind, slug, label, path, familyId: null, modelSlug: null, sourceSlugs: [slug] });
  return [
    { ...spec('examples', 'examples', hub, 'Examples', '/examples'), sourceSlugs: [...new Set([hub, ...families.flatMap(getFamilyFeedSourceSlugs)])] },
    spec('starter', 'starter', starter, 'Starter video', '/app?tab=starter'),
    ...families.flatMap(familyId => [
      { ...spec(`family:${familyId}`, 'family', getFamilyPlaylistSlug(familyId), getExampleFamilyLabel(familyId) ?? familyId, `/examples/${familyId}`), familyId, sourceSlugs: getFamilyFeedSourceSlugs(familyId) },
      ...modelSlugs(familyId).map(modelSlug => ({
        ...spec(`model:${modelSlug}`, 'model', getModelPlaylistSlug(modelSlug), getFalEngineBySlug(modelSlug)?.marketingName ?? modelSlug, `/models/${modelSlug}`), familyId, modelSlug,
      })),
    ]),
    ...Object.entries(STARTER_MEDIA_SLUGS).map(([surface, slug]) => spec(`starter:${surface}`, surface as 'image' | 'audio', slug, `Starter ${surface}`, `/app/${surface}`)),
  ];
}

/** Effective counts are keyed by runtime slug, never by the playlist display name. */
export function buildPlaylistDestinations(
  playlists: readonly PlaylistRecord[], effectiveCounts: ReadonlyMap<string, number>,
  models: readonly RuntimeModelEntry[] = listRuntimeModels(),
): PlaylistDestination[] {
  const bySlug = new Map(playlists.map(playlist => [playlist.slug, playlist]));
  const connected = new Set<string>();
  const destinations: PlaylistDestination[] = destinationSpecs(models).map(spec => {
    const playlist = bySlug.get(spec.slug);
    if (playlist) connected.add(playlist.id);
    const publicCount = effectiveCounts.get(spec.slug) ?? (playlist?.isPublic ? playlist.siteVisibleCount : 0);
    return {
      ...spec, playlistId: playlist?.id ?? null,
      itemCount: playlist?.itemCount ?? 0,
      publicCount,
      status: playlist ? 'connected' : 'missing', editable: Boolean(playlist),
      warning: playlist ? (playlist.isPublic ? null : 'Cette collection est privée.') : spec.kind === 'image' || spec.kind === 'audio'
        ? 'L’application présente les exemples intégrés. Une sélection vide conserve ces exemples.'
        : spec.kind === 'model'
        ? `La page affiche ${publicCount} vidéos publiques issues de ses sélections éditoriales. Crée la collection « ${spec.slug} » pour modifier cette page.`
        : `Aucune collection connectée. Vérifie la configuration ou crée « ${spec.slug} » depuis la gestion des collections.`,
    };
  });
  for (const playlist of playlists) {
    if (connected.has(playlist.id)) continue;
    const historical = isInactiveHistoricalCoreSlug(playlist.slug);
    destinations.push({
      id: `playlist:${playlist.id}`, kind: 'maintenance', slug: playlist.slug, playlistId: playlist.id,
      label: playlist.name, path: null, familyId: null, modelSlug: null,
      itemCount: playlist.itemCount, publicCount: playlist.isPublic ? playlist.siteVisibleCount : 0,
      sourceSlugs: [playlist.slug], status: historical ? 'historical' : 'unconnected', editable: !historical,
      warning: historical ? 'Cette ancienne collection doit être reliée à une page active avant modification.' : 'Cette collection n’alimente aucune page publique.',
    });
  }
  return destinations;
}

/** Match visible model cards; at most four model projections run concurrently.
 * Each reads at most 200 playlist videos plus the finite authored featured/preferred IDs.
 */
async function loadModelCounts(specs: DestinationSpec[]): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (!process.env.DATABASE_URL) return counts;
  const curationAvailable = await curationSchemaAvailable();
  for (let offset = 0; offset < specs.length; offset += 4) {
    await Promise.all(specs.slice(offset, offset + 4).map(async spec => {
      const cards = await readEffectiveModelPageGallery({ slug: spec.slug, curationAvailable }, { query });
      counts.set(spec.slug, cards.length);
    }));
  }
  return counts;
}

export async function loadPlaylistDestinations(playlists: readonly PlaylistRecord[]): Promise<PlaylistDestination[]> {
  const specs = destinationSpecs();
  const counts = await loadModelCounts(specs.filter(spec => spec.kind === 'model'));
  const catalogSpecs = specs.filter(spec => spec.kind === 'examples' || spec.kind === 'family');
  // Bound concurrent one-card catalog reads; totals retain the public reader's precedence and deduplication.
  for (let offset = 0; offset < catalogSpecs.length; offset += 4) {
    await Promise.all(catalogSpecs.slice(offset, offset + 4).map(async spec => {
      const page = await listCatalogPage({ familyId: spec.familyId ?? undefined, sort: 'playlist', limit: 1, offset: 0 });
      counts.set(spec.slug, page.total);
    }));
  }
  for (const spec of specs.filter(spec => spec.kind === 'model')) if (!counts.has(spec.slug)) counts.set(spec.slug, 0);
  // Match the exact public limit, compatibility checks and built-in fallback.
  const [configurations, images, audios] = await Promise.all([
    readCurationConfigurations(catalogSpecs.map(spec => spec.slug)),
    listStarterMedia('image'),
    listStarterMedia('audio'),
  ]);
  counts.set(STARTER_MEDIA_SLUGS.image, images.length);
  counts.set(STARTER_MEDIA_SLUGS.audio, audios.length);
  return buildPlaylistDestinations(playlists, counts).map(entry => {
    const supportsCuration = entry.editable && ['examples', 'model', 'family'].includes(entry.kind)
      && getCurationAliases(entry.slug) !== null;
    const destination = { ...entry, supportsCuration };
    if (configurations.has(destination.slug)) return { ...destination, sourceSlugs: [destination.slug] };
    if (destination.kind !== 'examples') return destination;
    return { ...destination, sourceSlugs: destination.sourceSlugs.filter(slug => {
      const model = specs.find(spec => spec.kind === 'model' && spec.slug === slug);
      return !model?.familyId || !configurations.has(getFamilyPlaylistSlug(model.familyId));
    }) };
  });
}

/** Only names and edit modes are needed in the media and moderation selectors.
 * Avoid the counts, example hydration and full source chains used by the editor. */
export async function listPlacementTargets() {
  const [rows, canCurate] = await Promise.all([
    query<{ id: string; slug: string; name: string; is_public: boolean }>('SELECT id, slug, name, is_public FROM playlists ORDER BY slug'),
    curationSchemaAvailable(),
  ]);
  const specs = new Map(destinationSpecs().map(page => [page.slug, page]));
  return rows.flatMap(row => {
    if (isInactiveHistoricalCoreSlug(row.slug)) return [];
    const spec = specs.get(row.slug);
    const kind = spec?.kind ?? 'maintenance';
    if ((kind === 'image' || kind === 'audio') && !row.is_public) return [];
    return [{
      id: spec?.id ?? `playlist:${row.id}`, slug: row.slug, playlistId: row.id, kind, editable: true,
      label: spec?.label ?? row.name, path: spec?.path ?? null,
      supportsCuration: canCurate && ['examples', 'model', 'family'].includes(kind) && getCurationAliases(row.slug) !== null,
    }];
  });
}
