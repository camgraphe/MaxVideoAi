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
    return <div className="mt-2 space-y-2" aria-label="Kling 4 billable-second tariff">
      <label className="block text-[10px] text-text-secondary">Customer · USD / billable second
        <input aria-label="Kling 4 customer price per billable second (USD)" type="number" min="0" step="any" value={v4Rate} disabled={locked}
          onInput={event=>{setV4Rate(event.currentTarget.value);editor.cancelPreview();}} className={inputClass}/>
      </label>
      <p className="text-xs">{billable} billable seconds · proposed total <strong>{decisionUsd(validRate?Math.ceil(rate*billable-1e-9)/100:null)}</strong></p>
      <p className="text-[10px] text-text-secondary">The larger of source + output and twice output determines the quantity. No customer rate is suggested. Preview and explicit confirmation are required; model execution remains closed.</p>
      <AdminActionButton type="button" size="sm" variant="primary" disabled={locked||!validRate}
        onClick={()=>preview({kind:'kling_v4_billable',customerCentsPerBillableSecond:rate})}>Preview billable-second price</AdminActionButton>
    </div>;
  }
  if (tariff.unbounded) {
    const tokens = tariff.kind === 'tokens';
    const unitCents = source.trim() ? Number(source) * 100 / (tokens ? 1000 : 1) : NaN;
    const flatCents = tokens ? outputCents : 0;
    const validOpen = Number.isFinite(unitCents) && unitCents >= 0 && Number.isSafeInteger(flatCents) && flatCents >= 0;
    const units = tokens ? Number(editor.exact.selector.referenceTokenBudget) : outputSeconds;
    const draft = flatCents + Math.max(0, units - (tariff.includedUnits ?? 0)) * unitCents;
    return <div className="mt-2 space-y-2" aria-label="Variable unit pricing">
      <div className={`grid ${tokens ? 'grid-cols-2' : 'grid-cols-1'} gap-2`}>
        {tokens ? <label className="text-[10px] text-text-secondary">Output video · USD/s<input aria-label="Output video price per second (USD)" type="number" min="0" step="any" value={output} disabled={locked}
          onInput={event => { setOutput(event.currentTarget.value); editor.cancelPreview(); }} className={inputClass} /></label> : null}
        <label className="text-[10px] text-text-secondary">{tokens ? 'Additional references · USD/1k tokens' : 'Modified video · USD/s'}<input
          aria-label={tokens ? 'Reference price per 1000 tokens (USD)' : 'Modified video price per second (USD)'} type="number" min="0" step="any" value={source} disabled={locked}
          onInput={event => { setSource(event.currentTarget.value); editor.cancelPreview(); }} className={inputClass} /></label>
      </div>
      <p className="text-xs">Draft total <strong>{decisionUsd(validOpen ? Math.ceil(draft - 1e-9) / 100 : null)}</strong></p>
      <p className="text-[10px] text-text-secondary">{tokens ? `First ${tariff.includedUnits} reference tokens included. Further tokens use this rate.` : 'Verified output seconds use this rate.'} No artificial duration or token cap. Final total rounds up to the cent.</p>
      <p className="text-[10px] text-text-secondary">Unit prices replace recorded rounding for all quantities. Preview compares this example; Preserve keeps all current amounts.</p>
      <div className="flex flex-wrap gap-2">
        <AdminActionButton type="button" size="sm" disabled={locked} onClick={() => preview({ kind: 'preserve_current' })}>Preserve current rounding</AdminActionButton>
        <AdminActionButton type="button" size="sm" variant="primary" disabled={locked || !validOpen}
          onClick={() => preview({ kind: 'linear_open', outputCents: flatCents, unitCents })}>Preview unit prices</AdminActionButton>
      </div>
    </div>;
  }
  return <div className="mt-2" aria-label="Continuous source pricing">
    <div className={`grid ${audio || !sourcePriced ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
      {!audio ? <label className="text-[10px] text-text-secondary">Output video · USD/s<input aria-label="Output video price per second (USD)" type="number" min="0" step="any" value={output} disabled={locked}
        onInput={event => { setOutput(event.currentTarget.value); editor.cancelPreview(); }} className={inputClass} /></label> : null}
      {sourcePriced ? <label className="text-[10px] text-text-secondary">Source {audio ? 'audio' : 'video'} · USD/s<input aria-label={`Source ${audio ? 'audio' : 'video'} price per second (USD)`} type="number" min="0" step="any" value={source} disabled={locked}
        onInput={event => { setSource(event.currentTarget.value); editor.cancelPreview(); }} className={inputClass} /></label> : null}
    </div>
    <div className="mt-2 rounded-md border border-[#cbb9ff] bg-surface p-2 text-xs">
      <p className="text-[10px] text-text-muted">Draft total · {audio ? `${inputSeconds} s audio` : sourcePriced ? `${outputSeconds} s output + ${inputSeconds} s source` : `${outputSeconds} s output`}</p>
      <strong className="tabular-nums">{decisionUsd(valid ? (happyWan ? Math.ceil(draftOutputCents + inputCentsPerSecond * inputSeconds - 1e-9)
        : Math.round(draftOutputCents + inputCentsPerSecond * inputSeconds)) / 100 : null)}</strong>
      <p className="mt-1 text-[10px] text-text-secondary">{audio ? 'Audio seconds × audio rate.' : !sourcePriced ? 'Output seconds × output rate.' : variableOutput ? 'Output seconds × output rate + source seconds × source rate.' : 'Output price + source seconds × source rate.'}{sourcePriced ? ` Applies to source durations ${tariff.minInputSeconds != null ? `from ${tariff.minInputSeconds}` : 'above 0'} and up to ${tariff.maxInputSeconds} s for these options.` : ''}{tariff.outputVaries ? ' Output durations from 3 to 10 s share this tariff.' : ''}</p>
    </div>
    <p className="mt-2 text-[10px] text-text-secondary">Preserve keeps the current rounding. Unit prices replace it with the displayed formula; review any cent differences before confirming.</p>
    <div className="mt-2 flex flex-wrap gap-2">
      <AdminActionButton type="button" size="sm" disabled={locked} onClick={() => preview({ kind: 'preserve_current' })}>Preserve current prices</AdminActionButton>
      <AdminActionButton type="button" variant="primary" size="sm" disabled={locked || !valid}
        onClick={() => preview(variableOutput ? { kind: 'linear_video', outputCentsPerSecond, inputCentsPerSecond }
          : { kind: 'linear_input', outputCents, inputCentsPerSecond })}>Preview unit prices</AdminActionButton>
    </div>
    {tariff.prepared ? <p className="mt-2 text-[10px] text-amber-900">Source-rate tariff {editor.inventory?.active ? '· live' : '· prepared, not activated'}</p> : null}
  </div>;
}
