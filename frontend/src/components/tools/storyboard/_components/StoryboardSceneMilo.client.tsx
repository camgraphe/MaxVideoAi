'use client';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { ChevronRight, CircleHelp, Sparkles, X } from 'lucide-react';
import type { StoryboardExample } from '@/lib/storyboard-example';
import { WorkspaceReferenceSection } from '@/components/composer/WorkspaceReferenceSection.client';
import { PromptAssistancePanel } from '@/components/composer/PromptAssistancePanel.client';
import type { InlineMiloConversation } from '@/components/composer/PromptAssistanceComposer.client';
import { PROMPT_ASSISTANCE_LIVE } from '@/lib/prompt-assistance/contract';
import type { StoryboardContext } from '@/lib/prompt-assistance/storyboard';
import type { StoryboardCopy } from '../_lib/storyboard-workspace-copy';
import { formatShotList, planningContext, type StoryboardMiloOptions } from '../_lib/storyboard-milo';
import { readStoryboardSuggestion } from '../_lib/storyboard-conversation';
import type { StoryboardCues } from '@/lib/storyboard-script';
import { shotTime } from '@/lib/storyboard-timing';
import type { StoryboardBuilderPanelProps } from './StoryboardBuilderPanel';
import type { DestinationProps } from './StoryboardDestination.client';
import { changeVideoPrompt } from './StoryboardVideoPrompt.client';
import { StoryboardMiloWriter } from './StoryboardMiloWriter.client';
import v from './storyboard-scene.module.css';
import styles from '@/components/composer/prompt-assistance.module.css';

type Props = {
  copy: StoryboardCopy;
  scene: StoryboardContext;
  milo: StoryboardMiloOptions;
  references: StoryboardBuilderPanelProps['references'];
  message: string;
  onMessage: (message: string) => void;
  onUse: (scene: string) => void;
  onUseShot: (index: number, direction: string) => void;
  disabled: boolean;
  loadingBoards: boolean;
  directions: string[];
  destination: DestinationProps;
  onCues: (cues: StoryboardCues) => void;
  onChanges: (panels: number[], directions: string[]) => void;
  result?: ReactNode;
  onExample?: () => void;
  illustration: StoryboardExample;
  onComplete: (shots: number[]) => void;
  onStory: () => void;
  completing: boolean;
  onNew: () => void;
  selection?: ReactNode;
  inputContext?: ReactNode;
  revision?: string;
};

/** The guest and the signed-in conversation use the very same Create input.
 * A guest message stays local until sign-in and an explicit send. */
