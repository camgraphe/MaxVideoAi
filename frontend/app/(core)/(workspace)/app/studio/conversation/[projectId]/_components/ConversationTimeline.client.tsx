'use client';
import {useCallback,useEffect,useImperativeHandle,useMemo,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import type {ImageConversationTurn} from '@/lib/studio/image-conversation-contract';
import {useConversationCut,useTimelineScale} from '../_hooks/useConversationCut';
import {soundColor} from '../_lib/conversation-overview';
import {audioAfterPicture,editClock,lockedTracks} from '../_lib/conversation-cut';
import type {StudioConversationTimeline} from '@/lib/studio/conversation-editing-contract';
import {focusTimelineClip,timelineFocusMatches,timelineClock,timelineSelectionLabel,type ConversationFocus} from '@/lib/studio/conversation-focus';
import {PanelRightClose,MessageCircle,Camera,Plus,Play,SkipBack,SkipForward,Clapperboard,Music2,Scissors,LockKeyhole,Undo2,Redo2,ZoomIn,Minimize2,Pause,X,ChevronUp,ChevronDown,Trash2,PanelBottomClose,PanelBottomOpen,Replace} from 'lucide-react';
import {useI18n} from '@/lib/i18n/I18nProvider';
import {resolveStudioCopy} from '../../../_lib/studio-copy';
import {useConversationTimeline} from '../_hooks/useConversationTimeline';
import {useWorkspaceTimelinePlayback} from '../../../_shared/_hooks/useWorkspaceTimelinePlayback';
import {useProgramPlaybackSync} from '../../../_shared/_components/viewer/useProgramPlaybackSync';
import {ProgramPlaybackLayers} from '../../../_shared/_components/viewer/ProgramPlaybackLayers';
import {applyConversationTimelineEdit,conversationMonitorTime,conversationLibraryInsertTiming,type ConversationTimelineEdit} from '@/lib/studio/conversation-timeline-editing';
import type {ImageLibraryAsset} from '@/lib/studio/image-library';
import type {WorkspaceTimelineItem} from '../../../_shared/_lib/workspace-types';
import styles from '../conversation-timeline.module.css';
import {ConversationSubtitlePicker,ConversationSubtitlePreview,ConversationSequenceSubtitles} from './ConversationSubtitles.client';
import {ConversationExport} from './ConversationExport.client';
import {consumeConversationMediaRenewal} from '@/lib/studio/conversation-preview-access';
import type {StudioProjectTimelineExport} from '@/server/timeline-exports/contracts';
import {readMediaFacts} from '@/lib/media-identity';
import {isWorkspaceTimelineAudioTrack} from '../../../_shared/_lib/workspace-timeline-tracks';
import {ConversationTrim,useConversationTrim} from './ConversationTrim.client';
import {ImageReferenceLibrary} from './ImageReferenceLibrary.client';

type Drag = {clip: WorkspaceTimelineItem;edge: 'start'|'end'|null;x: number;scale:number;revision:number;edit?: ConversationTimelineEdit};
// Use precisely the same access policy for the strip, chat pointer and poster.
function clipThumbnail(item:WorkspaceTimelineItem) {
  if(item.mediaKind==='audio'||item.mediaAccessError)return undefined;
  return (item.mediaAccessRequired?item.thumbnailAccessUrl:item.thumbnailUrl)??undefined;
}

export function ConversationTimeline({onAttachFrame,accountKey,projectId,projectName,refreshKey,onOpenLibrary,insertion,exportAvailable = false,exportPending = false,exportJobs = [],onExportChange,visible = true,trial=false,offline=false,editOpen=false,linkedFocus,pauseRef,onSwitch,onDiscuss,onView,onPosters,onBusy,onInsertionDone,lastMiloEdit,review}: {
  onAttachFrame?:(frame:File)=>void;
  pauseRef?:React.Ref<()=>void>;
  editOpen?:boolean;linkedFocus?:ConversationFocus;onSwitch?:(open:boolean)=>void;
  onInsertionDone?:(pending:null)=>void;
  onPosters?:(posters:ReadonlyMap<string,string>|undefined)=>void;
  onBusy?:(busy:boolean)=>void;
  review?:{clipId:string;revision:number};lastMiloEdit?:ImageConversationTurn;trial?:boolean; offline?:boolean; mobile?:boolean; onDiscuss?:(focus?:ConversationFocus,thumbnail?:string)=>void; onView?:(data:StudioConversationTimeline|undefined)=>void;
  accountKey: string;projectId: string;projectName: string;refreshKey: unknown;onOpenLibrary: (trigger: HTMLButtonElement) => void;insertion?: {key: string;asset: ImageLibraryAsset} | null;exportAvailable?: boolean;exportPending?: boolean;exportJobs?: StudioProjectTimelineExport[];onExportChange: () => void;visible?: boolean}) {
  const router = useRouter();
  const {dictionary,locale} = useI18n();
  const t = useCallback((en: string,fr: string,es=en) => locale === 'fr' ? fr : locale === 'es' ? es : en,[locale]);
  const copy = useMemo(() => resolveStudioCopy(dictionary),[dictionary]);
  const timeline = useConversationTimeline(projectId,refreshKey);
  const {view,edit} = timeline;
  const {commit,history,replay}=useConversationCut(timeline,trial,lastMiloEdit);
  const seenReview=useRef(review);
  useEffect(()=>{
    const current=timeline.legacy||timeline.error?undefined:view;
    onView?.(current?.data);
    if(!onPosters)return;
    const posters=new Map<string,string>();
    current?.items.forEach(item=>{
      const thumb=clipThumbnail(item);
      if(thumb)posters.set(item.id,thumb);
    });
    onPosters(current?posters:undefined);
  },[onView,onPosters,view,timeline.legacy,timeline.error]);
  const [monitor,setMonitor] = useState(false);
  const [expanded,setExpanded] = useState<boolean | null>(null);
  const [manualInspector,setInspecting] = useState(false);
  const [manualSelection,setSelected] = useState<string | null>(null);
  const targetClip=linkedFocus&&view&&timelineFocusMatches(linkedFocus,view.data)?linkedFocus.clipId:null;
  const selected=trial?targetClip:manualSelection;
  const inspecting=trial?!!targetClip:manualInspector;
  const [preview,setPreview] = useState<WorkspaceTimelineItem[] | null>(null);
  const [creating,setCreating] = useState(false);
  const [frameNotice,setFrameNotice] = useState<'pending'|'unavailable'|null>(null);
  const [localError,setLocalError] = useState<string | null>(null);
  const [trimEdge,setTrimEdge] = useState<'start'|'end'>('end');
  const [replacement,setReplacement] = useState<{clipId:string;revision:number}|null>(null);
  const replacementTrigger = useRef<HTMLButtonElement|null>(null);
  const drag = useRef<Drag | null>(null);
  const starterKey = useRef<string | null>(null);
  const handledInsertion = useRef<string | null>(null);
  const added=useRef<{assetId:string;revision:number}|null>(null);
  const renewalAttempts = useRef(new Set<string>());
  const timelineExpanded = trial ? editOpen : expanded ?? !!view?.items.length;
  const trim = useConversationTrim(view,selected,trial && visible && timelineExpanded && !timeline.error);
  const trimming=!!trim.active;
  useEffect(()=>{onBusy?.(timeline.busy||trimming);},[onBusy,timeline.busy,trimming]);
  const items = useMemo(() => trim.preview ?? preview ?? view?.items ?? [],[trim.preview,preview,view]);
  const visuals=items.filter(item=>item.mediaKind!=='audio').length;
  const tail = useMemo(() => trial ? audioAfterPicture(view?.data,locale) : null,[trial,view?.data,locale]);
  const playable = items.length>0;
  useEffect(()=>{
    if(trial&&editOpen&&playable&&!timeline.error)setMonitor(true);
  },[trial,editOpen,playable,timeline.error]);
  const settings = timeline.view?.settings ?? {fps: 30 as const,aspectRatio: '16:9' as const,resolution: '720p' as const};
  const fps = settings.fps;
  const [aspectWidth,aspectHeight] = settings.aspectRatio.split(':').map(Number);
  const duration = items.reduce((end,item) => Math.max(end,item.startSec+item.durationSec),0);
  const cuts = useMemo(() => Array.from(new Set(items.flatMap(item => [item.startSec,item.startSec+item.durationSec]))).sort((a,b) => a-b),[items]);
  const playback = useWorkspaceTimelinePlayback({projectFps: fps,studioNotices: copy.notices,timelineDurationSec: duration,timelineCutPoints: cuts,onNotice: setLocalError,onResetExportRangeMode: () => {}});
  useEffect(()=>{setFrameNotice(null);},[monitor,playback.playheadSec,view?.data.revision,selected]);
  // Following the playhead must never silently select a target in Milo.
  const selectFromPlayback = useCallback((id:string)=>{if(!trial)setSelected(id);},[trial]);
  const layers = useProgramPlaybackSync({isPlaying: monitor && playback.isTimelinePlaying,items,playheadSec: conversationMonitorTime(playback.playheadSec,duration,fps),projectSettings: settings,selectedItemId: selected,onSelectItem: selectFromPlayback,onSendSnapshotToCanvas: snapshot => {
    if (!onAttachFrame) return;
    // Use only decoded pixels. A source URL or an entire video must never become a photo attachment.
    const jpeg=snapshot.dataUrl?.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/)?.[1];
    if(!jpeg){setFrameNotice(snapshot.pendingFrame?'pending':'unavailable');return;}
    const bytes=Uint8Array.from(atob(jpeg),char=>char.charCodeAt(0));
    const frame=new File([bytes],`plan-${snapshot.timecode.replace(/[^0-9]+/g,'-')}.jpg`,{type:'image/jpeg'});
    // The player is already paused. Attaching a frame must keep this image
    // and the playhead visible while the user describes it in the chat.
    setFrameNotice(null);
    if (!trial) {closeMonitor();trim.cancel();setExpanded(false);}
    onAttachFrame(frame);
  }});
  const stopPlayback = playback.stopTimelinePlayback;
  useImperativeHandle(pauseRef,()=>stopPlayback,[stopPlayback]);
  const unavailablePlayingClip = items.find(item => item.mediaKind !== 'audio' && item.mediaAccessError && item.startSec <= playback.playheadSec && item.startSec+item.durationSec > playback.playheadSec);
  useEffect(() => {
    if (!monitor || !unavailablePlayingClip) return;
    stopPlayback();setMonitor(false);
    setLocalError(unavailablePlayingClip.mediaAccessError === 'MEDIA_DELETED' ? t('Media deleted. Replace or remove this clip.','Média supprimé. Remplacez ou retirez ce clip.') : t('Media unavailable. Replace or remove this clip.','Média indisponible. Remplacez ou retirez ce clip.'));
  },[monitor,unavailablePlayingClip,stopPlayback,t]);
  const fullDuration = view?.items.reduce((end,item)=>Math.max(end,item.startSec+item.durationSec),0)??0;
  const zoom=useTimelineScale(trial,timelineExpanded&&!!items.length,trim.active?fullDuration:duration,playback.playheadSec,playback.isTimelinePlaying);
  const {scale:pixelsPerSecond,width,tick,scroll}=zoom;
  const showTrack=useCallback((clipId:string)=>{
    const pane=scroll.current;
    if(!pane)return;
    const match=Array.from(pane.querySelectorAll<HTMLElement>('[data-timeline-item]'))
      .find(el=>el.dataset.timelineItem===clipId);
    if(!match)return;
    const box=pane.getBoundingClientRect(),clip=match.getBoundingClientRect();
    // Only scroll the tracks. Scrolling the whole page can hide the message.
    if(clip.top<box.top)pane.scrollTop+=clip.top-box.top;
    else if(clip.bottom>box.bottom)pane.scrollTop+=clip.bottom-box.bottom;
  },[scroll]);
  useEffect(()=>{
    if(visible&&trial&&targetClip)showTrack(targetClip);
  },[visible,trial,targetClip,showTrack]);
  const needsZoom = !zoom.fit || items.some(item=>item.durationSec*pixelsPerSecond < 80);
  const chosen = items.find(item => item.id === selected);
  const selection=trial && chosen && view ? focusTimelineClip(view.data,chosen.id) : null;
  const chosenLocked = !!chosen && !!view?.data.lockedTracks?.includes(chosen.track);
  const replacementClip = view?.items.find(item => item.id === replacement?.clipId);
  const positions = useMemo(()=>{
    const map=new Map<string,number>();
    let shot=0,sound=0;
    for(const clip of [...(view?.data.clips??[])].sort((a,b)=>a.startFrame-b.startFrame||(a.track<b.track?-1:a.track>b.track?1:0))){
      map.set(clip.id,clip.kind==='audio'?++sound:++shot);
    }
    return map;
  },[view?.data.clips]);
  const tracks = [...(!trial||items.some(item=>item.track==='video')?['video' as const]:[]),...Array.from(new Set(items.filter(item=>item.track!=='video').map(item=>item.track))).sort()];
  // A chat attachment is only a reference. The separate, deliberate Add
  // action passes its owned asset ID, never a remote URL, to this command.
  useEffect(() => {
    if (!insertion || handledInsertion.current===insertion.key || !view) return;
    handledInsertion.current=insertion.key;
    const asset=insertion.asset;
    const kind=asset.kind??'image';
    if(trial&&(timeline.busy||timeline.error||trim.active)){
      setLocalError(t('Finish the current edit, then add your media again.','Termine la modification en cours, puis ajoute à nouveau le média.'));
      onInsertionDone?.(null);return;
    }
    const timing=conversationLibraryInsertTiming({kind,mediaFacts:asset.mediaFacts,timelineDurationSec:fullDuration,fps});
    if(!timing) {
      setLocalError(t('Wait for a measured duration before adding this media.','La durée de ce média n’est pas encore disponible.'));
      onInsertionDone?.(null);return;
    }
    if(!trial)setExpanded(true);setLocalError(null);
    void edit({kind:'insert',ref:{type:'asset',assetId:asset.assetId,kind},...timing},revision=>{
      if(trial)added.current={assetId:asset.assetId,revision};
    }).finally(()=>onInsertionDone?.(null));
  },[insertion,view,edit,fullDuration,fps,t,trial,timeline.busy,timeline.error,onInsertionDone,trim.active]);
  function openMonitor() {if(!trial)setExpanded(true);if (!monitor) {renewalAttempts.current.clear();setLocalError(null);}setMonitor(true);}
  function seek(second: number) {playback.stopTimelinePlayback();playback.setPlayheadSec(Math.max(0,Math.min(duration,Math.round(second*fps)/fps)));openMonitor();}
  function closeMonitor() {playback.stopTimelinePlayback();setMonitor(false);renewalAttempts.current.clear();}
  function replaceFromLibrary(asset:ImageLibraryAsset):true|string {
    if (!replacement || !view || !replacementClip || view.data.revision !== replacement.revision) return t('The film changed. Close the library and select the clip again.','Le film a changé. Fermez la bibliothèque et sélectionnez à nouveau le clip.');
    if (timeline.busy || view.data.lockedTracks?.includes(replacementClip.track)) return t('This track is locked or saving. Try again when it is available.','Cette piste est verrouillée ou en cours d’enregistrement. Réessayez lorsqu’elle sera disponible.');
    const kind = asset.kind ?? 'image';
    if (isWorkspaceTimelineAudioTrack(replacementClip.track) !== (kind === 'audio')) return t('Choose audio for an audio track, or an image or video for a visual track.','Choisissez un audio pour une piste audio, ou une image ou vidéo pour une piste visuelle.');
    const facts = readMediaFacts(asset.mediaFacts);
    if (kind !== 'image' && facts?.source === 'probe' && typeof facts.durationSec === 'number' && Math.floor(facts.durationSec*fps+1e-6) < Math.round(replacementClip.durationSec*fps)) return t('This media is too short for the selected clip. Choose a longer source.','Ce média est trop court pour le clip sélectionné. Choisissez une source plus longue.');
    setLocalError(null);setReplacement(null);
    void edit({kind:'replace',clipId:replacementClip.id,ref:{type:'asset',assetId:asset.assetId,kind},sourceInFrame:0});
    return true;
  }
  useEffect(() => {
    if (!visible) {stopPlayback();setMonitor(false);renewalAttempts.current.clear();}
  }, [visible, stopPlayback]);
  // Closing a sheet or changing the selection discards an unconfirmed trim.
  const cancelTrim = trim.cancel;
  useEffect(()=>{cancelTrim();},[cancelTrim,visible,selected,timelineExpanded,view?.data.revision]);
  const seekTo=playback.setPlayheadSec;
  // Show the first or the last retained frame, never the next shot. The preview
  // plays from the selected cut when the client deliberately presses Play.
  const cutFrame=trim.active && chosen ? Math.round(chosen.startSec*fps)+
    (trim.active.edge==='end'?Math.max(0,Math.round(chosen.durationSec*fps)-1):0) : undefined;
  useEffect(()=>{
    if(cutFrame===undefined)return;
    stopPlayback();seekTo(cutFrame/fps);
  },[cutFrame,trim.active?.edge,stopPlayback,seekTo,fps]);
  const position=trimming?editClock(playback.playheadSec,locale,true):timelineClock(playback.playheadSec);
  useEffect(()=>{
    const request=added.current;
    if(!request||!view||view.data.revision<request.revision)return;
    added.current=null;
    const clip=view.data.clips.findLast(item=>item.ref?.type==='asset'&&item.ref.assetId===request.assetId);
    if(clip&&view.data.revision===request.revision){
      stopPlayback();seekTo(clip.startFrame/fps);showTrack(clip.id);
    }
  },[view,stopPlayback,seekTo,fps,showTrack]);
  useEffect(()=>{
    if (!visible || !review || review===seenReview.current || !view || !trial)return;
    seenReview.current=review;
    const target=view.items.find(item=>item.id===review.clipId);
    if(review.revision!==view.data.revision)return;
    if(!target)return;
    stopPlayback();seekTo(target.startSec);setMonitor(!target.mediaAccessError);showTrack(target.id);
  },[visible,review,view,trial,seekTo,stopPlayback,showTrack]);
  function mediaFailure(item: WorkspaceTimelineItem) {
    playback.stopTimelinePlayback();
    if (consumeConversationMediaRenewal(item,renewalAttempts.current)) {
      void timeline.refresh({renewMediaId: item.id});
      return;
    }
    setMonitor(false);
    setLocalError(t('This clip could not be played. Reopen the monitor to retry, or remove it from the film.','Ce clip ne peut pas être lu. Rouvrez le moniteur pour réessayer, ou retirez-le du film.'));
  }
  function saveVolume(input: HTMLInputElement) {
    if (chosen && !chosenLocked && Number(input.value) !== (chosen.audioMix?.volume ?? 100)) void commit({kind: 'gain',clipId: chosen.id,volume: Number(input.value)});
  }
  function startDrag(event: React.PointerEvent<HTMLButtonElement>,clip: WorkspaceTimelineItem,edge: Drag['edge']) {
    if (!view || timeline.busy || view.data.lockedTracks?.includes(clip.track)) return;
    if (trial) return;
    setInspecting(true);event.stopPropagation();event.currentTarget.setPointerCapture(event.pointerId);setSelected(clip.id);seek(clip.startSec);drag.current = {clip,edge,x: event.clientX,scale:pixelsPerSecond,revision:view.data.revision};
  }
  function moveDrag(event: React.PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || !timeline.view) return;
    if (current.revision!==timeline.view.data.revision) {drag.current=null;setPreview(null);return;}
    const delta = Math.round((event.clientX-current.x)/current.scale*fps);
    if (!delta || Math.abs(event.clientX-current.x)<3) {delete current.edit;setPreview(null);return;}
    const edit: ConversationTimelineEdit = current.edge ? {kind: 'trim',clipId: current.clip.id,edge: current.edge,durationFrames: Math.max(fps,Math.round(current.clip.durationSec*fps)+(current.edge === 'start' ? -delta : delta))} : {kind: 'move',clipId: current.clip.id,startFrame: Math.max(0,Math.round(current.clip.startSec*fps)+delta)};
    try {
      setPreview(applyConversationTimelineEdit(timeline.view.items,edit,fps,lockedTracks(timeline.view)));
      current.edit = edit;setLocalError(null);
    } catch (failure) {
      delete current.edit;setPreview(null);setLocalError(failure instanceof Error ? failure.message : 'EDIT_UNAVAILABLE');
    }
  }
  function endDrag() {
    const current=drag.current;
    drag.current=null;
    if (current?.edit && current.revision===view?.data.revision) void commit(current.edit).finally(()=>setPreview(null));
    else setPreview(null);
  }
  function switchToChat() {
    stopPlayback();trim.cancel();onSwitch?.(false);
  }
  useEffect(()=>{
    if(!trial||!editOpen)return;
    const onKey=(event:KeyboardEvent)=>{
      if(event.key!=='Escape'||event.defaultPrevented||event.isComposing||document.querySelector('dialog:modal,[aria-haspopup][aria-expanded=true]')||event.target instanceof HTMLTextAreaElement)return;
      event.preventDefault();
      if(trimming)cancelTrim();
      else onSwitch?.(false);
    };
    document.addEventListener('keydown',onKey);
    return ()=>document.removeEventListener('keydown',onKey);
  },[trial,editOpen,trimming,cancelTrim,onSwitch]);
  const steps=items.filter(item=>!visuals||item.mediaKind!=='audio').sort((a,b)=>a.startSec-b.startSec);
  const previous=steps.findLast(item=>item.startSec<playback.playheadSec-0.5/fps);
  const next=steps.find(item=>item.startSec>playback.playheadSec+0.5/fps);
  function jumpTo(item:WorkspaceTimelineItem|undefined,linkToDraft=false) {
    if(!item||timeline.busy||trimming)return;
    if(!item.mediaAccessError)seek(item.startSec);else closeMonitor();
    if(linkToDraft)discuss(item);
  }
  // Selection is distinct from transport. Pointing at the paused picture
  // keeps this frame visible and never captures or uploads its pixels.
  function discuss(item:WorkspaceTimelineItem) {
    if(!view||!onDiscuss||timeline.error||timeline.busy||trimming)return;
    const target=focusTimelineClip(view.data,item.id);
    if(!target)return;
    showTrack(item.id);
    onDiscuss(target,clipThumbnail(item));
  }
  // During a dissolve or an overlay the picture alone is ambiguous.
  // Leave the individual track buttons available instead of guessing.
  const visibleLayers=trial && monitor && !playback.isTimelinePlaying && !trimming && onDiscuss &&
    !timeline.error && !localError && !timeline.busy ? layers.playbackLayers.filter(layer=>layer.isVisible) : [];
  const visibleShot=visibleLayers.length===1 ? visibleLayers[0].item : undefined;
  const shotName=(n:number)=>t('Shot ','Plan ','Plano ')+n;
  const visibleNumber=visibleShot && positions.get(visibleShot.id);
  const editLabel=t('Edit this shot','Modifier ce plan','Editar este plano');
  async function startFilm() {
    setCreating(true);setLocalError(null);starterKey.current ??= crypto.randomUUID();
    try {const response = await fetch('/api/studio/conversation-projects',{method: 'POST',headers: {'content-type': 'application/json'},body: JSON.stringify({name: projectName+' · Film',idempotencyKey: starterKey.current})});const result = await response.json();if (!response.ok || !result.ok) throw new Error(result.error);router.push('/app/studio/conversation/'+encodeURIComponent(result.result.projectId));}
    catch (failure) {setLocalError(failure instanceof Error ? failure.message : 'PROJECT_UNAVAILABLE');}
    finally {setCreating(false);}
  }
  const subtitleControls=!!items.length && view && <ConversationSequenceSubtitles projectId={projectId}
    sequenceId={view.data.sequenceId} revision={view.data.revision} attached={view.sequenceSubtitle}
    busy={timeline.busy} edit={timeline.edit} locale={locale}/>;
  const fold=trial&&editOpen&&<button type="button" className={styles.foldEdit} onClick={switchToChat}
    aria-label={t('Hide edit','Réduire le montage','Ocultar montaje')} aria-controls="milo-edit" aria-expanded
    title={t('Hide edit (Esc)','Réduire le montage (Échap)','Ocultar montaje (Esc)')}>
    <PanelRightClose size={17}/><PanelBottomClose size={17}/><b>{t('Hide','Réduire','Ocultar')}</b>
  </button>;
  // Keep the loaded revision and playback position, without mounting each
  // clip, thumbnail and media element under a closed conversation preview.
  if(trial&&!editOpen&&!timeline.legacy&&!timeline.error&&!localError){
    return <footer hidden id="milo-edit" data-trial="" data-expanded={false} data-revision={timeline.view?.data.revision}
      aria-label={t('Film timeline','Timeline du film')}/>;
  }
  if (timeline.legacy && trial) return !editOpen ? null : <footer className={styles.footer} id="milo-edit" data-trial="">
    <div className={styles.emptyEdit}>
      <strong>{t('Editing is unavailable for this project','Le montage est indisponible pour ce projet')}</strong>
      <p>{t('Your conversation and files are still available.', 'Tu peux toujours retrouver la conversation et tes fichiers.')}</p>
      {fold}
    </div>
  </footer>;
  if (timeline.legacy) return <footer className={styles.footer}><p>{t('Keep this project. Start a new film to use the connected timeline.','Ce projet reste conservé. Lancez un nouveau film pour utiliser la timeline connectée.')}</p><button disabled={creating} onClick={() => void startFilm()}>{t('Start a film','Commencer un film')}</button>{localError && <p role="alert">{localError}</p>}</footer>;
  return <footer className={styles.footer} id={trial?'milo-edit':undefined} data-trial={trial||undefined}
    data-many-sounds={trial&&tracks.filter(isWorkspaceTimelineAudioTrack).length>2||undefined}
    data-monitor-open={trial&&monitor||undefined} data-history={trial&&!!history||undefined} data-problem={trial&&!!(localError||timeline.error)||undefined} data-trimming={trim.active?true:undefined} data-fit={trial&&zoom.fit||undefined} data-empty={!items.length} data-expanded={timelineExpanded} data-revision={timeline.view?.data.revision} aria-label={t('Film timeline','Timeline du film')}>
    {fold&&<div className={styles.previewBar}>
      <strong>{t('Edit','Montage','Montaje')}</strong>
      {fold}
    </div>}
    {monitor && items.length > 0 && <div className={styles.monitorRow} style={trial?{'--ratio':aspectWidth/aspectHeight} as React.CSSProperties:undefined} data-audio-only={trial&&!visuals||undefined}>
      <div className={styles.monitor} style={{aspectRatio: settings.aspectRatio.replace(':','/')}} aria-label={t('Film monitor','Moniteur du film')}>
        <ProgramPlaybackLayers allowFrameCapture={trial} copy={copy.viewer.monitor} {...layers} mediaReloadKeys={timeline.mediaReloadKeys} onMediaAccessError={mediaFailure} />
        {trial&&!visuals&&<div className={styles.soundOnly}>
          <Music2 size={26}/><span>{chosen?.title??t('Audio preview','Écoute du montage')}</span>
        </div>}
        {visibleShot && visibleNumber && !visibleShot.mediaAccessError && visibleShot.id!==selected &&
          <button type="button" className={styles.pickShot}
            data-captions={!!(view?.sequenceSubtitle||visibleShot.subtitle)||undefined}
            aria-label={editLabel+' · '+shotName(visibleNumber)}
            title={t('Select this shot in the chat','Sélectionner ce plan dans le message','Seleccionar este plano en el mensaje')}
            onClick={()=>discuss(visibleShot)}>
            <span><MessageCircle size={15}/><b>{editLabel}</b><small>{shotName(visibleNumber)}</small></span>
          </button>}
        <ConversationSubtitlePreview document={timeline.view?.sequenceSubtitle?.document} items={items} timeMs={conversationMonitorTime(playback.playheadSec,duration,fps)*1000}/>
      </div>
      {onAttachFrame && !trim.active && !timeline.busy && !timeline.error && layers.playbackLayers.filter(layer=>layer.isVisible).length===1 && <button type="button" className={styles.attachFrame}
        title={t('Attach this frame to your next message','Joindre cette image au prochain message','Adjuntar esta imagen al próximo mensaje')}
        aria-label={t('Attach this frame to your next message','Joindre cette image au prochain message','Adjuntar esta imagen al próximo mensaje')}
        onClick={()=>{stopPlayback();layers.handleSendSnapshotToCanvas();}}>
        <Camera size={16}/><span>{t('Attach frame','Joindre l’image','Adjuntar imagen')}</span>
      </button>}
      {!trial&&<button className={styles.close} aria-label={t('Collapse monitor','Replier le moniteur')} onClick={closeMonitor}><X size={16}/></button>}
    </div>}
    <div className={styles.tools}>
      {!trial && <button className={styles.timelineToggle} aria-expanded={timelineExpanded} aria-controls="studio-timeline-tracks" aria-label={timelineExpanded ? t('Collapse timeline','Replier la timeline') : t('Open timeline','Ouvrir la timeline')} onClick={() => {if(timelineExpanded)closeMonitor();setExpanded(!timelineExpanded);}}>{timelineExpanded ? <PanelBottomClose size={16}/> : <PanelBottomOpen size={16}/>}<strong>Timeline</strong></button>}
      {trial&&timelineExpanded&&playable&&!trimming&&<button className={styles.step} type="button" disabled={!previous||timeline.busy}
        aria-label={t('Previous shot','Plan précédent')} onClick={()=>jumpTo(previous)}><SkipBack size={16}/></button>}
      {(!trial||timelineExpanded&&playable)&&<button type="button" className={trial?styles.play:undefined} disabled={!items.length} aria-label={playback.isTimelinePlaying ? t('Pause film','Mettre le film en pause') : t('Play film','Lire le film')} onClick={() => {
        openMonitor();
        if(trim.active&&chosen&&!playback.isTimelinePlaying)seekTo(chosen.startSec);
        playback.handleToggleTimelinePlayback();
      }}>{playback.isTimelinePlaying ? <Pause size={17}/> : <Play size={17}/>}</button>}
      {trial&&timelineExpanded&&playable&&!trimming&&<button className={styles.step} type="button" disabled={!next||timeline.busy}
        aria-label={t('Next shot','Plan suivant')} onClick={()=>jumpTo(next)}><SkipForward size={16}/></button>}
      {trial ? timelineExpanded&&playable&&<span className={styles.summary}>
        {position} / {editClock(duration,locale)}
      </span> : <span>{playback.playheadSec.toFixed(1)} / {duration.toFixed(1)} s</span>}
      {history && !trim.active && <button className={styles.undo} type="button" disabled={timeline.busy}
        aria-label={history.direction==='undo'?t('Undo last edit','Annuler la dernière modification'):t('Redo last edit','Rétablir la dernière modification')}
        onClick={replay}>{history.direction==='undo'?<Undo2 size={16}/>:<Redo2 size={16}/>}
        <strong>{history.direction==='undo'?t('Undo','Annuler'):t('Redo','Rétablir')}</strong></button>}
      {trial && timelineExpanded && needsZoom && !!items.length && !trim.active && <button type="button" className={styles.zoom}
        aria-label={zoom.fit?t('Zoom in','Agrandir la timeline'):t('Fit entire edit','Voir tout le montage')}
        title={zoom.fit?t('Zoom in','Agrandir la timeline'):t('Fit entire edit','Voir tout le montage')}
        onClick={zoom.toggle}>{zoom.fit?<ZoomIn size={16}/>:<Minimize2 size={16}/>}</button>}
      {!trial && <button className={styles.addMedia} disabled={!timeline.view || timeline.busy} aria-label={t('Add library media to film','Ajouter un média de la bibliothèque au film')} title={t('Add media to timeline','Ajouter un média à la timeline')} onClick={event => onOpenLibrary(event.currentTarget)}><Plus size={15}/><span>{t('Add media','Ajouter')}</span></button>}
      {!trial && !!items.length && <button aria-label={monitor ? t('Collapse monitor','Replier le moniteur') : t('Open monitor','Ouvrir le moniteur')} onClick={() => monitor ? closeMonitor() : openMonitor()}>{monitor ? <ChevronDown size={17}/> : <ChevronUp size={17}/>}</button>}
      {timeline.busy && <small role="status">{t('Saving…','Enregistrement…')}</small>}
      {!trial && subtitleControls}
      {!trial && exportAvailable && timeline.view && <ConversationExport projectId={projectId} projectName={projectName} view={timeline.view} pending={exportPending || timeline.busy} jobs={exportJobs} onChange={onExportChange}/>}
    </div>
    <div ref={zoom.scroll} className={styles.scroll} id="studio-timeline-tracks" hidden={!timelineExpanded}>
      {trial && !view ? !timeline.error && <div role="status" className={styles.emptyEdit}>
        {t('Loading your edit…','Chargement du montage…')}
      </div> : trial && !items.length ? <div className={styles.emptyEdit}>
        <Clapperboard size={26}/>
        <strong>{t('Your edit will appear here','Tes plans apparaîtront ici')}</strong>
        <p>{t('Tell Milo what you want to create. You can also attach files with + in the chat.', 'Décris ton idée à Milo. Tu peux aussi joindre des médias avec le + dans la conversation.')}</p>
      </div> : <div className={styles.tracks} style={{width}} onClick={event => {if (items.length) seek((event.clientX-event.currentTarget.getBoundingClientRect().left)/pixelsPerSecond);}}>
        <div className={styles.ruler}>{Array.from({length: Math.ceil(width/(pixelsPerSecond*tick))},(_,index) => <span key={index} style={{left: index*pixelsPerSecond*tick}}>{trial?timelineClock(index*tick):index*5+'s'}</span>)}
          {trial && playable && <input className={styles.scrub} type="range"
            aria-label={t('Playback position','Position de lecture')}
            aria-valuetext={editClock(playback.playheadSec,locale,true)}
            style={{width:duration*pixelsPerSecond}} min={0} step={1} max={Math.round(duration*fps)}
            value={Math.round(playback.playheadSec*fps)} onClick={event=>event.stopPropagation()}
            onChange={event=>seek(event.currentTarget.valueAsNumber/fps)}/>}
        </div>
        {tracks.map(track => {
          const siblings=items.filter(item=>item.track===track);
          return <div key={track} className={styles.track} data-track={trial?track:undefined} aria-label={track}>
          {siblings.map(item=>{
            const thumbnailUrl = clipThumbnail(item);
            const size = Math.max(trial&&zoom.fit?1:30,item.durationSec*pixelsPerSecond);
            const picked = selected===item.id && (!trial||inspecting);
            const label = item.mediaAccessError ? item.mediaAccessError==='MEDIA_DELETED' ?
              t('Media deleted','Média supprimé') : t('Media unavailable','Média indisponible') : item.title;
            const ordinal = positions.get(item.id);
            const sound=trial&&item.mediaKind==='audio';
            // Keep the bar proportional to the sound. Its accessible name may
            // sit in free space beside a short cue, never over another clip.
            const gap=sound&&!item.mediaAccessError&&size<134&&siblings.length===1
              ? Math.max(item.startSec*pixelsPerSecond,width-(item.startSec+item.durationSec)*pixelsPerSecond):0;
            const outside=gap>70?(item.startSec*pixelsPerSecond>width-(item.startSec+item.durationSec)*pixelsPerSecond?'before':'after'):undefined;
            const soundLevel=trial&&item.mediaKind==='audio'?
              item.audioMix?.muted||view?.data.mutedAudioTracks?.includes(item.track)
                ? t('Muted','Muet') : (item.audioMix?.volume??100).toLocaleString(locale,{maximumFractionDigits:1})+'%':null;
            return <div key={item.id} className={styles.clip}
              data-timeline-item={item.id} data-timeline-start={item.startSec} data-timeline-duration={item.durationSec}
              data-tint={sound?soundColor(item.track):undefined} data-callout={outside}
              data-selected={picked} data-kind={item.mediaKind} data-thumb={!!thumbnailUrl||undefined}
              data-unavailable={!!item.mediaAccessError} data-small={trial&&size<98||undefined}
              style={{left:item.startSec*pixelsPerSecond,width:size}}>
              <button type="button" className={styles.clipBody} disabled={timeline.busy}
                aria-label={trial&&ordinal?t('Select ','Sélectionner ','Seleccionar ')+(item.mediaKind==='audio'?t('Audio ','Son ','Audio ')+ordinal:shotName(ordinal))+' · '+label:t('Select clip ','Sélectionner le clip ')+item.title}
                title={soundLevel?label+' · '+soundLevel:label} aria-pressed={trial?picked:undefined}
                onPointerDown={event=>startDrag(event,item,null)} onPointerMove={moveDrag} onPointerUp={endDrag}
                onPointerCancel={()=>{drag.current=null;setPreview(null);}}
                onClick={event=>{
                  event.stopPropagation();if(trial){jumpTo(item,true);return;}setInspecting(true);setSelected(item.id);
                  if(!item.mediaAccessError)seek(item.startSec);else closeMonitor();
                }}>
                {thumbnailUrl&&<img src={thumbnailUrl} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"/>}
                {trial && !item.mediaAccessError ?
                  <span className={styles.clipName}>
                    {item.mediaKind==='audio'&&size>=52&&<Music2 size={13}/>}
                    {!sound&&size>=25&&<b>{ordinal&&size>=84&&item.mediaKind!=='audio'?shotName(ordinal):String(ordinal??'').padStart(2,'0')}</b>}
                    {!outside&&size>=(sound?58:130)&&<span>{label}</span>}
                    {soundLevel&&size>190&&<small>{soundLevel}</small>}
                  </span> : <span>{label}</span>}
                {outside&&<span className={styles.callout} style={{maxWidth:gap-8}}>{label}</span>}
              </button>
              {(!trial || (trim.active && picked)) && (['start','end'] as const).map(edge=>
                <button type="button" key={edge} className={styles.handle} data-edge={edge}
                  aria-label={(trial?(edge==='start'?t('Trim start','Couper le début'):t('Trim end','Couper la fin')):t('Trim ','Couper ')+edge)+' · '+item.title}
                  disabled={timeline.busy||view?.data.lockedTracks?.includes(item.track)}
                  onPointerDown={event=>trial?trim.grab(event,edge,pixelsPerSecond):startDrag(event,item,edge)}
                  onPointerMove={trial?trim.move:moveDrag} onPointerUp={trial?trim.release:endDrag}
                  onLostPointerCapture={trial?trim.release:undefined}
                  onPointerCancel={trial?trim.release:()=>{drag.current=null;setPreview(null);}}
                  onClick={event=>{event.stopPropagation();if(trial&&event.detail===0)trim.change({edge});}}/>
              )}
            </div>;
          })}
          </div>;
        })}
        {!items.length && <p className={styles.empty}>{t('Bring a reference into the timeline, or add media from your library.','Ajoutez une référence à la timeline ou un média de votre bibliothèque.')}</p>}
        {!!items.length && <div className={styles.playhead} data-frame={trial?Math.round(playback.playheadSec*fps):undefined} style={{left: playback.playheadSec*pixelsPerSecond}}/>}
      </div>}
    </div>
    {trial && timelineExpanded && !!items.length && (!selection||!inspecting) && !timeline.error && !localError &&
      <div className={styles.selection}>
        <span className={styles.guide}>
          {tail ? t(`Picture ends at ${tail.picture}. Audio ends at ${tail.audio}.`,
            `Le dernier plan finit à ${tail.picture}. L’audio va jusqu’à ${tail.audio}.`)
            : visuals ? t('Pause and click the picture, or select a clip below it.', 'Clique sur l’image, un plan ou un son pour le modifier.', 'En pausa, toca la imagen o elige una miniatura.')
              : t('Name a sound in the chat or select it here.', 'Nomme le son dans le chat ou sélectionne-le ici.')}
        </span>
      </div>}
    {trim.active && <ConversationTrim trim={trim} t={t} busy={timeline.busy} onApply={edit=>{
      stopPlayback();void commit(edit).finally(trim.cancel);
    }}/>}
    {!trim.active && selection && chosen && inspecting && timelineExpanded && <div className={styles.selection}>
      <span role="status">{timelineSelectionLabel(selection,locale,chosen.durationSec,
        chosen.mediaKind==='audio'||chosen.hasEmbeddedAudio ? chosen.audioMix??{} : undefined,
        chosen.mediaKind==='audio'?chosen.title:undefined)}</span>
      <button type="button" className={styles.deselect} onClick={()=>onDiscuss?.()} disabled={!onDiscuss}
        aria-label={t('Deselect this clip',selection.kind==='audio'?'Désélectionner ce son':'Désélectionner ce plan')} title={t('Deselect','Désélectionner')}><X size={14}/></button>
      {chosenLocked ? <small><LockKeyhole size={13}/>{t('Locked','Verrouillé')}</small> :
        !chosen.mediaAccessError && chosen.durationSec>1 && <button type="button" disabled={timeline.busy||!!timeline.error}
          title={t('Trim','Raccourcir')} onClick={()=>{seek(chosen.startSec);trim.start(chosen);}}>
          <Scissors size={15}/>{t('Trim','Raccourcir')}
        </button>}
    </div>}
    {!trial && chosen && inspecting && timelineExpanded && <div className={styles.inspector}>
      <span>{chosen.title}</span>
      <ConversationSubtitlePicker clip={chosen} busy={timeline.busy||chosenLocked} edit={timeline.edit} locale={locale}/>
      <button aria-pressed={trimEdge === 'start'} onClick={() => setTrimEdge('start')}>{t('Start','Début')}</button><button aria-pressed={trimEdge === 'end'} onClick={() => setTrimEdge('end')}>{t('End','Fin')}</button>
      <input key={`${chosen.id}:${chosen.durationSec}`} type="number" min="1" step={1/fps} defaultValue={chosen.durationSec} aria-label={t('Clip duration in seconds','Durée du clip en secondes')} disabled={timeline.busy||chosenLocked} onBlur={event => {const frames = Math.round(Number(event.target.value)*fps);
        if (Number.isSafeInteger(frames) && frames >= fps && frames !== Math.round(chosen.durationSec*fps))
          void commit({kind: 'trim',clipId: chosen.id,edge: trimEdge,durationFrames: frames});}}/>
      <small>s</small>
      {(chosen.mediaKind === 'audio' || chosen.hasEmbeddedAudio) && <input key={`${chosen.id}:${chosen.audioMix?.volume}`} type="range" min="0" max="100" defaultValue={chosen.audioMix?.volume ?? 100} aria-label={t('Audio volume','Volume audio')} disabled={timeline.busy||chosenLocked} onPointerUp={event => saveVolume(event.currentTarget)} onKeyUp={event => {if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(event.key)) saveVolume(event.currentTarget);}} onBlur={event => saveVolume(event.currentTarget)}/>}
      {chosen.mediaAccessError && <>{chosen.mediaAccessError && <small>{chosen.mediaAccessError === 'MEDIA_DELETED' ? t('Media deleted','Média supprimé') : t('Media unavailable','Média indisponible')}</small>}<button disabled={timeline.busy || chosenLocked} aria-label={t('Replace selected clip','Remplacer le clip sélectionné')} onClick={event => {if(view){replacementTrigger.current=event.currentTarget;closeMonitor();setReplacement({clipId:chosen.id,revision:view.data.revision});}}}><Replace size={15}/>{t('Replace','Remplacer')}</button></>}
      <button disabled={timeline.busy || chosenLocked} aria-label={t('Remove selected clip','Retirer le clip sélectionné')}
          onClick={() => {void timeline.edit({kind: 'remove',clipId: chosen.id});setSelected(null);}}><Trash2 size={15}/></button>
    </div>}
    {replacement && <ImageReferenceLibrary trial={trial} offline={offline} accountKey={accountKey} characterProjectId={projectId} purpose="replacement" mediaEnabled mediaKinds={replacementClip && isWorkspaceTimelineAudioTrack(replacementClip.track) ? ['audio'] : replacementClip?.mediaKind === 'image' ? ['image','video'] : ['video','image']} locale={locale} returnFocusTo={replacementTrigger.current} onClose={() => setReplacement(null)} onSelect={replaceFromLibrary}/>}
    {frameNotice && monitor && <div role="status" className={styles.recover}>
      {frameNotice==='pending'
        ? t('Wait for the picture to load, then try again.', 'Attends que l’image s’affiche et réessaie.', 'Espera a que aparezca la imagen e inténtalo de nuevo.')
        : t('This frame is unavailable. Select the shot or attach a photo.',
          'Image indisponible. Sélectionne le plan ou joins une photo.',
          'Imagen no disponible. Elige el plano o adjunta una foto.')}
    </div>}
    {trial && (timeline.error || localError) ? <div className={styles.recover} role="alert">
      <span>{timeline.error==='STUDIO_REVISION_CONFLICT'
        ? t('The edit changed. Check the latest version before trying again.', 'Le montage a changé. Vérifie la dernière version avant de réessayer.')
        : timeline.error ? t('Check the saved edit before continuing.', 'Vérifie le montage enregistré avant de continuer.')
        : localError && /^[A-Z_]+$/.test(localError) ? t('This change is unavailable.', 'Cette modification est indisponible.') : localError}</span>
      <button type="button" disabled={timeline.busy} onClick={()=>{
        setLocalError(null);trim.cancel();setSelected(null);closeMonitor();void timeline.reread();
      }}>{t('Reload edit','Recharger le montage')}</button>
    </div> : (timeline.error || localError) && <p className={styles.error} role="alert">{timeline.error === 'STUDIO_REVISION_CONFLICT' ? t('The film changed. Your latest edit has been kept; try again on the updated timeline.','Le film a changé. La dernière modification est conservée ; réessayez sur la timeline actualisée.') : timeline.error ?? localError}</p>}
  </footer>;
}
