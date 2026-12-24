'use client';
import { useLibraryMediaAccess } from '@/hooks/useLibraryMediaAccess';
import { invalidateLibraryMedia, useLibraryCacheRevision } from '@/hooks/useLibraryCacheRevision';

import { useEffect, useRef, useState } from 'react';
import { Upload, Images, X, Film, AudioLines, Loader2, Image as ImageIcon } from 'lucide-react';
import { creatorExperienceCopy } from './creator-experience-copy';
import { type AssetBrowserAsset } from '@/components/library/AssetLibraryBrowser';
import { LibraryPickerDialog } from '@/components/library/LibraryPickerDialog.client';
import { ownedAuthFetch } from '@/lib/owned-auth-fetch';
import { resolveMediaSourceRef } from '@/lib/media-identity';
import { uploadVideoFile } from '@/lib/client-video-upload';
import { buildMediaLibraryAssetsUrl, type MediaLibraryAssetsResponse } from '@/lib/media-library-client';
import type { ToolMediaKind } from '@/lib/toolbox/catalogue';
import { creatorCopy } from './creator-copy';
import { selectCreatorSource, type CreatorSource } from './creator-source-selection';
import styles from './creator-workspace.module.css';

export function CreatorSourcePicker({ intent, userId, locale, label, hint, kind, source, onChange, onBusyChange, disabled = false }: {
  intent?: string; userId?: string; locale: string; label: string; hint?: string; kind: ToolMediaKind; source: CreatorSource | null;
  onChange(source: CreatorSource | null): void; onBusyChange?(busy: boolean): void; disabled?: boolean;
}) {
  const copy = creatorCopy(locale), experience = creatorExperienceCopy(locale);
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const mounted = useRef(true), uploading = useRef(false);
  const uploadController = useRef<AbortController | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; uploadController.current?.abort(); }; }, [userId]);
  async function upload(file: File) {
    if (!userId || disabled || uploading.current) return;
    uploading.current = true; setBusy(true); onBusyChange?.(true); setError(null);
    const controller = new AbortController(); uploadController.current = controller;
    const request = (input: RequestInfo | URL, init?: RequestInit) => ownedAuthFetch(input, userId, {...init,signal:controller.signal});
    try {
      if (!file.type.startsWith(`${kind}/`)) throw new Error('Wrong kind');
      let asset: unknown;
      if (kind === 'video') asset = await uploadVideoFile(file, {request,
        // Multipart cleanup can outlive this picker, but remains bound to its initiating account.
        abortRequest: (input,init) => ownedAuthFetch(input,userId,{...init,signal:AbortSignal.timeout(10_000)}),
      });
      else {
        const body = new FormData(); body.append('file', file, file.name);
        const response = await request(`/api/uploads/${kind}`, { method: 'POST', body });
        const data = await response.json();
        if (!response.ok || !data.ok) throw new Error('Upload failed');
        asset = data.asset;
      }
      invalidateLibraryMedia(userId);
      const selected = selectCreatorSource(asset, kind, file.name);
      if (mounted.current && !controller.signal.aborted) onChange(selected);
    } catch { if (mounted.current && !controller.signal.aborted) setError(copy.uploadError); }
    finally { uploading.current = false; if (uploadController.current === controller) uploadController.current = null; if (mounted.current && !controller.signal.aborted) { setBusy(false); onBusyChange?.(false); } }
  }
  const importLabel = kind === 'image' ? experience.importImage : kind === 'video' ? experience.importVideo : experience.importAudio;
  const mediaAccess = useLibraryMediaAccess({ userId, asset: source ?? {} });
  const thumbnail = mediaAccess.retired ? undefined : mediaAccess.access.thumbnailAccessUrl ?? (source?.readAccessRef || source?.readAccessOwnerId ? kind === 'image' ? mediaAccess.access.accessUrl : undefined : source?.thumbnailUrl ?? (kind === 'image' ? source?.url : undefined));
  if (!userId && !source) {
    const Icon = kind === 'video' ? Film : kind === 'image' ? ImageIcon : AudioLines;
    return <section className={styles.guestInput}>
      <Icon aria-hidden="true" size={18} />
      <div><h2>{label}</h2>{hint && <p className={styles.sourceHint}>{hint}</p>}</div>
    </section>;
  }
  return <section className={styles.sourceCard}>
    <h2>{label}</h2>
    {hint ? <p className={styles.sourceHint}>{hint}</p> : null}
    {source ? <div className={styles.selectedSource}>
      <div className={styles.sourceThumbnail}>{thumbnail ? /* eslint-disable-next-line @next/next/no-img-element -- Account-owned media stays outside public optimization. */
        <img src={thumbnail} alt="" onError={() => { void mediaAccess.refresh(); }} /> : kind === 'audio' ? <AudioLines size={22} aria-hidden="true" /> : <Film size={22} aria-hidden="true" />}</div>
      <div><strong title={source.name}>{source.name || copy.source}</strong><span>{experience.selected}{source.durationSec ? ` · ${Number(source.durationSec.toFixed(2))} ${copy.seconds}` : ''}</span></div>
      <button type="button" disabled={disabled || busy} onClick={() => onChange(null)} aria-label={`${copy.remove} — ${label}`}><X size={17} aria-hidden="true" /></button>
    </div> : null}
    <div className={styles.sourceActions} data-selected={Boolean(source)}>
      <label className={styles.upload} aria-disabled={!userId || disabled || busy}>
        <input type="file" accept={`${kind}/*`} aria-label={`${importLabel} — ${label}`} disabled={!userId || disabled || busy} onChange={event => {
          const file = event.target.files?.[0]; event.target.value = ''; if (file) void upload(file);
        }} />
        {busy ? <Loader2 className={styles.spinner} size={22} aria-hidden="true" /> : <Upload size={22} aria-hidden="true" />}
        <strong>{busy ? copy.loading : source ? copy.change : importLabel}</strong>
      </label>
      <button type="button" className={styles.libraryButton} disabled={!userId || disabled || busy} onClick={() => setOpen(true)}><Images size={16} aria-hidden="true" />{copy.library}</button>
    </div>
    {error ? <p role="alert">{error}</p> : null}
    <CreatorLibraryPicker open={open && Boolean(userId)} intent={intent ?? `creator:${kind}`} key={`${userId}:${intent ?? kind}`} userId={userId ?? ""} locale={locale} kind={kind} disabled={disabled || busy}
      onClose={() => setOpen(false)} onSelect={asset => { onChange(selectCreatorSource(asset, kind, copy.library)); setOpen(false); setError(null); }} />
  </section>;
}

