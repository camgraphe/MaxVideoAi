import { useCallback, useLayoutEffect, useRef, type Dispatch, type MutableRefObject, type RefObject, type SetStateAction } from 'react';
import { useAudioCreationScope } from './useAudioCreationScope';

import { checkVoiceRecording } from '../_lib/audio-voice-file';
import { audioCreationCopy } from '../_lib/audio-creation-copy';
import type { AudioCreationDraft } from '@/lib/audio-creation';
import { acceptsVoiceSample } from '@/lib/audio-generation';
import type { AudioWorkspaceCopy } from '../copy';
import {
  probeVideoDuration,
  resolveUiErrorMessage,
  uploadAsset,
} from '../_lib/audio-workspace-helpers';
import type {
  AudioResultState,
  GeneratedSourceVideo,
  SourceVideoState,
} from '../_lib/audio-workspace-types';

type UseAudioSourceMediaHandlersArgs = {
  userId: string | null;
  copy: AudioWorkspaceCopy;
  manualWorkspaceOverrideRef: MutableRefObject<boolean>;
  sourceInputRef: RefObject<HTMLInputElement | null>;
  voiceInputRef: RefObject<HTMLInputElement | null>;
  setGeneratedPickerOpen: Dispatch<SetStateAction<boolean>>;
  setIsUploadingSource: Dispatch<SetStateAction<boolean>>;
  setIsUploadingVoice: Dispatch<SetStateAction<boolean>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  setResult: Dispatch<SetStateAction<AudioResultState | null>>;
  setSourceVideo: Dispatch<SetStateAction<SourceVideoState | null>>;
  locale?: string;
  voiceModel?: AudioCreationDraft['voiceModel'];
  setSelection?: Dispatch<SetStateAction<AudioCreationDraft>>;
  setVoiceSample: Dispatch<SetStateAction<{ url: string; name: string } | null>>;
};

