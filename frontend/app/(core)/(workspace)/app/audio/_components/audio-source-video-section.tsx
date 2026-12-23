'use client';

import { audioSoundtrackCopy } from '../_lib/audio-soundtrack-copy';
import video from './audio-soundtrack.module.css';
import { AudioSourcePreview } from './AudioSourcePreview.client';
import { useRef, useState, type Ref, type RefObject } from 'react';
import { CheckCircle2, FileVideo, Play, Upload, Video, X } from 'lucide-react';

import { Button } from '@/components/ui/Button';
import { UIIcon } from '@/components/ui/UIIcon';
import { formatAudioDurationLabel } from '@/lib/audio-generation';
import type { SourceVideoState } from '../_lib/audio-workspace-types';
import type { AudioWorkspaceCopy } from '../copy';

export function AudioSourceVideoSection({
  copy,
  locale = 'en',
  inputRef,
  isUploading,
  onClear,
  onFileSelect,
  onOpenGeneratedPicker,
  required,
  sourceVideo,
}: {
  copy: AudioWorkspaceCopy;
  locale?: string;
  inputRef: RefObject<HTMLInputElement | null>;
  isUploading: boolean;
  onClear: () => void;
  onFileSelect: (fileList: FileList | null) => void | Promise<void>;
  onOpenGeneratedPicker: () => void;
  required: boolean;
  sourceVideo: SourceVideoState | null;
}) {
  const input = (
      <input
        ref={inputRef as Ref<HTMLInputElement>}
        type="file"
        accept="video/*"
        className="sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          void onFileSelect(event.target.files);
        }}
      />
  );
  if (required) {
    const text = audioSoundtrackCopy(locale);
    return <div className={video.source}>
      {input}
      <div className={video.heading}>
        {sourceVideo ? <>
          <SourceMonitor source={sourceVideo} key={sourceVideo.url} copy={copy} />
          <strong title={sourceVideo.label}>{sourceVideo.label}</strong>
          <button type="button" className={video.remove} aria-label={copy.source.clear} onClick={onClear}><X size={17} aria-hidden /></button>
        </> : <><strong>{text.source}</strong><span>{text.range}</span></>}
      </div>
      <div className={video.pick}>
        <button type="button" disabled={isUploading} onClick={() => inputRef.current?.click()}>
          <Upload size={15} aria-hidden />{isUploading ? copy.source.uploading : copy.source.upload}
        </button>
        <button type="button" disabled={isUploading} onClick={onOpenGeneratedPicker}>
          <Video size={16} aria-hidden />{copy.source.useGenerated}
        </button>
      </div>
    </div>;
  }
  return (
    <section className="rounded-[12px] border border-hairline bg-surface p-4 shadow-card">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[9px] bg-brand-soft text-brand">
            <UIIcon icon={FileVideo} size={22} />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-text-primary">{copy.source.title}</h2>
            <p className="mt-1 text-sm text-text-secondary">
              {copy.source.optional}
            </p>
            {sourceVideo ? (
              <p className="mt-2 truncate text-sm font-semibold text-text-primary">
                {sourceVideo.label}
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isUploading}
            onClick={() => inputRef.current?.click()}
          >
            <UIIcon icon={Upload} size={16} />
            {isUploading ? copy.source.uploading : copy.source.upload}
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={onOpenGeneratedPicker}>
            <UIIcon icon={Video} size={16} />
            {copy.source.useGenerated}
          </Button>
          {sourceVideo ? (
            <Button type="button" variant="ghost" size="sm" onClick={onClear}>
              {copy.source.clear}
            </Button>
          ) : null}
        </div>
      </div>
      {input}
      {sourceVideo ? (
        <div className="mt-3 flex items-center gap-3 rounded-[10px] border border-hairline bg-bg px-3 py-2">
          <div className="h-12 w-20 overflow-hidden rounded-[8px] border border-hairline bg-surface">
            <AudioSourcePreview source={sourceVideo} kind="video" controls={false} className="h-full w-full object-cover" errorLabel={copy.source.previewUnavailable} retryLabel={copy.rail.retry} />
          </div>
          <p className="min-w-0 flex-1 truncate text-xs text-text-secondary">
            {sourceVideo.aspectRatio ? `${sourceVideo.aspectRatio} · ` : ''}
            {sourceVideo.durationSec ? formatAudioDurationLabel(sourceVideo.durationSec) : copy.source.durationPending}
          </p>
          <CheckCircle2 className="h-5 w-5 text-success" aria-hidden />
        </div>
      ) : null}
    </section>
  );
}

function SourceMonitor({ source, copy }: { source: SourceVideoState; copy: AudioWorkspaceCopy }) {
  const preview = useRef<HTMLDialogElement>(null);
  const [watching, setWatching] = useState(false);
  return <>
    <div className={video.thumbnail}>
      <AudioSourcePreview source={source} kind="video" controls={false} className={video.frame}
        errorLabel={copy.source.previewUnavailable} retryLabel={copy.rail.retry} />
      <button type="button" aria-label={`${copy.preview.eyebrow} · ${source.label}`} aria-haspopup="dialog"
        onClick={() => { preview.current?.showModal(); setWatching(true); }}>
        <Play size={16} fill="currentColor" aria-hidden />
      </button>
    </div>
    <dialog ref={preview} className={video.monitor} aria-label={source.label} onClose={() => setWatching(false)}>
      <button type="button" aria-label={copy.picker.close} onClick={() => preview.current?.close()}><X size={20} aria-hidden /></button>
      {watching && <AudioSourcePreview source={source} kind="video" label={source.label}
        errorLabel={copy.source.previewUnavailable} retryLabel={copy.rail.retry} />}
    </dialog>
  </>;
}
