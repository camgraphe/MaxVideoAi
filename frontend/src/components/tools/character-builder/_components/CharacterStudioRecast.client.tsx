'use client';
/* eslint-disable @next/next/no-img-element */
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Plus, Download, X } from 'lucide-react';
import type { StudioCopy } from '../_lib/character-studio-copy';
import type { StudioRecastSelection } from '@/types/character-studio';
import { buildRecastBrief, isRecastAudioFile } from '@/lib/character-studio-recast';
import { CharacterStudioRecastDirection } from './CharacterStudioRecastDirection.client';
import { RecastOutputFormat } from './RecastOutputFormat.client';
import { RecastVideoInput } from './RecastMethod.client';
import { RecastPreview, RecastIllustration } from './RecastPreview.client';
import { recastMethodCopy } from '../_lib/recast-method-copy';
import { HAPPYWAN_MAX_DURATION_SEC } from '@/lib/happywan';
import { RECAST_MAX_SOURCE_SECONDS, getRecastTiming } from '@/lib/character-studio-recast-timing';
import { CharacterStudioRecastTiming } from './CharacterStudioRecastTiming.client';
import {
  RecastPassageDialog,
} from './CharacterStudioRecastPassage.client';
import { passageSeconds, useRecastTrack } from './useRecastTrack';
import { guestRecastChoices, parseGuestRecast } from '../_lib/character-guest-settings';
import { useToolGuestSettings } from '../../useToolGuestSettings';
import { useRecastDraft } from '../_hooks/useRecastDraft';
import { draftImage, draftTrack, hasRecastDraft, restoreDraftImage, type RecastDraft } from '../_lib/recast-draft-store';
import { getRecastSessionCopy } from '../_lib/recast-session-copy';
import { CharacterStudioRecastResetDialog } from './CharacterStudioRecastResetDialog.client';

import { CharacterStudioRecastSubmit } from './CharacterStudioRecastSubmit.client';
import { CharacterStudioRecastPortrait } from './CharacterStudioRecastPortrait.client';
import { CharacterStudioRecastReadiness } from './CharacterStudioRecastReadiness.client';
import type { RecastCharacterLibraryAccess } from './CharacterStudioRecastCharacterPicker.client';
import type { RecastImage as LocalMedia, UploadCache } from '../_lib/recast-submit';
import {
  type RecastMethod as Method,
  type RecastFraming,
  type RecastResolution,
} from '@/lib/character-studio-recast-format';

type RecastProps = {
  initialMethod?: Method;
  copy: StudioCopy;
  navigation: ReactNode;
  active: boolean;
  selection?: StudioRecastSelection | null;
  characterLibrary?: RecastCharacterLibraryAccess;
  accountId?: string | null;
};

export function CharacterStudioRecast(props: RecastProps) {
  return <RecastSession key={props.accountId ?? 'guest'} {...props} />;
}

function RecastSession(props: RecastProps) {
  const copy = getRecastSessionCopy(props.copy.recastLocale);
  const draft = useRecastDraft(props.accountId ?? null, copy.leave);
  const ignoredSelection = useRef<StudioRecastSelection | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => {
    if (!props.active || draft.locked) setConfirmReset(false);
  }, [props.active, draft.locked]);
  async function resetScene() {
    if (draft.locked || draft.clearing) return;
    ignoredSelection.current = props.selection ?? null;
    await draft.reset();
  }
  if (draft.initial === undefined) return <div>{props.navigation}<p role="status">{copy.loading}</p></div>;
  return <><RecastScene {...props} key={draft.epoch}
    initialMethod={draft.epoch === 0 && !draft.initial ? props.initialMethod : undefined}
    selection={props.selection === ignoredSelection.current ? null : props.selection}
    initialDraft={draft.initial} onDraft={draft.change} locked={draft.locked} onLock={draft.setLocked}
    clearing={draft.clearing} storageError={draft.status === 'error'}
    onNew={(dirty) => {
      if (draft.locked || draft.clearing) return;
      if (dirty) setConfirmReset(true);
      else void resetScene();
    }} />
    {confirmReset && props.active && !draft.locked && <CharacterStudioRecastResetDialog copy={copy}
      onClose={() => setConfirmReset(false)}
      onConfirm={() => { setConfirmReset(false); void resetScene(); }} />}
  </>;
}

