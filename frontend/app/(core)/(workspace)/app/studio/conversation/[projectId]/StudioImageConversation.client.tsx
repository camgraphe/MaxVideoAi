"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HelpCircle, ArrowDown, X, ImagePlus, Images, Clapperboard, Check } from "lucide-react";
import {canResumeAssistanceRequest,canStartAssistanceFollowupWithoutChoice} from './_lib/conversation-assistance';
import {MiloAccessNotice} from '@/components/composer/MiloAccessNotice.client';
import {needsMiloCredits,canUseMiloLite} from '@/lib/studio/milo-funding';
import type {StudioAssistanceStatus,AssistanceNextAction} from '@/lib/studio/assistance-contract';
import {useStudioAssistance} from './_hooks/useStudioAssistance';
import {StudioAssistance} from './_components/StudioAssistance.client';
import { useImageConversation } from "./_hooks/useImageConversation";
import {useConversationExtensions} from './_hooks/useConversationExtensions';
import {ConversationCreatorOperation} from './_components/ConversationCreatorOperation.client';
import {ConversationExportQuote} from "./_components/ConversationExportQuote.client";
import {ConversationTask} from './_components/ConversationTask.client';
import {STUDIO_CONVERSATION_TASK_BUDGET,STUDIO_TASK_POLICY_VERSION} from '@/lib/studio/task-budget-contract';
import {ConversationAnalysis} from './_components/ConversationAnalysis.client';
import { ImageQuoteCard } from "./_components/ImageQuoteCard.client";
import { ImageConversationComposer } from "./_components/ImageConversationComposer.client";
import {
  ImageReferenceLibrary,
  type ImageLibraryAsset,
} from "./_components/ImageReferenceLibrary.client";
import styles from "./image-conversation.module.css";
import mobileStyles from './studio-mobile.module.css';
import {useStudioMobileLayout} from './_hooks/useStudioMobileLayout';
import {ConversationMobilePanel} from './_components/ConversationMobilePanel.client';
import {useI18n} from '@/lib/i18n/I18nProvider';
import {ConversationMedia} from './_components/ConversationMedia.client';
import {MontageResult,useEditReturn} from './_components/StudioViewSwitcher.client';
import {ConversationTimeline} from './_components/ConversationTimeline.client';
import {useConversationExports} from './_hooks/useConversationExports';
import {ConversationRenderCards} from './_components/ConversationRenderCards.client';
import {imageTurnRetryInput,type ImageTurnInput} from '@/lib/studio/image-conversation-contract';
import {useThemePreference} from '@/hooks/useThemePreference';
import {ConversationProjects} from '../../_components/ConversationProjects.client';
import {ConversationIdeas,ConversationShortcuts} from './_components/ConversationIdeas.client';
import {TrialWelcome,ConversationMessage,ConversationDraftContext,VisualStoryboardAction} from './_components/ConversationDraftActions.client';
import {reviewTarget} from './_lib/conversation-cut';
import {focusTimelineClip,timelineFocusMatches,type ConversationFocus} from '@/lib/studio/conversation-focus';
import type {StudioConversationTimeline} from '@/lib/studio/conversation-editing-contract';
import {ConversationWelcome} from './_components/ConversationWelcome.client';
import {ConversationHelp} from './_components/ConversationHelp.client';
import {ConversationReply} from './_components/ConversationReply';
import {ConversationMediaShelf} from './_components/ConversationMediaShelf.client';
import {useConversationMediaShelf} from './_hooks/useConversationMediaShelf';
import {insertMediaMention,removeMediaMention,readShelfDrag,MEDIA_SHELF_DRAG_TYPE,type ShelfMedia} from './_lib/conversation-media-shelf';
import {studioMarketingStarterMessage} from '../../_lib/studio-project-marketing-entry';
import {consumeGuestCreationFromLocation} from '@/lib/guest-creation-continuation';
import {parseStudioGuestDraft} from '../../_lib/studio-guest-draft';
import {buildExampleRequest,type ExampleRequestSource} from '@/lib/example-continuation';
function StudioImageConversationWorkspace({
  starter,
  example,
  projectId,
  accountKey,
  projectName,
  localQa = false,
  trial = false,
  web = false,
  pageIdeas = false,
  mediaEnabled = false,
  characterEnabled = false,
  editingEnabled = false,
  exportsEnabled = false,
  exportAvailable = false,
}: {
  starter?: string | string[];
  example?: ExampleRequestSource;
  projectId: string;
  accountKey: string;
  projectName: string;
  localQa?: boolean;
  trial?: boolean;
  web?: boolean;
  pageIdeas?: boolean;
  mediaEnabled?: boolean;
  characterEnabled?: boolean;
  editingEnabled?: boolean;
  exportsEnabled?: boolean;
  exportAvailable?: boolean;
}) {
  const {locale: appLocale} = useI18n();
  const locale = appLocale === 'fr' ? 'fr' : 'en';
  const t = (en: string, fr: string) => locale === 'fr' ? fr : en;
  const studio = useImageConversation(projectId, accountKey, projectName, locale);
  const extensions=useConversationExtensions(projectId,accountKey,studio.conversation.turns,editingEnabled===true,studio.refresh);
  const assistance=useStudioAssistance(accountKey,studio.busy);
  const tasksEnabled=studio.conversation.taskPolicyVersion===STUDIO_TASK_POLICY_VERSION;
  const assistanceLoading=tasksEnabled&&!assistance.status;
  const taskUsageKey=studio.conversation.turns.filter(turn=>turn.task).map(turn=>`${turn.task!.requestId}:${turn.task!.state}:${turn.task!.consumedCredits}:${turn.task!.reservedCredits}`).join('|');
  const refreshAssistance=assistance.refresh;
  const lastTaskUsage=useRef(taskUsageKey);
  useEffect(()=>{if(lastTaskUsage.current!==taskUsageKey){lastTaskUsage.current=taskUsageKey;void refreshAssistance();}},[taskUsageKey,refreshAssistance]);
  const [budgetPrompt,setBudgetPrompt]=useState(0);
  const [followupNotice,setFollowupNotice]=useState(false);
  const [fundingDecline,setFundingDecline]=useState<{action:AssistanceNextAction;revision:number}|null>(null);
  const fundingAction=fundingDecline?.revision===assistance.status?.revision?fundingDecline?.action:null;
  const fundingBlocked=needsMiloCredits(assistance.status,fundingAction);
  const pausedForCredits=studio.conversation.turns.some(turn=>turn.task?.state==='paused'&&turn.task.error==='funding');
  const paidFundingAvailable=!!assistance.status?.enabled&&!assistance.error&&!assistance.status.unresolvedCalls&&!!assistance.status.credits&&(assistance.status.credits.included.remaining+(assistance.status.paid.enabled?assistance.status.credits.purchased.remaining:0)>0);
  const authRequired=assistance.error==='AUTH_REQUIRED';
  const assistanceBlocked=!!assistance.error||assistance.busy||!assistance.status?.enabled||!assistance.status.canContinue||fundingBlocked;
  const recoveredUsage=canResumeAssistanceRequest(studio.assistanceAction,assistance.status,assistance.error);
  const exports = useConversationExports(projectId,exportsEnabled);
  const root = useRef<HTMLElement>(null);
  const mobile = useStudioMobileLayout(root,trial);
  const [mobilePanel, setMobilePanel] = useState<'references' | 'film' | null>(null);
  const referencesTrigger = useRef<HTMLButtonElement>(null);
  const filmTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {if (!mobile) setMobilePanel(null);}, [mobile]);
  const [help, setHelp] = useState(false);
  const [following, setFollowing] = useState(true);
  const helpTrigger = useRef<HTMLButtonElement>(null);
  const composerRegion = useRef<HTMLDivElement>(null);
  const [review,setReview]=useState<{clipId:string;revision:number}>();
  const [editOpen,setEditOpen]=useState(false);
  const pausePlayback=useRef<(() => void)|null>(null);
  const compactReferences=mobile||(trial&&editOpen);
  const [focus,setFocus]=useState<ConversationFocus>();
  const [selectedImage,setSelectedImage]=useState<{focus:ConversationFocus;url:string}>();
  const [editing,setEditing]=useState(false);
  const [currentTimeline,setCurrentTimeline]=useState<StudioConversationTimeline>();
  const [editPosters,setEditPosters]=useState<ReadonlyMap<string,string>>();
  const launcher=useRef<HTMLButtonElement|null>(null);
  const foldedEdit=useRef<Pick<StudioConversationTimeline,'sequenceId'|'revision'>|null>(null);
  const focusEditButton=useRef(false);
  useLayoutEffect(()=>{
    if(!focusEditButton.current)return;
    focusEditButton.current=false;
    // Do not steal the caret from a customer already writing the next message.
    if(document.activeElement instanceof HTMLTextAreaElement)return;
    const source=launcher.current;
    const result=source?.matches('[data-edit-return],[data-milo-result]')?
      root.current?.querySelector<HTMLButtonElement>('[data-edit-return]')??
      root.current?.querySelector<HTMLButtonElement>('[data-milo-result]'):null;
    const restore=source?.isConnected?source:result??root.current?.querySelector<HTMLButtonElement>('[data-milo-tools]');
    const target=editOpen?root.current?.querySelector<HTMLButtonElement>('#milo-edit [aria-controls="milo-edit"]'):restore;
    target?.focus({preventScroll:true});
  },[editOpen]);
  const staleFocus=!!focus&&(!currentTimeline||!timelineFocusMatches(focus,currentTimeline));
  const [revising,setRevising]=useState(false);
  const [shotPlanRevision,setShotPlanRevision]=useState<ImageTurnInput['shotPlanRevision']>();
  const [text, setText] = useState(() => example?buildExampleRequest(example,appLocale,'studio'):studioMarketingStarterMessage(starter,appLocale));
  useEffect(()=>{
    const draft=parseStudioGuestDraft(consumeGuestCreationFromLocation('/app/studio'));
    if(draft)setText(draft);
  },[]);
  const exampleEntryId=example?.id;
  useEffect(()=>{
    if(exampleEntryId){
      const url=new URL(window.location.href);
      url.searchParams.delete('example');
      window.history.replaceState(window.history.state,'',url.pathname+url.search+url.hash);
    }
  },[exampleEntryId]);
  const shelf = useConversationMediaShelf(studio.conversation.turns,locale,mediaEnabled,accountKey,{scopeKey:`${accountKey}:${projectId}`,ready:!studio.loading&&!studio.error});
  const references = shelf.references;
  const inEdit=(assetId:string)=>!!currentTimeline?.clips.some(clip=>clip.ref?.type==='asset'&&clip.ref.assetId===assetId);
  // A sound already in the cut may still be attached. A suggestion only
  // drafts a new message and must never detach or reinsert that sound.
  const canSuggestEdit=trial && !shelf.uploading && references.every(ref=>inEdit(ref.assetId));
  const unavailableReferences = !mediaEnabled&&references.some(ref=>ref.kind&&ref.kind!=='image');
  const [dropping,setDropping] = useState(false);
  const dragDepth=useRef(0);
  const [library, setLibrary] = useState(false);
  const [libraryPurpose,setLibraryPurpose] = useState<'reference'|'timeline'>('reference');
  const [timelineInsertion,setTimelineInsertion] = useState<{key: string;asset: ImageLibraryAsset} | null>(null);
  const editInProgress=trial&&(editing||!!timelineInsertion);
  useEffect(()=>{
    // A saving/failed reload never discards the scope of a draft in progress.
    if(staleFocus&&currentTimeline&&!text.trim()&&!revising&&!references.length&&!shotPlanRevision){
      setFocus(undefined);setSelectedImage(undefined);
    }
  },[staleFocus,currentTimeline,text,revising,references.length,shotPlanRevision]);
  const {resolvedTheme} = useThemePreference();
  const tone = resolvedTheme === 'light' ? 'olive' : 'charcoal';
  const libraryTrigger = useRef<HTMLButtonElement>(null);
  const libraryOpener = useRef<HTMLButtonElement | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const bottom = useRef<HTMLDivElement>(null);
  // A text-only follow-up leaves the last acknowledged edit available for review.
  const lastMiloEdit=trial?studio.conversation.turns.findLast(turn=>turn.state==='ready'&&(turn.savedEdit||turn.clipChange)):undefined;
  const reviewable=lastMiloEdit&&reviewTarget(lastMiloEdit,currentTimeline);
  // A separate timeline refresh can make the review card appear after
  // its reply. Treat that card as new content only while following the chat.
  const reviewRequestId = reviewable ? lastMiloEdit?.requestId : undefined;
  useLayoutEffect(() => {
    // Smooth scrolling through the thread emits intermediate scroll events
    // that look like the reader scrolled back. Move only this log, before
    // displaying the new receipt or resizing the adjacent preview.
    if (trial && follow.current && log.current && (studio.conversation.turns.length || studio.pending)) {
      log.current.scrollTop = log.current.scrollHeight;
    }
  }, [trial, editOpen, reviewRequestId, studio.conversation, studio.pending, studio.busy, exports.jobs]);
  useEffect(() => {
    if (!trial && follow.current && (studio.conversation.turns.length || studio.pending))
      bottom.current?.scrollIntoView({ block: "end", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [trial, studio.conversation, studio.pending, studio.busy, exports.jobs]);
  useEffect(() => {
    const element = log.current;
    // The expanded monitor also resizes the desktop chat. Preserve the reader's
    // position if they scrolled up, otherwise keep the latest receipt visible.
    if ((!mobile && !trial) || !element) return;
    const observer = new ResizeObserver(() => {if (follow.current) element.scrollTop = element.scrollHeight;});
    observer.observe(element);
    return () => observer.disconnect();
  }, [mobile,trial]);
  function openReferences(trigger: HTMLButtonElement) {libraryOpener.current=trigger;setLibraryPurpose('reference');setLibrary(true);}
  function changeView(next:boolean) {
    if(next===editOpen)return;
    if(next){
      const active=document.activeElement;
      launcher.current=active instanceof HTMLButtonElement&&root.current?.contains(active)?active:null;
    }else if(currentTimeline){
      foldedEdit.current={sequenceId:currentTimeline.sequenceId,revision:currentTimeline.revision};
    }
    focusEditButton.current=true;
    setMobilePanel(null);setEditOpen(next);
  }
  function startDraft(value: string) {
    if (!text.trim()) setText(value);
    composerRegion.current?.querySelector('textarea')?.focus();
  }
  function focusComposer() {
    requestAnimationFrame(()=>{
      const field=composerRegion.current?.querySelector('textarea');
      field?.focus();
      field?.setSelectionRange(field.value.length,field.value.length);
    });
  }
  function insertShortcut(value:string) {
    setText(current=>current.trim()?value.trim()+' '+current:value);
    focusComposer();
  }
  const empty=!studio.conversation.turns.length&&!studio.pending&&!studio.loading&&!studio.error;
  const draftFree=!text.trim()&&!shotPlanRevision&&!focus&&!revising&&!references.length&&!shelf.uploading;
  const available=!studio.loading&&!studio.busy&&!studio.pending;
  const showReturn=useEditReturn(log,reviewRequestId,editOpen);
  useLayoutEffect(()=>{
    // A scroll to the end and the shortcut can arrive in either order.
    // Account for its height only if we are still following the last turn.
    if(showReturn&&following&&follow.current&&log.current)log.current.scrollTop=log.current.scrollHeight;
  },[showReturn,following]);
  function openResult() {
    if(!reviewable||!currentTimeline)return;
    // The first look or an explicit replay seeks to the change. Both
    // routes back into a folded edit preserve the paused frame.
    const folded=foldedEdit.current;
    if(editOpen||folded?.sequenceId!==currentTimeline.sequenceId||folded.revision!==currentTimeline.revision){
      setReview({clipId:reviewable.clipId,revision:reviewable.revision});
    }
    changeView(true);
  }
  // A saved change gets a preview in its own answer. A generic message,
  // reference, page reload or new result never forces the player open.
  function insertReference(asset: ImageLibraryAsset) {
    if(!currentTimeline||editing||timelineInsertion||!available||shelf.uploading)return;
    setTimelineInsertion({key:crypto.randomUUID(),asset});
    setEditOpen(true);
  }
  function select(asset: ImageLibraryAsset) {
    if (libraryPurpose === 'timeline') {setTimelineInsertion({key: crypto.randomUUID(),asset});setLibrary(false);return;}
    return selectMany([asset]);
  }
  function selectMany(assets: ImageLibraryAsset[]) {
    const result = shelf.attachMany(assets);
    if (result === true) setLibrary(false);
    return result;
  }
  async function mention(item:ShelfMedia) {
    const textarea=composerRegion.current?.querySelector('textarea');
    const inserted=insertMediaMention(text,item.label,textarea?.selectionStart??text.length,textarea?.selectionEnd??text.length);
    if(!inserted){shelf.setError(t('Make a little room in your message to add this reference.','Raccourcissez un peu votre message pour ajouter cette référence.'));return;}
    if(!await shelf.attachWithRights(item))return;
    setText(inserted.text);
    requestAnimationFrame(()=>{textarea?.focus();textarea?.setSelectionRange(inserted.caret,inserted.caret);});
  }
  function detach(item:ShelfMedia) {shelf.detach(item.assetId);setText(current=>removeMediaMention(current,item.label));}
  function afterAssistanceChoice() {
    if(studio.pending&&studio.assistanceAction?.safeToStartNewRequest) {
      setText(studio.pending.message);setFocus(studio.pending.timelineFocus);setRevising(false);setShotPlanRevision(studio.pending.shotPlanRevision);shelf.restore(studio.pending);studio.discardPending();
    } else if(studio.pending&&studio.assistanceAction?.canStartFollowup) {
      studio.discardPending();setFollowupNotice(true);
    }
  }
  // Restore only a server-confirmed rejection before any model call; unknown calls keep their recovery identity.
  useEffect(()=>{
    const pending=studio.pending,action=studio.assistanceAction;
    if(!pending||studio.busy||!action?.safeToStartNewRequest||!['included_exhausted','paid_budget_exhausted'].includes(action.reason))return;
    setFundingDecline({action,revision:assistance.status?.revision??-1});
    setText(current=>current||pending.message);setFocus(pending.timelineFocus);setRevising(false);setShotPlanRevision(pending.shotPlanRevision);shelf.restore(pending);studio.discardPending();
  },[studio,shelf,assistance.status?.revision]);
  const liteSending=useRef(false);
  const latestSend=useRef<(status:StudioAssistanceStatus)=>Promise<void>>(async()=>{});
  async function sendWithLite(){
    if(liteSending.current||studio.busy||studio.pending||assistance.busy||!text.trim()||text.length>4000||staleFocus||editInProgress||!canUseMiloLite(assistance.status))return;
    liteSending.current=true;
    try{
      const accepted=await assistance.choose({action:'select_luna',expectedRevision:assistance.status!.revision});
      const fresh=assistance.getStatus();
      if(accepted&&fresh?.selectedModel==='gpt-6-luna'&&fresh.canContinue&&canUseMiloLite(fresh))await latestSend.current(fresh);
    }finally{liteSending.current=false;}
  }
  async function send(status=assistance.getStatus()) {
    if (!status?.enabled || !status.canContinue || status.unresolvedCalls || needsMiloCredits(status) || !text.trim() || studio.loading || studio.busy || studio.pending || shelf.uploading || unavailableReferences || staleFocus || editInProgress || text.length>4000) return;
    const input:ImageTurnInput = {
      requestId: crypto.randomUUID(),
      message: text,
      ...(shotPlanRevision?{shotPlanRevision}:{}),
      ...(trial&&focus?{timelineFocus:focus}:{}),
      locale:appLocale,
      ...(tasksEnabled?{taskBudget:{...STUDIO_CONVERSATION_TASK_BUDGET,model:status.selectedModel,assistanceRevision:status.revision}}:{}),
      references: references.filter(ref => !ref.kind || ref.kind === 'image').map((ref) => ref.assetId),
      ...(references.length ? {referenceMentions:references.map(ref=>({assetId:ref.assetId,label:ref.label}))} : {}),
      ...(mediaEnabled ? {attachments: references.filter(ref => ref.kind === 'video' || ref.kind === 'audio').map(ref => ({type: 'asset' as const, assetId: ref.assetId, kind: ref.kind as 'video' | 'audio'}))} : {}),
    };
    setText("");setFocus(undefined);setRevising(false);setShotPlanRevision(undefined);setFollowupNotice(false);setFundingDecline(null);
    follow.current = true;
    if (trial) setFollowing(true);
    // A starter belongs to the first editable draft. A reload must not insert it again
    // over the conversation or over a saved request that is waiting for recovery.
    if (typeof starter === 'string') {
      const url = new URL(window.location.href);
      if (url.searchParams.get('starter') === starter) {
        url.searchParams.delete('starter');
        window.history.replaceState(window.history.state,'',url.pathname+url.search+url.hash);
      }
    }
    await studio.submit(input);
  }
  latestSend.current=send;
  const hasReturnBar=!!reviewable&&!editOpen;
  const latest=!following && <button className={styles.jumpLatest} aria-label={t('Latest message','Dernier message')} onClick={() => {
    follow.current=true;setFollowing(true);
    if(mobile||trial)log.current?.scrollTo({top:log.current.scrollHeight,behavior:'instant'});
    else bottom.current?.scrollIntoView({block:'end',behavior:'instant'});
  }}><ArrowDown size={16}/><span>{t('Latest message','Dernier message')}</span></button>;
  const montage=editingEnabled && <ConversationMobilePanel mobile={mobile&&!trial} open={mobilePanel === 'film'} title={trial?t('Edit','Montage'):t('Film tools', 'Outils du film')} closeLabel={t('Close film tools', 'Fermer les outils du film')} kind="film" trigger={filmTrigger} onClose={() => setMobilePanel(null)}>
        <ConversationTimeline trial={trial} offline={trial&&localQa} review={review} lastMiloEdit={lastMiloEdit} mobile={mobile} onView={trial?setCurrentTimeline:undefined} onPosters={trial?setEditPosters:undefined}
          editOpen={editOpen} linkedFocus={focus} pauseRef={trial?pausePlayback:undefined} onSwitch={trial?changeView:undefined}
          onBusy={trial?setEditing:undefined} onInsertionDone={trial?setTimelineInsertion:undefined}
          onAttachFrame={trial && available && !shotPlanRevision && !shelf.uploading ? frame=>{
            setMobilePanel(null);void shelf.upload([frame]);focusComposer();
          }:undefined}
          onDiscuss={trial && available && !shotPlanRevision ? (selected,url)=>{
            setSelectedImage(selected&&url?{focus:selected,url}:undefined);setFocus(selected);
            setMobilePanel(null);if(!mobile&&selected)focusComposer();
          }:undefined}
          accountKey={accountKey} visible={trial?editOpen:!mobile || mobilePanel === 'film'} projectId={projectId} projectName={studio.conversation.projectName} refreshKey={studio.conversation} insertion={timelineInsertion} onOpenLibrary={trigger => {libraryOpener.current=trigger;setLibraryPurpose('timeline');setLibrary(true);}} exportAvailable={exportAvailable} exportPending={exports.working} exportJobs={exports.jobs} onExportChange={exports.refresh}/>
      </ConversationMobilePanel>;
  const modeControl=<StudioAssistance simulated={trial&&localQa} inHeader={trial} tasksEnabled={tasksEnabled} {...assistance} locale={appLocale} conversationBusy={studio.busy} onChoice={afterAssistanceChoice} openSignal={budgetPrompt}/>;
  return (
    <section
      className={styles.studio}
      data-tone={tone}
      data-trial={trial||undefined}
      data-edit-open={trial&&editOpen||undefined}
      ref={root}
      data-mobile-chat={mobile}
      aria-label={t('Conversational Studio', 'Studio conversationnel')}
    >
      <header className={styles.header}>
        <div>
          <h1>Studio<span className={styles.headerDot}>.</span></h1>
          <span>{studio.conversation.projectName}</span>
        </div>
        <div className={styles.headerActions}>
          {trial && modeControl}
          <button ref={helpTrigger} aria-label={t('Studio help','Aide Studio')} onClick={() => setHelp(true)}><HelpCircle size={18}/></button>
          <ConversationProjects accountKey={accountKey} currentProjectId={projectId} locale={appLocale}
            showNew={trial&&(!empty||!!currentTimeline?.clips.length||!!shelf.items.length||!draftFree)&&!studio.loading}
            hasDraft={!!text.trim()||!!references.length||!!shotPlanRevision||revising}
            preventCreate={shelf.uploading||editInProgress||studio.busy||!!studio.pending}
            onRename={id=>{if(id===projectId)void studio.refresh();}}/>
        </div>
      </header>
      <div id={trial?'milo-conversation':undefined} className={styles.canvas} data-has-media={shelf.items.length>0} data-dropping={dropping}
        onDragEnter={event=>{if(event.dataTransfer.types.includes('Files')){event.preventDefault();dragDepth.current++;setDropping(true);}}}
        onDragOver={event=>{if(event.dataTransfer.types.includes('Files')){event.preventDefault();event.dataTransfer.dropEffect='copy';}}}
        onDragLeave={event=>{if(event.dataTransfer.types.includes('Files')&&--dragDepth.current<=0){dragDepth.current=0;setDropping(false);}}}
        onDrop={event=>{if(event.dataTransfer.types.includes('Files')){event.preventDefault();dragDepth.current=0;setDropping(false);if(studio.loading){shelf.setError(t('Your workspace is opening. Try dropping your media again in a moment.','Votre espace s’ouvre. Déposez à nouveau vos médias dans un instant.'));return;}void shelf.upload(Array.from(event.dataTransfer.files));}}}>
        {dropping&&<div className={styles.dropSurface}><ImagePlus size={28}/><span>{t('Bring it into the conversation','Ajoutez-le à la conversation')}</span><small>{t('Drop your media here','Déposez vos médias ici')}</small></div>}
        <div className={styles.conversation} data-empty={!studio.conversation.turns.length && !studio.pending && !studio.loading && !studio.error}>
          <div className={styles.history}>
          <div
            ref={log}
            className={styles.log}
            role="log"
            aria-label={t('Conversation with Milo', 'Conversation avec Milo')}
            aria-live="polite"
            onScroll={() => {
              const el = log.current;
              if (el) {
                follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
                setFollowing(follow.current);
              }
            }}
          >
            {studio.loading && <div className={styles.loading} role="status"><span className={styles.loadingMark}/>{t('Opening your workspace…','Ouverture de votre espace…')}</div>}
            {empty && trial && editOpen && !!currentTimeline?.clips.length && <div className={styles.editIntro}>
              <h2>{focus?.kind==='audio'?t('Let’s adjust this sound','On ajuste ce son ?'):focus?t('Let’s refine this shot','On ajuste ce plan ?'):t('What should we change?', 'Qu’est-ce qu’on change ?')}</h2>
              {!focus&&<p>{
                t('You can ask about the whole edit or a specific moment.', 'Tu peux me parler de toute la vidéo ou d’un passage précis.')}</p>}
            </div>}
            {empty && (!trial||(!focus&&(!editOpen||!currentTimeline?.clips.length))) && (trial ? <TrialWelcome locale={appLocale} drafting={!draftFree}/> : <ConversationWelcome locale={locale} onDraft={startDraft} hasDraft={!!text.trim()}/> )}
            {studio.conversation.turns.map((turn) => {
              const showEdit=turn===lastMiloEdit&&reviewable;
              const receiptByReply=!!turn.reply&&!showEdit&&(trial||mobile)&&turn.task?.state==='completed'&&!turn.task.error&&!turn.task.reservedCredits;
              const task=turn.task&&<ConversationTask fundingAvailable={paidFundingAvailable} liteAvailable={canUseMiloLite(assistance.status)&&!assistance.error} compact={mobile||trial} simulated={trial&&localQa} task={turn.task} projectId={projectId} accountKey={accountKey} locale={appLocale} onChanged={()=>{void studio.refresh();void assistance.refresh();}} onAssistance={()=>setBudgetPrompt(value=>value+1)} onSimplify={()=>{studio.discardPending();setText(turn.message);setFocus(turn.timelineFocus);setRevising(false);setShotPlanRevision(turn.shotPlanRevision);shelf.restore(imageTurnRetryInput(turn));composerRegion.current?.querySelector('textarea')?.focus();}}/>;
              return <article key={turn.requestId} className={styles.turn}>
                {trial ? <ConversationMessage turn={turn} locale={appLocale}
                  onRevise={turn===studio.conversation.turns.at(-1)&&turn.state==='ready'&&available&&draftFree ? ()=>{
                    const original=turn.timelineFocus;
                    const refreshed=original && currentTimeline && turn.clipChange?.revision===currentTimeline.revision &&
                      currentTimeline.sequenceId===original.sequenceId ? focusTimelineClip(currentTimeline,original.clipId) : null;
                    setFocus(refreshed??original);setRevising(true);setText(turn.message);focusComposer();
                  }:undefined}/> : <p className={styles.userMessage}>{turn.message}</p>}
                {!!(turn.references.length + (turn.attachments?.length ?? 0)) && (
                  <span className={styles.referenceNote}>
                    {turn.references.length + (turn.attachments?.length ?? 0) === 1
                      ? t('1 attached reference', '1 référence jointe')
                      : `${turn.references.length + (turn.attachments?.length ?? 0)} ${t('attached references', 'références jointes')}`}
                  </span>
                )}
                {turn.reply && (
                  <div className={styles.reply}>
                    {receiptByReply&&task}
                    <ConversationReply text={turn.reply} className={styles.replyBody} compactTables={trial}/>
                    {trial&&turn===studio.conversation.turns.at(-1)&&available&&draftFree&&
                      <VisualStoryboardAction turn={turn} locale={appLocale} onDraft={startDraft}/>}
                  </div>
                )}
                {turn.state === "thinking" && (
                  <p className={styles.muted}>{t('Thinking through your request…', 'Réflexion sur votre demande…')}</p>
                )}
                {turn.state === "failed" && (
                  <button
                    disabled={studio.busy}
                    onClick={() =>
                      void studio.submit(imageTurnRetryInput(turn))
                    }
                  >
                    {t('Resume this exchange', 'Reprendre cet échange')}
                  </button>
                )}
                {showEdit && currentTimeline ? <div className={styles.editReceipt}>
                  <MontageResult locale={appLocale} open={editOpen} timeline={currentTimeline} posters={editPosters}
                    onReview={openResult}/>
                  {task}
                </div> : !receiptByReply&&task}
                <ImageQuoteCard
                  turn={turn}
                  assemblyError={extensions.errors[turn.requestId]}
                  onRetryAssembly={()=>extensions.retry(turn.requestId)}
                  busy={studio.busy}
                  localQa={localQa}
                  locale={appLocale === 'es' ? 'es' : locale}
                  onRefresh={() => void studio.refresh()}
                  onEditShotPlan={(shots)=>{
                    const summary=turn.quote!.summary;
                    if(summary.surface!=='video'||summary.engineId!=='kling-v4'||!['t2v','i2v','ref2v'].includes(summary.mode))return;
                    setFocus(undefined);setRevising(false);
                    setShotPlanRevision({modelId:'kling-v4',mode:summary.mode as 't2v'|'i2v'|'ref2v',durationSec:shots.reduce((sum,shot)=>sum+shot.durationSec,0),shots});
                    const settings:Record<string,unknown>={...summary.settings,durationSec:shots.reduce((sum,shot)=>sum+shot.durationSec,0)};
                    delete settings.multiPrompt;
                    const instruction=locale==='fr'?'Prépare un nouveau devis avec ce plan de séquences exact. Conserve les références et leur ordre. Attends ma confirmation après le devis.':'Prepare a new quote with this exact shot plan. Preserve references and their order. Wait for my confirmation after the quote.';
                    setText(`${instruction}\n${JSON.stringify({modelId:summary.engineId,mode:summary.mode,settings,references:summary.references,...(summary.subjects?{subjects:summary.subjects}:{})})}`);
                    shelf.restore(imageTurnRetryInput(turn));
                    composerRegion.current?.querySelector('textarea')?.focus();
                  }}
                  onConfirm={() =>
                    void studio.confirm(turn.requestId,turn.quote!.quoteId,(turn.quote!.recast||turn.quote!.characterBuilder)?turn.quote!.price:undefined)
                  }
                  onRenew={() => {
                    if(tasksEnabled){setText(turn.message);setFocus(turn.timelineFocus);setRevising(false);setShotPlanRevision(turn.shotPlanRevision);shelf.restore(imageTurnRetryInput(turn));composerRegion.current?.querySelector('textarea')?.focus();return;}
                    void studio.submit({
                      requestId: crypto.randomUUID(),
                      message: turn.message,
                      ...(turn.timelineFocus?{timelineFocus:turn.timelineFocus}:{}),
                      ...(turn.shotPlanRevision?{shotPlanRevision:turn.shotPlanRevision}:{}),
                      references: turn.references,
                      ...(turn.referenceMentions ? {referenceMentions:turn.referenceMentions} : {}),
                      ...(turn.attachments ? {attachments: turn.attachments} : {}),
                      renewedFromRequestId: turn.requestId,
                    });
                  }}
                />
                {(turn.creatorQuote||turn.creatorOperation)&&<ConversationCreatorOperation turn={turn} projectId={projectId}
                  accountKey={accountKey} locale={locale} busy={studio.busy} onChange={studio.refresh}
                  onRenew={()=>{setText(turn.message);setFocus(turn.timelineFocus);setRevising(false);setShotPlanRevision(turn.shotPlanRevision);shelf.restore(imageTurnRetryInput(turn));composerRegion.current?.querySelector('textarea')?.focus();}}/>}
                {exportsEnabled && turn.exportQuote && <ConversationExportQuote quote={turn.exportQuote} jobs={exports.jobs} busy={studio.busy} locale={locale} onChange={exports.refresh} onRenew={()=>{const message=locale==='fr'?`Prépare un nouveau devis d’export ${turn.exportQuote!.qualityPreset} pour le montage actuel, ${turn.exportQuote!.includeAudio?'avec':'sans'} audio.`:`Prepare a fresh ${turn.exportQuote!.qualityPreset} export quote for the current cut, ${turn.exportQuote!.includeAudio?'with':'without'} audio.`;if(tasksEnabled){setFocus(undefined);setRevising(false);setShotPlanRevision(undefined);setText(message);shelf.clear();composerRegion.current?.querySelector('textarea')?.focus();}else void studio.submit({requestId:crypto.randomUUID(),message,references:[]});}}/>}
                {turn.analysisQuote&&<ConversationAnalysis quote={turn.analysisQuote} projectId={projectId} accountKey={accountKey} locale={locale} busy={studio.busy} onConfirmed={()=>void assistance.refresh()} onRenew={()=>{setFocus(turn.timelineFocus);setRevising(false);setShotPlanRevision(turn.shotPlanRevision);shelf.restore(imageTurnRetryInput(turn));setText(turn.message);composerRegion.current?.querySelector('textarea')?.focus();}}/>}
                {turn.generation?.result && <ConversationMedia result={turn.generation.result} locale={locale} />}
                {turn.generation &&
                  ["accepted", "running"].includes(turn.generation.status) && (
                    <p className={styles.muted} role="status">
                      {t('Creating your media', 'Le média se crée')}
                      {turn.generation.progress === null
                        ? "…"
                        : ` · ${turn.generation.progress}%`}
                    </p>
                  )}
              </article>;
            })}
            {studio.pending &&
              !studio.conversation.turns.some(
                (turn) => turn.requestId === studio.pending?.requestId,
              ) && (
                <p className={styles.userMessage}>{studio.pending.message}</p>
              )}
            {exportsEnabled && <ConversationRenderCards jobs={exports.jobs} locale={locale}/>}
            {exports.error && <p className={styles.muted}>{t('Film results are temporarily unavailable. Your conversation is saved.','Les rendus sont temporairement indisponibles. Votre conversation est conservée.')}</p>}
            {studio.busy && (
              <p className={styles.thinking} role="status">
                <span />
                {t('Milo is working…', 'Milo travaille…')}
              </p>
            )}
            <div ref={bottom} />
          </div>
          {!hasReturnBar&&latest}
          </div>
          {(studio.error || studio.canResumePending) && (
            <div className={styles.error} role="alert">
              <p>
                {studio.error ??
                  t('An exchange is pending. Resume it or edit your request.', 'Un échange est resté en attente. Vous pouvez le reprendre ou le modifier.')}
              </p>
              {canStartAssistanceFollowupWithoutChoice(studio.assistanceAction)?<button disabled={studio.busy} onClick={()=>{studio.discardPending();setFollowupNotice(true);}}>{t('Start a follow-up','Continuer avec un nouveau message')}</button>:studio.assistanceAction&&<button onClick={()=>setBudgetPrompt(value=>value+1)}>{t('Manage assistance','Gérer l’assistance')}</button>}
              {studio.pending&&<button disabled={studio.busy} onClick={()=>void Promise.all([studio.refresh(),assistance.refresh()])}>{t('Check result','Vérifier le résultat')}</button>}
              {studio.pending ? (
                <>
                  <button
                    disabled={studio.busy || (!!studio.assistanceAction&&!recoveredUsage)}
                    onClick={() => void studio.submit(studio.pending!)}
                  >
                    {t('Resume exchange', 'Reprendre l’échange')}
                  </button>
                  <button
                    disabled={studio.busy || (!!studio.assistanceAction&&!studio.assistanceAction.safeToStartNewRequest)}
                    onClick={() => {
                      const saved = studio.pending!;
                      setText(saved.message);
                      setFocus(saved.timelineFocus);setRevising(false);setShotPlanRevision(saved.shotPlanRevision);
                      shelf.restore(saved);
                      studio.discardPending();
                    }}
                  >
                    {t('Edit request', 'Modifier la demande')}
                  </button>
                </>
              ) : (
                <button
                  disabled={studio.busy}
                  onClick={() => void studio.refresh()}
                >
                  {studio.needsFunds ? t('Refresh balance', 'Actualiser le solde') : t('Check result', 'Vérifier le résultat')}
                </button>
              )}
            </div>
          )}
          {(authRequired||(fundingBlocked&&!studio.busy&&!studio.pending&&(!pausedForCredits||!!text.trim())))&&<MiloAccessNotice authRequired={authRequired} canUseLite={canUseMiloLite(assistance.status)} busy={assistance.busy} onLite={()=>void sendWithLite()} onCredits={()=>setBudgetPrompt(value=>value+1)}/>}
          {assistanceBlocked&&(!trial||!!assistance.error||(!studio.loading&&!!assistance.status&&!assistance.busy))&&!authRequired&&!fundingBlocked&&!studio.assistanceAction&&<div className={styles.assistanceNote} role="status"><span>{t('Your assistance allowance needs attention. Choose how to continue.','Votre allocation d’assistance nécessite votre attention. Choisissez comment continuer.')}</span><button onClick={()=>setBudgetPrompt(value=>value+1)}>{t('See options','Voir les options')}</button></div>}
          {followupNotice&&<p className={styles.assistanceNote} role="status">{t('Some work may already be saved. Send a follow-up to continue from your current project. Your original request will not be replayed.','Une partie du travail peut déjà être enregistrée. Envoyez un nouveau message pour continuer à partir du projet actuel. La demande initiale ne sera pas rejouée.')}</p>}
          {!!references.length && (
            <div className={styles.attachments} aria-label={t('Attached to next message','Joints au prochain message')}>
              {references.map(ref=>{
                const present=trial&&inEdit(ref.assetId);
                return <div key={ref.assetId} className={styles.referenceChip}>
                  <button type="button" onClick={()=>{shelf.setSelectedId(ref.assetId);if(compactReferences)setMobilePanel('references');else shelf.setExpanded(true);}}
                    aria-label={t('Preview ','Aperçu de ')+ref.label}>{ref.label}</button>
                  {trial&&editingEnabled && <button className={styles.insertReference} type="button"
                    disabled={!currentTimeline||!available||editing||!!timelineInsertion||shelf.uploading||present}
                    aria-label={present?t(ref.label+' in edit', ref.label+' dans le montage'):t('Add '+ref.label+' to edit','Ajouter '+ref.label+' au montage')}
                    title={present?t('Already in the edit','Déjà dans le montage'):t('Add to edit','Ajouter au montage')}
                    onClick={()=>insertReference(ref)}>
                    {present?<Check size={14}/>:<Clapperboard size={14}/>}
                    {editOpen && references.length===1 && (present?t('In edit','Dans le montage'):t('Add to edit','Ajouter au montage'))}
                  </button>}
                  <button type="button" onClick={()=>detach(ref)} aria-label={t('Remove ','Retirer ')+ref.label}><X size={12}/></button>
                </div>;
              })}
            </div>
          )}
          {editInProgress&&!!text.trim()&&<p role="status" className={styles.mediaStatus}>
            {t('Finish editing before sending. Your draft is here.','Termine la modification avant d’envoyer. Ton brouillon est conservé.')}
          </p>}
          {shelf.uploading&&<p className={styles.mediaStatus} role="status">{t('Importing your media…','Import de vos médias…')}</p>}
          {shelf.error&&<p className={styles.mediaStatus} role="alert">{shelf.error}</p>}
          {shotPlanRevision&&<p className={styles.mediaStatus} role="status">{t('Revised shot plan','Plan de séquences révisé')} · {shotPlanRevision.shots.length} {t('shots','plans')} · {shotPlanRevision.durationSec} s <button type="button" onClick={()=>setShotPlanRevision(undefined)}>{t('Remove plan','Retirer le plan')}</button></p>}
          {trial && editOpen && !focus && !!currentTimeline?.clips.length && !text.trim() && !references.length && !revising && !shotPlanRevision && available && <div className={styles.cutContext}>
            <div className={styles.suggest}>
              <button type="button" onClick={()=>startDraft(t('How could we improve the pacing of this edit?', 'Comment améliorer le rythme du montage ?'))}>{t('Improve the pace','Améliorer le rythme')}</button>
              <button type="button" onClick={()=>startDraft(t('Help me add a soundtrack to this edit.', 'Aide-moi à ajouter une piste son à ce montage.'))}>{t('Add sound','Ajouter une piste son')}</button>
            </div>
          </div>}
          {trial&&<div className={styles.draftLine}>
            <ConversationDraftContext locale={appLocale} focus={focus} stale={staleFocus} revising={revising}
              timeline={currentTimeline} thumbnail={selectedImage?.focus===focus?selectedImage?.url:undefined}
              onDraft={available&&!editInProgress&&!text.trim()&&canSuggestEdit&&!shotPlanRevision&&!revising?startDraft:undefined}
              onPreview={!staleFocus&&currentTimeline&&focus&&!editInProgress?()=>{
                setReview({clipId:focus.clipId,revision:currentTimeline.revision});
                changeView(true);
              }:undefined}
              onReselect={currentTimeline&&focus&&currentTimeline.clips.some(item=>item.id===focus.clipId)?()=>{
                const fresh=focusTimelineClip(currentTimeline,focus.clipId);
                if(fresh)setFocus(fresh);
                setReview({clipId:focus.clipId,revision:currentTimeline.revision});
                changeView(true);
              }:undefined}
              onClear={()=>setFocus(undefined)} onCancel={()=>{setFocus(undefined);setRevising(false);setText('');focusComposer();}}/>
            {hasReturnBar&&(latest||showReturn)&&<div className={styles.returnBar}>
              {latest}
              {showReturn&&currentTimeline&&<MontageResult locale={appLocale} open={false}
                timeline={currentTimeline} posters={editPosters} tab onReview={openResult}/>}
            </div>}
          </div>}
          <div ref={composerRegion} className={styles.composerRegion}
            onDragOver={event=>{if(event.dataTransfer.types.includes(MEDIA_SHELF_DRAG_TYPE)){event.preventDefault();event.dataTransfer.dropEffect='copy';}}}
            onDrop={event=>{const item=readShelfDrag(event.dataTransfer,shelf.items);if(item){event.preventDefault();event.stopPropagation();mention(item);}}}>
          <ImageConversationComposer key={JSON.stringify([accountKey, projectId])}
            compact={mobile || (trial && editOpen)}
            text={text}
            selected={focus?.kind??(trial&&editOpen?'edit':undefined)}
            pauseForVoice={trial?()=>pausePlayback.current?.():undefined}
            shortcuts={trial ? <ConversationShortcuts locale={appLocale} media={mediaEnabled} web={web&&!!assistance.status&&assistance.status.selectedModel!=='gpt-6-luna'} onDraft={insertShortcut}
              onEdit={editingEnabled&&currentTimeline?.clips.length?()=>changeView(!editOpen):undefined}
              editing={editOpen} blocked={!available || !!shotPlanRevision}/> : undefined}
            onTextChange={setText}
            onSend={() => void send()}
            sendBlocked={assistanceLoading || assistanceBlocked || staleFocus || editInProgress}
            blocked={studio.loading || studio.busy || !!studio.pending || shelf.uploading || unavailableReferences}
            libraryTrigger={libraryTrigger}
            onOpenLibrary={openReferences}
            locale={appLocale}
          />
          </div>
          <div className={styles.composerTools}>
            <div className={mobileStyles.mobileTools} data-reference-tools={compactReferences||undefined}>
              {!!shelf.items.length && <button type="button" ref={referencesTrigger} className={mobileStyles.references} aria-haspopup="dialog" aria-label={t(`References · ${references.length} attached`, `Références · ${references.length} ${references.length===1?'jointe':'jointes'}`)} onClick={() => setMobilePanel('references')}><Images size={17}/><span>{trial&&!references.length?t('References','Références'):references.length+' '+t('attached', references.length===1?'jointe':'jointes')}</span></button>}
              {editingEnabled && !trial && <button type="button" ref={filmTrigger} aria-haspopup="dialog" aria-label={t('Open film tools', 'Ouvrir les outils du film')} title={t('Film tools', 'Outils du film')} onClick={() => setMobilePanel('film')}><Clapperboard size={18}/>{trial&&<span>{t('Edit','Montage')}</span>}</button>}
            </div>
            {!trial && modeControl}
          </div>
          {trial && empty && !editOpen && draftFree && <ConversationIdeas locale={appLocale} media={mediaEnabled} web={pageIdeas} onDraft={startDraft}/>}
          {trial && localQa ?
            <p className={styles.trialNote}>{t('Local test · Simulated replies and credits · No charge', 'Essai local · Réponses et crédits simulés · Aucun débit')}</p> :
            <p className={styles.footnote}>{t('Review the price before each generation.', 'Vérifiez le prix avant chaque génération.')}</p>}
        </div>
        <ConversationMobilePanel mobile={compactReferences} open={mobilePanel === 'references'} title={t('References', 'Références')} closeLabel={t('Close references', 'Fermer les références')} kind="references" trigger={referencesTrigger} onClose={() => setMobilePanel(null)}>
          <ConversationMediaShelf projectId={projectId} items={shelf.items} selectedId={shelf.selectedId} expanded={compactReferences ? mobilePanel === 'references' : shelf.expanded} attachedIds={references.map(ref=>ref.assetId)} locale={locale} onSelect={shelf.setSelectedId} onToggle={()=>shelf.setExpanded(current=>!current)} onMention={item=>{mention(item);if(compactReferences){setMobilePanel(null);requestAnimationFrame(()=>composerRegion.current?.querySelector('textarea')?.focus());}}} onAttach={item => { void shelf.attachWithRights(item); }} onDetach={detach} onInsert={editingEnabled&&!trial?asset=>{setTimelineInsertion({key:crypto.randomUUID(),asset});if(mobile)setMobilePanel('film');}:undefined}/>
          {compactReferences && <><p className={mobileStyles.referenceHint}>{t('Attached to your next message', 'Jointes à votre prochain message')}</p><div className={mobileStyles.referenceAttachments}>{references.map(ref=><button key={ref.assetId} type="button" onClick={()=>detach(ref)} aria-label={t('Remove ', 'Retirer ')+ref.label}>{ref.label}<X size={14}/></button>)}{!references.length && <p className={mobileStyles.referenceHint}>{t('No references attached', 'Aucune référence jointe')}</p>}</div></>}
        </ConversationMobilePanel>
      </div>
      {montage}
      {help && <ConversationHelp trial={trial} offline={localQa} locale={locale} editingEnabled={editingEnabled} onClose={() => setHelp(false)} trigger={helpTrigger}/>}
      <ImageReferenceLibrary
          open={library}
          trial={trial}
          offline={trial&&localQa}
          accountKey={accountKey}
          onClose={() => setLibrary(false)}
          onSelect={select}
          onSelectMany={libraryPurpose === "reference" ? selectMany : undefined}
          mediaEnabled={mediaEnabled}
          characterProjectId={characterEnabled ? projectId : undefined}
          purpose={libraryPurpose}
          returnFocusTo={libraryOpener.current}
          locale={appLocale === 'es' ? 'es' : locale}
        />
    </section>
  );
}

/** A new account/project must also discard unsent local drafts and preview grants. */
export default function StudioImageConversation(props:Parameters<typeof StudioImageConversationWorkspace>[0]) {
  return <StudioImageConversationWorkspace key={`${props.accountKey}:${props.projectId}`} {...props}/>;
}
