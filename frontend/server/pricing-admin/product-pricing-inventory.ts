import { getAudioPackConfig, buildAudioPricingPresentation } from '@/lib/audio-generation';
import { listBillingProducts, computeBillingProductSnapshot } from '@/lib/billing-products';
import { loadPricingPolicyOverrides } from '@/lib/pricing-rule-store';
import { getFalEngineById } from '@/config/falEngines';
import { ANGLE_TOOL_ENGINES } from '@/config/tools-angle-engines';
import { ANGLE_MULTI_OUTPUT_COUNT, estimateAngleCostUsd, getAngleBillingProductKeyForEngine } from '@/lib/tools-angle';
import { getCharacterFormatResolution } from '@/lib/character-builder';
import { getBillingProductKey } from '@/server/tools/character-builder/utils';
import { buildBillingPricingFacts } from '@/lib/pricing-billing-facts';
import type { PricingContext } from '@/lib/pricing-context';
import { UPSCALE_TOOL_ENGINES } from '@/config/tools-upscale-engines';
import { getBackgroundRemovalToolEngine } from '@/config/tools-background-removal-engines';
import { estimateImageUpscaleCostUsd } from '@/lib/tools-upscale';
import { FINISHING_PROFILES, estimateFinishingVendorBudget } from '@/server/tools/finishing-providers';
import { FINISHING_TOOL_IDS, FINISHING_QUALITY_CHOICES, defaultFinishingSettings, finishingSettingsSchemas } from '@/lib/toolbox/finishing';
import { isFinishingProfileReleased } from '@/server/tools/finishing-release';
import { resolveUpscalePricingContext } from '@/server/tools/upscale-pricing-context';
import { resolveBackgroundRemovalPricingContext } from '@/server/tools/background-removal-pricing-context';
import { computeCanonicalAudioBillingSnapshot, computeCanonicalBillingSnapshot, computeCanonicalStoryboardBillingSnapshot, computeCanonicalFinishingBillingSnapshot } from '@/server/pricing/quote-billing';
import type { ProductPricingInventory, ProductPricingRow } from '@/lib/admin/product-pricing-contract';
import { listReferencedBillingProductKeys } from './billing-product-service';
import { buildAdminAudioReferenceInputs, buildRecastPolicyScenarios, buildLiveProductPolicyFacts } from './product-policy-scenarios';
import { RECAST_PRICING_SELECTOR } from '@/lib/character-recast-pricing';
import { resolveRecastPricingContext } from '@/server/character-studio/recast-public-price';
import { computeCanonicalRecastBillingSnapshot } from '@/server/pricing/quote-recast';
import { catalogSupplierReference } from './catalog-supplier-reference';
import { resolveDynamicToolPriceMultiplier } from '@/lib/tools-dynamic-pricing';

