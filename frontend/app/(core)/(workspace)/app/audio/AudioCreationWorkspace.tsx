'use client';

import { seedVoicePrompt } from '@/lib/audio-seed-prompt';
import { currencyLocale } from '@/i18n/currency-locale';
import { checkVoiceRecording } from './_lib/audio-voice-file';
import { AudioHistoryPlayer } from './_components/AudioHistoryPlayer.client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { AudioLines, CircleAlert, LoaderCircle } from 'lucide-react';
import { useI18n } from '@/lib/i18n/I18nProvider';
import { useRequireAuth } from '@/hooks/useRequireAuth';
import { buildAuthReturnTarget, buildLoginHref } from '@/lib/auth-entry-href';
import { runAudioGenerate, useInfiniteJobs } from '@/lib/api';
import { AUDIO_CREATION_INTENTS, AUDIO_INTENT_PACK, buildAudioCreationRequest, isAudioDraftReady, isAudioIntent, type AudioCreationDraft, type AudioCreationIntent } from '@/lib/audio-creation';
import type { Job } from '@/types/jobs';
import { useAudioSubmission } from './_hooks/useAudioSubmission';
import { audioCreationReusePatch } from './_lib/audio-creation-reuse';
import { audioCreationCopy } from './_lib/audio-creation-copy';
import { audioQuoteFeedback } from './_lib/audio-quote-feedback';
import { fetchJobDetail, uploadAsset } from './_lib/audio-workspace-helpers';
import type { AudioJobDetail } from './_lib/audio-workspace-types';
import { audioPriceRelation, audioQualityOptions } from '@/lib/audio-quality-options';
import { useAudioCreationDraft } from './_hooks/useAudioCreationDraft';
import { useAudioCreationQuote } from './_hooks/useAudioCreationQuote';
import { useAudioCreationPolling } from './_hooks/useAudioCreationPolling';
import { useAudioCreationScope } from './_hooks/useAudioCreationScope';
import { AudioIntentNavigation } from './_components/AudioIntentNavigation';
import { AudioCreationEditor } from './_components/AudioCreationEditor';
import { AudioCreationResults } from './_components/AudioCreationResults';
import styles from './_components/audio-creation.module.css';
import { ComposerGenerationQuote } from '@/components/composer/ComposerGenerationQuote.client';
import {GenerationActionHelp} from '@/components/composer/GenerationActionHelp.client';
import type {PromptAssistanceGenerationState} from '@/components/composer/PromptAssistanceComposer.client';
import { StarterMediaShelf } from '@/components/starters/StarterMediaShelf.client';
const ReferenceLibrary = dynamic(() => import('./_components/AudioReferenceLibrary'));
const VideoSoundtrack = dynamic(() => import('./AudioWorkspace'));

export default function AudioCreationWorkspace({ lipSyncEnabled = false, lyria4Enabled = false }: { lipSyncEnabled?: boolean; lyria4Enabled?: boolean }) {
  const { user } = useRequireAuth({ redirectIfLoggedOut: false });
  const userId = user?.id ?? null;
  // Account transitions retire the entire observation surface before displaying the next account.
  return <OwnedAudioCreationWorkspace key={userId ?? 'guest'} userId={userId} lipSyncEnabled={lipSyncEnabled} lyria4Enabled={lyria4Enabled} />;
}

