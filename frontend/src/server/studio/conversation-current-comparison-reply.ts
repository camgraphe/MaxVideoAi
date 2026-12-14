import {studioResolutionPrices,studioPreviewGuidance} from './conversation-resolution-prices';
import {seedanceEditSourceLabel} from '@/lib/seedance-edit-source-copy';
import type {StudioActionRequest,StudioActionResult} from '@/lib/studio/conversation-action-contract';
import type {GenerationPriceOption} from '@/server/agent-api/generation-price-comparison';
import {projectStudioReply} from '@/lib/studio/conversation-reply';
import type {ImageDraft} from '@/lib/studio/image-conversation-contract';
import {isStudioComparisonMismatch} from './conversation-comparison-recovery';
import {studioComparisonFailureGuidance} from './conversation-comparison-failure';

type Locale='en'|'fr'|'es';
const copy={
  en:{heading:'Current scenario estimates',scope:'Each video price is for one clip, not the whole film.',confirmation:'No quote or generation was created. Creation requires a fresh exact quote and your confirmation.',failed:'I could not verify compatible current prices.',constraints:'Requested requirements remain unchanged',duration:'No current option supports that duration as one clip. A supported clip plan still needs current pricing.',sound:'sound on',silent:'sound off',defaults:'default settings',baseline:'Current baseline',different:'settings differ from the baseline',saving:'lower than the baseline',missing:'Some requested options could not be priced.'},
  fr:{heading:'Prix estimés',scope:'Prix pour un seul clip.',confirmation:'Aucune génération lancée. Le devis exact sera à confirmer avant la création.',failed:'Je ne peux pas vérifier les prix actuels compatibles.',constraints:'Les exigences demandées restent inchangées',duration:'Aucune option actuelle ne prend en charge cette durée en un seul clip. Un découpage compatible doit encore être chiffré.',sound:'son activé',silent:'son désactivé',defaults:'réglages par défaut',baseline:'Référence tarifaire actuelle',different:'réglages différents de la référence',saving:'de moins que la référence',missing:'Certaines options demandées ne peuvent pas être chiffrées.'},
  es:{heading:'Estimaciones actuales del escenario',scope:'Cada precio de vídeo corresponde a un clip, no a toda la película.',confirmation:'No se ha creado ningún presupuesto ni generación. La creación requiere un nuevo presupuesto exacto y tu confirmación.',failed:'No puedo verificar precios actuales compatibles.',constraints:'Los requisitos solicitados siguen intactos',duration:'Ninguna opción actual admite esa duración en un solo clip. Un plan de clips compatible todavía necesita precios actuales.',sound:'sonido activado',silent:'sonido desactivado',defaults:'ajustes predeterminados',baseline:'Referencia de precio actual',different:'ajustes diferentes de la referencia',saving:'menos que la referencia',missing:'No se pueden verificar los precios de algunas opciones solicitadas.'},
} as const;
const settingLabels:Record<Locale,Record<string,string>>={
  en:{aspectRatio:'framing',durationSec:'duration',resolution:'resolution',audio:'sound',fps:'frame rate'},
  fr:{aspectRatio:'cadrage',durationSec:'durée',resolution:'résolution',audio:'son',fps:'cadence'},
  es:{aspectRatio:'encuadre',durationSec:'duración',resolution:'resolución',audio:'sonido',fps:'frecuencia'},
};
const bounded=(value:string,length:number)=>value.length>length?value.slice(0,length-1)+'…':value;

function settingSummary(settings:Readonly<Record<string,string|number|boolean|null>>,locale:Locale,option?:GenerationPriceOption,maxLength=280):string {
  const words=copy[locale];
  const duration=option?.outputDurationSec??settings.durationSec;
  const sound=option?.audio==='always_generated'?true:option?.audio==='unavailable'?false:settings.audio;
  const source=option?.sourceVideoOutput;
  const parts=[source?seedanceEditSourceLabel(source,locale):typeof duration==='number'?`${duration}s`:null,settings.resolution,source?null:settings.aspectRatio,
    typeof sound==='boolean'?(sound?words.sound:words.silent):null,
    ...Object.entries(settings).filter(([name,value])=>!['durationSec','resolution','aspectRatio','audio'].includes(name)&&value!==null)
      .map(([name,value])=>`${name}: ${String(value).slice(0,80)}`),
  ].filter(value=>value!==null&&value!==undefined);
  return bounded(parts.join(', '),maxLength);
}