export function CreatorLibraryPicker({ open, intent, userId, locale, kind, disabled, onClose, onSelect }: {
  open: boolean; intent: string; userId: string; locale: string; kind: ToolMediaKind; disabled: boolean; onClose(): void; onSelect(asset: AssetBrowserAsset): void;
}) {
  const copy = creatorCopy(locale);
  const revision = useLibraryCacheRevision(userId);
  const [assets, setAssets] = useState<AssetBrowserAsset[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null), [retry, setRetry] = useState(0), [hasMore, setHasMore] = useState(false);
  const nextCursor = useRef<string | null>(null);
  useEffect(() => {
    if (!open || !userId) return;
    const controller = new AbortController();
    setBusy(true); setError(null);
    void ownedAuthFetch(buildMediaLibraryAssetsUrl({ kind, limit: 30, cursor }), userId, { signal: controller.signal }).then(async response => {
      const data = await response.json() as MediaLibraryAssetsResponse;
      if (!response.ok || !data.ok) throw new Error('Library unavailable');
      if (controller.signal.aborted) return;
      const page = data.assets.filter(asset => asset.kind === kind).map(asset => ({ ...asset, kind }));
      setAssets(previous => cursor ? Array.from(new Map([...previous, ...page].map(asset => [asset.id, asset])).values()) : page);
      nextCursor.current = data.nextCursor ?? null;
      setHasMore(Boolean(data.hasMore && data.nextCursor));
    }).catch(() => { if (!controller.signal.aborted) setError(copy.sourceError); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [kind, cursor, retry, copy.sourceError, userId, open, revision]);
  return <LibraryPickerDialog open={open} userId={userId} intent={intent} locale={locale} assetType={kind} assets={assets} title={copy.library} source="all" availableSources={['all']}
        sourceLabels={{ all: copy.all }} onSourceChange={() => {}} isLoading={busy && !assets.length} error={error}
        searchPlaceholder={copy.search} sourcesTitle={copy.source} emptyLabel={copy.empty} emptySearchLabel={copy.empty}
        onClose={onClose} closeLabel={copy.close} renderAssetActions={() => null} hasMore={hasMore} isLoadingMore={busy && !!assets.length}
        loadMoreLabel={copy.loadMore} onLoadMore={() => { if (!busy) setCursor(nextCursor.current); }}
        headerActions={error ? <button type="button" onClick={() => setRetry(value => value + 1)}>{copy.retry}</button> : undefined}
        selection={{ busy: disabled, onConfirm: onSelect, isDisabled: asset => !resolveMediaSourceRef(asset, kind) }} />;
}
