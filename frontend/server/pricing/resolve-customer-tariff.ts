import { isSeedance26EngineId } from '@/lib/seedance-model-variants';
import { isHappyWanEngineId } from '@/lib/happywan';
import { assertHappyWanTariffPrice } from '@/lib/happywan-pricing';
import { isKlingImageV4EngineId } from '@/lib/image/kling-image-v4';
import { assertKlingImageV4QuantityPrice } from '@/lib/image/kling-image-v4-pricing';
import {
  ManualTariffError,
  quoteCanonicalManualTariff,
  resolveManualTariffCell,
  manualTariffUnitNames,
  type ManualTariffQuote,
  type PricingFacts,
} from '@maxvideoai/pricing';

import type { PricingContext } from '@/lib/pricing-context';
import { buildManualTariffScenario, continuousInputTariffSelector } from '@/lib/pricing-manual-scenario';
import type { EffectiveCustomerTariffState } from './customer-tariff-store';
import { normalBytePlusSupplierCost } from '@/server/byteplus-normal-cost';
import { supportsSeedanceInputTariff, validateSeedanceInputTariffDuration } from '@/lib/seedance-input-tariff';
import { isSeedance25LasInputPricing, isSeedance25EditInputPricing } from '@/server/byteplus-las-tariff';
import { seedanceInputTariffRate } from './seedance-input-tariff';
import { normalizeSeedancePricingContext } from '@/lib/seedance-option-pricing';
import { usesOperationReferenceSettlement } from '@/lib/video-operation';
import { isGptImage26EngineId } from '@/lib/image/gptImage26';
import { assertGptImage26RasterTariffPrice } from '@/lib/image/gptImage26Tariff';

export class CustomerTariffUnavailableError extends Error {
  constructor(message: string) { super(message); this.name = 'CustomerTariffUnavailableError'; }
}

export function resolveCustomerTariffQuote(input: {
  context: PricingContext;
  facts: PricingFacts;
  at: string;
  state: EffectiveCustomerTariffState;
}): { quote: ManualTariffQuote; revision: number; supplierCost: ReturnType<typeof normalBytePlusSupplierCost> } | null {
  input = { ...input, context: normalizeSeedancePricingContext(input.context) };
  if (input.state.status === 'unavailable') throw new CustomerTariffUnavailableError('Customer tariff database unavailable');
  if (!input.state.active) return null;
  const state = input.state;
  const scenario = buildManualTariffScenario(input.context, input.facts);
  if (supportsSeedanceInputTariff(scenario.selector.engineId, scenario.selector.mode, scenario.selector.billingInputType)) {
    validateSeedanceInputTariffDuration(input.context.engine.id, input.context.inputVideoDurationSec ?? NaN);
  }
  const las = !input.context.workflowStep && isSeedance25LasInputPricing(input.context.engine.id, input.context.mode);
  const lasSupplierCost = las && input.facts.currency.toUpperCase() === 'USD'
    ? normalBytePlusSupplierCost(input.context, input.at) : null;
  if (las && !lasSupplierCost) throw new CustomerTariffUnavailableError('Verified LAS Edit supplier cost is required.');
  const resolve = (selector: typeof scenario.selector) => resolveManualTariffCell({ selector, at: input.at,
    versionedCells: state.versionedCells, databaseCells: state.databaseCells });
  let selector = scenario.selector;
  let cell;
  try { cell = resolve(selector); }
  catch (error) {
    if (!(error instanceof ManualTariffError) || error.code !== 'missing_cell') throw error;
    const continuous = continuousInputTariffSelector(selector);
    if (!continuous) throw error;
    selector = continuous;
    cell = resolve(selector);
    if (isKlingImageV4EngineId(selector.engineId)) {
      try { assertKlingImageV4QuantityPrice(selector, cell.price); }
      catch (error) { throw new ManualTariffError('invalid_cell', (error as Error).message); }
    } else if (isGptImage26EngineId(selector.engineId)) {
      try { assertGptImage26RasterTariffPrice(selector, cell.price); }
      catch (error) { throw new ManualTariffError('invalid_cell', (error as Error).message); }
    } else if (isHappyWanEngineId(selector.engineId)) {
      try { assertHappyWanTariffPrice(selector.mode, cell.price); }
      catch (error) { throw new ManualTariffError('invalid_cell', (error as Error).message); }
    } else {
      const units = manualTariffUnitNames(cell.price);
      const unit = continuous.inputAudioDurationSec === 'continuous' ? 'input_audio_seconds' : 'input_video_seconds';
      const omni = continuous.engineId === 'gemini-omni-flash';
      const openUnit = ['kling-v4', 'kling-v4-flash'].includes(continuous.engineId) ? 'billable_seconds' : continuous.referenceTokenBudget === 'continuous' ? 'reference_tokens'
        : ['lumaRay2', 'lumaRay2_flash'].includes(continuous.engineId) ? 'output_seconds' : null;
      const requiredInput = openUnit ? units.includes(openUnit) : units.includes(unit) || (omni && units.includes('input_tokens'));
      const requiredOutput = !omni || units.includes('output_tokens') || units.includes('output_seconds');
      if (cell.price.kind === 'fixed' || !requiredInput || !requiredOutput) {
        throw new ManualTariffError('invalid_cell', 'Continuous source pricing requires an authored input-second rate.');
      }
    }
  }
  const quantities: Record<string, number> = {};
  for (const unit of manualTariffUnitNames(cell.price)) {
    const quantity = scenario.quantities[unit];
    if (quantity === undefined) throw new ManualTariffError('invalid_quantity', `Unresolved manual tariff unit: ${unit}`);
    quantities[unit] = quantity;
  }
  const supplierCost = lasSupplierCost ?? (input.facts.currency.toUpperCase() === 'USD'
    ? normalBytePlusSupplierCost(input.context, input.at) : null);
  if (isSeedance26EngineId(input.context.engine.id) && input.context.hasVideoInput) {
    if (!supplierCost) throw new CustomerTariffUnavailableError('A verified 2.6 input duration and supplier cost are required.');
    try { seedanceInputTariffRate(input.context, cell.price); }
    catch { throw new CustomerTariffUnavailableError('A proportional Seedance 2.6 source tariff is required.'); }
  }
  if (!input.context.workflowStep && isSeedance25EditInputPricing(input.context.engine.id, input.context.mode)) {
    if (!supplierCost) throw new CustomerTariffUnavailableError(`Verified ${las ? 'LAS' : 'ModelArk'} Edit supplier cost is required.`);
    try { seedanceInputTariffRate(input.context, cell.price); }
    catch { throw new CustomerTariffUnavailableError(`A reviewed ${las ? 'LAS' : 'ModelArk'} Edit input-plus-output tariff is required.`); }
  }
  const quote = quoteCanonicalManualTariff({
    facts: supplierCost ? { ...input.facts, vendorSubtotalExactCents: Number((supplierCost.amountUsd * 100).toFixed(6)) } : input.facts,
    scenarioId: `billing:${input.context.engine.id}:${input.context.mode ?? 't2v'}:${input.context.resolution}`,
    selector,
    quantities,
    at: input.at,
    versionedCells: input.state.versionedCells,
    databaseCells: input.state.databaseCells,
    ...(usesOperationReferenceSettlement(input.context.engine.id, input.context.mode ?? 't2v', input.context.operation)
      ? { referenceSubtotalRounding: 'nearest' as const } : {}),
  });
  return { quote, revision: input.state.revision, supplierCost };
}
