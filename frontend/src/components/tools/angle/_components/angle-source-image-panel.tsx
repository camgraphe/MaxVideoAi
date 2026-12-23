'use client';

/* eslint-disable @next/next/no-img-element */

import clsx from 'clsx';
import { AngleSourcePreview } from './angle-source-preview';
import { Images, Loader2, Upload, X } from 'lucide-react';
import type {
  ChangeEvent,
  ClipboardEvent as ReactClipboardEvent,
  DragEvent as ReactDragEvent,
  Ref,
} from 'react';
import { Button } from '@/components/ui/Button';
import type { AngleCopy } from '../_lib/angle-workspace-copy';
import type { UploadedImage } from '../_lib/angle-workspace-types';

interface AngleSourceImagePanelProps {
  copy: AngleCopy;
  fileInputRef: Ref<HTMLInputElement>;
  onAuthRequired: () => void;
  onFileSelect: (event: ChangeEvent<HTMLInputElement>) => void;
  onLibraryOpen: () => void;
  onRemoveSource: () => void;
  onSourceDragActiveChange: (active: boolean) => void;
  onSourceDrop: (event: ReactDragEvent<HTMLDivElement>) => void;
  onSourcePaste: (event: ReactClipboardEvent<HTMLDivElement>) => void;
  onUploadRequest: () => void;
  sourceDragActive: boolean;
  sourceImage: UploadedImage | null;
  uploading: boolean;
  userPresent: boolean;
}

export function AngleSourceImagePanel({
  copy,
  fileInputRef,
  onAuthRequired,
  onFileSelect,
  onLibraryOpen,
  onRemoveSource,
  onSourceDragActiveChange,
  onSourceDrop,
  onSourcePaste,
  onUploadRequest,
  sourceDragActive,
  sourceImage,
  uploading,
  userPresent,
}: AngleSourceImagePanelProps) {
  const handleUploadClick = () => {
    onUploadRequest();
  };

  const handleLibraryClick = () => {
    if (!userPresent) {
      onAuthRequired();
      return;
    }
    onLibraryOpen();
  };

  return (
    <div>
      <p className="text-base font-semibold text-text-primary">{copy.sourceImage}</p>
      <div
        className={clsx(
          'mt-3 min-w-0 rounded-lg outline-offset-2 transition',
          sourceDragActive && 'bg-brand/5 ring-2 ring-brand'
        )}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          onSourceDragActiveChange(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          onSourceDragActiveChange(false);
        }}
        onDrop={onSourceDrop}
        onPaste={onSourcePaste}
        tabIndex={0}
      >
        <input ref={fileInputRef} type="file" accept="image/*" onChange={onFileSelect} className="hidden" />
        {sourceImage?.url ? (
          <div className="space-y-2.5">
            <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-bg">
              <AngleSourcePreview key={JSON.stringify([sourceImage.url, sourceImage.readAccessOwnerId, sourceImage.readAccessRevision])} image={sourceImage} copy={copy} />
              <button type="button" aria-label={copy.remove} onClick={onRemoveSource}
                className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80">
                <X size={15} aria-hidden="true" />
              </button>
              <span className="sr-only">{copy.sourceReady}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" className="min-h-9 flex-1 gap-1 !px-2 text-xs" onClick={handleUploadClick} disabled={uploading}>
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {uploading ? copy.uploading : copy.replace}
              </Button>
              <Button type="button" variant="outline" size="sm" className="min-h-9 flex-1 gap-1 !px-2 text-xs" aria-label={copy.library} onClick={handleLibraryClick}>
                <Images className="h-4 w-4" />
                {copy.compactMedia}
              </Button>
            </div>
            <p className="text-xs text-text-secondary">
              {sourceImage.source === 'example' ? copy.sourceFromExample
                : sourceImage.width && sourceImage.height ? sourceImage.width + ' × ' + sourceImage.height
                : sourceImage.source === 'library' ? copy.sourceFromLibrary
                : sourceImage.source === 'paste' ? copy.sourceFromPaste : copy.sourceFromDevice}
            </p>
          </div>
        ) : (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 rounded-card border border-dashed border-border bg-bg px-4 text-center">
            <div>
              <p className="text-sm font-medium text-text-primary">{copy.addSourceTitle}</p>
              <p className="mt-1 text-xs text-text-muted">{copy.addSourceBody}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Button type="button" variant="outline" size="sm" className="gap-2" onClick={handleUploadClick} disabled={uploading}>
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                {uploading ? copy.uploading : copy.upload}
              </Button>
              <Button type="button" variant="outline" size="sm" className="gap-2" onClick={handleLibraryClick}>
                <Images className="h-4 w-4" />
                {copy.library}
              </Button>
            </div>
            <p className="text-[11px] text-text-muted">{copy.formats}</p>
          </div>
        )}
      </div>
    </div>
  );
}
