'use client';

import type { Ref, RefObject } from 'react';
import { Upload } from 'lucide-react';
import type { AudioWorkspaceCopy } from '../copy';
import { audioCreationCopy } from '../_lib/audio-creation-copy';

export function AudioVoiceSection({
  copy, locale, legacy, inputRef, isUploading, onClear, onFileSelect, voiceSample,
}: {
  copy: AudioWorkspaceCopy;
  locale: string;
  legacy: boolean;
  inputRef: RefObject<HTMLInputElement | null>;
  isUploading: boolean;
  onClear: () => void;
  onFileSelect: (fileList: FileList | null) => void | Promise<void>;
  voiceSample: { url: string; name: string } | null;
}) {
  const hint = legacy ? copy.controls.uploadVoiceSampleHint : audioCreationCopy(locale).sampleHint;
  return <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm lg:col-span-2">
    <strong className="truncate">{voiceSample ? voiceSample.name : copy.controls.voiceSample}</strong>
    <button type="button" className="inline-flex min-h-10 items-center gap-2 font-semibold" disabled={isUploading}
      onClick={() => inputRef.current?.click()}><Upload size={15} aria-hidden />
      {isUploading ? copy.source.uploading : copy.controls.uploadVoiceSample}
    </button>
    {voiceSample && <button type="button" onClick={onClear}>{copy.source.clear}</button>}
    <p className="w-full text-xs text-text-secondary">{hint}</p>
    <input ref={inputRef as Ref<HTMLInputElement>} type="file" accept={legacy ? 'audio/*' : 'audio/mpeg,audio/wav,.mp3,.wav'}
      hidden aria-hidden="true" tabIndex={-1} onChange={event => void onFileSelect(event.target.files)} />
  </div>;
}
