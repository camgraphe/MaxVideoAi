'use client';

import { X } from 'lucide-react';
import { useAccessibleModal } from '@/components/ui/useAccessibleModal';
import type { CurationPreview, EffectiveCurationPreview } from '@/lib/admin/playlist-curation';
import { PlacementFirstPage } from './PlacementFirstPage';

function previewWarning(message: string) {
  if (message.startsWith('The public page will be empty.'))
    return 'La page publique sera vide. Ajoute des vidéos avant d’enregistrer si tu souhaites conserver une sélection.';
  if (message.startsWith('Model pages read up to 200'))
    return 'Les pages de modèles examinent les 200 premières vidéos avant filtrage. En prenant la main sur la sélection, tu désactives les ajouts automatiques de vidéos recommandées.';
  return message;
}

function changes({ currentTotal, total, addedCount, removedCount }: EffectiveCurationPreview) {
  if (!addedCount && !removedCount) return 'Aucune vidéo ajoutée ou retirée.';
  const delta = [
    addedCount ? `${addedCount} ajoutée${addedCount > 1 ? 's' : ''}` : '',
    removedCount ? `${removedCount} retirée${removedCount > 1 ? 's' : ''}` : '',
  ].filter(Boolean).join(' · ');
  return `Actuellement ${currentTotal} vidéo${currentTotal === 1 ? '' : 's'} → après enregistrement ${total} vidéo${total === 1 ? '' : 's'}. ${delta}.`;
}

export function PlacementPreviewDialog({ preview, onClose, onSave, busy }: {
  preview: CurationPreview;
  onClose: () => void;
  busy?: boolean;
  onSave?: () => void;
}) {
  const { dialogRef, onDialogKeyDown } = useAccessibleModal<HTMLElement>({ onClose });
  const effective = preview.effective;
  const total = effective?.total ?? preview.items.length;
  const warnings = effective?.warnings.filter(message =>
    !message.startsWith('This change removes ') && !message.startsWith('Inherited sources listed below'));
  return <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 sm:items-center sm:p-4">
    <button type="button" className="absolute inset-0" aria-hidden="true" tabIndex={-1} onClick={onClose} />
    <section ref={dialogRef} onKeyDown={onDialogKeyDown} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Aperçu de la page"
      className="relative z-10 flex max-h-[100dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-surface shadow-2xl outline-none sm:max-h-[90vh] sm:rounded-2xl">
      <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
        <h3 className="text-base font-semibold text-text-primary sm:text-lg">Aperçu de la page · {total} vidéo{total === 1 ? '' : 's'}</h3>
        <button type="button" data-modal-initial-focus="true" onClick={onClose} aria-label="Fermer l’aperçu"
          className="ad-icon shrink-0"><X size={18}/></button>
      </header>
      <div className="min-h-0 overflow-y-auto p-4 sm:px-5">
        {effective ? <>
          <p className={effective.removedCount ? 'text-sm font-semibold text-warning' : 'text-sm text-text-secondary'}>
            {changes(effective)}
          </p>
          {effective.removedCount > 0 && <p className="mt-1 text-xs text-warning">Vérifie les retraits avant d’enregistrer.</p>}
          {warnings?.map(warning => <p key={warning} className="mt-2 text-sm text-warning">{previewWarning(warning)}</p>)}
          {effective.suppressedSourceSlugs.length ? <p className="mt-2 break-words text-xs text-warning">
            Autres sources désactivées · {effective.suppressedSourceSlugs.join(', ')}
          </p> : null}
          {effective.openingFormats.length ? <p className="mt-1 text-xs text-text-secondary">Formats de couverture · {effective.openingFormats.map(format => format ?? 'Inconnu').join(' · ')}</p> : null}
        </> : null}
        <PlacementFirstPage preview={preview}/>
      </div>
      <footer className="flex flex-wrap justify-end gap-2 border-t border-border bg-surface px-4 py-3 sm:px-5">
        <button type="button" onClick={onClose} className="ad-button">Retour</button>
        {onSave ? <button type="button" className="ad-button" data-primary disabled={busy} onClick={onSave}>Enregistrer la sélection</button> : null}
      </footer>
    </section>
  </div>;
}
