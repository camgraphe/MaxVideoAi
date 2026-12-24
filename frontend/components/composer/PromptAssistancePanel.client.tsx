'use client';
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { DictationButton } from '@/components/composer/DictationButton.client';
import { ArrowUp, ArrowLeft, Eye, Maximize2, Minimize2, Sparkles } from 'lucide-react';
import type { PreviewMessage, PreviewState } from '@/lib/prompt-assistance/preview-state';
import type {ApplicationSettingChange} from '@/lib/prompt-assistance/application-review';
import {promptSettingCopy} from './prompt-assistance-settings-copy';
import { promptAssistanceCopy } from './prompt-assistance-copy';
import { composerModelLabel } from './composer-model-label';
import {PROMPT_ASSISTANCE_TEXT_MAX_CHARS} from '@/lib/prompt-assistance/limits';
import styles from './prompt-assistance.module.css';

export type PromptAssistancePanelProps = {
  locale: string; modelLabel: string; messages: readonly PreviewMessage[];
  proposal: { text: string; target: 'prompt' | 'script' | 'lyrics'; stale: boolean } | null;
  previousText?: PreviewState['previousText'];
  dictationKey?: string;
  message: string; pending: boolean; blocked?: boolean; inputReadOnly?:boolean; sendBlocked?:boolean; showConversationControl?:boolean; maxLength?: number;
  onMessageChange: (text: string) => void; onSend: () => void;
  onProposalTextChange: (text: string) => void; onApply: () => void;
  settingsReview?: {changes:ApplicationSettingChange[];valid:boolean}; onReview?:()=>void; onApplyReviewed?:()=>void;
  onCopy: () => void; references?: ReactNode; messageRef?: RefObject<HTMLTextAreaElement>;
  modelControl?: ReactNode;
  conversationControl?: ReactNode;
  helpControl?: ReactNode;
  reasoningControl?: ReactNode;
  identityStatus?: string|null;
  entryWelcome?: { question: string; placeholder: string };
  applyLabel?: string;
  shortcuts?: ReactNode;
  /** A host can show a live document alongside the turn that created it. */
  thread?: {
    welcome: ReactNode; result?: ReactNode; revision?: string; footer?: ReactNode;
    inputContext?: ReactNode; sendLabel?: string;
    help?: { control: ReactNode; content?: ReactNode };
    describe?: (text: string) => { action: string; preview?: string; review?: ReactNode; inlineLabel?: string; error?: string };
  };

  feedback?: ReactNode;
  inputNotice?: ReactNode;
  conversationNotice?: ReactNode;
  conversationContent?: ReactNode; conversationContentVisible?: boolean;
};

function assistantReplyText(text: string) {
  // Inline emphasis only. Every segment stays React text, including HTML,
  // links, images and incomplete or ambiguous Markdown markers.
  return text.split(/((?<!\*)\*\*[^*\r\n]+\*\*(?!\*))/g).map((part, index) =>
    index % 2 ? <strong key={index}>{part.slice(2, -2)}</strong> : part);
}

