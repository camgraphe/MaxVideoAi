import { Button } from '@/components/ui/Button';
import { StatusPill } from '@/components/admin/playlists/PlaylistStatusPill';
import {
  buildHelperFallbackLabel,
  formatDate,
  getSurfaceRoleLabel,
  getSurfaceRoleTone,
  getSurfaceStatusLabel,
  getSurfaceStatusTone,
  getUsageLabel,
  slugify,
} from '@/components/admin/playlists/playlist-helpers';
import type { EditablePlaylist } from '@/components/admin/playlists/playlist-types';

type PlaylistDetailsPanelProps = {
  isPending: boolean;
  onDeletePlaylist: (playlistId: string) => void;
  onFieldChange: (playlistId: string, field: 'name' | 'slug' | 'description', value: string) => void;
  onSavePlaylist: (playlistId: string) => void;
  onSeedFamilyPlaylist: (familyId: string) => void;
  playlist: EditablePlaylist;
};

export function PlaylistDetailsPanel({
  isPending,
  onDeletePlaylist,
  onFieldChange,
  onSavePlaylist,
  onSeedFamilyPlaylist,
  playlist,
}: PlaylistDetailsPanelProps) {
  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-text-primary">{playlist.name}</h2>
            <StatusPill tone={getSurfaceRoleTone(playlist.surfaceRole)}>
              {getSurfaceRoleLabel(playlist.surfaceRole)}
            </StatusPill>
            <StatusPill tone={getSurfaceStatusTone(playlist.surfaceStatus)}>
              {getSurfaceStatusLabel(playlist.surfaceStatus)}
            </StatusPill>
            {playlist.isLocked ? <StatusPill tone="neutral">Détails protégés</StatusPill> : null}
          </div>
          <p className="text-sm text-text-secondary">
            {playlist.surfaceRole === 'family'
              ? 'Les premières places sont réservées à ta sélection. Les modèles et la galerie principale complètent la page.'
              : playlist.isLocked
                ? 'Cette collection est reliée au site. Tu peux modifier sa sélection et son ordre.'
                : 'Nom, identifiant et description'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {playlist.surfaceRole === 'family' ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onSeedFamilyPlaylist(playlist.familyId ?? playlist.slug.replace(/^family-/, ''))}
              disabled={isPending}
            >
              Reprendre l’ordre public
            </Button>
          ) : null}
          {!playlist.isLocked ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onDeletePlaylist(playlist.id)}
                disabled={isPending}
              >
                Supprimer la collection
              </Button>
              <Button type="button" size="sm" onClick={() => onSavePlaylist(playlist.id)} disabled={!playlist.dirty || isPending}>
                Enregistrer les détails
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="text-sm">
          <span className="text-xs font-semibold uppercase tracking-micro text-text-muted">Nom</span>
          <input
            type="text"
            value={playlist.name}
            onChange={(event) => onFieldChange(playlist.id, 'name', event.target.value)}
            disabled={playlist.isLocked}
            className="mt-1 w-full rounded-input border border-border px-3 py-2 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:bg-surface-2 disabled:text-text-muted"
          />
        </label>
        <label className="text-sm">
          <span className="text-xs font-semibold uppercase tracking-micro text-text-muted">Identifiant</span>
          <input
            type="text"
            value={playlist.slug}
            onChange={(event) => onFieldChange(playlist.id, 'slug', slugify(event.target.value))}
            disabled={playlist.isLocked}
            className="mt-1 w-full rounded-input border border-border px-3 py-2 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:bg-surface-2 disabled:text-text-muted"
          />
        </label>
      </div>

      <label className="mt-4 block text-sm">
        <span className="text-xs font-semibold uppercase tracking-micro text-text-muted">Description</span>
        <textarea
          value={playlist.description ?? ''}
          onChange={(event) => onFieldChange(playlist.id, 'description', event.target.value)}
          disabled={playlist.isLocked}
          rows={3}
          className="mt-1 w-full rounded-input border border-border px-3 py-2 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:bg-surface-2 disabled:text-text-muted"
        />
      </label>

      <div className="mt-5 grid gap-3 md:grid-cols-3">
        <div className="rounded-card border border-hairline bg-bg px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-micro text-text-muted">Éléments</p>
          <p className="mt-2 text-lg font-semibold text-text-primary">{playlist.itemCount}</p>
        </div>
        <div className="rounded-card border border-hairline bg-bg px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-micro text-text-muted">Sur le site</p>
          <p className="mt-2 text-lg font-semibold text-text-primary">{playlist.siteVisibleCount}</p>
        </div>
        <div className="rounded-card border border-hairline bg-bg px-4 py-3">
          <p className="text-xs font-semibold uppercase tracking-micro text-text-muted">Dernier ajout</p>
          <p className="mt-2 text-sm font-semibold text-text-primary">{formatDate(playlist.lastAddedAt)}</p>
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <div className="rounded-card border border-hairline bg-bg px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-micro text-text-muted">Utilisation</p>
          <p className="mt-2 text-sm text-text-secondary">
            {playlist.helperText ?? 'Aucun usage indiqué.'}
          </p>
          {playlist.drivesRoute ? (
            <div className="mt-3">
              <StatusPill tone="neutral">{playlist.drivesRoute}</StatusPill>
            </div>
          ) : null}
        </div>
        <div className="rounded-card border border-hairline bg-bg px-4 py-4">
          <p className="text-xs font-semibold uppercase tracking-micro text-text-muted">Sélections complémentaires</p>
          {playlist.fallbackModelSlugs.length ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {playlist.fallbackModelSlugs.map((modelSlug) => (
                <StatusPill key={modelSlug} tone="neutral">
                  {buildHelperFallbackLabel(modelSlug)}
                </StatusPill>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-text-secondary">Aucun complément automatique.</p>
          )}
        </div>
      </div>

      {playlist.usageTargets.length ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {playlist.usageTargets.map((target) => (
            <StatusPill key={target} tone="neutral">
              {getUsageLabel(target)}
            </StatusPill>
          ))}
        </div>
      ) : null}
    </section>
  );
}