function RecastScene({ copy, initialMethod, navigation, active, selection, characterLibrary,
  initialDraft, onDraft, onNew, locked, onLock, clearing, storageError,
}: RecastProps & {
  initialDraft: RecastDraft | null;
  onDraft: (value: RecastDraft | null) => void;
  onNew: (dirty: boolean) => void;
  locked: boolean;
  onLock: (value: boolean) => void;
  clearing: boolean;
  storageError: boolean;
}) {
  const sessionCopy = getRecastSessionCopy(copy.recastLocale);
  const [outputOpen, setOutputOpen] = useState(false);
  const [reviewed, setReviewed] = useState(false);
  const readerRoot = useRef<HTMLDivElement>(null);
  const readinessId = useId();
  const portraitSection = useRef<HTMLDivElement>(null);
  const directionSection = useRef<HTMLDivElement>(null);
  const videoControl = useRecastTrack('video', initialDraft?.video);
  const audioControl = useRecastTrack('audio', initialDraft?.audio);
  const video = videoControl.track;
  const audio = audioControl.track;
  const editing = videoControl.editing || audioControl.editing;
  useEffect(() => {
    if (!active || editing)
      readerRoot.current
        ?.querySelectorAll<HTMLMediaElement>('video, audio')
        .forEach((video) => video.pause());
  }, [active, editing]);
  const [portrait, setPortrait] = useState<LocalMedia | null>(null);
  const [product, setProduct] = useState<LocalMedia | null>(null);
  const selectionLocked = useRef(locked);
  selectionLocked.current = locked;
  const [blockedSelection, setBlockedSelection] = useState(false);
  useEffect(() => {
    const identity = restoreDraftImage(initialDraft?.portrait ?? null);
    const object = restoreDraftImage(initialDraft?.product ?? null);
    setPortrait(identity);
    setProduct(object);
    return () => {
      if (identity?.file) URL.revokeObjectURL(identity.url);
      if (object?.file) URL.revokeObjectURL(object.url);
    };
  }, [initialDraft]);
  useEffect(() => {
    if (!selection) return;
    // A Character handoff must not remount the recovery action for an uncertain purchase.
    // Only a new selection triggers this effect; unlocking must not apply a blocked handoff.
    setBlockedSelection(selectionLocked.current);
    if (!selectionLocked.current) setPortrait({ url: selection.imageUrl, name: selection.name, jobId: selection.jobId });
  }, [selection]);
  const [dialogue, setDialogue] = useState(initialDraft?.dialogue ?? '');
  const productInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  useEffect(
    () => () => {
      if (product) URL.revokeObjectURL(product.url);
    },
    [product],
  );
  const [prompt, setPrompt] = useState(initialDraft?.prompt ?? '');
  const [error, setError] = useState('');
  const [manualSeconds, setManualSeconds] = useState<number | null>(initialDraft?.manualSeconds ?? null);
  const [resolution, setResolution] = useState<RecastResolution>(initialDraft?.resolution ?? '720p');
  const [aspectRatio, setAspectRatio] = useState<RecastFraming>(initialDraft?.aspectRatio ?? 'auto');
  // A restored scene keeps its previous timing contract. New video takes inherit
  // timing unless the user already chose manual framing or a manual length.
  const [preference, setPreference] = useState<Method | null>(initialDraft?.method ?? (initialDraft?.video ? 'direct' : initialMethod ?? null));
  const videoMethod = preference ?? (manualSeconds === null && aspectRatio === 'auto' ? 'match' : 'direct');
  const method: Method = video ? videoMethod : preference ?? 'direct';
  const matched = method === 'match';
  const framing = matched ? 'auto' : aspectRatio;
  const labels = recastMethodCopy(copy.recastLocale);
  const passageHint = labels.passage.replace('{max}', String(matched ? HAPPYWAN_MAX_DURATION_SEC : RECAST_MAX_SOURCE_SECONDS));
  const snapshot = useMemo<RecastDraft>(() => ({ version: 1, method: video ? method : preference ?? undefined,
    portrait: draftImage(portrait), product: draftImage(product), video: draftTrack(video), audio: draftTrack(audio),
    prompt, dialogue, manualSeconds, resolution, aspectRatio,
  }), [portrait, product, video, audio, prompt, dialogue, manualSeconds, resolution, aspectRatio, method, preference]);
  const dirty = hasRecastDraft(snapshot);
  const guest = characterLibrary && !characterLibrary.userId ? characterLibrary : null;
  useToolGuestSettings({
    surface: '/app/tools/character-builder', owner: characterLibrary?.userId ?? undefined, skip: !active || !characterLibrary,
    build: () => dirty || preference ? guestRecastChoices(snapshot) : null, parse: parseGuestRecast,
    restore: (choices) => {
      if (initialDraft || dirty || locked) return;
      setPrompt(choices.prompt);
      setDialogue(choices.dialogue);
      setManualSeconds(choices.manualSeconds);
      setResolution(choices.resolution);
      setAspectRatio(choices.aspectRatio);
      setPreference(choices.method ?? null);
    },
  });
  useEffect(() => onDraft(dirty ? snapshot : null), [snapshot, dirty, onDraft]);
  const uploads = useRef<UploadCache>(new WeakMap());
  const timing = getRecastTiming({
    method,
    sourceSeconds: passageSeconds(video),
    audioSeconds: passageSeconds(audio),
    dialogue,
    manualSeconds,
  });
  const mode = video ? 'v2v' : audio || product ? 'ref2v' : 'i2v';
  const hasDirection = Boolean(video || prompt.trim() || dialogue.trim() || audio);
  const unresolved = [video, audio].find((track) => track && !track.range);
  const canEstimate = !unresolved && !editing && (!matched || Boolean(video));
  const canExport = Boolean(portrait && hasDirection && canEstimate && timing.valid);
  const videoInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  function focusRequired(target: HTMLElement | null | undefined) {
    target?.scrollIntoView?.({ block: 'nearest' });
    target?.focus({ preventScroll: true });
  }
  useEffect(
    () => () => {
      if (portrait?.url.startsWith('blob:')) URL.revokeObjectURL(portrait.url);
    },
    [portrait],
  );
  function select(file: File | undefined, kind: 'video' | 'image' | 'product') {
    if (!file) return;
    if (
      (kind === 'video'
        ? !(
            file.size > 0 &&
            /\.(mp4|mov)$/i.test(file.name) &&
            (!file.type || file.type.startsWith('video/'))
          )
        : !(file.size > 0 && file.type.startsWith('image/'))) ||
      file.size > (kind === 'video' ? 100 : 20) * 1024 * 1024
    ) {
      setError(kind === 'video' ? copy.invalidVideo : copy.invalidImage);
      return;
    }
    setError('');
    if (kind === 'video') {
      videoControl.select(file);
      return;
    }
    const asset = { file, url: URL.createObjectURL(file), name: file.name };
    if (kind === 'product') setProduct(asset);
    else setPortrait(asset);
  }
  function selectAudio(file?: File) {
    if (!file) return;
    if (!isRecastAudioFile(file)) {
      setError(copy.invalidAudio);
      return;
    }
    setError('');
    audioControl.select(file);
  }
  function downloadBrief() {
    if (!canExport || !portrait) return;
    const brief = buildRecastBrief({
      resolution,
      aspectRatio: framing,
      method,
      source: video?.name,
      durationSec: timing.seconds,
      sourceDurationSec: passageSeconds(video) ?? undefined,
      videoPassage: video?.range && { ...video.range, originalDurationSec: video.originalSeconds! },
      audioPassage: audio?.range && { ...audio.range, originalDurationSec: audio.originalSeconds! },
      character: portrait.name,
      product: product?.name,
      direction: prompt,
      dialogue,
      audio: audio?.name,
    });
    const url = URL.createObjectURL(new Blob([JSON.stringify(brief, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'maxvideoai-recast.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const exampleProps = { copy, disabled: locked || !active, prompt, onDirection: (text: string) => {
    if (locked || prompt.trim()) return;
    setPrompt(text);
    focusRequired(directionSection.current?.querySelector('textarea'));
  } };
  return (
    <div ref={readerRoot} className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(340px,31%)_minmax(0,1fr)]">
      <aside aria-label="MaxVideoAI Recast" className="flex min-h-0 min-w-0 flex-col overflow-y-auto rounded-2xl border border-border bg-surface lg:overflow-hidden">
        {navigation}
        <fieldset
          disabled={locked}
          className="min-h-0 min-w-0 flex-none space-y-4 px-4 pb-4 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain"
        >
          <div className="pt-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold tracking-tight">MaxVideoAI Recast</h2>
              <button type="button" data-recast-new disabled={locked || clearing} onClick={() => onNew(dirty)}
                className="flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-border px-2 text-xs disabled:opacity-50">
                <Plus size={13} aria-hidden="true" />{sessionCopy.newScene}
              </button>
            </div>
            {initialDraft && <p data-recast-restored role="status" className="mt-2 text-xs text-text-secondary">{sessionCopy.restored}</p>}
            {storageError && <p data-recast-storage-error role="alert" className="mt-2 text-xs text-text-secondary">{sessionCopy.storageError}</p>}
            {locked && blockedSelection && <p data-recast-locked-selection role="alert" className="mt-2 text-xs text-text-secondary">{sessionCopy.lockedSelection}</p>}
            <p className="mt-2 text-xs leading-relaxed text-text-secondary">{copy.recastDraft}</p>
          </div>
          {active && !video && !portrait && !product && <RecastIllustration compact {...exampleProps} />}
          <RecastVideoInput copy={copy} control={videoControl} method={videoMethod} explicit={Boolean(preference)}
            onSelect={() => videoInput.current?.click()} onChange={setPreference} />
          <div ref={portraitSection}>
            <CharacterStudioRecastPortrait
              portrait={portrait} copy={copy} active={active} access={characterLibrary}
              onUpload={() => imageInput.current?.click()}
              onSelect={value => { setPortrait(value); setError(''); }}
            />
          </div>
          <section>
            <h3 className="mb-2 text-xs font-medium text-text-secondary">03 · {copy.product}</h3>
            {product ? (
              <div className="flex items-center gap-3 rounded-xl border border-border p-2">
                <img
                  src={product.url}
                  alt={product.name}
                  className="h-14 w-14 rounded-lg bg-bg object-contain"
                />
                <span className="min-w-0 flex-1 truncate text-xs">{product.name}</span>
                <button
                  type="button"
                  aria-label={copy.remove + ' · ' + copy.product}
                  onClick={() => setProduct(null)}
                  className="p-2"
                >
                  <X size={16} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => productInput.current?.click()}
                className="flex w-full items-center gap-3 rounded-xl border border-dashed border-border bg-bg p-3 text-sm"
              >
                <Plus size={18} />
                {copy.addProduct}
              </button>
            )}
            <p className="mt-2 text-xs text-text-secondary">{copy.productHint}</p>
          </section>
          <div ref={directionSection}>
            <CharacterStudioRecastDirection
              copy={copy}
              prompt={prompt}
              onPrompt={setPrompt}
              dialogue={dialogue}
              onDialogue={setDialogue}
              audioControl={audioControl}
              hasVideo={Boolean(video)}
              addAudio={() => audioInput.current?.click()}
            />
          </div>
          <input
            ref={productInput}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/bmp"
            className="hidden"
            onChange={(e) => {
              select(e.target.files?.[0], 'product');
              e.target.value = '';
            }}
          />
          <input
            ref={audioInput}
            type="file"
            accept=".mp3,.wav,audio/mpeg,audio/wav"
            className="hidden"
            onChange={(e) => {
              selectAudio(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {canExport && (
            <div>
              <button
                type="button"
                onClick={downloadBrief}
                className="flex items-center gap-2 text-xs font-medium underline underline-offset-4"
              >
                <Download size={14} />
                {copy.exportBrief}
              </button>
              <p className="mt-1 text-xs text-text-secondary">{copy.exportHint}</p>
            </div>
          )}
          {(error || videoControl.invalid || audioControl.invalid) && (
            <p role="alert" className="text-xs text-text-secondary">
              {error || (videoControl.invalid ? copy.invalidVideo : copy.invalidAudio)}
            </p>
          )}
        </fieldset>
        <div data-recast-footer className="shrink-0 space-y-2 border-t border-border p-3">
          <button type="button" aria-expanded={outputOpen} aria-controls="recast-output-settings" disabled={locked}
            onClick={() => setOutputOpen(value => !value)}
            className="flex min-h-9 w-full items-center justify-between gap-2 text-xs lg:hidden">
            <span>{sessionCopy.settings}</span><span>{resolution} · {matched ? labels.sourceFrame : framing} · {timing.seconds} s {outputOpen ? '−' : '+'}</span>
          </button>
          <fieldset disabled={locked} className="space-y-2">
            <RecastOutputFormat copy={copy} outputOpen={outputOpen} resolution={resolution} aspectRatio={aspectRatio}
              setResolution={setResolution} setAspectRatio={setAspectRatio} matched={matched} />
            <CharacterStudioRecastTiming
              method={method}
              hasProduct={Boolean(product)}
              settingsVisible={outputOpen || !timing.valid}
              showPrice={!reviewed}
              guest={Boolean(guest)}
              resolution={resolution}
              aspectRatio={framing}
              copy={copy}
              timing={timing}
              hasVideo={Boolean(video)}
              pendingHint={
                unresolved ? (unresolved.originalSeconds ? passageHint : copy.readDuration) : editing ? passageHint : matched && !video ? copy.addVideo : null
              }
              sourceSeconds={passageSeconds(video)}
              hasAudio={Boolean(audio || dialogue.trim())}
              manual={manualSeconds}
              onManual={setManualSeconds}
              mode={mode}
              ready={active && canEstimate}
            />
          </fieldset>
          {guest ? <div className="space-y-2">
            {portrait || video || audio || product ? <p className="text-xs text-text-secondary">{copy.reselectFiles}</p> : null}
            <button type="button" onClick={guest.onSignIn} data-recast-sign-in
              className="min-h-12 w-full rounded-xl bg-brand px-3 text-sm font-semibold text-on-brand">{copy.signInForQuote}</button>
          </div> : <>
          <CharacterStudioRecastReadiness
            id={readinessId}
            locale={copy.recastLocale}
            missingCharacter={!portrait}
            missingDirection={!hasDirection && !matched}
            pending={unresolved && !unresolved.originalSeconds ? 'reading' : unresolved || editing ? 'passage' : null}
            invalidDuration={!timing.valid && !(matched && (unresolved || editing))}
            durationHint={matched ? video ? labels.matchInvalid : copy.addVideo : timing.longTrack ? labels.directLimit : undefined}
            onCharacter={() => focusRequired(portraitSection.current?.querySelector('button'))}
            onDirection={() => focusRequired(directionSection.current?.querySelector('textarea'))}
            onPassage={() => (videoControl.editing || video && !video.range ? videoControl : audioControl).setEditing(true)}
            onDuration={() => timing.longTrack ? (timing.longTrack === 'video' ? videoControl : audioControl).setEditing(true)
              : focusRequired(readerRoot.current?.querySelector(matched ? video ? '[data-recast-method] button' : '[data-recast-import-video]' : '#recast-duration'))}
          />
          <CharacterStudioRecastSubmit
            key={JSON.stringify([
              portrait?.url, portrait?.jobId, product?.url, video?.url, video?.range, audio?.url, audio?.range,
              prompt, dialogue, timing.seconds, resolution, framing, method,
            ])}
            copy={copy}
            blockedReasonId={active && !canExport ? readinessId : undefined}
            cache={uploads.current}
            onLock={onLock}
            onReviewed={setReviewed}
            setup={
              active && canExport && portrait
                ? {
                    portrait, product, video, audio, direction: prompt, dialogue,
                    seconds: timing.seconds, resolution, aspectRatio: framing, method,
                  }
                : null
            }
          />
          </>}
        </div>
        <input
          ref={videoInput}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            select(e.target.files?.[0], 'video');
            e.target.value = '';
          }}
        />
        <input
          ref={imageInput}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            select(e.target.files?.[0], 'image');
            e.target.value = '';
          }}
        />
      </aside>
      {active && <RecastPreview {...exampleProps} video={video} portrait={portrait} product={product} />}
      {active && editing && (
        <RecastPassageDialog
          matched={matched}
          kind={videoControl.editing ? 'video' : 'audio'}
          control={videoControl.editing ? videoControl : audioControl}
          copy={copy}
        />
      )}
    </div>
  );
}
