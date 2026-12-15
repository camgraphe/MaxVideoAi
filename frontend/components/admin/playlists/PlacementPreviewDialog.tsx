'use client';

import Image from 'next/image';
import { useAccessibleModal } from '@/components/ui/useAccessibleModal';
import type { CurationPreview } from '@/lib/admin/playlist-curation';

function previewWarning(message: string, removed: number) {
  if (message.startsWith('The public page will be empty.'))
    return 'La page publique sera vide. Ajoute des vidéos avant d’enregistrer si tu souhaites conserver une sélection.';
  if (message.startsWith('This change removes '))
    return `Cette modification retire ${removed} vidéos de la page publique. Vérifie ton choix avant d’enregistrer.`;
  if (message.startsWith('Model pages read up to 200'))
    return 'Les pages de modèles examinent les 200 premières vidéos avant filtrage. En prenant la main sur la sélection, tu désactives les ajouts automatiques de vidéos recommandées.';
  if (message.startsWith('Inherited sources listed below'))
    return 'Ta sélection remplace les sources automatiques indiquées ci-dessous.';
  return message;
}

export function PlacementPreviewDialog({ preview, onClose, onSave, busy }: {
  preview: CurationPreview;
  onClose: () => void;
  busy?: boolean;
  onSave?: () => void;
}) {
  const { dialogRef, onDialogKeyDown } = useAccessibleModal<HTMLElement>({ onClose });
  const effective = preview.effective;
  const firstPageIds = effective?.firstPageIds ?? preview.items.slice(0, 24).map(item => item.id);
  return <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 sm:items-center sm:p-4">
    <button type="button" className="absolute inset-0" aria-label="Fermer l’aperçu" onClick={onClose} />
    <section ref={dialogRef} onKeyDown={onDialogKeyDown} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Aperçu de la page"
      className="relative z-10 flex max-h-[100dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-surface shadow-2xl outline-none sm:max-h-[90vh] sm:rounded-2xl">
      <header className="flex items-start justify-between gap-3 border-b border-border p-4 sm:p-5">
        <div><p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Vérification avant enregistrement</p>
          <h3 className="mt-1 text-xl font-semibold text-text-primary">Aperçu de la page · {effective?.total ?? preview.items.length} vidéos</h3></div>
        <button type="button" data-modal-initial-focus="true" onClick={onClose} className="rounded-lg border border-border px-3 py-2 text-xs font-semibold hover:bg-surface-2">Fermer l’aperçu</button>
      </header>
      <div className="min-h-0 overflow-y-auto p-4 sm:p-5">
        {effective ? <>
          <div className="grid grid-cols-2 gap-3 rounded-xl bg-surface-2 p-4 text-sm">
            <div><span className="block text-xs text-text-secondary">Actuellement</span><strong className="text-2xl tabular-nums">{effective.currentTotal}</strong></div>
            <div><span className="block text-xs text-text-secondary">Après enregistrement</span><strong className="text-2xl tabular-nums">{effective.total}</strong></div>
            <p className="col-span-2 text-xs text-text-secondary">Actuellement {effective.currentTotal} vidéos → après enregistrement {effective.total} vidéos. {effective.addedCount} ajoutées · {effective.removedCount} retirées.</p>
          </div>
          {effective.removedCount > 0 ? <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-medium text-amber-900">{effective.removedCount} vidéos seront retirées. Vérifie la première page ci-dessous.</p> : null}
          {effective.warnings.map(warning => <p key={warning} className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{previewWarning(warning, effective.removedCount)}</p>)}
          {effective.suppressedSourceSlugs.length ? <p className="mt-3 text-xs text-text-secondary">Autres sources désactivées · {effective.suppressedSourceSlugs.join(', ')}</p> : null}
          {effective.openingFormats.length ? <p className="mt-1 text-xs text-text-secondary">Formats de couverture · {effective.openingFormats.map(format => format ?? 'Inconnu').join(' · ')}</p> : null}
        </> : null}
        <h4 className="mb-2 mt-5 text-sm font-semibold">Première page · jusqu’à 24 vidéos</h4>
        <ol className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          {firstPageIds.map((id, index) => {
            const item = preview.items.find(media => media.id === id);
            return <li key={id} className="min-w-0">
              <div className="relative mb-1 aspect-video overflow-hidden rounded-lg bg-surface-2">
                {item?.thumbUrl ? <Image fill src={item.thumbUrl} alt="" unoptimized className="object-contain" sizes="160px" /> : null}
                <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-white">{index + 1}.</span>
              </div>
              {' '}<span className="block truncate"  title={item?.prompt}>{item?.prompt || id}</span>
            </li>;
          })}
        </ol>
      </div>
      <footer className="flex flex-wrap justify-end gap-2 border-t border-border bg-surface p-4">
        <button type="button" onClick={onClose} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-surface-2">Continuer les modifications</button>
        {onSave ? <button type="button" disabled={busy} onClick={onSave} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand/90">Enregistrer la sélection</button> : null}
      </footer>
    </section>
  </div>;
}