export function StoryboardSceneMilo({ copy, scene, milo, references, message, onMessage, onUse, onCues, onChanges,
  result, directions, disabled, loadingBoards, destination, onExample, illustration, onNew, selection, inputContext, onUseShot,
  onStory, onComplete, completing, revision }: Props) {
  const [help, setHelp] = useState(false);
  const helpButton = useRef<HTMLButtonElement>(null);
  const guide = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { setHelp(false); }, [revision, scene.editor?.state]);
  useLayoutEffect(() => {
    if (help) guide.current?.focus({ preventScroll: true });
  }, [help]);
  function closeHelp() {
    setHelp(false);
    helpButton.current?.focus({ preventScroll: true });
  }
  const [warning, setWarning] = useState('');
  const [applied, setApplied] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const { cut } = destination;
  const { editor } = scene;
  const saved = editor?.state === 'saved';
  const example = editor?.state === 'example';
  const selected = editor?.selected ?? [];
  const shot = selected.length === 1 ? selected[0] : undefined;
  const invalidLocalShot = !PROMPT_ASSISTANCE_LIVE && Boolean(shot) && (message.trim().length > 150 || message.trim().includes('\n'));
  const previewIndices = [0, Math.floor(illustration.shots.length / 2), illustration.shots.length - 1];
  const forShot = (text: string) => text.replace('{shot}', String(shot));
  const draft = directions.some(text => text.trim()) ? formatShotList(scene.count, directions) : '';
  const owner = PROMPT_ASSISTANCE_LIVE ? milo.owner : undefined;
  const updateGate = milo.onPlanBlocked;
  useLayoutEffect(() => {
    updateGate(waiting);
    return () => updateGate(false);
  }, [updateGate, waiting]);
  const caption = (text: string) => text.replace('{count}', String(scene.count)).replace('{seconds}', String(scene.cuts.at(-1)));
  const welcome = example ? copy.miloWelcomeDemo : saved ? copy.miloWelcomeBoard : scene.preceding ? copy.miloWelcomeNext :
    result ? copy.miloPromptReady : copy.miloWelcome;
  const add = <WorkspaceReferenceSection compact engine={references.engine}
    assetFields={[{ field: references.field, role: 'reference', required: false, disabled: disabled || waiting }]}
    assets={references.assets} onAssetAdd={references.onFile} onAssetRemove={references.onRemove}
    onNotice={references.onError} onOpenLibrary={references.onOpenLibrary} referenceWarning={copy.referenceGuidance} />;

  function read(text: string) {
    return readStoryboardSuggestion(text, { count: scene.count, selected: editor?.selected ?? [],
      directions, cues: cut.savedScript.cues, prompt: editor?.videoPrompt });
  }

  function describe(text: string) {
    const proposal = read(text);
    if (!proposal) return { action: copy.miloReviewPlan, error: copy.miloNeedsList };
    if (proposal.type === 'prompt') return { action: copy.miloApplyVideo };
    const action = !proposal.changed.length && proposal.voices.length ? copy.applyLine
      : saved ? copy.miloUseEdit : shot && !completing ? forShot(copy.miloUseShot) : copy.miloReviewPlan;
    const entries = Array.from({ length: scene.count }, (_, i) => {
      const cue = proposal.voices.includes(i + 1) && proposal.cues[i];
      const direction = proposal.changed.includes(i + 1) ? proposal.directions[i] : '';
      const line = cue && (cue.silent ? copy.silence :
        [cue.speaker, cue.line && '“' + cue.line + '”', cue.sound].filter(Boolean).join(' · ') || copy.clearShotSound);
      return { shot: i + 1, text: [direction, line].filter(Boolean).join(' ') };
    }).filter(row => row.text);
    return { action, inlineLabel: copy.miloSuggestion,
      review: entries.length ? <ol className={v.review}>{entries.map(entry =>
        <li key={entry.shot}><span><strong>{copy.shotLabel} {entry.shot}</strong>
          <time>{shotTime(scene.cuts, entry.shot - 1)}</time></span>
          <span dir="auto">{entry.text}</span></li>)}</ol> : undefined };
  }
  function apply(text: string) {
    const proposal = read(text);
    if (!proposal) { setWarning(copy.miloNeedsList); return; }
    setWarning('');
    if (proposal.type === 'prompt') {
      changeVideoPrompt(destination, proposal.prompt);
      onStory();
    }
    else {
      if (proposal.changed.length) {
        if (saved) onChanges(proposal.changed, proposal.directions);
        else {
          milo.onDirections(proposal.directions);
          if (completing) onStory();
        }
      }
      if (proposal.voices.length) onCues(proposal.cues);
    }
    setHelp(false);
    setApplied(n => n + 1);
  }
  function applyTextDirectly(description: string) {
    if (shot) {
      if (saved) {
        const next = directions.slice();
        next[shot - 1] = description;
        onChanges([shot], next);
      } else onUseShot(shot - 1, description);
    } else onUse(description);
    setHelp(false);
    setWarning('');
  }
  function shortcuts(prepare: (value: string) => void, value: string, clear: () => void) {
    const description = value.trim();
    if (completing) return null;
    if (!value && PROMPT_ASSISTANCE_LIVE && !saved && !example && scene.scene && directions.some(text => !text.trim())) {
      return <button className={v.shortcut} type="button" disabled={disabled || waiting} onClick={() => {
        if (draft) onComplete(directions.flatMap((text, i) => text.trim() ? [] : [i + 1]));
        else onStory();
        prepare(draft ? copy.miloCompleteRequest : caption(copy.miloPlanRequest));
      }}><Sparkles size={14} aria-hidden/>{draft ? copy.miloComplete : copy.miloPlan}</button>;
    }
    const available = shot ? description.length <= 150 && !description.includes('\n')
      : !saved && !example && !scene.scene && !selection && description.length <= 2200;
    if (!available || !description) return null;
    return <button className={v.shortcut} type="button" disabled={disabled || waiting}
      onClick={() => { applyTextDirectly(description); clear(); }}>
      {shot ? saved ? copy.miloUseCorrection : forShot(copy.miloUseShot) : copy.miloUseScene}
      <ChevronRight size={14} aria-hidden />
    </button>;
  }
  const thread = {
    describe,
    inputContext,
    help: {
      control: <button type="button" ref={helpButton} className={styles.helpLink} data-storyboard-help
        aria-label={copy.title + ' · ' + (help ? copy.miloShotBack : copy.howHere)}
        title={help ? copy.miloShotBack : copy.howHere} aria-expanded={help}
        onClick={() => help ? closeHelp() : setHelp(true)}>
        {help ? <X size={16} aria-hidden/> : <CircleHelp size={16} aria-hidden/>}
      </button>,
      content: help && <div className={v.guide} ref={guide} tabIndex={-1} role="region" aria-label={copy.howHere}
        onKeyDown={event => { if (event.key === 'Escape') closeHelp(); }}>
        <strong>{copy.howHere}</strong>
        <ol>
          {!saved && !example && <li>{caption(copy.howSteps)}</li>}
          <li>{copy.howChanges}</li>
          <li>{copy.howPrice}</li>
          <li>{copy.howFinish}</li>
        </ol>
        <button type="button" className={v.shortcut} onClick={closeHelp}>{copy.miloShotBack}<ChevronRight size={14} aria-hidden/></button>
      </div>,
    },
    sendLabel: PROMPT_ASSISTANCE_LIVE ? copy.miloAsk : undefined,
    welcome: !selection && <div className={v.welcome}>
      {!result && !scene.preceding && <strong>{copy.miloStart}</strong>}
      <p>{caption(welcome)}</p>
      {!result && onExample && <button type="button" className={v.example} onClick={onExample} disabled={disabled || waiting}>
        <span aria-hidden>
          {previewIndices.map(i =>
            <Image key={i} src={illustration.shots[i].src} alt="" width={128} height={72}
              style={{ objectPosition: illustration.shots[i].position }}/>)}
        </span>
        <strong>{copy.miloExample}<ChevronRight size={14} aria-hidden/></strong>
      </button>}
    </div>,
    result: <>
      {selection || result}
      {invalidLocalShot && <p className={v.warning} role="status">{copy.miloShortShot}</p>}
      {warning && <p className={v.warning} role="alert">{warning}</p>}
    </>,
    revision: [applied, revision, example, saved, Boolean(result), Boolean(selection)].join('/'),
    footer: !selection && <div className={v.support}>
      {example && <button type="button" className={v.shortcut} onClick={onNew} disabled={disabled || waiting}>
        {copy.miloTryOwn}<ChevronRight size={14} aria-hidden />
      </button>}
      {!result && <button type="button" className={v.shortcut} onClick={() => setHelp(true)}>
        <CircleHelp size={14} aria-hidden/>{copy.howHere}
      </button>}
    </div>,
  };
  const placeholder = completing ? copy.miloComplete : shot ? forShot(saved || directions[shot - 1] ? copy.miloShotChange : copy.miloShotNew)
    : selected.length ? copy.miloShotsChange : result ? copy.miloAskNext : copy.miloAskExample;
  const conversation: InlineMiloConversation = {
    question: copy.miloInput, placeholder, applyLabel: copy.miloReviewPlan,
    initialMessage: message, shortcuts, thread, newDocument: milo.newDocument,
    onMessageSent() {
      if (message) onMessage('');
      setHelp(false);
      setWarning('');
    },
  };
  return <section className={v.milo} aria-label="Milo" data-scene-milo data-starting={!result && !selection}>
    {owner ? <StoryboardMiloWriter copy={copy} locale={milo.locale}
      conversation={conversation} references={add} expectedImages={milo.inputs.length} loadingBoards={loadingBoards}
      onBlock={setWaiting} disabled={disabled} draft={draft} onChange={apply}
      context={planningContext(owner, scene, milo.config, milo.inputs)}>
      {null}
    </StoryboardMiloWriter> :
      <div className={styles.root} data-inline-conversation data-prompt-assistance-preview data-storyboard-guest>
        <PromptAssistancePanel locale={milo.locale} modelLabel={copy.title} messages={[]} proposal={null}
          message={message} pending={false} sendBlocked={invalidLocalShot || (!PROMPT_ASSISTANCE_LIVE && (saved || example))}
          inputReadOnly={disabled || (!PROMPT_ASSISTANCE_LIVE && (saved || example))} blocked={disabled} references={add}
          entryWelcome={conversation} thread={thread} onMessageChange={value => onMessage(value.slice(0, 2200))}
          shortcuts={shortcuts(onMessage, message, () => onMessage(''))}
          onProposalTextChange={() => {}} onApply={() => {}} onCopy={() => {}}
          onSend={() => {
            if (!PROMPT_ASSISTANCE_LIVE && !saved && !example) {
              if (invalidLocalShot) return;
              applyTextDirectly(message.trim()); onMessage('');
            }
            else if (!milo.owner) milo.onSignIn();
          }} />
      </div>}
  </section>;
}
