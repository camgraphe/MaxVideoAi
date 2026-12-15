import type { ExampleRecreationSettings } from './example-recreation';
export type ExampleComparisonQuote = {engineId:string;brandId?:string;label:string;amountCents:number;currency:string;href:string;original:boolean;settings:ExampleRecreationSettings;changed:Array<'durationSec'|'resolution'|'aspectRatio'|'audio'>};
export type ExampleWatchDetail = {
  id:string;title:string;prompt:string;videoUrl:string;posterUrl:string|null;engineLabel:string;
  engineBrandId?:string;
  analyticsPath?:string|null;
  privatePreview?:true;
  watchHref:string;modelHref:string|null;recreateHref:string|null;aspectRatio:string;durationSec:number;hasAudio:boolean;
  requestedResolution?:string;
  historicalCost:{amountCents:number;currency:string}|null;
  inputPrice?:{amountCents:number;currency:string};
  scenario:ExampleRecreationSettings|null;quotes:ExampleComparisonQuote[];
  /** A text-only comparison can match output settings while omitting the original inputs. */
  textOnlyProposal?:true;
  references:Array<{key:string;label:string;url:string;alt:string;thumbUrl?:string;kind?:'image'|'video'|'audio'}>;
  context: {
    intro:string; promptBreakdown?:string|null; visualContext:string|null; negativePrompt:string|null; createdAt:string;
    details:Array<{key:string;label:string;value:string}>; controls:Array<{key:string;label:string;value:string}>;
    highlights:string[]; notes:string[]; engineDescription:string; engineBadges:string[];
    compareLinks:Array<{href:string;label:string;reason:string}>;
    keyframes:{start?:string|null;middle?:string|null;end?:string|null}|null;
  };
};
