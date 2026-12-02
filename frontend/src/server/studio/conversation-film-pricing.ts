import type {GenerationPriceComparisonInput,GenerationPriceComparison,GenerationPriceOption} from '@/server/agent-api/generation-price-comparison';
import type {StudioPriceComparison,StudioFilmPricePlan} from '@/lib/studio/conversation-pricing-contract';
import {customerDisplayPrice} from '@/lib/customer-price-presentation';
import {videoResolutionHeight} from '@/server/agent-api/generation-price-scenario';
import {AgentApiError} from '@/server/agent-api/errors';
import {projectAgentModelModeDetails} from '@/server/agent-api/model-details';
import type {AgentPublicGenerationEngine} from '@/server/agent-api/model-catalog';

type PricingReader={compare(input:GenerationPriceComparisonInput):Promise<GenerationPriceComparison>;catalog?():Promise<AgentPublicGenerationEngine[]>};

async function filmDurations(input:GenerationPriceComparisonInput,total:number,service:PricingReader):Promise<number[]> {
  const fixed=input.settings?.durationSec;
  if(typeof fixed==='number'&&fixed!==total)return [fixed];
  const preferred=[...new Set([Math.min(10,total),Math.min(20,total),Math.min(30,total)])];
  if(!service.catalog)return preferred;
  const catalog=(await service.catalog()).filter(candidate=>candidate.publicModes.includes(input.mode)
    &&(!input.candidateModelIds||input.candidateModelIds.includes(candidate.engine.id)));
  const caps=catalog.flatMap(candidate=>{
    try {const duration=projectAgentModelModeDetails(candidate,input.mode).duration;return duration?[duration]:[];}
    catch(error){if(!(error instanceof AgentApiError))throw error;return [];}
  });
  const supports=(seconds:number)=>caps.some(cap=>cap.options?cap.options.includes(seconds):cap.range&&seconds>=cap.range.min&&seconds<=cap.range.max);
  const choices=preferred.filter(supports);
  const alternatives=[...new Set(caps.flatMap(cap=>cap.options?[...cap.options]:cap.range?[Math.min(total,cap.range.max),cap.range.min]:[]))]
    .filter(seconds=>seconds>0&&seconds<=total&&!choices.includes(seconds)&&supports(seconds)).sort((a,b)=>b-a);
  return [...choices,...alternatives].slice(0,3);
}

async function priceCompleteCut(
  input: GenerationPriceComparisonInput, clip: GenerationPriceOption, duration: number,
  totalDurationSec: number, service: PricingReader,
): Promise<StudioFilmPricePlan | null> {
  const fullClipCount = Math.floor(totalDurationSec / duration);
  const tailUsedSec = Math.round((totalDurationSec - fullClipCount * duration) * 1000) / 1000;
  let tail: GenerationPriceOption | null = null;
  if (tailUsedSec > 0) {
    try {
      const result = await service.compare({...input, maxPriceCents: undefined,
        candidateModelIds: [clip.modelId], baselineModelId: undefined, baselineSettings: undefined,
        settings: {...clip.settings, durationSec: tailUsedSec}});
      tail = result.options.find(option => option.modelId === clip.modelId
        && option.settings.resolution === clip.settings.resolution && option.price.currency === clip.price.currency
        && option.outputDurationSec === tailUsedSec) ?? null;
    } catch (error) {
      // Only a proven unsupported duration permits a full clip to be paid for and trimmed.
      if (!(error instanceof AgentApiError && error.nextAction?.type === 'generation_comparison'
        && error.nextAction.durationMismatch)) return null;
      tail = clip;
    }
    if (!tail) return null;
  }
  const amount = fullClipCount * clip.price.amountCents + (tail?.price.amountCents ?? 0);
  if (!Number.isSafeInteger(amount) || (input.maxPriceCents != null
    && (clip.price.currency !== 'USD' || amount > input.maxPriceCents))) return null;
  return {clip, fullClipCount, tail, tailUsedSec, totalDurationSec,
    generatedDurationSec: fullClipCount * duration + (tail?.outputDurationSec ?? 0),
    price: customerDisplayPrice(amount, clip.price.currency)};
}

