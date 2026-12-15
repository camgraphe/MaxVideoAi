'use client';

import { Button } from '@/components/ui/Button';
import type { CurationDraft, CurationPreview } from '@/lib/admin/playlist-curation';

export function PlacementDraftActions({ dirty, busy, preview, openingError, mode, canPreview, needsAdoption,
  onModeChange, onCancel, onPreview, onSave, onReload }: {
  dirty: boolean;
  busy: boolean;
  preview: CurationPreview | null;
  openingError: string | null;
  mode: CurationDraft['mode'];
  canPreview: boolean;
  needsAdoption?: boolean;
  onModeChange: (mode: CurationDraft['mode']) => void;
  onCancel: () => void;
  onPreview: () => void;
  onSave: () => void;
  onReload?: () => void;
}) {
  const status = openingError ? 'Couverture incomplète' : preview && canPreview ? 'Aperçu prêt' : dirty ? 'Modifications en cours' : needsAdoption ? 'À prévisualiser' : 'Enregistré';
  return <div data-draft-actions className="placement-actions">
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <span data-draft-status className={`rounded-full px-2.5 py-1 text-xs font-semibold ${openingError ? 'bg-amber-100 text-amber-900' : preview ? 'bg-brand/10 text-brand' : dirty ? 'bg-amber-50 text-amber-900' : 'bg-surface-2 text-text-secondary'}`}>{status}</span>
      <label className="flex items-center gap-2 text-xs font-medium text-text-secondary">Ordre de la page
        <select aria-label="Ordre de la page" value={mode} disabled={busy} onChange={event => onModeChange(event.target.value as CurationDraft['mode'])}
          className="max-w-[230px] rounded-lg border border-border bg-surface px-2 py-2 text-xs text-text-primary">
          <option value="manual">Sélection manuelle</option>
          <option value="hybrid">Compléter automatiquement</option>
        </select>
      </label>
    </div>
    <div className="flex flex-wrap gap-2">
      {onReload ? <Button size="sm" variant="ghost" disabled={busy} onClick={onReload}>Recharger</Button> : null}
      <Button size="sm" variant="outline" disabled={busy || !dirty} onClick={onCancel}>Tout annuler</Button>
      <Button size="sm" variant="outline" disabled={busy || Boolean(openingError) || !canPreview} onClick={onPreview}>Vérifier les changements</Button>
      <Button size="sm" disabled={busy || !preview || !canPreview} onClick={onSave}>Enregistrer</Button>
    </div>
  </div>;
}