/** Bounded comparison scenarios only. No media reads, submissions, charges or schema writes. */
export async function loadAdminProductPricing(durationSec = 10): Promise<ProductPricingInventory> {
  const rows: ProductPricingRow[] = [];
  const warnings: string[] = [];
  const policy = await loadPricingPolicyOverrides();
  const pricingPolicy = { loadOverrides: async () => policy };
  const capture = async (row: ProductPricingRow, quote: () => Promise<{ totalCents: number; currency: string }>) => {
    try {
      if (policy.status !== 'loaded' && row.policySelector) throw new Error('Effective policy unavailable');
      const snapshot = await quote();
      row.totalCents = snapshot.totalCents;
      row.currency = snapshot.currency;
      if (snapshot.currency !== 'USD') { row.supplierCents = null; row.notes.push('Coût fournisseur en USD. Aucune conversion automatique.'); }
    } catch (error) {
      row.totalCents = null;
      row.notes.push(error instanceof Error && error.message === 'TOOL_PRICING_UNAVAILABLE'
        ? 'Cet outil exige une règle spécifique. La règle générale ne peut pas s’appliquer.'
        : 'Devis actuel indisponible.');
    }
    rows.push(row);
  };
  const recastDuration = Math.max(2, Math.min(30, Math.round(durationSec)));
  for (const scenario of buildRecastPolicyScenarios([recastDuration]).filter(s => s.input.inputVideoDurationSec === 0 || s.input.inputVideoDurationSec === 3.25)) {
    const facts = buildLiveProductPolicyFacts(scenario);
    await capture({ id: scenario.id, category: 'tools', label: 'Recast',
      scenario: `${scenario.input.outputResolution} · ${recastDuration} s · ${scenario.input.hasVideoInput ? `source ${Number(scenario.input.inputVideoDurationSec).toLocaleString('fr-FR')} s` : 'sans vidéo source'}`, currency: 'USD', totalCents: null,
      supplierCents: facts?.vendorSubtotalExactCents ?? null, supplierBasis: 'catalogue', quantity: recastDuration,
      unit: 's output', policySelector: RECAST_PRICING_SELECTOR, notes: [
        'Wan 3 Prime · coût de référence calculé sur les durées de la source et du résultat.',
        'Estimation catalogue. Contrat et facture non vérifiés. Le coût par seconde correspond au coût total divisé par la durée du résultat.',
        'Recast nécessite une règle dédiée. Le prix client correspond au coût fournisseur multiplié par le coefficient Recast, arrondi au centime.',
      ] }, async () => {
        const context = resolveRecastPricingContext({ modelId: 'wan-3-prime', mode: 'ref2v', durationSec: recastDuration,
          resolution: String(scenario.input.outputResolution), aspectRatio: '16:9', hasVideoInput: scenario.input.hasVideoInput === true,
          ...(scenario.input.hasVideoInput ? { inputVideoDurationSec: Number(scenario.input.inputVideoDurationSec) } : {}) });
        if (!context) throw new Error('RECAST_PRICING_UNAVAILABLE');
        return computeCanonicalRecastBillingSnapshot(context, { pricingPolicy });
      });
  }
  for (const { id, label, input } of buildAdminAudioReferenceInputs(durationSec)) {
      const config = getAudioPackConfig(input.pack);
      const seconds = input.durationSec;
      const facts = buildAudioPricingPresentation(input);
      const characterBased = Boolean(input.voiceModel && input.voiceModel !== 'seed' && input.voiceModel !== 'seed-1.5');
      await capture({ id, category: 'audio', label,
        scenario: input.soundModel === 'minimax-music-3' ? `1 chanson · maximum ${input.durationSec} s`
          : input.soundModel === 'ace-step' ? `1 chanson · durée demandée ${input.durationSec} s` : input.pack === 'song' ? '1 chanson · durée choisie par le fournisseur'
          : characterBased ? `1 000 caractères${config.requiresVideo ? ` · ${seconds} s de vidéo source` : ''}` : `${seconds} s${config.requiresVideo ? ' · vidéo de référence' : ''}`,
        currency: 'USD', totalCents: null, supplierCents: facts.vendorSubtotalCents, supplierBasis: 'catalogue',
        quantity: characterBased || input.pack === 'song' ? 1 : facts.durationSec,
        unit: input.pack === 'song' ? 'song' : characterBased ? '1k chars' : 's',
        policySelector: { engineId: 'audio-generation', mode: input.pack, resolution: 'audio' },
        notes: [`Unité du fournisseur · ${facts.base.unit ?? 'audio'}.${!characterBased && input.pack !== 'song' ? ' Le montant par seconde sert de comparaison.' : ''}`,
          `Estimation catalogue. Contrat et facture non vérifiés. Une seule règle couvre toutes les variantes de ${input.pack}.`] },
        () => computeCanonicalAudioBillingSnapshot(input, { pricingPolicy }));
  }
  try {
    const keys = listReferencedBillingProductKeys();
    const products = (await listBillingProducts()).filter((product) => keys.has(product.productKey));
    for (const product of products) {
      const engine = UPSCALE_TOOL_ENGINES.find((item) => item.billingProductKey === product.productKey);
      const background = product.surface === 'background-removal' ? getBackgroundRemovalToolEngine() : null;
      const seconds = Math.min(durationSec, 60);
      const metadata = { width: 1280, height: 720, durationSec: seconds, fps: 30 };
      const row: ProductPricingRow = { id: product.productKey, category: 'tools', label: product.label,
        scenario: engine?.mediaType === 'video' ? `${seconds} s · source 720p · 30 i/s → ${engine.defaultTargetResolution ?? '2×'}`
          : background ? `${seconds} s · WebM VP9` : `1 ${product.unitKind}`,
        currency: product.currency, totalCents: null, supplierCents: null, supplierBasis: 'unknown',
        quantity: engine?.mediaType === 'video' || background ? seconds : 1,
        unit: engine?.mediaType === 'video' || background ? 's' : product.unitKind,
        billingProductKey: product.productKey, notes: [`${engine?.mediaType === 'video' || background ? 'Minimum' : 'Prix unitaire'} · ${product.unitPriceCents} centimes.`,
          ...(product.active ? [] : ['Produit inactif.']),
          ...(engine?.mediaType === 'video' || background ? [
            `Coefficient de facturation · ×${resolveDynamicToolPriceMultiplier(product.productKey, product.metadata)} sur le coût estimé de traitement, sous réserve du minimum.`,
            'Le minimum et le coefficient sont modifiables ensemble. Le montant dépend de la durée, des dimensions et du traitement. Contrat et facture non vérifiés.',
          ] : [])] };
      const characterQuality = (['draft', 'final'] as const).find((quality) => getBillingProductKey(quality) === product.productKey);
      const angle = ANGLE_TOOL_ENGINES.find((item) => [false, true].some((multi) => getAngleBillingProductKeyForEngine(item.id, multi) === product.productKey));
      if (characterQuality) {
        const character = getFalEngineById(characterQuality === 'final' ? 'nano-banana-pro' : 'nano-banana-2');
        const resolution = getCharacterFormatResolution('standard', characterQuality);
        row.scenario = `Ancien prix fixe · 1 image · ${resolution.toUpperCase()} · ${character?.marketingName ?? 'Character Builder'}`;
        const reference = character && catalogSupplierReference({ engine: character.engine, durationSec: 1, mode: 't2i', resolution });
        if (reference && product.currency === 'USD') {
          row.supplierCents = reference.amountUsd * 100;
          row.supplierBasis = 'catalogue';
        }
        row.notes.push(`Référence · ${character?.marketingName ?? 'modèle d’image'} · catalogue Google Vertex · sortie ${resolution.toUpperCase()}.`,
          'Estimation catalogue. Contrat et facture non vérifiés. Une image au format standard. Les formats supérieurs modifient la résolution et la quantité facturée.');
      } else if (angle) {
        const count = product.productKey === getAngleBillingProductKeyForEngine(angle.id, true) ? ANGLE_MULTI_OUTPUT_COUNT : 1;
        row.scenario = `${count} image${count === 1 ? '' : 's'} · source 1 MP · 1 exécution`;
        if (product.currency === 'USD') {
          row.supplierCents = Number((estimateAngleCostUsd(angle.id, 1000, 1000) * count * 100).toFixed(6));
          row.supplierBasis = 'catalogue';
        }
        row.notes.push(`Référence · ${angle.label} · catalogue Fal · ${count} appel${count === 1 ? '' : 's'} de 1 MP.`,
          'Estimation catalogue. Contrat et facture non vérifiés. Le coût varie avec les dimensions de la source. Le prix client est fixe par exécution.',
          ...(angle.id === 'flux-multiple-angles' ? ['Une inclinaison négative utilise Qwen et son tarif associé.'] : []));
      }
      if (product.currency !== 'USD') row.notes.push('Coût fournisseur en USD. Aucune conversion automatique.');
      await capture(row, async () => {
        if (engine?.mediaType === 'video') {
          const result = await resolveUpscalePricingContext({ billingProductKey: product.productKey, engine,
            input: { mediaType: 'video' }, targetResolution: engine.defaultTargetResolution ?? '1080p',
            upscaleFactor: engine.defaultUpscaleFactor, videoMetadata: metadata });
          row.supplierCents = Number(result.pricing.meta?.providerEstimateUsd) * 100;
          row.supplierBasis = 'catalogue';
          return result.pricing;
        }
        if (background) {
          const result = await resolveBackgroundRemovalPricingContext({ billingProductKey: product.productKey, engine: background, outputCodec: 'webm_vp9', videoMetadata: metadata });
          row.supplierCents = background.providerPriceUsdPerSecond * seconds * 100;
          row.supplierBasis = 'catalogue';
          return result.pricing;
        }
        if (engine) {
          row.supplierCents = estimateImageUpscaleCostUsd({ engineId: engine.id, width: 1024, height: 1024, factor: engine.defaultUpscaleFactor }) * 100;
          row.supplierBasis = 'catalogue';
          row.notes.push('Source de 1 024 × 1 024 pixels et agrandissement par défaut.');
        }
        return computeBillingProductSnapshot({ productKey: product.productKey, quantity: 1 });
      });
    }
    if (products.length !== keys.size) warnings.push('Il manque des produits référencés dans le catalogue.');
  } catch { warnings.push('Catalogue des produits indisponible.'); }
  const image = getFalEngineById('gpt-image-2');
  if (image) for (const operation of ['storyboard', 'storyboard_edit'] as const) for (const tier of ['hd', '4k', 'ultra'] as const) {
    const resolution = tier === 'hd' ? '1920x1080' : '3840x2160';
    const context: PricingContext = { engine: image.engine, durationSec: 1, mode: operation === 'storyboard_edit' ? 'i2i' : 't2i',
      resolution, quality: tier === 'ultra' ? 'high' : 'medium', referenceImageCount: operation === 'storyboard_edit' ? 1 : 0,
      membershipTier: 'member' };
    const facts = buildBillingPricingFacts(context, image.engine.pricingDetails, 'USD');
    const row: ProductPricingRow = { id: `${operation}:${tier}`, category: 'storyboard', label: operation === 'storyboard' ? 'Créer un storyboard' : 'Modifier un storyboard',
      scenario: `${tier.toUpperCase()} · GPT Image 2 · 1 planche horizontale`, currency: 'USD', totalCents: null,
      supplierCents: facts.base.amountCents, supplierBasis: 'catalogue', quantity: 1, unit: 'board',
      policySelector: { engineId: 'storyboarder', mode: operation }, notes: [
        `Référence · GPT Image 2 · catalogue Fal · ${resolution} · qualité ${context.quality} · ${operation === 'storyboard_edit' ? 'une image source' : 'aucune image source'}.`,
        'Estimation catalogue. Contrat et facture non vérifiés. Le devis utilise le coût de base de l’image et le tarif propre aux storyboards.',
        'Exemple indicatif. Dimensions, qualité et références influencent le devis final. Les lots Kling avec première image ont leur propre devis.'] };
    await capture(row, async () => {
      const base = await computeCanonicalBillingSnapshot(context, { pricingPolicy });
      return computeCanonicalStoryboardBillingSnapshot({ snapshot: base, operation, tier }, { pricingPolicy });
    });
  }
  for (const toolId of FINISHING_TOOL_IDS) for (const quality of FINISHING_QUALITY_CHOICES[toolId]) {
    const profile = FINISHING_PROFILES[toolId][quality]!;
    const settings = finishingSettingsSchemas[toolId].parse({ ...defaultFinishingSettings(toolId), quality });
    const seconds = Math.min(durationSec, 60);
    const budgetUsd = estimateFinishingVendorBudget(toolId, settings, { width: 1280, height: 720, durationSec: seconds, fps: 30 });
    await capture({ id: `${toolId}:${quality}`, category: 'tools', label: `${toolId.replaceAll('-', ' ')} · ${quality}`,
      scenario: `${seconds} s · 720p · 30 fps${toolId === 'restore-video' ? ' → 1080p' : toolId === 'smooth-motion' ? ' → 60 fps' : ''}`, currency: 'USD', totalCents: null, supplierCents: budgetUsd * 100,
      supplierBasis: 'budget', quantity: seconds, unit: 's', policySelector: { engineId: 'toolbox-finishing', mode: `${toolId}:${quality}`, resolution: 'video' },
      notes: ['Budget prudent. Le tarif par image et la facture restent à vérifier.',
        toolId === 'restore-video' ? 'Le budget varie selon la résolution du résultat, la cadence source et la qualité.'
          : 'Budget arrondi au bloc de 300 images supérieur. Dimensions, cadence et qualité influencent le devis.',
        'La modification se limite à l’outil et à la qualité choisis. L’aperçu inclut plusieurs tailles, durées et options.',
        isFinishingProfileReleased(profile, quality) ? 'Profil disponible.' : 'Profil indisponible pour les générations.'] },
      () => computeCanonicalFinishingBillingSnapshot({ toolId, quality, vendorBudgetUsd: budgetUsd, durationSec: seconds,
        profileId: profile.id, pricingSource: profile.pricingSource }, { pricingPolicy }));
  }
  if (policy.status !== 'loaded') warnings.push('Règles de prix indisponibles. Les tarifs concernés restent masqués.');
  return { rows, warnings };
}
