'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Download, Loader2, Plus, RotateCcw } from 'lucide-react';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { suggestDownloadFilename, triggerAppDownload } from '@/lib/download';
import { CREATOR_DEFAULT_SETTINGS, CREATOR_FOCUS_DURATION, CREATOR_PHOTO_FOCUS_PROFILE, CREATOR_VIDEO_FOCUS_PROFILE, creatorSegmentSchema, creatorOperationInputSchema, type CreatorAvailableProfile, type CreatorOperationResult, type CreatorSourceInput, type CreatorToolId } from '@/lib/toolbox/creator-tools';
import { ToolMediaHandoff } from '@/components/library/ToolMediaHandoff.client';
import { MediaDestinationActions } from '@/components/library/MediaDestinationActions.client';
import { ToolAuthNotice, ToolWorkbench } from '../ToolWorkbench';
import { CreatorArtwork } from '../creator-marketing/CreatorArtwork';
import { CreatorWorkbench, CreatorInspiration } from './CreatorWorkbench.client';
import { creatorExperienceCopy } from './creator-experience-copy';
import { CreatorSourcePicker } from './CreatorSourcePicker.client';
import { selectCreatorSource, type CreatorSource } from './creator-source-selection';
import { getCreatorLipTiming } from './creator-lip-timing';
import { CreatorSettings, CreatorSegmentFields, CreatorLipDurationSummary, creatorLipTimingMessage, type SegmentDraft } from './CreatorSettings';
import { CreatorMediaPreview } from './CreatorMediaPreview';
import { CreatorFocusPhotoComparison } from './CreatorFocusPhotoComparison.client';
import { CreatorVideoComparison } from './CreatorVideoComparison.client';
import { CreatorOperationPanel } from './CreatorOperationPanel';
import { useCreatorOperation } from './useCreatorOperation';
import { videoFocusWorkspaceCopy } from './video-focus-fix-workspace-copy';
import { VideoFocusExcerpt } from './VideoFocusExcerpt.client';
import { creatorWorkspaceCopy } from './creator-workspace-copy';
import styles from './creator-workspace.module.css';

