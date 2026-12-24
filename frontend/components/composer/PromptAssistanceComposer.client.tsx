'use client';
import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode, type MutableRefObject } from 'react';
import { DictationButton } from '@/components/composer/DictationButton.client';
import { PromptAssistancePanel, type PromptAssistancePanelProps } from './PromptAssistancePanel.client';
import { usePromptAssistancePreview, type PromptAssistanceContext } from './usePromptAssistancePreview';
import { promptAssistanceCopy } from './prompt-assistance-copy';
import styles from './prompt-assistance.module.css';
import { isMiloEntry, isMiloRefineEntry, miloRefineWelcome } from '@/lib/prompt-assistance/marketing-entry';
import { Maximize2, Minimize2, SquarePen, Sparkles, ChevronDown, CircleHelp, ScanSearch } from 'lucide-react';
import { useComposerWorkspaceControls } from './ComposerWorkspaceControls.client';
import { MILO_LEVELS, miloLevelForModel } from '@/lib/studio/assistance-contract';
import type { PromptReferenceLocation } from '@/lib/prompt-assistance/contract';
import { PROMPT_ASSISTANCE_LIVE } from '@/lib/prompt-assistance/contract';
import { useStudioAssistance } from '@/app/(core)/(workspace)/app/studio/conversation/[projectId]/_hooks/useStudioAssistance';
import { StudioAssistanceCreditsDialog } from '@/app/(core)/(workspace)/app/studio/conversation/[projectId]/_components/StudioAssistanceCredits.client';
import { PromptAssistanceFeedback,promptAssistanceLoadingMessage } from './PromptAssistanceFeedback.client';
import { PROMPT_REFERENCE_PERCEPTION } from '@/lib/prompt-assistance/analysis-contract';
import { MiloAccessNotice, MiloFundingNotice } from './MiloAccessNotice.client';
import { needsMiloCredits, canUseMiloLite, isMiloFundingRejection } from '@/lib/studio/milo-funding';
import { PROMPT_ASSISTANCE_TEXT_MAX_CHARS } from '@/lib/prompt-assistance/limits';
import {PromptPreviousReply} from './PromptPreviousReply.client';
import { PromptReferenceAnalysis } from './PromptReferenceAnalysis.client';
import analysisStyles from './prompt-reference-analysis.module.css';

export type PromptReferenceManager = MutableRefObject<((reference:PromptReferenceLocation)=>void)|null>;
export type PromptReferenceManagement = {fields:readonly string[];manage:(reference:PromptReferenceLocation)=>void};

export type PromptAssistanceGenerationState = { blocked:boolean; hint:string|null };

export type InlineMiloConversation = {
  question: string;
  placeholder: string;
  applyLabel: string;
  /** A message staged before sign-in. Never send or replace an existing draft. */
  initialMessage?: string;
  /** A host starts a genuinely empty conversation only on an explicit new document. */
  newDocument?: MutableRefObject<(() => boolean) | null>;
  thread?: PromptAssistancePanelProps['thread'];
  onMessageSent?: (message: string) => void;
  shortcuts?: (prepare: (message: string) => void, message: string, clear: () => void) => ReactNode;
};