export function useAudioSourceMediaHandlers({
  userId,
  copy,
  manualWorkspaceOverrideRef,
  sourceInputRef,
  voiceInputRef,
  setGeneratedPickerOpen,
  setIsUploadingSource,
  setIsUploadingVoice,
  setNotice,
  setResult,
  setSourceVideo,
  setVoiceSample, setSelection, locale = 'en', voiceModel = 'seed',
}: UseAudioSourceMediaHandlersArgs) {
  const mediaScope = useAudioCreationScope(userId);
  const sourceUpload = useRef<AbortController | null>(null);
  const retireSource = useCallback(() => {
    sourceUpload.current?.abort();
    sourceUpload.current = null;
  }, []);
  useLayoutEffect(() => {
    setIsUploadingSource(false);
    return retireSource;
  }, [mediaScope, setIsUploadingSource, retireSource]);
  const voiceUpload = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    setIsUploadingVoice(false);
    return () => { voiceUpload.current?.abort(); voiceUpload.current = null; };
  }, [mediaScope, setIsUploadingVoice]);
  const cancelVoiceUpload = useCallback(() => {
    if (!mediaScope.isCurrent()) return;
    voiceUpload.current?.abort();
    voiceUpload.current = null;
    setIsUploadingVoice(false);
    if (voiceInputRef.current) voiceInputRef.current.value = '';
  }, [setIsUploadingVoice, voiceInputRef, mediaScope]);
  const handleClearVoiceSample = useCallback(() => {
    if (!mediaScope.isCurrent()) return;
    cancelVoiceUpload();
    setVoiceSample(null);
    setSelection?.(previous => previous.referenceRequired ? {
      ...previous, referenceRequired:false, voiceModel:previous.catalogVoiceModel ?? previous.voiceModel,
    } : previous);
  }, [cancelVoiceUpload, setVoiceSample, setSelection, mediaScope]);
  const handleSourceFileSelect = useCallback(async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file || !userId || !mediaScope.isCurrent()) return;
    retireSource();
    const controller = new AbortController();
    sourceUpload.current = controller;
    const isCurrent = () => !controller.signal.aborted && sourceUpload.current === controller && mediaScope.isCurrent();
    manualWorkspaceOverrideRef.current = true;
    setIsUploadingSource(true);
    setNotice(null);
    setResult(null);
    try {
      const uploaded = await uploadAsset(file, 'video', { expectedUserId: userId, signal:controller.signal });
      if (!isCurrent()) return;
      const readUrl = uploaded.readAccessRef || uploaded.readAccessOwnerId ? uploaded.accessUrl : uploaded.url;
      const durationSec = uploaded.mediaFacts?.durationSec ?? (readUrl ? await probeVideoDuration(readUrl) : null);
      if (!isCurrent()) return;
      setSourceVideo({
        ...uploaded,
        url: uploaded.url,
        jobId: null,
        thumbUrl: null,
        durationSec,
        aspectRatio: null,
        label: uploaded.name,
      });
      if (!durationSec) {
        setNotice(copy.source.uploadDurationWarning);
      }
    } catch (error) {
      if (isCurrent()) setNotice(resolveUiErrorMessage(error, copy.messages.sourceUploadFailed, ['Upload failed']));
    } finally {
      if (isCurrent()) {
        sourceUpload.current = null;
        setIsUploadingSource(false);
        if (sourceInputRef.current) sourceInputRef.current.value = '';
      }
    }
  }, [
    userId, mediaScope, retireSource,
    copy.messages.sourceUploadFailed,
    copy.source.uploadDurationWarning,
    manualWorkspaceOverrideRef,
    setIsUploadingSource,
    setNotice,
    setResult,
    setSourceVideo,
    sourceInputRef,
  ]);

  const handleVoiceFileSelect = useCallback(async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    if (!userId || !mediaScope.isCurrent()) { setNotice(copy.messages.voiceUploadFailed); return; }
    voiceUpload.current?.abort();
    const controller = new AbortController();
    voiceUpload.current = controller;
    const isCurrent = () => !controller.signal.aborted && voiceUpload.current === controller && mediaScope.isCurrent();
    manualWorkspaceOverrideRef.current = true;
    setIsUploadingVoice(true);
    setNotice(null);
    try {
      if (voiceModel !== 'seed') {
        const valid = await checkVoiceRecording(file, controller.signal);
        if (!isCurrent()) return;
        if (!valid) { setNotice(audioCreationCopy(locale).sampleHint); return; }
      }
      const uploaded = await uploadAsset(file, 'audio', { expectedUserId: userId, signal: controller.signal });
      if (isCurrent()) {
        // A cancelled or failed import never changes the selected speaker.
        setSelection?.(previous => ({
          ...previous, referenceRequired:true,
          catalogVoiceModel:previous.referenceRequired ? previous.catalogVoiceModel : previous.voiceModel,
          voiceModel:acceptsVoiceSample(previous.voiceModel) ? previous.voiceModel : 'seed-1.5',
        }));
        setVoiceSample(uploaded);
      }
    } catch (error) {
      if (isCurrent()) setNotice(resolveUiErrorMessage(error, copy.messages.voiceUploadFailed, ['Upload failed']));
    } finally {
      if (isCurrent()) {
        voiceUpload.current = null;
        setIsUploadingVoice(false);
        if (voiceInputRef.current) voiceInputRef.current.value = '';
      }
    }
  }, [
    copy.messages.voiceUploadFailed, locale, voiceModel,
    manualWorkspaceOverrideRef,
    setIsUploadingVoice,
    setNotice,
    setVoiceSample, setSelection,
    voiceInputRef,
    userId,
    mediaScope,
  ]);

  const handleSelectGeneratedVideo = useCallback(async (video: GeneratedSourceVideo) => {
    if (!userId || !mediaScope.isCurrent()) return;
    retireSource();
    const controller = new AbortController();
    sourceUpload.current = controller;
    setIsUploadingSource(false);
    manualWorkspaceOverrideRef.current = true;
    setNotice(null);
    const readUrl = video.readAccessRef || video.readAccessOwnerId ? video.accessUrl : video.url;
    const durationSec = video.durationSec ?? (readUrl ? await probeVideoDuration(readUrl) : null);
    if (controller.signal.aborted || sourceUpload.current !== controller || !mediaScope.isCurrent()) return;
    sourceUpload.current = null;
    setSourceVideo({
      ...video,
      url: video.url,
      jobId: video.jobId,
      thumbUrl: video.thumbUrl,
      durationSec,
      aspectRatio: video.aspectRatio,
      label: video.label,
    });
    setResult(null);
    if (!durationSec) {
      setNotice(copy.source.selectedDurationWarning);
    }
    setGeneratedPickerOpen(false);
  }, [
    userId, mediaScope, retireSource, setIsUploadingSource,
    copy.source.selectedDurationWarning,
    manualWorkspaceOverrideRef,
    setGeneratedPickerOpen,
    setNotice,
    setResult,
    setSourceVideo,
  ]);

  const cancelSourceUpload = useCallback(() => {
    retireSource();
    setIsUploadingSource(false);
    if (sourceInputRef.current) sourceInputRef.current.value = '';
  }, [retireSource, setIsUploadingSource, sourceInputRef]);

  const handleClearSourceVideo = useCallback(() => {
    if (!mediaScope.isCurrent()) return;
    cancelSourceUpload();
    manualWorkspaceOverrideRef.current = true;
    setSourceVideo(null);
    setResult(null);
    setNotice(null);
  }, [manualWorkspaceOverrideRef, setNotice, setResult, setSourceVideo, mediaScope, cancelSourceUpload]);

  return {
    cancelSourceUpload, cancelVoiceUpload, handleClearVoiceSample,
    handleClearSourceVideo,
    handleSelectGeneratedVideo,
    handleSourceFileSelect,
    handleVoiceFileSelect,
  };
}
