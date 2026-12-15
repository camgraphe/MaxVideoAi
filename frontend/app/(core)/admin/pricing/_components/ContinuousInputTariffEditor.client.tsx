'use client';

import { useState } from 'react';
import { isHappyWanEngineId } from '@/lib/happywan';
import { AdminActionButton } from '@/components/admin-system/shell/AdminActionLink';
import type { CustomerTariffEditor } from '../_hooks/useCustomerTariffEditor';
import type { CustomerTariffChangeProposal } from '@/server/pricing-admin/customer-tariff-contract';
import { decisionUsd } from '../_lib/pricing-decision';
import { SeedanceInputTariffEditor } from './SeedanceInputTariffEditor.client';

export function ContinuousInputTariffEditor({ editor, disabled, inputSeconds, outputSeconds }: {
  editor: CustomerTariffEditor; disabled: boolean; inputSeconds: number; outputSeconds: number;
}) {
  const tariff = editor.exact?.continuousInputTariff;
  const [v4Rate,setV4Rate]=useState(tariff?.klingV4Billable && tariff.price ? String(tariff.inputCentsPerSecond/100) : '');
  const [output, setOutput] = useState(String(Number(((tariff?.outputCentsPerSecond ?? (tariff?.outputCents ?? 0) / outputSeconds) / 100).toFixed(9))));
  const [source, setSource] = useState(String(Number(((tariff?.inputCentsPerSecond ?? 0) / 100 * (tariff?.kind === 'tokens' ? 1000 : 1)).toFixed(9))));
  if (!tariff || !editor.exact) return null;
  if (tariff.seedanceMinimum) return <SeedanceInputTariffEditor editor={editor} disabled={disabled}
    inputSeconds={inputSeconds} outputSeconds={outputSeconds} />;
  const audio = tariff.kind === 'audio';
  const omni = editor.exact.modelId === 'gemini-omni-flash';
  const happyWan = isHappyWanEngineId(editor.exact.modelId);
  const variableOutput = happyWan || omni;
  const sourcePriced = tariff.maxInputSeconds > 0;
  const locked = disabled || editor.busy || editor.loading || !editor.editable;
  const outputCents = audio ? 0 : output.trim() ? Math.round(Number(output) * outputSeconds * 100) : NaN;
  const inputCentsPerSecond = !sourcePriced ? 0 : source.trim() ? Number(source) * 100 : NaN;
  const outputCentsPerSecond = output.trim() ? Number(output) * 100 : NaN;
  const valid = (variableOutput ? Number.isFinite(outputCentsPerSecond) && outputCentsPerSecond >= 0 : Number.isSafeInteger(outputCents) && outputCents >= 0)
    && Number.isFinite(inputCentsPerSecond) && inputCentsPerSecond >= 0;
  const draftOutputCents = variableOutput ? outputCentsPerSecond * outputSeconds : outputCents;
  const preview = (price: Extract<CustomerTariffChangeProposal, { price: unknown }>['price']) =>
    void editor.requestPreview(undefined, { operation: tariff.prepared ? 'update' : 'create', scenarioId: editor.exact!.scenarioId,
      scope: 'continuous_input', price });
  const inputClass = 'mt-1 h-8 w-full rounded-md border border-[#cbb9ff] bg-surface px-2 text-sm tabular-nums text-text-primary';
  if(tariff.klingV4Billable) {
    // Shift the decimal before conversion so $0.141 stays exactly 14.1 cents.
    const enteredRate = v4Rate.trim() ? Number(v4Rate) : NaN;
    const [mantissa, exponent = '0'] = enteredRate.toString().split('e');
    const rate = Number(`${mantissa}e${Number(exponent) + 2}`);
    const validRate=Number.isFinite(rate)&&rate>0;
    const billable=Math.max(inputSeconds+outputSeconds,2*outputSeconds);
    return <div className="mt-2 space-y-2" aria-label="Tarif par seconde facturable Kling 4">
      <label className="block text-[10px] text-text-secondary">Prix client · USD par seconde facturable
        <input aria-label="Prix client Kling 4 par seconde facturable (USD)" type="number" min="0" step="any" value={v4Rate} disabled={locked}
          onInput={event=>{setV4Rate(event.currentTarget.value);editor.cancelPreview();}} className={inputClass}/>
      </label>
      <p className="text-xs">{billable} s facturables · total proposé <strong>{decisionUsd(validRate?Math.ceil(rate*billable-1e-9)/100:null)}</strong></p>
      <p className="text-[10px] text-text-secondary">La quantité est le maximum entre la durée totale entrée et sortie et le double de la sortie. Aucun tarif client suggéré. Vérifiez l’aperçu puis confirmez. L’exécution du modèle reste fermée.</p>
      <AdminActionButton type="button" size="sm" variant="primary" disabled={locked||!validRate}
        onClick={()=>preview({kind:'kling_v4_billable',customerCentsPerBillableSecond:rate})}>Prévisualiser le prix par seconde facturable</AdminActionButton>
    </div>;
  }
  if (tariff.unbounded) {
    const tokens = tariff.kind === 'tokens';
    const unitCents = source.trim() ? Number(source) * 100 / (tokens ? 1000 : 1) : NaN;
    const flatCents = tokens ? outputCents : 0;
    const validOpen = Number.isFinite(unitCents) && unitCents >= 0 && Number.isSafeInteger(flatCents) && flatCents >= 0;
    const units = tokens ? Number(editor.exact.selector.referenceTokenBudget) : outputSeconds;
    const draft = flatCents + Math.max(0, units - (tariff.includedUnits ?? 0)) * unitCents;
    return <div className="mt-2 space-y-2" aria-label="Tarif unitaire variable">
      <div className={`grid ${tokens ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
        {tokens ? <label className="text-[10px] text-text-secondary">Vidéo de sortie · USD/s<input aria-label="Prix de sortie par seconde (USD)" type="number" min="0" step="any" value={output} disabled={locked}
          onInput={event => { setOutput(event.currentTarget.value); editor.cancelPreview(); }} className={inputClass} /></label> : null}
        <label className="text-[10px] text-text-secondary">{tokens ? 'Références ajoutées · USD/1 000 jetons' : 'Vidéo modifiée · USD/s'}<input
          aria-label={tokens ? 'Prix de référence pour 1 000 jetons (USD)' : 'Vidéo modifiée par seconde (USD)'} type="number" min="0" step="any" value={source} disabled={locked}
          onInput={event => { setSource(event.currentTarget.value); editor.cancelPreview(); }} className={inputClass} /></label>
      </div>
      <p className="text-xs">Total simulé <strong>{decisionUsd(validOpen ? Math.ceil(draft - 1e-9) / 100 : null)}</strong></p>
      <p className="text-[10px] text-text-secondary">{tokens ? `Premiers ${tariff.includedUnits} jetons de référence inclus. Les jetons suivants utilisent ce tarif.` : 'Les secondes de sortie vérifiées utilisent ce tarif.'} Aucun plafond ajouté à la durée ou aux jetons. Total arrondi au centime supérieur.</p>
      <p className="text-[10px] text-text-secondary">Les prix unitaires remplacent l’arrondi enregistré pour toutes les quantités. L’aperçu compare cet exemple. L’option de conservation maintient les montants actuels.</p>
      <div className="flex flex-wrap gap-2">
        <AdminActionButton type="button" size="sm" disabled={locked} onClick={() => preview({ kind: 'preserve_current' })}>Conserver l’arrondi actuel</AdminActionButton>
        <AdminActionButton type="button" size="sm" variant="primary" disabled={locked || !validOpen}
          onClick={() => preview({ kind: 'linear_open', outputCents: flatCents, unitCents })}>Prévisualiser les prix unitaires</AdminActionButton>
      </div>
    </div>;
  }
  return <div className="mt-2" aria-label="Tarif selon la durée source">
    <div className={`grid ${audio || !sourcePriced ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
      {!audio ? <label className="text-[10px] text-text-secondary">Vidéo de sortie · USD/s<input aria-label="Prix de sortie par seconde (USD)" type="number" min="0" step="any" value={output} disabled={locked}
        onInput={event => { setOutput(event.currentTarget.value); editor.cancelPreview(); }} className={inputClass} /></label> : null}
      {sourcePriced ? <label className="text-[10px] text-text-secondary">Source {audio ? 'audio' : 'video'} · USD/s<input aria-label={`Source ${audio ? 'audio' : 'video'} par seconde (USD)`} type="number" min="0" step="any" value={source} disabled={locked}
        onInput={event => { setSource(event.currentTarget.value); editor.cancelPreview(); }} className={inputClass} /></label> : null}
    </div>
    <div className="mt-2 rounded-md border border-[#cbb9ff] bg-surface p-2 text-xs">
      <p className="text-[10px] text-text-muted">Total simulé · {audio ? `${inputSeconds} s audio` : sourcePriced ? `${outputSeconds} s output + ${inputSeconds} s en entrée` : `${outputSeconds} s en sortie`}</p>
      <strong className="tabular-nums">{decisionUsd(valid ? (happyWan ? Math.ceil(draftOutputCents + inputCentsPerSecond * inputSeconds - 1e-9)
        : Math.round(draftOutputCents + inputCentsPerSecond * inputSeconds)) / 100 : null)}</strong>
      <p className="mt-1 text-[10px] text-text-secondary">{audio ? 'Secondes audio × tarif audio.' : !sourcePriced ? 'Durée de sortie × tarif de sortie.' : variableOutput ? 'Durée de sortie × tarif de sortie + durée en entrée × tarif source.' : 'Prix de sortie + durée en entrée × tarif source.'}{sourcePriced ? ` Durées source concernées ${tariff.minInputSeconds != null ? `from ${tariff.minInputSeconds}` : 'supérieures à 0'} and up to ${tariff.maxInputSeconds} s pour ces options.` : ''}{tariff.outputVaries ? ' Tarif commun aux sorties de 3 à 10 s.' : ''}</p>
    </div>
    <p className="mt-2 text-[10px] text-text-secondary">L’option de conservation maintient les arrondis actuels. Les prix unitaires appliquent la formule affichée. Vérifiez tout écart avant confirmation.</p>
    <div className="mt-2 flex flex-wrap gap-2">
      <AdminActionButton type="button" size="sm" disabled={locked} onClick={() => preview({ kind: 'preserve_current' })}>Conserver les prix actuels</AdminActionButton>
      <AdminActionButton type="button" variant="primary" size="sm" disabled={locked || !valid}
        onClick={() => preview(variableOutput ? { kind: 'linear_video', outputCentsPerSecond, inputCentsPerSecond }
          : { kind: 'linear_input', outputCents, inputCentsPerSecond })}>Prévisualiser les prix unitaires</AdminActionButton>
    </div>
    {tariff.prepared ? <p className="mt-2 text-[10px] text-amber-900">Tarif d’entrée {editor.inventory?.active ? '· en vigueur' : '· préparé, non activé'}</p> : null}
  </div>;
}