function OwnedAudioCreationWorkspace({ userId, lipSyncEnabled, lyria4Enabled }: { userId: string | null; lipSyncEnabled: boolean; lyria4Enabled: boolean }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { locale } = useI18n();
  const requestedIntent = params?.get('intent');
  const queryJob = requestedIntent === 'video' ? null : params?.get('job');
  const [resolvedLink, setResolvedLink] = useState<string | null>(null);
  const resolvingLink = Boolean(queryJob && queryJob !== resolvedLink && (!isAudioIntent(requestedIntent) || params?.get('reuse') === '1'));
  const intent: AudioCreationIntent = isAudioIntent(requestedIntent) ? requestedIntent : 'voice';
  const copy = audioCreationCopy(locale);
  const { draft, update, saved, prepareArrangement } = useAudioCreationDraft(userId, intent, lyria4Enabled ? 'lyria-4' : 'lyria-3.5');
  const body = useMemo(() => buildAudioCreationRequest(intent, draft, locale), [intent, draft, locale]);
  const comparison = useMemo(() => {
    const plan = audioQualityOptions(intent,draft);
    if (!plan) return;
    const patch = plan.choice === 'quality' ? plan.eco : plan.quality;
    return patch ? buildAudioCreationRequest(intent,{...draft,...patch},locale) : undefined;
  }, [intent,draft,locale]);
  const seedBudget = intent === 'voice' && body.voiceModel === 'seed'
    ? seedVoicePrompt({ ...draft, locale, hasSample: Boolean(draft.reference || draft.referenceRequired) }) : null;
  const { quote, loading, error: quoteError, retry, isCurrent: isCurrentQuote } = useAudioCreationQuote(body, userId, isAudioDraftReady(intent, draft) && !seedBudget?.tooLong && requestedIntent !== 'video' && !resolvingLink, comparison);
  const [miloGeneration,setMiloGeneration] = useState<PromptAssistanceGenerationState>({blocked:false,hint:null});
  const miloGenerationCurrent = useRef(true);
  useLayoutEffect(() => { miloGenerationCurrent.current = !miloGeneration.blocked; }, [miloGeneration.blocked]);
  useLayoutEffect(() => () => { miloGenerationCurrent.current = false; }, []);
  const [selection, setSelection] = useState<{ owner: string | null; result: AudioJobDetail | null }>({ owner: null, result: null });
  const result = selection.owner === userId ? selection.result : null;
  const submission = useAudioSubmission(userId, quote?.inputKey, result);
  const setResult = useCallback((job: AudioJobDetail | null) => setSelection({ owner: userId, result: job }), [userId]);
  useAudioCreationPolling(userId, result, setResult);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectingJobId, setSelectingJobId] = useState<string | null>(null);
  const [pending, setPending] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const referenceScope = useAudioCreationScope(JSON.stringify([userId, requestedIntent]));
  const referenceVersion = useRef(0);
  const referenceUpload = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    setUploading(false);
    return () => { referenceUpload.current?.abort(); referenceUpload.current = null; };
  }, [referenceScope]);
  const updateDraft = (patch: Partial<AudioCreationDraft>) => {
    if ('reference' in patch || 'voiceModel' in patch) {
      referenceVersion.current += 1;
      referenceUpload.current?.abort();
      referenceUpload.current = null;
      setUploading(false);
    }
    if ('reference' in patch) {
      // Removing Audio 1 from Milo or the console must bring back the same voice.
      // An explicit choice from a saved take always wins.
      const referenceRequired = Boolean(patch.reference) || patch.referenceRequired === true;
      const previousVoice = !referenceRequired && draft.referenceRequired && draft.catalogVoiceModel;
      update({ ...(previousVoice ? { voiceModel: previousVoice } : {}), ...patch, referenceRequired });
    } else update(patch);
  };
  const [libraryOpen, setLibraryOpen] = useState(false);
  const scope = useAudioCreationScope(userId);
  const restoreSequence = useRef(0);
  const invalidateRestoreSequence = useCallback(() => {
    restoreSequence.current += 1;
  }, []);
  const submitting = useRef(new Set<string>());
  const { stableJobs: jobs, isLoading, error: historyError, mutate } = useInfiniteJobs(12, { surface: 'audio' });
  const stillOwned = scope.isCurrent;
  const selectJob = useCallback(async (jobId: string, preview?: Job) => {
    if (!userId || !stillOwned()) return;
    if (preview?.videoUrl && preview.surface !== 'audio') {
      router.replace(`${pathname}?intent=video&job=${encodeURIComponent(jobId)}`, { scroll: false });
      return;
    }
    const sequence = ++restoreSequence.current;
    if (preview) setResolvedLink(new URL(window.location.href).searchParams.get('job'));
    setSelectingJobId(jobId);
    // The feed already owns the playable media URLs. Show that result immediately while
    // the detail request enriches settings and provider metadata in the background.
    if (preview?.audioUrl || preview?.videoUrl) {
      setResult({
        jobId: preview.jobId,
        surface: preview.surface,
        videoUrl: preview.videoUrl ?? null,
        audioUrl: preview.audioUrl ?? null,
        thumbUrl: preview.thumbUrl ?? null,
        aspectRatio: preview.aspectRatio ?? null,
        engineLabel: preview.engineLabel,
        durationSec: preview.durationSec,
        createdAt: preview.createdAt,
      });
    }
    try {
      const job = await fetchJobDetail(jobId);
      if (stillOwned() && sequence === restoreSequence.current) {
        if (job.videoUrl && job.surface !== 'audio') {
          router.replace(`${pathname}?intent=video&job=${encodeURIComponent(jobId)}`, { scroll: false });
          return;
        }
        // Media and Activity link by job ID alone. Derive the tab from an owned
        // read without replacing a draft or fighting an explicit navigation.
        const url = new URL(window.location.href);
        if (!preview && job.jobId === jobId && url.searchParams.get('job') === jobId && !isAudioIntent(url.searchParams.get('intent')) && url.searchParams.get('intent') !== 'video') {
          const pack = job.settingsSnapshot?.pack;
          const destination = pack === 'cinematic' || pack === 'cinematic_voice'
            ? 'video' : AUDIO_CREATION_INTENTS.find(key => AUDIO_INTENT_PACK[key] === pack);
          if (destination) {
            url.searchParams.set('intent', destination);
            window.history.replaceState(null, '', url);
            if (destination === 'video') return;
          }
        }
        setResult(job);
      }
    } catch { if (stillOwned() && sequence === restoreSequence.current) setNotice(copy.error); }
    finally {
      if (stillOwned() && sequence === restoreSequence.current) {
        if (!preview) setResolvedLink(jobId);
        setSelectingJobId(current => current === jobId ? null : current);
      }
    }
  }, [copy.error, stillOwned, userId, setResult, router, pathname]);
  useEffect(() => {
    setResolvedLink(null);
    if (queryJob) void selectJob(queryJob);
    return invalidateRestoreSequence;
  }, [invalidateRestoreSequence, queryJob, selectJob]);
  const chooseIntent = (next: AudioCreationIntent) => {
    if (next === 'music' || next === 'song') prepareArrangement(next);
    // Next's native history integration updates useSearchParams without an RSC navigation.
    // Read the live URL so rapid choices cannot overwrite a newer history entry.
    const url = new URL(window.location.href);
    url.searchParams.set('intent', next);
    url.searchParams.delete('job');
    url.searchParams.delete('reuse');
    url.hash = '';
    if (url.href !== window.location.href) window.history.pushState(null, '', url);
    invalidateRestoreSequence();
    setNotice(null);
    setSelectingJobId(null);
    setLibraryOpen(false);
    if (requestedIntent !== next) setResult(null);
  };

  const generate = async () => {
    if (!miloGenerationCurrent.current || !stillOwned() || !isCurrentQuote() || !quote || !userId || quote.expiresAt <= Date.now() || submission.watching || submitting.current.has(quote.inputKey)) return;
    const canContinue = () => miloGenerationCurrent.current && stillOwned() && isCurrentQuote() && quote.expiresAt > Date.now();
    const submitted = { ...body }; const inputKey = quote.inputKey;
    const sequence = ++restoreSequence.current;
    submitting.current.add(inputKey); setPending(previous => [...previous, inputKey]); setNotice(null);
    try {
      const attempt = submission.start(userId, inputKey);
      const response = await runAudioGenerate({ ...submitted, submissionId: attempt.id, expectedQuote: { inputKey, totalCents: quote.pricing.totalCents, currency: quote.pricing.currency, expiresAt: quote.expiresAt } }, { canContinue });
      if (!stillOwned()) return;
      submission.receive(attempt, response);
      if (sequence === restoreSequence.current) setResult({ ...response, engineLabel: copy.intents[intent][0], settingsSnapshot: { waveformPeaks: response.waveformPeaks, pack: submitted.pack, script: submitted.script, prompt: submitted.prompt, lyrics: submitted.lyrics, providers: response.providers, voiceModel: submitted.voiceModel, qwenVoice: submitted.qwenVoice, soundModel: submitted.soundModel, voiceBitrateKbps: submitted.voiceBitrateKbps, elevenVoiceId: submitted.elevenVoiceId, elevenStability: submitted.elevenStability, elevenSimilarityBoost: submitted.elevenSimilarityBoost, minimaxVoiceId: submitted.minimaxVoiceId, seedAudioVoice: submitted.seedAudioVoice, seedAudioOutputFormat: submitted.seedAudioOutputFormat, seedAudioSampleRate: Number(submitted.seedAudioSampleRate) || null, voiceDelivery: submitted.voiceDelivery, voiceProfile: submitted.voiceProfile, voiceGender: submitted.voiceGender, seedAudioSpeed: draft.speed, seedAudioVolume: draft.volume, seedAudioPitch: draft.pitch, language: draft.language, musicModel: submitted.musicModel, musicBpm: draft.bpm, mood: draft.mood, intensity: draft.intensity, refs: { voiceSampleUrl: draft.reference?.url }, measuredDurationSec: response.durationSec, requestedDurationSec: response.requestedDurationSec } });
      window.dispatchEvent(new CustomEvent('jobs:status', { detail: { ...response, finalPriceCents: response.pricing.totalCents } }));
      void mutate();
    } catch { if (canContinue()) { setNotice(copy.error); retry(); } }
    finally { if (stillOwned()) { submitting.current.delete(inputKey); setPending(previous => previous.filter(key => key !== inputKey)); } }
  };
  const addReference = async (file: File) => {
    if (!userId) { setNotice(copy.signIn); return; }
    if (!stillOwned()) return;
    const version = ++referenceVersion.current;
    referenceUpload.current?.abort();
    referenceUpload.current = null;
    setUploading(false);
    const controller = new AbortController();
    referenceUpload.current = controller;
    const isCurrent = () => !controller.signal.aborted && referenceUpload.current === controller && stillOwned() && referenceScope.isCurrent() && referenceVersion.current === version;
    setUploading(true);
    try {
      if (!await checkVoiceRecording(file, controller.signal, draft.voiceModel === 'seed')) {
        if (isCurrent()) setNotice(draft.voiceModel === 'seed' ? copy.uploadError : copy.sampleHint);
        return;
      }
      if (!isCurrent()) return;
      const reference = await uploadAsset(file, 'audio', { expectedUserId: userId, signal: controller.signal });
      if (isCurrent()) update({ reference, referenceRequired: true });
    } catch { if (isCurrent()) setNotice(copy.uploadError); }
    finally { if (isCurrent()) { referenceUpload.current = null; setUploading(false); } }
  };
  const reuse = () => {
    const snapshot = result?.settingsSnapshot;
    if (!snapshot) return;
    const next = AUDIO_CREATION_INTENTS.find(key => AUDIO_INTENT_PACK[key] === snapshot.pack);
    if (!next) { router.push(`${pathname}?intent=video&job=${encodeURIComponent(result!.jobId)}`); return; }
    // Reuse targets the actual intent before applying the snapshot through the dedicated link.
    if (next !== intent) {
      const url = new URL(window.location.href);
      url.searchParams.set('intent', next);
      url.searchParams.set('job', result!.jobId);
      url.searchParams.set('reuse', '1');
      url.hash = '';
      window.history.pushState(null, '', url);
      return;
    }
    updateDraft(audioCreationReusePatch(snapshot, draft, copy.reference, result?.voiceSampleAccess));
  };
  const newLine = () => {
    const snapshot = result?.settingsSnapshot;
    if (intent !== 'voice' || !snapshot) return;
    const previous = audioCreationReusePatch(snapshot, draft, copy.reference, result?.voiceSampleAccess);
    // Keep any new words already written. Never carry the previous take's text into a new quote.
    updateDraft({ ...previous, script: draft.script.trim() === snapshot.script?.trim() ? '' : draft.script });
    const field = document.getElementById('audio-creation-text');
    const manualTab = field?.closest('[role=tabpanel][hidden]')?.getAttribute('aria-labelledby');
    if (manualTab) {
      document.getElementById(manualTab)?.click();
      window.requestAnimationFrame(() => field?.focus());
    } else field?.focus();
  };
  // Cross-intent reuse waits for navigation and an owned job read, then applies once.
  useEffect(() => {
    if (!queryJob || queryJob !== resolvedLink || result?.jobId !== queryJob || params?.get('reuse') !== '1' ||
        AUDIO_INTENT_PACK[intent] !== result.settingsSnapshot?.pack) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('job') !== queryJob || url.searchParams.get('reuse') !== '1') return;
    // A reload after typing the next line must never reapply the previous script.
    url.searchParams.delete('reuse');
    window.history.replaceState(null, '', url);
    reuse();
  });
  const navigation = <AudioIntentNavigation locale={locale} intent={requestedIntent === 'video' ? 'video' : intent}
    copy={copy} pathname={pathname ?? '/app/audio'} onChoose={chooseIntent} />;
  if (requestedIntent === 'video') return <VideoSoundtrack key={userId ?? 'guest'} navigation={navigation} />;
  const price = quote ? new Intl.NumberFormat(currencyLocale(locale), { style: 'currency', currency: quote.pricing.currency }).format(quote.pricing.totalCents / 100) : null;
  const idleHint = intent === 'voice' ? draft.referenceRequired && !draft.reference ? copy.addSample : seedBudget?.tooLong ? copy.shortenScript : copy.scriptPrice
    : intent === 'song' ? draft.prompt.trim().length < 10 ? copy.addStyle : copy.addLyrics : copy.quoteIdle;
  const action = <>
    {quoteError && <div className={styles.price} role="alert">
      <span>{audioQuoteFeedback(quoteError, locale)}</span>
      <button type="button" className={styles.retry} onClick={retry}>{copy.retry}</button>
    </div>}
    <div className={`app-composer-submit ${styles.action}`}>
      <div className="sr-only" aria-live="polite">
        <span>{loading ? copy.quoteLoading : quoteError ? null : !quote ? idleHint : copy.audioPrice}</span>
        {quote && <small>{saved ? copy.saved : copy.unsaved}</small>}
      </div>
      {userId ? <div className="app-generation-controls">
        <GenerationActionHelp hint={miloGeneration.hint}>
          <button type="button" aria-disabled={miloGeneration.blocked || undefined} className={`app-generation-action ${styles.generate}`}
            aria-busy={submission.watching || Boolean(quote && pending.includes(quote.inputKey)) || undefined}
            disabled={!quote || submission.watching || pending.includes(quote.inputKey) || uploading} onClick={() => void generate()}>
            <span className="app-generation-label">{copy.generate}</span>
            <ComposerGenerationQuote workspace hasPrice={Boolean(price)} isPricing={loading}
              waitingLabel={!quote && !quoteError && !loading ? idleHint : undefined}>
              {price && <span className="app-generation-price">{price}</span>}
            </ComposerGenerationQuote>
          </button>
        </GenerationActionHelp>
      </div> : <a className={styles.generate} href={buildLoginHref({ mode: 'signin', nextPath: buildAuthReturnTarget(pathname, params) })}>{copy.signIn}</a>}
    </div>
  </>;
  return <main className={styles.root} data-audio-creation={intent} onPlayCapture={event => {
    // Comparing takes should never layer a second playback over the first.
    event.currentTarget.querySelectorAll('audio,video').forEach(element => {
      if (element instanceof HTMLMediaElement && element !== event.target && !element.paused) element.pause();
    });
  }}>
    <h1 className="sr-only">{copy.title}</h1>
    {notice ? <div className={styles.status} role="alert">{notice}</div> : null}
    <div className={styles.layout}>
      <AudioCreationEditor seedBudget={seedBudget}
        lyria4Enabled={lyria4Enabled} onArrangement={chooseIntent}
        navigation={navigation}
        priceRelation={audioPriceRelation(quote?.pricing, quote?.comparison)}
        price={price} comparison={quote?.comparison ? new Intl.NumberFormat(currencyLocale(locale), { style:'currency',currency:quote.comparison.currency }).format(quote.comparison.totalCents/100) : quote?.comparison === null ? null : undefined}
        locale={locale} onGenerationStateChange={setMiloGeneration} assistanceAccountId={userId} intent={intent}
        draft={draft} copy={copy} onChange={updateDraft} onFile={file => void addReference(file)} uploading={uploading}
        onLibrary={() => userId ? setLibraryOpen(true) : setNotice(copy.signIn)} action={action}
        result={<AudioCreationResults userId={userId} locale={locale} lipSyncEnabled={lipSyncEnabled} intent={intent} copy={copy} result={result} pending={pending.length} onReuse={reuse} onNewLine={newLine} />}
      history={<section className={styles.history}><h2>{copy.history}</h2>
        {userId && isLoading ? <p>{copy.loadingHistory}</p> : null}
        {userId && historyError ? <button type="button" onClick={() => void mutate()}>{copy.retry}</button> : null}
        {!userId || (!isLoading && !jobs.length) ? <p>{copy.emptyHistory}</p> : null}
        {userId ? jobs.map(job => {
          const isSelected = result?.jobId === job.jobId;
          const isSelecting = selectingJobId === job.jobId;
          const isFailed = job.status === 'failed';
          const isPlayable = Boolean(job.audioUrl || job.videoUrl);
          const RowIcon = isSelecting ? LoaderCircle : isFailed ? CircleAlert : AudioLines;
          const label = job.prompt || job.engineLabel;
          return <div className={styles.historyEntry} data-active={isSelected || undefined} key={job.jobId}>
            <button
              type="button"
              className={styles.historyItem}
              aria-pressed={isSelected}
              aria-busy={isSelecting}
              onClick={() => void selectJob(job.jobId, job)}
            >
              <span className={styles.historyIcon} aria-hidden><RowIcon size={17} /></span>
              <span className={styles.historyCopy}><strong>{label}</strong><small>{new Date(job.createdAt).toLocaleDateString(locale)} · {isFailed ? copy.failed : isPlayable ? copy.listen : copy.generating}</small></span>
              {isSelected ? <span className={styles.historySelected}>{copy.selected}</span> : <span className="sr-only">{copy.select}</span>}
            </button>
            {job.audioUrl && !isFailed && !isSelected ? <AudioHistoryPlayer job={job} label={label} locale={locale} /> : null}
          </div>;
        }) : null}
      </section>} />
      {!pending.length && !result && (!userId || (!isLoading && !historyError && !jobs.length)) ? <StarterMediaShelf surface="audio" /> : null}
    </div>
    {userId ? <ReferenceLibrary minDuration={draft.voiceModel === 'seed' ? 0 : 2} key={userId} open={libraryOpen} intent={JSON.stringify([intent,draft.voiceModel])} locale={locale} userId={userId} copy={copy} onClose={() => setLibraryOpen(false)} onSelect={reference => { updateDraft({ reference }); setLibraryOpen(false); }} /> : null}
  </main>;
}