type CreatorReadableResult = Omit<CreatorOperationResult,'outputs'> & {outputs: Array<CreatorOperationResult['outputs'][number] & {readUrl?: string | null;thumbnailReadUrl?: string | null}>};
type Role = CreatorSourceInput['role'];
type FocusKind = 'image' | 'video';
type CreatorWorkspaceProps = { toolId: CreatorToolId; lipVideoEnabled?: boolean; executionEnabled?: boolean; initialOperationId?: string; initialFocusKind?: FocusKind; motionControlEnabled?: boolean; profiles?: CreatorAvailableProfile[] };
export default function CreatorWorkspace({ toolId, lipVideoEnabled = true, executionEnabled = true, initialOperationId, initialFocusKind, motionControlEnabled = false, profiles }: CreatorWorkspaceProps) {
  const auth = useRequireAuth({ redirectIfLoggedOut:false }), { locale } = useI18n();
  return <CreatorSession key={`${auth.user?.id ?? 'guest'}:${toolId}:${initialOperationId ?? ''}:${initialFocusKind ?? ''}`} userId={auth.user?.id} locale={locale} toolId={toolId} lipVideoEnabled={lipVideoEnabled} executionEnabled={executionEnabled} initialOperationId={initialOperationId} initialFocusKind={initialFocusKind} motionControlEnabled={motionControlEnabled} profiles={profiles} />;
}
export function CreatorSession({ toolId, userId, locale, lipVideoEnabled = true, executionEnabled = true, initialOperationId, initialFocusKind = 'video', motionControlEnabled = false, profiles }: CreatorWorkspaceProps & { userId?: string; locale: string }) {
  const copy = creatorWorkspaceCopy(locale), experience = creatorExperienceCopy(locale), operation = useCreatorOperation<CreatorReadableResult>({ userId,toolId,family:'creator',executionEnabled,initialOperationId });
  const [motionProfileId,setMotionProfileId] = useState(motionControlEnabled ? 'motion-kling-v3-v1' : 'motion-wan-reference-v1');
  const [focusKind, setFocusKind] = useState<FocusKind>(initialFocusKind);
  const [settings,setSettings] = useState<Record<string,string>>(() => ({ ...CREATOR_DEFAULT_SETTINGS[toolId] }));
  const [sources,setSources] = useState<Partial<Record<Role,CreatorSource>>>({}), [segments,setSegments] = useState<Partial<Record<Role,SegmentDraft>>>({});
  const [uploadBusy,setUploadBusy] = useState(false), [view,setView] = useState<'source'|'result'|'compare'>(toolId === 'product-video-editor' || toolId === 'video-focus-fix' ? 'compare' : 'result');
  const [validation,setValidation] = useState(false), [unavailableSources,setUnavailableSources] = useState<Role[]>([]);
  useEffect(() => {
    const snapshot = operation.readContext, input = creatorOperationInputSchema.safeParse(snapshot?.input);
    if (!snapshot?.sourceMedia || !input.success || input.data.toolId !== toolId) return;
    const restored:Partial<Record<Role,CreatorSource>> = {}, ranges:Partial<Record<Role,SegmentDraft>> = {}, missing:Role[] = [];
    for (const item of snapshot.sourceMedia) {
      if (item.readUrl) restored[item.role] = {ref:item.ref,url:item.readUrl,name:item.name ?? copy.source,thumbnailUrl:item.thumbnailReadUrl,durationSec:item.durationSec};
      else missing.push(item.role);
      if (item.segment) ranges[item.role] = {enabled:true,start:String(item.segment.startSec),end:String(item.segment.endSec)};
    }
    setSources(restored); setSegments(ranges); setUnavailableSources(missing); setSettings({...input.data.settings});
    if (input.data.toolId === 'motion-transfer' && input.data.profileId) setMotionProfileId(input.data.profileId);
    if (input.data.toolId === 'video-focus-fix') setFocusKind(input.data.inputs[0]?.source.kind === 'image' ? 'image' : 'video');
  }, [operation.readContext,toolId,copy.source]);
  const disabled = operation.busy || operation.running || uploadBusy;
  const photo = toolId === 'product-photo-editor', lip = toolId === 'lip-sync', motion = toolId === 'motion-transfer';
  const focus = toolId === 'video-focus-fix';
  const focusCopy = videoFocusWorkspaceCopy(locale);
  const supportsComparison = focus || toolId === 'product-video-editor';
  const focusPhoto = focus && focusKind === 'image';
  const profileId = focus ? focusPhoto ? CREATOR_PHOTO_FOCUS_PROFILE : CREATOR_VIDEO_FOCUS_PROFILE : motion ? motionProfileId : lip ? settings.mode === 'video' ? 'lip-video-wan-v1' : 'lip-photo-wan-v1' : photo ? settings.model === 'nano-banana-2' ? 'product-photo-nano-v1' : 'product-photo-gpt-v1' : 'product-video-wan-v1';
  const profile = profiles?.find(value => value.id === profileId);
  const sourceKind = focus ? focusKind : supportsComparison || (lip && settings.mode === 'video') ? 'video' : 'image';
  const output = operation.result?.outputs[0], source = sources.source;
  const outputReadUrl = output?.readUrl === undefined ? output?.originalUrl : output.readUrl;
  const outputPoster = output?.thumbnailReadUrl === undefined ? output?.thumbnailUrl : output.thumbnailReadUrl;
  useEffect(() => { if (operation.result) setView(supportsComparison ? 'compare' : 'result'); }, [operation.result,supportsComparison]);
  const videoClosed = lip && settings.mode === 'video' && !lipVideoEnabled;
  function changed() { operation.invalidate(); setValidation(false); }
  function changeSettings(patch: Record<string,string>) {
    if (disabled) return; changed(); setSettings(value => ({ ...value,...patch,...patch.mode === 'video' ? {instruction:''} : {} }));
    if (patch.mode) { setSources(value => ({ ...value,source:undefined })); setSegments(value => ({ ...value,source:undefined })); }
  }
  function changeSource(role: Role, next: CreatorSource | null) {
    if (operation.running) return; changed(); setUnavailableSources(value => value.filter(entry => entry !== role)); setSources(value => ({ ...value,[role]:next ?? undefined })); setSegments(value => ({ ...value,[role]:undefined }));
  }
  function changeFocusKind(kind: FocusKind) {
    if (disabled || kind === focusKind) return;
    changeSource('source', null);
    setSettings({ ...CREATOR_DEFAULT_SETTINGS['video-focus-fix'] });
    setFocusKind(kind);
  }
  const inputs = Object.entries(sources).flatMap(([role,selected]) => {
    if (!selected) return [];
    const range = segments[role as Role];
    return [{ role,source:selected.ref,...range?.enabled ? { segment:{startSec:range.start === '' ? NaN : Number(range.start),endSec:range.end === '' ? NaN : Number(range.end)} } : {} }];
  });
  const block = creatorOperationInputSchema.safeParse({ version:1,toolId,profileId,inputs,settings });
  const lipTiming = lip ? getCreatorLipTiming(settings.mode, sources, segments) : undefined;
  const timingError = lipTiming ? creatorLipTimingMessage(locale, lipTiming) : undefined;
  const sourceLabel = focus ? focusPhoto ? focusCopy.photoSource : focusCopy.source : photo ? experience.photoSource : lip ? sourceKind === 'video' ? experience.lipVideoSource : experience.portraitSource : motion ? experience.characterSource : experience.videoSource;
  const sourceHint = focus ? undefined : photo ? experience.photoHint : lip ? sourceKind === 'video' ? experience.videoHint : experience.faceHint : motion ? experience.characterHint : experience.videoHint;
  const selectedRange = segments.source?.enabled ? segments.source : undefined;
  const parsedRange = creatorSegmentSchema.safeParse(selectedRange ? { startSec: Number(selectedRange.start), endSec: Number(selectedRange.end) } : undefined);
  const focusRange = parsedRange.success ? parsedRange.data : undefined;
  const focusDurationIssue = focus && !focusPhoto && source?.durationSec !== undefined
    ? source.durationSec < CREATOR_FOCUS_DURATION.min ? focusCopy.shortClip
      : !focusRange && source.durationSec > CREATOR_FOCUS_DURATION.max ? focusCopy.longClip : undefined
    : undefined;
  const disabledReason = focus ? focusDurationIssue : !userId ? copy.signIn : !executionEnabled ? copy.executionClosed : videoClosed ? copy.videoClosed : profile?.deploymentGateOpen === false ? copy.unavailable : !source ? experience.chooseSource : lip && !sources.audio ? experience.needAudio : motion && !sources.motion ? experience.needMotion : !block.success ? copy.validation : timingError;
  const sourcePicker = (role: Role,kind: 'image'|'video'|'audio') => <div key={role}>
    <CreatorSourcePicker key={focus ? kind : undefined} intent={JSON.stringify([toolId,profileId,settings.mode,role])} userId={userId} locale={locale} kind={kind} label={role === 'source' ? sourceLabel : copy.sourceLabels[role]} hint={role === 'source' ? sourceHint : role === 'audio' ? experience.audioHint : role === 'motion' ? experience.motionHint : experience.styleHint} source={sources[role] ?? null} disabled={disabled}
      onChange={next => changeSource(role,next)} onBusyChange={busy => { setUploadBusy(busy); if (busy) changed(); }} />
    {unavailableSources.includes(role) ? <p role="status" className={styles.notice}>{copy.sourceUnavailable}</p> : null}
    {focus && !focusPhoto && source ? <VideoFocusExcerpt key={`${JSON.stringify(source.ref)}:${source.url}`} locale={locale} source={source} range={focusRange} disabled={disabled} onChange={range => {
      if (disabled || (range?.startSec === focusRange?.startSec && range?.endSec === focusRange?.endSec)) return;
      changed();
      setSegments(value => ({ ...value, source: range ? { enabled: true, start: String(range.startSec), end: String(range.endSec) } : undefined }));
    }} /> : null}
    {!focus && kind !== 'image' && sources[role] ? <CreatorSegmentFields locale={locale} role={role} source={sources[role]!} value={segments[role]} disabled={disabled} onChange={range => { changed(); setSegments(value => ({ ...value,[role]:range })); }} /> : null}
  </div>;
  const canCompare = supportsComparison && source && output?.kind === sourceKind && outputReadUrl;
  const activeView = !output ? 'source'
    : view === 'compare' ? (canCompare ? 'compare' : 'result')
    : view === 'source' && !source ? 'result' : view;
  const displayedResult = activeView !== 'source' && output;
  const sourceLabelForPreview = focus ? focusCopy.before : copy.original;
  const resultLabelForPreview = focus ? focusCopy.after : copy.result;
  const sourcePanel = <div className={styles.sourceGroup} data-paired={focus || lip || motion}>
      {focus ? <div className={styles.segmented}>{(['image', 'video'] as const).map(kind => <button type="button" key={kind} aria-pressed={focusKind === kind} disabled={disabled} onClick={() => changeFocusKind(kind)}>{kind === 'image' ? copy.photo : copy.video}</button>)}</div> : null}
      {lip ? <div className={styles.segmented}>{(['photo','video'] as const).map(mode => <button type="button" key={mode} aria-pressed={settings.mode === mode} disabled={disabled} onClick={() => changeSettings({mode})}>{copy[mode]}</button>)}</div> : null}
      {sourcePicker('source',sourceKind)}{lip ? sourcePicker('audio','audio') : motion ? sourcePicker('motion','video') : photo ? <details className={styles.optionalSource}><summary><Plus size={16} aria-hidden="true" />{experience.addStyle}</summary>{sourcePicker('style','image')}</details> : null}
      {lipTiming ? <CreatorLipDurationSummary locale={locale} timing={lipTiming} video={settings.mode === 'video'} disabled={disabled} onAdapt={ranges => { if (disabled) return; changed(); setSegments(value => ({...value,...ranges})); }} /> : null}
      {!focus ? <p className={styles.notice}>{copy.preserved}</p> : null}
    </div>;
  const settingsPanel = <div className={styles.settings}>{!focusPhoto ? <CreatorSettings locale={locale} toolId={toolId} settings={settings} onChange={changeSettings} disabled={disabled} profile={profile} motionProfileId={motionProfileId} motionControlEnabled={motionControlEnabled} onMotionProfileChange={id => {changed();setMotionProfileId(id);if(id === 'motion-kling-v3-v1')setSettings(value => ({...value,resolution:'720p'}));}} /> : null}
      {videoClosed ? null : lip || motion || toolId === 'product-video-editor' ? <p className={styles.notice}>{lip ? settings.mode === 'video' ? copy.lipVideoRange : copy.lipRange : motion && motionProfileId === 'motion-kling-v3-v1' ? `${copy.motionRange} 2–${profile?.constraints.duration?.maxByOrientation?.[settings.orientation as 'image'|'video'] ?? (settings.orientation === 'image' ? 10 : 30)} ${copy.seconds}.` : copy.segmentRequired}</p> : null}
      {validation ? <p className={styles.error} role="alert">{copy.validation}</p> : null}
      <CreatorOperationPanel locale={locale} operation={operation} disabledReason={disabledReason} showPriceHint={!focus} disabled={!executionEnabled || !userId || uploadBusy || videoClosed || profile?.deploymentGateOpen === false || !block.success || Boolean(timingError || focusDurationIssue)} onPrepare={() => { if (!block.success || timingError || focusDurationIssue) {setValidation(true);return;} void operation.prepare(block.data); }} />
    </div>;
  const preview = <div className={styles.stage}>{operation.running && !focus ? <div className={styles.stageStatus} role="status"><Loader2 size={18} className={styles.spinner} aria-hidden="true" />{operation.needsAttention ? copy.verifying : copy.working}</div> : output ? <div className={styles.stageStatus} role="status"><CheckCircle2 size={18} aria-hidden="true" />{experience.resultReady}</div> : null}{source || output ? <>{(!focus || output) ? <div className={styles.stageHeading}><div className={styles.segmented}>
      {(['source','result'] as const).map(mode => <button type="button" key={mode} aria-pressed={activeView === mode} disabled={mode === 'result' ? !output : !source} onClick={() => setView(mode)}>{mode === 'source' ? sourceLabelForPreview : resultLabelForPreview}</button>)}
      {supportsComparison ? <button type="button" aria-pressed={activeView === 'compare'} disabled={!canCompare} onClick={() => setView('compare')}>{focus ? focusCopy.compare : copy.compare}</button> : null}
    </div></div> : null}{canCompare && activeView === 'compare' ? (focusPhoto
      ? <CreatorFocusPhotoComparison key={operation.readRevision} locale={locale} source={source} resultUrl={outputReadUrl} onRetry={operation.retry} />
      : <CreatorVideoComparison key={operation.readRevision} locale={locale} sourceLabel={sourceLabelForPreview} resultLabel={resultLabelForPreview} sourceMedia={source} sourceUrl={source.url} resultUrl={outputReadUrl} sourcePoster={source.thumbnailUrl} resultPoster={outputPoster} sourceStartSec={selectedRange ? Number(selectedRange.start) : 0} sourceEndSec={selectedRange ? Number(selectedRange.end) : undefined} onRetry={operation.running ? undefined : operation.retry} />)
      : <CreatorMediaPreview key={operation.readRevision} locale={locale} source={displayedResult ? undefined : source} url={displayedResult ? outputReadUrl ?? undefined : source?.url} kind={displayedResult ? output.kind : sourceKind} poster={displayedResult ? outputPoster : source?.thumbnailUrl} name={source?.name} segment={focus && !displayedResult ? focusRange : undefined} unavailable={Boolean(displayedResult && !outputReadUrl)} onRetry={displayedResult || (focus && output) ? operation.retry : undefined} />}</> : focus ? <CreatorArtwork id={toolId} alt={experience.presentation} priority className={styles.focusPoster} sizes="(max-width: 760px) calc(100vw - 32px), 65vw" /> : <CreatorInspiration locale={locale} toolId={toolId} />}
      {sources.audio && !displayedResult ? <div className={styles.actions}><CreatorMediaPreview locale={locale} source={sources.audio} url={sources.audio.url} kind="audio" name={copy.audio} /></div> : null}
      {sources.motion && !displayedResult ? <><p className={styles.stageHeading}>{copy.sourceLabels.motion}</p><CreatorMediaPreview locale={locale} source={sources.motion} url={sources.motion.url} kind="video" poster={sources.motion.thumbnailUrl} /></> : null}
      {output ? <div className={styles.resultSection}>{!focus ? <><h2>{experience.resultActions}</h2><p>{experience.savedMedia} <Link href={`/app/library?view=saved&kind=${output.kind}`} prefetch={false}>{experience.openMedia}</Link></p></> : null}<div className={`${styles.actions} ${styles.resultActions}`}><button type="button" disabled={!outputReadUrl} onClick={() => {if(outputReadUrl)triggerAppDownload(outputReadUrl,suggestDownloadFilename(output.originalUrl,toolId));}}><Download size={17} aria-hidden="true" />{copy.download}</button>
        <MediaDestinationActions presentation="creator" locale={locale} userId={userId} asset={{id:output.asset.type === 'asset' ? output.asset.assetId : output.asset.outputId,url:output.originalUrl,kind:output.kind,thumbUrl:output.thumbnailUrl,jobId:operation.result!.jobId,sourceOutputId:output.asset.type === 'job-output' ? output.asset.outputId : null}} />
      </div><button type="button" className={styles.startAnother} disabled={disabled} onClick={operation.reset}><RotateCcw size={16} aria-hidden="true" />{copy.newResult}</button></div> : null}
    </div>;
  const notices = <>{(!executionEnabled || (focus && profile?.deploymentGateOpen === false)) ? <p className={styles.notice} role="status">{focus ? focusCopy.unavailable : copy.executionClosed}</p> : null}{!userId ? <ToolAuthNotice locale={locale} path={`/app/tools/${toolId}${focusPhoto ? '?kind=image' : ''}`} /> : null}
    <ToolMediaHandoff userId={userId} destination={toolId} locale={locale} disabled={disabled} onSelect={asset => {
      const role: Role = lip && asset.kind === 'audio' ? 'audio' : motion && asset.kind === 'video' ? 'motion' : 'source';
      if (focus) {
        if (asset.kind !== 'image' && asset.kind !== 'video') throw new Error('Incompatible source');
        changeFocusKind(asset.kind);
      } else if (lip && role === 'source') {
        if (asset.kind !== 'image' && asset.kind !== 'video') throw new Error('Incompatible source');
        changeSettings({mode:asset.kind === 'image' ? 'photo' : 'video'});
      } else if (role === 'source' && asset.kind !== sourceKind) throw new Error('Incompatible source');
      changeSource(role,selectCreatorSource(asset,asset.kind));
    }} />
  </>;
  return focus ? <ToolWorkbench locale={locale} title={copy.titles[toolId]}
    source={<div className={styles.focusControls}>{sourcePanel}{settingsPanel}</div>} preview={preview}>{notices}</ToolWorkbench>
    : <CreatorWorkbench locale={locale} toolId={toolId} title={copy.titles[toolId]} activeStep={output || operation.running ? 2 : source ? 1 : 0}
      source={sourcePanel} settings={settingsPanel} preview={preview}>{notices}</CreatorWorkbench>;
}