/** Bounded read-only plans. Every generated component keeps canonical customer-cent pricing. */
export async function priceStudioFilm(input:GenerationPriceComparisonInput,totalDurationSec:number,service:PricingReader):Promise<StudioPriceComparison> {
  if(input.surface!=='video'||!['t2v','i2v','ref2v'].includes(input.mode)||!(totalDurationSec>0&&totalDurationSec<=1200))
    throw new AgentApiError('PARAMETER_INVALID','Multi-clip planning supports new text/image/reference-to-video films up to 1200 seconds. Keep source edits and extensions on their exact source workflow.');
  const settings={...input.settings};
  delete settings.durationSec;
  if(settings.aspectRatio==null&&!input.references.length)settings.aspectRatio='16:9';
  const durations=await filmDurations(input,totalDurationSec,service);
  const rankByTotal = input.modelOrder === 'lowest_price';
  const results = await Promise.allSettled(durations.map(durationSec => {
    const fullCount = Math.floor(totalDurationSec / durationSec);
    const ceiling = input.maxPriceCents;
    return service.compare({...input,
      ...(ceiling != null || rankByTotal ? {includeAllModels:true, modelOrder:input.modelOrder ?? 'recommended'} : {}),
      // If the cut consists only of a tail, its exact price can fit even when the longer clip does not.
      maxPriceCents: ceiling != null && fullCount > 0 ? Math.floor(ceiling / fullCount) : undefined,
      settings:{...settings,durationSec}});
  }));
  const plans:StudioFilmPricePlan[]=[];
  let estimatedAt='';
  let lastError:unknown;
  const unavailable:GenerationPriceComparison['unavailable']=[];
  for(let index=0;index<results.length;index++){
    const result=results[index];
    if(result.status==='rejected'){lastError=result.reason;continue;}
    estimatedAt=result.value.estimatedAt;
    unavailable.push(...result.value.unavailable);
    const duration=durations[index];
    let chosen: StudioFilmPricePlan | undefined;
    for(const clip of result.value.options){
      if(clip.outputDurationSec!==duration)continue;
      const {resolutionOptions = [], ...primary} = clip;
      const variants: GenerationPriceOption[] = [primary, ...resolutionOptions.map(({resolution, price}) => ({
        ...primary, settings: {...primary.settings, resolution}, price,
      }))];
      const priced = await Promise.all(variants.map(variant =>
        priceCompleteCut(input, variant, duration, totalDurationSec, service)));
      const complete = priced.filter((plan): plan is StudioFilmPricePlan => plan !== null)
        .sort((a,b) => a.price.amountCents-b.price.amountCents ||
          videoResolutionHeight(b.clip.settings.resolution)-videoResolutionHeight(a.clip.settings.resolution));
      const best = rankByTotal ? complete.find(plan => plan.clip.settings.resolution === clip.settings.resolution) : complete[0];
      if (!best || (chosen && (chosen.price.currency !== best.price.currency || chosen.price.amountCents <= best.price.amountCents))) continue;
      const others = complete.filter(plan => plan !== best);
      if (others.length) best.resolutionOptions = others.map(plan => ({
        resolution: String(plan.clip.settings.resolution), price: plan.price, generatedDurationSec: plan.generatedDurationSec,
      }));
      chosen = best;
      if (!rankByTotal) break; // First affordable, complete cut in creative order.
    }
    if (chosen) plans.push(chosen);
  }
  if(!plans.length && !(input.maxPriceCents!=null && estimatedAt))throw lastError instanceof AgentApiError?lastError:new AgentApiError('ENGINE_UNAVAILABLE','No complete film plan could be priced for all requested constraints. No quote or generation was created.');
  return {options:plans.map(plan=>plan.clip),baseline:null,unavailable:unavailable.slice(0,12),estimatedAt,quoteRequired:true,filmDurationSec:totalDurationSec,filmPlans:plans};
}
