'use client';

import type { FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { PlaylistCreateForm } from '@/components/admin/playlists/PlaylistCreateForm';
import { slugify } from '@/components/admin/playlists/playlist-helpers';

type PlaylistsManagerToolbarProps = {
  createDescription: string;
  createName: string;
  createSlug: string;
  draftCount: number;
  embedded: boolean;
  enableCuration?: boolean;
  isPending: boolean;
  missingFamilyCount: number;
  missingModelCount: number;
  onCreateDescriptionChange: (value: string) => void;
  onCreateNameChange: (value: string) => void;
  onCreateSlugChange: (value: string) => void;
  onCreateSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCreateMissingFamilyPlaylists: () => void;
  onCreateMissingModelPlaylists: () => void;
  onSeedAllFamilyPlaylists: () => void;
  onSeedAllModelPlaylists: () => void;
  onToggleCreateForm: () => void;
  onToggleDraftCollections: () => void;
  showCreateForm: boolean;
  showDraftCollections: boolean;
};

export function PlaylistsManagerToolbar({
  createDescription,
  createName,
  createSlug,
  draftCount,
  embedded,
  enableCuration = false,
  isPending,
  missingFamilyCount,
  missingModelCount,
  onCreateDescriptionChange,
  onCreateNameChange,
  onCreateSlugChange,
  onCreateSubmit,
  onCreateMissingFamilyPlaylists,
  onCreateMissingModelPlaylists,
  onSeedAllFamilyPlaylists,
  onSeedAllModelPlaylists,
  onToggleCreateForm,
  onToggleDraftCollections,
  showCreateForm,
  showDraftCollections,
}: PlaylistsManagerToolbarProps) {
  return (
    <>
      <details id="playlist-maintenance" className="border-b border-border pb-3">
        <summary className="cursor-pointer text-xs font-medium text-text-secondary">Gestion des collections</summary>
        <header className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          {!embedded ? (
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-micro text-text-muted">Admin</p>
              <h1 className="text-3xl font-semibold text-text-primary">Organisation des collections</h1>
              <p className="max-w-3xl text-sm text-text-secondary">
                La galerie principale utilise <code>examples</code>, la sélection des invités utilise <code>welcome</code>.
                Tu peux reprendre l’ordre public d’une famille pour commencer.
              </p>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button disabled={isPending} type="button" variant="outline" size="sm" onClick={onToggleDraftCollections}>
              {showDraftCollections ? 'Masquer les brouillons et les collections vides' : `Brouillons et collections vides (${draftCount})`}
            </Button>
            <Button
              disabled={isPending}
              type="button"
              variant="outline"
              size="sm"
              onClick={onCreateMissingFamilyPlaylists}
            >
              {missingFamilyCount > 0
                ? `Créer les familles manquantes (${missingFamilyCount})`
                : 'Synchroniser les familles'}
            </Button>
            <Button
              disabled={isPending}
              type="button"
              variant="outline"
              size="sm"
              onClick={onCreateMissingModelPlaylists}
            >
              {missingModelCount > 0 ? `Créer les collections de modèles manquantes (${missingModelCount})` : 'Synchroniser les modèles'}
            </Button>
            {!enableCuration ? (
              <>
                <Button
                  disabled={isPending}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onSeedAllFamilyPlaylists}
                >
                  Reprendre l’ordre public de toutes les familles
                </Button>
                <Button
                  disabled={isPending}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onSeedAllModelPlaylists}
                >
                  Reprendre l’ordre public de tous les modèles
                </Button>
              </>
            ) : null}
            <Button disabled={isPending} type="button" size="sm" onClick={onToggleCreateForm}>
              {showCreateForm ? 'Fermer le formulaire' : '+ Nouvelle collection'}
            </Button>
          </div>
        </header>
      {showCreateForm ? (
        <PlaylistCreateForm
          createDescription={createDescription}
          createName={createName}
          createSlug={createSlug}
          isPending={isPending}
          onCancel={onToggleCreateForm}
          onDescriptionChange={onCreateDescriptionChange}
          onNameChange={(nextName) => {
            onCreateNameChange(nextName);
            if (!createSlug.trim() || createSlug === slugify(createName)) {
              onCreateSlugChange(slugify(nextName));
            }
          }}
          onSlugChange={(value) => onCreateSlugChange(slugify(value))}
          onSubmit={onCreateSubmit}
        />
      ) : null}
      </details>
    </>
  );
}
