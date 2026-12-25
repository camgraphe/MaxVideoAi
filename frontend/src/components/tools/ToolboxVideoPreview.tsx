'use client';

import { useState, type ReactNode } from 'react';
import { Download, BookmarkPlus } from 'lucide-react';
import { ToolEmptyPreview } from './ToolWorkbench';
import { toolboxCopy, type ToolboxVisualId } from './toolbox-copy';

type ToolboxVideoPreviewProps = {
  locale: string;
  sourceUrl: string;
  sourceThumbnailUrl?: string | null;
  result: { output?: { url?: string; thumbnailUrl?: string | null; mimeType?: string | null } | null } | null;
  viewMode: 'source' | 'result';
  onViewModeChange: (mode: 'source' | 'result') => void;
  onSave: () => void;
  onSourceError?: () => void;
  onDownload?: () => void;
  visual?: ToolboxVisualId;
  emptyPreview?: ReactNode;
  showFirstFrame?: boolean;
  resultStill?: { notice: string };
};

export function ToolboxVideoPreview({
  locale,
  sourceUrl,
  sourceThumbnailUrl,
  result,
  viewMode,
  onViewModeChange,
  onSave,
  onSourceError,
  onDownload,
  visual = 'background-removal',
  emptyPreview,
  showFirstFrame = false,
  resultStill,
}: ToolboxVideoPreviewProps) {
  const copy = toolboxCopy(locale);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const output = result?.output;
  const showingResult = viewMode === 'result' && Boolean(output?.url);
  const url = showingResult ? output?.url : sourceUrl;
  const poster = (showingResult ? output?.thumbnailUrl : sourceThumbnailUrl) || undefined;
  const still = showingResult ? resultStill : undefined;
  const image = still ? poster : showingResult && output?.mimeType === 'image/gif' ? url : undefined;
  const downloadLabel = locale === 'fr' ? 'Télécharger' : locale === 'es' ? 'Descargar' : 'Download';

  if (!url) return <ToolEmptyPreview locale={locale} visual={visual}>{emptyPreview}</ToolEmptyPreview>;

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 p-3">
        <div className="flex gap-1">
          {(['source', 'result'] as const).map(mode => (
            <button
              type="button"
              key={mode}
              aria-pressed={viewMode === mode}
              disabled={mode === 'result' ? !output?.url : !sourceUrl}
              className={`rounded-lg px-4 text-xs ${viewMode === mode ? 'bg-brand text-on-brand' : 'text-text-secondary'}`}
              onClick={() => onViewModeChange(mode)}
            >
              {mode === 'source' ? copy.original : copy.result}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          <button
            type="button"
            disabled={!output?.url}
            aria-label={locale === 'fr' ? 'Enregistrer' : locale === 'es' ? 'Guardar' : 'Save'}
            title={locale === 'fr' ? 'Enregistrer' : 'Save'}
            className="grid w-11 place-items-center rounded-lg border border-border"
            onClick={onSave}
          >
            <BookmarkPlus className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={!onDownload}
            aria-label={downloadLabel}
            title={downloadLabel}
            className="grid w-11 place-items-center rounded-lg border border-border"
            onClick={onDownload}
          >
            <Download className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="relative aspect-video bg-[conic-gradient(#b2b4ae_25%,#d6d7d0_0_50%,#b2b4ae_0_75%,#d6d7d0_0)] bg-[length:24px_24px]">
        {still && (!poster || failedUrl === poster) ? (
          <div className="absolute inset-0 grid place-items-center bg-surface">
            {still.notice && <button type="button" className="rounded-lg border border-border px-4 py-2 text-sm" disabled={!onDownload} onClick={onDownload}>
              {downloadLabel}
            </button>}
          </div>
        ) : image
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={image} alt={copy.result} className="absolute inset-0 h-full w-full object-contain" onError={() => setFailedUrl(image)} />
          : <video
          key={url}
          src={url}
          poster={poster}
          preload={showFirstFrame && !poster ? 'auto' : 'none'}
          controls
          playsInline
          className="absolute inset-0 h-full w-full object-contain"
          onError={() => {
            setFailedUrl(url);
            if (!showingResult) onSourceError?.();
          }}
        />}
      </div>
      {still?.notice && <p role="status" className="p-4 text-sm text-text-secondary">{still.notice}</p>}
      {!still && failedUrl === url ? (
        <p role="alert" className="p-4 text-xs text-text-secondary">
          {locale === 'fr'
            ? 'Ce format ne peut pas être lu ici. Téléchargez le fichier original pour l’ouvrir.'
            : locale === 'es'
              ? 'Este formato no se puede reproducir aquí. Descarga el archivo original.'
              : 'This format cannot be played here. Download the original file to open it.'}
        </p>
      ) : null}
    </div>
  );
}
