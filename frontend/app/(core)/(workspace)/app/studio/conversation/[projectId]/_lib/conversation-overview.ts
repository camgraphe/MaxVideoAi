import type {StudioConversationTimeline} from '@/lib/studio/conversation-editing-contract';
import {focusTimelineClip} from '@/lib/studio/conversation-focus';

type Clip=StudioConversationTimeline['clips'][number];
const capacity=5;

// A collapsed preview has about 150 pixels for stills. Use at most five
// representative frames per picture lane. Do not stretch a still over a
// gap, or remove or retime a clip in the underlying sequence.
function pictureSamples(clips:Clip[]) {
  if(clips.length<=capacity)return clips;
  const slots:Clip[]=[];
  for(let i=0;i<capacity;i++){
    const from=Math.floor(i*clips.length/capacity);
    const to=Math.floor((i+1)*clips.length/capacity);
    const group=clips.slice(from,to);
    const first=group[0],last=group[group.length-1];
    const sample=group[Math.floor((group.length-1)/2)];
    const continuous=group.every((clip,j)=>!j||group[j-1].startFrame+group[j-1].durationFrames===clip.startFrame);
    slots.push(continuous?{...sample,startFrame:first.startFrame,durationFrames:last.startFrame+last.durationFrames-first.startFrame}:sample);
  }
  return slots;
}

// The lanes are saved tracks. Their position identifies the track, not a
// guess at whether a sound is speech, music or an effect.
export function montageOverview(sequence:StudioConversationTimeline) {
  const end=sequence.clips.reduce((last,c)=>Math.max(last,c.startFrame+c.durationFrames),0);
  const pictures=new Map<string,Clip[]>(),sounds=new Map<string,Clip[]>();
  let shots=0,audio=0;
  for(const clip of sequence.clips) {
    const isSound=clip.kind==='audio';
    const group=isSound?sounds:pictures;
    if(isSound)audio++;else shots++;
    const lane=group.get(clip.track);
    if(lane)lane.push(clip);
    else group.set(clip.track,[clip]);
  }
  const lanes=(group:Map<string,Clip[]>,visual:boolean)=>Array.from(group.keys()).sort().map(track=>{
    const clips=group.get(track)!.sort((a,b)=>a.startFrame-b.startFrame);
    return {
      track,clips:(visual?pictureSamples(clips):clips).map(clip=>({
        id:clip.id,left:end?100*clip.startFrame/end:0,width:end?100*clip.durationFrames/end:0,
        // A missing poster can show Milo's real shot number, never a
        // sampled group's index or the order of the raw media.
        ...(visual&&shots<=capacity?{shot:focusTimelineClip(sequence,clip.id)?.position}:{}),
        quiet:!!clip.muted||clip.volume===0||!!sequence.mutedAudioTracks?.includes(clip.track),
      })),
    };
  });
  return {end,shots,audio,pictures:lanes(pictures,true),sounds:lanes(sounds,false)};
}

export function soundColor(track:string) {
  if(track==='audio')return 'teal';
  const suffix=/^audio-(\d+)$/.exec(track);
  return suffix?(['teal','violet','gold','sky'] as const)[(Number(suffix[1])-1)%4]:'teal';
}
