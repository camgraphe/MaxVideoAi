import type { CustomerTariffEditor } from '../_hooks/useCustomerTariffEditor';
import { formatProviderComparisonScenario } from '../_lib/pricing-cockpit-view-model';
import { isGptImageFamilyEngineId } from '@/lib/image/gptImage2';

const LABELS: Record<string, string> = {
  workflowStep: 'Étape',
  mode: 'Mode', resolution: 'Résolution', durationSec: 'Durée en secondes',
  aspectRatio: 'Format', audio: 'Audio', quality: 'Qualité', inputImageCount: 'Images en entrée',
  inputVideoDurationSec: 'Vidéo source en secondes', inheritedDurationSec: 'Durée héritée en secondes',
  inputAudioDurationSec: 'Audio source en secondes', referenceTokenBudget: 'Jetons de référence',
  referenceImageCount: 'Images de référence', loop: 'Boucle',
  billingInputType: 'Tarif vidéo de référence',
  voiceControl: 'Contrôle de la voix',
  hdr: 'HDR', exrExport: 'Export EXR',
};
function valueLabel(key: string, value: string) {
  if (key === 'workflowStep') return value === 'draft' ? 'Brouillon 480p' : value === 'final' ? 'Final 1080p (deuxième débit)' : 'Génération classique';
  if (key === 'billingInputType') return value === 'video_input' ? 'Avec vidéo en entrée'
    : value === 'no_video_input' ? 'Sans vidéo en entrée' : 'Ancienne valeur par défaut';
  if (['loop', 'voiceControl', 'hdr', 'exrExport'].includes(key)) return value === 'true' ? 'Oui' : 'Non';
  return key === 'audio' ? value === 'true' ? 'Avec audio' : 'Sans audio' : value || 'Par défaut';
}

export function TariffVariantControls({ editor, disabled }: { editor: CustomerTariffEditor; disabled: boolean }) {
  const exact = editor.displayed;
  if (!exact) return null;
  const gptImage = isGptImageFamilyEngineId(exact.modelId);
  const seedreamEdit = exact.modelId === 'seedream-5-0-pro' && exact.selector.mode === 'i2i';
  const choiceLabel = (key: string) => key === 'resolution' && gptImage ? 'Tranche de facturation'
    : key === 'referenceImageCount' && seedreamEdit ? 'Total d’images source'
    : key === 'durationSec' && exact.supplierComparison.mediaType === 'image'
    ? 'Images par demande' : LABELS[key] ?? key;
  const visibleChoices = exact.choices.filter(choice => choice.key !== 'inputImageCount'
    || exact.selector.mode !== 'ref2v');
  const extras = visibleChoices.filter(choice => !['mode', 'resolution', 'durationSec', 'aspectRatio', 'audio'].includes(choice.key));
  return <details className="pc-block pc-choices">
    <summary className="cursor-pointer font-semibold text-text-secondary">Options tarifaires <span className="ml-1 font-normal text-text-muted">{formatProviderComparisonScenario(exact.supplierComparison)}{extras.map(choice => ` · ${LABELS[choice.key] ?? choice.key}: ${valueLabel(choice.key, choice.value)}`).join('')}</span></summary>
    <p className="mt-2 text-xs text-text-muted">Chaque combinaison a son tarif. Un changement recharge le prix exact et sa source.</p>
    {gptImage ? <p className="mt-1 text-xs text-text-muted">Les formats personnalisés et automatiques utilisent six tranches de prix, sans supplément pour l’orientation.</p> : null}
    {visibleChoices.some(choice => choice.range) ? <p className="mt-1 text-xs text-warning">{exact.continuousInputTariff?.unbounded
      ? 'Le même tarif unitaire s’applique aux quantités vérifiées au-delà de cet exemple, sans limite ajoutée de durée ou de jetons.' : exact.selector.mode === 'retake'
      ? 'Durée de sortie héritée en secondes, décimales acceptées. Aucune facturation du clip source.'
      : exact.continuousInputTariff?.kind === 'audio' ? 'Les secondes audio en entrée déterminent le prix, décimales acceptées.'
      : 'Décimales acceptées. Le total inclut les secondes vidéo en entrée et en sortie.'} {exact.continuousInputTariff?.unbounded ? '' : exact.continuousInputTariff
      && exact.selector.mode === 'retake' ? 'Toute modification du tarif de sortie couvre les durées héritées de 3 à 10 secondes.' : exact.continuousInputTariff
      ? 'Toute modification du tarif d’entrée couvre toutes les durées valides pour cette sortie.'
      : 'Ce prix préparé s’applique à cette durée uniquement.'}</p> : null}
    {exact.choices.some(choice => choice.key === 'referenceImageCount') ? <p className="mt-1 text-xs text-text-muted">{seedreamEdit ? 'Le total inclut l’image à modifier. Le fournisseur facture chaque image envoyée.' : exact.modelId.startsWith('luma-uni-') && exact.selector.mode === 'i2i' ? 'L’image principale à modifier est exclue des références.' : 'Le nombre d’images inclut les sources et les références.'}</p> : null}
    <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">{visibleChoices.map(choice => <label key={choice.key} className="text-xs text-text-secondary">{choiceLabel(choice.key)}
      {choice.range ? <input aria-label={choiceLabel(choice.key)} type="number" min={choice.range.minInclusive ?? choice.range.minExclusive} max={choice.range.max} step={exact.continuousInputTariff?.unbounded ? '1' : 'any'}
        value={editor.requestedOptions[choice.key] ?? choice.value} disabled={disabled || editor.busy}
        onChange={event => editor.changeOption(choice.key, event.target.value)}
        className="mt-1 h-8 w-full rounded-md border border-border bg-bg px-2 text-xs text-text-primary" />
      : <select aria-label={choiceLabel(choice.key)} value={choice.value} disabled={disabled || editor.busy || editor.loading || !editor.exact || choice.options.length < 2}
        onChange={event => editor.changeOption(choice.key, event.target.value)} className="mt-1 h-8 w-full rounded-md border border-border bg-bg px-2 text-xs text-text-primary">
        {choice.options.map(value => <option key={value} value={value}>{seedreamEdit && choice.key === 'referenceImageCount' ? Number(value || 0) + 1 : valueLabel(choice.key, value)}</option>)}
      </select>}
    </label>)}</div>
  </details>;
}