export function PromptAssistanceComposer({ context, conversation, locale, modelLabel, draftText, onApplyText, children, writingActions, renderReferences, manageableReferenceFields, referenceManagement, modeControl, target = 'prompt', maxLength, blocked, disabledReason, onGenerationStateChange }: {
  conversation?: InlineMiloConversation;
  context: PromptAssistanceContext; locale: string; modelLabel: string; draftText: string;
  onApplyText: (text: string) => void; children: ReactNode;
  /** Optional shortcuts. They only prepare an editable message, never send or apply it. */
  writingActions?: readonly { label: string; message: string }[];
  renderReferences?: (insert?: (token: string) => void, manager?:PromptReferenceManager) => ReactNode;
  manageableReferenceFields?:readonly string[];referenceManagement?:PromptReferenceManagement;
  modeControl?: ReactNode;
  target?: 'prompt' | 'script' | 'lyrics'; maxLength?: number; blocked?: boolean; disabledReason?: string;
  onGenerationStateChange?: (state:PromptAssistanceGenerationState) => void;
}) {
  const referenceManager=useRef<((reference:PromptReferenceLocation)=>void)|null>(null);
  const [perceptionRevision, setPerceptionRevision] = useState(0);
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [analysisOpen,setAnalysisOpen]=useState(false);
  const analysisTrigger=useRef<HTMLButtonElement>(null);
  const controller = usePromptAssistancePreview({ ...context, locale, draftText, onApplyText, target, maxLength, blocked, perceptionRevision });
  const { state, dispatch } = controller;
  useEffect(()=>setAnalysisOpen(false),[controller.transport.chatKey]);
  const lastAssistant=state.messages.findLast(item=>item.role==='assistant');
  const analysisRecommendation=lastAssistant?.analysisRequest?{id:lastAssistant.id,request:lastAssistant.analysisRequest,requestId:lastAssistant.analysisRequestId}:undefined;
  const entryDismissed = useRef(false);
  const [refineEntry, setRefineEntry] = useState(false);
  useEffect(() => {
    setRefineEntry(isMiloRefineEntry(window.location.search));
    if (!disabledReason && !entryDismissed.current && isMiloEntry(window.location.search)) dispatch({ type: 'mode', mode: 'milo' });
  }, [context.scopeKey, disabledReason, dispatch]);
  const helpLabel = locale.startsWith('fr') ? 'Découvrir Milo' : locale.startsWith('es') ? 'Conocer a Milo' : 'Meet Milo';
  const helpHref = `${locale.startsWith('fr') ? '/fr' : locale.startsWith('es') ? '/es' : ''}/ai-video-prompt-generator`;
  const credits = useStudioAssistance(JSON.stringify([context.accountKey??null,context.scopeKey]), controller.transport.waiting || controller.transport.previousWaiting, { onPendingRequest:PROMPT_ASSISTANCE_LIVE?controller.transport.observePendingRequest:undefined, endpoint: PROMPT_ASSISTANCE_LIVE ? '/api/prompt-assistance' : '/api/studio/assistance', wrapChoice: PROMPT_ASSISTANCE_LIVE });
  const [creditsOpen, setCreditsOpen] = useState(false);
  const creditsTrigger = useRef<HTMLButtonElement>(null);
  const creditsOpener = useRef<HTMLButtonElement | null>(null);
  const openCredits = (event?: MouseEvent<HTMLButtonElement>) => {
    creditsOpener.current = event?.currentTarget ?? creditsTrigger.current;
    setCreditsOpen(true);
    void credits.refresh();
  };
  const liveBusy = controller.transport.waiting || controller.transport.recovery || controller.transport.loading || controller.transport.loadError || analysisBusy || controller.transport.analysisPending;
  const authRequired=credits.error==='AUTH_REQUIRED'||['UNAUTHORIZED','AUTH_REQUIRED'].includes(controller.transport.error??'');
  // Display only: admission always uses the fresh credits status/revision below.
  const knownLevel=useRef<{accountKey:string;label:string}|null>(null);
  if(!context.accountKey||knownLevel.current?.accountKey!==context.accountKey||authRequired)knownLevel.current=null;
  const levelVerified=Boolean(credits.status&&!credits.error&&!authRequired);
  if(levelVerified&&context.accountKey)knownLevel.current={accountKey:context.accountKey,label:MILO_LEVELS[miloLevelForModel(credits.status!.selectedModel)].label};
  const levelLabel=levelVerified?MILO_LEVELS[miloLevelForModel(credits.status!.selectedModel)].label:knownLevel.current?.label;
  const fundingAction = credits.status?.revision === controller.transport.fundingRevision ? controller.transport.nextAction : null;
  const fundingBlocked = PROMPT_ASSISTANCE_LIVE && !controller.transport.recovery && !controller.transport.waiting && needsMiloCredits(credits.status, fundingAction);
  const liveBlocked = PROMPT_ASSISTANCE_LIVE && (!context.live || fundingBlocked || authRequired || !credits.status?.enabled || !!credits.error || credits.busy || liveBusy || controller.transport.accountPending || !!credits.status.unresolvedCalls);
  const hasDraft = Boolean(state.message.trim());
  const liteAvailable = !credits.error && canUseMiloLite(credits.status);
  const liteSwitching = credits.busy && !creditsOpen;
  const canSendWithLite = liteAvailable && hasDraft && state.message.length <= PROMPT_ASSISTANCE_TEXT_MAX_CHARS
    && Boolean(context.live) && !blocked && !liveBusy && !credits.busy
    && !controller.transport.accountPending && !controller.transport.exhausted;
  const liteSending = useRef(false);
  const latest = useRef({ controller, scope: context.scopeKey });
  latest.current = { controller, scope: context.scopeKey };
  async function sendWithLite() {
    if (liteSending.current || !canSendWithLite || !credits.status) return;
    liteSending.current = true;
    try {
      const accepted = await credits.choose({ action: 'select_luna', expectedRevision: credits.status.revision });
      const fresh = credits.getStatus();
      const current = latest.current;
      if (accepted && fresh?.selectedModel === 'gpt-6-luna' && fresh.canContinue && canUseMiloLite(fresh)
        && current.scope === context.scopeKey && current.controller.transport.chatKey === controller.transport.chatKey) {
        if (current.controller.send(fresh)) conversation?.onMessageSent?.(current.controller.state.message.trim());
      }
    } finally {
      liteSending.current = false;
    }
  }
  const copy = promptAssistanceCopy(locale);
  const id = useId();
  const [copied, setCopied] = useState(false);
  // An accepted suggestion in a host editor becomes the live document in
  // the thread. Keep recovery data intact, without a second stale Apply box.
  const [accepted, setAccepted] = useState<string>();
  const suggestion = conversation && state.proposal ? JSON.stringify(
    [controller.transport.chatKey, state.proposal.requestId, state.proposal.id, state.proposal.text]) : undefined;
  const showSuggestion = !suggestion || accepted !== suggestion;
  useLayoutEffect(() => {
    const action = conversation?.newDocument;
    if (!action) return;
    action.current = () => {
      if (state.pending || controller.transport.waiting || controller.transport.analysisPending) return false;
      if (!controller.newChat(true)) return false;
      setAccepted(undefined);
      return true;
    };
    return () => { action.current = null; };
  });
  const [expandedConversation, setExpandedConversation] = useState(false);
  const controls = useComposerWorkspaceControls();
  const milo = (Boolean(conversation) || state.mode === 'milo') && !disabledReason;
  // A standalone conversation advises a separate editor. Reading an answer
  // or leaving an optional suggestion unapplied must not lock that editor.
  const generationBlocked = milo && (conversation
    ? controller.transport.waiting || Boolean(state.pending)
    : !controller.appliedPromptCurrent || liveBusy || Boolean(state.pending));
  const resumed = useRef(false);
  useEffect(() => {
    if (!conversation?.initialMessage || resumed.current || controller.transport.loading || controller.transport.loadError) return;
    resumed.current = true;
    if (!hasDraft) dispatch({ type: 'message', text: conversation.initialMessage });
  }, [conversation?.initialMessage, controller.transport.loading, controller.transport.loadError, hasDraft, dispatch]);
  const generationHint = generationBlocked ? state.proposal && !state.pending ? copy.generateUsePrompt : copy.generateContinue : null;
  useLayoutEffect(() => {
    onGenerationStateChange?.({blocked:generationBlocked,hint:generationHint});
  }, [generationBlocked,generationHint,onGenerationStateChange]);
  const frame = useRef<HTMLDivElement>(null);
  const manualWriting = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = manualWriting.current;
    if (!element || milo) return;
    const syncHeight = () => {
      const height = element.getBoundingClientRect().height;
      if (height > 0) frame.current?.style.setProperty('--manual-writing-height', `${height}px`);
    };
    syncHeight();
    const observer = new ResizeObserver(syncHeight);
    observer.observe(element);
    return () => observer.disconnect();
  }, [milo]);
  const focusSuggestion = useRef(false);
  useLayoutEffect(() => {
    if (!milo || !focusSuggestion.current) return;
    focusSuggestion.current = false;
    controller.input.current?.focus();
  }, [milo, controller.input]);
  const prepareMessage = (message?: string) => {
    if (disabledReason || blocked || liveBusy || state.pending || liteSwitching) return;
    entryDismissed.current = true;
    if (conversation) {
      if (message && !hasDraft) dispatch({ type: 'message', text: message });
      controller.input.current?.focus();
      return;
    }
    focusSuggestion.current = true;
    dispatch({ type: 'mode', mode: 'milo' });
    if (message && !hasDraft) dispatch({ type: 'message', text: message });
  };
  const resumeLabel = locale.startsWith('fr') ? 'Reprendre avec Milo' : locale.startsWith('es') ? 'Seguir con Milo' : 'Resume with Milo';
  const manualReferences = !milo ? renderReferences?.(target === 'script' ? token => { dispatch({ type: 'mode', mode: 'milo' }); controller.insertMention(token); } : undefined) : null;
  const signInNotice = PROMPT_ASSISTANCE_LIVE && authRequired
    ? <MiloAccessNotice authRequired placement="input" onLite={() => void sendWithLite()} onCredits={openCredits} />
    : null;
  const fundingNotice = fundingBlocked && !authRequired
    ? <MiloFundingNotice status={credits.error ? null : credits.status} locale={locale} rejected={isMiloFundingRejection(fundingAction)}
        hasDraft={hasDraft} canUseLite={liteAvailable} canSendWithLite={canSendWithLite} switching={liteSwitching}
        busy={liveBusy || credits.busy} onLite={() => void sendWithLite()} onCredits={openCredits} />
    : null;
  const feedbackError=controller.transport.loading?'RESTORING':(controller.transport.nextAction&&credits.status?.revision!==controller.transport.fundingRevision?null:controller.transport.error)??credits.error??(!credits.status?'LOADING':!credits.status.enabled?'ASSISTANCE_DISABLED':credits.status.unresolvedCalls?'USAGE_UNRESOLVED':null);
  const loadingStatus=PROMPT_ASSISTANCE_LIVE&&!controller.transport.recovery&&!controller.transport.waiting?promptAssistanceLoadingMessage(feedbackError):null;
  const undoControl = state.undo ? <div className={styles.undo}><span>{copy.applied}</span><button type="button" disabled={!controller.canUndo || blocked} onClick={controller.undo}>{copy.undo}</button></div> : null;
  const undoInHeader = Boolean(writingActions && !milo && controller.canUndo);
  return <div ref={frame} className={`${styles.root}${expandedConversation && milo ? ` ${styles.expandedConversation}` : ''}`} data-prompt-assistance-preview data-inline-conversation={conversation ? true : undefined} data-audio-console={writingActions ? milo ? 'assistant' : 'manual' : undefined}>
    {!conversation && <div className={styles.header}>
    <div className={styles.tabs} role="tablist" aria-label="Writing mode" onKeyDown={event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 'prompt' : event.key === 'End' ? 'milo' : milo ? 'prompt' : 'milo';
      if (next === 'milo' && disabledReason) return;
      entryDismissed.current = true; dispatch({ type: 'mode', mode: next }); document.getElementById(`${id}-${next}-tab`)?.focus();
    }}>
      <button type="button" id={`${id}-prompt-tab`} role="tab" aria-selected={!milo} aria-controls={`${id}-manual`} tabIndex={milo ? -1 : 0} onClick={() => { entryDismissed.current = true; dispatch({ type: 'mode', mode: 'prompt' }); }}>{copy.manual}</button>
      <button type="button" id={`${id}-milo-tab`} role="tab" aria-label={writingActions ? copy.assistant : undefined} title={writingActions ? copy.assistant : undefined} aria-selected={milo} aria-controls={`${id}-milo`} tabIndex={milo ? 0 : -1} disabled={Boolean(disabledReason)} onClick={() => dispatch({ type: 'mode', mode: 'milo' })}>{writingActions ? <><Sparkles size={16} aria-hidden />Milo</> : copy.assistant}</button>
    </div>
    {undoInHeader ? undoControl : modeControl}
    </div>}
    {disabledReason ? <p className={styles.warning}>{disabledReason}</p> : null}
    {!conversation && <div id={`${id}-manual`} role="tabpanel" aria-labelledby={`${id}-prompt-tab`} hidden={milo}>
      <div className={styles.manualSurface} data-assistance-manual-input>
        <div ref={manualWriting}>{children}</div>
        <div className={styles.manualReferences}><div className={styles.sendRow}>
          <div className={styles.inputReferences}>{!milo ? controls?.modelControl : null}{manualReferences}
            {writingActions?.length && !milo && !disabledReason ? <div className={styles.writingActions} role="group" aria-label="Milo">
              {hasDraft ? <button type="button" disabled={Boolean(blocked || liveBusy || state.pending || liteSwitching)} onClick={() => prepareMessage()}>{resumeLabel}</button> :
                <>{writingActions.map(action => <button type="button" key={action.label}
                  disabled={Boolean(blocked || liveBusy || state.pending || liteSwitching)} onClick={() => prepareMessage(action.message)}>{action.label}</button>)}</>}
            </div> : null}
          </div>
          <span className={styles.sendPlaceholder}>{!milo && !disabledReason && <DictationButton
            key={JSON.stringify([context.scopeKey, context.accountKey, modelLabel, target])}
            getTextField={() => manualWriting.current?.querySelector<HTMLTextAreaElement>('textarea[data-assistance-draft]') ?? manualWriting.current?.querySelector('textarea')} locale={locale} value={draftText} onChange={onApplyText} maxLength={maxLength} disabled={blocked} />}</span>
        </div></div>
      </div>
    </div>}
    <div id={`${id}-milo`} role={conversation ? 'group' : 'tabpanel'} aria-label={conversation ? 'Milo' : undefined}
      aria-labelledby={conversation ? undefined : `${id}-milo-tab`} hidden={!milo}>
      {milo ? <PromptAssistancePanel dictationKey={JSON.stringify([context.accountKey, controller.transport.chatKey, modelLabel])} key={context.scopeKey} modelControl={controls?.modelControl} locale={locale} modelLabel={modelLabel} inputReadOnly={controller.transport.loading || controller.transport.loadError || liteSwitching} sendBlocked={!!controller.transport.exhausted} showConversationControl={!!controller.transport.exhausted || controller.transport.recovery || !!controller.transport.error || controller.transport.previousAvailable || controller.transport.loading} messages={state.messages} proposal={state.proposal && showSuggestion ? { text: state.proposal.text, target, stale: state.proposal.revision !== state.revision } : null}
        reasoningControl={<button type="button" ref={creditsTrigger} className={styles.miloTrigger} aria-label="Milo settings and credits" aria-haspopup="dialog" aria-expanded={creditsOpen} onClick={openCredits}><Sparkles size={15} aria-hidden/><strong>Milo</strong><span className={styles.miloLevel} data-assistance-level data-verified={levelVerified} aria-busy={Boolean(loadingStatus)} title={levelVerified?undefined:loadingStatus??'Milo availability is unverified.'}><span>{levelLabel??'…'}</span></span><ChevronDown size={12} aria-hidden/></button>}
        identityStatus={loadingStatus}
        entryWelcome={conversation ?? (state.messages.length === 0 && !state.proposal ?
          (refineEntry && draftText.trim() ? miloRefineWelcome(locale) : undefined) : undefined)}
        applyLabel={conversation?.applyLabel}
        thread={conversation?.thread}
        shortcuts={conversation?.shortcuts?.(prepareMessage, state.message, () => dispatch({ type: 'message', text: '' }))}
        helpControl={<a className={styles.helpLink} href={helpHref} target="_blank" rel="noopener noreferrer" aria-label={helpLabel} title={helpLabel}><CircleHelp size={15} aria-hidden/></a>}
        conversationControl={<><button type="button" className={styles.expandConversation} aria-label={copy.newChat} title={copy.newChat} disabled={analysisBusy || controller.transport.analysisPending || blocked} onClick={() => { if(controller.newChat()){setExpandedConversation(false);setPerceptionRevision(0);} }}><SquarePen size={14} aria-hidden/><span>{copy.newChat}</span></button><button className={styles.expandConversation} type="button" aria-label={expandedConversation ? copy.collapse : copy.expand} title={expandedConversation ? copy.collapse : copy.expand} aria-expanded={expandedConversation} onClick={() => setExpandedConversation(value => !value)}>{expandedConversation ? <Minimize2 size={14} aria-hidden /> : <Maximize2 size={14} aria-hidden />}<span>{expandedConversation ? copy.collapse : copy.expand}</span></button></>}
        message={state.message} pending={PROMPT_ASSISTANCE_LIVE ? controller.transport.waiting : Boolean(state.pending)} blocked={blocked || liveBlocked} maxLength={maxLength} messageRef={controller.input}
        conversationContentVisible={analysisOpen}
        conversationContent={PROMPT_REFERENCE_PERCEPTION && context.live && credits.status && !controller.transport.loading && !controller.transport.loadError ? <PromptReferenceAnalysis key={controller.transport.chatKey} scopeKey={controller.transport.chatKey} legacyScopeKey={controller.transport.legacyScopeKey} locale={locale} sponsoredPilot={credits.analysisSponsored} recoveryOnly={!!controller.transport.exhausted} draft={{...context.live,text:draftText,target}} model={credits.status.selectedModel} session={controller.transport.session} blocked={Boolean(blocked || controller.transport.waiting || controller.transport.recovery || credits.busy || !credits.status.enabled || credits.error || authRequired || (fundingBlocked&&!credits.analysisSponsored) || controller.transport.exhausted)} open={analysisOpen} onOpenChange={open=>{setAnalysisOpen(open);if(!open)analysisTrigger.current?.focus({preventScroll:true});}} recommendation={analysisRecommendation} onSettings={openCredits} onContinue={()=>{setAnalysisOpen(false);if(!state.message.trim())dispatch({type:'message',text:locale.startsWith('fr')?'Utilise cette analyse de référence pour poursuivre ma demande.':locale.startsWith('es')?'Usa este análisis de referencia para continuar con mi solicitud.':'Use this reference analysis to continue with my request.'});controller.input.current?.focus({preventScroll:true});}} onBusy={setAnalysisBusy} onCompleted={()=>{setPerceptionRevision(value=>value+1);void credits.refresh();}}/> : null}
        previousText={state.previousText}
        inputNotice={signInNotice}
        conversationNotice={fundingNotice}
        feedback={PROMPT_ASSISTANCE_LIVE ? <>{controller.transport.persistenceError?<p role="alert" data-assistance-persistence-warning className={styles.warning}>This browser could not save reply recovery. Keep this tab open to check the original reply. Navigation remains available.</p>:null}{controller.transport.previousAvailable?<div className={styles.liveFeedback}><span>{controller.transport.accountPending?copy.previousReplyUnverified:copy.previousReplyAvailable}</span><button type="button" onClick={()=>void controller.transport.checkPreviousReply()}>{copy.checkPreviousReply}</button></div>:null}{controller.transport.previousOpen?<PromptPreviousReply result={controller.transport.previousResult} error={controller.transport.previousError} waiting={controller.transport.previousWaiting} onCheck={controller.transport.recheckPreviousReply} onStop={controller.transport.stopPreviousReply} onClose={controller.transport.closePreviousReply}/>:null}{controller.transport.cacheError?<p role="alert" data-assistance-cache-warning className={styles.warning}>{copy.cacheUnavailable}</p>:null}{!authRequired && !fundingNotice && !loadingStatus ? <PromptAssistanceFeedback locale={locale} localReference={controller.transport.referencePreflight} onManageReference={controller.transport.referencePreflight&&(referenceManagement?.fields.includes(controller.transport.referencePreflight.fieldId)||manageableReferenceFields?.includes(controller.transport.referencePreflight.fieldId))?()=>{const reference=controller.transport.referencePreflight!;if(referenceManagement?.fields.includes(reference.fieldId))referenceManagement.manage(reference);else referenceManager.current?.(reference);}:undefined} phase={controller.transport.phase} error={feedbackError} unavailableReferenceLabel={controller.transport.unavailableReferenceLabel} recovery={controller.transport.recovery} waiting={controller.transport.waiting} onRecover={controller.transport.recover} onStop={controller.transport.stop} onReload={controller.transport.reload} onCredits={openCredits} /> : null}
          {PROMPT_REFERENCE_PERCEPTION && context.live && credits.status && !controller.transport.loading && !controller.transport.loadError && (context.live.references.some(item=>item.ref&&item.ref.kind!=='image') || analysisBusy || controller.transport.analysisPending) ? <button ref={analysisTrigger} type="button" className={analysisStyles.trigger} aria-expanded={analysisOpen} onClick={()=>setAnalysisOpen(value=>!value)}><ScanSearch size={14} aria-hidden/>{analysisBusy||controller.transport.analysisPending?'Reference analysis…':'Analyze references'}</button> : null}
        </> : null}
        onMessageChange={text => dispatch({ type: 'message', text })} onSend={() => { if (!liveBlocked && controller.send(credits.status??undefined)) conversation?.onMessageSent?.(state.message.trim()); }} onProposalTextChange={text => dispatch({ type: 'edit', text })} onApply={() => { controller.apply(); if (suggestion) setAccepted(suggestion); }} settingsReview={controller.canReview?{changes:controller.settingChanges,valid:controller.canApplyReviewed}:undefined} onReview={()=>{if(!blocked&&!liveBlocked)controller.beginReview();}} onApplyReviewed={()=>{if(!blocked&&!liveBlocked)controller.applyReviewed();}}
        onCopy={() => { if (state.proposal) void navigator.clipboard?.writeText(state.proposal.text).then(() => setCopied(true)).catch(() => setCopied(false)); }} references={renderReferences?.(controller.insertMention,referenceManager)} /> : null}
    </div>
    {!conversation && !undoInHeader && undoControl}
    {copied ? <span role="status" className="sr-only">{copy.copied}</span> : null}
    {creditsOpen ? <StudioAssistanceCreditsDialog key={context.scopeKey} context="composer" {...credits} locale={locale.startsWith('fr') ? 'fr' : locale.startsWith('es') ? 'es' : 'en'} conversationBusy={liveBusy} onChoice={() => {}} trigger={creditsOpener} fallbackTrigger={creditsTrigger} onClose={() => setCreditsOpen(false)} /> : null}
  </div>;
}