export function PromptAssistancePanel({ locale, dictationKey, modelLabel, messages, proposal, previousText, message, pending, blocked, inputReadOnly, sendBlocked, showConversationControl, maxLength, settingsReview,onReview,onApplyReviewed,onMessageChange, onSend, onProposalTextChange, onApply, onCopy, references, messageRef, modelControl, conversationControl, helpControl, reasoningControl, identityStatus, entryWelcome, applyLabel, shortcuts, thread, feedback, inputNotice, conversationContent, conversationContentVisible, conversationNotice }: PromptAssistancePanelProps) {
  const copy = promptAssistanceCopy(locale);
  const [expanded, setExpanded] = useState(false);
  const [writing, setWriting] = useState(false);
  const canExpand = message.length > 100 || message.includes('\n');
  const writingLabel = locale.startsWith('fr') ? (writing?'Réduire':'Agrandir') : locale.startsWith('es') ? (writing?'Reducir':'Ampliar') : (writing?'Collapse':'Expand');
  const [reviewMode,setReviewMode]=useState(false);
  const transcript = useRef<HTMLDivElement>(null);
  const proposalBody = useRef<HTMLDivElement>(null);
  const proposalEditor = useRef<HTMLTextAreaElement>(null);
  const ownInput = useRef<HTMLTextAreaElement>(null);
  const input = messageRef ?? ownInput;
  const proposalId = useId(), messageId = useId();
  const previousMessages = useRef(messages.length);
  const resultRevision = useRef(thread?.revision);
  const revision = thread?.revision;
  const [afterTurn, setAfterTurn] = useState<number>(() => messages.length);
  const insertAt = Math.min(afterTurn, messages.length);
  useLayoutEffect(() => {
    if (resultRevision.current === revision) return;
    // Measure the document only after React places it below the latest reply.
    // Otherwise an accepted edit can scroll to its old position in the chat.
    if (afterTurn !== messages.length) {
      setAfterTurn(messages.length);
      return;
    }
    resultRevision.current = revision;
    const area = transcript.current;
    const output = area?.querySelector('[data-assistance-output]');
    if (!area || !output) return;
    const selection = output.querySelector('[data-shot-context]');
    if (!selection && !messages.length) area.scrollTop = 0;
    else area.scrollTop += (selection ?? output).getBoundingClientRect().top - area.getBoundingClientRect().top - 6;
  }, [revision, messages.length, afterTurn]);
  useEffect(() => {
    if (thread) {
      // A recovered transcript already precedes the document. Later turns
      // belong below it until the next accepted document change.
      if (messages.length < previousMessages.current ||
        (!previousMessages.current && messages.length && messages.at(-1)?.role === 'assistant')) setAfterTurn(messages.length);
    }
    const added = messages.length > previousMessages.current;
    previousMessages.current = messages.length;
    if (!added) return;
    if (transcript.current) {
      const area = transcript.current;
      const latest = area.querySelector('[data-inline-review]') ?? area.querySelector('[role="log"] > :last-child');
      // Keep short replies in context. Long replies open at their first line.
      if (latest && messages.at(-1)?.role === 'assistant' && latest.clientHeight > area.clientHeight - 18) {
        area.scrollTop += latest.getBoundingClientRect().top - area.getBoundingClientRect().top - 6;
      } else area.scrollTop = area.scrollHeight;
    }
    if (messages.at(-1)?.role === 'assistant') {
      const restoreReaderFocus = proposalBody.current?.contains(document.activeElement);
      setExpanded(false);setReviewMode(false);
      if (restoreReaderFocus) input.current?.focus({ preventScroll: true });
    }
  }, [messages, input, thread]);
  useEffect(()=>{if(conversationContentVisible){setExpanded(false);setReviewMode(false);}},[conversationContentVisible]);
  useEffect(() => {
    if (!proposal || (thread && proposal.stale && !settingsReview)) { setExpanded(false); setReviewMode(false); }
  }, [proposal, thread, settingsReview]);
  useEffect(() => {
    if (expanded) proposalEditor.current?.focus({ preventScroll: true });
  }, [expanded]);
  const messageTooLong=message.length>PROMPT_ASSISTANCE_TEXT_MAX_CHARS;
  const canSend = Boolean(message.trim()) && !messageTooLong && !pending && !blocked && !sendBlocked;
  const sendMessage = () => { setWriting(false); input.current?.focus({ preventScroll: true }); onSend(); };
  const tooLong = Boolean(proposal && maxLength && proposal.text.length > maxLength);
  const hasTranscript = Boolean(thread) || messages.length > 0 || pending || Boolean(proposal) || Boolean(conversationContentVisible);
  const hasConversation = hasTranscript || Boolean(conversationNotice);
  const reviewLabel = proposal?.target === 'script' ? copy.reviewScript : proposal?.target === 'lyrics' ? copy.reviewLyrics : copy.review;
  const appendButton = (text: string) => {
    const combined = message ? `${message}\n\n${text}` : text;
    return <button type="button" disabled={inputReadOnly || message.includes(text) || combined.length > PROMPT_ASSISTANCE_TEXT_MAX_CHARS}
      onClick={() => {
        onMessageChange(combined);
        setWriting(true);
        const field = input.current;
        field?.focus();
        requestAnimationFrame(() => {
          if (!field || field !== input.current || field.value !== combined) return;
          field.setSelectionRange(combined.length, combined.length);
          field.scrollTop = field.scrollHeight;
        });
      }}>{copy.appendText}</button>;
  };
  const recoverText = (label: string, text?: string) => {
    if (!text?.trim() || message.includes(text) || text === proposal?.text) return null;
    return <details className={styles.previousText}>
      <summary>{label}</summary>
      <textarea aria-label={label} value={text} readOnly rows={3} onFocus={event => event.currentTarget.select()} />
      {appendButton(text)}
    </details>;
  };
  const description = proposal && thread?.describe?.(proposal.text);
  const archived = Boolean(thread && proposal?.stale && !settingsReview);
  const inlineReview = description?.inlineLabel && description.review && !archived && !settingsReview && !expanded
    ? description.inlineLabel : undefined;
  const proposalStatus = proposal?.stale ? settingsReview?copy.settingsReviewReady:copy.updateNeeded : tooLong && proposal ? `${proposal.text.length} / ${maxLength}` : copy.ready;
  const review=()=>{setExpanded(true);setReviewMode(true);onReview?.();};
  const togglePrompt=()=>{if(expanded){setExpanded(false);setReviewMode(false);}else if(settingsReview)review();else setExpanded(true);};
  return <div className={styles.panel} data-assistance-empty={!hasConversation || undefined}>
    <div className={styles.assistant}>
      <div className={styles.assistantIdentity}>{reasoningControl ?? <><Sparkles size={15} aria-hidden /><strong>Milo</strong></>}<span className={styles.assistantModel} title={identityStatus??modelLabel} role={identityStatus?'status':undefined} data-assistance-loading={identityStatus?true:undefined}>{identityStatus??<>{copy.forModel} {composerModelLabel(modelLabel)}</>}</span></div>
      <span className={styles.assistanceActions}>
        {thread?.help?.control ?? helpControl}
        {hasConversation || showConversationControl || previousText?.message || previousText?.proposal ? conversationControl : null}
      </span>
    </div>
    {thread?.help?.content && <div className={styles.transcript} data-assistance-help>{thread.help.content}</div>}
    <section aria-label={copy.history} hidden={!hasConversation || Boolean(thread?.help?.content)}>
    <div className={`${styles.conversationStage}${reviewMode&&expanded?` ${styles.reviewStage}`:''}`} hidden={!hasTranscript}>
      <div className={styles.transcript} data-assistance-transcript hidden={expanded} ref={transcript} tabIndex={0} aria-label={copy.history}>
        <div className={styles.messages} role="log" aria-live="polite" aria-relevant="additions">
          {thread && !messages.length && <div className={styles.reply}>{thread.welcome}</div>}
          {thread?.result && insertAt === 0 && <div data-assistance-output>{thread.result}</div>}
          {messages.map((item, index) => <Fragment key={item.id}><div className={item.role === 'user' ? styles.user : styles.reply}>
            {item.role === 'assistant' ? assistantReplyText(item.text) : item.text}
            {item.role==='user'&&item.deliveryFailed?<span className={styles.deliveryFailed} data-assistance-delivery-failed>{copy.deliveryFailed}</span>:null}
          </div>
            {thread?.result && insertAt === index + 1 && <div data-assistance-output>{thread.result}</div>}
          </Fragment>)}
          {archived && proposal && <details className={styles.previousText} data-past-suggestion>
            <summary>{copy.previousProposal}</summary>
            {description?.review ?? <p>{proposal.text}</p>}
          </details>}
          {inlineReview && <div data-inline-review aria-label={inlineReview} role="group">{description?.review}</div>}
          {!inlineReview && thread?.footer}
        </div>
        {pending ? <p role="status">{copy.pending}</p> : null}
        {conversationContent}
      </div>
      {expanded && proposal ? <div ref={proposalBody} id={proposalId} className={styles.proposalBody} data-assistance-body>
        {reviewMode?<div className={styles.settingsReview} role="status">
          <p>{settingsReview?copy.settingsChanged:copy.reviewUnavailable}</p>
          {settingsReview?<dl data-assistance-settings-changes>{settingsReview.changes.map(change=>{const item=promptSettingCopy(change,locale);return <div key={change.key}><dt>{item.label}</dt><dd><span className="sr-only">{copy.previousSetting}: </span>{item.before}<span aria-hidden> → </span><span className="sr-only"> {copy.currentSetting}: </span><strong>{item.current}</strong></dd></div>;})}</dl>:null}
        </div>:null}
        {description?.review && !reviewMode ? description.review : <>\n        <label className="sr-only" htmlFor={`${proposalId}-text`}>{copy.edit}</label><textarea ref={proposalEditor} id={`${proposalId}-text`} data-assistance-editor className={styles.editor} value={proposal.text} onChange={event => onProposalTextChange(event.target.value)} />
        <div className={styles.copyRow}><span>{maxLength ? `${proposal.text.length} / ${maxLength}` : null}</span>
          {proposal.stale && !settingsReview && proposal.target === 'prompt' && proposal.text.trim() ? appendButton(proposal.text) : null}
          <button type="button" onClick={onCopy}>{copy.copy}</button>
        </div>
        </>}\n        {reviewMode?<div className={styles.settingsReviewActions}>
          {settingsReview&&!settingsReview.valid?<><p role="status">{copy.settingsChangedAgain}</p><button type="button" disabled={pending||blocked} onClick={onReview}>{copy.reviewChanges}</button></>:null}
          <button type="button" className={styles.confirmSettings} disabled={!settingsReview?.valid||pending||blocked||tooLong||!proposal.text.trim()} onClick={onApplyReviewed}>{copy.useCurrentSettings}</button>
        </div>:null}
      </div> : null}
      {proposal && !archived ? <section className={styles.proposal} data-assistance-proposal aria-label={copy[proposal.target]}>
        <div className={styles.proposalHeader}>
          {inlineReview ? <span className={styles.inlineLabel}>{inlineReview}</span> : <>
          {expanded ? <span className={styles.proposalStatus} title={proposal.stale ? settingsReview?copy.settingsChanged:copy.stale : undefined}>{proposalStatus}</span> : <button type="button" data-assistance-preview-open className={styles.proposalPreview} aria-label={`${reviewLabel}: ${copy[proposal.target]}`} aria-expanded={false} aria-controls={proposalId} title={proposal.stale ? settingsReview?copy.settingsChanged:copy.stale : undefined} onClick={togglePrompt}>
            <span className={styles.proposalStatus}>{proposalStatus}</span>
            <span className={styles.proposalExcerpt} data-assistance-preview>{description?.error || description?.preview || proposal.text.replace(/\s+/g, ' ').trim()}</span>
          </button>}
          <button type="button" data-assistance-expand className={expanded ? undefined : styles.review} aria-label={expanded ? copy.back : reviewLabel} aria-expanded={expanded} aria-controls={proposalId} onClick={togglePrompt}>{expanded ? <><ArrowLeft size={13} aria-hidden />{copy.back}</> : <><Eye size={14} aria-hidden /><span className={styles.reviewLabel}>{reviewLabel}</span></>}</button>
          </>}
          <button type="button" data-assistance-apply className={styles.apply} disabled={Boolean(description?.error) || (proposal.stale&&!settingsReview) || pending || blocked || tooLong || !proposal.text.trim()} onClick={proposal.stale&&settingsReview?review:onApply}>{proposal.stale&&settingsReview?copy.reviewUse:description?.action ?? applyLabel ?? (proposal.target === 'prompt' ? copy.usePrompt : proposal.target === 'lyrics' ? copy.useLyrics : copy.useScript)}</button>
        </div>
      </section> : null}
    </div>
    {conversationNotice}
    </section>
    <div className={styles.inputSurface} data-assistance-input>
      {thread?.inputContext}
      {recoverText(copy.previousDraft, previousText?.message)}
      {recoverText(copy.previousProposal, previousText?.proposal)}
      <div className={styles.messageField} data-writing={writing&&canExpand||undefined} data-assistance-input-notice={inputNotice ? true : undefined}>
      {canExpand && !inputNotice && <button type="button" className={styles.writingSize} data-milo-resize
        aria-expanded={writing} aria-controls={messageId} aria-label={writingLabel} title={writingLabel}
        onClick={() => { setWriting(!writing); input.current?.focus({ preventScroll: true }); }}>
        {thread ? (writing ? <Minimize2 size={16} aria-hidden/> : <Maximize2 size={16} aria-hidden/>) : writingLabel}
      </button>}
      <label className={thread ? 'sr-only' : undefined} htmlFor={messageId}>{entryWelcome?.question ?? copy.message}</label>
      {inputNotice}
      <textarea ref={input} id={messageId} data-assistance-message aria-invalid={messageTooLong||undefined} aria-describedby={messageTooLong?`${messageId}-limit`:undefined} readOnly={inputReadOnly} rows={2} value={message} placeholder={inputNotice ? undefined : entryWelcome?.placeholder ?? copy.placeholder} onChange={event => onMessageChange(event.target.value)} onKeyDown={event => {
        if (event.key !== 'Enter') return;
        event.stopPropagation();
        if (event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
        event.preventDefault(); if (canSend) sendMessage();
      }} />
      <span className={styles.inputMic}><DictationButton getTextField={() => input.current} key={dictationKey} locale={locale} value={message} onChange={onMessageChange}
        maxLength={PROMPT_ASSISTANCE_TEXT_MAX_CHARS} disabled={pending || inputReadOnly || Boolean(inputNotice)} /></span>
      </div>
      <div className={styles.sendRow} data-named-send={thread?.sendLabel ? true : undefined}>
        <div className={styles.inputReferences}>{modelControl}{references}{!thread?.sendLabel && shortcuts}</div>
        <button type="button" aria-label={thread?.sendLabel || copy.send} className={styles.send} disabled={!canSend} onClick={sendMessage}>
          {thread?.sendLabel && <span>{thread.sendLabel}</span>}<ArrowUp size={19} aria-hidden />
        </button>
        {thread?.sendLabel && shortcuts && <div className={styles.inlineShortcut}>{shortcuts}</div>}
      </div>
      {messageTooLong?<div id={`${messageId}-limit`} className={styles.liveFeedback} role="status">{copy.messageTooLong(PROMPT_ASSISTANCE_TEXT_MAX_CHARS.toLocaleString(locale))}</div>:null}
      {feedback}
    </div>
  </div>;
}
