import { z } from 'zod';

export const sourceKinds = ['page','search','youtube'] as const;
export type SourceKind = typeof sourceKinds[number];
export type PublicSource =
  | {kind:'page'; url:string}
  | {kind:'youtube'; url:string; start:number}
  | {kind:'search'; query:string};
export type SourceIssue = 'private'|'multiple'|'inaccessible'|'unavailable'|'timeout'|'no_evidence'|'rejected'|'incomplete'|'unverified'|'upstream'|'lite';
export type SourceIntent = PublicSource | {issue:SourceIssue};
export const notesSchema = z.object({
  summary: z.string().trim().min(1).max(3600),
  links: z.array(z.object({url:z.string().min(1).max(768), title:z.string().min(1).max(120)}).strict()).min(1).max(5),
  start: z.number().int().nonnegative().optional(),
  audio: z.boolean().optional(),
}).strict();
export type SourceNotes = z.infer<typeof notesSchema>;
export type SourceContext = {kind: SourceKind; notes: SourceNotes};
export type SourceResult = SourceContext | {issue:SourceIssue} | {help:SourceKind};
export type Receipt = {
  requestId?:string; model?:string; tariff?:string; input?:number; output?:number;
  video?:number; audio?:number; searches?:number;
  cached?:number; cacheWrites?:number; cachedAudio?:number;
  min?:number; max?:number;
};
export type Reading = {receipt:Receipt} & (
  | {notes: SourceNotes}
  | {issue: Exclude<SourceIssue,'private'|'multiple'|'lite'>; unknown?:boolean}
);
export type SourceReader = (source:PublicSource,signal:AbortSignal)=>Promise<Reading>;
export type Language = 'en'|'fr'|'es';
export const providers = {
  page: {name:'site', model:null},
  search: {name:'openai', model:'gpt-6.1-terra'},
  youtube: {name:'google', model:'gemini-3.1-flash-lite'},
} as const;
export function cleanText(value:string,limit:number) {
  return value.replace(/[\p{Cc}\p{Cf}]/gu,' ').replace(/\s+/g,' ').trim().slice(0,limit).replace(/[\uD800-\uDBFF]$/u,'');
}
