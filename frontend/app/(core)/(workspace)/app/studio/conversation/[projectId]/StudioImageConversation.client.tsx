"use client";
import { useEffect, useRef, useState } from "react";
import { HelpCircle, ArrowDown, X, ImagePlus, Images, Clapperboard } from "lucide-react";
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
import {ConversationTimeline} from './_components/ConversationTimeline.client';
import {useConversationExports} from './_hooks/useConversationExports';
import {ConversationRenderCards} from './_components/ConversationRenderCards.client';
import {imageTurnRetryInput,type ImageTurnInput} from '@/lib/studio/image-conversation-contract';
import {useThemePreference} from '@/hooks/useThemePreference';
import {ConversationProjects} from '../../_components/ConversationProjects.client';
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
  const mobile = useStudioMobileLayout(root);
  const [mobilePanel, setMobilePanel] = useState<'references' | 'film' | null>(null);
  const referencesTrigger = useRef<HTMLButtonElement>(null);
  const filmTrigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {if (!mobile) setMobilePanel(null);}, [mobile]);
  const [help, setHelp] = useState(false);
  const [following, setFollowing] = useState(true);
  const helpTrigger = useRef<HTMLButtonElement>(null);
  const composerRegion = useRef<HTMLDivElement>(null);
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
  const unavailableReferences = !mediaEnabled&&references.some(ref=>ref.kind&&ref.kind!=='image');
  const [dropping,setDropping] = useState(false);
  const dragDepth=useRef(0);
  const [library, setLibrary] = useState(false);
  const [libraryPurpose,setLibraryPurpose] = useState<'reference'|'timeline'>('reference');
  const [timelineInsertion,setTimelineInsertion] = useState<{key: string;asset: ImageLibraryAsset} | null>(null);
  const {resolvedTheme} = useThemePreference();
  const tone = resolvedTheme === 'light' ? 'olive' : 'charcoal';
  const libraryTrigger = useRef<HTMLButtonElement>(null);
  const libraryOpener = useRef<HTMLButtonElement | null>(null);
  const log = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (follow.current && (studio.conversation.turns.length || studio.pending))
      bottom.current?.scrollIntoView({ block: "end", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [studio.conversation, studio.pending, studio.busy,exports.jobs]);
  useEffect(() => {
    const element = log.current;
    if (!mobile || !element) return;
    const observer = new ResizeObserver(() => {if (follow.current) element.scrollTop = element.scrollHeight;});
    observer.observe(element);
    return () => observer.disconnect();
  }, [mobile]);
  function openReferences(trigger: HTMLButtonElement) {libraryOpener.current=trigger;setLibraryPurpose('reference');setLibrary(true);}
  function startDraft(value: string) {
    if (!text.trim()) setText(value);
    composerRegion.current?.querySelector('textarea')?.focus();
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
      setText(studio.pending.message);setShotPlanRevision(studio.pending.shotPlanRevision);shelf.restore(studio.pending);studio.discardPending();
    } else if(studio.pending&&studio.assistanceAction?.canStartFollowup) {
      studio.discardPending();setFollowupNotice(true);
    }
  }
  // Restore only a server-confirmed rejection before any model call; unknown calls keep their recovery identity.
  useEffect(()=>{
    const pending=studio.pending,action=studio.assistanceAction;
    if(!pending||studio.busy||!action?.safeToStartNewRequest||!['included_exhausted','paid_budget_exhausted'].includes(action.reason))return;
    setFundingDecline({action,revision:assistance.status?.revision??-1});
    setText(current=>current||pending.message);setShotPlanRevision(pending.shotPlanRevision);shelf.restore(pending);studio.discardPending();
  },[studio,shelf,assistance.status?.revision]);
  const liteSending=useRef(false);
  const latestSend=useRef<(status:StudioAssistanceStatus)=>Promise<void>>(async()=>{});
  async function sendWithLite(){
    if(liteSending.current||studio.busy||studio.pending||assistance.busy||!text.trim()||!canUseMiloLite(assistance.status))return;
    liteSending.current=true;
    try{
      const accepted=await assistance.choose({action:'select_luna',expectedRevision:assistance.status!.revision});
      const fresh=assistance.getStatus();
      if(accepted&&fresh?.selectedModel==='gpt-6-luna'&&fresh.canContinue&&canUseMiloLite(fresh))await latestSend.current(fresh);
    }finally{liteSending.current=false;}
  }
  async function send(status=assistance.getStatus()) {
    if (!status?.enabled || !status.canContinue || status.unresolvedCalls || needsMiloCredits(status) || !text.trim() || studio.loading || studio.busy || studio.pending || shelf.uploading || unavailableReferences) return;
    const input:ImageTurnInput = {
      requestId: crypto.randomUUID(),
      message: text,
      ...(shotPlanRevision?{shotPlanRevision}:{}),
      locale:appLocale,
      ...(tasksEnabled?{taskBudget:{...STUDIO_CONVERSATION_TASK_BUDGET,model:status.selectedModel,assistanceRevision:status.revision}}:{}),
      references: references.filter(ref => !ref.kind || ref.kind === 'image').map((ref) => ref.assetId),
      ...(references.length ? {referenceMentions:references.map(ref=>({assetId:ref.assetId,label:ref.label}))} : {}),
      ...(mediaEnabled ? {attachments: references.filter(ref => ref.kind === 'video' || ref.kind === 'audio').map(ref => ({type: 'asset' as const, assetId: ref.assetId, kind: ref.kind as 'video' | 'audio'}))} : {}),
    };
    setText("");setShotPlanRevision(undefined);setFollowupNotice(false);setFundingDecline(null);
    follow.current = true;
    await studio.submit(input);
  }
  latestSend.current=send;
  return (
    <section
      className={styles.studio}
      data-tone={tone}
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
          <button ref={helpTrigger} aria-label={t('Studio help','Aide Studio')} onClick={() => setHelp(true)}><HelpCircle size={18}/></button>
          <ConversationProjects accountKey={accountKey} currentProjectId={projectId} locale={locale} onRename={id=>{if(id===projectId)void studio.refresh();}}/>
        </div>
      </header>
      <div className={styles.canvas} data-has-media={shelf.items.length>0} data-dropping={dropping}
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
            {!studio.loading && !studio.error && !studio.conversation.turns.length && !studio.pending && <ConversationWelcome locale={locale} onDraft={startDraft} hasDraft={!!text.trim()}/>}
            {studio.conversation.turns.map((turn) => (
              <article key={turn.requestId} className={styles.turn}>
                <p className={styles.userMessage}>{turn.message}</p>
                {!!(turn.references.length + (turn.attachments?.length ?? 0)) && (
                  <span className={styles.referenceNote}>
                    {turn.references.length + (turn.attachments?.length ?? 0)} {t('attached references', 'références jointes')}
                  </span>
                )}
                {turn.reply && (
                  <div className={styles.reply}>
                    <ConversationReply text={turn.reply} className={styles.replyBody}/>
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
                {turn.task&&<ConversationTask fundingAvailable={paidFundingAvailable} liteAvailable={canUseMiloLite(assistance.status)&&!assistance.error} compact={mobile} task={turn.task} projectId={projectId} accountKey={accountKey} locale={locale} onChanged={()=>{void studio.refresh();void assistance.refresh();}} onAssistance={()=>setBudgetPrompt(value=>value+1)} onSimplify={()=>{studio.discardPending();setText(turn.message);setShotPlanRevision(turn.shotPlanRevision);shelf.restore(imageTurnRetryInput(turn));composerRegion.current?.querySelector('textarea')?.focus();}}/>}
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
                    if(tasksEnabled){setText(turn.message);setShotPlanRevision(turn.shotPlanRevision);shelf.restore(imageTurnRetryInput(turn));composerRegion.current?.querySelector('textarea')?.focus();return;}
                    void studio.submit({
                      requestId: crypto.randomUUID(),
                      message: turn.message,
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
                  onRenew={()=>{setText(turn.message);setShotPlanRevision(turn.shotPlanRevision);shelf.restore(imageTurnRetryInput(turn));composerRegion.current?.querySelector('textarea')?.focus();}}/>}
                {exportsEnabled && turn.exportQuote && <ConversationExportQuote quote={turn.exportQuote} jobs={exports.jobs} busy={studio.busy} locale={locale} onChange={exports.refresh} onRenew={()=>{const message=locale==='fr'?`Prépare un nouveau devis d’export ${turn.exportQuote!.qualityPreset} pour le montage actuel, ${turn.exportQuote!.includeAudio?'avec':'sans'} audio.`:`Prepare a fresh ${turn.exportQuote!.qualityPreset} export quote for the current cut, ${turn.exportQuote!.includeAudio?'with':'without'} audio.`;if(tasksEnabled){setText(message);shelf.clear();composerRegion.current?.querySelector('textarea')?.focus();}else void studio.submit({requestId:crypto.randomUUID(),message,references:[]});}}/>}
                {turn.analysisQuote&&<ConversationAnalysis quote={turn.analysisQuote} projectId={projectId} accountKey={accountKey} locale={locale} busy={studio.busy} onConfirmed={()=>void assistance.refresh()} onRenew={()=>{shelf.restore(imageTurnRetryInput(turn));setText(turn.message);composerRegion.current?.querySelector('textarea')?.focus();}}/>}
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
              </article>
            ))}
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
          {!following && <button className={styles.jumpLatest} aria-label={t('Latest message','Dernier message')} onClick={() => {follow.current = true;setFollowing(true);if(mobile)log.current?.scrollTo({top:log.current.scrollHeight,behavior:'instant'});else bottom.current?.scrollIntoView({block:'end',behavior:'instant'});}}><ArrowDown size={16}/><span>{t('Latest message','Dernier message')}</span></button>}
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
                      setShotPlanRevision(saved.shotPlanRevision);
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
          {assistanceBlocked&&!authRequired&&!fundingBlocked&&!studio.assistanceAction&&<div className={styles.assistanceNote} role="status"><span>{t('Your assistance allowance needs attention. Choose how to continue.','Votre allocation d’assistance nécessite votre attention. Choisissez comment continuer.')}</span><button onClick={()=>setBudgetPrompt(value=>value+1)}>{t('See options','Voir les options')}</button></div>}
          {followupNotice&&<p className={styles.assistanceNote} role="status">{t('Some work may already be saved. Send a follow-up to continue from your current project. Your original request will not be replayed.','Une partie du travail peut déjà être enregistrée. Envoyez un nouveau message pour continuer à partir du projet actuel. La demande initiale ne sera pas rejouée.')}</p>}
          {!!references.length && (
            <div className={styles.attachments} aria-label={t('Attached to next message','Joints au prochain message')}>
              {references.map((ref) => (
                <div key={ref.assetId} className={styles.referenceChip}><button onClick={()=>{shelf.setSelectedId(ref.assetId);shelf.setExpanded(true);}} aria-label={t('Preview ','Aperçu de ')+ref.label}>{ref.label}</button><button onClick={()=>detach(ref)} aria-label={t('Remove ','Retirer ')+ref.label}><X size={12}/></button></div>
              ))}
            </div>
          )}
          {shelf.uploading&&<p className={styles.mediaStatus} role="status">{t('Importing your media…','Import de vos médias…')}</p>}
          {shelf.error&&<p className={styles.mediaStatus} role="alert">{shelf.error}</p>}
          {shotPlanRevision&&<p className={styles.mediaStatus} role="status">{t('Revised shot plan','Plan de séquences révisé')} · {shotPlanRevision.shots.length} {t('shots','plans')} · {shotPlanRevision.durationSec} s <button type="button" onClick={()=>setShotPlanRevision(undefined)}>{t('Remove plan','Retirer le plan')}</button></p>}
          <div ref={composerRegion} className={styles.composerRegion}
            onDragOver={event=>{if(event.dataTransfer.types.includes(MEDIA_SHELF_DRAG_TYPE)){event.preventDefault();event.dataTransfer.dropEffect='copy';}}}
            onDrop={event=>{const item=readShelfDrag(event.dataTransfer,shelf.items);if(item){event.preventDefault();event.stopPropagation();mention(item);}}}>
          <ImageConversationComposer key={JSON.stringify([accountKey, projectId])}
            compact={mobile}
            text={text}
            onTextChange={setText}
            onSend={() => void send()}
            sendBlocked={assistanceLoading || assistanceBlocked}
            blocked={studio.loading || studio.busy || !!studio.pending || shelf.uploading || unavailableReferences}
            libraryTrigger={libraryTrigger}
            onOpenLibrary={openReferences}
            locale={appLocale}
          />
          </div>
          <div className={styles.composerTools}>
            <div className={mobileStyles.mobileTools}>
              {!!shelf.items.length && <button type="button" ref={referencesTrigger} className={mobileStyles.references} aria-haspopup="dialog" aria-label={t(`References · ${references.length} attached`, `Références · ${references.length} jointes`)} onClick={() => setMobilePanel('references')}><Images size={17}/><span>{references.length} {t('attached', 'jointes')}</span></button>}
              {editingEnabled && <button type="button" ref={filmTrigger} aria-haspopup="dialog" aria-label={t('Open film tools', 'Ouvrir les outils du film')} title={t('Film tools', 'Outils du film')} onClick={() => setMobilePanel('film')}><Clapperboard size={18}/></button>}
            </div>
          <StudioAssistance tasksEnabled={tasksEnabled} {...assistance} locale={locale} conversationBusy={studio.busy} onChoice={afterAssistanceChoice} openSignal={budgetPrompt}/>
          </div>
          <p className={styles.footnote}>{t('Review the price before each generation.', 'Vérifiez le prix avant chaque génération.')}</p>
        </div>
        <ConversationMobilePanel mobile={mobile} open={mobilePanel === 'references'} title={t('References', 'Références')} closeLabel={t('Close references', 'Fermer les références')} kind="references" trigger={referencesTrigger} onClose={() => setMobilePanel(null)}>
          <ConversationMediaShelf projectId={projectId} items={shelf.items} selectedId={shelf.selectedId} expanded={mobile ? mobilePanel === 'references' : shelf.expanded} attachedIds={references.map(ref=>ref.assetId)} locale={locale} onSelect={shelf.setSelectedId} onToggle={()=>shelf.setExpanded(current=>!current)} onMention={item=>{mention(item);if(mobile){setMobilePanel(null);requestAnimationFrame(()=>composerRegion.current?.querySelector('textarea')?.focus());}}} onAttach={item => { void shelf.attachWithRights(item); }} onDetach={detach} onInsert={editingEnabled?asset=>{setTimelineInsertion({key:crypto.randomUUID(),asset});if(mobile)setMobilePanel('film');}:undefined}/>
          {mobile && <><p className={mobileStyles.referenceHint}>{t('Attached to your next message', 'Jointes à votre prochain message')}</p><div className={mobileStyles.referenceAttachments}>{references.map(ref=><button key={ref.assetId} type="button" onClick={()=>detach(ref)} aria-label={t('Remove ', 'Retirer ')+ref.label}>{ref.label}<X size={14}/></button>)}{!references.length && <p className={mobileStyles.referenceHint}>{t('No references attached', 'Aucune référence jointe')}</p>}</div></>}
        </ConversationMobilePanel>
      </div>
      {editingEnabled && <ConversationMobilePanel mobile={mobile} open={mobilePanel === 'film'} title={t('Film tools', 'Outils du film')} closeLabel={t('Close film tools', 'Fermer les outils du film')} kind="film" trigger={filmTrigger} onClose={() => setMobilePanel(null)}>
        <ConversationTimeline accountKey={accountKey} visible={!mobile || mobilePanel === 'film'} projectId={projectId} projectName={studio.conversation.projectName} refreshKey={studio.conversation} insertion={timelineInsertion} onOpenLibrary={trigger => {libraryOpener.current=trigger;setLibraryPurpose('timeline');setLibrary(true);}} exportAvailable={exportAvailable} exportPending={exports.working} exportJobs={exports.jobs} onExportChange={exports.refresh}/>
      </ConversationMobilePanel>}
      {help && <ConversationHelp locale={locale} editingEnabled={editingEnabled} onClose={() => setHelp(false)} trigger={helpTrigger}/>}
      <ImageReferenceLibrary
          open={library}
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
