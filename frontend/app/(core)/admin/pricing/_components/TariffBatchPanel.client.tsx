'use client';
import { useState } from 'react';
import { AdminNotice } from '@/components/admin-system/feedback/AdminNotice';
import { AdminActionButton } from '@/components/admin-system/shell/AdminActionLink';
import { useTariffBatch } from '../_hooks/useTariffBatch';
import { TariffBatchReview } from './TariffBatchReview.client';
import { TARIFF_BATCH_MAX_CLASSES, type KlingTariffBatchModelId } from '@/server/pricing-admin/tariff-batches/contract';

const field = 'rounded-lg border border-border bg-surface p-2 text-sm text-text-primary';
export function TariffBatchPanel() {
  const controller = useTariffBatch();
  const [open, setOpen] = useState(false), [selected, setSelected] = useState<string[]>([]);
  const [modelId, setModelId] = useState<KlingTariffBatchModelId>('kling-v4');
  const [mode, setMode] = useState('all'), [resolution, setResolution] = useState('all');
  const [intent, setIntent] = useState<'create_missing' | 'replace_selected'>('create_missing');
  const [input, setInput] = useState('recipe'), [multiplier, setMultiplier] = useState('1.50');
  const [reason, setReason] = useState(''), [importText, setImportText] = useState(''), [parseError, setParseError] = useState<string | null>(null);
  const { operation, options, busy, pending } = controller;
  const modelClasses = options.classes.filter(row => row.selector.engineId === modelId);
  const visible = modelClasses.filter(row => (mode === 'all' || row.selector.mode === mode) && (resolution === 'all' || row.selector.resolution === resolution));
  const visibleSelection = [...new Set([...selected, ...visible.map(row => row.key)])];
  const locked = busy || pending;
  const edit = (action: () => void) => { if (locked) return; controller.reset(); setParseError(null); action(); };
  if (!options.enabled && !controller.recoveryId && !controller.error) return null;
  const preview = () => {
    setParseError(null);
    if (input === 'explicit') {
      try { void controller.preview(JSON.parse(importText)); } catch { setParseError('Le document JSON du lot est invalide.'); }
    } else void controller.preview({ schemaVersion: 1, modelId, intent, reason,
      pricing: { kind: 'list_multiplier', multiplier }, selections: modelClasses.filter(row => selected.includes(row.key)).map(row => ({ selector: row.selector })) });
  };
  return <div className="pc-batch">
    <details className="ar-info" open={open || Boolean(controller.recoveryId)} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer py-2 font-semibold">Changer plusieurs tarifs</summary>
      <div className="min-w-0 space-y-4 py-3">
        {(controller.error || parseError) && <AdminNotice tone="error">{parseError ?? controller.error}</AdminNotice>}
        {pending && <AdminNotice tone="warning">La confirmation est en attente. Consultez l’opération enregistrée ou vérifiez son résultat avant de démarrer un nouveau lot.</AdminNotice>}
        {operation && <p role="status" className="font-semibold">{controller.uncertain ? 'Résultat inconnu' : ({ previewed: 'Aperçu disponible', accepted: 'Résultat en attente', committed: 'Appliqué', not_applied: 'Non appliqué' }[operation.status])}</p>}
        {operation?.status === 'committed' && operation.refreshStatus === 'pending' && <AdminNotice tone="warning">
          {operation.refreshError ?? 'Les prix sont enregistrés. La mise à jour des pages publiques reste en attente.'}
          <AdminActionButton disabled={busy} onClick={() => void controller.refreshPages()}>Réessayer la mise à jour</AdminActionButton>
        </AdminNotice>}
        {operation?.failure && <AdminNotice tone="warning">{operation.failure}</AdminNotice>}
        {operation?.operationalWarnings?.map(warning => <AdminNotice key={warning} tone="warning">{warning}</AdminNotice>)}
        {controller.recoveryId && <div className="flex flex-wrap gap-2">
          <AdminActionButton disabled={busy} onClick={() => void controller.lookup()}>Vérifier l’état</AdminActionButton>
          {pending && <AdminActionButton disabled={busy} onClick={() => void controller.lookup(undefined, true)}>Vérifier le résultat</AdminActionButton>}
          {!pending && <AdminActionButton disabled={busy} onClick={() => { controller.reset(); setSelected([]); }}>Nouveau lot</AdminActionButton>}
        </div>}
        {options.enabled && !pending && (!operation || (operation.status === 'previewed' && operation.plan.intent !== 'rollback')) && <fieldset disabled={locked} className="min-w-0 space-y-4">
          <legend className="font-semibold">Prix clients · USD</legend>
          <div className="flex flex-wrap gap-3">
            <label className="flex flex-col gap-1 text-sm">Saisie des prix<select aria-label="Saisie des prix" className={field} value={input} onChange={e => edit(() => setInput(e.target.value))}><option value="recipe">Appliquer un coefficient au catalogue LIST</option><option value="explicit">Importer les prix en JSON</option></select></label>
            {input === 'recipe' && <><label className="flex flex-col gap-1 text-sm">Modèle du lot<select aria-label="Modèle du lot" className={field} value={modelId} onChange={e => edit(() => {
              const next = e.target.value as KlingTariffBatchModelId;
              setModelId(next); setSelected([]); setMode('all'); setResolution('all'); setMultiplier(next === 'kling-v4-flash' ? '1.30' : '1.50');
            })}><option value="kling-v4">Kling 4</option><option value="kling-v4-flash">Kling 4.0 Flash</option></select></label>
              <label className="flex flex-col gap-1 text-sm">Action<select aria-label="Action" className={field} value={intent} onChange={e => edit(() => setIntent(e.target.value as typeof intent))}><option value="create_missing">Créer les prix manquants et conserver les prix conformes</option><option value="replace_selected">Remplacer les prix sélectionnés</option></select></label>
              <label className="flex flex-col gap-1 text-sm">Coefficient LIST<input className={`${field} w-28`} value={multiplier} inputMode="decimal" onChange={e => edit(() => setMultiplier(e.target.value))} /></label></>}
          </div>
          {input === 'explicit' && <p className="text-sm text-text-secondary">Importez jusqu’à 226 variantes d’un même modèle. Seedance 2.5 et 2.5 Flash acceptent des prix fixes ou proportionnels à la durée de la vidéo fournie. GPT Image 2.6 Flare et Sunburst exigent des prix fixes ou unitaires vérifiés. Le coût des entrées reste incomplet pour ces deux modèles.</p>}
          {input === 'explicit' ? <label className="block text-sm">Document JSON du lot<textarea className={`${field} mt-1 min-h-40 w-full font-mono`} value={importText} onChange={e => edit(() => setImportText(e.target.value))} placeholder={'{"schemaVersion":1,"modelId":"kling-v4","intent":"replace_selected","reason":"Reviewed prices","pricing":{"kind":"explicit"},"selections":[{"selector":{...},"price":{"kind":"fixed","customerCents":118}}]}'} /></label> : <>
            <p className="text-sm text-text-secondary">Le coefficient produit des prix fixes ou proportionnels, arrondis au centime supérieur. Le coût de référence provient du catalogue LIST. Le coût facturé peut différer.</p>
            <label className="block text-sm">Motif du changement<input className={`${field} mt-1 w-full`} value={reason} maxLength={500} onChange={e => edit(() => setReason(e.target.value))} /></label>
            <div className="flex flex-wrap gap-2"><label className="text-sm">Mode<select aria-label="Mode" className={`${field} ml-2`} value={mode} onChange={e => edit(() => setMode(e.target.value))}>{['all', ...new Set(modelClasses.map(row => row.selector.mode))].map(value => <option key={value}>{value}</option>)}</select></label>
              <label className="text-sm">Résolution<select aria-label="Résolution" className={`${field} ml-2`} value={resolution} onChange={e => edit(() => setResolution(e.target.value))}>{['all', ...new Set(modelClasses.map(row => row.selector.resolution))].map(value => <option key={value}>{value}</option>)}</select></label></div>
            <div className="flex flex-wrap gap-2">
              <AdminActionButton disabled={!modelClasses.length || modelClasses.length > TARIFF_BATCH_MAX_CLASSES}
                onClick={() => edit(() => setSelected(modelClasses.map(row => row.key)))}>
                Cocher les {modelClasses.length} variantes
              </AdminActionButton>
              <AdminActionButton disabled={!visible.length || visibleSelection.length > TARIFF_BATCH_MAX_CLASSES}
                onClick={() => edit(() => setSelected(visibleSelection))}>Cocher les variantes visibles</AdminActionButton>
              <AdminActionButton onClick={() => edit(() => setSelected([]))}>Tout décocher</AdminActionButton>
              <span className="self-center text-sm">{selected.length} sélectionnées · maximum {TARIFF_BATCH_MAX_CLASSES} par lot</span>
            </div>
            <div className="grid max-h-56 gap-1 overflow-y-auto rounded-lg border border-border p-2 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map(row => {
                const checked = selected.includes(row.key);
                return <label key={row.key} className="flex items-start gap-2 rounded p-1 text-xs">
                  <input type="checkbox" checked={checked} disabled={!checked && selected.length >= TARIFF_BATCH_MAX_CLASSES}
                    onChange={event => edit(() => setSelected(event.target.checked ? [...selected, row.key] : selected.filter(key => key !== row.key)))} />
                  {row.selector.mode} · {row.selector.resolution} · {row.selector.durationSec}s · {row.selector.billingInputType === 'video_input' ? 'avec vidéo' : 'sans vidéo'}
                </label>;
              })}
            </div>
          </>}
          <AdminActionButton disabled={locked || (input === 'recipe' ? !selected.length || reason.trim().length < 3 : !importText.trim())} onClick={preview}>Prévisualiser le lot</AdminActionButton>
        </fieldset>}
        {operation && <TariffBatchReview operation={operation} />}
        {operation?.status === 'previewed' && !pending && <div className="space-y-2">
          {controller.expired && <AdminNotice tone="warning">L’aperçu a expiré. Préparez un nouvel aperçu avant de confirmer.</AdminNotice>}
          <AdminActionButton disabled={busy || controller.expired || Boolean(operation.plan.counts.conflict) || !options.enabled} onClick={() => void controller.confirm()}>Confirmer le lot</AdminActionButton>
          <p className="text-xs text-text-secondary">La confirmation applique tout le lot en une fois. Si une version change ou qu’un conflit survient, il faudra générer un nouvel aperçu.</p>
        </div>}
        {operation?.status === 'committed' && operation.receipt?.changes.some(c => c.before) && <AdminActionButton disabled={locked || !options.enabled} onClick={() => void controller.preview({
          schemaVersion: 1, modelId: operation.plan.modelId, intent: 'rollback', reason: `Rétablir les prix antérieurs au lot ${operation.id}`,
          sourceOperationId: operation.id, selectors: operation.receipt!.changes.filter(c => c.before).map(c => c.after.selector),
        })}>Prévisualiser le retour</AdminActionButton>}
        <details><summary className="cursor-pointer text-sm">Opérations récentes</summary><p className="my-2 text-xs text-text-secondary">Vos 50 dernières opérations. Ouvrez un lot appliqué pour consulter le justificatif et préparer un retour. Les créations actives restent en place.</p>
          <ul className="space-y-2">{options.operations.map(item => <li key={item.id}><button type="button" className="break-all text-left text-sm underline" disabled={locked} onClick={() => void controller.lookup(item.id)}>{item.createdAt} · {item.status} · {item.plan.reason}</button></li>)}</ul></details>
      </div>
    </details>
  </div>;
}
