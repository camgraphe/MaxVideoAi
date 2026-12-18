import {z} from 'zod';
import type {StudioConversationTimeline} from '@/lib/studio/conversation-editing-contract';

// A pointer into one saved sequence, never a media reference or permission to edit.
export const conversationFocusSchema = z.object({
  sequenceId: z.string().min(1).max(200),
  revision: z.number().int().nonnegative().safe(),
  clipId: z.string().min(1).max(200),
  kind: z.enum(['visual','audio']),
  position: z.number().int().positive().safe(),
  startFrame: z.number().int().nonnegative().safe(),
  fps: z.number().int().positive().max(60),
}).strict();

export type ConversationFocus = z.infer<typeof conversationFocusSchema>;

export function focusTimelineClip(data: StudioConversationTimeline, clipId: string): ConversationFocus | null {
  const clip = data.clips.find(item => item.id === clipId);
  if (!clip) return null;
  const audio = clip.kind === 'audio';
  const position = data.clips
    .filter(item => (item.kind === 'audio') === audio)
    .sort((a,b) => a.startFrame - b.startFrame || (a.track < b.track ? -1 : a.track > b.track ? 1 : 0))
    .findIndex(item => item.id === clip.id) + 1;
  return {sequenceId:data.sequenceId, revision:data.revision, clipId, kind:audio?'audio':'visual',
    position, startFrame:clip.startFrame, fps:data.fps};
}

export function timelineFocusMatches(focus: ConversationFocus, data: StudioConversationTimeline) {
  const current = focusTimelineClip(data, focus.clipId);
  return !!current && current.sequenceId === focus.sequenceId && current.revision === focus.revision &&
    current.position === focus.position && current.kind === focus.kind &&
    current.startFrame === focus.startFrame && current.fps === focus.fps;
}

export function timelineClock(seconds: number) {
  const time = Math.max(0, Math.floor(seconds + 1e-6));
  return Math.floor(time / 60) + ':' + String(time % 60).padStart(2,'0');
}

function timelineFocusName(focus: ConversationFocus, locale: string) {
  const audio = focus.kind === 'audio';
  const noun = audio ? (locale === 'fr' ? 'Son' : 'Audio') :
    locale === 'fr' ? 'Plan' : locale === 'es' ? 'Plano' : 'Shot';
  return noun + ' ' + focus.position;
}

// The chat records where the original request was made. The timeline shows
// the current cut, including an acknowledged undo or redo of the same clip.
export function timelineFocusLabel(focus: ConversationFocus, locale: string) {
  const at=locale==='fr'?' à ':locale==='es'?' en ':' at ';
  return timelineFocusName(focus,locale) + at + timelineClock(focus.startFrame / focus.fps);
}

export function timelineSelectionLabel(focus: ConversationFocus, locale: string, durationSec: number,
  sound?: {volume?:number;muted?:boolean}, audioTitle?:string) {
  const language=locale==='fr'||locale==='es'?locale:'en';
  const format=(value:number)=>value.toLocaleString(language,{maximumFractionDigits:2});
  const name=focus.kind==='audio'&&audioTitle?audioTitle:timelineFocusName(focus,language);
  const label=name+' · '+format(durationSec)+' s';
  if(!sound)return label;
  if(sound.muted)return label+(language==='fr'?' · Son coupé':language==='es'?' · Sin sonido':' · Muted');
  const volume=language==='es'?'Volumen':'Volume';
  return label+' · '+volume+' '+format(sound.volume??100)+(language==='en'?'%':' %');
}

// This playback bookmark is written by the server, never submitted as scope.
// A request made in plain language need not have had a manually selected clip.
export const savedEditSchema=z.object({
  sequenceId:z.string().min(1).max(200),
  clipId:z.string().min(1).max(200),
  beforeRevision:z.number().int().nonnegative().safe(),
  revision:z.number().int().nonnegative().safe(),
}).strict().refine(value=>value.revision>value.beforeRevision);
export type SavedEdit=z.infer<typeof savedEditSchema>;

// A small receipt from a successful guarded command, never from assistant prose.
const frame = z.number().int().min(0).max(5_184_000);
export const clipChangeSchema=z.object({
  revision:z.number().int().nonnegative().safe(),
  beforeHash:z.string().regex(/^[a-f0-9]{64}$/),
  restore:z.discriminatedUnion('kind',[
    z.object({kind:z.literal('trim'),edge:z.enum(['start','end']),durationFrames:frame.positive()}).strict(),
    z.object({kind:z.literal('move'),startFrame:frame}).strict(),
    z.object({kind:z.literal('gain'),volume:z.number().min(0).max(100)}).strict(),
  ]),
}).strict();
export type ClipChange=z.infer<typeof clipChangeSchema>;

type CutClip=Pick<StudioConversationTimeline['clips'][number],'id'|'track'|'startFrame'|'durationFrames'|'sourceInFrame'|'volume'|'muted'|'subtitle'>;
export function timelineCutSignature(clips: CutClip[]) {
  // Code-unit ordering is repeatable across locales and runtimes.
  return JSON.stringify([...clips].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map(clip=>[
    clip.id,clip.track,clip.startFrame,clip.durationFrames,clip.sourceInFrame,clip.volume??100,clip.muted??false,
    clip.subtitle?.documentId,clip.subtitle?.revision,
  ]));
}