/** A terminal read exposes its canonical result without purchasing a follow-up Response. */
export function studioCurrentComparisonReply(request:Extract<StudioActionRequest,{action:'pricing.compare'}>,result:StudioActionResult,completedEdits:number,locale:Locale='en'):ImageDraft {
  const words=copy[locale];
  const saved=completedEdits?locale==='fr'?`${completedEdits} modification(s) de montage enregistrée(s). `
    :locale==='es'?`${completedEdits} cambio(s) guardado(s) en la línea de tiempo. `:`Saved ${completedEdits} timeline edit${completedEdits===1?'':'s'}. `:'';
  if(!result.ok){
    const constraints=settingSummary(Object.fromEntries(request.settings.map(({name,value})=>[name,value])),locale);
    const reason=isStudioComparisonMismatch(result)?words.duration:studioComparisonFailureGuidance(request,result,locale);
    return {image:null,continuation:{reason:'action_limit',completedEdits,lastError:{code:result.error.code,message:result.error.message.slice(0,800)}},
      reply:projectStudioReply(`${saved}${words.failed} ${words.constraints}${constraints?`: ${constraints}`:''}. ${reason} ${words.confirmation}`)};
  }
  if(result.action!=='pricing.compare')throw new Error('STUDIO_COMPARISON_RESULT_REQUIRED');
  const {data}=result;
  const options=data.options.slice(0,3).map(option=>{
    const defaults=option.defaultedSettings.map(key=>settingLabels[locale][key]??key);
    const note=defaults.length===1 && option.defaultedSettings[0]==='resolution'
      ? request.modelOrder==='lowest_price'
        ? {en:'shared resolution',fr:'résolution commune',es:'resolución común'}[locale]
        : {en:'lowest verified price',fr:'prix le plus bas vérifié',es:'menor precio verificado'}[locale]
      : defaults.length?bounded(words.defaults+' · '+defaults.join(', '),100):null;
    const notes=[option.savings?`${option.savings.percent}% ${words.saving}${option.savings.configurationDiffers?`; ${words.different}`:''}`:null,
      note].filter(Boolean).join(' · ');
    const title=`- ${bounded(option.modelLabel,80)} · ${option.price.formattedAmount}`;
    const summary=settingSummary(option.settings,locale,option,Math.min(280,Math.max(80,460-title.length-notes.length)));
    const variants=studioResolutionPrices(option);
    return `${title} (${summary})${variants ? ` · ${variants}` : ''}${notes?` · ${notes}`:''}`;
  });
  const source=data.baseline;
  const sameModelAtFloor = source && data.options.length===1 && data.options[0].modelId===source.modelId
    && [data.options[0].price, ...(data.options[0].resolutionOptions??[]).map(row=>row.price)]
      .every(price=>price.currency===source.price.currency && price.amountCents>=source.price.amountCents);
  const floor = sameModelAtFloor ? (locale==='fr'?'Pour ces réglages, aucun prix inférieur vérifié sur ce modèle.'
    :locale==='es'?'No se verificó un precio inferior para este modelo con estos ajustes.':'No lower price was verified for this model with these settings.') : '';
  const baseline=data.baseline?bounded(`${words.baseline}: ${bounded(data.baseline.modelLabel,80)} ${data.baseline.price.formattedAmount} (${settingSummary(data.baseline.settings,locale,data.baseline)}).`,400):'';
  return {image:null,reply:projectStudioReply([
    `${saved}${words.heading} (${data.estimatedAt}). ${request.surface==='video'?words.scope:''}`,
    ...options,!options.length && request.maxPriceCents!=null ? (locale==='fr'?'Aucune option vérifiée dans ce budget.':locale==='es'?'Ninguna opción verificada dentro de ese presupuesto.':'No verified option within that budget.') : '',baseline,floor,(data.unavailable.length||data.excludedCurrencies?.length)&&(request.candidateModelIds?.length||request.baselineModelId||!options.length)?words.missing:'',
    request.surface==='video'&&data.options.slice(0,3).some(o=>o.settings.resolution==='480p')?studioPreviewGuidance(locale):'',
    words.confirmation,
  ].filter(Boolean).join('\n'))};
}
